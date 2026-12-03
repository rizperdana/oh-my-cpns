export interface Question {
  id: string;
  section: "TWK" | "TIU" | "TKP" | "SKB";
  topic: string;
  group_key: string | null;
  difficulty: number;
  stem: string;
  stem_svg: string | null;
  option_type: string | null;
  options: string[];
  answer: number | null;
  weights: number[] | null;
  explanation: string;
}

export interface ClientSignals {
  blur?: number;
  paste?: number;
  copy?: number;
  contextmenu?: number;
  shortcut?: number;
  fullscreen_exit?: number;
  keydown_allowed?: boolean;
  webdriver?: boolean;
  devtools?: boolean;
  visibility_hidden_ms?: number;
}

export interface AnswerEntry {
  choice: number | null;
  ms?: number;
}

export interface Flag {
  code: string;
  label: string;
  severity: "info" | "warn" | "cheat";
  detail?: string;
}

export interface QuestionScore {
  id: string;
  correct: boolean;
  points: number;
  chosen: number | null;
}

export interface SkdBreakdown {
  kind: "skd";
  total: number;
  max: number;
  sections: Record<"TWK" | "TIU" | "TKP", { correct: number; answered: number; total: number; points: number; max: number }>;
  threshold: { twk: number; tiu: number; tkp: number; total: number };
  passed: { twk: boolean; tiu: boolean; tkp: boolean; total: boolean; all: boolean };
}

export interface SkbBreakdown {
  kind: "skb";
  total: number;
  max: number;
  correct: number;
  answered: number;
  questions: number;
}

export type Breakdown = SkdBreakdown | SkbBreakdown;

const POINT_PER_CORRECT = 5;
const MAX_TKP_WEIGHT = 5;

/** Ambang batas SKD KemenPAN-RB 2026: per subtes dan total. */
export const SKD_THRESHOLD = { twk: 65, tiu: 80, tkp: 166, total: 311 } as const;

export function scoreAttempt(
  mode: "skd" | "skb",
  questions: Question[],
  answers: Record<string, AnswerEntry>,
): { total: number; max: number; breakdown: Breakdown; detail: QuestionScore[] } {
  const detail: QuestionScore[] = questions.map((q) => {
    const entry = answers[q.id];
    const chosen = entry && typeof entry.choice === "number" && entry.choice >= 0 ? entry.choice : null;
    if (q.section === "TKP") {
      const weights = q.weights ?? [1, 2, 3, 4, 5];
      const points = chosen === null ? 0 : (weights[chosen] ?? 0);
      return { id: q.id, correct: chosen !== null && points >= MAX_TKP_WEIGHT, points, chosen };
    }
    const correct = chosen !== null && q.answer !== null && chosen === q.answer;
    return { id: q.id, correct, points: correct ? POINT_PER_CORRECT : 0, chosen };
  });

  if (mode === "skd") {
    const sections: SkdBreakdown["sections"] = {
      TWK: { correct: 0, answered: 0, total: 0, points: 0, max: 0 },
      TIU: { correct: 0, answered: 0, total: 0, points: 0, max: 0 },
      TKP: { correct: 0, answered: 0, total: 0, points: 0, max: 0 },
    };
    for (const q of questions) {
      const s = sections[q.section as "TWK" | "TIU" | "TKP"];
      if (!s) continue;
      const d = detail.find((x) => x.id === q.id)!;
      s.total += 1;
      s.points += d.points;
      if (d.chosen !== null) s.answered += 1;
      if (d.correct) s.correct += 1;
      s.max += q.section === "TKP" ? MAX_TKP_WEIGHT : POINT_PER_CORRECT;
    }
    const threshold = SKD_THRESHOLD;
    const passed = {
      twk: sections.TWK.points >= threshold.twk,
      tiu: sections.TIU.points >= threshold.tiu,
      tkp: sections.TKP.points >= threshold.tkp,
      total: sections.TWK.points + sections.TIU.points + sections.TKP.points >= threshold.total,
      all: false,
    };
    passed.all = passed.twk && passed.tiu && passed.tkp;
    const total = sections.TWK.points + sections.TIU.points + sections.TKP.points;
    const max = sections.TWK.max + sections.TIU.max + sections.TKP.max;
    return { total, max, detail, breakdown: { kind: "skd", total, max, sections, threshold, passed } };
  }

  const total = detail.reduce((sum, d) => sum + d.points, 0);
  const max = questions.length * POINT_PER_CORRECT;
  const breakdown: SkbBreakdown = {
    kind: "skb",
    total,
    max,
    correct: detail.filter((d) => d.correct).length,
    answered: detail.filter((d) => d.chosen !== null).length,
    questions: questions.length,
  };
  return { total, max, detail, breakdown };
}

