import rawApplicants from "../data/applicants-2026.json";
import rawFormations from "../data/formations.json";
import rawRequirements from "../data/formation-requirements.json";
import { skbGroupLabel } from "./bank";

export interface ApplicantStats {
  snapshot: string;
  source: string;
  note: string;
  totals: { registered: number; submitted: number };
  quota: { published: number; total: number };
  agencyCount: number;
  submitRate: number;
  notPublished: { agency: string; quota: number | null }[];
}

const APPLICANTS = rawApplicants as {
  snapshot: string;
  source: string;
  note: string;
  totals: { registered: number; submitted: number };
  quota: { published: number; total: number };
  notPublished: { agency: string; quota: number | null }[];
  agencies: Record<string, { registered: number; submitted: number }>;
};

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
  pdf: string | null;
  page: number | null;
  salary_min: number | null;
  salary_max: number | null;
  usia_min: number | null;
  usia_max: number | null;
  jenis_formasi: string | null;
  jobdesc: string | null;
  source: string | null;
  /** Pelamar terdaftar per formasi, dialokasikan dari angka instansi BKN. */
  live_applicants: number | null;
  live_submitted: number | null;
  /** Kursi / pelamar terdaftar (BKN), makin besar makin longgar. */
  live_odds: number | null;
  /** Kursi / pelamar yang sudah submit; null bila instansi belum ada submit. */
  live_submitted_odds: number | null;
  live_demand: "padat" | "sedang" | "sepi" | null;
  est_applicants: number | null;
  est_low: number | null;
  est_high: number | null;
  /** Kursi dibagi estimasi pelamar; makin besar makin longgar. */
  odds: number | null;
  demand: "padat" | "sedang" | "sepi" | null;
}

export interface FormationRow extends Formation {
  requirements_id: string | null;
  /** pecahan `education` per jurusan, dipakai filter exact-match. */
  majors: string[];
  /** title+agency+education+unit+location huruf kecil untuk pencarian. */
  search: string;
}

const REQ = rawRequirements as Record<string, string[]>;

/**
 * Data formasi bersifat statis (hasil scrape SSCASN, di-commit di repo) jadi
 * disimpan di bundel worker, bukan D1. D1 hanya menampung users/sessions/attempts
 * yang benar-benar ditulis — kuota tulis harian gratis tidak terpakai untuk membaca.
 */
const base = (rawFormations as unknown as (Formation & { requirements_id?: string | null })[]).filter(
  (f) => f.quota_total > 0,
);

const agencyEst = new Map<string, number>();
for (const f of base) agencyEst.set(f.agency, (agencyEst.get(f.agency) ?? 0) + (f.est_applicants ?? 0));

