export function makeRunsRepo(db) {
  const start = db.prepare(`
    INSERT INTO scrape_runs (started_at, mode, worker_id, notes)
    VALUES (?, ?, ?, ?)
  `);
  const finish = db.prepare(`UPDATE scrape_runs SET completed_at = ? WHERE id = ?`);

  return {
    start: ({ mode, workerId = null, notes = null }) => {
      const info = start.run(new Date().toISOString(), mode, workerId, notes);
      return Number(info.lastInsertRowid);
    },
    finish: (id) => finish.run(new Date().toISOString(), id),
  };
}
