import { randomUUID } from "node:crypto";
import {
    AttachmentBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
    MessageFlags,
    PermissionFlagsBits,
    type APIMessageTopLevelComponent,
    type ButtonInteraction,
    type ChatInputCommandInteraction,
    type Guild,
    type GuildMember,
    type Message,
    type UserContextMenuCommandInteraction,
} from "discord.js";
import { createContainer, createMediaGallery, Separator, type ContainerPlusBuilder } from "@magicyan/discord";
import { COLORS } from "../../lib/branding.js";
import { buildContainer, errorContainer, row } from "../../lib/containers.js";
import { CV2_FLAG, hasSuperAdminAccess } from "../../lib/discord.js";
import { t } from "../../lib/i18n.js";
import { logger } from "../../lib/logger.js";
import { timestamp } from "../../lib/time.js";
import { ensureGuildConfig } from "../../repositories/guildConfigRepository.js";
import {
    activeMemberIds,
    bumpShipStats,
    createPoll,
    currentVote,
    getDaily,
    getOverride,
    getPoll,
    optedOutAmong,
    pairActivity,
    pollVoters,
    saveDaily,
    setOverride,
    setVote,
    topCouples,
    type ShipPoll,
} from "../../repositories/shipRepository.js";
import { getFriendship, marriageOf } from "../../repositories/socialRepository.js";
import { friendRequestProposal, marriageProposal } from "../community/proposals.js";
import { lisbonDay } from "../economy/economyService.js";
import { monthOf } from "../wrapped/wrappedStats.js";
import { gameGate, replyError } from "./gameCore.js";
import { renderShipImage } from "./shipImage.js";
import {
    bestMatchId,
    MARRY_BUTTON_MIN,
    nextVote,
    pairBytes,
    pickBestPair,
    previousMonth,
    readableName,
    resolveScore,
    shipFlavor,
    shipName,
    sortedPair,
    tierFor,
    type PairActivity,
    type ShipFacts,
    type ShipFlavor,
} from "./shipLogic.js";

// /ship — compatibilidade entre dois membros: imagem, análise, dados reais (tempo juntos em voz e
// no chat), votação do servidor (guardada na BD) e atalhos para pedir amizade ou casamento.
// A administração pode forçar a percentagem — e o valor forçado dura até à meia-noite.

const IMAGE_NAME = "ship.png";
const COOLDOWN_MS = 15_000;
/** Membros "ativos" para o melhor par e para o casal do dia: escreveram ou estiveram em voz. */
const ACTIVE_DAYS = 7;
const MAX_CANDIDATES = 80;

type ShipInteraction = ChatInputCommandInteraction<"cached"> | UserContextMenuCommandInteraction<"cached">;

// ─── Cálculo ─────────────────────────────────────────────────────────────────

/** Atividade do par, uma vez por dia (assim o bónus não muda a meio do dia). */
const activityCache = new Map<string, PairActivity>();
const ACTIVITY_CACHE_MAX = 500;

async function cachedActivity(guildId: string, a: string, b: string, day: string): Promise<PairActivity | null> {
    const [x, y] = sortedPair(a, b);
    const key = `${guildId}:${x}:${y}:${day}`;
    const hit = activityCache.get(key);
    if (hit) return hit;
    const month = monthOf(Date.now());
    const activity = await pairActivity(guildId, x, y, [month, previousMonth(month)]).catch((error) => {
        logger.warn("Ship: falha a ler o tempo juntos:", error);
        return null;
    });
    if (activity) {
        activityCache.set(key, activity);
        if (activityCache.size > ACTIVITY_CACHE_MAX) activityCache.delete(activityCache.keys().next().value!);
    }
    return activity;
}

export interface ShipResult {
    day: string;
    pair: [string, string];
    score: number;
    notes: string[];
    flavor: ShipFlavor;
    shipName: string;
    nameA: string;
    nameB: string;
    facts: ShipFacts;
}

