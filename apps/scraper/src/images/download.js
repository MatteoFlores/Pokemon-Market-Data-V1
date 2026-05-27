import { createWriteStream, mkdirSync, statSync, unlink } from 'node:fs';
import { dirname } from 'node:path';
import http from 'node:http';
import https from 'node:https';
import { URL } from 'node:url';
import { imagePath, shardedItemDir } from './pathing.js';

// Download a single file with redirect following + dual timeout (connect + body).
// Mirrors old repo scrape_sold_with_images.js:445.
function downloadFile(url, destPath, timeoutMs) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const lib = parsed.protocol === 'https:' ? https : http;
    let file;
    try {
      mkdirSync(dirname(destPath), { recursive: true });
      file = createWriteStream(destPath);
    } catch (err) {
      return reject(err);
    }
    file.on('error', (err) => {
      try {
        file.close();
      } catch {}
      unlink(destPath, () => {});
      reject(err);
    });
    const req = lib.get(
      url,
      { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: timeoutMs },
      (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          file.close();
          unlink(destPath, () => {});
          downloadFile(res.headers.location, destPath, timeoutMs).then(resolve).catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          file.close();
          unlink(destPath, () => {});
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        // Body deadline: a server can hold a TCP connection open indefinitely
        // by trickling data; the socket idle timeout won't fire while bytes arrive.
        const bodyTimer = setTimeout(() => req.destroy(new Error('body timeout')), 60_000);
        res.pipe(file);
        file.on('finish', () => {
          clearTimeout(bodyTimer);
          file.close();
          resolve();
        });
      },
    );
    req.on('error', (err) => {
      try {
        file.close();
      } catch {}
      unlink(destPath, () => {});
      reject(err);
    });
    req.on('timeout', () => req.destroy(new Error('connect timeout')));
  });
}

// Download all URLs for a listing. Returns one row per saved image for the
// images repo. parallel = max simultaneous downloads.
export async function downloadListingImages({
  itemId,
  urls,
  imagesRoot,
  maxImages,
  shardWidth,
  parallel,
  timeoutMs,
}) {
  const slice = urls.slice(0, maxImages);
  mkdirSync(shardedItemDir(imagesRoot, itemId, shardWidth), { recursive: true });

  const rows = [];
  for (let i = 0; i < slice.length; i += parallel) {
    const batch = slice.slice(i, i + parallel);
    const results = await Promise.allSettled(
      batch.map(async (url, j) => {
        const position = i + j + 1;
        const dest = imagePath(imagesRoot, itemId, position, shardWidth);
        await downloadFile(url, dest, timeoutMs);
        let bytes = null;
        try {
          bytes = statSync(dest).size;
        } catch {}
        return { url, position, dest, bytes };
      }),
    );
    for (const r of results) {
      if (r.status === 'fulfilled') {
        rows.push({
          item_id: itemId,
          source: 'sold',
          position: r.value.position,
          file_path: r.value.dest,
          source_url: r.value.url,
          bytes: r.value.bytes,
          downloaded_at: new Date().toISOString(),
        });
      }
    }
  }
  return rows;
}
