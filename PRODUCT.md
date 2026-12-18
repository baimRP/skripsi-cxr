# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Pengguna Utama (Ganda):**
  1. **Peneliti & Dosen Penguji:** Mahasiswa skripsi, dosen pembimbing, dan dosen penguji yang melakukan demo sidang, audit visual Grad-CAM, evaluasi komparatif 3 arsitektur CNN (MobileNetV2, ResNet-50, VGG-16), serta dokumentasi/cetak laporan Bab IV pada laptop 1366×768 maupun layar 1920×1080.
  2. **Pengguna Umum (Penapisan Awal):** Pengguna non-spesialis yang mengunggah citra rontgen dada frontal untuk memperoleh ringkasan awal (second opinion) yang mudah dipahami beserta anjuran konsultasi dokter spesialis radiologi.

## Product Purpose

Menyediakan workstation web penapisan awal (second opinion) citra rontgen dada (Chest X-Ray / CXR) frontal grayscale ke dalam 3 kelas (`Normal`, `Pneumonia`, `Tuberkulosis`) menggunakan 3 arsitektur CNN terlatih dengan penjelasan visual Grad-CAM interaktif, pengarsipan citra asli nir-kompresi ke Google Drive pribadi pengguna, dan eksplorasi katalog 661 dataset uji publik. Keberhasilan redesign diukur dari kejelasan seluruh alur 5 halaman, pemisahan bacaan awam vs audit teknis yang tidak membingungkan, kepatuhan etika klinis-ilmiah, serta kesiapan tangkapan layar dan cetak laporan PDF A4 portrait.

## Positioning

Membandingkan tiga paradigma CNN (MobileNetV2, ResNet-50, VGG-16) secara serentak pada runtime ONNX ringan dengan audit visual Grad-CAM interaktif di sisi klien (tirai geser, windowing kecerahan/kontras/invert, ambang fokus area panas berbasis kanvas, zoom fleksibel berbasis posisi kursor), dipadukan dengan kedaulatan arsip citra asli nir-kompresi langsung di folder Google Drive pribadi pengguna dan inspeksi langsung 661 citra uji Kaggle publik.

## Operating Context

- Aplikasi web responsif (mobile, tablet, laptop 1366×768, desktop 1920×1080) yang berjalan dengan backend FastAPI ONNX Runtime dan autentikasi Google Identity Services OAuth2 (`openid email profile https://www.googleapis.com/auth/drive.file`).
- Digunakan secara aktif dalam skenario demo langsung sidang skripsi, peninjauan batch banyak citra CXR secara berurutan, pencarian arsip kasus berbasis folder Google Drive, serta pencetakan laporan hasil ke format kertas A4 portrait (`window.print()`).

## Capabilities and Constraints

- **5 Rute Wajib Tetap Utuh 100%:**
  1. `/login` — Autentikasi akun Google dengan penjelasan transparan privasi Drive & tautan ke `/privacy`.
  2. `/privacy` — Halaman kebijakan privasi publik yang dapat diakses tanpa login.
  3. `/analisis` — Unggah banyak citra CXR berurutan (antrian), pemilih Mode Model Tunggal (MobileNetV2/ResNet-50/VGG-16) vs Bandingkan 3 Model, input Kode Kasus & Catatan Klinis, tombol popup Riwayat Sesi (dengan simpan Drive satuan/massal), Radiology Viewer Grad-CAM interaktif + Lightbox, tampilan hasil bertab (Audit Visual Grad-CAM, Probabilitas & Trade-Off, Laporan Lengkap), tombol simpan manual ke folder Google Drive (dengan modal pilih/buat folder), dan tombol Cetak / Simpan PDF A4.
  4. `/riwayat` — Dua tab: (a) *Histori Saya* (Google Drive pribadi dengan kolom folder, filter kelas/folder/ditandai, pencarian awalan kata lintas seluruh kolom, modal edit termasuk pemindahan folder Drive, hapus satuan/massal, ekspor cadangan CSV/JSON untuk semua atau baris terpilih, inspeksi citra asli); (b) *Dataset Uji Default* (661 citra uji Kaggle berpaginasi, filter ground truth/prediksi/status, inspeksi citra asli, salin anti-duplikasi ke Drive pribadi).
  5. `/ringkasan` — Dasbor statistik nyata dengan sakelar sumber (*Dataset Uji Default* vs *Histori Saya*), kartu distribusi kelas & rata-rata latensi yang dapat diklik untuk membuka modal rincian per model, serta tabel spesifikasi 3 arsitektur CNN.
