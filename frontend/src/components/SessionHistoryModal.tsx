import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cloud,
  CloudUpload,
  FileImage,
  History,
  KeyRound,
  Loader2,
  ScanEye,
  Search,
  Trash2,
  X,
} from 'lucide-react';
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
  driveNotice: { type: 'success' | 'error'; message: string; isAuthExpired?: boolean } | null;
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
      className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/70 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Riwayat Analisis Sesi Ini"
      onClick={() => !isBusySaving && onClose()}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#1E293B] dark:bg-[#0F172A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-[#F8FAFC] px-5 py-3.5 dark:border-[#1E293B] dark:bg-[#070B14]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#0D9488]/25 bg-[#0D9488]/10 text-[#0D9488] dark:border-teal-500/30 dark:bg-teal-950/60 dark:text-teal-300">
              <History className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Riwayat Sesi Ini
                </h3>
                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono tabular-nums text-[10px] font-semibold text-[#0F172A] dark:bg-slate-800 dark:text-[#F1F5F9]">
                  {items.length} citra
                </span>
              </div>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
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
                className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0D9488] px-3 text-xs font-medium text-white transition-colors hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:opacity-60"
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
              <span className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 text-[11px] font-medium text-[#065F46] dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Semua Tersimpan di Drive</span>
              </span>
            )}

            {items.length > 0 && (
              <button
                type="button"
                disabled={isBusySaving}
                onClick={onClearAll}
                className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-[#991B1B] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-rose-300 dark:hover:border-rose-800/80 dark:hover:bg-rose-950/60"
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
              className="rounded-lg p-1.5 text-[#475569] transition-colors hover:bg-slate-200/70 hover:text-[#0F172A] disabled:opacity-40 dark:text-[#94A3B8] dark:hover:bg-slate-800 dark:hover:text-[#F1F5F9]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Live Bulk Drive Upload Progress Bar */}
        {bulkDriveProgress && (
          <div className="border-b border-slate-200/80 bg-[#F8FAFC] px-5 py-2.5 dark:border-[#1E293B] dark:bg-[#070B14]">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0D9488]" strokeWidth={2} />
                <span className="truncate">
                  Mengunggah ke Google Drive ({bulkDriveProgress.current}/{bulkDriveProgress.total}):{' '}
                  {bulkDriveProgress.currentLabel}
                </span>
              </span>
              <span className="shrink-0 font-mono tabular-nums text-[11px] font-semibold text-[#0D9488] dark:text-teal-300">
                {Math.round((bulkDriveProgress.current / bulkDriveProgress.total) * 100)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-[#0D9488] transition-all duration-300"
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
                ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {driveNotice.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              )}
              <span>{driveNotice.message}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {driveNotice.isAuthExpired && onRenewGoogleSession && (
                <button
                  type="button"
                  onClick={onRenewGoogleSession}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-md bg-[#0F4C81] px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-[#0B3A63]"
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
                  className="rounded p-0.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Optional Quick Search when there are multiple items */}
        {items.length > 3 && (
          <div className="border-b border-slate-200/80 bg-white px-5 py-2.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari kode kasus, berkas, kelas prediksi, keyakinan..."
                className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-1.5 pr-8 pl-8 text-xs text-[#0F172A] placeholder:text-slate-400 outline-none transition-colors focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-1.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-[#0F172A] dark:hover:bg-slate-800 dark:hover:text-[#F1F5F9]"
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
            <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-6 py-10 text-center dark:border-slate-700 dark:bg-[#070B14]">
              <History
                className="mx-auto h-7 w-7 text-slate-400 dark:text-slate-500"
                strokeWidth={1.5}
              />
              <h4 className="mt-2 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Belum Ada Hasil Analisis pada Sesi Ini
              </h4>
              <p className="mx-auto mt-1 max-w-sm text-xs text-[#475569] dark:text-[#94A3B8]">
                Unggah satu atau beberapa citra CXR lalu tekan <strong>Jalankan Analisis</strong>.
                Setiap hasil antrian akan otomatis masuk ke daftar ini.
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
              Tidak ada sesi yang cocok dengan kata kunci &quot;{query}&quot;.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 overflow-hidden rounded-lg border border-slate-200/80 bg-white dark:divide-[#1E293B] dark:border-[#1E293B] dark:bg-[#070B14]">
              {filteredItems.map((item, idx) => {
                const isActive = item.id === activeHistoryId;
                const badgeStyle = item.predictedClass
                  ? CLASS_STYLE_MAP[item.predictedClass]
                  : null;
                const isSavedInDrive =
                  item.driveSaveStatus === 'saved' || item.driveSaveStatus === 'already_in_drive';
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
                        ? 'bg-[#0D9488]/8 dark:bg-teal-950/35'
                        : 'hover:bg-[#F8FAFC] dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="w-5 shrink-0 font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-[#0B1120] dark:border-slate-700">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt={item.filename}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <FileImage className="h-4 w-4 text-slate-500" strokeWidth={1.5} />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {item.caseCode || item.filename}
                          </span>
                          {isActive && (
                            <span className="rounded border border-[#0D9488]/30 bg-[#0D9488]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#0D9488] dark:text-teal-300">
                              Aktif
                            </span>
                          )}
                          {item.savedFolderName && isSavedInDrive && (
                            <span
                              className="max-w-[110px] truncate rounded border border-slate-200 bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] text-[#475569] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8]"
                              title={`Folder Drive: ${item.savedFolderName}`}
                            >
                              {item.savedFolderName}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          {item.filename}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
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
                            className={`inline-flex items-center whitespace-nowrap rounded border px-2 py-0.5 text-[10px] font-semibold ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
                          >
                            {item.predictedClass}
                          </span>
                        ) : (
                          <span className="inline-flex whitespace-nowrap rounded border border-slate-300 px-2 py-0.5 text-[10px] font-medium text-[#475569] dark:border-slate-700 dark:text-[#94A3B8]">
                            Berbeda
                          </span>
                        )}
                        {item.confidence !== null && (
                          <div className="mt-0.5 whitespace-nowrap font-mono tabular-nums text-[11px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {formatDecimalId(item.confidence, 2)}%
                          </div>
                        )}
                      </div>

                      {/* Per-Row Save to Google Drive Button / Status */}
                      {isSavedInDrive ? (
                        <span
                          className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-2 text-[11px] font-medium text-[#065F46] dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                          title={
                            item.savedFolderName
                              ? `Tersimpan di Drive Saya / ${item.savedFolderName}`
                              : 'Sudah tersimpan di Google Drive'
                          }
                        >
                          <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>Tersimpan</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canSaveRow || isBusySaving}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSaveOneToDrive(item);
                          }}
                          title="Simpan citra asli & hasil baris ini ke folder Google Drive"
                          className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border border-[#0D9488]/40 bg-[#0D9488]/10 px-2.5 text-[11px] font-medium text-[#0D9488] transition-colors hover:border-[#0D9488] hover:bg-[#0D9488] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-teal-500/40 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:border-teal-400 dark:hover:bg-[#0D9488] dark:hover:text-white"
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

                      <span className="hidden h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-[#0F4C81] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-sky-300 sm:inline-flex">
                        {isActive ? (
                          <>
                            <CheckCircle2 className="h-3 w-3 text-[#0D9488]" strokeWidth={1.75} />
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
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-slate-400 transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#991B1B] disabled:opacity-40 dark:text-slate-500 dark:hover:border-rose-800/80 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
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
        <div className="flex items-center justify-between gap-2 border-t border-slate-200/80 bg-[#F8FAFC] px-5 py-3 dark:border-[#1E293B] dark:bg-[#070B14]">
          <span className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
            Berkas asli tersimpan sementara selama sesi aktif untuk simpan Google Drive &amp; cetak
            PDF.
          </span>
          <button
            type="button"
            disabled={isBusySaving}
            onClick={onClose}
            className="min-h-[34px] shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
