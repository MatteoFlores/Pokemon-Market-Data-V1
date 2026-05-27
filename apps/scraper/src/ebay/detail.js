import { sleep } from './rateLimits.js';

// Visit a listing's eBay page and extract image URLs + (optionally) item
// specifics, shipping, and seller fields. One DOM pass serves both needs so a
// graded listing never costs two page loads. Mirrors old repo
// scrape_sold_with_images.js:486 — the page.evaluate block is ported verbatim
// (selectors are eBay's current layout and stable).
export async function fetchListingDetail(page, itemId, { wantDetail, render }) {
  const url = `https://www.ebay.com/itm/${itemId}`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await sleep(1200);

  const title = await page.title();
  if (title.includes('Pardon') || title.includes('Checking')) {
    await sleep(6000);
  }

  if (wantDetail) {
    try {
      await page.evaluate(() => window.scrollBy(0, 1600));
    } catch {}
    try {
      await page.waitForSelector('dl.ux-labels-values, .x-prp-product-details_name', {
        timeout: render.specificsWaitMs,
      });
    } catch {}
    await sleep(render.postLoadSettleMs);
  }

  return await page.evaluate((extractDetail) => {
    // ── Image URLs (always) ──
    const urls = new Set();
    document
      .querySelectorAll('div.ux-image-carousel-item img, div.img-cover img, img.img')
      .forEach((img) => {
        const src = img.dataset.src || img.src || '';
        if (src.includes('i.ebayimg.com') && !src.includes('s-l64')) {
          urls.add(src.replace(/s-l\d+/, 's-l1600'));
        }
      });
    document.querySelectorAll('img[src*="i.ebayimg.com"]').forEach((img) => {
      const src = img.src || '';
      if (!src.includes('s-l64') && !src.includes('s-l96')) {
        urls.add(src.replace(/s-l\d+/, 's-l1600'));
      }
    });
    const imageUrls = [...urls];

    if (!extractDetail) return { imageUrls, detail: null };

    // ── Item specifics ──
    // dl[data-testid="ux-labels-values"] holds clean label/value pairs.
    // The catalog panel reuses ux-labels-values class but scrambles pairing —
    // reject any value with a newline to keep only clean rows.
    const itemSpecifics = {};
    const addPair = (k, v) => {
      if (!k || !v) return;
      if (v.includes('\n')) return;
      if (!(k in itemSpecifics)) itemSpecifics[k] = v;
    };
    document.querySelectorAll('dl[data-testid="ux-labels-values"]').forEach((dl) => {
      addPair(
        dl.querySelector('.ux-labels-values__labels')?.innerText?.trim(),
        dl.querySelector('.ux-labels-values__values')?.innerText?.trim(),
      );
    });
    if (Object.keys(itemSpecifics).length === 0) {
      document.querySelectorAll('.x-prp-product-details_name').forEach((nameEl) => {
        addPair(
          nameEl.innerText?.trim(),
          (
            nameEl.parentElement?.nextElementSibling?.innerText ||
            nameEl.nextElementSibling?.innerText ||
            ''
          ).trim(),
        );
      });
    }

    // ── Shipping ──
    let shippingCents = null;
    const shipEl = document.querySelector(
      '.ux-labels-values--shipping .ux-labels-values__values',
    );
    const shipText =
      shipEl?.innerText ||
      [...document.querySelectorAll('*')]
        .map((e) => (e.children.length === 0 ? e.innerText || '' : ''))
        .find((t) => /shipping/i.test(t)) ||
      '';
    if (/free shipping/i.test(shipText)) {
      shippingCents = 0;
    } else {
      const m = /\$\s*([\d,]+\.?\d*)\s*shipping|shipping[^$]*\$\s*([\d,]+\.?\d*)/i.exec(shipText);
      if (m) {
        const f = parseFloat((m[1] || m[2]).replace(/,/g, ''));
        if (!isNaN(f)) shippingCents = Math.round(f * 100);
      }
    }

    // ── Seller ──
    let sellerName = null;
    let sellerFeedback = null;
    const sellerBlocks = [
      document.querySelector('.x-sellercard-atf__info__about-seller')?.innerText,
      document.querySelector('.x-sellercard-atf__data-item')?.innerText,
      document.querySelector('.ux-seller-section__item--seller')?.innerText,
    ].filter(Boolean);
    for (const blk of sellerBlocks) {
      const m = /^([^\n(]+?)\s*\(?\s*(\d[\d,]*)\s*\)?/.exec(blk.trim());
      if (m && !/^\d+(\.\d+)?%/.test(blk.trim())) {
        if (!sellerName) sellerName = m[1].trim();
        if (sellerFeedback == null) sellerFeedback = parseInt(m[2].replace(/,/g, ''), 10);
        break;
      }
    }

    return {
      imageUrls,
      detail: {
        itemSpecifics,
        shippingCostCents: shippingCents,
        sellerName,
        sellerFeedback,
      },
    };
  }, wantDetail);
}

export async function fetchListingDetailWithRetry(page, itemId, opts, retry) {
  let lastErr;
  for (let attempt = 1; attempt <= retry.attempts; attempt++) {
    try {
      return await fetchListingDetail(page, itemId, opts);
    } catch (err) {
      lastErr = err;
      if (attempt < retry.attempts) {
        await sleep(retry.baseDelayMs * Math.pow(2, attempt - 1));
      }
    }
  }
  throw lastErr;
}
