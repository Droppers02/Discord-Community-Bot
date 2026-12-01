import { createCommand } from "#base";
import { ApplicationCommandOptionType, ApplicationCommandType, MessageFlags } from "discord.js";
import { errorContainer, successContainer } from "../../../lib/containers.js";
import { CV2_FLAG } from "../../../lib/discord.js";
import { t } from "../../../lib/i18n.js";
import { setOptOut } from "../../../repositories/shipRepository.js";
import { gameGate } from "../../../modules/games/gameCore.js";
import { couplesRankingContainer, dailyCoupleContainer, runShip } from "../../../modules/games/ship.js";

// /ship, botão direito → Apps → "Ship comigo" e /casais (ranking, casal do dia e privacidade).

createCommand({
    name: "ship",
    description: t("Compatibilidade entre dois membros (vazio = o teu par do dia)."),
    type: ApplicationCommandType.ChatInput,
    options: [
        { name: "membro", description: t("Primeiro membro (vazio = o bot escolhe o teu par do dia)"), type: ApplicationCommandOptionType.User, required: false },
        { name: "outro", description: t("Segundo membro (vazio = tu)"), type: ApplicationCommandOptionType.User, required: false },
        { name: "forcar", description: t("(Administração) Forçar a percentagem até à meia-noite 😈"), type: ApplicationCommandOptionType.Integer, required: false, minValue: 0, maxValue: 100 },
    ],
    async run(interaction) {
        if (!interaction.inCachedGuild()) return;
        const first = interaction.options.getMember("membro");
        const second = interaction.options.getMember("outro");
        const missing = (interaction.options.getUser("membro") && !first) || (interaction.options.getUser("outro") && !second);
        if (missing) return void interaction.reply({ components: [errorContainer(t("Esse membro não está no servidor."))], flags: CV2_FLAG | MessageFlags.Ephemeral });
        await runShip(interaction, { first, second, forced: interaction.options.getInteger("forcar") });
    },
});

createCommand({
    name: "Ship comigo",
    type: ApplicationCommandType.User,
    async run(interaction) {
        if (!interaction.inCachedGuild()) return;
        if (!interaction.targetMember) return void interaction.reply({ components: [errorContainer(t("Esse membro não está no servidor."))], flags: CV2_FLAG | MessageFlags.Ephemeral });
        await runShip(interaction, { first: interaction.targetMember, second: interaction.member, forced: null });
    },
});

createCommand({
    name: "casais",
    description: t("Os casais do servidor: ranking, casal do dia e privacidade do /ship."),
    type: ApplicationCommandType.ChatInput,
    options: [
        { name: "ranking", description: t("Os casais mais aprovados pelo servidor nos votos do /ship."), type: ApplicationCommandOptionType.Subcommand },
        { name: "do-dia", description: t("O casal do dia (muda à meia-noite)."), type: ApplicationCommandOptionType.Subcommand },
        {
            name: "privacidade",
            description: t("Escolhe se os outros te podem shippar."),
            type: ApplicationCommandOptionType.Subcommand,
            options: [{ name: "aceitar", description: t("Aceitas entrar nos ships dos outros?"), type: ApplicationCommandOptionType.Boolean, required: true }],
        },
    ],
    async run(interaction) {
        if (!interaction.inCachedGuild()) return;
        const sub = interaction.options.getSubcommand();
        if (sub === "privacidade") {
            const accept = interaction.options.getBoolean("aceitar", true);
            await setOptOut(interaction.guildId, interaction.user.id, !accept);
            return void interaction.reply({
                components: [successContainer(accept
                    ? t("Feito! Os outros já te podem shippar outra vez. 💘")
                    : t("Feito! Ninguém te pode shippar — só tu podes fazer ships contigo. Também ficas fora do casal do dia. 🙈"))],
                flags: CV2_FLAG | MessageFlags.Ephemeral,
            });
        }
        if (!(await gameGate(interaction))) return;
        await interaction.deferReply();
        const container = sub === "ranking" ? await couplesRankingContainer(interaction.guild) : await dailyCoupleContainer(interaction.guild);
        await interaction.editReply({ components: [container], flags: CV2_FLAG, allowedMentions: { parse: [] } });
    },
});
