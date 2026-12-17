import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  FileImage,
  GitCompareArrows,
  HardDrive,
  History,
  KeyRound,
  Layers,
  Loader2,
  Maximize,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatBytesId,
  formatDecimalId,
  MODEL_SELECT_ORDER,
  type AnalysisMode,
  type HealthResponse,
  type ModelKey,
  type UploadQueueItem,
} from '../types';

export interface RemoteImageErrorState {
  message: string;
  isAuthError: boolean;
}

export interface BatchQueueProgress {
  current: number;
  total: number;
  currentFilename: string;
}

interface InputPanelProps {
  selectedFile: File | null;
  previewUrl: string | null;
  imageDimensions: { width: number; height: number } | null;
  uploadQueue: UploadQueueItem[];
  activeQueueItemId: string | null;
  batchProgress: BatchQueueProgress | null;
  fileError: string | null;
  remoteImageError: RemoteImageErrorState | null;
  caseCode: string;
  notes: string;
  mode: AnalysisMode;
  selectedModel: ModelKey;
  health: HealthResponse | null;
  backendOffline: boolean;
  isSubmitting: boolean;
  isLoadingRemoteImage: boolean;
  sessionHistoryCount: number;
  onFilesSelect: (files: File[]) => void;
  onSelectQueueItem: (item: UploadQueueItem) => void;
  onRemoveQueueItem: (id: string) => void;
  onClearFile: () => void;
  onCaseCodeChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  onModeChange: (mode: AnalysisMode) => void;
  onModelChange: (model: ModelKey) => void;
  onRunAnalysis: () => void;
  onStopBatch?: () => void;
  onRetryRemoteInspect?: () => void;
  onRenewGoogleSession?: () => void;
  onOpenSessionHistory: () => void;
}

