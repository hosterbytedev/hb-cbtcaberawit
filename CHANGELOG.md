# Changelog — HB CBT Caberawit

Semua perubahan penting pada proyek ini dicatat di berkas ini.
Format mengacu pada [Keep a Changelog](https://keepachangelog.com/id/1.0.0/) dan penomoran versi mengikuti [Semantic Versioning (SemVer)](https://semver.org/):
- **`vMAJOR.MINOR.PATCH`**
  - `MAJOR`: perubahan arsitektur besar / breaking change.
  - `MINOR`: penambahan fitur baru yang kompatibel ke belakang (contoh: `v1.0.0` → `v1.1.0`).
  - `PATCH`: perbaikan bug, hardening, atau update dokumentasi minor (contoh: `v1.0.0` → `v1.0.1`).

---

## [v1.2.0] - 2026-11-30

### Ditambahkan
- **Endpoint Upload Gambar Soal (`admin_upload_image`)**:
  - Admin kini dapat mengunggah gambar soal (`PNG/JPG/WEBP/GIF`, maks. 3 MB, validasi `finfo` MIME server-side) ke `assets/uploads/`, otomatis tercatat dalam `activity_logs` (`admin_upload_image`).
- **Mode Input Soal Manual (+ Gambar / SVG) pada Tab `➕ Tambah`**:
  - Menambahkan sub-tab **`✍️ Input Manual (+ Gambar)`** berdampingan dengan *Smart Paste* dan *Mode JSON* untuk mengetik soal satu per satu, mengunggah foto/gambar atau menempel kode `<svg>...</svg>` dengan *live preview*, memilih 2–6 pilihan jawaban (`A–F`), serta mengatur kunci & pembahasan.
  - Mode JSON dan *live preview* kini ikut mendukung & menampilkan `question_visual`.
- **Upload, Edit & Hapus Visual pada Editor Soal Per Biji (`admin_edit_question`, `openQuestionBankModal`)**:
  - Admin dapat menambah, mengganti, maupun menghapus gambar/SVG pada masing-masing soal per biji secara langsung.

### Diperbarui
- **Penyeragaman Label UI `"Paket Soal"`**: Menyelaraskan seluruh label UI `"Paket"` menjadi **`"Paket Soal"`** di beranda kelas, daftar paket soal santri, halaman hasil, dan Panel Admin (`+ Paket Soal`, tab `Paket Soal`, modal editor).

## [v1.1.0] - 2026-11-30

### Ditambahkan
- **Tampilan Bank Soal Compact & Responsif (Tab `📚 Paket` → `📖 Lihat Soal`)**:
  - Header modal *sticky* lengkap dengan nama kelas/paket, jumlah soal, kotak **Cari nomor atau kata soal**, dan tombol **`➕ Tambah Soal`**.
  - Grid pilihan jawaban **2 kolom di laptop/tablet** dan **1 kolom compact di HP**, disertai badge nomor soal (`#1`), badge kunci hijau (`Kunci: X`), gambar/SVG terukur, dan ringkasan pembahasan.
- **CRUD Soal Per Biji (`admin_add_question`, `admin_edit_question`, `admin_delete_question`)**:
  - Bisa tambah, edit, maupun hapus 1 soal langsung dari modal tanpa harus membuat ulang paket.
  - Mendukung 2 sampai 6 pilihan jawaban (`A–F`), penomoran ulang otomatis `1..N` saat soal dihapus, serta banner peringatan & blokir aman (`HTTP 409`) jika masih ada draft pengerjaan santri yang aktif.
  - Otomatis melakukan *freeze* `review_snapshot_json` pada riwayat nilai yang sudah masuk sebelum soal/kunci diubah.
- **Audit Log Aktivitas Lengkap (`activity_logs`)**:
  - Seluruh aksi Panel Admin kini tercatat rapi lengkap dengan waktu WIB, IP, perangkat, kelas, materi, dan detail (`admin_login`, `admin_login_fail`, `admin_view_questions`, `admin_add_question`, `admin_edit_question`, `admin_delete_question`, `admin_create_exam`, `admin_add_students`, `admin_delete`, `admin_reset`, `admin_setting`, `admin_change_pin`).

### Diperbaiki
- **Transaksi PDO PHP 8.3 pada Editor Soal**: Mengganti `BEGIN IMMEDIATE` mentah menjadi `$pdo->beginTransaction()` agar tidak memicu error `There is no active transaction` saat menyimpan/rollback perubahan soal.
- **Toleransi Status Aktif Live Monitor (`admin_live`)**: Menyamakan aturan deteksi aktif (≤ 90 detik saat `active`, serta *grace period* 30 detik untuk fluktuasi *visibility* HP) dengan CBT-3R (`v=20261130-02`).

## [v1.0.0] - 2026-11-30

### Ditambahkan
- **Aplikasi CBT Caberawit (Zero-Login untuk Santri)** berbasis PHP 8.1+ Native PDO + SQLite3 + Vanilla SPA responsif (mobile-first, ala Duolingo).
- **8 Kelas Caberawit bawaan** (`TK A`, `TK B`, `SD Kelas 1` s/d `SD Kelas 6`) dengan nuansa hijau zamrud & mode tampilan ramah TK.
- **2 Mode Pengerjaan**: Mode Latihan (cek langsung + pembahasan) dan Mode Ulangan (CBT), mendukung teks Arab RTL berharakat (`Noto Naskh Arabic`), gambar/SVG, acak urutan soal, serta **Auto-Save SQLite real-time**.
- **Panel `🛡️ Admin` (Terkunci PIN, default `2026`)**:
  - **🔴 Live Monitor**: Pantau progres santri secara real-time (skor live, posisi soal, benar/salah, perangkat & IP, auto-refresh 5 detik Play/Pause).
  - **📊 Rekap Nilai & Snapshot Jawaban Salah**: Filter per kelas/santri, pencarian instan, dan detail pembahasan yang tersimpan permanen (`review_snapshot_json`).
  - **🕵️ Log Aktivitas**: Pencatatan aksi santri & admin lengkap dengan waktu WIB, IP, dan jenis perangkat.
  - **📚 Kelola Paket & Editor Soal**: Lihat daftar soal, edit teks soal/pilihan/kunci/pembahasan langsung dengan proteksi *freeze* riwayat nilai lama, reset skor per paket, dan hapus paket.
  - **👥 Kelola Siswa**: Tambah nama siswa satuan atau massal (paste per baris) serta opsi tambah nama cepat publik.
  - **➕ Tambah Paket + Smart Paste & Prompt AI 1-Klik**: Generator prompt AI untuk membuat soal baru / ekstrak dari foto dokumen, parser Smart Paste teks/WA/JSON, dan live preview validasi sebelum simpan.
  - **⚙️ Pengaturan**: Kontrol suara santri (default OFF) dan ganti PIN Admin (4–8 digit).
- **Skrip Seeder (`scripts/seed_caberawit.py`)**: Inisialisasi cepat 8 kelas, siswa contoh, dan 3 paket evaluasi ngaji awal (21 soal).
- **Hardening Dasar**: Proteksi `.htaccess` pada `storage/` dan `assets/uploads/`, SQLite WAL + `busy_timeout = 5000`, sanitasi visual SVG, dan token admin HMAC-SHA256.
- **Dokumentasi Lengkap**: `README.md` (alur aplikasi, panduan pakai, deploy hosting & lokal, prompt AI siap pakai untuk setup & pembuatan soal) serta lisensi MIT.
