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
  onConfirm: (folderName: string) => void;
  onClose: () => void;
}

const INVALID_CHARS_RE = /[/\\]/;

export function SaveToDriveModal({
  open,
  title = 'Pilih Folder Google Drive',
  subtitle,
  existingFolders,
  isLoadingFolders = false,
  isSubmitting,
  errorMessage,
  initialFolderName = '',
  onConfirm,
  onClose,
}: SaveToDriveModalProps) {
  const [folderInput, setFolderInput] = useState(initialFolderName);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFolderInput(initialFolderName);
      setValidationError(null);
    }
  }, [open, initialFolderName]);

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

  const validateAndSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (isSubmitting) return;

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
    onConfirm(cleaned);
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
      className="print:hidden fixed inset-0 z-[60] flex items-center justify-center bg-[#1e2124]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-drive-modal-title"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-[2px] border border-[#aaaaaa] bg-white dark:border-white/20 dark:bg-[#1e2124]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#aaaaaa] px-5 py-3.5 dark:border-white/15">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FolderPlus
                className="h-4 w-4 shrink-0 text-[#2b5945] dark:text-[#5eb88e]"
                strokeWidth={1.75}
              />
              <h3
                id="save-drive-modal-title"
                className="truncate text-sm font-semibold text-[#1e2124] dark:text-white"
              >
                {title}
              </h3>
            </div>
            {subtitle && (
              <p className="mt-0.5 truncate caption-mono text-[11px] text-[#767676] dark:text-[#aaaaaa]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-[4px] p-1 text-[#767676] transition-colors hover:bg-[#f7f7f7] hover:text-[#1e2124] disabled:opacity-40 dark:text-[#aaaaaa] dark:hover:bg-[#25292e] dark:hover:text-white"
            aria-label="Tutup modal pilihan folder"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={validateAndSubmit}>
          <div className="space-y-3.5 p-5 text-xs">
            <div>
              <label
                htmlFor="drive-folder-name-input"
                className="mb-1.5 block font-medium text-[#1e2124] dark:text-white"
              >
                Nama Folder Google Drive
              </label>
              <input
                id="drive-folder-name-input"
                type="text"
                autoFocus
                disabled={isSubmitting}
                value={folderInput}
                onChange={(e) => {
                  setFolderInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Contoh: Poli Paru, Uji Skripsi, Batch 1"
                className="w-full rounded-[4px] border border-[#aaaaaa] bg-[#f7f7f7] px-3 py-2 text-xs text-[#1e2124] placeholder:text-[#767676] outline-none transition-colors focus:border-[#1e2124] focus:bg-white dark:border-white/20 dark:bg-[#181a1e] dark:text-white dark:placeholder:text-[#aaaaaa] dark:focus:border-white dark:focus:bg-[#25292e]"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2 caption-mono text-[10px] text-[#767676] dark:text-[#aaaaaa]">
                <span className="truncate">
                  Lokasi: Drive Saya /{' '}
                  <strong className="text-[#1e2124] dark:text-white">
                    {cleanedPreview || '...'}
                  </strong>
                </span>
                {cleanedPreview && (
                  <span className="shrink-0 whitespace-nowrap text-[#2b5945] dark:text-[#5eb88e]">
                    {isExistingMatch ? 'Folder sudah ada' : 'Folder baru'}
                  </span>
                )}
              </div>
            </div>

            {/* Existing Subfolder Quick-Select Chips */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[#767676] dark:text-[#aaaaaa]">
                <span>Pilih Cepat Folder Tersedia</span>
                {isLoadingFolders && (
                  <span className="inline-flex items-center gap-1 text-[10px]">
                    <Loader2 className="h-3 w-3 animate-spin text-[#2b5945] dark:text-[#5eb88e]" />
                    <span>Memuat...</span>
                  </span>
                )}
              </div>

              {existingFolders.length > 0 ? (
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-[2px] border border-[#aaaaaa] bg-[#f7f7f7] p-2 dark:border-white/15 dark:bg-[#181a1e]">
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
                            ? 'border-[#1e2124] bg-[#1e2124] text-white dark:border-white dark:bg-white dark:text-[#1e2124]'
                            : 'border-[#aaaaaa] bg-white text-[#1e2124] hover:border-[#1e2124] hover:bg-[#f7f7f7] dark:border-white/20 dark:bg-[#25292e] dark:text-white dark:hover:border-white dark:hover:bg-[#333333]'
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
                  <p className="rounded-[2px] border border-dashed border-[#aaaaaa] bg-[#f7f7f7] px-3 py-2 text-[11px] text-[#767676] dark:border-white/20 dark:bg-[#181a1e] dark:text-[#aaaaaa]">
                    Belum ada folder tersimpan. Ketik nama folder baru di atas untuk membuatnya
                    langsung di <span className="font-mono">Drive Saya</span>.
                  </p>
                )
              )}
            </div>

            {(validationError || errorMessage) && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[2px] border border-[#ff4136] bg-[#f7f7f7] px-3 py-2 text-xs text-[#ff4136] dark:border-[#ff4136] dark:bg-[#25292e] dark:text-[#ff6b63]"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>{validationError || errorMessage}</span>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-[#aaaaaa] bg-[#f7f7f7] px-5 py-3 dark:border-white/15 dark:bg-[#181a1e]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[36px] rounded-[4px] border border-[#aaaaaa] bg-white px-3.5 text-xs font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] disabled:opacity-50 dark:border-white/20 dark:bg-[#1e2124] dark:text-white dark:hover:bg-[#25292e]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#1e2124] px-4 text-xs font-medium text-white transition-colors hover:bg-[#333333] active:bg-[#2c6415] dark:bg-white dark:text-[#1e2124] dark:hover:bg-[#f7f7f7] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <CloudUpload className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Buat/Pilih &amp; Simpan ke Drive</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
