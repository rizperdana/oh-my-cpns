import { Hono } from "hono";
import type { Env, AttemptRow, UserRow, Variables } from "./types";
import * as auth from "./auth";
import {
  bankStats,
  buildDrill,
  buildSkdAttempt,
  buildSkbAttempt,
  getQuestions,
  presentQuestion,
  listTopics,
  revealQuestion,
  skbGroupLabel,
  toOriginalChoice,
  type DrillSection,
} from "./bank";
import { allow, clientIp } from "./limit";
import { detectFlags, flagSeverity, scoreAttempt, SKD_THRESHOLD, type AnswerEntry, type ClientSignals } from "./scoring";
import type { Question } from "./scoring";
import flow from "../data/flow.json";
import {
  applicantSummary,
  formationCount,
  formationFacets,
  formationLabel,
  formationSkbGroup,
  formationView,
  getFormation,
  listFormations,
} from "./formations";

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

const SKD_MINUTES = 100;
const SKB_MINUTES = 60;

// Header keamanan dasar untuk semua respons (HTML aset dan API).
app.use("*", async (c, next) => {
  c.set("user", await auth.currentUser(c));
  await next();
  const h = c.res.headers;
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "DENY");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  if (!h.has("Content-Security-Policy")) {
    h.set(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
  }
});


app.onError((err, c) => {
  const message = err.message ?? "";
  // Kuota tulis D1 gratis (100k baris/hari) habis: beri pesan yang bisa ditindaklanjuti,
  // bukan kode SQLITE mentah.
  if (/row write limit/i.test(message)) {
    return c.json(
      {
        error: "db_write_limit",
        message: "Penyimpanan harian sedang penuh. Coba lagi setelah pukul 07.00 WIB (00.00 UTC).",
      },
      503,
    );
  }
  return c.json({ error: message || "internal_error" }, 500);
});

// --- meta -------------------------------------------------------------------

app.get("/api/meta", (c) =>
  c.json({
    banks: bankStats(),
    skbGroups: [...new Set(bankStats().skb.map((b) => b.key))].map((key) => ({
      key,
      label: skbGroupLabel(key),
    })),
    count: bankStats(),
    live: applicantSummary(),
    user: publicUser(c.get("user")),
  }),
);


app.get("/api/health", (c) =>
  c.json({ ok: true, formations: formationCount(), ts: new Date().toISOString() }),
);
app.get("/api/flow", (c) => c.json(flow));

