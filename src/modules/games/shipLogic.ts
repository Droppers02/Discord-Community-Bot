import { createHash } from "node:crypto";
import { t } from "../../lib/i18n.js";
import { plainName } from "./shipImage.js";

// /ship — a parte que não fala com o Discord nem com a BD (testável): a percentagem do dia, os
// modificadores (casamentos, amizades, tempo juntos), os textos e a escolha do casal do dia.
// O resultado é o mesmo para o mesmo par durante o dia (o amor muda à meia-noite!), por isso
// não dá para "rolar até dar 100".

export interface Tier {
    min: number;
    color: number;
    emoji: string;
    badge: string;
    verdicts: string[];
    predictions: string[];
}

export const TIERS: Tier[] = [
    {
        min: 95, color: 0xff2d7a, emoji: "💞", badge: "💍 Material de casamento",
        verdicts: ["**Almas gémeas!** Marquem já a data, o bot quer ser padrinho. 💒", "Isto já nem é ship, é destino. ✨", "Os astros alinharam-se e o servidor inteiro sente."],
        predictions: ["vão ter 3 gatos, 1 cão e um grupo de WhatsApp só para os fotografar 🐱🐱🐱🐶", "casamento em Sintra, copo-d'água no Algarve 💒", "vão discutir quem ama mais e os dois vão ganhar 🥹"],
    },
    {
        min: 80, color: 0xff4f9a, emoji: "💖", badge: "👑 Casal goals",
        verdicts: ["Muito compatíveis! Há futuro aqui. 💘", "Química de sobra — só falta um de vocês ter coragem.", "O chat todo já shippa, só vocês é que não sabem."],
        predictions: ["primeiras férias a dois e 400 fotos do pôr do sol 🏖️", "vão adotar uma planta e ela vai sobreviver 🪴", "vão começar a acabar as frases um do outro 🗣️"],
    },
    {
        min: 65, color: 0xff7a85, emoji: "💗", badge: "💘 Pombinhos",
        verdicts: ["Boa química! E que tal um date? 😉", "Há faísca — é só não a apagarem com mensagens às 4 da manhã.", "Têm tudo para dar certo, se um deles responder às mensagens."],
        predictions: ["primeiro jantar romântico, segundo jantar já em pijama 🍝", "vão ser aquele casal que joga em duo 🎮", "um vai roubar o casaco do outro e nunca mais devolve 🧥"],
    },
    {
        min: 50, color: 0xffb347, emoji: "💛", badge: "🤝 Potencial casal",
        verdicts: ["Há potencial... com esforço pode funcionar! 💪", "Meio caminho andado — a outra metade é coragem.", "Nem sim nem não, antes pelo contrário."],
        predictions: ["talvez amigos muito próximos 👥", "vão rir muito juntos e depois logo se vê 😅", "o bot volta a perguntar daqui a um ano 📅"],
    },
    {
        min: 30, color: 0x5d9cec, emoji: "💙", badge: "👋 Friendzone",
        verdicts: ["Melhor ficarem como amigos... 🫂", "Bons parceiros de jogo, péssimos namorados.", "Isto tem cheiro a friendzone de luxo."],
        predictions: ["vão rir-se muito deste ship 😂", "padrinhos do casamento de outra pessoa 🤵", "duo imbatível no quiz do servidor 🧠"],
    },
    {
        min: 1, color: 0x8b8f99, emoji: "💔", badge: "😬 Constrangedor",
        verdicts: ["Incompatíveis... aceitem e sigam em frente. 🚶", "Nem com muita sorte. 🍀❌", "O bot fez as contas três vezes. Deu sempre mal."],
        predictions: ["nem se vão lembrar disto 🤷", "cada um no seu canal de voz 🎧", "vão fingir que não viram este ship 👀"],
    },
    {
        min: 0, color: 0x2b2d31, emoji: "☠️", badge: "⚠️ Zona de perigo",
        verdicts: ["**EVITEM-SE A TODO O CUSTO!** 🚨", "Este ship foi denunciado à Proteção Civil.", "Erro crítico de compatibilidade. Reiniciem o universo."],
        predictions: ["em continentes diferentes... esperemos 🌍", "um pede ban do outro 🔨", "o bot vai fingir que este ship nunca existiu 🫣"],
    },
];

