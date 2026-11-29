import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Context } from "hono";
import type { Env, UserRow, Variables } from "./types";

type Ctx = Context<{ Bindings: Env; Variables: Variables }>;

const SESSION_COOKIE = "omc_session";
const SESSION_DAYS = 30;
// Workers caps PBKDF2 at 100k iterations; anything higher throws on deriveBits.
const PBKDF2_ITERATIONS = 100_000;

const enc = new TextEncoder();

export function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomToken(bytes = 32): string {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return toHex(buf);
}

export async function sha256(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

export async function hashPassword(password: string, salt = randomToken(16)): Promise<{ hash: string; salt: string }> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return { hash: toHex(bits), salt };
}

export async function verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
  const derived = await hashPassword(password, salt);
  // constant-time compare
  if (derived.hash.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i++) diff |= derived.hash.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

export async function createSession(c: Ctx, userId: number): Promise<void> {
  const token = randomToken();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 864e5);
  // Drop this user's lapsed sessions so the table cannot grow without bound.
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?").bind(userId, now.toISOString()),
    c.env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(
      await sha256(token),
      userId,
      now.toISOString(),
      expires.toISOString(),
    ),
  ]);
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession(c: Ctx): Promise<void> {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
}

export async function currentUser(c: Ctx): Promise<UserRow | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;
  const row = await c.env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(await sha256(token), new Date().toISOString())
    .first<UserRow>();
  return row ?? null;
}

export async function uniqueUsername(db: D1Database, base: string): Promise<string> {
  const clean = base.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20) || "cpns";
  let candidate = clean.length < 3 ? `${clean}_${randomToken(2)}` : clean;
  for (let i = 0; i < 20; i++) {
    const hit = await db.prepare("SELECT 1 FROM users WHERE username = ?").bind(candidate).first();
    if (!hit) return candidate;
    candidate = `${clean.slice(0, 16)}_${randomToken(2)}`;
  }
  return `user_${randomToken(4)}`;
}

export interface GoogleProfile {
  sub: string;
  email: string | undefined;
  name: string | undefined;
}

export async function exchangeGoogleCode(env: Env, code: string): Promise<GoogleProfile> {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw new Error("google_not_configured");
  const redirectUri = `${env.APP_URL ?? "http://localhost:8787"}/api/auth/google/callback`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) throw new Error(`google_token_${tokenRes.status}`);
  const tokens = (await tokenRes.json()) as { access_token?: string };
  if (!tokens.access_token) throw new Error("google_no_access_token");
  const infoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { authorization: `Bearer ${tokens.access_token}` },
  });
  if (!infoRes.ok) throw new Error(`google_userinfo_${infoRes.status}`);
  const profile = (await infoRes.json()) as { sub: string; email?: string; name?: string };
  return { sub: profile.sub, email: profile.email, name: profile.name };
}

export const COOKIE_NAMES = { SESSION_COOKIE };
