import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Database,
  Download,
  Edit3,
  FileImage,
  Folder,
  FolderClock,
  KeyRound,
  Loader2,
  RefreshCw,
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
import { useAuth } from '../context/AuthContext';
import {
  deleteHistoryItems,
  DriveAuthExpiredError,
  DriveDuplicateEntryError,
  listUserSubfolders,
  loadUserHistory,
  matchesDefaultDatasetHistory,
  saveAnalysisToDrive,
  updateHistoryItem,
} from '../lib/googleDrive';
import { setCachedDriveImage } from '../lib/imageCache';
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
    <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded border border-slate-800 bg-[#0B1120]">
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

function ClassPill({ cxrClass }: { cxrClass: CXRClass | null }) {
  if (!cxrClass) {
    return (
      <span className="inline-flex whitespace-nowrap rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-[#94A3B8]">
        Berbeda
      </span>
    );
  }
  const style = CLASS_STYLE_MAP[cxrClass];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-semibold ${style.bg} ${style.text} ${style.border}`}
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

  const isDefaultItemSavedInDrive = useCallback(
    (item: DefaultDatasetItem): boolean =>
      historyItems.some((h) =>
        matchesDefaultDatasetHistory(h, {
          sourceDriveFileId: item.drive_file_id,
          caseCode: item.case_code,
          filename: item.filename,
        })
      ),
    [historyItems]
  );

  const handleInspectDefaultItem = (item: DefaultDatasetItem) => {
    const navState: InspectNavigationState = {
      inspectSource: 'default-dataset',
      driveFileId: item.drive_file_id,
      sourceDriveFileId: item.drive_file_id,
      alreadySavedInDrive: isDefaultItemSavedInDrive(item),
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
    <div className="space-y-3">
      {actionToast && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2 text-xs font-medium text-[#065F46] dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
        >
          <span>{actionToast}</span>
          <button
            type="button"
            onClick={() => setActionToast(null)}
            className="rounded p-0.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Tutup notifikasi"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* Main 2-Tab Archive Card */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
        {/* Top Segmented Archive Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-xl border-b border-slate-200/80 bg-[#F8FAFC] px-4 py-2.5 dark:border-[#1E293B] dark:bg-[#070B14]">
          <div role="tablist" aria-label="Kategori Arsip" className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'my-history'}
              onClick={() => setActiveTab('my-history')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                activeTab === 'my-history'
                  ? 'bg-white text-[#0D9488] shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-[#0D9488]/30 dark:bg-[#0F172A] dark:text-teal-300 dark:ring-teal-500/35'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <FolderClock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Histori Saya (Google Drive)</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono tabular-nums text-[10px] text-[#475569] dark:bg-slate-800 dark:text-[#94A3B8]">
                {historyItems.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'default-dataset'}
              onClick={() => setActiveTab('default-dataset')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                activeTab === 'default-dataset'
                  ? 'bg-white text-[#0D9488] shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-[#0D9488]/30 dark:bg-[#0F172A] dark:text-teal-300 dark:ring-teal-500/35'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <Database className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Dataset Uji Default (Test Kaggle)</span>
              {defaultDataset && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono tabular-nums text-[10px] text-[#475569] dark:bg-slate-800 dark:text-[#94A3B8]">
                  {defaultDataset.total_items}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              activeTab === 'my-history' ? void fetchMyHistory() : void fetchKaggleDataset()
            }
            disabled={historyLoading || datasetLoading}
            className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${historyLoading || datasetLoading ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
            />
            <span>Muat Ulang</span>
          </button>
        </div>

        {/* ==================== TAB 1: HISTORI SAYA ==================== */}
        {activeTab === 'my-history' && (
          <div className="p-4 sm:p-5">
            {/* Filters & Export Toolbar */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-[240px] flex-1 sm:max-w-md">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                  />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Cari kasus, berkas, folder, model, prediksi, keyakinan, catatan..."
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-1.5 pr-8 pl-8 text-xs text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
                  />
                  {historySearch && (
                    <button
                      type="button"
                      onClick={() => setHistorySearch('')}
                      aria-label="Hapus kata kunci pencarian"
                      className="absolute top-1/2 right-1.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-[#0F172A] dark:hover:bg-slate-800 dark:hover:text-[#F1F5F9]"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  )}
                </div>

                <select
                  value={historyClassFilter}
                  onChange={(e) => setHistoryClassFilter(e.target.value as 'all' | CXRClass)}
                  aria-label="Filter kelas prediksi"
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] outline-none transition-colors hover:border-slate-300 focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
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
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] outline-none transition-colors hover:border-slate-300 focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
                >
                  <option value="all">Semua Folder</option>
                  {historyFolderOptions.map((folder) => (
                    <option key={folder} value={folder}>
                      Folder: {folder}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setHistoryBookmarkOnly((prev) => !prev)}
                  aria-pressed={historyBookmarkOnly}
                  className={`inline-flex min-h-[38px] items-center gap-2 whitespace-nowrap rounded-lg border px-4 text-xs font-medium transition-all active:scale-[0.98] ${
                    historyBookmarkOnly
                      ? 'border-[#D97706] bg-[#FFFBEB] text-[#B45309] dark:border-amber-500/70 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'border-slate-200 bg-[#F8FAFC] text-[#475569] hover:border-amber-400/60 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8] dark:hover:border-amber-500/50 dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  <Bookmark
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.75}
                    fill={historyBookmarkOnly ? 'currentColor' : 'none'}
                  />
                  <span>Ditandai</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono tabular-nums text-[10px] ${
                      historyBookmarkOnly
                        ? 'bg-amber-200/70 text-[#92400E] dark:bg-amber-900/70 dark:text-amber-200'
                        : 'bg-slate-200/70 text-[#475569] dark:bg-slate-800 dark:text-[#94A3B8]'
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
                    className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-medium text-[#991B1B] transition-colors hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:border-rose-700 dark:hover:bg-rose-900/60"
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
                    className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-45 ${
                      exportMenu === 'csv'
                        ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0D9488] dark:border-teal-400 dark:text-teal-300'
                        : 'border-slate-200 bg-white text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5 text-[#0D9488]" strokeWidth={1.75} />
                    <span>Cadangan CSV</span>
                    <ChevronDown className="h-3.5 w-3.5 opacity-70" strokeWidth={1.75} />
                  </button>

                  {exportMenu === 'csv' && (
                    <div
                      role="menu"
                      className="absolute right-0 z-30 mt-1.5 w-60 rounded-lg border border-slate-200 bg-white p-1.5 text-xs shadow-lg dark:border-[#1E293B] dark:bg-[#0F172A]"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExportCsv('all')}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:text-[#F1F5F9] dark:hover:bg-slate-800"
                      >
                        <span className="font-medium">Unduh Semua Data</span>
                        <span className="font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#94A3B8]">
                          {historyItems.length} baris
                        </span>
                      </button>

                      {filteredHistory.length !== historyItems.length && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={filteredHistory.length === 0}
                          onClick={() => handleExportCsv('filtered')}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[#0F172A] transition-colors hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-45 dark:text-[#F1F5F9] dark:hover:bg-slate-800"
                        >
                          <span className="font-medium">Sesuai Filter Saat Ini</span>
                          <span className="font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#94A3B8]">
                            {filteredHistory.length} baris
                          </span>
                        </button>
                      )}

                      <div className="my-1 border-t border-slate-200/80 dark:border-[#1E293B]" />

                      <button
                        type="button"
                        role="menuitem"
                        disabled={selectedHistoryItems.length === 0}
                        onClick={() => handleExportCsv('selected')}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-[#0D9488]/10 disabled:cursor-not-allowed disabled:opacity-45 dark:hover:bg-teal-950/60"
                      >
                        <span
                          className={
                            selectedHistoryItems.length > 0
                              ? 'font-medium text-[#0D9488] dark:text-teal-300'
                              : 'font-medium text-[#475569] dark:text-[#94A3B8]'
                          }
                        >
                          Baris Terpilih (Checklist)
                        </span>
                        <span className="font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#94A3B8]">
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
                    className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-45 ${
                      exportMenu === 'json'
                        ? 'border-[#0F4C81] bg-[#0F4C81]/10 text-[#0F4C81] dark:border-sky-400 dark:text-sky-300'
                        : 'border-slate-200 bg-white text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5 text-[#0F4C81] dark:text-sky-400" strokeWidth={1.75} />
                    <span>JSON</span>
                    <ChevronDown className="h-3.5 w-3.5 opacity-70" strokeWidth={1.75} />
                  </button>

                  {exportMenu === 'json' && (
                    <div
                      role="menu"
                      className="absolute right-0 z-30 mt-1.5 w-60 rounded-lg border border-slate-200 bg-white p-1.5 text-xs shadow-lg dark:border-[#1E293B] dark:bg-[#0F172A]"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExportJson('all')}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:text-[#F1F5F9] dark:hover:bg-slate-800"
                      >
                        <span className="font-medium">Unduh Semua Data</span>
                        <span className="font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#94A3B8]">
                          {historyItems.length} baris
                        </span>
                      </button>

                      {filteredHistory.length !== historyItems.length && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={filteredHistory.length === 0}
                          onClick={() => handleExportJson('filtered')}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[#0F172A] transition-colors hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-45 dark:text-[#F1F5F9] dark:hover:bg-slate-800"
                        >
                          <span className="font-medium">Sesuai Filter Saat Ini</span>
                          <span className="font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#94A3B8]">
                            {filteredHistory.length} baris
                          </span>
                        </button>
                      )}

                      <div className="my-1 border-t border-slate-200/80 dark:border-[#1E293B]" />

                      <button
                        type="button"
                        role="menuitem"
                        disabled={selectedHistoryItems.length === 0}
                        onClick={() => handleExportJson('selected')}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-[#0F4C81]/10 disabled:cursor-not-allowed disabled:opacity-45 dark:hover:bg-sky-950/60"
                      >
                        <span
                          className={
                            selectedHistoryItems.length > 0
                              ? 'font-medium text-[#0F4C81] dark:text-sky-300'
                              : 'font-medium text-[#475569] dark:text-[#94A3B8]'
                          }
                        >
                          Baris Terpilih (Checklist)
                        </span>
                        <span className="font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#94A3B8]">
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
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{historyError}</span>
              </div>
            )}

            {historyLoading ? (
              <div className="flex flex-col items-center justify-center py-12 text-xs text-[#475569] dark:text-[#94A3B8]">
                <Loader2 className="h-6 w-6 animate-spin text-[#0D9488]" strokeWidth={1.75} />
                <span className="mt-2">Memuat arsip histori dari Google Drive...</span>
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-6 py-12 text-center dark:border-slate-700 dark:bg-[#070B14]">
                <FolderClock
                  className="mx-auto h-7 w-7 text-slate-400 dark:text-slate-500"
                  strokeWidth={1.5}
                />
                <h3 className="mt-2.5 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {historyItems.length === 0
                    ? 'Belum Ada Histori Analisis di Google Drive'
                    : 'Tidak Ada Histori yang Cocok dengan Filter'}
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs text-[#475569] dark:text-[#94A3B8]">
                  {historyItems.length === 0
                    ? 'Gunakan tombol "Simpan ke Google Drive" di halaman Analisis CXR atau "Salin" di Tab Dataset Uji Default untuk mengarsipkan citra asli langsung ke folder pilihan Anda di Drive Saya.'
                    : 'Coba ubah kata kunci pencarian atau setel ulang filter kelas, folder, atau bookmark.'}
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="space-y-2.5 md:hidden">
                  {filteredHistory.map((item) => {
                    const isChecked = selectedIds.has(item.id);
                    const folderLabel = item.folderName || ROOT_FOLDER_LABEL;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-lg border p-3 text-xs transition-colors ${
                          isChecked
                            ? 'border-[#0D9488] bg-[#0D9488]/5 dark:border-teal-500/50 dark:bg-teal-950/20'
                            : 'border-slate-200/80 bg-white dark:border-[#1E293B] dark:bg-[#0F172A]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectOne(item.id)}
                              aria-label={`Pilih ${item.caseCode}`}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-[#0D9488]"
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
                                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-all active:scale-95 ${
                                    item.isBookmarked
                                      ? 'border-amber-400/70 bg-amber-50 text-[#D97706] dark:border-amber-500/50 dark:bg-amber-950/50 dark:text-amber-400'
                                      : 'border-slate-200 bg-[#F8FAFC] text-slate-400 hover:border-amber-400/60 hover:text-[#D97706] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-slate-400 dark:hover:border-amber-500/50 dark:hover:text-amber-400'
                                  }`}
                                >
                                  <Bookmark
                                    className="h-4 w-4"
                                    strokeWidth={1.75}
                                    fill={item.isBookmarked ? 'currentColor' : 'none'}
                                  />
                                </button>
                                <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                                  {item.caseCode}
                                </span>
                                <span
                                  className="inline-flex max-w-[140px] items-center gap-1 rounded-md border border-slate-200/90 bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-medium text-[#0F172A] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9]"
                                  title={folderLabel}
                                >
                                  <Folder
                                    className="h-2.5 w-2.5 shrink-0 text-[#0D9488] dark:text-teal-400"
                                    strokeWidth={1.75}
                                  />
                                  <span className="truncate">{folderLabel}</span>
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-[11px] text-[#475569] dark:text-[#94A3B8]">
                                {item.filename}
                              </div>
                              <div className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500">
                                {formatDateTimeId(item.createdAt)} · {formatBytesId(item.fileSizeBytes)}
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <ClassPill cxrClass={item.predictedClass} />
                            <div className="mt-1 font-mono tabular-nums text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              {formatDecimalId(item.confidence, 2)}%
                            </div>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2 dark:border-[#1E293B]">
                          <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                            <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                              {item.modelLabel}
                            </span>
                            {item.fastestLatencyMs != null && (
                              <span className="ml-1.5 font-mono tabular-nums text-[10px] text-[#0D9488] dark:text-teal-300">
                                {formatDecimalId(item.fastestLatencyMs, 2)} ms
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleInspectUserHistory(item)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[#0F4C81] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#0B3A63]"
                            >
                              <ScanEye className="h-3 w-3" strokeWidth={1.75} />
                              <span>Inspeksi</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-slate-200 text-[#475569] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#1E293B] dark:text-[#94A3B8] dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-[#F1F5F9]"
                              aria-label={`Edit ${item.caseCode}`}
                            >
                              <Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteIds([item.id])}
                              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-md border border-slate-200 text-[#991B1B] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] dark:border-[#1E293B] dark:text-rose-300 dark:hover:border-rose-800/80 dark:hover:bg-rose-950/60"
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
                <div className="hidden overflow-x-auto rounded-lg border border-slate-200/80 dark:border-[#1E293B] md:block">
                  <table className="w-full min-w-[880px] border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200/80 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
                    <tr>
                      <th className="w-9 px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          aria-label="Pilih semua histori terfilter"
                          className="h-3.5 w-3.5 accent-[#0D9488]"
                        />
                      </th>
                      <th className="px-3 py-2.5">Kasus &amp; Berkas</th>
                      <th className="px-3 py-2.5">Folder</th>
                      <th className="px-3 py-2.5">Mode / Model</th>
                      <th className="px-3 py-2.5">Prediksi</th>
                      <th className="px-3 py-2.5 text-right">Keyakinan</th>
                      <th className="px-3 py-2.5">Catatan Klinis</th>
                      <th className="px-3 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                    {filteredHistory.map((item) => {
                      const isChecked = selectedIds.has(item.id);
                      return (
                        <tr
                          key={item.id}
                          className={`align-middle transition-colors ${
                            isChecked
                              ? 'bg-[#0D9488]/5 dark:bg-teal-950/20'
                              : 'hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectOne(item.id)}
                              aria-label={`Pilih ${item.caseCode}`}
                              className="h-4 w-4 cursor-pointer accent-[#0D9488]"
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
                                className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-all active:scale-95 ${
                                  item.isBookmarked
                                    ? 'border-amber-400/70 bg-amber-50 text-[#D97706] shadow-[0_1px_2px_rgba(217,119,6,0.12)] dark:border-amber-500/50 dark:bg-amber-950/50 dark:text-amber-400'
                                    : 'border-slate-200 bg-[#F8FAFC] text-slate-400 hover:border-amber-400/60 hover:bg-amber-50/60 hover:text-[#D97706] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-slate-400 dark:hover:border-amber-500/50 dark:hover:bg-amber-950/30 dark:hover:text-amber-400'
                                }`}
                              >
                                <Bookmark
                                  className="h-4 w-4"
                                  strokeWidth={1.75}
                                  fill={item.isBookmarked ? 'currentColor' : 'none'}
                                />
                              </button>
                              <div className="min-w-0">
                                <div className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                                  {item.caseCode}
                                </div>
                                <div className="mt-0.5 max-w-[200px] truncate text-[11px] text-[#475569] dark:text-[#94A3B8]">
                                  {item.filename}
                                </div>
                                <div className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500">
                                  {formatDateTimeId(item.createdAt)} · {formatBytesId(item.fileSizeBytes)}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className="inline-flex max-w-[140px] items-center gap-1.5 rounded-md border border-slate-200/90 bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#0F172A] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9]"
                              title={item.folderName || ROOT_FOLDER_LABEL}
                            >
                              <Folder
                                className="h-3 w-3 shrink-0 text-[#0D9488] dark:text-teal-400"
                                strokeWidth={1.75}
                              />
                              <span className="truncate">{item.folderName || ROOT_FOLDER_LABEL}</span>
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="whitespace-nowrap font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                              {item.modelLabel}
                            </div>
                            {item.fastestLatencyMs != null && (
                              <div className="whitespace-nowrap font-mono tabular-nums text-[10px] text-[#0D9488] dark:text-teal-300">
                                {formatDecimalId(item.fastestLatencyMs, 2)} ms
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <ClassPill cxrClass={item.predictedClass} />
                            {item.groundTruth && (
                              <div className="mt-1 text-[10px] text-[#475569] dark:text-[#94A3B8]">
                                GT: <strong>{item.groundTruth}</strong>
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {formatDecimalId(item.confidence, 2)}%
                          </td>
                          <td className="max-w-[190px] px-3 py-2.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                            <p className="line-clamp-2">{item.notes || '—'}</p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleInspectUserHistory(item)}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-[#0F4C81] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#0B3A63]"
                                title="Unduh citra asli dari Google Drive dan inspeksi ulang Grad-CAM"
                              >
                                <ScanEye className="h-3 w-3" strokeWidth={1.75} />
                                <span>Inspeksi</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-md border border-slate-200 text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#1E293B] dark:text-[#94A3B8] dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-[#F1F5F9]"
                                title="Edit kode kasus, folder & catatan"
                                aria-label={`Edit ${item.caseCode}`}
                              >
                                <Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteIds([item.id])}
                                className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-md border border-slate-200 text-[#991B1B] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] dark:border-[#1E293B] dark:text-rose-300 dark:hover:border-rose-800/80 dark:hover:bg-rose-950/60"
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
              <div className="mb-4 grid grid-cols-2 gap-2.5 rounded-lg border border-slate-200/80 bg-[#F8FAFC] p-3 text-xs dark:border-[#1E293B] dark:bg-[#070B14] sm:grid-cols-4">
                <div>
                  <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">Total Citra Uji</div>
                  <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {defaultDataset.total_items}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">Distribusi Kelas</div>
                  <div className="mt-0.5 font-mono tabular-nums text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    N:{defaultDataset.class_counts.Normal} · P:{defaultDataset.class_counts.Pneumonia}{' '}
                    · TB:{defaultDataset.class_counts.Tuberkulosis}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Akurasi Konsensus
                  </div>
                  <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#0D9488] dark:text-teal-300">
                    {formatDecimalId(defaultDataset.summary.accuracy_pct, 2)}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Konsensus Penuh (3/3)
                  </div>
                  <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#0F4C81] dark:text-sky-300">
                    {defaultDataset.summary.unanimous_count}/{defaultDataset.total_items}
                  </div>
                </div>
              </div>
            )}

            {/* Filters Bar */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="relative min-w-[240px] flex-1 sm:max-w-md">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  strokeWidth={1.75}
                />
                <input
                  type="text"
                  value={datasetSearch}
                  onChange={(e) => setDatasetSearch(e.target.value)}
                  placeholder="Cari kode, berkas, ground truth, prediksi, keyakinan, model..."
                  className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-1.5 pr-8 pl-8 text-xs text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
                />
                {datasetSearch && (
                  <button
                    type="button"
                    onClick={() => setDatasetSearch('')}
                    aria-label="Hapus kata kunci pencarian dataset"
                    className="absolute top-1/2 right-1.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-[#0F172A] dark:hover:bg-slate-800 dark:hover:text-[#F1F5F9]"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                )}
              </div>

              <select
                value={gtFilter}
                onChange={(e) => setGtFilter(e.target.value as 'all' | CXRClass)}
                aria-label="Filter Ground Truth"
                className="min-h-[36px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] outline-none transition-colors hover:border-slate-300 focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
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
                className="min-h-[36px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] outline-none transition-colors hover:border-slate-300 focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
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
                className="min-h-[36px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] outline-none transition-colors hover:border-slate-300 focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
              >
                <option value="all">Status: Semua Kasus</option>
                <option value="misclassified">Hanya Salah Prediksi</option>
                <option value="non-unanimous">Hanya Tidak Konsensus (&lt; 3/3)</option>
              </select>
            </div>

            {copyAuthError && (
              <div
                role="alert"
                className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E] dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200"
              >
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{copyAuthError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void refreshSession().then((tok) => {
                      if (tok) setCopyAuthError(null);
                    });
                  }}
                  className="inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0F4C81] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#0B3A63]"
                >
                  <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
                  <span>Perbarui Sesi Google</span>
                </button>
              </div>
            )}

            {datasetError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{datasetError}</span>
              </div>
            )}

            {datasetLoading ? (
              <div className="flex flex-col items-center justify-center py-12 text-xs text-[#475569] dark:text-[#94A3B8]">
                <Loader2 className="h-6 w-6 animate-spin text-[#0D9488]" strokeWidth={1.75} />
                <span className="mt-2">Memuat manifest dataset uji bawaan...</span>
              </div>
            ) : !defaultDataset?.available ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-6 py-10 text-center text-xs text-[#475569] dark:border-slate-700 dark:bg-[#070B14] dark:text-[#94A3B8]">
                {defaultDataset?.message || 'Manifest dataset uji belum tersedia di backend.'}
              </div>
            ) : paginatedDefaultItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-6 py-10 text-center text-xs text-[#475569] dark:border-slate-700 dark:bg-[#070B14] dark:text-[#94A3B8]">
                Tidak ada citra uji yang cocok dengan kriteria filter saat ini.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-[#1E293B]">
                  <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                    <thead className="border-b border-slate-200/80 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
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
                    <tbody className="divide-y divide-slate-200/80 bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                      {paginatedDefaultItems.map((item) => {
                        const isCopying = copyingFileId === item.drive_file_id;
                        const isSavedInDrive = isDefaultItemSavedInDrive(item);
                        return (
                          <tr
                            key={item.drive_file_id}
                            className="align-middle transition-colors hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40"
                          >
                            <td className="px-3 py-2">
                              <DatasetThumbnail
                                fileId={item.drive_file_id}
                                filename={item.filename}
                              />
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                                {item.case_code}
                              </div>
                              <div className="max-w-[180px] truncate text-[11px] text-[#475569] dark:text-[#94A3B8]">
                                {item.filename}
                              </div>
                              <div className="font-mono tabular-nums text-[10px] text-slate-400">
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
                                  <span className="whitespace-nowrap rounded border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
                                    Salah
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              {formatDecimalId(item.confidence, 2)}%
                            </td>
                            <td className="px-3 py-2">
                              <div className="whitespace-nowrap text-[11px] font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                                {item.is_unanimous ? 'Sepakat 3/3' : 'Tidak Penuh'}
                              </div>
                              <div className="whitespace-nowrap font-mono tabular-nums text-[10px] text-[#0D9488] dark:text-teal-300">
                                {item.fastest_model} · {formatDecimalId(item.fastest_latency_ms, 2)}{' '}
                                ms
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleInspectDefaultItem(item)}
                                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-[#0F4C81] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#0B3A63]"
                                >
                                  <ScanEye className="h-3 w-3" strokeWidth={1.75} />
                                  <span>Inspeksi / Tes Ulang</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isCopying || isSavedInDrive}
                                  onClick={() => void handleOpenCopyModal(item)}
                                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                    isSavedInDrive
                                      ? 'cursor-default border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'border-slate-200 bg-white text-[#0F172A] hover:border-[#0D9488] hover:bg-[#F8FAFC] hover:text-[#0D9488] disabled:opacity-60 dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-teal-400 dark:hover:bg-slate-800/80 dark:hover:text-teal-300'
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
                                    <Check className="h-3 w-3" strokeWidth={1.75} />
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

                {/* Pagination Bar */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
                  <span className="font-mono tabular-nums text-[11px]">
                    Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safePage * PAGE_SIZE, filteredDefaultItems.length)} dari{' '}
                    {filteredDefaultItems.length} citra
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Sebelumnya</span>
                    </button>
                    <span className="px-2 font-mono tabular-nums text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/70 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Entri Histori"
          onClick={() => !isSavingEdit && setEditingItem(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#1E293B] dark:bg-[#0F172A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-[#1E293B]">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Edit Detail Kasus Histori
              </h3>
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setEditingItem(null)}
                className="rounded-lg p-1 text-[#475569] hover:bg-slate-100 dark:text-[#94A3B8] dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-3 p-5 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[#475569] dark:text-[#94A3B8]">
                  Kode Kasus
                </label>
                <input
                  type="text"
                  value={editCaseCode}
                  onChange={(e) => setEditCaseCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
                />
              </div>

              <div>
                <label className="mb-1 block font-medium text-[#475569] dark:text-[#94A3B8]">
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
                  className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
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
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                            active
                              ? 'border-[#0D9488] bg-[#0D9488]/12 text-[#0D9488] dark:border-teal-400 dark:text-teal-300'
                              : 'border-slate-200 bg-[#F8FAFC] text-[#475569] hover:border-[#0D9488] hover:bg-white hover:text-[#0D9488] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8] dark:hover:border-teal-400 dark:hover:bg-slate-800/80 dark:hover:text-teal-300'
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
                  <p className="mt-1 text-[11px] text-[#991B1B] dark:text-rose-300">
                    {editFolderError}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block font-medium text-[#475569] dark:text-[#94A3B8]">
                  Label Ground Truth (Opsional)
                </label>
                <select
                  value={editGroundTruth}
                  onChange={(e) => setEditGroundTruth(e.target.value as '' | CXRClass)}
                  className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none transition-colors hover:border-slate-300 focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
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
                <label className="mb-1 block font-medium text-[#475569] dark:text-[#94A3B8]">
                  Catatan Klinis
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Tambahkan catatan observasi atau hasil konfirmasi klinis..."
                  className="w-full resize-none rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 outline-none focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-[#0F172A] dark:text-[#F1F5F9]">
                <input
                  type="checkbox"
                  checked={editBookmarked}
                  onChange={(e) => setEditBookmarked(e.target.checked)}
                  className="h-4 w-4 accent-[#0D9488]"
                />
                <span>Tandai sebagai kasus penting (Bookmark)</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200/80 bg-[#F8FAFC] px-5 py-3 dark:border-[#1E293B] dark:bg-[#070B14]">
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setEditingItem(null)}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#475569] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8] dark:hover:border-slate-600 dark:hover:bg-slate-800/80 dark:hover:text-[#F1F5F9]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => void handleSaveEdit()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 text-xs font-medium text-white hover:bg-[#0B3A63] disabled:opacity-60"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/70 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Hapus Histori"
          onClick={() => !isDeleting && setPendingDeleteIds(null)}
        >
          <div
            className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#1E293B] dark:bg-[#0F172A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Hapus {pendingDeleteIds.length} Entri Histori?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                Tindakan ini akan menghapus entri terpilih dari{' '}
                <span className="font-mono">history.json</span> sekaligus menghapus file citra CXR
                terkait di folder Google Drive pribadi Anda.
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200/80 bg-[#F8FAFC] px-5 py-3 dark:border-[#1E293B] dark:bg-[#070B14]">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setPendingDeleteIds(null)}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#475569] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8] dark:hover:border-slate-600 dark:hover:bg-slate-800/80 dark:hover:text-[#F1F5F9]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-xs font-medium text-white hover:bg-[#B91C1C] disabled:opacity-60"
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