- **Integritas Teknis:** Tidak mengubah kontrak API backend (`/api/health`, `/api/predict`, `/api/default-dataset`, `/api/drive-image/{file_id}`, `/api/analyze-drive-file`), bobot model ONNX, maupun pra-validasi citra non-CXR.
- **Konvensi Bahasa & Numerik:** Seluruh antarmuka berbahasa Indonesia konsisten; seluruh angka desimal wajib menggunakan pemisah koma bahasa Indonesia (contoh: `99,98%`, `34,76 ms`, `8,73 MB`) dengan perataan angka tabular (`tabular-nums`).
- **Disclaimer Medis Permanen:** Wajib tampil jelas bahwa sistem hanya alat bantu penapisan awal penelitian dan bukan pengganti diagnosis dokter spesialis radiologi.
- **Dukungan Dual-Mode:** Mempertahankan sakelar tema Mode Terang dan Mode Gelap di seluruh halaman serta laporan cetak A4 yang selalu bersih pada latar putih.

## Brand Commitments

- Tidak ada komitmen identitas visual lama dari `UI_GUIDELINES.md` yang mengikat; bahasa visual dapat dirancang ulang sepenuhnya dari nol.
- Tetap mematuhi etika komunikasi klinis-ilmiah: bebas bahasa promosi AI berlebihan, bebas dekorasi sensasional/emoji, dan mempertahankan wadah baca gelap kontras tinggi khusus untuk citra rontgen CXR dan peta Grad-CAM.

## Evidence on Hand

- `SPEC_SKRIPSI.md` — Spesifikasi 3 arsitektur CNN, pra-pemrosesan 224×224 ImageNet Normalize, target layer Grad-CAM, dan kelas klasifikasi.
- `backend/data/kaggle_test_manifest.json` — 661 data hasil evaluasi nyata partisi uji Kaggle (220 Normal, 220 Pneumonia, 221 Tuberkulosis) dengan probabilitas dan latensi asli 3 model.
- `frontend/src/` & `backend/` — Implementasi fungsional penuh yang sedang berjalan dan siap deploy.
- **Ketidakhadiran (jangan difabrikasi):** Tidak ada testimoni dokter, sertifikasi alat kesehatan resmi (Kemenkes/FDA), atau angka benchmark di luar hasil inferensi nyata.

## Product Principles

- **Transparansi Ilmiah:** Sajikan probabilitas, kesepakatan model, trade-off efisiensi, dan area fokus Grad-CAM secara jujur tanpa melebih-lebihkan kepastian sistem.
- **Keterbacaan Berlapis:** Pisahkan ringkasan awam yang tenang dari bukti teknis peneliti sehingga kedua kelompok pengguna langsung menemukan informasi yang mereka butuhkan.
- **Kedaulatan Arsip Pengguna:** Penyimpanan ke Google Drive selalu dipicu secara sadar oleh pengguna ke folder pilihan mereka dengan berkas citra asli tanpa kompresi.
- **Presisi Operasional & Cetak:** Setiap kontrol interaktif mudah dijangkau dari ponsel hingga layar sidang 1366×768 dan tercetak utuh tanpa terpotong pada kertas A4 portrait.

## Accessibility & Inclusion

- Kontras teks memenuhi WCAG AA (>= 4,5:1) di Mode Terang maupun Mode Gelap, termasuk pada status hover, focus, active, dan disabled.
- Target sentuh minimum ramah perangkat sentuh, indikator fokus keyboard jelas pada seluruh elemen interaktif, serta kompatibilitas pembacaan di ruang terang maupun ruang baca radiologi redup.