const DATE_SPOTS = [
    "um pôr do sol no Miradouro da Senhora do Monte 🌅", "um passeio na Ribeira do Porto e francesinha a seguir 🥪",
    "pastéis de nata em Belém (o segundo é obrigatório) 🥧", "uma tarde na Costa da Caparica 🏖️", "subir a Serra da Estrela e fazer um boneco de neve ☃️",
    "um passeio de bicicleta em Aveiro 🚲", "um jantar com vista no Castelo de São Jorge 🏰", "Sintra, Pena e travesseiros da Piriquita 🍰",
    "uma noite de jogos de tabuleiro com pipocas 🎲", "karaoke a dois (o bot não se responsabiliza) 🎤", "uma escape room — teste de confiança 🔐",
    "um piquenique no Gerês 🌲", "cinema e partilhar as pipocas sem discutir 🍿", "uma maratona de séries até às 4 da manhã 📺",
];

const SONGS = [
    "Amar pelos dois — Salvador Sobral 🎻", "Perfect — Ed Sheeran 💍", "Ai Se Eu Te Pego — Michel Teló 💃", "All of Me — John Legend 🎹",
    "Até ao Fim — Plutónio 🎤", "Can't Help Falling in Love — Elvis 🕺", "Shallow — Lady Gaga & Bradley Cooper 🌊", "A Thousand Years — Christina Perri 🕰️",
    "Despacito — Luis Fonsi 🌴", "Never Gonna Give You Up — Rick Astley (vocês foram rickrollados) 🕺", "Flowers — Miley Cyrus (sinal de alerta) 🌸",
    "Sem Ti — Calema 🎶", "Lisboa Menina e Moça — Carlos do Carmo 🏙️", "Bohemian Rhapsody — Queen (é complicado) 🎸",
];

const TIPS = [
    "Mandem memes um ao outro — é a base de qualquer relação moderna 📱", "Joguem em duo e vejam quem culpa quem quando perdem 🎮",
    "Levem-se a jantar à luz das velas 🕯️", "Cozinhem juntos (e alguém lava a loiça) 👩‍🍳", "Respondam às mensagens em menos de 3 dias ⏱️",
    "Escolham um filme sem demorar 45 minutos 🎬", "Partilhem a password da Netflix — é compromisso sério 🔑", "Sejam sinceros: quem é que ressona? 😴",
    "Um café a meio da tarde resolve tudo ☕", "Façam uma playlist a dois 🎧", "Netflix and chill? 📺😏", "Não discutam sobre ananás na pizza 🍍🍕",
];

const ATTRIBUTES = [
    { key: "quimica", icon: "🧪", label: "Química" },
    { key: "atracao", icon: "✨", label: "Atração" },
    { key: "humor", icon: "😂", label: "Humor" },
    { key: "conversa", icon: "💬", label: "Conversa" },
    { key: "confianca", icon: "🤝", label: "Confiança" },
    { key: "futuro", icon: "🔮", label: "Futuro" },
    { key: "ciumes", icon: "😤", label: "Ciúmes" },
] as const;

/** A partir daqui aparece o botão "Pedir em casamento". */
export const MARRY_BUTTON_MIN = 90;

// ─── Percentagem base ────────────────────────────────────────────────────────

export function sortedPair(a: string, b: string): [string, string] {
    return a <= b ? [a, b] : [b, a];
}

export function hashBytes(...parts: string[]): Buffer {
    return createHash("sha256").update(`epa-ship:${parts.join(":")}`).digest();
}

