import { isManagedCacheUrl } from './imageCache';
import type { SessionHistoryItem } from '../types';

const MAX_IN_MEMORY_SESSION_ITEMS = 120;

/**
 * In-memory session store preserving full analysis results AND original File objects
 * across route transitions (/analisis <-> /riwayat <-> /ringkasan) within the active tab.
 * This guarantees reopening any session entry still supports Google Drive upload & A4 PDF print.
 */
let sessionItems: SessionHistoryItem[] = [];
const ownedPreviewUrls = new Set<string>();

function maybeRevokeUrl(url: string | null | undefined): void {
  if (!url) return;
  if (!ownedPreviewUrls.has(url)) return;
  if (isManagedCacheUrl(url)) return;
  const stillReferenced = sessionItems.some((item) => item.previewUrl === url);
  if (!stillReferenced) {
    ownedPreviewUrls.delete(url);
    URL.revokeObjectURL(url);
  }
}

export function isSessionManagedUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return ownedPreviewUrls.has(url);
}

export function getSessionHistory(): SessionHistoryItem[] {
  return sessionItems;
}

export function addSessionHistoryItem(item: SessionHistoryItem): SessionHistoryItem[] {
  let finalPreviewUrl = item.previewUrl ?? null;
  if (!finalPreviewUrl && item.originalFile) {
    finalPreviewUrl = URL.createObjectURL(item.originalFile);
    ownedPreviewUrls.add(finalPreviewUrl);
  } else if (finalPreviewUrl && finalPreviewUrl.startsWith('blob:') && !isManagedCacheUrl(finalPreviewUrl)) {
    ownedPreviewUrls.add(finalPreviewUrl);
  }

  const normalized: SessionHistoryItem = {
    ...item,
    previewUrl: finalPreviewUrl,
  };

  const next = [normalized, ...sessionItems];
  const evicted = next.slice(MAX_IN_MEMORY_SESSION_ITEMS);
  sessionItems = next.slice(0, MAX_IN_MEMORY_SESSION_ITEMS);

  for (const old of evicted) {
    maybeRevokeUrl(old.previewUrl);
  }

  return sessionItems;
}

export function updateSessionHistoryItem(
  id: string,
  patch: Partial<SessionHistoryItem>
): SessionHistoryItem[] {
  sessionItems = sessionItems.map((item) =>
    item.id === id
      ? {
          ...item,
          ...patch,
        }
      : item
  );
  return sessionItems;
}

export function removeSessionHistoryItem(id: string): SessionHistoryItem[] {
  const target = sessionItems.find((item) => item.id === id);
  sessionItems = sessionItems.filter((item) => item.id !== id);
  if (target) {
    maybeRevokeUrl(target.previewUrl);
  }
  return sessionItems;
}

export function removeSessionWorkspace(workspaceId: string): SessionHistoryItem[] {
  const removed = sessionItems.filter((item) => (item.workspaceId || item.id) === workspaceId);
  sessionItems = sessionItems.filter((item) => (item.workspaceId || item.id) !== workspaceId);
  for (const target of removed) {
    maybeRevokeUrl(target.previewUrl);
  }
  return sessionItems;
}

export function clearSessionHistoryStore(): SessionHistoryItem[] {
  const previous = sessionItems;
  sessionItems = [];
  for (const item of previous) {
    maybeRevokeUrl(item.previewUrl);
  }
  return sessionItems;
}
