import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  HardDrive,
  Lock,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function PrivacyPolicyPage() {
  const { isAuthenticated, theme, toggleTheme } = useAuth();

  return (
    <div className="min-h-screen px-4 py-6 text-[#0F172A] dark:text-[#F1F5F9] sm:px-6">
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-[900px] items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F4C81] text-white">
            <Activity className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <span className="text-sm font-semibold tracking-tight">
            Workstation Penapisan CXR
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={isAuthenticated ? '/analisis' : '/login'}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F1F5F9] dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{isAuthenticated ? 'Kembali ke Analisis' : 'Kembali ke Halaman Masuk'}</span>
          </Link>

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
      </header>

      {/* Main Content Card */}
      <main className="mx-auto mt-6 w-full max-w-[900px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_6px_24px_rgba(15,23,42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-none">
        <div className="border-b border-slate-200/80 bg-[#F8FAFC] px-6 py-5 dark:border-[#1E293B] dark:bg-[#070B14] sm:px-8">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0D9488] dark:text-teal-400">
            Transparansi &amp; Perlindungan Data
          </span>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            Kebijakan Privasi — Sistem Penapisan Citra Rontgen Dada (CXR)
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            Halaman ini menjelaskan secara terbuka fungsi aplikasi penelitian skripsi, jenis data
            akun Google yang diakses, serta cara penyimpanan riwayat analisis citra CXR Anda.
          </p>
        </div>

        <div className="divide-y divide-slate-200/80 px-6 py-2 text-xs leading-relaxed text-[#475569] dark:divide-[#1E293B] dark:text-[#94A3B8] sm:px-8">
          {/* 1. Fungsi Sistem */}
          <section className="py-5">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              <ShieldCheck className="h-4 w-4 text-[#0D9488]" strokeWidth={1.75} />
              <h2>1. Fungsi &amp; Tujuan Sistem</h2>
            </div>
            <p>
              Sistem ini merupakan purwarupa penelitian akademik (skripsi) untuk penapisan awal (
              <em>second opinion</em>) citra rontgen dada (<em>Chest X-Ray / CXR</em>) digital
              frontal ke dalam 3 kelas (<strong>Normal</strong>, <strong>Pneumonia</strong>, dan{' '}
              <strong>Tuberkulosis</strong>) menggunakan 3 arsitektur CNN (MobileNetV2, ResNet-50,
              dan VGG-16) disertai visualisasi peta aktivasi <strong>Grad-CAM</strong>. Sistem ini
              tidak ditujukan untuk menggantikan diagnosis medis dari dokter spesialis radiologi.
            </p>
          </section>

          {/* 2. Data Akun Google yang Diakses */}
          <section className="py-5">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              <UserCheck className="h-4 w-4 text-[#0F4C81] dark:text-teal-400" strokeWidth={1.75} />
              <h2>2. Data Akun Google &amp; Izin OAuth 2.0 yang Diakses</h2>
            </div>
            <p className="mb-2.5">
              Saat Anda masuk menggunakan akun Google, aplikasi hanya meminta izin minimal berikut:
            </p>
            <ul className="list-inside list-disc space-y-1.5">
              <li>
                <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                  Identitas Profil Dasar (<span className="font-mono">openid email profile</span>):
                </strong>{' '}
                Hanya mengakses <strong>nama</strong>, <strong>alamat email</strong>, dan{' '}
                <strong>foto profil</strong> Google untuk menampilkan sesi aktif di navbar serta
                identitas operator pada dokumen cetak PDF A4.
              </li>
              <li>
                <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                  Akses Google Drive Terbatas (<span className="font-mono">drive.file</span>):
                </strong>{' '}
                Izin <span className="font-mono">https://www.googleapis.com/auth/drive.file</span>{' '}
                bersifat ketat—aplikasi hanya dapat mengakses berkas dan folder yang dibuat secara
                eksplisit oleh aplikasi ini (termasuk folder arsip pilihan pengguna maupun folder
                aplikasi <span className="font-mono">CXR-Analisis-Histori</span>). Aplikasi{' '}
                <strong>tidak dapat</strong> membaca, mengubah, ataupun menghapus berkas pribadi
                lain di Google Drive Anda.
              </li>
            </ul>
          </section>

          {/* 3. Penyimpanan Privat Citra & Riwayat */}
          <section className="py-5">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              <HardDrive className="h-4 w-4 text-[#0D9488]" strokeWidth={1.75} />
              <h2>3. Penyimpanan Privat &amp; Pemrosesan Citra</h2>
            </div>
            <ul className="list-inside list-disc space-y-1.5">
              <li>
                <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                  Tersimpan Privat di Google Drive Pengguna:
                </strong>{' '}
                Seluruh citra rontgen asli dan catatan riwayat analisis (
                <span className="font-mono">history.json</span>) disimpan langsung di akun Google
                Drive pribadi masing-masing pengguna hanya ketika pengguna menekan tombol simpan.
                Pengembang tidak memiliki database terpusat yang menyimpan riwayat pribadi Anda.
              </li>
              <li>
                <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                  Pemrosesan Inferensi Sementara:
                </strong>{' '}
                Citra yang diunggah untuk analisis dikirim ke server inferensi FastAPI hanya untuk
                diproses sementara di memori (RAM) guna menghasilkan skor probabilitas dan peta
                Grad-CAM, tanpa disimpan secara permanen di server dan tanpa dibagikan ke pihak
                ketiga mana pun.
              </li>
            </ul>
          </section>

          {/* 4. Kendali & Penghapusan Data */}
          <section className="py-5">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              <Lock className="h-4 w-4 text-[#0F4C81] dark:text-teal-400" strokeWidth={1.75} />
              <h2>4. Kendali Penuh Pengguna &amp; Pencabutan Izin</h2>
            </div>
            <p>
              Anda memegang kendali penuh atas seluruh data Anda. Anda dapat menghapus entri
              riwayat beserta berkas citra terkait kapan saja melalui halaman{' '}
              <strong>Riwayat &amp; Dataset</strong> atau langsung dari Google Drive Anda. Anda
              juga dapat mencabut akses OAuth aplikasi kapan saja melalui pengaturan keamanan Akun
              Google pada{' '}
              <a
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-[#0F4C81] underline underline-offset-2 hover:text-[#0D9488] dark:text-teal-300 dark:hover:text-teal-200"
              >
                myaccount.google.com/permissions
              </a>
              .
            </p>
          </section>
        </div>
      </main>

      {/* Footer Disclaimer */}
      <footer className="mx-auto mt-4 w-full max-w-[900px]">
        <div className="flex items-start gap-2 rounded-lg border border-slate-200/80 border-l-[3px] border-l-[#0F4C81] bg-white px-3.5 py-2.5 text-[11px] text-[#475569] dark:border-[#1E293B] dark:border-l-[#0D9488] dark:bg-[#0F172A] dark:text-[#94A3B8]">
          <ShieldAlert
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F4C81] dark:text-teal-400"
            strokeWidth={1.75}
          />
          <p>
            <strong className="text-[#0F172A] dark:text-[#F1F5F9]">Disclaimer Medis: </strong>
            Aplikasi ini hanya digunakan sebagai alat bantu penapisan awal penelitian dan bukan
            pengganti diagnosis klinis dokter spesialis radiologi.
          </p>
        </div>
      </footer>
    </div>
  );
}