function displayName(member: GuildMember): string {
    return readableName(member.displayName, member.user.globalName, member.user.username);
}

/** O ship do par para hoje. Com `forced`, guarda a percentagem forçada até à meia-noite. */
export async function computeShip(a: GuildMember, b: GuildMember, opts: { forced?: number | null; setBy?: string | null } = {}): Promise<ShipResult> {
    const guildId = a.guild.id;
    const day = lisbonDay(Date.now());
    const bytes = pairBytes(a.id, b.id, day);
    const base = bytes.readUInt16BE(0) % 101;
    const self = a.id === b.id;
    const facts: ShipFacts = { self, withBot: !self && (a.user.bot || b.user.bot), marriedToEachOther: false, friends: false, cheating: [], activity: null, forced: null };

    if (opts.forced !== undefined && opts.forced !== null) {
        facts.forced = opts.forced;
        await setOverride(guildId, a.id, b.id, day, opts.forced, opts.setBy ?? "?").catch((error) => logger.warn("Ship: falha a guardar a percentagem forçada:", error));
    } else {
        facts.forced = await getOverride(guildId, a.id, b.id, day).catch(() => null);
    }

    if (!self && !facts.withBot) {
        const [marriageA, marriageB, friendship, activity] = await Promise.all([
            marriageOf(guildId, a.id),
            marriageOf(guildId, b.id),
            getFriendship(guildId, a.id, b.id),
            cachedActivity(guildId, a.id, b.id, day),
        ]);
        facts.marriedToEachOther = marriageA?.partner === b.id;
        facts.friends = friendship?.status === "accepted";
        facts.activity = activity;
        if (!facts.marriedToEachOther) {
            for (const [member, marriage] of [[a, marriageA], [b, marriageB]] as const) {
                if (marriage) facts.cheating.push({ name: member.displayName, partnerId: marriage.partner });
            }
        }
    }

    const { score, notes } = resolveScore(base, facts);
    const nameA = displayName(a);
    const nameB = displayName(b);
    return { day, pair: sortedPair(a.id, b.id), score, notes, flavor: shipFlavor(score, bytes), shipName: self ? nameA : shipName(nameA, nameB), nameA, nameB, facts };
}

// ─── Mensagem ────────────────────────────────────────────────────────────────

function bar(value: number, width = 10): string {
    const filled = Math.round((value / 100) * width);
    return "█".repeat(filled) + "░".repeat(width - filled);
}

function voiceTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (!hours) return t("{n} min", { n: minutes });
    return minutes ? t("{h} h {m} min", { h: hours, m: minutes }) : t("{h} h", { h: hours });
}

function activitySection(result: ShipResult): string | null {
    const activity = result.facts.activity;
    if (!activity || (activity.voiceSeconds < 60 && activity.interactions <= 0)) return null;
    return [
        `### 📈 ${t("Química real (últimos 2 meses)")}`,
        [
            activity.voiceSeconds >= 60 ? `🎙️ ${t("{time} juntos em voz", { time: voiceTime(activity.voiceSeconds) })}` : null,
            activity.interactions > 0 ? `💬 ${t("{n, plural, one {# interação} other {# interações}} no chat", { n: activity.interactions })}` : null,
        ].filter(Boolean).join(" · "),
    ].join("\n");
}

interface ShipExtras { marry: boolean; friend: boolean }

function shipRow(id: string, up: number, down: number, extras: ShipExtras) {
    const buttons = [
        new ButtonBuilder().setCustomId(`shipv/${id}/up`).setLabel(t("Aprovo ({n})", { n: up })).setEmoji("💖").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`shipv/${id}/down`).setLabel(t("Recuso ({n})", { n: down })).setEmoji("💔").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`shipv/${id}/stats`).setLabel(t("Ver votos")).setEmoji("📊").setStyle(ButtonStyle.Secondary),
    ];
    if (extras.marry) buttons.push(new ButtonBuilder().setCustomId(`shipv/${id}/marry`).setLabel(t("Pedir em casamento")).setEmoji("💍").setStyle(ButtonStyle.Primary));
    if (extras.friend) buttons.push(new ButtonBuilder().setCustomId(`shipv/${id}/friend`).setLabel(t("Pedir amizade")).setEmoji("🤝").setStyle(ButtonStyle.Secondary));
    return row(...buttons);
}