export function detectFlags(
  mode: "skd" | "skb",
  questions: Question[],
  answers: Record<string, AnswerEntry>,
  signals: ClientSignals,
  durationMs: number,
  deadlineExceeded: boolean,
): Flag[] {
  const flags: Flag[] = [];
  const entries = questions.map((q) => answers[q.id]).filter(Boolean) as AnswerEntry[];
  const answered = entries.filter((e) => e.choice !== null && e.choice !== undefined);
  const timings = answered.map((e) => e.ms).filter((ms): ms is number => typeof ms === "number" && ms >= 0);
  const median = (xs: number[]) => {
    if (!xs.length) return 0;
    const sorted = [...xs].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };
  const medianMs = median(timings);

  if ((signals.blur ?? 0) > 3) {
    flags.push({ code: "pindah_tab", label: "Berpindah tab/jendela saat ujian", severity: "warn", detail: `${signals.blur} kali` });
  } else if ((signals.blur ?? 0) > 0) {
    flags.push({ code: "pindah_tab_ringan", label: "Sempat berpindah tab", severity: "info", detail: `${signals.blur} kali` });
  }
  if ((signals.fullscreen_exit ?? 0) > 0) {
    flags.push({ code: "keluar_layar_penuh", label: "Keluar dari mode layar penuh", severity: "warn", detail: `${signals.fullscreen_exit} kali` });
  }
  if (signals.webdriver) {
    flags.push({ code: "otomasi", label: "Browser terdeteksi dikendalikan otomatis", severity: "cheat" });
  }
  if (signals.devtools) {
    flags.push({ code: "devtools", label: "Alat pengembang (DevTools) terdeteksi terbuka", severity: "warn" });
  }
  if ((signals.visibility_hidden_ms ?? 0) > 120_000) {
    flags.push({ code: "lama_tidak_terlihat", label: "Halaman lama tidak terlihat", severity: "warn", detail: `${Math.round((signals.visibility_hidden_ms ?? 0) / 1000)} detik` });
  }
  if ((signals.paste ?? 0) > 0) {
    flags.push({ code: "tempel", label: "Menempelkan (paste) teks ke halaman ujian", severity: "cheat" });
  }
  if ((signals.copy ?? 0) > 0) {
    flags.push({
      code: "salin_soal",
      label: "Menyalin teks soal saat ujian",
      severity: "cheat",
      detail: `${signals.copy} kali`,
    });
  }
  if ((signals.shortcut ?? 0) > 0) {
    flags.push({
      code: "pintasan_terlarang",
      label: "Menekan pintasan terlarang (DevTools/sumber halaman)",
      severity: "cheat",
      detail: `${signals.shortcut} kali`,
    });
  }
  if ((signals.contextmenu ?? 0) > 0) {
    flags.push({
      code: "menu_klik_kanan",
      label: "Membuka menu klik kanan saat ujian",
      severity: "warn",
      detail: `${signals.contextmenu} kali`,
    });
  }
  if (timings.length > 0 && medianMs < 900 && answered.length > 10) {
    flags.push({ code: "terlalu_cepat", label: "Kecepatan menjawab tidak wajar", severity: "cheat", detail: `median ${medianMs} ms/soal` });
  }
  if (answered.length > 20 && timings.length < answered.length * 0.5) {
    flags.push({ code: "waktu_hilang", label: "Data waktu menjawab tidak lengkap", severity: "warn" });
  }
  if (deadlineExceeded) {
    flags.push({ code: "melewati_batas_waktu", label: "Dikirim melewati batas waktu", severity: "warn" });
  }
  // Batas waktu harus dihitung per soal yang benar-benar dijawab: peserta yang
  // selesai lebih awal tetap wajar, tapi 40 soal dalam 30 detik tidak.
  const tooFastPerQuestion = answered.length >= 10 && durationMs < answered.length * 2_000;
  if (tooFastPerQuestion) {
    flags.push({
      code: "selesai_terlalu_cepat",
      label: "Kecepatan mengerjakan tidak wajar",
      severity: "cheat",
      detail: `${answered.length} soal dalam ${Math.round(durationMs / 1000)} detik`,
    });
  }
  return flags;
}

export function flagSeverity(flags: Flag[]): "cheat" | "warn" | "info" | "clean" {
  if (flags.some((f) => f.severity === "cheat")) return "cheat";
  if (flags.some((f) => f.severity === "warn")) return "warn";
  if (flags.length) return "info";
  return "clean";
}
