import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileImage,
  Folder,
  FolderClock,
  KeyRound,
  Layers,
  List,
  Loader2,
  RefreshCw,
  RotateCcw,
  ScanEye,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  fetchDefaultDataset,
  fetchDriveProxyImageAsFile,
  getDriveProxyThumbnailUrl,
} from '../api';
import { SaveToDriveModal } from '../components/SaveToDriveModal';
import { ClinicalReticleEmblem, toRoman } from '../components/TarotCardDeck';
import { useAuth } from '../context/AuthContext';
import {
  deleteHistoryItems,
  downloadOriginalFileFromDrive,
  DriveAuthExpiredError,
  DriveDuplicateEntryError,
  getGoogleDriveFolderUrl,
  getGoogleDriveItemUrl,
  listUserSubfolders,
  loadUserHistory,
  matchesDefaultDatasetHistory,
  saveAnalysisToDrive,
  updateHistoryItem,
} from '../lib/googleDrive';
import { getCachedDriveImage, setCachedDriveImage } from '../lib/imageCache';
import {
  CLASS_ORDER,
  CLASS_STYLE_MAP,
  formatBytesId,
  formatDecimalId,
  type CXRClass,
  type DefaultDatasetItem,
  type DefaultDatasetResponse,
  type DriveHistoryItem,
  type InspectNavigationState,
  type ModelPrediction,
  type PredictResponse,
} from '../types';

type ArchiveTab = 'my-history' | 'default-dataset';
type ArchiveViewMode = 'table' | 'cards';
type DefaultStatusFilter = 'all' | 'misclassified' | 'non-unanimous';

const PAGE_SIZE = 15;
const ROOT_FOLDER_LABEL = 'Utama';
const LAST_FOLDER_STORAGE_KEY = 'cxr_last_drive_folder_v1';
const INVALID_FOLDER_CHARS_RE = /[/\\]/;