// Latihan cepat: soal langsung dibuka jawabannya, tidak ada baris D1 yang ditulis.
app.get("/api/drill", (c) => {
  if (!allow(`drill:${clientIp(c.req.raw.headers)}`, 60, 60_000)) {
    return c.json({ error: "rate_limited", message: "Terlalu banyak permintaan. Tunggu sebentar." }, 429);
  }
  const rawSection = (c.req.query("section") ?? "TIU").toUpperCase();
  const section: DrillSection =
    rawSection === "TWK" || rawSection === "TIU" || rawSection === "TKP" || rawSection === "SKB" ? rawSection : "TIU";
  const count = Math.min(25, Math.max(5, Number(c.req.query("count") ?? 10) || 10));
  const groupKey = c.req.query("group") ?? null;
  const topic = c.req.query("topic") ?? null;
  const seed = (c.req.query("seed") ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || auth.randomToken(8);

  if (c.req.query("ids")) {
    const ids = [...new Set(c.req.query("ids")!.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 25);
    const found = getQuestions(ids);
    if (!found.length) return c.json({ error: "ids_unknown", message: "Soal tidak ditemukan di bank." }, 400);
    return c.json({
      drill: {
        section: found[0].section,
        seed,
        groupKey: null,
        groupLabel: null,
        topic: null,
        questions: found.map((q) => revealQuestion(q, seed)),
      },
    });
  }
  const questions = buildDrill(section, count, seed, groupKey, topic);
  if (!questions.length) return c.json({ error: "bank_empty" }, 503);
  return c.json({
    drill: {
      section,
      seed,
      groupKey: section === "SKB" ? groupKey : null,
      groupLabel: section === "SKB" ? skbGroupLabel(groupKey) : null,
      topic: topic || null,
      questions: questions.map((q) => revealQuestion(q, seed)),
    },
  });
});

app.get("/api/topics", (c) => {
  const rawSection = (c.req.query("section") ?? "TIU").toUpperCase();
  const section: DrillSection =
    rawSection === "TWK" || rawSection === "TIU" || rawSection === "TKP" || rawSection === "SKB" ? rawSection : "TIU";
  const groupKey = c.req.query("group") ?? null;
  return c.json({ topics: listTopics(section, groupKey) });
});

app.put("/api/me/formation", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const body = await c.req.json<{ formationId?: string | null }>();
  await c.env.DB.prepare("UPDATE users SET formation_id = ? WHERE id = ?")
    .bind(body.formationId ?? null, user.id)
    .run();
  return c.json({ ok: true, formationId: body.formationId ?? null });
});

// --- formations -------------------------------------------------------------
// Statis: dibaca dari bundel worker (worker/formations.ts), bukan D1, supaya
// kuota tulis D1 tidak terpakai untuk data yang tidak pernah berubah.

app.get("/api/formations", (c) => {
  const page = Math.max(1, Number(c.req.query("page") ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") ?? 25) || 25));
  return c.json(
    listFormations({
      q: c.req.query("q"),
      agency: c.req.query("agency"),
      level: c.req.query("level"),
      group: c.req.query("group"),
      major: c.req.query("major"),
      ids: c.req.query("ids"),
      sort: c.req.query("sort"),
      page,
      limit,
    }),
  );
});

app.get("/api/formations/facets", (c) => c.json(formationFacets()));

app.get("/api/formations/:id", (c) => {
  const row = getFormation(c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json({ formation: formationView(row) });
});

// --- attempts ---------------------------------------------------------------

interface AttemptState {
  id: string;
  mode: "skd" | "skb";
  groupKey: string | null;
  formationId: string | null;
  startedAt: string;
  deadlineAt: string;
  finishedAt: string | null;
  score: number | null;
  maxScore: number | null;
  durationMs: number | null;
  breakdown: unknown;
  flags: unknown;
  flagged: number;
  submission: string;
  remainingMs: number;
}

type StoredAttempt = AttemptRow;

function attemptView(row: StoredAttempt): AttemptState {
  return {
    id: row.id,
    mode: row.mode,
    groupKey: row.group_key,
    formationId: row.formation_id,
    startedAt: row.started_at,
    deadlineAt: row.deadline_at,
    finishedAt: row.finished_at,
    score: row.score,
    maxScore: row.max_score,
    durationMs: row.duration_ms,
    breakdown: row.breakdown ? JSON.parse(row.breakdown) : null,
    flags: row.flags ? JSON.parse(row.flags) : [],
    flagged: row.flagged,
    submission: row.submission,
    remainingMs: Math.max(0, new Date(row.deadline_at).getTime() - Date.now()),
  };
}

function clientView(questions: Question[], attemptId: string) {
  return questions.map((q) => presentQuestion(q, attemptId));
}

app.post("/api/attempts", async (c) => {
  // Satu baris D1 per attempt: batasi supaya kuota tulis harian tidak habis oleh skrip.
  if (!allow(`attempts:${clientIp(c.req.raw.headers)}`, 20, 60_000)) {
    return c.json({ error: "rate_limited", message: "Terlalu banyak ujian dibuat. Tunggu sebentar." }, 429);
  }
  const body = await c.req.json<{ mode?: "skd" | "skb"; groupKey?: string; formationId?: string }>();
  const mode = body.mode === "skb" ? "skb" : "skd";
  const user = c.get("user");
  let groupKey = body.groupKey ?? null;
  let formationId = body.formationId ?? user?.formation_id ?? null;

  if (mode === "skb" && !groupKey && formationId) {
    const g = formationSkbGroup(formationId);
    groupKey = g;
    if (!g) formationId = null;
  }
  if (mode === "skb" && formationId) {
    const g = formationSkbGroup(formationId);
    if (g) groupKey = g;
  }

  const id = auth.randomToken(9);
  const seed = auth.randomToken(12);
  const questions = mode === "skd" ? buildSkdAttempt(seed) : buildSkbAttempt(seed, groupKey);
  if (questions.length === 0) return c.json({ error: "bank_empty" }, 503);

  const started = new Date();
  const minutes = mode === "skd" ? SKD_MINUTES : SKB_MINUTES;
  const deadline = new Date(started.getTime() + minutes * 60_000);

  await c.env.DB.prepare(
    `INSERT INTO attempts (id, user_id, mode, group_key, formation_id, question_ids, started_at, deadline_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      user?.id ?? null,
      mode,
      groupKey,
      formationId,
      JSON.stringify(questions.map((q) => q.id)),
      started.toISOString(),
      deadline.toISOString(),
      started.toISOString(),
    )
    .run();

  return c.json({
    attempt: {
      id,
      mode,
      groupKey,
      groupLabel: mode === "skb" ? skbGroupLabel(groupKey) : null,
      formationId,
      startedAt: started.toISOString(),
      deadlineAt: deadline.toISOString(),
      minutes,
      remainingMs: minutes * 60_000,
      questions: clientView(questions, id),
    },
  });
});

app.get("/api/attempts/:id", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM attempts WHERE id = ?").bind(c.req.param("id")).first<StoredAttempt>();
  if (!row) return c.json({ error: "not_found" }, 404);
  const ids = JSON.parse(row.question_ids) as string[];
  const questions = getQuestions(ids);
  const view = attemptView(row);
  return c.json({
    attempt: {
      ...view,
      groupLabel: row.mode === "skb" ? skbGroupLabel(row.group_key) : null,
      minutes: row.mode === "skd" ? SKD_MINUTES : SKB_MINUTES,
      questions: row.finished_at ? [] : clientView(questions, row.id),
      answers: row.answers ? JSON.parse(row.answers) : null,
      breakdown: view.breakdown,
    },
  });
});

app.post("/api/attempts/:id/submit", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM attempts WHERE id = ?").bind(c.req.param("id")).first<StoredAttempt>();
  if (!row) return c.json({ error: "not_found" }, 404);
  if (row.finished_at) return c.json({ error: "already_submitted" }, 409);

  const body = await c.req.json<{
    answers?: Record<string, AnswerEntry>;
    signals?: ClientSignals;
    submission?: "rank" | "casual";
  }>();
  const ids = JSON.parse(row.question_ids) as string[];
  const questions = getQuestions(ids);
  const user = c.get("user");

  const answers: Record<string, AnswerEntry> = {};
  for (const q of questions) {
    const raw = body.answers?.[q.id];
    if (!raw) continue;
    const original = toOriginalChoice(q, row.id, typeof raw.choice === "number" ? raw.choice : null);
    answers[q.id] = { choice: original, ms: typeof raw.ms === "number" ? raw.ms : undefined };
  }

  const now = new Date();
  const durationMs = Math.max(0, now.getTime() - new Date(row.started_at).getTime());
  const deadlineExceeded = now.getTime() > new Date(row.deadline_at).getTime();
  const scored = scoreAttempt(row.mode, questions, answers);
  const flags = detectFlags(row.mode, questions, answers, body.signals ?? {}, durationMs, deadlineExceeded);
  const severity = flagSeverity(flags);
  const requested = body.submission === "rank" ? "rank" : "casual";
  // Skor yang terdeteksi curang tidak pernah bisa jadi skor peringkat.
  const submission = user && requested === "rank" && severity !== "cheat" ? "rank" : "casual";
  await c.env.DB.prepare(
    `UPDATE attempts SET finished_at = ?, duration_ms = ?, score = ?, max_score = ?, breakdown = ?, answers = ?,
       signals = ?, flags = ?, flagged = ?, submission = ? WHERE id = ?`,
  )
    .bind(
      now.toISOString(),
      durationMs,
      scored.total,
      scored.max,
      JSON.stringify(scored.breakdown),
      JSON.stringify(answers),
      JSON.stringify(body.signals ?? {}),
      JSON.stringify(flags),
      severity === "cheat" ? 1 : 0,
      submission,
      row.id,
    )
    .run();

  return c.json({
    result: {
      attemptId: row.id,
      mode: row.mode,
      groupKey: row.group_key,
      groupLabel: row.mode === "skb" ? skbGroupLabel(row.group_key) : null,
      total: scored.total,
      max: scored.max,
      breakdown: scored.breakdown,
      detail: scored.detail,
      flags,
      severity,
      durationMs,
      deadlineExceeded,
      submission,
      acceptedAsRank: submission === "rank",
      rankBlocked: requested === "rank" && submission !== "rank",
      needsAccount: !user && requested === "rank",
    },
  });
});

app.patch("/api/attempts/:id/submission", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const row = await c.env.DB.prepare("SELECT * FROM attempts WHERE id = ?").bind(c.req.param("id")).first<StoredAttempt>();
  if (!row) return c.json({ error: "not_found" }, 404);
  if (row.user_id !== user.id) return c.json({ error: "forbidden" }, 403);
  if (!row.finished_at) return c.json({ error: "not_finished" }, 409);
  const body = await c.req.json<{ submission?: "rank" | "casual" }>();
  const next = body.submission === "rank" ? "rank" : "casual";
  if (next === "rank" && row.flagged) return c.json({ error: "flagged_cannot_rank", message: "Skor bertanda curang tidak bisa masuk papan peringkat." }, 409);
  await c.env.DB.prepare("UPDATE attempts SET submission = ? WHERE id = ?").bind(next, row.id).run();
  return c.json({ ok: true, submission: next });
});

app.get("/api/attempts/:id/review", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM attempts WHERE id = ?").bind(c.req.param("id")).first<StoredAttempt>();
  if (!row) return c.json({ error: "not_found" }, 404);
  if (!row.finished_at) return c.json({ error: "not_finished" }, 409);
  const ids = JSON.parse(row.question_ids) as string[];
  const answers = row.answers ? (JSON.parse(row.answers) as Record<string, AnswerEntry>) : {};
  const questions = getQuestions(ids).map((q) => ({
    id: q.id,
    section: q.section,
    topic: q.topic,
    stem: q.stem,
    stem_svg: q.stem_svg,
    options: q.options,
    answer: q.answer,
    weights: q.weights,
    explanation: q.explanation,
    chosen: answers[q.id]?.choice ?? null,
  }));
  return c.json({ review: { attemptId: row.id, mode: row.mode, questions } });
});

app.get("/api/attempts", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ attempts: [] });
  const rows = await c.env.DB.prepare(
    `SELECT id, mode, group_key, formation_id, started_at, finished_at, score, max_score, duration_ms,
            flagged, submission, flags FROM attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
  )
    .bind(user.id)
    .all<StoredAttempt>();
  return c.json({
    attempts: (rows.results ?? []).map((r) => ({
      ...attemptView(r),
      groupLabel: r.mode === "skb" ? skbGroupLabel(r.group_key) : null,
    })),
  });
});

// Peta kesiapan: skor terbaik per subtes vs ambang batas, rentetan latihan,
// dan subtes terlemah — dipakai halaman Profil. Baca saja, tanpa tulis D1.
app.get("/api/progress", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const rows = await c.env.DB.prepare(
    `SELECT mode, breakdown, finished_at, flagged, submission, question_ids, answers FROM attempts
     WHERE user_id = ? AND finished_at IS NOT NULL ORDER BY created_at DESC LIMIT 50`,
  )
    .bind(user.id)
    .all<{
      mode: string;
      breakdown: string | null;
      finished_at: string;
      flagged: number;
      submission: string;
      question_ids: string;
      answers: string | null;
    }>();
  const done = rows.results ?? [];
  const threshold = SKD_THRESHOLD;
  const best = { twk: 0, tiu: 0, tkp: 0, total: 0 };
  let latest: typeof best | null = null;
  const dayKeys = new Set<string>();
  let rankAttempts = 0;
  for (const row of done) {
    if (row.submission === "rank" && !row.flagged) rankAttempts += 1;
    dayKeys.add(new Date(new Date(row.finished_at).getTime() + 7 * 3600_000).toISOString().slice(0, 10));
    if (row.mode !== "skd" || !row.breakdown) continue;
    const b = JSON.parse(row.breakdown) as {
      kind: string;
      sections?: Record<"TWK" | "TIU" | "TKP", { points: number }>;
      total?: number;
    };
    if (b.kind !== "skd" || !b.sections) continue;
    const cur = { twk: b.sections.TWK.points, tiu: b.sections.TIU.points, tkp: b.sections.TKP.points, total: b.total ?? 0 };
    best.twk = Math.max(best.twk, cur.twk);
    best.tiu = Math.max(best.tiu, cur.tiu);
    best.tkp = Math.max(best.tkp, cur.tkp);
    best.total = Math.max(best.total, cur.total);
    if (!latest) latest = cur;
  }
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  let current = 0;
  let cursor = new Date(`${today}T00:00:00Z`).getTime();
  for (;;) {
    const key = new Date(cursor).toISOString().slice(0, 10);
    if (dayKeys.has(key)) current += 1;
    else if (current > 0 || key !== today) break;
    cursor -= 86400_000;
  }
  let longest = 0;
  let run = 0;
  let prev = 0;
  for (const key of [...dayKeys].sort()) {
    const day = new Date(`${key}T00:00:00Z`).getTime();
    run = prev && day - prev <= 86400_000 * 1.5 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = day;
  }
  // Akurasi per topik: dipakai kartu "fokus berikutnya" di Profil. Diturunkan
  // dari jawaban tersimpan, jadi tidak ada kolom baru di D1.
  const topicStats = new Map<string, { section: string; topic: string; answered: number; correct: number; points: number; max: number }>();
  for (const row of done) {
    if (row.mode !== "skd" && row.mode !== "skb") continue;
    const qs = getQuestions(JSON.parse(row.question_ids) as string[]);
    if (!qs.length) continue;
    const answers = row.answers ? (JSON.parse(row.answers) as Record<string, AnswerEntry>) : {};
    const scored = scoreAttempt(row.mode as "skd" | "skb", qs, answers);
    for (let i = 0; i < qs.length; i += 1) {
      const q = qs[i];
      const d = scored.detail[i];
      const key = `${q.section}\u0000${q.topic}`;
      const agg = topicStats.get(key) ?? { section: q.section, topic: q.topic, answered: 0, correct: 0, points: 0, max: 0 };
      if (d.chosen !== null) agg.answered += 1;
      if (d.correct) agg.correct += 1;
      agg.points += d.points;
      agg.max += 5;
      topicStats.set(key, agg);
    }
  }
  const topics = [...topicStats.values()]
    .filter((t) => t.answered >= 3)
    .map((t) => ({ ...t, accuracy: t.max > 0 ? Math.round((t.points / t.max) * 100) : 0 }))
    .sort((a, b) => a.accuracy - b.accuracy || b.answered - a.answered)
    .slice(0, 12);
  const focus = topics.length && topics[0].accuracy < 70 ? topics[0] : null;
  const gaps: ["TWK" | "TIU" | "TKP", number][] = [
    ["TWK", best.twk - threshold.twk],
    ["TIU", best.tiu - threshold.tiu],
    ["TKP", best.tkp - threshold.tkp],
  ];
  return c.json({
    progress: {
      attempts: done.length,
      rankAttempts,
      streak: { current, best: longest },
      best,
      latest,
      threshold,
      weakest: done.length > 0 && gaps[0][1] < 0 ? gaps[0][0] : null,
      ready: best.total >= threshold.total && gaps[0][1] >= 0,
      topics,
      focus,
    },
  });
});

// --- leaderboard ------------------------------------------------------------

app.get("/api/leaderboard", async (c) => {
  const mode = c.req.query("mode") === "skb" ? "skb" : "skd";
  const group = c.req.query("group") ?? "";
  const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") ?? 50) || 50));
  const params: unknown[] = [mode];
  let clause = "a.mode = ? AND a.submission = 'rank' AND a.flagged = 0 AND a.user_id IS NOT NULL";
  if (mode === "skb" && group) {
    clause += " AND a.group_key = ?";
    params.push(group);
  }
  const rows = await c.env.DB.prepare(
    `SELECT a.id, a.mode, a.group_key, a.formation_id, a.score, a.max_score, a.duration_ms,
            a.flagged, a.finished_at, u.username, u.display_name
     FROM attempts a
     JOIN users u ON u.id = a.user_id
     WHERE ${clause}
     ORDER BY a.flagged ASC, a.score DESC, a.duration_ms ASC
     LIMIT ?`,
  )
    .bind(...params, limit)
    .all<{
      id: string;
      mode: string;
      group_key: string | null;
      formation_id: string | null;
      max_score: number;
      duration_ms: number;
      flagged: number;
      finished_at: string;
      username: string;
      display_name: string | null;
    }>();

  return c.json({
    mode,
    group: mode === "skb" ? group : null,
    groupLabel: mode === "skb" && group ? skbGroupLabel(group) : null,
    rows: (rows.results ?? []).map((r, i) => {
      const label = formationLabel(r.formation_id);
      return {
        rank: i + 1,
        agency: label?.agency ?? null,
        title: label?.title ?? null,
        ...r,
        groupLabel: r.mode === "skb" ? skbGroupLabel(r.group_key) : null,
      };
    }),
  });
});

// --- auth -------------------------------------------------------------------

function publicUser(user: UserRow | null) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    provider: user.provider,
    formationId: user.formation_id,
  };
}

function validCredentials(username: unknown, password: unknown): { username: string; password: string } | null {
  if (typeof username !== "string" || typeof password !== "string") return null;
  const u = username.trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,20}$/.test(u)) return null;
  if (password.length < 8 || password.length > 200) return null;
  return { username: u, password };
}

