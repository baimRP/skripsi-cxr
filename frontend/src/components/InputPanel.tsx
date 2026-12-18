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
    <aside className="print:hidden lg:sticky lg:top-[80px] lg:self-start">
      <div className="divide-y divide-[#d4d4d4] overflow-hidden rounded-[2px] border border-[#d4d4d4] bg-[#f7f7f7] dark:divide-white/15 dark:border-white/15 dark:bg-[#181a1e]">
        {/* Section /0.1: Unggah Citra CXR */}
        <section className="p-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="caption-mono flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#1e2124] dark:text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
              <span>/0.1 CITRA RONTGEN DADA</span>
            </h2>
            <span className="caption-mono shrink-0 whitespace-nowrap text-[10px] text-[#767676] dark:text-[#aaaaaa]">
              PNG / JPG · MAKS 15 MB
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
            <div className="flex h-36 flex-col items-center justify-center rounded-[4px] border border-[#d4d4d4] bg-white px-3 text-center text-xs text-[#767676] dark:border-white/15 dark:bg-[#1e2124] dark:text-[#aaaaaa]">
              <Loader2 className="h-5 w-5 animate-spin text-[#1e2124] dark:text-white" strokeWidth={1.75} />
              <span className="mt-2 font-medium">Mengunduh citra asli dari Google Drive...</span>
            </div>
          ) : remoteImageError && !previewUrl ? (
            <div className="rounded-[2px] border border-[#ff4136]/60 bg-white p-3.5 text-xs text-[#1e2124] dark:bg-[#1e2124] dark:text-white">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff4136]" strokeWidth={1.75} />
                <div className="space-y-1">
                  <div className="font-semibold">Gagal Memuat Citra Asli</div>
                  <p className="leading-relaxed text-[#767676] dark:text-[#aaaaaa]">
                    {remoteImageError.message}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {remoteImageError.isAuthError && onRenewGoogleSession && (
                  <button
                    type="button"
                    onClick={onRenewGoogleSession}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[4px] bg-[#1e2124] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#1e1f2b] active:bg-[#2c6415] dark:bg-white dark:text-[#1e2124]"
                  >
                    <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Perbarui Sesi Google</span>
                  </button>
                )}
                {onRetryRemoteInspect && (
                  <button
                    type="button"
                    onClick={onRetryRemoteInspect}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[4px] border border-[#aaaaaa] bg-white px-3 py-1 text-[11px] font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
                  >
                    <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Coba Ulang</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenPicker}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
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
              className={`flex cursor-pointer flex-col items-center justify-center rounded-[4px] border border-dashed px-3 py-4 text-center transition-colors ${
                isDragging
                  ? 'border-[#2b5945] bg-[#2b5945]/5 dark:border-white dark:bg-white/10'
                  : 'border-[#aaaaaa] bg-white hover:border-[#1e2124] dark:border-white/25 dark:bg-[#1e2124] dark:hover:border-white/60'
              }`}
            >
              <div className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#d4d4d4] bg-[#f7f7f7] text-[#1e2124] dark:border-white/20 dark:bg-[#25292e] dark:text-white">
                <Upload className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <p className="text-xs font-semibold text-[#1e2124] dark:text-white">
                Seret satu atau banyak citra CXR
              </p>
              <p className="mt-0.5 text-[11px] text-[#767676] dark:text-[#aaaaaa]">
                Pilih banyak berkas sekaligus untuk diproses berurutan (antrian)
              </p>
            </div>
          ) : (
            <div
              className="space-y-2"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              {/* Active Image Preview in Tactical Dark Frame */}
              {previewUrl && (
                <div
                  className={`overflow-hidden rounded-[4px] border bg-[#0d0f11] transition-colors ${
                    isDragging ? 'border-[#2b5945] ring-1 ring-[#2b5945]' : 'border-[#2a2e33]'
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

              {/* Single-file Metadata Pills */}
              {!isMultiQueue && selectedFile && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex max-w-full items-center gap-1 rounded-[4px] border border-[#d4d4d4] bg-white px-2 py-0.5 text-[11px] text-[#1e2124] dark:border-white/15 dark:bg-[#1e2124] dark:text-white"
                    title={selectedFile.name}
                  >
                    <FileImage
                      className="h-3 w-3 shrink-0 text-[#767676] dark:text-[#aaaaaa]"
                      strokeWidth={1.75}
                    />
                    <span className="max-w-[155px] truncate font-medium">{selectedFile.name}</span>
                  </span>

                  {imageDimensions && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#d4d4d4] bg-white px-2 py-0.5 font-mono tabular-nums text-[10px] text-[#767676] dark:border-white/15 dark:bg-[#1e2124] dark:text-[#aaaaaa]">
                      <Maximize className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                      <span>
                        {imageDimensions.width}×{imageDimensions.height} px
                      </span>
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#d4d4d4] bg-white px-2 py-0.5 font-mono tabular-nums text-[10px] text-[#767676] dark:border-white/15 dark:bg-[#1e2124] dark:text-[#aaaaaa]">
                    <HardDrive className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                    <span>{formatBytesId(selectedFile.size)}</span>
                  </span>
                </div>
              )}

              {/* Multi-File Queue Panel */}
              {isMultiQueue && (
                <div className="overflow-hidden rounded-[2px] border border-[#d4d4d4] bg-white dark:border-white/15 dark:bg-[#1e2124]">
                  <div className="flex items-center justify-between border-b border-[#d4d4d4] bg-[#f7f7f7] px-2.5 py-1.5 text-[11px] dark:border-white/15 dark:bg-[#25292e]">
                    <span className="font-semibold text-[#1e2124] dark:text-white">
                      Antrian Unggahan ({uploadQueue.length} Citra)
                    </span>
                    <span className="font-mono tabular-nums text-[10px] text-[#2b5945] dark:text-[#5eb88e]">
                      {uploadQueue.filter((q) => q.status === 'done').length}/{uploadQueue.length}{' '}
                      selesai
                    </span>
                  </div>

                  {batchProgress && (
                    <div className="border-b border-[#d4d4d4] bg-white px-2.5 py-1.5 dark:border-white/15 dark:bg-[#1e2124]">
                      <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
                        <span className="truncate font-medium text-[#1e2124] dark:text-white">
                          Memproses {batchProgress.current}/{batchProgress.total}:{' '}
                          {batchProgress.currentFilename}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-[#2b5945] dark:text-[#5eb88e]">
                          {Math.round((batchProgress.current / batchProgress.total) * 100)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#e5e5e5] dark:bg-white/15">
                        <div
                          className="h-full bg-[#1e2124] transition-all duration-300 dark:bg-white"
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

                  <div className="max-h-36 divide-y divide-[#e5e5e5] overflow-y-auto dark:divide-white/10">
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
                              ? 'bg-[#f7f7f7] font-semibold dark:bg-[#25292e]'
                              : 'hover:bg-[#f7f7f7]/70 dark:hover:bg-white/5'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-1.5">
                            <span className="w-4 shrink-0 font-mono tabular-nums text-[10px] text-[#767676]">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            {item.status === 'processing' ? (
                              <Loader2
                                className="h-3 w-3 shrink-0 animate-spin text-[#1e2124] dark:text-white"
                                strokeWidth={2}
                              />
                            ) : item.status === 'done' ? (
                              <CheckCircle2
                                className="h-3 w-3 shrink-0 text-[#2b5945] dark:text-[#5eb88e]"
                                strokeWidth={2}
                              />
                            ) : item.status === 'error' ? (
                              <AlertCircle
                                className="h-3 w-3 shrink-0 text-[#ff4136]"
                                strokeWidth={2}
                              />
                            ) : (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-[#aaaaaa] dark:bg-white/30" />
                            )}
                            <span className="truncate text-[#1e2124] dark:text-white">
                              {item.file.name}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="font-mono tabular-nums text-[10px] text-[#767676] dark:text-[#aaaaaa]">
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
                                className="inline-flex h-5 w-5 items-center justify-center rounded-[2px] text-[#767676] transition-colors hover:bg-[#ff4136]/10 hover:text-[#ff4136]"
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
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 py-1 text-xs font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/25 dark:bg-[#1e2124] dark:text-white dark:hover:bg-[#25292e] lg:min-h-[34px]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#2b5945] dark:text-[#5eb88e]" strokeWidth={1.75} />
                  <span>Tambah Citra</span>
                </button>
                <button
                  type="button"
                  onClick={onClearFile}
                  disabled={isSubmitting}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 py-1 text-xs font-medium text-[#ff4136] transition-colors hover:border-[#ff4136] hover:bg-[#ff4136]/5 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/25 dark:bg-[#1e2124] dark:text-[#ff5c52] dark:hover:border-[#ff4136] lg:min-h-[34px]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{isMultiQueue ? 'Hapus Semua' : 'Hapus'}</span>
                </button>
              </div>
            </div>
          )}

          {fileError && (
            <div className="mt-2 flex items-start gap-2 rounded-[2px] border border-[#ff4136] bg-white px-2.5 py-2 text-xs text-[#ff4136] dark:bg-[#1e2124] dark:text-[#ff5c52]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>{fileError}</span>
            </div>
          )}
        </section>

        {/* Section /0.2: Mode Analisis & Identitas Kasus */}
        <section className="p-3.5">
          <h2 className="caption-mono mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#1e2124] dark:text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
            <span>/0.2 MODE &amp; IDENTITAS KASUS</span>
          </h2>

          {/* Filter-pill tabs per DESIGN.md: inactive = canvas-soft borderless, active = canvas + 1px border */}
          <div
            role="tablist"
            aria-label="Mode Analisis"
            className="grid grid-cols-2 gap-1 rounded-[3px] border border-[#d4d4d4] bg-[#eeeeee] p-1 dark:border-white/15 dark:bg-[#14171a]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              disabled={isSubmitting}
              onClick={() => onModeChange('single')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] px-2 py-1 text-xs font-medium transition-colors lg:min-h-[32px] ${
                mode === 'single'
                  ? 'border border-[#aaaaaa] bg-white text-[#1e2124] dark:border-white/30 dark:bg-[#25292e] dark:text-white'
                  : 'text-[#767676] hover:text-[#1e2124] dark:text-[#aaaaaa] dark:hover:text-white'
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
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] px-2 py-1 text-xs font-medium transition-colors lg:min-h-[32px] ${
                mode === 'compare'
                  ? 'border border-[#aaaaaa] bg-white text-[#1e2124] dark:border-white/30 dark:bg-[#25292e] dark:text-white'
                  : 'text-[#767676] hover:text-[#1e2124] dark:text-[#aaaaaa] dark:hover:text-white'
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
                    className={`flex cursor-pointer items-center gap-2.5 rounded-[4px] border px-2.5 py-1.5 transition-colors ${
                      checked
                        ? 'border-[#1e2124] bg-white dark:border-white dark:bg-[#25292e]'
                        : 'border-[#d4d4d4] bg-white/70 hover:border-[#aaaaaa] hover:bg-white dark:border-white/15 dark:bg-[#1e2124]/60 dark:hover:border-white/30 dark:hover:bg-[#1e2124]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="model_choice"
                      value={item.key}
                      checked={checked}
                      onChange={() => onModelChange(item.key)}
                      className="h-3.5 w-3.5 shrink-0 accent-[#1e2124] dark:accent-white"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-[#1e2124] dark:text-white">
                            {item.displayName}
                          </span>
                          {item.isDefault && (
                            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[2px] border border-[#aaaaaa]/70 bg-[#f7f7f7] px-1.5 text-[10px] font-medium text-[#1e2124] dark:border-white/20 dark:bg-[#1e2124] dark:text-white">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
                              Default
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-[11px] text-[#767676] dark:text-[#aaaaaa]">
                          {live?.size_mb != null ? `${formatDecimalId(live.size_mb, 2)} MB` : ''}
                        </span>
                      </div>
                      <p className="truncate text-[10px] text-[#767676] dark:text-[#aaaaaa]">
                        {item.paradigm}
                      </p>
                    </div>
                  </label>
                );
              })}
            </fieldset>
          ) : (
            <div className="mt-2.5 rounded-[2px] border border-[#d4d4d4] bg-white px-3 py-2 text-[11px] leading-relaxed text-[#767676] dark:border-white/15 dark:bg-[#1e2124] dark:text-[#aaaaaa]">
              Menjalankan <strong className="text-[#1e2124] dark:text-white">VGG-16</strong>,{' '}
              <strong className="text-[#1e2124] dark:text-white">ResNet-50</strong>, dan{' '}
              <strong className="text-[#1e2124] dark:text-white">MobileNetV2</strong> berurutan untuk
              membandingkan konsensus, latensi, dan Grad-CAM.
            </div>
          )}

          {/* Optional Case Code & Clinical Notes */}
          <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-[#d4d4d4] pt-2.5 dark:border-white/15">
            <div>
              <label
                htmlFor="case-code-input"
                className="mb-1 block text-[11px] font-medium text-[#767676] dark:text-[#aaaaaa]"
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
                className="w-full rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 py-1.5 font-mono text-xs text-[#1e2124] placeholder:text-[#aaaaaa] dark:border-white/25 dark:bg-[#1e2124] dark:text-white dark:placeholder:text-[#767676]"
              />
            </div>
            <div>
              <label
                htmlFor="clinical-notes-input"
                className="mb-1 block text-[11px] font-medium text-[#767676] dark:text-[#aaaaaa]"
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
                className="w-full resize-none rounded-[4px] border border-[#aaaaaa] bg-white px-2.5 py-1.5 text-xs text-[#1e2124] placeholder:text-[#aaaaaa] dark:border-white/25 dark:bg-[#1e2124] dark:text-white dark:placeholder:text-[#767676]"
              />
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={onRunAnalysis}
              disabled={!canSubmit}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-[4px] bg-[#1e2124] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1e1f2b] active:bg-[#2c6415] disabled:cursor-not-allowed disabled:bg-[#aaaaaa] disabled:text-white dark:bg-white dark:text-[#1e2124] dark:hover:bg-[#f7f7f7] dark:active:bg-[#2c6415] dark:active:text-white dark:disabled:bg-white/20 dark:disabled:text-[#767676]"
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
                className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#ff4136] bg-white px-3 text-xs font-medium text-[#ff4136] transition-colors hover:bg-[#ff4136]/5 dark:bg-[#1e2124] dark:text-[#ff5c52]"
              >
                <Square className="h-3 w-3" strokeWidth={2} />
                <span>Hentikan Sisa Antrian</span>
              </button>
            )}
          </div>
        </section>

        {/* Section /0.3: Session History Popup Trigger */}
        <section className="p-3.5">
          <button
            type="button"
            onClick={onOpenSessionHistory}
            className="group flex min-h-[40px] w-full items-center justify-between gap-2 rounded-[4px] border border-[#aaaaaa] bg-white px-3 py-2 text-left text-xs font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-[#1e2124] dark:text-white dark:hover:bg-[#25292e]"
          >
            <span className="inline-flex items-center gap-2">
              <History className="h-4 w-4 shrink-0 text-[#767676] dark:text-[#aaaaaa]" strokeWidth={1.75} />
              <span>Riwayat Sesi Ini</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`rounded-[2px] border px-1.5 py-0.5 font-mono tabular-nums text-[10px] font-semibold ${
                  sessionHistoryCount > 0
                    ? 'border-[#aaaaaa] bg-[#f7f7f7] text-[#1e2124] dark:border-white/25 dark:bg-[#25292e] dark:text-white'
                    : 'border-[#d4d4d4] bg-[#f7f7f7] text-[#767676] dark:border-white/15 dark:bg-[#181a1e] dark:text-[#aaaaaa]'
                }`}
              >
                {sessionHistoryCount}
              </span>
              <ChevronRight
                className="h-3.5 w-3.5 text-[#767676] transition-transform group-hover:translate-x-0.5 dark:text-[#aaaaaa]"
                strokeWidth={1.75}
              />
            </span>
          </button>
        </section>
      </div>
    </aside>
  );
}
