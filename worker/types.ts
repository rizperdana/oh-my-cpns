export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}

export interface UserRow {
  id: number;
  username: string;
  display_name: string | null;
  password_hash: string | null;
  password_salt: string | null;
  provider: string;
  email: string | null;
  google_sub: string | null;
  formation_id: string | null;
  created_at: string;
}

export interface AttemptRow {
  id: string;
  user_id: number | null;
  mode: "skd" | "skb";
  group_key: string | null;
  formation_id: string | null;
  question_ids: string;
  started_at: string;
  deadline_at: string;
  finished_at: string | null;
  duration_ms: number | null;
  score: number | null;
  max_score: number | null;
  breakdown: string | null;
  answers: string | null;
  signals: string | null;
  flags: string | null;
  flagged: number;
  submission: "pending" | "rank" | "casual";
  created_at: string;
}

export type Variables = { user: UserRow | null };
