# Changelog — HB CBT Caberawit

Semua perubahan penting pada proyek ini dicatat di berkas ini.
Format mengacu pada [Keep a Changelog](https://keepachangelog.com/id/1.0.0/) dan penomoran versi mengikuti [Semantic Versioning (SemVer)](https://semver.org/):
- **`vMAJOR.MINOR.PATCH`**
  - `MAJOR`: perubahan arsitektur besar / breaking change.
  - `MINOR`: penambahan fitur baru yang kompatibel ke belakang (contoh: `v1.0.0` → `v1.1.0`).
  - `PATCH`: perbaikan bug, hardening, atau update dokumentasi minor (contoh: `v1.0.0` → `v1.0.1`).

---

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