export interface ShipMessageOptions {
    a: GuildMember;
    b: GuildMember;
    /** Quem pediu (null = o bot, no casal do dia). */
    requestedBy: GuildMember | null;
    /** Percentagem forçada (já autorizada). */
    forced?: number | null;
    extraNotes?: string[];
    heading?: string | null;
}

/** O ship completo: container, imagem e botões. Guarda a votação e as estatísticas. */
export async function buildShipMessage(opts: ShipMessageOptions): Promise<{ container: ContainerPlusBuilder; files: AttachmentBuilder[]; result: ShipResult }> {
    const { a, b } = opts;
    const guildId = a.guild.id;
    const result = await computeShip(a, b, { forced: opts.forced ?? null, setBy: opts.requestedBy?.id ?? null });
    const { flavor, facts } = result;
    const image = await renderShipImage({
        shipName: result.shipName,
        nameA: result.nameA,
        nameB: result.nameB,
        avatarA: a.displayAvatarURL({ extension: "png", size: 256 }),
        avatarB: b.displayAvatarURL({ extension: "png", size: 256 }),
        score: result.score,
        seed: flavor.seed,
    });

    const id = randomUUID().replaceAll("-", "").slice(0, 12);
    const saved = await createPoll({
        id, guild_id: guildId, user_a: result.pair[0], user_b: result.pair[1], score: result.score, name: result.shipName, day: result.day,
        created_by: opts.requestedBy?.id ?? a.client.user.id,
    }).then(() => true).catch((error) => {
        logger.warn("Ship: falha a guardar a votação:", error);
        return false;
    });
    const perfect = result.score === 100 && !facts.self && !facts.withBot && facts.forced === null ? [a.id, b.id] : [];
    void bumpShipStats(guildId, opts.requestedBy?.id ?? null, perfect).catch((error) => logger.warn("Ship: falha a guardar as estatísticas:", error));

    const tier = flavor.tier;
    const header = [
        opts.heading ? `### ${opts.heading}` : null,
        `## ${tier.emoji} ${t("Ship: {name}", { name: result.shipName })}`,
        facts.self ? `${a} 🪞 ${b}` : `${a} ❤️ ${b}`,
        `**${t(tier.badge)}**`,
        ...[...(opts.extraNotes ?? []), ...result.notes].map((note) => `-# ${note}`),
    ].filter(Boolean).join("\n");
    const compat = [`### 💖 ${t("Compatibilidade")}`, `\`\`\`[${bar(result.score, 20)}] ${result.score}%\`\`\``].join("\n");
    const analysis = [
        `### 📊 ${t("Análise detalhada")}`,
        ...flavor.attributes.map((attribute) => `${attribute.icon} **${t(attribute.label)}** \`${bar(attribute.value)}\` ${attribute.value}%`),
    ].join("\n");
    const real = activitySection(result);
    const story = [
        `### 💬 ${t("Veredito")}`,
        t(flavor.verdict),
        `### 🔮 ${t("Previsão para {year}", { year: Number(result.day.slice(0, 4)) + 1 })}`,
        t(flavor.prediction),
        `### 📍 ${t("Primeiro encontro ideal")}`,
        t(flavor.dateSpot),
        `### 🎵 ${t("Música do casal")}`,
        t(flavor.song),
        `### 💝 ${t("Dica do bot")}`,
        `💡 ${t(flavor.tip)}`,
    ].join("\n");
    const footer = opts.requestedBy
        ? `-# ✨ ${t("Pedido por {user} · Ship #{n} · o amor muda todos os dias à meia-noite", { user: opts.requestedBy.displayName, n: flavor.shipNumber })}`
        : `-# ✨ ${t("Escolhido pelo bot · Ship #{n} · o amor muda todos os dias à meia-noite", { n: flavor.shipNumber })}`;
    const couple = !facts.self && !facts.withBot;
    const extras: ShipExtras = {
        marry: couple && result.score >= MARRY_BUTTON_MIN && !facts.marriedToEachOther && facts.cheating.length === 0,
        friend: couple && !facts.friends && !facts.marriedToEachOther,
    };

    const files = image ? [new AttachmentBuilder(image, { name: IMAGE_NAME, description: t("Ship de {a} e {b}", { a: result.nameA, b: result.nameB }) })] : [];
    const container = createContainer(
        tier.color,
        header,
        ...(image ? [createMediaGallery(`attachment://${IMAGE_NAME}`)] : []),
        compat,
        Separator.Default,
        analysis,
        ...(real ? [Separator.Default, real] : []),
        Separator.Default,
        story,
        Separator.Default,
        footer,
        ...(saved ? [shipRow(id, 0, 0, extras)] : []),
    );
    return { container, files, result };
}

