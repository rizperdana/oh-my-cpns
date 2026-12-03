import type { Question } from "./scoring";

import twk from "../data/questions/skd-twk.json";
import tkp from "../data/questions/skd-tkp.json";
import tiuCurated from "../data/questions/skd-tiu-curated.json";
import tiuGenerated from "../data/questions/skd-tiu-generated.json";
import tiuPlus from "../data/questions/skd-tiu-plus.json";
import twkPlus from "../data/questions/skd-twk-plus.json";
import tkpPlus from "../data/questions/skd-tkp-plus.json";

import skbHukum from "../data/questions/skb-hukum.json";
import skbPeradilan from "../data/questions/skb-peradilan.json";
import skbKeuangan from "../data/questions/skb-keuangan.json";
import skbAdministrasi from "../data/questions/skb-administrasi.json";
import skbKoperasi from "../data/questions/skb-koperasi-ekonomi.json";
import skbIt from "../data/questions/skb-it.json";
import skbSiber from "../data/questions/skb-siber.json";
import skbKesehatan from "../data/questions/skb-kesehatan.json";
import skbKehutanan from "../data/questions/skb-kehutanan.json";
import skbLingkungan from "../data/questions/skb-lingkungan.json";
import skbImipas from "../data/questions/skb-imigrasi-pemasyarakatan.json";
import skbIntelijen from "../data/questions/skb-intelijen.json";
import skbTeknik from "../data/questions/skb-teknik.json";
import skbPertanian from "../data/questions/skb-pertanian.json";
import skbHankam from "../data/questions/skb-hankam.json";
import skbPendidikan from "../data/questions/skb-pendidikan.json";
import skbStatistik from "../data/questions/skb-statistik.json";
import skbPsikologi from "../data/questions/skb-psikologi-sdm.json";
import skbKomunikasi from "../data/questions/skb-komunikasi.json";
import skbDiplomasi from "../data/questions/skb-diplomasi.json";
import skbUmum from "../data/questions/skb-umum.json";

type RawQuestion = {
  id: string;
  topic?: string;
  difficulty?: number;
  stem: string;
  stem_svg?: string;
  option_type?: string;
  options: string[];
  answer?: number | null;
  weights?: number[];
  explanation?: string;
};

type BankFile = { section: string; group?: string; questions: RawQuestion[] };

const SKB_FILES: [string, string, BankFile][] = [
  ["hukum", "Hukum", skbHukum],
  ["peradilan", "Peradilan", skbPeradilan],
  ["keuangan", "Keuangan & Akuntansi", skbKeuangan],
  ["administrasi", "Administrasi & Kebijakan Publik", skbAdministrasi],
  ["koperasi-ekonomi", "Koperasi & Ekonomi", skbKoperasi],
  ["it", "Teknologi Informasi", skbIt],
  ["siber", "Keamanan Siber", skbSiber],
  ["kesehatan", "Kesehatan", skbKesehatan],
  ["kehutanan", "Kehutanan", skbKehutanan],
  ["lingkungan", "Lingkungan Hidup", skbLingkungan],
  ["imigrasi-pemasyarakatan", "Imigrasi & Pemasyarakatan", skbImipas],
  ["intelijen", "Intelijen", skbIntelijen],
  ["teknik", "Teknik & Konstruksi", skbTeknik],
  ["pertanian", "Pertanian", skbPertanian],
  ["hankam", "Hankam & Bela Negara", skbHankam],
  ["pendidikan", "Pendidikan", skbPendidikan],
  ["statistik", "Statistik", skbStatistik],
  ["psikologi-sdm", "Psikologi & SDM", skbPsikologi],
  ["komunikasi", "Komunikasi & Kehumasan", skbKomunikasi],
  ["diplomasi", "Diplomasi & Hubungan Internasional", skbDiplomasi],
];

function normalize(raw: RawQuestion, section: Question["section"], group: string | null): Question {
  return {
    id: raw.id,
    section,
    topic: raw.topic ?? "Umum",
    group_key: group,
    difficulty: raw.difficulty ?? 3,
    // Penanda "[tiu-c-0101]" di akhir batang soal hanya untuk penulis bank.
    stem: raw.stem.replace(/\s*\[[a-z0-9-]+\]\s*$/i, "").trim(),
    stem_svg: raw.stem_svg ?? null,
    option_type: raw.option_type ?? null,
    options: raw.options.map((o) => o.trim()),
    answer: section === "TKP" ? null : (raw.answer ?? null),
    weights: section === "TKP" ? (raw.weights ?? null) : null,
    explanation: raw.explanation ?? "",
  };
}

