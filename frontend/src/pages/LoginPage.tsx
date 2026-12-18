import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, HardDrive, Loader2, Lock, Moon, Sun } from 'lucide-react';
import { BrandChevronMark } from '../components/Navbar';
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

  const handleLoginClick = async () => {
    try {
      await login();
      navigate(fromPath, { replace: true });
    } catch {
      // Error message is surfaced via authError in context
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1e2124] dark:bg-[#1e2124] dark:text-white">
      {/* Top 64px Editorial Bar */}
      <header className="border-b border-[#d4d4d4] bg-white dark:border-white/15 dark:bg-[#1e2124]">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandChevronMark className="h-5 w-5" />
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#1e2124] dark:text-white">
              Penapisan CXR
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#aaaaaa] bg-white text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
            aria-label="Ubah tema tampilan"
            title={theme === 'light' ? 'Aktifkan Mode Gelap' : 'Kembali ke Mode Terang'}
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Sun className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </header>

      {/* Main 2-Column Editorial Container */}
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 items-center px-4 py-8 sm:px-6">
        <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
          {/* Left Column: Atmospheric Manifesto + Decimal-Indexed CNN Spec List + Drive Privacy */}
          <section className="space-y-6">
            <div>
              <div className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
                <span className="text-xs uppercase tracking-[-0.02em] text-[#1e2124] dark:text-white">
                  PURWARUPA PENELITIAN SKRIPSI · 3 KELAS CXR
                </span>
              </div>

              <h1 className="mt-4 text-3xl font-normal leading-[1.03] tracking-[-0.04em] text-[#aaaaaa] sm:text-4xl lg:text-[46px]">
                Penapisan Awal Citra Rontgen Dada.
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-[1.4] text-[#1e2124] dark:text-white sm:text-lg">
                Komparasi inferensi nyata dan audit peta aktivasi Grad-CAM untuk{' '}
                <strong>Normal</strong>, <strong>Pneumonia</strong>, dan{' '}
                <strong>Tuberkulosis</strong> berbasis 4.401 citra toraks frontal seimbang.
              </p>
            </div>

            {/* Decimal-Indexed CNN List (index-divider-row) */}
            <div className="border-t border-[#aaaaaa] dark:border-white/25">
              <div className="flex items-center justify-between border-b border-[#d4d4d4] py-2.5 dark:border-white/15">
                <span className="caption-mono text-[10px] uppercase text-[#767676] dark:text-[#aaaaaa]">
                  ARSITEKTUR CNN TERPASANG
                </span>
                <span className="caption-mono text-[10px] uppercase text-[#767676] dark:text-[#aaaaaa]">
                  INDEKS &amp; TARGET LAYER
                </span>
              </div>

              <div className="divide-y divide-[#d4d4d4] border-b border-[#aaaaaa] dark:divide-white/15 dark:border-white/25">
                {MODEL_SELECT_ORDER.map((spec, idx) => (
                  <div
                    key={spec.key}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[15px] font-semibold text-[#1e2124] dark:text-white">
                          {spec.displayName}
                        </span>
                        {spec.isDefault && (
                          <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#aaaaaa]/70 bg-[#f7f7f7] px-2 py-0.5 text-[10px] font-medium uppercase text-[#1e2124] dark:border-white/25 dark:bg-[#25292e] dark:text-white">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
                            Default
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[#767676] dark:text-[#aaaaaa]">
                        {spec.paradigm} · {spec.classifierHead}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-4">
                      <span className="font-mono text-xs text-[#767676] dark:text-[#aaaaaa]">
                        {spec.targetLayer}
                      </span>
                      <span className="w-9 text-right font-mono tabular-nums text-sm text-[#1e2124] dark:text-white">
                        /0.{idx + 1}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Flat Canvas-Soft Google Drive Ownership Block */}
            <div className="rounded-[2px] border border-[#d4d4d4] bg-[#f7f7f7] p-4 dark:border-white/15 dark:bg-[#181a1e]">
              <div className="flex items-start gap-3">
                <HardDrive
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#1e2124] dark:text-white"
                  strokeWidth={1.75}
                />
                <div className="text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa]">
                  <div className="font-semibold text-[#1e2124] dark:text-white">
                    Penyimpanan Privat di Google Drive Pribadi Anda
                  </div>
                  <p className="mt-1">
                    Setiap citra CXR asli nir-kompresi dan catatan histori analisis disimpan
                    langsung ke folder pilihan Anda di{' '}
                    <span className="font-mono text-[#1e2124] dark:text-white">Drive Saya</span>{' '}
                    (izin terbatas <span className="font-mono">drive.file</span> — aplikasi tidak
                    dapat membaca berkas pribadi lain di Drive Anda).
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Right Column: Editorial Google Sign-In Panel + Single-Column Disclaimer & Privacy */}
          <div className="space-y-3">
            <section className="rounded-[2px] border border-[#d4d4d4] bg-[#f7f7f7] p-6 dark:border-white/15 dark:bg-[#181a1e] sm:p-7">
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-[#d4d4d4] pb-4 dark:border-white/15">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#aaaaaa] bg-white text-[#1e2124] dark:border-white/25 dark:bg-[#25292e] dark:text-white">
                    <Lock className="h-4 w-4" strokeWidth={1.75} />
                  </div>
                  <span className="caption-mono text-[10px] uppercase text-[#767676] dark:text-[#aaaaaa]">
                    AUTENTIKASI · OAUTH 2.0
                  </span>
                </div>

                <div>
                  <h2 className="text-xl font-normal tracking-[-0.02em] text-[#1e2124] dark:text-white">
                    Masuk ke Workstation
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa]">
                    Gunakan akun Google untuk mengakses ruang kerja analisis CXR, arsip histori
                    pribadi, serta katalog 661 citra dataset uji bawaan.
                  </p>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[2px] border border-[#ff4136] bg-white px-3 py-2.5 text-xs text-[#ff4136] dark:bg-[#1e2124] dark:text-[#ff5c52]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleLoginClick()}
                  disabled={isAuthLoading}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[4px] border border-[#1e2124] bg-[#1e2124] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e1f2b] active:bg-[#2c6415] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white dark:bg-white dark:text-[#1e2124] dark:hover:bg-[#f7f7f7] dark:active:bg-[#2c6415] dark:active:text-white"
                >
                  {isAuthLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                      <span>Menghubungkan ke Akun Google...</span>
                    </>
                  ) : (
                    <>
                      <GoogleLogoIcon />
                      <span>Masuk dengan Akun Google</span>
                    </>
                  )}
                </button>

                <div className="space-y-1.5 border-t border-[#d4d4d4] pt-4 text-[11px] leading-relaxed text-[#767676] dark:border-white/15 dark:text-[#aaaaaa]">
                  <div className="font-semibold text-[#1e2124] dark:text-white">
                    Izin OAuth 2.0 yang Diminta:
                  </div>
                  <ul className="list-inside list-disc space-y-1">
                    <li>Profil dasar (nama, email, foto profil) untuk identitas laporan PDF A4.</li>
                    <li>
                      <span className="font-mono text-[#1e2124] dark:text-white">drive.file</span>{' '}
                      untuk menyimpan &amp; membuka arsip analisis di folder pilihan Anda.
                    </li>
                  </ul>
                </div>
              </div>
            </section>

            {/* Single-Column Compact Medical Disclaimer & Privacy Policy Link */}
            <div className="divide-y divide-[#d4d4d4] rounded-[2px] border border-[#d4d4d4] bg-[#f7f7f7] dark:divide-white/15 dark:border-white/15 dark:bg-[#181a1e]">
              <div className="flex items-start gap-2.5 px-4 py-3.5 text-[11px] leading-relaxed text-[#767676] dark:text-[#aaaaaa]">
                <span
                  aria-hidden="true"
                  className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]"
                />
                <p>
                  <strong className="font-semibold text-[#1e2124] dark:text-white">
                    Disclaimer Medis:{' '}
                  </strong>
                  Alat bantu penapisan awal (<em>second opinion</em>) penelitian dan tidak
                  menggantikan diagnosis dokter spesialis radiologi.
                </p>
              </div>

              <Link
                to="/privacy"
                className="group flex items-center justify-between px-4 py-3 text-xs font-medium text-[#1e2124] transition-colors hover:bg-white dark:text-white dark:hover:bg-[#25292e]"
              >
                <span>Kebijakan Privasi</span>
                <ArrowRight
                  className="h-3.5 w-3.5 text-[#767676] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1e2124] dark:text-[#aaaaaa] dark:group-hover:text-white"
                  strokeWidth={1.75}
                />
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
