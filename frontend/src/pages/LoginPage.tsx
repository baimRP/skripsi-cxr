import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Cpu,
  HardDrive,
  Loader2,
  Lock,
  Moon,
  ShieldAlert,
  Sun,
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
    <div className="flex min-h-screen flex-col justify-between px-4 py-6 sm:px-6">
      {/* Top minimal utility bar */}
      <div className="mx-auto flex w-full max-w-[1040px] items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F4C81] text-white">
            <Activity className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <span className="text-sm font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            Workstation Penapisan CXR
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#475569] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-teal-300 dark:hover:border-slate-600 dark:hover:bg-slate-800/80 dark:hover:text-teal-200"
          aria-label="Ubah tema tampilan"
        >
          {theme === 'light' ? (
            <Moon className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            <Sun className="h-4 w-4" strokeWidth={1.75} />
          )}
        </button>
      </div>

      {/* Main 2-column Login Container */}
      <div className="mx-auto my-8 grid w-full max-w-[1040px] grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.06)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none lg:grid-cols-[1.15fr_0.85fr]">
        {/* Left Column: Clinical System Overview & 3 CNN Architectures */}
        <section className="flex flex-col justify-between border-b border-slate-200/80 p-6 dark:border-[#1E293B] sm:p-8 lg:border-r lg:border-b-0">
          <div>
            <span className="inline-flex items-center rounded-md border border-[#0D9488]/30 bg-[#0D9488]/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#0D9488] dark:text-teal-300">
              PURWARUPA PENELITIAN SKRIPSI · 3 KELAS CXR
            </span>
            <h1 className="mt-3 text-xl font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] sm:text-2xl">
              Sistem Penapisan Awal Citra Rontgen Dada (Normal, Pneumonia, Tuberkulosis)
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8] sm:text-sm">
              Komparasi inferensi nyata dan audit peta aktivasi Grad-CAM dari 3 paradigma arsitektur
              CNN berbasis <em>transfer learning</em> yang dilatih pada 4.401 citra radiografi
              toraks frontal seimbang.
            </p>

            {/* 3 Architectures Summary */}
            <div className="mt-6 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                Arsitektur CNN Terpasang
              </div>
              <div className="divide-y divide-slate-200/80 rounded-xl border border-slate-200/80 bg-[#F8FAFC] dark:divide-[#1E293B] dark:border-[#1E293B] dark:bg-[#070B14]">
                {MODEL_SELECT_ORDER.map((spec) => (
                  <div
                    key={spec.key}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        <Cpu
                          className="h-3.5 w-3.5 shrink-0 text-[#0D9488] dark:text-teal-400"
                          strokeWidth={1.75}
                        />
                        <span>{spec.displayName}</span>
                        {spec.isDefault && (
                          <span className="rounded border border-[#0D9488]/30 bg-[#0D9488]/10 px-1.5 text-[10px] font-medium text-[#0D9488] dark:text-teal-300">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        {spec.paradigm}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">
                      {spec.targetLayer}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Transparent Google Drive Privacy Note */}
          <div className="mt-6 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#070B14]">
            <div className="flex items-start gap-2.5">
              <HardDrive
                className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C81] dark:text-teal-400"
                strokeWidth={1.75}
              />
              <div className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  Penyimpanan Privat di Google Drive Pribadi Anda
                </div>
                <p className="mt-1">
                  Setiap citra CXR asli dan catatan histori analisis Anda disimpan langsung ke folder
                  pilihan Anda di <span className="font-mono text-[#0F172A] dark:text-[#F1F5F9]">Drive Saya</span>{' '}
                  (izin terbatas{' '}
                  <span className="font-mono">drive.file</span>—aplikasi tidak dapat membaca berkas
                  pribadi lain di Drive Anda).
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Google Sign-In Card */}
        <section className="flex flex-col justify-center bg-[#F8FAFC]/70 p-6 dark:bg-[#070B14]/40 sm:p-8">
          <div className="mx-auto w-full max-w-sm space-y-5">
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0F4C81] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-teal-400">
                <Lock className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <h2 className="mt-3 text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                Masuk ke Workstation
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                Gunakan akun Google untuk mengakses ruang kerja analisis CXR, arsip histori pribadi,
                serta katalog 661 citra dataset uji bawaan.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleLoginClick()}
              disabled={isAuthLoading}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-all duration-200 hover:border-[#0F4C81] hover:bg-[#F8FAFC] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-[#0F172A] dark:text-[#F1F5F9] dark:hover:border-teal-400 dark:hover:bg-slate-800/90"
            >
              {isAuthLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#0F4C81] dark:text-teal-400" strokeWidth={1.75} />
                  <span>Menghubungkan ke Akun Google...</span>
                </>
              ) : (
                <>
                  <GoogleLogoIcon />
                  <span>Masuk dengan Akun Google</span>
                </>
              )}
            </button>

            <div className="space-y-1.5 border-t border-slate-200/80 pt-4 text-[11px] leading-relaxed text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
              <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                Izin OAuth 2.0 yang Diminta:
              </div>
              <ul className="list-inside list-disc space-y-0.5">
                <li>Profil dasar (nama, email, foto profil) untuk identitas laporan PDF.</li>
                <li>
                  <span className="font-mono">drive.file</span> untuk menyimpan &amp; membuka arsip
                  analisis di folder aplikasi.
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>

      {/* Footer Medical Disclaimer & Privacy Policy Link */}
      <footer className="mx-auto w-full max-w-[1040px] space-y-2.5">
        <div className="flex items-start gap-2 rounded-lg border border-slate-200/80 border-l-[3px] border-l-[#0F4C81] bg-white px-3.5 py-2 text-[11px] text-[#475569] dark:border-[#1E293B] dark:border-l-[#0D9488] dark:bg-[#0F172A] dark:text-[#94A3B8]">
          <ShieldAlert
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F4C81] dark:text-teal-400"
            strokeWidth={1.75}
          />
          <p>
            <strong className="text-[#0F172A] dark:text-[#F1F5F9]">Disclaimer Medis: </strong>
            Purwarupa ini berfungsi sebagai alat bantu penapisan awal (<em>second opinion</em>)
            untuk penelitian dan tidak menggantikan diagnosis klinis dokter spesialis radiologi.
          </p>
        </div>

        <div className="flex items-center justify-center gap-3 text-[11px] text-[#475569] dark:text-[#94A3B8]">
          <span>Penapisan CXR 3 Kelas &amp; Grad-CAM</span>
          <span aria-hidden="true">·</span>
          <Link
            to="/privacy"
            className="font-medium text-[#0F4C81] underline-offset-2 transition-colors hover:text-[#0D9488] hover:underline dark:text-teal-300 dark:hover:text-teal-200"
          >
            Kebijakan Privasi
          </Link>
        </div>
      </footer>
    </div>
  );
}