const twkQ = [...(twk as BankFile).questions, ...(twkPlus as BankFile).questions].map((q) =>
  normalize(q, "TWK", null),
);
const tiuQ = [
  ...(tiuCurated as BankFile).questions,
  ...(tiuGenerated as BankFile).questions,
  ...(tiuPlus as BankFile).questions,
].map((q) => normalize(q, "TIU", null));
const tkpQ = [...(tkp as BankFile).questions, ...(tkpPlus as BankFile).questions].map((q) =>
  normalize(q, "TKP", null),
);

export const SKD_BANK = { TWK: twkQ, TIU: tiuQ, TKP: tkpQ };

export const SKB_BANKS = new Map<string, { label: string; questions: Question[] }>(
  SKB_FILES.map(([key, label, file]) => [
    key,
    { label, questions: (file as BankFile).questions.map((q) => normalize(q, "SKB", key)) },
  ]),
);

/** Soal lintas rumpun yang selalu muncul di SKB, seperti materi integritas di ujian resmi. */
const UMUM_QUESTIONS = (skbUmum as BankFile).questions.map((q) => normalize(q, "SKB", "umum"));

const BY_ID = new Map<string, Question>();
for (const q of [...twkQ, ...tiuQ, ...tkpQ]) BY_ID.set(q.id, q);
for (const bank of SKB_BANKS.values()) for (const q of bank.questions) BY_ID.set(q.id, q);
for (const q of UMUM_QUESTIONS) BY_ID.set(q.id, q);

export function getQuestions(ids: string[]): Question[] {
  return ids.map((id) => BY_ID.get(id)).filter((q): q is Question => Boolean(q));
}

export function skbGroupLabel(key: string | null): string {
  if (!key) return "Umum";
  return SKB_BANKS.get(key)?.label ?? key;
}

export function bankStats() {
  return {
    twk: twkQ.length,
    tiu: tiuQ.length,
    tkp: tkpQ.length,
    skb: [...SKB_BANKS.entries()].map(([key, b]) => ({ key, label: b.label, count: b.questions.length })),
    umum: UMUM_QUESTIONS.length,
    total: BY_ID.size,
  };
}

// --- deterministic selection + option shuffle -------------------------------

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Pick `count` questions spread over topics, deterministic per attempt seed. */
function pickByTopic(pool: Question[], count: number, rand: () => number): Question[] {
  const byTopic = new Map<string, Question[]>();
  for (const q of pool) {
    const list = byTopic.get(q.topic) ?? [];
    list.push(q);
    byTopic.set(q.topic, list);
  }
  const topics = [...byTopic.keys()].sort();
  for (const t of topics) byTopic.set(t, shuffle(byTopic.get(t)!, rand));
  const picked: Question[] = [];
  const cursors = new Map<string, number>(topics.map((t) => [t, 0]));
  let guard = 0;
  while (picked.length < count && guard < count * topics.length * 4) {
    guard++;
    for (const t of topics) {
      if (picked.length >= count) break;
      const list = byTopic.get(t)!;
      const idx = cursors.get(t)!;
      if (idx < list.length) {
        picked.push(list[idx]);
        cursors.set(t, idx + 1);
      }
    }
    if (topics.every((t) => cursors.get(t)! >= byTopic.get(t)!.length)) break;
  }
  return picked;
}

const SKD_COMPOSITION = { TWK: 30, TIU: 35, TKP: 45 } as const;

export function buildSkdAttempt(seed: string): Question[] {
  const rand = mulberry32(seedFrom(seed));
  return (["TWK", "TIU", "TKP"] as const).flatMap((section) =>
    pickByTopic(SKD_BANK[section], SKD_COMPOSITION[section], rand),
  );
}

const SKB_GROUP_COUNT = 30;

/**
 * SKB: 30 soal rumpun jabatan + 10 soal lintas rumpun. Rumpun yang banknya
 * kurang dari 30 ditambal dari rumpun yang sama lebih dulu, baru dari umum.
 */
