# 🌙 HB CBT Caberawit — Aplikasi Latihan & Evaluasi Ngaji Generus

[![Version](https://img.shields.io/badge/version-v1.2.0-00843D.svg)](https://github.com/hosterbytedev/hb-cbtcaberawit/releases)
[![PHP](https://img.shields.io/badge/PHP-8.1%2B-777BB4.svg)](https://www.php.net/)
[![SQLite](https://img.shields.io/badge/Database-SQLite3-003B57.svg)](https://www.sqlite.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Aplikasi **Computer Based Test (CBT)** sederhana, ringan, responsif di HP (ala Duolingo), dan **minim biaya** untuk latihan serta evaluasi mengaji **Caberawit / Generus** (jenjang PAUD/TK A–B hingga SD Kelas 1–6).

> **🌱 Semangat Proyek & Berbagi Manfaat**
> Awalnya program ini dibuat secara sederhana untuk mencoba membuat latihan soal ngaji dengan **biaya seminimal mungkin** (tanpa server mahal, cukup PHP + 1 file SQLite) dan **terdokumentasi dengan rapi**.
>
> Proyek ini **bebas dipakai, bebas dimodifikasi, dan bebas dikembangkan** oleh rekan-rekan kelompok, jamaah, TPQ, maupun tim PPG di mana pun berada. Silakan kembangkan sesuai kebutuhan generus di tempat masing-masing — **mohon tetap menyertakan tautan sumber repositori ini** sebagai bentuk apresiasi bersama:
>
> - **Sumber Repositori:** https://github.com/hosterbytedev/hb-cbtcaberawit
> - **Didukung oleh:** **Hosterbyte Dev Team** untuk perkembangan generus.

---

## ✨ Fitur Utama

### 👦👧 Untuk Santri / Caberawit (Tanpa Login)
- **Zero-Login:** Cukup buka link di HP/tablet/laptop → pilih **Kelas** → pilih/cari **Nama** → langsung kerjakan soal.
- **UI Ceria & Ramah Anak:** Font besar proporsional, tombol 3D taktil ala Duolingo, mode khusus ramah TK, dan tampilan rapi di layar HP.
- **Dukungan Arab RTL & Visual:** Mendukung tulisan Arab berharakat (`Noto Naskh Arabic`) serta gambar/ilustrasi SVG.
- **2 Mode Pengerjaan:**
  - **🌟 Mode Latihan:** Cek jawaban langsung per soal + pembahasan singkat agar santri langsung paham.
  - **📝 Mode Ulangan (CBT):** Kerjakan semua soal dulu, lalu lihat nilai akhir dan pembahasan di akhir.
- **Auto-Save Real-Time:** Progres otomatis tersimpan ke SQLite setiap klik/heartbeat. Jika HP tertutup atau internet putus sebentar, bisa langsung dilanjutkan tanpa mengulang dari awal.

### 🛡️ Panel Admin / Guru / Pengurus (Terkunci PIN)
- **🔴 Live Monitor:** Pantau santri yang sedang mengerjakan secara *real-time* (skor live, posisi soal, jumlah benar/salah, perangkat/IP, dengan tombol Play/Pause auto-refresh 5 detik).
- **📊 Rekap Nilai & Snapshot Jawaban Salah:** Filter berdasarkan kelas/santri + pencarian instan + tombol **Lihat Salah & Detail** yang tersimpan permanen (*frozen snapshot*, tidak ikut berubah meski soal diedit di kemudian hari).
- **📚 Kelola Paket Soal & Editor Soal Per Biji:** Lihat seluruh isi soal secara compact di HP & laptop (sticky search + grid 2 kolom di desktop), tambah/edit/hapus soal per biji (2–6 opsi `A–F`, lengkap dengan **upload gambar `PNG/JPG/WEBP/GIF`** atau **ilustrasi `<svg>`**), **Reset Skor per Paket Soal** (tanpa menghapus soal), atau hapus paket soal.
- **🕵️ Log Aktivitas Lengkap:** Catatan seluruh aktivitas santri maupun admin (login, gagal PIN, lihat/tambah/edit/hapus soal, upload gambar, buat paket soal, kelola siswa, reset skor, ubah suara/PIN) lengkap dengan waktu WIB, IP, dan perangkat.
- **👥 Kelola Siswa:** Tambah siswa satuan atau massal (cukup *copy-paste* daftar nama per baris).
- **➕ Tambah Soal Mudah (`Smart Paste` + `Input Manual (+ Gambar)` + `Mode JSON`):** Cukup tempel soal dari Word/WA/ChatGPT/Gemini dengan format teks biasa, JSON, atau ketik manual satu per satu dilengkapi upload foto/gambar atau tempel kode `<svg>...</svg>` + *live preview* sebelum simpan.
- **⚙️ Pengaturan:** Kontrol suara santri (default **OFF** agar kelas kondusif) & ganti PIN Admin (default: `2026`).

---

## 🧭 Alur Aplikasi & Cara Pakai

```text
[Halaman Utama]
   │
   ├──► (Santri / Caberawit — Tanpa Login)
   │       1. Pilih Kelas (TK A, TK B, SD Kelas 1–6)
   │       2. Pilih / Cari Nama Santri (atau klik "+ Nama Baru")
   │       3. Pilih Paket Soal (filter: Semua / Belum Selesai / Sudah Selesai)
   │       4. Pilih Mode Latihan / Ulangan → Kerjakan Soal (Auto-Save aktif)
   │       5. Selesai → Lihat Nilai, Bintang & Pembahasan Jawaban
   │
   └──► (Pengurus / Guru — Klik tombol "🛡️ Admin" di pojok kanan atas)
           1. Masukkan PIN Admin (default: 2026 — segera ganti di tab ⚙️ PIN)
           2. Tab 👥 Siswa  → Input daftar nama santri per kelas (bisa paste banyak sekaligus)
           3. Tab ➕ Tambah → Buat paket soal baru (Smart Paste teks/WA/AI, Input Manual + Gambar/SVG, atau JSON)
           4. Tab 🔴 Live   → Pantau pengerjaan santri secara real-time
           5. Tab 📊 Nilai  → Evaluasi hasil & cek soal mana yang paling sering salah
           6. Tab 📚 Paket Soal → Edit soal/kunci (+ gambar) jika ada typo, atau Reset Skor untuk ulangan baru
```

### Tips Penggunaan di Kelas Ngaji
1. **Ganti PIN Admin pertama kali:** Masuk ke `🛡️ Admin` → PIN default `2026` → buka tab `⚙️ PIN` → ubah ke PIN khusus pengurus (4–8 digit angka).
2. **Input Nama Santri Sekaligus:** Di tab `👥 Siswa`, pilih kelas lalu *paste* daftar nama (1 nama per baris) agar penulisan nama seragam.
3. **Buat Soal Cepat dari Buku/Catatan:** Buka tab `➕ Tambah`, klik **Copy Prompt AI**, kirim ke ChatGPT/Gemini bersama foto materi atau catatan guru, lalu tempel hasilnya di kotak Smart Paste dan klik Simpan.

---

## 🚀 Cara Implementasi (Hosting & Server Lokal)

### Kebutuhan Sistem (Sangat Ringan)
- **PHP 8.1 atau lebih baru** (disarankan PHP 8.2 / 8.3) dengan ekstensi bawaan **`pdo_sqlite`** aktif.
- **Tidak perlu MySQL / MariaDB** — database SQLite (`public/storage/caberawit.sqlite`) dibuat otomatis saat pertama kali dibuka.
- *(Opsional)* **Python 3** jika ingin mengisi data contoh awal lewat `scripts/seed_caberawit.py`.

---

### Opsi 1: Deploy di Shared Hosting (cPanel / DirectAdmin)
Cocok untuk pemakaian online bersama seluruh jamaah lewat subdomain (misal `caberawit.namakelompok.id`).

1. **Unduh / Clone repositori ini:**
   ```bash
   git clone https://github.com/hosterbytedev/hb-cbtcaberawit.git
   ```
   *(Atau klik tombol **Code → Download ZIP** di GitHub lalu ekstrak).*
2. **Siapkan folder tujuan di Hosting:**
   - Buat subdomain baru (contoh: `caberawit.domainanda.com`) atau subfolder di `public_html/caberawit`.
3. **Upload isi folder `public/`** ke direktori root subdomain/subfolder tersebut:
   - `index.php`
   - `api.php`
   - `.htaccess`
   - `assets/` (`app.js`, `style.css`, `uploads/.htaccess`)
   - `storage/` (`.htaccess`)
4. **Pastikan hak akses folder (permission):**
   - Folder `storage/` dan `assets/uploads/` harus *writable* oleh PHP (`chmod 750` atau `755`).
   - Pastikan file `storage/.htaccess` ikut ter-upload agar file database `.sqlite` dan `.secret` **tidak bisa diakses publik** dari browser.
5. **Buka di browser (`https://caberawit.domainanda.com`):**
   - File `storage/caberawit.sqlite` dan `storage/.secret` akan terbuat otomatis.
   - *(Opsional)* Jika ingin langsung mengisi 8 kelas Caberawit + 3 contoh paket evaluasi ngaji, jalankan 1x dari terminal/SSH hosting:
     ```bash
     python3 scripts/seed_caberawit.py
     ```
     *(Lalu upload `public/storage/caberawit.sqlite` ke folder `storage/` hosting jika seed dijalankan di laptop).*
6. **Login ke `🛡️ Admin`** dengan PIN default **`2026`**, lalu **segera ganti PIN** di tab `⚙️ PIN`.

---

### Opsi 2: Jalankan di Server Lokal (Laptop / PC / LAN Masjid / TPQ)
Cocok untuk uji coba gratis tanpa hosting, atau dipakai bersama lewat WiFi lokal di masjid/TPQ!

#### Cara A — Paling Cepat (PHP Built-in Server / WSL / Linux / macOS)
```bash
git clone https://github.com/hosterbytedev/hb-cbtcaberawit.git
cd hb-cbtcaberawit

# (Opsional) Isi 8 kelas & 3 contoh paket soal evaluasi ngaji:
python3 scripts/seed_caberawit.py

# Jalankan server lokal (bisa diakses dari HP lain di WiFi yang sama):
php -S 0.0.0.0:8080 -t public
```
- Akses di laptop: `http://localhost:8080`
- Akses dari HP santri di WiFi yang sama: `http://<IP-LAPTOP-ANDA>:8080` *(cek IP laptop via `ipconfig` di Windows atau `hostname -I` di Linux)*.

#### Cara B — Pakai XAMPP / Laragon (Windows)
1. Ekstrak folder proyek ini ke `C:\xampp\htdocs\caberawit` (atau `C:\laragon\www\caberawit`).
2. Pastikan di `php.ini` ekstensi `extension=pdo_sqlite` dan `extension=sqlite3` tidak dikomentari (hapus tanda `;` di depannya), lalu restart Apache.
3. Buka di browser: `http://localhost/caberawit/public/`.

---

## 🤖 Prompt AI Siap Pakai (Untuk Rekan Jamaah / Pengurus)

Jika rekan-rekan jamaah atau pengurus ingin **setup, kustomisasi, atau membuat soal** dengan bantuan AI (*ChatGPT, Gemini, Claude, Antigravity, Cursor, dll.*), silakan langsung salin prompt di bawah ini:

### 1. Prompt Setup & Kustomisasi Awal Aplikasi
```text
Saya baru mengunduh proyek open-source "HB CBT Caberawit" dari https://github.com/hosterbytedev/hb-cbtcaberawit
(stack: PHP 8.1+ Native PDO, SQLite3, Vanilla JS SPA tanpa framework).

Tolong bantu saya melakukan setup & kustomisasi untuk kelompok/TPQ kami dengan detail berikut:
- Nama TPQ / Kelompok: [ISI NAMA TPQ / KELOMPOK ANDA]
- Target deploy: [Pilih: Shared Hosting cPanel / DirectAdmin / Server Lokal XAMPP / Laragon / PHP Built-in]
- Daftar kelas yang kami gunakan: [Contoh: PAUD, TK A, TK B, SD 1-3, SD 4-6]
- Warna tema utama: [Contoh: Hijau Zamrud #00843D / Biru / tetap default]

Tugas Anda:
1. Pandu langkah instalasi step-by-step sampai aplikasi bisa dibuka di browser.
2. Bantu sesuaikan judul/branding di public/index.php dan public/assets/app.js tanpa merusak fungsi auto-save & Live Monitor.
3. Pastikan file storage/.htaccess aktif agar database SQLite aman dan ingatkan saya untuk mengganti PIN Admin default (2026).
4. Tetap pertahankan atribusi sumber https://github.com/hosterbytedev/hb-cbtcaberawit dan dukungan Hosterbyte Dev Team di footer/README.
```

### 2. Prompt Membuat Paket Soal Ngaji Baru (Siap Tempel ke Tab `➕ Tambah`)
```text
Buatkan 10 soal pilihan ganda untuk evaluasi mengaji Caberawit jenjang [ISI JENJANG: misal TK B / SD Kelas 3]
dengan materi: [ISI MATERI: misal Doa Harian, Surat Pendek, Akhlak, Tajwid Dasar, atau Pegon].

Aturan wajib:
1. Bahasa Indonesia sederhana, ceria, dan sesuai usia anak.
2. Jika ada kutipan Arab, gunakan harakat lengkap yang benar.
3. Distribusi kunci jawaban (A, B, C, D) harus bervariasi dan seimbang (jangan A semua).
4. Berikan pembahasan singkat 1 kalimat yang mendidik di setiap soal.
5. Outputkan HANYA dalam format JSON siap import ke HB CBT Caberawit seperti ini:
[
  {
    "number": 1,
    "question_text": "Teks pertanyaan...",
    "options": [
      {"key": "A", "text": "Pilihan A"},
      {"key": "B", "text": "Pilihan B"},
      {"key": "C", "text": "Pilihan C"},
      {"key": "D", "text": "Pilihan D"}
    ],
    "correct_key": "B",
    "explanation": "Pembahasan singkat..."
  }
]
```

### 3. Prompt Mengembangkan Fitur Baru oleh Developer Jamaah
```text
Saya sedang mengembangkan proyek HB CBT Caberawit (https://github.com/hosterbytedev/hb-cbtcaberawit)
yang memakai PHP 8.1+ Native PDO + SQLite3 (WAL + busy_timeout=5000) + Vanilla JS SPA.

Saya ingin menambahkan fitur: [JELASKAN FITUR BARU, misal: Export Rekap Nilai ke CSV/Excel / Cetak Sertifikat Santri / Filter Tanggal].

Aturan pengembangan:
1. Pertahankan kesederhanaan arsitektur (tanpa build step berat/Node bundler agar tetap mudah di-upload ke shared hosting murah).
2. Jangan merusak kompatibilitas database SQLite yang sudah ada (gunakan migrasi non-destruktif di initSchema()).
3. Jangan memecah proteksi keamanan (PIN Admin HMAC-SHA256, sanitasi input/SVG, dan proteksi .htaccess).
4. Setelah selesai, bantu update CHANGELOG.md, naikkan cache-buster $v di public/index.php, dan buatkan perintah git tag versi SemVer berikutnya.
```

---

## 🏷️ Panduan Versioning & Git Tag (Untuk Kontributor)

Setiap ada penambahan fitur baru atau perbaikan bug, mohon selalu perbarui **`CHANGELOG.md`** dan buat **Git Tag** mengikuti Semantic Versioning (`vMAJOR.MINOR.PATCH`):

```bash
# Contoh setelah menambah fitur baru (v1.0.0 -> v1.1.0):
git add .
git commit -m "feat: deskripsi singkat fitur baru"
git tag -a v1.1.0 -m "Release v1.1.0 - Deskripsi singkat fitur baru"
git push origin main
git push origin v1.1.0
```

- Gunakan `v1.0.x` (PATCH) untuk perbaikan bug / perbaikan teks / dokumentasi.
- Gunakan `v1.x.0` (MINOR) untuk penambahan fitur baru.
- Gunakan `v2.0.0` (MAJOR) jika ada perubahan struktur besar yang tidak kompatibel ke belakang.

---

## 📂 Struktur Proyek

```text
hb-cbtcaberawit/
├── public/                     # Folder yang di-upload ke hosting / web root
│   ├── index.php               # Entry point HTML & cache-buster versi aset ($v)
│   ├── api.php                 # Backend REST API (PHP Native PDO + SQLite3)
│   ├── .htaccess               # Security headers & routing rules
│   ├── assets/
│   │   ├── app.js              # Frontend SPA (Santri + Panel Admin)
│   │   ├── style.css           # Styling responsif mobile-first ala Duolingo
│   │   └── uploads/            # Folder gambar soal (dilindungi .htaccess)
│   └── storage/
│       └── .htaccess           # Blokir akses publik ke .sqlite & .secret
├── scripts/
│   └── seed_caberawit.py       # Skrip opsional seed 8 kelas & 3 contoh paket soal
├── CHANGELOG.md                # Catatan rilis tiap versi
├── LICENSE                     # Lisensi MIT
└── README.md                   # Dokumentasi utama ini
```

---

## 🤝 Lisensi, Kontribusi & Dukungan

- **Lisensi:** [MIT License](LICENSE) — bebas dipakai, dimodifikasi, dan disebarluaskan untuk kepentingan pendidikan generus/jamaah.
- **Sumber Resource:** https://github.com/hosterbytedev/hb-cbtcaberawit
- **Didukung oleh:** **Hosterbyte Dev Team** — *semoga bermanfaat bagi perkembangan generus yang alim-faqih, berakhlakul karimah, dan mandiri.*