/** Bagi angka instansi ke formasi tanpa mengubah total (metode sisa terbesar). */
function allocate(total: number, weights: number[]): number[] {
  const raw = weights.map((w) => total * w);
  const out = raw.map(Math.floor);
  const left = Math.max(0, Math.min(weights.length, total - out.reduce((a, b) => a + b, 0)));
  const order = raw
    .map((value, i) => ({ i, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < left; k++) out[order[k % order.length].i] += 1;
  return out;
}

const liveAlloc = new Map<string, { registered: number; submitted: number }>();
for (const [agency, stats] of Object.entries(APPLICANTS.agencies)) {
  const est = agencyEst.get(agency) ?? 0;
  const group = base.filter((f) => f.agency === agency && f.est_applicants != null);
  if (est <= 0 || group.length === 0) continue;
  const weights = group.map((f) => (f.est_applicants ?? 0) / est);
  const reg = allocate(stats.registered, weights);
  const sub = allocate(stats.submitted, weights);
  group.forEach((f, i) => liveAlloc.set(f.id, { registered: reg[i], submitted: sub[i] }));
}

function liveFields(f: Formation) {
  const alloc = liveAlloc.get(f.id);
  if (!alloc) {
    return {
      live_applicants: null,
      live_submitted: null,
      live_odds: null,
      live_submitted_odds: null,
      live_demand: null,
    };
  }
  const liveApplicants = alloc.registered;
  const liveSubmitted = alloc.submitted;
  const liveOdds = liveApplicants > 0 ? f.quota_total / liveApplicants : null;
  const submittedOdds = liveSubmitted > 0 ? f.quota_total / liveSubmitted : null;
  const liveDemand: Formation["live_demand"] =
    liveOdds == null ? null : liveOdds < 0.12 ? "padat" : liveOdds >= 0.5 ? "sepi" : "sedang";
  return {
    live_applicants: liveApplicants,
    live_submitted: liveSubmitted,
    live_odds: liveOdds,
    live_submitted_odds: submittedOdds,
    live_demand: liveDemand,
  };
}

export function applicantSummary(): ApplicantStats {
  return {
    snapshot: APPLICANTS.snapshot,
    source: APPLICANTS.source,
    note: APPLICANTS.note,
    totals: APPLICANTS.totals,
    quota: APPLICANTS.quota,
    agencyCount: Object.keys(APPLICANTS.agencies).length,
    submitRate: APPLICANTS.totals.registered ? APPLICANTS.totals.submitted / APPLICANTS.totals.registered : 0,
    notPublished: APPLICANTS.notPublished,
  };
}

const rows: FormationRow[] = base.map((f) => {
  const majors = [...new Set(String(f.education ?? "").split("·").map((m) => m.trim()).filter(Boolean))];
  return {
    ...f,
    ...liveFields(f),
    requirements_id: f.requirements_id ?? null,
    majors,
    search: [f.title, f.agency, f.education, f.unit ?? "", f.location ?? ""].join(" ").toLowerCase(),
  };
});

const byId = new Map(rows.map((f) => [f.id, f]));

export function formationView(f: FormationRow) {
  const { requirements_id, search, majors, ...rest } = f;
  void search;
  void majors;
  return {
    ...rest,
    requirements: (requirements_id && REQ[requirements_id]) || [],
    skbGroupLabel: skbGroupLabel(f.skb_group),
  };
}

export const formationCount = () => rows.length;

export const getFormation = (id: string) => byId.get(id);

export const formationSkbGroup = (id: string) => byId.get(id)?.skb_group ?? null;

export const formationLabel = (id: string | null) => {
  const f = id ? byId.get(id) : undefined;
  return f ? { agency: f.agency, title: f.title } : null;
};

const ORDER: Record<string, (a: FormationRow, b: FormationRow) => number> = {
  quota: (a, b) => b.quota_total - a.quota_total || a.agency.localeCompare(b.agency),
  agency: (a, b) => a.agency.localeCompare(b.agency) || a.title.localeCompare(b.title),
  title: (a, b) => a.title.localeCompare(b.title),
  salary: (a, b) => (b.salary_max ?? 0) - (a.salary_max ?? 0) || b.quota_total - a.quota_total,
  // Peluang: kursi/pelamar BKN saat ini, besar = longgar. `applicants`: pelamar BKN.
  odds: (a, b) => (b.live_odds ?? b.odds ?? 0) - (a.live_odds ?? a.odds ?? 0) || b.quota_total - a.quota_total,
  applicants: (a, b) => (b.live_applicants ?? b.est_applicants ?? 0) - (a.live_applicants ?? a.est_applicants ?? 0),
};

/** Daftar terurut dibangun sekali per kunci sort, bukan per request. */
const sorted = new Map<string, FormationRow[]>();

function sortedRows(sort: string) {
  const key = sort in ORDER ? sort : "quota";
  let list = sorted.get(key);
  if (!list) {
    list = [...rows].sort(ORDER[key]);
    sorted.set(key, list);
  }
  return list;
}

export interface FormationQuery {
  q?: string;
  agency?: string;
  level?: string;
  group?: string;
  major?: string;
  ids?: string;
  sort?: string;
  page: number;
  limit: number;
}

export function listFormations({ q, agency, level, group, major, ids, sort, page, limit }: FormationQuery) {
  const needle = (q ?? "").trim().toLowerCase();
  const wanted = ids ? new Set(ids.split(",").filter(Boolean).slice(0, 200)) : null;
  const filtered = sortedRows(sort ?? "quota").filter(
    (f) =>
      (!wanted || wanted.has(f.id)) &&
      (!needle || f.search.includes(needle)) &&
      (!agency || f.agency === agency) &&
      (!level || f.education_level === level) &&
      (!group || f.skb_group === group) &&
      (!major || f.majors.includes(major)),
  );
  const total = filtered.length;
  const start = (page - 1) * limit;
  return {
    formations: filtered.slice(start, start + limit).map(formationView),
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

export interface Facets {
  agencies: { agency: string; n: number; quota: number }[];
  levels: { level: string; n: number }[];
  groups: { grp: string; n: number; label: string }[];
  majors: { major: string; n: number }[];
  totals: { formations: number; quota: number };
  live: ApplicantStats;
}

let facets: Facets | null = null;

export function formationFacets(): Facets {
  if (facets) return facets;
  const agencies = new Map<string, { n: number; quota: number }>();
  const levels = new Map<string, number>();
  const groups = new Map<string, number>();
  const majors = new Map<string, number>();
  let quota = 0;

  for (const f of rows) {
    const a = agencies.get(f.agency) ?? { n: 0, quota: 0 };
    a.n += 1;
    a.quota += f.quota_total;
    agencies.set(f.agency, a);
    if (f.education_level) levels.set(f.education_level, (levels.get(f.education_level) ?? 0) + 1);
    groups.set(f.skb_group, (groups.get(f.skb_group) ?? 0) + 1);
    for (const m of f.majors) majors.set(m, (majors.get(m) ?? 0) + 1);
    quota += f.quota_total;
  }

  facets = {
    agencies: [...agencies]
      .map(([agency, v]) => ({ agency, n: v.n, quota: v.quota }))
      .sort((a, b) => a.agency.localeCompare(b.agency)),
    levels: [...levels]
      .map(([level, n]) => ({ level, n }))
      .sort((a, b) => a.level.localeCompare(b.level)),
    groups: [...groups].map(([grp, n]) => ({ grp, n, label: skbGroupLabel(grp) })),
    majors: [...majors]
      .map(([major, n]) => ({ major, n }))
      .sort((a, b) => a.major.localeCompare(b.major)),
    totals: { formations: rows.length, quota },
    live: applicantSummary(),
  };
  return facets;
}
