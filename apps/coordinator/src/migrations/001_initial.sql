PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_version (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workers (
  worker_id TEXT PRIMARY KEY,
  nickname TEXT,
  last_heartbeat_at TEXT,
  last_status_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  work_type TEXT NOT NULL,
  work_key TEXT NOT NULL,
  worker_id TEXT REFERENCES workers(worker_id),
  claimed_at TEXT NOT NULL,
  heartbeat_at TEXT NOT NULL,
  lease_expires_at TEXT NOT NULL,
  completed_at TEXT,
  status TEXT NOT NULL,
  failed_attempts INTEGER DEFAULT 0,
  notes TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_claim
  ON claims(work_type, work_key)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_claims_expiry
  ON claims(lease_expires_at)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_claims_status
  ON claims(status);