// ─── /ship e "Ship comigo" ───────────────────────────────────────────────────

const lastShipAt = new Map<string, number>();

/** Quanto falta para esta pessoa poder fazer outro ship (0 = já pode). */
export function shipCooldownLeft(guildId: string, userId: string, now = Date.now()): number {
    const last = lastShipAt.get(`${guildId}:${userId}`);
    return last === undefined ? 0 : Math.max(0, last + COOLDOWN_MS - now);
}

function markCooldown(guildId: string, userId: string): void {
    const now = Date.now();
    lastShipAt.set(`${guildId}:${userId}`, now);
    if (lastShipAt.size > 1_000) {
        for (const [key, at] of lastShipAt) if (now - at > COOLDOWN_MS) lastShipAt.delete(key);
    }
}

async function canForceShip(member: GuildMember): Promise<boolean> {
    const config = await ensureGuildConfig(member.guild.id);
    return hasSuperAdminAccess(member, config.admin_role) || member.permissions.has(PermissionFlagsBits.ManageGuild);
}

/**
 * Membros ativos nos últimos dias, sem bots nem quem pediu para não ser shippado. Com
 * `fetchMissing`, vai buscar ao Discord os que não estão em cache (depois de um reinício a
 * cache começa quase vazia); sem isso usa só a cache, para responder depressa.
 */
async function activeCandidates(guild: Guild, exclude: string[], fetchMissing = false): Promise<string[]> {
    const ids = await activeMemberIds(guild.id, lisbonDay(Date.now() - ACTIVE_DAYS * 86_400_000), MAX_CANDIDATES * 2);
    if (fetchMissing) {
        const missing = ids.filter((id) => !guild.members.cache.has(id)).slice(0, 100);
        if (missing.length) await guild.members.fetch({ user: missing, time: 10_000 }).catch(() => null);
    }
    const optedOut = await optedOutAmong(guild.id, ids);
    return ids
        .filter((id) => {
            const member = guild.members.cache.get(id);
            return member && !member.user.bot && !exclude.includes(id) && !optedOut.has(id);
        })
        .slice(0, MAX_CANDIDATES);
}

/**
 * Corre um ship pedido por alguém. Sem ninguém escolhido: o melhor par do dia de quem pede.
 * Só um escolhido: esse membro com quem pede.
 */
