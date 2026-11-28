-- Oh My CPNS — schema
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT,
  password_hash TEXT,
  password_salt TEXT,
  provider TEXT NOT NULL DEFAULT 'local',
  email TEXT,
  google_sub TEXT UNIQUE,
  formation_id TEXT,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  user_id INTEGER,
  mode TEXT NOT NULL,
  group_key TEXT,
  formation_id TEXT,
  question_ids TEXT NOT NULL,
  started_at TEXT NOT NULL,
  deadline_at TEXT NOT NULL,
  finished_at TEXT,
  duration_ms INTEGER,
  score INTEGER,
  max_score INTEGER,
  breakdown TEXT,
  answers TEXT,
  signals TEXT,
  flags TEXT,
  flagged INTEGER NOT NULL DEFAULT 0,
  submission TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attempts_rank ON attempts(mode, submission, score DESC);

CREATE TABLE IF NOT EXISTS formations (
  id TEXT PRIMARY KEY,
  agency TEXT NOT NULL,
  agency_short TEXT,
  title TEXT NOT NULL,
  code TEXT,
  education TEXT NOT NULL DEFAULT '',
  education_level TEXT,
  unit TEXT,
  location TEXT,
  quota_umum INTEGER NOT NULL DEFAULT 0,
  quota_disabilitas INTEGER NOT NULL DEFAULT 0,
  quota_papua INTEGER NOT NULL DEFAULT 0,
  quota_cumlaude INTEGER NOT NULL DEFAULT 0,
  quota_total INTEGER NOT NULL DEFAULT 0,
  skb_group TEXT NOT NULL DEFAULT 'administrasi',
  pdf TEXT,
  page INTEGER
);
CREATE INDEX IF NOT EXISTS idx_formations_agency ON formations(agency);
CREATE INDEX IF NOT EXISTS idx_formations_level ON formations(education_level);
CREATE INDEX IF NOT EXISTS idx_formations_group ON formations(skb_group);