app.get("/api/auth/me", (c) => c.json({ user: publicUser(c.get("user")) }));

app.post("/api/auth/register", async (c) => {
  const body = await c.req.json<{ username?: string; password?: string; displayName?: string }>();
  const creds = validCredentials(body.username, body.password);
  if (!creds) return c.json({ error: "invalid_credentials", message: "Username 3–20 karakter (a-z, 0-9, _ .), password minimal 8 karakter." }, 400);
  if (!allow(`register:${clientIp(c.req.raw.headers)}`, 5, 10 * 60_000)) {
    return c.json({ error: "rate_limited", message: "Terlalu banyak pendaftaran dari jaringan ini. Coba lagi nanti." }, 429);
  }
  const exists = await c.env.DB.prepare("SELECT 1 FROM users WHERE username = ?").bind(creds.username).first();
  if (exists) return c.json({ error: "username_taken" }, 409);
  const { hash, salt } = await auth.hashPassword(creds.password);
  const res = await c.env.DB.prepare(
    `INSERT INTO users (username, display_name, password_hash, password_salt, provider, created_at, last_login_at)
     VALUES (?, ?, ?, ?, 'local', ?, ?)`,
  )
    .bind(creds.username, body.displayName?.trim().slice(0, 40) || creds.username, hash, salt, new Date().toISOString(), new Date().toISOString())
    .run();
  const id = Number(res.meta.last_row_id);
  await auth.createSession(c, id);
  const user = await c.env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();
  return c.json({ user: publicUser(user ?? null) });
});

