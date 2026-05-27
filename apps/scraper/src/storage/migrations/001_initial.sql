PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_version (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scrape_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  mode TEXT NOT NULL,
  worker_id TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS listings_sold (
  item_id TEXT PRIMARY KEY,
  set_id TEXT,
  card_id TEXT,
  set_total INTEGER,
  title TEXT NOT NULL,
  raw_price_text TEXT,
  price_cents INTEGER,
  currency TEXT,
  ebay_cond_label_raw TEXT,
  cond_label TEXT,
  edition TEXT,
  grader TEXT,
  grade REAL,
  sold_date TEXT,
  url TEXT NOT NULL,
  shipping_cost_cents INTEGER,
  seller_name TEXT,
  seller_feedback INTEGER,
  item_specifics_json TEXT,
  description TEXT,
  description_fetched_at TEXT,
  potential_outlier INTEGER DEFAULT 0,
  outlier_direction TEXT,
  potential_mismatch INTEGER DEFAULT 0,
  mismatch_flags_json TEXT,
  detail_fetched_at TEXT,
  scraped_at TEXT NOT NULL,
  run_id INTEGER REFERENCES scrape_runs(id)
);
CREATE INDEX IF NOT EXISTS idx_sold_set_card ON listings_sold(set_id, card_id);
CREATE INDEX IF NOT EXISTS idx_sold_date ON listings_sold(sold_date);
CREATE INDEX IF NOT EXISTS idx_sold_grader ON listings_sold(grader) WHERE grader IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sold_mismatch ON listings_sold(potential_mismatch) WHERE potential_mismatch = 1;

CREATE TABLE IF NOT EXISTS listings_active_psa (
  item_id TEXT PRIMARY KEY,
  set_id TEXT,
  card_id TEXT,
  title TEXT NOT NULL,
  raw_price_text TEXT,
  price_cents INTEGER,
  currency TEXT,
  ebay_cond_label_raw TEXT,
  psa_grade REAL,
  edition TEXT,
  url TEXT NOT NULL,
  seller_name TEXT,
  seller_feedback INTEGER,
  item_specifics_json TEXT,
  description TEXT,
  description_fetched_at TEXT,
  psa_cert_number TEXT,
  psa_cert_verified INTEGER DEFAULT 0,
  scraped_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  run_id INTEGER REFERENCES scrape_runs(id)
);
CREATE INDEX IF NOT EXISTS idx_active_set_card ON listings_active_psa(set_id, card_id);

CREATE TABLE IF NOT EXISTS images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id TEXT NOT NULL,
  source TEXT NOT NULL,
  position INTEGER NOT NULL,
  file_path TEXT NOT NULL,
  source_url TEXT,
  bytes INTEGER,
  downloaded_at TEXT NOT NULL,
  UNIQUE(item_id, position)
);
CREATE INDEX IF NOT EXISTS idx_images_item ON images(item_id);

CREATE TABLE IF NOT EXISTS card_progress (
  card_id TEXT PRIMARY KEY,
  set_id TEXT NOT NULL,
  last_scraped_at TEXT,
  last_attempt_at TEXT,
  last_sold_date_seen TEXT,
  listings_count INTEGER DEFAULT 0,
  status TEXT,
  consecutive_failures INTEGER DEFAULT 0,
  error TEXT
);
CREATE INDEX IF NOT EXISTS idx_progress_status ON card_progress(status);
CREATE INDEX IF NOT EXISTS idx_progress_set ON card_progress(set_id);

CREATE TABLE IF NOT EXISTS detail_fetch_log (
  day TEXT PRIMARY KEY,
  scraped INTEGER DEFAULT 0,
  detail_fetched INTEGER DEFAULT 0,
  detail_skipped INTEGER DEFAULT 0,
  detail_failed INTEGER DEFAULT 0
);
