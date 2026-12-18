import type {
  CXRClass,
  DriveHistoryItem,
  LightweightModelResult,
  ModelPrediction,
  PredictResponse,
} from '../types';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3/files';
const LEGACY_APP_FOLDER_NAME = 'CXR-Analisis-Histori';
const HISTORY_FILE_NAME = 'history.json';
const INVALID_FOLDER_CHARS_RE = /[/\\]/;

/**
 * Direct Google Drive web URL pointing to a specific folder ID (e.g. `Drive Saya / bigdik`).
 */
export function getGoogleDriveFolderUrl(folderId?: string | null): string | null {
  const cleanId = folderId?.trim();
  if (!cleanId) return null;
  return `https://drive.google.com/drive/folders/${encodeURIComponent(cleanId)}`;
}

/**
 * Direct Google Drive web URL preferring the containing folder ID, falling back to the file viewer URL.
 */
export function getGoogleDriveItemUrl(
  folderId?: string | null,
  fileId?: string | null
): string | null {
  const folderUrl = getGoogleDriveFolderUrl(folderId);
  if (folderUrl) return folderUrl;
  const cleanFileId = fileId?.trim();
  if (!cleanFileId) return null;
  return `https://drive.google.com/file/d/${encodeURIComponent(cleanFileId)}/view`;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Sesi akses Google Drive telah kedaluwarsa. Perbarui sesi Google Anda.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export class DriveNotFoundError extends Error {
  constructor(message = 'Berkas citra tidak ditemukan di Google Drive (HTTP 404).') {
    super(message);
    this.name = 'DriveNotFoundError';
  }
}

export class DriveForbiddenError extends Error {
  constructor(
    message = 'Akses ke berkas Google Drive ditolak (HTTP 403). Periksa izin akun Google Anda.'
  ) {
    super(message);
    this.name = 'DriveForbiddenError';
  }
}

export class DriveDuplicateEntryError extends Error {
  existingItem: DriveHistoryItem;

  constructor(existingItem: DriveHistoryItem) {
    super(
      `Data ${existingItem.caseCode} (${existingItem.filename}) sudah tersimpan di Google Drive pribadi Anda.`
    );
    this.name = 'DriveDuplicateEntryError';
    this.existingItem = existingItem;
  }
}

/**
 * Clean extra whitespace and validate user-provided folder name.
 */
export function normalizeAndValidateFolderName(rawName: string): string {
  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    throw new Error('Nama folder tidak boleh kosong.');
  }
  if (INVALID_FOLDER_CHARS_RE.test(cleaned)) {
    throw new Error('Nama folder tidak boleh mengandung karakter "/" atau "\\".');
  }
  return cleaned;
}

/**
 * Check whether an existing DriveHistoryItem represents the same default-dataset record.
 * Matches by `sourceDriveFileId`, and also falls back to `(caseCode, filename)` for legacy
 * entries copied before `sourceDriveFileId` was stored.
 */
export function matchesDefaultDatasetHistory(
  historyItem: DriveHistoryItem,
  candidate: {
    sourceDriveFileId?: string | null;
    caseCode?: string | null;
    filename?: string | null;
  }
): boolean {
  if (
    candidate.sourceDriveFileId &&
    historyItem.sourceDriveFileId &&
    historyItem.sourceDriveFileId === candidate.sourceDriveFileId
  ) {
    return true;
  }

  const candCode = (candidate.caseCode || '').trim().toLowerCase();
  const candFile = (candidate.filename || '').trim().toLowerCase();
  const histCode = (historyItem.caseCode || '').trim().toLowerCase();
  const histFile = (historyItem.filename || '').trim().toLowerCase();

  if (candCode && candFile && histCode === candCode && histFile === candFile) {
    return true;
  }

  const isDefaultSource =
    historyItem.source === 'default_dataset' || historyItem.source === 'default-dataset';
  if (isDefaultSource && candCode && histCode === candCode) {
    return true;
  }

  return false;
}

async function driveFetch(
  token: string,
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    throw new DriveAuthExpiredError();
  }

  return response;
}