export async function runShip(interaction: ShipInteraction, picks: { first: GuildMember | null; second: GuildMember | null; forced: number | null }): Promise<void> {
    const caller = interaction.member;
    if (!(await gameGate(interaction))) return;
    const wait = shipCooldownLeft(interaction.guildId, caller.id);
    if (wait > 0) return replyError(interaction, t("Calma, cupido! 💘 Podes fazer outro ship {at}.", { at: timestamp(Date.now() + wait, "R") }));

    let a: GuildMember;
    let b: GuildMember;
    const notes: string[] = [];
    if (picks.first && picks.second) {
        [a, b] = [picks.first, picks.second];
    } else if (picks.first || picks.second) {
        [a, b] = [(picks.first ?? picks.second)!, caller];
    } else {
        const matchId = bestMatchId(caller.id, await activeCandidates(interaction.guild, [caller.id]), lisbonDay(Date.now()));
        const match = matchId ? interaction.guild.members.cache.get(matchId) : null;
        if (!match) return replyError(interaction, t("Ainda não encontrei ninguém ativo para seres shippado(a) — escolhe alguém em `membro`."));
        [a, b] = [caller, match];
        notes.push(t("🎯 O teu par do dia entre quem tem andado por cá."));
    }

    // Quem pediu para não entrar em ships só entra se for ele próprio a pedir.
    const blocked = await optedOutAmong(interaction.guildId, [a, b].filter((member) => member.id !== caller.id && !member.user.bot).map((member) => member.id));
    const blockedMember = [a, b].find((member) => blocked.has(member.id));
    if (blockedMember) return replyError(interaction, t("{user} pediu para não entrar em ships. 🙈", { user: blockedMember.displayName }));

    let forced = picks.forced;
    let forcedDenied = false;
    if (forced !== null && !(await canForceShip(caller))) {
        forced = null;
        forcedDenied = true;
    }

    markCooldown(interaction.guildId, caller.id);
    // A imagem (avatares + coração) demora um bocadinho a desenhar.
    await interaction.deferReply();
    const { container, files } = await buildShipMessage({ a, b, requestedBy: caller, forced, extraNotes: notes });
    await interaction.editReply({ components: [container], files, flags: CV2_FLAG, allowedMentions: { parse: [] } });
    if (forcedDenied) {
        await interaction.followUp({ components: [errorContainer(t("A opção `forcar` é só para a administração — saiu a percentagem verdadeira. 😇"))], flags: CV2_FLAG | MessageFlags.Ephemeral }).catch(() => null);
    }
}

// ─── Botões: votos, amizade e casamento ──────────────────────────────────────

function percent(part: number, total: number): number {
    return total ? Math.round((part / total) * 100) : 0;
}

function voterList(ids: string[]): string {
    if (!ids.length) return `-# ${t("ninguém ainda")}`;
    const list = ids.slice(0, 15).map((id) => `<@${id}>`).join(", ");
    return ids.length > 15 ? `${list} ${t("e mais {n}", { n: ids.length - 15 })}` : list;
}

function statsContainer(poll: ShipPoll, voters: { up: string[]; down: string[] }): ContainerPlusBuilder {
    const total = voters.up.length + voters.down.length;
    const approval = percent(voters.up.length, total);
    let crowd = t("Ainda ninguém votou — sê o primeiro! 🗳️");
    if (total) {
        if (approval >= 75) crowd = t("O povo **shippa** forte! 💒");
        else if (approval >= 50) crowd = t("O povo até aprova... com reservas. 🤔");
        else if (approval >= 25) crowd = t("O povo não está convencido. 😬");
        else crowd = t("O povo pede a separação imediata. 🚫");
    }
    let agreement = "";
    if (total) {
        if (Math.abs(approval - poll.score) <= 15) agreement = t("O bot e o povo estão de acordo. 🤝");
        else if (approval > poll.score) agreement = t("O povo acredita mais neste casal do que o bot! 💪");
        else agreement = t("O bot acredita mais neste casal do que o povo. 🤖💘");
    }
    return createContainer(
        approval >= 50 || !total ? 0xff4f9a : 0x5d9cec,
        [
            `## 📊 ${t("Votos do ship {name}", { name: poll.name })}`,
            `<@${poll.user_a}> ❤️ <@${poll.user_b}>`,
            `\`\`\`[${bar(approval, 20)}] ${t("{n}% aprovam", { n: approval })}\`\`\``,
            `💖 **${t("Aprovam")}** — ${voters.up.length} (${approval}%)`,
            voterList(voters.up),
            `💔 **${t("Recusam")}** — ${voters.down.length} (${total ? 100 - approval : 0}%)`,
            voterList(voters.down),
        ].join("\n"),
        Separator.Default,
        [`🤖 ${t("Bot: **{score}%** · Povo: **{approval}%** ({total, plural, one {# voto} other {# votos}})", { score: poll.score, approval, total })}`, crowd, agreement].filter(Boolean).join("\n"),
    );
}

