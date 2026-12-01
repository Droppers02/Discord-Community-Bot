import { Collection, ComponentType } from "discord.js";
import { describe, expect, it } from "vitest";
import { refreshedShipComponents } from "../../src/modules/games/ship.js";
import { plainName } from "../../src/modules/games/shipImage.js";
import {
    activityBonus,
    bestMatchId,
    nextVote,
    pickBestPair,
    previousMonth,
    readableName,
    resolveScore,
    shipFlavor,
    shipName,
    shipScore,
    sortedPair,
    tierFor,
    type ShipFacts,
} from "../../src/modules/games/shipLogic.js";

const DAY = "2026-12-01";

const facts = (patch: Partial<ShipFacts> = {}): ShipFacts => ({
    self: false, withBot: false, marriedToEachOther: false, friends: false, cheating: [], activity: null, forced: null, ...patch,
});

describe("ship — percentagem do dia", () => {
    it("é igual nos dois sentidos e fica entre 0 e 100", () => {
        const score = shipScore("123", "456", DAY);
        expect(shipScore("456", "123", DAY)).toBe(score);
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(100);
    });

    it("muda de dia para dia, mas é fixo durante o dia", () => {
        expect(shipScore("123", "456", "2026-11-04")).toBe(shipScore("456", "123", "2026-11-04"));
        const days = new Set(Array.from({ length: 10 }, (_, i) => shipScore("123", "456", `2026-11-${String(i + 1).padStart(2, "0")}`)));
        expect(days.size).toBeGreaterThan(1);
    });

    it("ordena os pares sempre da mesma forma", () => {
        expect(sortedPair("9", "1")).toEqual(["1", "9"]);
        expect(sortedPair("1", "9")).toEqual(["1", "9"]);
    });
});

describe("ship — nomes", () => {
    it("junta os nomes do casal", () => {
        expect(shipName("Lord dos Chatos", "Lorda das Pipas")).toBe("Chapas");
        expect(shipName("Ana", "Rui")).toBe("Anui");
        expect(shipName("𝓛𝓮𝓫𝓮𝓮 ✨", "Droppers")).toBe("Lebpers");
        expect(plainName("🔥 ✨")).toBe("?");
    });

    it("um nome só com emojis cai para o seguinte (nunca sai \"??\")", () => {
        expect(readableName("🔥✨", null, "droppers02")).toBe("droppers02");
        expect(readableName("Gonçalo 🔥", "outro", "user")).toBe("Gonçalo");
        expect(readableName("💀", "🔥")).toBe("?");
        expect(shipName(readableName("🔥", "ana_m"), readableName("💀", "rui"))).not.toContain("?");
    });
});

describe("ship — modificadores", () => {
    it("amor-próprio dá 100 e um bot dá 0", () => {
        expect(resolveScore(12, facts({ self: true })).score).toBe(100);
        expect(resolveScore(88, facts({ withBot: true })).score).toBe(0);
    });

    it("casados entre si ficam com pelo menos 95", () => {
        expect(resolveScore(10, facts({ marriedToEachOther: true })).score).toBe(95);
        expect(resolveScore(99, facts({ marriedToEachOther: true })).score).toBe(99);
    });

    it("amizade +10, cada casamento com outra pessoa −15, nunca fora de 0–100", () => {
        expect(resolveScore(50, facts({ friends: true })).score).toBe(60);
        expect(resolveScore(95, facts({ friends: true })).score).toBe(100);
        const cheating = [{ name: "A", partnerId: "1" }, { name: "B", partnerId: "2" }];
        expect(resolveScore(50, facts({ cheating })).score).toBe(20);
        expect(resolveScore(10, facts({ cheating })).score).toBe(0);
    });

    it("tempo juntos em voz e no chat dá um bónus pequeno (até 10%)", () => {
        expect(activityBonus(null)).toBe(0);
        expect(activityBonus({ voiceSeconds: 3 * 3600 + 59, interactions: 45 })).toBe(5);
        expect(activityBonus({ voiceSeconds: 100 * 3600, interactions: 10_000 })).toBe(10);
        const result = resolveScore(40, facts({ activity: { voiceSeconds: 2 * 3600, interactions: 20 } }));
        expect(result.score).toBe(43);
        expect(result.notes.join(" ")).toContain("+3%");
    });

    it("forçado manda e esconde as notas com números (não iam bater certo)", () => {
        const result = resolveScore(50, facts({ friends: true, cheating: [{ name: "A", partnerId: "1" }], activity: { voiceSeconds: 36_000, interactions: 500 }, forced: 7 }));
        expect(result.score).toBe(7);
        expect(result.notes.join(" ")).not.toMatch(/[+−-]\d+%/);
    });

    it("forçado também vale para casados e para o amor-próprio", () => {
        expect(resolveScore(50, facts({ marriedToEachOther: true, forced: 3 })).score).toBe(3);
        expect(resolveScore(50, facts({ self: true, forced: 40 })).score).toBe(40);
    });

    it("números especiais têm nota", () => {
        expect(resolveScore(69, facts()).notes.join(" ")).toContain("Nice");
        expect(resolveScore(100, facts()).notes.join(" ")).toContain("PERFECT MATCH");
        expect(resolveScore(0, facts({ self: true })).notes.join(" ")).not.toContain("PERFECT MATCH");
    });
});

