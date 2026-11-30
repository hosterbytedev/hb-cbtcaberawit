<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

$storageDir = __DIR__ . '/storage';
if (!is_dir($storageDir)) {
    mkdir($storageDir, 0750, true);
}
$dbPath = $storageDir . '/caberawit.sqlite';
$secretPath = $storageDir . '/.secret';

if (!file_exists($secretPath)) {
    file_put_contents($secretPath, bin2hex(random_bytes(32)));
    @chmod($secretPath, 0600);
}
$appSecret = trim((string)file_get_contents($secretPath));

function jsonOut(array $data, int $code = 200): never {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getDb(string $dbPath): PDO {
    $pdo = new PDO('sqlite:' . $dbPath, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA busy_timeout = 5000;');
    $pdo->exec('PRAGMA foreign_keys = ON;');
    $pdo->exec('PRAGMA journal_mode = WAL;');
    initSchema($pdo);
    return $pdo;
}

function initSchema(PDO $pdo): void {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS classes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            short_label TEXT NOT NULL,
            avatar_emoji TEXT NOT NULL DEFAULT '📖',
            theme_color TEXT NOT NULL DEFAULT '#10B981',
            theme_dark TEXT NOT NULL DEFAULT '#059669',
            is_tk INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS students (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            class_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            avatar_emoji TEXT NOT NULL DEFAULT '🌟',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS exams (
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
        CREATE TABLE IF NOT EXISTS questions (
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
        CREATE TABLE IF NOT EXISTS attempts (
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
        CREATE TABLE IF NOT EXISTS drafts (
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
        CREATE TABLE IF NOT EXISTS activity_logs (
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
    ");

    $aCols = array_column($pdo->query("PRAGMA table_info(attempts)")->fetchAll(), 'name');
    if (!in_array('review_snapshot_json', $aCols, true)) {
        $pdo->exec("ALTER TABLE attempts ADD COLUMN review_snapshot_json TEXT NOT NULL DEFAULT ''");
    }

    // Default admin PIN: 2026
    $stmt = $pdo->prepare("SELECT value FROM settings WHERE key = 'admin_pin_hash'");
    $stmt->execute();
    if (!$stmt->fetch()) {
        $hash = hash('sha256', 'caberawit-pin:2026');
        $ins = $pdo->prepare("INSERT INTO settings (key, value) VALUES ('admin_pin_hash', ?)");
        $ins->execute([$hash]);
    }
    // Default sound: disabled (0)
    $sStmt = $pdo->prepare("SELECT value FROM settings WHERE key = 'sound_enabled'");
    $sStmt->execute();
    if ($sStmt->fetchColumn() === false) {
        $pdo->exec("INSERT INTO settings (key, value) VALUES ('sound_enabled', '0')");
    }
}

function isSoundEnabled(PDO $pdo): bool {
    $st = $pdo->prepare("SELECT value FROM settings WHERE key = 'sound_enabled'");
    $st->execute();
    return ((string)$st->fetchColumn()) === '1';
}

function getJsonBody(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function sanitizeVisual(string $html): string {
    $html = trim($html);
    if ($html === '') return '';
    $html = preg_replace('/<script\b[^>]*>(.*?)<\/script>/is', '', $html) ?? '';
    $html = preg_replace('/\son[a-z]+\s*=\s*("[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $html) ?? '';
    $html = preg_replace('/javascript\s*:/i', '', $html) ?? '';
    return $html;
}

function getClientIp(): string {
    if (!empty($_SERVER['HTTP_CF_CONNECTING_IP'])) return trim((string)$_SERVER['HTTP_CF_CONNECTING_IP']);
    if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) return trim(explode(',', (string)$_SERVER['HTTP_X_FORWARDED_FOR'])[0]);
    return trim((string)($_SERVER['REMOTE_ADDR'] ?? '-'));
}

function parseDeviceInfo(string $ua): string {
    $os = 'Perangkat Lain'; $icon = '🌐';
    if (stripos($ua, 'Android') !== false) { $os = 'Android'; $icon = '📱'; }
    elseif (stripos($ua, 'iPhone') !== false) { $os = 'iPhone'; $icon = '📱'; }
    elseif (stripos($ua, 'iPad') !== false) { $os = 'iPad'; $icon = '📱'; }
    elseif (stripos($ua, 'Windows') !== false) { $os = 'Windows'; $icon = '💻'; }
    elseif (stripos($ua, 'Macintosh') !== false || stripos($ua, 'Mac OS') !== false) { $os = 'Mac'; $icon = '💻'; }
    elseif (stripos($ua, 'Linux') !== false) { $os = 'Linux'; $icon = '💻'; }

    $browser = '';
    if (stripos($ua, 'Edg') !== false) $browser = 'Edge';
    elseif (stripos($ua, 'Chrome') !== false && stripos($ua, 'Safari') !== false) $browser = 'Chrome';
    elseif (stripos($ua, 'Firefox') !== false) $browser = 'Firefox';
    elseif (stripos($ua, 'Safari') !== false) $browser = 'Safari';

    $country = trim((string)($_SERVER['HTTP_CF_IPCOUNTRY'] ?? ''));
    $label = $icon . ' ' . $os . ($browser ? " ({$browser})" : '');
    if ($country && $country !== 'XX') $label .= " [{$country}]";
    return $label;
}

function logActivity(PDO $pdo, string $eventType, string $studentName = '', string $className = '', string $subject = '', string $examTitle = '', string $detail = ''): void {
    try {
        $ip = getClientIp();
        $ua = substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 240);
        $dev = parseDeviceInfo($ua);
        $st = $pdo->prepare("
            INSERT INTO activity_logs (created_at, event_type, student_name, class_name, exam_title, subject, detail, ip_address, device_info, user_agent)
            VALUES (datetime('now', '+7 hours'), ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $st->execute([$eventType, $studentName, $className, $examTitle, $subject, $detail, $ip, $dev, $ua]);
        $pdo->exec("DELETE FROM activity_logs WHERE id NOT IN (SELECT id FROM activity_logs ORDER BY id DESC LIMIT 500)");
    } catch (Throwable $_) {}
}

function issueAdminToken(string $secret): string {
    $exp = time() + 43200;
    $payload = base64_encode(json_encode(['role' => 'admin', 'exp' => $exp]));
    $sig = hash_hmac('sha256', $payload, $secret);
    return $payload . '.' . $sig;
}

function requireAdmin(string $secret): void {
    $token = $_SERVER['HTTP_X_ADMIN_TOKEN'] ?? ($_GET['token'] ?? '');
    if (!$token || !str_contains($token, '.')) {
        jsonOut(['error' => 'Akses Panel Admin diperlukan'], 401);
    }
    [$payload, $sig] = explode('.', $token, 2);
    if (!hash_equals(hash_hmac('sha256', $payload, $secret), $sig)) {
        jsonOut(['error' => 'Token Admin tidak valid'], 401);
    }
    $data = json_decode((string)base64_decode($payload), true);
    if (!is_array($data) || ($data['exp'] ?? 0) < time()) {
        jsonOut(['error' => 'Sesi Admin sudah berakhir, masukkan PIN lagi'], 401);
    }
}

function questionReviewRows(array $questions, array $answers): array {
    $review = [];
    foreach ($questions as $q) {
        $userKey = strtoupper(trim((string)($answers[(string)$q['id']] ?? '')));
        $correctKey = strtoupper(trim((string)$q['correct_key']));
        $review[] = [
            'question_id' => (int)$q['id'], 'number' => (int)$q['number'],
            'question_text' => $q['question_text'], 'question_visual' => $q['question_visual'],
            'options' => json_decode((string)$q['options_json'], true) ?: [],
            'user_key' => $userKey, 'correct_key' => $correctKey,
            'is_correct' => $userKey !== '' && $userKey === $correctKey,
            'explanation' => $q['explanation'],
        ];
    }
    return $review;
}

function getExamContext(PDO $pdo, int $examId): ?array {
    $st = $pdo->prepare("
        SELECT e.id, e.title, e.subject, cl.name AS class_name
        FROM exams e
        JOIN classes cl ON e.class_id = cl.id
        WHERE e.id = ?
    ");
    $st->execute([$examId]);
    $row = $st->fetch();
    return $row ?: null;
}

function freezeExamAttempts(PDO $pdo, int $examId): void {
    $st = $pdo->prepare('SELECT * FROM questions WHERE exam_id = ? ORDER BY number, id');
    $st->execute([$examId]);
    $before = $st->fetchAll();
    $pending = $pdo->prepare("SELECT id, answers_json FROM attempts WHERE exam_id = ? AND review_snapshot_json = ''");
    $pending->execute([$examId]);
    $freeze = $pdo->prepare('UPDATE attempts SET review_snapshot_json = ? WHERE id = ?');
    foreach ($pending->fetchAll() as $a) {
        $review = questionReviewRows($before, json_decode((string)$a['answers_json'], true) ?: []);
        $freeze->execute([json_encode($review, JSON_UNESCAPED_UNICODE), $a['id']]);
    }
}

function validateQuestionOptions($opts, string $correct): array {
    if (!is_array($opts) || count($opts) < 2 || count($opts) > 6) {
        jsonOut(['error' => 'Soal harus memiliki 2 sampai 6 pilihan jawaban'], 400);
    }
    $valid = [];
    $cleanOpts = [];
    foreach ($opts as $opt) {
        if (!is_array($opt)) jsonOut(['error' => 'Format pilihan tidak valid'], 400);
        $key = strtoupper(trim((string)($opt['key'] ?? '')));
        $label = trim((string)($opt['text'] ?? ''));
        $visual = sanitizeVisual((string)($opt['visual'] ?? ''));
        if (!preg_match('/^[A-F]$/', $key) || isset($valid[$key]) || ($label === '' && $visual === '')) {
            jsonOut(['error' => 'Huruf pilihan (A–F) harus unik dan isinya tidak boleh kosong'], 400);
        }
        $valid[$key] = true;
        $cleanOpts[] = ['key' => $key, 'text' => $label, 'visual' => $visual];
    }
    if (!isset($valid[$correct])) {
        jsonOut(['error' => 'Kunci jawaban harus sesuai salah satu pilihan'], 400);
    }
    return $cleanOpts;
}

try {
    $pdo = getDb($dbPath);
    $action = $_GET['action'] ?? '';
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    // 1. HOME: List Caberawit classes
    if ($action === 'home') {
        $classes = $pdo->query("
            SELECT cl.*,
                (SELECT COUNT(*) FROM students s WHERE s.class_id = cl.id) AS student_count,
                (SELECT COUNT(*) FROM exams e WHERE e.class_id = cl.id AND e.is_published = 1) AS exam_count,
                (SELECT COUNT(*) FROM attempts a JOIN exams e ON a.exam_id = e.id WHERE e.class_id = cl.id) AS attempts_count
            FROM classes cl
            ORDER BY cl.sort_order ASC, cl.id ASC
        ")->fetchAll();
        jsonOut(['classes' => $classes, 'sound_enabled' => isSoundEnabled($pdo)]);
    }

    // 2. CLASS DETAIL: List students in class
    if ($action === 'class_detail') {
        $classId = (int)($_GET['class_id'] ?? 0);
        $st = $pdo->prepare("SELECT * FROM classes WHERE id = ?");
        $st->execute([$classId]);
        $cls = $st->fetch();
        if (!$cls) jsonOut(['error' => 'Kelas tidak ditemukan'], 404);

        $sStmt = $pdo->prepare("
            SELECT s.*,
                (SELECT COUNT(*) FROM attempts a WHERE a.student_id = s.id) AS attempts_count,
                (SELECT COALESCE(SUM(a.stars), 0) FROM attempts a WHERE a.student_id = s.id) AS total_stars,
                (SELECT COALESCE(ROUND(AVG(a.score)), 0) FROM attempts a WHERE a.student_id = s.id) AS avg_score
            FROM students s
            WHERE s.class_id = ?
            ORDER BY s.name ASC
        ");
        $sStmt->execute([$classId]);
        $students = $sStmt->fetchAll();

        $eCount = (int)$pdo->query("SELECT COUNT(*) FROM exams WHERE class_id = {$classId} AND is_published = 1")->fetchColumn();
        jsonOut(['class_info' => $cls, 'students' => $students, 'exam_count' => $eCount, 'sound_enabled' => isSoundEnabled($pdo)]);
    }

    // 2B. REGISTER / PICK STUDENT QUICKLY (zero friction for new siswa)
    if ($action === 'add_student_public' && $method === 'POST') {
        $b = getJsonBody();
        $classId = (int)($b['class_id'] ?? 0);
        $name = preg_replace('/\s+/', ' ', trim((string)($b['name'] ?? '')));
        if (!$classId || strlen($name) < 2 || strlen($name) > 50) {
            jsonOut(['error' => 'Nama siswa minimal 2 huruf'], 400);
        }
        $cStmt = $pdo->prepare("SELECT name FROM classes WHERE id = ?");
        $cStmt->execute([$classId]);
        $clsName = (string)($cStmt->fetchColumn() ?: '');
        if ($clsName === '') jsonOut(['error' => 'Kelas tidak ditemukan'], 404);

        // Reuse existing if same name (case-insensitive) in same class
        $ex = $pdo->prepare("SELECT id FROM students WHERE class_id = ? AND LOWER(name) = LOWER(?) LIMIT 1");
        $ex->execute([$classId, $name]);
        if ($existingId = $ex->fetchColumn()) {
            jsonOut(['id' => (int)$existingId, 'reused' => true]);
        }
        $avatars = ['🌟', '🌙', '📖', '🌸', '🚀', '🦋', '🍀', '🕌'];
        $emoji = $avatars[crc32(strtolower($name)) % count($avatars)];
        $ins = $pdo->prepare("INSERT INTO students (class_id, name, avatar_emoji, created_at) VALUES (?, ?, ?, datetime('now', '+7 hours'))");
        $ins->execute([$classId, $name, $emoji]);
        $sid = (int)$pdo->lastInsertId();
        logActivity($pdo, 'new_student', $name, $clsName, '', '', 'Siswa baru bergabung');
        jsonOut(['id' => $sid, 'reused' => false]);
    }

    // 3. STUDENT EXAMS: List exams for student's class + student progress & drafts
    if ($action === 'student_exams') {
        $studentId = (int)($_GET['student_id'] ?? 0);
        $st = $pdo->prepare("
            SELECT s.*, cl.name AS class_name, cl.short_label, cl.theme_color, cl.theme_dark, cl.is_tk
            FROM students s JOIN classes cl ON s.class_id = cl.id
            WHERE s.id = ?
        ");
        $st->execute([$studentId]);
        $student = $st->fetch();
        if (!$student) jsonOut(['error' => 'Data siswa tidak ditemukan'], 404);

        logActivity($pdo, 'open_student', (string)$student['name'], (string)$student['class_name'], '', '', 'Membuka daftar soal ' . $student['class_name']);

        $eStmt = $pdo->prepare("
            SELECT e.*,
                (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS question_count,
                (SELECT COUNT(*) FROM attempts a WHERE a.exam_id = e.id AND a.student_id = ?) AS attempt_count,
                (SELECT MAX(a.score) FROM attempts a WHERE a.exam_id = e.id AND a.student_id = ?) AS best_score,
                (SELECT a.score FROM attempts a WHERE a.exam_id = e.id AND a.student_id = ? ORDER BY a.id DESC LIMIT 1) AS last_score,
                (SELECT MAX(a.stars) FROM attempts a WHERE a.exam_id = e.id AND a.student_id = ?) AS best_stars,
                (SELECT d.answered_count FROM drafts d WHERE d.exam_id = e.id AND d.student_id = ?) AS draft_answered,
                (SELECT d.total_questions FROM drafts d WHERE d.exam_id = e.id AND d.student_id = ?) AS draft_total
            FROM exams e
            WHERE e.class_id = ? AND e.is_published = 1
            ORDER BY e.exam_date ASC, e.id ASC
        ");
        $eStmt->execute([$studentId, $studentId, $studentId, $studentId, $studentId, $studentId, $student['class_id']]);
        $exams = $eStmt->fetchAll();

        $statStmt = $pdo->prepare("
            SELECT COUNT(*) AS total_attempts, COALESCE(SUM(stars), 0) AS total_stars, COALESCE(ROUND(AVG(score)), 0) AS avg_score
            FROM attempts WHERE student_id = ?
        ");
        $statStmt->execute([$studentId]);
        $stats = $statStmt->fetch();

        jsonOut(['student' => $student, 'exams' => $exams, 'stats' => $stats, 'sound_enabled' => isSoundEnabled($pdo)]);
    }

    // 4. EXAM DETAIL + QUESTIONS + STUDENT DRAFT
    if ($action === 'exam') {
        $examId = (int)($_GET['exam_id'] ?? 0);
        $studentId = (int)($_GET['student_id'] ?? 0);
        $eStmt = $pdo->prepare("
            SELECT e.*, cl.name AS class_name, cl.theme_color, cl.theme_dark, cl.is_tk
            FROM exams e JOIN classes cl ON e.class_id = cl.id
            WHERE e.id = ?
        ");
        $eStmt->execute([$examId]);
        $exam = $eStmt->fetch();
        if (!$exam) jsonOut(['error' => 'Paket latihan tidak ditemukan'], 404);

        $sStmt = $pdo->prepare("SELECT * FROM students WHERE id = ?");
        $sStmt->execute([$studentId]);
        $student = $sStmt->fetch();
        if (!$student) jsonOut(['error' => 'Siswa tidak ditemukan'], 404);

        $qStmt = $pdo->prepare("SELECT id, number, question_text, question_visual, options_json, correct_key, explanation FROM questions WHERE exam_id = ? ORDER BY number ASC, id ASC");
        $qStmt->execute([$examId]);
        $questions = [];
        foreach ($qStmt->fetchAll() as $row) {
            $row['options'] = json_decode($row['options_json'], true) ?: [];
            unset($row['options_json']);
            $questions[] = $row;
        }

        $hStmt = $pdo->prepare("SELECT id, score, stars, correct_count, wrong_count, total_questions, mode, duration_seconds, finished_at FROM attempts WHERE exam_id = ? AND student_id = ? ORDER BY id DESC LIMIT 10");
        $hStmt->execute([$examId, $studentId]);
        $history = $hStmt->fetchAll();

        $dStmt = $pdo->prepare("SELECT * FROM drafts WHERE exam_id = ? AND student_id = ? LIMIT 1");
        $dStmt->execute([$examId, $studentId]);
        $draftRow = $dStmt->fetch();
        $draft = null;
        if ($draftRow) {
            $draft = [
                'mode' => $draftRow['mode'],
                'current_index' => (int)$draftRow['current_index'],
                'elapsed_seconds' => (int)$draftRow['elapsed_seconds'],
                'question_order' => json_decode($draftRow['question_order_json'], true) ?: [],
                'answers' => json_decode($draftRow['answers_json'], true) ?: new stdClass(),
                'checked' => json_decode($draftRow['checked_json'], true) ?: new stdClass(),
                'flagged' => json_decode($draftRow['flagged_json'], true) ?: new stdClass(),
                'answered_count' => (int)$draftRow['answered_count'],
                'total_questions' => (int)$draftRow['total_questions'],
                'updated_at' => $draftRow['updated_at'],
            ];
        }

        jsonOut([
            'exam' => $exam,
            'student' => $student,
            'questions' => $questions,
            'history' => $history,
            'draft' => $draft,
            'sound_enabled' => isSoundEnabled($pdo),
        ]);
    }

    // 4B. AUTO-SAVE DRAFT TO SQLITE
    if ($action === 'save_draft' && $method === 'POST') {
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        $studentId = (int)($b['student_id'] ?? 0);
        if (!$examId || !$studentId) jsonOut(['error' => 'exam_id dan student_id wajib diisi'], 400);

        $modeRaw = (string)($b['mode'] ?? 'practice');
        $mode = in_array($modeRaw, ['cbt', 'practice'], true) ? $modeRaw : 'practice';
        $curIdx = max(0, (int)($b['current_index'] ?? 0));
        $elapsed = max(0, (int)($b['elapsed_seconds'] ?? 0));
        $qOrder = is_array($b['question_order'] ?? null) ? array_values(array_map('intval', $b['question_order'])) : [];
        $answers = is_array($b['answers'] ?? null) ? $b['answers'] : [];
        $checked = is_array($b['checked'] ?? null) ? $b['checked'] : [];
        $flagged = is_array($b['flagged'] ?? null) ? $b['flagged'] : [];
        $answeredCount = count($answers);
        $totalQ = max(count($qOrder), (int)($b['total_questions'] ?? 0));
        $ip = getClientIp();
        $dev = parseDeviceInfo((string)($_SERVER['HTTP_USER_AGENT'] ?? ''));
        $liveStatus = in_array(($b['live_status'] ?? 'active'), ['active', 'paused'], true) ? $b['live_status'] : 'active';

        $up = $pdo->prepare("
            INSERT INTO drafts (
                student_id, exam_id, mode, current_index, elapsed_seconds,
                question_order_json, answers_json, checked_json, flagged_json,
                answered_count, total_questions, ip_address, device_info, live_status, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+7 hours'))
            ON CONFLICT(student_id, exam_id) DO UPDATE SET
                mode = excluded.mode,
                current_index = excluded.current_index,
                elapsed_seconds = excluded.elapsed_seconds,
                question_order_json = excluded.question_order_json,
                answers_json = excluded.answers_json,
                checked_json = excluded.checked_json,
                flagged_json = excluded.flagged_json,
                answered_count = excluded.answered_count,
                total_questions = excluded.total_questions,
                ip_address = excluded.ip_address,
                device_info = excluded.device_info,
                live_status = excluded.live_status,
                updated_at = datetime('now', '+7 hours')
        ");
        $up->execute([
            $studentId, $examId, $mode, $curIdx, $elapsed,
            json_encode($qOrder),
            json_encode($answers, JSON_UNESCAPED_UNICODE),
            json_encode($checked, JSON_UNESCAPED_UNICODE),
            json_encode($flagged, JSON_UNESCAPED_UNICODE),
            $answeredCount, $totalQ, $ip, $dev, $liveStatus
        ]);
        jsonOut(['ok' => true, 'answered_count' => $answeredCount, 'total_questions' => $totalQ]);
    }

    // 4C. DELETE DRAFT
    if ($action === 'delete_draft' && $method === 'POST') {
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        $studentId = (int)($b['student_id'] ?? 0);
        if (!$examId || !$studentId) jsonOut(['error' => 'Parameter tidak lengkap'], 400);
        $del = $pdo->prepare("DELETE FROM drafts WHERE exam_id = ? AND student_id = ?");
        $del->execute([$examId, $studentId]);
        jsonOut(['ok' => true]);
    }

    // 4D. LOG EVENT
    if ($action === 'log_event' && $method === 'POST') {
        $b = getJsonBody();
        $ev = trim((string)($b['event_type'] ?? ''));
        if (!in_array($ev, ['start_exam', 'resume_exam'], true)) jsonOut(['ok' => false], 400);
        $examId = (int)($b['exam_id'] ?? 0);
        $studentId = (int)($b['student_id'] ?? 0);
        $detail = substr(trim((string)($b['detail'] ?? '')), 0, 200);
        $st = $pdo->prepare("
            SELECT s.name AS sname, cl.name AS cname, e.subject, e.title
            FROM students s JOIN classes cl ON s.class_id = cl.id JOIN exams e ON e.id = ?
            WHERE s.id = ?
        ");
        $st->execute([$examId, $studentId]);
        if ($r = $st->fetch()) {
            logActivity($pdo, $ev, (string)$r['sname'], (string)$r['cname'], (string)$r['subject'], (string)$r['title'], $detail);
        }
        jsonOut(['ok' => true]);
    }

    // 5. SUBMIT ATTEMPT
    if ($action === 'submit' && $method === 'POST') {
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        $studentId = (int)($b['student_id'] ?? 0);
        $modeRaw = (string)($b['mode'] ?? 'practice');
        $mode = in_array($modeRaw, ['cbt', 'practice'], true) ? $modeRaw : 'practice';
        $duration = max(0, (int)($b['duration_seconds'] ?? 0));
        $answers = is_array($b['answers'] ?? null) ? $b['answers'] : [];

        $meta = $pdo->prepare("
            SELECT e.*, cl.name AS class_name, s.name AS student_name
            FROM exams e JOIN classes cl ON e.class_id = cl.id JOIN students s ON s.id = ?
            WHERE e.id = ?
        ");
        $meta->execute([$studentId, $examId]);
        $info = $meta->fetch();
        if (!$info) jsonOut(['error' => 'Paket atau siswa tidak ditemukan'], 404);

        $qStmt = $pdo->prepare("SELECT * FROM questions WHERE exam_id = ? ORDER BY number ASC, id ASC");
        $qStmt->execute([$examId]);
        $questions = $qStmt->fetchAll();
        $total = count($questions);
        if ($total === 0) jsonOut(['error' => 'Paket belum memiliki soal'], 400);

        $correct = 0; $wrong = 0; $review = [];
        foreach ($questions as $q) {
            $qid = (string)$q['id'];
            $userKey = strtoupper(trim((string)($answers[$qid] ?? '')));
            $corrKey = strtoupper(trim((string)$q['correct_key']));
            $isCorrect = ($userKey !== '' && $userKey === $corrKey);
            if ($isCorrect) $correct++; else $wrong++;
            $review[] = [
                'question_id' => (int)$q['id'],
                'number' => (int)$q['number'],
                'question_text' => $q['question_text'],
                'question_visual' => $q['question_visual'],
                'options' => json_decode($q['options_json'], true) ?: [],
                'user_key' => $userKey,
                'correct_key' => $corrKey,
                'is_correct' => $isCorrect,
                'explanation' => $q['explanation'],
            ];
        }

        $score = (int)round(($correct / $total) * 100);
        $stars = $score >= 90 ? 3 : ($score >= 70 ? 2 : ($score >= 40 ? 1 : 0));

        $ins = $pdo->prepare("
            INSERT INTO attempts (student_id, exam_id, mode, score, stars, correct_count, wrong_count, total_questions, duration_seconds, answers_json, review_snapshot_json, finished_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+7 hours'))
        ");
        $ins->execute([$studentId, $examId, $mode, $score, $stars, $correct, $wrong, $total, $duration, json_encode($answers, JSON_UNESCAPED_UNICODE), json_encode($review, JSON_UNESCAPED_UNICODE)]);
        $attemptId = (int)$pdo->lastInsertId();

        $pdo->prepare("DELETE FROM drafts WHERE student_id = ? AND exam_id = ?")->execute([$studentId, $examId]);

        logActivity($pdo, 'finish_exam', (string)$info['student_name'], (string)$info['class_name'], (string)$info['subject'], (string)$info['title'], "Selesai ({$mode}) • Skor: {$score} ({$correct}/{$total} benar)");

        $accStmt = $pdo->prepare("SELECT COUNT(*) AS exam_attempts, MAX(score) AS exam_best_score, ROUND(AVG(score)) AS exam_avg_score FROM attempts WHERE student_id = ? AND exam_id = ?");
        $accStmt->execute([$studentId, $examId]);
        $examAcc = $accStmt->fetch();

        $sAccStmt = $pdo->prepare("SELECT COUNT(*) AS total_attempts, COALESCE(SUM(stars), 0) AS total_stars, COALESCE(ROUND(AVG(score)), 0) AS avg_score, COALESCE(SUM(total_questions), 0) AS total_questions_answered, COALESCE(SUM(correct_count), 0) AS total_correct FROM attempts WHERE student_id = ?");
        $sAccStmt->execute([$studentId]);
        $studentAcc = $sAccStmt->fetch();

        jsonOut([
            'attempt_id' => $attemptId,
            'score' => $score,
            'stars' => $stars,
            'correct_count' => $correct,
            'wrong_count' => $wrong,
            'total_questions' => $total,
            'duration_seconds' => $duration,
            'mode' => $mode,
            'review' => $review,
            'exam_accumulation' => $examAcc,
            'student_accumulation' => $studentAcc,
        ]);
    }

    // 6. ADMIN LOGIN
    if ($action === 'admin_login' && $method === 'POST') {
        $b = getJsonBody();
        $pin = trim((string)($b['pin'] ?? ''));
        $stored = (string)($pdo->query("SELECT value FROM settings WHERE key = 'admin_pin_hash'")->fetchColumn() ?: '');
        if (!hash_equals($stored, hash('sha256', 'caberawit-pin:' . $pin))) {
            logActivity($pdo, 'admin_login_fail', 'Admin', '', '', 'Panel Admin', 'Percobaan login gagal (PIN salah)');
            jsonOut(['error' => 'PIN Admin salah'], 403);
        }
        logActivity($pdo, 'admin_login', 'Admin', '', '', 'Panel Admin', 'Masuk ke Panel Admin');
        jsonOut(['token' => issueAdminToken($appSecret)]);
    }

    // 7. ADMIN OVERVIEW
    if ($action === 'admin_overview') {
        requireAdmin($appSecret);
        $classes = $pdo->query("SELECT * FROM classes ORDER BY sort_order ASC, id ASC")->fetchAll();
        $students = $pdo->query("
            SELECT s.*, cl.name AS class_name,
                (SELECT COUNT(*) FROM attempts a WHERE a.student_id = s.id) AS attempt_count
            FROM students s JOIN classes cl ON s.class_id = cl.id
            ORDER BY cl.sort_order ASC, s.name ASC
        ")->fetchAll();
        $exams = $pdo->query("
            SELECT e.*, cl.name AS class_name, cl.id AS class_id,
                (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS question_count,
                (SELECT COUNT(*) FROM attempts a WHERE a.exam_id = e.id) AS attempt_count,
                (SELECT MAX(a.score) FROM attempts a WHERE a.exam_id = e.id) AS best_score,
                (SELECT COUNT(*) FROM drafts d WHERE d.exam_id = e.id) AS draft_count
            FROM exams e JOIN classes cl ON e.class_id = cl.id
            ORDER BY cl.sort_order ASC, e.exam_date DESC, e.id DESC
        ")->fetchAll();
        $attempts = $pdo->query("
            SELECT a.id, a.student_id, a.exam_id, a.mode, a.score, a.stars, a.correct_count, a.wrong_count,
                   a.total_questions, a.duration_seconds, a.finished_at,
                   s.name AS student_name, s.avatar_emoji, e.title AS exam_title, e.subject, cl.name AS class_name, cl.id AS class_id
            FROM attempts a
            JOIN students s ON a.student_id = s.id
            JOIN exams e ON a.exam_id = e.id
            JOIN classes cl ON e.class_id = cl.id
            ORDER BY a.id DESC LIMIT 150
        ")->fetchAll();
        $logs = $pdo->query("SELECT * FROM activity_logs ORDER BY id DESC LIMIT 150")->fetchAll();
        jsonOut([
            'classes' => $classes,
            'students' => $students,
            'exams' => $exams,
            'attempts' => $attempts,
            'logs' => $logs,
            'sound_enabled' => isSoundEnabled($pdo),
        ]);
    }

    // 7B. ADMIN ATTEMPT SNAPSHOT DETAIL
    if ($action === 'admin_attempt_detail') {
        requireAdmin($appSecret);
        $attemptId = (int)($_GET['attempt_id'] ?? 0);
        $st = $pdo->prepare("
            SELECT a.*, s.name AS student_name, s.avatar_emoji, e.title AS exam_title, e.subject, cl.name AS class_name
            FROM attempts a
            JOIN students s ON a.student_id = s.id
            JOIN exams e ON a.exam_id = e.id
            JOIN classes cl ON e.class_id = cl.id
            WHERE a.id = ?
        ");
        $st->execute([$attemptId]);
        $attempt = $st->fetch();
        if (!$attempt) jsonOut(['error' => 'Data nilai tidak ditemukan'], 404);

        $answers = json_decode((string)$attempt['answers_json'], true) ?: [];
        $qStmt = $pdo->prepare("SELECT * FROM questions WHERE exam_id = ? ORDER BY number ASC, id ASC");
        $qStmt->execute([$attempt['exam_id']]);
        $review = $attempt['review_snapshot_json'] !== ''
            ? (json_decode((string)$attempt['review_snapshot_json'], true) ?: [])
            : questionReviewRows($qStmt->fetchAll(), $answers);
        unset($attempt['answers_json'], $attempt['review_snapshot_json']);
        jsonOut(['attempt' => $attempt, 'review' => $review]);
    }

    // 7C. ADMIN LIVE MONITOR
    if ($action === 'admin_live') {
        requireAdmin($appSecret);
        $rows = $pdo->query("
            SELECT d.*, s.name AS student_name, s.avatar_emoji, e.title AS exam_title, e.subject, cl.name AS class_name,
                   CAST((julianday(datetime('now', '+7 hours')) - julianday(d.updated_at)) * 86400 AS INTEGER) AS seconds_ago
            FROM drafts d
            JOIN students s ON d.student_id = s.id
            JOIN exams e ON d.exam_id = e.id
            JOIN classes cl ON e.class_id = cl.id
            ORDER BY d.updated_at DESC
        ")->fetchAll();

        $sessions = [];
        foreach ($rows as $r) {
            $answers = json_decode((string)$r['answers_json'], true) ?: [];
            $qOrder = json_decode((string)$r['question_order_json'], true) ?: [];
            $qStmt = $pdo->prepare("SELECT id, number, correct_key FROM questions WHERE exam_id = ? ORDER BY number ASC, id ASC");
            $qStmt->execute([$r['exam_id']]);
            $qMap = [];
            foreach ($qStmt->fetchAll() as $qr) $qMap[(int)$qr['id']] = $qr;

            $orderedIds = [];
            foreach ($qOrder as $qid) if (isset($qMap[(int)$qid])) $orderedIds[] = (int)$qid;
            if (!$orderedIds) $orderedIds = array_keys($qMap);

            $correctLive = 0; $wrongLive = 0; $slots = [];
            foreach ($orderedIds as $idx => $qid) {
                $uKey = strtoupper(trim((string)($answers[(string)$qid] ?? '')));
                $cKey = strtoupper(trim((string)$qMap[$qid]['correct_key']));
                if ($uKey === '') $st = 'empty';
                elseif ($uKey === $cKey) { $st = 'correct'; $correctLive++; }
                else { $st = 'wrong'; $wrongLive++; }
                $slots[] = ['pos' => $idx + 1, 'status' => $st];
            }
            $secAgo = max(0, (int)($r['seconds_ago'] ?? 0));
            $rawStatus = (string)($r['live_status'] ?? 'active');
            $isActiveNow = ($secAgo <= 90 && $rawStatus === 'active') || ($secAgo <= 30);
            $sessions[] = [
                'draft_id' => (int)$r['id'],
                'exam_id' => (int)$r['exam_id'],
                'student_name' => $r['student_name'],
                'avatar_emoji' => $r['avatar_emoji'],
                'class_name' => $r['class_name'],
                'subject' => $r['subject'],
                'exam_title' => $r['exam_title'],
                'mode' => $r['mode'],
                'current_pos' => min((int)$r['current_index'] + 1, max(1, count($orderedIds))),
                'total_questions' => count($orderedIds),
                'answered_count' => $correctLive + $wrongLive,
                'correct_live' => $correctLive,
                'wrong_live' => $wrongLive,
                'remaining_count' => max(0, count($orderedIds) - ($correctLive + $wrongLive)),
                'elapsed_seconds' => (int)$r['elapsed_seconds'],
                'ip_address' => $r['ip_address'] ?: '-',
                'device_info' => $r['device_info'] ?: '-',
                'updated_at' => $r['updated_at'],
                'seconds_ago' => $secAgo,
                'live_status' => $rawStatus,
                'is_active_now' => $isActiveNow,
                'slots' => $slots,
            ];
        }
        jsonOut(['sessions' => $sessions, 'server_time' => date('Y-m-d H:i:s')]);
    }

    // 8. ADMIN ADD STUDENTS (bulk lines supported!)
    if ($action === 'admin_add_students' && $method === 'POST') {
        requireAdmin($appSecret);
        $b = getJsonBody();
        $classId = (int)($b['class_id'] ?? 0);
        $namesRaw = (string)($b['names'] ?? '');
        if (!$classId || trim($namesRaw) === '') jsonOut(['error' => 'Kelas dan daftar nama siswa wajib diisi'], 400);
        $lines = preg_split('/\r?\n/', $namesRaw);
        $avatars = ['🌟', '🌙', '📖', '🌸', '🚀', '🦋', '🍀', '🕌'];
        $added = 0;
        $chk = $pdo->prepare("SELECT id FROM students WHERE class_id = ? AND LOWER(name) = LOWER(?) LIMIT 1");
        $ins = $pdo->prepare("INSERT INTO students (class_id, name, avatar_emoji, created_at) VALUES (?, ?, ?, datetime('now', '+7 hours'))");
        foreach ($lines as $ln) {
            $nm = preg_replace('/\s+/', ' ', trim($ln));
            if (strlen($nm) < 2) continue;
            $chk->execute([$classId, $nm]);
            if ($chk->fetchColumn()) continue;
            $ins->execute([$classId, $nm, $avatars[crc32(strtolower($nm)) % count($avatars)]]);
            $added++;
        }
        $clStmt = $pdo->prepare("SELECT name FROM classes WHERE id = ?");
        $clStmt->execute([$classId]);
        $clName = (string)($clStmt->fetchColumn() ?: '');
        logActivity($pdo, 'admin_add_students', 'Admin', $clName, '', 'Kelola Siswa', "Menambah {$added} siswa baru");
        jsonOut(['ok' => true, 'added' => $added]);
    }

    // 9. ADMIN CREATE EXAM (with JSON questions import)
    if ($action === 'admin_create_exam' && $method === 'POST') {
        requireAdmin($appSecret);
        $b = getJsonBody();
        $classId = (int)($b['class_id'] ?? 0);
        $title = trim((string)($b['title'] ?? ''));
        $subject = trim((string)($b['subject'] ?? ''));
        $examDate = trim((string)($b['exam_date'] ?? date('Y-m-d')));
        $category = trim((string)($b['category'] ?? 'Evaluasi Ngaji'));
        $desc = trim((string)($b['description'] ?? ''));
        $defaultModeRaw = (string)($b['default_mode'] ?? 'practice');
        $defaultMode = in_array($defaultModeRaw, ['cbt', 'practice'], true) ? $defaultModeRaw : 'practice';
        if (!$classId || $title === '' || $subject === '') jsonOut(['error' => 'Kelas, judul, dan materi wajib diisi'], 400);

        $pdo->beginTransaction();
        $ins = $pdo->prepare("INSERT INTO exams (class_id, title, subject, exam_date, category, description, default_mode, is_published) VALUES (?, ?, ?, ?, ?, ?, ?, 1)");
        $ins->execute([$classId, $title, $subject, $examDate, $category, $desc, $defaultMode]);
        $examId = (int)$pdo->lastInsertId();

        $qCount = 0;
        if (is_array($b['questions'] ?? null)) {
            $qIns = $pdo->prepare("INSERT INTO questions (exam_id, number, question_text, question_visual, options_json, correct_key, explanation) VALUES (?, ?, ?, ?, ?, ?, ?)");
            foreach ($b['questions'] as $idx => $q) {
                $opts = is_array($q['options'] ?? null) ? $q['options'] : [];
                foreach ($opts as &$op) {
                    if (isset($op['visual'])) $op['visual'] = sanitizeVisual((string)$op['visual']);
                }
                unset($op);
                $qIns->execute([
                    $examId,
                    (int)($q['number'] ?? ($idx + 1)),
                    trim((string)($q['question_text'] ?? '')),
                    sanitizeVisual((string)($q['question_visual'] ?? '')),
                    json_encode($opts, JSON_UNESCAPED_UNICODE),
                    strtoupper(trim((string)($q['correct_key'] ?? 'A'))),
                    trim((string)($q['explanation'] ?? '')),
                ]);
                $qCount++;
            }
        }
        $pdo->commit();
        $ctx = getExamContext($pdo, $examId);
        logActivity($pdo, 'admin_create_exam', 'Admin', (string)($ctx['class_name'] ?? ''), $subject, $title, "Buat paket baru ({$qCount} soal)");
        jsonOut(['id' => $examId, 'ok' => true]);
    }

    // Authenticated question review and scoped CRUD editor.
    if ($action === 'admin_exam_questions' && $method === 'GET') {
        requireAdmin($appSecret);
        $examId = (int)($_GET['exam_id'] ?? 0);
        $meta = getExamContext($pdo, $examId);
        if (!$meta) jsonOut(['error' => 'Paket soal tidak ditemukan'], 404);
        $dStmt = $pdo->prepare('SELECT COUNT(*) FROM drafts WHERE exam_id = ?');
        $dStmt->execute([$examId]);
        $meta['draft_count'] = (int)$dStmt->fetchColumn();
        $st = $pdo->prepare('SELECT id, number, question_text, question_visual, options_json, correct_key, explanation FROM questions WHERE exam_id = ? ORDER BY number, id');
        $st->execute([$examId]);
        $questions = $st->fetchAll();
        foreach ($questions as &$q) {
            $q['options'] = json_decode((string)$q['options_json'], true) ?: [];
            unset($q['options_json']);
        }
        unset($q);
        if (empty($_GET['silent'])) {
            logActivity($pdo, 'admin_view_questions', 'Admin', (string)$meta['class_name'], (string)$meta['subject'], (string)$meta['title'], 'Melihat ' . count($questions) . ' soal paket');
        }
        jsonOut(['exam' => $meta, 'questions' => $questions]);
    }

    if ($action === 'admin_add_question' && $method === 'POST') {
        requireAdmin($appSecret);
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        $qText = trim((string)($b['question_text'] ?? ''));
        $qVis = sanitizeVisual((string)($b['question_visual'] ?? ''));
        $correct = strtoupper(trim((string)($b['correct_key'] ?? '')));
        $explanation = trim((string)($b['explanation'] ?? ''));
        if ($examId < 1 || $qText === '') {
            jsonOut(['error' => 'Paket soal dan teks pertanyaan wajib diisi'], 400);
        }
        $cleanOpts = validateQuestionOptions($b['options'] ?? null, $correct);
        $pdo->beginTransaction();
        $meta = getExamContext($pdo, $examId);
        if (!$meta) { $pdo->rollBack(); jsonOut(['error' => 'Paket soal tidak ditemukan'], 404); }
        $st = $pdo->prepare('SELECT COUNT(*) FROM drafts WHERE exam_id = ?');
        $st->execute([$examId]);
        if ((int)$st->fetchColumn() > 0) {
            $pdo->rollBack();
            jsonOut(['error' => 'Masih ada pengerjaan tersimpan. Selesaikan atau reset draft paket sebelum menambah soal.'], 409);
        }
        freezeExamAttempts($pdo, $examId);
        $maxStmt = $pdo->prepare('SELECT COALESCE(MAX(number), 0) FROM questions WHERE exam_id = ?');
        $maxStmt->execute([$examId]);
        $nextNum = (int)$maxStmt->fetchColumn() + 1;
        $ins = $pdo->prepare('INSERT INTO questions (exam_id, number, question_text, question_visual, options_json, correct_key, explanation) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $ins->execute([$examId, $nextNum, $qText, $qVis, json_encode($cleanOpts, JSON_UNESCAPED_UNICODE), $correct, $explanation]);
        $newId = (int)$pdo->lastInsertId();
        $pdo->commit();
        logActivity($pdo, 'admin_add_question', 'Admin', (string)$meta['class_name'], (string)$meta['subject'], (string)$meta['title'], "Tambah soal #{$nextNum} (Kunci: {$correct})");
        jsonOut(['ok' => true, 'id' => $newId, 'number' => $nextNum]);
    }

    if ($action === 'admin_edit_question' && $method === 'POST') {
        requireAdmin($appSecret);
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        $id = (int)($b['id'] ?? 0);
        $qText = trim((string)($b['question_text'] ?? ''));
        $correct = strtoupper(trim((string)($b['correct_key'] ?? '')));
        if ($examId < 1 || $id < 1 || $qText === '') {
            jsonOut(['error' => 'Soal dan pilihan jawaban wajib diisi'], 400);
        }
        $cleanOpts = validateQuestionOptions($b['options'] ?? null, $correct);
        $pdo->beginTransaction();
        $meta = getExamContext($pdo, $examId);
        $st = $pdo->prepare('SELECT * FROM questions WHERE id = ? AND exam_id = ?');
        $st->execute([$id, $examId]);
        $old = $st->fetch();
        if (!$old) { $pdo->rollBack(); jsonOut(['error' => 'Soal tidak ditemukan di paket ini'], 404); }
        $st = $pdo->prepare('SELECT COUNT(*) FROM drafts WHERE exam_id = ?');
        $st->execute([$examId]);
        if ((int)$st->fetchColumn() > 0) { $pdo->rollBack(); jsonOut(['error' => 'Masih ada pengerjaan tersimpan. Selesaikan atau reset draft paket sebelum edit soal.'], 409); }
        freezeExamAttempts($pdo, $examId);
        $qVis = array_key_exists('question_visual', $b)
            ? sanitizeVisual((string)$b['question_visual'])
            : (string)$old['question_visual'];
        $up = $pdo->prepare('UPDATE questions SET question_text = ?, question_visual = ?, options_json = ?, correct_key = ?, explanation = ? WHERE id = ? AND exam_id = ?');
        $up->execute([$qText, $qVis, json_encode($cleanOpts, JSON_UNESCAPED_UNICODE), $correct, trim((string)($b['explanation'] ?? '')), $id, $examId]);
        $pdo->commit();
        $keyNote = strtoupper((string)$old['correct_key']) === $correct ? "Kunci: {$correct}" : "Kunci: {$old['correct_key']} → {$correct}";
        logActivity($pdo, 'admin_edit_question', 'Admin', (string)($meta['class_name'] ?? ''), (string)($meta['subject'] ?? ''), (string)($meta['title'] ?? "Paket #{$examId}"), "Edit soal #{$old['number']} ({$keyNote})");
        jsonOut(['ok' => true, 'id' => $id]);
    }

    if ($action === 'admin_delete_question' && $method === 'POST') {
        requireAdmin($appSecret);
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        $id = (int)($b['id'] ?? 0);
        if ($examId < 1 || $id < 1) {
            jsonOut(['error' => 'Parameter soal tidak valid'], 400);
        }
        $pdo->beginTransaction();
        $meta = getExamContext($pdo, $examId);
        $st = $pdo->prepare('SELECT id, number, question_text FROM questions WHERE id = ? AND exam_id = ?');
        $st->execute([$id, $examId]);
        $old = $st->fetch();
        if (!$old) { $pdo->rollBack(); jsonOut(['error' => 'Soal tidak ditemukan di paket ini'], 404); }
        $st = $pdo->prepare('SELECT COUNT(*) FROM drafts WHERE exam_id = ?');
        $st->execute([$examId]);
        if ((int)$st->fetchColumn() > 0) {
            $pdo->rollBack();
            jsonOut(['error' => 'Masih ada pengerjaan tersimpan. Selesaikan atau reset draft paket sebelum menghapus soal.'], 409);
        }
        freezeExamAttempts($pdo, $examId);
        $del = $pdo->prepare('DELETE FROM questions WHERE id = ? AND exam_id = ?');
        $del->execute([$id, $examId]);
        $remStmt = $pdo->prepare('SELECT id FROM questions WHERE exam_id = ? ORDER BY number ASC, id ASC');
        $remStmt->execute([$examId]);
        $remIds = $remStmt->fetchAll(PDO::FETCH_COLUMN);
        $renum = $pdo->prepare('UPDATE questions SET number = ? WHERE id = ?');
        foreach ($remIds as $idx => $qid) {
            $renum->execute([$idx + 1, (int)$qid]);
        }
        $remaining = count($remIds);
        $pdo->commit();
        logActivity($pdo, 'admin_delete_question', 'Admin', (string)($meta['class_name'] ?? ''), (string)($meta['subject'] ?? ''), (string)($meta['title'] ?? "Paket #{$examId}"), "Hapus soal #{$old['number']} (sisa {$remaining} soal)");
        jsonOut(['ok' => true, 'remaining' => $remaining]);
    }

    // 10. ADMIN RESET EXAM SCORES
    if ($action === 'admin_reset_exam_scores' && $method === 'POST') {
        requireAdmin($appSecret);
        $b = getJsonBody();
        $examId = (int)($b['exam_id'] ?? 0);
        if (!$examId) jsonOut(['error' => 'exam_id wajib diisi'], 400);
        $ctx = getExamContext($pdo, $examId);
        $pdo->beginTransaction();
        $s1 = $pdo->prepare("DELETE FROM attempts WHERE exam_id = ?"); $s1->execute([$examId]);
        $s2 = $pdo->prepare("DELETE FROM drafts WHERE exam_id = ?"); $s2->execute([$examId]);
        $pdo->commit();
        logActivity($pdo, 'admin_reset', 'Admin', (string)($ctx['class_name'] ?? ''), (string)($ctx['subject'] ?? ''), (string)($ctx['title'] ?? "Paket #{$examId}"), "Reset skor ({$s1->rowCount()} nilai, {$s2->rowCount()} draft)");
        jsonOut(['ok' => true, 'deleted_attempts' => $s1->rowCount(), 'deleted_drafts' => $s2->rowCount()]);
    }

    // 11. ADMIN DELETE
    if ($action === 'admin_delete' && $method === 'POST') {
        requireAdmin($appSecret);
        $b = getJsonBody();
        $type = (string)($b['type'] ?? '');
        $id = (int)($b['id'] ?? 0);
        $allowed = ['exam' => 'exams', 'question' => 'questions', 'attempt' => 'attempts', 'student' => 'students', 'draft' => 'drafts'];
        if (!isset($allowed[$type]) || !$id) jsonOut(['error' => 'Parameter tidak valid'], 400);
        $logStudent = 'Admin'; $logClass = ''; $logSubj = ''; $logTitle = ucfirst($type) . " #{$id}"; $logDetail = "Hapus {$type} #{$id}";
        if ($type === 'exam') {
            $ctx = getExamContext($pdo, $id);
            if ($ctx) {
                $logClass = (string)$ctx['class_name'];
                $logSubj = (string)$ctx['subject'];
                $logTitle = (string)$ctx['title'];
                $logDetail = "Hapus paket soal ({$logSubj})";
            }
        } elseif ($type === 'attempt') {
            $q = $pdo->prepare("SELECT a.score, s.name AS student_name, cl.name AS class_name, e.subject, e.title FROM attempts a JOIN students s ON a.student_id=s.id JOIN exams e ON a.exam_id=e.id JOIN classes cl ON e.class_id=cl.id WHERE a.id=?");
            $q->execute([$id]);
            if ($r = $q->fetch()) {
                $logStudent = (string)$r['student_name'];
                $logClass = (string)$r['class_name'];
                $logSubj = (string)$r['subject'];
                $logTitle = (string)$r['title'];
                $logDetail = "Hapus riwayat nilai (Skor: {$r['score']})";
            }
        } elseif ($type === 'student') {
            $q = $pdo->prepare("SELECT s.name AS student_name, cl.name AS class_name FROM students s JOIN classes cl ON s.class_id=cl.id WHERE s.id=?");
            $q->execute([$id]);
            if ($r = $q->fetch()) {
                $logStudent = (string)$r['student_name'];
                $logClass = (string)$r['class_name'];
                $logTitle = 'Kelola Siswa';
                $logDetail = "Hapus siswa {$r['student_name']}";
            }
        } elseif ($type === 'draft') {
            $q = $pdo->prepare("SELECT s.name AS student_name, cl.name AS class_name, e.subject, e.title FROM drafts d JOIN students s ON d.student_id=s.id JOIN exams e ON d.exam_id=e.id JOIN classes cl ON e.class_id=cl.id WHERE d.id=?");
            $q->execute([$id]);
            if ($r = $q->fetch()) {
                $logStudent = (string)$r['student_name'];
                $logClass = (string)$r['class_name'];
                $logSubj = (string)$r['subject'];
                $logTitle = (string)$r['title'];
                $logDetail = "Hapus draft pengerjaan";
            }
        }
        $pdo->prepare("DELETE FROM {$allowed[$type]} WHERE id = ?")->execute([$id]);
        logActivity($pdo, 'admin_delete', $logStudent, $logClass, $logSubj, $logTitle, $logDetail);
        jsonOut(['ok' => true]);
    }

    // 11B. ADMIN UPLOAD IMAGE
    if ($action === 'admin_upload_image' && $method === 'POST') {
        requireAdmin($appSecret);
        if (empty($_FILES['image']['tmp_name'])) jsonOut(['error' => 'File gambar tidak ditemukan'], 400);
        $f = $_FILES['image'];
        if ($f['size'] > 3 * 1024 * 1024) jsonOut(['error' => 'Ukuran maksimal gambar 3 MB'], 400);
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($f['tmp_name']);
        $map = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp', 'image/gif' => 'gif'];
        if (!isset($map[$mime])) jsonOut(['error' => 'Format harus PNG, JPG, WEBP, atau GIF'], 400);
        $uploadDir = __DIR__ . '/assets/uploads';
        if (!is_dir($uploadDir)) mkdir($uploadDir, 0755, true);
        $fname = 'q_' . date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.' . $map[$mime];
        if (!move_uploaded_file($f['tmp_name'], $uploadDir . '/' . $fname)) {
            jsonOut(['error' => 'Gagal menyimpan file gambar'], 500);
        }
        logActivity($pdo, 'admin_upload_image', 'Admin', '', '', 'Upload Gambar Soal', 'assets/uploads/' . $fname);
        jsonOut(['url' => 'assets/uploads/' . $fname]);
    }

    // 12. ADMIN TOGGLE SOUND
    if ($action === 'admin_toggle_sound' && $method === 'POST') {
        requireAdmin($appSecret);
        $b = getJsonBody();
        $enabled = !empty($b['enabled']) ? '1' : '0';
        $pdo->prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('sound_enabled', ?)")->execute([$enabled]);
        logActivity($pdo, 'admin_setting', 'Admin', '', '', 'Pengaturan Suara', $enabled === '1' ? 'Mengaktifkan suara siswa' : 'Mematikan suara siswa');
        jsonOut(['ok' => true, 'sound_enabled' => ($enabled === '1')]);
    }

    // 13. ADMIN CHANGE PIN
    if ($action === 'admin_change_pin' && $method === 'POST') {
        requireAdmin($appSecret);
        $b = getJsonBody();
        $newPin = trim((string)($b['new_pin'] ?? ''));
        if (!preg_match('/^\d{4,8}$/', $newPin)) jsonOut(['error' => 'PIN baru harus 4 sampai 8 digit angka'], 400);
        $pdo->prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_pin_hash', ?)")->execute([hash('sha256', 'caberawit-pin:' . $newPin)]);
        logActivity($pdo, 'admin_change_pin', 'Admin', '', '', 'Pengaturan PIN', 'Mengubah PIN Panel Admin');
        jsonOut(['ok' => true]);
    }

    jsonOut(['error' => 'Endpoint tidak dikenal'], 404);
} catch (Throwable $e) {
    jsonOut(['error' => 'Server error: ' . $e->getMessage()], 500);
}