type ComponentNode = { type?: number; custom_id?: string; label?: string; components?: ComponentNode[]; accessory?: ComponentNode; items?: Array<{ media: { url: string; attachment_id?: string } }> };

/**
 * Os componentes da mensagem do ship com a contagem dos votos atualizada. A imagem volta a
 * apontar para o anexo que já lá está (attachment://ship.png) — assim não é preciso reenviá-la.
 */
export function refreshedShipComponents(message: Pick<Message, "components" | "attachments">, id: string, up: number, down: number): APIMessageTopLevelComponent[] {
    const byId = new Map(message.attachments.map((attachment) => [attachment.id, attachment.name]));
    const names = new Set(message.attachments.map((attachment) => attachment.name));
    const attachmentUrl = (media: { url: string; attachment_id?: string }): string => {
        const byAttachment = media.attachment_id ? byId.get(media.attachment_id) : undefined;
        if (byAttachment) return `attachment://${byAttachment}`;
        if (media.url.startsWith("attachment://")) return media.url;
        try {
            const file = decodeURIComponent(new URL(media.url).pathname.split("/").pop() ?? "");
            if (names.has(file)) return `attachment://${file}`;
        } catch {
            // URL estranho: fica como está.
        }
        return media.url;
    };
    const visit = (node: ComponentNode): ComponentNode => {
        if (node.components) node.components = node.components.map(visit);
        if (node.accessory) node.accessory = visit(node.accessory);
        if (node.type === ComponentType.MediaGallery && node.items) {
            node.items = node.items.map((item) => ({ ...item, media: { url: attachmentUrl(item.media) } }));
        }
        if (node.type === ComponentType.Button && node.custom_id === `shipv/${id}/up`) node.label = t("Aprovo ({n})", { n: up });
        if (node.type === ComponentType.Button && node.custom_id === `shipv/${id}/down`) node.label = t("Recuso ({n})", { n: down });
        return node;
    };
    return message.components.map((component) => visit(structuredClone(component.toJSON()) as ComponentNode) as APIMessageTopLevelComponent);
}

