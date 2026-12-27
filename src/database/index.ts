import { Client, Pool, type PoolClient, type QueryResultRow } from "pg";
import { loadRuntimeConfig } from "../config.js";
import { logger } from "../lib/logger.js";
import { copyDatabase, inspectDatabase, isQuotaError, isSameDatabase, markActive, nextCopyDelay, planStart, type CopyResult, type Probe } from "./failover.js";
import { runMigrations } from "./migrations.js";
import { resolvePgTls } from "./pgTls.js";

const runtimeConfig = loadRuntimeConfig();
const DB_CONNECT_TIMEOUT_MS = 10_000;
const DB_QUERY_TIMEOUT_MS = 15_000;
const SLOW_QUERY_WARNING_MS = 1_000;

// TLS verificado por omissão (na Supabase, contra a CA dela) — ver `resolvePgTls`.
// Antes a verificação estava desligada: a ligação ia cifrada, mas qualquer intermediário
// se podia fazer passar pela base de dados.
function connectionOptions(url: string) {
    // A rede privada da Railway já vai cifrada (WireGuard) e o Postgres dela não tem um certificado
    // que se possa verificar.
    const sslMode = hostOf(url).endsWith(".railway.internal") ? "disable" : process.env.PGSSLMODE;
    return { ...resolvePgTls(url, sslMode), connectionTimeoutMillis: DB_CONNECT_TIMEOUT_MS, keepAlive: true };
}

function hostOf(url: string): string {
    try {
        return new URL(url).hostname;
    } catch {
        return "database";
    }
}

function createPool(url: string): Pool {
    const pool = new Pool({
        ...connectionOptions(url),
        query_timeout: DB_QUERY_TIMEOUT_MS,
        statement_timeout: DB_QUERY_TIMEOUT_MS,
        // Ligações abertas durante mais tempo: por omissão o pg fecha-as ao fim de 10 s parado, e cada
        // comando a seguir pagava uma ligação nova (TLS + autenticação até ao Neon) antes de responder.
        min: 2,
        idleTimeoutMillis: 5 * 60_000,
    });
    pool.on("error", (err) => logger.error("Erro inesperado no pool Postgres:", err));
    return pool;
}

/** A base de dados em uso: a principal, ou a de reserva se a principal falhou no arranque. */
let db = createPool(runtimeConfig.databaseUrl);

let initPromise: Promise<void> | null = null;
let closed = false;

// ─── Single-instance advisory lock ───────────────────────────────────────────
// The bot relies on in-memory caches (guild config, tickets, games, cooldowns,
// schedulers). Two instances on the same database would diverge those caches and
// corrupt state. A session-scoped Postgres advisory lock guarantees a single
// active instance; it is held on a dedicated client and released on shutdown.
const LOCK_RETRY_ATTEMPTS = 12;
const LOCK_RETRY_DELAY_MS = 2_500;

let lockClient: PoolClient | null = null;

function hashLockKey(value: string): number {
    let hash = 0;
    for (const char of value) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
    return hash;
}

export function releaseLock(): void {
    if (!lockClient) return;
    lockClient.release();
    lockClient = null;
}

process.once("exit", () => releaseLock());

const LOCK_KEYS = [hashLockKey(runtimeConfig.clientId ?? "epa-botchi"), hashLockKey("epa-botchi-runtime")] as const;

async function tryAcquireLock(): Promise<boolean> {
    const client = await db.connect();
    try {
        const result = await client.query<{ locked: boolean }>("SELECT pg_try_advisory_lock($1, $2) AS locked", [...LOCK_KEYS]);
        if (!result.rows[0]?.locked) {
            client.release();
            return false;
        }
        lockClient = client;
        // Sem isto, um reinício da base de dados (p.ex. ao ligar o "Enforce SSL" da Supabase)
        // derrubava esta ligação com um erro sem dono — e o processo inteiro com ela.
        // (Só enquanto for esta a ligação do lock: ao trocar de base, a antiga já não interessa.)
        client.on("error", (err) => { if (client === lockClient) onLockConnectionLost(err); });
        return true;
    } catch (err) {
        client.release();
        throw err;
    }
}

