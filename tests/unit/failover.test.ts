import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { copyDatabase, inspectDatabase, isQuotaError, isSameDatabase, markActive, nextCopyDelay, planStart, type CopyState, type Executor, type Probe } from "../../src/database/failover.js";
import { runMigrations } from "../../src/database/migrations.js";

// Base de dados de reserva: escolha no arranque e cópia entre duas bases Postgres a sério.
// A cópia precisa de um servidor em TEST_DATABASE_URL (no CI é o serviço `postgres`); sem ele, esses
// testes são saltados. Só se mexe em bases criadas aqui, com o prefixo epa_test_.
const SERVER = process.env.TEST_DATABASE_URL;

const HOUR = 3_600_000;
const LOCK = [1, 2] as const;
const down: Probe = { kind: "down", error: new Error("em baixo") };
const empty: Probe = { kind: "empty" };
const foreign: Probe = { kind: "foreign" };
const ready = (state: Partial<CopyState> | null = {}): Probe => ({ kind: "ready", state: state && { lineage: "a", epoch: 1, copiedAt: null, aloneSince: null, ...state } });

describe("planStart", () => {
    it.each([
        ["só a principal", ready(), null, { use: "primary", copyFirst: false }],
        ["as duas iguais", ready(), ready(), { use: "primary", copyFirst: false }],
        ["as duas vazias (instalação nova)", empty, empty, { use: "primary", copyFirst: false }],
        ["principal em baixo, reserva com cópia", down, ready(), { use: "backup", copyFirst: false }],
        ["principal nova, dados na reserva", empty, ready(null), { use: "primary", copyFirst: true }],
        ["principal de volta, reserva mais recente", ready(), ready({ epoch: 2 }), { use: "primary", copyFirst: true }],
        ["as duas com dados próprios", ready({ epoch: 1, aloneSince: 5 }), ready({ epoch: 2 }), { use: "primary", copyFirst: false }],
        ["reserva de outra linhagem", ready(), ready({ lineage: "b", epoch: 9 }), { use: "primary", copyFirst: false }],
        ["reserva em baixo", ready(), down, { use: "primary", copyFirst: false }],
        ["reserva de outra aplicação", empty, foreign, { use: "primary", copyFirst: false }],
    ])("%s", (_name, primary, backup, expected) => {
        expect(planStart(primary, backup)).toEqual(expected);
    });

    it.each([
        ["sem reserva", down, null],
        ["reserva sem cópia nenhuma", down, empty],
        ["reserva de outra aplicação", down, foreign],
        ["principal vazia e a reserva não responde", empty, down],
        ["as duas em baixo", down, down],
    ])("espera em vez de arrancar vazio: %s", (_name, primary, backup) => {
        expect(planStart(primary, backup)).toHaveProperty("wait");
    });
});

describe("quota e intervalo", () => {
    it("reconhece o erro de quota da Neon", () => {
        expect(isQuotaError({ code: "53000", message: "x" })).toBe(true);
        expect(isQuotaError(new Error("Your account or project has exceeded the quota. Upgrade your plan to increase limits."))).toBe(true);
        expect(isQuotaError({ code: "53300", message: "too many connections" })).toBe(false);
        expect(isQuotaError(null)).toBe(false);
    });

    it("percebe quando os dois endereços são a mesma base", () => {
        const neon = "postgresql://u:p@ep-x.eu-west-2.aws.neon.tech/neondb?sslmode=require";
        expect(isSameDatabase(neon, "postgres://u:outra@ep-x-pooler.eu-west-2.aws.neon.tech:5432/neondb")).toBe(true);
        expect(isSameDatabase(neon, "postgresql://u:p@postgres.railway.internal:5432/railway")).toBe(false);
        expect(isSameDatabase(neon, neon.replace("/neondb", "/outra"))).toBe(false);
    });

    it("espaça as cópias de bases grandes para não gastar o tráfego do plano", () => {
        expect(nextCopyDelay(100_000)).toBe(HOUR);
        const bytes = 20 * 1024 ** 2;
        expect((30 * 24 * HOUR / nextCopyDelay(bytes)) * bytes).toBeCloseTo(2 * 1024 ** 3, -3);
        expect(nextCopyDelay(10 * 1024 ** 3)).toBe(24 * HOUR);
    });
});