/** Bytes do par para um dia (iguais nos dois sentidos). */
export function pairBytes(a: string, b: string, day: string): Buffer {
    const [first, second] = sortedPair(a, b);
    return hashBytes(first, second, day);
}

/** Percentagem base do par para um dia (igual nos dois sentidos). */
export function shipScore(a: string, b: string, day: string): number {
    return pairBytes(a, b, day).readUInt16BE(0) % 101;
}

// ─── Nome do casal ───────────────────────────────────────────────────────────

function lastWord(name: string): string {
    const words = plainName(name).split(" ").filter((word) => word.length >= 3);
    return words.at(-1) ?? plainName(name);
}

/** "Lord dos Chatos" + "Lorda das Pipas" → "Chapas". */
export function shipName(a: string, b: string): string {
    const left = lastWord(a);
    const right = lastWord(b);
    const name = `${left.slice(0, Math.ceil(left.length / 2))}${right.slice(Math.floor(right.length / 2)).toLowerCase()}`;
    return name.charAt(0).toUpperCase() + name.slice(1);
}

/** O primeiro nome que se consiga escrever na imagem (nomes só com emojis caem para o seguinte). */
export function readableName(...candidates: Array<string | null | undefined>): string {
    for (const candidate of candidates) {
        const plain = plainName(candidate ?? "");
        if (plain !== "?") return plain;
    }
    return "?";
}

// ─── Modificadores ───────────────────────────────────────────────────────────

export interface PairActivity {
    /** Segundos juntos em canais de voz. */
    voiceSeconds: number;
    /** Respostas e menções de um ao outro. */
    interactions: number;
}

export interface ShipFacts {
    self: boolean;
    withBot: boolean;
    marriedToEachOther: boolean;
    friends: boolean;
    /** Casamentos de cada um com outra pessoa (nome de quem é casado, id do par). */
    cheating: Array<{ name: string; partnerId: string }>;
    activity: PairActivity | null;
    /** Percentagem forçada pela administração para hoje (ou null). */
    forced: number | null;
}

export const ACTIVITY_BONUS_MAX = 10;

/** Bónus por tempo juntos: +1% por hora em voz (até 6) e +1% por cada 20 interações (até 4). */
export function activityBonus(activity: PairActivity | null): number {
    if (!activity) return 0;
    const voice = Math.min(6, Math.floor(activity.voiceSeconds / 3600));
    const chat = Math.min(4, Math.floor(activity.interactions / 20));
    return Math.min(ACTIVITY_BONUS_MAX, voice + chat);
}

/**
 * Percentagem final e notas. Com a percentagem forçada, os modificadores com números (amizade,
 * "traição", tempo juntos) não aparecem — não iam bater certo com o valor.
 */
export function resolveScore(base: number, facts: ShipFacts): { score: number; notes: string[] } {
    let score = base;
    const notes: string[] = [];
    if (facts.self) {
        score = 100;
        notes.push(t("🪞 Amor-próprio é o mais importante. 💅"));
    } else if (facts.withBot) {
        score = 0;
        notes.push(t("🤖 Erro 404: sentimentos não encontrados. O bot só ama o servidor."));
    } else if (facts.marriedToEachOther) {
        score = Math.max(score, 95);
        notes.push(t("💍 Já são casados no EPA — o bot abençoa esta união."));
    } else if (facts.forced === null) {
        if (facts.friends) {
            score = Math.min(100, score + 10);
            notes.push(t("🤝 São amigos no EPA (+10%)."));
        }
        for (const entry of facts.cheating) {
            score = Math.max(0, score - 15);
            notes.push(t("👀 {user} é casado(a) com {partner}... isto é traição? (−15%)", { user: entry.name, partner: `<@${entry.partnerId}>` }));
        }
        const bonus = activityBonus(facts.activity);
        if (bonus > 0) {
            score = Math.min(100, score + bonus);
            notes.push(t("📈 O bot repara em quem passa tempo junto (+{n}%).", { n: bonus }));
        }
    }
    if (facts.forced !== null) score = facts.forced;
    if (score === 69) notes.push(t("😏 Nice."));
    if (score === 42) notes.push(t("🌌 A resposta para a vida, o universo e tudo o resto."));
    if (score === 13) notes.push(t("🐈‍⬛ Número do azar... cuidado com os gatos pretos."));
    if (score === 100 && !facts.self) notes.push(t("💯 **PERFECT MATCH!** O servidor inteiro é testemunha."));
    return { score, notes };
}

