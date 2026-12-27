import { randomUUID } from "node:crypto";
import { runMigrations } from "./migrations.js";

// ─── Duas bases de dados: a principal e a de reserva ─────────────────────────
// O bot trabalha sempre só numa. A principal é copiada inteira para a reserva de tempos a
// tempos; se a principal falhar (quota esgotada, em baixo), o arranque passa para a reserva, e
// quando ela voltar os dados novos são copiados de volta antes de a usar outra vez.
//
// Duas regras protegem os dados:
//  1. nunca arrancar numa base vazia quando a que tem os dados está em baixo — espera-se;
//  2. nunca escrever por cima de uma base que não esteja vazia ou não seja uma cópia desta.

export type Executor = { query: (text: string, values?: unknown[]) => Promise<unknown> };
type Rows<T> = { rows: T[] };

export interface CopyState {
    /** Igual nas duas bases quando uma é cópia da outra. */
    lineage: string;
    /** Sobe cada vez que o bot arranca na reserva: a base com o número maior tem os dados novos. */
    epoch: number;
    copiedAt: number | null;
    /** A principal trabalhou sem conseguir ver a reserva, desde esta data. */
    aloneSince: number | null;
}

export type Probe =
    | { kind: "down"; error: Error }
    | { kind: "empty" }
    /** Tem dados, mas não são do EPA BOTCHI. */
    | { kind: "foreign" }
    | { kind: "ready"; state: CopyState | null };

export type StartPlan = { wait: string } | { use: "primary" | "backup"; copyFirst: boolean };

const STATE_TABLE = "db_failover";
/** Migração que só existe neste bot: distingue a base dele das dos outros bots, que são parecidas. */
const OWN_MIGRATION = "2026-11-03-v3-import-legacy-progress";
const COPY_BATCH_ROWS = 500;

const HOUR_MS = 3_600_000;
const MONTH_MS = 30 * 24 * HOUR_MS;
/** Tráfego máximo gasto em cópias por mês (os planos grátis da Neon e da Supabase dão 5 GB). */
const COPY_BYTES_PER_MONTH = 2 * 1024 ** 3;

/** A Neon recusa as ligações com este código quando a quota do plano acaba. */
export function isQuotaError(error: unknown): boolean {
    const { code, message } = (error ?? {}) as { code?: string; message?: string };
    return code === "53000" || /exceeded the .*quota/i.test(message ?? "");
}

/** Os dois endereços vão dar à mesma base de dados? (O sufixo `-pooler` da Neon é outra porta para a mesma.) */
export function isSameDatabase(a: string, b: string): boolean {
    const target = (raw: string) => {
        try {
            const url = new URL(raw);
            return `${url.hostname.toLowerCase().replace("-pooler.", ".")}:${url.port || 5432}${url.pathname}`;
        } catch {
            return raw;
        }
    };
    return target(a) === target(b);
}

/** Em que base arrancar, só a partir do que se viu nas duas. */
export function planStart(primary: Probe, backup: Probe | null): StartPlan {
    if (!backup) return primary.kind === "down" ? { wait: "a base de dados não responde" } : { use: "primary", copyFirst: false };

    if (primary.kind === "down") {
        if (backup.kind === "ready") return { use: "backup", copyFirst: false };
        return { wait: backup.kind === "down" ? "nenhuma das duas bases de dados responde" : "a principal não responde e a reserva ainda não tem uma cópia dos dados" };
    }
    if (primary.kind === "empty") {
        if (backup.kind === "down") return { wait: "a principal está vazia e a reserva (que pode ter os dados) não responde" };
        return { use: "primary", copyFirst: backup.kind === "ready" };
    }

    const ours = primary.kind === "ready" ? primary.state : null;
    const theirs = backup.kind === "ready" ? backup.state : null;
    const backupIsNewer = Boolean(ours && theirs && ours.lineage === theirs.lineage && theirs.epoch > ours.epoch);
    return { use: "primary", copyFirst: backupIsNewer && !ours?.aloneSince };
}

/** Intervalo até à próxima cópia: de hora a hora, ou mais espaçado se a base for grande. */
export function nextCopyDelay(bytes: number): number {
    return Math.min(24 * HOUR_MS, Math.max(HOUR_MS, (bytes / COPY_BYTES_PER_MONTH) * MONTH_MS));
}

function quoteIdent(name: string): string {
    return `"${name.replaceAll('"', '""')}"`;
}

async function rowsOf<T>(db: Executor, text: string, values?: unknown[]): Promise<T[]> {
    return ((await db.query(text, values)) as Rows<T>).rows;
}

