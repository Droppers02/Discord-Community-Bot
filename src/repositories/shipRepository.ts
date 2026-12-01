import { query, queryOne } from "#database";
import { sortedPair, type PairActivity, type VoteChoice } from "../modules/games/shipLogic.js";

// /ship: votações (sobrevivem a reinícios), percentagens forçadas do dia, quem não quer ser
// shippado, estatísticas para as conquistas, casal do dia e o ranking dos casais.

export interface ShipPoll {
    id: string;
    guild_id: string;
    user_a: string;
    user_b: string;
    score: number;
    name: string;
    day: string;
}

export async function createPoll(poll: ShipPoll & { created_by: string }): Promise<void> {
    await query(
        "INSERT INTO ship_polls (id, guild_id, user_a, user_b, score, name, day, created_by, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
        [poll.id, poll.guild_id, poll.user_a, poll.user_b, poll.score, poll.name, poll.day, poll.created_by, Date.now()],
    );
}

export async function getPoll(id: string): Promise<ShipPoll | null> {
    const row = await queryOne<Record<string, unknown>>("SELECT id, guild_id, user_a, user_b, score, name, day FROM ship_polls WHERE id = $1", [id]);
    if (!row) return null;
    return { id: String(row.id), guild_id: String(row.guild_id), user_a: String(row.user_a), user_b: String(row.user_b), score: Number(row.score), name: String(row.name), day: String(row.day) };
}

export async function currentVote(pollId: string, userId: string): Promise<VoteChoice | null> {
    const row = await queryOne<{ up: boolean }>("SELECT up FROM ship_votes WHERE poll_id = $1 AND user_id = $2", [pollId, userId]);
    return row ? (row.up ? "up" : "down") : null;
}

export async function setVote(pollId: string, userId: string, vote: VoteChoice | null): Promise<void> {
    if (vote === null) {
        await query("DELETE FROM ship_votes WHERE poll_id = $1 AND user_id = $2", [pollId, userId]);
        return;
    }
    await query(
        `INSERT INTO ship_votes (poll_id, user_id, up, voted_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (poll_id, user_id) DO UPDATE SET up = EXCLUDED.up, voted_at = EXCLUDED.voted_at`,
        [pollId, userId, vote === "up", Date.now()],
    );
}

export async function pollVoters(pollId: string): Promise<{ up: string[]; down: string[] }> {
    const result = await query<{ user_id: string; up: boolean }>("SELECT user_id, up FROM ship_votes WHERE poll_id = $1 ORDER BY voted_at", [pollId]);
    return {
        up: result.rows.filter((row) => row.up).map((row) => row.user_id),
        down: result.rows.filter((row) => !row.up).map((row) => row.user_id),
    };
}

// ─── Percentagem forçada (dura o dia) ────────────────────────────────────────

export async function getOverride(guildId: string, a: string, b: string, day: string): Promise<number | null> {
    const [x, y] = sortedPair(a, b);
    const row = await queryOne<{ score: number }>("SELECT score FROM ship_overrides WHERE guild_id = $1 AND user_a = $2 AND user_b = $3 AND day = $4", [guildId, x, y, day]);
    return row ? Number(row.score) : null;
}

export async function setOverride(guildId: string, a: string, b: string, day: string, score: number, setBy: string): Promise<void> {
    const [x, y] = sortedPair(a, b);
    await query(
        `INSERT INTO ship_overrides (guild_id, user_a, user_b, day, score, set_by, set_at) VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (guild_id, user_a, user_b, day) DO UPDATE SET score = EXCLUDED.score, set_by = EXCLUDED.set_by, set_at = EXCLUDED.set_at`,
        [guildId, x, y, day, score, setBy, Date.now()],
    );
}

// ─── Privacidade ─────────────────────────────────────────────────────────────

/** Dos ids dados, os que pediram para não entrar em ships. */
export async function optedOutAmong(guildId: string, userIds: string[]): Promise<Set<string>> {
    if (!userIds.length) return new Set();
    const result = await query<{ user_id: string }>("SELECT user_id FROM ship_optouts WHERE guild_id = $1 AND user_id = ANY($2)", [guildId, userIds]);
    return new Set(result.rows.map((row) => row.user_id));
}

