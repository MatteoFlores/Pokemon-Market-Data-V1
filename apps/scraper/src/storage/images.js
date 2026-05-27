export function makeImagesRepo(db) {
  const insert = db.prepare(`
    INSERT OR REPLACE INTO images (item_id, source, position, file_path, source_url, bytes, downloaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const countForItem = db.prepare('SELECT COUNT(*) AS n FROM images WHERE item_id = ?');

  const insertMany = db.transaction((rows) => {
    for (const r of rows) {
      insert.run(r.item_id, r.source, r.position, r.file_path, r.source_url, r.bytes, r.downloaded_at);
    }
  });

  return {
    insert: (row) =>
      insert.run(row.item_id, row.source, row.position, row.file_path, row.source_url, row.bytes, row.downloaded_at),
    insertMany,
    hasImagesFor: (itemId) => countForItem.get(itemId).n > 0,
  };
}
