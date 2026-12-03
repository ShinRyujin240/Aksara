/* ============================================================
   AKSARA — lofi.js
   Ruang Belajar Lo-Fi (terinspirasi LifeAt) + Pomodoro Timer
   - 5 suasana ruang belajar beragam (Toko Buku Senja, Kafe Kaca,
     Perpus Klasik, Balkon Bintang, Kedai Hujan) tanpa pemutar musik
   - Kartu Pomodoro mengambang bersih + Target Sesi + Mode Fokus Penuh
   ============================================================ */

const Lofi = (() => {

    const PREF_KEY = 'aksara_lofi_v3';
    const TASKS_KEY = 'aksara_focus_tasks_v1';

    const SCENES = [
        { id: 'bookstore', name: 'Toko Buku Senja', tag: 'Indie Bookstore', desc: 'Atap biru, cahaya hangat peach-rose & kucing malam' },
        { id: 'cafe', name: 'Kafe Kaca Sore', tag: 'Warm Sunset', desc: 'Jendela kafe senja dengan cahaya bokeh keemasan' },
        { id: 'library', name: 'Perpus Klasik', tag: 'Dark Academia', desc: 'Rak buku tinggi & lampu baca hijau klasik yang tenang' },
        { id: 'stars', name: 'Balkon Bintang', tag: 'Midnight Sky', desc: 'Langit malam berbintang & sesekali bintang jatuh' },
        { id: 'rain', name: 'Kedai Hujan', tag: 'Rainy Night', desc: 'Rintik hujan malam & lentera kedai yang hangat' }
    ];

    const PRESETS = [
        { id: 'p25', label: 'Pomodoro', mins: 25, kind: 'focus' },
        { id: 'p5', label: 'Short Break', mins: 5, kind: 'break' },
        { id: 'p15', label: 'Long Break', mins: 15, kind: 'break' },
        { id: 'p50', label: 'Deep 50m', mins: 50, kind: 'focus' }
    ];

    let pref = {
        scene: 'bookstore',
        focusSessions: 0,
        focusMinutes: 0
    };
    let tasks = [];
    let zenMode = false;

    let timerPreset = PRESETS[0];
    let secondsLeft = 25 * 60;
    let timerRunning = false;
    let timerHandle = null;
    let clockHandle = null;

    let bgCanvas = null;
    let bgCtx = null;
    let bgRaf = null;
    let particles = [];
    let shootingStar = null;

    const $ = id => document.getElementById(id);
    function esc(t) {
        return String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function loadPrefs() {
        try {
            const saved = JSON.parse(localStorage.getItem(PREF_KEY));
            if (saved) pref = { ...pref, ...saved };
        } catch (e) {}
        if (!SCENES.some(s => s.id === pref.scene)) pref.scene = 'bookstore';
        try {
            const t = JSON.parse(localStorage.getItem(TASKS_KEY));
            if (Array.isArray(t)) tasks = t;
        } catch (e) {}
    }
    function savePrefs() {
        try { localStorage.setItem(PREF_KEY, JSON.stringify(pref)); } catch (e) {}
    }
    function saveTasks() {
        try { localStorage.setItem(TASKS_KEY, JSON.stringify(tasks)); } catch (e) {}
    }

    // ---------- AMBIENT CANVAS BACKDROP ----------
    function applyScene(sceneId) {
        if (!SCENES.some(s => s.id === sceneId)) return;
        pref.scene = sceneId;
        savePrefs();
        document.documentElement.setAttribute('data-scene', sceneId);
        initParticles();
        syncUI();
    }

    function cycleScene() {
        const idx = SCENES.findIndex(s => s.id === pref.scene);
        const next = SCENES[(idx + 1) % SCENES.length];
        applyScene(next.id);
        if (typeof App !== 'undefined') App.showToast('Suasana: ' + next.name);
    }

    function initParticles() {
        const w = window.innerWidth || 1000;
        const h = window.innerHeight || 800;
        particles = [];
        shootingStar = null;

        if (pref.scene === 'rain') {
            const count = w < 600 ? 40 : 72;
            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.random() * w, y: Math.random() * h,
                    len: 10 + Math.random() * 14, speed: 5 + Math.random() * 5,
                    alpha: 0.14 + Math.random() * 0.2
                });
            }
        } else if (pref.scene === 'bookstore' || pref.scene === 'cafe' || pref.scene === 'library') {
            const count = w < 600 ? 20 : 34;
            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.random() * w, y: Math.random() * h,
                    r: 1.5 + Math.random() * 3.5,
                    vx: (Math.random() - 0.5) * 0.25,
                    vy: -0.14 - Math.random() * 0.28,
                    alpha: 0.14 + Math.random() * 0.3,
                    phase: Math.random() * Math.PI * 2,
                    alt: Math.random() > 0.45
                });
            }
        } else if (pref.scene === 'stars') {
            const count = w < 600 ? 50 : 92;
            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.random() * w, y: Math.random() * h * 0.85,
                    r: 0.7 + Math.random() * 1.5,
                    phase: Math.random() * Math.PI * 2,
                    speed: 0.015 + Math.random() * 0.025
                });
            }
        }
    }

    function drawBackdrop() {
        if (!bgCanvas || !bgCtx) return;
        const w = bgCanvas.width, h = bgCanvas.height;
        bgCtx.clearRect(0, 0, w, h);

        if (document.hidden) {
            bgRaf = requestAnimationFrame(drawBackdrop);
            return;
        }

        const isLight = document.documentElement.getAttribute('data-theme') === 'light';

        if (pref.scene === 'rain') {
            bgCtx.lineWidth = 1.2;
            bgCtx.lineCap = 'round';
            for (const p of particles) {
                bgCtx.strokeStyle = isLight ? `rgba(59, 130, 246, ${p.alpha * 0.4})` : `rgba(186, 212, 255, ${p.alpha})`;
                bgCtx.beginPath();
                bgCtx.moveTo(p.x, p.y);
                bgCtx.lineTo(p.x - p.len * 0.18, p.y + p.len);
                bgCtx.stroke();
                p.y += p.speed;
                p.x -= p.speed * 0.18;
                if (p.y > h) { p.y = -p.len; p.x = Math.random() * (w + 80); }
            }
        } else if (pref.scene === 'bookstore' || pref.scene === 'cafe' || pref.scene === 'library') {
            for (const p of particles) {
                p.phase += 0.018;
                const a = p.alpha * (0.65 + 0.35 * Math.sin(p.phase)) * (isLight ? 0.45 : 1);
                if (pref.scene === 'bookstore') {
                    bgCtx.fillStyle = p.alt ? `rgba(253, 164, 175, ${a})` : `rgba(147, 197, 253, ${a})`;
                } else if (pref.scene === 'library') {
                    bgCtx.fillStyle = p.alt ? `rgba(251, 191, 36, ${a})` : `rgba(52, 211, 153, ${a * 0.8})`;
                } else {
                    bgCtx.fillStyle = p.alt ? `rgba(253, 224, 71, ${a})` : `rgba(251, 146, 60, ${a})`;
                }
                bgCtx.beginPath();
                bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                bgCtx.fill();
                p.x += p.vx;
                p.y += p.vy;
                if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
            }
        } else if (pref.scene === 'stars') {
            for (const p of particles) {
                p.phase += p.speed;
                const a = (0.25 + 0.65 * (0.5 + 0.5 * Math.sin(p.phase))) * (isLight ? 0.35 : 1);
                bgCtx.fillStyle = isLight ? `rgba(99, 102, 241, ${a})` : `rgba(226, 232, 240, ${a})`;
                bgCtx.beginPath();
                bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                bgCtx.fill();
            }
            if (!shootingStar && Math.random() < 0.004 && !isLight) {
                shootingStar = { x: Math.random() * w * 0.8 + w * 0.1, y: Math.random() * h * 0.35, vx: 8.5, vy: 4, life: 1 };
            }
            if (shootingStar) {
                bgCtx.strokeStyle = `rgba(186, 230, 253, ${shootingStar.life * 0.7})`;
                bgCtx.lineWidth = 1.5;
                bgCtx.beginPath();
                bgCtx.moveTo(shootingStar.x, shootingStar.y);
                bgCtx.lineTo(shootingStar.x - shootingStar.vx * 5, shootingStar.y - shootingStar.vy * 5);
                bgCtx.stroke();
                shootingStar.x += shootingStar.vx;
                shootingStar.y += shootingStar.vy;
                shootingStar.life -= 0.03;
                if (shootingStar.life <= 0) shootingStar = null;
            }
        }

        bgRaf = requestAnimationFrame(drawBackdrop);
    }

    function setupBackdrop() {
        bgCanvas = $('lofi-canvas');
        if (!bgCanvas || typeof bgCanvas.getContext !== 'function') return;
        bgCtx = bgCanvas.getContext('2d');
        const resize = () => {
            bgCanvas.width = window.innerWidth || 1000;
            bgCanvas.height = window.innerHeight || 800;
            initParticles();
        };
        resize();
        window.addEventListener('resize', resize);
        if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            drawBackdrop();
        }
    }

    // ---------- POMODORO TIMER ----------
    function formatTimer(sec) {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    function setPreset(id) {
        const p = PRESETS.find(x => x.id === id);
        if (!p) return;
        stopTimer();
        timerPreset = p;
        secondsLeft = p.mins * 60;
        syncUI();
    }

    function toggleTimer() {
        if (timerRunning) {
            stopTimer();
        } else {
            timerRunning = true;
            clearInterval(timerHandle);
            timerHandle = setInterval(() => {
                if (secondsLeft > 0) {
                    secondsLeft--;
                    updateTimerText();
                } else {
                    completeTimer();
                }
            }, 1000);
        }
        syncUI();
    }

    function stopTimer() {
        timerRunning = false;
        clearInterval(timerHandle);
        syncUI();
    }

    function resetTimer() {
        stopTimer();
        secondsLeft = timerPreset.mins * 60;
        syncUI();
    }

    function completeTimer() {
        stopTimer();
        if (timerPreset.kind === 'focus') {
            pref.focusSessions += 1;
            pref.focusMinutes += timerPreset.mins;
            savePrefs();
            if (typeof App !== 'undefined') {
                App.addXP(30);
                App.confetti();
                App.showToast(`Sesi fokus ${timerPreset.mins} menit selesai! +30 XP`);
            }
        } else {
            if (typeof App !== 'undefined') App.showToast('Istirahat selesai — siap lanjut belajar!');
        }
        secondsLeft = timerPreset.mins * 60;
        syncUI();
    }

    function updateTimerText() {
        const txt = formatTimer(secondsLeft);
        const big = $('fokus-timer-val');
        if (big) big.textContent = txt;
        const pill = $('lofi-top-label');
        if (pill) pill.textContent = timerRunning ? txt : 'Fokus';
        const miniT = $('mini-timer');
        if (miniT) miniT.textContent = txt;
        const fill = $('pomo-progress-fill');
        if (fill) {
            const total = timerPreset.mins * 60;
            const pct = total > 0 ? Math.round(((total - secondsLeft) / total) * 100) : 0;
            fill.style.width = pct + '%';
        }
    }

    function updateLiveClock() {
        const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        const el = $('fokus-clock');
        if (el) el.textContent = nowStr;
        const hEl = $('home-retro-clock');
        if (hEl) hEl.textContent = nowStr;
    }

    // ---------- TARGET SESI ----------
    function addTask() {
        const input = $('fokus-task-input');
        if (!input) return;
        const text = input.value.trim();
        if (!text) return;
        tasks.unshift({ id: 't-' + Date.now(), text: text.slice(0, 80), done: false });
        if (tasks.length > 10) tasks.length = 10;
        input.value = '';
        saveTasks();
        renderTasksOnly();
    }

    function toggleTask(id) {
        const t = tasks.find(x => x.id === id);
        if (!t) return;
        t.done = !t.done;
        saveTasks();
        if (t.done && typeof App !== 'undefined') {
            App.addXP(10, true);
            App.showToast('Target selesai! +10 XP');
        }
        renderTasksOnly();
    }

    function removeTask(id) {
        tasks = tasks.filter(x => x.id !== id);
        saveTasks();
        renderTasksOnly();
    }

    function renderTasksOnly() {
        const list = $('fokus-task-list');
        if (!list) return;
        if (!tasks.length) {
            list.innerHTML = `<div class="ft-empty">Tulis 1–3 target kecil untuk sesi ini (misal: "Hafalin rumus GLBB").</div>`;
            return;
        }
        list.innerHTML = tasks.map(t => `
            <div class="ft-item ${t.done ? 'done' : ''}">
                <button class="ft-check" onclick="Lofi.toggleTask('${t.id}')" aria-label="Centang target">${t.done ? '✓' : ''}</button>
                <span class="ft-text">${esc(t.text)}</span>
                <button class="ft-del" onclick="Lofi.removeTask('${t.id}')" title="Hapus">×</button>
            </div>`).join('');
    }

    function toggleZen() {
        zenMode = !zenMode;
        document.body.classList.toggle('zen-mode', zenMode);
        const btn = $('btn-zen');
        if (btn) btn.textContent = zenMode ? 'Keluar layar penuh' : 'Mode fokus penuh';
    }

    // ---------- SYNC UI ----------
    function syncUI() {
        const topBtn = $('btn-lofi');
        if (topBtn) topBtn.classList.toggle('playing', timerRunning);
        updateTimerText();

        const mini = $('lofi-mini');
        if (mini) {
            const onFokusPage = $('page-fokus')?.classList.contains('active');
            const showMini = timerRunning && !onFokusPage;
            mini.classList.toggle('hidden', !showMini);
            if (showMini) {
                mini.innerHTML = `
                    <button class="lm-play" onclick="Lofi.toggleTimer()" title="Jeda timer">❚❚</button>
                    <button class="lm-info" onclick="App.navigate('fokus')">
                        <span class="lm-title"><span class="mono" id="mini-timer">${formatTimer(secondsLeft)}</span> · ${esc(timerPreset.label)}</span>
                        <span class="lm-sub">Ruang Fokus berjalan · ketuk untuk buka</span>
                    </button>
                    <button class="lm-step" onclick="Lofi.stopTimer()" title="Hentikan">✕</button>`;
            }
        }

        const homeScene = $('home-retro-scene');
        if (homeScene) {
            const sc = SCENES.find(s => s.id === pref.scene) || SCENES[0];
            homeScene.textContent = sc.name;
        }
        const homeArt = $('home-pixel-art');
        if (homeArt) homeArt.innerHTML = sceneArtSvg(true);

        if ($('page-fokus')?.classList.contains('active')) {
            render();
        }
    }

    // ---------- ILLUSTRATED LO-FI SPACES (5 DISTINCT SCENES) ----------
    function sceneArtSvg(compact) {
        const sc = pref.scene;
        const uid = compact ? 'c' : 'f';

        // 1. TOKO BUKU SENJA (Inspired by LifeAt cozy indigo & rose-peach indie bookstore!)
        if (sc === 'bookstore') {
            return `
            <svg class="space-art-svg" viewBox="0 0 420 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                    <linearGradient id="bsSky_${uid}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#1E3A8A"/>
                        <stop offset="55%" stop-color="#3B4F9E"/>
                        <stop offset="100%" stop-color="#7C5E99"/>
                    </linearGradient>
                    <linearGradient id="bsWarm_${uid}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#FDE2E4"/>
                        <stop offset="55%" stop-color="#FBC4AB"/>
                        <stop offset="100%" stop-color="#F4978E"/>
                    </linearGradient>
                    <linearGradient id="bsRoof_${uid}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#1D4ED8"/>
                        <stop offset="100%" stop-color="#1E3A8A"/>
                    </linearGradient>
                </defs>
                <!-- Evening twilight sky -->
                <rect width="420" height="210" fill="url(#bsSky_${uid})"/>
                <!-- Upper cozy bookstore facade -->
                <rect x="0" y="0" width="420" height="58" fill="#172554"/>
                <!-- Signboard "AKSARA BOOKS" -->
                <rect x="140" y="10" width="140" height="28" rx="4" fill="#FFF1F2" stroke="#1E3A8A" stroke-width="2.5"/>
                <text x="210" y="29" text-anchor="middle" font-family="'Playfair Display',Georgia,serif" font-size="13" font-weight="700" fill="#1E293B" letter-spacing="1.5">AKSARA BOOKS</text>
                <!-- Blue Tiled Sloped Roof (signature LifeAt bookstore vibe) -->
                <path d="M0 44 L420 44 L420 74 L0 74 Z" fill="url(#bsRoof_${uid})"/>
                <g stroke="#60A5FA" stroke-width="1.2" opacity="0.45">
                    ${Array.from({ length: 21 }, (_, i) => `<line x1="${i * 20}" y1="44" x2="${i * 20 - 8}" y2="74"/>`).join('')}
                    <line x1="0" y1="54" x2="420" y2="54"/><line x1="0" y1="64" x2="420" y2="64"/>
                </g>
                <!-- Two silhouettes of black cats on the tiled roof -->
                <g fill="#0F172A">
                    <ellipse cx="122" cy="64" rx="10" ry="5"/><circle cx="132" cy="60" r="4"/>
                    <polygon points="129,57 131,52 133,57"/><polygon points="133,57 135,52 136,57"/>
                    <path d="M112 64 Q104 58 108 52" fill="none" stroke="#0F172A" stroke-width="2.2" stroke-linecap="round"/>

                    <ellipse cx="292" cy="64" rx="11" ry="5"/><circle cx="282" cy="60" r="4"/>
                    <polygon points="279,57 281,52 283,57"/><polygon points="283,57 285,52 286,57"/>
                    <path d="M303 64 Q312 60 310 53" fill="none" stroke="#0F172A" stroke-width="2.2" stroke-linecap="round"/>
                </g>
                <!-- Glowing Rose-Peach Bookstore Glass Windows -->
                <rect x="24" y="74" width="372" height="106" fill="url(#bsWarm_${uid})"/>
                <!-- Warm Bookshelves inside -->
                <g fill="#6D4C7D" opacity="0.45">
                    <rect x="38" y="84" width="90" height="72" rx="2"/>
                    <rect x="164" y="84" width="92" height="72" rx="2"/>
                    <rect x="292" y="84" width="88" height="72" rx="2"/>
                </g>
                <g fill="#FFF1F2" opacity="0.55">
                    <rect x="44" y="94" width="78" height="4"/><rect x="44" y="112" width="78" height="4"/><rect x="44" y="130" width="78" height="4"/>
                    <rect x="170" y="94" width="80" height="4"/><rect x="170" y="112" width="80" height="4"/><rect x="170" y="130" width="80" height="4"/>
                    <rect x="298" y="94" width="76" height="4"/><rect x="298" y="112" width="76" height="4"/>
                </g>
                <!-- Storefront Glass Door Frames (Indigo) -->
                <g fill="none" stroke="#1E3A8A" stroke-width="4">
                    <rect x="24" y="74" width="124" height="106"/>
                    <rect x="148" y="74" width="62" height="106"/>
                    <rect x="210" y="74" width="62" height="106"/>
                    <rect x="272" y="74" width="124" height="106"/>
                </g>
                <!-- Outdoor Bookstall Left -->
                <rect x="52" y="132" width="66" height="48" rx="3" fill="#253978" stroke="#0F172A" stroke-width="2"/>
                <g fill="#FDE68A" opacity="0.85">
                    <rect x="58" y="138" width="10" height="14" rx="1"/><rect x="70" y="140" width="12" height="12" rx="1"/>
                    <rect x="84" y="137" width="10" height="15" rx="1"/><rect x="96" y="140" width="14" height="12" rx="1"/>
                </g>
                <g fill="#FCA5A5" opacity="0.85">
                    <rect x="58" y="158" width="16" height="12" rx="1"/><rect x="78" y="158" width="14" height="12" rx="1"/>
                    <rect x="96" y="158" width="14" height="12" rx="1"/>
                </g>
                <!-- Reader sitting outside with book (Right) -->
                <rect x="298" y="146" width="28" height="34" rx="10" fill="#E07A8B" stroke="#1E293B" stroke-width="2"/>
                <circle cx="312" cy="134" r="9" fill="#FFF1F2" stroke="#1E293B" stroke-width="2"/>
                <path d="M303 132 Q312 122 321 132" fill="#FDA4AF" stroke="#1E293B" stroke-width="1.5"/>
                <rect x="303" y="146" width="18" height="11" rx="2" fill="#E0F2FE" stroke="#1E3A8A" stroke-width="1.5"/>
                <!-- Warm Sidewalk & Glow Reflection -->
                <rect x="0" y="180" width="420" height="30" fill="#1E2952"/>
                <rect x="148" y="182" width="124" height="18" fill="#FBC4AB" opacity="0.32" rx="4"/>
                <rect x="28" y="184" width="100" height="12" fill="#F4978E" opacity="0.24" rx="3"/>
                <!-- Cat walking on sidewalk -->
                <g fill="#0F172A">
                    <ellipse cx="204" cy="194" rx="10" ry="5"/><circle cx="214" cy="190" r="4"/>
                    <line x1="198" y1="198" x2="196" y2="205" stroke="#0F172A" stroke-width="2"/>
                    <line x1="209" y1="198" x2="211" y2="205" stroke="#0F172A" stroke-width="2"/>
                    <path d="M194 193 Q186 186 190 182" fill="none" stroke="#0F172A" stroke-width="2" stroke-linecap="round"/>
                </g>
                <!-- Tree branch silhouette top-right -->
                <path d="M370 0 Q355 34 395 62 Q410 42 420 50 L420 0 Z" fill="#0F172A" opacity="0.82"/>
            </svg>`;
        }

        // 2. PERPUS KLASIK (Dark Academia Mahogany & Emerald Desk Lamp)
        if (sc === 'library') {
            return `
            <svg class="space-art-svg" viewBox="0 0 420 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                    <linearGradient id="lbBg_${uid}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#14110F"/><stop offset="100%" stop-color="#271E18"/>
                    </linearGradient>
                    <radialGradient id="lbLamp_${uid}" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stop-color="#FDE68A" stop-opacity="0.55"/>
                        <stop offset="100%" stop-color="#FDE68A" stop-opacity="0"/>
                    </radialGradient>
                </defs>
                <rect width="420" height="210" fill="url(#lbBg_${uid})"/>
                <!-- Arched tall window center -->
                <path d="M150 155 L150 52 A60 44 0 0 1 270 52 L270 155 Z" fill="#182644" stroke="#4A3728" stroke-width="6"/>
                <line x1="210" y1="10" x2="210" y2="155" stroke="#4A3728" stroke-width="3"/>
                <line x1="150" y1="84" x2="270" y2="84" stroke="#4A3728" stroke-width="3"/>
                <circle cx="240" cy="48" r="10" fill="#FEF3C7" opacity="0.82"/>
                <!-- Bookshelves Left & Right -->
                <rect x="14" y="16" width="116" height="142" fill="#2C1D14" stroke="#4A3728" stroke-width="3"/>
                <rect x="290" y="16" width="116" height="142" fill="#2C1D14" stroke="#4A3728" stroke-width="3"/>
                ${[38, 66, 94, 122].map(y => `
                    <rect x="20" y="${y}" width="104" height="4" fill="#5C4033"/>
                    <rect x="296" y="${y}" width="104" height="4" fill="#5C4033"/>
                    <g opacity="0.75">
                        <rect x="26" y="${y - 16}" width="10" height="16" fill="#991B1B"/>
                        <rect x="38" y="${y - 14}" width="8" height="14" fill="#065F46"/>
                        <rect x="48" y="${y - 18}" width="11" height="18" fill="#B45309"/>
                        <rect x="64" y="${y - 15}" width="9" height="15" fill="#1E3A8A"/>
                        <rect x="304" y="${y - 16}" width="10" height="16" fill="#065F46"/>
                        <rect x="318" y="${y - 18}" width="12" height="18" fill="#7C2D12"/>
                        <rect x="334" y="${y - 14}" width="9" height="14" fill="#B45309"/>
                    </g>`).join('')}
                <!-- Mahogany Study Desk -->
                <rect x="0" y="156" width="420" height="54" fill="#3B2418"/>
                <rect x="0" y="156" width="420" height="4" fill="#6B4423"/>
                <!-- Classic Green Banker's Lamp -->
                <circle cx="96" cy="144" r="68" fill="url(#lbLamp_${uid})"/>
                <rect x="86" y="152" width="22" height="6" rx="2" fill="#D97706"/>
                <line x1="97" y1="152" x2="97" y2="128" stroke="#D97706" stroke-width="3"/>
                <path d="M80 128 Q97 114 114 128 Z" fill="#10B981" stroke="#065F46" stroke-width="2"/>
                <!-- Open Book on Desk -->
                <path d="M174 166 Q192 158 210 166 Q228 158 246 166 L246 178 Q228 171 210 178 Q192 171 174 178 Z" fill="#FEF3C7" stroke="#92400E" stroke-width="1.5"/>
            </svg>`;
        }

        // 3. KAFE KACA SORE (Sunset City Window & Hanging Lamps)
        if (sc === 'cafe') {
            return `
            <svg class="space-art-svg" viewBox="0 0 420 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                    <linearGradient id="cfSky_${uid}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#2E1042"/><stop offset="52%" stop-color="#9D3B5E"/><stop offset="100%" stop-color="#F59E0B"/>
                    </linearGradient>
                    <radialGradient id="cfSun_${uid}" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.9"/><stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
                    </radialGradient>
                </defs>
                <rect width="420" height="210" fill="url(#cfSky_${uid})"/>
                <circle cx="290" cy="112" r="46" fill="url(#cfSun_${uid})"/>
                <circle cx="290" cy="112" r="22" fill="#FEF3C7" opacity="0.88"/>
                <!-- Distant skyline -->
                <path d="M0 160 L0 116 L36 116 L36 130 L64 130 L64 96 L102 96 L102 134 L144 134 L144 106 L186 106 L186 138 L226 138 L226 112 L268 112 L268 140 L328 140 L328 104 L372 104 L372 126 L420 126 L420 160 Z" fill="#1F102B" opacity="0.8"/>
                <!-- Warm hanging cafe pendant lamps -->
                <line x1="92" y1="0" x2="92" y2="42" stroke="#1E1B2E" stroke-width="2"/>
                <path d="M78 48 Q92 34 106 48 Z" fill="#1E1B2E"/><circle cx="92" cy="50" r="5" fill="#FDE047"/>
                <line x1="330" y1="0" x2="330" y2="36" stroke="#1E1B2E" stroke-width="2"/>
                <path d="M316 42 Q330 28 344 42 Z" fill="#1E1B2E"/><circle cx="330" cy="44" r="5" fill="#FDE047"/>
                <!-- Window Mullions -->
                <line x1="140" y1="0" x2="140" y2="160" stroke="#1A1121" stroke-width="4"/>
                <line x1="280" y1="0" x2="280" y2="160" stroke="#1A1121" stroke-width="4"/>
                <!-- Wooden Counter & Coffee Cup -->
                <rect x="0" y="158" width="420" height="52" fill="#2A181D"/>
                <rect x="0" y="158" width="420" height="4" fill="#78350F"/>
                <rect x="308" y="142" width="22" height="18" rx="4" fill="#FFF7ED"/>
                <path d="M330 146 C338 146 338 156 330 156" fill="none" stroke="#FFF7ED" stroke-width="2.5"/>
                <path class="art-steam" d="M315 137 Q313 129 317 123 M323 137 Q325 129 321 123" fill="none" stroke="#FEF3C7" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>
            </svg>`;
        }

        // 4. BALKON BINTANG (Midnight Sky, Crescent Moon & Balcony)
        if (sc === 'stars') {
            return `
            <svg class="space-art-svg" viewBox="0 0 420 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                    <linearGradient id="stSky_${uid}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#050919"/><stop offset="60%" stop-color="#0F1C47"/><stop offset="100%" stop-color="#1E2E68"/>
                    </linearGradient>
                </defs>
                <rect width="420" height="210" fill="url(#stSky_${uid})"/>
                <g fill="#E0F2FE" opacity="0.85">
                    <circle cx="48" cy="30" r="1.4"/><circle cx="112" cy="22" r="1.1"/><circle cx="176" cy="40" r="1.6"/>
                    <circle cx="242" cy="24" r="1.2"/><circle cx="350" cy="32" r="1.5"/><circle cx="384" cy="60" r="1.1"/>
                    <circle cx="82" cy="70" r="1.2"/><circle cx="204" cy="66" r="1"/>
                </g>
                <!-- Glowing Moon -->
                <circle cx="316" cy="46" r="18" fill="#FEF3C7" opacity="0.92"/>
                <circle cx="323" cy="41" r="15" fill="#0D183D"/>
                <!-- Soft clouds -->
                <ellipse cx="105" cy="112" rx="74" ry="16" fill="#1E3A8A" opacity="0.45"/>
                <ellipse cx="320" cy="124" rx="88" ry="18" fill="#1E3A8A" opacity="0.4"/>
                <!-- Balcony Railing -->
                <rect x="0" y="150" width="420" height="5" fill="#0F172A"/>
                <rect x="0" y="196" width="420" height="14" fill="#0B1120"/>
                <g stroke="#1E293B" stroke-width="3">
                    ${Array.from({ length: 14 }, (_, i) => `<line x1="${18 + i * 30}" y1="154" x2="${18 + i * 30}" y2="196"/>`).join('')}
                </g>
            </svg>`;
        }

        // 5. KEDAI HUJAN (Rainy Night Lanterns)
        return `
        <svg class="space-art-svg" viewBox="0 0 420 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <defs>
                <linearGradient id="rnSky_${uid}" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#0B1536"/><stop offset="65%" stop-color="#193275"/><stop offset="100%" stop-color="#244391"/>
                </linearGradient>
                <radialGradient id="rnGlow_${uid}" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stop-color="#FDE047" stop-opacity="0.45"/><stop offset="100%" stop-color="#FDE047" stop-opacity="0"/>
                </radialGradient>
            </defs>
            <rect width="420" height="210" fill="url(#rnSky_${uid})"/>
            <circle cx="72" cy="34" r="14" fill="#DBEAFE" opacity="0.88"/>
            <rect x="92" y="64" width="236" height="112" rx="4" fill="#1B2A4A"/>
            <rect x="82" y="54" width="256" height="14" rx="2" fill="#1E3A5F"/>
            <ellipse cx="210" cy="88" rx="96" ry="26" fill="url(#rnGlow_${uid})"/>
            ${['A', 'K', 'S', 'A', 'R', 'A'].map((ch, i) => `
                <rect x="${126 + i * 28}" y="76" width="22" height="24" rx="4" fill="#FEF3C7" stroke="#B45309" stroke-width="1.8"/>
                <text x="${137 + i * 28}" y="92" text-anchor="middle" font-family="'Playfair Display',serif" font-size="12" font-weight="700" fill="#78350F">${ch}</text>`).join('')}
            <rect x="114" y="114" width="192" height="62" rx="3" fill="#452719"/>
            <rect x="122" y="122" width="176" height="48" fill="#F59E0B" opacity="0.22"/>
            <rect x="0" y="176" width="420" height="34" fill="#0B1533"/>
            <rect x="122" y="182" width="176" height="8" rx="4" fill="#FDE047" opacity="0.28"/>
            <g stroke="#93C5FD" stroke-width="1.3" opacity="0.45" class="art-rain">
                <line x1="42" y1="16" x2="34" y2="50"/><line x1="120" y1="8" x2="112" y2="42"/>
                <line x1="220" y1="18" x2="212" y2="52"/><line x1="330" y1="12" x2="322" y2="46"/>
                <line x1="382" y1="30" x2="374" y2="64"/>
            </g>
        </svg>`;
    }

    // ---------- RENDER FOKUS PAGE (LIFEAT FLOATING POMODORO STYLE) ----------
    function render() {
        const page = $('page-fokus');
        if (!page) return;

        const mini = $('lofi-mini');
        if (mini) mini.classList.add('hidden');

        const sc = SCENES.find(s => s.id === pref.scene) || SCENES[0];
        const total = timerPreset.mins * 60;
        const pct = total > 0 ? Math.round(((total - secondsLeft) / total) * 100) : 0;

        page.innerHTML = `
            <div class="fokus-wrap">
                <div class="fokus-head">
                    <div>
                        <span class="editorial-kicker">RUANG FOKUS · ${esc(sc.tag.toUpperCase())}</span>
                        <h2 class="section-title" style="margin:4px 0 0;">${esc(sc.name)}</h2>
                        <p class="section-subtitle" style="margin:4px 0 0;">Pilih suasana belajar favoritmu, pasang timer Pomodoro, dan selesaikan target sesi ini.</p>
                    </div>
                    <button id="btn-zen" class="btn btn-sm btn-outline" onclick="Lofi.toggleZen()">${zenMode ? 'Keluar layar penuh' : 'Mode fokus penuh'}</button>
                </div>

                <!-- LifeAt-inspired Full-Bleed Scene + Crisp Floating Pomodoro Card -->
                <div class="cafe-stage">
                    ${sceneArtSvg(false)}
                    <div class="cafe-overlay">
                        <div class="cafe-top-row">
                            <span class="cafe-pill">${esc(sc.name)}</span>
                            <span class="cafe-clock mono" id="fokus-clock">${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>

                        <div class="lifeat-timer-card">
                            <div class="ltc-top">
                                <span class="ltc-mode">${esc(timerPreset.label)} · ${pref.focusSessions} sesi</span>
                                <span class="ltc-xp">+30 XP</span>
                            </div>
                            <div class="ltc-main">
                                <div class="pomo-time mono" id="fokus-timer-val">${formatTimer(secondsLeft)}</div>
                                <div class="ltc-btns">
                                    <button class="btn btn-primary btn-sm" onclick="Lofi.toggleTimer()">${timerRunning ? 'Jeda' : 'Mulai'}</button>
                                    <button class="btn btn-secondary btn-sm" onclick="Lofi.resetTimer()" title="Reset timer">↺</button>
                                </div>
                            </div>
                            <div class="pomo-progress"><div id="pomo-progress-fill" style="width:${pct}%"></div></div>
                            <div class="pomo-presets">
                                ${PRESETS.map(p => `<button class="pomo-chip ${timerPreset.id === p.id ? 'active' : ''}" onclick="Lofi.setPreset('${p.id}')">${p.label}</button>`).join('')}
                            </div>
                        </div>

                        <div class="cafe-bottom-row">
                            <span class="cafe-stats">Total fokus: ${pref.focusMinutes} menit</span>
                        </div>
                    </div>
                </div>

                <!-- 5 Curated Study Spaces -->
                <div class="card lofi-panel">
                    <div class="lp-head"><h3>Pilih Ruang Belajar</h3><span class="lp-hint">5 suasana berbeda · aktif di seluruh web</span></div>
                    <div class="scene-grid">
                        ${SCENES.map(s => `
                            <button class="scene-card sc-${s.id} ${pref.scene === s.id ? 'active' : ''}" onclick="Lofi.applyScene('${s.id}')">
                                <span class="sc-swatch"></span>
                                <span class="sc-name">${s.name}</span>
                                <span class="sc-desc">${s.desc}</span>
                            </button>`).join('')}
                    </div>
                </div>

                <!-- Target Sesi Belajar -->
                <div class="card lofi-panel" style="margin-top:14px;">
                    <div class="lp-head"><h3>Target Sesi Ini</h3><span class="lp-hint">+10 XP tiap target selesai</span></div>
                    <form class="ft-form" onsubmit="event.preventDefault(); Lofi.addTask();">
                        <input id="fokus-task-input" class="input-field" maxlength="80" placeholder="Tambah target belajar... (misal: Kerjain 10 soal Fisika)">
                        <button type="submit" class="btn btn-primary btn-sm">Tambah</button>
                    </form>
                    <div id="fokus-task-list" class="ft-list"></div>
                </div>
            </div>`;

        renderTasksOnly();
    }

    // ---------- BERANDA LO-FI SPACE BANNER ----------
    function homeBannerHtml() {
        const sc = SCENES.find(s => s.id === pref.scene) || SCENES[0];
        const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        return `
            <div class="home-retro-banner">
                <div class="hrb-art" id="home-pixel-art" onclick="App.navigate('fokus')">
                    ${sceneArtSvg(true)}
                    <div class="hrb-art-top">
                        <span class="cafe-pill" id="home-retro-scene">${esc(sc.name)}</span>
                        <span class="cafe-clock mono" id="home-retro-clock">${nowStr}</span>
                    </div>
                </div>
                <div class="hrb-bar">
                    <div class="hrb-info">
                        <div class="hrb-title">Ruang Fokus · ${esc(sc.tag)}</div>
                        <div class="hrb-sub">${timerRunning ? 'Pomodoro berjalan (' + formatTimer(secondsLeft) + ')' : '5 suasana belajar lo-fi + timer Pomodoro tanpa distraksi'}</div>
                    </div>
                    <div class="hrb-actions">
                        <button class="btn btn-sm btn-outline" onclick="Lofi.cycleScene()">Ganti Ruang</button>
                        <button class="btn btn-sm btn-primary" onclick="App.navigate('fokus')">Buka Fokus →</button>
                    </div>
                </div>
            </div>`;
    }

    // ---------- INIT ----------
    function init() {
        loadPrefs();
        document.documentElement.setAttribute('data-scene', pref.scene);
        setupBackdrop();
        clearInterval(clockHandle);
        clockHandle = setInterval(updateLiveClock, 15000);
        syncUI();
    }

    document.addEventListener('DOMContentLoaded', init);

    return {
        init, render, applyScene, cycleScene,
        setPreset, toggleTimer, stopTimer, resetTimer,
        addTask, toggleTask, removeTask, toggleZen, syncUI, homeBannerHtml,
        getState: () => ({ ...pref, timerRunning, secondsLeft })
    };
})();
