import Database from 'better-sqlite3';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export function openDb(dbPath) {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');
  runMigrations(db);
  return db;
}

function runMigrations(db) {
  const migrationsDir = join(__dirname, 'migrations');
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  const currentVersion = db.pragma('user_version', { simple: true });
  for (let i = 0; i < files.length; i++) {
    const version = i + 1;
    if (version <= currentVersion) continue;
    const sql = readFileSync(join(migrationsDir, files[i]), 'utf8');
    db.exec(sql);
    db.prepare('INSERT OR IGNORE INTO schema_version (version, applied_at) VALUES (?, ?)').run(
      version,
      new Date().toISOString(),
    );
    db.pragma(`user_version = ${version}`);
  }
}

export function repoRoot() {
  return resolve(__dirname, '../../../..');
}
