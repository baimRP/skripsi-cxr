/**
 * In-memory session cache for original downloaded CXR File objects & Blob URLs
 * keyed by Google Drive file ID so repeated inspections are instantaneous.
 */

export interface CachedImageEntry {
  file: File;
  objectUrl: string;
}

const MAX_CACHED_IMAGES = 40;
const imageCache = new Map<string, CachedImageEntry>();

export function buildImageCacheKey(
  scope: 'user-drive' | 'default-dataset',
  driveFileId: string
): string {
  return `${scope}:${driveFileId}`;
}

export function getCachedDriveImage(
  scope: 'user-drive' | 'default-dataset',
  driveFileId: string
): CachedImageEntry | null {
  const key = buildImageCacheKey(scope, driveFileId);
  const existing = imageCache.get(key);
  if (!existing) return null;

  // Refresh LRU recency
  imageCache.delete(key);
  imageCache.set(key, existing);
  return existing;
}

export function setCachedDriveImage(
  scope: 'user-drive' | 'default-dataset',
  driveFileId: string,
  file: File
): CachedImageEntry {
  const key = buildImageCacheKey(scope, driveFileId);
  const previous = imageCache.get(key);
  if (previous) {
    URL.revokeObjectURL(previous.objectUrl);
    imageCache.delete(key);
  }

  const entry: CachedImageEntry = {
    file,
    objectUrl: URL.createObjectURL(file),
  };
  imageCache.set(key, entry);

  while (imageCache.size > MAX_CACHED_IMAGES) {
    const oldestKey = imageCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = imageCache.get(oldestKey);
    if (oldest) {
      URL.revokeObjectURL(oldest.objectUrl);
    }
    imageCache.delete(oldestKey);
  }

  return entry;
}

export function isManagedCacheUrl(url: string | null): boolean {
  if (!url) return false;
  for (const entry of imageCache.values()) {
    if (entry.objectUrl === url) return true;
  }
  return false;
}
