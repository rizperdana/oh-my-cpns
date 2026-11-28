import { Hono } from "hono";
import type { Env, AttemptRow, UserRow, Variables } from "./types";
import * as auth from "./auth";
import {
  bankStats,
  buildSkdAttempt,
  buildSkbAttempt,
  getQuestions,
  presentQuestion,
  skbGroupLabel,
  toOriginalChoice,
} from "./bank";
import { detectFlags, flagSeverity, scoreAttempt, type AnswerEntry, type ClientSignals } from "./scoring";
import type { Question } from "./scoring";
import flow from "../data/flow.json";

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

const SKD_MINUTES = 100;
const SKB_MINUTES = 60;

app.use("*", async (c, next) => {
  c.set("user", await auth.currentUser(c));
  await next();
});


app.onError((err, c) => c.json({ error: err.message || "internal_error" }, 500));

// --- meta -------------------------------------------------------------------

app.get("/api/meta", (c) =>
  c.json({
    banks: bankStats(),
    skbGroups: [...new Set(bankStats().skb.map((b) => b.key))].map((key) => ({
      key,
      label: skbGroupLabel(key),
    })),
    count: bankStats(),
    user: publicUser(c.get("user")),
  }),
);


app.get("/api/health", async (c) => {
  const row = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM formations").first<{ n: number }>();
  return c.json({ ok: true, formations: row?.n ?? 0, ts: new Date().toISOString() });
});
app.get("/api/flow", (c) => c.json(flow));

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

interface FormationRow {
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
  requirements: string | null;
  source: string | null;
}

/** requirements disimpan sebagai JSON array teks; klien menerima array. */
function formationView(row: FormationRow) {
  let requirements: string[] = [];
  if (row.requirements) {
    try {
      const parsed: unknown = JSON.parse(row.requirements);
      if (Array.isArray(parsed)) requirements = parsed.filter((x): x is string => typeof x === "string");
    } catch {
      requirements = [];
    }
  }
  return { ...row, requirements, skbGroupLabel: skbGroupLabel(row.skb_group) };
}

app.get("/api/formations", async (c) => {
  const q = (c.req.query("q") ?? "").trim();
  const agency = c.req.query("agency") ?? "";
  const level = c.req.query("level") ?? "";
  const group = c.req.query("group") ?? "";
  const major = (c.req.query("major") ?? "").trim();
  const sort = c.req.query("sort") ?? "quota";
  const page = Math.max(1, Number(c.req.query("page") ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") ?? 25) || 25));
  const offset = (page - 1) * limit;

  const where: string[] = ["quota_total > 0"];
  const params: unknown[] = [];
  if (q) {
    where.push("(title LIKE ? OR agency LIKE ? OR education LIKE ? OR unit LIKE ? OR location LIKE ?)");
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  if (agency) {
    where.push("agency = ?");
    params.push(agency);
  }
  if (level) {
    where.push("education_level = ?");
    params.push(level);
  }
  if (group) {
    where.push("skb_group = ?");
    params.push(group);
  }
  if (major) {
    where.push("EXISTS (SELECT 1 FROM formation_majors m WHERE m.formation_id = formations.id AND m.major = ?)");
    params.push(major);
  }
  const order =
    sort === "agency"
      ? "agency, title"
      : sort === "title"
        ? "title"
        : sort === "salary"
          ? "salary_max DESC, quota_total DESC"
          : "quota_total DESC, agency";
  const clause = where.join(" AND ");

  const [rows, total] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM formations WHERE ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .bind(...params, limit, offset)
      .all<FormationRow>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM formations WHERE ${clause}`)
      .bind(...params)
      .first<{ n: number }>(),
  ]);

  return c.json({
    formations: (rows.results ?? []).map(formationView),
    total: total?.n ?? 0,
    page,
    limit,
    pages: Math.max(1, Math.ceil((total?.n ?? 0) / limit)),
  });
});

app.get("/api/formations/facets", async (c) => {
  const [agencies, levels, groups, majors, totals] = await Promise.all([
    c.env.DB.prepare("SELECT agency, COUNT(*) AS n, SUM(quota_total) AS quota FROM formations GROUP BY agency ORDER BY agency").all<{ agency: string; n: number; quota: number }>(),
    c.env.DB.prepare("SELECT education_level AS level, COUNT(*) AS n FROM formations WHERE education_level IS NOT NULL GROUP BY education_level ORDER BY level").all<{ level: string; n: number }>(),
    c.env.DB.prepare("SELECT skb_group AS grp, COUNT(*) AS n FROM formations GROUP BY skb_group").all<{ grp: string; n: number }>(),
    c.env.DB.prepare("SELECT major, COUNT(*) AS n FROM formation_majors GROUP BY major ORDER BY major").all<{ major: string; n: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS formations, COALESCE(SUM(quota_total),0) AS quota FROM formations").first<{ formations: number; quota: number }>(),
  ]);
  return c.json({
    agencies: agencies.results ?? [],
    levels: levels.results ?? [],
    groups: (groups.results ?? []).map((g) => ({ ...g, label: skbGroupLabel(g.grp) })),
    majors: majors.results ?? [],
    totals: totals ?? { formations: 0, quota: 0 },
  });
});

app.get("/api/formations/:id", async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT f.*, r.items AS requirements FROM formations f LEFT JOIN formation_requirements r ON r.id = f.requirements_id WHERE f.id = ?",
  )
    .bind(c.req.param("id"))
    .first<FormationRow>();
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
  const body = await c.req.json<{ mode?: "skd" | "skb"; groupKey?: string; formationId?: string }>();
  const mode = body.mode === "skb" ? "skb" : "skd";
  const user = c.get("user");
  let groupKey = body.groupKey ?? null;
  let formationId = body.formationId ?? user?.formation_id ?? null;

  if (mode === "skb" && !groupKey && formationId) {
    const f = await c.env.DB.prepare("SELECT skb_group FROM formations WHERE id = ?").bind(formationId).first<{ skb_group: string }>();
    groupKey = f?.skb_group ?? null;
    if (!f) formationId = null;
  }
  if (mode === "skb" && formationId) {
    const f = await c.env.DB.prepare("SELECT skb_group FROM formations WHERE id = ?").bind(formationId).first<{ skb_group: string }>();
    if (f) groupKey = f.skb_group;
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
    `SELECT a.id, a.mode, a.group_key, a.score, a.max_score, a.duration_ms, a.flagged, a.finished_at,
            u.username, u.display_name, f.agency, f.title
     FROM attempts a
     JOIN users u ON u.id = a.user_id
     LEFT JOIN formations f ON f.id = a.formation_id
     WHERE ${clause}
     ORDER BY a.flagged ASC, a.score DESC, a.duration_ms ASC
     LIMIT ?`,
  )
    .bind(...params, limit)
    .all<{
      id: string;
      mode: string;
      group_key: string | null;
      score: number;
      max_score: number;
      duration_ms: number;
      flagged: number;
      finished_at: string;
      username: string;
      display_name: string | null;
      agency: string | null;
      title: string | null;
    }>();

  return c.json({
    mode,
    group: mode === "skb" ? group : null,
    groupLabel: mode === "skb" && group ? skbGroupLabel(group) : null,
    rows: (rows.results ?? []).map((r, i) => ({
      rank: i + 1,
      ...r,
      groupLabel: r.mode === "skb" ? skbGroupLabel(r.group_key) : null,
    })),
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
