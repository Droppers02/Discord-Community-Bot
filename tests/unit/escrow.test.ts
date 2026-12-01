import { beforeEach, describe, expect, it, vi } from "vitest";

// Apostas presas: guardadas na BD enquanto o jogo dura e devolvidas se o bot reiniciar.

const state = vi.hoisted(() => ({
    queries: [] as Array<{ text: string; values: unknown[] }>,
    rows: [] as Array<Record<string, unknown>>,
    granted: [] as Array<{ guildId: string; userId: string; amount: number; kind: string }>,
}));

vi.mock("#database", () => ({
    query: vi.fn(async (text: string, values: unknown[] = []) => {
        state.queries.push({ text, values });
        if (text.trim().startsWith("SELECT")) return { rows: state.rows, rowCount: state.rows.length };
        return { rows: [], rowCount: 1 };
    }),
    queryOne: vi.fn(async () => null),
    withTransaction: vi.fn(),
}));

vi.mock("../../src/modules/economy/economyService.js", () => ({
    grantCoins: vi.fn(async (guildId: string, userId: string, amount: number, kind: string) => {
        state.granted.push({ guildId, userId, amount, kind });
        return amount;
    }),
    formatCoins: (amount: number) => `${amount} moedas`,
}));

const { recordEscrow, releaseEscrow, noteEscrowMessage, refundInterruptedGames } = await import("../../src/modules/games/escrow.js");

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
    state.queries.length = 0;
    state.rows.length = 0;
    state.granted.length = 0;
});

describe("apostas presas", () => {
    it("guarda a aposta e liberta-a quando o jogo acaba", async () => {
        await recordEscrow("g", "u1", 100, "blackjack", { key: "s1", channelId: "c1" });
        expect(state.queries[0]!.text).toContain("INSERT INTO game_escrow");
        expect(state.queries[0]!.values.slice(0, 5)).toEqual(["s1", "u1", "g", "blackjack", 100]);
        noteEscrowMessage("s1", "m1");
        releaseEscrow("s1");
        await flush();
        expect(state.queries.map((entry) => entry.text.split(" ")[0])).toEqual(["INSERT", "UPDATE", "DELETE"]);
    });

    it("jogos sem aposta não tocam na BD", async () => {
        releaseEscrow("sem-aposta");
        noteEscrowMessage("sem-aposta", "m1");
        await flush();
        expect(state.queries).toHaveLength(0);
    });

    it("no arranque devolve tudo o que ficou preso e avisa na mensagem do jogo", async () => {
        state.rows.push(
            { session_key: "s1", user_id: "u1", guild_id: "g", game: "galo", amount: "250", channel_id: "c1", message_id: "m1" },
            { session_key: "s1", user_id: "u2", guild_id: "g", game: "galo", amount: "250", channel_id: "c1", message_id: "m1" },
            { session_key: "s2", user_id: "u3", guild_id: "g", game: "minas", amount: "40", channel_id: null, message_id: null },
        );
        const edits: Array<{ messageId: string; payload: unknown }> = [];
        const channel = { isTextBased: () => true, messages: { edit: vi.fn(async (messageId: string, payload: unknown) => edits.push({ messageId, payload })) } };
        const client = { channels: { fetch: vi.fn(async () => channel) } } as unknown as Parameters<typeof refundInterruptedGames>[0];

        const refunded = await refundInterruptedGames(client, Date.now());
        expect(refunded).toBe(3);
        expect(state.granted).toEqual([
            { guildId: "g", userId: "u1", amount: 250, kind: "bet_refund" },
            { guildId: "g", userId: "u2", amount: 250, kind: "bet_refund" },
            { guildId: "g", userId: "u3", amount: 40, kind: "bet_refund" },
        ]);
        // Cada linha sai da BD antes de a moeda voltar.
        expect(state.queries.filter((entry) => entry.text.startsWith("DELETE"))).toHaveLength(3);
        // Uma edição por jogo com mensagem (o das minas não tinha).
        expect(edits).toHaveLength(1);
        expect(edits[0]!.messageId).toBe("m1");
        expect(JSON.stringify(edits[0]!.payload)).toContain("<@u2>");
    });
});
