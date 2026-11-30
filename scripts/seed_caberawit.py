#!/usr/bin/env python3
"""
Seeder for CBT Caberawit (caberawit.masbek.id)
- 8 Classes: Caberawit TK A, TK B, SD Kelas 1..6 (Nuansa Hijau LDII)
- Initial students: Rere (TK B), Rara (SD Kelas 3), Rizal (SD Kelas 4)
- 3 Official Evaluasi Ngaji exams (7 questions each = 21 questions total)
"""

import hashlib
import json
import os
import sqlite3

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(BASE_DIR, "public", "storage", "caberawit.sqlite")


def main():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)

    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.executescript("""
        PRAGMA foreign_keys = ON;
        CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE classes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            short_label TEXT NOT NULL,
            avatar_emoji TEXT NOT NULL DEFAULT '📖',
            theme_color TEXT NOT NULL DEFAULT '#00843D',
            theme_dark TEXT NOT NULL DEFAULT '#00632D',
            is_tk INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE students (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            class_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            avatar_emoji TEXT NOT NULL DEFAULT '🌟',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
        );
        CREATE TABLE exams (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            class_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            subject TEXT NOT NULL,
            exam_date TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Evaluasi Ngaji',
            description TEXT NOT NULL DEFAULT '',
            default_mode TEXT NOT NULL DEFAULT 'practice',
            is_published INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
        );
        CREATE TABLE questions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exam_id INTEGER NOT NULL,
            number INTEGER NOT NULL,
            question_text TEXT NOT NULL,
            question_visual TEXT NOT NULL DEFAULT '',
            options_json TEXT NOT NULL,
            correct_key TEXT NOT NULL,
            explanation TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
        );
        CREATE TABLE attempts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL,
            exam_id INTEGER NOT NULL,
            mode TEXT NOT NULL DEFAULT 'practice',
            score INTEGER NOT NULL,
            stars INTEGER NOT NULL DEFAULT 0,
            correct_count INTEGER NOT NULL,
            wrong_count INTEGER NOT NULL,
            total_questions INTEGER NOT NULL,
            duration_seconds INTEGER NOT NULL DEFAULT 0,
            answers_json TEXT NOT NULL,
            finished_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
            FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
        );
        CREATE TABLE drafts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL,
            exam_id INTEGER NOT NULL,
            mode TEXT NOT NULL DEFAULT 'practice',
            current_index INTEGER NOT NULL DEFAULT 0,
            elapsed_seconds INTEGER NOT NULL DEFAULT 0,
            question_order_json TEXT NOT NULL DEFAULT '[]',
            answers_json TEXT NOT NULL DEFAULT '{}',
            checked_json TEXT NOT NULL DEFAULT '{}',
            flagged_json TEXT NOT NULL DEFAULT '{}',
            answered_count INTEGER NOT NULL DEFAULT 0,
            total_questions INTEGER NOT NULL DEFAULT 0,
            ip_address TEXT NOT NULL DEFAULT '',
            device_info TEXT NOT NULL DEFAULT '',
            live_status TEXT NOT NULL DEFAULT 'paused',
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(student_id, exam_id),
            FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
            FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
        );
        CREATE TABLE activity_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            event_type TEXT NOT NULL,
            student_name TEXT NOT NULL DEFAULT '',
            class_name TEXT NOT NULL DEFAULT '',
            exam_title TEXT NOT NULL DEFAULT '',
            subject TEXT NOT NULL DEFAULT '',
            detail TEXT NOT NULL DEFAULT '',
            ip_address TEXT NOT NULL DEFAULT '',
            device_info TEXT NOT NULL DEFAULT '',
            user_agent TEXT NOT NULL DEFAULT ''
        );
    """)

    # Default Admin PIN: 2026 | Default Sound: OFF (0)
    cur.execute("INSERT INTO settings (key, value) VALUES ('admin_pin_hash', ?)", (hashlib.sha256(b"caberawit-pin:2026").hexdigest(),))
    cur.execute("INSERT INTO settings (key, value) VALUES ('sound_enabled', '0')")

    # 8 Caberawit Classes — Nuansa Hijau LDII palette
    classes_seed = [
        ("tk-a", "Caberawit TK A", "TK A", "🌱", "#16A34A", "#15803D", 1, 1),
        ("tk-b", "Caberawit TK B", "TK B", "🌸", "#00843D", "#00632D", 1, 2),
        ("sd-1", "Caberawit SD Kelas 1", "SD Kelas 1", "📗", "#059669", "#047857", 0, 3),
        ("sd-2", "Caberawit SD Kelas 2", "SD Kelas 2", "📖", "#0D9488", "#0F766E", 0, 4),
        ("sd-3", "Caberawit SD Kelas 3", "SD Kelas 3", "🦋", "#00843D", "#00632D", 0, 5),
        ("sd-4", "Caberawit SD Kelas 4", "SD Kelas 4", "🚀", "#15803D", "#166534", 0, 6),
        ("sd-5", "Caberawit SD Kelas 5", "SD Kelas 5", "🕌", "#047857", "#065F46", 0, 7),
        ("sd-6", "Caberawit SD Kelas 6", "SD Kelas 6", "🏆", "#006B31", "#004D22", 0, 8),
    ]
    cls_ids = {}
    for row in classes_seed:
        cur.execute("""
            INSERT INTO classes (slug, name, short_label, avatar_emoji, theme_color, theme_dark, is_tk, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, row)
        cls_ids[row[0]] = cur.lastrowid

    # Initial students
    students_seed = [
        (cls_ids["tk-b"], "Rere", "🌸"),
        (cls_ids["sd-3"], "Rara", "🦋"),
        (cls_ids["sd-4"], "Rizal", "🚀"),
    ]
    for cid, name, em in students_seed:
        cur.execute("INSERT INTO students (class_id, name, avatar_emoji, created_at) VALUES (?, ?, ?, datetime('now', '+7 hours'))", (cid, name, em))

    def add_exam(class_slug, title, subject, date_str, desc, questions):
        cur.execute("""
            INSERT INTO exams (class_id, title, subject, exam_date, category, description, default_mode, is_published)
            VALUES (?, ?, ?, ?, 'Evaluasi Ngaji', ?, 'practice', 1)
        """, (cls_ids[class_slug], title, subject, date_str, desc))
        eid = cur.lastrowid
        for q in questions:
            cur.execute("""
                INSERT INTO questions (exam_id, number, question_text, question_visual, options_json, correct_key, explanation)
                VALUES (?, ?, ?, '', ?, ?, ?)
            """, (eid, q["number"], q["text"], json.dumps(q["options"], ensure_ascii=False), q["key"], q.get("exp", "")))
        print(f"  + [{class_slug:4s}] {title} ({len(questions)} soal)")

    # 1. RERE — CABERAWIT TK B (7 soal: A, B, A, C, A, C, B)
    add_exam(
        "tk-b",
        "Latihan Evaluasi Ngaji Caberawit TK B",
        "Akhlak, Aqidah & Pegon",
        "2026-11-29",
        "Latihan soal evaluasi ngaji Caberawit TK B (7 soal pilihan ganda).",
        [
            {"number": 1, "text": "Apabila bertemu dengan saudara supaya ....",
             "options": [{"key": "A", "text": "Menyapa dan mengucapkan salam"}, {"key": "B", "text": "Pura-pura tidak melihat"}, {"key": "C", "text": "Buang muka"}],
             "key": "A", "exp": "Bertemu saudara dianjurkan menyapa dan mengucapkan salam."},
            {"number": 2, "text": "Apabila kita dipanggil orang tua supaya ....",
             "options": [{"key": "A", "text": "Pura-pura tidak dengar"}, {"key": "B", "text": "Segera mendatangi"}, {"key": "C", "text": "Pura-pura tidur"}],
             "key": "B", "exp": "Anak shalih segera mendatangi saat dipanggil orang tua."},
            {"number": 3, "text": "Rukun iman yang pertama yaitu iman kepada ....",
             "options": [{"key": "A", "text": "Allah"}, {"key": "B", "text": "Rosul"}, {"key": "C", "text": "Malaikat"}],
             "key": "A", "exp": "Rukun iman ke-1 adalah iman kepada Allah."},
            {"number": 4, "text": "Rukun islam yang ke-5 yaitu ....",
             "options": [{"key": "A", "text": "Syahadat"}, {"key": "B", "text": "Sholat"}, {"key": "C", "text": "Haji bagi yang mampu"}],
             "key": "C", "exp": "Rukun islam ke-5 adalah menunaikan haji bagi yang mampu."},
            {"number": 5, "text": "Orang yang berbuat baik akan dimasukkan ke dalam ....",
             "options": [{"key": "A", "text": "Surga"}, {"key": "B", "text": "Neraka"}, {"key": "C", "text": "Jurang"}],
             "key": "A", "exp": "Balasan bagi orang yang beriman dan berbuat baik adalah surga."},
            {"number": 6, "text": "Ketika sholat, badan, pakaian, dan tempat sholat harus dalam keadaan ....",
             "options": [{"key": "A", "text": "Najis"}, {"key": "B", "text": "Kotor"}, {"key": "C", "text": "Suci"}],
             "key": "C", "exp": "Syarat sah sholat adalah badan, pakaian, dan tempat harus suci dari najis."},
            {"number": 7, "text": "Berikut angka 11 dalam Arab yang benar adalah ....",
             "options": [{"key": "A", "text": "١٠"}, {"key": "B", "text": "١١"}, {"key": "C", "text": "٠١"}],
             "key": "B", "exp": "Angka Arab ١١ dibaca 11 (١٠ = 10, ٠١ = 01)."},
        ],
    )

    # 2. RARA — CABERAWIT SD KELAS 3 (7 soal: A, C, A, C, A, A, B)
    add_exam(
        "sd-3",
        "Latihan Evaluasi Ngaji Caberawit SD Kelas 3",
        "Akhlak, Aqidah & Ibadah",
        "2026-11-29",
        "Latihan soal evaluasi ngaji Caberawit SD Kelas 3 (7 soal pilihan ganda).",
        [
            {"number": 1, "text": "Praktek menjaga kebersihan dan kerapian kelas adalah ....",
             "options": [{"key": "A", "text": "Piket kelas"}, {"key": "B", "text": "Membuang sampah sembarangan"}, {"key": "C", "text": "Makan jajan sampai berceceran"}],
             "key": "A", "exp": "Piket kelas menjaga kebersihan dan kerapian kelas."},
            {"number": 2, "text": "Praktek tata krama terhadap lingkungan alam sekitar yaitu ....",
             "options": [{"key": "A", "text": "Merusak tanaman"}, {"key": "B", "text": "Menyakiti hewan"}, {"key": "C", "text": "Membuang sampah pada tempatnya"}],
             "key": "C", "exp": "Membuang sampah pada tempatnya menjaga kelestarian lingkungan."},
            {"number": 3, "text": "Taat kepada Allah adalah ... bagi orang muslim.",
             "options": [{"key": "A", "text": "Kewajiban"}, {"key": "B", "text": "Larangan"}, {"key": "C", "text": "Sunah"}],
             "key": "A", "exp": "Taat kepada Allah adalah kewajiban setiap muslim."},
            {"number": 4, "text": "Selain taat kepada Allah dan Rosul, seorang muslim juga wajib taat kepada ....",
             "options": [{"key": "A", "text": "Imam saja"}, {"key": "B", "text": "Ulil amri saja"}, {"key": "C", "text": "Imam dan ulil amri"}],
             "key": "C", "exp": "Selain taat kepada Allah dan Rosul, wajib taat kepada imam dan ulil amri."},
            {"number": 5, "text": "Mendekatkan diri kepada Allah dengan melaksanakan perintah-Nya sesuai dengan Qur'an hadis dan menjauhi larangan-Nya adalah pengertian dari ....",
             "options": [{"key": "A", "text": "Ibadah"}, {"key": "B", "text": "Mengaji"}, {"key": "C", "text": "Mengamal"}],
             "key": "A", "exp": "Itu adalah pengertian ibadah."},
            {"number": 6, "text": "Rukun islam yang ke-2 yaitu ....",
             "options": [{"key": "A", "text": "Sholat"}, {"key": "B", "text": "Zakat"}, {"key": "C", "text": "Puasa"}],
             "key": "A", "exp": "Rukun islam: 1. Syahadat, 2. Sholat, 3. Zakat, 4. Puasa, 5. Haji."},
            {"number": 7, "text": "Setelah selesai makan, peralatan makan supaya ....",
             "options": [{"key": "A", "text": "Dibiarkan"}, {"key": "B", "text": "Dicuci dan diletakkan di tempatnya"}, {"key": "C", "text": "Dibuang"}],
             "key": "B", "exp": "Peralatan makan dicuci dan dikembalikan ke tempatnya dengan rapi."},
        ],
    )

    # 3. RIZAL — CABERAWIT SD KELAS 4 (7 soal: A semua — opsi diacak otomatis di layar!)
    add_exam(
        "sd-4",
        "Latihan Evaluasi Ngaji Caberawit SD Kelas 4",
        "Aqidah, Fiqih & Kemandirian",
        "2026-11-29",
        "Latihan soal evaluasi ngaji Caberawit SD Kelas 4 (7 soal pilihan ganda; urutan soal & pilihan diacak otomatis).",
        [
            {"number": 1, "text": "Ketika pembelajaran dimulai supaya ....",
             "options": [{"key": "A", "text": "Tenang dan memperhatikan"}, {"key": "B", "text": "Ramai sendiri"}, {"key": "C", "text": "Bermain"}],
             "key": "A", "exp": "Saat mengaji/belajar dimulai, hendaknya tenang dan memperhatikan."},
            {"number": 2, "text": "Termasuk sampah organik adalah ....",
             "options": [{"key": "A", "text": "Daun kering"}, {"key": "B", "text": "Plastik"}, {"key": "C", "text": "Botol kaca"}],
             "key": "A", "exp": "Daun kering berasal dari tumbuhan sehingga termasuk sampah organik."},
            {"number": 3, "text": "Kemurnian agama Islam diukur dari 3 aspek yaitu ....",
             "options": [{"key": "A", "text": "Murni pedoman, pengamalan, dan niatnya"}, {"key": "B", "text": "Murni pedoman, pengamalan, dan pembelaannya"}, {"key": "C", "text": "Murni pedoman, pengamalan, dan pelajarannya"}],
             "key": "A", "exp": "Kemurnian Islam diukur dari murni pedoman, pengamalan, dan niatnya."},
            {"number": 4, "text": "Amalan baru yang tidak sesuai dengan Qur'an hadis dan dikerjakan seperti syariat dengan niat mendapatkan pahala adalah pengertian dari ....",
             "options": [{"key": "A", "text": "Bid'ah"}, {"key": "B", "text": "Syirik"}, {"key": "C", "text": "Takhayul"}],
             "key": "A", "exp": "Amalan baru yang tidak ada tuntunannya dari Qur'an dan Hadis disebut bid'ah."},
            {"number": 5, "text": "Urutan rukun iman yang benar adalah ....",
             "options": [
                 {"key": "A", "text": "Iman kepada Allah, malaikat, kitab, rosul, hari kiamat, dan qodho qodar"},
                 {"key": "B", "text": "Iman kepada Allah, malaikat, rosul, kitab, hari kiamat, dan qodho qodar"},
                 {"key": "C", "text": "Iman kepada Allah, rosul, malaikat, kitab, hari kiamat, dan qodho qodar"},
             ],
             "key": "A", "exp": "Urutan rukun iman: Allah → Malaikat → Kitab → Rosul → Hari Kiamat → Qodho & Qodar."},
            {"number": 6, "text": "Tata cara berak yang benar adalah ....",
             "options": [{"key": "A", "text": "Celana dan pakaian dilepas semua"}, {"key": "B", "text": "Celana saja yang dilepas"}, {"key": "C", "text": "Tidak cebok"}],
             "key": "A", "exp": "Agar pakaian terjaga dari cipratan najis dan tetap suci saat beribadah."},
            {"number": 7, "text": "Contoh kemandirian dalam keluarga yaitu ....",
             "options": [{"key": "A", "text": "Menyapu lantai rumah"}, {"key": "B", "text": "Ikut kerja bakti di kampung"}, {"key": "C", "text": "Membantu membersihkan masjid"}],
             "key": "A", "exp": "Menyapu lantai rumah adalah contoh kemandirian di lingkungan keluarga."},
        ],
    )

    conn.commit()
    conn.close()
    print(f"\nDONE! Built {DB_PATH}")


if __name__ == "__main__":
    main()