app.post("/api/auth/login", async (c) => {
  const body = await c.req.json<{ username?: string; password?: string }>();
  const creds = validCredentials(body.username, body.password);
  if (!creds) return c.json({ error: "invalid_credentials" }, 400);
  if (!allow(`login:${clientIp(c.req.raw.headers)}`, 10, 5 * 60_000) || !allow(`login-user:${creds.username}`, 20, 10 * 60_000)) {
    return c.json({ error: "rate_limited", message: "Terlalu banyak percobaan masuk. Tunggu beberapa menit." }, 429);
  }
  const user = await c.env.DB.prepare("SELECT * FROM users WHERE username = ? AND provider = 'local'")
    .bind(creds.username)
    .first<UserRow>();
  if (!user?.password_hash || !user.password_salt) return c.json({ error: "invalid_login" }, 401);
  const ok = await auth.verifyPassword(creds.password, user.password_hash, user.password_salt);
  if (!ok) return c.json({ error: "invalid_login" }, 401);
  await c.env.DB.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").bind(new Date().toISOString(), user.id).run();
  await auth.createSession(c, user.id);
  return c.json({ user: publicUser(user) });
});

app.post("/api/auth/logout", async (c) => {
  await auth.destroySession(c);
  return c.json({ ok: true });
});

app.post("/api/auth/password", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "unauthorized" }, 401);
  if (user.provider !== "local" || !user.password_hash || !user.password_salt) {
    return c.json({ error: "no_password", message: "Akun ini masuk lewat Google, jadi tidak punya password lokal." }, 400);
  }
  if (!allow(`password:${user.id}`, 5, 10 * 60_000)) {
    return c.json({ error: "rate_limited", message: "Terlalu banyak percobaan ubah password. Coba lagi nanti." }, 429);
  }
  const body = await c.req.json<{ currentPassword?: string; newPassword?: string }>().catch(() => ({} as { currentPassword?: string; newPassword?: string }));
  const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const next = typeof body.newPassword === "string" ? body.newPassword : "";
  if (next.length < 8 || next.length > 200) {
    return c.json({ error: "invalid_password", message: "Password baru minimal 8 karakter." }, 400);
  }
  if (next === current) return c.json({ error: "same_password", message: "Password baru harus berbeda dari yang sekarang." }, 400);
  if (!(await auth.verifyPassword(current, user.password_hash, user.password_salt))) {
    return c.json({ error: "wrong_password", message: "Password saat ini tidak cocok." }, 400);
  }
  const { hash, salt } = await auth.hashPassword(next);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?").bind(hash, salt, user.id),
    c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
  ]);
  await auth.createSession(c, user.id);
  return c.json({ ok: true });
});