async function assertDriveOk(response: Response, actionLabel: string): Promise<void> {
  if (response.ok) return;
  let detail = `HTTP ${response.status}`;
  try {
    const errJson = await response.json();
    if (errJson?.error?.message) {
      detail = errJson.error.message;
    }
  } catch {
    // Ignore JSON parse error
  }
  throw new Error(`${actionLabel} gagal: ${detail}`);
}

function stripBase64(model: ModelPrediction): LightweightModelResult {
  const {
    original_image_base64: _o,
    gradcam_overlay_base64: _ov,
    gradcam_heatmap_base64: _hm,
    ...rest
  } = model;
  return rest;
}

/**
 * List user-created root folders directly inside "Drive Saya" (created by this app).
 * Read-only and lazy: never creates any folder. Excludes any legacy `CXR-Analisis-Histori` folder.
 */
async function listRootFolderEntries(
  token: string
): Promise<Array<{ id: string; name: string }>> {
  const query = encodeURIComponent(
    `'root' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const res = await driveFetch(
    token,
    `${DRIVE_API_BASE}?q=${query}&fields=files(id,name)&pageSize=200&spaces=drive`
  );
  await assertDriveOk(res, 'Mendata folder di Drive Saya');
  const data = (await res.json()) as { files?: Array<{ id: string; name: string }> };

  return (data.files ?? [])
    .filter((entry) => entry.name.trim().toLowerCase() !== LEGACY_APP_FOLDER_NAME.toLowerCase())
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

/**
 * Read-only list of existing user folder names directly under "Drive Saya".
 * Lazy: returns `[]` without creating any folder if the user has not created one yet.
 */
export async function listUserSubfolders(token: string): Promise<string[]> {
  const entries = await listRootFolderEntries(token);
  const seen = new Set<string>();
  const names: string[] = [];
  for (const entry of entries) {
    const key = entry.name.trim().toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(entry.name);
    }
  }
  return names;
}

/**
 * Find (case-insensitive) or create a user-named folder directly in the root of "Drive Saya".
 * Never creates a wrapper/default parent folder.
 */
export async function ensureUserRootFolder(
  token: string,
  folderName: string
): Promise<{ id: string; name: string }> {
  const cleanedName = normalizeAndValidateFolderName(folderName);
  const existing = await listRootFolderEntries(token);
  const matched = existing.find(
    (entry) => entry.name.trim().toLowerCase() === cleanedName.toLowerCase()
  );
  if (matched) {
    return matched;
  }

  const createRes = await driveFetch(token, `${DRIVE_API_BASE}?fields=id,name`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: cleanedName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: ['root'],
      appProperties: {
        cxrApp: 'true',
      },
    }),
  });
  await assertDriveOk(createRes, `Membuat folder '${cleanedName}' di Drive Saya`);
  const created = (await createRes.json()) as { id: string; name: string };
  return created;
}

/**
 * Move an existing Drive image file directly into a user-named root folder in "Drive Saya"
 * using Drive v3 `PATCH` (`addParents` & `removeParents`).
 */
export async function moveDriveFileToFolder(
  token: string,
  driveFileId: string,
  oldFolderId: string | null | undefined,
  newFolderName: string
): Promise<{ folderName: string; driveFolderId: string }> {
  const targetFolder = await ensureUserRootFolder(token, newFolderName);

  // Resolve exact current parents so removeParents works even for legacy files without driveFolderId
  let previousParents: string[] = oldFolderId ? [oldFolderId] : [];
  const metaRes = await driveFetch(
    token,
    `${DRIVE_API_BASE}/${encodeURIComponent(driveFileId)}?fields=parents`
  );
  if (metaRes.ok) {
    const meta = (await metaRes.json()) as { parents?: string[] };
    if (Array.isArray(meta.parents) && meta.parents.length > 0) {
      previousParents = meta.parents;
    }
  }

  const parentsToRemove = previousParents.filter((pid) => pid !== targetFolder.id);
  const alreadyInTarget = previousParents.includes(targetFolder.id);

  if (!alreadyInTarget || parentsToRemove.length > 0) {
    const params = new URLSearchParams({ fields: 'id,parents' });
    if (!alreadyInTarget) {
      params.set('addParents', targetFolder.id);
    }
    if (parentsToRemove.length > 0) {
      params.set('removeParents', parentsToRemove.join(','));
    }

    const patchRes = await driveFetch(
      token,
      `${DRIVE_API_BASE}/${encodeURIComponent(driveFileId)}?${params.toString()}`,
      { method: 'PATCH' }
    );
    await assertDriveOk(patchRes, `Memindahkan berkas ke folder '${targetFolder.name}'`);
  }

  return {
    folderName: targetFolder.name,
    driveFolderId: targetFolder.id,
  };
}

interface HistoryFileMeta {
  id: string;
  parentFolderId: string | null;
}

interface HistoryBucket {
  fileId: string;
  parentFolderId: string | null;
  items: DriveHistoryItem[];
}

async function listAllHistoryFiles(token: string): Promise<HistoryFileMeta[]> {
  const query = encodeURIComponent(
    `name = '${HISTORY_FILE_NAME}' and trashed = false`
  );
  const res = await driveFetch(
    token,
    `${DRIVE_API_BASE}?q=${query}&fields=files(id,name,parents)&pageSize=200&spaces=drive`
  );
  await assertDriveOk(res, 'Mencari berkas indeks histori di Google Drive');
  const data = (await res.json()) as {
    files?: Array<{ id: string; name: string; parents?: string[] }>;
  };
  return (data.files ?? []).map((f) => ({
    id: f.id,
    parentFolderId: f.parents && f.parents.length > 0 ? f.parents[0] : null,
  }));
}

async function findHistoryFileInFolder(token: string, folderId: string): Promise<string | null> {
  const query = encodeURIComponent(
    `name = '${HISTORY_FILE_NAME}' and '${folderId}' in parents and trashed = false`
  );
  const res = await driveFetch(
    token,
    `${DRIVE_API_BASE}?q=${query}&fields=files(id,name)&spaces=drive`
  );
  await assertDriveOk(res, 'Mencari history.json di folder tujuan');
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files && data.files.length > 0 ? data.files[0].id : null;
}

async function readHistoryFileItems(
  token: string,
  historyFileId: string
): Promise<DriveHistoryItem[]> {
  const res = await driveFetch(
    token,
    `${DRIVE_API_BASE}/${encodeURIComponent(historyFileId)}?alt=media`
  );
  await assertDriveOk(res, 'Membaca history.json');
  const text = await res.text();
  if (!text.trim()) return [];

  try {
    const parsed = JSON.parse(text) as { items?: DriveHistoryItem[] } | DriveHistoryItem[];
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed.items)) return parsed.items;
    return [];
  } catch {
    return [];
  }
}

async function loadAllHistoryBuckets(token: string): Promise<HistoryBucket[]> {
  const files = await listAllHistoryFiles(token);
  if (files.length === 0) {
    return [];
  }

  const buckets = await Promise.all(
    files.map(async (meta): Promise<HistoryBucket> => {
      const items = await readHistoryFileItems(token, meta.id);
      return {
        fileId: meta.id,
        parentFolderId: meta.parentFolderId,
        items,
      };
    })
  );

  return buckets;
}

function mergeAndSortBuckets(buckets: HistoryBucket[]): DriveHistoryItem[] {
  const byId = new Map<string, DriveHistoryItem>();
  for (const bucket of buckets) {
    for (const item of bucket.items) {
      if (!byId.has(item.id)) {
        const resolvedFolderId = item.driveFolderId || bucket.parentFolderId || null;
        byId.set(
          item.id,
          resolvedFolderId !== item.driveFolderId
            ? { ...item, driveFolderId: resolvedFolderId }
            : item
        );
      }
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

async function deleteDriveFileQuietly(token: string, fileId: string): Promise<void> {
  try {
    const res = await driveFetch(token, `${DRIVE_API_BASE}/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
    });
    if (!res.ok && res.status !== 404) {
      console.warn(`Gagal menghapus berkas Drive ${fileId}: HTTP ${res.status}`);
    }
  } catch (err) {
    if (err instanceof DriveAuthExpiredError) {
      throw err;
    }
  }
}