export async function handleShipButton(interaction: ButtonInteraction<"cached">, id: string, action: string): Promise<void> {
    const poll = await getPoll(id);
    if (!poll || poll.guild_id !== interaction.guildId) {
        return void interaction.reply({ components: [errorContainer(t("Esta votação já não está disponível — faz outro `/ship`! 💘"))], flags: CV2_FLAG | MessageFlags.Ephemeral });
    }
    if (action === "stats") {
        return void interaction.reply({ components: [statsContainer(poll, await pollVoters(id))], flags: CV2_FLAG | MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
    }
    if (action === "marry" || action === "friend") return shipProposal(interaction, poll, action);
    if (action !== "up" && action !== "down") return void interaction.deferUpdate();

    const { next } = nextVote(await currentVote(id, interaction.user.id), action);
    await setVote(id, interaction.user.id, next);
    const voters = await pollVoters(id);
    await interaction.update({ components: refreshedShipComponents(interaction.message, id, voters.up.length, voters.down.length), allowedMentions: { parse: [] } });
}

async function shipProposal(interaction: ButtonInteraction<"cached">, poll: ShipPoll, action: "marry" | "friend"): Promise<void> {
    const user = interaction.user.id;
    if (user !== poll.user_a && user !== poll.user_b) {
        return replyError(interaction, t("Só {a} ou {b} podem usar este botão. 😉", { a: `<@${poll.user_a}>`, b: `<@${poll.user_b}>` }));
    }
    const otherId = user === poll.user_a ? poll.user_b : poll.user_a;
    if (otherId === user) return void interaction.deferUpdate();
    const other = await interaction.guild.members.fetch(otherId).catch(() => null);
    if (!other) return replyError(interaction, t("{user} já não está no servidor.", { user: `<@${otherId}>` }));
    if (action === "marry" && poll.score < MARRY_BUTTON_MIN) return replyError(interaction, t("Com {n}%? Primeiro conheçam-se melhor. 😅", { n: poll.score }));
    const proposal = action === "marry" ? await marriageProposal(interaction.guildId, user, otherId) : await friendRequestProposal(interaction.guildId, user, otherId);
    if (!proposal.ok) return replyError(interaction, proposal.error);
    await interaction.reply(proposal.payload);
}

// ─── Casal do dia e ranking ──────────────────────────────────────────────────

/** O casal do dia (escolhe-o e guarda-o na primeira vez que é pedido). */
export async function dailyCouple(guild: Guild, day = lisbonDay(Date.now())): Promise<[GuildMember, GuildMember] | null> {
    let daily = await getDaily(guild.id, day);
    if (!daily) {
        const pair = pickBestPair(await activeCandidates(guild, [], true), day);
        if (!pair) return null;
        daily = await saveDaily(guild.id, day, pair[0], pair[1]);
    }
    const blocked = await optedOutAmong(guild.id, [daily.user_a, daily.user_b]);
    if (blocked.size) return null;
    const [a, b] = await Promise.all([daily.user_a, daily.user_b].map((id) => guild.members.fetch(id).catch(() => null)));
    return a && b ? [a, b] : null;
}

export async function dailyCoupleContainer(guild: Guild): Promise<ContainerPlusBuilder> {
    const couple = await dailyCouple(guild);
    if (!couple) {
        return buildContainer({ color: COLORS.neutral, title: `💘 ${t("Casal do dia")}`, description: t("Hoje ainda não há casal do dia — falta gente ativa por aqui. 👀") });
    }
    const [a, b] = couple;
    const result = await computeShip(a, b);
    const tier = tierFor(result.score);
    return createContainer(
        tier.color,
        [
            `## 💘 ${t("Casal do dia: {name}", { name: result.shipName })}`,
            `${a} ❤️ ${b}`,
            `\`\`\`[${bar(result.score, 20)}] ${result.score}%\`\`\``,
            `**${t(tier.badge)}** — ${t(result.flavor.verdict)}`,
            `-# ${t("Escolhido entre quem tem andado por cá. Muda à meia-noite. Vê tudo com {cmd}.", { cmd: "`/ship`" })}`,
        ].join("\n"),
    );
}

export async function couplesRankingContainer(guild: Guild): Promise<ContainerPlusBuilder> {
    const couples = await topCouples(guild.id, 10);
    const medals = ["🥇", "🥈", "🥉"];
    const lines = couples.map((couple, i) => {
        const total = couple.ups + couple.downs;
        return `${medals[i] ?? `**${i + 1}.**`} <@${couple.user_a}> ❤️ <@${couple.user_b}> — 💖 ${couple.ups} · 💔 ${couple.downs} (${t("{n}% aprovam", { n: percent(couple.ups, total) })}) · ${t("melhor: {n}%", { n: couple.best })}`;
    });
    return buildContainer({
        color: 0xff4f9a,
        title: `🏆 ${t("Casais preferidos do servidor")}`,
        description: lines.length ? lines.join("\n") : t("Ainda ninguém votou num ship. Faz um `/ship` e põe o servidor a votar! 🗳️"),
        footerText: t("Votos de pessoas diferentes em todos os ships de cada casal."),
    });
}
