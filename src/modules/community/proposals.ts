import { ButtonBuilder, ButtonStyle } from "discord.js";
import { COLORS } from "../../lib/branding.js";
import { buildContainer, row } from "../../lib/containers.js";
import { CV2_FLAG } from "../../lib/discord.js";
import { t } from "../../lib/i18n.js";
import { getFriendship, marriageOf, requestFriend } from "../../repositories/socialRepository.js";

// Pedidos de amizade e de casamento: a mensagem com os botões Aceitar/Recusar (tratados em
// responders/social.ts). Usados pelo /amigos, pelo /casamento e pelos botões do /ship.

type Proposal = { ok: true; payload: { components: ReturnType<typeof buildContainer>[]; flags: typeof CV2_FLAG; allowedMentions: { users: string[] } } } | { ok: false; error: string };

export async function friendRequestProposal(guildId: string, fromId: string, toId: string): Promise<Proposal> {
    const existing = await getFriendship(guildId, fromId, toId);
    if (existing?.status === "accepted") return { ok: false, error: t("Já são amigos. 💛") };
    if (existing?.status === "pending" && existing.requester_id === fromId) return { ok: false, error: t("Já enviaste um pedido a {user}.", { user: `<@${toId}>` }) };
    if (!existing) await requestFriend(guildId, fromId, toId);
    return {
        ok: true,
        payload: {
            components: [buildContainer({
                color: COLORS.primary,
                description: `🤝 ${t("{from} quer ser amigo(a) de {to}!", { from: `<@${fromId}>`, to: `<@${toId}>` })}`,
                rows: [row(
                    new ButtonBuilder().setCustomId(`friend/accept/${fromId}/${toId}`).setLabel(t("Aceitar")).setStyle(ButtonStyle.Success),
                    new ButtonBuilder().setCustomId(`friend/decline/${fromId}/${toId}`).setLabel(t("Recusar")).setStyle(ButtonStyle.Secondary),
                )],
            })],
            flags: CV2_FLAG,
            allowedMentions: { users: [toId] },
        },
    };
}

export async function marriageProposal(guildId: string, fromId: string, toId: string): Promise<Proposal> {
    const mine = await marriageOf(guildId, fromId);
    if (mine) return { ok: false, error: t("Já estás casado(a) com {user}!", { user: `<@${mine.partner}>` }) };
    if (await marriageOf(guildId, toId)) return { ok: false, error: t("{user} já está casado(a).", { user: `<@${toId}>` }) };
    return {
        ok: true,
        payload: {
            components: [buildContainer({
                color: COLORS.danger,
                title: `💍 ${t("Pedido de casamento!")}`,
                description: t("{from} ajoelhou-se e pediu {to} em casamento! 💐\n{to}, aceitas?", { from: `<@${fromId}>`, to: `<@${toId}>` }),
                rows: [row(
                    new ButtonBuilder().setCustomId(`marry/accept/${fromId}/${toId}`).setLabel(t("Sim, aceito!")).setEmoji("💍").setStyle(ButtonStyle.Success),
                    new ButtonBuilder().setCustomId(`marry/decline/${fromId}/${toId}`).setLabel(t("Não…")).setStyle(ButtonStyle.Secondary),
                )],
            })],
            flags: CV2_FLAG,
            allowedMentions: { users: [toId] },
        },
    };
}
