# Pedoman Desain Antarmuka (Clinical Precision — Zero AI Slop)

## 1. Filosofi Visual
Rancang antarmuka menyerupai perangkat lunak workstation radiologi klinis modern (kelas PACS/DICOM) dan alat riset medis: bersih, tenang, presisi, hidup secara interaktif, dan mudah dipindai mata dalam sekali lihat.

## 2. Cakupan Halaman Aplikasi
Aplikasi terdiri atas 4 halaman terstruktur dengan autentikasi Google dan penyimpanan histori privat:
- `/login`: Halaman autentikasi 2 kolom dengan Google Identity Services (OAuth 2.0 scope `drive.file`) serta penjelasan transparan bahwa arsip histori disimpan secara privat di Google Drive pengguna.
- `/analisis`: Ruang kerja utama klasifikasi CXR & Radiology Viewer Grad-CAM interaktif (Windowing kecerahan/kontras/invert, Fokus Area Panas, Tirai Geser, Zoom, Lightbox, hasil bertab, serta cetak laporan A4).
- `/riwayat`: Pengelolaan arsip 2 tab — **Histori Saya** (tersimpan langsung di folder pilihan pengguna pada Google Drive pribadi dengan citra asli tanpa kompresi) dan **Dataset Uji Default** (katalog 661 citra partisi test Kaggle dari Google Drive publik).
- `/ringkasan`: Dasbor statistik nyata (beralih antara Dataset Uji Default dan Histori Saya) serta spesifikasi teknis 3 arsitektur CNN.

## 3. Sistem Warna (Light Mode Klinis & Radiology Dark)
- **Light Mode (Default):**
  - Latar kanvas utama: `#EEF2F7` dengan pola titik mikro halus (`radial-gradient` dot-grid) dan sapuan atmosfer klinis sangat lembut (`#E0F2FE` / `#CCFBF1` opasitas rendah) di sudut atas.
  - Permukaan kartu/panel: `#FFFFFF` dengan garis tepi tajam `1px solid #E2E8F0` dan bayangan halus.
  - Teks utama: `#0F172A` (Slate 900); teks sekunder: `#475569` (Slate 600).
- **Radiology Dark Mode (PACS Dark — Toggle di Navbar):**
  - Latar kanvas: `#070B14`; permukaan kartu: `#0F172A`; garis tepi: `#1E293B`; teks utama: `#F1F5F9`.
- **Pasangan Aksen Profesional:**
  - Aksen utama (tombol aksi & elemen primer): `#0F4C81` (Deep Clinical Blue)
  - Aksen interaktif sekunder (tab aktif, indikator efisiensi, highlight navigasi): `#0D9488` (Medical Teal)
- **Warna Status Semantik (lembut, tidak mencolok):**
  - Normal: latar `#ECFDF5`, teks `#065F46`, border `#A7F3D0`
  - Pneumonia: latar `#FFFBEB`, teks `#92400E`, border `#FDE68A`
  - Tuberkulosis: latar `#FEF2F2`, teks `#991B1B`, border `#FECACA`
- **Area tampilan citra CXR & Grad-CAM:** wadah gelap netral `#0B1120` agar kontras radiografi dan peta panas tetap akurat secara klinis.

## 4. Tipografi dan Tata Letak
- Gunakan font sans-serif bersih (`Inter`) untuk UI dan `JetBrains Mono` / `tabular-nums` untuk seluruh angka probabilitas (%), latensi (ms), dan ukuran bobot (MB) dengan pemisah koma desimal bahasa Indonesia (`99,98%`, `34,76 ms`, `8,73 MB`).
- Batasi lebar konten utama maksimal `1200px`, rata tengah, dengan ruang kosong (whitespace) yang lega dan responsif penuh (mobile, tablet, laptop `1366×768`, desktop `1920×1080`).
- Hindari hero section pemasaran raksasa; halaman langsung siap pakai (*workspace-first*) dengan navbar bersih tanpa badge teknis yang tidak perlu (tampilkan peringatan hanya jika backend offline).

## 5. Daftar Larangan Keras (Anti-AI-Slop)
DILARANG menggunakan elemen berikut:
- Gradien ungu/biru/pink neon, glassmorphism berlebihan, atau efek cahaya (glow).
- Ikon dekoratif generik seperti Sparkles, Brain, Rocket, Magic Wand, atau emoji pada label/tombol. Gunakan ikon fungsional tipis (`lucide-react`, strokeWidth 1.75) secukupnya saja.
- Kata-kata pemasaran/klise AI di UI ("Revolusioner", "Canggih", "Berbasis AI Terdepan", "Solusi Holistik", "Akurasi Sempurna"). Gunakan bahasa Indonesia yang lugas, netral, dan ilmiah.
- Komponen palsu/dummy (grafik statistik palsu atau riwayat dummy yang tidak berasal dari inferensi nyata / dataset uji asli).