const LOCK_RECOVERY_ATTEMPTS = 20;
const LOCK_RECOVERY_DELAY_MS = 3_000;
let recoveringLock = false;

/**
 * A ligação que segura o lock de instância caiu (a base de dados reiniciou). Em vez de
 * deixar o processo morrer, espera que a base de dados volte e recupera o lock. Só sai se
 * outra instância o tiver apanhado entretanto (aí sair é o certo: nunca duas a correr) ou se
 * a base de dados não voltar — nesse caso o alojamento reinicia o bot, que arranca na reserva.
 */
function onLockConnectionLost(err: Error): void {
    if (closed || recoveringLock) return;
    recoveringLock = true;
    logger.warn("Ligação do lock de instância perdida (a base de dados reiniciou?) — a recuperar.", err);
    const lost = lockClient;
    lockClient = null;
    lost?.release(err);
    void (async () => {
        for (let attempt = 1; attempt <= LOCK_RECOVERY_ATTEMPTS && !closed; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, LOCK_RECOVERY_DELAY_MS));
            try {
                if (await tryAcquireLock()) {
                    logger.info(`Lock de instância recuperado (tentativa ${attempt}).`);
                    recoveringLock = false;
                    return;
                }
                logger.error("Outra instância ficou com o lock enquanto a base de dados reiniciava — a sair para não haver duas.");
                process.exit(1);
            } catch (error) {
                // Sem quota não volta tão cedo; nos outros casos tenta outra vez.
                if (isQuotaError(error)) break;
            }
        }
        if (closed) return;
        logger.error("A base de dados não voltou a tempo — a sair para o alojamento reiniciar o bot.");
        process.exit(1);
    })();
}

async function acquireSingletonLock(): Promise<void> {
    for (let attempt = 1; attempt <= LOCK_RETRY_ATTEMPTS; attempt++) {
        if (await tryAcquireLock()) return;
        if (attempt < LOCK_RETRY_ATTEMPTS) {
            logger.warn(`Lock de instância retido por outra sessão — nova tentativa em ${LOCK_RETRY_DELAY_MS / 1000}s (${attempt}/${LOCK_RETRY_ATTEMPTS})…`);
            await new Promise((resolve) => setTimeout(resolve, LOCK_RETRY_DELAY_MS));
        }
    }
    throw new Error("Já existe outra instância do EPA BOTCHI ligada a esta base de dados. Fecha o processo antigo primeiro.");
}

// ─── Base de dados de reserva ────────────────────────────────────────────────
const START_RETRY_MS = 10_000;
/** Durante ~2 min insiste-se na principal: trocar de base por um soluço perdia os dados recentes. */
const START_QUICK_ATTEMPTS = 12;
/** Curto de propósito: a Railway adormece quem está minutos sem tráfego, e um bot adormecido não acorda sozinho. */
const START_WAIT_MS = 60_000;
/** À espera durante horas, só uma em cada 10 tentativas vai para os logs. */
const START_LOG_EVERY = 10;
const FIRST_COPY_DELAY_MS = 2 * 60_000;
const COPY_RETRY_MS = 60 * 60_000;
const PRIMARY_CHECK_MS = 10 * 60_000;
/** Se copiar de volta para a principal falhou, não vale a pena reiniciar o bot a cada 10 minutos. */
const PRIMARY_CHECK_AFTER_FAILURE_MS = 6 * 60 * 60_000;
const COPY_STATEMENT_TIMEOUT_MS = 60_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const backupUrl = (() => {
    const { databaseUrl, databaseUrlBackup } = runtimeConfig;
    if (!databaseUrlBackup || !isSameDatabase(databaseUrl, databaseUrlBackup)) return databaseUrlBackup;
    logger.warn(`DATABASE_URL e DATABASE_URL_BACKUP apontam para a mesma base de dados (${hostOf(databaseUrl)}) — o bot está SEM reserva. Confirma o valor de DATABASE_URL e faz um novo deploy.`);
    return undefined;
})();

let usingBackup = false;
let copyBackFailed = false;
let backupWasDown = false;

