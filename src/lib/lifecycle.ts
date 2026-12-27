import type { Client } from "discord.js";
import { refundInterruptedGames } from "../modules/games/escrow.js";
import { flushWrapped } from "../modules/wrapped/wrappedTracker.js";
import { closeDatabase, releaseLock, startDatabaseGuard } from "#database";
import { logger } from "./logger.js";
import { flushActivity } from "../repositories/activityRepository.js";

let registered = false;
let shuttingDown = false;

/** Tempo máximo para devolver as apostas dos jogos a meio antes de sair. */
const REFUND_TIMEOUT_MS = 8_000;

async function refundGamesBeforeExit(client: Client): Promise<void> {
    // Sem cliques novos: um jogo não pode pagar depois de a aposta ter sido devolvida.
    client.removeAllListeners("interactionCreate");
    const refund = refundInterruptedGames(client, Date.now() + 1)
        .then((count) => { if (count) logger.info(`${count} aposta(s) de jogos a meio devolvida(s) antes de encerrar.`); })
        .catch((error) => logger.warn("Falha a devolver as apostas dos jogos a meio (o próximo arranque tenta outra vez):", error));
    await Promise.race([refund, new Promise((resolve) => setTimeout(resolve, REFUND_TIMEOUT_MS).unref?.())]);
}

async function shutdown(client: Client, signal: string, exitCode: number): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`A encerrar o EPA BOTCHI (${signal})…`);
    try {
        await refundGamesBeforeExit(client);
        await flushActivity().catch(() => null);
        await flushWrapped().catch(() => null);
        releaseLock();
        await closeDatabase();
        client.destroy();
    } catch (err) {
        logger.error("Erro durante o shutdown:", err);
    } finally {
        process.exit(exitCode);
    }
}

/**
 * Wires process-level lifecycle handling: graceful shutdown on SIGTERM/SIGINT
 * (release advisory lock, close the DB pool, destroy the Discord client) and
 * global error handlers so an unexpected rejection/exception is logged instead
 * of silently killing the process.
 */
export function registerProcessLifecycle(client: Client): void {
    if (registered) return;
    registered = true;

    process.on("SIGTERM", () => void shutdown(client, "SIGTERM", 0));
    process.on("SIGINT", () => void shutdown(client, "SIGINT", 0));
    // Código 1: a Railway só volta a arrancar o bot se ele sair com erro.
    startDatabaseGuard(() => void shutdown(client, "a base de dados principal voltou", 1));

    process.on("unhandledRejection", (reason) => {
        logger.error("unhandledRejection:", reason);
    });

    process.on("uncaughtException", (error) => {
        logger.error("uncaughtException:", error);
        // The process state may be corrupt — shut down in a controlled way.
        void shutdown(client, "uncaughtException", 1);
    });
}
