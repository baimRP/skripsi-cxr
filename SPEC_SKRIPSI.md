# Spesifikasi Teknis Purwarupa Web Klasifikasi CXR (Skripsi)

## 1. Konteks Penelitian
Aplikasi web ini adalah purwarupa sistem pendukung keputusan klinis awal (second opinion) untuk mengklasifikasikan citra rontgen dada (Chest X-Ray / CXR) digital frontal (AP/PA) pasien dewasa ke dalam 3 kelas:
- 0: Normal
- 1: Pneumonia
- 2: Tuberkulosis
(Catatan: Sesuaikan urutan indeks di atas jika urutan folder Kaggle berbeda.)

Sistem membandingkan 3 paradigma arsitektur CNN berbasis transfer learning end-to-end (two-stage fine-tuning) yang sudah dilatih pada 4.401 citra seimbang (RSNA, TBX11K, TB Chest X-Ray Database). Hasil uji statistik McNemar menunjukkan ketiga arsitektur setara secara statistik (p > 0,05), sehingga efisiensi komputasi dan kemudahan interpretasi visual menjadi nilai utama sistem.

## 2. Arsitektur, Bobot, dan Target Layer Grad-CAM
Seluruh bobot tersimpan di `backend/weights/`. Modifikasi classifier head dan target layer Grad-CAM WAJIB mengikuti ketentuan berikut:

1. **VGG-16** (`best_vgg16.pth`)
   - Paradigma: Plain Deep Network
   - Modifikasi akhir: `model.classifier[6] = nn.Linear(4096, 3)`
   - Target layer Grad-CAM: `model.features[-3]` (Conv2d terakhir sebelum MaxPool akhir)

2. **ResNet-50** (`best_resnet50.pth`)
   - Paradigma: Deep Residual Learning
   - Modifikasi akhir: `model.fc = nn.Linear(2048, 3)`
   - Target layer Grad-CAM: `model.layer4[-1]` (Blok residual bottleneck terakhir)

3. **MobileNetV2** (`best_mobilenetv2.pth`)
   - Paradigma: Inverted Residual Lightweight
   - Modifikasi akhir: `model.classifier[1] = nn.Linear(1280, 3)`
   - Target layer Grad-CAM: `model.features[-1]` (Blok konvolusi akhir sebelum pooling)

## 3. Pipeline Pra-pemrosesan Inferensi (WAJIB PERSIS)
Tidak boleh ada augmentasi atau cropping saat inferensi:
1. Konversi citra unggahan (.png / .jpg) ke 3 kanal RGB (`image.convert("RGB")`).
2. Resize langsung ke `224 x 224` piksel (`transforms.Resize((224, 224))`).
3. Konversi ke tensor skala `[0, 1]` (`transforms.ToTensor()`).
4. Normalisasi standar ImageNet:
   - `mean = [0.485, 0.456, 0.406]`
   - `std = [0.229, 0.224, 0.225]`

## 4. Kebutuhan Fungsional Web (Halaman Terpadu Awam & Peneliti)
- **Unggah Citra:** Menerima citra CXR frontal `.png` / `.jpg` (drag-and-drop atau file picker), lengkap dengan pratinjau gambar asli dan validasi format/ukuran berkas.
- **Mode Analisis:**
  - Mode Tunggal: Pilih salah satu model (default: MobileNetV2 karena paling efisien).
  - Mode Komparasi 3 Model: Menjalankan VGG-16, ResNet-50, dan MobileNetV2 secara berurutan pada citra yang sama untuk membandingkan prediksi, probabilitas, latensi, dan peta Grad-CAM berdampingan.
- **Keluaran Terpadu pada Satu Halaman Hasil:**
  1. **Ringkasan Pengguna Awam:** Label kelas hasil prediksi, tingkat keyakinan utama, dan penjelasan singkat berbahasa Indonesia sederhana (tidak menakut-nakuti, mudah dipahami orang non-medis) mengenai arti hasil dan saran langkah lanjut berkonsultasi ke dokter.
  2. **Panel Teknis Peneliti:** Distribusi probabilitas Softmax ketiga kelas (Normal, Pneumonia, Tuberkulosis) dalam persen 2 desimal, latensi inferensi dalam milidetik (`ms`), informasi jumlah parameter/ukuran model, dan status konsensus antar-model (pada mode komparasi).
  3. **Visualisasi Grad-CAM Interaktif:** Tampilkan citra asli berdampingan dengan citra overlay Grad-CAM (atau dilengkapi slider opasitas heatmap 0%–100%) beserta legenda warna aktivasi (biru = fokus rendah, merah = fokus tinggi) untuk memverifikasi fokus pada parenkim paru.
  4. **Disclaimer Medis Wajib:** Tampilkan banner permanen yang jelas bahwa sistem hanya berfungsi sebagai alat bantu penapisan awal (second opinion) dan tidak menggantikan diagnosis klinis dokter spesialis radiologi.