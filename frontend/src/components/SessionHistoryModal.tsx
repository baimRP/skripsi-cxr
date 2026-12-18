import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cloud,
  CloudUpload,
  ExternalLink,
  FileImage,
  Folder,
  History,
  KeyRound,
  Loader2,
  ScanEye,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { getGoogleDriveFolderUrl } from '../lib/googleDrive';
import {
  CLASS_STYLE_MAP,
  formatDecimalId,
  type SessionHistoryItem,
} from '../types';

export interface SessionBulkDriveProgress {
  current: number;
  total: number;
  currentLabel: string;
}

interface SessionHistoryModalProps {
  open: boolean;
  items: SessionHistoryItem[];
  activeHistoryId: string | null;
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
  onSaveOneToDrive: (item: SessionHistoryItem) => void;
  onSaveAllToDrive: () => void;
  onRenewGoogleSession?: () => void;
  onDismissDriveNotice?: () => void;
  onDeleteOne: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

export function SessionHistoryModal({
  open,
  items,
  activeHistoryId,
  savingItemId,
  bulkDriveProgress,
  driveNotice,
  suppressEscape = false,
  onSelect,
  onSaveOneToDrive,
  onSaveAllToDrive,
  onRenewGoogleSession,
  onDismissDriveNotice,
  onDeleteOne,
  onClearAll,
  onClose,
}: SessionHistoryModalProps) {
  const [query, setQuery] = useState('');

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

  const filteredItems = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return items;

    return items.filter((item) => {
      const extMatch = item.filename.match(/(\.[a-z0-9]+)$/i);
      const filenameStem = extMatch
        ? item.filename.slice(0, -extMatch[1].length)
        : item.filename;
      const confComma = item.confidence !== null ? formatDecimalId(item.confidence, 2) : '';
      const confDot = confComma.replace(',', '.');
      const driveText =
        item.driveSaveStatus === 'saved' || item.driveSaveStatus === 'already_in_drive'
          ? 'tersimpan drive'
          : 'belum';

      const terms: string[] = [...(confComma ? [`${confComma}%`, `${confDot}%`] : [])];

      const fields = [
        item.caseCode,
        filenameStem,
        item.modelLabel,
        item.predictedClass ?? 'berbeda',
        item.notes,
        driveText,
      ];

      for (const f of fields) {
        const lower = (f || '').trim().toLowerCase();
        if (!lower) continue;
        terms.push(lower);
        for (const p of lower.split(/[\s/(),;:\-_]+/).filter(Boolean)) {
          terms.push(p);
        }
      }

      return tokens.every((t) => terms.some((term) => term.startsWith(t)));
    });
  }, [items, query]);

  if (!open) return null;

  return (
    <div
      className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-[#1e2124]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Riwayat Analisis Sesi Ini"
      onClick={() => !isBusySaving && onClose()}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-[2px] border border-[#aaaaaa] bg-white dark:border-white/20 dark:bg-[#1e2124]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#aaaaaa] bg-[#f7f7f7] px-5 py-3.5 dark:border-white/15 dark:bg-[#181a1e]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border border-[#aaaaaa] bg-white text-[#2b5945] dark:border-white/20 dark:bg-[#25292e] dark:text-[#5eb88e]">
              <History className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[#1e2124] dark:text-white">
                  Riwayat Sesi Ini
                </h3>
                <span className="rounded-[2px] border border-[#aaaaaa]/50 bg-white px-1.5 py-0.5 caption-mono tabular-nums text-[10px] font-semibold text-[#1e2124] dark:border-white/15 dark:bg-[#25292e] dark:text-white">
                  {items.length} citra
                </span>
              </div>
              <p className="text-[11px] text-[#767676] dark:text-[#aaaaaa]">
                Buka kembali Grad-CAM, cetak PDF, atau simpan satu per satu maupun keseluruhan ke
                Google Drive.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {items.length > 0 && unsavedSavableCount > 0 && (
              <button
                type="button"
                disabled={isBusySaving}
                onClick={onSaveAllToDrive}
                className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#1e2124] px-3 text-xs font-medium text-white transition-colors hover:bg-[#333333] active:bg-[#2c6415] dark:bg-white dark:text-[#1e2124] dark:hover:bg-[#f7f7f7] disabled:cursor-not-allowed disabled:opacity-60"
                title="Simpan seluruh sesi yang belum tersimpan ke satu folder di Google Drive"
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
                    <span>Simpan Semua ke Drive ({unsavedSavableCount})</span>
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
                  className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#2b5945] bg-white px-2.5 text-[11px] font-medium text-[#2b5945] transition-colors hover:bg-[#f7f7f7] dark:border-[#5eb88e] dark:bg-[#25292e] dark:text-[#5eb88e] dark:hover:bg-[#333333]"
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
                <span className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#2b5945] bg-white px-2.5 text-[11px] font-medium text-[#2b5945] dark:border-[#5eb88e] dark:bg-[#25292e] dark:text-[#5eb88e]">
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
                className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 text-[11px] font-medium text-[#ff4136] transition-colors hover:border-[#ff4136] hover:bg-[#f7f7f7] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/20 dark:bg-[#25292e] dark:text-[#ff6b63] dark:hover:border-[#ff4136] dark:hover:bg-[#333333]"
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
              className="rounded-[4px] p-1.5 text-[#767676] transition-colors hover:bg-white hover:text-[#1e2124] disabled:opacity-40 dark:text-[#aaaaaa] dark:hover:bg-[#25292e] dark:hover:text-white"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Live Bulk Drive Upload Progress Bar */}
        {bulkDriveProgress && (
          <div className="border-b border-[#aaaaaa] bg-[#f7f7f7] px-5 py-2.5 dark:border-white/15 dark:bg-[#181a1e]">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[#1e2124] dark:text-white">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#2b5945] dark:text-[#5eb88e]" strokeWidth={2} />
                <span className="truncate">
                  Mengunggah ke Google Drive ({bulkDriveProgress.current}/{bulkDriveProgress.total}):{' '}
                  {bulkDriveProgress.currentLabel}
                </span>
              </span>
              <span className="shrink-0 caption-mono tabular-nums text-[11px] font-semibold text-[#2b5945] dark:text-[#5eb88e]">
                {Math.round((bulkDriveProgress.current / bulkDriveProgress.total) * 100)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#e5e5e5] dark:bg-white/10">
              <div
                className="h-full rounded-[2px] bg-[#2b5945] transition-all duration-300 dark:bg-[#5eb88e]"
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

        {/* Drive Save Feedback Banner (Success / Error / 401 Auth Expired) */}
        {driveNotice && (
          <div
            role={driveNotice.type === 'error' ? 'alert' : 'status'}
            className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 text-xs ${
              driveNotice.type === 'success'
                ? 'border-[#2b5945]/40 bg-[#f7f7f7] text-[#1e2124] dark:border-[#5eb88e]/40 dark:bg-[#25292e] dark:text-white'
                : 'border-[#ff4136]/40 bg-[#f7f7f7] text-[#ff4136] dark:border-[#ff4136]/50 dark:bg-[#25292e] dark:text-[#ff6b63]'
            }`}
          >
            <div className="flex items-center gap-2">
              {driveNotice.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2b5945] dark:text-[#5eb88e]" strokeWidth={1.75} />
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
                  className="inline-flex min-h-[28px] items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#2b5945] bg-white px-2.5 text-[11px] font-medium text-[#2b5945] transition-colors hover:bg-[#f7f7f7] dark:border-[#5eb88e] dark:bg-[#1e2124] dark:text-[#5eb88e] dark:hover:bg-[#333333]"
                  title={
                    driveNotice.folderName
                      ? `Buka folder Drive Saya / ${driveNotice.folderName}`
                      : 'Buka folder di Google Drive'
                  }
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
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-[4px] bg-[#1e2124] px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-[#333333] dark:bg-white dark:text-[#1e2124]"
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

        {/* Optional Quick Search when there are multiple items */}
        {items.length > 3 && (
          <div className="border-b border-[#aaaaaa] bg-white px-5 py-2.5 dark:border-white/15 dark:bg-[#1e2124]">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#767676] dark:text-[#aaaaaa]"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari kode kasus, berkas, kelas prediksi, keyakinan..."
                className="min-h-[36px] w-full rounded-[4px] border border-[#aaaaaa] bg-[#f7f7f7] py-1.5 pr-8 pl-8 text-xs text-[#1e2124] placeholder:text-[#767676] outline-none transition-colors focus:border-[#1e2124] focus:bg-white dark:border-white/20 dark:bg-[#181a1e] dark:text-white dark:placeholder:text-[#aaaaaa] dark:focus:border-white dark:focus:bg-[#25292e]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-1.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[4px] text-[#767676] hover:bg-[#f7f7f7] hover:text-[#1e2124] dark:text-[#aaaaaa] dark:hover:bg-[#25292e] dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Rows */}
        <div className="flex-1 overflow-y-auto p-4">
          {items.length === 0 ? (
            <div className="rounded-[2px] border border-dashed border-[#aaaaaa] bg-[#f7f7f7] px-6 py-10 text-center dark:border-white/20 dark:bg-[#181a1e]">
              <History
                className="mx-auto h-7 w-7 text-[#767676] dark:text-[#aaaaaa]"
                strokeWidth={1.5}
              />
              <h4 className="mt-2 text-sm font-semibold text-[#1e2124] dark:text-white">
                Belum Ada Hasil Analisis pada Sesi Ini
              </h4>
              <p className="mx-auto mt-1 max-w-sm text-xs text-[#767676] dark:text-[#aaaaaa]">
                Unggah satu atau beberapa citra CXR lalu tekan <strong>Jalankan Analisis</strong>.
                Setiap hasil antrian akan otomatis masuk ke daftar ini.
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#767676] dark:text-[#aaaaaa]">
              Tidak ada sesi yang cocok dengan kata kunci &quot;{query}&quot;.
            </div>
          ) : (
            <div className="divide-y divide-[#aaaaaa]/50 overflow-hidden rounded-[2px] border border-[#aaaaaa] bg-white dark:divide-white/10 dark:border-white/15 dark:bg-[#181a1e]">
              {filteredItems.map((item, idx) => {
                const isActive = item.id === activeHistoryId;
                const badgeStyle = item.predictedClass
                  ? CLASS_STYLE_MAP[item.predictedClass]
                  : null;
                const isSavedInDrive =
                  item.driveSaveStatus === 'saved' || item.driveSaveStatus === 'already_in_drive';
                const rowDriveFolderUrl = getGoogleDriveFolderUrl(item.savedFolderId);
                const isThisRowSaving = savingItemId === item.id;
                const canSaveRow = Boolean(item.originalFile || item.remoteDriveId);
                const thumbSrc =
                  item.previewUrl ||
                  (item.response.original_image_base64
                    ? `data:image/png;base64,${item.response.original_image_base64}`
                    : null);

                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (isBusySaving) return;
                      onSelect(item);
                      onClose();
                    }}
                    onKeyDown={(e) => {
                      if (isBusySaving) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelect(item);
                        onClose();
                      }
                    }}
                    className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors sm:flex-nowrap ${
                      isActive
                        ? 'bg-[#f7f7f7] dark:bg-[#25292e]'
                        : 'hover:bg-[#f7f7f7] dark:hover:bg-[#25292e]/60'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="w-5 shrink-0 caption-mono tabular-nums text-[10px] text-[#767676] dark:text-[#aaaaaa]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border border-[#aaaaaa]/70 bg-[#0d0f11] dark:border-white/15">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt={item.filename}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <FileImage className="h-4 w-4 text-[#767676]" strokeWidth={1.5} />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-[#1e2124] dark:text-white">
                            {item.caseCode || item.filename}
                          </span>
                          {isActive && (
                            <span className="rounded-[2px] border border-[#2b5945] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#2b5945] dark:border-[#5eb88e] dark:bg-[#1e2124] dark:text-[#5eb88e]">
                              Aktif
                            </span>
                          )}
                          {item.savedFolderName && isSavedInDrive && (
                            rowDriveFolderUrl ? (
                              <a
                                href={rowDriveFolderUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex max-w-[140px] items-center gap-1 rounded-[2px] border border-[#aaaaaa]/60 bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#1e2124] transition-colors hover:border-[#2b5945] hover:text-[#2b5945] dark:border-white/15 dark:bg-[#1e2124] dark:text-white dark:hover:border-[#5eb88e] dark:hover:text-[#5eb88e]"
                                title={`Buka folder Drive Saya / ${item.savedFolderName} di Google Drive`}
                              >
                                <Folder
                                  className="h-2.5 w-2.5 shrink-0 text-[#2b5945] dark:text-[#5eb88e]"
                                  strokeWidth={1.75}
                                />
                                <span className="truncate">{item.savedFolderName}</span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" strokeWidth={1.75} />
                              </a>
                            ) : (
                              <span
                                className="max-w-[110px] truncate rounded-[2px] border border-[#aaaaaa]/60 bg-white px-1.5 py-0.5 text-[10px] text-[#767676] dark:border-white/15 dark:bg-[#1e2124] dark:text-[#aaaaaa]"
                                title={`Folder Drive: ${item.savedFolderName}`}
                              >
                                {item.savedFolderName}
                              </span>
                            )
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#767676] dark:text-[#aaaaaa]">
                          {item.filename}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#767676] dark:text-[#aaaaaa]">
                          <span>{item.modelLabel}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                            <Clock className="h-2.5 w-2.5" strokeWidth={1.75} />
                            {item.createdAt}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Prediction + Row Actions (Save Drive / Open / Delete) */}
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        {item.predictedClass && badgeStyle ? (
                          <span
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
                          >
                            <span className={`category-marker ${badgeStyle.dotColor}`} />
                            {item.predictedClass}
                          </span>
                        ) : (
                          <span className="inline-flex whitespace-nowrap rounded-[2px] border border-[#aaaaaa] px-2 py-0.5 text-[10px] font-medium text-[#767676] dark:border-white/20 dark:text-[#aaaaaa]">
                            Berbeda
                          </span>
                        )}
                        {item.confidence !== null && (
                          <div className="mt-0.5 whitespace-nowrap font-mono tabular-nums text-[11px] font-semibold text-[#1e2124] dark:text-white">
                            {formatDecimalId(item.confidence, 2)}%
                          </div>
                        )}
                      </div>

                      {/* Per-Row Save to Google Drive Button / Direct Open Folder Link */}
                      {isSavedInDrive ? (
                        rowDriveFolderUrl ? (
                          <a
                            href={rowDriveFolderUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#2b5945] bg-white px-2.5 text-[11px] font-medium text-[#2b5945] transition-colors hover:bg-[#f7f7f7] dark:border-[#5eb88e] dark:bg-[#25292e] dark:text-[#5eb88e] dark:hover:bg-[#333333]"
                            title={
                              item.savedFolderName
                                ? `Buka langsung folder Drive Saya / ${item.savedFolderName} di Google Drive`
                                : 'Buka folder tujuan di Google Drive'
                            }
                          >
                            <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>Buka Drive</span>
                            <ExternalLink className="h-3 w-3 opacity-80" strokeWidth={1.75} />
                          </a>
                        ) : (
                          <span
                            className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#2b5945] bg-white px-2 text-[11px] font-medium text-[#2b5945] dark:border-[#5eb88e] dark:bg-[#25292e] dark:text-[#5eb88e]"
                            title={
                              item.savedFolderName
                                ? `Tersimpan di Drive Saya / ${item.savedFolderName}`
                                : 'Sudah tersimpan di Google Drive'
                            }
                          >
                            <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>Tersimpan</span>
                          </span>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={!canSaveRow || isBusySaving}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSaveOneToDrive(item);
                          }}
                          title="Simpan citra asli & hasil baris ini ke folder Google Drive"
                          className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#1e2124] bg-white px-2.5 text-[11px] font-medium text-[#1e2124] transition-colors hover:bg-[#1e2124] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/25 dark:bg-[#25292e] dark:text-white dark:hover:border-white dark:hover:bg-white dark:hover:text-[#1e2124]"
                        >
                          {isThisRowSaving ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2} />
                              <span>Menyimpan...</span>
                            </>
                          ) : (
                            <>
                              <CloudUpload className="h-3.5 w-3.5" strokeWidth={1.75} />
                              <span>Simpan Drive</span>
                            </>
                          )}
                        </button>
                      )}

                      <span className="hidden h-8 items-center gap-1 rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 text-[11px] font-medium text-[#1e2124] dark:border-white/20 dark:bg-[#25292e] dark:text-white sm:inline-flex">
                        {isActive ? (
                          <>
                            <CheckCircle2 className="h-3 w-3 text-[#2b5945] dark:text-[#5eb88e]" strokeWidth={1.75} />
                            <span>Terbuka</span>
                          </>
                        ) : (
                          <>
                            <ScanEye className="h-3 w-3" strokeWidth={1.75} />
                            <span>Buka</span>
                          </>
                        )}
                      </span>

                      <button
                        type="button"
                        disabled={isBusySaving}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteOne(item.id);
                        }}
                        title="Hapus dari riwayat sesi ini"
                        aria-label={`Hapus ${item.caseCode || item.filename} dari riwayat sesi`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-transparent text-[#767676] transition-colors hover:border-[#ff4136] hover:bg-white hover:text-[#ff4136] disabled:opacity-40 dark:text-[#aaaaaa] dark:hover:border-[#ff4136] dark:hover:bg-[#25292e] dark:hover:text-[#ff6b63]"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[#aaaaaa] bg-[#f7f7f7] px-5 py-3 dark:border-white/15 dark:bg-[#181a1e]">
          <span className="text-[11px] text-[#767676] dark:text-[#aaaaaa]">
            Berkas asli tersimpan sementara selama sesi aktif untuk simpan Google Drive &amp; cetak
            PDF.
          </span>
          <button
            type="button"
            disabled={isBusySaving}
            onClick={onClose}
            className="min-h-[34px] shrink-0 rounded-[4px] border border-[#aaaaaa] bg-white px-3.5 text-xs font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] disabled:opacity-40 dark:border-white/20 dark:bg-[#25292e] dark:text-white dark:hover:bg-[#333333]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