export async function setOptOut(guildId: string, userId: string, optOut: boolean): Promise<void> {
    if (optOut) {
        await query("INSERT INTO ship_optouts (guild_id, user_id, created_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [guildId, userId, Date.now()]);
    } else {
        await query("DELETE FROM ship_optouts WHERE guild_id = $1 AND user_id = $2", [guildId, userId]);
    }
}

// ─── Estatísticas (conquistas) ───────────────────────────────────────────────

export async function bumpShipStats(guildId: string, requesterId: string | null, perfectIds: string[]): Promise<void> {
    if (requesterId) {
        await query(
            "INSERT INTO ship_stats (guild_id, user_id, ships) VALUES ($1, $2, 1) ON CONFLICT (guild_id, user_id) DO UPDATE SET ships = ship_stats.ships + 1",
            [guildId, requesterId],
        );
    }
    for (const userId of perfectIds) {
        await query(
            "INSERT INTO ship_stats (guild_id, user_id, perfect_matches) VALUES ($1, $2, 1) ON CONFLICT (guild_id, user_id) DO UPDATE SET perfect_matches = ship_stats.perfect_matches + 1",
            [guildId, userId],
        );
    }
}

// ─── Dados reais (EPA Wrapped) ───────────────────────────────────────────────

/** Tempo juntos em voz e respostas/menções de um ao outro, nos meses dados ("AAAA-MM"). */
export async function pairActivity(guildId: string, a: string, b: string, months: string[]): Promise<PairActivity> {
    const [x, y] = sortedPair(a, b);
    const row = await queryOne<{ voice: string; talk: string }>(
        `SELECT
            (SELECT COALESCE(SUM(seconds), 0) FROM voice_pairs WHERE guild_id = $1 AND user_a = $2 AND user_b = $3 AND month = ANY($4)) AS voice,
            (SELECT COALESCE(SUM(count), 0) FROM wrapped_counts WHERE guild_id = $1 AND kind = 'talk' AND month = ANY($4)
                AND ((user_id = $2 AND key = $3) OR (user_id = $3 AND key = $2))) AS talk`,
        [guildId, x, y, months],
    );
    return { voiceSeconds: Number(row?.voice ?? 0), interactions: Number(row?.talk ?? 0) };
}

/** Quem escreveu ou esteve em voz desde `sinceDay` (os mais ativos primeiro). */
export async function activeMemberIds(guildId: string, sinceDay: string, limit: number): Promise<string[]> {
    const result = await query<{ user_id: string }>(
        `SELECT user_id FROM member_activity WHERE guild_id = $1 AND day >= $2 AND (messages > 0 OR voice_seconds > 0)
         GROUP BY user_id ORDER BY SUM(messages) + SUM(voice_seconds) / 60 DESC LIMIT $3`,
        [guildId, sinceDay, limit],
    );
    return result.rows.map((row) => row.user_id);
}

// ─── Casal do dia ────────────────────────────────────────────────────────────

export interface ShipDaily { user_a: string; user_b: string; posted_at: number | null }

export async function getDaily(guildId: string, day: string): Promise<ShipDaily | null> {
    const row = await queryOne<Record<string, unknown>>("SELECT user_a, user_b, posted_at FROM ship_daily WHERE guild_id = $1 AND day = $2", [guildId, day]);
    return row ? { user_a: String(row.user_a), user_b: String(row.user_b), posted_at: row.posted_at === null ? null : Number(row.posted_at) } : null;
}

/** Guarda o casal do dia (o primeiro a ser escolhido fica) e devolve o que ficou. */
export async function saveDaily(guildId: string, day: string, a: string, b: string): Promise<ShipDaily> {
    const [x, y] = sortedPair(a, b);
    await query("INSERT INTO ship_daily (guild_id, day, user_a, user_b) VALUES ($1, $2, $3, $4) ON CONFLICT (guild_id, day) DO NOTHING", [guildId, day, x, y]);
    return (await getDaily(guildId, day)) ?? { user_a: x, user_b: y, posted_at: null };
}

/** Marca o casal do dia como publicado. Devolve false se outro processo já o fez. */
export async function claimDailyPost(guildId: string, day: string): Promise<boolean> {
    const result = await query("UPDATE ship_daily SET posted_at = $3 WHERE guild_id = $1 AND day = $2 AND posted_at IS NULL", [guildId, day, Date.now()]);
    return (result.rowCount ?? 0) > 0;
}

// ─── Ranking ─────────────────────────────────────────────────────────────────

export interface CoupleRank { user_a: string; user_b: string; ups: number; downs: number; best: number; ships: number }

/** Os casais mais aprovados pelo servidor (votos de pessoas diferentes, em todos os ships do par). */
export async function topCouples(guildId: string, limit = 10): Promise<CoupleRank[]> {
    const result = await query<Record<string, unknown>>(
        `SELECT p.user_a, p.user_b,
                COUNT(DISTINCT v.user_id) FILTER (WHERE v.up) AS ups,
                COUNT(DISTINCT v.user_id) FILTER (WHERE NOT v.up) AS downs,
                MAX(p.score) AS best,
                COUNT(DISTINCT p.id) AS ships
         FROM ship_polls p JOIN ship_votes v ON v.poll_id = p.id
         WHERE p.guild_id = $1 AND p.user_a <> p.user_b
         GROUP BY p.user_a, p.user_b
         ORDER BY COUNT(DISTINCT v.user_id) FILTER (WHERE v.up) - COUNT(DISTINCT v.user_id) FILTER (WHERE NOT v.up) DESC,
                  COUNT(DISTINCT v.user_id) FILTER (WHERE v.up) DESC, MAX(p.score) DESC
         LIMIT $2`,
        [guildId, limit],
    );
    return result.rows.map((row) => ({
        user_a: String(row.user_a),
        user_b: String(row.user_b),
        ups: Number(row.ups),
        downs: Number(row.downs),
        best: Number(row.best),
        ships: Number(row.ships),
    }));
}

// ─── Limpeza ─────────────────────────────────────────────────────────────────

/** Votações sem votos ao fim de 30 dias, tudo o resto ao fim de 400; forçados e casais do dia antigos. */
export async function pruneShipData(now: number, oldDay: string): Promise<void> {
    await query("DELETE FROM ship_polls p WHERE created_at < $1 AND NOT EXISTS (SELECT 1 FROM ship_votes v WHERE v.poll_id = p.id)", [now - 30 * 86_400_000]);
    await query("DELETE FROM ship_polls WHERE created_at < $1", [now - 400 * 86_400_000]);
    await query("DELETE FROM ship_overrides WHERE day < $1", [oldDay]);
    await query("DELETE FROM ship_daily WHERE day < $1", [oldDay]);
}
