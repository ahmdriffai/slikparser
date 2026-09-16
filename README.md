# 🏛️ SLIK OJK (iDeb) Analyzer & Parser — BPR Edition

> **Aplikasi Analisis & Ekstraksi Dokumen SLIK OJK (iDeb) untuk Account Officer (AO), Analis Kredit, dan Komite Kredit BPR.**  
> *Ekstraksi Otomatis dalam Hitungan Detik • 100% Pemrosesan Offline di Browser Lokal • Privasi Terjamin (Kepatuhan Regulasi OJK & UU PDP).*

---

## 📌 Sekilas Aplikasi

Membaca dokumen iDeb (Informasi Debitur) SLIK OJK yang memiliki puluhan lembar tabel sering kali menyita waktu tim kredit:
1. Menghitung manual total baki debet dan plafon dari berbagai bank/lembaga keuangan.
2. Memeriksa riwayat keterlambatan pembayaran (*Days Past Due* / DPD) dan kolektibilitas 12 bulan terakhir.
3. Menghitung rasio kapasitas angsuran bulanan (*Debt Service Ratio* / DSR).
4. Menyusun rekapitulasi fasilitas kredit ke lembar nota analisa komite.

**SLIK OJK Analyzer & Parser** hadir untuk mengotomatisasi seluruh proses tersebut secara instan, akurat, dan dapat langsung diekspor ke Excel maupun dicetak menjadi lembar resume resmi.

---

## 🚀 Fitur Unggulan

- ⚡ **Ekstraksi PDF 100% Offline:** Berkas PDF iDeb diproses langsung di memori browser pengguna (*client-side*). Tidak ada data yang diunggah ke server eksternal, sehingga menjamin kerahasiaan data nasabah.
- 👤 **Identifikasi Data Pokok Debitur:** Menampilkan Nama, NIK, Tempat/Tgl Lahir, Usia, Status Perkawinan, Pekerjaan, Alamat Domisili, dan Nama Gadis Ibu Kandung secara terstruktur.
- 💰 **Executive Metric Cards:**
  - Total Baki Debet berjalan.
  - Total Plafon Pinjaman.
  - Estimasi Total Angsuran per Bulan (dengan indikator perkiraan wajar).
  - Jumlah Lembaga dan Rekening Aktif.
- 🚦 **Deteksi Risiko Kolektibilitas Terburuk:**
  - Mengidentifikasi status Kol 1 hingga Kol 5 beserta catatan hari tunggakan (DPD).
  - Matriks visual riwayat pembayaran 12 bulan terakhir.
  - Ringkasan rekomendasi awal persetujuan komite (Layak / Pertimbangan Khusus / Risiko Tinggi).
- 🏢 **Kategorisasi Lembaga Keuangan (LJK):**
  - Bank Umum / BUMN
  - BPR / BPRS
  - Lembaga Pembiayaan (Multifinance / Leasing)
  - Fintech Lending / Paylater
- 🔄 **Simulator Take-Over Kredit:**
  - Pilih fasilitas kredit berjalan yang direncanakan untuk dilunasi/diambil alih (*take-over*).
  - Sistem otomatis menghitung total dana pelunasan dan mengalkulasi ulang beban angsuran debitur secara real-time.
- 🧮 **Kalkulator DSR & Kapasitas Angsuran Baru:**
  - Masukkan pendapatan bulanan dan rencana pinjaman baru di BPR.
  - Menghitung DSR eksisting, DSR usulan baru, sisa kapasitas angsuran, serta batas maksimal plafon pinjaman baru.
- 🔒 **Mode Privasi (Sensor Identitas):**
  - Tombol 1-klik untuk menyamarkan Nama dan NIK saat presentasi di proyektor atau membagikan tangkapan layar (*screenshot*).
