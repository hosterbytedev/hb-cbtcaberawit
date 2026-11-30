/* ==========================================================================
   CBT Caberawit — Frontend Application (Duolingo-Style, Zero-Login, Admin Panel)
   ========================================================================== */
(() => {
  'use strict';

  const API = 'api.php';
  const appEl = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const confettiLayer = document.getElementById('confetti-layer');

  const state = {
    soundAllowed: false, // Controlled by Admin (default DISABLED)
    soundOn: localStorage.getItem('cbt_cbw_sound') !== '0',
    adminToken: sessionStorage.getItem('cbt_cbw_admin_token') || '',
    categoryFilter: 'ALL',
    statusFilter: 'ALL',
    examSearch: '',
    studentSearch: '',
    adminSearch: '',
    adminClassFilter: 'ALL',
    adminTab: 'attempts',
    liveAutoPlay: true,
    liveCountdown: 5,
    quiz: null,
    timerInterval: null,
    livePollInterval: null,
  };

  // ---------- Audio (Web Audio API — strictly gated by Admin soundAllowed) ----------
  let audioCtx = null;
  function playTone(type) {
    if (!state.soundAllowed || !state.soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const beep = (freq, start, dur, wave = 'sine', gainVal = 0.14) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(gainVal, now + start);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur);
      };
      if (type === 'tap') beep(520, 0, 0.06, 'sine', 0.08);
      if (type === 'correct') { beep(587.33, 0, 0.12, 'triangle', 0.16); beep(880, 0.1, 0.22, 'triangle', 0.18); }
      if (type === 'wrong') { beep(260, 0, 0.14, 'sawtooth', 0.08); beep(200, 0.12, 0.2, 'sawtooth', 0.07); }
      if (type === 'finish') {
        beep(523.25, 0, 0.14, 'triangle', 0.16);
        beep(659.25, 0.12, 0.14, 'triangle', 0.16);
        beep(783.99, 0.24, 0.14, 'triangle', 0.16);
        beep(1046.5, 0.36, 0.36, 'triangle', 0.18);
      }
    } catch (_) {}
  }

  function speakText(raw) {
    if (!state.soundAllowed) return;
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const clean = String(raw || '').replace(/[\u0600-\u06FF]+/g, '').replace(/\.\.\.\./g, 'titik titik').trim();
    if (!clean) return;
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = 'id-ID';
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  }

  function launchConfetti() {
    confettiLayer.innerHTML = '';
    const colors = ['#10B981', '#58CC02', '#1CB0F6', '#FFC800', '#FF6EB4', '#CE82FF'];
    for (let i = 0; i < 42; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = Math.random() * 100 + 'vw';
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = (Math.random() * 0.7) + 's';
      piece.style.animationDuration = (2.1 + Math.random() * 1.1) + 's';
      confettiLayer.appendChild(piece);
    }
    setTimeout(() => { confettiLayer.innerHTML = ''; }, 3500);
  }

  // ---------- Helpers ----------
  function esc(str) {
    return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatRichText(str) {
    let s = esc(str || '');
    s = s.replace(/\[\[frac:([^|]+)\|([^\]]+)\]\]/g, '<span class="frac"><span class="num">$1</span><span class="den">$2</span></span>');
    s = s.replace(/([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+(?:\s+[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF،؛؟ـ]+)*)/g,
      '<span class="rtl-text" dir="rtl">$1</span>');
    return s;
  }

  function renderVisual(v) {
    if (!v) return '';
    const s = String(v).trim();
    if (s.startsWith('<svg')) return s;
    if (/^(assets\/|https?:\/\/|\/)/i.test(s)) return `<img src="${esc(s)}" alt="Gambar soal" loading="lazy">`;
    return '';
  }

  function formatDateID(iso) {
    if (!iso) return '-';
    const p = String(iso).slice(0, 10).split('-');
    if (p.length !== 3) return iso;
    const m = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${parseInt(p[2], 10)} ${m[parseInt(p[1], 10) - 1] || p[1]} ${p[0]}`;
  }

  function renderScheduleBadge(isoDate) {
    if (!isoDate) return '';
    const dStr = String(isoDate).slice(0, 10);
    const nowWib = new Date(Date.now() + 7 * 3600 * 1000);
    const todayStr = nowWib.toISOString().slice(0, 10);
    const tomStr = new Date(nowWib.getTime() + 86400 * 1000).toISOString().slice(0, 10);
    if (dStr === todayStr) return '<span class="sched-badge sched-today">🔥 HARI INI</span>';
    if (dStr === tomStr) return '<span class="sched-badge sched-tomorrow">⏰ BESOK</span>';
    const parts = dStr.split('-');
    if (parts.length !== 3) return `<span class="sched-badge sched-past">📅 ${esc(dStr)}</span>`;
    const dt = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
    const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const label = `${days[dt.getUTCDay()]}, ${Number(parts[2])} ${months[Number(parts[1]) - 1]}`;
    return dStr > tomStr
      ? `<span class="sched-badge sched-upcoming">📅 ${label}</span>`
      : `<span class="sched-badge sched-past">🗂️ ${label}</span>`;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}m ${r}d` : `${r} detik`;
  }

  function renderStars(count) {
    const n = Math.max(0, Math.min(3, Number(count) || 0));
    return '⭐'.repeat(n) + '☆'.repeat(3 - n);
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  async function apiGet(action, params = {}, withAdmin = false) {
    const q = new URLSearchParams({ action, ...params });
    const headers = {};
    if (withAdmin && state.adminToken) headers['X-Admin-Token'] = state.adminToken;
    const res = await fetch(`${API}?${q.toString()}`, { headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal memuat data');
    return data;
  }

  async function apiPost(action, body = {}, withAdmin = false) {
    const headers = { 'Content-Type': 'application/json' };
    if (withAdmin && state.adminToken) headers['X-Admin-Token'] = state.adminToken;
    const res = await fetch(`${API}?action=${encodeURIComponent(action)}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Permintaan gagal');
    return data;
  }

  async function apiUploadImage(file) {
    const fd = new FormData();
    fd.append('image', file);
    const headers = {};
    if (state.adminToken) headers['X-Admin-Token'] = state.adminToken;
    const res = await fetch(`${API}?action=admin_upload_image`, {
      method: 'POST',
      headers,
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal mengunggah gambar');
    return data.url;
  }

  function renderVisualField(visualVal, scopeAttr) {
    const vis = String(visualVal || '').trim();
    const previewHtml = vis ? renderVisual(vis) : '';
    return `
      <div class="qb-vis-box" ${scopeAttr}>
        <div class="qb-vis-head">
          <span>🖼️ Gambar / Ilustrasi SVG (Opsional)</span>
          <div class="qb-vis-btns">
            <label class="btn btn-blue btn-sm qb-vis-upbtn">
              <span class="qb-vis-uplabel">📤 Upload Gambar</span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="qb-vis-file" ${scopeAttr} hidden>
            </label>
            ${vis ? `<button type="button" class="btn btn-red btn-sm qb-vis-clear" ${scopeAttr}>🗑️ Hapus</button>` : ''}
          </div>
        </div>
        <div class="question-bank-visual qb-vis-preview" ${previewHtml ? '' : 'style="display:none;"'}>${previewHtml}</div>
        <textarea class="input qb-vis-input" ${scopeAttr} rows="2" placeholder="Otomatis terisi saat upload gambar, atau tempel URL gambar / kode &lt;svg&gt;...&lt;/svg&gt;...">${esc(vis)}</textarea>
      </div>
    `;
  }

  function bindVisualControls(rootEl, syncBefore, setValForScope, redraw) {
    if (!rootEl) return;
    rootEl.querySelectorAll('.qb-vis-box[data-vis-scope]').forEach(box => {
      const scope = box.dataset.visScope;
      const inp = box.querySelector('.qb-vis-input');
      const prev = box.querySelector('.qb-vis-preview');
      const clr = box.querySelector('.qb-vis-clear');
      const fileInp = box.querySelector('.qb-vis-file');
      const upLabel = box.querySelector('.qb-vis-uplabel');
      if (inp) {
        inp.oninput = () => {
          const val = inp.value;
          setValForScope(scope, val);
          if (prev) {
            const html = val.trim() ? renderVisual(val.trim()) : '';
            prev.innerHTML = html;
            prev.style.display = html ? '' : 'none';
          }
        };
      }
      if (clr) {
        clr.onclick = () => {
          if (syncBefore) syncBefore();
          setValForScope(scope, '');
          redraw();
        };
      }
      if (fileInp) {
        fileInp.onchange = async () => {
          const file = fileInp.files?.[0];
          if (!file) return;
          if (syncBefore) syncBefore();
          if (upLabel) upLabel.textContent = '⏳ Upload...';
          fileInp.disabled = true;
          try {
            const url = await apiUploadImage(file);
            setValForScope(scope, url);
            redraw();
          } catch (err) {
            alert(err.message);
            if (upLabel) upLabel.textContent = '📤 Upload Gambar';
            fileInp.disabled = false;
          }
        };
      }
    });
  }

  function stopTimer() {
    if (state.timerInterval) { clearInterval(state.timerInterval); state.timerInterval = null; }
    if (state.livePollInterval) { clearInterval(state.livePollInterval); state.livePollInterval = null; }
  }

  function navigate(hash) {
    stopTimer();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (window.location.hash === hash) route();
    else window.location.hash = hash;
  }

  function renderTopbar(showHomeBtn = false, adminMode = false) {
    return `
      <header class="topbar">
        <div class="topbar-inner">
          <div class="brand" onclick="window.__cbt.go('#/')">
            <div class="brand-badge" style="background:#00843D;border-bottom-color:#00632D;">🌙</div>
            <div>
              <div class="brand-title" style="color:#00632D;">CBT Caberawit</div>
              <div class="brand-sub">Kelompok Sendangharjo Tuban</div>
            </div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            ${showHomeBtn ? `<button class="btn btn-ghost btn-sm" onclick="window.__cbt.go('#/')">🏠 Beranda</button>` : ''}
            ${adminMode ? '' : `<button class="btn btn-ghost btn-sm" onclick="window.__cbt.openAdmin()">🛡️ Admin</button>`}
          </div>
        </div>
      </header>
    `;
  }

  // ---------- 1. HOME SCREEN (Choose Caberawit Class) ----------
  async function renderHome() {
    appEl.innerHTML = `${renderTopbar(false)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Memuat kelas Caberawit...</p></div></div>`;
    try {
      const data = await apiGet('home');
      state.soundAllowed = !!data.sound_enabled;
      const classes = data.classes || [];
      appEl.innerHTML = `
        ${renderTopbar(false)}
        <main class="container home-compact">
          <div class="hero-box">
            <h1>Assalamu'alaikum! Pilih Kelas Ngajimu 🌙</h1>
            <p>CBT Caberawit Kelompok Sendangharjo Tuban • Tanpa perlu login!</p>
          </div>
          <div class="classes-grid">
            ${classes.map(cl => `
              <div class="class-tile" onclick="window.__cbt.go('#/class/${cl.id}')">
                <div class="child-card-banner" style="background:${esc(cl.theme_color)};height:7px;"></div>
                <div class="class-tile-avatar" style="background:${esc(cl.theme_color)}18;border:2.5px solid ${esc(cl.theme_color)};">
                  ${esc(cl.avatar_emoji)}
                </div>
                <h2 class="class-tile-name">${esc(cl.name)}</h2>
                <div class="class-tile-pill" style="background:${esc(cl.theme_color)}">${esc(cl.short_label)}</div>
                <div class="class-tile-stats">
                  <span class="stat-chip">📚 ${cl.exam_count} Paket Soal</span>
                  <span class="stat-chip">👦 ${cl.student_count} Siswa</span>
                </div>
              </div>
            `).join('')}
          </div>
        </main>
      `;
    } catch (e) { renderError(e.message); }
  }

  // ---------- 2. CLASS SCREEN (Pick Student Name or Add New Name) ----------
  async function renderClass(classId) {
    appEl.innerHTML = `${renderTopbar(true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Memuat daftar siswa...</p></div></div>`;
    try {
      const data = await apiGet('class_detail', { class_id: classId });
      state.soundAllowed = !!data.sound_enabled;
      const { class_info: cls, students, exam_count } = data;

      const drawList = () => {
        const q = (state.studentSearch || '').trim().toLowerCase();
        const filtered = q ? students.filter(s => s.name.toLowerCase().includes(q)) : students;
        const listEl = document.getElementById('student-list-area');
        if (!listEl) return;
        listEl.innerHTML = filtered.length ? `
          <div class="grade-list">
            ${filtered.map(s => `
              <div class="grade-card" onclick="window.__cbt.go('#/student/${s.id}')">
                <div style="display:flex;align-items:center;gap:12px;">
                  <div style="font-size:34px;">${esc(s.avatar_emoji)}</div>
                  <div>
                    <div class="grade-title" style="font-size:21px;">${esc(s.name)}</div>
                    <div class="grade-meta">⭐ ${s.total_stars} • ✅ ${s.attempts_count}x latihan</div>
                  </div>
                </div>
                <div class="btn btn-green btn-sm">Masuk ➡️</div>
              </div>
            `).join('')}
          </div>
        ` : `<div class="empty-box">${q ? `Siswa "${esc(state.studentSearch)}" belum terdaftar. Klik tombol "+ Nama Baru" di atas!` : 'Belum ada nama siswa di kelas ini. Klik "+ Nama Baru" untuk langsung mulai!'}</div>`;
      };

      appEl.innerHTML = `
        ${renderTopbar(true)}
        <main class="container ${Number(cls.is_tk) ? 'tk-mode' : ''}">
          <div class="back-row">
            <button class="btn btn-ghost btn-sm" onclick="window.__cbt.go('#/')">⬅️ Ganti Kelas</button>
            <button class="btn btn-blue btn-sm" id="btn-add-student-quick">➕ Nama Baru</button>
          </div>
          <div class="profile-banner" style="background:${esc(cls.theme_color)};border-bottom-color:${esc(cls.theme_dark)}">
            <div class="profile-banner-emoji">${esc(cls.avatar_emoji)}</div>
            <div>
              <h2>${esc(cls.name)}</h2>
              <p>${exam_count} Paket Soal Tersedia • Pilih namamu untuk mulai</p>
            </div>
          </div>

          <div class="search-bar">
            <span class="search-icon">🔍</span>
            <input type="search" id="student-search-input" placeholder="Cari namamu..." value="${esc(state.studentSearch)}" autocomplete="off">
            <button type="button" class="search-clear" id="student-search-clear" style="display:${state.studentSearch ? 'inline-flex' : 'none'};">✕</button>
          </div>

          <div id="student-list-area"></div>
        </main>
      `;

      const si = document.getElementById('student-search-input');
      const sc = document.getElementById('student-search-clear');
      si.addEventListener('input', () => {
        state.studentSearch = si.value;
        sc.style.display = si.value ? 'inline-flex' : 'none';
        drawList();
      });
      sc.addEventListener('click', () => {
        state.studentSearch = ''; si.value = ''; sc.style.display = 'none'; si.focus(); drawList();
      });
      document.getElementById('btn-add-student-quick').onclick = () => openQuickStudentModal(cls);

      drawList();
    } catch (e) { renderError(e.message); }
  }

  function openQuickStudentModal(cls) {
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="qs-backdrop">
        <div class="modal-box" style="max-width:420px;">
          <div class="modal-header">
            <h3>➕ Tambah Nama Siswa</h3>
            <button class="icon-btn" id="close-qs">✕</button>
          </div>
          <p style="font-size:15px;font-weight:700;color:var(--text-muted);margin:0 0 12px;">
            Ketik nama panggilan atau nama lengkap untuk <strong>${esc(cls.name)}</strong>:
          </p>
          <div class="form-group">
            <input class="input" id="qs-name" placeholder="Contoh: Aisyah / Farhan" autofocus>
          </div>
          <div id="qs-err" style="color:var(--duo-red-dark);font-weight:800;font-size:14px;margin-bottom:8px;"></div>
          <button class="btn btn-green btn-block" id="qs-save">Mulai Latihan ➡️</button>
        </div>
      </div>
    `;
    const close = () => { modalRoot.innerHTML = ''; };
    document.getElementById('close-qs').onclick = close;
    document.getElementById('qs-backdrop').onclick = (e) => { if (e.target.id === 'qs-backdrop') close(); };
    const submit = async () => {
      const name = document.getElementById('qs-name').value.trim();
      try {
        const res = await apiPost('add_student_public', { class_id: cls.id, name });
        close();
        navigate(`#/student/${res.id}`);
      } catch (e) { document.getElementById('qs-err').textContent = e.message; }
    };
    document.getElementById('qs-save').onclick = submit;
    document.getElementById('qs-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  }

  // ---------- 3. STUDENT EXAMS SCREEN ----------
  async function renderStudentExams(studentId) {
    appEl.innerHTML = `${renderTopbar(true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Memuat paket soal ngaji...</p></div></div>`;
    try {
      const data = await apiGet('student_exams', { student_id: studentId });
      state.soundAllowed = !!data.sound_enabled;
      const { student, exams, stats } = data;
      const categories = ['ALL', ...Array.from(new Set(exams.map(e => e.category)))];
      if (!categories.includes(state.categoryFilter)) state.categoryFilter = 'ALL';

      const completedCount = exams.filter(e => Number(e.attempt_count) > 0).length;
      const pctDone = exams.length ? Math.round((completedCount / exams.length) * 100) : 0;

      const examPriority = (ex) => Number(ex.draft_total) > 0 ? 0 : (Number(ex.attempt_count) === 0 ? 1 : 2);

      const draw = () => {
        const q = (state.examSearch || '').trim().toLowerCase();
        let filtered = state.categoryFilter === 'ALL' ? exams.slice() : exams.filter(e => e.category === state.categoryFilter);
        if (q) filtered = filtered.filter(e => `${e.subject} ${e.title} ${e.category} ${e.description}`.toLowerCase().includes(q));

        const baseCnt = filtered.length;
        const todoCnt = filtered.filter(e => Number(e.attempt_count) === 0 || Number(e.draft_total) > 0).length;
        const doneCnt = filtered.filter(e => Number(e.attempt_count) > 0).length;

        if (state.statusFilter === 'TODO') filtered = filtered.filter(e => Number(e.attempt_count) === 0 || Number(e.draft_total) > 0);
        else if (state.statusFilter === 'DONE') filtered = filtered.filter(e => Number(e.attempt_count) > 0);

        filtered.sort((a, b) => {
          const d = examPriority(a) - examPriority(b);
          if (d !== 0) return d;
          return String(a.exam_date || '').localeCompare(String(b.exam_date || '')) || (Number(a.id) - Number(b.id));
        });

        const area = document.getElementById('student-exams-area');
        if (!area) return;
        area.innerHTML = `
          <div class="filter-tabs" style="margin-bottom:10px;">
            <button class="filter-pill ${state.statusFilter === 'ALL' ? 'active' : ''}" data-st="ALL">📋 Semua (${baseCnt})</button>
            <button class="filter-pill ${state.statusFilter === 'TODO' ? 'active' : ''}" data-st="TODO">🔥 Belum Selesai (${todoCnt})</button>
            <button class="filter-pill ${state.statusFilter === 'DONE' ? 'active' : ''}" data-st="DONE">✅ Sudah Selesai (${doneCnt})</button>
          </div>
          ${categories.length > 2 ? `
            <div class="filter-tabs">
              ${categories.map(cat => `<button class="filter-pill ${state.categoryFilter === cat ? 'active' : ''}" data-cat="${esc(cat)}">${cat === 'ALL' ? '🏷️ Semua Kategori' : esc(cat)}</button>`).join('')}
            </div>
          ` : ''}
          <div class="exam-list">
            ${filtered.length ? filtered.map(ex => {
              const hasDraft = Number(ex.draft_total) > 0;
              const isDone = Number(ex.attempt_count) > 0;
              const isHigh = Number(ex.best_score) >= 80;
              const statusCls = hasDraft ? 'status-progress' : (!isDone ? 'status-todo' : (isHigh ? 'status-done' : 'status-retry'));
              const draftPct = hasDraft ? Math.round((Number(ex.draft_answered) / Number(ex.draft_total)) * 100) : 0;
              return `
                <div class="exam-card ${statusCls}" onclick="window.__cbt.go('#/exam/${student.id}/${ex.id}')">
                  <div class="exam-card-top">
                    <div>
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                        <span class="subject-badge" style="margin:0;">${esc(ex.subject)}</span>
                        ${renderScheduleBadge(ex.exam_date)}
                      </div>
                      <h3 class="exam-title">${esc(ex.title)}</h3>
                    </div>
                    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
                      ${hasDraft ? `<div class="resume-pill">⏸️ Lanjut (${ex.draft_answered}/${ex.draft_total})</div>` : ''}
                      ${isDone ? `<div class="score-pill ${isHigh ? 'high' : ''}">${isHigh ? '✅' : '🔁'} ⭐ ${ex.best_score}</div>` : (hasDraft ? '' : `<div class="score-pill" style="background:var(--duo-blue-soft);color:var(--duo-blue-dark);">🆕 Mulai</div>`)}
                    </div>
                  </div>
                  ${hasDraft ? `<div class="progress-track" style="height:10px;"><div class="progress-fill" style="width:${Math.max(6, draftPct)}%;background:var(--duo-amber);"></div></div>` : ''}
                  ${ex.description ? `<div style="font-size:15px;font-weight:700;color:var(--text-muted);">${esc(ex.description)}</div>` : ''}
                  <div class="exam-meta-row">
                    <span>📝 ${ex.question_count} Soal</span>
                    <span>🏷️ ${esc(ex.category)}</span>
                    ${isDone ? `<span>🔁 ${ex.attempt_count}x (Terakhir: ${ex.last_score}${!isHigh ? ' • Yuk ulangi!' : ''})</span>` : ''}
                  </div>
                </div>
              `;
            }).join('') : `<div class="empty-box">${q ? `🔍 Tidak ditemukan paket soal untuk "${esc(state.examSearch)}"` : '📚 Belum ada paket soal di kelas ini.'}</div>`}
          </div>
        `;
        area.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { playTone('tap'); state.statusFilter = b.dataset.st; draw(); });
        area.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { playTone('tap'); state.categoryFilter = b.dataset.cat; draw(); });
      };

      appEl.innerHTML = `
        ${renderTopbar(true)}
        <main class="container ${Number(student.is_tk) ? 'tk-mode' : ''}">
          <div class="back-row">
            <button class="btn btn-ghost btn-sm" onclick="window.__cbt.go('#/class/${student.class_id}')">⬅️ Ganti Nama</button>
          </div>
          <div class="profile-banner" style="background:${esc(student.theme_color)};border-bottom-color:${esc(student.theme_dark)}">
            <div class="profile-banner-emoji">${esc(student.avatar_emoji)}</div>
            <div>
              <h2>Halo, ${esc(student.name)}! 👋</h2>
              <p>${esc(student.class_name)} • ⭐ ${stats.total_stars} Bintang • Rata-rata: ${stats.avg_score || 0}</p>
            </div>
          </div>

          <div class="grade-progress-box">
            <div class="grade-progress-top">
              <span>🎯 Progres ${esc(student.name)}: ${completedCount} dari ${exams.length} paket soal selesai</span>
              <span style="color:var(--duo-green-dark);">${pctDone}%</span>
            </div>
            <div class="progress-track" style="height:14px;">
              <div class="progress-fill" style="width:${Math.max(pctDone > 0 ? 6 : 0, pctDone)}%"></div>
            </div>
          </div>

          <div class="search-bar">
            <span class="search-icon">🔍</span>
            <input type="search" id="exam-search-input" placeholder="Cari materi atau judul soal ngaji..." value="${esc(state.examSearch)}" autocomplete="off">
            <button type="button" class="search-clear" id="exam-search-clear" style="display:${state.examSearch ? 'inline-flex' : 'none'};">✕</button>
          </div>

          <div id="student-exams-area"></div>
        </main>
      `;

      const ei = document.getElementById('exam-search-input');
      const ec = document.getElementById('exam-search-clear');
      ei.addEventListener('input', () => { state.examSearch = ei.value; ec.style.display = ei.value ? 'inline-flex' : 'none'; draw(); });
      ec.addEventListener('click', () => { state.examSearch = ''; ei.value = ''; ec.style.display = 'none'; ei.focus(); draw(); });
      draw();
    } catch (e) { renderError(e.message); }
  }

  // ---------- 4. EXAM PRE-START SCREEN ----------
  async function renderExamIntro(studentId, examId) {
    appEl.innerHTML = `${renderTopbar(true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Menyiapkan soal...</p></div></div>`;
    try {
      const data = await apiGet('exam', { student_id: studentId, exam_id: examId });
      state.soundAllowed = !!data.sound_enabled;
      const { exam, student, questions, history } = data;
      let draft = data.draft || null;
      const isTk = Number(exam.is_tk) === 1;
      let selectedMode = exam.default_mode || 'practice';
      let shuffleQ = true; // Default shuffle ON for all classes!

      const resumeFromDraft = () => {
        if (!draft) return;
        const qById = new Map(questions.map(q => [Number(q.id), q]));
        let ordered = (draft.question_order || []).map(id => qById.get(Number(id))).filter(Boolean);
        if (ordered.length !== questions.length) ordered = questions.slice();
        startQuiz(exam, student, ordered, draft.mode || selectedMode, true, draft);
      };

      const draw = () => {
        appEl.innerHTML = `
          ${renderTopbar(true)}
          <main class="container ${isTk ? 'tk-mode' : ''}">
            <div class="back-row">
              <button class="btn btn-ghost btn-sm" onclick="window.__cbt.go('#/student/${student.id}')">⬅️ Daftar Paket Soal</button>
            </div>

            ${draft ? `
              <div class="resume-card">
                <h3>⏸️ Ada latihan yang belum selesai!</h3>
                <div class="exam-meta-row" style="margin-bottom:14px;color:#5A4100;">
                  <span>✅ Terjawab: <strong>${draft.answered_count} / ${draft.total_questions} soal</strong></span>
                  <span>📍 Soal ke-${Math.min(draft.current_index + 1, Math.max(1, draft.total_questions))}</span>
                  <span>⏱️ ${formatDuration(draft.elapsed_seconds)}</span>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:10px;">
                  <button class="btn btn-green" style="flex:1;min-width:220px;" id="btn-resume-draft">
                    ▶️ LANJUTKAN LATIHAN (SOAL KE-${Math.min(draft.current_index + 1, Math.max(1, draft.total_questions))})
                  </button>
                  <button class="btn btn-ghost btn-sm" id="btn-discard-draft">🔁 Mulai dari Awal</button>
                </div>
              </div>
            ` : ''}

            <div class="prestart-card">
              <span class="subject-badge">${esc(exam.subject)} • ${esc(exam.class_name)}</span>
              <h1 style="margin:6px 0 8px;font-size:clamp(22px,5vw,28px);font-weight:900;">${esc(exam.title)}</h1>
              <div class="exam-meta-row" style="margin-bottom:14px;">
                <span>👤 ${esc(student.name)}</span>
                <span>📅 ${formatDateID(exam.exam_date)}</span>
                <span>📝 ${questions.length} Soal</span>
              </div>
              ${exam.description ? `<p style="font-size:17px;font-weight:700;color:var(--text-muted);margin:0 0 14px;">${esc(exam.description)}</p>` : ''}

              <div style="font-size:17px;font-weight:900;margin-top:16px;">Pilih Cara Mengerjakan:</div>
              <div class="mode-grid">
                <button type="button" class="mode-option ${selectedMode === 'practice' ? 'selected' : ''}" id="mode-practice">
                  <h4>🌟 Mode Latihan (Ala Duolingo)</h4>
                  <p>Jawab langsung dicek benar/salah + penjelasan tiap soal!</p>
                </button>
                <button type="button" class="mode-option ${selectedMode === 'cbt' ? 'selected' : ''}" id="mode-cbt">
                  <h4>📝 Mode Ulangan (CBT)</h4>
                  <p>Jawab semua soal sampai akhir, bisa loncat nomor, nilai di akhir.</p>
                </button>
              </div>

              <label class="toggle-row">
                <span>🔀 Acak urutan soal &amp; pilihan jawaban</span>
                <input type="checkbox" id="chk-shuffle" ${shuffleQ ? 'checked' : ''}>
              </label>

              <button class="btn btn-green btn-block" id="btn-start-quiz" style="font-size:21px;min-height:62px;" ${questions.length ? '' : 'disabled'}>
                🚀 MULAI LATIHAN (${questions.length} SOAL)
              </button>

              ${history.length ? `
                <div style="margin-top:22px;padding-top:16px;border-top:2px dashed var(--border);">
                  <div style="font-size:16px;font-weight:900;margin-bottom:8px;">📊 Riwayat Nilai ${esc(student.name)} di Paket Soal Ini:</div>
                  <div style="display:flex;flex-wrap:wrap;gap:8px;">
                    ${history.slice(0, 6).map((h, i) => `<span class="score-pill ${h.score >= 80 ? 'high' : ''}">#${history.length - i}: ${h.score} (${h.correct_count}/${h.total_questions})</span>`).join('')}
                  </div>
                </div>
              ` : ''}
            </div>
          </main>
        `;

        const br = document.getElementById('btn-resume-draft');
        if (br) br.onclick = () => { playTone('tap'); resumeFromDraft(); };
        const bd = document.getElementById('btn-discard-draft');
        if (bd) bd.onclick = async () => {
          if (!confirm('Hapus progres latihan sebelumnya dan mulai dari awal?')) return;
          await apiPost('delete_draft', { student_id: student.id, exam_id: exam.id });
          draft = null; draw();
        };
        document.getElementById('mode-practice').onclick = () => { playTone('tap'); selectedMode = 'practice'; draw(); };
        document.getElementById('mode-cbt').onclick = () => { playTone('tap'); selectedMode = 'cbt'; draw(); };
        document.getElementById('chk-shuffle').onchange = (e) => { shuffleQ = e.target.checked; };
        document.getElementById('btn-start-quiz').onclick = () => {
          playTone('tap');
          const qList = shuffleQ ? shuffleArray(questions) : questions.slice();
          startQuiz(exam, student, qList, selectedMode, shuffleQ, null);
        };
      };
      draw();
    } catch (e) { renderError(e.message); }
  }

  // ---------- 5. DUOLINGO QUIZ PLAYER (with Option Shuffle & Auto-Save SQLite) ----------
  function buildDraftPayload(qz, liveStatus = 'active') {
    return {
      student_id: qz.student.id,
      exam_id: qz.exam.id,
      mode: qz.mode,
      current_index: qz.index,
      elapsed_seconds: qz.elapsedSec || 0,
      question_order: qz.questions.map(q => q.id),
      answers: qz.answers,
      checked: qz.checked,
      flagged: qz.flagged,
      total_questions: qz.questions.length,
      live_status: liveStatus,
    };
  }

  function saveDraft(useBeacon = false, liveStatus = 'active') {
    const qz = state.quiz;
    if (!qz || qz.submitting) return;
    const payload = JSON.stringify(buildDraftPayload(qz, liveStatus));
    const url = `${API}?action=save_draft`;
    if (useBeacon && navigator.sendBeacon) {
      try { navigator.sendBeacon(url, new Blob([payload], { type: 'application/json' })); return; } catch (_) {}
    }
    const statusEl = document.getElementById('save-status');
    if (statusEl && liveStatus === 'active') statusEl.textContent = '💾 Menyimpan...';
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: useBeacon })
      .then(res => { if (!res.ok) throw new Error('Gagal menyimpan'); const el = document.getElementById('save-status'); if (el) el.textContent = '💾 Tersimpan'; })
      .catch(() => { const el = document.getElementById('save-status'); if (el) el.textContent = '⚠️ Gagal menyimpan, coba lagi'; });
  }

  window.addEventListener('pagehide', () => saveDraft(true, 'paused'));
  document.addEventListener('visibilitychange', () => {
    if (!state.quiz) return;
    if (document.visibilityState === 'hidden') saveDraft(true, 'paused');
    else if (document.visibilityState === 'visible') saveDraft(false, 'active');
  });

  function startQuiz(exam, student, questions, mode, shuffleOpts = true, resumeDraft = null) {
    stopTimer();
    const baseElapsed = resumeDraft ? (Number(resumeDraft.elapsed_seconds) || 0) : 0;
    // Prepare displayed option order per question (shuffling options so "A semua" keys are evenly distributed!)
    const preparedQuestions = questions.map(q => ({
      ...q,
      displayOptions: shuffleOpts ? shuffleArray(q.options || []) : (q.options || []).slice(),
    }));

    state.quiz = {
      exam,
      student,
      questions: preparedQuestions,
      mode,
      index: resumeDraft ? Math.min(Number(resumeDraft.current_index) || 0, Math.max(0, preparedQuestions.length - 1)) : 0,
      answers: resumeDraft && resumeDraft.answers ? { ...resumeDraft.answers } : {},
      checked: resumeDraft && resumeDraft.checked ? { ...resumeDraft.checked } : {},
      flagged: resumeDraft && resumeDraft.flagged ? { ...resumeDraft.flagged } : {},
      startedAt: Date.now() - (baseElapsed * 1000),
      elapsedSec: baseElapsed,
      submitting: false,
      lastHeartbeat: Date.now(),
    };

    state.timerInterval = setInterval(() => {
      if (!state.quiz) return;
      state.quiz.elapsedSec = Math.floor((Date.now() - state.quiz.startedAt) / 1000);
      const tEl = document.getElementById('quiz-timer');
      if (tEl) {
        const m = String(Math.floor(state.quiz.elapsedSec / 60)).padStart(2, '0');
        const s = String(state.quiz.elapsedSec % 60).padStart(2, '0');
        tEl.textContent = `⏱️ ${m}:${s}`;
      }
      if (document.visibilityState === 'visible' && Date.now() - state.quiz.lastHeartbeat >= 10000) {
        state.quiz.lastHeartbeat = Date.now();
        saveDraft(false, 'active');
      }
    }, 1000);

    saveDraft(false, 'active');
    fetch(`${API}?action=log_event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: resumeDraft ? 'resume_exam' : 'start_exam',
        student_id: student.id,
        exam_id: exam.id,
        detail: `${resumeDraft ? 'Melanjutkan' : 'Mulai'} (${mode === 'practice' ? 'Mode Latihan' : 'Mode Ulangan'}) • ${preparedQuestions.length} soal`,
      }),
    }).catch(() => {});
    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const qz = state.quiz;
    if (!qz) return;
    const q = qz.questions[qz.index];
    const total = qz.questions.length;
    const isTk = Number(qz.exam.is_tk) === 1;
    const isPractice = qz.mode === 'practice';
    const userChoice = qz.answers[q.id] || '';
    const isChecked = isPractice && !!qz.checked[q.id];
    const isCorrect = isChecked && userChoice === q.correct_key;

    const answeredCount = Object.keys(qz.answers).length;
    const pct = isPractice ? Math.round(((qz.index + (isChecked ? 1 : 0)) / total) * 100) : Math.round((answeredCount / total) * 100);
    const dispOpts = q.displayOptions || q.options || [];
    const hasOptionVisuals = dispOpts.some(op => op.visual && String(op.visual).trim() !== '');
    const letters = ['A', 'B', 'C', 'D', 'E'];

    const m = String(Math.floor(qz.elapsedSec / 60)).padStart(2, '0');
    const s = String(qz.elapsedSec % 60).padStart(2, '0');
    const footerClass = isChecked ? (isCorrect ? 'feedback-correct' : 'feedback-wrong') : '';

    // Find correct option text for friendly feedback
    const corrOpt = dispOpts.find(o => o.key === q.correct_key);
    const corrDisplayLetter = corrOpt ? letters[dispOpts.indexOf(corrOpt)] : q.correct_key;

    appEl.innerHTML = `
      <div class="quiz-shell ${isTk ? 'tk-mode' : ''}">
        <header class="quiz-header">
          <div class="quiz-header-inner">
            <button class="icon-btn" id="btn-exit-quiz" title="Keluar">✕</button>
            <div class="progress-track"><div class="progress-fill" style="width:${Math.max(4, pct)}%"></div></div>
            <div class="quiz-counter">${qz.index + 1} / ${total}</div>
            ${state.soundAllowed ? `<button class="icon-btn" id="btn-toggle-sound">${state.soundOn ? '🔊' : '🔇'}</button>` : ''}
            ${!isPractice ? `<button class="icon-btn" id="btn-open-map">📋</button>` : ''}
          </div>
        </header>

        <main class="quiz-body">
          <div class="quiz-meta-bar">
            <span class="subject-badge" style="margin:0;">${esc(qz.exam.subject)} • Soal ${qz.index + 1}</span>
            <div style="display:flex;gap:8px;align-items:center;">
              <span id="save-status" class="save-status">💾 Tersimpan</span>
              ${state.soundAllowed ? `<button class="speak-btn" id="btn-speak">🔊 Bacakan</button>` : ''}
              <span id="quiz-timer" style="font-size:15px;font-weight:900;color:var(--text-muted);">⏱️ ${m}:${s}</span>
            </div>
          </div>

          <div class="question-prompt">${formatRichText(q.question_text)}</div>
          ${q.question_visual ? `<div class="question-visual-box">${renderVisual(q.question_visual)}</div>` : ''}

          <div class="options-list ${hasOptionVisuals ? 'visual-grid' : ''}">
            ${dispOpts.map((op, idx) => {
              let cls = '';
              if (isChecked) {
                if (op.key === q.correct_key) cls = 'correct';
                else if (op.key === userChoice) cls = 'wrong';
              } else if (op.key === userChoice) {
                cls = 'selected';
              }
              return `
                <button type="button" class="option-btn ${cls}" data-key="${esc(op.key)}" ${isChecked ? 'disabled' : ''}>
                  <span class="option-key">${letters[idx] || op.key}</span>
                  <span class="option-content">
                    ${op.visual ? `<span class="option-visual">${renderVisual(op.visual)}</span>` : ''}
                    ${op.text ? `<span>${formatRichText(op.text)}</span>` : ''}
                  </span>
                </button>
              `;
            }).join('')}
          </div>
        </main>

        <footer class="quiz-footer ${footerClass}">
          <div class="quiz-footer-inner">
            ${isChecked ? `
              <div class="feedback-banner">
                <div class="feedback-icon">${isCorrect ? '🎉' : '💡'}</div>
                <div>
                  <div class="feedback-title">${isCorrect ? `MasyaAllah, ${esc(qz.student.name)}! Jawabanmu Benar!` : `Belum tepat! Jawaban yang benar: ${corrDisplayLetter}. ${corrOpt ? esc(corrOpt.text) : ''}`}</div>
                  ${q.explanation ? `<p class="feedback-exp">${formatRichText(q.explanation)}</p>` : ''}
                </div>
              </div>
            ` : ''}

            <div class="footer-actions">
              ${isPractice ? `
                ${!isChecked ? `
                  <button class="btn btn-green btn-block" id="btn-check-practice" ${userChoice ? '' : 'disabled'}>✅ PERIKSA JAWABAN</button>
                ` : `
                  <button class="btn ${isCorrect ? 'btn-green' : 'btn-red'} btn-block" id="btn-next-practice">
                    ${qz.index + 1 < total ? 'LANJUT SOAL BERIKUTNYA ➡️' : '🏆 LIHAT HASIL & NILAI'}
                  </button>
                `}
              ` : `
                <button class="btn btn-ghost btn-sm" id="btn-prev" ${qz.index === 0 ? 'disabled' : ''}>⬅️</button>
                <button class="btn ${qz.flagged[q.id] ? 'btn-amber' : 'btn-ghost'} btn-sm" id="btn-flag">${qz.flagged[q.id] ? '🚩 Ragu' : '🏳️ Ragu'}</button>
                ${qz.index + 1 < total ? `<button class="btn btn-blue" style="flex:1;" id="btn-next">Lanjut ➡️</button>` : `<button class="btn btn-green" style="flex:1;" id="btn-finish-cbt">🏁 Selesai &amp; Lihat Nilai</button>`}
              `}
            </div>
          </div>
        </footer>
      </div>
    `;

    document.getElementById('btn-exit-quiz').onclick = () => {
      if (confirm('Keluar sementara? Progres sudah tersimpan otomatis dan bisa dilanjutkan kapan saja!')) {
        saveDraft(true, 'paused');
        const sid = qz.student.id;
        state.quiz = null;
        navigate(`#/student/${sid}`);
      }
    };
    const bs = document.getElementById('btn-toggle-sound');
    if (bs) bs.onclick = () => { state.soundOn = !state.soundOn; localStorage.setItem('cbt_cbw_sound', state.soundOn ? '1' : '0'); renderQuizQuestion(); };
    const bsp = document.getElementById('btn-speak');
    if (bsp) bsp.onclick = () => speakText(q.question_text);

    appEl.querySelectorAll('.option-btn').forEach(btn => {
      btn.onclick = () => {
        if (isChecked) return;
        playTone('tap');
        qz.answers[q.id] = btn.dataset.key;
        saveDraft(false, 'active');
        renderQuizQuestion();
      };
    });

    if (isPractice) {
      const bc = document.getElementById('btn-check-practice');
      if (bc) bc.onclick = () => {
        qz.checked[q.id] = true;
        playTone(qz.answers[q.id] === q.correct_key ? 'correct' : 'wrong');
        saveDraft(false, 'active');
        renderQuizQuestion();
      };
      const bn = document.getElementById('btn-next-practice');
      if (bn) bn.onclick = () => {
        playTone('tap');
        if (qz.index + 1 < total) { qz.index++; saveDraft(false, 'active'); renderQuizQuestion(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
        else submitQuiz();
      };
    } else {
      document.getElementById('btn-open-map').onclick = openQuestionMap;
      document.getElementById('btn-prev').onclick = () => { if (qz.index > 0) { qz.index--; saveDraft(false, 'active'); renderQuizQuestion(); window.scrollTo(0, 0); } };
      document.getElementById('btn-flag').onclick = () => { qz.flagged[q.id] = !qz.flagged[q.id]; saveDraft(false, 'active'); renderQuizQuestion(); };
      const bn = document.getElementById('btn-next');
      if (bn) bn.onclick = () => { qz.index++; saveDraft(false, 'active'); renderQuizQuestion(); window.scrollTo(0, 0); };
      const bf = document.getElementById('btn-finish-cbt');
      if (bf) bf.onclick = () => {
        const un = total - Object.keys(qz.answers).length;
        if (un > 0 && !confirm(`Masih ada ${un} soal belum dijawab. Tetap kumpulkan?`)) return;
        submitQuiz();
      };
    }
  }

  function openQuestionMap() {
    const qz = state.quiz;
    if (!qz) return;
    const total = qz.questions.length;
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="map-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <h3>📋 Peta Nomor Soal (${Object.keys(qz.answers).length}/${total})</h3>
            <button class="icon-btn" id="close-map">✕</button>
          </div>
          <div class="qmap-grid">
            ${qz.questions.map((item, i) => {
              let c = i === qz.index ? 'current' : (qz.flagged[item.id] ? 'flagged' : (qz.answers[item.id] ? 'answered' : ''));
              return `<button class="qmap-cell ${c}" data-i="${i}">${i + 1}</button>`;
            }).join('')}
          </div>
          <div style="margin-top:16px;"><button class="btn btn-green btn-block" id="map-finish">🏁 Selesai &amp; Kumpulkan</button></div>
        </div>
      </div>
    `;
    const close = () => { modalRoot.innerHTML = ''; };
    document.getElementById('close-map').onclick = close;
    document.getElementById('map-backdrop').onclick = (e) => { if (e.target.id === 'map-backdrop') close(); };
    modalRoot.querySelectorAll('.qmap-cell').forEach(b => b.onclick = () => { qz.index = Number(b.dataset.i); close(); renderQuizQuestion(); });
    document.getElementById('map-finish').onclick = () => { close(); submitQuiz(); };
  }

  async function submitQuiz() {
    const qz = state.quiz;
    if (!qz || qz.submitting) return;
    qz.submitting = true;
    stopTimer();
    const duration = Math.floor((Date.now() - qz.startedAt) / 1000);
    appEl.innerHTML = `${renderTopbar(true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Menghitung nilai ${esc(qz.student.name)}...</p></div></div>`;
    try {
      const res = await apiPost('submit', {
        student_id: qz.student.id,
        exam_id: qz.exam.id,
        mode: qz.mode,
        duration_seconds: duration,
        answers: qz.answers,
      });
      playTone('finish');
      if (res.score >= 70) launchConfetti();
      renderResult(qz.exam, qz.student, res);
      state.quiz = null;
    } catch (e) { qz.submitting = false; renderError(e.message); }
  }

  // ---------- 6. RESULT SCREEN ----------
  function renderResult(exam, student, res) {
    let filterWrongOnly = false;
    const scoreCls = res.score >= 80 ? '' : (res.score >= 60 ? 'mid' : 'low');
    const praise = res.score >= 90 ? `MasyaAllah, ${student.name}! Keren banget! 🌟`
      : (res.score >= 70 ? `Bagus sekali, ${student.name}! Alhamdulillah! 💪` : `Semangat terus, ${student.name}! Yuk ulangi biar makin paham! 🚀`);

    const draw = () => {
      const items = filterWrongOnly ? res.review.filter(r => !r.is_correct) : res.review;
      const exAcc = res.exam_accumulation || {};
      const stAcc = res.student_accumulation || {};
      appEl.innerHTML = `
        ${renderTopbar(true)}
        <main class="container">
          <div class="result-hero">
            <div class="stars-row">${renderStars(res.stars)}</div>
            <h2 style="margin:0 0 6px;font-size:24px;font-weight:900;">${esc(praise)}</h2>
            <p style="margin:0;color:var(--text-muted);font-weight:800;">${esc(exam.subject)} — ${esc(exam.title)}</p>
            <div class="big-score ${scoreCls}">${res.score}</div>
            <div style="font-size:15px;font-weight:800;color:var(--text-muted);">dari nilai maksimal 100</div>

            <div class="result-grid">
              <div class="res-tile"><div class="num" style="color:var(--duo-green-dark)">✅ ${res.correct_count}</div><div class="cap">Benar</div></div>
              <div class="res-tile"><div class="num" style="color:var(--duo-red-dark)">❌ ${res.wrong_count}</div><div class="cap">Salah</div></div>
              <div class="res-tile"><div class="num" style="color:var(--duo-blue-dark)">📝 ${res.total_questions}</div><div class="cap">Total Soal</div></div>
              <div class="res-tile"><div class="num" style="color:var(--duo-amber-dark)">⏱️ ${formatDuration(res.duration_seconds)}</div><div class="cap">Waktu</div></div>
            </div>

            <div class="acc-banner">
              <h4>📊 Akumulasi Ngaji ${esc(student.name)}</h4>
              <div class="acc-metrics">
                <span>🔁 Paket soal ini: ${exAcc.exam_attempts || 1}x (Tertinggi: ${exAcc.exam_best_score || res.score})</span>
                <span>📚 Total latihan: ${stAcc.total_attempts || 1}x</span>
                <span>⭐ Total bintang: ${stAcc.total_stars || res.stars}</span>
              </div>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;">
              <button class="btn btn-green" onclick="window.__cbt.go('#/exam/${student.id}/${exam.id}')">🔁 Latihan Lagi</button>
              <button class="btn btn-blue" onclick="window.__cbt.go('#/student/${student.id}')">📚 Pilih Paket Soal Lain</button>
              <button class="btn btn-ghost" onclick="window.__cbt.go('#/')">🏠 Beranda</button>
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
            <h3 class="section-title" style="margin:0;">📖 Pembahasan Soal</h3>
            <div style="display:flex;gap:8px;">
              <button class="filter-pill ${!filterWrongOnly ? 'active' : ''}" id="rev-all">Semua (${res.review.length})</button>
              <button class="filter-pill ${filterWrongOnly ? 'active' : ''}" id="rev-wrong">Salah Saja (${res.wrong_count})</button>
            </div>
          </div>

          ${items.length ? items.map(r => {
            const optText = (k) => { const f = (r.options || []).find(o => o.key === k); return f ? f.text : (k || 'Tidak dijawab'); };
            return `
              <div class="review-card ${r.is_correct ? '' : 'is-wrong'}">
                <div class="review-q">${r.is_correct ? '✅' : '❌'} ${r.number}. ${formatRichText(r.question_text)}</div>
                <div class="review-ans-row">
                  <span style="color:${r.is_correct ? 'var(--duo-green-dark)' : 'var(--duo-red-dark)'}">Jawaban ${esc(student.name)}: ${formatRichText(optText(r.user_key))}</span>
                  ${!r.is_correct ? `<span style="color:var(--duo-green-dark)">Kunci Benar: ${formatRichText(optText(r.correct_key))}</span>` : ''}
                </div>
                ${r.explanation ? `<div class="review-exp">💡 ${formatRichText(r.explanation)}</div>` : ''}
              </div>
            `;
          }).join('') : '<div class="empty-box">🎉 Sempurna! Tidak ada jawaban yang salah!</div>'}
        </main>
      `;
      document.getElementById('rev-all').onclick = () => { filterWrongOnly = false; draw(); };
      document.getElementById('rev-wrong').onclick = () => { filterWrongOnly = true; draw(); };
    };
    draw();
  }

  // ---------- 7. PANEL ADMIN (PIN-Protected, Mobile-First) ----------
  function openAdminModal() {
    if (state.adminToken) { navigate('#/admin'); return; }
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="pin-backdrop">
        <div class="modal-box" style="max-width:400px;">
          <div class="modal-header"><h3>🛡️ Panel Admin Caberawit</h3><button class="icon-btn" id="close-pin">✕</button></div>
          <p style="font-size:15px;font-weight:700;color:var(--text-muted);margin:0 0 14px;">Masukkan PIN Admin untuk pantau Live Monitor, Rekap Nilai, Log Aktivitas, &amp; Kelola Soal.</p>
          <div class="form-group">
            <label>PIN Admin</label>
            <input type="password" inputmode="numeric" maxlength="8" id="admin-pin-input" class="input" placeholder="••••" autofocus>
          </div>
          <div id="pin-err" style="color:var(--duo-red-dark);font-weight:800;font-size:14px;margin-bottom:10px;"></div>
          <button class="btn btn-green btn-block" id="btn-pin-submit">Masuk Panel Admin</button>
        </div>
      </div>
    `;
    const close = () => { modalRoot.innerHTML = ''; };
    document.getElementById('close-pin').onclick = close;
    document.getElementById('pin-backdrop').onclick = (e) => { if (e.target.id === 'pin-backdrop') close(); };
    const submitPin = async () => {
      try {
        const res = await apiPost('admin_login', { pin: document.getElementById('admin-pin-input').value.trim() });
        state.adminToken = res.token;
        sessionStorage.setItem('cbt_cbw_admin_token', res.token);
        close();
        navigate('#/admin');
      } catch (e) { document.getElementById('pin-err').textContent = e.message; }
    };
    document.getElementById('btn-pin-submit').onclick = submitPin;
    document.getElementById('admin-pin-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitPin(); });
  }

  async function renderAdminDashboard() {
    if (!state.adminToken) { openAdminModal(); return renderHome(); }
    appEl.innerHTML = `${renderTopbar(true, true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Memuat Panel Admin...</p></div></div>`;
    try {
      const data = await apiGet('admin_overview', {}, true);
      const { classes, students, exams, attempts, logs } = data;
      state.soundAllowed = !!data.sound_enabled;

      appEl.innerHTML = `
        ${renderTopbar(true, true)}
        <main class="container parent-panel">
          <div class="parent-intro">
            <div>
              <p class="parent-eyebrow">Mode admin</p>
              <h1>Aktivitas belajar Caberawit</h1>
              <p class="parent-subtitle">Kelompok Sendangharjo Tuban · ${students.length} siswa</p>
            </div>
            <div class="parent-intro-actions">
              <button class="btn btn-green btn-sm parent-add" data-atab="create">＋ Paket Soal</button>
              <details class="parent-tools">
                <summary aria-label="Menu lainnya">☰</summary>
                <div class="parent-tools-list">
                  <button data-atab="guide">📖 Panduan</button>
                  <button data-atab="settings">⚙️ Pengaturan &amp; PIN</button>
                  <button id="btn-admin-logout">🔒 Keluar Admin</button>
                </div>
              </details>
            </div>
          </div>
          <nav class="parent-main-tabs" aria-label="Bagian panel admin">
            <button class="parent-main-tab ${state.adminTab === 'attempts' ? 'active' : ''}" data-atab="attempts">Nilai <span>${attempts.length}</span></button>
            <button class="parent-main-tab ${state.adminTab === 'exams' ? 'active' : ''}" data-atab="exams">Paket Soal <span>${exams.length}</span></button>
            <button class="parent-main-tab ${state.adminTab === 'live' ? 'active' : ''}" data-atab="live">Live <span class="parent-live-dot" aria-hidden="true"></span></button>
            <button class="parent-main-tab ${state.adminTab === 'logs' ? 'active' : ''}" data-atab="logs">Log <span>${logs.length}</span></button>
            <button class="parent-main-tab ${state.adminTab === 'students' ? 'active' : ''}" data-atab="students">Siswa <span>${students.length}</span></button>
          </nav>

          ${['attempts', 'logs', 'exams', 'students'].includes(state.adminTab) ? `
            <div class="search-bar">
              <span class="search-icon">🔍</span>
              <input type="search" id="admin-search-input" placeholder="Cari siswa, kelas, mapel, judul, atau IP..." value="${esc(state.adminSearch)}" autocomplete="off">
              <button type="button" class="search-clear" id="admin-search-clear" style="display:${state.adminSearch ? 'inline-flex' : 'none'};">✕</button>
            </div>
          ` : ''}

          ${['attempts', 'exams', 'students'].includes(state.adminTab) ? `
            <label class="admin-class-filter">Kelas
              <select class="select" id="admin-class-filter">
                <option value="ALL">Semua kelas</option>
                ${classes.map(c => `<option value="${c.id}" ${String(state.adminClassFilter) === String(c.id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
              </select>
            </label>
          ` : ''}

          <div id="admin-tab-body"></div>
        </main>
      `;

      document.getElementById('btn-admin-logout').onclick = () => {
        stopTimer();
        state.adminToken = '';
        sessionStorage.removeItem('cbt_cbw_admin_token');
        navigate('#/');
      };
      appEl.querySelectorAll('[data-atab]').forEach(b => b.onclick = () => {
        stopTimer();
        state.adminTab = b.dataset.atab;
        renderAdminDashboard();
      });
      const classFilter = document.getElementById('admin-class-filter');
      if (classFilter) classFilter.onchange = () => { state.adminClassFilter = classFilter.value; renderSearchable(); };

      const body = document.getElementById('admin-tab-body');

      // --- TAB LIVE ---
      if (state.adminTab === 'live') {
        const renderCard = (s) => {
          const pct = s.total_questions ? Math.round((s.answered_count / s.total_questions) * 100) : 0;
          const liveScore = s.total_questions ? Math.round((s.correct_live / s.total_questions) * 100) : 0;
          const ago = s.seconds_ago < 60 ? `${s.seconds_ago}d lalu` : (s.seconds_ago < 3600 ? `${Math.floor(s.seconds_ago / 60)}m lalu` : `${Math.floor(s.seconds_ago / 3600)}j lalu`);
          return `
            <div class="live-card ${s.is_active_now ? 'is-live' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                <div style="min-width:0;flex:1;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                    <span style="font-size:18px;font-weight:900;">${esc(s.avatar_emoji)} ${esc(s.student_name)}</span>
                    <small style="font-weight:800;color:var(--text-muted);">(${esc(s.class_name)})</small>
                    <span class="live-pill ${s.is_active_now ? '' : 'paused'}">${s.is_active_now ? '<span class="live-dot"></span> LIVE' : '⏸️ Dijeda'}</span>
                  </div>
                  <div style="font-size:14px;font-weight:800;"><span class="subject-badge" style="margin:0 6px 0 0;">${esc(s.subject)}</span>${esc(s.exam_title)}</div>
                </div>
                <div style="text-align:right;">
                  <div style="font-size:28px;font-weight:900;line-height:1;color:${liveScore >= 80 ? 'var(--duo-green-dark)' : 'var(--duo-blue-dark)'};">${liveScore}</div>
                  <div style="font-size:11px;font-weight:800;color:var(--text-muted);">SKOR LIVE</div>
                </div>
              </div>
              <div class="progress-track" style="height:11px;margin-bottom:8px;"><div class="progress-fill" style="width:${Math.max(4, pct)}%"></div></div>
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                <div style="display:flex;flex-wrap:wrap;gap:6px 12px;font-size:14px;font-weight:900;">
                  <span>📍 Soal ${s.current_pos}/${s.total_questions}</span>
                  <span style="color:var(--duo-green-dark);">✅ ${s.correct_live}</span>
                  <span style="color:var(--duo-red-dark);">❌ ${s.wrong_live}</span>
                  <span style="color:var(--text-muted);">⏳ ${s.remaining_count}</span>
                  <span style="color:var(--duo-blue-dark);">⏱️ ${formatDuration(s.elapsed_seconds)}</span>
                </div>
                ${!s.is_active_now ? `<button class="btn btn-red btn-sm" data-del-draft="${s.draft_id}">🗑️ Hapus Draft</button>` : ''}
              </div>
              <div class="p-card-meta" style="margin-top:6px;">
                <span>${esc(s.device_info)}</span><span style="font-family:monospace;">IP: ${esc(s.ip_address)}</span><span>Update: ${ago}</span>
              </div>
              <div class="slot-strip">
                ${(s.slots || []).map(sl => `<span class="slot-dot ${sl.status} ${sl.pos === s.current_pos ? 'current' : ''}">${sl.pos}</span>`).join('')}
              </div>
            </div>
          `;
        };

        const renderLive = async () => {
          try {
            const ld = await apiGet('admin_live', {}, true);
            if (state.adminTab !== 'live') return;
            state.liveCountdown = 5;
            const sess = ld.sessions || [];
            const active = sess.filter(s => s.is_active_now);
            const paused = sess.filter(s => !s.is_active_now);
            body.innerHTML = `
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn ${state.liveAutoPlay ? 'btn-green' : 'btn-ghost'} btn-sm" id="btn-live-toggle">${state.liveAutoPlay ? '⏸️ Pause Auto (5d)' : '▶️ Play Auto (5d)'}</button>
                  <button class="btn btn-blue btn-sm" id="btn-live-refresh">🔄 Cek Sekarang</button>
                </div>
                <div id="live-status-text" style="font-size:12.5px;font-weight:800;color:var(--text-muted);">
                  ${state.liveAutoPlay ? `🟢 Live • Refresh dlm ${state.liveCountdown}d` : '⏸️ Auto-refresh dijeda'} • ${esc(String(ld.server_time || '').slice(11))}
                </div>
              </div>
              <h3 class="section-title" style="font-size:16px;">🟢 Sedang Aktif Sekarang (${active.length})</h3>
              ${active.length ? active.map(renderCard).join('') : '<div class="empty-box" style="margin-bottom:14px;padding:18px;">😴 Belum ada siswa yang sedang mengerjakan saat ini.</div>'}
              ${paused.length ? `<h3 class="section-title" style="font-size:16px;margin-top:14px;">⏸️ Dijeda / Belum Dilanjutkan (${paused.length})</h3>${paused.map(renderCard).join('')}` : ''}
            `;
            document.getElementById('btn-live-refresh').onclick = renderLive;
            document.getElementById('btn-live-toggle').onclick = () => { state.liveAutoPlay = !state.liveAutoPlay; state.liveCountdown = 5; renderLive(); };
            body.querySelectorAll('[data-del-draft]').forEach(b => b.onclick = async () => {
              if (!confirm('Hapus draft jeda ini?')) return;
              await apiPost('admin_delete', { type: 'draft', id: Number(b.dataset.delDraft) }, true);
              renderLive();
            });
          } catch (e) { body.innerHTML = `<div class="empty-box">${esc(e.message)}</div>`; }
        };
        body.innerHTML = '<div class="loading-screen"><div class="spinner"></div></div>';
        renderLive();
        if (state.livePollInterval) clearInterval(state.livePollInterval);
        state.livePollInterval = setInterval(() => {
          if (state.adminTab !== 'live' || !state.liveAutoPlay) return;
          state.liveCountdown--;
          const el = document.getElementById('live-status-text');
          if (state.liveCountdown <= 0) { state.liveCountdown = 5; renderLive(); }
          else if (el) el.textContent = `🟢 Live • Refresh dlm ${state.liveCountdown}d`;
        }, 1000);
      }

      // --- SEARCHABLE TABS (attempts, logs, exams, students) ---
      const renderSearchable = () => {
        const q = (state.adminSearch || '').trim().toLowerCase();

        if (state.adminTab === 'attempts') {
          let list = state.adminClassFilter === 'ALL' ? attempts : attempts.filter(a => String(a.class_id) === String(state.adminClassFilter));
          if (q) list = list.filter(a => `${a.student_name} ${a.class_name} ${a.subject} ${a.exam_title} ${a.finished_at}`.toLowerCase().includes(q));
          body.innerHTML = `
            <div class="p-list">
              ${list.length ? list.map(a => `
                <div class="p-card">
                  <div class="p-card-head">
                    <div style="min-width:0;flex:1;">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                        <strong>${esc(a.avatar_emoji)} ${esc(a.student_name)}</strong>
                        <small style="color:var(--text-muted);font-weight:800;">(${esc(a.class_name)})</small>
                        <span class="subject-badge" style="margin:0;">${esc(a.subject)}</span>
                      </div>
                      <div class="p-card-title">${esc(a.exam_title)}</div>
                    </div>
                    <span class="score-pill ${a.score >= 80 ? 'high' : ''}">⭐ ${a.score}</span>
                  </div>
                  <div class="p-card-meta">
                    <span style="color:var(--duo-green-dark)">✅ ${a.correct_count} benar</span>
                    <span style="color:var(--duo-red-dark)">❌ ${a.wrong_count} salah</span>
                    <span>⏱️ ${formatDuration(a.duration_seconds)}</span>
                    <span>📅 ${esc(String(a.finished_at).slice(0, 16))}</span>
                  </div>
                  <div class="p-card-actions">
                    <button class="btn btn-blue btn-sm" data-view-attempt="${a.id}">👁️ Lihat Salah &amp; Detail</button>
                    <details class="parent-card-more"><summary aria-label="Aksi lainnya">⋯</summary><div><button class="btn btn-red btn-sm" data-del-attempt="${a.id}">🗑️ Hapus nilai</button></div></details>
                  </div>
                </div>
              `).join('') : '<div class="empty-box">Belum ada riwayat nilai.</div>'}
            </div>
          `;
          body.querySelectorAll('[data-view-attempt]').forEach(b => b.onclick = () => openAttemptSnapshotModal(Number(b.dataset.viewAttempt)));
          body.querySelectorAll('[data-del-attempt]').forEach(b => b.onclick = async () => {
            if (!confirm('Hapus riwayat nilai ini?')) return;
            await apiPost('admin_delete', { type: 'attempt', id: Number(b.dataset.delAttempt) }, true);
            renderAdminDashboard();
          });
        }

        if (state.adminTab === 'logs') {
          const evMeta = {
            open_student: '👤 Buka Daftar',
            new_student: '🆕 Siswa Baru',
            start_exam: '▶️ Mulai',
            resume_exam: '⏯️ Lanjut',
            finish_exam: '🏁 Selesai',
            admin_login: '🔓 Login Admin',
            admin_login_fail: '🚫 Gagal Login PIN',
            admin_view_questions: '👁️ Lihat Soal',
            admin_add_question: '➕ Tambah Soal',
            admin_edit_question: '✏️ Edit Soal',
            admin_delete_question: '🗑️ Hapus Soal',
            admin_create_exam: '📦 Buat Paket Soal',
            admin_upload_image: '🖼️ Upload Gambar',
            admin_add_students: '👥 Tambah Siswa',
            admin_delete: '🗑️ Hapus Data',
            admin_reset: '🔄 Reset Skor',
            admin_setting: '🔊 Ubah Suara',
            admin_change_pin: '🔑 Ganti PIN',
          };
          let list = q ? logs.filter(l => `${l.student_name} ${l.class_name} ${l.subject} ${l.exam_title} ${l.detail} ${l.ip_address} ${l.device_info}`.toLowerCase().includes(q)) : logs;
          body.innerHTML = `
            <div class="p-list">
              ${list.length ? list.map(l => `
                <div class="p-card">
                  <div class="p-card-head">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <strong>${esc(l.student_name || 'Admin')}</strong>
                      ${l.class_name ? `<small style="color:var(--text-muted);font-weight:800;">(${esc(l.class_name)})</small>` : ''}
                      <span class="subject-badge" style="margin:0;">${evMeta[l.event_type] || esc(l.event_type)}</span>
                    </div>
                    <span style="font-size:12px;font-weight:800;color:var(--text-muted);">${esc(String(l.created_at).slice(0, 16))}</span>
                  </div>
                  <div class="p-card-title" style="font-size:14px;">${l.subject ? `${esc(l.subject)} — ` : ''}${esc(l.exam_title || l.detail)}</div>
                  ${l.exam_title && l.detail ? `<div style="font-size:13px;font-weight:700;color:#444;">${esc(l.detail)}</div>` : ''}
                  <div class="p-card-meta"><span>${esc(l.device_info)}</span><span style="font-family:monospace;">IP: ${esc(l.ip_address)}</span></div>
                </div>
              `).join('') : '<div class="empty-box">Belum ada log aktivitas.</div>'}
            </div>
          `;
        }

        if (state.adminTab === 'exams') {
          let list = state.adminClassFilter === 'ALL' ? exams : exams.filter(e => String(e.class_id) === String(state.adminClassFilter));
          if (q) list = list.filter(e => `${e.class_name} ${e.subject} ${e.title} ${e.category}`.toLowerCase().includes(q));
          body.innerHTML = `
            <div class="p-list">
              ${list.length ? list.map(e => {
                const hasProg = Number(e.attempt_count) > 0 || Number(e.draft_count) > 0;
                return `
                  <div class="p-card">
                    <div class="p-card-head">
                      <div style="min-width:0;flex:1;">
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                          <strong>${esc(e.class_name)}</strong>
                          <span class="subject-badge" style="margin:0;">${esc(e.subject)}</span>
                        </div>
                        <div class="p-card-title">${esc(e.title)}</div>
                      </div>
                      <div>${Number(e.attempt_count) > 0 ? `<span class="score-pill ${e.best_score >= 80 ? 'high' : ''}">⭐ ${e.best_score} (${e.attempt_count}x)</span>` : '<small style="color:var(--text-muted);font-weight:800;">Belum ada nilai</small>'}</div>
                    </div>
                    <div class="p-card-meta"><span>📅 ${formatDateID(e.exam_date)}</span><span>📝 ${e.question_count} soal</span><span>🏷️ ${esc(e.category)}</span></div>
                    <div class="p-card-actions">
                      <button class="btn btn-green btn-sm" data-view-questions="${e.id}">📖 Lihat Soal</button>
                      <details class="parent-card-more"><summary aria-label="Aksi paket soal lainnya">⋯</summary><div>
                        <button class="btn btn-amber btn-sm" data-reset-exam="${e.id}" data-label="${esc(e.class_name + ' — ' + e.title)}" ${hasProg ? '' : 'disabled'}>🔄 Reset Skor</button>
                        <button class="btn btn-red btn-sm" data-del-exam="${e.id}">🗑️ Hapus Paket Soal</button>
                      </div></details>
                    </div>
                  </div>
                `;
              }).join('') : '<div class="empty-box">Belum ada paket soal.</div>'}
            </div>
          `;
          body.querySelectorAll('[data-reset-exam]').forEach(b => b.onclick = async () => {
            if (!confirm(`Reset semua skor & draft untuk ${b.dataset.label}?\n(Soal tetap aman.)`)) return;
            await apiPost('admin_reset_exam_scores', { exam_id: Number(b.dataset.resetExam) }, true);
            renderAdminDashboard();
          });
          body.querySelectorAll('[data-view-questions]').forEach(b => b.onclick = () => openQuestionBankModal(Number(b.dataset.viewQuestions)));
          body.querySelectorAll('[data-del-exam]').forEach(b => b.onclick = async () => {
            if (!confirm('Hapus paket soal ini beserta seluruh soal & riwayatnya?')) return;
            await apiPost('admin_delete', { type: 'exam', id: Number(b.dataset.delExam) }, true);
            renderAdminDashboard();
          });
        }

        if (state.adminTab === 'students') {
          let list = state.adminClassFilter === 'ALL' ? students : students.filter(s => String(s.class_id) === String(state.adminClassFilter));
          if (q) list = list.filter(s => `${s.name} ${s.class_name}`.toLowerCase().includes(q));
          body.innerHTML = `
            <div class="prestart-card" style="margin-bottom:12px;">
              <h3 style="margin-top:0;font-size:16px;">➕ Tambah Siswa (Bisa Paste Banyak Baris)</h3>
              <div class="form-group">
                <label>Pilih Kelas Caberawit</label>
                <select class="select" id="add-st-cls">${classes.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
              </div>
              <div class="form-group">
                <label>Daftar Nama Siswa (1 nama per baris)</label>
                <textarea class="textarea" id="add-st-names" placeholder="Aisyah&#10;Farhan&#10;Nizam"></textarea>
              </div>
              <button class="btn btn-green btn-sm" id="btn-save-students">💾 Simpan Siswa</button>
            </div>
            <div class="p-list">
              ${list.map(s => `
                <div class="p-card">
                  <div class="p-card-head">
                    <div><strong>${esc(s.avatar_emoji)} ${esc(s.name)}</strong> <small style="color:var(--text-muted);font-weight:800;">• ${esc(s.class_name)}</small></div>
                    <div style="display:flex;gap:6px;align-items:center;">
                      <small style="font-weight:800;color:var(--text-muted);">${s.attempt_count}x latihan</small>
                      <button class="btn btn-red btn-sm" data-del-st="${s.id}">🗑️</button>
                    </div>
                  </div>
                </div>
              `).join('')}
            </div>
          `;
          document.getElementById('btn-save-students').onclick = async () => {
            try {
              const res = await apiPost('admin_add_students', { class_id: Number(document.getElementById('add-st-cls').value), names: document.getElementById('add-st-names').value }, true);
              alert(`Berhasil menambahkan ${res.added} siswa!`);
              renderAdminDashboard();
            } catch (e) { alert(e.message); }
          };
          body.querySelectorAll('[data-del-st]').forEach(b => b.onclick = async () => {
            if (!confirm('Hapus data siswa ini beserta riwayat nilainya?')) return;
            await apiPost('admin_delete', { type: 'student', id: Number(b.dataset.delSt) }, true);
            renderAdminDashboard();
          });
        }
      };

      if (['attempts', 'logs', 'exams', 'students'].includes(state.adminTab)) {
        renderSearchable();
        const ai = document.getElementById('admin-search-input');
        const ac = document.getElementById('admin-search-clear');
        if (ai) ai.addEventListener('input', () => { state.adminSearch = ai.value; if (ac) ac.style.display = ai.value ? 'inline-flex' : 'none'; renderSearchable(); });
        if (ac) ac.addEventListener('click', () => { state.adminSearch = ''; if (ai) { ai.value = ''; ai.focus(); } ac.style.display = 'none'; renderSearchable(); });
      }

      if (state.adminTab === 'create') {
        const copyTextSafe = async (txt, btn, okLabel) => {
          const orig = btn.innerHTML;
          try {
            if (navigator.clipboard && window.isSecureContext) {
              await navigator.clipboard.writeText(txt);
            } else {
              const ta = document.createElement('textarea');
              ta.value = txt;
              ta.style.position = 'fixed';
              ta.style.opacity = '0';
              document.body.appendChild(ta);
              ta.select();
              document.execCommand('copy');
              ta.remove();
            }
            btn.innerHTML = okLabel || '✅ Tersalin!';
            setTimeout(() => { btn.innerHTML = orig; }, 2200);
          } catch (_) {
            alert('Gagal copy otomatis. Silakan buka "Lihat isi prompt" lalu copy manual ya.');
          }
        };

        const parseKeyList = (rawKeys, total) => {
          const s = String(rawKeys || '').trim();
          if (!s) return [];
          const allMatch = s.match(/^([a-e])\s*semua$/i);
          if (allMatch) {
            return Array.from({ length: Math.max(total, 1) }, () => allMatch[1].toUpperCase());
          }
          const tokens = [];
          const lines = s.split(/[\r\n,;]+/);
          for (const ln of lines) {
            const cleaned = ln.trim();
            if (!cleaned) continue;
            // Support "1. a", "1) B", "No 1: C", or space-separated "a b c a"
            const numbered = cleaned.match(/^\s*(?:no\.?\s*)?\d+\s*[.):\-]\s*([a-e])\b/i);
            if (numbered) {
              tokens.push(numbered[1].toUpperCase());
              continue;
            }
            const parts = cleaned.split(/\s+/);
            for (const p of parts) {
              const m = p.match(/^(?:\d+[.):\-])?([a-e])[.)]?$/i);
              if (m) tokens.push(m[1].toUpperCase());
            }
          }
          return tokens;
        };

        const parseSmartQuestions = (rawText, rawKeys) => {
          const text = String(rawText || '').trim();
          if (!text) return { questions: [], errors: ['Belum ada teks soal yang dimasukkan.'] };

          // Auto-detect JSON (bare or fenced ```json ... ```)
          const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
          const maybeJson = fenceMatch ? fenceMatch[1].trim() : text;
          if (maybeJson.startsWith('[') && maybeJson.endsWith(']')) {
            try {
              const arr = JSON.parse(maybeJson);
              if (Array.isArray(arr)) {
                const norm = arr.map((q, idx) => ({
                  number: Number(q.number || idx + 1),
                  question_text: String(q.question_text || q.question || '').trim(),
                  question_visual: String(q.question_visual || q.visual || '').trim(),
                  options: Array.isArray(q.options) ? q.options.map((o, oi) => ({
                    key: String(o.key || String.fromCharCode(65 + oi)).toUpperCase(),
                    text: String(o.text || '').trim(),
                    visual: String(o.visual || '').trim(),
                  })).filter(o => o.text || o.visual) : [],
                  correct_key: String(q.correct_key || q.answer || '').trim().toUpperCase(),
                  explanation: String(q.explanation || '').trim(),
                }));
                const errs = [];
                norm.forEach((q, i) => {
                  if (!q.question_text) errs.push(`Soal #${i + 1}: teks pertanyaan kosong.`);
                  if (q.options.length < 2) errs.push(`Soal #${i + 1}: minimal 2 pilihan jawaban.`);
                  if (!q.correct_key || !q.options.some(o => o.key === q.correct_key)) errs.push(`Soal #${i + 1}: kunci jawaban "${q.correct_key || '-'}" tidak cocok dengan opsi.`);
                });
                return { questions: norm, errors: errs, mode: 'json' };
              }
            } catch (_) { /* fallback to smart text parser */ }
          }

          const lines = text.replace(/\r\n/g, '\n').split('\n');
          const questions = [];
          let cur = null;

          const pushCur = () => {
            if (!cur) return;
            cur.question_text = cur.question_text.trim();
            // Fix duplicate option keys (e.g. a, b, a -> A, B, C)
            const seen = new Set();
            cur.options = cur.options.map((o, idx) => {
              let k = o.key;
              if (seen.has(k)) k = String.fromCharCode(65 + idx);
              seen.add(k);
              return { key: k, text: o.text.trim() };
            });
            if (cur.question_text || cur.options.length) questions.push(cur);
            cur = null;
          };

          for (const rawLine of lines) {
            const line = rawLine
              .replace(/^\s*[-*•]\s+/, '')
              .replace(/\*\*/g, '')
              .replace(/__/g, '')
              .trim();
            if (!line) continue;

            // Inline Kunci / Jawaban (+ optional "| Penjelasan: ...")
            const keyLine = line.match(/^(?:kunci(?:\s+jawaban)?|jawaban(?:\s+benar)?)\s*[:=\-]\s*([a-e])\b(?:\s*[|•\-–]?\s*(?:penjelasan|pembahasan)\s*[:=\-]\s*(.*))?$/i);
            if (keyLine && cur) {
              cur.correct_key = keyLine[1].toUpperCase();
              if (keyLine[2] && keyLine[2].trim()) cur.explanation = keyLine[2].trim();
              continue;
            }

            // Inline Penjelasan / Pembahasan
            const expLine = line.match(/^(?:penjelasan|pembahasan|keterangan)\s*[:=\-]\s*(.+)$/i);
            if (expLine && cur) {
              cur.explanation = expLine[1].trim();
              continue;
            }

            // Question start: "1. ..." or "1) ..." or "Soal 1: ..."
            const qMatch = line.match(/^(?:soal\s*)?(\d+)\s*[.):]\s*(.+)$/i);
            if (qMatch) {
              // Avoid misclassifying option text starting with number if we haven't finished options? No, options start with a-e.
              pushCur();
              cur = {
                number: questions.length + 1,
                question_text: qMatch[2].trim(),
                options: [],
                correct_key: '',
                explanation: '',
              };
              continue;
            }

            // Option line: "a. ..." / "A) ..." / "a: ..."
            const optMatch = line.match(/^([a-e])\s*[.):\-]\s*(.+)$/i);
            if (optMatch && cur) {
              cur.options.push({
                key: optMatch[1].toUpperCase(),
                text: optMatch[2].trim(),
              });
              continue;
            }

            // Continuation line
            if (cur) {
              if (cur.options.length === 0) {
                cur.question_text += (cur.question_text ? '\n' : '') + line;
              } else if (!cur.correct_key) {
                cur.options[cur.options.length - 1].text += ' ' + line;
              } else if (cur.explanation) {
                cur.explanation += ' ' + line;
              }
            }
          }
          pushCur();

          // Apply separate Kunci Jawaban box if provided
          const extKeys = parseKeyList(rawKeys, questions.length);
          questions.forEach((q, idx) => {
            if (!q.correct_key && extKeys[idx]) {
              q.correct_key = extKeys[idx];
            }
          });

          const errors = [];
          if (!questions.length) {
            errors.push('Tidak ada soal yang terbaca. Pastikan setiap soal diawali nomor (contoh: 1. Pertanyaan...) dan pilihan diawali a. / b. / c.');
          } else {
            questions.forEach((q, i) => {
              if (!q.question_text) errors.push(`Soal #${i + 1}: teks pertanyaan kosong.`);
              if (q.options.length < 2) errors.push(`Soal #${i + 1}: pilihan jawaban kurang dari 2 (terbaca ${q.options.length}).`);
              if (!q.correct_key) {
                errors.push(`Soal #${i + 1}: belum ada kunci jawaban (tambahkan "Kunci: A" di bawah soal atau isi kotak Kunci Jawaban).`);
              } else if (!q.options.some(o => o.key === q.correct_key)) {
                errors.push(`Soal #${i + 1}: kunci "${q.correct_key}" tidak ada di pilihan (${q.options.map(o => o.key).join('/')}).`);
              }
            });
          }

          return { questions, errors, mode: 'text' };
        };

        const buildPrompt = (kind) => {
          const clsSel = document.getElementById('new-cls-id');
          const clsName = clsSel ? clsSel.options[clsSel.selectedIndex]?.text || 'Caberawit' : 'Caberawit';
          const titleVal = (document.getElementById('new-title')?.value || '').trim();
          const topic = (document.getElementById('new-subject')?.value || '').trim() || 'Akhlak, Fiqih Ibadah, dan Rukun Iman/Islam';
          const notes = (document.getElementById('ai-extra-notes')?.value || '').trim();
          const count = Number(document.getElementById('ai-q-count')?.value || 10);
          const optCount = Number(document.getElementById('ai-opt-count')?.value || 3);
          const optLetters = optCount === 4 ? 'A, B, C, D' : 'A, B, C';
          const optSample = optCount === 4
            ? 'a. Pilihan pertama\nb. Pilihan kedua\nc. Pilihan ketiga\nd. Pilihan keempat'
            : 'a. Pilihan pertama\nb. Pilihan kedua\nc. Pilihan ketiga';

          if (kind === 'photo') {
            return `Tolong ketik ulang seluruh soal dari foto/file yang saya kirim ini ke format teks rapi untuk aplikasi CBT Caberawit LDII (Kelompok Sendangharjo Tuban).
Kelas: ${clsName}${titleVal ? `\nJudul Tes: ${titleVal}` : ''}${topic ? `\nMateri: ${topic}` : ''}${notes ? `\nCatatan Tambahan: ${notes}` : ''}

Aturan format WAJIB (jangan ubah format, jangan pakai tabel/bold):
1. Teks pertanyaan nomor 1
${optSample}
Kunci: A
Penjelasan: Penjelasan singkat 1 kalimat ramah anak.

Ketentuan:
- Gunakan istilah "siswa" (bukan "santri").
- Pastikan tiap soal punya pilihan (${optLetters}), baris "Kunci: <huruf>", dan baris "Penjelasan: <1 kalimat>".
- Jika kunci belum ada di foto, tolong tentukan kunci jawaban yang benar sesuai Al-Qur'an, Hadis, dan kurikulum Caberawit LDII.
- Langsung tulis daftar soalnya mulai dari nomor 1 tanpa kata pengantar/penutup.`;
          }

          return `Buatkan ${count} soal pilihan ganda (${optLetters}) untuk siswa ${clsName} — Pengajian Caberawit LDII Kelompok Sendangharjo Tuban.
${titleVal ? `Judul Tes / Evaluasi: ${titleVal}\n` : ''}Materi / Mapel: ${topic}${notes ? `\nFokus / Catatan Materi: ${notes}` : ''}

Aturan format WAJIB (jangan pakai tabel atau tanda bintang bold **):
1. Teks pertanyaan yang jelas, singkat, dan sesuai usia ${clsName}
${optSample}
Kunci: A
Penjelasan: Penjelasan singkat 1 kalimat yang ramah anak.

Ketentuan:
- Bahasa Indonesia sederhana & ramah anak, gunakan istilah "siswa" (bukan "santri").
- Acak posisi kunci jawaban (${optLetters}) secara merata.
- Setiap soal WAJIB ada baris "Kunci: <huruf>" dan "Penjelasan: <1 kalimat>".
- Langsung tulis daftar soal mulai dari nomor 1 sampai ${count} tanpa kata pengantar/penutup.`;
        };

        body.innerHTML = `
          <div class="prestart-card" style="margin-bottom:10px;border-color:#93C5FD;background:linear-gradient(135deg,#EFF6FF,#FFFFFF);">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
              <span style="background:#1D4ED8;color:#fff;font-size:11px;font-weight:900;padding:3px 9px;border-radius:999px;">LANGKAH 1</span>
              <h3 style="margin:0;color:#1E3A8A;">📝 Isi Detail Tes &amp; Materi Soal</h3>
            </div>
            <div class="p-form-grid">
              <div class="form-group">
                <label>Pilih Kelas Caberawit</label>
                <select class="select" id="new-cls-id">${classes.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
              </div>
              <div class="form-group">
                <label>Judul Paket Soal / Tes</label>
                <input class="input" id="new-title" placeholder="Contoh: Evaluasi Ngaji Pekan 1">
              </div>
            </div>
            <div class="p-form-grid">
              <div class="form-group">
                <label>Materi / Mapel</label>
                <input class="input" id="new-subject" placeholder="Contoh: Akhlak, Fiqih, Tajwid, Doa Harian">
              </div>
              <div class="form-group">
                <label>Fokus Materi / Catatan ke AI (Opsional)</label>
                <input class="input" id="ai-extra-notes" placeholder="Contoh: Fokus adab ke orang tua &amp; rukun iman">
              </div>
            </div>
            <div class="p-form-grid">
              <div class="form-group">
                <label>Jumlah Soal (untuk AI)</label>
                <select class="select" id="ai-q-count">
                  <option value="5">5 soal</option>
                  <option value="7">7 soal</option>
                  <option value="10" selected>10 soal</option>
                  <option value="15">15 soal</option>
                  <option value="20">20 soal</option>
                </select>
              </div>
              <div class="form-group">
                <label>Jumlah Pilihan</label>
                <select class="select" id="ai-opt-count">
                  <option value="3" selected>3 Pilihan (A - C)</option>
                  <option value="4">4 Pilihan (A - D)</option>
                </select>
              </div>
            </div>
            <div class="p-form-grid">
              <div class="form-group" style="margin-bottom:0;"><label>Tanggal</label><input class="input" type="date" id="new-date" value="${new Date().toISOString().slice(0, 10)}"></div>
              <div class="form-group" style="margin-bottom:0;"><label>Kategori</label><input class="input" id="new-cat" value="Evaluasi Ngaji"></div>
            </div>
            <div class="form-group" style="margin:9px 0 0;">
              <label>Mode Default</label>
              <select class="select" id="new-mode"><option value="practice">Mode Latihan (Duolingo)</option><option value="cbt">Mode Ulangan (CBT)</option></select>
            </div>
          </div>

          <div class="prestart-card" style="margin-bottom:10px;background:linear-gradient(135deg,#F2FBF5,#FFFFFF);border-color:#86EFAC;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="background:var(--duo-green-dark);color:#fff;font-size:11px;font-weight:900;padding:3px 9px;border-radius:999px;">LANGKAH 2</span>
                <h3 style="margin:0;color:var(--green-dark);">🤖 Copy Prompt &amp; Minta ChatGPT / Gemini Buatkan Soal</h3>
              </div>
              <span class="subject-badge" style="margin:0;">Lewati jika sudah punya soal WA</span>
            </div>
            <p style="margin:0 0 8px;color:var(--text-muted);font-weight:700;">
              Klik salah satu tombol di bawah → buka <strong>ChatGPT / Gemini</strong> → <strong>Paste</strong> &amp; kirim → lalu <strong>Copy jawabannya</strong> dan tempel di <strong>LANGKAH 3</strong> di bawah.
            </p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <button class="btn btn-green btn-sm" id="btn-copy-prompt-new">📋 Copy Prompt AI (Buat Soal Baru)</button>
              <button class="btn btn-blue btn-sm" id="btn-copy-prompt-photo">📸 Copy Prompt AI (Dari Foto / Dokumen)</button>
            </div>
            <div id="prompt-copy-banner" style="display:none;margin-top:8px;background:#DCFCE7;border:1.5px solid #86EFAC;border-radius:10px;padding:8px 10px;font-size:12px;font-weight:800;color:#166534;">
              ✅ Prompt berhasil disalin! Silakan paste ke ChatGPT / Gemini, lalu <strong>copy hasilnya dan tempel di LANGKAH 3 di bawah ↓</strong>
            </div>
            <details style="margin-top:8px;">
              <summary style="cursor:pointer;font-size:12px;font-weight:800;color:var(--green-dark);">👁️ Lihat / Copy Manual Isi Prompt</summary>
              <textarea class="textarea" id="ai-prompt-preview" readonly style="margin-top:6px;min-height:115px;font-size:11.5px;font-family:monospace;background:#fff;"></textarea>
            </details>
          </div>

          <div class="prestart-card" id="step-3-paste-card" style="border-color:#FCD34D;background:linear-gradient(135deg,#FFFBEB,#FFFFFF);">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
              <span style="background:#D97706;color:#fff;font-size:11px;font-weight:900;padding:3px 9px;border-radius:999px;">LANGKAH 3</span>
              <h3 style="margin:0;color:#92400E;">⬇️ Paste Hasil Jawaban ChatGPT / Gemini (atau Soal WA) di Sini</h3>
            </div>

            <div class="filter-tabs" style="margin:6px 0 8px;">
              <button type="button" class="filter-pill active" id="mode-tab-text">📋 Smart Paste Teks / Hasil AI / WA</button>
              <button type="button" class="filter-pill" id="mode-tab-manual">✍️ Input Manual (+ Gambar)</button>
              <button type="button" class="filter-pill" id="mode-tab-json">{} Mode JSON</button>
            </div>

            <div id="pane-smart-text">
              <div class="form-group">
                <label>Kotak Paste Soal (otomatis membaca soal, pilihan A/B/C, Kunci &amp; Penjelasan)</label>
                <textarea class="textarea" id="new-q-smart" style="min-height:150px;line-height:1.45;" placeholder="Tempel (Paste) langsung hasil dari ChatGPT / Gemini atau teks soal dari WA di sini...&#10;&#10;Contoh:&#10;1. Apabila bertemu dengan saudara supaya ...&#10;a. menyapa dan mengucapkan salam&#10;b. pura-pura tidak melihat&#10;c. buang muka&#10;Kunci: A&#10;Penjelasan: Mengucapkan salam adalah sunnah."></textarea>
              </div>
              <div class="form-group">
                <label>Kunci Jawaban Terpisah (Opsional — isi jika soal dari WA belum ada baris "Kunci: A")</label>
                <input class="input" id="new-q-keys" placeholder="Contoh: a b a c a c b   atau   a semua   atau   1.a 2.b 3.c">
              </div>
            </div>

            <div id="pane-manual-builder" style="display:none;">
              <div id="manual-builder-list" class="manual-q-list"></div>
              <div style="margin:8px 0 12px;">
                <button type="button" class="btn btn-blue btn-sm" id="btn-manual-add-q">➕ Tambah Soal Berikutnya</button>
              </div>
            </div>

            <div id="pane-raw-json" style="display:none;">
              <div class="form-group">
                <label>Soal (JSON Array — mendukung <code>question_visual</code> gambar/SVG)</label>
                <textarea class="textarea" id="new-q-json" style="min-height:140px;font-family:monospace;" placeholder='[{"number":1,"question_text":"...","question_visual":"","options":[{"key":"A","text":"..."},{"key":"B","text":"..."},{"key":"C","text":"..."}],"correct_key":"A"}]'></textarea>
              </div>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <button type="button" class="btn btn-blue btn-sm" id="btn-preview-q">👁️ Cek &amp; Preview Soal</button>
              <button type="button" class="btn btn-ghost btn-sm" id="btn-clear-q">🧹 Bersihkan</button>
            </div>
            <div id="q-preview-box" style="margin-bottom:10px;"></div>

            <button class="btn btn-green btn-block" id="btn-create-exam">💾 Simpan Paket Soal</button>
          </div>
        `;

        const MANUAL_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
        const blankManualQ = () => ({
          question_text: '',
          question_visual: '',
          options: [
            { key: 'A', text: '' },
            { key: 'B', text: '' },
            { key: 'C', text: '' },
          ],
          correct_key: 'A',
          explanation: '',
        });
        let inputMode = 'text';
        let manualQuestions = [blankManualQ()];

        const syncManualFromDom = () => {
          const listEl = document.getElementById('manual-builder-list');
          if (!listEl) return;
          const cards = listEl.querySelectorAll('.manual-q-card');
          if (!cards.length) return;
          cards.forEach((card, qi) => {
            const q = manualQuestions[qi];
            if (!q) return;
            q.question_text = card.querySelector('.manual-q-text')?.value || '';
            q.question_visual = card.querySelector('.qb-vis-input')?.value || '';
            q.correct_key = card.querySelector('.manual-q-key')?.value || 'A';
            q.explanation = card.querySelector('.manual-q-exp')?.value || '';
            card.querySelectorAll('.manual-q-opt').forEach((inp, oi) => {
              if (q.options[oi]) q.options[oi].text = inp.value;
            });
          });
        };

        const renderManualBuilder = () => {
          const listEl = document.getElementById('manual-builder-list');
          const addQBtn = document.getElementById('btn-manual-add-q');
          if (!listEl) return;
          if (addQBtn) addQBtn.textContent = `➕ Tambah Soal Berikutnya (#${manualQuestions.length + 1})`;
          listEl.innerHTML = manualQuestions.map((q, qi) => `
            <div class="question-bank-item manual-q-card" data-manual-idx="${qi}">
              <div class="question-bank-head">
                <div class="qb-num-group">
                  <span class="qb-num-pill">Soal #${qi + 1}</span>
                </div>
                ${manualQuestions.length > 1 ? `<button type="button" class="btn btn-red btn-sm qb-icon-act" data-manual-del-q="${qi}">🗑️ Hapus</button>` : ''}
              </div>
              <label class="question-bank-label">Pertanyaan
                <textarea class="input manual-q-text" rows="2" placeholder="Tulis pertanyaan soal #${qi + 1}...">${esc(q.question_text)}</textarea>
              </label>
              ${renderVisualField(q.question_visual, `data-vis-scope="manual-${qi}"`)}
              <div class="qb-form-opts">
                ${q.options.map((o, oi) => `
                  <div class="qb-form-opt-row">
                    <div class="qb-form-opt-head">
                      <strong>Pilihan ${esc(o.key)}</strong>
                      ${q.options.length > 2 ? `<button type="button" class="qb-mini-del" data-manual-del-opt="${qi}:${oi}" title="Hapus pilihan ${esc(o.key)}">✕</button>` : ''}
                    </div>
                    <textarea class="input manual-q-opt" rows="1" placeholder="Isi pilihan ${esc(o.key)}...">${esc(o.text)}</textarea>
                  </div>
                `).join('')}
              </div>
              ${q.options.length < 6 ? `<button type="button" class="btn btn-ghost btn-sm qb-add-opt-btn" data-manual-add-opt="${qi}">+ Tambah Pilihan ${MANUAL_LETTERS[q.options.length]}</button>` : ''}
              <div class="qb-form-foot">
                <label class="question-bank-label qb-key-field">Kunci Jawaban
                  <select class="select manual-q-key">
                    ${q.options.map(o => `<option value="${esc(o.key)}" ${o.key === q.correct_key ? 'selected' : ''}>${esc(o.key)}</option>`).join('')}
                  </select>
                </label>
                <label class="question-bank-label qb-exp-field">Pembahasan (opsional)
                  <input type="text" class="input manual-q-exp" placeholder="Penjelasan singkat jawaban benar..." value="${esc(q.explanation)}">
                </label>
              </div>
            </div>
          `).join('');

          bindVisualControls(
            listEl,
            syncManualFromDom,
            (scope, val) => {
              const idx = Number(String(scope).replace('manual-', ''));
              if (manualQuestions[idx]) manualQuestions[idx].question_visual = val;
            },
            renderManualBuilder
          );

          listEl.querySelectorAll('[data-manual-del-q]').forEach(btn => {
            btn.onclick = () => {
              syncManualFromDom();
              const qi = Number(btn.dataset.manualDelQ);
              if (manualQuestions.length > 1) {
                manualQuestions.splice(qi, 1);
                renderManualBuilder();
              }
            };
          });
          listEl.querySelectorAll('[data-manual-add-opt]').forEach(btn => {
            btn.onclick = () => {
              syncManualFromDom();
              const qi = Number(btn.dataset.manualAddOpt);
              const q = manualQuestions[qi];
              if (q && q.options.length < 6) {
                q.options.push({ key: MANUAL_LETTERS[q.options.length], text: '' });
                renderManualBuilder();
              }
            };
          });
          listEl.querySelectorAll('[data-manual-del-opt]').forEach(btn => {
            btn.onclick = () => {
              syncManualFromDom();
              const [qi, oi] = btn.dataset.manualDelOpt.split(':').map(Number);
              const q = manualQuestions[qi];
              if (q && q.options.length > 2) {
                q.options.splice(oi, 1);
                q.options = q.options.map((o, idx) => ({ key: MANUAL_LETTERS[idx], text: o.text }));
                if (!q.options.some(o => o.key === q.correct_key)) q.correct_key = q.options[0].key;
                renderManualBuilder();
              }
            };
          });
        };
        renderManualBuilder();
        document.getElementById('btn-manual-add-q').onclick = () => {
          syncManualFromDom();
          manualQuestions.push(blankManualQ());
          renderManualBuilder();
        };

        const refreshPromptPreview = (kind = 'new') => {
          const prev = document.getElementById('ai-prompt-preview');
          if (prev) prev.value = buildPrompt(kind);
        };
        refreshPromptPreview('new');

        ['new-cls-id', 'new-title', 'new-subject', 'ai-extra-notes', 'ai-q-count', 'ai-opt-count'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.addEventListener('change', () => refreshPromptPreview('new'));
          if (el && el.tagName === 'INPUT') el.addEventListener('input', () => refreshPromptPreview('new'));
        });

        const showCopyBanner = () => {
          const b = document.getElementById('prompt-copy-banner');
          if (b) b.style.display = 'block';
        };

        document.getElementById('btn-copy-prompt-new').onclick = (ev) => {
          const txt = buildPrompt('new');
          document.getElementById('ai-prompt-preview').value = txt;
          copyTextSafe(txt, ev.currentTarget, '✅ Prompt Disalin!');
          showCopyBanner();
        };
        document.getElementById('btn-copy-prompt-photo').onclick = (ev) => {
          const txt = buildPrompt('photo');
          document.getElementById('ai-prompt-preview').value = txt;
          copyTextSafe(txt, ev.currentTarget, '✅ Prompt Foto Disalin!');
          showCopyBanner();
        };

        const tabText = document.getElementById('mode-tab-text');
        const tabManual = document.getElementById('mode-tab-manual');
        const tabJson = document.getElementById('mode-tab-json');
        const paneText = document.getElementById('pane-smart-text');
        const paneManual = document.getElementById('pane-manual-builder');
        const paneJson = document.getElementById('pane-raw-json');
        const setModeTab = (mode) => {
          inputMode = mode;
          tabText.classList.toggle('active', mode === 'text');
          tabManual.classList.toggle('active', mode === 'manual');
          tabJson.classList.toggle('active', mode === 'json');
          paneText.style.display = mode === 'text' ? 'block' : 'none';
          paneManual.style.display = mode === 'manual' ? 'block' : 'none';
          paneJson.style.display = mode === 'json' ? 'block' : 'none';
        };
        tabText.onclick = () => setModeTab('text');
        tabManual.onclick = () => setModeTab('manual');
        tabJson.onclick = () => setModeTab('json');

        const getParsedResult = () => {
          if (inputMode === 'manual') {
            syncManualFromDom();
            const errs = [];
            const norm = manualQuestions.map((q, idx) => {
              const opts = q.options.map(o => ({ key: o.key, text: o.text.trim(), visual: '' })).filter(o => o.text);
              const qText = q.question_text.trim();
              const ck = String(q.correct_key || '').trim().toUpperCase();
              if (!qText) errs.push(`Soal #${idx + 1}: teks pertanyaan kosong.`);
              if (opts.length < 2) errs.push(`Soal #${idx + 1}: minimal 2 pilihan jawaban terisi.`);
              if (!ck || !opts.some(o => o.key === ck)) errs.push(`Soal #${idx + 1}: kunci jawaban "${ck || '-'}" belum cocok dengan pilihan terisi.`);
              return {
                number: idx + 1,
                question_text: qText,
                question_visual: String(q.question_visual || '').trim(),
                options: opts,
                correct_key: ck,
                explanation: String(q.explanation || '').trim(),
              };
            });
            return { questions: norm, errors: errs, mode: 'manual' };
          }
          if (inputMode === 'json') {
            return parseSmartQuestions(document.getElementById('new-q-json').value, '');
          }
          return parseSmartQuestions(
            document.getElementById('new-q-smart').value,
            document.getElementById('new-q-keys').value
          );
        };

        const renderPreview = () => {
          const box = document.getElementById('q-preview-box');
          const res = getParsedResult();
          if (res.errors.length) {
            box.innerHTML = `
              <div style="background:#FFF1F2;border:2px solid #FECDD3;border-radius:12px;padding:10px 12px;font-size:13px;font-weight:700;color:#BE123C;">
                ⚠️ Perlu dicek (${res.questions.length} soal terbaca, ${res.errors.length} catatan):
                <ul style="margin:6px 0 0 18px;padding:0;">${res.errors.slice(0, 6).map(e => `<li>${esc(e)}</li>`).join('')}</ul>
              </div>
            `;
            return res;
          }
          box.innerHTML = `
            <div style="background:#F2FBF5;border:2px solid #B7E4C7;border-radius:12px;padding:10px 12px;">
              <div style="font-size:13.5px;font-weight:900;color:var(--green-dark);margin-bottom:8px;">
                ✅ Siap disimpan: ${res.questions.length} soal valid &amp; lengkap dengan kunci!
              </div>
              <div style="max-height:240px;overflow-y:auto;display:grid;gap:8px;">
                ${res.questions.map((q, idx) => `
                  <div style="background:#fff;border:1.5px solid #D8F3DC;border-radius:10px;padding:8px 10px;font-size:12.5px;">
                    <div style="font-weight:800;margin-bottom:4px;">${idx + 1}. ${esc(q.question_text)}</div>
                    ${q.question_visual ? `<div class="question-bank-visual">${renderVisual(q.question_visual)}</div>` : ''}
                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                      ${q.options.map(o => `<span style="padding:2px 7px;border-radius:8px;font-weight:800;${o.key === q.correct_key ? 'background:#DCFCE7;color:#166534;border:1px solid #86EFAC;' : 'background:#F1F5F9;color:#475569;'}">${esc(o.key)}. ${esc(o.text)}</span>`).join('')}
                    </div>
                    ${q.explanation ? `<div style="margin-top:4px;color:var(--text-muted);font-weight:700;">💡 ${esc(q.explanation)}</div>` : ''}
                  </div>
                `).join('')}
              </div>
            </div>
          `;
          return res;
        };

        document.getElementById('btn-preview-q').onclick = renderPreview;
        document.getElementById('new-q-smart').addEventListener('paste', () => setTimeout(renderPreview, 80));
        document.getElementById('btn-clear-q').onclick = () => {
          document.getElementById('new-q-smart').value = '';
          document.getElementById('new-q-keys').value = '';
          document.getElementById('new-q-json').value = '';
          manualQuestions = [blankManualQ()];
          renderManualBuilder();
          document.getElementById('q-preview-box').innerHTML = '';
        };

        document.getElementById('btn-create-exam').onclick = async () => {
          try {
            const title = document.getElementById('new-title').value.trim();
            const subject = document.getElementById('new-subject').value.trim();
            if (!title) { alert('Judul paket soal wajib diisi ya.'); return; }
            if (!subject) { alert('Materi / Mapel wajib diisi ya.'); return; }

            const res = renderPreview();
            if (res.errors.length || !res.questions.length) {
              alert('Soal belum valid. Cek kotak peringatan merah di atas tombol Simpan.');
              return;
            }

            await apiPost('admin_create_exam', {
              class_id: Number(document.getElementById('new-cls-id').value),
              title,
              subject,
              exam_date: document.getElementById('new-date').value,
              category: document.getElementById('new-cat').value.trim() || 'Evaluasi Ngaji',
              default_mode: document.getElementById('new-mode').value,
              questions: res.questions,
            }, true);
            alert(`Berhasil! Paket Soal "${title}" (${res.questions.length} soal) tersimpan.`);
            state.adminTab = 'exams';
            renderAdminDashboard();
          } catch (e) { alert('Gagal: ' + e.message); }
        };
      }

      if (state.adminTab === 'guide') {
        body.innerHTML = `
          <div class="guide-grid">
            <div class="guide-card" style="background:linear-gradient(135deg,#F2FBF5,#FFFFFF);border-color:#B7E4C7;">
              <h4>🚀 Ringkasan Cepat Operasional (CBT Caberawit Sendangharjo Tuban)</h4>
              <ul>
                <li><strong>Siswa tidak perlu login/password:</strong> cukup klik kelas Caberawit → pilih nama siswa (atau klik <em>➕ Nama Baru</em>) → kerjakan soal.</li>
                <li><strong>Acak otomatis:</strong> urutan soal dan urutan pilihan A/B/C diacak otomatis agar siswa benar-benar memahami materi, bukan hafal huruf.</li>
                <li><strong>Auto-save &amp; lanjut beda HP:</strong> progres tersimpan otomatis ke server setiap kali siswa menjawab.</li>
              </ul>
              <div style="margin-top:8px;">
                <button class="btn btn-green btn-sm" id="btn-guide-goto-create">➕ Coba Tambah Soal Sekarang</button>
              </div>
            </div>

            <div class="guide-card">
              <h4>🤖 Cara 1 — Tambah Soal Otomatis Pakai ChatGPT / Gemini (30 Detik)</h4>
              <ol>
                <li>Buka tab <strong>➕ Tambah</strong>.</li>
                <li>Pilih <strong>Kelas Caberawit</strong>, ketik <strong>Materi / Mapel</strong> (misal: <em>Akhlak &amp; Adab</em>), lalu atur jumlah soal &amp; pilihan.</li>
                <li>Klik tombol <strong>📋 Copy Prompt AI (Buat Soal Baru)</strong>.</li>
                <li>Buka <strong>ChatGPT / Gemini</strong> → <em>Paste</em> → kirim.</li>
                <li>Copy jawaban AI → kembali ke tab <strong>➕ Tambah</strong> → isi <strong>Judul Paket Soal</strong> → paste di kotak <strong>Smart Paste</strong>.</li>
                <li>Klik <strong>👁️ Cek &amp; Preview Soal</strong> (pastikan hijau semua) → klik <strong>💾 Simpan Paket Soal</strong>.</li>
              </ol>
            </div>

            <div class="guide-card">
              <h4>📸 Cara 2 — Tambah Soal dari Foto Kertas / File Word / PDF</h4>
              <ol>
                <li>Di tab <strong>➕ Tambah</strong>, klik <strong>📸 Copy Prompt AI (Dari Foto / Dokumen)</strong>.</li>
                <li>Buka ChatGPT / Gemini → lampirkan <strong>foto lembar soal</strong> atau upload file Word/PDF → <em>Paste</em> prompt tadi → kirim.</li>
                <li>Copy teks hasil ketikan AI → paste ke kotak <strong>Smart Paste</strong> → klik <strong>👁️ Cek &amp; Preview</strong> → <strong>💾 Simpan</strong>.</li>
              </ol>
            </div>

            <div class="guide-card">
              <h4>💬 Cara 3 — Paste Soal WA atau Input Manual (+ Gambar/SVG)</h4>
              <ol>
                <li>Paste langsung teks soal dari WA ke kotak <strong>Smart Paste</strong>, atau pilih <strong>✍️ Input Manual (+ Gambar)</strong> untuk mengetik soal satu per satu dan mengunggah foto/SVG ilustrasi:
                  <div class="guide-code">1. Apabila bertemu saudara supaya ...
a. menyapa dan mengucapkan salam
b. pura-pura tidak melihat
c. buang muka</div>
                </li>
                <li>Jika belum ada baris <code>Kunci: A</code> di bawah soal, ketik kuncinya di kotak <strong>Kunci Jawaban Terpisah</strong>:
                  <div class="guide-code">a b a c a c b   (atau ketik: a semua   atau: 1.a 2.b 3.c)</div>
                </li>
                <li>Klik <strong>👁️ Cek &amp; Preview Soal</strong> → <strong>💾 Simpan Paket Soal</strong>.</li>
              </ol>
            </div>

            <div class="guide-card">
              <h4>🛠️ Fungsi Tab Admin Lainnya</h4>
              <ul>
                <li><strong>🔴 Live:</strong> pantau siswa yang sedang mengerjakan secara real-time (auto-refresh 5 detik + <strong>SKOR LIVE</strong>). Bisa klik <em>Pause</em> untuk hemat kuota.</li>
                <li><strong>📊 Nilai:</strong> lihat riwayat nilai &amp; klik <strong>👁️ Lihat Salah &amp; Detail</strong> untuk mengetahui nomor mana saja yang masih salah dijawab siswa.</li>
                <li><strong>📚 Paket Soal:</strong> klik <strong>📖 Lihat Soal</strong> untuk kelola/tambah/edit soal (+ gambar), <strong>🔄 Reset Skor</strong>, atau <strong>🗑️ Hapus Paket Soal</strong>.</li>
                <li><strong>👥 Siswa:</strong> tambah banyak nama siswa sekaligus per kelas (paste 1 nama per baris).</li>
                <li><strong>⚙️ PIN:</strong> aktifkan/matikan <strong>Suara Siswa</strong> (default NONAKTIF agar suasana mengaji tenang) &amp; ganti PIN Admin.</li>
              </ul>
            </div>
          </div>
        `;
        const btnGo = document.getElementById('btn-guide-goto-create');
        if (btnGo) btnGo.onclick = () => { state.adminTab = 'create'; renderAdminDashboard(); };
      }

      if (state.adminTab === 'settings') {
        body.innerHTML = `
          <div class="prestart-card" style="margin-bottom:14px;">
            <h3 style="margin-top:0;">🔊 Kontrol Suara Siswa (Default: NONAKTIF)</h3>
            <p style="font-size:13.5px;font-weight:700;color:var(--text-muted);margin:0 0 10px;">Jika nonaktif, seluruh suara &amp; tombol Bacakan disembunyikan dari layar siswa.</p>
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
              <span class="score-pill ${state.soundAllowed ? 'high' : ''}" style="${state.soundAllowed ? '' : 'background:#EEF2F7;color:#475569;'}">
                ${state.soundAllowed ? '🔊 Suara Siswa: AKTIF' : '🔇 Suara Siswa: NONAKTIF'}
              </span>
              <button class="btn ${state.soundAllowed ? 'btn-red' : 'btn-green'} btn-sm" id="btn-admin-sound">
                ${state.soundAllowed ? '🔇 Matikan Suara' : '🔊 Aktifkan Suara'}
              </button>
            </div>
          </div>
          <div class="prestart-card">
            <h3 style="margin-top:0;">🔑 Ganti PIN Admin</h3>
            <div class="form-group"><label>PIN Baru (4–8 digit angka)</label><input class="input" type="password" inputmode="numeric" id="new-pin" placeholder="PIN baru"></div>
            <button class="btn btn-amber btn-sm" id="btn-change-pin">Simpan PIN Baru</button>
          </div>
        `;
        document.getElementById('btn-admin-sound').onclick = async () => {
          const res = await apiPost('admin_toggle_sound', { enabled: !state.soundAllowed }, true);
          state.soundAllowed = !!res.sound_enabled;
          renderAdminDashboard();
        };
        document.getElementById('btn-change-pin').onclick = async () => {
          try {
            await apiPost('admin_change_pin', { new_pin: document.getElementById('new-pin').value.trim() }, true);
            alert('PIN Admin berhasil diganti!');
            document.getElementById('new-pin').value = '';
          } catch (e) { alert(e.message); }
        };
      }
    } catch (e) {
      if (e.message.includes('PIN') || e.message.includes('Token') || e.message.includes('Admin')) {
        state.adminToken = '';
        sessionStorage.removeItem('cbt_cbw_admin_token');
        openAdminModal();
        renderHome();
      } else renderError(e.message);
    }
  }


  async function openQuestionBankModal(examId) {
    let hasMutated = false;
    const close = () => {
      modalRoot.innerHTML = '';
      if (hasMutated && state.adminToken) renderAdminDashboard();
    };
    modalRoot.innerHTML = `<div class="modal-backdrop" id="question-bank-backdrop"><div class="modal-box modal-wide"><div class="loading-screen"><div class="spinner"></div><p>Memuat soal...</p></div></div></div>`;
    try {
      const data = await apiGet('admin_exam_questions', { exam_id: examId }, true);
      let editingId = 0;
      let addingNew = false;
      let searchQuery = '';
      let draftNewOpts = [
        { key: 'A', text: '' },
        { key: 'B', text: '' },
        { key: 'C', text: '' },
        { key: 'D', text: '' },
      ];
      let draftNewText = '';
      let draftNewVisual = '';
      let draftNewKey = 'A';
      let draftNewExp = '';

      const OPT_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

      const renderOptionInputs = (opts, isNew = false) => `
        <div class="qb-form-opts">
          ${opts.map((o, idx) => `
            <div class="qb-form-opt-row">
              <div class="qb-form-opt-head">
                <strong>Pilihan ${esc(o.key)}</strong>
                ${opts.length > 2 ? `<button type="button" class="qb-mini-del" ${isNew ? `data-new-del-opt="${idx}"` : `data-edit-del-opt="${idx}"`} title="Hapus pilihan ${esc(o.key)}">✕</button>` : ''}
              </div>
              <textarea class="input ${isNew ? 'qb-new-opt' : 'question-bank-option'}" data-option-key="${esc(o.key)}" rows="1" placeholder="Isi pilihan ${esc(o.key)}...">${esc(o.text || '')}</textarea>
              ${o.visual ? `<span class="question-bank-visual">${renderVisual(o.visual)}</span>` : ''}
            </div>
          `).join('')}
        </div>
        ${opts.length < 6 ? `<button type="button" class="btn btn-ghost btn-sm qb-add-opt-btn" ${isNew ? 'id="qb-new-add-opt"' : 'data-edit-add-opt'}>+ Tambah Pilihan ${OPT_LETTERS[opts.length]}</button>` : ''}
      `;

      let editOptsBuffer = [];
      let editTextBuffer = '';
      let editVisualBuffer = '';
      let editKeyBuffer = 'A';
      let editExpBuffer = '';

      const startEdit = (q) => {
        addingNew = false;
        editingId = Number(q.id);
        editTextBuffer = q.question_text || '';
        editVisualBuffer = q.question_visual || '';
        editKeyBuffer = q.correct_key || 'A';
        editExpBuffer = q.explanation || '';
        editOptsBuffer = (q.options || []).map(o => ({ key: o.key, text: o.text || '', visual: o.visual || '' }));
      };

      const reloadQuestions = async () => {
        const fresh = await apiGet('admin_exam_questions', { exam_id: examId, silent: 1 }, true);
        data.exam = fresh.exam;
        data.questions = fresh.questions;
      };

      const draw = () => {
        const sq = searchQuery.trim().toLowerCase();
        const visibleQs = sq
          ? data.questions.filter(q =>
              String(q.number) === sq ||
              `soal ${q.number}`.includes(sq) ||
              (q.question_text || '').toLowerCase().includes(sq) ||
              (q.explanation || '').toLowerCase().includes(sq) ||
              (q.options || []).some(o => (o.text || '').toLowerCase().includes(sq))
            )
          : data.questions;
        const metaSub = data.exam.class_name ? `${esc(data.exam.class_name)} · ` : '';

        modalRoot.innerHTML = `
          <div class="modal-backdrop" id="question-bank-backdrop">
            <div class="modal-box modal-wide question-bank-modal">
              <div class="qb-sticky-top">
                <div class="modal-header qb-header">
                  <div class="qb-title-wrap">
                    <h3>📚 ${esc(data.exam.subject)} — ${esc(data.exam.title)}</h3>
                    <div class="question-bank-count">${metaSub}${data.questions.length} soal${sq ? ` (tampil ${visibleQs.length})` : ''} · Kunci ditandai hijau</div>
                  </div>
                  <button class="icon-btn" id="question-bank-close" aria-label="Tutup">✕</button>
                </div>
                <div class="qb-toolbar">
                  <div class="qb-search-wrap">
                    <input type="search" id="qb-search-input" class="input qb-search" placeholder="🔍 Cari nomor atau kata soal..." value="${esc(searchQuery)}" autocomplete="off">
                  </div>
                  <button type="button" class="btn btn-green btn-sm qb-add-btn" id="qb-btn-add">${addingNew ? '✕ Tutup Form' : '➕ Tambah Soal'}</button>
                </div>
                ${Number(data.exam.draft_count || 0) > 0 ? `<div class="qb-draft-warn">⚠️ Ada ${data.exam.draft_count} pengerjaan aktif/dijeda pada paket soal ini. Selesaikan atau reset draft dulu sebelum tambah/edit/hapus soal.</div>` : ''}
              </div>

              ${addingNew ? `
                <section class="question-bank-item qb-new-card">
                  <div class="question-bank-head">
                    <strong>➕ Tambah Soal Baru (#${data.questions.length + 1})</strong>
                    <span class="qb-badge-new">Soal per biji</span>
                  </div>
                  <label class="question-bank-label">Pertanyaan<textarea class="input" id="qb-new-text" rows="2" placeholder="Tulis pertanyaan soal...">${esc(draftNewText)}</textarea></label>
                  ${renderVisualField(draftNewVisual, 'data-vis-scope="qb-new"')}
                  ${renderOptionInputs(draftNewOpts, true)}
                  <div class="qb-form-foot">
                    <label class="question-bank-label qb-key-field">Kunci Jawaban
                      <select class="select" id="qb-new-correct">
                        ${draftNewOpts.map(o => `<option value="${esc(o.key)}" ${o.key === draftNewKey ? 'selected' : ''}>${esc(o.key)}</option>`).join('')}
                      </select>
                    </label>
                    <label class="question-bank-label qb-exp-field">Pembahasan (opsional)
                      <input type="text" class="input" id="qb-new-exp" placeholder="Penjelasan singkat jawaban benar..." value="${esc(draftNewExp)}">
                    </label>
                  </div>
                  <div class="question-bank-actions">
                    <button type="button" class="btn btn-green btn-sm" id="qb-save-new">💾 Simpan Soal Baru</button>
                    <button type="button" class="btn btn-ghost btn-sm" id="qb-cancel-new">Batal</button>
                  </div>
                </section>
              ` : ''}

              <div class="question-bank-list">
                ${visibleQs.length ? visibleQs.map(q => `
                  <section class="question-bank-item ${editingId === Number(q.id) ? 'is-editing' : ''}" data-question-id="${q.id}">
                    ${editingId === Number(q.id) ? `
                      <div class="question-bank-head"><strong>✏️ Edit Soal #${q.number}</strong><span class="qb-badge-edit">Mode Edit</span></div>
                      <label class="question-bank-label">Pertanyaan<textarea class="input question-bank-text" rows="2">${esc(editTextBuffer)}</textarea></label>
                      ${renderVisualField(editVisualBuffer, 'data-vis-scope="qb-edit"')}
                      ${renderOptionInputs(editOptsBuffer, false)}
                      <div class="qb-form-foot">
                        <label class="question-bank-label qb-key-field">Kunci Jawaban
                          <select class="select question-bank-correct">
                            ${editOptsBuffer.map(o => `<option value="${esc(o.key)}" ${o.key === editKeyBuffer ? 'selected' : ''}>${esc(o.key)}</option>`).join('')}
                          </select>
                        </label>
                        <label class="question-bank-label qb-exp-field">Pembahasan
                          <input type="text" class="input question-bank-explanation" value="${esc(editExpBuffer)}">
                        </label>
                      </div>
                      <div class="question-bank-actions">
                        <button type="button" class="btn btn-green btn-sm" data-save-question="${q.id}">💾 Simpan Perubahan</button>
                        <button type="button" class="btn btn-ghost btn-sm" data-cancel-question>Batal</button>
                      </div>
                    ` : `
                      <div class="question-bank-head">
                        <div class="qb-num-group">
                          <span class="qb-num-pill">#${q.number}</span>
                          <span class="qb-key-pill">Kunci: ${esc(q.correct_key)}</span>
                        </div>
                        <div class="qb-item-btns">
                          <button type="button" class="btn btn-ghost btn-sm qb-icon-act" data-edit-question="${q.id}" title="Edit soal">✏️ Edit</button>
                          <button type="button" class="btn btn-red btn-sm qb-icon-act" data-delete-question="${q.id}" data-q-num="${q.number}" title="Hapus soal">🗑️</button>
                        </div>
                      </div>
                      <div class="question-bank-title">${formatRichText(q.question_text)}</div>
                      ${q.question_visual ? `<div class="question-bank-visual">${renderVisual(q.question_visual)}</div>` : ''}
                      <div class="question-bank-options">${(q.options || []).map(o => `<div class="question-bank-answer ${o.key === q.correct_key ? 'is-key' : ''}"><strong>${esc(o.key)}.</strong><div>${formatRichText(o.text || '')}${o.visual ? `<div class="question-bank-visual">${renderVisual(o.visual)}</div>` : ''}</div>${o.key === q.correct_key ? '<span>✓</span>' : ''}</div>`).join('')}</div>
                      ${q.explanation ? `<div class="question-bank-explanation">💡 ${formatRichText(q.explanation)}</div>` : ''}
                    `}
                  </section>
                `).join('') : `<div class="empty-box">${sq ? 'Tidak ada soal yang cocok dengan pencarian.' : 'Paket soal belum memiliki soal. Klik ➕ Tambah Soal di atas.'}</div>`}
              </div>
            </div>
          </div>`;

        document.getElementById('question-bank-close').onclick = close;
        document.getElementById('question-bank-backdrop').onclick = e => { if (e.target.id === 'question-bank-backdrop') close(); };

        const searchEl = document.getElementById('qb-search-input');
        if (searchEl) {
          searchEl.oninput = () => {
            searchQuery = searchEl.value;
            const pos = searchEl.selectionStart;
            draw();
            const again = document.getElementById('qb-search-input');
            if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (_) {} }
          };
        }

        const btnAdd = document.getElementById('qb-btn-add');
        if (btnAdd) {
          btnAdd.onclick = () => {
            addingNew = !addingNew;
            if (addingNew) editingId = 0;
            draw();
            if (addingNew) document.getElementById('qb-new-text')?.focus();
          };
        }

        if (addingNew) {
          const syncNewDraft = () => {
            draftNewText = document.getElementById('qb-new-text')?.value || '';
            draftNewVisual = modalRoot.querySelector('.qb-vis-input[data-vis-scope="qb-new"]')?.value || '';
            draftNewKey = document.getElementById('qb-new-correct')?.value || 'A';
            draftNewExp = document.getElementById('qb-new-exp')?.value || '';
            modalRoot.querySelectorAll('.qb-new-opt').forEach((el, idx) => {
              if (draftNewOpts[idx]) draftNewOpts[idx].text = el.value;
            });
          };
          bindVisualControls(
            modalRoot.querySelector('.qb-new-card'),
            syncNewDraft,
            (_, val) => { draftNewVisual = val; },
            draw
          );
          const addOptBtn = document.getElementById('qb-new-add-opt');
          if (addOptBtn) {
            addOptBtn.onclick = () => {
              syncNewDraft();
              if (draftNewOpts.length < 6) {
                draftNewOpts.push({ key: OPT_LETTERS[draftNewOpts.length], text: '' });
                draw();
              }
            };
          }
          modalRoot.querySelectorAll('[data-new-del-opt]').forEach(b => {
            b.onclick = () => {
              syncNewDraft();
              const idx = Number(b.dataset.newDelOpt);
              if (draftNewOpts.length > 2) {
                draftNewOpts.splice(idx, 1);
                draftNewOpts = draftNewOpts.map((o, i) => ({ key: OPT_LETTERS[i], text: o.text }));
                if (!draftNewOpts.some(o => o.key === draftNewKey)) draftNewKey = draftNewOpts[0].key;
                draw();
              }
            };
          });
          document.getElementById('qb-cancel-new').onclick = () => { addingNew = false; draw(); };
          document.getElementById('qb-save-new').onclick = async (e) => {
            syncNewDraft();
            const btn = e.currentTarget;
            const cleanOpts = draftNewOpts.map(o => ({ key: o.key, text: o.text.trim(), visual: '' }));
            if (!draftNewText.trim()) return alert('Pertanyaan wajib diisi.');
            if (cleanOpts.some(o => !o.text)) return alert('Semua pilihan jawaban wajib diisi.');
            btn.disabled = true;
            try {
              const res = await apiPost('admin_add_question', {
                exam_id: examId,
                question_text: draftNewText.trim(),
                question_visual: draftNewVisual.trim(),
                options: cleanOpts,
                correct_key: draftNewKey,
                explanation: draftNewExp.trim(),
              }, true);
              hasMutated = true;
              draftNewText = '';
              draftNewVisual = '';
              draftNewExp = '';
              draftNewKey = 'A';
              draftNewOpts = [
                { key: 'A', text: '' },
                { key: 'B', text: '' },
                { key: 'C', text: '' },
                { key: 'D', text: '' },
              ];
              addingNew = false;
              await reloadQuestions();
              draw();
              modalRoot.querySelector(`[data-question-id="${res.id}"]`)?.scrollIntoView({ block: 'nearest' });
            } catch (err) {
              alert(err.message);
              btn.disabled = false;
            }
          };
        }

        modalRoot.querySelectorAll('[data-edit-question]').forEach(btn => {
          btn.onclick = () => {
            const q = data.questions.find(item => Number(item.id) === Number(btn.dataset.editQuestion));
            if (!q) return;
            startEdit(q);
            draw();
            modalRoot.querySelector(`[data-question-id="${editingId}"]`)?.scrollIntoView({ block: 'nearest' });
          };
        });

        modalRoot.querySelectorAll('[data-cancel-question]').forEach(btn => {
          btn.onclick = () => { editingId = 0; draw(); };
        });

        if (editingId) {
          const syncEditDraft = () => {
            const box = modalRoot.querySelector(`[data-question-id="${editingId}"]`);
            if (!box) return;
            editTextBuffer = box.querySelector('.question-bank-text')?.value || '';
            editVisualBuffer = box.querySelector('.qb-vis-input[data-vis-scope="qb-edit"]')?.value || '';
            editKeyBuffer = box.querySelector('.question-bank-correct')?.value || 'A';
            editExpBuffer = box.querySelector('.question-bank-explanation')?.value || '';
            box.querySelectorAll('.question-bank-option').forEach((el, idx) => {
              if (editOptsBuffer[idx]) editOptsBuffer[idx].text = el.value;
            });
          };
          bindVisualControls(
            modalRoot.querySelector(`[data-question-id="${editingId}"]`),
            syncEditDraft,
            (_, val) => { editVisualBuffer = val; },
            draw
          );
          const addEditOpt = modalRoot.querySelector('[data-edit-add-opt]');
          if (addEditOpt) {
            addEditOpt.onclick = () => {
              syncEditDraft();
              if (editOptsBuffer.length < 6) {
                editOptsBuffer.push({ key: OPT_LETTERS[editOptsBuffer.length], text: '', visual: '' });
                draw();
              }
            };
          }
          modalRoot.querySelectorAll('[data-edit-del-opt]').forEach(b => {
            b.onclick = () => {
              syncEditDraft();
              const idx = Number(b.dataset.editDelOpt);
              if (editOptsBuffer.length > 2) {
                editOptsBuffer.splice(idx, 1);
                editOptsBuffer = editOptsBuffer.map((o, i) => ({ ...o, key: OPT_LETTERS[i] }));
                if (!editOptsBuffer.some(o => o.key === editKeyBuffer)) editKeyBuffer = editOptsBuffer[0].key;
                draw();
              }
            };
          });
        }

        modalRoot.querySelectorAll('[data-save-question]').forEach(btn => {
          btn.onclick = async () => {
            const id = Number(btn.dataset.saveQuestion);
            const box = btn.closest('.question-bank-item');
            const options = editOptsBuffer.map(o => ({
              key: o.key,
              text: (box.querySelector(`[data-option-key="${o.key}"]`)?.value || '').trim(),
              visual: o.visual || '',
            }));
            btn.disabled = true;
            try {
              await apiPost('admin_edit_question', {
                exam_id: examId,
                id,
                question_text: box.querySelector('.question-bank-text').value.trim(),
                question_visual: (box.querySelector('.qb-vis-input[data-vis-scope="qb-edit"]')?.value || '').trim(),
                options,
                correct_key: box.querySelector('.question-bank-correct').value,
                explanation: box.querySelector('.question-bank-explanation').value.trim(),
              }, true);
              hasMutated = true;
              await reloadQuestions();
              editingId = 0;
              draw();
              modalRoot.querySelector(`[data-question-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
            } catch (e) {
              alert(e.message);
              btn.disabled = false;
            }
          };
        });

        modalRoot.querySelectorAll('[data-delete-question]').forEach(btn => {
          btn.onclick = async () => {
            const id = Number(btn.dataset.deleteQuestion);
            const qNum = btn.dataset.qNum || '';
            if (!confirm(`Hapus Soal #${qNum} dari paket soal ini?\nNomor soal lainnya akan otomatis diurutkan ulang.`)) return;
            btn.disabled = true;
            try {
              await apiPost('admin_delete_question', { exam_id: examId, id }, true);
              hasMutated = true;
              if (editingId === id) editingId = 0;
              await reloadQuestions();
              draw();
            } catch (e) {
              alert(e.message);
              btn.disabled = false;
            }
          };
        });
      };
      draw();
    } catch (e) {
      modalRoot.innerHTML = `<div class="modal-backdrop" id="question-bank-backdrop"><div class="modal-box"><div class="modal-header"><h3>Gagal memuat soal</h3><button class="icon-btn" id="question-bank-close">✕</button></div><p>${esc(e.message)}</p></div></div>`;
      document.getElementById('question-bank-close').onclick = close;
    }
  }

  async function openAttemptSnapshotModal(attemptId) {
    modalRoot.innerHTML = `<div class="modal-backdrop" id="snap-backdrop"><div class="modal-box modal-wide"><div class="loading-screen" style="padding:24px;"><div class="spinner"></div></div></div></div>`;
    try {
      const { attempt, review } = await apiGet('admin_attempt_detail', { attempt_id: attemptId }, true);
      let wrongOnly = attempt.wrong_count > 0;
      const drawSnap = () => {
        const list = wrongOnly ? review.filter(r => !r.is_correct) : review;
        const optText = (r, k) => { const f = (r.options || []).find(o => o.key === k); return f ? f.text : (k || 'Tidak dijawab'); };
        modalRoot.innerHTML = `
          <div class="modal-backdrop" id="snap-backdrop">
            <div class="modal-box modal-wide">
              <div class="modal-header">
                <h3>📋 Snapshot — ${esc(attempt.avatar_emoji)} ${esc(attempt.student_name)}</h3>
                <button class="icon-btn" id="close-snap">✕</button>
              </div>
              <div style="background:#F7F9FC;border-radius:12px;padding:12px;margin-bottom:12px;">
                <div style="font-size:16px;font-weight:900;">${esc(attempt.class_name)} • ${esc(attempt.subject)} — ${esc(attempt.exam_title)}</div>
                <div class="exam-meta-row" style="margin-top:6px;">
                  <span>🎯 Skor: <strong>${attempt.score}</strong></span>
                  <span style="color:var(--duo-green-dark);">✅ ${attempt.correct_count}</span>
                  <span style="color:var(--duo-red-dark);">❌ ${attempt.wrong_count}</span>
                  <span>⏱️ ${formatDuration(attempt.duration_seconds)}</span>
                </div>
              </div>
              <div class="filter-tabs" style="margin-bottom:10px;">
                <button class="filter-pill ${wrongOnly ? 'active' : ''}" id="snap-wrong">❌ Salah Saja (${attempt.wrong_count})</button>
                <button class="filter-pill ${!wrongOnly ? 'active' : ''}" id="snap-all">📋 Semua (${review.length})</button>
              </div>
              ${list.length ? list.map(r => `
                <div class="review-card ${r.is_correct ? '' : 'is-wrong'}">
                  <div class="review-q">${r.is_correct ? '✅' : '❌'} ${r.number}. ${formatRichText(r.question_text)}</div>
                  <div class="review-ans-row">
                    <span style="color:${r.is_correct ? 'var(--duo-green-dark)' : 'var(--duo-red-dark)'}">Jawaban: ${formatRichText(optText(r, r.user_key))}</span>
                    ${!r.is_correct ? `<span style="color:var(--duo-green-dark)">Kunci: ${formatRichText(optText(r, r.correct_key))}</span>` : ''}
                  </div>
                </div>
              `).join('') : '<div class="empty-box">🎉 Tidak ada jawaban yang salah!</div>'}
            </div>
          </div>
        `;
        const close = () => { modalRoot.innerHTML = ''; };
        document.getElementById('close-snap').onclick = close;
        document.getElementById('snap-backdrop').onclick = (e) => { if (e.target.id === 'snap-backdrop') close(); };
        document.getElementById('snap-wrong').onclick = () => { wrongOnly = true; drawSnap(); };
        document.getElementById('snap-all').onclick = () => { wrongOnly = false; drawSnap(); };
      };
      drawSnap();
    } catch (e) { modalRoot.innerHTML = ''; alert(e.message); }
  }

  function renderError(msg) {
    appEl.innerHTML = `${renderTopbar(true)}<main class="container"><div class="empty-box"><div style="font-size:36px;">😅</div><p style="color:var(--duo-red-dark);">${esc(msg)}</p><button class="btn btn-blue btn-sm" onclick="window.__cbt.go('#/')">Kembali ke Beranda</button></div></main>`;
  }

  function route() {
    stopTimer();
    const h = window.location.hash || '#/';
    let m;
    if ((m = h.match(/^#\/class\/(\d+)$/))) return renderClass(Number(m[1]));
    if ((m = h.match(/^#\/student\/(\d+)$/))) return renderStudentExams(Number(m[1]));
    if ((m = h.match(/^#\/exam\/(\d+)\/(\d+)$/))) return renderExamIntro(Number(m[1]), Number(m[2]));
    if (h === '#/admin') return renderAdminDashboard();
    return renderHome();
  }

  window.__cbt = {
    go: (h) => { playTone('tap'); navigate(h); },
    openAdmin: () => { playTone('tap'); openAdminModal(); },
  };

  window.addEventListener('hashchange', route);
  route();
})();