async function writeHistoryJsonInFolder(
  token: string,
  folderId: string,
  items: DriveHistoryItem[],
  knownFileId?: string | null
): Promise<void> {
  const existingId = knownFileId ?? (await findHistoryFileInFolder(token, folderId));
  const jsonText = JSON.stringify({ version: 2, items }, null, 2);

  if (existingId) {
    const patchRes = await driveFetch(
      token,
      `${DRIVE_UPLOAD_BASE}/${encodeURIComponent(existingId)}?uploadType=media`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: jsonText,
      }
    );
    await assertDriveOk(patchRes, 'Memperbarui history.json');
    return;
  }

  const boundary = `cxr_history_boundary_${Date.now()}`;
  const metadata = JSON.stringify({
    name: HISTORY_FILE_NAME,
    parents: [folderId],
    mimeType: 'application/json',
    appProperties: {
      cxrApp: 'true',
    },
  });
  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonText}\r\n` +
    `--${boundary}--`;

  const createRes = await driveFetch(
    token,
    `${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id`,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );
  await assertDriveOk(createRes, 'Membuat history.json');
}

async function uploadOriginalImageToDrive(
  token: string,
  targetFolderId: string,
  file: File,
  caseCode: string
): Promise<string> {
  const boundary = `cxr_image_boundary_${Date.now()}`;
  const safeName = file.name.replace(/[^\w.\-() ]+/g, '_');
  const driveFileName = `${caseCode}_${safeName}`;
  const mimeType = file.type && file.type.startsWith('image/') ? file.type : 'image/png';

  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify({
      name: driveFileName,
      parents: [targetFolderId],
      appProperties: { cxrApp: 'true' },
    })}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`;

  const closingPart = `\r\n--${boundary}--`;

  // Preserve 100% original raw bytes without any canvas recompression
  const bodyBlob = new Blob([metadataPart, file, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const res = await driveFetch(
    token,
    `${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id,name,size`,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: bodyBlob,
    }
  );
  await assertDriveOk(res, 'Mengunggah citra asli ke Google Drive');
  const uploaded = (await res.json()) as { id: string };
  return uploaded.id;
}

export interface UploadedPdfDriveResult {
  fileId: string;
  filename: string;
  folderId: string;
  folderName: string;
  fileUrl: string;
  folderUrl: string;
}

/**
 * Upload a generated A4 clinical PDF report directly into a user-chosen folder in "Drive Saya"
 * (reusing the exact same root folders as "Histori Saya" via `ensureUserRootFolder`).
 */
export async function uploadPdfReportToDrive(
  token: string,
  pdfBlob: Blob,
  rawFilename: string,
  folderName: string
): Promise<UploadedPdfDriveResult> {
  const targetFolder = await ensureUserRootFolder(token, folderName);
  const cleanedBase = rawFilename
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ');
  const finalFilename = `${cleanedBase || 'Laporan-CXR'}.pdf`;

  const boundary = `cxr_pdf_boundary_${Date.now()}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify({
      name: finalFilename,
      parents: [targetFolder.id],
      mimeType: 'application/pdf',
      appProperties: {
        cxrApp: 'true',
        cxrType: 'pdf_report',
      },
    })}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/pdf\r\n\r\n`;

  const closingPart = `\r\n--${boundary}--`;
  const bodyBlob = new Blob([metadataPart, pdfBlob, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const res = await driveFetch(
    token,
    `${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id,name,size`,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: bodyBlob,
    }
  );
  await assertDriveOk(res, `Mengunggah laporan PDF '${finalFilename}' ke Google Drive`);
  const uploaded = (await res.json()) as { id: string; name?: string };

  return {
    fileId: uploaded.id,
    filename: uploaded.name || finalFilename,
    folderId: targetFolder.id,
    folderName: targetFolder.name,
    fileUrl: `https://drive.google.com/file/d/${encodeURIComponent(uploaded.id)}/view`,
    folderUrl: `https://drive.google.com/drive/folders/${encodeURIComponent(targetFolder.id)}`,
  };
}

/**
 * Read-only loader for user's saved analysis history across all user-created Drive folders.
 * Lazy: returns `[]` without creating any folder or file if the user has not saved yet.
 */
export async function loadUserHistory(token: string): Promise<DriveHistoryItem[]> {
  const buckets = await loadAllHistoryBuckets(token);
  return mergeAndSortBuckets(buckets);
}

export interface SaveAnalysisMetadata {
  caseCode: string;
  folderName: string;
  notes?: string;
  groundTruth?: CXRClass | null;
  isBookmarked?: boolean;
  source?: 'upload' | 'default_dataset' | 'default-dataset';
  sourceDriveFileId?: string | null;
  allowDuplicate?: boolean;
}

/**
 * Ensures the user-chosen folder directly inside "Drive Saya" (no default wrapper folder),
 * uploads the original uncompressed CXR into that folder, and updates that folder's `history.json`.
 */
export async function saveAnalysisToDrive(
  token: string,
  originalFile: File,
  analysisData: PredictResponse,
  metadata: SaveAnalysisMetadata
): Promise<DriveHistoryItem> {
  const cleanedFolderName = normalizeAndValidateFolderName(metadata.folderName);
  const allExisting = await loadUserHistory(token);
  const resolvedFilename = analysisData.filename || originalFile.name;

  const isDefaultCopy =
    metadata.source === 'default_dataset' ||
    metadata.source === 'default-dataset' ||
    Boolean(metadata.sourceDriveFileId);

  if (!metadata.allowDuplicate && isDefaultCopy) {
    const duplicate = allExisting.find((item) =>
      matchesDefaultDatasetHistory(item, {
        sourceDriveFileId: metadata.sourceDriveFileId,
        caseCode: metadata.caseCode,
        filename: resolvedFilename,
      })
    );
    if (duplicate) {
      throw new DriveDuplicateEntryError(duplicate);
    }
  }

  const targetFolder = await ensureUserRootFolder(token, cleanedFolderName);
  const driveFileId = await uploadOriginalImageToDrive(
    token,
    targetFolder.id,
    originalFile,
    metadata.caseCode
  );

  const modelsResult: LightweightModelResult[] = analysisData.results.map(stripBase64);
  const isCompare = analysisData.mode === 'compare';

  let predictedClass: CXRClass | null = null;
  let confidence = 0;
  let modelLabel = 'MobileNetV2';
  let modelKey = analysisData.result?.model_key ?? null;
  let fastestModel: string | null = null;
  let fastestLatencyMs: number | null = null;

  if (isCompare && analysisData.consensus) {
    predictedClass = analysisData.consensus.agreed_class;
    if (predictedClass !== null) {
      const agreeing = modelsResult.filter((m) => m.predicted_class === predictedClass);
      confidence =
        agreeing.length > 0
          ? Math.round(
              (agreeing.reduce((sum, m) => sum + m.confidence, 0) / agreeing.length) * 100
            ) / 100
          : analysisData.consensus.highest_confidence_model.confidence;
    } else {
      confidence = analysisData.consensus.highest_confidence_model.confidence;
    }
    modelLabel = 'Komparasi 3 Model';
    modelKey = null;
    fastestModel = analysisData.consensus.fastest_model.model_name;
    fastestLatencyMs = analysisData.consensus.fastest_model.latency_ms;
  } else if (analysisData.result) {
    predictedClass = analysisData.result.predicted_class;
    confidence = analysisData.result.confidence;
    modelLabel = analysisData.result.model_name;
    modelKey = analysisData.result.model_key;
    fastestModel = analysisData.result.model_name;
    fastestLatencyMs = analysisData.result.latency_ms;
  }

  const newItem: DriveHistoryItem = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    driveFileId,
    caseCode: metadata.caseCode.trim() || `CXR-${Date.now()}`,
    filename: resolvedFilename,
    mode: analysisData.mode,
    modelKey,
    modelLabel,
    predictedClass,
    confidence,
    groundTruth: metadata.groundTruth ?? null,
    isUnanimous: analysisData.consensus ? analysisData.consensus.is_unanimous : null,
    consensusStatus: analysisData.consensus ? analysisData.consensus.status : null,
    consensusSummary: analysisData.consensus ? analysisData.consensus.summary : null,
    fastestModel,
    fastestLatencyMs,
    modelsResult,
    laymanSummary:
      analysisData.consensus?.layman_summary ?? analysisData.result?.layman_summary ?? null,
    notes: (metadata.notes || '').trim(),
    isBookmarked: Boolean(metadata.isBookmarked),
    fileSizeBytes: originalFile.size,
    originalDimensions: analysisData.original_dimensions ?? null,
    createdAt: new Date().toISOString(),
    source: metadata.source ?? 'upload',
    sourceDriveFileId: metadata.sourceDriveFileId ?? null,
    folderName: targetFolder.name,
    driveFolderId: targetFolder.id,
  };

  // Update only the target folder's history.json directly inside "Drive Saya / <folderName>"
  const folderHistoryId = await findHistoryFileInFolder(token, targetFolder.id);
  const folderItems = folderHistoryId ? await readHistoryFileItems(token, folderHistoryId) : [];
  await writeHistoryJsonInFolder(token, targetFolder.id, [newItem, ...folderItems], folderHistoryId);

  return newItem;
}

/**
 * Update metadata fields (`caseCode`, `notes`, `groundTruth`, `isBookmarked`, `folderName`)
 * of an existing item. If `folderName` changes, physically moves the original image file
 * in Google Drive into the target root folder and updates the corresponding `history.json` files.
 */
export async function updateHistoryItem(
  token: string,
  itemId: string,
  patch: Partial<
    Pick<DriveHistoryItem, 'caseCode' | 'notes' | 'groundTruth' | 'isBookmarked' | 'folderName'>
  >
): Promise<DriveHistoryItem[]> {
  const buckets = await loadAllHistoryBuckets(token);
  const sourceBucket = buckets.find((b) => b.items.some((item) => item.id === itemId));
  if (!sourceBucket) {
    return mergeAndSortBuckets(buckets);
  }

  const targetItem = sourceBucket.items.find((item) => item.id === itemId)!;
  let resolvedFolderName = targetItem.folderName ?? null;
  let resolvedDriveFolderId = targetItem.driveFolderId ?? sourceBucket.parentFolderId ?? null;
  let movedToDifferentBucket = false;

  if (patch.folderName !== undefined && patch.folderName !== null && patch.folderName.trim()) {
    const cleaned = normalizeAndValidateFolderName(patch.folderName);
    const currentNormalized = (targetItem.folderName || '').trim().toLowerCase();
    const needsMove =
      cleaned.toLowerCase() !== currentNormalized ||
      !targetItem.driveFolderId ||
      sourceBucket.parentFolderId !== targetItem.driveFolderId;

    if (needsMove) {
      const moved = await moveDriveFileToFolder(
        token,
        targetItem.driveFileId,
        targetItem.driveFolderId,
        cleaned
      );
      resolvedFolderName = moved.folderName;
      resolvedDriveFolderId = moved.driveFolderId;
      movedToDifferentBucket = moved.driveFolderId !== sourceBucket.parentFolderId;
    }
  }

  const updatedItem: DriveHistoryItem = {
    ...targetItem,
    ...patch,
    caseCode: patch.caseCode !== undefined ? patch.caseCode.trim() : targetItem.caseCode,
    notes: patch.notes !== undefined ? patch.notes.trim() : targetItem.notes,
    folderName: resolvedFolderName,
    driveFolderId: resolvedDriveFolderId,
  };

  if (movedToDifferentBucket && resolvedDriveFolderId) {
    // 1. Remove from source folder's history.json (delete file if now empty)
    const remainingInSource = sourceBucket.items.filter((item) => item.id !== itemId);
    sourceBucket.items = remainingInSource;
    if (remainingInSource.length === 0) {
      await deleteDriveFileQuietly(token, sourceBucket.fileId);
    } else if (sourceBucket.parentFolderId) {
      await writeHistoryJsonInFolder(
        token,
        sourceBucket.parentFolderId,
        remainingInSource,
        sourceBucket.fileId
      );
    }

    // 2. Insert into destination folder's history.json
    const destBucket = buckets.find((b) => b.parentFolderId === resolvedDriveFolderId);
    if (destBucket) {
      destBucket.items = [updatedItem, ...destBucket.items.filter((i) => i.id !== itemId)];
      await writeHistoryJsonInFolder(
        token,
        resolvedDriveFolderId,
        destBucket.items,
        destBucket.fileId
      );
    } else {
      const destHistoryId = await findHistoryFileInFolder(token, resolvedDriveFolderId);
      const destItems = destHistoryId ? await readHistoryFileItems(token, destHistoryId) : [];
      const nextDestItems = [updatedItem, ...destItems.filter((i) => i.id !== itemId)];
      await writeHistoryJsonInFolder(token, resolvedDriveFolderId, nextDestItems, destHistoryId);
      buckets.push({
        fileId: destHistoryId ?? `new-${resolvedDriveFolderId}`,
        parentFolderId: resolvedDriveFolderId,
        items: nextDestItems,
      });
    }
  } else {
    sourceBucket.items = sourceBucket.items.map((item) =>
      item.id === itemId ? updatedItem : item
    );
    if (sourceBucket.parentFolderId) {
      await writeHistoryJsonInFolder(
        token,
        sourceBucket.parentFolderId,
        sourceBucket.items,
        sourceBucket.fileId
      );
    } else {
      // Fallback: direct PATCH by fileId if parentFolderId is unavailable
      const patchRes = await driveFetch(
        token,
        `${DRIVE_UPLOAD_BASE}/${encodeURIComponent(sourceBucket.fileId)}?uploadType=media`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json; charset=UTF-8' },
          body: JSON.stringify({ version: 2, items: sourceBucket.items }, null, 2),
        }
      );
      await assertDriveOk(patchRes, 'Memperbarui history.json');
    }
  }

  return mergeAndSortBuckets(buckets);
}