describe("ship — textos", () => {
    it("o escalão acompanha a percentagem", () => {
        expect(tierFor(100).min).toBe(95);
        expect(tierFor(50).min).toBe(50);
        expect(tierFor(0).min).toBe(0);
    });

    it("os atributos ficam à volta da percentagem e entre 0 e 100", () => {
        const bytes = Buffer.alloc(32, 128);
        const flavor = shipFlavor(70, bytes);
        expect(flavor.attributes).toHaveLength(7);
        for (const attribute of flavor.attributes) {
            expect(attribute.value).toBeGreaterThanOrEqual(0);
            expect(attribute.value).toBeLessThanOrEqual(100);
        }
        expect(flavor.attributes.find((attribute) => attribute.label === "Ciúmes")!.value).toBe(30);
        expect(flavor.shipNumber).toBeGreaterThanOrEqual(1000);
        expect(flavor.shipNumber).toBeLessThan(10_000);
    });
});

describe("ship — votos", () => {
    it("carregar outra vez retira, no outro botão troca", () => {
        expect(nextVote(null, "up")).toEqual({ next: "up", outcome: "added" });
        expect(nextVote("up", "down")).toEqual({ next: "down", outcome: "switched" });
        expect(nextVote("down", "down")).toEqual({ next: null, outcome: "removed" });
    });

    it("atualiza só os contadores e volta a apontar a imagem para o anexo", () => {
        const container = {
            type: ComponentType.Container,
            components: [
                { type: ComponentType.TextDisplay, content: "## Ship" },
                { type: ComponentType.MediaGallery, items: [{ media: { url: "https://cdn.discordapp.com/attachments/1/2/ship.png?ex=abc", attachment_id: "999" } }] },
                {
                    type: ComponentType.ActionRow,
                    components: [
                        { type: ComponentType.Button, custom_id: "shipv/abc/up", label: "Aprovo (0)", style: 3 },
                        { type: ComponentType.Button, custom_id: "shipv/abc/down", label: "Recuso (0)", style: 4 },
                        { type: ComponentType.Button, custom_id: "shipv/abc/marry", label: "Pedir em casamento", style: 1 },
                    ],
                },
            ],
        };
        const message = {
            components: [{ toJSON: () => container }],
            attachments: new Collection([["999", { id: "999", name: "ship.png" }]]),
        } as unknown as Parameters<typeof refreshedShipComponents>[0];
        const [result] = refreshedShipComponents(message, "abc", 3, 1) as unknown as [typeof container];
        expect(result.components[1]!.items![0]!.media.url).toBe("attachment://ship.png");
        const buttons = result.components[2]!.components!;
        expect(buttons.map((button) => button.label)).toEqual(["Aprovo (3)", "Recuso (1)", "Pedir em casamento"]);
        // O original fica intacto.
        expect(container.components[2]!.components![0]!.label).toBe("Aprovo (0)");
    });
});

describe("ship — melhor par e casal do dia", () => {
    it("o casal do dia é o par com a percentagem mais alta", () => {
        const ids = ["10", "20", "30", "40", "50"];
        const pair = pickBestPair(ids, DAY)!;
        const best = Math.max(...ids.flatMap((a, i) => ids.slice(i + 1).map((b) => shipScore(a, b, DAY))));
        expect(shipScore(pair[0], pair[1], DAY)).toBe(best);
        expect(pair[0] < pair[1]).toBe(true);
        expect(pickBestPair(["10"], DAY)).toBeNull();
        expect(pickBestPair(["10", "10"], DAY)).toBeNull();
    });

    it("o melhor par de alguém nunca é a própria pessoa", () => {
        const candidates = ["1", "2", "3", "4"];
        const match = bestMatchId("2", candidates, DAY)!;
        expect(match).not.toBe("2");
        const best = Math.max(...candidates.filter((id) => id !== "2").map((id) => shipScore("2", id, DAY)));
        expect(shipScore("2", match, DAY)).toBe(best);
        expect(bestMatchId("2", ["2"], DAY)).toBeNull();
    });

    it("o mês anterior atravessa o ano", () => {
        expect(previousMonth("2026-12")).toBe("2026-11");
        expect(previousMonth("2026-01")).toBe("2025-12");
        expect(previousMonth("2026-10")).toBe("2026-09");
    });
});