- 📊 **Ekspor Excel (.xlsx) Multi-Sheet:**
  - Menghasilkan buku kerja Excel profesional 4 sheet (*Nota Analisa Komite*, *Fasilitas Aktif*, *Riwayat Lunas*, dan *Kamus Kriteria OJK*) lengkap dengan format angka asli dan *freeze panes*.
- 🖨️ **Cetak Lembar Resume Analisa (Landscape A4):**
  - Format cetak rapi dengan kop dokumen resmi BPR, tabel evaluasi kredit, dan kolom tanda tangan berjenjang (AO, Analis Kredit, Kabag Kredit, dan Direksi).
- 📖 **Kamus Istilah SLIK Terintegrasi:**
  - Halaman referensi lengkap yang menjelaskan definisi DPD, kriteria Kol 1–5, rumus DSR, jenis suku bunga, dan dasar hukum regulasi OJK.

---

## 💻 Kebutuhan Sistem (System Requirements)

Aplikasi ini sangat ringan (*portable*) dan tidak memerlukan instalasi perangkat lunak khusus:

| Kategori | Spesifikasi Minimum | Rekomendasi |
|---|---|---|
| **Sistem Operasi** | Windows 7 / 8 / 10 / 11, macOS, Linux | Windows 10 / 11 |
| **Web Browser** | Google Chrome, Microsoft Edge, Mozilla Firefox, Opera, atau Brave | Versi terbaru |
| **RAM** | 2 GB | 4 GB atau lebih (ideal untuk PDF tebal) |
| **Penyimpanan** | ~5 MB | Ruang bebas standar |
| **Database** | **Tidak Perlu** (Bebas instalasi database) | - |
| **Koneksi Internet** | **100% Offline** (Seluruh library terpasang lokal) | - |
| **Aplikasi Tambahan** | Microsoft Excel / WPS Office (untuk membuka hasil ekspor) | Excel 2016+ |

---

## 📖 Panduan Penggunaan

### 1. Membuka Aplikasi

Pilih salah satu cara yang paling nyaman di komputer Anda:

- **Cara A (Melalui XAMPP Apache):**
  1. Buka **XAMPP Control Panel**.
  2. Klik **Start** pada modul **Apache** (modul MySQL tidak perlu dijalankan).
  3. Buka browser dan akses URL:
     ```
     http://localhost/slikparser
     ```