/** Tabelas do bot, com as que têm chaves estrangeiras no fim. */
async function listTables(db: Executor): Promise<string[]> {
    // shortcut: só ordena um nível de chaves estrangeiras (hoje só ship_votes → ship_polls); com
    // cadeias maiores a cópia falha e é desfeita — ordenar por dependências nessa altura.
    const rows = await rowsOf<{ name: string }>(db, `
        SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> $1
        ORDER BY (SELECT count(*) FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'f'), c.relname
    `, [STATE_TABLE]);
    return rows.map((row) => row.name);
}

/** Colunas de cada tabela, numa só ida à base de dados. */
async function listColumns(db: Executor): Promise<Map<string, Array<{ name: string; serial: boolean }>>> {
    const rows = await rowsOf<{ table: string; name: string; serial: boolean }>(db, `
        SELECT table_name AS table, column_name AS name, COALESCE(column_default LIKE 'nextval(%', FALSE) AS serial
        FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position
    `);
    return Map.groupBy(rows, (row) => row.table);
}

async function tableExists(db: Executor, table: string): Promise<boolean> {
    const [row] = await rowsOf<{ found: boolean }>(db, "SELECT to_regclass($1) IS NOT NULL AS found", [`public.${table}`]);
    return Boolean(row?.found);
}

/** Das `listTables`, as que têm alguma linha (pela mesma ordem). */
async function listFilledTables(db: Executor): Promise<string[]> {
    const tables = await listTables(db);
    if (tables.length === 0) return [];
    const rows = await rowsOf<{ index: number }>(db, tables.map((table, index) => `SELECT ${index} AS index WHERE EXISTS (SELECT 1 FROM public.${quoteIdent(table)})`).join(" UNION ALL "));
    const filled = new Set(rows.map((row) => row.index));
    return tables.filter((_table, index) => filled.has(index));
}

async function readState(db: Executor): Promise<CopyState | null> {
    if (!(await tableExists(db, STATE_TABLE))) return null;
    const [row] = await rowsOf<{ lineage: string; epoch: string; copied_at: string | null; alone_since: string | null }>(db, `SELECT lineage, epoch, copied_at, alone_since FROM ${STATE_TABLE} WHERE id = 1`);
    if (!row) return null;
    return {
        lineage: row.lineage,
        epoch: Number(row.epoch),
        copiedAt: row.copied_at === null ? null : Number(row.copied_at),
        aloneSince: row.alone_since === null ? null : Number(row.alone_since),
    };
}

async function writeState(db: Executor, state: CopyState): Promise<void> {
    await db.query(`
        CREATE TABLE IF NOT EXISTS ${STATE_TABLE} (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            lineage TEXT NOT NULL,
            epoch BIGINT NOT NULL,
            copied_at BIGINT,
            alone_since BIGINT
        )
    `);
    await db.query(
        `INSERT INTO ${STATE_TABLE} (id, lineage, epoch, copied_at, alone_since) VALUES (1, $1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET lineage = $1, epoch = $2, copied_at = $3, alone_since = $4`,
        [state.lineage, state.epoch, state.copiedAt, state.aloneSince],
    );
}

/** O que há nesta base de dados (já ligada). */
export async function inspectDatabase(db: Executor): Promise<Probe> {
    if ((await listFilledTables(db)).length === 0) return { kind: "empty" };
    const own = (await tableExists(db, "schema_migrations"))
        && (await rowsOf(db, "SELECT 1 FROM schema_migrations WHERE id = $1", [OWN_MIGRATION])).length > 0;
    return own ? { kind: "ready", state: await readState(db) } : { kind: "foreign" };
}

/** Marca a base em que o bot vai trabalhar. `promoted`: a reserva a assumir o lugar da principal. */
export async function markActive(db: Executor, { promoted, alone }: { promoted: boolean; alone: boolean }): Promise<CopyState> {
    const current = await readState(db);
    const state: CopyState = {
        lineage: current?.lineage ?? randomUUID(),
        epoch: (current?.epoch ?? 1) + (promoted ? 1 : 0),
        copiedAt: current?.copiedAt ?? null,
        aloneSince: current?.aloneSince ?? (alone ? Date.now() : null),
    };
    await writeState(db, state);
    return state;
}