export function buildSkbAttempt(seed: string, groupKey: string | null): Question[] {
  const rand = mulberry32(seedFrom(seed));
  const bank = (groupKey && SKB_BANKS.get(groupKey)) || SKB_BANKS.get("administrasi")!;
  const picked = pickByTopic(bank.questions, SKB_GROUP_COUNT, rand);
  if (picked.length < SKB_GROUP_COUNT) {
    const rest = bank.questions.filter((q) => !picked.some((p) => p.id === q.id));
    picked.push(...shuffle(rest, rand).slice(0, SKB_GROUP_COUNT - picked.length));
  }
  return [...picked, ...pickByTopic(UMUM_QUESTIONS, 40 - picked.length, rand)];
}

/** Stable per-attempt permutation of a question's options (answers included). */
export function presentQuestion(q: Question, attemptId: string): {
  id: string;
  section: Question["section"];
  topic: string;
  difficulty: number;
  stem: string;
  stem_svg: string | null;
  option_type: string | null;
  options: string[];
} {
  const order = shuffle(
    q.options.map((_, i) => i),
    mulberry32(seedFrom(`${attemptId}:${q.id}`)),
  );
  return {
    id: q.id,
    section: q.section,
    topic: q.topic,
    difficulty: q.difficulty,
    stem: q.stem,
    stem_svg: q.stem_svg,
    option_type: q.option_type,
    options: order.map((i) => q.options[i]),
  };
}

/** Map a client-chosen index through the same permutation used for display. */
function displayOrder(q: Question, attemptId: string): number[] {
  const rand = mulberry32(seedFrom(`${attemptId}:${q.id}`));
  return shuffle(
    q.options.map((_, i) => i),
    rand,
  );
}

export function displayedOptions(q: Question, attemptId: string): string[] {
  return displayOrder(q, attemptId).map((i) => q.options[i]);
}

export function toOriginalChoice(q: Question, attemptId: string, displayedIndex: number | null): number | null {
  if (displayedIndex === null || displayedIndex < 0) return null;
  const order = displayOrder(q, attemptId);
  const original = order[displayedIndex];
  return original === undefined ? null : original;
}

export type DrillSection = "TWK" | "TIU" | "TKP" | "SKB";

/**
 * Set soal latihan cepat: tidak disimpan ke D1, dibangkitkan dari seed klien.
 * SKB memakai ~80% soal rumpun dan sisanya soal lintas rumpun.
 */
export function buildDrill(
  section: DrillSection,
  count: number,
  seed: string,
  groupKey?: string | null,
  topic?: string | null,
): Question[] {
  const rand = mulberry32(seedFrom(seed));
  const topicMatch = (q: Question) => !topic || q.topic.toLowerCase() === topic.toLowerCase();
  if (section === "SKB") {
    const bank = (groupKey && SKB_BANKS.get(groupKey)) || SKB_BANKS.get("administrasi")!;
    const ownCount = Math.max(0, count - Math.ceil(count * 0.2));
    const own = pickByTopic(bank.questions.filter(topicMatch), ownCount, rand);
    return [...own, ...pickByTopic(UMUM_QUESTIONS.filter(topicMatch), count - own.length, rand)];
  }
  return pickByTopic(SKD_BANK[section].filter(topicMatch), count, rand);
}

export function listTopics(section: DrillSection, groupKey?: string | null): string[] {
  const pool =
    section === "SKB"
      ? ((groupKey && SKB_BANKS.get(groupKey)) || SKB_BANKS.get("administrasi")!).questions
      : SKD_BANK[section];
  return [...new Set(pool.map((q) => q.topic))].sort((a, b) => a.localeCompare(b, "id"));
}

/** Soal + urutan opsi untuk latihan cepat, termasuk kunci dan pembahasan. */
export function revealQuestion(q: Question, seed: string): {
  id: string;
  section: Question["section"];
  topic: string;
  difficulty: number;
  stem: string;
  stem_svg: string | null;
  option_type: string | null;
  options: string[];
  answer: number | null;
  weights: number[] | null;
  explanation: string;
} {
  const order = displayOrder(q, seed);
  const weights = q.weights;
  return {
    id: q.id,
    section: q.section,
    topic: q.topic,
    difficulty: q.difficulty,
    stem: q.stem,
    stem_svg: q.stem_svg,
    option_type: q.option_type,
    options: order.map((i) => q.options[i]),
    answer: q.answer === null ? null : order.indexOf(q.answer),
    weights: weights ? order.map((i) => weights[i]) : null,
    explanation: q.explanation,
  };
}
