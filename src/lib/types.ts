export type Mode = "skd" | "skb";

export interface User {
  id: number;
  username: string;
  displayName: string | null;
  provider: string;
  formationId: string | null;
}

export interface SkbGroup {
  key: string;
  label: string;
  count?: number;
}

export interface LiveStats {
  snapshot: string;
  source: string;
  note: string;
  totals: { registered: number; submitted: number };
  quota: { published: number; total: number };
  agencyCount: number;
  submitRate: number;
  notPublished: { agency: string; quota: number | null }[];
}

export interface Meta {
  banks: { twk: number; tiu: number; tkp: number; skb: SkbGroup[]; total: number };
  skbGroups: SkbGroup[];
  live: LiveStats;
  user: User | null;
}

export interface Formation {
  id: string;
  agency: string;
  agency_short: string | null;
  title: string;
  code: string | null;
  education: string;
  education_level: string | null;
  unit: string | null;
  location: string | null;
  quota_umum: number;
  quota_disabilitas: number;
  quota_papua: number;
  quota_cumlaude: number;
  quota_total: number;
  skb_group: string;
  salary_min: number | null;
  salary_max: number | null;
  usia_min: number | null;
  usia_max: number | null;
  jenis_formasi: string | null;
  jobdesc: string | null;
  requirements: string[];
  source: string | null;
  pdf: string | null;
  page: number | null;
  skbGroupLabel?: string;
  est_applicants: number | null;
  est_low: number | null;
  est_high: number | null;
  live_applicants: number | null;
  live_submitted: number | null;
  live_odds: number | null;
  live_submitted_odds: number | null;
  live_demand: "padat" | "sedang" | "sepi" | null;
  odds: number | null;
  demand: "padat" | "sedang" | "sepi" | null;
}

export interface Facets {
  agencies: { agency: string; n: number; quota: number }[];
  levels: { level: string; n: number }[];
  groups: { grp: string; n: number; label: string }[];
  majors: { major: string; n: number }[];
  totals: { formations: number; quota: number };
  live: LiveStats;
}

export interface ClientQuestion {
  id: string;
  section: "TWK" | "TIU" | "TKP" | "SKB";
  topic: string;
  difficulty: number;
  stem: string;
  stem_svg: string | null;
  option_type: string | null;
  options: string[];
}

export interface CreatedAttempt {
  id: string;
  mode: Mode;
  groupKey: string | null;
  groupLabel: string | null;
  formationId: string | null;
  startedAt: string;
  deadlineAt: string;
  minutes: number;
  remainingMs: number;
  questions: ClientQuestion[];
}

export interface Flag {
  code: string;
  label: string;
  severity: "info" | "warn" | "cheat";
  detail?: string;
}

export interface SkdBreakdown {
  kind: "skd";
  total: number;
  max: number;
  sections: Record<
    "TWK" | "TIU" | "TKP",
    { correct: number; answered: number; total: number; points: number; max: number }
  >;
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

export type Submission = "pending" | "rank" | "casual";

export interface Result {
  attemptId: string;
  mode: Mode;
  groupKey: string | null;
  groupLabel: string | null;
  total: number;
  max: number;
  breakdown: Breakdown;
  detail?: { id: string; correct: boolean; points: number; chosen: number | null }[];
  flags: Flag[];
  severity: "cheat" | "warn" | "info" | "clean";
  durationMs: number;
  deadlineExceeded: boolean;
  submission: Submission;
  acceptedAsRank: boolean;
  needsAccount: boolean;
}

export interface AttemptDetail {
  id: string;
  mode: Mode;
  groupKey: string | null;
  groupLabel: string | null;
  formationId: string | null;
  startedAt: string;
  deadlineAt: string;
  finishedAt: string | null;
  score: number | null;
  maxScore: number | null;
  durationMs: number | null;
  breakdown: Breakdown | null;
  flags: Flag[];
  flagged: number;
  submission: Submission;
  remainingMs: number;
  minutes: number;
  questions: ClientQuestion[];
  answers: Record<string, { choice: number | null; ms?: number }> | null;
}

export interface AttemptSummary {
  id: string;
  mode: Mode;
  groupKey: string | null;
  groupLabel: string | null;
  formationId: string | null;
  startedAt: string;
  finishedAt: string | null;
  score: number | null;
  maxScore: number | null;
  durationMs: number | null;
  flagged: number;
  submission: Submission;
  flags: Flag[];
}

export interface LeaderRow {
  rank: number;
  id: string;
  mode: Mode;
  group_key: string | null;
  groupLabel: string | null;
  score: number;
  max_score: number;
  duration_ms: number;
  flagged: number;
  finished_at: string;
  username: string;
  display_name: string | null;
  agency: string | null;
  title: string | null;
}

export interface FlowStage {
  n: number;
  key: string;
  title: string;
  window: string;
  what: string;
  tips: string[];
  docs: string[];
}

export interface FlowData {
  year: number;
  source: string;
  portal: string;
  summary: string;
  stages: FlowStage[];
  rules: {
    weights: { skd: number; skb: number };
    thresholds: Record<string, Record<string, number>>;
    skdFormat: { questions: number; minutes: number; twk: number; tiu: number; tkp: number };
    rankingRule: string;
    requirements: string[];
  };
  faq: { q: string; a: string }[];
}

export interface TopicStat {
  section: string;
  topic: string;
  answered: number;
  correct: number;
  points: number;
  max: number;
  accuracy: number;
}

export interface Progress {
  attempts: number;
  rankAttempts: number;
  streak: { current: number; best: number };
  best: { twk: number; tiu: number; tkp: number; total: number };
  latest: { twk: number; tiu: number; tkp: number; total: number } | null;
  threshold: { twk: number; tiu: number; tkp: number; total: number };
  weakest: "TWK" | "TIU" | "TKP" | null;
  ready: boolean;
  topics: TopicStat[];
  focus: TopicStat | null;
}