async function copyTable(source: Executor, target: Executor, table: string, columns: string[]): Promise<{ rows: number; bytes: number }> {
    const name = `public.${quoteIdent(table)}`;
    const list = columns.map(quoteIdent).join(", ");
    let rows = 0;
    let bytes = 0;
    // As linhas viajam como JSON em texto: é o Postgres que converte os tipos dos dois lados, e os
    // BIGINT não passam pelos números do JavaScript.
    await source.query(`DECLARE copia NO SCROLL CURSOR FOR SELECT row_to_json(t)::text AS line FROM ${name} t`);
    for (;;) {
        const batch = await rowsOf<{ line: string }>(source, `FETCH ${COPY_BATCH_ROWS} FROM copia`);
        if (batch.length === 0) break;
        const payload = `[${batch.map((row) => row.line).join(",")}]`;
        const [result] = await rowsOf<{ total: number }>(target, `
            WITH novas AS (
                INSERT INTO ${name} (${list}) SELECT ${list} FROM json_populate_recordset(NULL::${name}, $1::json) RETURNING 1
            ) SELECT count(*)::int AS total FROM novas
        `, [payload]);
        if (result?.total !== batch.length) throw new Error(`cópia incompleta de ${table}: ${result?.total ?? 0} de ${batch.length} linhas`);
        rows += batch.length;
        bytes += Buffer.byteLength(payload);
    }
    await source.query("CLOSE copia");
    return { rows, bytes };
}

export interface CopyResult {
    tables: number;
    rows: number;
    bytes: number;
    /** O que existe na origem e o esquema atual não conhece (não foi copiado). */
    skipped: string[];
}

/**
 * Copia tudo da base em uso para a outra, numa só transação: ou fica a cópia completa, ou o destino
 * fica como estava. `lockKeys` é o lock de instância do bot — tê-lo no destino garante que nenhum
 * bot o está a usar e que os dois endereços não são a mesma base.
 */
export async function copyDatabase(source: Executor, target: Executor, lockKeys: readonly [number, number]): Promise<CopyResult> {
    const result: CopyResult = { tables: 0, rows: 0, bytes: 0, skipped: [] };
    await source.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    try {
        const state = await readState(source);
        const filled = await listFilledTables(source);
        if (!state || filled.length === 0) throw new Error("a base de origem está vazia — cópia recusada");

        await target.query("BEGIN");
        try {
            const [lock] = await rowsOf<{ locked: boolean }>(target, "SELECT pg_try_advisory_xact_lock($1, $2) AS locked", [...lockKeys]);
            if (!lock?.locked) throw new Error("o destino está a ser usado por um bot (ou é a mesma base de dados da origem)");
            const stale = await listFilledTables(target);
            if (stale.length > 0) {
                const known = await readState(target);
                if (known?.lineage !== state.lineage) throw new Error("o destino tem dados que não são uma cópia desta base — não lhes toco. Se não fazem falta, usa uma base de dados vazia");
                if (known.epoch > state.epoch) throw new Error("o destino tem dados mais recentes, de quando esta base esteve em baixo — não lhes toco");
            }

            // Dentro da transação: se a cópia falhar, uma base nova volta a ficar vazia.
            await runMigrations(target);
            // Só as tabelas com linhas: quase todas estão vazias, e assim a reserva trabalha segundos.
            // DELETE e não TRUNCATE, que recriava os ficheiros de todas; as que dependem de outras primeiro.
            // (Relê-se depois das migrações, que numa base nova já lá deixam linhas.)
            for (const table of (await listFilledTables(target)).reverse()) await target.query(`DELETE FROM public.${quoteIdent(table)}`);

            const [sourceColumns, targetColumns] = [await listColumns(source), await listColumns(target)];
            for (const table of filled) {
                const known = targetColumns.get(table)?.map((column) => column.name);
                if (!known) {
                    result.skipped.push(table);
                    continue;
                }
                const columns = sourceColumns.get(table)!.map((column) => column.name);
                result.skipped.push(...columns.filter((name) => !known.includes(name)).map((name) => `${table}.${name}`));
                const copied = await copyTable(source, target, table, columns.filter((name) => known.includes(name)));
                result.tables++;
                result.rows += copied.rows;
                result.bytes += copied.bytes;
            }
            for (const [table, columns] of targetColumns) {
                const qualified = `public.${quoteIdent(table)}`;
                for (const { name } of columns.filter((column) => column.serial)) {
                    await target.query(`SELECT setval(pg_get_serial_sequence($1, $2), (SELECT COALESCE(max(${quoteIdent(name)}), 0) + 1 FROM ${qualified}), FALSE)`, [qualified, name]);
                }
            }
            await writeState(target, { ...state, copiedAt: Date.now(), aloneSince: null });
            await target.query("COMMIT");
        } catch (error) {
            await target.query("ROLLBACK").catch(() => null);
            throw error;
        }
    } finally {
        await source.query("ROLLBACK").catch(() => null);
    }
    // As duas voltaram a estar iguais.
    await source.query(`UPDATE ${STATE_TABLE} SET alone_since = NULL WHERE alone_since IS NOT NULL`);
    return result;
}