/**
 * Delete selected history entries from their respective folder `history.json` files
 * AND delete their corresponding original image files from Google Drive.
 */
export async function deleteHistoryItems(
  token: string,
  itemIds: string[]
): Promise<DriveHistoryItem[]> {
  const idSet = new Set(itemIds);
  const buckets = await loadAllHistoryBuckets(token);
  const toDeleteFileIds = new Set<string>();

  for (const bucket of buckets) {
    const matched = bucket.items.filter((item) => idSet.has(item.id));
    if (matched.length === 0) continue;

    for (const item of matched) {
      if (item.driveFileId) {
        toDeleteFileIds.add(item.driveFileId);
      }
    }

    const remaining = bucket.items.filter((item) => !idSet.has(item.id));
    bucket.items = remaining;

    if (remaining.length === 0) {
      await deleteDriveFileQuietly(token, bucket.fileId);
    } else if (bucket.parentFolderId) {
      await writeHistoryJsonInFolder(token, bucket.parentFolderId, remaining, bucket.fileId);
    } else {
      const patchRes = await driveFetch(
        token,
        `${DRIVE_UPLOAD_BASE}/${encodeURIComponent(bucket.fileId)}?uploadType=media`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json; charset=UTF-8' },
          body: JSON.stringify({ version: 2, items: remaining }, null, 2),
        }
      );
      await assertDriveOk(patchRes, 'Memperbarui history.json');
    }
  }

  await Promise.all(
    Array.from(toDeleteFileIds).map((fileId) => deleteDriveFileQuietly(token, fileId))
  );

  return mergeAndSortBuckets(buckets);
}

/**
 * Download original unmodified image Blob/File from user's Google Drive with 20s timeout.
 */
export async function downloadOriginalFileFromDrive(
  token: string,
  driveFileId: string,
  filename: string,
  timeoutMs = 20_000
): Promise<File> {
  const controller = new AbortController();
  const timerId = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await driveFetch(
      token,
      `${DRIVE_API_BASE}/${encodeURIComponent(driveFileId)}?alt=media`,
      { signal: controller.signal }
    );

    if (res.status === 404) {
      throw new DriveNotFoundError();
    }
    if (res.status === 403) {
      throw new DriveForbiddenError();
    }
    await assertDriveOk(res, 'Mengunduh citra asli dari Google Drive');

    const blob = await res.blob();
    if (blob.size === 0) {
      throw new Error('Berkas citra asli yang diunduh dari Google Drive kosong.');
    }
    const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/png';
    return new File([blob], filename, { type: mime });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'Waktu unduh citra asli dari Google Drive melebihi batas 20 detik. Periksa koneksi lalu coba ulang.'
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timerId);
  }
}
