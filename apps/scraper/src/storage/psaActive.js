export function makePsaActiveRepo(db) {
  const upsert = db.prepare(`
    INSERT INTO listings_active_psa (
      item_id, set_id, card_id, title, raw_price_text, price_cents, currency,
      ebay_cond_label_raw, psa_grade, edition, url,
      scraped_at, last_seen_at, run_id
    ) VALUES (
      @item_id, @set_id, @card_id, @title, @raw_price_text, @price_cents, @currency,
      @ebay_cond_label_raw, @psa_grade, @edition, @url,
      @scraped_at, @last_seen_at, @run_id
    )
    ON CONFLICT(item_id) DO UPDATE SET
      title = excluded.title,
      raw_price_text = excluded.raw_price_text,
      price_cents = excluded.price_cents,
      currency = excluded.currency,
      ebay_cond_label_raw = excluded.ebay_cond_label_raw,
      psa_grade = excluded.psa_grade,
      edition = excluded.edition,
      last_seen_at = excluded.last_seen_at
  `);

  const patchDetail = db.prepare(`
    UPDATE listings_active_psa SET
      item_specifics_json = ?,
      seller_name = ?,
      seller_feedback = ?
    WHERE item_id = ?
  `);

  const setCert = db.prepare(`
    UPDATE listings_active_psa SET psa_cert_number = ?, psa_cert_verified = ? WHERE item_id = ?
  `);

  const upsertMany = db.transaction((rows) => {
    for (const r of rows) upsert.run(r);
  });

  return {
    upsert,
    upsertMany,
    patchDetail: (itemId, detail) =>
      patchDetail.run(
        detail.itemSpecifics ? JSON.stringify(detail.itemSpecifics) : null,
        detail.sellerName ?? null,
        detail.sellerFeedback ?? null,
        itemId,
      ),
    setCert: (itemId, certNumber, verified) => setCert.run(certNumber, verified ? 1 : 0, itemId),
  };
}
