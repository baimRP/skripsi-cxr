import { useEffect, useState } from 'react';
import { AlertCircle, CloudUpload, Folder, FolderPlus, Loader2, X } from 'lucide-react';

interface SaveToDriveModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  existingFolders: string[];
  isLoadingFolders?: boolean;
  isSubmitting: boolean;
  errorMessage?: string | null;
  initialFolderName?: string;
  showFilenameInput?: boolean;
  initialFilename?: string;
  filenameExtension?: string;
  confirmLabel?: string;
  onConfirm: (folderName: string, filename?: string) => void;
  onClose: () => void;
}

const INVALID_CHARS_RE = /[/\\]/;
const INVALID_FILENAME_CHARS_RE = /[<>:"/\\|?*]/;

export function SaveToDriveModal({
  open,
  title = 'Pilih Folder Google Drive',
  subtitle,
  existingFolders,
  isLoadingFolders = false,
  isSubmitting,
  errorMessage,
  initialFolderName = '',
  showFilenameInput = false,
  initialFilename = '',
  filenameExtension = '.pdf',
  confirmLabel = 'Buat/Pilih & Simpan ke Drive',
  onConfirm,
  onClose,
}: SaveToDriveModalProps) {
  const [folderInput, setFolderInput] = useState(initialFolderName);
  const [filenameInput, setFilenameInput] = useState(initialFilename);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFolderInput(initialFolderName);
      setFilenameInput(initialFilename);
      setValidationError(null);
    }
  }, [open, initialFolderName, initialFilename]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const cleanedPreview = folderInput.trim().replace(/\s+/g, ' ');
  const cleanedFilenamePreview = filenameInput
    .trim()
    .replace(new RegExp(`\\${filenameExtension}$`, 'i'), '')
    .replace(/\s+/g, ' ');

  const validateAndSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (isSubmitting) return;

    if (showFilenameInput) {
      if (!cleanedFilenamePreview) {
        setValidationError('Nama berkas PDF wajib diisi sebelum menyimpan ke Google Drive.');
        return;
      }
      if (INVALID_FILENAME_CHARS_RE.test(cleanedFilenamePreview)) {
        setValidationError(
          'Nama berkas tidak boleh mengandung karakter / \\ : * ? " < > |.'
        );
        return;
      }
    }

    const cleaned = folderInput.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      setValidationError('Nama folder wajib diisi sebelum menyimpan ke Google Drive.');
      return;
    }
    if (INVALID_CHARS_RE.test(cleaned)) {
      setValidationError('Nama folder tidak boleh mengandung karakter "/" atau "\\".');
      return;
    }

    setValidationError(null);
    onConfirm(cleaned, showFilenameInput ? cleanedFilenamePreview : undefined);
  };

  const handleSelectChip = (name: string) => {
    setFolderInput(name);
    setValidationError(null);
  };

  const isExistingMatch = existingFolders.some(
    (f) => f.trim().toLowerCase() === cleanedPreview.toLowerCase()
  );

  return (
    <div
      className="print:hidden fixed inset-0 z-[60] flex items-center justify-center bg-[#162731]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-drive-modal-title"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-[2px] border border-[#c5b694] bg-[#fbf9f4] dark:border-[#c8a86b]/30 dark:bg-[#101a21]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#c5b694] px-5 py-3.5 dark:border-[#c8a86b]/20">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FolderPlus
                className="h-4 w-4 shrink-0 text-[#2b5945] dark:text-[#5bf4e6]"
                strokeWidth={1.75}
              />
              <h3
                id="save-drive-modal-title"
                className="truncate text-sm font-semibold text-[#16242d] dark:text-[#edf3f5]"
              >
                {title}
              </h3>
            </div>
            {subtitle && (
              <p className="mt-0.5 truncate caption-mono text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-[4px] p-1 text-[#596870] transition-colors hover:bg-[#f3eee2] hover:text-[#16242d] disabled:opacity-40 dark:text-[#8fa3ad] dark:hover:bg-[#15232d] dark:hover:text-white"
            aria-label="Tutup modal pilihan folder"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={validateAndSubmit}>
          <div className="space-y-3.5 p-5 text-xs">
            {showFilenameInput && (
              <div>
                <label
                  htmlFor="drive-pdf-filename-input"
                  className="mb-1.5 block font-medium text-[#16242d] dark:text-[#edf3f5]"
                >
                  Nama Berkas PDF
                </label>
                <div className="flex items-stretch">
                  <input
                    id="drive-pdf-filename-input"
                    type="text"
                    autoFocus
                    disabled={isSubmitting}
                    value={filenameInput}
                    onChange={(e) => {
                      setFilenameInput(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    placeholder="Contoh: Laporan-CXR-Pasien-01"
                    className="w-full rounded-l-[4px] border border-r-0 border-[#c5b694] bg-[#f3eee2] px-3 py-2 font-mono text-xs text-[#16242d] placeholder:text-[#596870] outline-none transition-colors focus:border-[#162731] focus:bg-[#fbf9f4] dark:border-[#c8a86b]/30 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:placeholder:text-[#8fa3ad] dark:focus:border-[#5bf4e6] dark:focus:bg-[#15232d]"
                  />
                  <span className="inline-flex items-center rounded-r-[4px] border border-[#c5b694] bg-[#eae3d3] px-2.5 font-mono text-xs font-medium text-[#596870] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#e9dfc8]">
                    {filenameExtension}
                  </span>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="drive-folder-name-input"
                className="mb-1.5 block font-medium text-[#16242d] dark:text-[#edf3f5]"
              >
                Nama Folder Google Drive
              </label>
              <input
                id="drive-folder-name-input"
                type="text"
                autoFocus={!showFilenameInput}
                disabled={isSubmitting}
                value={folderInput}
                onChange={(e) => {
                  setFolderInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Contoh: Poli Paru, Uji Skripsi, Batch 1"
                className="w-full rounded-[4px] border border-[#c5b694] bg-[#f3eee2] px-3 py-2 text-xs text-[#16242d] placeholder:text-[#596870] outline-none transition-colors focus:border-[#162731] focus:bg-[#fbf9f4] dark:border-[#c8a86b]/30 dark:bg-[#0c141a] dark:text-[#edf3f5] dark:placeholder:text-[#8fa3ad] dark:focus:border-[#5bf4e6] dark:focus:bg-[#15232d]"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2 caption-mono text-[10px] text-[#596870] dark:text-[#8fa3ad]">
                <span className="truncate">
                  Lokasi: Drive Saya /{' '}
                  <strong className="text-[#16242d] dark:text-[#edf3f5]">
                    {cleanedPreview || '...'}
                  </strong>
                  {showFilenameInput && (
                    <>
                      {' / '}
                      <strong className="text-[#16242d] dark:text-[#e9dfc8]">
                        {cleanedFilenamePreview
                          ? `${cleanedFilenamePreview}${filenameExtension}`
                          : `...${filenameExtension}`}
                      </strong>
                    </>
                  )}
                </span>
                {cleanedPreview && (
                  <span className="shrink-0 whitespace-nowrap text-[#2b5945] dark:text-[#5bf4e6]">
                    {isExistingMatch ? 'Folder sudah ada' : 'Folder baru'}
                  </span>
                )}
              </div>
            </div>

            {/* Existing Subfolder Quick-Select Chips */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[#596870] dark:text-[#8fa3ad]">
                <span>Pilih Cepat Folder Tersedia</span>
                {isLoadingFolders && (
                  <span className="inline-flex items-center gap-1 text-[10px]">
                    <Loader2 className="h-3 w-3 animate-spin text-[#2b5945] dark:text-[#5bf4e6]" />
                    <span>Memuat...</span>
                  </span>
                )}
              </div>

              {existingFolders.length > 0 ? (
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-[2px] border border-[#c5b694] bg-[#f3eee2] p-2 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
                  {existingFolders.map((name) => {
                    const selected =
                      cleanedPreview.toLowerCase() === name.trim().toLowerCase();
                    return (
                      <button
                        key={name}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleSelectChip(name)}
                        className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          selected
                            ? 'border-[#162731] bg-[#162731] text-white dark:border-[#e9dfc8] dark:bg-[#e9dfc8] dark:text-[#101d25]'
                            : 'border-[#c5b694] bg-[#fbf9f4] text-[#16242d] hover:border-[#162731] hover:bg-[#f3eee2] dark:border-[#c8a86b]/30 dark:bg-[#15232d] dark:text-[#edf3f5] dark:hover:border-[#5bf4e6]/70 dark:hover:bg-[#1a2c38]'
                        }`}
                      >
                        <Folder className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                        <span>{name}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                !isLoadingFolders && (
                  <p className="rounded-[2px] border border-dashed border-[#c5b694] bg-[#f3eee2] px-3 py-2 text-[11px] text-[#596870] dark:border-[#c8a86b]/30 dark:bg-[#0c141a] dark:text-[#8fa3ad]">
                    Belum ada folder tersimpan. Ketik nama folder baru di atas untuk membuatnya
                    langsung di <span className="font-mono">Drive Saya</span>.
                  </p>
                )
              )}
            </div>

            {(validationError || errorMessage) && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[2px] border border-[#ff4136] bg-[#f3eee2] px-3 py-2 text-xs text-[#ff4136] dark:border-[#ff4136] dark:bg-[#15232d] dark:text-[#ff6b63]"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>{validationError || errorMessage}</span>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-[#c5b694] bg-[#f3eee2] px-5 py-3 dark:border-[#c8a86b]/20 dark:bg-[#0c141a]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[36px] rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-3.5 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] disabled:opacity-50 dark:border-[#c8a86b]/30 dark:bg-[#101a21] dark:text-[#edf3f5] dark:hover:bg-[#15232d]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#162731] px-4 text-xs font-medium text-white transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <CloudUpload className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{confirmLabel}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