/** Ligação avulsa, fechada no fim: assim a reserva pode adormecer e não gasta a quota dela. */
async function withClient<T>(url: string, fn: (client: Client) => Promise<T>): Promise<T> {
    const client = new Client({ ...connectionOptions(url), statement_timeout: COPY_STATEMENT_TIMEOUT_MS, query_timeout: COPY_STATEMENT_TIMEOUT_MS });
    client.on("error", () => {}); // a falha chega a quem chamou pela query em curso
    await client.connect();
    try {
        return await fn(client);
    } finally {
        await client.end().catch(() => null);
    }
}

async function probe(url: string): Promise<Probe> {
    try {
        return await withClient(url, inspectDatabase);
    } catch (error) {
        const failure = error instanceof Error ? error : new Error(String(error));
        // Ligação recusada em IPv4 e IPv6: o Node junta os dois erros num só, sem mensagem.
        failure.message ||= (failure as { code?: string }).code ?? "sem resposta";
        return { kind: "down", error: failure };
    }
}

async function copyBetween(fromUrl: string, toUrl: string): Promise<CopyResult> {
    const result = await withClient(fromUrl, (source) => withClient(toUrl, (target) => copyDatabase(source, target, LOCK_KEYS)));
    if (result.skipped.length) logger.warn(`Cópia da base de dados: ficou de fora o que o bot já não usa (${result.skipped.join(", ")}).`);
    return result;
}

/** Escolhe a base de dados e deixa `db` a apontar para ela. Só devolve quando houver uma utilizável. */
async function selectDatabase(): Promise<void> {
    const { databaseUrl } = runtimeConfig;
    for (let attempt = 1; ; attempt++) {
        const [primary, backup] = await Promise.all([probe(databaseUrl), backupUrl ? probe(backupUrl) : null]);
        const plan = planStart(primary, backup);
        const primaryError = primary.kind === "down" ? primary.error : null;
        const quick = attempt < START_QUICK_ATTEMPTS && !isQuotaError(primaryError);
        // Só `warn` enquanto se espera: os `error` vão para o Discord e isto pode durar dias.
        const report = attempt <= START_QUICK_ATTEMPTS || attempt % START_LOG_EVERY === 0;
        if (backup?.kind === "foreign" && report) logger.warn("DATABASE_URL_BACKUP aponta para uma base de dados com dados de outra aplicação — não é usada.");

        if ("wait" in plan) {
            const delay = quick ? START_RETRY_MS : START_WAIT_MS;
            const details = [
                primaryError && `principal, ${hostOf(databaseUrl)}: ${primaryError.message}`,
                backup?.kind === "down" && `reserva, ${hostOf(backupUrl!)}: ${backup.error.message}`,
            ].filter(Boolean).join(" · ");
            if (report) logger.warn(`O bot está à espera da base de dados: ${plan.wait}. Nova tentativa em ${delay / 1000} s.${details ? ` (${details})` : ""}`);
            await sleep(delay);
            continue;
        }
        if (plan.use === "backup") {
            if (quick) {
                logger.warn(`A base de dados principal não responde (${primaryError?.message}) — tentativa ${attempt}/${START_QUICK_ATTEMPTS} antes de passar para a reserva.`);
                await sleep(START_RETRY_MS);
                continue;
            }
            usingBackup = true;
            db = createPool(backupUrl!);
            const copiedAt = backup?.kind === "ready" ? backup.state?.copiedAt : null;
            logger.error(`A base de dados principal falhou (${primaryError?.message}). O bot está a usar a RESERVA${copiedAt ? `, com os dados de ${new Date(copiedAt).toISOString()}` : ""}.`);
            return;
        }
        if (plan.copyFirst) await copyBackupToPrimary(databaseUrl, backupUrl!);
        else if (backup?.kind === "down") logger.warn(`A base de dados de reserva não responde: ${backup.error.message}`);
        backupWasDown = backup?.kind === "down";
        return;
    }
}

