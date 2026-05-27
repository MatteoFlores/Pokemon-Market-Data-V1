import { join } from 'node:path';

// Shard images by the first N chars of itemId so no single directory holds
// 100k+ subfolders. Old repo didn't shard — became slow on Windows at scale.
export function shardedItemDir(imagesRoot, itemId, shardWidth = 2) {
  const shard = String(itemId).slice(0, shardWidth) || '_';
  return join(imagesRoot, shard, itemId);
}

export function imagePath(imagesRoot, itemId, position, shardWidth = 2) {
  return join(shardedItemDir(imagesRoot, itemId, shardWidth), `${position}.jpg`);
}
