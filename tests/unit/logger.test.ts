import { describe, expect, it } from "vitest";
import { shouldSendAlert } from "../../src/lib/logger.js";

// Alertas de erro por webhook: sem repetir o mesmo erro e sem inundar o canal.

describe("alertas de erro", () => {
    const start = 1_900_000_000_000;

    it("o mesmo erro só volta a ser enviado passados 10 minutos", () => {
        expect(shouldSendAlert("falhou X", start)).toBe(true);
        expect(shouldSendAlert("falhou X", start + 60_000)).toBe(false);
        expect(shouldSendAlert("falhou X", start + 10 * 60_000 + 1)).toBe(true);
    });

    it("no máximo 5 alertas por minuto", () => {
        const now = start + 3_600_000;
        const sent = ["a", "b", "c", "d", "e", "f", "g"].map((key) => shouldSendAlert(key, now));
        expect(sent).toEqual([true, true, true, true, true, false, false]);
        // No minuto seguinte, os que ficaram de fora já passam.
        expect(shouldSendAlert("f", now + 60_000)).toBe(true);
    });
});