/** Os dados mais recentes estão na reserva: copia-os para a principal, sem outro bot a escrever lá. */
async function copyBackupToPrimary(primaryUrl: string, sourceUrl: string): Promise<void> {
    db = createPool(sourceUrl);
    await acquireSingletonLock();
    try {
        await runMigrations(db);
        await markActive(db, { promoted: false, alone: false });
        const { tables, rows } = await copyBetween(sourceUrl, primaryUrl);
        logger.info(`Dados da reserva copiados para a base de dados principal (${tables} tabelas, ${rows} linhas).`);
    } catch (error) {
        logger.error("Falha a copiar a reserva para a base de dados principal — o bot continua na reserva.", error);
        usingBackup = true;
        copyBackFailed = true;
        return;
    }
    const previous = db;
    releaseLock();
    db = createPool(primaryUrl);
    await previous.end().catch(() => null);
}

/**
 * Mantém a reserva em dia (ou, a correr na reserva, espera que a principal volte e pede um
 * reinício: é o arranque que copia os dados de volta e troca de base).
 */
export function startDatabaseGuard(restart: () => void): void {
    const { databaseUrl } = runtimeConfig;
    if (!backupUrl) return;
    let failing = false;

    const cycle = async (): Promise<void> => {
        if (closed) return;
        let delay = PRIMARY_CHECK_MS;
        if (usingBackup) {
            if ((await probe(databaseUrl)).kind !== "down") return restart();
        } else {
            try {
                const { tables, rows, bytes } = await copyBetween(databaseUrl, backupUrl);
                delay = nextCopyDelay(bytes);
                failing = false;
                logger.info(`Reserva atualizada: ${tables} tabelas, ${rows} linhas, ${Math.ceil(bytes / 1024)} KB. Próxima cópia em ${Math.round(delay / 60_000)} min.`);
            } catch (error) {
                logger[failing ? "warn" : "error"]("Falha a atualizar a base de dados de reserva:", error);
                failing = true;
                delay = COPY_RETRY_MS;
            }
        }
        schedule(delay);
    };
    const schedule = (delay: number) => void setTimeout(() => void cycle(), delay).unref();
    schedule(!usingBackup ? FIRST_COPY_DELAY_MS : copyBackFailed ? PRIMARY_CHECK_AFTER_FAILURE_MS : PRIMARY_CHECK_MS);
}

export async function initDatabase(): Promise<void> {
    if (initPromise) return initPromise;
    initPromise = (async () => {
        await selectDatabase();
        if (!lockClient) await acquireSingletonLock();
        await runMigrations(db);
        if (backupUrl) await markActive(db, { promoted: usingBackup, alone: backupWasDown });
        const host = hostOf(usingBackup ? backupUrl! : runtimeConfig.databaseUrl);
        // Tempo de ida e volta até à BD (já com a ligação aberta) e a região da Railway: se passar
        // dos ~100 ms, o bot e a BD estão longe um do outro e os comandos ficam lentos.
        const started = performance.now();
        await db.query("SELECT 1");
        const pingMs = Math.round(performance.now() - started);
        const region = process.env.RAILWAY_REPLICA_REGION ?? process.env.RAILWAY_REGION ?? null;
        logger.info(`Base de dados ${usingBackup ? "de RESERVA" : "PostgreSQL"} pronta em ${host} (ping ${pingMs} ms${region ? ` · região ${region}` : ""})`);
    })();
    return initPromise;
}

export async function closeDatabase(): Promise<void> {
    if (closed) return;
    closed = true;
    initPromise = null;
    releaseLock();
    await db.end().catch(() => null);
}

async function runTimedQuery<T extends QueryResultRow>(text: string, values?: unknown[]) {
    const start = Date.now();
    try {
        return await db.query<T>(text, values);
    } finally {
        const elapsed = Date.now() - start;
        if (elapsed >= SLOW_QUERY_WARNING_MS) {
            logger.warn(`Query lenta (${elapsed}ms): ${text.replace(/\s+/g, " ").trim().slice(0, 120)}`);
        }
    }
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) {
    return runTimedQuery<T>(text, values);
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<T | null> {
    const result = await runTimedQuery<T>(text, values);
    return result.rows[0] ?? null;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await db.connect();
    try {
        await client.query("BEGIN");
        const result = await fn(client);
        await client.query("COMMIT");
        return result;
    } catch (err) {
        await client.query("ROLLBACK").catch(() => null);
        throw err;
    } finally {
        client.release();
    }
}