app.delete("/api/auth/account", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "unauthorized" }, 401);
  if (!allow(`delete-account:${user.id}`, 3, 10 * 60_000)) {
    return c.json({ error: "rate_limited", message: "Terlalu banyak permintaan hapus akun. Coba lagi nanti." }, 429);
  }
  const body = await c.req.json<{ confirm?: string; password?: string }>().catch(() => ({} as { confirm?: string; password?: string }));
  if ((body.confirm ?? "").trim().toLowerCase() !== user.username) {
    return c.json({ error: "confirm_mismatch", message: `Ketik username @${user.username} persis untuk konfirmasi.` }, 400);
  }
  if (user.password_hash && user.password_salt) {
    const pw = typeof body.password === "string" ? body.password : "";
    if (!(await auth.verifyPassword(pw, user.password_hash, user.password_salt))) {
      return c.json({ error: "wrong_password", message: "Password salah, akun belum dihapus." }, 400);
    }
  }
  await auth.destroySession(c);
  const db = c.env.DB;
  await db.batch([
    db.prepare("DELETE FROM attempts WHERE user_id = ?").bind(user.id),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
    db.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
  ]);
  return c.json({ ok: true });
});

app.get("/api/auth/google/start", async (c) => {
  if (!c.env.GOOGLE_CLIENT_ID) return c.json({ error: "google_not_configured" }, 503);
  const state = auth.randomToken(16);
  const redirectUri = `${c.env.APP_URL ?? new URL(c.req.url).origin}/api/auth/google/callback`;
  await c.env.DB.prepare("INSERT OR REPLACE INTO oauth_states (state, created_at) VALUES (?, ?)")
    .bind(state, new Date().toISOString())
    .run();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", c.env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return c.redirect(url.toString());
});

