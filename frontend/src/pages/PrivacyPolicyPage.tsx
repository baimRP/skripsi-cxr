import { Link } from 'react-router-dom';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import { BrandChevronMark } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';

export function PrivacyPolicyPage() {
  const { isAuthenticated, theme, toggleTheme } = useAuth();

  return (
    <div className="cxr-app-canvas min-h-screen text-[#16242d] dark:text-[#edf3f5]">
      {/* Top 64px Editorial Bar */}
      <header className="border-b border-[#dfd6c3] bg-[#fbf9f4]/95 backdrop-blur-sm dark:border-[#c8a86b]/25 dark:bg-[#0d151b]/95">
        <div className="mx-auto flex h-16 w-full max-w-[960px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="group flex items-center gap-2.5">
            <BrandChevronMark className="h-10 w-[27px]" />
            <span className="text-[15px] font-semibold tracking-[-0.02em] dark:text-[#e9dfc8]">
              Penapisan CXR
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to={isAuthenticated ? '/analisis' : '/login'}
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] px-3 text-xs font-medium text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{isAuthenticated ? 'Kembali ke Analisis' : 'Kembali ke Halaman Masuk'}</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#c5b694] bg-[#fbf9f4] text-[#16242d] transition-colors hover:bg-[#f3eee2] dark:border-[#c8a86b]/40 dark:bg-transparent dark:text-[#edf3f5] dark:hover:bg-white/10"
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
        <div className="border-b border-[#c5b694] pb-7 dark:border-[#c8a86b]/40">
          <div className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]" />
            <span className="caption-mono text-[10px] uppercase text-[#16242d] dark:text-[#edf3f5]">
              TRANSPARANSI &amp; PERLINDUNGAN DATA
            </span>
          </div>
          <h1 className="mt-3 text-3xl font-normal leading-[1.05] tracking-[-0.03em] text-[#5e5648] dark:text-[#e9dfc8] sm:text-4xl">
            Kebijakan Privasi
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#16242d] dark:text-[#edf3f5]">
            Penjelasan terbuka mengenai fungsi purwarupa penapisan CXR skripsi, data akun Google
            yang diakses, serta penyimpanan privat berkas di Google Drive masing-masing pengguna.
          </p>
        </div>

        {/* Decimal-Indexed Sections (/0.1 - /0.4) */}
        <div className="divide-y divide-[#c5b694] border-b border-[#c5b694] dark:divide-white/20 dark:border-[#c8a86b]/40">
          {/* /0.1 */}
          <section className="grid grid-cols-1 gap-4 py-7 sm:grid-cols-[1fr_72px]">
            <div className="space-y-2 text-xs leading-relaxed text-[#596870] dark:text-[#8fa3ad] sm:text-sm">
              <h2 className="text-base font-semibold text-[#16242d] dark:text-[#edf3f5]">
                Fungsi &amp; Tujuan Sistem
              </h2>
              <p>
                Sistem ini merupakan purwarupa penelitian akademik (skripsi) untuk penapisan awal (
                <em>second opinion</em>) citra rontgen dada (<em>Chest X-Ray / CXR</em>) digital
                frontal ke dalam 3 kelas (<strong className="text-[#16242d] dark:text-[#edf3f5]">Normal</strong>,{' '}
                <strong className="text-[#16242d] dark:text-[#edf3f5]">Pneumonia</strong>, dan{' '}
                <strong className="text-[#16242d] dark:text-[#edf3f5]">Tuberkulosis</strong>) menggunakan
                3 arsitektur CNN (MobileNetV2, ResNet-50, dan VGG-16) disertai visualisasi peta
                aktivasi <strong className="text-[#16242d] dark:text-[#edf3f5]">Grad-CAM</strong>. Sistem
                ini tidak ditujukan untuk menggantikan diagnosis medis dari dokter spesialis
                radiologi.
              </p>
            </div>
            <div className="text-right font-mono tabular-nums text-sm text-[#16242d] dark:text-[#edf3f5]">
              /0.1
            </div>
          </section>

          {/* /0.2 */}
          <section className="grid grid-cols-1 gap-4 py-7 sm:grid-cols-[1fr_72px]">
            <div className="space-y-2.5 text-xs leading-relaxed text-[#596870] dark:text-[#8fa3ad] sm:text-sm">
              <h2 className="text-base font-semibold text-[#16242d] dark:text-[#edf3f5]">
                Data Akun Google &amp; Izin OAuth 2.0 yang Diakses
              </h2>
              <p>
                Saat Anda masuk menggunakan akun Google, aplikasi hanya meminta izin minimal
                berikut:
              </p>
              <ul className="list-inside list-disc space-y-1.5">
                <li>
                  <strong className="text-[#16242d] dark:text-[#edf3f5]">
                    Identitas Profil Dasar (<span className="font-mono">openid email profile</span>):
                  </strong>{' '}
                  Hanya mengakses nama, alamat email, dan foto profil Google untuk menampilkan sesi
                  aktif di navbar serta identitas operator pada dokumen cetak PDF A4.
                </li>
                <li>
                  <strong className="text-[#16242d] dark:text-[#edf3f5]">
                    Akses Google Drive Terbatas (<span className="font-mono">drive.file</span>):
                  </strong>{' '}
                  Izin <span className="font-mono">https://www.googleapis.com/auth/drive.file</span>{' '}
                  bersifat ketat — aplikasi hanya dapat mengakses berkas dan folder yang dibuat
                  secara eksplisit oleh aplikasi ini di{' '}
                  <span className="font-mono">Drive Saya</span>. Aplikasi{' '}
                  <strong className="text-[#16242d] dark:text-[#edf3f5]">tidak dapat</strong> membaca,
                  mengubah, ataupun menghapus berkas pribadi lain di Google Drive Anda.
                </li>
              </ul>
            </div>
            <div className="text-right font-mono tabular-nums text-sm text-[#16242d] dark:text-[#edf3f5]">
              /0.2
            </div>
          </section>

          {/* /0.3 */}
          <section className="grid grid-cols-1 gap-4 py-7 sm:grid-cols-[1fr_72px]">
            <div className="space-y-2.5 text-xs leading-relaxed text-[#596870] dark:text-[#8fa3ad] sm:text-sm">
              <h2 className="text-base font-semibold text-[#16242d] dark:text-[#edf3f5]">
                Penyimpanan Privat &amp; Pemrosesan Citra
              </h2>
              <ul className="list-inside list-disc space-y-1.5">
                <li>
                  <strong className="text-[#16242d] dark:text-[#edf3f5]">
                    Tersimpan Privat di Google Drive Pengguna:
                  </strong>{' '}
                  Seluruh citra rontgen asli nir-kompresi dan catatan riwayat analisis (
                  <span className="font-mono">history.json</span>) disimpan langsung di akun Google
                  Drive pribadi masing-masing pengguna hanya ketika pengguna menekan tombol simpan.
                  Pengembang tidak memiliki database terpusat yang menyimpan riwayat pribadi Anda.
                </li>
                <li>
                  <strong className="text-[#16242d] dark:text-[#edf3f5]">
                    Pemrosesan Inferensi Sementara:
                  </strong>{' '}
                  Citra yang diunggah untuk analisis dikirim ke server inferensi FastAPI hanya untuk
                  diproses sementara di memori (RAM) guna menghasilkan skor probabilitas dan peta
                  Grad-CAM, tanpa disimpan permanen di server dan tanpa dibagikan ke pihak ketiga
                  mana pun.
                </li>
              </ul>
            </div>
            <div className="text-right font-mono tabular-nums text-sm text-[#16242d] dark:text-[#edf3f5]">
              /0.3
            </div>
          </section>

          {/* /0.4 */}
          <section className="grid grid-cols-1 gap-4 py-7 sm:grid-cols-[1fr_72px]">
            <div className="space-y-2 text-xs leading-relaxed text-[#596870] dark:text-[#8fa3ad] sm:text-sm">
              <h2 className="text-base font-semibold text-[#16242d] dark:text-[#edf3f5]">
                Kendali Penuh Pengguna &amp; Pencabutan Izin
              </h2>
              <p>
                Anda memegang kendali penuh atas seluruh data Anda. Anda dapat menghapus entri
                riwayat beserta berkas citra terkait kapan saja melalui halaman{' '}
                <strong className="text-[#16242d] dark:text-[#edf3f5]">Riwayat &amp; Dataset</strong>{' '}
                atau langsung dari Google Drive Anda. Anda juga dapat mencabut akses OAuth aplikasi
                kapan saja melalui pengaturan keamanan Akun Google pada{' '}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-[#16242d] underline underline-offset-4 hover:text-[#2b5945] dark:text-[#edf3f5] dark:hover:text-[#aaaaaa]"
                >
                  myaccount.google.com/permissions
                </a>
                .
              </p>
            </div>
            <div className="text-right font-mono tabular-nums text-sm text-[#16242d] dark:text-[#edf3f5]">
              /0.4
            </div>
          </section>
        </div>

        {/* Footer Disclaimer Band */}
        <footer className="mt-8 rounded-[2px] border border-[#dfd6c3] bg-[#f3eee2] p-4 text-xs text-[#596870] dark:border-[#c8a86b]/20 dark:bg-[#0c141a] dark:text-[#8fa3ad]">
          <div className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#2b5945] dark:bg-[#5bf4e6]"
            />
            <p>
              <strong className="font-semibold text-[#16242d] dark:text-[#edf3f5]">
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