function loadLastFolderName(): string {
  try {
    return sessionStorage.getItem(LAST_FOLDER_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function saveLastFolderName(name: string): void {
  try {
    sessionStorage.setItem(LAST_FOLDER_STORAGE_KEY, name);
  } catch {
    // Ignore storage errors
  }
}

function DatasetThumbnail({ fileId, filename }: { fileId: string; filename: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-[2px] border border-[#c5b694]/70 bg-[#080f14] dark:border-[#c8a86b]/30">
      {failed ? (
        <FileImage className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
      ) : (
        <img
          src={getDriveProxyThumbnailUrl(fileId)}
          alt={filename}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      )}
    </div>
  );
}

const inflightUserDriveThumbLoads = new Map<string, Promise<string | null>>();

function UserDriveThumbnail({
  driveFileId,
  sourceDriveFileId,
  filename,
  accessToken,
  active = true,
  variant = 'table',
  dimensions,
}: {
  driveFileId: string;
  sourceDriveFileId?: string | null;
  filename: string;
  accessToken: string | null;
  active?: boolean;
  variant?: 'table' | 'card';
  dimensions?: { width: number; height: number } | null;
}) {
  const cachedInitial = getCachedDriveImage('user-drive', driveFileId)?.objectUrl ?? null;
  const [imgUrl, setImgUrl] = useState<string | null>(cachedInitial);
  const [loading, setLoading] = useState<boolean>(false);
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    const existing = getCachedDriveImage('user-drive', driveFileId)?.objectUrl ?? null;
    if (existing) {
      setImgUrl(existing);
      setLoading(false);
      setFailed(false);
      return;
    }

    if (!active) return;

    let cancelled = false;
    setLoading(true);
    setFailed(false);

    const loadImage = async (): Promise<string | null> => {
      if (accessToken && driveFileId) {
        try {
          const file = await downloadOriginalFileFromDrive(accessToken, driveFileId, filename);
          const entry = setCachedDriveImage('user-drive', driveFileId, file);
          return entry.objectUrl;
        } catch {
          // Fall back to public dataset proxy thumbnail if this item was copied from default dataset
        }
      }
      if (sourceDriveFileId) {
        return getDriveProxyThumbnailUrl(sourceDriveFileId);
      }
      return null;
    };

    const existingPromise = inflightUserDriveThumbLoads.get(driveFileId);
    const promise = existingPromise ?? loadImage();
    if (!existingPromise) {
      inflightUserDriveThumbLoads.set(driveFileId, promise);
      void promise.finally(() => {
        inflightUserDriveThumbLoads.delete(driveFileId);
      });
    }

    void promise.then((resolved) => {
      if (cancelled) return;
      if (resolved) {
        setImgUrl(resolved);
        setFailed(false);
      } else {
        setFailed(true);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [driveFileId, sourceDriveFileId, filename, accessToken, active]);

  if (variant === 'card') {
    return (
      <div className="relative h-[184px] w-full shrink-0 border-b border-[#dfd6c3] bg-[#080f14] dark:border-[#c8a86b]/20">
        {imgUrl && !failed ? (
          <img
            src={imgUrl}
            alt={filename}
            loading="lazy"
            decoding="async"
            onError={() => {
              if (sourceDriveFileId && imgUrl !== getDriveProxyThumbnailUrl(sourceDriveFileId)) {
                setImgUrl(getDriveProxyThumbnailUrl(sourceDriveFileId));
              } else {
                setFailed(true);
              }
            }}
            className="h-full w-full object-contain"
          />
        ) : loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 text-[10px] text-[#8fa3ad]">
            <Loader2 className="h-4 w-4 animate-spin text-[#5bf4e6]" strokeWidth={1.75} />
            <span className="caption-mono uppercase">Memuat Citra...</span>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center">
            <FileImage className="h-5 w-5 text-[#596870]" strokeWidth={1.5} />
          </div>
        )}
        {dimensions && (
          <span className="absolute right-2 bottom-2 rounded-[2px] border border-white/15 bg-[#0d171f]/85 px-1.5 py-0.5 font-mono tabular-nums text-[9px] text-[#aaaaaa]">
            {dimensions.width}×{dimensions.height}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border border-[#c5b694]/70 bg-[#080f14] dark:border-[#c8a86b]/30">
      {imgUrl && !failed ? (
        <img
          src={imgUrl}
          alt={filename}
          loading="lazy"
          decoding="async"
          onError={() => {
            if (sourceDriveFileId && imgUrl !== getDriveProxyThumbnailUrl(sourceDriveFileId)) {
              setImgUrl(getDriveProxyThumbnailUrl(sourceDriveFileId));
            } else {
              setFailed(true);
            }
          }}
          className="h-full w-full object-contain"
        />
      ) : loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5bf4e6]" strokeWidth={1.75} />
      ) : (
        <FileImage className="h-4 w-4 text-[#596870]" strokeWidth={1.75} />
      )}
    </div>
  );
}

function ClassPill({ cxrClass }: { cxrClass: CXRClass | null }) {
  if (!cxrClass) {
    return (
      <span className="inline-flex whitespace-nowrap rounded-[2px] border border-[#c5b694] bg-[#f3eee2] px-2 py-0.5 text-[11px] font-medium text-[#596870] dark:border-[#c8a86b]/40 dark:bg-[#15232d] dark:text-[#8fa3ad]">
        Berbeda
      </span>
    );
  }
  const style = CLASS_STYLE_MAP[cxrClass];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[2px] border px-2 py-0.5 text-[11px] font-semibold ${style.bg} ${style.text} ${style.border}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dotColor}`} />
      <span>{cxrClass}</span>
    </span>
  );
}

function formatDateTimeId(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

const MEDICAL_DISCLAIMER_FALLBACK =
  'Sistem ini hanya berfungsi sebagai alat bantu penapisan awal (second opinion) dan tidak menggantikan diagnosis klinis dokter spesialis radiologi maupun pemeriksaan medis lanjutan.';

function buildPrefetchedResponseFromHistory(item: DriveHistoryItem): PredictResponse | null {
  if (!item.modelsResult || item.modelsResult.length === 0) return null;

  const hydratedModels: ModelPrediction[] = item.modelsResult.map((m) => ({
    ...m,
    original_image_base64: '',
    gradcam_overlay_base64: '',
    gradcam_heatmap_base64: '',
  }));

  if (item.mode === 'single') {
    const single = hydratedModels[0];
    return {
      mode: 'single',
      device: 'cpu',
      filename: item.filename,
      original_dimensions: item.originalDimensions ?? { width: 224, height: 224 },
      original_image_base64: '',
      result: single,
      results: [single],
      consensus: null,
      warnings: [],
      disclaimer: MEDICAL_DISCLAIMER_FALLBACK,
    };
  }

  const votes: Record<string, number> = {};
  for (const m of hydratedModels) {
    votes[m.predicted_class] = (votes[m.predicted_class] || 0) + 1;
  }
  const agreementCount = item.predictedClass ? votes[item.predictedClass] || 0 : 1;
  const fastest = hydratedModels.reduce((a, b) => (b.latency_ms < a.latency_ms ? b : a), hydratedModels[0]);
  const highest = hydratedModels.reduce((a, b) => (b.confidence > a.confidence ? b : a), hydratedModels[0]);

  return {
    mode: 'compare',
    device: 'cpu',
    filename: item.filename,
    original_dimensions: item.originalDimensions ?? { width: 224, height: 224 },
    original_image_base64: '',
    result: null,
    results: hydratedModels,
    consensus: {
      status: item.consensusStatus ?? (item.isUnanimous ? 'unanimous' : 'majority'),
      is_unanimous: Boolean(item.isUnanimous),
      agreed_class: item.predictedClass,
      agreement_count: agreementCount,
      total_models: hydratedModels.length,
      votes,
      summary: item.consensusSummary ?? '',
      fastest_model: {
        model_key: fastest.model_key,
        model_name: item.fastestModel || fastest.model_name,
        latency_ms: item.fastestLatencyMs ?? fastest.latency_ms,
      },
      highest_confidence_model: {
        model_key: highest.model_key,
        model_name: highest.model_name,
        confidence: highest.confidence,
        predicted_class: highest.predicted_class,
      },
      layman_summary: item.laymanSummary ?? highest.layman_summary,
    },
    warnings: [],
    disclaimer: MEDICAL_DISCLAIMER_FALLBACK,
  };
}

function buildPrefetchedResponseFromDefault(item: DefaultDatasetItem): PredictResponse {
  const hydratedModels: ModelPrediction[] = item.models_result.map((m) => ({
    ...m,
    original_image_base64: '',
    gradcam_overlay_base64: '',
    gradcam_heatmap_base64: '',
  }));

  const votes: Record<string, number> = {};
  for (const m of hydratedModels) {
    votes[m.predicted_class] = (votes[m.predicted_class] || 0) + 1;
  }
  const agreementCount = votes[item.predicted_class] || 1;
  const fastest = hydratedModels.reduce((a, b) => (b.latency_ms < a.latency_ms ? b : a), hydratedModels[0]);
  const highest = hydratedModels.reduce((a, b) => (b.confidence > a.confidence ? b : a), hydratedModels[0]);

  return {
    mode: 'compare',
    device: 'cpu',
    filename: item.filename,
    original_dimensions: item.original_dimensions,
    original_image_base64: '',
    result: null,
    results: hydratedModels,
    consensus: {
      status: item.consensus_status,
      is_unanimous: item.is_unanimous,
      agreed_class: item.consensus_status === 'divergent' ? null : item.predicted_class,
      agreement_count: agreementCount,
      total_models: hydratedModels.length,
      votes,
      summary: item.consensus_summary,
      fastest_model: {
        model_key: fastest.model_key,
        model_name: item.fastest_model,
        latency_ms: item.fastest_latency_ms,
      },
      highest_confidence_model: {
        model_key: highest.model_key,
        model_name: highest.model_name,
        confidence: highest.confidence,
        predicted_class: highest.predicted_class,
      },
      layman_summary: item.layman_summary,
    },
    warnings: [],
    disclaimer: MEDICAL_DISCLAIMER_FALLBACK,
  };
}

function csvEscape(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function RiwayatPage() {
  const { accessToken, tokenExpired, markTokenExpired, refreshSession } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<ArchiveTab>('my-history');
  const [viewMode, setViewMode] = useState<ArchiveViewMode>('cards');
  const [flippedHistoryCards, setFlippedHistoryCards] = useState<Record<string, boolean>>({});
  const [flippedDatasetCards, setFlippedDatasetCards] = useState<Record<string, boolean>>({});

  // --- Tab 1: My Google Drive History ---
  const [historyItems, setHistoryItems] = useState<DriveHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState('');
  const [historyClassFilter, setHistoryClassFilter] = useState<'all' | CXRClass>('all');
  const [historyFolderFilter, setHistoryFolderFilter] = useState<string>('all');
  const [historyBookmarkOnly, setHistoryBookmarkOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [togglingBookmarkIds, setTogglingBookmarkIds] = useState<Set<string>>(new Set());
  const [exportMenu, setExportMenu] = useState<'csv' | 'json' | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  // Subfolder state for quick-select chips & modal
  const [driveSubfolders, setDriveSubfolders] = useState<string[]>([]);
  const [isLoadingFolders, setIsLoadingFolders] = useState(false);
  const [lastUsedFolder, setLastUsedFolder] = useState<string>(loadLastFolderName);

  // Edit Modal state
  const [editingItem, setEditingItem] = useState<DriveHistoryItem | null>(null);
  const [editCaseCode, setEditCaseCode] = useState('');
  const [editFolderName, setEditFolderName] = useState('');
  const [editFolderError, setEditFolderError] = useState<string | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [editGroundTruth, setEditGroundTruth] = useState<'' | CXRClass>('');
  const [editBookmarked, setEditBookmarked] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Copy-to-Drive Subfolder Modal state (Tab 2)
  const [copyModalItem, setCopyModalItem] = useState<DefaultDatasetItem | null>(null);
  const [copyModalError, setCopyModalError] = useState<string | null>(null);

  // Delete Confirmation Modal state
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // --- Tab 2: Default Kaggle Test Dataset ---
  const [defaultDataset, setDefaultDataset] = useState<DefaultDatasetResponse | null>(null);
  const [datasetLoading, setDatasetLoading] = useState(false);
  const [datasetError, setDatasetError] = useState<string | null>(null);
  const [datasetSearch, setDatasetSearch] = useState('');
  const [gtFilter, setGtFilter] = useState<'all' | CXRClass>('all');
  const [predFilter, setPredFilter] = useState<'all' | CXRClass>('all');
  const [statusFilter, setStatusFilter] = useState<DefaultStatusFilter>('all');
  const [currentPage, setCurrentPage] = useState(1);

  const [copyingFileId, setCopyingFileId] = useState<string | null>(null);
  const [copyAuthError, setCopyAuthError] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const fetchMyHistory = useCallback(async () => {
    if (!accessToken) {
      if (tokenExpired) {
        setHistoryError('Sesi Google kedaluwarsa. Klik Perbarui Sesi Google di atas.');
      }
      return;
    }

    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const [items, folders] = await Promise.all([
        loadUserHistory(accessToken),
        listUserSubfolders(accessToken).catch(() => [] as string[]),
      ]);
      setHistoryItems(items);
      setDriveSubfolders(folders);
      setSelectedIds(new Set());
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        markTokenExpired();
        setHistoryError(err.message);
      } else {
        setHistoryError(
          err instanceof Error ? err.message : 'Gagal memuat histori dari Google Drive.'
        );
      }
    } finally {
      setHistoryLoading(false);
    }
  }, [accessToken, tokenExpired, markTokenExpired]);

  const fetchKaggleDataset = useCallback(async () => {
    setDatasetLoading(true);
    setDatasetError(null);
    try {
      const data = await fetchDefaultDataset();
      setDefaultDataset(data);
    } catch (err) {
      setDatasetError(
        err instanceof Error ? err.message : 'Gagal memuat dataset uji bawaan dari backend.'
      );
    } finally {
      setDatasetLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMyHistory();
  }, [fetchMyHistory]);

  useEffect(() => {
    if (activeTab === 'default-dataset' && !defaultDataset && !datasetLoading) {
      void fetchKaggleDataset();
    }
  }, [activeTab, defaultDataset, datasetLoading, fetchKaggleDataset]);

  // Close CSV/JSON export dropdown on outside click or Escape
  useEffect(() => {
    if (!exportMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenu(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [exportMenu]);

  // Reset pagination on filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [datasetSearch, gtFilter, predFilter, statusFilter]);

  // Unique folders present in user's history (for Filter Folder dropdown)
  const historyFolderOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of historyItems) {
      set.add(item.folderName?.trim() || ROOT_FOLDER_LABEL);
    }
    return Array.from(set).sort((a, b) => {
      if (a === ROOT_FOLDER_LABEL) return -1;
      if (b === ROOT_FOLDER_LABEL) return 1;
      return a.localeCompare(b, 'id');
    });
  }, [historyItems]);

  // Merged list of real user subfolders (from Drive listing + history.json) for quick-select chips
  const availableSubfolders = useMemo(() => {
    const map = new Map<string, string>();
    for (const name of driveSubfolders) {
      const clean = name.trim();
      if (clean) map.set(clean.toLowerCase(), clean);
    }
    for (const item of historyItems) {
      const clean = item.folderName?.trim();
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), clean);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id'));
  }, [driveSubfolders, historyItems]);

  // Map folder label -> exact Google Drive folder ID so filter-level "Buka Folder" opens the exact folder
  const folderIdByLabel = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of historyItems) {
      const label = item.folderName?.trim() || ROOT_FOLDER_LABEL;
      if (item.driveFolderId && !map.has(label)) {
        map.set(label, item.driveFolderId);
      }
    }
    return map;
  }, [historyItems]);

  const activeFilteredFolderUrl =
    historyFolderFilter !== 'all'
      ? getGoogleDriveFolderUrl(folderIdByLabel.get(historyFolderFilter))
      : null;

  const bookmarkedCount = useMemo(
    () => historyItems.filter((item) => item.isBookmarked).length,
    [historyItems]
  );

  // Filtered My History (full-column, multi-keyword search)
  const filteredHistory = useMemo(() => {
    const tokens = historySearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return historyItems.filter((item) => {
      if (historyClassFilter !== 'all' && item.predictedClass !== historyClassFilter) {
        return false;
      }
      const itemFolder = item.folderName?.trim() || ROOT_FOLDER_LABEL;
      if (historyFolderFilter !== 'all' && itemFolder !== historyFolderFilter) {
        return false;
      }
      if (historyBookmarkOnly && !item.isBookmarked) {
        return false;
      }
      if (tokens.length > 0) {
        const confComma = formatDecimalId(item.confidence, 2);
        const confDot = confComma.replace(',', '.');
        const latencyComma =
          item.fastestLatencyMs != null ? formatDecimalId(item.fastestLatencyMs, 2) : '';
        const latencyDot = latencyComma.replace(',', '.');
        const hasMsQuery = tokens.some((t) => t === 'ms' || t.endsWith('ms'));

        // Strip file extension (e.g. .png / .jpg) so typing "pn" does not falsely match ".png"
        const extMatch = item.filename.match(/(\.[a-z0-9]+)$/i);
        const filenameExt = extMatch ? extMatch[1].toLowerCase() : '';
        const filenameStem = filenameExt
          ? item.filename.slice(0, -filenameExt.length)
          : item.filename;

        const modeText =
          item.mode === 'compare' ? 'komparasi compare' : 'tunggal single';
        const predText = item.predictedClass ?? 'berbeda tidak konsensus';
        const gtText = item.groundTruth ? `gt ${item.groundTruth}` : '';

        // Keep model names intact (avoid splitting "ResNet-50" -> "50" or "VGG-16" -> "16")
        const modelTerms: string[] = [];
        for (const rawName of [item.modelLabel, ...item.modelsResult.map((m) => m.model_name)]) {
          const lower = rawName.trim().toLowerCase();
          if (!lower) continue;
          modelTerms.push(lower, lower.replace(/-/g, ''));
          for (const word of lower.split(/\s+/)) {
            if (word && !/^\d+$/.test(word)) {
              modelTerms.push(word, word.replace(/-/g, ''));
            }
          }
        }

        const textFields = [
          item.caseCode,
          filenameStem,
          itemFolder,
          modeText,
          predText,
          gtText,
          item.notes,
        ];

        // Build word-boundary prefix terms:
        // - Latency numbers are only matched when user includes "ms" (e.g. "80 ms" or "80ms"),
        //   so typing "80" filters by confidence (80,xx%) instead of random latencies (80,xx ms).
        const prefixTerms: string[] = [
          `${confComma}%`,
          `${confDot}%`,
          ...modelTerms,
        ];

        if (latencyComma) {
          prefixTerms.push(`${latencyComma}ms`, `${latencyDot}ms`, 'ms');
          if (hasMsQuery) {
            prefixTerms.push(latencyComma, latencyDot);
          }
        }

        for (const field of textFields) {
          const lower = field.trim().toLowerCase();
          if (!lower) continue;
          prefixTerms.push(lower);
          const parts = lower.split(/[\s/(),;:\-_]+/).filter(Boolean);
          for (const part of parts) {
            prefixTerms.push(part);
          }
        }

        const fullFilenameLower = item.filename.trim().toLowerCase();

        const allTokensMatch = tokens.every((token) => {
          if (token.includes('.')) {
            if (filenameExt && filenameExt.startsWith(token)) return true;
            if (fullFilenameLower.includes(token)) return true;
          }
          return prefixTerms.some((term) => term.startsWith(token));
        });

        if (!allTokensMatch) {
          return false;
        }
      }
      return true;
    });
  }, [historyItems, historySearch, historyClassFilter, historyFolderFilter, historyBookmarkOnly]);

  const selectedHistoryItems = useMemo(
    () => historyItems.filter((item) => selectedIds.has(item.id)),
    [historyItems, selectedIds]
  );

  // Filtered Default Dataset (same word-prefix multi-keyword search as Histori Saya)
  const filteredDefaultItems = useMemo(() => {
    const items = defaultDataset?.items ?? [];
    const tokens = datasetSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((item) => {
      if (gtFilter !== 'all' && item.ground_truth !== gtFilter) return false;
      if (predFilter !== 'all' && item.predicted_class !== predFilter) return false;
      if (statusFilter === 'misclassified' && item.is_correct) return false;
      if (statusFilter === 'non-unanimous' && item.is_unanimous) return false;
      if (tokens.length > 0) {
        const confComma = formatDecimalId(item.confidence, 2);
        const confDot = confComma.replace(',', '.');
        const latencyComma = formatDecimalId(item.fastest_latency_ms, 2);
        const latencyDot = latencyComma.replace(',', '.');
        const hasMsQuery = tokens.some((t) => t === 'ms' || t.endsWith('ms'));

        const extMatch = item.filename.match(/(\.[a-z0-9]+)$/i);
        const filenameExt = extMatch ? extMatch[1].toLowerCase() : '';
        const filenameStem = filenameExt
          ? item.filename.slice(0, -filenameExt.length)
          : item.filename;

        const consensusText = item.is_unanimous
          ? 'sepakat 3/3 konsensus penuh'
          : 'berbeda tidak sepakat';
        const accuracyText = item.is_correct ? 'benar tepat' : 'salah meleset';
        const predText = item.predicted_class ?? 'berbeda tidak konsensus';

        // Keep model names intact (avoid splitting "ResNet-50" -> "50" or "VGG-16" -> "16")
        const modelTerms: string[] = [];
        for (const rawName of [item.fastest_model, ...item.models_result.map((m) => m.model_name)]) {
          const lower = rawName.trim().toLowerCase();
          if (!lower) continue;
          modelTerms.push(lower, lower.replace(/-/g, ''));
          for (const word of lower.split(/\s+/)) {
            if (word && !/^\d+$/.test(word)) {
              modelTerms.push(word, word.replace(/-/g, ''));
            }
          }
        }

        const textFields = [
          item.case_code,
          filenameStem,
          `gt ${item.ground_truth}`,
          predText,
          consensusText,
          accuracyText,
          item.consensus_summary,
        ];

        // Latency numbers are only matched when user includes "ms" (e.g. "80 ms" or "80ms"),
        // so typing "80" matches confidence "80,xx%" cleanly without random "80,xx ms" hits.
        const prefixTerms: string[] = [
          `${confComma}%`,
          `${confDot}%`,
          `${latencyComma}ms`,
          `${latencyDot}ms`,
          'ms',
          ...(hasMsQuery ? [latencyComma, latencyDot] : []),
          ...modelTerms,
        ];

        for (const field of textFields) {
          const lower = field.trim().toLowerCase();
          if (!lower) continue;
          prefixTerms.push(lower);
          const parts = lower.split(/[\s/(),;:\-_]+/).filter(Boolean);
          for (const part of parts) {
            prefixTerms.push(part);
          }
        }

        const fullFilenameLower = item.filename.trim().toLowerCase();

        const allTokensMatch = tokens.every((token) => {
          if (token.includes('.')) {
            if (filenameExt && filenameExt.startsWith(token)) return true;
            if (fullFilenameLower.includes(token)) return true;
          }
          return prefixTerms.some((term) => term.startsWith(token));
        });

        if (!allTokensMatch) return false;
      }
      return true;
    });
  }, [defaultDataset, datasetSearch, gtFilter, predFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredDefaultItems.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedDefaultItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredDefaultItems.slice(start, start + PAGE_SIZE);
  }, [filteredDefaultItems, safePage]);

  // Selection helpers
  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allFilteredSelected =
    filteredHistory.length > 0 && filteredHistory.every((item) => selectedIds.has(item.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredHistory.map((item) => item.id)));
    }
  };

  const handleToggleBookmark = async (item: DriveHistoryItem) => {
    if (togglingBookmarkIds.has(item.id)) return;

    let tokenToUse = accessToken;
    if (!tokenToUse) {
      tokenToUse = await refreshSession();
    }
    if (!tokenToUse) {
      markTokenExpired();
      return;
    }

    const nextBookmarked = !item.isBookmarked;

    // Optimistic UI update: responds immediately without waiting for Drive round-trip
    setHistoryError(null);
    setHistoryItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, isBookmarked: nextBookmarked } : row))
    );
    setTogglingBookmarkIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });

    try {
      await updateHistoryItem(tokenToUse, item.id, {
        isBookmarked: nextBookmarked,
      });
    } catch (err) {
      // Rollback optimistic update on failure
      setHistoryItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, isBookmarked: !nextBookmarked } : row))
      );
      if (err instanceof DriveAuthExpiredError) {
        markTokenExpired();
      } else {
        setHistoryError(err instanceof Error ? err.message : 'Gagal memperbarui bookmark.');
      }
    } finally {
      setTogglingBookmarkIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const openEditModal = (item: DriveHistoryItem) => {
    setEditingItem(item);
    setEditCaseCode(item.caseCode);
    setEditFolderName(item.folderName || '');
    setEditFolderError(null);
    setEditNotes(item.notes);
    setEditGroundTruth(item.groundTruth ?? '');
    setEditBookmarked(item.isBookmarked);
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;

    const cleanedFolder = editFolderName.trim().replace(/\s+/g, ' ');
    if (cleanedFolder && INVALID_FOLDER_CHARS_RE.test(cleanedFolder)) {
      setEditFolderError('Nama folder tidak boleh mengandung karakter "/" atau "\\".');
      return;
    }
    setEditFolderError(null);

    let tokenToUse = accessToken;
    if (!tokenToUse) {
      tokenToUse = await refreshSession();
    }
    if (!tokenToUse) return;

    setIsSavingEdit(true);
    try {
      const updated = await updateHistoryItem(tokenToUse, editingItem.id, {
        caseCode: editCaseCode.trim() || editingItem.caseCode,
        folderName: cleanedFolder || undefined,
        notes: editNotes,
        groundTruth: editGroundTruth || null,
        isBookmarked: editBookmarked,
      });
      setHistoryItems(updated);
      if (cleanedFolder) {
        setDriveSubfolders((prev) =>
          prev.some((f) => f.toLowerCase() === cleanedFolder.toLowerCase())
            ? prev
            : [...prev, cleanedFolder].sort((a, b) => a.localeCompare(b, 'id'))
        );
      }
      setEditingItem(null);
      showToast(
        cleanedFolder && cleanedFolder.toLowerCase() !== (editingItem.folderName || '').toLowerCase()
          ? `Perubahan disimpan dan berkas dipindahkan ke folder "${cleanedFolder}".`
          : 'Perubahan entri histori berhasil disimpan ke Google Drive.'
      );
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        markTokenExpired();
      } else {
        setHistoryError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteIds || pendingDeleteIds.length === 0) return;
    let tokenToUse = accessToken;
    if (!tokenToUse) {
      tokenToUse = await refreshSession();
    }
    if (!tokenToUse) return;

    setIsDeleting(true);
    try {
      const remaining = await deleteHistoryItems(tokenToUse, pendingDeleteIds);
      setHistoryItems(remaining);
      setSelectedIds(new Set());
      const deletedCount = pendingDeleteIds.length;
      setPendingDeleteIds(null);
      showToast(`${deletedCount} entri histori beserta berkas citra terkait berhasil dihapus.`);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        markTokenExpired();
      } else {
        setHistoryError(err instanceof Error ? err.message : 'Gagal menghapus histori.');
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const getExportTarget = (
    scope: 'all' | 'filtered' | 'selected'
  ): { items: DriveHistoryItem[]; suffix: string; label: string } => {
    if (scope === 'selected') {
      return {
        items: selectedHistoryItems,
        suffix: 'terpilih',
        label: `${selectedHistoryItems.length} baris terpilih`,
      };
    }
    if (scope === 'filtered') {
      return {
        items: filteredHistory,
        suffix: 'terfilter',
        label: `${filteredHistory.length} baris sesuai filter`,
      };
    }
    return {
      items: historyItems,
      suffix: 'semua',
      label: `semua ${historyItems.length} baris`,
    };
  };

  const handleExportJson = (scope: 'all' | 'filtered' | 'selected') => {
    const { items, suffix, label } = getExportTarget(scope);
    if (items.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      JSON.stringify(items, null, 2),
      `cxr-histori-${suffix}-${stamp}.json`,
      'application/json;charset=utf-8'
    );
    setExportMenu(null);
    showToast(`Berhasil mengunduh cadangan JSON (${label}).`);
  };

  const handleExportCsv = (scope: 'all' | 'filtered' | 'selected') => {
    const { items, suffix, label } = getExportTarget(scope);
    if (items.length === 0) return;
    const headers = [
      'Kode Kasus',
      'Folder',
      'Nama Berkas',
      'Waktu',
      'Mode',
      'Model',
      'Prediksi',
      'Keyakinan (%)',
      'Ground Truth',
      'Konsensus Penuh',
      'Latensi Tercepat (ms)',
      'Bookmark',
      'Catatan Klinis',
    ];
    const rows = items.map((item) => [
      item.caseCode,
      item.folderName || ROOT_FOLDER_LABEL,
      item.filename,
      item.createdAt,
      item.mode,
      item.modelLabel,
      item.predictedClass ?? 'Berbeda',
      formatDecimalId(item.confidence, 2),
      item.groundTruth ?? '',
      item.isUnanimous === null ? '' : item.isUnanimous ? 'Ya' : 'Tidak',
      item.fastestLatencyMs != null ? formatDecimalId(item.fastestLatencyMs, 2) : '',
      item.isBookmarked ? 'Ya' : 'Tidak',
      item.notes,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload('\uFEFF' + csv, `cxr-histori-${suffix}-${stamp}.csv`, 'text/csv;charset=utf-8');
    setExportMenu(null);
    showToast(`Berhasil mengunduh cadangan CSV (${label}).`);
  };

  const handleInspectUserHistory = (item: DriveHistoryItem) => {
    const navState: InspectNavigationState = {
      inspectSource: 'user-drive',
      driveFileId: item.driveFileId,
      sourceDriveFileId: item.sourceDriveFileId ?? null,
      alreadySavedInDrive: true,
      savedFolderName: item.folderName ?? null,
      savedFolderId: item.driveFolderId ?? null,
      filename: item.filename,
      caseCode: item.caseCode,
      notes: item.notes,
      groundTruth: item.groundTruth,
      preferredMode: item.mode,
      preferredModel: item.modelKey ?? 'mobilenetv2',
      prefetchedSummary: buildPrefetchedResponseFromHistory(item),
    };
    navigate('/analisis', { state: navState });
  };

  const findSavedHistoryForDefaultItem = useCallback(
    (item: DefaultDatasetItem): DriveHistoryItem | undefined =>
      historyItems.find((h) =>
        matchesDefaultDatasetHistory(h, {
          sourceDriveFileId: item.drive_file_id,
          caseCode: item.case_code,
          filename: item.filename,
        })
      ),
    [historyItems]
  );

  const isDefaultItemSavedInDrive = useCallback(
    (item: DefaultDatasetItem): boolean => Boolean(findSavedHistoryForDefaultItem(item)),
    [findSavedHistoryForDefaultItem]
  );

  const handleInspectDefaultItem = (item: DefaultDatasetItem) => {
    const existingSaved = findSavedHistoryForDefaultItem(item);
    const navState: InspectNavigationState = {
      inspectSource: 'default-dataset',
      driveFileId: item.drive_file_id,
      sourceDriveFileId: item.drive_file_id,
      alreadySavedInDrive: Boolean(existingSaved),
      savedFolderName: existingSaved?.folderName ?? null,
      savedFolderId: existingSaved?.driveFolderId ?? null,
      filename: item.filename,
      caseCode: item.case_code,
      groundTruth: item.ground_truth,
      preferredMode: 'compare',
      preferredModel: 'mobilenetv2',
      prefetchedSummary: buildPrefetchedResponseFromDefault(item),
    };
    navigate('/analisis', { state: navState });
  };

  const handleOpenCopyModal = async (item: DefaultDatasetItem) => {
    if (isDefaultItemSavedInDrive(item)) {
      showToast(`${item.case_code} (${item.filename}) sudah tersimpan di Google Drive pribadi.`);
      return;
    }

    setCopyAuthError(null);
    if (!accessToken) {
      markTokenExpired();
      setCopyAuthError(
        'Sesi Google Drive telah kedaluwarsa. Klik Perbarui Sesi Google untuk menyalin citra ke Drive Anda.'
      );
      return;
    }

    setCopyModalError(null);
    setCopyModalItem(item);
    setIsLoadingFolders(true);
    try {
      const folders = await listUserSubfolders(accessToken);
      setDriveSubfolders(folders);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        markTokenExpired();
        setCopyModalItem(null);
        setCopyAuthError(err.message);
      }
    } finally {
      setIsLoadingFolders(false);
    }
  };

  const handleConfirmCopyToFolder = async (folderName: string) => {
    if (!copyModalItem) return;
    const item = copyModalItem;

    if (!accessToken) {
      markTokenExpired();
      setCopyModalItem(null);
      setCopyAuthError(
        'Sesi Google Drive telah kedaluwarsa. Klik Perbarui Sesi Google untuk menyalin citra ke Drive Anda.'
      );
      return;
    }

    setCopyingFileId(item.drive_file_id);
    setCopyModalError(null);
    try {
      const originalFile = await fetchDriveProxyImageAsFile(
        item.drive_file_id,
        item.filename,
        20_000,
        accessToken
      );
      setCachedDriveImage('default-dataset', item.drive_file_id, originalFile);

      const analysisData = buildPrefetchedResponseFromDefault(item);
      const saved = await saveAnalysisToDrive(accessToken, originalFile, analysisData, {
        caseCode: item.case_code,
        folderName,
        notes: `Salinan dari Dataset Uji Default (${item.case_code}, GT: ${item.ground_truth}).`,
        groundTruth: item.ground_truth,
        isBookmarked: false,
        source: 'default_dataset',
        sourceDriveFileId: item.drive_file_id,
      });

      setCachedDriveImage('user-drive', saved.driveFileId, originalFile);
      const resolvedFolder = saved.folderName || folderName;
      setLastUsedFolder(resolvedFolder);
      saveLastFolderName(resolvedFolder);
      setDriveSubfolders((prev) =>
        prev.some((f) => f.toLowerCase() === resolvedFolder.toLowerCase())
          ? prev
          : [...prev, resolvedFolder].sort((a, b) => a.localeCompare(b, 'id'))
      );

      // Immediately update Tab "Histori Saya" without page reload
      setHistoryItems((prev) => [saved, ...prev]);
      setCopyModalItem(null);
      showToast(
        `${item.case_code} (${item.filename}) berhasil disimpan ke folder "${resolvedFolder}".`
      );
    } catch (err) {
      if (err instanceof DriveDuplicateEntryError) {
        setCopyModalItem(null);
        void fetchMyHistory();
        showToast(err.message);
      } else if (err instanceof DriveAuthExpiredError) {
        markTokenExpired();
        setCopyModalItem(null);
        setCopyAuthError(err.message);
      } else {
        setCopyModalError(
          err instanceof Error ? err.message : 'Gagal menyalin citra ke Google Drive pribadi.'
        );
      }
    } finally {
      setCopyingFileId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Editorial Section Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#c5b694] pb-4 dark:border-[#c8a86b]/40">
        <div>
          <div className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
            <span className="caption-mono text-[10px] uppercase text-[#16242d] dark:text-[#edf3f5]">
              ARSIP &amp; DATASET UJI
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-normal tracking-[-0.03em] text-[#5e5648] dark:text-[#e9dfc8] sm:text-3xl">
            Riwayat Drive &amp; Katalog Kaggle
          </h1>
        </div>
        <span className="font-mono tabular-nums text-sm text-[#16242d] dark:text-[#edf3f5]">/0.2</span>
      </div>

      {actionToast && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-[2px] border border-[#2b5945]/50 bg-[#f3eee2] px-4 py-2.5 text-xs font-medium text-[#16242d] dark:border-[#5bf4e6]/55/60 dark:bg-[#15232d] dark:text-[#edf3f5]"
        >
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
            <span>{actionToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionToast(null)}
            className="rounded-[2px] p-0.5 text-[#596870] transition-colors hover:bg-white hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Tutup notifikasi"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* Main 2-Tab Archive Panel */}
      <div className="rounded-[2px] border border-[#dfd6c3] bg-[#fbf9f4] dark:border-[#c8a86b]/20 dark:bg-[#101a21]">
        {/* Top Segmented Archive Tabs (filter-pill / filter-pill-active) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dfd6c3] bg-[#eae3d3] px-4 py-2.5 dark:border-[#c8a86b]/20 dark:bg-[#0d171f]">
          <div role="tablist" aria-label="Kategori Arsip" className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'my-history'}
              onClick={() => setActiveTab('my-history')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'my-history'
                  ? 'border border-[#c5b694] bg-[#fbf9f4] text-[#16242d] dark:border-[#c8a86b]/45 dark:bg-[#15232d] dark:text-[#edf3f5]'
                  : 'text-[#596870] hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:text-white'
              }`}
            >
              <FolderClock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Histori Saya (Google Drive)</span>
              <span className="rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] px-1.5 py-0.5 font-mono tabular-nums text-[10px] text-[#16242d] dark:border-[#c8a86b]/20 dark:bg-[#101a21] dark:text-[#edf3f5]">
                {historyItems.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'default-dataset'}
              onClick={() => setActiveTab('default-dataset')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'default-dataset'
                  ? 'border border-[#c5b694] bg-[#fbf9f4] text-[#16242d] dark:border-[#c8a86b]/45 dark:bg-[#15232d] dark:text-[#edf3f5]'
                  : 'text-[#596870] hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:text-white'
              }`}
            >
              <Database className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Dataset Uji Default (Test Kaggle)</span>
              {defaultDataset && (
                <span className="rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] px-1.5 py-0.5 font-mono tabular-nums text-[10px] text-[#16242d] dark:border-[#c8a86b]/20 dark:bg-[#101a21] dark:text-[#edf3f5]">
                  {defaultDataset.total_items}
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Switch: Tabel vs Dek Kartu */}
            <div
              role="group"
              aria-label="Mode tampilan arsip"
              className="inline-flex items-center rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] p-0.5 dark:border-[#c8a86b]/40 dark:bg-[#101a21]"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                className={`inline-flex min-h-[28px] items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'cards'
                    ? 'bg-[#162731] text-white dark:bg-[#e9dfc8] dark:text-[#101d25]'
                    : 'text-[#596870] hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:text-white'
                }`}
              >
                <Layers className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Kartu</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-pressed={viewMode === 'table'}
                className={`inline-flex min-h-[28px] items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[#162731] text-white dark:bg-[#e9dfc8] dark:text-[#101d25]'
                    : 'text-[#596870] hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:text-white'
                }`}
              >
                <List className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Tabel</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                activeTab === 'my-history' ? void fetchMyHistory() : void fetchKaggleDataset()
              }
              disabled={historyLoading || datasetLoading}
              className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-2.5 py-1 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] disabled:opacity-50 dark:border-[#c8a86b]/40 dark:bg-[#101a21] dark:text-[#edf3f5] dark:hover:bg-[#15232d]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${historyLoading || datasetLoading ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>

        {/* ==================== TAB 1: HISTORI SAYA ==================== */}
        {activeTab === 'my-history' && (
          <div className="p-4 sm:p-5">
            {/* Filters & Export Toolbar */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-[240px] flex-1 sm:max-w-md">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#596870]"
                    strokeWidth={1.75}
                  />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Cari kasus, berkas, folder, model, prediksi, keyakinan, catatan..."
                    className="min-h-[38px] w-full rounded-[4px] border border-[#c5b694] bg-[#f3eee2] py-1.5 pr-8 pl-8 text-xs text-[#16242d] placeholder:text-[#aaaaaa] focus:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:placeholder:text-[#596870] dark:focus:bg-[#101a21]"
                  />
                  {historySearch && (
                    <button
                      type="button"
                      onClick={() => setHistorySearch('')}
                      aria-label="Hapus kata kunci pencarian"
                      className="absolute top-1/2 right-1.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[2px] text-[#596870] hover:bg-white hover:text-[#16242d] dark:hover:bg-white/10 dark:hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  )}
                </div>

                <select
                  value={historyClassFilter}
                  onChange={(e) => setHistoryClassFilter(e.target.value as 'all' | CXRClass)}
                  aria-label="Filter kelas prediksi"
                  className="min-h-[38px] rounded-[4px] border border-[#c5b694] bg-[#f3eee2] px-2.5 text-xs text-[#16242d] transition-colors hover:bg-white focus:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:hover:bg-[#15232d] dark:focus:bg-[#101a21]"
                >
                  <option value="all">Semua Kelas</option>
                  {CLASS_ORDER.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>

                <select
                  value={historyFolderFilter}
                  onChange={(e) => setHistoryFolderFilter(e.target.value)}
                  aria-label="Filter Folder"
                  className="min-h-[38px] rounded-[4px] border border-[#c5b694] bg-[#f3eee2] px-2.5 text-xs text-[#16242d] transition-colors hover:bg-white focus:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:hover:bg-[#15232d] dark:focus:bg-[#101a21]"
                >
                  <option value="all">Semua Folder</option>
                  {historyFolderOptions.map((folder) => (
                    <option key={folder} value={folder}>
                      Folder: {folder}
                    </option>
                  ))}
                </select>

                {activeFilteredFolderUrl && (
                  <a
                    href={activeFilteredFolderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Buka langsung folder '${historyFolderFilter}' di Google Drive`}
                    className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#162731] bg-[#fbf9f4] px-3 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#162731] hover:text-white dark:border-[#c8a86b]/55 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-[#e9dfc8] dark:hover:text-[#101d25]"
                  >
                    <Folder className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    <span>Buka Drive</span>
                    <ExternalLink className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setHistoryBookmarkOnly((prev) => !prev)}
                  aria-pressed={historyBookmarkOnly}
                  className={`inline-flex min-h-[38px] items-center gap-2 whitespace-nowrap rounded-[4px] border px-4 text-xs font-medium transition-colors ${
                    historyBookmarkOnly
                      ? 'border-[#162731] bg-[#162731] text-white dark:border-[#e9dfc8] dark:bg-[#e9dfc8] dark:text-[#101d25]'
                      : 'border-[#c5b694] bg-[#f3eee2] text-[#16242d] hover:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:hover:bg-[#15232d]'
                  }`}
                >
                  <Bookmark
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.75}
                    fill={historyBookmarkOnly ? 'currentColor' : 'none'}
                  />
                  <span>Ditandai</span>
                  <span
                    className={`rounded-[2px] px-1.5 py-0.5 font-mono tabular-nums text-[10px] ${
                      historyBookmarkOnly
                        ? 'bg-white/20 text-white dark:bg-[#101a21]/15 dark:text-[#16242d]'
                        : 'bg-[#fbf9f4] text-[#596870] dark:bg-[#15232d] dark:text-[#8fa3ad]'
                    }`}
                  >
                    {bookmarkedCount}
                  </span>
                </button>
              </div>

              <div ref={exportMenuRef} className="flex flex-wrap items-center gap-1.5">
                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setPendingDeleteIds(Array.from(selectedIds))}
                    className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#ff4136] bg-[#fbf9f4] px-3 text-xs font-medium text-[#ff4136] transition-colors hover:bg-[#ff4136] hover:text-white dark:bg-[#101a21] dark:text-[#ff5c52] dark:hover:bg-[#ff4136] dark:hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Hapus Terpilih ({selectedIds.size})</span>
                  </button>
                )}

                {/* CSV Backup Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    disabled={historyItems.length === 0}
                    aria-expanded={exportMenu === 'csv'}
                    aria-haspopup="menu"
                    onClick={() => setExportMenu((prev) => (prev === 'csv' ? null : 'csv'))}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-3 text-xs font-medium transition-colors disabled:opacity-45 ${
                      exportMenu === 'csv'
                        ? 'border-[#162731] bg-[#f3eee2] text-[#16242d] dark:border-[#e9dfc8] dark:bg-[#15232d] dark:text-[#edf3f5]'
                        : 'border-[#c5b694] bg-[#fbf9f4] text-[#16242d] hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:hover:bg-[#15232d]'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5 text-[#2b5945] dark:text-[#5bf4e6]" strokeWidth={1.75} />
                    <span>Cadangan CSV</span>
                    <ChevronDown className="h-3.5 w-3.5 opacity-70" strokeWidth={1.75} />
                  </button>

                  {exportMenu === 'csv' && (
                    <div
                      role="menu"
                      className="absolute right-0 z-30 mt-1.5 w-60 rounded-[3px] border border-[#c5b694] bg-[#fbf9f4] p-1.5 text-xs shadow-[0_4px_12px_rgba(0,0,0,0.10)] dark:border-[#c8a86b]/40 dark:bg-[#15232d]"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExportCsv('all')}
                        className="flex w-full items-center justify-between gap-2 rounded-[2px] px-2.5 py-2 text-left text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:text-[#edf3f5] dark:hover:bg-white/10"
                      >
                        <span className="font-medium">Unduh Semua Data</span>
                        <span className="font-mono tabular-nums text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                          {historyItems.length} baris
                        </span>
                      </button>

                      {filteredHistory.length !== historyItems.length && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={filteredHistory.length === 0}
                          onClick={() => handleExportCsv('filtered')}
                          className="flex w-full items-center justify-between gap-2 rounded-[2px] px-2.5 py-2 text-left text-[#16242d] transition-colors hover:bg-[#f3eee2] disabled:cursor-not-allowed disabled:opacity-45 dark:text-[#edf3f5] dark:hover:bg-white/10"
                        >
                          <span className="font-medium">Sesuai Filter Saat Ini</span>
                          <span className="font-mono tabular-nums text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                            {filteredHistory.length} baris
                          </span>
                        </button>
                      )}

                      <div className="my-1 border-t border-[#dfd6c3] dark:border-[#c8a86b]/20" />

                      <button
                        type="button"
                        role="menuitem"
                        disabled={selectedHistoryItems.length === 0}
                        onClick={() => handleExportCsv('selected')}
                        className="flex w-full items-center justify-between gap-2 rounded-[2px] px-2.5 py-2 text-left transition-colors hover:bg-[#f3eee2] disabled:cursor-not-allowed disabled:opacity-45 dark:hover:bg-white/10"
                      >
                        <span className="font-medium text-[#16242d] dark:text-[#edf3f5]">
                          Baris Terpilih (Checklist)
                        </span>
                        <span className="font-mono tabular-nums text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                          {selectedHistoryItems.length > 0
                            ? `${selectedHistoryItems.length} baris`
                            : '0 dipilih'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* JSON Backup Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    disabled={historyItems.length === 0}
                    aria-expanded={exportMenu === 'json'}
                    aria-haspopup="menu"
                    onClick={() => setExportMenu((prev) => (prev === 'json' ? null : 'json'))}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-3 text-xs font-medium transition-colors disabled:opacity-45 ${
                      exportMenu === 'json'
                        ? 'border-[#162731] bg-[#f3eee2] text-[#16242d] dark:border-[#e9dfc8] dark:bg-[#15232d] dark:text-[#edf3f5]'
                        : 'border-[#c5b694] bg-[#fbf9f4] text-[#16242d] hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:hover:bg-[#15232d]'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5 text-[#16242d] dark:text-[#edf3f5]" strokeWidth={1.75} />
                    <span>JSON</span>
                    <ChevronDown className="h-3.5 w-3.5 opacity-70" strokeWidth={1.75} />
                  </button>

                  {exportMenu === 'json' && (
                    <div
                      role="menu"
                      className="absolute right-0 z-30 mt-1.5 w-60 rounded-[3px] border border-[#c5b694] bg-[#fbf9f4] p-1.5 text-xs shadow-[0_4px_12px_rgba(0,0,0,0.10)] dark:border-[#c8a86b]/40 dark:bg-[#15232d]"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExportJson('all')}
                        className="flex w-full items-center justify-between gap-2 rounded-[2px] px-2.5 py-2 text-left text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:text-[#edf3f5] dark:hover:bg-white/10"
                      >
                        <span className="font-medium">Unduh Semua Data</span>
                        <span className="font-mono tabular-nums text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                          {historyItems.length} baris
                        </span>
                      </button>

                      {filteredHistory.length !== historyItems.length && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={filteredHistory.length === 0}
                          onClick={() => handleExportJson('filtered')}
                          className="flex w-full items-center justify-between gap-2 rounded-[2px] px-2.5 py-2 text-left text-[#16242d] transition-colors hover:bg-[#f3eee2] disabled:cursor-not-allowed disabled:opacity-45 dark:text-[#edf3f5] dark:hover:bg-white/10"
                        >
                          <span className="font-medium">Sesuai Filter Saat Ini</span>
                          <span className="font-mono tabular-nums text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                            {filteredHistory.length} baris
                          </span>
                        </button>
                      )}

                      <div className="my-1 border-t border-[#dfd6c3] dark:border-[#c8a86b]/20" />

                      <button
                        type="button"
                        role="menuitem"
                        disabled={selectedHistoryItems.length === 0}
                        onClick={() => handleExportJson('selected')}
                        className="flex w-full items-center justify-between gap-2 rounded-[2px] px-2.5 py-2 text-left transition-colors hover:bg-[#f3eee2] disabled:cursor-not-allowed disabled:opacity-45 dark:hover:bg-white/10"
                      >
                        <span className="font-medium text-[#16242d] dark:text-[#edf3f5]">
                          Baris Terpilih (Checklist)
                        </span>
                        <span className="font-mono tabular-nums text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                          {selectedHistoryItems.length > 0
                            ? `${selectedHistoryItems.length} baris`
                            : '0 dipilih'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {historyError && (
              <div className="mb-4 flex items-start gap-2 rounded-[2px] border border-[#ff4136] bg-[#f3eee2] px-3.5 py-2.5 text-xs text-[#ff4136] dark:bg-[#15232d] dark:text-[#ff5c52]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{historyError}</span>
              </div>
            )}

            {historyLoading ? (
              <div className="flex flex-col items-center justify-center py-12 text-xs text-[#596870] dark:text-[#8fa3ad]">
                <Loader2 className="h-6 w-6 animate-spin text-[#16242d] dark:text-[#edf3f5]" strokeWidth={1.75} />
                <span className="mt-2">Memuat arsip histori dari Google Drive...</span>
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="rounded-[2px] border border-dashed border-[#c5b694] bg-[#f3eee2] px-6 py-12 text-center dark:border-[#c8a86b]/40 dark:bg-[#0c141a]">
                <FolderClock
                  className="mx-auto h-7 w-7 text-[#596870] dark:text-[#8fa3ad]"
                  strokeWidth={1.5}
                />
                <h3 className="mt-2.5 text-sm font-semibold text-[#16242d] dark:text-[#edf3f5]">
                  {historyItems.length === 0
                    ? 'Belum Ada Histori Analisis di Google Drive'
                    : 'Tidak Ada Histori yang Cocok dengan Filter'}
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs text-[#596870] dark:text-[#8fa3ad]">
                  {historyItems.length === 0
                    ? 'Gunakan tombol "Simpan ke Google Drive" di halaman Analisis CXR atau "Salin" di Tab Dataset Uji Default untuk mengarsipkan citra asli langsung ke folder pilihan Anda di Drive Saya.'
                    : 'Coba ubah kata kunci pencarian atau setel ulang filter kelas, folder, atau bookmark.'}
                </p>
              </div>
            ) : viewMode === 'cards' ? (
              <div>
                {/* Deck Card Mode Bar */}
                {(() => {
                  const flippedCount = filteredHistory.filter((i) =>
                    Boolean(flippedHistoryCards[i.id])
                  ).length;
                  const allFlipped =
                    filteredHistory.length > 0 && flippedCount === filteredHistory.length;
                  return (
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] px-3.5 py-2.5 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="caption-mono inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#16242d] dark:text-[#edf3f5]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
                          <span>MODE DEK KARTU · HISTORI DRIVE</span>
                        </span>
                        <span className="rounded-[2px] border border-[#c5b694]/70 bg-[#fbf9f4] px-2 py-0.5 caption-mono tabular-nums text-[10px] text-[#16242d] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5]">
                          {flippedCount}/{filteredHistory.length} TERBUKA
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (allFlipped) {
                            setFlippedHistoryCards({});
                            return;
                          }
                          const next: Record<string, boolean> = {};
                          for (const item of filteredHistory) next[item.id] = true;
                          setFlippedHistoryCards(next);
                        }}
                        className="inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#162731] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white"
                      >
                        {allFlipped ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>Tutup Semua</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>Buka Semua ({filteredHistory.length})</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredHistory.map((item, idx) => {
                    const isFlipped = Boolean(flippedHistoryCards[item.id]);
                    const roman = toRoman(idx + 1);
                    const decimalIdx = `/0.${idx + 1}`;
                    const folderLabel = item.folderName || ROOT_FOLDER_LABEL;
                    const driveUrl = getGoogleDriveItemUrl(item.driveFolderId, item.driveFileId);

                    return (
                      <div
                        key={item.id}
                        className="cxr-card-deal-in cxr-card-scene mx-auto h-[480px] w-full max-w-[292px] sm:max-w-none"
                        style={{ animationDelay: `${Math.min(idx, 11) * 55}ms` }}
                      >
                        <div className={`cxr-card-inner ${isFlipped ? 'is-flipped' : ''}`}>
                          {/* FACE DOWN (CARD BACK — EXACT TAROT DECK BACK DESIGN) */}
                          <button
                            type="button"
                            onClick={() =>
                              setFlippedHistoryCards((prev) => ({
                                ...prev,
                                [item.id]: !prev[item.id],
                              }))
                            }
                            aria-pressed={isFlipped}
                            aria-label={`Balik kartu ${roman}: ${item.caseCode}`}
                            className="cxr-card-face group flex h-full w-full flex-col justify-between rounded-[4px] border border-[#c8a86b]/45 bg-[#0d171f] p-4 text-left text-[#edf3f5] transition-all duration-200 hover:-translate-y-1 hover:border-[#5bf4e6]/75 focus-visible:outline-2 dark:hover:shadow-[0_0_28px_rgba(91,244,230,0.16)]"
                          >
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-2 rounded-[2px] border border-[#c8a86b]/25 transition-colors group-hover:border-[#c8a86b]/50"
                            />

                            <div className="relative flex items-center justify-between caption-mono text-[10px] text-[#c8a86b]/85">
                              <span className="font-semibold text-[#e9dfc8]">KARTU {roman}</span>
                              <span>{decimalIdx}</span>
                            </div>

                            <div className="relative flex flex-1 flex-col items-center justify-center gap-3">
                              <div className="text-white transition-transform duration-300 group-hover:scale-105">
                                <ClinicalReticleEmblem />
                              </div>
                              <div className="max-w-full px-2 text-center">
                                <div className="truncate font-mono text-xs font-semibold text-white">
                                  {item.caseCode}
                                </div>
                                <div className="mt-0.5 truncate font-mono text-[10px] text-[#aaaaaa]">
                                  {item.filename}
                                </div>
                              </div>
                            </div>

                            <div className="relative flex items-center justify-between border-t border-white/15 pt-2.5 caption-mono text-[10px] uppercase text-[#aaaaaa] transition-colors group-hover:text-white">
                              <span>KLIK UNTUK BALIK</span>
                              <ArrowRight
                                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                                strokeWidth={1.75}
                              />
                            </div>
                          </button>

                          {/* FACE UP (REVEALED DRIVE HISTORY CARD — EXACT h-[360px]) */}
                          <div className="cxr-card-face cxr-card-front flex h-full w-full flex-col overflow-hidden rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] text-[#16242d] dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5]">
                            {/* Top Bar */}
                            <div className="flex items-center justify-between gap-2 border-b border-[#dfd6c3] bg-[#f3eee2] px-3 py-2 dark:border-[#c8a86b]/20 dark:bg-[#15232d]">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="caption-mono text-[10px] font-semibold text-[#596870] dark:text-[#8fa3ad]">
                                  {roman}
                                </span>
                                <span className="truncate font-mono text-xs font-semibold text-[#16242d] dark:text-[#edf3f5]">
                                  {item.caseCode}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleBookmark(item)}
                                  disabled={togglingBookmarkIds.has(item.id)}
                                  title={item.isBookmarked ? 'Hapus tanda' : 'Tandai kasus'}
                                  aria-label={
                                    item.isBookmarked
                                      ? `Hapus tanda ${item.caseCode}`
                                      : `Tandai ${item.caseCode}`
                                  }
                                  aria-pressed={item.isBookmarked}
                                  className={`inline-flex h-6 w-6 items-center justify-center rounded-[2px] border transition-colors ${
                                    item.isBookmarked
                                      ? 'border-[#162731] bg-[#162731] text-white dark:border-[#e9dfc8] dark:bg-[#e9dfc8] dark:text-[#101d25]'
                                      : 'border-transparent text-[#596870] hover:bg-white hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:bg-[#101a21] dark:hover:text-white'
                                  }`}
                                >
                                  <Bookmark
                                    className="h-3 w-3"
                                    strokeWidth={1.75}
                                    fill={item.isBookmarked ? 'currentColor' : 'none'}
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFlippedHistoryCards((prev) => ({
                                      ...prev,
                                      [item.id]: false,
                                    }))
                                  }
                                  title="Tutup kembali kartu"
                                  aria-label={`Tutup kembali kartu ${roman}`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-[2px] text-[#596870] transition-colors hover:bg-white hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:bg-[#101a21] dark:hover:text-white"
                                >
                                  <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                                </button>
                              </div>
                            </div>

                            {/* Optical CXR Preview from User's Google Drive (loads on flip & shares cache with Inspeksi) */}
                            <UserDriveThumbnail
                              driveFileId={item.driveFileId}
                              sourceDriveFileId={item.sourceDriveFileId}
                              filename={item.filename}
                              accessToken={accessToken}
                              active={isFlipped}
                              variant="card"
                              dimensions={item.originalDimensions}
                            />

                            {/* Body */}
                            <div className="flex flex-1 flex-col justify-between p-3 text-xs">
                              <div className="space-y-2">
                                {/* Prediction & Confidence */}
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="caption-mono text-[9px] text-[#596870] dark:text-[#8fa3ad]">
                                      PRED
                                    </span>
                                    <ClassPill cxrClass={item.predictedClass} />
                                  </div>
                                  <div className="whitespace-nowrap font-mono tabular-nums text-sm font-semibold text-[#16242d] dark:text-[#edf3f5]">
                                    {formatDecimalId(item.confidence, 2)}%
                                  </div>
                                </div>

                                {/* Folder & Latency */}
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  {driveUrl ? (
                                    <a
                                      href={driveUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex max-w-[140px] items-center gap-1 rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] px-2 py-0.5 text-[10px] font-medium text-[#16242d] transition-colors hover:border-[#162731] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5] dark:hover:border-[#5bf4e6]/70"
                                      title={`Buka folder '${folderLabel}' di Google Drive`}
                                    >
                                      <Folder
                                        className="h-3 w-3 shrink-0 text-[#2b5945] dark:text-[#5bf4e6]"
                                        strokeWidth={1.75}
                                      />
                                      <span className="truncate">{folderLabel}</span>
                                      <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" />
                                    </a>
                                  ) : (
                                    <span className="inline-flex max-w-[140px] items-center gap-1 rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] px-2 py-0.5 text-[10px] text-[#596870] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#8fa3ad]">
                                      <Folder className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                                      <span className="truncate">{folderLabel}</span>
                                    </span>
                                  )}
                                  {item.fastestLatencyMs != null && (
                                    <span className="whitespace-nowrap font-mono tabular-nums text-[10px] font-medium text-[#2b5945] dark:text-[#5bf4e6]">
                                      {formatDecimalId(item.fastestLatencyMs, 2)} ms
                                    </span>
                                  )}
                                </div>

                                {/* Model & File Meta */}
                                <div className="space-y-0.5 text-[10px]">
                                  <div className="truncate font-medium text-[#16242d] dark:text-[#edf3f5]">
                                    {item.modelLabel}
                                    {item.groundTruth ? ` · GT: ${item.groundTruth}` : ''}
                                  </div>
                                  <div
                                    className="truncate font-mono text-[#596870] dark:text-[#8fa3ad]"
                                    title={item.filename}
                                  >
                                    {item.filename} · {formatBytesId(item.fileSizeBytes)}
                                  </div>
                                </div>

                                {/* Clinical Notes */}
                                <div className="rounded-[2px] border border-[#e8e0cf] bg-[#f3eee2] px-2.5 py-1.5 text-[10px] text-[#596870] dark:border-white/10 dark:bg-[#15232d] dark:text-[#8fa3ad]">
                                  <p className="line-clamp-2 text-[#16242d] dark:text-[#edf3f5]">
                                    {item.notes || 'Tidak ada catatan klinis'}
                                  </p>
                                </div>
                              </div>

                              {/* Bottom Actions */}
                              <div className="mt-2.5 flex items-center gap-1.5 border-t border-[#e8e0cf] pt-2 dark:border-white/10">
                                <button
                                  type="button"
                                  onClick={() => handleInspectUserHistory(item)}
                                  className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1.5 rounded-[4px] bg-[#162731] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white"
                                >
                                  <ScanEye className="h-3.5 w-3.5" strokeWidth={1.75} />
                                  <span>Inspeksi</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  title="Edit kode kasus, folder & catatan"
                                  aria-label={`Edit ${item.caseCode}`}
                                  className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[4px] border border-[#dfd6c3] text-[#596870] transition-colors hover:border-[#162731] hover:text-[#16242d] dark:border-[#c8a86b]/30 dark:text-[#8fa3ad] dark:hover:border-[#5bf4e6]/70 dark:hover:text-white"
                                >
                                  <Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteIds([item.id])}
                                  title="Hapus histori & berkas Drive"
                                  aria-label={`Hapus ${item.caseCode}`}
                                  className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[4px] border border-[#dfd6c3] text-[#ff4136] transition-colors hover:border-[#ff4136] hover:bg-[#ff4136]/10 dark:border-[#c8a86b]/30"
                                >
                                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="space-y-2.5 md:hidden">
                  {filteredHistory.map((item) => {
                    const isChecked = selectedIds.has(item.id);
                    const folderLabel = item.folderName || ROOT_FOLDER_LABEL;
                    const driveUrl = getGoogleDriveItemUrl(item.driveFolderId, item.driveFileId);
                    return (
                      <div
                        key={item.id}
                        className={`rounded-[2px] border p-3 text-xs transition-colors ${
                          isChecked
                            ? 'border-[#162731] bg-[#f3eee2] dark:border-[#e9dfc8] dark:bg-[#15232d]'
                            : 'border-[#dfd6c3] bg-[#fbf9f4] dark:border-[#c8a86b]/20 dark:bg-[#0c141a]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectOne(item.id)}
                              aria-label={`Pilih ${item.caseCode}`}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-[#1e2124] dark:accent-white"
                            />
                            <UserDriveThumbnail
                              driveFileId={item.driveFileId}
                              sourceDriveFileId={item.sourceDriveFileId}
                              filename={item.filename}
                              accessToken={accessToken}
                              variant="table"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleBookmark(item)}
                                  disabled={togglingBookmarkIds.has(item.id)}
                                  title={item.isBookmarked ? 'Hapus tanda' : 'Tandai kasus'}
                                  aria-label={
                                    item.isBookmarked
                                      ? `Hapus tanda ${item.caseCode}`
                                      : `Tandai ${item.caseCode}`
                                  }
                                  aria-pressed={item.isBookmarked}
                                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                                    item.isBookmarked
                                      ? 'border-[#162731] bg-[#162731] text-white dark:border-[#e9dfc8] dark:bg-[#e9dfc8] dark:text-[#101d25]'
                                      : 'border-[#dfd6c3] bg-[#f3eee2] text-[#596870] hover:border-[#162731] hover:text-[#16242d] dark:border-[#c8a86b]/30 dark:bg-[#101a21] dark:text-[#8fa3ad] dark:hover:border-[#5bf4e6]/70 dark:hover:text-white'
                                  }`}
                                >
                                  <Bookmark
                                    className="h-4 w-4"
                                    strokeWidth={1.75}
                                    fill={item.isBookmarked ? 'currentColor' : 'none'}
                                  />
                                </button>
                                <span className="font-mono font-semibold text-[#16242d] dark:text-[#edf3f5]">
                                  {item.caseCode}
                                </span>
                                {driveUrl ? (
                                  <a
                                    href={driveUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex max-w-[155px] items-center gap-1 rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] px-1.5 py-0.5 text-[10px] font-medium text-[#16242d] transition-colors hover:border-[#162731] hover:bg-white dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5] dark:hover:border-[#5bf4e6]/70"
                                    title={`Buka folder '${folderLabel}' di Google Drive`}
                                  >
                                    <Folder
                                      className="h-2.5 w-2.5 shrink-0 text-[#2b5945] dark:text-[#5bf4e6]"
                                      strokeWidth={1.75}
                                    />
                                    <span className="truncate">{folderLabel}</span>
                                    <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" strokeWidth={1.75} />
                                  </a>
                                ) : (
                                  <span
                                    className="inline-flex max-w-[140px] items-center gap-1 rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] px-1.5 py-0.5 text-[10px] font-medium text-[#16242d] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5]"
                                    title={folderLabel}
                                  >
                                    <Folder
                                      className="h-2.5 w-2.5 shrink-0 text-[#2b5945] dark:text-[#5bf4e6]"
                                      strokeWidth={1.75}
                                    />
                                    <span className="truncate">{folderLabel}</span>
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 truncate text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                                {item.filename}
                              </div>
                              <div className="font-mono tabular-nums text-[10px] text-[#aaaaaa] dark:text-[#596870]">
                                {formatDateTimeId(item.createdAt)} · {formatBytesId(item.fileSizeBytes)}
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <ClassPill cxrClass={item.predictedClass} />
                            <div className="mt-1 font-mono tabular-nums text-xs font-semibold text-[#16242d] dark:text-[#edf3f5]">
                              {formatDecimalId(item.confidence, 2)}%
                            </div>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#e8e0cf] pt-2 dark:border-[#c8a86b]/20">
                          <div className="text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                            <span className="font-medium text-[#16242d] dark:text-[#edf3f5]">
                              {item.modelLabel}
                            </span>
                            {item.fastestLatencyMs != null && (
                              <span className="ml-1.5 font-mono tabular-nums text-[10px] text-[#2b5945] dark:text-[#5bf4e6]">
                                {formatDecimalId(item.fastestLatencyMs, 2)} ms
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleInspectUserHistory(item)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-[4px] bg-[#162731] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white"
                            >
                              <ScanEye className="h-3 w-3" strokeWidth={1.75} />
                              <span>Inspeksi</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[4px] border border-[#dfd6c3] text-[#596870] transition-colors hover:border-[#162731] hover:text-[#16242d] dark:border-[#c8a86b]/30 dark:text-[#8fa3ad] dark:hover:border-[#5bf4e6]/70 dark:hover:text-white"
                              aria-label={`Edit ${item.caseCode}`}
                            >
                              <Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteIds([item.id])}
                              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[4px] border border-[#dfd6c3] text-[#ff4136] transition-colors hover:border-[#ff4136] hover:bg-[#ff4136]/10 dark:border-[#c8a86b]/30"
                              aria-label={`Hapus ${item.caseCode}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden overflow-x-auto rounded-[2px] border border-[#dfd6c3] dark:border-[#c8a86b]/20 md:block">
                  <table className="w-full min-w-[880px] border-collapse text-left text-xs">
                  <thead className="border-b border-[#c5b694] bg-[#f3eee2] text-[10px] font-semibold uppercase tracking-wide text-[#596870] dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#8fa3ad]">
                    <tr>
                      <th className="w-9 px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          aria-label="Pilih semua histori terfilter"
                          className="h-3.5 w-3.5 accent-[#1e2124] dark:accent-white"
                        />
                      </th>
                      <th className="w-16 px-3 py-2.5">Citra</th>
                      <th className="px-3 py-2.5">Kasus &amp; Berkas</th>
                      <th className="px-3 py-2.5">Folder</th>
                      <th className="px-3 py-2.5">Mode / Model</th>
                      <th className="px-3 py-2.5">Prediksi</th>
                      <th className="px-3 py-2.5 text-right">Keyakinan</th>
                      <th className="px-3 py-2.5">Catatan Klinis</th>
                      <th className="px-3 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e8e0cf] bg-[#fbf9f4] dark:divide-[#c8a86b]/15 dark:bg-[#101a21]">
                    {filteredHistory.map((item) => {
                      const isChecked = selectedIds.has(item.id);
                      const folderLabel = item.folderName || ROOT_FOLDER_LABEL;
                      const driveUrl = getGoogleDriveItemUrl(item.driveFolderId, item.driveFileId);
                      return (
                        <tr
                          key={item.id}
                          className={`align-middle transition-colors ${
                            isChecked
                              ? 'bg-[#f3eee2] dark:bg-[#15232d]'
                              : 'hover:bg-[#f3eee2] dark:hover:bg-[#15232d]/70'
                          }`}
                        >
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectOne(item.id)}
                              aria-label={`Pilih ${item.caseCode}`}
                              className="h-4 w-4 cursor-pointer accent-[#1e2124] dark:accent-white"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <UserDriveThumbnail
                              driveFileId={item.driveFileId}
                              sourceDriveFileId={item.sourceDriveFileId}
                              filename={item.filename}
                              accessToken={accessToken}
                              variant="table"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => void handleToggleBookmark(item)}
                                disabled={togglingBookmarkIds.has(item.id)}
                                title={item.isBookmarked ? 'Hapus tanda' : 'Tandai kasus'}
                                aria-label={
                                  item.isBookmarked
                                    ? `Hapus tanda ${item.caseCode}`
                                    : `Tandai ${item.caseCode}`
                                }
                                aria-pressed={item.isBookmarked}
                                className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border transition-colors ${
                                  item.isBookmarked
                                    ? 'border-[#162731] bg-[#162731] text-white dark:border-[#e9dfc8] dark:bg-[#e9dfc8] dark:text-[#101d25]'
                                    : 'border-[#dfd6c3] bg-[#f3eee2] text-[#596870] hover:border-[#162731] hover:text-[#16242d] dark:border-[#c8a86b]/30 dark:bg-[#0c141a] dark:text-[#8fa3ad] dark:hover:border-[#5bf4e6]/70 dark:hover:text-white'
                                }`}
                              >
                                <Bookmark
                                  className="h-4 w-4"
                                  strokeWidth={1.75}
                                  fill={item.isBookmarked ? 'currentColor' : 'none'}
                                />
                              </button>
                              <div className="min-w-0">
                                <div className="font-mono font-semibold text-[#16242d] dark:text-[#edf3f5]">
                                  {item.caseCode}
                                </div>
                                <div className="mt-0.5 max-w-[200px] truncate text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                                  {item.filename}
                                </div>
                                <div className="font-mono tabular-nums text-[10px] text-[#aaaaaa] dark:text-[#596870]">
                                  {formatDateTimeId(item.createdAt)} · {formatBytesId(item.fileSizeBytes)}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {driveUrl ? (
                              <a
                                href={driveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex max-w-[160px] items-center gap-1.5 rounded-[4px] border border-[#dfd6c3] bg-[#f3eee2] px-2 py-1 text-[11px] font-medium text-[#16242d] transition-colors hover:border-[#162731] hover:bg-white dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5] dark:hover:border-[#5bf4e6]/70"
                                title={`Buka folder '${folderLabel}' di Google Drive`}
                              >
                                <Folder
                                  className="h-3 w-3 shrink-0 text-[#2b5945] dark:text-[#5bf4e6]"
                                  strokeWidth={1.75}
                                />
                                <span className="truncate">{folderLabel}</span>
                                <ExternalLink className="h-3 w-3 shrink-0 opacity-70" strokeWidth={1.75} />
                              </a>
                            ) : (
                              <span
                                className="inline-flex max-w-[140px] items-center gap-1.5 rounded-[4px] border border-[#dfd6c3] bg-[#f3eee2] px-2 py-0.5 text-[11px] font-medium text-[#16242d] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5]"
                                title={folderLabel}
                              >
                                <Folder
                                  className="h-3 w-3 shrink-0 text-[#2b5945] dark:text-[#5bf4e6]"
                                  strokeWidth={1.75}
                                />
                                <span className="truncate">{folderLabel}</span>
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="whitespace-nowrap font-medium text-[#16242d] dark:text-[#edf3f5]">
                              {item.modelLabel}
                            </div>
                            {item.fastestLatencyMs != null && (
                              <div className="whitespace-nowrap font-mono tabular-nums text-[10px] text-[#2b5945] dark:text-[#5bf4e6]">
                                {formatDecimalId(item.fastestLatencyMs, 2)} ms
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <ClassPill cxrClass={item.predictedClass} />
                            {item.groundTruth && (
                              <div className="mt-1 text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                                GT: <strong className="text-[#16242d] dark:text-[#edf3f5]">{item.groundTruth}</strong>
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#16242d] dark:text-[#edf3f5]">
                            {formatDecimalId(item.confidence, 2)}%
                          </td>
                          <td className="max-w-[190px] px-3 py-2.5 text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                            <p className="line-clamp-2">{item.notes || '—'}</p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleInspectUserHistory(item)}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded-[4px] bg-[#162731] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white"
                                title="Unduh citra asli dari Google Drive dan inspeksi ulang Grad-CAM"
                              >
                                <ScanEye className="h-3 w-3" strokeWidth={1.75} />
                                <span>Inspeksi</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[4px] border border-[#dfd6c3] text-[#596870] transition-colors hover:border-[#162731] hover:text-[#16242d] dark:border-[#c8a86b]/30 dark:text-[#8fa3ad] dark:hover:border-[#5bf4e6]/70 dark:hover:text-white"
                                title="Edit kode kasus, folder & catatan"
                                aria-label={`Edit ${item.caseCode}`}
                              >
                                <Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteIds([item.id])}
                                className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[4px] border border-[#dfd6c3] text-[#ff4136] transition-colors hover:border-[#ff4136] hover:bg-[#ff4136]/10 dark:border-[#c8a86b]/30"
                                title="Hapus histori & berkas Drive"
                                aria-label={`Hapus ${item.caseCode}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* ==================== TAB 2: DATASET UJI DEFAULT (KAGGLE TEST) ==================== */}
        {activeTab === 'default-dataset' && (
          <div className="p-4 sm:p-5">
            {defaultDataset?.available && defaultDataset.summary && (
              <div className="mb-4 grid grid-cols-2 divide-y divide-[#dfd6c3] rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] text-xs dark:divide-[#c8a86b]/20 dark:border-[#c8a86b]/20 dark:bg-[#0c141a] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div className="p-3">
                  <div className="text-[11px] text-[#596870] dark:text-[#8fa3ad]">Total Citra Uji</div>
                  <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#16242d] dark:text-[#edf3f5]">
                    {defaultDataset.total_items}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-[#596870] dark:text-[#8fa3ad]">Distribusi Kelas</div>
                  <div className="mt-0.5 font-mono tabular-nums text-xs font-medium text-[#16242d] dark:text-[#edf3f5]">
                    N:{defaultDataset.class_counts.Normal} · P:{defaultDataset.class_counts.Pneumonia}{' '}
                    · TB:{defaultDataset.class_counts.Tuberkulosis}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                    Akurasi Konsensus
                  </div>
                  <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#2b5945] dark:text-[#5bf4e6]">
                    {formatDecimalId(defaultDataset.summary.accuracy_pct, 2)}%
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                    Konsensus Penuh (3/3)
                  </div>
                  <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#16242d] dark:text-[#edf3f5]">
                    {defaultDataset.summary.unanimous_count}/{defaultDataset.total_items}
                  </div>
                </div>
              </div>
            )}

            {/* Filters Bar */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="relative min-w-[240px] flex-1 sm:max-w-md">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#596870]"
                  strokeWidth={1.75}
                />
                <input
                  type="text"
                  value={datasetSearch}
                  onChange={(e) => setDatasetSearch(e.target.value)}
                  placeholder="Cari kode, berkas, ground truth, prediksi, keyakinan, model..."
                  className="min-h-[38px] w-full rounded-[4px] border border-[#c5b694] bg-[#f3eee2] py-1.5 pr-8 pl-8 text-xs text-[#16242d] placeholder:text-[#aaaaaa] focus:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:placeholder:text-[#596870] dark:focus:bg-[#101a21]"
                />
                {datasetSearch && (
                  <button
                    type="button"
                    onClick={() => setDatasetSearch('')}
                    aria-label="Hapus kata kunci pencarian dataset"
                    className="absolute top-1/2 right-1.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[2px] text-[#596870] hover:bg-white hover:text-[#16242d] dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                )}
              </div>

              <select
                value={gtFilter}
                onChange={(e) => setGtFilter(e.target.value as 'all' | CXRClass)}
                aria-label="Filter Ground Truth"
                className="min-h-[36px] rounded-[4px] border border-[#c5b694] bg-[#f3eee2] px-2.5 text-xs text-[#16242d] transition-colors hover:bg-white focus:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:hover:bg-[#15232d] dark:focus:bg-[#101a21]"
              >
                <option value="all">Ground Truth: Semua</option>
                {CLASS_ORDER.map((cls) => (
                  <option key={cls} value={cls}>
                    GT: {cls}
                  </option>
                ))}
              </select>

              <select
                value={predFilter}
                onChange={(e) => setPredFilter(e.target.value as 'all' | CXRClass)}
                aria-label="Filter Prediksi"
                className="min-h-[36px] rounded-[4px] border border-[#c5b694] bg-[#f3eee2] px-2.5 text-xs text-[#16242d] transition-colors hover:bg-white focus:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:hover:bg-[#15232d] dark:focus:bg-[#101a21]"
              >
                <option value="all">Prediksi: Semua</option>
                {CLASS_ORDER.map((cls) => (
                  <option key={cls} value={cls}>
                    Prediksi: {cls}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as DefaultStatusFilter)}
                aria-label="Filter Kondisi Kasus"
                className="min-h-[36px] rounded-[4px] border border-[#c5b694] bg-[#f3eee2] px-2.5 text-xs text-[#16242d] transition-colors hover:bg-white focus:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:hover:bg-[#15232d] dark:focus:bg-[#101a21]"
              >
                <option value="all">Status: Semua Kasus</option>
                <option value="misclassified">Hanya Salah Prediksi</option>
                <option value="non-unanimous">Hanya Tidak Konsensus (&lt; 3/3)</option>
              </select>
            </div>

            {copyAuthError && (
              <div
                role="alert"
                className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#9a6700]/55 bg-[#f3eee2] px-3.5 py-2.5 text-xs text-[#16242d] dark:border-[#d99b26]/55 dark:bg-[#15232d] dark:text-[#edf3f5]"
              >
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 shrink-0 text-[#9a6700] dark:text-[#e8ad38]" strokeWidth={1.75} />
                  <span>{copyAuthError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void refreshSession().then((tok) => {
                      if (tok) setCopyAuthError(null);
                    });
                  }}
                  className="inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#162731] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#1f3745] dark:bg-[#e9dfc8] dark:text-[#101d25]"
                >
                  <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
                  <span>Perbarui Sesi Google</span>
                </button>
              </div>
            )}

            {datasetError && (
              <div className="mb-4 flex items-start gap-2 rounded-[2px] border border-[#ff4136] bg-[#f3eee2] px-3.5 py-2.5 text-xs text-[#ff4136] dark:bg-[#15232d] dark:text-[#ff5c52]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{datasetError}</span>
              </div>
            )}

            {datasetLoading ? (
              <div className="flex flex-col items-center justify-center py-12 text-xs text-[#596870] dark:text-[#8fa3ad]">
                <Loader2 className="h-6 w-6 animate-spin text-[#16242d] dark:text-[#edf3f5]" strokeWidth={1.75} />
                <span className="mt-2">Memuat manifest dataset uji bawaan...</span>
              </div>
            ) : !defaultDataset?.available ? (
              <div className="rounded-[2px] border border-dashed border-[#c5b694] bg-[#f3eee2] px-6 py-10 text-center text-xs text-[#596870] dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#8fa3ad]">
                {defaultDataset?.message || 'Manifest dataset uji belum tersedia di backend.'}
              </div>
            ) : paginatedDefaultItems.length === 0 ? (
              <div className="rounded-[2px] border border-dashed border-[#c5b694] bg-[#f3eee2] px-6 py-10 text-center text-xs text-[#596870] dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#8fa3ad]">
                Tidak ada citra uji yang cocok dengan kriteria filter saat ini.
              </div>
            ) : (
              <>
                {viewMode === 'cards' ? (
                  <div>
                    {/* Deck Card Mode Bar for Default Dataset */}
                    {(() => {
                      const flippedCount = paginatedDefaultItems.filter((i) =>
                        Boolean(flippedDatasetCards[i.drive_file_id])
                      ).length;
                      const allFlipped =
                        paginatedDefaultItems.length > 0 &&
                        flippedCount === paginatedDefaultItems.length;
                      return (
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] px-3.5 py-2.5 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="caption-mono inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#16242d] dark:text-[#edf3f5]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
                              <span>MODE DEK KARTU · DATASET UJI HALAMAN {safePage}</span>
                            </span>
                            <span className="rounded-[2px] border border-[#c5b694]/70 bg-[#fbf9f4] px-2 py-0.5 caption-mono tabular-nums text-[10px] text-[#16242d] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5]">
                              {flippedCount}/{paginatedDefaultItems.length} TERBUKA
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              if (allFlipped) {
                                setFlippedDatasetCards({});
                                return;
                              }
                              const next: Record<string, boolean> = {};
                              for (const item of paginatedDefaultItems) {
                                next[item.drive_file_id] = true;
                              }
                              setFlippedDatasetCards(next);
                            }}
                            className="inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#162731] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white"
                          >
                            {allFlipped ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                                <span>Tutup Semua</span>
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                                <span>Buka Semua ({paginatedDefaultItems.length})</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                      {paginatedDefaultItems.map((item, idx) => {
                        const isFlipped = Boolean(flippedDatasetCards[item.drive_file_id]);
                        const isCopying = copyingFileId === item.drive_file_id;
                        const isSavedInDrive = isDefaultItemSavedInDrive(item);
                        const roman = toRoman(idx + 1);
                        const decimalIdx = `/0.${idx + 1}`;

                        return (
                          <div
                            key={`${safePage}-${item.drive_file_id}`}
                            className="cxr-card-deal-in cxr-card-scene mx-auto h-[480px] w-full max-w-[292px] sm:max-w-none"
                            style={{ animationDelay: `${Math.min(idx, 14) * 45}ms` }}
                          >
                            <div className={`cxr-card-inner ${isFlipped ? 'is-flipped' : ''}`}>
                              {/* FACE DOWN (CARD BACK — EXACT TAROT DECK BACK DESIGN) */}
                              <button
                                type="button"
                                onClick={() =>
                                  setFlippedDatasetCards((prev) => ({
                                    ...prev,
                                    [item.drive_file_id]: !prev[item.drive_file_id],
                                  }))
                                }
                                aria-pressed={isFlipped}
                                aria-label={`Balik kartu ${roman}: ${item.case_code}`}
                                className="cxr-card-face group flex h-full w-full flex-col justify-between rounded-[4px] border border-[#c8a86b]/45 bg-[#0d171f] p-4 text-left text-[#edf3f5] transition-all duration-200 hover:-translate-y-1 hover:border-[#5bf4e6]/75 focus-visible:outline-2 dark:hover:shadow-[0_0_28px_rgba(91,244,230,0.16)]"
                              >
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-2 rounded-[2px] border border-[#c8a86b]/25 transition-colors group-hover:border-[#c8a86b]/50"
                                />

                                <div className="relative flex items-center justify-between caption-mono text-[10px] text-[#c8a86b]/85">
                                  <span className="font-semibold text-[#e9dfc8]">KARTU {roman}</span>
                                  <span>{decimalIdx}</span>
                                </div>

                                <div className="relative flex flex-1 flex-col items-center justify-center gap-3">
                                  <div className="text-white transition-transform duration-300 group-hover:scale-105">
                                    <ClinicalReticleEmblem />
                                  </div>
                                  <div className="max-w-full px-2 text-center">
                                    <div className="truncate font-mono text-xs font-semibold text-white">
                                      {item.case_code}
                                    </div>
                                    <div className="mt-0.5 truncate font-mono text-[10px] text-[#aaaaaa]">
                                      {item.filename}
                                    </div>
                                  </div>
                                </div>

                                <div className="relative flex items-center justify-between border-t border-white/15 pt-2.5 caption-mono text-[10px] uppercase text-[#aaaaaa] transition-colors group-hover:text-white">
                                  <span>KLIK UNTUK BALIK</span>
                                  <ArrowRight
                                    className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                                    strokeWidth={1.75}
                                  />
                                </div>
                              </button>

                              {/* FACE UP (REVEALED DATASET CARD — EXACT h-[360px]) */}
                              <div className="cxr-card-face cxr-card-front flex h-full w-full flex-col overflow-hidden rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] text-[#16242d] dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5]">
                                {/* Top Bar */}
                                <div className="flex items-center justify-between gap-2 border-b border-[#dfd6c3] bg-[#f3eee2] px-3 py-2 dark:border-[#c8a86b]/20 dark:bg-[#15232d]">
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <span className="caption-mono text-[10px] font-semibold text-[#596870] dark:text-[#8fa3ad]">
                                      {roman}
                                    </span>
                                    <span className="truncate font-mono text-xs font-semibold text-[#16242d] dark:text-[#edf3f5]">
                                      {item.case_code}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFlippedDatasetCards((prev) => ({
                                        ...prev,
                                        [item.drive_file_id]: false,
                                      }))
                                    }
                                    title="Tutup kembali kartu"
                                    aria-label={`Tutup kembali kartu ${roman}`}
                                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] text-[#596870] transition-colors hover:bg-white hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:bg-[#101a21] dark:hover:text-white"
                                  >
                                    <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                                  </button>
                                </div>

                                {/* Optical CXR Thumbnail (loads on flip for zero lag) */}
                                <div className="relative h-[214px] w-full shrink-0 border-b border-[#dfd6c3] bg-[#080f14] dark:border-[#c8a86b]/20">
                                  {isFlipped ? (
                                    <img
                                      src={getDriveProxyThumbnailUrl(item.drive_file_id)}
                                      alt={item.filename}
                                      loading="lazy"
                                      decoding="async"
                                      className="h-full w-full object-contain"
                                    />
                                  ) : (
                                    <div className="flex h-full items-center justify-center">
                                      <FileImage className="h-5 w-5 text-[#596870]" strokeWidth={1.5} />
                                    </div>
                                  )}
                                  {!item.is_correct && (
                                    <span className="absolute top-2 left-2 rounded-[2px] border border-[#ff4136] bg-[#0d171f]/90 px-1.5 py-0.5 caption-mono text-[9px] font-semibold uppercase text-[#ff5c52]">
                                      SALAH
                                    </span>
                                  )}
                                  <span className="absolute right-2 bottom-2 rounded-[2px] border border-white/15 bg-[#0d171f]/85 px-1.5 py-0.5 font-mono tabular-nums text-[9px] text-[#aaaaaa]">
                                    {item.original_dimensions.width}×{item.original_dimensions.height}
                                  </span>
                                </div>

                                {/* Telemetry & Actions */}
                                <div className="flex flex-1 flex-col justify-between p-3">
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between gap-1.5">
                                      <div className="flex flex-wrap items-center gap-1">
                                        <span className="caption-mono text-[9px] text-[#596870] dark:text-[#8fa3ad]">
                                          PRED
                                        </span>
                                        <ClassPill cxrClass={item.predicted_class} />
                                      </div>
                                      <span className="whitespace-nowrap font-mono tabular-nums text-sm font-semibold text-[#16242d] dark:text-[#edf3f5]">
                                        {formatDecimalId(item.confidence, 2)}%
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-between gap-2 text-[10px]">
                                      <span className="text-[#596870] dark:text-[#8fa3ad]">
                                        GT:{' '}
                                        <strong className="text-[#16242d] dark:text-[#edf3f5]">
                                          {item.ground_truth}
                                        </strong>
                                      </span>
                                      <span className="font-mono tabular-nums text-[#2b5945] dark:text-[#5bf4e6]">
                                        {item.is_unanimous ? 'Sepakat 3/3' : 'Berbeda'} ·{' '}
                                        {formatDecimalId(item.fastest_latency_ms, 2)} ms
                                      </span>
                                    </div>

                                    <div
                                      className="truncate font-mono text-[10px] text-[#596870] dark:text-[#8fa3ad]"
                                      title={item.filename}
                                    >
                                      {item.filename} · {formatBytesId(item.file_size_bytes)}
                                    </div>
                                  </div>

                                  <div className="mt-2.5 flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleInspectDefaultItem(item)}
                                      className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded-[4px] bg-[#162731] px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white"
                                    >
                                      <ScanEye className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                                      <span>Inspeksi</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isCopying || isSavedInDrive}
                                      onClick={() => void handleOpenCopyModal(item)}
                                      className={`inline-flex min-h-[32px] items-center justify-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] font-medium transition-colors ${
                                        isSavedInDrive
                                          ? 'cursor-default border-[#2b5945]/50 bg-[#f3eee2] text-[#16242d] dark:border-[#5bf4e6]/55/60 dark:bg-[#15232d] dark:text-[#edf3f5]'
                                          : 'border-[#c5b694] bg-[#fbf9f4] text-[#16242d] hover:bg-[#f3eee2] disabled:opacity-60 dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10'
                                      }`}
                                      title={
                                        isSavedInDrive
                                          ? 'Sudah tersimpan di Google Drive'
                                          : 'Salin ke Drive Saya'
                                      }
                                    >
                                      {isCopying ? (
                                        <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                                      ) : isSavedInDrive ? (
                                        <Check
                                          className="h-3 w-3 text-[#2b5945] dark:text-[#5bf4e6]"
                                          strokeWidth={1.75}
                                        />
                                      ) : (
                                        <CopyPlus className="h-3 w-3" strokeWidth={1.75} />
                                      )}
                                      <span>{isSavedInDrive ? 'Tersimpan' : 'Salin'}</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                <div className="overflow-x-auto rounded-[2px] border border-[#dfd6c3] dark:border-[#c8a86b]/20">
                  <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                    <thead className="border-b border-[#c5b694] bg-[#f3eee2] text-[10px] font-semibold uppercase tracking-wide text-[#596870] dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#8fa3ad]">
                      <tr>
                        <th className="w-16 px-3 py-2.5">Citra</th>
                        <th className="px-3 py-2.5">Kode &amp; Berkas</th>
                        <th className="px-3 py-2.5">Ground Truth</th>
                        <th className="px-3 py-2.5">Prediksi</th>
                        <th className="px-3 py-2.5 text-right">Keyakinan</th>
                        <th className="px-3 py-2.5">Konsensus &amp; Tercepat</th>
                        <th className="px-3 py-2.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e8e0cf] bg-[#fbf9f4] dark:divide-[#c8a86b]/15 dark:bg-[#101a21]">
                      {paginatedDefaultItems.map((item) => {
                        const isCopying = copyingFileId === item.drive_file_id;
                        const isSavedInDrive = isDefaultItemSavedInDrive(item);
                        return (
                          <tr
                            key={item.drive_file_id}
                            className="align-middle transition-colors hover:bg-[#f3eee2] dark:hover:bg-[#15232d]/70"
                          >
                            <td className="px-3 py-2">
                              <DatasetThumbnail
                                fileId={item.drive_file_id}
                                filename={item.filename}
                              />
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-mono font-semibold text-[#16242d] dark:text-[#edf3f5]">
                                {item.case_code}
                              </div>
                              <div className="max-w-[180px] truncate text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                                {item.filename}
                              </div>
                              <div className="font-mono tabular-nums text-[10px] text-[#aaaaaa] dark:text-[#596870]">
                                {item.original_dimensions.width}×{item.original_dimensions.height} ·{' '}
                                {formatBytesId(item.file_size_bytes)}
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <ClassPill cxrClass={item.ground_truth} />
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1.5">
                                <ClassPill cxrClass={item.predicted_class} />
                                {!item.is_correct && (
                                  <span className="whitespace-nowrap rounded-[2px] border border-[#ff4136]/60 bg-[#f3eee2] px-1.5 py-0.5 text-[10px] font-semibold text-[#ff4136] dark:bg-[#15232d] dark:text-[#ff5c52]">
                                    Salah
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#16242d] dark:text-[#edf3f5]">
                              {formatDecimalId(item.confidence, 2)}%
                            </td>
                            <td className="px-3 py-2">
                              <div className="whitespace-nowrap text-[11px] font-medium text-[#16242d] dark:text-[#edf3f5]">
                                {item.is_unanimous ? 'Sepakat 3/3' : 'Tidak Penuh'}
                              </div>
                              <div className="whitespace-nowrap font-mono tabular-nums text-[10px] text-[#2b5945] dark:text-[#5bf4e6]">
                                {item.fastest_model} · {formatDecimalId(item.fastest_latency_ms, 2)}{' '}
                                ms
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleInspectDefaultItem(item)}
                                  className="inline-flex min-h-[30px] items-center gap-1 rounded-[4px] bg-[#162731] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white"
                                >
                                  <ScanEye className="h-3 w-3" strokeWidth={1.75} />
                                  <span>Inspeksi / Tes Ulang</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isCopying || isSavedInDrive}
                                  onClick={() => void handleOpenCopyModal(item)}
                                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                    isSavedInDrive
                                      ? 'cursor-default border-[#2b5945]/50 bg-[#f3eee2] text-[#16242d] dark:border-[#5bf4e6]/55/60 dark:bg-[#15232d] dark:text-[#edf3f5]'
                                      : 'border-[#c5b694] bg-[#fbf9f4] text-[#16242d] hover:bg-[#f3eee2] disabled:opacity-60 dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10'
                                  }`}
                                  title={
                                    isSavedInDrive
                                      ? 'Citra ini sudah tersimpan di Google Drive pribadi Anda'
                                      : 'Salin citra asli & hasil ke Google Drive pribadi Anda'
                                  }
                                >
                                  {isCopying ? (
                                    <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                                  ) : isSavedInDrive ? (
                                    <Check className="h-3 w-3 text-[#2b5945] dark:text-[#5bf4e6]" strokeWidth={1.75} />
                                  ) : (
                                    <CopyPlus className="h-3 w-3" strokeWidth={1.75} />
                                  )}
                                  <span>
                                    {isCopying
                                      ? 'Menyalin...'
                                      : isSavedInDrive
                                        ? 'Tersimpan di Drive'
                                        : 'Salin ke Drive Saya'}
                                  </span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                )}

                {/* Pagination Bar */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#596870] dark:text-[#8fa3ad]">
                  <span className="font-mono tabular-nums text-[11px]">
                    Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safePage * PAGE_SIZE, filteredDefaultItems.length)} dari{' '}
                    {filteredDefaultItems.length} citra
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => {
                        setCurrentPage((p) => Math.max(1, p - 1));
                        setFlippedDatasetCards({});
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-2.5 py-1 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:hover:bg-[#15232d]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Sebelumnya</span>
                    </button>
                    <span className="px-2 font-mono tabular-nums text-xs font-semibold text-[#16242d] dark:text-[#edf3f5]">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => {
                        setCurrentPage((p) => Math.min(totalPages, p + 1));
                        setFlippedDatasetCards({});
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-2.5 py-1 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:hover:bg-[#15232d]"
                    >
                      <span>Berikutnya</span>
                      <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* ==================== MODAL EDIT HISTORI ==================== */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#080f14]/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Entri Histori"
          onClick={() => !isSavingEdit && setEditingItem(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-[2px] border border-[#c5b694] bg-[#fbf9f4] shadow-[0_8px_24px_rgba(0,0,0,0.18)] dark:border-[#c8a86b]/40 dark:bg-[#101a21]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#dfd6c3] px-5 py-3.5 dark:border-[#c8a86b]/20">
              <h3 className="text-sm font-semibold text-[#16242d] dark:text-[#edf3f5]">
                Edit Detail Kasus Histori
              </h3>
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setEditingItem(null)}
                className="rounded-[4px] p-1 text-[#596870] hover:bg-[#f3eee2] hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-3 p-5 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[#596870] dark:text-[#8fa3ad]">
                  Kode Kasus
                </label>
                <input
                  type="text"
                  value={editCaseCode}
                  onChange={(e) => setEditCaseCode(e.target.value)}
                  className="w-full rounded-[4px] border border-[#c5b694] bg-[#f3eee2] px-3 py-2 font-mono text-xs text-[#16242d] placeholder:text-[#aaaaaa] focus:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:placeholder:text-[#596870] dark:focus:bg-[#101a21]"
                />
              </div>

              <div>
                <label className="mb-1 block font-medium text-[#596870] dark:text-[#8fa3ad]">
                  Folder Google Drive{' '}
                  <span className="font-normal opacity-75">(memindahkan berkas di Drive)</span>
                </label>
                <input
                  type="text"
                  value={editFolderName}
                  onChange={(e) => {
                    setEditFolderName(e.target.value);
                    if (editFolderError) setEditFolderError(null);
                  }}
                  placeholder={editingItem.folderName || 'Contoh: Poli Paru, Batch 1'}
                  className="w-full rounded-[4px] border border-[#c5b694] bg-[#f3eee2] px-3 py-2 text-xs text-[#16242d] placeholder:text-[#aaaaaa] focus:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:placeholder:text-[#596870] dark:focus:bg-[#101a21]"
                />
                {availableSubfolders.length > 0 && (
                  <div className="mt-1.5 flex max-h-20 flex-wrap gap-1 overflow-y-auto">
                    {availableSubfolders.map((folder) => {
                      const active =
                        editFolderName.trim().toLowerCase() === folder.trim().toLowerCase();
                      return (
                        <button
                          key={folder}
                          type="button"
                          onClick={() => {
                            setEditFolderName(folder);
                            setEditFolderError(null);
                          }}
                          className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                            active
                              ? 'border-[#162731] bg-[#fbf9f4] text-[#16242d] dark:border-[#e9dfc8] dark:bg-[#15232d] dark:text-[#edf3f5]'
                              : 'border-[#dfd6c3] bg-[#f3eee2] text-[#596870] hover:border-[#c5b694] hover:text-[#16242d] dark:border-[#c8a86b]/20 dark:bg-[#0c141a] dark:text-[#8fa3ad] dark:hover:border-white/40 dark:hover:text-white'
                          }`}
                        >
                          <Folder className="h-2.5 w-2.5" strokeWidth={1.75} />
                          <span>{folder}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {editFolderError && (
                  <p className="mt-1 text-[11px] text-[#ff4136]">{editFolderError}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block font-medium text-[#596870] dark:text-[#8fa3ad]">
                  Label Ground Truth (Opsional)
                </label>
                <select
                  value={editGroundTruth}
                  onChange={(e) => setEditGroundTruth(e.target.value as '' | CXRClass)}
                  className="w-full rounded-[4px] border border-[#c5b694] bg-[#f3eee2] px-3 py-2 text-xs text-[#16242d] focus:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:focus:bg-[#101a21]"
                >
                  <option value="">Belum Ditentukan</option>
                  {CLASS_ORDER.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-medium text-[#596870] dark:text-[#8fa3ad]">
                  Catatan Klinis
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Tambahkan catatan observasi atau hasil konfirmasi klinis..."
                  className="w-full resize-none rounded-[4px] border border-[#c5b694] bg-[#f3eee2] px-3 py-2 text-xs text-[#16242d] placeholder:text-[#aaaaaa] focus:bg-white dark:border-[#c8a86b]/40 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:placeholder:text-[#596870] dark:focus:bg-[#101a21]"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-[#16242d] dark:text-[#edf3f5]">
                <input
                  type="checkbox"
                  checked={editBookmarked}
                  onChange={(e) => setEditBookmarked(e.target.checked)}
                  className="h-4 w-4 accent-[#1e2124] dark:accent-white"
                />
                <span>Tandai sebagai kasus penting (Bookmark)</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#dfd6c3] bg-[#f3eee2] px-5 py-3 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setEditingItem(null)}
                className="min-h-[36px] rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-3.5 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => void handleSaveEdit()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] bg-[#162731] px-4 text-xs font-semibold text-white hover:bg-[#1f3745] active:bg-[#2c6415] disabled:opacity-60 dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white"
              >
                {isSavingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL PILIH FOLDER (SALIN DATASET DEFAULT) ==================== */}
      <SaveToDriveModal
        open={Boolean(copyModalItem)}
        title="Salin Citra Uji ke Folder Google Drive"
        subtitle={
          copyModalItem ? `${copyModalItem.case_code} · ${copyModalItem.filename}` : undefined
        }
        existingFolders={availableSubfolders}
        isLoadingFolders={isLoadingFolders}
        isSubmitting={Boolean(copyModalItem && copyingFileId === copyModalItem.drive_file_id)}
        errorMessage={copyModalError}
        initialFolderName={lastUsedFolder}
        onConfirm={(folderName) => void handleConfirmCopyToFolder(folderName)}
        onClose={() => {
          if (!copyingFileId) {
            setCopyModalItem(null);
            setCopyModalError(null);
          }
        }}
      />

      {/* ==================== MODAL KONFIRMASI HAPUS ==================== */}
      {pendingDeleteIds && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#080f14]/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Hapus Histori"
          onClick={() => !isDeleting && setPendingDeleteIds(null)}
        >
          <div
            className="w-full max-w-sm overflow-hidden rounded-[2px] border border-[#c5b694] bg-[#fbf9f4] shadow-[0_8px_24px_rgba(0,0,0,0.18)] dark:border-[#c8a86b]/40 dark:bg-[#101a21]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5">
              <h3 className="text-sm font-semibold text-[#16242d] dark:text-[#edf3f5]">
                Hapus {pendingDeleteIds.length} Entri Histori?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#596870] dark:text-[#8fa3ad]">
                Tindakan ini akan menghapus entri terpilih dari{' '}
                <span className="font-mono">history.json</span> sekaligus menghapus file citra CXR
                terkait di folder Google Drive pribadi Anda.
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#dfd6c3] bg-[#f3eee2] px-5 py-3 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setPendingDeleteIds(null)}
                className="min-h-[36px] rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-3.5 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] bg-[#ff4136] px-4 text-xs font-semibold text-white hover:bg-[#d93025] disabled:opacity-60"
              >
                {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Ya, Hapus Permanen</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
