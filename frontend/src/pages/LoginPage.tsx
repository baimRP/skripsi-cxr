import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  HardDrive,
  Loader2,
  Lock,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { MODEL_SELECT_ORDER } from '../types';

function GoogleLogoIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.76H1.39v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.39 14.34a7.2 7.2 0 0 1 0-4.68V6.57H1.39a12 12 0 0 0 0 10.86l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.57l4 3.09A7.16 7.16 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

export function LoginPage() {
  const { isAuthenticated, isAuthLoading, authError, theme, login, toggleTheme } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const fromPath =
    (location.state as { from?: string } | null)?.from &&
    (location.state as { from?: string }).from !== '/login'
      ? (location.state as { from?: string }).from!
      : '/analisis';

  useEffect(() => {
    if (isAuthenticated) {
      navigate(fromPath, { replace: true });
    }
  }, [isAuthenticated, navigate, fromPath]);

  // Keep popup open if an OAuth error arrives
  useEffect(() => {
    if (authError) {
      setLoginModalOpen(true);
    }
  }, [authError]);

  // Allow closing login modal with Escape
  useEffect(() => {
    if (!loginModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isAuthLoading) {
        setLoginModalOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [loginModalOpen, isAuthLoading]);

  const handleLoginClick = async () => {
    try {
      await login();
      navigate(fromPath, { replace: true });
    } catch {
      // Error message is surfaced via authError in context
    }
  };

  return (
    <div className="cxr-login-stage relative flex min-h-screen flex-col justify-center text-[#16242d] dark:text-[#edf3f5]">
      {/* Floating Minimal Theme Toggle (No Navbar) */}
      <button
        type="button"
        onClick={toggleTheme}
        className="fixed top-4 right-4 z-20 inline-flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#c7ba9c] bg-[#fbf9f4] text-[#16242d] transition-colors hover:border-[#8e7343] hover:bg-white dark:border-[#c8a86b]/40 dark:bg-[#111c24] dark:text-[#e9dfc8] dark:hover:border-[#5bf4e6]/70 dark:hover:bg-[#162530] sm:top-6 sm:right-6"
        aria-label="Ubah tema tampilan"
        title={theme === 'light' ? 'Aktifkan Mode Gelap (Terangkan Logo)' : 'Kembali ke Mode Terang'}
      >
        {theme === 'light' ? (
          <Moon className="h-4 w-4" strokeWidth={1.75} />
        ) : (
          <Sun className="h-4 w-4 text-[#e9dfc8]" strokeWidth={1.75} />
        )}
      </button>

      {/* Minimal Entry Hero: Large Interactive Tarot Logo Card + Concise Intro Only */}
      <main className="mx-auto flex w-full max-w-[980px] flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="flex w-full flex-col items-center gap-9 sm:flex-row sm:items-center sm:justify-center sm:gap-12 lg:gap-14">
          {/* Interactive Large Tarot Logo Card (Dimmed Archival in Light, Luminous Reticle in Dark) */}
          <div className="relative shrink-0">
            {/* Soft dark-only cyan/gold backlight aura behind the card */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-6 hidden rounded-full bg-[radial-gradient(circle,rgba(91,244,230,0.22)_0%,rgba(200,168,107,0.10)_45%,transparent_72%)] blur-2xl dark:block"
            />

            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="cxr-logo-card-shell group relative w-[242px] overflow-hidden rounded-[4px] border border-[#c5b694] bg-[#ede7d8] p-2 text-left hover:-translate-y-1 hover:border-[#8e7343] focus-visible:outline-2 dark:border-[#c8a86b]/55 dark:bg-[#101c24] dark:hover:border-[#5bf4e6]/80 sm:w-[270px] lg:w-[296px]"
              aria-label="Buka jendela masuk dan informasi sistem"
            >
              <div className="relative overflow-hidden rounded-[2px] bg-[#0b1318]">
                <img
                  src="/logo-the-lungs.jpg"
                  alt="Logo Penapisan CXR — The Lungs Respiratio"
                  className="cxr-logo-adaptive aspect-[2/3] w-full object-cover group-hover:scale-[1.02]"
                />
                {/* Subtle parchment veil in light mode to deepen the calm archival dimming */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[#f6f1e5]/18 transition-opacity duration-300 group-hover:opacity-5 dark:opacity-0"
                />
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 rounded-[2px] bg-[#162731] px-3.5 py-2.5 text-[#f4eee0] transition-colors group-hover:bg-[#1f3745] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:group-hover:bg-white">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.01em]">
                  <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Masuk Workstation</span>
                </span>
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  strokeWidth={1.75}
                />
              </div>
            </button>
          </div>

          {/* Concise Editorial Intro */}
          <div className="max-w-md space-y-4 text-center sm:text-left">
            <div className="inline-flex items-center gap-2 rounded-[2px] border border-[#d6cbb3] bg-[#fbf9f4] px-2.5 py-1 dark:border-[#c8a86b]/30 dark:bg-[#111c24]">
              <span className="h-2 w-2 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6] dark:shadow-[0_0_8px_rgba(91,244,230,0.85)]" />
              <span className="caption-mono text-[10px] uppercase text-[#5c4f37] dark:text-[#e9dfc8]">
                THE LUNGS · PENAPISAN CXR
              </span>
            </div>

            <h1 className="text-3xl font-normal leading-[1.03] tracking-[-0.04em] text-[#5e5648] dark:text-[#e9dfc8] sm:text-4xl lg:text-[46px]">
              Penapisan Awal Citra Rontgen Dada.
            </h1>

            <p className="text-sm leading-relaxed text-[#2b3b44] dark:text-[#b8c9d1] sm:text-base">
              Komparasi inferensi nyata dan audit peta aktivasi Grad-CAM untuk{' '}
              <strong className="font-semibold text-[#132630] dark:text-white">Normal</strong>,{' '}
              <strong className="font-semibold text-[#132630] dark:text-white">Pneumonia</strong>,
              dan{' '}
              <strong className="font-semibold text-[#132630] dark:text-white">
                Tuberkulosis
              </strong>{' '}
              berbasis 4.401 citra toraks frontal seimbang.
            </p>

            <div className="border-t border-[#d8ceba] pt-3.5 dark:border-[#c8a86b]/25">
              <div className="caption-mono text-[10px] uppercase text-[#7a6d55] dark:text-[#5bf4e6]/85">
                MOBILENETV2 · RESNET-50 · VGG-16 · GRAD-CAM
              </div>
              <p className="mt-1.5 text-xs text-[#596870] dark:text-[#8fa3ad]">
                Klik kartu{' '}
                <strong className="text-[#132630] dark:text-[#e9dfc8]">Masuk Workstation</strong>{' '}
                untuk autentikasi Google dan melihat spesifikasi sistem.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Subtle Bottom Privacy Link (accessible without opening modal) */}
      <div className="pb-5 text-center">
        <Link
          to="/privacy"
          className="caption-mono inline-flex items-center gap-1.5 text-[10px] uppercase text-[#7a6d55] transition-colors hover:text-[#16242d] dark:text-[#8fa3ad] dark:hover:text-[#e9dfc8]"
        >
          <span>Kebijakan Privasi</span>
          <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
        </Link>
      </div>

      {/* ==================== POPUP LOGIN & PENJELASAN TAMBAHAN ==================== */}
      {loginModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#080f14]/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-modal-title"
          onClick={() => !isAuthLoading && setLoginModalOpen(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[2px] border border-[#c5b694] bg-[#fbf9f4] text-[#16242d] dark:border-[#c8a86b]/40 dark:bg-[#101a21] dark:text-[#edf3f5]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#dfd6c3] bg-[#f3eee2] px-5 py-3.5 dark:border-[#c8a86b]/25 dark:bg-[#0c141a]">
              <div className="flex items-center gap-2.5">
                <img
                  src="/logo-the-lungs.jpg"
                  alt="Logo Penapisan CXR"
                  className="cxr-logo-adaptive h-9 w-6 shrink-0 rounded-[2px] border border-[#c5b694] object-cover dark:border-[#c8a86b]/55"
                />
                <div>
                  <h2
                    id="login-modal-title"
                    className="text-sm font-semibold text-[#16242d] dark:text-[#e9dfc8]"
                  >
                    Masuk ke Workstation Penapisan CXR
                  </h2>
                  <p className="caption-mono text-[10px] uppercase text-[#7a6d55] dark:text-[#5bf4e6]/80">
                    AUTENTIKASI OAUTH 2.0 · SPESIFIKASI &amp; PRIVASI
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isAuthLoading}
                onClick={() => setLoginModalOpen(false)}
                aria-label="Tutup jendela masuk"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[#596870] transition-colors hover:bg-white hover:text-[#16242d] disabled:opacity-40 dark:text-[#8fa3ad] dark:hover:bg-[#182833] dark:hover:text-white"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Modal Body: 2 Columns (Left: Penjelasan Tambahan, Right: Google Sign-In) */}
            <div className="grid grid-cols-1 divide-y divide-[#dfd6c3] overflow-y-auto dark:divide-[#c8a86b]/20 md:grid-cols-[1.08fr_0.92fr] md:divide-x md:divide-y-0">
              {/* Left Column: Additional Technical & Storage Info */}
              <div className="space-y-4 p-5">
                <div>
                  <div className="flex items-center justify-between border-b border-[#dfd6c3] pb-2 dark:border-[#c8a86b]/20">
                    <span className="caption-mono text-[10px] uppercase text-[#7a6d55] dark:text-[#c8a86b]">
                      ARSITEKTUR CNN TERPASANG
                    </span>
                    <span className="caption-mono text-[10px] uppercase text-[#7a6d55] dark:text-[#8fa3ad]">
                      TARGET LAYER
                    </span>
                  </div>

                  <div className="divide-y divide-[#e9e2d3] dark:divide-white/10">
                    {MODEL_SELECT_ORDER.map((spec, idx) => (
                      <div
                        key={spec.key}
                        className="flex items-start justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-[#16242d] dark:text-white">
                              {spec.displayName}
                            </span>
                            {spec.isDefault && (
                              <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#c5b694] bg-[#f3eee2] px-1.5 py-0.5 text-[9px] font-medium uppercase text-[#16242d] dark:border-[#5bf4e6]/45 dark:bg-[#152730] dark:text-[#5bf4e6]">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
                                Default
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#596870] dark:text-[#8fa3ad]">
                            {spec.paradigm}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="font-mono text-[11px] text-[#16242d] dark:text-[#e9dfc8]">
                            {spec.targetLayer}
                          </div>
                          <div className="font-mono tabular-nums text-[10px] text-[#7a6d55] dark:text-[#8fa3ad]">
                            /0.{idx + 1}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] p-3.5 dark:border-[#c8a86b]/25 dark:bg-[#0c141a]">
                  <div className="flex items-start gap-2.5">
                    <HardDrive
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#16242d] dark:text-[#e9dfc8]"
                      strokeWidth={1.75}
                    />
                    <div className="text-[11px] leading-relaxed text-[#596870] dark:text-[#9db0b9]">
                      <div className="font-semibold text-[#16242d] dark:text-[#e9dfc8]">
                        Penyimpanan Privat di Google Drive Anda
                      </div>
                      <p className="mt-1">
                        Citra CXR asli nir-kompresi dan riwayat analisis disimpan langsung ke folder
                        pilihan Anda di{' '}
                        <span className="font-mono text-[#16242d] dark:text-white">Drive Saya</span>{' '}
                        dengan izin terbatas <span className="font-mono">drive.file</span>.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Google Login + Scopes + Disclaimer & Privacy */}
              <div className="flex flex-col justify-between gap-4 bg-[#f3eee2] p-5 dark:bg-[#0c141a]">
                <div className="space-y-4">
                  <div>
                    <div className="caption-mono text-[10px] uppercase text-[#7a6d55] dark:text-[#c8a86b]">
                      AKSES AKUN GOOGLE
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#596870] dark:text-[#9db0b9]">
                      Masuk dengan akun Google untuk mengakses analisis CXR, arsip Drive pribadi,
                      dan katalog 661 citra dataset uji bawaan.
                    </p>
                  </div>

                  {authError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-[2px] border border-[#ff4136] bg-white px-3 py-2.5 text-xs text-[#ff4136] dark:bg-[#16222a] dark:text-[#ff5c52]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                      <span>{authError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleLoginClick()}
                    disabled={isAuthLoading}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-[4px] border border-[#162731] bg-[#162731] px-4 py-2.5 text-sm font-semibold text-[#f6f1e5] transition-colors hover:bg-[#1f3745] active:bg-[#2c6415] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#e9dfc8] dark:bg-[#e9dfc8] dark:text-[#101d25] dark:hover:bg-white dark:active:bg-[#2c6415] dark:active:text-white"
                  >
                    {isAuthLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                        <span>Menghubungkan ke Google...</span>
                      </>
                    ) : (
                      <>
                        <GoogleLogoIcon />
                        <span>Masuk dengan Akun Google</span>
                      </>
                    )}
                  </button>

                  <div className="space-y-1 border-t border-[#dfd6c3] pt-3 text-[11px] leading-relaxed text-[#596870] dark:border-[#c8a86b]/20 dark:text-[#9db0b9]">
                    <div className="font-semibold text-[#16242d] dark:text-[#e9dfc8]">
                      Izin OAuth 2.0 yang Diminta:
                    </div>
                    <ul className="list-inside list-disc space-y-0.5">
                      <li>Profil dasar (nama, email, foto) untuk identitas laporan PDF A4.</li>
                      <li>
                        <span className="font-mono text-[#16242d] dark:text-white">drive.file</span>{' '}
                        untuk mengelola arsip di folder pilihan Anda.
                      </li>
                    </ul>
                  </div>
                </div>

                {/* Compact Disclaimer & Privacy inside modal */}
                <div className="divide-y divide-[#dfd6c3] rounded-[2px] border border-[#dfd6c3] bg-[#fbf9f4] dark:divide-[#c8a86b]/20 dark:border-[#c8a86b]/25 dark:bg-[#101a21]">
                  <div className="flex items-start gap-2 px-3 py-2.5 text-[11px] leading-relaxed text-[#596870] dark:text-[#9db0b9]">
                    <span
                      aria-hidden="true"
                      className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]"
                    />
                    <p>
                      <strong className="font-semibold text-[#16242d] dark:text-[#e9dfc8]">
                        Disclaimer Medis:{' '}
                      </strong>
                      Alat bantu penapisan awal (<em>second opinion</em>) penelitian, bukan pengganti
                      diagnosis dokter spesialis radiologi.
                    </p>
                  </div>

                  <Link
                    to="/privacy"
                    className="group flex items-center justify-between px-3 py-2.5 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:text-[#e9dfc8] dark:hover:bg-[#162530]"
                  >
                    <span>Kebijakan Privasi</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-[#7a6d55] transition-transform group-hover:translate-x-0.5 group-hover:text-[#16242d] dark:text-[#8fa3ad] dark:group-hover:text-[#5bf4e6]"
                      strokeWidth={1.75}
                    />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
