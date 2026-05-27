import { fetchListingDetailWithRetry } from '../ebay/detail.js';
import { downloadListingImages } from '../images/download.js';

// Visit a listing's detail page, optionally extract enrichment fields, and
// (for graded listings) download images. One page visit serves both.
export async function enrichListing({
  page,
  listing,
  imagesRoot,
  cfg,
  detailFetchCfg,
  needDetail,
  needImages,
  rateLimits,
  detailLog,
  listingsRepo,
  imagesRepo,
  logger,
}) {
  if (!needDetail && !needImages) return;
  if (needImages && imagesRepo.hasImagesFor(listing.item_id) && !needDetail) return;

  await rateLimits.detailPage();

  let result;
  try {
    result = await fetchListingDetailWithRetry(
      page,
      listing.item_id,
      {
        wantDetail: needDetail,
        render: detailFetchCfg.render,
      },
      detailFetchCfg.retry,
    );
  } catch (err) {
    if (needDetail) detailLog.bumpDetailFailed(1);
    logger.warn({ itemId: listing.item_id, err: err.message }, 'detail fetch failed');
    return;
  }

  const { imageUrls, detail } = result;

  if (needDetail) {
    if (detail) {
      listingsRepo.patchDetail(listing.item_id, detail);
      detailLog.bumpDetailFetched(1);
    } else {
      detailLog.bumpDetailFailed(1);
    }
  }

  if (needImages && imageUrls.length > 0) {
    const rows = await downloadListingImages({
      itemId: listing.item_id,
      urls: imageUrls,
      imagesRoot,
      maxImages: cfg.images.maxPerListing,
      shardWidth: cfg.images.shardWidth,
      parallel: cfg.workers.imageParallelPerListing,
      timeoutMs: cfg.images.requestTimeoutMs,
    });
    if (rows.length > 0) imagesRepo.insertMany(rows);
  }
}
