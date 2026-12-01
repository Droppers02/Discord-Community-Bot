import chalk from "chalk";
import { redactSecrets } from "./redact.js";
import { getRequestContext, type RequestContext } from "./requestContext.js";

type Level = "info" | "warn" | "error" | "debug";

const isProduction = process.env.NODE_ENV === "production";

const levelColor: Record<Level, (text: string) => string> = {
    info: chalk.cyan,
    warn: chalk.yellow,
    error: chalk.red,
    debug: chalk.magenta,
};

function safeStringify(value: unknown): string {
    if (typeof value === "string") return value;
    try {
        return JSON.stringify(value);
    } catch {
        return String(value);
    }
}

function buildMessage(args: unknown[]): { message: string; stack?: string } {
    const errorArg = args.find((arg): arg is Error => arg instanceof Error);
    const message = args
        .map((arg) => (arg instanceof Error ? arg.message : safeStringify(arg)))
        .join(" ");
    return errorArg?.stack ? { message, stack: errorArg.stack } : { message };
}

// ─── Erros para um canal do Discord ──────────────────────────────────────────
// Com WEBHOOK_LOGS_URL, cada `logger.error` chega também a um canal (por webhook), para não ser
// preciso abrir os logs da Railway para saber que algo correu mal. Limites: o mesmo erro no
// máximo uma vez a cada 10 minutos e 5 alertas por minuto no total. Segredos sempre tapados.

const ALERT_REPEAT_MS = 10 * 60_000;
const ALERT_WINDOW_MS = 60_000;
const ALERTS_PER_WINDOW = 5;
const ALERT_KEYS_MAX = 200;
const recentAlerts = new Map<string, number>();
let alertWindowStart = 0;
let alertsInWindow = 0;
let alertsSkipped = 0;

/** Pode mandar este alerta agora? (Regista-o se sim.) */
export function shouldSendAlert(key: string, now = Date.now()): boolean {
    const last = recentAlerts.get(key);
    if (last !== undefined && now - last < ALERT_REPEAT_MS) return false;
    if (now - alertWindowStart >= ALERT_WINDOW_MS) {
        alertWindowStart = now;
        alertsInWindow = 0;
    }
    if (alertsInWindow >= ALERTS_PER_WINDOW) {
        alertsSkipped++;
        return false;
    }
    alertsInWindow++;
    recentAlerts.delete(key);
    recentAlerts.set(key, now);
    if (recentAlerts.size > ALERT_KEYS_MAX) recentAlerts.delete(recentAlerts.keys().next().value!);
    return true;
}

function alertWebhook(message: string, stack: string | undefined, context: RequestContext | undefined): void {
    const url = process.env.WEBHOOK_LOGS_URL?.trim();
    if (!url || process.env.VITEST) return;
    if (!shouldSendAlert(message.slice(0, 200))) return;
    const where = [context?.route ? `\`${context.route}\`` : null, context?.guildId ? `servidor ${context.guildId}` : null, context?.userId ? `<@${context.userId}>` : null].filter(Boolean).join(" · ");
    const skipped = alertsSkipped ? `\n-# + ${alertsSkipped} alerta(s) omitido(s) pelo limite` : "";
    alertsSkipped = 0;
    const detail = redactSecrets(stack ?? message).slice(0, 1700);
    const content = `🚨 **Erro no EPA BOTCHI**${where ? ` — ${where}` : ""}\n\`\`\`\n${detail}\n\`\`\`${skipped}`;
    void fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "EPA BOTCHI — erros", content: content.slice(0, 2000), allowed_mentions: { parse: [] } }),
        signal: AbortSignal.timeout(5_000),
    }).catch(() => null);
}

function write(level: Level, args: unknown[]): void {
    const timestamp = new Date().toISOString();
    const context = getRequestContext();
    const { message, stack } = buildMessage(args);
    const stream = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
    if (level === "error") alertWebhook(message, stack, context);

    if (isProduction) {
        stream(JSON.stringify({
            timestamp,
            level,
            message,
            ...(context?.correlationId ? { correlationId: context.correlationId } : {}),
            ...(context?.route ? { route: context.route } : {}),
            ...(context?.guildId ? { guildId: context.guildId } : {}),
            ...(context?.userId ? { userId: context.userId } : {}),
            ...(stack ? { stack } : {}),
        }));
        return;
    }

    const contextLabel = context
        ? chalk.gray(` [${context.correlationId.slice(0, 8)}${context.route ? ` ${context.route}` : ""}${context.guildId ? ` g:${context.guildId}` : ""}]`)
        : "";
    stream(`${chalk.gray(timestamp)} ${levelColor[level](level)}${contextLabel} ${stack ?? message}`);
}

export const logger = {
    info(...args: unknown[]): void {
        write("info", args);
    },
    warn(...args: unknown[]): void {
        write("warn", args);
    },
    error(...args: unknown[]): void {
        write("error", args);
    },
    debug(...args: unknown[]): void {
        if (process.env.LOG_LEVEL !== "debug") return;
        write("debug", args);
    },
};
