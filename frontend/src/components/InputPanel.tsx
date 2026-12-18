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
      <div className="divide-y divide-[#dfd6c3] overflow-hidden rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] dark:divide-[#c8a86b]/20 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
        {/* Section /0.1: Unggah Citra CXR */}
        <section className="p-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="caption-mono flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#16242d] dark:text-[#edf3f5]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
              <span>/0.1 CITRA RONTGEN DADA</span>
            </h2>
            <span className="caption-mono shrink-0 whitespace-nowrap text-[10px] text-[#596870] dark:text-[#8fa3ad]">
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
            <div className="flex h-36 flex-col items-center justify-center rounded-[4px] border border-[#dfd6c3] bg-[#fbf9f4] px-3 text-center text-xs text-[#596870] dark:border-[#c8a86b]/20 dark:bg-[#101a21] dark:text-[#8fa3ad]">
              <Loader2 className="h-5 w-5 animate-spin text-[#16242d] dark:text-[#edf3f5]" strokeWidth={1.75} />
              <span className="mt-2 font-medium">Mengunduh citra asli dari Google Drive...</span>
            </div>
          ) : remoteImageError && !previewUrl ? (
            <div className="rounded-[2px] border border-[#ff4136]/60 bg-[#fbf9f4] p-3.5 text-xs text-[#16242d] dark:bg-[#101a21] dark:text-[#edf3f5]">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff4136]" strokeWidth={1.75} />
                <div className="space-y-1">
                  <div className="font-semibold">Gagal Memuat Citra Asli</div>
                  <p className="leading-relaxed text-[#596870] dark:text-[#8fa3ad]">
                    {remoteImageError.message}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {remoteImageError.isAuthError && onRenewGoogleSession && (
                  <button
                    type="button"
                    onClick={onRenewGoogleSession}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[4px] bg-[#162731] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25]"
                  >
                    <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Perbarui Sesi Google</span>
                  </button>
                )}
                {onRetryRemoteInspect && (
                  <button
                    type="button"
                    onClick={onRetryRemoteInspect}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-3 py-1 text-[11px] font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10"
                  >
                    <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Coba Ulang</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenPicker}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-2.5 py-1 text-[11px] font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10"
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
                  ? 'border-[#2b5945] bg-[#2b5945]/5 dark:border-[#e9dfc8] dark:bg-white/10'
                  : 'border-[#c5b694] bg-[#fbf9f4] hover:border-[#162731] dark:border-[#c8a86b]/40 dark:bg-[#101a21] dark:hover:border-white/60'
              }`}
            >
              <div className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#dfd6c3] bg-[#f3eee2] text-[#16242d] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5]">
                <Upload className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <p className="text-xs font-semibold text-[#16242d] dark:text-[#edf3f5]">
                Seret satu atau banyak citra CXR
              </p>
              <p className="mt-0.5 text-[11px] text-[#596870] dark:text-[#8fa3ad]">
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
              {/* Active Image Preview as Stacked Clinical Card Deck */}
              {previewUrl && (
                <div className="relative pt-2 pb-1">
                  {/* Layered back cards behind top card to convey tactile deck stack */}
                  {uploadQueue.length >= 3 && (
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-3 top-0 bottom-2.5 rounded-[4px] border border-white/15 bg-[#0d171f] ${
                        isSubmitting
                          ? 'cxr-input-stack-shuffling-a'
                          : '-rotate-[2.8deg] -translate-x-1'
                      }`}
                    />
                  )}
                  {uploadQueue.length >= 2 && (
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-1.5 top-1 bottom-1.5 rounded-[4px] border border-white/20 bg-[#181a1e] ${
                        isSubmitting
                          ? 'cxr-input-stack-shuffling-b'
                          : 'rotate-[2.2deg] translate-x-1'
                      }`}
                    />
                  )}

                  <div
                    className={`relative z-10 overflow-hidden rounded-[4px] border bg-[#080f14] transition-colors ${
                      isDragging ? 'border-[#2b5945] ring-1 ring-[#2b5945]' : 'border-[#c8a86b]/45'
                    }`}
                  >
                    {/* Deck counter micro-badge */}
                    <div className="pointer-events-none absolute top-2 left-2 z-10 flex items-center gap-1.5 rounded-[2px] border border-white/20 bg-[#0d171f]/90 px-2 py-0.5 caption-mono text-[9px] uppercase text-white">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isSubmitting ? 'animate-pulse bg-[#5bf4e6]' : 'bg-[#5bf4e6]'
                        }`}
                      />
                      <span>
                        {isMultiQueue
                          ? `DEK · ${String(
                              Math.max(
                                1,
                                uploadQueue.findIndex((q) => q.id === activeQueueItemId) + 1
                              )
                            ).padStart(2, '0')}/${String(uploadQueue.length).padStart(2, '0')}`
                          : 'DEK · 1 KARTU'}
                      </span>
                    </div>

                    <img
                      src={previewUrl}
                      alt="Pratinjau citra CXR"
                      className={`mx-auto w-full object-contain ${
                        isMultiQueue ? 'h-28 sm:h-32' : 'h-36 sm:h-40 lg:h-36'
                      }`}
                    />
                  </div>
                </div>
              )}

              {/* Single-file Metadata Pills */}
              {!isMultiQueue && selectedFile && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex max-w-full items-center gap-1 rounded-[4px] border border-[#dfd6c3] bg-[#fbf9f4] px-2 py-0.5 text-[11px] text-[#16242d] dark:border-[#c8a86b]/20 dark:bg-[#101a21] dark:text-[#edf3f5]"
                    title={selectedFile.name}
                  >
                    <FileImage
                      className="h-3 w-3 shrink-0 text-[#596870] dark:text-[#8fa3ad]"
                      strokeWidth={1.75}
                    />
                    <span className="max-w-[155px] truncate font-medium">{selectedFile.name}</span>
                  </span>

                  {imageDimensions && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#dfd6c3] bg-[#fbf9f4] px-2 py-0.5 font-mono tabular-nums text-[10px] text-[#596870] dark:border-[#c8a86b]/20 dark:bg-[#101a21] dark:text-[#8fa3ad]">
                      <Maximize className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                      <span>
                        {imageDimensions.width}×{imageDimensions.height} px
                      </span>
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[4px] border border-[#dfd6c3] bg-[#fbf9f4] px-2 py-0.5 font-mono tabular-nums text-[10px] text-[#596870] dark:border-[#c8a86b]/20 dark:bg-[#101a21] dark:text-[#8fa3ad]">
                    <HardDrive className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                    <span>{formatBytesId(selectedFile.size)}</span>
                  </span>
                </div>
              )}

              {/* Multi-File Queue Panel */}
              {isMultiQueue && (
                <div className="overflow-hidden rounded-[2px] border border-[#dfd6c3] bg-[#fbf9f4] dark:border-[#c8a86b]/20 dark:bg-[#101a21]">
                  <div className="flex items-center justify-between border-b border-[#dfd6c3] bg-[#f3eee2] px-2.5 py-1.5 text-[11px] dark:border-[#c8a86b]/20 dark:bg-[#15232d]">
                    <span className="font-semibold text-[#16242d] dark:text-[#edf3f5]">
                      Antrian Unggahan ({uploadQueue.length} Citra)
                    </span>
                    <span className="font-mono tabular-nums text-[10px] text-[#2b5945] dark:text-[#5bf4e6]">
                      {uploadQueue.filter((q) => q.status === 'done').length}/{uploadQueue.length}{' '}
                      selesai
                    </span>
                  </div>

                  {batchProgress && (
                    <div className="border-b border-[#dfd6c3] bg-[#fbf9f4] px-2.5 py-1.5 dark:border-[#c8a86b]/20 dark:bg-[#101a21]">
                      <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
                        <span className="truncate font-medium text-[#16242d] dark:text-[#edf3f5]">
                          Memproses {batchProgress.current}/{batchProgress.total}:{' '}
                          {batchProgress.currentFilename}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-[#2b5945] dark:text-[#5bf4e6]">
                          {Math.round((batchProgress.current / batchProgress.total) * 100)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#e4dccb] dark:bg-white/15">
                        <div
                          className="h-full bg-[#162731] transition-all duration-300 dark:bg-white"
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

                  <div className="max-h-36 divide-y divide-[#e8e0cf] overflow-y-auto dark:divide-[#c8a86b]/15">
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
                              ? 'bg-[#f3eee2] font-semibold dark:bg-[#15232d]'
                              : 'hover:bg-[#f3eee2]/70 dark:hover:bg-white/5'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-1.5">
                            <span className="w-4 shrink-0 font-mono tabular-nums text-[10px] text-[#596870]">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            {item.status === 'processing' ? (
                              <Loader2
                                className="h-3 w-3 shrink-0 animate-spin text-[#16242d] dark:text-[#edf3f5]"
                                strokeWidth={2}
                              />
                            ) : item.status === 'done' ? (
                              <CheckCircle2
                                className="h-3 w-3 shrink-0 text-[#2b5945] dark:text-[#5bf4e6]"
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
                            <span className="truncate text-[#16242d] dark:text-[#edf3f5]">
                              {item.file.name}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="font-mono tabular-nums text-[10px] text-[#596870] dark:text-[#8fa3ad]">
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
                                className="inline-flex h-5 w-5 items-center justify-center rounded-[2px] text-[#596870] transition-colors hover:bg-[#ff4136]/10 hover:text-[#ff4136]"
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
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-2.5 py-1 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#c8a86b]/40 dark:bg-[#101a21] dark:text-[#edf3f5] dark:hover:bg-[#15232d] lg:min-h-[34px]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#2b5945] dark:text-[#5bf4e6]" strokeWidth={1.75} />
                  <span>Tambah Citra</span>
                </button>
                <button
                  type="button"
                  onClick={onClearFile}
                  disabled={isSubmitting}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-2.5 py-1 text-xs font-medium text-[#ff4136] transition-colors hover:border-[#ff4136] hover:bg-[#ff4136]/5 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#c8a86b]/40 dark:bg-[#101a21] dark:text-[#ff5c52] dark:hover:border-[#ff4136] lg:min-h-[34px]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{isMultiQueue ? 'Hapus Semua' : 'Hapus'}</span>
                </button>
              </div>
            </div>
          )}

          {fileError && (
            <div className="mt-2 flex items-start gap-2 rounded-[2px] border border-[#ff4136] bg-[#fbf9f4] px-2.5 py-2 text-xs text-[#ff4136] dark:bg-[#101a21] dark:text-[#ff5c52]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>{fileError}</span>
            </div>
          )}
        </section>

        {/* Section /0.2: Mode Analisis & Identitas Kasus */}
        <section className="p-3.5">
          <h2 className="caption-mono mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase text-[#16242d] dark:text-[#edf3f5]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
            <span>/0.2 MODE &amp; IDENTITAS KASUS</span>
          </h2>

          {/* Filter-pill tabs per DESIGN.md: inactive = canvas-soft borderless, active = canvas + 1px border */}
          <div
            role="tablist"
            aria-label="Mode Analisis"
            className="grid grid-cols-2 gap-1 rounded-[3px] border border-[#dfd6c3] bg-[#eae3d3] p-1 dark:border-[#c8a86b]/20 dark:bg-[#0d171f]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              disabled={isSubmitting}
              onClick={() => onModeChange('single')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] px-2 py-1 text-xs font-medium transition-colors lg:min-h-[32px] ${
                mode === 'single'
                  ? 'border border-[#c5b694] bg-[#fbf9f4] text-[#16242d] dark:border-[#c8a86b]/45 dark:bg-[#15232d] dark:text-[#edf3f5]'
                  : 'text-[#596870] hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:text-white'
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
                  ? 'border border-[#c5b694] bg-[#fbf9f4] text-[#16242d] dark:border-[#c8a86b]/45 dark:bg-[#15232d] dark:text-[#edf3f5]'
                  : 'text-[#596870] hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:text-white'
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
                        ? 'border-[#162731] bg-[#fbf9f4] dark:border-[#e9dfc8] dark:bg-[#15232d]'
                        : 'border-[#dfd6c3] bg-white/70 hover:border-[#c5b694] hover:bg-white dark:border-[#c8a86b]/20 dark:bg-[#101a21]/60 dark:hover:border-white/30 dark:hover:bg-[#101a21]'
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
                          <span className="truncate text-xs font-semibold text-[#16242d] dark:text-[#edf3f5]">
                            {item.displayName}
                          </span>
                          {item.isDefault && (
                            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[2px] border border-[#c5b694]/70 bg-[#f3eee2] px-1.5 text-[10px] font-medium text-[#16242d] dark:border-[#c8a86b]/30 dark:bg-[#101a21] dark:text-[#edf3f5]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
                              Default
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                          {live?.size_mb != null ? `${formatDecimalId(live.size_mb, 2)} MB` : ''}
                        </span>
                      </div>
                      <p className="truncate text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                        {item.paradigm}
                      </p>
                    </div>
                  </label>
                );
              })}
            </fieldset>
          ) : (
            <div className="mt-2.5 rounded-[2px] border border-[#dfd6c3] bg-[#fbf9f4] px-3 py-2 text-[11px] leading-relaxed text-[#596870] dark:border-[#c8a86b]/20 dark:bg-[#101a21] dark:text-[#8fa3ad]">
              Menjalankan <strong className="text-[#16242d] dark:text-[#edf3f5]">VGG-16</strong>,{' '}
              <strong className="text-[#16242d] dark:text-[#edf3f5]">ResNet-50</strong>, dan{' '}
              <strong className="text-[#16242d] dark:text-[#edf3f5]">MobileNetV2</strong> berurutan untuk
              membandingkan konsensus, latensi, dan Grad-CAM.
            </div>
          )}

          {/* Optional Case Code & Clinical Notes */}
          <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-[#dfd6c3] pt-2.5 dark:border-[#c8a86b]/20">
            <div>
              <label
                htmlFor="case-code-input"
                className="mb-1 block text-[11px] font-medium text-[#596870] dark:text-[#8fa3ad]"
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
                className="w-full rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-2.5 py-1.5 font-mono text-xs text-[#16242d] placeholder:text-[#aaaaaa] dark:border-[#c8a86b]/40 dark:bg-[#101a21] dark:text-[#edf3f5] dark:placeholder:text-[#596870]"
              />
            </div>
            <div>
              <label
                htmlFor="clinical-notes-input"
                className="mb-1 block text-[11px] font-medium text-[#596870] dark:text-[#8fa3ad]"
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
                className="w-full resize-none rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-2.5 py-1.5 text-xs text-[#16242d] placeholder:text-[#aaaaaa] dark:border-[#c8a86b]/40 dark:bg-[#101a21] dark:text-[#edf3f5] dark:placeholder:text-[#596870]"
              />
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={onRunAnalysis}
              disabled={!canSubmit}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-[4px] bg-[#162731] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] disabled:cursor-not-allowed disabled:bg-[#aaaaaa] disabled:text-white dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white dark:active:bg-[#2c6415] dark:active:text-white dark:disabled:bg-white/20 dark:disabled:text-[#596870]"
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
                className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#ff4136] bg-[#fbf9f4] px-3 text-xs font-medium text-[#ff4136] transition-colors hover:bg-[#ff4136]/5 dark:bg-[#101a21] dark:text-[#ff5c52]"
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
            className="group flex min-h-[40px] w-full items-center justify-between gap-2 rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-3 py-2 text-left text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-[#101a21] dark:text-[#edf3f5] dark:hover:bg-[#15232d]"
          >
            <span className="inline-flex items-center gap-2">
              <History className="h-4 w-4 shrink-0 text-[#596870] dark:text-[#8fa3ad]" strokeWidth={1.75} />
              <span>Riwayat Sesi Ini</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`rounded-[2px] border px-1.5 py-0.5 font-mono tabular-nums text-[10px] font-semibold ${
                  sessionHistoryCount > 0
                    ? 'border-[#c5b694] bg-[#f3eee2] text-[#16242d] dark:border-[#c8a86b]/40 dark:bg-[#15232d] dark:text-[#edf3f5]'
                    : 'border-[#dfd6c3] bg-[#f3eee2] text-[#596870] dark:border-[#c8a86b]/20 dark:bg-[#0c141a] dark:text-[#8fa3ad]'
                }`}
              >
                {sessionHistoryCount}
              </span>
              <ChevronRight
                className="h-3.5 w-3.5 text-[#596870] transition-transform group-hover:translate-x-0.5 dark:text-[#8fa3ad]"
                strokeWidth={1.75}
              />
            </span>
          </button>
        </section>
      </div>
    </aside>
  );
}
