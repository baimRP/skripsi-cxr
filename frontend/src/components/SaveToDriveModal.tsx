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
      className="print:hidden fixed inset-0 z-[60] flex items-center justify-center bg-[#070B14]/70 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-drive-modal-title"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_12px_36px_rgba(15,23,42,0.18)] dark:border-[#1E293B] dark:bg-[#0F172A]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-3.5 dark:border-[#1E293B]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FolderPlus
                className="h-4 w-4 shrink-0 text-[#0D9488] dark:text-teal-400"
                strokeWidth={1.75}
              />
              <h3
                id="save-drive-modal-title"
                className="truncate text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
              >
                {title}
              </h3>
            </div>
            {subtitle && (
              <p className="mt-0.5 truncate font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-lg p-1 text-[#475569] transition-colors hover:bg-slate-100 hover:text-[#0F172A] disabled:opacity-40 dark:text-[#94A3B8] dark:hover:bg-slate-800 dark:hover:text-[#F1F5F9]"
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
                className="mb-1.5 block font-medium text-[#0F172A] dark:text-[#F1F5F9]"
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
                className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 outline-none transition-colors focus:border-[#0D9488] focus:bg-white dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:bg-[#0B1120]"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">
                <span className="truncate">
                  Lokasi: Drive Saya /{' '}
                  <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                    {cleanedPreview || '...'}
                  </strong>
                </span>
                {cleanedPreview && (
                  <span className="shrink-0 whitespace-nowrap text-[#0D9488] dark:text-teal-300">
                    {isExistingMatch ? 'Folder sudah ada' : 'Folder baru'}
                  </span>
                )}
              </div>
            </div>

            {/* Existing Subfolder Quick-Select Chips */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                <span>Pilih Cepat Folder Tersedia</span>
                {isLoadingFolders && (
                  <span className="inline-flex items-center gap-1 text-[10px]">
                    <Loader2 className="h-3 w-3 animate-spin text-[#0D9488]" />
                    <span>Memuat...</span>
                  </span>
                )}
              </div>

              {existingFolders.length > 0 ? (
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-slate-200/80 bg-[#F8FAFC] p-2 dark:border-[#1E293B] dark:bg-[#070B14]">
                  {existingFolders.map((name) => {
                    const selected =
                      cleanedPreview.toLowerCase() === name.trim().toLowerCase();
                    return (
                      <button
                        key={name}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleSelectChip(name)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          selected
                            ? 'border-[#0D9488] bg-[#0D9488]/12 text-[#0D9488] dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-300'
                            : 'border-slate-200 bg-white text-[#0F172A] hover:border-[#0D9488] hover:bg-[#F8FAFC] hover:text-[#0D9488] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F1F5F9] dark:hover:border-teal-400 dark:hover:bg-slate-800/80 dark:hover:text-teal-300'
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
                  <p className="rounded-lg border border-dashed border-slate-200 bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#475569] dark:border-[#1E293B] dark:bg-[#070B14] dark:text-[#94A3B8]">
                    Belum ada folder tersimpan. Ketik nama folder baru di atas untuk membuatnya
                    langsung di <span className="font-mono">Drive Saya</span>.
                  </p>
                )
              )}
            </div>

            {(validationError || errorMessage) && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>{validationError || errorMessage}</span>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200/80 bg-[#F8FAFC] px-5 py-3 dark:border-[#1E293B] dark:bg-[#070B14]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#475569] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8] dark:hover:border-slate-600 dark:hover:bg-slate-800/80 dark:hover:text-[#F1F5F9]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0D9488] px-4 text-xs font-medium text-white transition-colors hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:opacity-60"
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