export function InputPanel({
  selectedFile,
  previewUrl,
  imageDimensions,
  uploadQueue,
  activeQueueItemId,
  batchProgress,
  fileError,
  remoteImageError,
  caseCode,
  notes,
  mode,
  selectedModel,
  health,
  backendOffline,
  isSubmitting,
  isLoadingRemoteImage,
  sessionHistoryCount,
  onFilesSelect,
  onSelectQueueItem,
  onRemoveQueueItem,
  onClearFile,
  onCaseCodeChange,
  onNotesChange,
  onModeChange,
  onModelChange,
  onRunAnalysis,
  onStopBatch,
  onRetryRemoteInspect,
  onRenewGoogleSession,
  onOpenSessionHistory,
}: InputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleOpenPicker = () => {
    fileInputRef.current?.click();
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    if (files.length > 0) {
      onFilesSelect(files);
    }
    event.target.value = '';
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const files = event.dataTransfer.files ? Array.from(event.dataTransfer.files) : [];
    if (files.length > 0) {
      onFilesSelect(files);
    }
  };

  const pendingQueueCount = uploadQueue.filter((q) => q.status === 'pending').length;
  const runnableQueueCount = pendingQueueCount > 0 ? pendingQueueCount : uploadQueue.length;
  const isMultiQueue = uploadQueue.length > 1;

  const canSubmit =
    Boolean(selectedFile || previewUrl || uploadQueue.length > 0) &&
    !backendOffline &&
    !isSubmitting &&
    !isLoadingRemoteImage;

  return (
    <aside className="print:hidden lg:sticky lg:top-[68px]">
      <div className="divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:divide-[#1E293B] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
        {/* Section 1: Unggah Citra CXR (Mendukung Multi-File Antrian) */}
        <section className="p-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
              1. Citra Rontgen Dada
            </h2>
            <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">
              PNG / JPG · Maks 15 MB/file
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".png,.jpg,.jpeg,image/png,image/jpeg"
            onChange={handleInputChange}
            className="hidden"
            aria-label="Pilih satu atau beberapa berkas citra rontgen dada"
          />

          {isLoadingRemoteImage ? (
            <div className="flex h-40 flex-col items-center justify-center rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-center text-xs text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
              <Loader2 className="h-5 w-5 animate-spin text-[#0D9488]" strokeWidth={1.75} />
              <span className="mt-2 font-medium">Mengunduh citra asli dari Google Drive...</span>
            </div>
          ) : remoteImageError && !previewUrl ? (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <div className="space-y-1">
                  <div className="font-semibold">Gagal Memuat Citra Asli</div>
                  <p className="leading-relaxed opacity-90">{remoteImageError.message}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {remoteImageError.isAuthError && onRenewGoogleSession && (
                  <button
                    type="button"
                    onClick={onRenewGoogleSession}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#0F4C81] px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#0B3A63]"
                  >
                    <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Perbarui Sesi Google</span>
                  </button>
                )}
                {onRetryRemoteInspect && (
                  <button
                    type="button"
                    onClick={onRetryRemoteInspect}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-current/30 bg-white/80 px-3 py-1 text-[11px] font-medium transition-colors hover:bg-white dark:bg-black/25 dark:hover:bg-black/45"
                  >
                    <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Coba Ulang</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenPicker}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] dark:border-slate-700 dark:bg-[#0F172A] dark:text-[#F1F5F9] dark:hover:border-slate-500 dark:hover:bg-slate-800"
                >
                  <span>Unggah Manual</span>
                </button>
              </div>
            </div>
          ) : !previewUrl && uploadQueue.length === 0 ? (
            <div
              role="button"
              tabIndex={0}
              onClick={handleOpenPicker}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleOpenPicker();
                }
              }}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-3 py-4 text-center transition-all duration-200 ${
                isDragging
                  ? 'border-[#0D9488] bg-[#CCFBF1]/30 dark:border-teal-400 dark:bg-teal-950/30'
                  : 'border-slate-300 bg-[#F8FAFC] hover:border-[#0D9488] hover:bg-slate-100/70 dark:border-slate-700 dark:bg-[#070B14] dark:hover:border-teal-400 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0F4C81] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-teal-400">
                <Upload className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Seret satu atau banyak citra CXR
              </p>
              <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                Pilih banyak berkas sekaligus untuk diproses berurutan (antrian)
              </p>
            </div>
          ) : (
            <div
              className="space-y-2 transition-all duration-300"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              {/* Active Image Preview */}
              {previewUrl && (
                <div
                  className={`overflow-hidden rounded-lg border bg-[#0B1120] transition-colors ${
                    isDragging
                      ? 'border-[#0D9488] ring-2 ring-[#0D9488]/30'
                      : 'border-slate-800'
                  }`}
                >
                  <img
                    src={previewUrl}
                    alt="Pratinjau citra CXR"
                    className={`mx-auto w-full object-contain ${
                      isMultiQueue ? 'h-28 sm:h-32' : 'h-36 sm:h-40 lg:h-36'
                    }`}
                  />
                </div>
              )}

              {/* Single-file Metadata Pills (when not multi-queue) */}
              {!isMultiQueue && selectedFile && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex max-w-full items-center gap-1 rounded-md border border-slate-200/90 bg-[#F8FAFC] px-2 py-0.5 text-[11px] text-[#0F172A] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9]"
                    title={selectedFile.name}
                  >
                    <FileImage
                      className="h-3 w-3 shrink-0 text-[#0D9488] dark:text-teal-400"
                      strokeWidth={1.75}
                    />
                    <span className="max-w-[155px] truncate font-medium">{selectedFile.name}</span>
                  </span>

                  {imageDimensions && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200/90 bg-[#F8FAFC] px-2 py-0.5 font-mono tabular-nums text-[10px] text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
                      <Maximize className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                      <span>
                        {imageDimensions.width}×{imageDimensions.height} px
                      </span>
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200/90 bg-[#F8FAFC] px-2 py-0.5 font-mono tabular-nums text-[10px] text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
                    <HardDrive className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                    <span>{formatBytesId(selectedFile.size)}</span>
                  </span>
                </div>
              )}

              {/* Multi-File Queue Panel */}
              {isMultiQueue && (
                <div className="overflow-hidden rounded-lg border border-slate-200/90 bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#070B14]">
                  <div className="flex items-center justify-between border-b border-slate-200/80 px-2.5 py-1.5 text-[11px] dark:border-[#1E293B]">
                    <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      Antrian Unggahan ({uploadQueue.length} Citra)
                    </span>
                    <span className="font-mono tabular-nums text-[10px] text-[#0D9488] dark:text-teal-300">
                      {uploadQueue.filter((q) => q.status === 'done').length}/{uploadQueue.length}{' '}
                      selesai
                    </span>
                  </div>

                  {batchProgress && (
                    <div className="border-b border-slate-200/80 bg-white px-2.5 py-1.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                      <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
                        <span className="truncate font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                          Memproses {batchProgress.current}/{batchProgress.total}:{' '}
                          {batchProgress.currentFilename}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-[#0D9488] dark:text-teal-300">
                          {Math.round((batchProgress.current / batchProgress.total) * 100)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-[#0D9488] transition-all duration-300"
                          style={{
                            width: `${Math.min(
                              100,
                              (batchProgress.current / batchProgress.total) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="max-h-36 divide-y divide-slate-200/70 overflow-y-auto dark:divide-[#1E293B]">
                    {uploadQueue.map((item, idx) => {
                      const isActive = item.id === activeQueueItemId;
                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => onSelectQueueItem(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectQueueItem(item);
                            }
                          }}
                          title={
                            item.status === 'error' && item.errorMessage
                              ? item.errorMessage
                              : item.file.name
                          }
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] transition-colors ${
                            isActive
                              ? 'bg-white dark:bg-[#0F172A]'
                              : 'hover:bg-white/80 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-1.5">
                            <span className="w-4 shrink-0 font-mono tabular-nums text-[10px] text-slate-400">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            {item.status === 'processing' ? (
                              <Loader2
                                className="h-3 w-3 shrink-0 animate-spin text-[#0D9488]"
                                strokeWidth={2}
                              />
                            ) : item.status === 'done' ? (
                              <CheckCircle2
                                className="h-3 w-3 shrink-0 text-[#059669] dark:text-emerald-400"
                                strokeWidth={2}
                              />
                            ) : item.status === 'error' ? (
                              <AlertCircle
                                className="h-3 w-3 shrink-0 text-[#DC2626] dark:text-rose-400"
                                strokeWidth={2}
                              />
                            ) : (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-slate-300 dark:bg-slate-600" />
                            )}
                            <span className="truncate font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                              {item.file.name}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="font-mono tabular-nums text-[10px] text-[#475569] dark:text-[#94A3B8]">
                              {formatBytesId(item.file.size)}
                            </span>
                            {!isSubmitting && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveQueueItem(item.id);
                                }}
                                aria-label={`Hapus ${item.file.name} dari antrian`}
                                className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 transition-colors hover:bg-rose-100 hover:text-[#991B1B] dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                              >
                                <X className="h-3 w-3" strokeWidth={1.75} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleOpenPicker}
                  disabled={isSubmitting}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:hover:bg-slate-800/80 lg:min-h-[32px]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#0D9488] dark:text-teal-400" strokeWidth={1.75} />
                  <span>Tambah Citra</span>
                </button>
                <button
                  type="button"
                  onClick={onClearFile}
                  disabled={isSubmitting}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#991B1B] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#070B14] dark:text-rose-300 dark:hover:border-rose-800/70 dark:hover:bg-rose-950/50 lg:min-h-[32px]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{isMultiQueue ? 'Hapus Semua' : 'Hapus'}</span>
                </button>
              </div>
            </div>
          )}

          {fileError && (
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-2 text-xs text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>{fileError}</span>
            </div>
          )}
        </section>

        {/* Section 2: Metadata Kasus (Opsional) + Mode & Arsitektur */}
        <section className="p-3.5">
          <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
            2. Mode &amp; Identitas Kasus
          </h2>

          <div
            role="tablist"
            aria-label="Mode Analisis"
            className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200/80 bg-[#EEF2F7] p-1 dark:border-[#1E293B] dark:bg-[#070B14]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              disabled={isSubmitting}
              onClick={() => onModeChange('single')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-all duration-200 lg:min-h-[32px] ${
                mode === 'single'
                  ? 'bg-[#0D9488] text-white'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Model Tunggal</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'compare'}
              disabled={isSubmitting}
              onClick={() => onModeChange('compare')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-all duration-200 lg:min-h-[32px] ${
                mode === 'compare'
                  ? 'bg-[#0D9488] text-white'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <GitCompareArrows className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>Bandingkan 3 Model</span>
            </button>
          </div>

          {mode === 'single' ? (
            <fieldset className="mt-2.5 space-y-1.5" disabled={isSubmitting}>
              <legend className="sr-only">Pilih Arsitektur CNN</legend>
              {MODEL_SELECT_ORDER.map((item) => {
                const checked = selectedModel === item.key;
                const live = health?.models?.[item.key];
                return (
                  <label
                    key={item.key}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-1.5 transition-all duration-200 ${
                      checked
                        ? 'border-[#0D9488] bg-[#F8FAFC] dark:border-teal-400 dark:bg-[#070B14]'
                        : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#070B14]/60 dark:hover:border-slate-600 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <input
                      type="radio"
                      name="model_choice"
                      value={item.key}
                      checked={checked}
                      onChange={() => onModelChange(item.key)}
                      className="h-3.5 w-3.5 shrink-0 accent-[#0D9488]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {item.displayName}
                          </span>
                          {item.isDefault && (
                            <span className="shrink-0 whitespace-nowrap rounded border border-[#0D9488]/30 bg-[#0D9488]/10 px-1.5 text-[10px] font-medium text-[#0D9488] dark:text-teal-300">
                              Default
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          {live?.size_mb != null ? `${formatDecimalId(live.size_mb, 2)} MB` : ''}
                        </span>
                      </div>
                      <p className="truncate text-[10px] text-[#475569] dark:text-[#94A3B8]">
                        {item.paradigm}
                      </p>
                    </div>
                  </label>
                );
              })}
            </fieldset>
          ) : (
            <div className="mt-2.5 rounded-lg border border-slate-200/80 bg-[#F8FAFC] px-3 py-2 text-[11px] leading-relaxed text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
              Menjalankan <strong className="text-[#0F172A] dark:text-[#F1F5F9]">VGG-16</strong>,{' '}
              <strong className="text-[#0F172A] dark:text-[#F1F5F9]">ResNet-50</strong>, dan{' '}
              <strong className="text-[#0F172A] dark:text-[#F1F5F9]">MobileNetV2</strong> berurutan
              untuk membandingkan konsensus, latensi, dan Grad-CAM.
            </div>
          )}

          {/* Optional Case Code & Clinical Notes */}
          <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-slate-200/70 pt-2.5 dark:border-[#1E293B]">
            <div>
              <label
                htmlFor="case-code-input"
                className="mb-1 block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]"
              >
                {isMultiQueue ? 'Awalan Kode Kasus' : 'Kode Kasus'}{' '}
                <span className="font-normal opacity-75">
                  {isMultiQueue ? '(otomatis -01, -02, ...)' : '(opsional)'}
                </span>
              </label>
              <input
                id="case-code-input"
                type="text"
                value={caseCode}
                disabled={isSubmitting}
                onChange={(e) => onCaseCodeChange(e.target.value)}
                placeholder="CXR-20261216-001"
                className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-xs text-[#0F172A] placeholder:text-slate-400 outline-none transition-colors focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
              />
            </div>
            <div>
              <label
                htmlFor="clinical-notes-input"
                className="mb-1 block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]"
              >
                Catatan Klinis <span className="font-normal opacity-75">(opsional)</span>
              </label>
              <textarea
                id="clinical-notes-input"
                rows={2}
                value={notes}
                disabled={isSubmitting}
                onChange={(e) => onNotesChange(e.target.value)}
                placeholder="Keluhan singkat atau catatan observasi..."
                className="w-full resize-none rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-slate-400 outline-none transition-colors focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
              />
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={onRunAnalysis}
              disabled={!canSubmit}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#0F4C81] px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:bg-[#0B3A63] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-400 dark:disabled:bg-slate-700 dark:disabled:text-slate-400"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                  <span>
                    {batchProgress
                      ? `Memproses Antrian (${batchProgress.current}/${batchProgress.total})...`
                      : mode === 'compare'
                        ? 'Memproses 3 Model & Grad-CAM...'
                        : 'Menjalankan Inferensi & Grad-CAM...'}
                  </span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" strokeWidth={1.75} />
                  <span>
                    {runnableQueueCount > 1
                      ? `Jalankan Analisis (${runnableQueueCount} Citra)`
                      : 'Jalankan Analisis'}
                  </span>
                </>
              )}
            </button>

            {isSubmitting && batchProgress && onStopBatch && (
              <button
                type="button"
                onClick={onStopBatch}
                className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-medium text-[#991B1B] transition-colors hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:border-rose-700 dark:hover:bg-rose-900/60"
              >
                <Square className="h-3 w-3" strokeWidth={2} />
                <span>Hentikan Sisa Antrian</span>
              </button>
            )}
          </div>
        </section>

        {/* Section 3: Compact Button for Session History Popup */}
        <section className="p-3.5">
          <button
            type="button"
            onClick={onOpenSessionHistory}
            className="group flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition-colors hover:border-[#0D9488] hover:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:hover:border-teal-400 dark:hover:bg-slate-800/80"
          >
            <span className="inline-flex items-center gap-2">
              <History
                className="h-4 w-4 shrink-0 text-[#0D9488] dark:text-teal-400"
                strokeWidth={1.75}
              />
              <span>Riwayat Sesi Ini</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`rounded px-1.5 py-0.5 font-mono tabular-nums text-[10px] font-semibold ${
                  sessionHistoryCount > 0
                    ? 'bg-[#0D9488]/12 text-[#0D9488] dark:bg-teal-950/80 dark:text-teal-300'
                    : 'bg-slate-200/80 text-[#475569] dark:bg-slate-800 dark:text-[#94A3B8]'
                }`}
              >
                {sessionHistoryCount}
              </span>
              <ChevronRight
                className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0D9488] dark:group-hover:text-teal-300"
                strokeWidth={1.75}
              />
            </span>
          </button>
        </section>
      </div>
    </aside>
  );
}
