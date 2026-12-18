import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CloudUpload,
  ExternalLink,
  FileImage,
  Folder,
  History,
  KeyRound,
  Layers,
  Loader2,
  ScanEye,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { getGoogleDriveFolderUrl } from '../lib/googleDrive';
import {
  CLASS_ORDER,
  CLASS_STYLE_MAP,
  formatDecimalId,
  type CXRClass,
  type SessionHistoryItem,
} from '../types';

export interface SessionBulkDriveProgress {
  current: number;
  total: number;
  currentLabel: string;
}

interface SessionWorkspaceGroup {
  workspaceId: string;
  title: string;
  items: SessionHistoryItem[];
  createdAt: string;
  modelLabel: string;
  unsavedItems: SessionHistoryItem[];
  savedCount: number;
  sharedFolder: { url: string; name: string | null } | null;
  classCounts: Record<CXRClass, number>;
  divergentCount: number;
}

interface SessionHistoryModalProps {
  open: boolean;
  items: SessionHistoryItem[];
  activeHistoryId: string | null;
  activeWorkspaceId?: string | null;
  savingItemId: string | null;
  bulkDriveProgress: SessionBulkDriveProgress | null;
  driveNotice: {
    type: 'success' | 'error';
    message: string;
    isAuthExpired?: boolean;
    folderId?: string | null;
    folderName?: string | null;
  } | null;
  suppressEscape?: boolean;
  onSelect: (item: SessionHistoryItem) => void;
  onSelectWorkspace: (workspaceItems: SessionHistoryItem[]) => void;
  onSaveOneToDrive: (item: SessionHistoryItem) => void;
  onSaveWorkspaceToDrive: (workspaceItems: SessionHistoryItem[]) => void;
  onSaveAllToDrive: () => void;
  onRenewGoogleSession?: () => void;
  onDismissDriveNotice?: () => void;
  onDeleteOne: (id: string) => void;
  onDeleteWorkspace: (workspaceId: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

function getThumbSrc(item: SessionHistoryItem): string | null {
  if (item.previewUrl) return item.previewUrl;
  const raw = item.response.original_image_base64;
  if (!raw) return null;
  return raw.startsWith('data:') ? raw : `data:image/png;base64,${raw}`;
}

export function SessionHistoryModal({
  open,
  items,
  activeHistoryId,
  activeWorkspaceId = null,
  savingItemId,
  bulkDriveProgress,
  driveNotice,
  suppressEscape = false,
  onSelect,
  onSelectWorkspace,
  onSaveOneToDrive,
  onSaveWorkspaceToDrive,
  onSaveAllToDrive,
  onRenewGoogleSession,
  onDismissDriveNotice,
  onDeleteOne,
  onDeleteWorkspace,
  onClearAll,
  onClose,
}: SessionHistoryModalProps) {
  const [query, setQuery] = useState('');
  const [expandedWorkspaces, setExpandedWorkspaces] = useState<Record<string, boolean>>({});

  const isBusySaving = Boolean(savingItemId || bulkDriveProgress);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !suppressEscape && !isBusySaving) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, suppressEscape, isBusySaving, onClose]);

  const unsavedSavableCount = useMemo(
    () =>
      items.filter(
        (item) =>
          item.driveSaveStatus !== 'saved' &&
          item.driveSaveStatus !== 'already_in_drive' &&
          Boolean(item.originalFile || item.remoteDriveId)
      ).length,
    [items]
  );

  // If every saved item with a known folder ID shares the exact same folder, expose a direct header link
  const singleSharedFolder = useMemo(() => {
    const folderIds = new Set<string>();
    let folderName: string | null = null;
    let folderId: string | null = null;
    for (const item of items) {
      if (item.savedFolderId) {
        folderIds.add(item.savedFolderId);
        folderId = item.savedFolderId;
        folderName = item.savedFolderName ?? folderName;
      }
    }
    if (folderIds.size === 1 && folderId) {
      const url = getGoogleDriveFolderUrl(folderId);
      if (url) return { url, name: folderName };
    }
    return null;
  }, [items]);

  // Group flat session items by workspaceId (newest workspace first, items chronological within workspace)
  const workspaces = useMemo<SessionWorkspaceGroup[]>(() => {
    const order: string[] = [];
    const grouped = new Map<string, SessionHistoryItem[]>();

    for (const item of items) {
      const wsId = item.workspaceId || item.id;
      if (!grouped.has(wsId)) {
        grouped.set(wsId, []);
        order.push(wsId);
      }
      grouped.get(wsId)!.push(item);
    }

    return order.map((wsId) => {
      // items in store are newest-first, so reversing inside a workspace restores original 01..N order
      const wsItems = [...grouped.get(wsId)!].reverse();
      const first = wsItems[0];
      const latest = wsItems[wsItems.length - 1];

      const unsavedItems = wsItems.filter(
        (item) =>
          item.driveSaveStatus !== 'saved' &&
          item.driveSaveStatus !== 'already_in_drive' &&
          Boolean(item.originalFile || item.remoteDriveId)
      );

      const savedCount = wsItems.filter(
        (item) =>
          item.driveSaveStatus === 'saved' || item.driveSaveStatus === 'already_in_drive'
      ).length;

      const folderIds = new Set<string>();
      let sharedFolderId: string | null = null;
      let sharedFolderName: string | null = null;
      for (const it of wsItems) {
        if (it.savedFolderId) {
          folderIds.add(it.savedFolderId);
          sharedFolderId = it.savedFolderId;
          sharedFolderName = it.savedFolderName ?? sharedFolderName;
        }
      }
      let sharedFolder: { url: string; name: string | null } | null = null;
      if (folderIds.size === 1 && sharedFolderId) {
        const url = getGoogleDriveFolderUrl(sharedFolderId);
        if (url) sharedFolder = { url, name: sharedFolderName };
      }

      const classCounts: Record<CXRClass, number> = {
        Normal: 0,
        Pneumonia: 0,
        Tuberkulosis: 0,
      };
      let divergentCount = 0;
      for (const it of wsItems) {
        if (it.predictedClass) {
          classCounts[it.predictedClass] += 1;
        } else {
          divergentCount += 1;
        }
      }

      const title =
        first.workspaceTitle ||
        (wsItems.length > 1
          ? first.caseCode.replace(/-\d{2,3}$/, '') || first.caseCode
          : first.caseCode || first.filename);

      return {
        workspaceId: wsId,
        title,
        items: wsItems,
        createdAt: latest.createdAt,
        modelLabel: first.modelLabel,
        unsavedItems,
        savedCount,
        sharedFolder,
        classCounts,
        divergentCount,
      };
    });
  }, [items]);

  const filteredWorkspaces = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return workspaces;

    return workspaces.filter((ws) => {
      const terms: string[] = [];
      const addField = (value?: string | null) => {
        const lower = (value || '').trim().toLowerCase();
        if (!lower) return;
        terms.push(lower);
        for (const p of lower.split(/[\s/(),;:\-_]+/).filter(Boolean)) {
          terms.push(p);
        }
      };

      addField(ws.title);
      addField(ws.modelLabel);
      addField(`${ws.items.length} citra`);
      if (ws.sharedFolder?.name) addField(ws.sharedFolder.name);

      for (const item of ws.items) {
        const extMatch = item.filename.match(/(\.[a-z0-9]+)$/i);
        const filenameStem = extMatch
          ? item.filename.slice(0, -extMatch[1].length)
          : item.filename;
        const confComma = item.confidence !== null ? formatDecimalId(item.confidence, 2) : '';
        const confDot = confComma.replace(',', '.');
        if (confComma) terms.push(`${confComma}%`, `${confDot}%`);
        addField(item.caseCode);
        addField(filenameStem);
        addField(item.predictedClass ?? 'berbeda');
        addField(item.notes);
        addField(
          item.driveSaveStatus === 'saved' || item.driveSaveStatus === 'already_in_drive'
            ? 'tersimpan drive'
            : 'belum'
        );
      }

      return tokens.every((t) => terms.some((term) => term.startsWith(t)));
    });
  }, [workspaces, query]);

  if (!open) return null;

  return (
    <div
      className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-[#162731]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Riwayat Workspace Sesi Ini"
      onClick={() => !isBusySaving && onClose()}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-[2px] border border-[#c5b694] bg-[#fbf9f4] dark:border-[#c8a86b]/30 dark:bg-[#101a21]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#c5b694] bg-[#f3eee2] px-5 py-3.5 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border border-[#c5b694] bg-[#fbf9f4] text-[#2b5945] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#5bf4e6]">
              <History className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-[#16242d] dark:text-[#edf3f5]">
                  Riwayat Sesi Ini
                </h3>
                <span className="rounded-[2px] border border-[#c5b694]/50 bg-[#fbf9f4] px-1.5 py-0.5 caption-mono tabular-nums text-[10px] font-semibold text-[#16242d] dark:border-[#c8a86b]/20 dark:bg-[#15232d] dark:text-[#edf3f5]">
                  {workspaces.length} workspace · {items.length} citra
                </span>
              </div>
              <p className="text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                Tersimpan per workspace analisis. Buka workspace untuk memuat ulang seluruh citra &amp;
                kartu sekaligus, atau simpan ke Google Drive.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {items.length > 0 && unsavedSavableCount > 0 && (
              <button
                type="button"
                disabled={isBusySaving}
                onClick={onSaveAllToDrive}
                className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#162731] px-3 text-xs font-medium text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                title="Simpan seluruh citra yang belum tersimpan ke satu folder di Google Drive"
              >
                {bulkDriveProgress ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                    <span>
                      Menyimpan ({bulkDriveProgress.current}/{bulkDriveProgress.total})...
                    </span>
                  </>
                ) : (
                  <>
                    <CloudUpload className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Simpan Semua ({unsavedSavableCount})</span>
                  </>
                )}
              </button>
            )}

            {items.length > 0 && unsavedSavableCount === 0 && !bulkDriveProgress && (
              singleSharedFolder ? (
                <a
                  href={singleSharedFolder.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={
                    singleSharedFolder.name
                      ? `Buka folder Drive Saya / ${singleSharedFolder.name} di Google Drive`
                      : 'Buka folder tujuan di Google Drive'
                  }
                  className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#2b5945] bg-[#fbf9f4] px-2.5 text-[11px] font-medium text-[#2b5945] transition-colors hover:bg-[#f3eee2] dark:border-[#5bf4e6]/70 dark:bg-[#15232d] dark:text-[#5bf4e6] dark:hover:bg-[#1a2c38]"
                >
                  <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>
                    {singleSharedFolder.name
                      ? `Buka Drive / ${singleSharedFolder.name}`
                      : 'Semua Tersimpan di Drive'}
                  </span>
                  <ExternalLink className="h-3 w-3 opacity-80" strokeWidth={1.75} />
                </a>
              ) : (
                <span className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#2b5945] bg-[#fbf9f4] px-2.5 text-[11px] font-medium text-[#2b5945] dark:border-[#5bf4e6]/70 dark:bg-[#15232d] dark:text-[#5bf4e6]">
                  <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Semua Tersimpan di Drive</span>
                </span>
              )
            )}

            {items.length > 0 && (
              <button
                type="button"
                disabled={isBusySaving}
                onClick={onClearAll}
                className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-2.5 text-[11px] font-medium text-[#ff4136] transition-colors hover:border-[#ff4136] hover:bg-[#f3eee2] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#ff6b63] dark:hover:border-[#ff4136] dark:hover:bg-[#1a2c38]"
              >
                <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                <span>Bersihkan</span>
              </button>
            )}

            <button
              type="button"
              disabled={isBusySaving}
              onClick={onClose}
              aria-label="Tutup riwayat sesi"
              className="rounded-[4px] p-1.5 text-[#596870] transition-colors hover:bg-white hover:text-[#16242d] disabled:opacity-40 dark:text-[#8fa3ad] dark:hover:bg-[#15232d] dark:hover:text-white"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Live Bulk Drive Upload Progress Bar */}
        {bulkDriveProgress && (
          <div className="border-b border-[#c5b694] bg-[#f3eee2] px-5 py-2.5 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[#16242d] dark:text-[#edf3f5]">
                <Loader2
                  className="h-3.5 w-3.5 shrink-0 animate-spin text-[#2b5945] dark:text-[#5bf4e6]"
                  strokeWidth={2}
                />
                <span className="truncate">
                  Mengunggah ke Google Drive ({bulkDriveProgress.current}/{bulkDriveProgress.total}):{' '}
                  {bulkDriveProgress.currentLabel}
                </span>
              </span>
              <span className="shrink-0 caption-mono tabular-nums text-[11px] font-semibold text-[#2b5945] dark:text-[#5bf4e6]">
                {Math.round((bulkDriveProgress.current / bulkDriveProgress.total) * 100)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#e4dccb] dark:bg-white/10">
              <div
                className="h-full rounded-[2px] bg-[#2b5945] transition-all duration-300 dark:bg-[#5bf4e6]"
                style={{
                  width: `${Math.min(
                    100,
                    (bulkDriveProgress.current / bulkDriveProgress.total) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Drive Save Feedback Banner */}
        {driveNotice && (
          <div
            role={driveNotice.type === 'error' ? 'alert' : 'status'}
            className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 text-xs ${
              driveNotice.type === 'success'
                ? 'border-[#2b5945]/40 bg-[#f3eee2] text-[#16242d] dark:border-[#5bf4e6]/70/40 dark:bg-[#15232d] dark:text-[#edf3f5]'
                : 'border-[#ff4136]/40 bg-[#f3eee2] text-[#ff4136] dark:border-[#ff4136]/50 dark:bg-[#15232d] dark:text-[#ff6b63]'
            }`}
          >
            <div className="flex items-center gap-2">
              {driveNotice.type === 'success' ? (
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[#2b5945] dark:text-[#5bf4e6]"
                  strokeWidth={1.75}
                />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              )}
              <span>{driveNotice.message}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {driveNotice.type === 'success' && getGoogleDriveFolderUrl(driveNotice.folderId) && (
                <a
                  href={getGoogleDriveFolderUrl(driveNotice.folderId)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[28px] items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#2b5945] bg-[#fbf9f4] px-2.5 text-[11px] font-medium text-[#2b5945] transition-colors hover:bg-[#f3eee2] dark:border-[#5bf4e6]/70 dark:bg-[#101a21] dark:text-[#5bf4e6] dark:hover:bg-[#1a2c38]"
                >
                  <Folder className="h-3 w-3" strokeWidth={1.75} />
                  <span>
                    {driveNotice.folderName
                      ? `Buka Folder ${driveNotice.folderName}`
                      : 'Buka Folder Drive'}
                  </span>
                  <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                </a>
              )}
              {driveNotice.isAuthExpired && onRenewGoogleSession && (
                <button
                  type="button"
                  onClick={onRenewGoogleSession}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-[4px] bg-[#162731] px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-[#1f3745] dark:bg-[#e9dfc8] dark:text-[#101d25]"
                >
                  <KeyRound className="h-3 w-3" strokeWidth={1.75} />
                  <span>Perbarui Sesi Google</span>
                </button>
              )}
              {onDismissDriveNotice && (
                <button
                  type="button"
                  onClick={onDismissDriveNotice}
                  aria-label="Tutup notifikasi"
                  className="rounded-[4px] p-0.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Quick Search */}
        {(workspaces.length > 2 || items.length > 3) && (
          <div className="border-b border-[#c5b694] bg-[#fbf9f4] px-5 py-2.5 dark:border-[#c8a86b]/20 dark:bg-[#101a21]">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#596870] dark:text-[#8fa3ad]"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari workspace, kode kasus, berkas, kelas prediksi..."
                className="min-h-[36px] w-full rounded-[4px] border border-[#c5b694] bg-[#f3eee2] py-1.5 pr-8 pl-8 text-xs text-[#16242d] placeholder:text-[#596870] outline-none transition-colors focus:border-[#162731] focus:bg-white dark:border-[#c8a86b]/30 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:placeholder:text-[#aaaaaa] dark:focus:border-[#5bf4e6] dark:focus:bg-[#15232d]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-1.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[4px] text-[#596870] hover:bg-[#f3eee2] hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:bg-[#15232d] dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Workspace List */}
        <div className="flex-1 overflow-y-auto p-4">
          {workspaces.length === 0 ? (
            <div className="rounded-[2px] border border-dashed border-[#c5b694] bg-[#f3eee2] px-6 py-10 text-center dark:border-[#c8a86b]/30 dark:bg-[#0c141a]">
              <History
                className="mx-auto h-7 w-7 text-[#596870] dark:text-[#8fa3ad]"
                strokeWidth={1.5}
              />
              <h4 className="mt-2 text-sm font-semibold text-[#16242d] dark:text-[#edf3f5]">
                Belum Ada Workspace Analisis pada Sesi Ini
              </h4>
              <p className="mx-auto mt-1 max-w-sm text-xs text-[#596870] dark:text-[#8fa3ad]">
                Unggah satu atau beberapa citra CXR lalu tekan <strong>Jalankan Analisis</strong>.
                Setiap sesi unggahan akan tersimpan sebagai 1 workspace utuh di sini.
              </p>
            </div>
          ) : filteredWorkspaces.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#596870] dark:text-[#8fa3ad]">
              Tidak ada workspace yang cocok dengan kata kunci &quot;{query}&quot;.
            </div>
          ) : (
            <div className="divide-y divide-[#c5b694]/50 overflow-hidden rounded-[2px] border border-[#c5b694] bg-[#fbf9f4] dark:divide-[#c8a86b]/15 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
              {filteredWorkspaces.map((ws, wsIdx) => {
                const isMulti = ws.items.length > 1;
                const isActiveWs =
                  (activeWorkspaceId && activeWorkspaceId === ws.workspaceId) ||
                  ws.items.some((it) => it.id === activeHistoryId);
                const isExpanded = Boolean(expandedWorkspaces[ws.workspaceId]);
                const allSaved = ws.unsavedItems.length === 0 && ws.savedCount > 0;
                const firstItem = ws.items[0];
                const singleBadge =
                  !isMulti && firstItem.predictedClass
                    ? CLASS_STYLE_MAP[firstItem.predictedClass]
                    : null;
                const stackThumbs = ws.items.slice(0, 3).map(getThumbSrc);

                return (
                  <div key={ws.workspaceId}>
                    {/* Primary Workspace Row */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (isBusySaving) return;
                        onSelectWorkspace(ws.items);
                        onClose();
                      }}
                      onKeyDown={(e) => {
                        if (isBusySaving) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectWorkspace(ws.items);
                          onClose();
                        }
                      }}
                      className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors sm:flex-nowrap ${
                        isActiveWs
                          ? 'bg-[#f3eee2] dark:bg-[#15232d]'
                          : 'hover:bg-[#f3eee2] dark:hover:bg-[#15232d]/60'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="w-5 shrink-0 caption-mono tabular-nums text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                          {String(wsIdx + 1).padStart(2, '0')}
                        </span>

                        {/* Stacked Mini-Deck Thumbnail */}
                        <div className="relative h-12 w-12 shrink-0">
                          {isMulti && (
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 -translate-x-1 translate-y-0.5 -rotate-6 rounded-[2px] border border-[#c5b694]/60 bg-[#0d171f] dark:border-[#c8a86b]/30"
                            />
                          )}
                          {ws.items.length >= 3 && (
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 translate-x-1 translate-y-0.5 rotate-6 rounded-[2px] border border-[#c5b694]/60 bg-[#181a1e] dark:border-[#c8a86b]/30"
                            />
                          )}
                          <div className="relative z-10 flex h-12 w-12 items-center justify-center overflow-hidden rounded-[2px] border border-[#c5b694]/80 bg-[#080f14] dark:border-[#c8a86b]/40">
                            {stackThumbs[0] ? (
                              <img
                                src={stackThumbs[0]}
                                alt={ws.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <FileImage className="h-4 w-4 text-[#596870]" strokeWidth={1.5} />
                            )}
                            {isMulti && (
                              <span className="absolute right-0.5 bottom-0.5 rounded-[2px] bg-[#0d171f]/90 px-1 py-px font-mono tabular-nums text-[9px] font-semibold text-white">
                                {ws.items.length}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-mono text-xs font-semibold text-[#16242d] dark:text-[#edf3f5]">
                              {ws.title}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#c5b694]/60 bg-[#fbf9f4] px-1.5 py-0.5 caption-mono tabular-nums text-[10px] font-medium text-[#16242d] dark:border-[#c8a86b]/30 dark:bg-[#101a21] dark:text-[#edf3f5]">
                              <Layers className="h-2.5 w-2.5" strokeWidth={1.75} />
                              <span>{ws.items.length} citra</span>
                            </span>
                            {isActiveWs && (
                              <span className="rounded-[2px] border border-[#2b5945] bg-[#fbf9f4] px-1.5 py-0.5 text-[10px] font-medium text-[#2b5945] dark:border-[#5bf4e6]/70 dark:bg-[#101a21] dark:text-[#5bf4e6]">
                                Aktif
                              </span>
                            )}
                            {ws.sharedFolder && allSaved && (
                              <a
                                href={ws.sharedFolder.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex max-w-[140px] items-center gap-1 rounded-[2px] border border-[#c5b694]/60 bg-[#fbf9f4] px-1.5 py-0.5 text-[10px] font-medium text-[#16242d] transition-colors hover:border-[#2b5945] hover:text-[#2b5945] dark:border-[#c8a86b]/20 dark:bg-[#101a21] dark:text-[#edf3f5] dark:hover:border-[#5bf4e6] dark:hover:text-[#5bf4e6]"
                                title={`Buka folder Drive Saya / ${ws.sharedFolder.name ?? ''} di Google Drive`}
                              >
                                <Folder
                                  className="h-2.5 w-2.5 shrink-0 text-[#2b5945] dark:text-[#5bf4e6]"
                                  strokeWidth={1.75}
                                />
                                <span className="truncate">
                                  {ws.sharedFolder.name || 'Drive'}
                                </span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" />
                              </a>
                            )}
                          </div>

                          {/* Class Summary Pills (Multi) or Filename (Single) */}
                          {isMulti ? (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {CLASS_ORDER.map((cls) => {
                                const count = ws.classCounts[cls];
                                if (count === 0) return null;
                                const style = CLASS_STYLE_MAP[cls];
                                return (
                                  <span
                                    key={cls}
                                    className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-medium ${style.bg} ${style.text} ${style.border}`}
                                  >
                                    <span className={`h-1.5 w-1.5 rounded-full ${style.dotColor}`} />
                                    <span>
                                      {cls}: {count}
                                    </span>
                                  </span>
                                );
                              })}
                              {ws.divergentCount > 0 && (
                                <span className="inline-flex rounded-[2px] border border-[#c5b694] px-1.5 py-0.5 text-[10px] text-[#596870] dark:border-[#c8a86b]/30 dark:text-[#8fa3ad]">
                                  Berbeda: {ws.divergentCount}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="mt-0.5 truncate text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                              {firstItem.filename}
                            </div>
                          )}

                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                            <span>{ws.modelLabel}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                              <Clock className="h-2.5 w-2.5" strokeWidth={1.75} />
                              {ws.createdAt}
                            </span>
                            {isMulti && ws.savedCount > 0 && ws.unsavedItems.length > 0 && (
                              <>
                                <span>·</span>
                                <span className="font-mono text-[#2b5945] dark:text-[#5bf4e6]">
                                  {ws.savedCount}/{ws.items.length} di Drive
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Workspace Actions */}
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {!isMulti && (
                          <div className="mr-1 text-right">
                            {firstItem.predictedClass && singleBadge ? (
                              <span
                                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold ${singleBadge.bg} ${singleBadge.text} ${singleBadge.border}`}
                              >
                                <span className={`category-marker ${singleBadge.dotColor}`} />
                                {firstItem.predictedClass}
                              </span>
                            ) : (
                              <span className="inline-flex whitespace-nowrap rounded-[2px] border border-[#c5b694] px-2 py-0.5 text-[10px] font-medium text-[#596870] dark:border-[#c8a86b]/30 dark:text-[#8fa3ad]">
                                Berbeda
                              </span>
                            )}
                            {firstItem.confidence !== null && (
                              <div className="mt-0.5 whitespace-nowrap font-mono tabular-nums text-[11px] font-semibold text-[#16242d] dark:text-[#edf3f5]">
                                {formatDecimalId(firstItem.confidence, 2)}%
                              </div>
                            )}
                          </div>
                        )}

                        {/* Save Workspace / Open Drive */}
                        {ws.unsavedItems.length > 0 ? (
                          <button
                            type="button"
                            disabled={isBusySaving}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isMulti) {
                                onSaveWorkspaceToDrive(ws.unsavedItems);
                              } else {
                                onSaveOneToDrive(ws.unsavedItems[0]);
                              }
                            }}
                            title={
                              isMulti
                                ? `Simpan ${ws.unsavedItems.length} citra workspace ini ke Google Drive`
                                : 'Simpan citra asli & hasil baris ini ke folder Google Drive'
                            }
                            className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#162731] bg-[#fbf9f4] px-2.5 text-[11px] font-medium text-[#16242d] transition-colors hover:bg-[#162731] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#c8a86b]/40 dark:bg-[#15232d] dark:text-[#edf3f5] dark:hover:border-[#5bf4e6]/70 dark:hover:bg-[#e9dfc8] dark:hover:text-[#101d25]"
                          >
                            {!isMulti && savingItemId === firstItem.id ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2} />
                                <span>Menyimpan...</span>
                              </>
                            ) : (
                              <>
                                <CloudUpload className="h-3.5 w-3.5" strokeWidth={1.75} />
                                <span>
                                  {isMulti
                                    ? `Simpan (${ws.unsavedItems.length})`
                                    : 'Simpan Drive'}
                                </span>
                              </>
                            )}
                          </button>
                        ) : ws.sharedFolder ? (
                          <a
                            href={ws.sharedFolder.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#2b5945] bg-[#fbf9f4] px-2.5 text-[11px] font-medium text-[#2b5945] transition-colors hover:bg-[#f3eee2] dark:border-[#5bf4e6]/70 dark:bg-[#15232d] dark:text-[#5bf4e6] dark:hover:bg-[#1a2c38]"
                          >
                            <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>Buka Drive</span>
                            <ExternalLink className="h-3 w-3 opacity-80" strokeWidth={1.75} />
                          </a>
                        ) : (
                          <span className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#2b5945] bg-[#fbf9f4] px-2 text-[11px] font-medium text-[#2b5945] dark:border-[#5bf4e6]/70 dark:bg-[#15232d] dark:text-[#5bf4e6]">
                            <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>Tersimpan</span>
                          </span>
                        )}

                        <span className="inline-flex h-8 items-center gap-1 rounded-[4px] bg-[#162731] px-2.5 text-[11px] font-medium text-white dark:bg-[#e9dfc8] dark:text-[#101d25]">
                          <ScanEye className="h-3 w-3" strokeWidth={1.75} />
                          <span>{isMulti ? 'Buka Workspace' : 'Buka'}</span>
                        </span>

                        {isMulti && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedWorkspaces((prev) => ({
                                ...prev,
                                [ws.workspaceId]: !prev[ws.workspaceId],
                              }));
                            }}
                            title={isExpanded ? 'Sembunyikan daftar foto' : 'Lihat daftar foto'}
                            aria-expanded={isExpanded}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#c5b694]/70 bg-[#fbf9f4] text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5] dark:hover:bg-[#1a2c38]"
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusySaving}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteWorkspace(ws.workspaceId);
                          }}
                          title="Hapus seluruh workspace ini dari riwayat sesi"
                          aria-label={`Hapus workspace ${ws.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-transparent text-[#596870] transition-colors hover:border-[#ff4136] hover:bg-white hover:text-[#ff4136] disabled:opacity-40 dark:text-[#8fa3ad] dark:hover:border-[#ff4136] dark:hover:bg-[#15232d] dark:hover:text-[#ff6b63]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>

                    {/* Expanded Per-Photo Drawer inside Multi-Photo Workspace */}
                    {isMulti && isExpanded && (
                      <div className="divide-y divide-[#c5b694]/35 border-t border-[#c5b694]/50 bg-[#f3eee2] pl-8 pr-3.5 dark:divide-[#c8a86b]/15 dark:border-[#c8a86b]/20 dark:bg-[#0d171f]">
                        {ws.items.map((item, idx) => {
                          const isSaved =
                            item.driveSaveStatus === 'saved' ||
                            item.driveSaveStatus === 'already_in_drive';
                          const rowFolderUrl = getGoogleDriveFolderUrl(item.savedFolderId);
                          const badgeStyle = item.predictedClass
                            ? CLASS_STYLE_MAP[item.predictedClass]
                            : null;
                          const thumb = getThumbSrc(item);
                          return (
                            <div
                              key={item.id}
                              onClick={() => {
                                if (isBusySaving) return;
                                onSelect(item);
                                onClose();
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (isBusySaving) return;
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  onSelect(item);
                                  onClose();
                                }
                              }}
                              className="flex items-center justify-between gap-2.5 py-2 text-left transition-colors hover:bg-white/70 dark:hover:bg-white/5"
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                <span className="w-4 shrink-0 font-mono tabular-nums text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border border-[#c5b694]/60 bg-[#080f14] dark:border-[#c8a86b]/20">
                                  {thumb ? (
                                    <img
                                      src={thumb}
                                      alt={item.filename}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <FileImage className="h-3.5 w-3.5 text-[#596870]" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="truncate font-mono text-[11px] font-semibold text-[#16242d] dark:text-[#edf3f5]">
                                    {item.caseCode}
                                  </div>
                                  <div className="truncate text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                                    {item.filename}
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                {item.predictedClass && badgeStyle && (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-semibold ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
                                  >
                                    <span className={`category-marker ${badgeStyle.dotColor}`} />
                                    {item.predictedClass}
                                  </span>
                                )}
                                {item.confidence !== null && (
                                  <span className="font-mono tabular-nums text-[10px] font-semibold text-[#16242d] dark:text-[#edf3f5]">
                                    {formatDecimalId(item.confidence, 2)}%
                                  </span>
                                )}
                                {isSaved ? (
                                  rowFolderUrl ? (
                                    <a
                                      href={rowFolderUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[#2b5945] px-1.5 text-[10px] text-[#2b5945] dark:border-[#5bf4e6]/70 dark:text-[#5bf4e6]"
                                    >
                                      <span>Drive</span>
                                      <ExternalLink className="h-2.5 w-2.5" />
                                    </a>
                                  ) : (
                                    <span className="text-[10px] text-[#2b5945] dark:text-[#5bf4e6]">
                                      Tersimpan
                                    </span>
                                  )
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusySaving}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSaveOneToDrive(item);
                                    }}
                                    className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-1.5 text-[10px] text-[#16242d] hover:border-[#162731] dark:border-[#c8a86b]/40 dark:bg-[#15232d] dark:text-[#edf3f5]"
                                  >
                                    <CloudUpload className="h-2.5 w-2.5" />
                                    <span>Simpan</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusySaving}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteOne(item.id);
                                  }}
                                  aria-label={`Hapus ${item.caseCode}`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[#596870] hover:text-[#ff4136] dark:text-[#8fa3ad]"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[#c5b694] bg-[#f3eee2] px-5 py-3 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
          <span className="text-[11px] text-[#596870] dark:text-[#8fa3ad]">
            Berkas asli tersimpan sementara per workspace selama sesi aktif untuk simpan Google Drive
            &amp; cetak PDF.
          </span>
          <button
            type="button"
            disabled={isBusySaving}
            onClick={onClose}
            className="min-h-[34px] shrink-0 rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-3.5 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] disabled:opacity-40 dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5] dark:hover:bg-[#1a2c38]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