app.get("/api/auth/google/callback", async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state");
  const appUrl = c.env.APP_URL ?? new URL(c.req.url).origin;
  if (!code || !state) return c.redirect(`${appUrl}/masuk?error=google_dibatalkan`);
  const known = await c.env.DB.prepare("SELECT 1 FROM oauth_states WHERE state = ? AND created_at > ?")
    .bind(state, new Date(Date.now() - 10 * 60_000).toISOString())
    .first();
  if (!known) return c.redirect(`${appUrl}/masuk?error=state_tidak_valid`);
  await c.env.DB.prepare("DELETE FROM oauth_states WHERE state = ?").bind(state).run();

  try {
    const profile = await auth.exchangeGoogleCode(c.env, code);
    let user = await c.env.DB.prepare("SELECT * FROM users WHERE google_sub = ?").bind(profile.sub).first<UserRow>();
    if (!user) {
      const username = await auth.uniqueUsername(c.env.DB, profile.email?.split("@")[0] ?? profile.name ?? "cpns");
      const res = await c.env.DB.prepare(
        `INSERT INTO users (username, display_name, provider, email, google_sub, created_at, last_login_at)
         VALUES (?, ?, 'google', ?, ?, ?, ?)`,
      )
        .bind(username, profile.name?.slice(0, 40) ?? username, profile.email ?? null, profile.sub, new Date().toISOString(), new Date().toISOString())
        .run();
      user = await c.env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(Number(res.meta.last_row_id)).first<UserRow>();
    } else {
      await c.env.DB.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").bind(new Date().toISOString(), user.id).run();
    }
    if (!user) return c.redirect(`${appUrl}/masuk?error=gagal_membuat_akun`);
    await auth.createSession(c, user.id);
    return c.redirect(`${appUrl}/`);
  } catch (err) {
    return c.redirect(`${appUrl}/masuk?error=${encodeURIComponent((err as Error).message)}`);
  }
});

export default app;