// ─── Textos ──────────────────────────────────────────────────────────────────

export interface ShipFlavor {
    tier: Tier;
    attributes: Array<{ icon: string; label: string; value: number }>;
    verdict: string;
    prediction: string;
    dateSpot: string;
    song: string;
    tip: string;
    shipNumber: number;
    seed: number;
}

function pick<T>(list: readonly T[], byte: number): T {
    return list[byte % list.length]!;
}

export function tierFor(score: number): Tier {
    return TIERS.find((entry) => score >= entry.min) ?? TIERS.at(-1)!;
}

/** Atributos coerentes com a percentagem (à volta dela), mas cada um com a sua personalidade. */
export function shipFlavor(score: number, bytes: Buffer): ShipFlavor {
    const attributes = ATTRIBUTES.map((attribute, i) => {
        const swing = ((bytes[4 + i]! / 255) * 70) - 35;
        const base = attribute.key === "ciumes" ? 100 - score : score;
        return { icon: attribute.icon, label: attribute.label, value: Math.max(0, Math.min(100, Math.round(base + swing))) };
    });
    const tier = tierFor(score);
    return {
        tier,
        attributes,
        verdict: pick(tier.verdicts, bytes[12]!),
        prediction: pick(tier.predictions, bytes[13]!),
        dateSpot: pick(DATE_SPOTS, bytes[14]!),
        song: pick(SONGS, bytes[15]!),
        tip: pick(TIPS, bytes[16]!),
        shipNumber: bytes.readUInt16BE(18) % 9000 + 1000,
        seed: bytes.readUInt32BE(20),
    };
}

// ─── Votos ───────────────────────────────────────────────────────────────────

export type VoteChoice = "up" | "down";

/** Carregar outra vez no mesmo botão retira o voto; no outro, troca. */
export function nextVote(current: VoteChoice | null, choice: VoteChoice): { next: VoteChoice | null; outcome: "added" | "removed" | "switched" } {
    if (current === choice) return { next: null, outcome: "removed" };
    return { next: choice, outcome: current ? "switched" : "added" };
}

// ─── Casal do dia / melhor par ───────────────────────────────────────────────

/** O par com a percentagem base mais alta entre estes membros, neste dia. */
export function pickBestPair(ids: readonly string[], day: string): [string, string] | null {
    const unique = [...new Set(ids)];
    let best: { pair: [string, string]; score: number } | null = null;
    for (let i = 0; i < unique.length; i++) {
        for (let j = i + 1; j < unique.length; j++) {
            const score = shipScore(unique[i]!, unique[j]!, day);
            if (!best || score > best.score) best = { pair: sortedPair(unique[i]!, unique[j]!), score };
        }
    }
    return best?.pair ?? null;
}

/** O melhor par de `userId` entre os candidatos, neste dia. */
export function bestMatchId(userId: string, candidates: readonly string[], day: string): string | null {
    let best: { id: string; score: number } | null = null;
    for (const id of candidates) {
        if (id === userId) continue;
        const score = shipScore(userId, id, day);
        if (!best || score > best.score) best = { id, score };
    }
    return best?.id ?? null;
}

// ─── Meses (para os dados do Wrapped) ────────────────────────────────────────

/** "2026-01" → "2025-12". */
export function previousMonth(month: string): string {
    const [year, mon] = month.split("-").map(Number) as [number, number];
    return mon <= 1 ? `${year - 1}-12` : `${year}-${String(mon - 1).padStart(2, "0")}`;
}