describe.skipIf(!SERVER)("copyDatabase (percurso completo, por ordem)", { timeout: 60_000 }, () => {
    const names = ["principal", "reserva"].map((role) => `epa_test_${process.pid}_${role}`);
    let admin: Client;
    let primary: Client;
    let backup: Client;

    const connect = async (database: string): Promise<Client> => {
        const url = new URL(SERVER!);
        url.pathname = `/${database}`;
        const client = new Client({ connectionString: url.toString() });
        await client.connect();
        return client;
    };
    const balance = async (db: Client) => (await db.query<{ balance: string }>("SELECT balance::text FROM economy_accounts")).rows[0]!.balance;
    const tablesOf = async (db: Client) => (await db.query<{ name: string }>("SELECT relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE nspname = 'public' AND relkind = 'r' AND relname <> 'db_failover'")).rows.map((row) => row.name);
    /** A ligação ao destino cai quando a cópia chega a esta tabela. */
    const breakingAt = (db: Client, table: string): Executor => ({
        query: (text, values) => (text.includes(`json_populate_recordset(NULL::public."${table}"`) ? Promise.reject(new Error("ligação perdida")) : db.query(text, values)),
    });

    beforeAll(async () => {
        admin = new Client({ connectionString: SERVER });
        await admin.connect();
        for (const name of names) await admin.query(`CREATE DATABASE ${name} TEMPLATE template0`);
        [primary, backup] = [await connect(names[0]!), await connect(names[1]!)];
        await primary.query("BEGIN");
        await runMigrations(primary);
        await primary.query("COMMIT");
        await primary.query("INSERT INTO economy_accounts (guild_id, user_id, balance, total_earned, created_at, updated_at) VALUES ('1', '2', 9007199254740993, 5, 1, 1)");
        await primary.query("INSERT INTO audit_log (action, details, created_at) SELECT 'a' || n, jsonb_build_object('texto', $1::text, 'n', n), n FROM generate_series(1, 1203) n", ['aspas " \\ ção 🎲\nlinha']);
        await primary.query("INSERT INTO ship_polls (id, guild_id, user_a, user_b, score, name, day, created_by, created_at) VALUES ('p', '1', '2', '3', 50, 'x', 'd', '2', 1)");
        await primary.query("INSERT INTO ship_votes (poll_id, user_id, up, voted_at) VALUES ('p', '9', TRUE, 1)");
    }, 60_000);
    afterAll(async () => {
        await Promise.all([primary?.end(), backup?.end()]);
        for (const name of names) await admin.query(`DROP DATABASE IF EXISTS ${name}`);
        await admin.end();
    }, 60_000);

    it("recusa um destino em uso por outro bot (ou a própria base)", async () => {
        await markActive(primary, { promoted: false, alone: true });
        const otherBot = await connect(names[1]!);
        await otherBot.query("SELECT pg_advisory_lock($1, $2)", [...LOCK]);
        await expect(copyDatabase(primary, backup, LOCK)).rejects.toThrow("a ser usado");
        await otherBot.end();
    });

    it("se a primeira cópia falhar a meio, a base nova continua vazia", async () => {
        await expect(copyDatabase(primary, breakingAt(backup, "ship_polls"), LOCK)).rejects.toThrow("ligação perdida");
        expect(await inspectDatabase(backup)).toEqual({ kind: "empty" });
    });

    it("copia tudo sem perder precisão e os ids continuam a seguir", async () => {
        const result = await copyDatabase(primary, backup, LOCK);
        const tables = await tablesOf(primary);
        expect(result.skipped).toEqual([]);
        for (const name of tables) {
            const sql = `SELECT md5(COALESCE(string_agg(t::text, '|' ORDER BY t::text), '')) AS hash FROM ${name} t`;
            expect((await backup.query(sql)).rows, name).toEqual((await primary.query(sql)).rows);
        }
        expect(await balance(backup)).toBe("9007199254740993");
        const { rows } = await backup.query<{ id: string }>("INSERT INTO audit_log (action, created_at) VALUES ('novo', 1) RETURNING id");
        expect(Number(rows[0]!.id)).toBe(1204);

        const [a, b] = [await inspectDatabase(primary), await inspectDatabase(backup)];
        expect(a).toMatchObject({ kind: "ready", state: { aloneSince: null } });
        expect(a.kind === "ready" && b.kind === "ready" && a.state?.lineage === b.state?.lineage).toBe(true);
    });

    it("uma cópia de rotina que falhe a meio não estraga a cópia anterior", async () => {
        await primary.query("UPDATE economy_accounts SET balance = 7");
        await primary.query("DELETE FROM ship_polls");
        await expect(copyDatabase(primary, breakingAt(backup, "economy_accounts"), LOCK)).rejects.toThrow("ligação perdida");
        expect((await backup.query("SELECT 1 FROM ship_votes")).rowCount).toBe(1);
        expect(await balance(backup)).toBe("9007199254740993");
    });

    it("repetir a cópia atualiza e apaga o que já não existe", async () => {
        await copyDatabase(primary, backup, LOCK);
        expect(await balance(backup)).toBe("7");
        expect((await backup.query("SELECT 1 FROM ship_votes")).rowCount).toBe(0);
    });

    it("ida e volta: o que se fez na reserva regressa à principal", async () => {
        await markActive(backup, { promoted: true, alone: false });
        await backup.query("UPDATE economy_accounts SET balance = 42");
        expect(planStart(await inspectDatabase(primary), await inspectDatabase(backup))).toEqual({ use: "primary", copyFirst: true });
        // A cópia de rotina no sentido errado apagava os dados novos: tem de ser recusada.
        await expect(copyDatabase(primary, backup, LOCK)).rejects.toThrow("mais recentes");
        await copyDatabase(backup, primary, LOCK);
        expect(await balance(primary)).toBe("42");
        expect(planStart(await inspectDatabase(primary), await inspectDatabase(backup))).toEqual({ use: "primary", copyFirst: false });
    });

    it("não escreve por cima de dados que não são uma cópia", async () => {
        await backup.query("ALTER TABLE db_failover RENAME TO guardada");
        await primary.query("UPDATE economy_accounts SET balance = 1");
        await expect(copyDatabase(primary, backup, LOCK)).rejects.toThrow("não são uma cópia");
        await backup.query("ALTER TABLE guardada RENAME TO db_failover");
        expect(await balance(backup)).toBe("42");
    });

    it("uma principal esvaziada não apaga a reserva", async () => {
        await primary.query((await tablesOf(primary)).map((name) => `DELETE FROM ${name}`).join("; "));
        await expect(copyDatabase(primary, backup, LOCK)).rejects.toThrow("vazia");
        expect(await balance(backup)).toBe("42");
    });

    it("reconhece uma base de dados de outra aplicação", async () => {
        await backup.query("DELETE FROM schema_migrations");
        expect(await inspectDatabase(backup)).toEqual({ kind: "foreign" });
    });
});
