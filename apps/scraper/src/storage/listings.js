export function makeListingsRepo(db) {
  const upsertSold = db.prepare(`
    INSERT INTO listings_sold (
      item_id, set_id, card_id, set_total, title, raw_price_text, price_cents, currency,
      ebay_cond_label_raw, cond_label, edition, grader, grade, sold_date, url,
      potential_outlier, outlier_direction, potential_mismatch, mismatch_flags_json,
      scraped_at, run_id
    ) VALUES (
      @item_id, @set_id, @card_id, @set_total, @title, @raw_price_text, @price_cents, @currency,
      @ebay_cond_label_raw, @cond_label, @edition, @grader, @grade, @sold_date, @url,
      @potential_outlier, @outlier_direction, @potential_mismatch, @mismatch_flags_json,
      @scraped_at, @run_id
    )
    ON CONFLICT(item_id) DO UPDATE SET
      title = excluded.title,
      raw_price_text = excluded.raw_price_text,
      price_cents = excluded.price_cents,
      currency = excluded.currency,
      ebay_cond_label_raw = excluded.ebay_cond_label_raw,
      cond_label = excluded.cond_label,
      edition = excluded.edition,
      grader = excluded.grader,
      grade = excluded.grade,
      sold_date = excluded.sold_date,
      url = excluded.url,
      potential_mismatch = excluded.potential_mismatch,
      mismatch_flags_json = excluded.mismatch_flags_json,
      scraped_at = excluded.scraped_at
  `);

  const patchDetail = db.prepare(`
    UPDATE listings_sold SET
      item_specifics_json = ?,
      shipping_cost_cents = ?,
      seller_name = ?,
      seller_feedback = ?,
      detail_fetched_at = ?
    WHERE item_id = ?
  `);

  const markOutlier = db.prepare(`
    UPDATE listings_sold SET potential_outlier = ?, outlier_direction = ? WHERE item_id = ?
  `);

  const insertMany = db.transaction((rows) => {
    for (const r of rows) upsertSold.run(r);
  });

  return {
    upsertSold,
    upsertSoldMany: insertMany,
    patchDetail: (itemId, detail) =>
      patchDetail.run(
        detail.itemSpecifics ? JSON.stringify(detail.itemSpecifics) : null,
        detail.shippingCostCents ?? null,
        detail.sellerName ?? null,
        detail.sellerFeedback ?? null,
        new Date().toISOString(),
        itemId,
      ),
    markOutlier: (itemId, isOutlier, direction) =>
      markOutlier.run(isOutlier ? 1 : 0, direction ?? null, itemId),
  };
}
