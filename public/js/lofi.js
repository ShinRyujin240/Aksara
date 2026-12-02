/* ============================================================
   AKSARA — lofi.js
   Nuansa Lo-Fi Study Cafe (terinspirasi lofi.cafe):
   - Engine musik Lo-Fi & ambient mixer 100% Web Audio API (tanpa link mati/iklan)
   - 4 suasana animasi latar (Hujan Malam, Kafe Senja, Balkon Bintang, Polos)
   - Ruang Fokus: Pomodoro Timer + Target Belajar + Audio Visualizer + Mode Zen
   ============================================================ */

const Lofi = (() => {

    const PREF_KEY = 'aksara_lofi_v1';
    const TASKS_KEY = 'aksara_focus_tasks_v1';

    const STATIONS = [
        {
            id: 'midnight',
            code: 'CH 01',
            name: 'Hujan Tengah Malam',
            mood: 'Chillhop · 74 BPM',
            bpm: 74,
            // Fmaj7 -> Em7 -> Dm7 -> Cmaj7 (warm Rhodes voicings in Hz)
            chords: [
                [174.61, 220.00, 261.63, 329.63],
                [164.81, 196.00, 246.94, 293.66],
                [146.83, 174.61, 220.00, 261.63],
                [130.81, 164.81, 196.00, 246.94]
            ],
            bass: [87.31, 82.41, 73.42, 65.41],
            melody: [523.25, 493.88, 440.00, 392.00, 329.63, 349.23, 392.00, 440.00]
        },
        {
            id: 'cafe',
            code: 'CH 02',
            name: 'Kafe Senja',
            mood: 'Jazzy Lo-Fi · 78 BPM',
            bpm: 78,
            // Ebmaj7 -> Cm7 -> Fm7 -> Bb9
            chords: [
                [155.56, 196.00, 233.08, 293.66],
                [130.81, 155.56, 196.00, 233.08],
                [174.61, 207.65, 261.63, 311.13],
                [116.54, 174.61, 207.65, 261.63]
            ],
            bass: [77.78, 65.41, 87.31, 58.27],
            melody: [466.16, 415.30, 392.00, 349.23, 311.13, 349.23, 392.00, 523.25]
        },
        {
            id: 'library',
            code: 'CH 03',
            name: 'Perpus Larut',
            mood: 'Ambient Piano · 70 BPM',
            bpm: 70,
            // Dmaj7 -> Bm7 -> Gmaj7 -> A7sus4
            chords: [
                [146.83, 185.00, 220.00, 277.18],
                [123.47, 146.83, 185.00, 220.00],
                [196.00, 246.94, 293.66, 369.99],
                [110.00, 164.81, 196.00, 246.94]
            ],
            bass: [73.42, 61.74, 98.00, 55.00],
            melody: [440.00, 493.88, 554.37, 587.33, 493.88, 440.00, 369.99, 329.63]
        }
    ];

    const SCENES = [
        { id: 'rain', name: 'Hujan Malam', desc: 'Rintik hujan & lampu meja hangat' },
        { id: 'cafe', name: 'Kafe Senja', desc: 'Cahaya bokeh keemasan sore hari' },
        { id: 'stars', name: 'Balkon Bintang', desc: 'Langit malam tenang & bintang jatuh' },
        { id: 'clean', name: 'Fokus Polos', desc: 'Latar bersih tanpa animasi' }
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
        stationIdx: 0,
        musicVol: 0.65,
        rainVol: 0.35,
        vinylVol: 0.25,
        cafeVol: 0.0,
        focusSessions: 0,
        focusMinutes: 0
    };
    let tasks = [];
    let playing = false;
    let zenMode = false;

    // Timer Pomodoro
    let timerPreset = PRESETS[0];
    let secondsLeft = 25 * 60;
    let timerRunning = false;
    let timerHandle = null;
    let clockHandle = null;

    // Web Audio nodes
    let ctx = null;
    let masterGain = null;
    let musicGain = null;
    let rainGain = null;
    let vinylGain = null;
    let cafeGain = null;
    let analyser = null;
    let beatTimer = null;
    let stepIdx = 0;
    let ambientStarted = false;

    // Canvas backdrop
    let bgCanvas = null;
    let bgCtx = null;
    let bgRaf = null;
    let particles = [];
    let shootingStar = null;

    // Visualizer RAF
    let vizRaf = null;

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

    // ---------- WEB AUDIO LO-FI ENGINE ----------
    function ensureAudio() {
        if (ctx) {
            if (ctx.state === 'suspended') ctx.resume();
            return true;
        }
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;

        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0.85;

        // Warm master low-pass filter (lo-fi warmth)
        const masterLP = ctx.createBiquadFilter();
        masterLP.type = 'lowpass';
        masterLP.frequency.value = 3400;
        masterLP.Q.value = 0.6;

        analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.82;

        musicGain = ctx.createGain();
        musicGain.gain.value = pref.musicVol;

        rainGain = ctx.createGain();
        rainGain.gain.value = pref.rainVol * 0.45;

        vinylGain = ctx.createGain();
        vinylGain.gain.value = pref.vinylVol * 0.22;

        cafeGain = ctx.createGain();
        cafeGain.gain.value = pref.cafeVol * 0.35;

        musicGain.connect(masterLP);
        rainGain.connect(masterGain);
        vinylGain.connect(masterGain);
        cafeGain.connect(masterGain);
        masterLP.connect(masterGain);
        masterGain.connect(analyser);
        analyser.connect(ctx.destination);

        startAmbientNodes();
        return true;
    }

    function createNoiseBuffer(seconds, mode) {
        const len = Math.floor(ctx.sampleRate * seconds);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const out = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) {
            const white = Math.random() * 2 - 1;
            if (mode === 'pink') {
                b0 = 0.99886 * b0 + white * 0.0555179;
                b1 = 0.99332 * b1 + white * 0.0750759;
                b2 = 0.96900 * b2 + white * 0.1538520;
                b3 = 0.86650 * b3 + white * 0.3104856;
                b4 = 0.55000 * b4 + white * 0.5329522;
                b5 = -0.7616 * b5 - white * 0.0168980;
                out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
                b6 = white * 0.115926;
            } else if (mode === 'vinyl') {
                const crackle = Math.random() < 0.0012 ? (Math.random() * 1.4 - 0.7) : 0;
                const dust = Math.random() < 0.008 ? (Math.random() * 0.14 - 0.07) : 0;
                out[i] = white * 0.015 + crackle + dust;
            } else {
                // brown / warm room murmur
                b0 = (b0 + 0.02 * white) / 1.02;
                out[i] = b0 * 2.2;
            }
        }
        return buf;
    }

    function startAmbientNodes() {
        if (ambientStarted || !ctx) return;
        ambientStarted = true;

        // 1. Rain (pink noise -> bandpass + gentle LFO)
        const rainSrc = ctx.createBufferSource();
        rainSrc.buffer = createNoiseBuffer(4, 'pink');
        rainSrc.loop = true;
        const rainFilter = ctx.createBiquadFilter();
        rainFilter.type = 'bandpass';
        rainFilter.frequency.value = 1150;
        rainFilter.Q.value = 0.45;
        rainSrc.connect(rainFilter);
        rainFilter.connect(rainGain);
        rainSrc.start();

        // 2. Vinyl Crackle
        const vinylSrc = ctx.createBufferSource();
        vinylSrc.buffer = createNoiseBuffer(5, 'vinyl');
        vinylSrc.loop = true;
        const vinylHP = ctx.createBiquadFilter();
        vinylHP.type = 'highpass';
        vinylHP.frequency.value = 1400;
        vinylSrc.connect(vinylHP);
        vinylHP.connect(vinylGain);
        vinylSrc.start();

        // 3. Cozy Cafe Ambience (warm low-mid murmur)
        const cafeSrc = ctx.createBufferSource();
        cafeSrc.buffer = createNoiseBuffer(5, 'brown');
        cafeSrc.loop = true;
        const cafeBP = ctx.createBiquadFilter();
        cafeBP.type = 'bandpass';
        cafeBP.frequency.value = 420;
        cafeBP.Q.value = 0.8;
        cafeSrc.connect(cafeBP);
        cafeBP.connect(cafeGain);
        cafeSrc.start();
    }

    function playChord(freqs, startTime, dur) {
        freqs.forEach((f, idx) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = idx === 0 ? 'sine' : 'triangle';
            // slight lo-fi tape detune
            osc.frequency.setValueAtTime(f * (1 + (Math.random() - 0.5) * 0.004), startTime);

            const peak = idx === 0 ? 0.11 : 0.055;
            g.gain.setValueAtTime(0.0001, startTime);
            g.gain.linearRampToValueAtTime(peak, startTime + 0.07 + idx * 0.02);
            g.gain.exponentialRampToValueAtTime(peak * 0.45, startTime + dur * 0.65);
            g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

            osc.connect(g);
            g.connect(musicGain);
            osc.start(startTime);
            osc.stop(startTime + dur + 0.05);
        });
    }

    function playBass(freq, startTime, dur) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        g.gain.setValueAtTime(0.0001, startTime);
        g.gain.linearRampToValueAtTime(0.18, startTime + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
        osc.connect(g);
        g.connect(musicGain);
        osc.start(startTime);
        osc.stop(startTime + dur + 0.04);
    }

    function playMelodyNote(freq, startTime, dur) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        g.gain.setValueAtTime(0.0001, startTime);
        g.gain.linearRampToValueAtTime(0.05, startTime + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
        osc.connect(g);
        g.connect(musicGain);
        osc.start(startTime);
        osc.stop(startTime + dur + 0.04);
    }

    function playKick(t) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(115, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
        g.gain.setValueAtTime(0.28, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(g);
        g.connect(musicGain);
        osc.start(t);
        osc.stop(t + 0.24);
    }

    function playSnare(t) {
        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(0.14, 'pink');
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 1400;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
        src.connect(hp);
        hp.connect(g);
        g.connect(musicGain);
        src.start(t);
        src.stop(t + 0.14);
    }

    function playHat(t, accent) {
        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(0.05, 'vinyl');
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 5200;
        const g = ctx.createGain();
        g.gain.setValueAtTime(accent ? 0.08 : 0.04, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        src.connect(hp);
        hp.connect(g);
        g.connect(musicGain);
        src.start(t);
        src.stop(t + 0.05);
    }

    function playChime() {
        if (!ensureAudio()) return;
        const now = ctx.currentTime;
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, now + i * 0.14);
            g.gain.setValueAtTime(0.0001, now + i * 0.14);
            g.gain.linearRampToValueAtTime(0.16, now + i * 0.14 + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.8);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(now + i * 0.14);
            osc.stop(now + i * 0.14 + 0.85);
        });
    }

    function scheduleTick() {
        if (!playing || !ctx) return;
        const st = STATIONS[pref.stationIdx] || STATIONS[0];
        const eighthSec = 60 / st.bpm / 2;
        const now = ctx.currentTime + 0.03;
        const barStep = stepIdx % 8; // 8 eighth-notes per bar
        const chordIdx = Math.floor(stepIdx / 8) % st.chords.length;

        // Warm chord & bass on beat 1 of each bar
        if (barStep === 0) {
            playChord(st.chords[chordIdx], now, eighthSec * 7.6);
            playBass(st.bass[chordIdx], now, eighthSec * 3.8);
        }
        // Secondary bass pulse
        if (barStep === 5) {
            playBass(st.bass[chordIdx] * 1.5, now, eighthSec * 2.5);
        }
        // Lo-fi boom-bap drum pattern (subtle swung feel)
        const swing = barStep % 2 === 1 ? eighthSec * 0.12 : 0;
        if (barStep === 0 || barStep === 3 || (barStep === 5 && Math.random() < 0.45)) {
            playKick(now + swing);
        }
        if (barStep === 2 || barStep === 6) {
            playSnare(now);
        }
        if (st.id !== 'library' || barStep % 2 === 0) {
            playHat(now + swing, barStep % 2 === 0);
        }
        // Occasional gentle top melody note
        if ((barStep === 1 || barStep === 4 || barStep === 6) && Math.random() < 0.42) {
            const note = st.melody[(chordIdx * 2 + barStep) % st.melody.length];
            playMelodyNote(note, now + swing, eighthSec * 2.4);
        }

        stepIdx++;
        beatTimer = setTimeout(scheduleTick, eighthSec * 1000);
    }

    function startAudio() {
        if (!ensureAudio()) {
            if (typeof App !== 'undefined') App.showToast('Browser tidak mendukung Web Audio');
            return;
        }
        playing = true;
        masterGain.gain.cancelScheduledValues(ctx.currentTime);
        masterGain.gain.setTargetAtTime(0.85, ctx.currentTime, 0.12);
        clearTimeout(beatTimer);
        scheduleTick();
        syncUI();
        startVisualizer();
    }

    function stopAudio() {
        playing = false;
        clearTimeout(beatTimer);
        if (ctx && masterGain) {
            masterGain.gain.cancelScheduledValues(ctx.currentTime);
            masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
        }
        syncUI();
    }

    function togglePlay() {
        if (playing) stopAudio();
        else startAudio();
    }

    function switchStation(delta) {
        pref.stationIdx = (pref.stationIdx + delta + STATIONS.length) % STATIONS.length;
        stepIdx = 0;
        savePrefs();
        if (playing) {
            clearTimeout(beatTimer);
            scheduleTick();
        }
        syncUI();
        if (typeof App !== 'undefined') App.showToast(`${STATIONS[pref.stationIdx].code} · ${STATIONS[pref.stationIdx].name}`);
    }

    function selectStation(idx) {
        pref.stationIdx = idx;
        stepIdx = 0;
        savePrefs();
        if (!playing) startAudio();
        else {
            clearTimeout(beatTimer);
            scheduleTick();
            syncUI();
        }
    }

    function setVolume(kind, val) {
        const v = Math.max(0, Math.min(1, parseFloat(val)));
        pref[kind + 'Vol'] = v;
        savePrefs();
        if (ctx) {
            const now = ctx.currentTime;
            if (kind === 'music' && musicGain) musicGain.gain.setTargetAtTime(v, now, 0.05);
            if (kind === 'rain' && rainGain) rainGain.gain.setTargetAtTime(v * 0.45, now, 0.05);
            if (kind === 'vinyl' && vinylGain) vinylGain.gain.setTargetAtTime(v * 0.22, now, 0.05);
            if (kind === 'cafe' && cafeGain) cafeGain.gain.setTargetAtTime(v * 0.35, now, 0.05);
        }
        const lbl = $('vol-' + kind + '-val');
        if (lbl) lbl.textContent = Math.round(v * 100) + '%';
    }

    // ---------- ATMOSPHERIC BACKDROP CANVAS ----------
    function applyScene(sceneId) {
        pref.scene = sceneId;
        savePrefs();
        document.documentElement.setAttribute('data-scene', sceneId);
        initParticles();
        syncUI();
    }

    function initParticles() {
        const w = window.innerWidth || 1000;
        const h = window.innerHeight || 800;
        particles = [];
        shootingStar = null;

        if (pref.scene === 'rain') {
            const count = w < 600 ? 48 : 85;
            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.random() * w,
                    y: Math.random() * h,
                    len: 10 + Math.random() * 18,
                    speed: 5.5 + Math.random() * 6,
                    alpha: 0.12 + Math.random() * 0.22
                });
            }
        } else if (pref.scene === 'cafe') {
            const count = w < 600 ? 22 : 38;
            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.random() * w,
                    y: Math.random() * h,
                    r: 2 + Math.random() * 5.5,
                    vx: (Math.random() - 0.5) * 0.25,
                    vy: -0.18 - Math.random() * 0.35,
                    alpha: 0.12 + Math.random() * 0.3,
                    phase: Math.random() * Math.PI * 2,
                    warm: Math.random() > 0.35
                });
            }
        } else if (pref.scene === 'stars') {
            const count = w < 600 ? 55 : 105;
            for (let i = 0; i < count; i++) {
                particles.push({
                    x: Math.random() * w,
                    y: Math.random() * h * 0.85,
                    r: 0.7 + Math.random() * 1.6,
                    phase: Math.random() * Math.PI * 2,
                    speed: 0.015 + Math.random() * 0.025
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
            bgCtx.lineCap = 'round';
            bgCtx.lineWidth = 1.2;
            for (const p of particles) {
                bgCtx.strokeStyle = isLight
                    ? `rgba(79, 70, 229, ${p.alpha * 0.45})`
                    : `rgba(186, 212, 255, ${p.alpha})`;
                bgCtx.beginPath();
                bgCtx.moveTo(p.x, p.y);
                bgCtx.lineTo(p.x - p.len * 0.22, p.y + p.len);
                bgCtx.stroke();
                p.y += p.speed;
                p.x -= p.speed * 0.22;
                if (p.y > h) { p.y = -p.len; p.x = Math.random() * (w + 100); }
                if (p.x < -20) p.x = w + 10;
            }
        } else if (pref.scene === 'cafe') {
            for (const p of particles) {
                p.phase += 0.02;
                const a = p.alpha * (0.65 + 0.35 * Math.sin(p.phase));
                bgCtx.fillStyle = p.warm
                    ? `rgba(251, 191, 36, ${isLight ? a * 0.45 : a})`
                    : `rgba(244, 114, 182, ${isLight ? a * 0.35 : a * 0.8})`;
                bgCtx.beginPath();
                bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                bgCtx.fill();
                p.x += p.vx;
                p.y += p.vy;
                if (p.y < -15) { p.y = h + 15; p.x = Math.random() * w; }
            }
        } else if (pref.scene === 'stars') {
            for (const p of particles) {
                p.phase += p.speed;
                const a = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(p.phase));
                bgCtx.fillStyle = isLight
                    ? `rgba(99, 102, 241, ${a * 0.35})`
                    : `rgba(226, 232, 240, ${a})`;
                bgCtx.beginPath();
                bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                bgCtx.fill();
            }
            // Occasional shooting star
            if (!shootingStar && Math.random() < 0.004 && !isLight) {
                shootingStar = { x: Math.random() * w * 0.8 + w * 0.1, y: Math.random() * h * 0.35, vx: 9, vy: 4.5, life: 1 };
            }
            if (shootingStar) {
                bgCtx.strokeStyle = `rgba(165, 243, 252, ${shootingStar.life * 0.7})`;
                bgCtx.lineWidth = 1.6;
                bgCtx.beginPath();
                bgCtx.moveTo(shootingStar.x, shootingStar.y);
                bgCtx.lineTo(shootingStar.x - shootingStar.vx * 6, shootingStar.y - shootingStar.vy * 6);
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

    // ---------- VISUALIZER ----------
    function startVisualizer() {
        if (vizRaf) cancelAnimationFrame(vizRaf);
        const loop = () => {
            const bars = document.querySelectorAll('#lofi-viz span');
            if (bars.length && analyser && playing) {
                const data = new Uint8Array(analyser.frequencyBinCount);
                analyser.getByteFrequencyData(data);
                bars.forEach((b, i) => {
                    const val = data[i % data.length] || 0;
                    const h = Math.max(14, Math.min(100, Math.round((val / 210) * 100)));
                    b.style.height = h + '%';
                });
            } else if (bars.length) {
                bars.forEach((b, i) => { b.style.height = (16 + (i % 3) * 8) + '%'; });
            }
            if (playing) vizRaf = requestAnimationFrame(loop);
        };
        vizRaf = requestAnimationFrame(loop);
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
            if (!playing && pref.musicVol > 0) startAudio();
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
        playChime();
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
        if (pill) pill.textContent = timerRunning ? txt : (playing ? 'Lo-Fi' : 'Fokus');
        const miniT = $('mini-timer');
        if (miniT) {
            miniT.textContent = timerRunning ? '· ' + txt : '';
        }
    }

    function updateLiveClock() {
        const el = $('fokus-clock');
        if (!el) return;
        const now = new Date();
        el.textContent = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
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
            list.innerHTML = `<div class="ft-empty">Tulis 1–3 target kecil untuk sesi ini (misal: "Selesaikan 10 soal kuis Fisika").</div>`;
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

    // ---------- PERSISTENT MINI PLAYER & TOPBAR SYNC ----------
    function syncUI() {
        const st = STATIONS[pref.stationIdx] || STATIONS[0];
        const topBtn = $('btn-lofi');
        if (topBtn) topBtn.classList.toggle('playing', playing || timerRunning);
        updateTimerText();

        // Update floating mini-dock
        const mini = $('lofi-mini');
        if (mini) {
            const onFokusPage = $('page-fokus')?.classList.contains('active');
            const showMini = (playing || timerRunning) && !onFokusPage;
            mini.classList.toggle('hidden', !showMini);
            if (showMini) {
                mini.innerHTML = `
                    <button class="lm-play" onclick="Lofi.togglePlay()" title="${playing ? 'Jeda' : 'Putar'}">${playing ? '❚❚' : '▶'}</button>
                    <button class="lm-info" onclick="App.navigate('fokus')">
                        <span class="lm-title">${esc(st.name)} <span id="mini-timer">${timerRunning ? '· ' + formatTimer(secondsLeft) : ''}</span></span>
                        <span class="lm-sub">${esc(st.code)} · ${esc(st.mood)}</span>
                    </button>
                    <button class="lm-step" onclick="Lofi.switchStation(1)" title="Ganti channel">⏭</button>
                    <button class="lm-step" onclick="Lofi.stopAudio()" title="Matikan">✕</button>`;
            }
        }

        // Update Beranda card if present
        const homeBtn = $('home-lofi-play');
        if (homeBtn) homeBtn.textContent = playing ? '❚❚ Jeda' : '▶ Putar Lo-Fi';
        const homeSub = $('home-lofi-sub');
        if (homeSub) homeSub.textContent = `${st.code} · ${st.name} · ${SCENES.find(s => s.id === pref.scene)?.name || ''}`;

        // Update Fokus page controls if active
        if ($('page-fokus')?.classList.contains('active')) {
            render();
        }
    }

    // ---------- ILLUSTRATED STUDY ROOM SVG ----------
    function roomSvg() {
        const scene = pref.scene;
        const skyGrad = scene === 'cafe'
            ? '<stop offset="0%" stop-color="#3B1D5A"/><stop offset="55%" stop-color="#9D3B5E"/><stop offset="100%" stop-color="#F59E0B"/>'
            : scene === 'stars'
            ? '<stop offset="0%" stop-color="#050816"/><stop offset="65%" stop-color="#111C44"/><stop offset="100%" stop-color="#1E293B"/>'
            : '<stop offset="0%" stop-color="#0B1228"/><stop offset="60%" stop-color="#1A254C"/><stop offset="100%" stop-color="#2D2459"/>';

        const rainLines = scene === 'rain' ? `
            <g stroke="#93C5FD" stroke-width="1.2" opacity="0.45" class="svg-rain">
                <line x1="60" y1="20" x2="52" y2="55"/><line x1="115" y1="10" x2="107" y2="48"/>
                <line x1="180" y1="30" x2="172" y2="68"/><line x1="250" y1="15" x2="242" y2="52"/>
                <line x1="315" y1="25" x2="307" y2="60"/><line x1="90" y1="75" x2="82" y2="110"/>
                <line x1="220" y1="80" x2="212" y2="115"/><line x1="290" y1="70" x2="282" y2="105"/>
            </g>` : '';

        const starsSvg = scene === 'stars' || scene === 'rain' ? `
            <g fill="#E2E8F0" opacity="0.75">
                <circle cx="52" cy="28" r="1.4"/><circle cx="96" cy="44" r="1"/><circle cx="155" cy="22" r="1.6"/>
                <circle cx="212" cy="36" r="1.1"/><circle cx="285" cy="24" r="1.5"/><circle cx="332" cy="48" r="1.2"/>
                <circle cx="310" cy="30" r="8" fill="#FEF3C7" opacity="0.88"/>
            </g>` : '<circle cx="290" cy="78" r="24" fill="#FDE68A" opacity="0.85"/>';

        return `
        <svg class="cafe-scene-svg" viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <defs>
                <linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1">${skyGrad}</linearGradient>
                <radialGradient id="lampG" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stop-color="#FBBF24" stop-opacity="0.55"/>
                    <stop offset="100%" stop-color="#FBBF24" stop-opacity="0"/>
                </radialGradient>
            </defs>
            <!-- Sky behind window -->
            <rect width="400" height="180" fill="url(#skyG)"/>
            ${starsSvg}
            <!-- City skyline silhouettes -->
            <path d="M0 140 L0 105 L28 105 L28 118 L48 118 L48 86 L78 86 L78 122 L106 122 L106 94 L138 94 L138 114 L168 114 L168 78 L202 78 L202 110 L236 110 L236 92 L268 92 L268 120 L306 120 L306 88 L342 88 L342 112 L372 112 L372 98 L400 98 L400 140 Z" fill="#0B1020" opacity="0.8"/>
            <!-- Tiny lit apartment windows -->
            <g fill="#FDE68A" opacity="0.65">
                <rect x="56" y="96" width="5" height="6"/><rect x="65" y="106" width="5" height="6"/>
                <rect x="114" y="102" width="5" height="6"/><rect x="176" y="88" width="5" height="6"/>
                <rect x="186" y="98" width="5" height="6"/><rect x="246" y="100" width="5" height="6"/>
                <rect x="315" y="96" width="6" height="6"/><rect x="326" y="108" width="5" height="6"/>
            </g>
            ${rainLines}
            <!-- Window frame -->
            <rect x="0" y="0" width="400" height="180" fill="none" stroke="#1E293B" stroke-width="10"/>
            <line x1="200" y1="0" x2="200" y2="140" stroke="#1E293B" stroke-width="4"/>
            <!-- Desk surface -->
            <rect x="0" y="138" width="400" height="42" fill="#13192B"/>
            <rect x="0" y="138" width="400" height="3" fill="#2A3452"/>
            <!-- Warm desk lamp glow -->
            <circle cx="64" cy="126" r="56" fill="url(#lampG)"/>
            <!-- Desk lamp -->
            <path d="M44 142 L56 142 L50 112 L68 102" fill="none" stroke="#94A3B8" stroke-width="3" stroke-linecap="round"/>
            <polygon points="58,100 78,100 72,112 62,112" fill="#F59E0B"/>
            <!-- Laptop silhouette -->
            <rect x="148" y="114" width="68" height="30" rx="4" fill="#1E293B" stroke="#475569" stroke-width="1.5"/>
            <rect x="152" y="118" width="60" height="22" rx="2" fill="#312E81" opacity="0.85"/>
            <rect x="140" y="144" width="84" height="5" rx="2" fill="#64748B"/>
            <!-- Steaming coffee mug -->
            <rect x="262" y="128" width="16" height="16" rx="3" fill="#E2E8F0"/>
            <path d="M278 131 C284 131 284 140 278 140" fill="none" stroke="#E2E8F0" stroke-width="2.2"/>
            <path class="steam" d="M267 124 Q265 118 268 113 M273 124 Q275 118 272 113" fill="none" stroke="#CBD5E1" stroke-width="1.4" stroke-linecap="round" opacity="0.7"/>
            <!-- Plant pot -->
            <polygon points="334,144 356,144 352,126 338,126" fill="#B45309"/>
            <path d="M345 126 Q336 110 328 114 M345 126 Q346 105 349 108 M345 126 Q356 112 362 116" fill="none" stroke="#10B981" stroke-width="3" stroke-linecap="round"/>
        </svg>`;
    }

    // ---------- RENDER FOKUS PAGE ----------
    function render() {
        const page = $('page-fokus');
        if (!page) return;
        const st = STATIONS[pref.stationIdx] || STATIONS[0];

        // hide mini bar while on Fokus page
        const mini = $('lofi-mini');
        if (mini) mini.classList.add('hidden');

        page.innerHTML = `
            <div class="fokus-wrap">
                <div class="fokus-head">
                    <div>
                        <h2 class="section-title" style="margin:0;">Ruang Fokus · Lo-Fi Cafe</h2>
                        <p class="section-subtitle" style="margin:4px 0 0;">Belajar lebih tenang dengan musik lo-fi, suara hujan, dan timer Pomodoro.</p>
                    </div>
                    <button id="btn-zen" class="btn btn-sm btn-outline" onclick="Lofi.toggleZen()">${zenMode ? 'Keluar layar penuh' : 'Mode fokus penuh'}</button>
                </div>

                <!-- Cozy Illustrated Window + Timer -->
                <div class="cafe-stage">
                    ${roomSvg()}
                    <div class="cafe-overlay">
                        <div class="cafe-top-row">
                            <span class="cafe-pill">${esc(st.code)} · ${esc(st.name)}</span>
                            <span class="cafe-clock mono" id="fokus-clock">${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>

                        <div class="cafe-center">
                            <div class="pomo-presets">
                                ${PRESETS.map(p => `<button class="pomo-chip ${timerPreset.id === p.id ? 'active' : ''}" onclick="Lofi.setPreset('${p.id}')">${p.label}</button>`).join('')}
                            </div>
                            <div class="pomo-time mono" id="fokus-timer-val">${formatTimer(secondsLeft)}</div>
                            <div class="pomo-btns">
                                <button class="btn btn-primary" onclick="Lofi.toggleTimer()">${timerRunning ? '❚❚ Jeda' : '▶ Mulai Sesi'}</button>
                                <button class="btn btn-secondary" onclick="Lofi.resetTimer()">Reset</button>
                            </div>
                        </div>

                        <div class="cafe-bottom-row">
                            <div class="lofi-viz" id="lofi-viz" aria-hidden="true">${'<span></span>'.repeat(16)}</div>
                            <div class="cafe-stats">${pref.focusSessions} sesi · ${pref.focusMinutes} menit fokus</div>
                        </div>
                    </div>
                </div>

                <!-- Controls Grid: Radio + Ambient Mixer -->
                <div class="fokus-grid">
                    <div class="card lofi-panel">
                        <div class="lp-head">
                            <h3>Radio Lo-Fi</h3>
                            <button class="btn btn-sm ${playing ? 'btn-primary' : 'btn-outline'}" onclick="Lofi.togglePlay()">${playing ? '❚❚ Jeda Musik' : '▶ Putar Musik'}</button>
                        </div>
                        <div class="station-list">
                            ${STATIONS.map((s, idx) => `
                                <button class="station-item ${idx === pref.stationIdx ? 'active' : ''}" onclick="Lofi.selectStation(${idx})">
                                    <span class="st-code mono">${s.code}</span>
                                    <span class="st-meta"><b>${s.name}</b><small>${s.mood}</small></span>
                                    <span class="st-dot">${idx === pref.stationIdx && playing ? '●' : '▶'}</span>
                                </button>`).join('')}
                        </div>
                    </div>

                    <div class="card lofi-panel">
                        <div class="lp-head"><h3>Mixer Suasana</h3><span class="lp-hint">Atur sesuai seleramu</span></div>
                        <div class="mixer-rows">
                            ${[
                                ['music', 'Musik Lo-Fi', pref.musicVol],
                                ['rain', 'Hujan di Jendela', pref.rainVol],
                                ['vinyl', 'Vinyl Crackle', pref.vinylVol],
                                ['cafe', 'Suasana Kafe', pref.cafeVol]
                            ].map(([k, label, val]) => `
                                <div class="mixer-row">
                                    <div class="mr-top"><span>${label}</span><span class="mono" id="vol-${k}-val">${Math.round(val * 100)}%</span></div>
                                    <input type="range" min="0" max="1" step="0.05" value="${val}" oninput="Lofi.setVolume('${k}', this.value)">
                                </div>`).join('')}
                        </div>
                    </div>
                </div>

                <!-- Scene Switcher -->
                <div class="card lofi-panel" style="margin-top:14px;">
                    <div class="lp-head"><h3>Suasana Latar Aplikasi</h3><span class="lp-hint">Tetap aktif saat buka Materi & Kuis</span></div>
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
                        <input id="fokus-task-input" class="input-field" maxlength="80" placeholder="Tambah target belajar... (misal: Hafalin rumus GLBB)">
                        <button type="submit" class="btn btn-primary btn-sm">Tambah</button>
                    </form>
                    <div id="fokus-task-list" class="ft-list"></div>
                </div>
            </div>`;

        renderTasksOnly();
        if (playing) startVisualizer();
    }

    // ---------- BERANDA WIDGET HTML ----------
    function homeBannerHtml() {
        const st = STATIONS[pref.stationIdx] || STATIONS[0];
        const scName = SCENES.find(s => s.id === pref.scene)?.name || 'Hujan Malam';
        return `
            <div class="home-lofi-card">
                <div class="hlc-left" onclick="App.navigate('fokus')">
                    <div class="hlc-eq ${playing ? 'on' : ''}" aria-hidden="true"><i></i><i></i><i></i></div>
                    <div class="hlc-info">
                        <div class="hlc-title">Ruang Fokus · Lo-Fi Cafe</div>
                        <div class="hlc-sub" id="home-lofi-sub">${esc(st.code)} · ${esc(st.name)} · ${esc(scName)}</div>
                    </div>
                </div>
                <div class="hlc-actions">
                    <button id="home-lofi-play" class="btn btn-sm btn-primary" onclick="Lofi.togglePlay()">${playing ? '❚❚ Jeda' : '▶ Putar Lo-Fi'}</button>
                    <button class="btn btn-sm btn-outline" onclick="App.navigate('fokus')">Buka</button>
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
        init, render, togglePlay, startAudio, stopAudio, switchStation, selectStation,
        setVolume, applyScene, setPreset, toggleTimer, resetTimer,
        addTask, toggleTask, removeTask, toggleZen, syncUI, homeBannerHtml,
        getState: () => ({ ...pref, playing, timerRunning, secondsLeft })
    };
})();