- **Cara B (Langsung Tanpa Server):**
  1. Buka folder `c:\xampp-php8\htdocs\slikparser\` di File Explorer.
  2. Klik dua kali file **`index.html`** untuk langsung membukanya di browser.

---

### 2. Memulai Analisis Dokumen

1. **Unggah Berkas PDF Asli:**
   - Tarik (*drag & drop*) file PDF iDeb SLIK ke kotak area unggah, atau klik tombol **"Pilih dokumen PDF"**.
   - Sistem akan memproses dan mengekstrak seluruh data dalam ~1–3 detik.
2. **Uji Coba Cepat (Tanpa File Asli):**
   - Klik tombol **"Coba data simulasi"** pada panel kanan untuk langsung melihat simulasi tampilan hasil analisis.
   - Atau klik **"Unduh File PDF Sampel OJK"** untuk mendapatkan berkas PDF contoh resmi yang siap diunggah ulang ke sistem.

---

### 3. Pengaturan Identitas & Kop Profil BPR

Untuk menyesuaikan nama BPR, alamat kantor, kontak, dan nama pejabat komite pada lembar cetak PDF maupun file Excel:
- Klik tombol **"Profil BPR"** di bilah atas (*topbar*) atau klik kartu **Ruang Kerja BPR** di bilah sisi (*sidebar*).
- Isi data resmi kantor BPR Anda (Nama BPR, Alamat, Kota, No. Telepon, Keterangan Pengawasan OJK, serta nama pejabat kredit jika diperlukan).
- Klik **"Simpan Profil"**. Data otomatis tersimpan di peramban dan langsung diterapkan ke seluruh kop cetak dokumen resmi dan ekspor Excel.
- Bila ingin mengatur profil baku secara sentral untuk seluruh jaringan kantor intranet/server XAMPP, ubah nilai `window.BPR_DEFAULT_CONFIG` di berkas `js/config.js`.

---

### 4. Membaca Hasil & Menggunakan Fitur Analisis

- **Profil & Rekomendasi Awal:** Periksa data debitur pada kartu profil dan tinjau status risiko kolektibilitas terburuk.
- **Tabel Fasilitas Kredit:** Tinjau rincian setiap fasilitas (Bank Umum, BPR, Multifinance, Paylater), suku bunga, baki debet, serta matriks kolektibilitas 12 bulan terakhir.
- **Simulasi Take-Over:** Centang kotak pilihan pada fasilitas yang ingin di-takeover untuk melihat penurunan beban kewajiban angsuran.
- **Kalkulator DSR:** Masukkan nilai penghasilan debitur, rencana plafon baru BPR, suku bunga, dan tenor pada kartu kalkulator untuk melihat kapasitas pinjaman maksimal.

---

### 5. Ekspor dan Pencetakan

- **Export Excel:** Klik tombol **"Export Excel"** di sudut kanan atas untuk mengunduh laporan berformat `.xlsx` yang siap dilampirkan ke berkas komite kredit.
- **Cetak Nota Analisa:** Klik tombol **"Cetak"** untuk mencetak resume analisa ke printer fisik atau menyimpannya sebagai file PDF cetak (disarankan menggunakan orientasi *Landscape* pada dialog cetak browser).

---

## 📁 Struktur Berkas

```
slikparser/
├── index.html              # Antarmuka dashboard utama
├── kamus.html              # Halaman kamus istilah & regulasi SLIK OJK
├── README.md               # Panduan teknis & dokumentasi penggunaan
├── css/
│   ├── custom.css          # Styling kustom, badge kolektibilitas & dropzone
│   ├── premium.css         # Desain antarmuka modern & tata letak nota cetak
│   └── utilities.css       # Utilitas tata letak responsif
├── js/
│   ├── app.js              # Controller utama aplikasi & interaksi antarmuka
│   ├── config.js           # Konfigurasi baku & pengelola profil identitas BPR
│   ├── exporter.js         # Engine ekspor Excel multi-sheet (ExcelJS) & cetak
│   ├── sample_data.js      # Data profil simulasi fiktif untuk uji coba cepat
│   ├── slik_analyzer.js    # Perhitungan keuangan, logika DSR, & agregasi LJK
│   ├── slik_parser.js      # Engine ekstraksi data dari file PDF SLIK (PDF.js)
│   └── ui.js               # Pengaturan format mata uang, tanggal, & helper DOM
├── sample/
│   └── CONTOH_DOKUMEN_SLIK_OJK_RESMI.pdf  # Berkas PDF sampel resmi untuk demo
└── vendor/
    ├── exceljs.min.js      # Library pembuat file Excel multi-sheet terformat
    ├── pdf.min.js          # Library pembaca dokumen PDF lokal
    ├── pdf.worker.min.js   # Background worker PDF.js
    ├── xlsx.full.min.js    # SheetJS XLSX offline helper
    └── cmaps/              # Karakter font CMap untuk pembacaan PDF
```

---

## 🔒 Privasi Data & Keamanan

- **Zero-Cloud Architecture:** Seluruh pemrosesan dokumen PDF dijalankan secara lokal di peramban web (*browser sandbox*). Tidak ada data debitur, NIK, maupun riwayat kredit yang dikirim ke internet atau server pihak ketiga mana pun.
- **Kepatuhan Regulasi:** Membantu menjaga kerahasiaan informasi perbankan sesuai dengan ketentuan kerahasiaan data nasabah dan Undang-Undang Perlindungan Data Pribadi (UU PDP).

---

*Dokumentasi ini disusun untuk mempermudah penggunaan aplikasi di lingkungan operasional kantor BPR/BPRS.*
