import type { Client, Guild } from "discord.js";
import { ourGuilds } from "../../config.js";
import { CV2_FLAG } from "../../lib/discord.js";
import { t } from "../../lib/i18n.js";
import { logger } from "../../lib/logger.js";
import { claimDailyPost, getDaily, pruneShipData } from "../../repositories/shipRepository.js";
import { lisbonDay } from "../economy/economyService.js";
import { getGamesSettings } from "./gamesSettings.js";
import { buildShipMessage, dailyCouple } from "./ship.js";

// Casal do dia: logo a seguir à meia-noite (Lisboa), o bot escolhe o par mais compatível entre
// quem tem andado ativo e publica o ship no canal escolhido em /config → Mini-jogos.
// Uma vez por dia limpa também votações vazias e valores forçados antigos.

const TICK_MS = 10 * 60_000;
let timer: NodeJS.Timeout | null = null;
let lastPruneDay = "";

async function postDailyCouple(guild: Guild, day: string): Promise<void> {
    const settings = await getGamesSettings(guild.id);
    if (!settings.enabled || !settings.ship_daily_channel) return;
    if ((await getDaily(guild.id, day))?.posted_at) return;
    const channel = guild.channels.cache.get(settings.ship_daily_channel);
    if (!channel?.isTextBased() || !("send" in channel)) return;
    const couple = await dailyCouple(guild, day);
    if (!couple || !(await claimDailyPost(guild.id, day))) return;
    const [a, b] = couple;
    const { container, files } = await buildShipMessage({ a, b, requestedBy: null, heading: `💘 ${t("Casal do dia")}` });
    await channel.send({ components: [container], files, flags: CV2_FLAG, allowedMentions: { users: [a.id, b.id] } })
        .catch((error) => logger.warn(`Casal do dia: falha a publicar em ${guild.id}:`, error));
}

async function tick(client: Client<true>): Promise<void> {
    const now = Date.now();
    const day = lisbonDay(now);
    for (const guild of ourGuilds(client)) {
        await postDailyCouple(guild, day).catch((error) => logger.warn(`Casal do dia: falha em ${guild.id}:`, error));
    }
    if (lastPruneDay !== day) {
        lastPruneDay = day;
        await pruneShipData(now, lisbonDay(now - 30 * 86_400_000)).catch((error) => logger.warn("Ship: falha a limpar dados antigos:", error));
    }
}

export function startShipJobs(client: Client<true>): void {
    if (timer) return;
    const run = () => void tick(client).catch((error) => logger.warn("Ship: falha na tarefa diária:", error));
    setTimeout(run, 90_000).unref?.();
    timer = setInterval(run, TICK_MS);
    timer.unref?.();
}
