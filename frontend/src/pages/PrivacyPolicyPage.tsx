import { Link } from 'react-router-dom';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import { BrandChevronMark } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';

export function PrivacyPolicyPage() {
  const { isAuthenticated, theme, toggleTheme } = useAuth();

  return (
    <div className="min-h-screen bg-white text-[#1e2124] dark:bg-[#1e2124] dark:text-white">
      {/* Top 64px Editorial Bar */}
      <header className="border-b border-[#d4d4d4] bg-white dark:border-white/15 dark:bg-[#1e2124]">
        <div className="mx-auto flex h-16 w-full max-w-[960px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandChevronMark className="h-5 w-5" />
            <span className="text-[15px] font-semibold tracking-[-0.02em]">Penapisan CXR</span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to={isAuthenticated ? '/analisis' : '/login'}
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#aaaaaa] bg-white px-3 text-xs font-medium text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{isAuthenticated ? 'Kembali ke Analisis' : 'Kembali ke Halaman Masuk'}</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#aaaaaa] bg-white text-[#1e2124] transition-colors hover:bg-[#f7f7f7] dark:border-white/25 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
              aria-label="Ubah tema tampilan"
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Sun className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Editorial Document */}
      <main className="mx-auto w-full max-w-[960px] px-4 py-10 sm:px-6">
        <div className="border-b border-[#aaaaaa] pb-7 dark:border-white/25">
          <div className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]" />
            <span className="caption-mono text-[10px] uppercase text-[#1e2124] dark:text-white">
              TRANSPARANSI &amp; PERLINDUNGAN DATA
            </span>
          </div>
          <h1 className="mt-3 text-3xl font-normal leading-[1.05] tracking-[-0.03em] text-[#aaaaaa] sm:text-4xl">
            Kebijakan Privasi
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#1e2124] dark:text-white">
            Penjelasan terbuka mengenai fungsi purwarupa penapisan CXR skripsi, data akun Google
            yang diakses, serta penyimpanan privat berkas di Google Drive masing-masing pengguna.
          </p>
        </div>

        {/* Decimal-Indexed Sections (/0.1 - /0.4) */}
        <div className="divide-y divide-[#aaaaaa] border-b border-[#aaaaaa] dark:divide-white/20 dark:border-white/25">
          {/* /0.1 */}
          <section className="grid grid-cols-1 gap-4 py-7 sm:grid-cols-[1fr_72px]">
            <div className="space-y-2 text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa] sm:text-sm">
              <h2 className="text-base font-semibold text-[#1e2124] dark:text-white">
                Fungsi &amp; Tujuan Sistem
              </h2>
              <p>
                Sistem ini merupakan purwarupa penelitian akademik (skripsi) untuk penapisan awal (
                <em>second opinion</em>) citra rontgen dada (<em>Chest X-Ray / CXR</em>) digital
                frontal ke dalam 3 kelas (<strong className="text-[#1e2124] dark:text-white">Normal</strong>,{' '}
                <strong className="text-[#1e2124] dark:text-white">Pneumonia</strong>, dan{' '}
                <strong className="text-[#1e2124] dark:text-white">Tuberkulosis</strong>) menggunakan
                3 arsitektur CNN (MobileNetV2, ResNet-50, dan VGG-16) disertai visualisasi peta
                aktivasi <strong className="text-[#1e2124] dark:text-white">Grad-CAM</strong>. Sistem
                ini tidak ditujukan untuk menggantikan diagnosis medis dari dokter spesialis
                radiologi.
              </p>
            </div>
            <div className="text-right font-mono tabular-nums text-sm text-[#1e2124] dark:text-white">
              /0.1
            </div>
          </section>

          {/* /0.2 */}
          <section className="grid grid-cols-1 gap-4 py-7 sm:grid-cols-[1fr_72px]">
            <div className="space-y-2.5 text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa] sm:text-sm">
              <h2 className="text-base font-semibold text-[#1e2124] dark:text-white">
                Data Akun Google &amp; Izin OAuth 2.0 yang Diakses
              </h2>
              <p>
                Saat Anda masuk menggunakan akun Google, aplikasi hanya meminta izin minimal
                berikut:
              </p>
              <ul className="list-inside list-disc space-y-1.5">
                <li>
                  <strong className="text-[#1e2124] dark:text-white">
                    Identitas Profil Dasar (<span className="font-mono">openid email profile</span>):
                  </strong>{' '}
                  Hanya mengakses nama, alamat email, dan foto profil Google untuk menampilkan sesi
                  aktif di navbar serta identitas operator pada dokumen cetak PDF A4.
                </li>
                <li>
                  <strong className="text-[#1e2124] dark:text-white">
                    Akses Google Drive Terbatas (<span className="font-mono">drive.file</span>):
                  </strong>{' '}
                  Izin <span className="font-mono">https://www.googleapis.com/auth/drive.file</span>{' '}
                  bersifat ketat — aplikasi hanya dapat mengakses berkas dan folder yang dibuat
                  secara eksplisit oleh aplikasi ini di{' '}
                  <span className="font-mono">Drive Saya</span>. Aplikasi{' '}
                  <strong className="text-[#1e2124] dark:text-white">tidak dapat</strong> membaca,
                  mengubah, ataupun menghapus berkas pribadi lain di Google Drive Anda.
                </li>
              </ul>
            </div>
            <div className="text-right font-mono tabular-nums text-sm text-[#1e2124] dark:text-white">
              /0.2
            </div>
          </section>

          {/* /0.3 */}
          <section className="grid grid-cols-1 gap-4 py-7 sm:grid-cols-[1fr_72px]">
            <div className="space-y-2.5 text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa] sm:text-sm">
              <h2 className="text-base font-semibold text-[#1e2124] dark:text-white">
                Penyimpanan Privat &amp; Pemrosesan Citra
              </h2>
              <ul className="list-inside list-disc space-y-1.5">
                <li>
                  <strong className="text-[#1e2124] dark:text-white">
                    Tersimpan Privat di Google Drive Pengguna:
                  </strong>{' '}
                  Seluruh citra rontgen asli nir-kompresi dan catatan riwayat analisis (
                  <span className="font-mono">history.json</span>) disimpan langsung di akun Google
                  Drive pribadi masing-masing pengguna hanya ketika pengguna menekan tombol simpan.
                  Pengembang tidak memiliki database terpusat yang menyimpan riwayat pribadi Anda.
                </li>
                <li>
                  <strong className="text-[#1e2124] dark:text-white">
                    Pemrosesan Inferensi Sementara:
                  </strong>{' '}
                  Citra yang diunggah untuk analisis dikirim ke server inferensi FastAPI hanya untuk
                  diproses sementara di memori (RAM) guna menghasilkan skor probabilitas dan peta
                  Grad-CAM, tanpa disimpan permanen di server dan tanpa dibagikan ke pihak ketiga
                  mana pun.
                </li>
              </ul>
            </div>
            <div className="text-right font-mono tabular-nums text-sm text-[#1e2124] dark:text-white">
              /0.3
            </div>
          </section>

          {/* /0.4 */}
          <section className="grid grid-cols-1 gap-4 py-7 sm:grid-cols-[1fr_72px]">
            <div className="space-y-2 text-xs leading-relaxed text-[#767676] dark:text-[#aaaaaa] sm:text-sm">
              <h2 className="text-base font-semibold text-[#1e2124] dark:text-white">
                Kendali Penuh Pengguna &amp; Pencabutan Izin
              </h2>
              <p>
                Anda memegang kendali penuh atas seluruh data Anda. Anda dapat menghapus entri
                riwayat beserta berkas citra terkait kapan saja melalui halaman{' '}
                <strong className="text-[#1e2124] dark:text-white">Riwayat &amp; Dataset</strong>{' '}
                atau langsung dari Google Drive Anda. Anda juga dapat mencabut akses OAuth aplikasi
                kapan saja melalui pengaturan keamanan Akun Google pada{' '}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-[#1e2124] underline underline-offset-4 hover:text-[#2b5945] dark:text-white dark:hover:text-[#aaaaaa]"
                >
                  myaccount.google.com/permissions
                </a>
                .
              </p>
            </div>
            <div className="text-right font-mono tabular-nums text-sm text-[#1e2124] dark:text-white">
              /0.4
            </div>
          </section>
        </div>

        {/* Footer Disclaimer Band */}
        <footer className="mt-8 rounded-[2px] border border-[#d4d4d4] bg-[#f7f7f7] p-4 text-xs text-[#767676] dark:border-white/15 dark:bg-[#181a1e] dark:text-[#aaaaaa]">
          <div className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#2b5945] dark:bg-[#5eb88e]"
            />
            <p>
              <strong className="font-semibold text-[#1e2124] dark:text-white">
                Disclaimer Medis:{' '}
              </strong>
              Aplikasi ini hanya digunakan sebagai alat bantu penapisan awal penelitian dan bukan
              pengganti diagnosis klinis dokter spesialis radiologi.
            </p>
          </div>
        </footer>
      </main>
    </div>
  );
}
