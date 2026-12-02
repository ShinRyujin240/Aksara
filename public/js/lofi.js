/* ============================================================
   AKSARA — lofi.js
   Nuansa Retro Pixel Lo-Fi & Ruang Fokus (tanpa pemutar musik)
   - 4 suasana latar retro pixel (Malam Hujan, Senja Retro, Balkon Bintang, Polos)
   - Ilustrasi Pixel-Art Kedai Belajar Malam AKSARA (inline SVG crispEdges)
   - Ruang Fokus: Pomodoro Timer + Target Belajar + Mode Fokus Penuh
   ============================================================ */

const Lofi = (() => {

    const PREF_KEY = 'aksara_lofi_v2';
    const TASKS_KEY = 'aksara_focus_tasks_v1';

    const SCENES = [
        { id: 'rain', name: 'Malam Hujan', desc: 'Langit biru malam, lentera hangat & rintik pixel' },
        { id: 'cafe', name: 'Senja Retro', desc: 'Langit senja ungu-oranye & kunang-kunang hangat' },
        { id: 'stars', name: 'Balkon Bintang', desc: 'Langit malam berbintang & meteor pixel' },
        { id: 'clean', name: 'Fokus Polos', desc: 'Tampilan bersih tanpa animasi latar' }
    ];

    const PRESETS = [
        { id: 'p25', label: '25m Fokus', mins: 25, kind: 'focus' },
        { id: 'p50', label: '50m Deep', mins: 50, kind: 'focus' },
        { id: 'p5', label: '5m Rehat', mins: 5, kind: 'break' },
        { id: 'p15', label: '15m Santai', mins: 15, kind: 'break' }
    ];

    // ---------- state ----------
    let pref = {
        scene: 'rain',
        focusSessions: 0,
        focusMinutes: 0
    };
    let tasks = [];
    let zenMode = false;

    // Pomodoro timer
    let timerPreset = PRESETS[0];
    let secondsLeft = 25 * 60;
    let timerRunning = false;
    let timerHandle = null;
    let clockHandle = null;

    // Pixel canvas backdrop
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

    // ---------- PIXEL CANVAS BACKDROP ----------
    function applyScene(sceneId) {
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
            const count = w < 600 ? 42 : 76;
            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.random() * w,
                    y: Math.random() * h,
                    len: 10 + Math.random() * 14,
                    speed: 4.8 + Math.random() * 5,
                    alpha: 0.14 + Math.random() * 0.24
                });
            }
        } else if (pref.scene === 'cafe') {
            const count = w < 600 ? 22 : 36;
            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.random() * w,
                    y: Math.random() * h,
                    size: Math.random() > 0.5 ? 4 : 6,
                    vx: (Math.random() - 0.5) * 0.28,
                    vy: -0.2 - Math.random() * 0.35,
                    alpha: 0.16 + Math.random() * 0.34,
                    phase: Math.random() * Math.PI * 2,
                    warm: Math.random() > 0.3
                });
            }
        } else if (pref.scene === 'stars') {
            const count = w < 600 ? 50 : 95;
            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.floor(Math.random() * w),
                    y: Math.floor(Math.random() * h * 0.85),
                    size: Math.random() > 0.72 ? 3 : 2,
                    phase: Math.random() * Math.PI * 2,
                    speed: 0.02 + Math.random() * 0.03
                });
            }
        }
    }

    function drawBackdrop() {
        if (!bgCanvas || !bgCtx) return;
        const w = bgCanvas.width;
        const h = bgCanvas.height;
        bgCtx.clearRect(0, 0, w, h);

        if (document.hidden || pref.scene === 'clean') {
            bgRaf = requestAnimationFrame(drawBackdrop);
            return;
        }

        const isLight = document.documentElement.getAttribute('data-theme') === 'light';

        if (pref.scene === 'rain') {
            // Crisp pixel-stepped rain drops
            for (const p of particles) {
                bgCtx.fillStyle = isLight
                    ? `rgba(37, 99, 235, ${p.alpha * 0.45})`
                    : `rgba(147, 197, 253, ${p.alpha})`;
                bgCtx.fillRect(Math.floor(p.x), Math.floor(p.y), 2, Math.floor(p.len));
                p.y += p.speed;
                if (p.y > h) { p.y = -p.len; p.x = Math.random() * w; }
            }
        } else if (pref.scene === 'cafe') {
            // Retro square pixel fireflies / warm lantern dust
            for (const p of particles) {
                p.phase += 0.025;
                const a = p.alpha * (0.6 + 0.4 * Math.sin(p.phase));
                bgCtx.fillStyle = p.warm
                    ? `rgba(253, 224, 71, ${isLight ? a * 0.5 : a})`
                    : `rgba(251, 113, 133, ${isLight ? a * 0.4 : a * 0.85})`;
                bgCtx.fillRect(Math.floor(p.x), Math.floor(p.y), p.size, p.size);
                p.x += p.vx;
                p.y += p.vy;
                if (p.y < -12) { p.y = h + 12; p.x = Math.random() * w; }
            }
        } else if (pref.scene === 'stars') {
            for (const p of particles) {
                p.phase += p.speed;
                const a = 0.25 + 0.7 * (0.5 + 0.5 * Math.sin(p.phase));
                bgCtx.fillStyle = isLight
                    ? `rgba(59, 130, 246, ${a * 0.38})`
                    : `rgba(224, 242, 254, ${a})`;
                bgCtx.fillRect(p.x, p.y, p.size, p.size);
            }
            if (!shootingStar && Math.random() < 0.005 && !isLight) {
                shootingStar = { x: Math.random() * w * 0.8 + w * 0.1, y: Math.random() * h * 0.35, vx: 8, vy: 4, life: 1 };
            }
            if (shootingStar) {
                for (let k = 0; k < 6; k++) {
                    bgCtx.fillStyle = `rgba(125, 211, 252, ${shootingStar.life * (1 - k * 0.15)})`;
                    bgCtx.fillRect(
                        Math.floor(shootingStar.x - shootingStar.vx * k),
                        Math.floor(shootingStar.y - shootingStar.vy * k),
                        3, 3
                    );
                }
                shootingStar.x += shootingStar.vx;
                shootingStar.y += shootingStar.vy;
                shootingStar.life -= 0.035;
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

        // Progress bar inside Pomodoro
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

    // ---------- TARGET SESI (MINI TO-DO) ----------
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

    // ---------- PERSISTENT TIMER DOCK & TOPBAR SYNC ----------
    function syncUI() {
        const topBtn = $('btn-lofi');
        if (topBtn) topBtn.classList.toggle('playing', timerRunning);
        updateTimerText();

        // Floating dock ONLY when Pomodoro timer is running outside Fokus page
        const mini = $('lofi-mini');
        if (mini) {
            const onFokusPage = $('page-fokus')?.classList.contains('active');
            const showMini = timerRunning && !onFokusPage;
            mini.classList.toggle('hidden', !showMini);
            if (showMini) {
                mini.innerHTML = `
                    <button class="lm-play" onclick="Lofi.toggleTimer()" title="Jeda timer">❚❚</button>
                    <button class="lm-info" onclick="App.navigate('fokus')">
                        <span class="lm-title"><span class="pixel-font" id="mini-timer">${formatTimer(secondsLeft)}</span> · ${esc(timerPreset.label)}</span>
                        <span class="lm-sub">Ruang Fokus sedang berjalan · ketuk untuk buka</span>
                    </button>
                    <button class="lm-step" onclick="Lofi.stopTimer()" title="Hentikan">✕</button>`;
            }
        }

        const homeScene = $('home-retro-scene');
        if (homeScene) {
            const sc = SCENES.find(s => s.id === pref.scene) || SCENES[0];
            homeScene.textContent = sc.name;
        }

        // Re-render Beranda pixel banner SVG if visible so sky palette updates live
        const homeArt = $('home-pixel-art');
        if (homeArt) homeArt.innerHTML = pixelShopSvg(true);

        if ($('page-fokus')?.classList.contains('active')) {
            render();
        }
    }

    // ---------- RETRO PIXEL-ART AKSARA STUDY NOOK (INLINE SVG) ----------
    // Terinspirasi nuansa kedai malam pixel-art retro, versi original AKSARA
    function pixelShopSvg(compact) {
        const sc = pref.scene;
        const sky1 = sc === 'cafe' ? '#2A1437' : sc === 'stars' ? '#070E26' : '#112257';
        const sky2 = sc === 'cafe' ? '#6D2849' : sc === 'stars' ? '#13255B' : '#1E3A8A';
        const sky3 = sc === 'cafe' ? '#D97706' : sc === 'stars' ? '#1D3B7A' : '#284B9E';
        const moonColor = sc === 'cafe' ? '#FDE68A' : '#CFE4FF';

        const rainEl = sc === 'rain' ? `
            <g fill="#93C5FD" opacity="0.45" class="px-rain">
                <rect x="28" y="18" width="2" height="10"/><rect x="74" y="8" width="2" height="12"/>
                <rect x="130" y="22" width="2" height="10"/><rect x="194" y="10" width="2" height="12"/>
                <rect x="256" y="20" width="2" height="10"/><rect x="314" y="14" width="2" height="12"/>
                <rect x="368" y="26" width="2" height="10"/><rect x="52" y="64" width="2" height="10"/>
                <rect x="288" y="68" width="2" height="10"/><rect x="346" y="72" width="2" height="10"/>
            </g>` : '';

        return `
        <svg class="pixel-scene-svg ${compact ? 'compact' : ''}" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true">
            <defs>
                <linearGradient id="pxSky_${compact ? 'c' : 'f'}" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="${sky1}"/>
                    <stop offset="62%" stop-color="${sky2}"/>
                    <stop offset="100%" stop-color="${sky3}"/>
                </linearGradient>
                <linearGradient id="pxLampCone" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.34"/>
                    <stop offset="100%" stop-color="#E0F2FE" stop-opacity="0"/>
                </linearGradient>
                <radialGradient id="pxLanternGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stop-color="#FDE047" stop-opacity="0.45"/>
                    <stop offset="100%" stop-color="#FDE047" stop-opacity="0"/>
                </radialGradient>
            </defs>

            <!-- Night Sky -->
            <rect width="400" height="168" fill="url(#pxSky_${compact ? 'c' : 'f'})"/>

            <!-- Pixel Clouds -->
            <g fill="#2C4BA0" opacity="0.45">
                <rect x="12" y="34" width="44" height="8"/><rect x="20" y="28" width="26" height="6"/>
                <rect x="260" y="28" width="54" height="8"/><rect x="272" y="22" width="30" height="6"/>
                <rect x="338" y="44" width="48" height="8"/><rect x="348" y="38" width="24" height="6"/>
            </g>

            <!-- Pixel Stars -->
            <g fill="#E0F2FE" class="px-stars">
                <rect x="24" y="16" width="2" height="2"/><rect x="92" y="24" width="2" height="2"/>
                <rect x="142" y="12" width="2" height="2"/><rect x="180" y="28" width="2" height="2"/>
                <rect x="228" y="16" width="2" height="2"/><rect x="308" y="12" width="2" height="2"/>
                <rect x="364" y="22" width="2" height="2"/><rect x="116" y="42" width="2" height="2"/>
                <rect x="276" y="42" width="2" height="2"/>
            </g>

            <!-- Pixel Moon -->
            <g fill="${moonColor}">
                <rect x="64" y="16" width="14" height="22"/><rect x="60" y="20" width="22" height="14"/>
                <rect x="62" y="18" width="18" height="18"/>
            </g>
            <g fill="#93C5FD" opacity="0.45">
                <rect x="66" y="22" width="4" height="4"/><rect x="74" y="28" width="4" height="4"/>
            </g>

            <!-- Power Lines -->
            <rect x="0" y="54" width="400" height="1" fill="#0F172A" opacity="0.65"/>
            <rect x="0" y="60" width="400" height="1" fill="#0F172A" opacity="0.45"/>

            <!-- Left Utility Pole + Streetlamp + Neon Sign -->
            <rect x="44" y="34" width="6" height="134" fill="#334155"/>
            <rect x="46" y="34" width="2" height="134" fill="#475569"/>
            <rect x="28" y="52" width="22" height="4" fill="#1E293B"/>
            <polygon points="32,62 12,166 56,166 40,62" fill="url(#pxLampCone)"/>
            <rect x="30" y="56" width="12" height="6" fill="#E0F2FE"/>
            <rect x="32" y="58" width="8" height="4" fill="#FFFFFF"/>
            <!-- Vertical Cyan Neon Sign -->
            <rect x="28" y="76" width="14" height="38" fill="#0C4A6E" stroke="#38BDF8" stroke-width="2"/>
            <rect x="32" y="81" width="6" height="3" fill="#7DD3FC"/>
            <rect x="32" y="88" width="6" height="3" fill="#7DD3FC"/>
            <rect x="32" y="95" width="6" height="3" fill="#7DD3FC"/>
            <rect x="32" y="102" width="6" height="3" fill="#7DD3FC"/>

            <!-- Right Utility Pole + Streetlamp -->
            <rect x="350" y="34" width="6" height="134" fill="#334155"/>
            <rect x="352" y="34" width="2" height="134" fill="#475569"/>
            <rect x="348" y="52" width="22" height="4" fill="#1E293B"/>
            <polygon points="356,62 336,166 382,166 364,62" fill="url(#pxLampCone)"/>
            <rect x="354" y="56" width="12" height="6" fill="#E0F2FE"/>
            <rect x="356" y="58" width="8" height="4" fill="#FFFFFF"/>

            <!-- Bush / Greenery Left & Right -->
            <g fill="#0F3D3E">
                <rect x="54" y="114" width="30" height="54"/><rect x="60" y="98" width="24" height="20"/>
                <rect x="312" y="124" width="32" height="44"/><rect x="318" y="112" width="22" height="16"/>
            </g>
            <g fill="#155E63">
                <rect x="58" y="106" width="16" height="12"/><rect x="68" y="122" width="14" height="16"/>
                <rect x="318" y="120" width="14" height="12"/>
            </g>

            <!-- Cozy Pixel Study House / Kedai Belajar AKSARA -->
            <!-- Main Wall -->
            <rect x="92" y="64" width="212" height="104" fill="#1E293B"/>
            <rect x="92" y="64" width="184" height="104" fill="#24324A"/>
            <!-- Upper Tiled Roof -->
            <rect x="84" y="56" width="228" height="14" fill="#1E3A5F"/>
            <rect x="90" y="50" width="216" height="8" fill="#294D7A"/>
            <rect x="82" y="68" width="232" height="4" fill="#0F172A"/>

            <!-- Pixel Black Cat on Roof -->
            <g fill="#090D16">
                <rect x="246" y="42" width="8" height="8"/>
                <rect x="246" y="40" width="2" height="2"/><rect x="252" y="40" width="2" height="2"/>
                <rect x="254" y="46" width="4" height="4"/>
                <rect x="258" y="42" width="2" height="6" class="px-cat-tail"/>
            </g>
            <rect x="248" y="44" width="1" height="1" fill="#FDE047"/>
            <rect x="251" y="44" width="1" height="1" fill="#FDE047"/>

            <!-- Glowing Warm Lantern Signboard: A K S A R A -->
            <ellipse cx="186" cy="86" rx="92" ry="26" fill="url(#pxLanternGlow)"/>
            <g>
                ${['A', 'K', 'S', 'A', 'R', 'A'].map((ch, i) => {
                    const x = 110 + i * 26;
                    return `
                        <rect x="${x}" y="74" width="22" height="24" fill="#FEF08A" stroke="#B45309" stroke-width="2"/>
                        <rect x="${x + 3}" y="77" width="16" height="18" fill="#FEF9C3"/>
                        <text x="${x + 11}" y="91" text-anchor="middle" font-family="'Silkscreen',monospace" font-size="12" font-weight="700" fill="#78350F">${ch}</text>`;
                }).join('')}
            </g>

            <!-- Lower Roof Eave -->
            <rect x="84" y="102" width="220" height="8" fill="#1E3A5F"/>
            <rect x="84" y="108" width="220" height="3" fill="#0F172A"/>

            <!-- Striped Retro Awning (Left Window) -->
            <g>
                ${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<rect x="${92 + i * 10}" y="111" width="10" height="12" fill="${i % 2 === 0 ? '#C83E4D' : '#E2E8F0'}"/>`).join('')}
                <rect x="92" y="121" width="80" height="3" fill="#0F172A" opacity="0.35"/>
            </g>

            <!-- Warm Study Window (Left) -->
            <rect x="96" y="124" width="72" height="32" fill="#2A1F1B" stroke="#0F172A" stroke-width="2"/>
            <!-- Bookshelf & Warm Lamp inside left window -->
            <rect x="102" y="130" width="18" height="22" fill="#451A03"/>
            <rect x="104" y="133" width="4" height="7" fill="#38BDF8"/>
            <rect x="109" y="133" width="4" height="7" fill="#F43F5E"/>
            <rect x="114" y="133" width="4" height="7" fill="#FBBF24"/>
            <rect x="104" y="143" width="14" height="6" fill="#A78BFA"/>
            <!-- Warm desk lamp inside -->
            <rect x="134" y="140" width="26" height="14" fill="#F59E0B" opacity="0.22"/>
            <rect x="142" y="144" width="14" height="10" fill="#FDE68A"/>
            <rect x="92" y="154" width="80" height="6" fill="#78350F"/>

            <!-- Open Cozy Doorway (Middle-Right: Student Studying!) -->
            <rect x="180" y="112" width="76" height="56" fill="#3B2417" stroke="#0F172A" stroke-width="2"/>
            <rect x="184" y="116" width="68" height="48" fill="#54331E"/>
            <!-- Warm interior light -->
            <rect x="190" y="120" width="56" height="38" fill="#F59E0B" opacity="0.22"/>
            <!-- Study Counter & Student Silhouette -->
            <rect x="186" y="146" width="64" height="6" fill="#92400E"/>
            <!-- Student back/shirt & head -->
            <rect x="202" y="134" width="14" height="12" fill="#E2E8F0"/>
            <rect x="204" y="126" width="10" height="8" fill="#0F172A"/>
            <rect x="206" y="148" width="8" height="14" fill="#B91C1C"/>
            <!-- Glowing Laptop on counter -->
            <rect x="220" y="138" width="14" height="8" fill="#38BDF8"/>
            <rect x="218" y="145" width="18" height="2" fill="#94A3B8"/>
            <!-- Noren Curtain Top -->
            <rect x="184" y="114" width="20" height="12" fill="#94A3B8" opacity="0.85"/>
            <rect x="208" y="114" width="20" height="12" fill="#94A3B8" opacity="0.85"/>
            <rect x="232" y="114" width="20" height="12" fill="#94A3B8" opacity="0.85"/>

            <!-- Retro Vending Machine / Book Kiosk (Far Right) -->
            <rect x="308" y="120" width="28" height="48" fill="#BE123C" stroke="#0F172A" stroke-width="2"/>
            <rect x="312" y="124" width="20" height="20" fill="#E0F2FE"/>
            <rect x="314" y="127" width="4" height="6" fill="#38BDF8"/>
            <rect x="320" y="127" width="4" height="6" fill="#FBBF24"/>
            <rect x="326" y="127" width="4" height="6" fill="#34D399"/>
            <rect x="312" y="150" width="20" height="8" fill="#1E293B"/>

            <!-- Mini Bench (Far Left) -->
            <rect x="14" y="152" width="30" height="4" fill="#78350F"/>
            <rect x="18" y="156" width="4" height="12" fill="#475569"/>
            <rect x="36" y="156" width="4" height="12" fill="#475569"/>

            <!-- Street Curb -->
            <rect x="0" y="166" width="400" height="6" fill="#1E293B"/>
            <rect x="0" y="166" width="400" height="2" fill="#334155"/>

            <!-- Wet Asphalt / Water Reflection Strip -->
            <rect x="0" y="172" width="400" height="28" fill="#0B1533"/>
            <g opacity="0.35">
                <rect x="114" y="176" width="144" height="5" fill="#FDE047"/>
                <rect x="130" y="185" width="110" height="3" fill="#F59E0B"/>
                <rect x="28" y="177" width="16" height="4" fill="#38BDF8"/>
                <rect x="312" y="178" width="22" height="5" fill="#FB7185"/>
                <rect x="190" y="181" width="54" height="4" fill="#FBBF24"/>
                <rect x="64" y="191" width="24" height="2" fill="#93C5FD"/>
            </g>

            ${rainEl}
        </svg>`;
    }

    // ---------- RENDER FOKUS PAGE ----------
    function render() {
        const page = $('page-fokus');
        if (!page) return;

        const mini = $('lofi-mini');
        if (mini) mini.classList.add('hidden');

        const total = timerPreset.mins * 60;
        const pct = total > 0 ? Math.round(((total - secondsLeft) / total) * 100) : 0;

        page.innerHTML = `
            <div class="fokus-wrap">
                <div class="fokus-head">
                    <div>
                        <span class="retro-tag">RUANG FOKUS · RETRO LO-FI</span>
                        <h2 class="section-title" style="margin:6px 0 0;">Kedai Belajar AKSARA</h2>
                        <p class="section-subtitle" style="margin:4px 0 0;">Atur suasana malam retro, nyalakan Pomodoro, dan selesaikan target belajarmu tanpa distraksi.</p>
                    </div>
                    <button id="btn-zen" class="btn btn-sm btn-outline" onclick="Lofi.toggleZen()">${zenMode ? 'Keluar layar penuh' : 'Mode fokus penuh'}</button>
                </div>

                <!-- Retro Pixel Study Cafe Stage + Pomodoro -->
                <div class="cafe-stage">
                    ${pixelShopSvg(false)}
                    <div class="cafe-overlay">
                        <div class="cafe-top-row">
                            <span class="cafe-pill pixel-font">${esc((SCENES.find(s => s.id === pref.scene) || SCENES[0]).name.toUpperCase())}</span>
                            <span class="cafe-clock pixel-font" id="fokus-clock">${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>

                        <div class="cafe-center">
                            <div class="pomo-presets">
                                ${PRESETS.map(p => `<button class="pomo-chip ${timerPreset.id === p.id ? 'active' : ''}" onclick="Lofi.setPreset('${p.id}')">${p.label}</button>`).join('')}
                            </div>
                            <div class="pomo-time pixel-font" id="fokus-timer-val">${formatTimer(secondsLeft)}</div>
                            <div class="pomo-progress"><div id="pomo-progress-fill" style="width:${pct}%"></div></div>
                            <div class="pomo-btns">
                                <button class="btn btn-primary" onclick="Lofi.toggleTimer()">${timerRunning ? '❚❚ Jeda Sesi' : '▶ Mulai Fokus'}</button>
                                <button class="btn btn-secondary" onclick="Lofi.resetTimer()">Reset</button>
                            </div>
                        </div>

                        <div class="cafe-bottom-row">
                            <span class="cafe-stats pixel-font">SESI: ${pref.focusSessions} · ${pref.focusMinutes}M</span>
                            <span class="cafe-stats">+30 XP tiap selesai</span>
                        </div>
                    </div>
                </div>

                <!-- Scene Switcher -->
                <div class="card lofi-panel">
                    <div class="lp-head"><h3>Pilih Suasana Retro</h3><span class="lp-hint">Berlaku di seluruh halaman AKSARA</span></div>
                    <div class="scene-grid">
                        ${SCENES.map(sc => `
                            <button class="scene-card sc-${sc.id} ${pref.scene === sc.id ? 'active' : ''}" onclick="Lofi.applyScene('${sc.id}')">
                                <span class="sc-swatch"></span>
                                <span class="sc-name">${sc.name}</span>
                                <span class="sc-desc">${sc.desc}</span>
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

    // ---------- BERANDA RETRO PIXEL BANNER ----------
    function homeBannerHtml() {
        const sc = SCENES.find(s => s.id === pref.scene) || SCENES[0];
        const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        return `
            <div class="home-retro-banner">
                <div class="hrb-art" id="home-pixel-art" onclick="App.navigate('fokus')">
                    ${pixelShopSvg(true)}
                    <div class="hrb-art-top">
                        <span class="cafe-pill pixel-font" id="home-retro-scene">${esc(sc.name)}</span>
                        <span class="cafe-clock pixel-font" id="home-retro-clock">${nowStr}</span>
                    </div>
                </div>
                <div class="hrb-bar">
                    <div class="hrb-info">
                        <div class="hrb-title">Kedai Belajar · Ruang Fokus</div>
                        <div class="hrb-sub">${timerRunning ? 'Pomodoro berjalan (' + formatTimer(secondsLeft) + ')' : 'Mode fokus Pomodoro + target belajar biar nggak mudah terdistraksi'}</div>
                    </div>
                    <div class="hrb-actions">
                        <button class="btn btn-sm btn-outline" onclick="Lofi.cycleScene()" title="Ganti suasana latar">Ganti Suasana</button>
                        <button class="btn btn-sm btn-primary" onclick="App.navigate('fokus')">Ruang Fokus →</button>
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
