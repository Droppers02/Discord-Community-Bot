import type { Client } from "discord.js";
import { query } from "#database";
import { COLORS } from "../../lib/branding.js";
import { buildContainer } from "../../lib/containers.js";
import { t } from "../../lib/i18n.js";
import { logger } from "../../lib/logger.js";
import { formatCoins, grantCoins } from "../economy/economyService.js";

// Apostas presas em jogos a decorrer. Os jogos vivem em memória e a aposta sai da carteira
// quando o jogo começa — por isso cada aposta fica também na BD até o jogo acabar. Se o bot
// reiniciar a meio (cada deploy reinicia-o), o que lá ficou é devolvido: ao encerrar, se der
// tempo, e sempre no arranque seguinte. A mensagem do jogo passa a dizer que foi interrompido.

/** Momento em que este processo arrancou: no arranque só se devolve o que é anterior. */
export const BOOT_AT = Date.now();

export interface EscrowHold {
    /** Id do jogo (o mesmo da sessão). */
    key: string;
    channelId: string | null;
    /** Mensagem do jogo, se já existir (nos desafios aceites, a do desafio). */
    messageId?: string | null;
}

interface EscrowRow {
    session_key: string;
    user_id: string;
    guild_id: string;
    game: string;
    amount: string | number;
    channel_id: string | null;
    message_id: string | null;
}

/** Jogos deste processo com aposta na BD (evita uma escrita por cada jogo sem aposta). */
const held = new Set<string>();

export async function recordEscrow(guildId: string, userId: string, amount: number, game: string, hold: EscrowHold): Promise<void> {
    held.add(hold.key);
    await query(
        `INSERT INTO game_escrow (session_key, user_id, guild_id, game, amount, channel_id, message_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (session_key, user_id) DO UPDATE SET amount = game_escrow.amount + EXCLUDED.amount,
             message_id = COALESCE(EXCLUDED.message_id, game_escrow.message_id)`,
        [hold.key, userId, guildId, game, amount, hold.channelId, hold.messageId ?? null, Date.now()],
    ).catch((error) => logger.warn(`Apostas: falha a guardar a aposta de ${userId} (${game}):`, error));
}

/** Liga a aposta à mensagem do jogo (para a poder editar se o jogo for interrompido). */
export function noteEscrowMessage(key: string, messageId: string | null | undefined): void {
    if (!messageId || !held.has(key)) return;
    void query("UPDATE game_escrow SET message_id = $2 WHERE session_key = $1", [key, messageId])
        .catch((error) => logger.warn("Apostas: falha a ligar a aposta à mensagem:", error));
}

/** O jogo acabou (pagou, devolveu ou perdeu): a aposta já não está presa. */
export function releaseEscrow(key: string): void {
    if (!held.delete(key)) return;
    void query("DELETE FROM game_escrow WHERE session_key = $1", [key])
        .catch((error) => logger.warn("Apostas: falha a libertar a aposta:", error));
}

/**
 * Devolve todas as apostas presas criadas antes de `before` e avisa nas mensagens dos jogos.
 * Cada linha sai da BD antes de a moeda voltar — nunca se devolve duas vezes.
 */
export async function refundInterruptedGames(client: Client, before: number): Promise<number> {
    const result = await query<EscrowRow>("SELECT session_key, user_id, guild_id, game, amount, channel_id, message_id FROM game_escrow WHERE created_at < $1", [before]);
    const sessions = new Map<string, { channelId: string | null; messageId: string | null; refunds: Array<{ userId: string; amount: number }> }>();
    let refunded = 0;
    for (const row of result.rows) {
        const deleted = await query("DELETE FROM game_escrow WHERE session_key = $1 AND user_id = $2", [row.session_key, row.user_id]);
        if (!deleted.rowCount) continue;
        held.delete(row.session_key);
        const amount = Number(row.amount);
        try {
            await grantCoins(row.guild_id, row.user_id, amount, "bet_refund", row.game);
        } catch (error) {
            logger.error(`Apostas: falha a devolver ${amount} a ${row.user_id} (servidor ${row.guild_id}, jogo ${row.game}) — devolver à mão:`, error);
            continue;
        }
        refunded++;
        const entry = sessions.get(row.session_key) ?? { channelId: row.channel_id, messageId: row.message_id, refunds: [] };
        entry.refunds.push({ userId: row.user_id, amount });
        sessions.set(row.session_key, entry);
    }

    await Promise.all([...sessions.values()].map(async (entry) => {
        if (!entry.channelId || !entry.messageId) return;
        const channel = await client.channels.fetch(entry.channelId).catch(() => null);
        if (!channel?.isTextBased() || !("messages" in channel)) return;
        const lines = entry.refunds.map((refund) => `• <@${refund.userId}> — ${formatCoins(refund.amount)}`);
        await channel.messages.edit(entry.messageId, {
            components: [buildContainer({
                color: COLORS.neutral,
                title: `🛑 ${t("Jogo interrompido")}`,
                description: [t("O bot reiniciou a meio deste jogo. As apostas voltaram para as carteiras:"), ...lines].join("\n"),
            })],
            allowedMentions: { parse: [] },
        }).catch(() => null);
    }));
    return refunded;
}
