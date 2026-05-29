/**
 * Evergreen Holiday & Asset Injection Engine — v3 (Ultra-Advanced 2D)
 * -------------------------------------------------------------------
 * Clean crisp 2D Canvas rendering:
 *   - Full clear each frame (no motion blur smearing)
 *   - Normal blending (globalCompositeOperation = 'source-over')
 *   - Per-particle alpha fades
 *   - Detailed SVG-quality shapes
 *   - Shared particle pool + single master RAF loop
 *   - Elegant easing (quadratic/cubic) for particle lifecycles
 *   - Shared forces (gravity, wind, turbulence)
 */
(function () {
    'use strict';

    const CAIRO_TZ = 'Africa/Cairo';
    const CANVAS_ID = 'holiday-canvas';
    const STYLE_TAG_ID = 'holiday-styles';

    // ── Performance tuning ────────────────────────────────────────────
    // The previous defaults (300 particles, full devicePixelRatio render)
    // were melting laptops/older phones when a holiday was active. Today
    // (Earth Day) renders the 'nature' theme with leaf physics on every
    // frame which made the whole site feel laggy.
    //
    // Strategy:
    //  • Cap DPR at 1.5 → on a 3x-DPR phone that's a 4x reduction in
    //    pixels rasterized per frame, with no perceptible quality loss
    //    for soft particles.
    //  • Detect low-power devices (≤4 logical cores OR mobile UA) and
    //    halve the particle cap.
    //  • Pause the RAF loop while the tab/document is hidden so
    //    background tabs don't burn CPU.
    //  • Honor prefers-reduced-motion → skip the engine entirely.
    const _isMobileUA = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const _isLowPower = (navigator.hardwareConcurrency || 4) <= 4 || _isMobileUA;
    // Lowered Apr-2026 — leaf storm felt distracting on the main UI.
    // Goal: ambient backdrop, not a focal animation.
    const MAX_PARTICLES = _isLowPower ? 30 : 55;
    const MAX_DPR = _isLowPower ? 1 : 1.5;
    // Whole-canvas softening — particles render at 60% opacity so they
    // recede into the background instead of competing with content.
    const CANVAS_OPACITY = 0.6;
    const _prefersReducedMotion = (() => {
        try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
        catch (_) { return false; }
    })();

    // ──────────────────────────────────────────────────────────────────
    // HOLIDAY TABLE + DETECTION
    // ──────────────────────────────────────────────────────────────────

    // Greetings can be a string or a function (for dynamic values like current year)
    const HOLIDAYS = {
        // National / Gregorian
        newYear:         { priority: 100, theme: 'fireworks',   label: 'Happy New Year',           greeting: () => `HAPPY NEW YEAR ✦ ${getCairoDate().year}` },
        egyptNational:   { priority: 95,  theme: 'fireworks',   label: 'Egyptian National Day',    greeting: 'EGYPTIAN NATIONAL DAY · 23.07' },
        juneRevolution:  { priority: 93,  theme: 'flags',       label: 'June 30 Revolution',       greeting: 'REVOLUTION DAY · 30.06' },
        januaryRevolution:{priority: 92,  theme: 'flags',       label: 'Revolution Day',           greeting: 'REVOLUTION DAY · 25.01' },
        copticChristmas: { priority: 90,  theme: 'doves',       label: 'Coptic Christmas',         greeting: 'MERRY CHRISTMAS ✦' },
        sinaiLiberation: { priority: 85,  theme: 'flags',       label: 'Sinai Liberation Day',     greeting: 'SINAI LIBERATION DAY · 25.04' },
        labourDay:       { priority: 83,  theme: 'flags',       label: 'Labour Day',               greeting: 'HAPPY LABOUR DAY · 01.05' },

        // Islamic (Hijri-based)
        eidFitr:         { priority: 80,  theme: 'celebration', label: 'Eid Mubarak',              greeting: 'EID MUBARAK ✦' },
        eidAdha:         { priority: 80,  theme: 'celebration', label: 'Eid Mubarak',              greeting: 'EID MUBARAK ✦' },
        mothersDay:      { priority: 75,  theme: 'celebration', label: "Mother's Day",             greeting: "HAPPY MOTHER'S DAY 🌹" },
        halloween:       { priority: 70,  theme: 'spooky',      label: 'Happy Halloween',          greeting: 'HAPPY HALLOWEEN 🎃' },
        hijriNewYear:    { priority: 65,  theme: 'lanterns',    label: 'Hijri New Year',           greeting: () => `ISLAMIC NEW YEAR ✦ ${(getHijriDate() || {}).year || ''}` },
        copticEaster:    { priority: 60,  theme: 'doves',       label: 'Glorious Resurrection',    greeting: 'CHRIST IS RISEN ✦' },
        mawlid:          { priority: 55,  theme: 'lanterns',    label: "Prophet's Birthday",       greeting: "MAWLID AL-NABI ✦" },
        shamElNessim:    { priority: 52,  theme: 'nature',      label: 'Sham El-Nessim',           greeting: 'SHAM EL-NESSIM 🌸' },
        earthDay:        { priority: 50,  theme: 'nature',      label: 'Happy Earth Day',          greeting: 'HAPPY EARTH DAY 🌍' },
        ramadan:         { priority: 40,  theme: 'lanterns',    label: 'Ramadan Kareem',           greeting: 'RAMADAN KAREEM ✦' },
    };

    function getCairoDate() {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: CAIRO_TZ, year: 'numeric', month: '2-digit', day: '2-digit'
        }).formatToParts(new Date());
        const o = {};
        for (const p of parts) o[p.type] = p.value;
        return { year: +o.year, month: +o.month, day: +o.day };
    }

    function getHijriDate() {
        try {
            const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
                timeZone: CAIRO_TZ, year: 'numeric', month: 'numeric', day: 'numeric'
            });
            const parts = fmt.formatToParts(new Date());
            const o = {};
            for (const p of parts) o[p.type] = p.value;
            const year = parseInt(String(o.year).replace(/\D/g, ''), 10);
            return { year, month: +o.month, day: +o.day };
        } catch (_) { return null; }
    }

    function copticOrthodoxEaster(year) {
        const a = year % 4, b = year % 7, c = year % 19;
        const d = (19 * c + 15) % 30;
        const e = (2 * a + 4 * b - d + 34) % 7;
        const julianMonth = Math.floor((d + e + 114) / 31);
        const julianDay = ((d + e + 114) % 31) + 1;
        const jd = new Date(Date.UTC(year, julianMonth - 1, julianDay));
        jd.setUTCDate(jd.getUTCDate() + 13);
        return { month: jd.getUTCMonth() + 1, day: jd.getUTCDate() };
    }

    function detectActiveHoliday() {
        try {
            const params = new URLSearchParams(window.location.search);
            const override = params.get('holiday');
            if (override === 'none') return null;
            if (override && HOLIDAYS[override]) return override;
        } catch (_) {}
        const d = getCairoDate();
        const h = getHijriDate();
        const active = [];

        // ── Fixed Gregorian dates ──
        if (d.month === 1 && d.day === 1) active.push('newYear');
        if (d.month === 1 && d.day === 7) active.push('copticChristmas');          // Coptic Christmas
        if (d.month === 1 && d.day === 25) active.push('januaryRevolution');       // Revolution / Police Day
        if (d.month === 3 && d.day === 21) active.push('mothersDay');              // Egyptian Mother's Day
        if (d.month === 4 && d.day === 22) active.push('earthDay');
        if (d.month === 4 && d.day === 25) active.push('sinaiLiberation');
        if (d.month === 5 && d.day === 1) active.push('labourDay');                // Labour Day
        if (d.month === 6 && d.day === 30) active.push('juneRevolution');          // June 30 Revolution
        if (d.month === 7 && d.day === 23) active.push('egyptNational');           // July 23 Revolution
        if (d.month === 10 && d.day === 31) active.push('halloween');

        // ── Hijri (Islamic) dates ──
        if (h) {
            if (h.month === 1 && h.day === 1) active.push('hijriNewYear');         // 1 Muharram
            if (h.month === 3 && h.day === 12) active.push('mawlid');              // 12 Rabi' al-Awwal — Prophet's Birthday
            if (h.month === 9) active.push('ramadan');                             // Ramadan (full month)
            if (h.month === 10 && h.day >= 1 && h.day <= 3) active.push('eidFitr'); // Eid al-Fitr (3 days)
            if (h.month === 12 && h.day >= 10 && h.day <= 13) active.push('eidAdha'); // Eid al-Adha (4 days)
        }

        // ── Coptic moveable feasts ──
        const easter = copticOrthodoxEaster(d.year);
        if (d.month === easter.month && d.day === easter.day) active.push('copticEaster');
        // Sham El-Nessim is the Monday right after Coptic Easter (Easter Sunday + 1 day)
        const eDate = new Date(Date.UTC(d.year, easter.month - 1, easter.day));
        eDate.setUTCDate(eDate.getUTCDate() + 1);
        if (d.month === eDate.getUTCMonth() + 1 && d.day === eDate.getUTCDate()) active.push('shamElNessim');

        if (active.length === 0) return null;
        active.sort((a, b) => HOLIDAYS[b].priority - HOLIDAYS[a].priority);
        return active[0];
    }

    // ──────────────────────────────────────────────────────────────────
    // MATH HELPERS
    // ──────────────────────────────────────────────────────────────────

    const rand = (a, b) => a + Math.random() * (b - a);
    const randInt = (a, b) => Math.floor(rand(a, b + 1));
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
    const easeInQuad = (t) => t * t;
    const easeInOutQuad = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    function noise2d(x, y, t) {
        return (
            Math.sin(x * 0.013 + t * 0.7) * 0.5 +
            Math.sin(y * 0.017 + t * 0.5) * 0.3 +
            Math.sin((x + y) * 0.009 - t * 0.3) * 0.2
        );
    }

    // ──────────────────────────────────────────────────────────────────
    // CANVAS ENGINE (clean 2D, full clear each frame)
    // ──────────────────────────────────────────────────────────────────

    const Engine = {
        canvas: null,
        ctx: null,
        width: 0,
        height: 0,
        dpr: 1,
        particles: [],
        backdrops: [],   // drawn before particles (fog, vignette, cross, crescent)
        running: false,
        rafId: null,
        lastTime: 0,
        time: 0,
        shakeIntensity: 0,
        shakeDecay: 0,
        themeTick: null,

        create() {
            this.canvas = document.createElement('canvas');
            this.canvas.id = CANVAS_ID;
            this.canvas.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:90;opacity:${CANVAS_OPACITY};`;
            document.body.appendChild(this.canvas);
            this.ctx = this.canvas.getContext('2d');
            this.resize();
            window.addEventListener('resize', this._onResize = () => this.resize());
        },

        resize() {
            if (!this.canvas) return;
            // Cap DPR so we don't rasterize at 3x on retina/AMOLED phones.
            // A soft particle on a translucent overlay doesn't need pixel
            // perfection, and rendering 9× more pixels per frame is the
            // single biggest cause of jank here.
            this.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
            this.width = window.innerWidth;
            this.height = window.innerHeight;
            this.canvas.width = this.width * this.dpr;
            this.canvas.height = this.height * this.dpr;
            this.canvas.style.width = this.width + 'px';
            this.canvas.style.height = this.height + 'px';
            this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        },

        start() {
            this.running = true;
            this.lastTime = performance.now();
            this.time = 0;

            // Pause/resume on tab visibility change. Without this, the RAF
            // loop kept ticking when the user switched tabs (browsers
            // throttle RAF in background tabs but the wakeup-on-focus is
            // unpredictable and on some Chromium builds it fires a backlog
            // burst). Explicit pause is cleaner and saves CPU on the
            // foreground tab too — when this page is hidden behind another
            // window we shouldn't burn cycles on confetti.
            if (!this._visListener) {
                this._visListener = () => {
                    if (document.hidden) {
                        if (this.rafId) cancelAnimationFrame(this.rafId);
                        this.rafId = null;
                    } else if (this.running && !this.rafId) {
                        // Reset lastTime so we don't get a giant dt jump
                        // (which would teleport particles off-screen).
                        this.lastTime = performance.now();
                        this.rafId = requestAnimationFrame(loop);
                    }
                };
                document.addEventListener('visibilitychange', this._visListener);
            }

            const loop = (now) => {
                if (!this.running) return;
                if (document.hidden) { this.rafId = null; return; }
                const dt = Math.min(0.05, (now - this.lastTime) / 1000);
                this.lastTime = now;
                this.time += dt;
                this.tick(dt);
                this.rafId = requestAnimationFrame(loop);
            };
            this.rafId = requestAnimationFrame(loop);
        },

        stop() {
            this.running = false;
            if (this.rafId) cancelAnimationFrame(this.rafId);
            if (this.ctx) this.ctx.clearRect(0, 0, this.width, this.height);
            this.particles = [];
            this.backdrops = [];
            this.themeTick = null;
        },

        destroy() {
            this.stop();
            if (this._onResize) window.removeEventListener('resize', this._onResize);
            if (this._visListener) {
                document.removeEventListener('visibilitychange', this._visListener);
                this._visListener = null;
            }
            if (this.canvas) { this.canvas.remove(); this.canvas = null; }
            this.ctx = null;
        },

        tick(dt) {
            const ctx = this.ctx;
            // Full clear each frame — crisp, no motion blur
            ctx.clearRect(0, 0, this.width, this.height);

            // Camera shake
            let sx = 0, sy = 0;
            if (this.shakeIntensity > 0) {
                sx = (Math.random() - 0.5) * this.shakeIntensity * 2;
                sy = (Math.random() - 0.5) * this.shakeIntensity * 2;
                this.shakeIntensity = Math.max(0, this.shakeIntensity - this.shakeDecay * dt);
            }
            ctx.save();
            ctx.translate(sx, sy);

            // Theme emitter logic (can draw backdrops via this.backdrops or directly)
            if (this.themeTick) this.themeTick(dt, this.time);

            // Draw backdrops (fog, crescent, cross, light rays) BEFORE particles
            for (const bd of this.backdrops) bd(ctx, this.time);

            // Update + draw particles
            ctx.globalCompositeOperation = 'source-over';
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                if (p.update) p.update(dt, this.time, this);
                p.life += dt;
                if (p.life >= p.maxLife || (p.shouldDie && p.shouldDie())) {
                    this.particles.splice(i, 1);
                    continue;
                }
                if (p.draw) p.draw(ctx, this);
            }

            ctx.restore();
        },

        add(p) {
            if (this.particles.length >= MAX_PARTICLES) return null;
            this.particles.push(p);
            return p;
        },

        shake(intensity, duration) {
            this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
            this.shakeDecay = intensity / Math.max(0.1, duration);
        },
    };

    // ──────────────────────────────────────────────────────────────────
    // GSAP CHOREOGRAPHY LAYER
    // ──────────────────────────────────────────────────────────────────

    const Choreo = {
        timeline: null,
        greetingEl: null,
        gustIndicator: null,
        clearAll() {
            if (this.timeline) { this.timeline.kill(); this.timeline = null; }
            if (this.greetingEl) { this.greetingEl.remove(); this.greetingEl = null; }
            if (this.gustIndicator) { this.gustIndicator.remove(); this.gustIndicator = null; }
        },
    };

    /**
     * Cinematic greeting overlay: big centered holiday text that
     * staggers in letter-by-letter with GSAP, then fades.
     */
    function showGreeting(text, color) {
        if (typeof gsap === 'undefined') return;
        let el = document.createElement('div');
        el.id = 'holiday-greeting';
        el.style.cssText = `
            position:fixed;inset:0;z-index:91;pointer-events:none;
            display:flex;align-items:center;justify-content:center;
            font-family:'Inter','Cairo',sans-serif;font-weight:900;
            font-size:clamp(32px, 7vw, 72px);
            letter-spacing:0.04em;
            text-shadow:0 0 28px ${color}66, 0 2px 20px rgba(0,0,0,0.4);
        `;
        // Split into spans per character for staggered animation
        const inner = document.createElement('div');
        inner.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;justify-content:center;gap:0 0.04em;max-width:90vw;text-align:center;';
        text.split('').forEach(ch => {
            const span = document.createElement('span');
            span.textContent = ch === ' ' ? '\u00A0' : ch;
            span.style.cssText = `display:inline-block;color:${color};opacity:0;transform:translateY(30px) scale(0.6);`;
            if (ch === ' ') span.style.width = '0.3em';
            inner.appendChild(span);
        });
        el.appendChild(inner);
        document.body.appendChild(el);
        Choreo.greetingEl = el;

        // Staggered entrance
        gsap.to(inner.children, {
            opacity: 1, y: 0, scale: 1,
            duration: 0.9, ease: 'elastic.out(1, 0.65)',
            stagger: 0.045,
            delay: 0.4,
        });
        // Graceful exit
        gsap.to(inner.children, {
            opacity: 0, y: -15, scale: 1.1,
            duration: 0.7, ease: 'power2.in',
            stagger: 0.02,
            delay: 4.2,
            onComplete: () => { if (el.parentNode) el.remove(); }
        });
    }

    /**
     * Wind gust visual indicator — a subtle horizontal streak
     * that sweeps across screen using GSAP tween.
     */
    function showWindGust(direction) {
        if (typeof gsap === 'undefined') return;
        const gust = document.createElement('div');
        gust.style.cssText = `
            position:fixed;top:${rand(20, 80)}%;left:${direction === 1 ? -100 : window.innerWidth + 100}px;
            width:100px;height:3px;z-index:89;pointer-events:none;
            background:linear-gradient(${direction === 1 ? 'to right' : 'to left'},
                transparent, rgba(156,163,175,0.35), transparent);
            border-radius:3px;
            filter:blur(2px);
        `;
        document.body.appendChild(gust);
        gsap.to(gust, {
            left: direction === 1 ? window.innerWidth + 100 : -100,
            duration: 1.8, ease: 'power2.inOut',
            onComplete: () => gust.remove()
        });
    }

    // ──────────────────────────────────────────────────────────────────
    // THEME 1: FIREWORKS — crisp sparks with polyline trails, 4 burst types
    // ──────────────────────────────────────────────────────────────────

    function themeFireworks() {
        const PALETTE = [
            { h: 45, s: 95, l: 60 },
            { h: 0, s: 90, l: 60 },
            { h: 190, s: 95, l: 65 },
            { h: 300, s: 95, l: 65 },
            { h: 270, s: 85, l: 70 },
            { h: 130, s: 80, l: 55 },
        ];

        function hsl(c, l, a) {
            return `hsla(${c.h},${c.s}%,${l != null ? l : c.l}%,${a})`;
        }

        function spawnRocket() {
            const startX = rand(Engine.width * 0.15, Engine.width * 0.85);
            const peakY = rand(Engine.height * 0.12, Engine.height * 0.4);
            const color = pick(PALETTE);
            const burstType = pick(['peony', 'chrysanthemum', 'willow', 'ring']);
            Engine.add({
                type: 'rocket',
                x: startX, y: Engine.height,
                vx: rand(-8, 8), vy: -rand(380, 460),
                life: 0, maxLife: 4,
                color, burstType,
                history: [],
                update(dt) {
                    this.vy += 140 * dt;
                    this.x += this.vx * dt;
                    this.y += this.vy * dt;
                    this.history.unshift({ x: this.x, y: this.y });
                    if (this.history.length > 8) this.history.pop();
                    if (this.y <= peakY || this.vy >= 0) {
                        explode(this.x, this.y, this.color, this.burstType);
                        this.life = this.maxLife + 1;
                    }
                },
                draw(ctx) {
                    // Crisp trail polyline
                    if (this.history.length > 1) {
                        for (let i = 0; i < this.history.length - 1; i++) {
                            const a = 1 - i / this.history.length;
                            ctx.strokeStyle = hsl(this.color, 75, a * 0.7);
                            ctx.lineWidth = 2 - i * 0.15;
                            ctx.beginPath();
                            ctx.moveTo(this.history[i].x, this.history[i].y);
                            ctx.lineTo(this.history[i + 1].x, this.history[i + 1].y);
                            ctx.stroke();
                        }
                    }
                    // Rocket head (bright)
                    ctx.fillStyle = hsl(this.color, 90, 1);
                    ctx.beginPath();
                    ctx.arc(this.x, this.y, 2.5, 0, Math.PI * 2);
                    ctx.fill();
                }
            });
        }

        function explode(cx, cy, color, burstType) {
            Engine.shake(4, 0.4);
            let sparkCount, speed, life, drag, vyBias = 0, secondary = false;
            if (burstType === 'peony') {
                sparkCount = 32; speed = 160; life = 1.4; drag = 0.5;
            } else if (burstType === 'chrysanthemum') {
                sparkCount = 28; speed = 200; life = 1.8; drag = 0.25; secondary = true;
            } else if (burstType === 'willow') {
                sparkCount = 42; speed = 80; life = 2.2; drag = 0.85; vyBias = 30;
            } else { // ring
                sparkCount = 40; speed = 170; life = 1.3; drag = 0.4;
            }
            for (let i = 0; i < sparkCount; i++) {
                const angle = (Math.PI * 2 * i) / sparkCount + rand(-0.03, 0.03);
                const sp = speed + rand(-15, 15);
                Engine.add({
                    type: 'spark',
                    x: cx, y: cy,
                    vx: Math.cos(angle) * sp,
                    vy: Math.sin(angle) * sp + vyBias,
                    life: 0, maxLife: life + rand(-0.2, 0.2),
                    color, drag,
                    secondary,
                    secondaryFired: false,
                    update(dt) {
                        this.vx *= Math.pow(0.5, dt * this.drag);
                        this.vy *= Math.pow(0.5, dt * this.drag);
                        this.vy += 220 * dt;
                        this.x += this.vx * dt;
                        this.y += this.vy * dt;
                        if (this.secondary && !this.secondaryFired && this.life > this.maxLife * 0.5) {
                            this.secondaryFired = true;
                            for (let j = 0; j < 3; j++) {
                                const a = rand(0, Math.PI * 2);
                                const s = rand(35, 65);
                                Engine.add({
                                    type: 'minispark',
                                    x: this.x, y: this.y,
                                    vx: Math.cos(a) * s, vy: Math.sin(a) * s,
                                    life: 0, maxLife: 0.55,
                                    color: this.color,
                                    update(dt) {
                                        this.vy += 180 * dt;
                                        this.x += this.vx * dt;
                                        this.y += this.vy * dt;
                                    },
                                    draw(ctx) {
                                        const a = 1 - (this.life / this.maxLife);
                                        ctx.fillStyle = hsl(this.color, 75, a);
                                        ctx.beginPath();
                                        ctx.arc(this.x, this.y, 1.5, 0, Math.PI * 2);
                                        ctx.fill();
                                    }
                                });
                            }
                        }
                    },
                    draw(ctx) {
                        const t = this.life / this.maxLife;
                        const a = easeOutQuad(1 - t);
                        const l = 65 + (1 - t) * 20;   // brighter at start, dims out
                        ctx.fillStyle = hsl(this.color, l, a);
                        ctx.beginPath();
                        ctx.arc(this.x, this.y, 2.2 * (1 - t * 0.3), 0, Math.PI * 2);
                        ctx.fill();
                    }
                });
            }
        }

        let spawnTimer = 0;
        Engine.themeTick = function(dt) {
            spawnTimer -= dt;
            if (spawnTimer <= 0) {
                spawnRocket();
                if (Math.random() > 0.5) setTimeout(spawnRocket, 250);
                spawnTimer = rand(1.2, 2.0);
            }
        };

        // ── GSAP-choreographed GRAND FINALE every 25s ──
        if (typeof gsap !== 'undefined') {
            Choreo.timeline = gsap.timeline({ repeat: -1, repeatDelay: 20 });
            Choreo.timeline.call(() => {
                // Flash screen + camera shake
                Engine.shake(8, 1.2);
                // Flash overlay via DOM
                const flash = document.createElement('div');
                flash.style.cssText = 'position:fixed;inset:0;background:radial-gradient(circle,rgba(251,191,36,0.25),transparent);z-index:88;pointer-events:none;opacity:0;';
                document.body.appendChild(flash);
                gsap.to(flash, { opacity: 1, duration: 0.3, yoyo: true, repeat: 1,
                                 onComplete: () => flash.remove() });
                // Fire 10 rockets in staggered rapid succession
                for (let i = 0; i < 10; i++) {
                    setTimeout(() => spawnRocket(), i * 140);
                }
            }, null, 5);
        }
    }

    // ──────────────────────────────────────────────────────────────────
    // THEME 2: LANTERNS — Detailed SVG-style shape + soft glow
    // ──────────────────────────────────────────────────────────────────

    function themeLanterns() {
        let gustTimer = rand(4, 7);
        let gustForce = 0;

        // ── Generate 18 twinkling stars with random positions (locked per session)
        const twinkleStars = [];
        for (let i = 0; i < 18; i++) {
            twinkleStars.push({
                x: rand(0, 1),         // normalized [0-1] mapped to width later
                y: rand(0.03, 0.35),   // top third of screen
                size: rand(1.2, 2.8),
                freq: rand(0.6, 1.8),
                phase: rand(0, Math.PI * 2),
            });
        }

        // ── Beautiful night-sky backdrop (twinkling stars + 8-point ornament + crescent)
        function drawNightSky(ctx, t) {
            // Position anchor for main composition (top-right)
            const cx = Engine.width - 110;
            const cy = 105;

            // ─── 1. TWINKLING STARS (scattered across top third) ────────
            ctx.save();
            for (const s of twinkleStars) {
                const sx = s.x * Engine.width;
                const sy = s.y * Engine.height;
                const pulse = 0.4 + Math.abs(Math.sin(t * s.freq + s.phase)) * 0.6;
                const r = s.size;
                // Tiny 4-point cross glyph (horizontal + vertical + diagonal × overlay)
                ctx.globalAlpha = pulse * 0.9;
                // Vertical line
                ctx.fillStyle = '#fef3c7';
                ctx.fillRect(sx - 0.4, sy - r, 0.8, r * 2);
                // Horizontal line
                ctx.fillRect(sx - r, sy - 0.4, r * 2, 0.8);
                // Center dot for brighter stars
                if (s.size > 2) {
                    ctx.fillStyle = '#fbbf24';
                    ctx.beginPath();
                    ctx.arc(sx, sy, 0.8, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.globalAlpha = 1;
            ctx.restore();

            // ─── 2. ISLAMIC 8-POINT STAR ORNAMENT ────────
            // Classic Rub el Hizb — two overlapping squares rotated 45°
            const ornX = Engine.width - 45;
            const ornY = cy + 75;
            const ornR = 14;
            const ornRot = t * 0.08;   // slow rotation

            ctx.save();
            ctx.translate(ornX, ornY);
            // Soft glow behind ornament
            const ornGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, ornR * 2.5);
            ornGlow.addColorStop(0, 'rgba(251,191,36,0.2)');
            ornGlow.addColorStop(1, 'rgba(251,191,36,0)');
            ctx.fillStyle = ornGlow;
            ctx.beginPath();
            ctx.arc(0, 0, ornR * 2.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.rotate(ornRot);
            // Two overlapping squares
            for (let i = 0; i < 2; i++) {
                ctx.rotate(Math.PI / 4);
                ctx.strokeStyle = 'rgba(251,191,36,0.75)';
                ctx.fillStyle = 'rgba(251,191,36,0.12)';
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(-ornR, 0);
                ctx.lineTo(0, -ornR);
                ctx.lineTo(ornR, 0);
                ctx.lineTo(0, ornR);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            }
            // Inner decorative dot
            ctx.fillStyle = 'rgba(254,243,199,0.9)';
            ctx.beginPath();
            ctx.arc(0, 0, 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // ─── 3. CRESCENT MOON — Islamic star-and-crescent ────────────
            const pulse = 1 + Math.sin(t * 1.2) * 0.03;
            const R = 38 * pulse;      // main moon radius

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(-Math.PI / 10);

            // Crescent body — pale moonlight (cool cream, not orange)
            ctx.save();
            const moonGrad = ctx.createRadialGradient(-R * 0.25, -R * 0.3, 0, 0, 0, R);
            moonGrad.addColorStop(0, '#ffffff');
            moonGrad.addColorStop(0.55, '#f8fafc');
            moonGrad.addColorStop(1, '#e2e8f0');
            ctx.fillStyle = moonGrad;
            ctx.beginPath();
            ctx.arc(0, 0, R, 0, Math.PI * 2);
            ctx.fill();

            // Thinner crescent: larger subtraction, pushed further right
            ctx.globalCompositeOperation = 'destination-out';
            ctx.beginPath();
            ctx.arc(R * 0.42, -R * 0.06, R * 0.95, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // 5-pointed star tucked between the crescent's horns
            ctx.save();
            const starCx = R * 0.25;
            const starCy = 0;
            const starOuter = R * 0.22;
            const starInner = starOuter * 0.4;
            ctx.fillStyle = '#fffbeb';
            ctx.shadowColor = 'rgba(251,191,36,0.85)';
            ctx.shadowBlur = 12 * pulse;
            ctx.beginPath();
            for (let i = 0; i < 10; i++) {
                const ang = -Math.PI / 2 + (i * Math.PI) / 5;
                const r = (i % 2 === 0) ? starOuter : starInner;
                const x = starCx + Math.cos(ang) * r;
                const y = starCy + Math.sin(ang) * r;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            ctx.restore();
        }

        function drawLantern(ctx, x, y, size, depth, flicker) {
            const a = 0.7 + depth * 0.3;
            // Soft halo glow (radial gradient) — subtle, not smeary
            const glowR = size * 2.2;
            const grad = ctx.createRadialGradient(x, y, 0, x, y, glowR);
            grad.addColorStop(0, `rgba(251,191,36,${0.25 * a * flicker})`);
            grad.addColorStop(0.5, `rgba(245,158,11,${0.08 * a})`);
            grad.addColorStop(1, 'rgba(245,158,11,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(x, y, glowR, 0, Math.PI * 2);
            ctx.fill();

            // Hanging string
            ctx.strokeStyle = `rgba(75,50,30,${a * 0.7})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x, y - size);
            ctx.lineTo(x, y - size - 12);
            ctx.stroke();

            // Top cap
            ctx.fillStyle = `rgba(75,50,30,${a})`;
            ctx.fillRect(x - size * 0.5, y - size, size, 3);

            // Body — rounded rectangle with warm gradient interior
            const w = size * 1.15;
            const h = size * 1.45;
            ctx.save();
            ctx.translate(x, y);
            // Body outline
            ctx.fillStyle = `rgba(220,38,38,${a * 0.9})`;
            roundedRect(ctx, -w/2, -h/2, w, h, 6);
            ctx.fill();
            // Inner warm glow
            const bodyGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 0.8);
            bodyGrad.addColorStop(0, `rgba(254,243,199,${flicker * 0.85 * a})`);
            bodyGrad.addColorStop(0.6, `rgba(251,191,36,${flicker * 0.5 * a})`);
            bodyGrad.addColorStop(1, 'rgba(245,158,11,0)');
            ctx.fillStyle = bodyGrad;
            roundedRect(ctx, -w/2 + 2, -h/2 + 2, w - 4, h - 4, 5);
            ctx.fill();

            // Decorative horizontal bands (top + bottom)
            ctx.fillStyle = `rgba(120,53,15,${a})`;
            ctx.fillRect(-w/2, -h/2 + 2, w, 2);
            ctx.fillRect(-w/2, h/2 - 4, w, 2);

            // Tassel
            ctx.strokeStyle = `rgba(251,191,36,${a * 0.8})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(0, h/2);
            ctx.lineTo(0, h/2 + 8);
            ctx.stroke();
            ctx.fillStyle = `rgba(251,191,36,${a})`;
            ctx.beginPath();
            ctx.arc(0, h/2 + 9, 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        function roundedRect(ctx, x, y, w, h, r) {
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + w - r, y);
            ctx.quadraticCurveTo(x + w, y, x + w, y + r);
            ctx.lineTo(x + w, y + h - r);
            ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
            ctx.lineTo(x + r, y + h);
            ctx.quadraticCurveTo(x, y + h, x, y + h - r);
            ctx.lineTo(x, y + r);
            ctx.quadraticCurveTo(x, y, x + r, y);
            ctx.closePath();
        }

        function spawn() {
            const depth = Math.random() < 0.3 ? 1 : 0.6;
            Engine.add({
                type: 'lantern',
                x: rand(0, Engine.width),
                y: Engine.height + 60,
                vy: -rand(15, 22) * depth,
                life: 0, maxLife: rand(22, 35),
                depth,
                size: 10 + depth * 8,
                swayPhase: rand(0, Math.PI * 2),
                flickerPhase: rand(0, 100),
                emberTimer: rand(1.5, 3),
                update(dt, t) {
                    this.x += (Math.sin(t * 0.45 + this.swayPhase) * 10 + gustForce * 20) * dt;
                    this.y += this.vy * dt;
                    this.emberTimer -= dt;
                    if (this.emberTimer <= 0) {
                        this.emberTimer = rand(2, 4);
                        Engine.add({
                            type: 'ember',
                            x: this.x + rand(-2, 2),
                            y: this.y - this.size * 0.7,
                            vx: rand(-6, 6), vy: -rand(12, 25),
                            life: 0, maxLife: rand(1, 1.8),
                            update(dt) { this.x += this.vx * dt; this.y += this.vy * dt; this.vy *= 0.98; },
                            draw(ctx) {
                                const t = this.life / this.maxLife;
                                const a = (1 - t) * 0.8;
                                ctx.fillStyle = `rgba(251,191,36,${a})`;
                                ctx.beginPath();
                                ctx.arc(this.x, this.y, 1.2, 0, Math.PI * 2);
                                ctx.fill();
                            }
                        });
                    }
                },
                shouldDie() { return this.y < -80; },
                draw(ctx) {
                    this.flickerPhase += 0.4;
                    let flicker = 0.85 + Math.sin(this.flickerPhase * 2.3) * 0.08
                                       + Math.sin(this.flickerPhase * 4.7) * 0.04;
                    if (this._chorusBoost) flicker += this._chorusBoost * 0.4;
                    drawLantern(ctx, this.x, this.y, this.size, this.depth, flicker);
                }
            });
        }

        // Register the beautiful night sky (crescent + stars + ornament) as backdrop
        Engine.backdrops = [drawNightSky];

        let chorusGlow = 0;   // 0-1, syncs all lanterns' flicker intensity
        Engine.themeTick = function(dt) {
            gustTimer -= dt;
            if (gustTimer <= 0) {
                gustForce = rand(-1, 1) * 2;
                gustTimer = rand(4, 7);
            }
            gustForce *= Math.pow(0.5, dt * 0.8);
            const lanternCount = Engine.particles.filter(p => p.type === 'lantern').length;
            if (lanternCount < 9 && Math.random() < dt * 1.5) spawn();

            // Apply chorus glow boost to all lanterns
            if (chorusGlow > 0) {
                for (const p of Engine.particles) {
                    if (p.type === 'lantern') {
                        p._chorusBoost = chorusGlow;
                    }
                }
            }
        };

        // ── GSAP-choreographed OPENING CEREMONY (first 3s) ──
        if (typeof gsap !== 'undefined') {
            // Staggered opening: 8 lanterns rise with elastic timing
            Choreo.timeline = gsap.timeline();
            for (let i = 0; i < 8; i++) {
                Choreo.timeline.call(spawn, null, i * 0.4);
            }

            // Periodic chorus glow — all lanterns pulse together every 12s
            Choreo.timeline.to({}, { duration: 12 });
            Choreo.timeline.call(function loop() {
                const target = { g: 0 };
                gsap.to(target, {
                    g: 1, duration: 0.8, ease: 'power2.inOut',
                    onUpdate: () => { chorusGlow = target.g; },
                    onComplete: () => {
                        gsap.to(target, {
                            g: 0, duration: 1.2, ease: 'power2.out',
                            onUpdate: () => { chorusGlow = target.g; },
                            onComplete: () => setTimeout(loop, 10000)
                        });
                    }
                });
            });
        } else {
            for (let i = 0; i < 5; i++) setTimeout(spawn, i * 600);
        }
    }

    // ──────────────────────────────────────────────────────────────────
    // THEME 3: NATURE — Detailed 2D leaf species with rotation + wind
    // ──────────────────────────────────────────────────────────────────

    function themeNature() {
        const AUTUMN = [
            '#dc2626', '#ea580c', '#f59e0b', '#ca8a04',
            '#84cc16', '#65a30d', '#16a34a', '#b91c1c',
            '#92400e', '#713f12',
        ];

        // Leaf drawing functions — crisp 2D shapes
        function drawMaple(ctx, size, color) {
            ctx.fillStyle = color;
            ctx.strokeStyle = 'rgba(0,0,0,0.25)';
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            const s = size;
            ctx.moveTo(0, -s);
            ctx.lineTo(s * 0.2, -s * 0.3);
            ctx.lineTo(s * 0.75, -s * 0.35);
            ctx.lineTo(s * 0.35, 0);
            ctx.lineTo(s * 0.6, s * 0.3);
            ctx.lineTo(s * 0.15, s * 0.2);
            ctx.lineTo(0, s * 0.7);
            ctx.lineTo(-s * 0.15, s * 0.2);
            ctx.lineTo(-s * 0.6, s * 0.3);
            ctx.lineTo(-s * 0.35, 0);
            ctx.lineTo(-s * 0.75, -s * 0.35);
            ctx.lineTo(-s * 0.2, -s * 0.3);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Center vein
            ctx.strokeStyle = 'rgba(0,0,0,0.15)';
            ctx.beginPath();
            ctx.moveTo(0, -s); ctx.lineTo(0, s * 0.7);
            ctx.stroke();
        }

        function drawOak(ctx, size, color) {
            ctx.fillStyle = color;
            ctx.strokeStyle = 'rgba(0,0,0,0.25)';
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            const s = size;
            // Oak leaf with lobes (8 lobes)
            const lobes = 8;
            for (let i = 0; i <= lobes * 2; i++) {
                const angle = -Math.PI / 2 + (i / (lobes * 2)) * Math.PI * 2;
                const r = i % 2 === 0 ? s : s * 0.5;
                const x = Math.cos(angle) * r;
                const y = Math.sin(angle) * r * 1.3;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Midrib
            ctx.strokeStyle = 'rgba(0,0,0,0.15)';
            ctx.beginPath();
            ctx.moveTo(0, -s * 1.3); ctx.lineTo(0, s * 1.3);
            ctx.stroke();
        }

        function drawGinkgo(ctx, size, color) {
            ctx.fillStyle = color;
            ctx.strokeStyle = 'rgba(0,0,0,0.25)';
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            const s = size;
            // Fan shape
            ctx.moveTo(0, s * 0.6);
            ctx.bezierCurveTo(-s * 1.1, s * 0.4, -s * 1, -s * 0.5, -s * 0.1, -s);
            ctx.bezierCurveTo(0, -s * 1.05, 0, -s * 1.05, s * 0.1, -s);
            ctx.bezierCurveTo(s * 1, -s * 0.5, s * 1.1, s * 0.4, 0, s * 0.6);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Notch at top
            ctx.fillStyle = 'rgba(255,255,255,0.15)';
            ctx.beginPath();
            ctx.moveTo(-s * 0.1, -s);
            ctx.lineTo(0, -s * 0.7);
            ctx.lineTo(s * 0.1, -s);
            ctx.closePath();
            ctx.fill();
            // Veins
            ctx.strokeStyle = 'rgba(0,0,0,0.12)';
            for (let i = -3; i <= 3; i++) {
                ctx.beginPath();
                ctx.moveTo(0, s * 0.55);
                ctx.lineTo(i * s * 0.25, -s * 0.5);
                ctx.stroke();
            }
        }

        const SPECIES = [drawMaple, drawOak, drawGinkgo];

        function spawn() {
            const species = randInt(0, 2);
            Engine.add({
                type: 'leaf',
                x: rand(-40, Engine.width + 40),
                y: -40,
                vx: 0, vy: rand(15, 28),
                life: 0, maxLife: 30,
                size: rand(6, 10),
                species,
                color: pick(AUTUMN),
                rotation: rand(0, Math.PI * 2),
                rotSpeed: rand(-1.5, 1.5),
                update(dt, t) {
                    const wind = noise2d(this.x, this.y, t) * 30;
                    this.vx = this.vx * 0.94 + wind * 0.06;
                    this.x += this.vx * dt;
                    this.y += this.vy * dt;
                    this.rotation += this.rotSpeed * dt;
                },
                shouldDie() { return this.y > Engine.height + 40; },
                draw(ctx) {
                    ctx.save();
                    ctx.translate(this.x, this.y);
                    ctx.rotate(this.rotation);
                    SPECIES[this.species](ctx, this.size, this.color);
                    ctx.restore();
                }
            });
        }

        let gustForce = 0;
        Engine.themeTick = function(dt) {
            const count = Engine.particles.filter(p => p.type === 'leaf').length;
            if (count < 10 && Math.random() < dt) spawn();

            // Apply active gust force to all leaves
            if (Math.abs(gustForce) > 0.1) {
                for (const p of Engine.particles) {
                    if (p.type === 'leaf') {
                        p.vx += gustForce * dt * 40;
                        p.rotSpeed += gustForce * dt * 0.5;
                    }
                }
                gustForce *= Math.pow(0.5, dt * 1.2);
            }
        };
        for (let i = 0; i < 4; i++) setTimeout(spawn, i * 600);

        // ── GSAP-choreographed WIND GUSTS every 35-55s (was 12-18s) ──
        if (typeof gsap !== 'undefined') {
            Choreo.timeline = gsap.timeline({ repeat: -1 });
            function scheduleGust() {
                const delay = rand(35, 55);
                Choreo.timeline.to({}, {
                    duration: delay,
                    onComplete: () => {
                        const dir = Math.random() > 0.5 ? 1 : -1;
                        showWindGust(dir);
                        // Ramp gust force up then down via GSAP
                        const target = { f: 0 };
                        gsap.to(target, {
                            f: dir * 3, duration: 0.6, ease: 'power2.in',
                            onUpdate: () => { gustForce = target.f; },
                            onComplete: () => {
                                gsap.to(target, {
                                    f: 0, duration: 2, ease: 'power2.out',
                                    onUpdate: () => { gustForce = target.f; }
                                });
                            }
                        });
                        // Spawn 1-2 extra leaves during gust (was 6)
                        for (let i = 0; i < 2; i++) setTimeout(spawn, i * 200);
                        scheduleGust();
                    }
                });
            }
            scheduleGust();
        }
    }

    // ──────────────────────────────────────────────────────────────────
    // THEME 4: CELEBRATION — Refined stars + elegant confetti + crescent moon
    // ──────────────────────────────────────────────────────────────────

    function themeCelebration() {
        const COLORS = [
            { h: 45, s: 90, l: 60 },    // gold
            { h: 190, s: 90, l: 65 },   // cyan
            { h: 330, s: 85, l: 65 },   // pink
            { h: 270, s: 80, l: 70 },   // violet
            { h: 160, s: 75, l: 60 },   // emerald
        ];

        function drawStar(ctx, x, y, size, rot, color, alpha, points) {
            const p = points || 5;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rot);
            ctx.fillStyle = `hsla(${color.h},${color.s}%,${color.l}%,${alpha})`;
            ctx.strokeStyle = `hsla(${color.h},${color.s}%,${color.l - 15}%,${alpha * 0.5})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            for (let i = 0; i < p * 2; i++) {
                const angle = (i / (p * 2)) * Math.PI * 2 - Math.PI / 2;
                const r = i % 2 === 0 ? size : size * 0.42;
                const x = Math.cos(angle) * r;
                const y = Math.sin(angle) * r;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }

        function spawnStar() {
            const color = pick(COLORS);
            Engine.add({
                type: 'star',
                x: rand(0, Engine.width),
                y: Engine.height + 20,
                vy: -rand(22, 38),
                life: 0, maxLife: rand(12, 16),
                size: rand(6, 10),
                rotation: rand(0, Math.PI * 2),
                rotSpeed: rand(-0.8, 0.8),
                color,
                swayPhase: rand(0, Math.PI * 2),
                update(dt, t) {
                    this.x += Math.sin(t * 0.5 + this.swayPhase) * 18 * dt;
                    this.y += this.vy * dt;
                    this.rotation += this.rotSpeed * dt;
                },
                shouldDie() { return this.y < -30; },
                draw(ctx) {
                    const visibleT = clamp((Engine.height + 20 - this.y) / 80, 0, 1);
                    const deathT = clamp(1 - (this.y + 30) / 80, 0, 1);
                    const alpha = Math.min(visibleT, 1 - deathT) * 0.92;
                    drawStar(ctx, this.x, this.y, this.size, this.rotation, this.color, alpha);
                }
            });
        }

        function spawnConfetti() {
            const color = pick(COLORS);
            Engine.add({
                type: 'confetti',
                x: rand(0, Engine.width),
                y: -20,
                vx: rand(-15, 15), vy: rand(55, 95),
                life: 0, maxLife: 12,
                color,
                rotation: rand(0, Math.PI * 2),
                rotSpeed: rand(-4, 4),
                w: rand(5, 8), h: rand(3, 4),
                flutterPhase: rand(0, Math.PI * 2),
                update(dt, t) {
                    this.x += this.vx * dt + Math.sin(t * 2 + this.flutterPhase) * 10 * dt;
                    this.y += this.vy * dt;
                    this.rotation += this.rotSpeed * dt;
                },
                shouldDie() { return this.y > Engine.height + 30; },
                draw(ctx) {
                    ctx.save();
                    ctx.translate(this.x, this.y);
                    ctx.rotate(this.rotation);
                    // Flutter: scaleY gives 2D paper-flip impression (not 3D)
                    const flutter = 0.4 + Math.abs(Math.sin(this.flutterPhase + this.life * 3)) * 0.6;
                    ctx.scale(flutter, 1);
                    ctx.fillStyle = `hsla(${this.color.h},${this.color.s}%,${this.color.l}%,0.9)`;
                    ctx.fillRect(-this.w/2, -this.h/2, this.w, this.h);
                    ctx.restore();
                }
            });
        }

        function drawCrescent(ctx) {
            const mx = Engine.width - 70, my = 70;
            // Soft halo
            const grad = ctx.createRadialGradient(mx, my, 8, mx, my, 55);
            grad.addColorStop(0, 'rgba(251,191,36,0.3)');
            grad.addColorStop(0.6, 'rgba(251,191,36,0.05)');
            grad.addColorStop(1, 'rgba(251,191,36,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(mx, my, 55, 0, Math.PI * 2);
            ctx.fill();
            // Crescent shape (via circle subtraction)
            ctx.save();
            ctx.beginPath();
            ctx.arc(mx, my, 22, 0, Math.PI * 2);
            ctx.clip();
            ctx.fillStyle = '#fef3c7';
            ctx.fillRect(mx - 30, my - 30, 60, 60);
            // Subtract offset circle for crescent
            ctx.globalCompositeOperation = 'destination-out';
            ctx.beginPath();
            ctx.arc(mx + 9, my - 4, 19, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // Radial starburst — 12 stars explode outward from a center point
        function radialStarburst() {
            const cx = rand(Engine.width * 0.25, Engine.width * 0.75);
            const cy = rand(Engine.height * 0.25, Engine.height * 0.6);
            const baseColor = pick(COLORS);
            for (let i = 0; i < 12; i++) {
                const angle = (i / 12) * Math.PI * 2;
                const speed = rand(100, 160);
                Engine.add({
                    type: 'burst-star',
                    x: cx, y: cy,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    life: 0, maxLife: 1.8,
                    size: rand(6, 10),
                    rotation: rand(0, Math.PI * 2),
                    rotSpeed: rand(2, 5),
                    color: baseColor,
                    update(dt) {
                        this.vx *= 0.96; this.vy *= 0.96;
                        this.vy += 60 * dt;
                        this.x += this.vx * dt; this.y += this.vy * dt;
                        this.rotation += this.rotSpeed * dt;
                    },
                    draw(ctx) {
                        const t = this.life / this.maxLife;
                        const a = easeOutQuad(1 - t);
                        drawStar(ctx, this.x, this.y, this.size * (1 - t * 0.3), this.rotation, this.color, a);
                    }
                });
            }
        }

        let starTimer = 0;
        let confettiTimer = 0;
        // Eid no longer shows the crescent — clean starry sky only
        Engine.backdrops = [];
        Engine.themeTick = function(dt) {
            starTimer -= dt;
            if (starTimer <= 0) { spawnStar(); starTimer = rand(0.9, 1.5); }
            confettiTimer -= dt;
            if (confettiTimer <= 0) { spawnConfetti(); confettiTimer = rand(0.3, 0.6); }
        };

        // ── GSAP-choreographed RADIAL STARBURSTS every 7-10s ──
        if (typeof gsap !== 'undefined') {
            Choreo.timeline = gsap.timeline({ repeat: -1 });
            function scheduleBurst() {
                Choreo.timeline.to({}, {
                    duration: rand(7, 10),
                    onComplete: () => { radialStarburst(); scheduleBurst(); }
                });
            }
            scheduleBurst();
        }
    }

    // ──────────────────────────────────────────────────────────────────
    // THEME 5: SPOOKY — Refined fog + proper ghosts + bats + lightning
    // ──────────────────────────────────────────────────────────────────

    function themeSpooky() {
        let lightningTimer = rand(12, 20);
        let lightningFlash = 0;

        function drawFog(ctx, t) {
            ctx.save();
            const cols = 14, rows = 8;
            const cellW = Engine.width / cols, cellH = Engine.height / rows;
            for (let i = 0; i < cols; i++) {
                for (let j = 0; j < rows; j++) {
                    const cx = i * cellW + cellW / 2;
                    const cy = j * cellH + cellH / 2;
                    const n = noise2d(cx * 0.4, cy * 0.4, t * 0.25);
                    if (n > 0.15) {
                        const a = (n - 0.15) * 0.1;
                        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cellW);
                        grad.addColorStop(0, `rgba(88,28,135,${a})`);
                        grad.addColorStop(1, 'rgba(0,0,0,0)');
                        ctx.fillStyle = grad;
                        ctx.beginPath();
                        ctx.arc(cx, cy, cellW, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }
            ctx.restore();
        }

        function drawVignette(ctx) {
            const grad = ctx.createRadialGradient(
                Engine.width/2, Engine.height/2, Engine.height * 0.3,
                Engine.width/2, Engine.height/2, Engine.height * 0.8
            );
            grad.addColorStop(0, 'rgba(0,0,0,0)');
            grad.addColorStop(1, 'rgba(0,0,0,0.35)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, Engine.width, Engine.height);
        }

        function drawLightning(ctx) {
            if (lightningFlash > 0) {
                ctx.fillStyle = `rgba(200,220,255,${lightningFlash * 0.4})`;
                ctx.fillRect(0, 0, Engine.width, Engine.height);
            }
        }

        function triggerLightning() {
            lightningFlash = 1;
            setTimeout(() => { lightningFlash = 0.5; setTimeout(() => { lightningFlash = 0; }, 100); }, 150);
        }

        function spawnGhost() {
            const direction = Math.random() > 0.5 ? 1 : -1;
            const startX = direction === 1 ? -50 : Engine.width + 50;
            const y = rand(100, Engine.height - 200);
            Engine.add({
                type: 'ghost',
                x: startX, y,
                vx: direction * rand(25, 40),
                life: 0, maxLife: 25,
                direction,
                bobPhase: rand(0, Math.PI * 2),
                baseY: y,
                update(dt, t) {
                    this.x += this.vx * dt;
                    this.y = this.baseY + Math.sin(t * 1.4 + this.bobPhase) * 12;
                },
                shouldDie() {
                    return (this.direction === 1 && this.x > Engine.width + 60) ||
                           (this.direction === -1 && this.x < -60);
                },
                draw(ctx) {
                    ctx.save();
                    ctx.translate(this.x, this.y);
                    // Soft halo
                    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 35);
                    grad.addColorStop(0, 'rgba(255,255,255,0.25)');
                    grad.addColorStop(1, 'rgba(255,255,255,0)');
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.arc(0, 0, 35, 0, Math.PI * 2);
                    ctx.fill();
                    // Body — proper ghost silhouette
                    ctx.fillStyle = 'rgba(255,255,255,0.88)';
                    ctx.beginPath();
                    ctx.moveTo(-20, 10);
                    ctx.bezierCurveTo(-20, -25, 20, -25, 20, 10);
                    // Wavy bottom
                    ctx.lineTo(20, 18);
                    ctx.quadraticCurveTo(15, 25, 10, 18);
                    ctx.quadraticCurveTo(5, 12, 0, 18);
                    ctx.quadraticCurveTo(-5, 25, -10, 18);
                    ctx.quadraticCurveTo(-15, 12, -20, 18);
                    ctx.closePath();
                    ctx.fill();
                    // Subtle outline
                    ctx.strokeStyle = 'rgba(200,200,220,0.4)';
                    ctx.lineWidth = 0.7;
                    ctx.stroke();
                    // Eyes (oval, spooky)
                    ctx.fillStyle = '#1a1a2e';
                    ctx.beginPath();
                    ctx.ellipse(-6, -4, 2.5, 4, 0, 0, Math.PI * 2);
                    ctx.ellipse(6, -4, 2.5, 4, 0, 0, Math.PI * 2);
                    ctx.fill();
                    // Mouth
                    ctx.beginPath();
                    ctx.ellipse(0, 4, 2, 3, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }
            });
        }

        function spawnBat() {
            const direction = Math.random() > 0.5 ? 1 : -1;
            const startX = direction === 1 ? -30 : Engine.width + 30;
            Engine.add({
                type: 'bat',
                x: startX, y: rand(60, Engine.height * 0.35),
                vx: direction * rand(100, 180), vy: 0,
                life: 0, maxLife: 10,
                direction,
                wingPhase: 0,
                baseY: null,
                update(dt, t) {
                    if (this.baseY == null) this.baseY = this.y;
                    this.x += this.vx * dt;
                    this.y = this.baseY + Math.sin(t * 3) * 8;
                    this.wingPhase += dt * 14;
                },
                shouldDie() {
                    return (this.direction === 1 && this.x > Engine.width + 40) ||
                           (this.direction === -1 && this.x < -40);
                },
                draw(ctx) {
                    ctx.save();
                    ctx.translate(this.x, this.y);
                    ctx.scale(this.direction, 1);
                    const flap = Math.sin(this.wingPhase);
                    ctx.fillStyle = 'rgba(20,20,30,0.85)';
                    // Body (crisp silhouette)
                    ctx.beginPath();
                    ctx.ellipse(0, 0, 3, 5, 0, 0, Math.PI * 2);
                    ctx.fill();
                    // Head
                    ctx.beginPath();
                    ctx.arc(0, -6, 3, 0, Math.PI * 2);
                    ctx.fill();
                    // Ears
                    ctx.beginPath();
                    ctx.moveTo(-2, -8); ctx.lineTo(-3, -12); ctx.lineTo(-1, -9);
                    ctx.moveTo(2, -8); ctx.lineTo(3, -12); ctx.lineTo(1, -9);
                    ctx.fill();
                    // Left wing
                    ctx.beginPath();
                    ctx.moveTo(-2, -1);
                    ctx.quadraticCurveTo(-10, -2 + flap * 4, -16, 1 + flap * 3);
                    ctx.quadraticCurveTo(-13, 2, -10, 2 + flap * 2);
                    ctx.quadraticCurveTo(-8, 3, -5, 2);
                    ctx.quadraticCurveTo(-3, 3, -2, 2);
                    ctx.closePath();
                    ctx.fill();
                    // Right wing
                    ctx.beginPath();
                    ctx.moveTo(2, -1);
                    ctx.quadraticCurveTo(10, -2 + flap * 4, 16, 1 + flap * 3);
                    ctx.quadraticCurveTo(13, 2, 10, 2 + flap * 2);
                    ctx.quadraticCurveTo(8, 3, 5, 2);
                    ctx.quadraticCurveTo(3, 3, 2, 2);
                    ctx.closePath();
                    ctx.fill();
                    ctx.restore();
                }
            });
        }

        Engine.backdrops = [drawFog, drawVignette, drawLightning];

        let ghostTimer = 2, batTimer = rand(6, 10);
        Engine.themeTick = function(dt) {
            ghostTimer -= dt;
            if (ghostTimer <= 0) {
                if (Engine.particles.filter(p => p.type === 'ghost').length < 3) spawnGhost();
                ghostTimer = rand(4, 7);
            }
            batTimer -= dt;
            if (batTimer <= 0) { spawnBat(); batTimer = rand(8, 14); }
            lightningTimer -= dt;
            if (lightningTimer <= 0) { triggerLightning(); lightningTimer = rand(15, 25); }
        };
        for (let i = 0; i < 2; i++) setTimeout(spawnGhost, i * 2500);

        // ── GSAP-choreographed BAT SWARM every 18-25s ──
        if (typeof gsap !== 'undefined') {
            Choreo.timeline = gsap.timeline({ repeat: -1 });
            function scheduleSwarm() {
                Choreo.timeline.to({}, {
                    duration: rand(18, 25),
                    onComplete: () => {
                        // Stagger 7 bats in formation
                        const direction = Math.random() > 0.5 ? 1 : -1;
                        const baseY = rand(80, Engine.height * 0.4);
                        for (let i = 0; i < 7; i++) {
                            setTimeout(() => {
                                const startX = direction === 1 ? -30 : Engine.width + 30;
                                Engine.add({
                                    type: 'bat',
                                    x: startX, y: baseY + (i - 3) * 8,
                                    vx: direction * rand(140, 200), vy: 0,
                                    life: 0, maxLife: 10,
                                    direction, wingPhase: 0, baseY: null,
                                    update: spawnBat.__proto__.update,
                                    shouldDie() {
                                        return (this.direction === 1 && this.x > Engine.width + 40) ||
                                               (this.direction === -1 && this.x < -40);
                                    },
                                    draw: (function() {
                                        return function(ctx) {
                                            ctx.save();
                                            ctx.translate(this.x, this.y);
                                            ctx.scale(this.direction, 1);
                                            if (this.baseY == null) this.baseY = this.y;
                                            this.wingPhase += 0.25;
                                            const flap = Math.sin(this.wingPhase);
                                            ctx.fillStyle = 'rgba(20,20,30,0.85)';
                                            ctx.beginPath();
                                            ctx.ellipse(0, 0, 3, 5, 0, 0, Math.PI * 2);
                                            ctx.fill();
                                            ctx.beginPath();
                                            ctx.arc(0, -6, 3, 0, Math.PI * 2);
                                            ctx.fill();
                                            ctx.beginPath();
                                            ctx.moveTo(-2, -8); ctx.lineTo(-3, -12); ctx.lineTo(-1, -9);
                                            ctx.moveTo(2, -8); ctx.lineTo(3, -12); ctx.lineTo(1, -9);
                                            ctx.fill();
                                            ctx.beginPath();
                                            ctx.moveTo(-2, -1);
                                            ctx.quadraticCurveTo(-10, -2 + flap * 4, -16, 1 + flap * 3);
                                            ctx.quadraticCurveTo(-13, 2, -10, 2 + flap * 2);
                                            ctx.quadraticCurveTo(-8, 3, -5, 2);
                                            ctx.quadraticCurveTo(-3, 3, -2, 2);
                                            ctx.closePath();
                                            ctx.fill();
                                            ctx.beginPath();
                                            ctx.moveTo(2, -1);
                                            ctx.quadraticCurveTo(10, -2 + flap * 4, 16, 1 + flap * 3);
                                            ctx.quadraticCurveTo(13, 2, 10, 2 + flap * 2);
                                            ctx.quadraticCurveTo(8, 3, 5, 2);
                                            ctx.quadraticCurveTo(3, 3, 2, 2);
                                            ctx.closePath();
                                            ctx.fill();
                                            ctx.restore();
                                        };
                                    })(),
                                });
                            }, i * 150);
                        }
                        scheduleSwarm();
                    }
                });
            }
            scheduleSwarm();
        }
    }

    // ──────────────────────────────────────────────────────────────────
    // THEME 6: FLAGS — Crisp fabric wave via vertex displacement
    // ──────────────────────────────────────────────────────────────────

    function themeFlags() {
        const BANDS = ['#dc2626', '#ffffff', '#1a1a1a'];

        function spawn() {
            Engine.add({
                type: 'flag',
                x: rand(0, Engine.width),
                y: Engine.height + 50,
                vy: -rand(25, 40),
                life: 0, maxLife: 18,
                swayPhase: rand(0, Math.PI * 2),
                wavePhase: rand(0, Math.PI * 2),
                width: rand(40, 60),
                height: rand(28, 40),
                update(dt, t) {
                    this.x += Math.sin(t * 0.6 + this.swayPhase) * 18 * dt;
                    this.y += this.vy * dt;
                    this.wavePhase += dt * 4;
                },
                shouldDie() { return this.y < -50; },
                draw(ctx) {
                    const fx = this.x, fy = this.y;
                    const w = this.width, h = this.height;
                    // Flagpole
                    ctx.strokeStyle = 'rgba(120,53,15,0.9)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(fx - 2, fy - h);
                    ctx.lineTo(fx - 2, fy + h * 0.8);
                    ctx.stroke();
                    // Pole top ball
                    ctx.fillStyle = 'rgba(251,191,36,0.9)';
                    ctx.beginPath();
                    ctx.arc(fx - 2, fy - h - 3, 2.5, 0, Math.PI * 2);
                    ctx.fill();
                    // Flag via vertical strips with wave displacement
                    const slices = 16;
                    for (let b = 0; b < 3; b++) {
                        const by = fy - h + (b / 3) * h;
                        const ny = fy - h + ((b + 1) / 3) * h;
                        ctx.fillStyle = BANDS[b];
                        ctx.beginPath();
                        for (let s = 0; s <= slices; s++) {
                            const sx = fx + (s / slices) * w;
                            const wave = Math.sin((s / slices) * 3.5 + this.wavePhase) * 4 * (s / slices);
                            if (s === 0) ctx.moveTo(sx, by + wave);
                            else ctx.lineTo(sx, by + wave);
                        }
                        for (let s = slices; s >= 0; s--) {
                            const sx = fx + (s / slices) * w;
                            const wave = Math.sin((s / slices) * 3.5 + this.wavePhase) * 4 * (s / slices);
                            ctx.lineTo(sx, ny + wave);
                        }
                        ctx.closePath();
                        ctx.fill();
                        // Shadow hint at wave troughs
                        ctx.fillStyle = 'rgba(0,0,0,0.08)';
                        ctx.beginPath();
                        for (let s = 0; s <= slices; s++) {
                            const sx = fx + (s / slices) * w;
                            const wave = Math.sin((s / slices) * 3.5 + this.wavePhase) * 4 * (s / slices);
                            const shade = clamp(-wave / 4, 0, 1) * 0.15;
                            ctx.globalAlpha = shade;
                            if (s === 0) ctx.moveTo(sx, by + wave);
                            else ctx.lineTo(sx, by + wave);
                        }
                        ctx.globalAlpha = 1;
                    }
                    // Golden eagle emblem (simplified circle on white band)
                    const ex = fx + w * 0.5;
                    const ey = fy - h + h * 0.5;
                    ctx.fillStyle = 'rgba(202,138,4,0.9)';
                    ctx.beginPath();
                    ctx.arc(ex, ey, 3, 0, Math.PI * 2);
                    ctx.fill();
                }
            });
        }

        let saluteBoost = 0;   // 0-1: when 1, all flags wave harder
        Engine.themeTick = function(dt) {
            const count = Engine.particles.filter(p => p.type === 'flag').length;
            if (count < 5 && Math.random() < dt * 0.7) spawn();
            // Apply salute wave speed boost
            if (saluteBoost > 0) {
                for (const p of Engine.particles) {
                    if (p.type === 'flag') {
                        p.wavePhase += dt * saluteBoost * 8;
                    }
                }
            }
        };
        for (let i = 0; i < 3; i++) setTimeout(spawn, i * 1000);

        // ── GSAP-choreographed SALUTE MOMENT every 14-20s ──
        if (typeof gsap !== 'undefined') {
            Choreo.timeline = gsap.timeline({ repeat: -1 });
            function scheduleSalute() {
                Choreo.timeline.to({}, {
                    duration: rand(14, 20),
                    onComplete: () => {
                        const target = { s: 0 };
                        gsap.to(target, {
                            s: 1, duration: 0.4, ease: 'power2.in',
                            onUpdate: () => { saluteBoost = target.s; },
                            onComplete: () => {
                                gsap.to(target, {
                                    s: 0, duration: 2, ease: 'power2.out',
                                    onUpdate: () => { saluteBoost = target.s; }
                                });
                            }
                        });
                        // Spawn a few extra flags during salute
                        for (let i = 0; i < 3; i++) setTimeout(spawn, i * 250);
                        scheduleSalute();
                    }
                });
            }
            scheduleSalute();
        }
    }

    // ──────────────────────────────────────────────────────────────────
    // THEME 7: DOVES — Boids flocking + crisp silhouettes + cross
    // ──────────────────────────────────────────────────────────────────

    function themeDoves() {
        function spawnDove(x, y) {
            Engine.add({
                type: 'dove',
                x: x != null ? x : rand(0, Engine.width),
                y: y != null ? y : rand(150, Engine.height - 250),
                vx: rand(-40, 40), vy: rand(-15, 15),
                life: 0, maxLife: 999,
                wingPhase: rand(0, Math.PI * 2),
                update(dt, t, eng) {
                    // Boids: separation + alignment + cohesion
                    let sepX = 0, sepY = 0, sepCount = 0;
                    let alignX = 0, alignY = 0, alignCount = 0;
                    let cohX = 0, cohY = 0, cohCount = 0;
                    const SEP_R = 55, ALIGN_R = 100, COH_R = 150;
                    for (const o of eng.particles) {
                        if (o === this || o.type !== 'dove') continue;
                        const dx = o.x - this.x, dy = o.y - this.y;
                        const d = Math.sqrt(dx * dx + dy * dy);
                        if (d < SEP_R && d > 0) { sepX -= dx / d; sepY -= dy / d; sepCount++; }
                        if (d < ALIGN_R) { alignX += o.vx; alignY += o.vy; alignCount++; }
                        if (d < COH_R) { cohX += o.x; cohY += o.y; cohCount++; }
                    }
                    if (sepCount) { this.vx += sepX * 30 * dt; this.vy += sepY * 30 * dt; }
                    if (alignCount) {
                        this.vx += (alignX / alignCount - this.vx) * 0.7 * dt;
                        this.vy += (alignY / alignCount - this.vy) * 0.7 * dt;
                    }
                    if (cohCount) {
                        this.vx += (cohX / cohCount - this.x) * 0.25 * dt;
                        this.vy += (cohY / cohCount - this.y) * 0.25 * dt;
                    }
                    // Wrap
                    if (this.x < -50) this.x = Engine.width + 50;
                    if (this.x > Engine.width + 50) this.x = -50;
                    if (this.y < 80) this.y = Engine.height - 100;
                    if (this.y > Engine.height - 80) this.y = 100;
                    // Speed clamp
                    const sp = Math.sqrt(this.vx ** 2 + this.vy ** 2);
                    const MAX = 65, MIN = 30;
                    if (sp > MAX) { this.vx *= MAX / sp; this.vy *= MAX / sp; }
                    if (sp < MIN && sp > 0) { this.vx *= MIN / sp; this.vy *= MIN / sp; }
                    this.x += this.vx * dt;
                    this.y += this.vy * dt;
                    this.wingPhase += dt * 7;
                },
                draw(ctx) {
                    ctx.save();
                    ctx.translate(this.x, this.y);
                    const dir = this.vx >= 0 ? 1 : -1;
                    ctx.scale(dir, 1);
                    const wing = Math.sin(this.wingPhase);
                    // Subtle glow
                    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 20);
                    glow.addColorStop(0, 'rgba(251,191,36,0.15)');
                    glow.addColorStop(1, 'rgba(251,191,36,0)');
                    ctx.fillStyle = glow;
                    ctx.beginPath();
                    ctx.arc(0, 0, 20, 0, Math.PI * 2);
                    ctx.fill();
                    // Body
                    ctx.fillStyle = 'rgba(255,255,255,0.95)';
                    ctx.strokeStyle = 'rgba(200,200,200,0.5)';
                    ctx.lineWidth = 0.7;
                    ctx.beginPath();
                    ctx.ellipse(0, 0, 9, 3, 0, 0, Math.PI * 2);
                    ctx.fill(); ctx.stroke();
                    // Head
                    ctx.beginPath();
                    ctx.arc(7, -1.5, 2.5, 0, Math.PI * 2);
                    ctx.fill(); ctx.stroke();
                    // Beak
                    ctx.fillStyle = 'rgba(251,191,36,0.9)';
                    ctx.beginPath();
                    ctx.moveTo(9, -1); ctx.lineTo(11, -0.5); ctx.lineTo(9, 0);
                    ctx.closePath();
                    ctx.fill();
                    // Eye dot
                    ctx.fillStyle = '#1a1a2e';
                    ctx.beginPath();
                    ctx.arc(7.5, -2, 0.6, 0, Math.PI * 2);
                    ctx.fill();
                    // Wings (animated flap)
                    ctx.fillStyle = 'rgba(255,255,255,0.92)';
                    ctx.strokeStyle = 'rgba(200,200,200,0.5)';
                    ctx.lineWidth = 0.6;
                    ctx.beginPath();
                    ctx.moveTo(-1, 0);
                    ctx.quadraticCurveTo(-5, -6 - wing * 5, -12, -2 - wing * 3);
                    ctx.quadraticCurveTo(-6, 0, -2, 1);
                    ctx.closePath();
                    ctx.fill(); ctx.stroke();
                    ctx.beginPath();
                    ctx.moveTo(1, 0);
                    ctx.quadraticCurveTo(5, -6 - wing * 5, 12, -2 - wing * 3);
                    ctx.quadraticCurveTo(6, 0, 2, 1);
                    ctx.closePath();
                    ctx.fill(); ctx.stroke();
                    // Tail
                    ctx.fillStyle = 'rgba(230,230,230,0.8)';
                    ctx.beginPath();
                    ctx.moveTo(-8, 0); ctx.lineTo(-13, -2); ctx.lineTo(-13, 2);
                    ctx.closePath();
                    ctx.fill();
                    ctx.restore();
                }
            });
        }

        function drawCross(ctx) {
            const cx = Engine.width / 2, cy = Engine.height * 0.18;
            // Radiant halo
            const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 70);
            grad.addColorStop(0, 'rgba(251,191,36,0.35)');
            grad.addColorStop(0.5, 'rgba(251,191,36,0.08)');
            grad.addColorStop(1, 'rgba(251,191,36,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, 70, 0, Math.PI * 2);
            ctx.fill();
            // Cross with shadow
            ctx.save();
            ctx.shadowColor = 'rgba(251,191,36,0.5)';
            ctx.shadowBlur = 8;
            ctx.fillStyle = 'rgba(254,243,199,0.95)';
            ctx.fillRect(cx - 3, cy - 22, 6, 44);
            ctx.fillRect(cx - 14, cy - 8, 28, 6);
            ctx.restore();
        }

        function drawLightRays(ctx) {
            for (let i = 0; i < 4; i++) {
                const x1 = Engine.width + 40;
                const y1 = -30;
                const x2 = x1 - 250 - i * 50;
                const y2 = 350;
                const grad = ctx.createLinearGradient(x1, y1, x2, y2);
                grad.addColorStop(0, `rgba(251,191,36,${0.1 - i * 0.02})`);
                grad.addColorStop(1, 'rgba(251,191,36,0)');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.lineTo(x2 + 20, y2);
                ctx.lineTo(x1 + 20, y1);
                ctx.closePath();
                ctx.fill();
            }
        }

        function spawnOlive() {
            Engine.add({
                type: 'olive',
                x: rand(0, Engine.width),
                y: -20,
                vx: rand(-10, 10), vy: rand(25, 50),
                life: 0, maxLife: 12,
                rotation: rand(0, Math.PI * 2),
                rotSpeed: rand(-1, 1),
                update(dt, t) {
                    this.x += this.vx * dt + Math.sin(t * 1.5) * 8 * dt;
                    this.y += this.vy * dt;
                    this.rotation += this.rotSpeed * dt;
                },
                shouldDie() { return this.y > Engine.height + 20; },
                draw(ctx) {
                    ctx.save();
                    ctx.translate(this.x, this.y);
                    ctx.rotate(this.rotation);
                    ctx.fillStyle = 'rgba(132,172,80,0.85)';
                    ctx.strokeStyle = 'rgba(70,100,40,0.6)';
                    ctx.lineWidth = 0.5;
                    ctx.beginPath();
                    ctx.ellipse(0, 0, 7, 2.5, 0, 0, Math.PI * 2);
                    ctx.fill(); ctx.stroke();
                    // Veins
                    ctx.strokeStyle = 'rgba(70,100,40,0.4)';
                    ctx.beginPath();
                    ctx.moveTo(-7, 0); ctx.lineTo(7, 0);
                    ctx.stroke();
                    ctx.restore();
                }
            });
        }

        // Cross pulse state
        let crossPulse = 1;
        Engine.backdrops = [drawLightRays, (ctx, t) => {
            crossPulse = 1 + Math.sin(t * 1.2) * 0.06;
            ctx.save();
            ctx.translate(Engine.width / 2 * (1 - crossPulse), Engine.height * 0.18 * (1 - crossPulse));
            ctx.scale(crossPulse, crossPulse);
            drawCross(ctx);
            ctx.restore();
        }];

        let oliveTimer = rand(3, 5);
        let formationMode = 'flock';   // 'flock' or 'v'
        let formationTimer = 15;

        Engine.themeTick = function(dt) {
            oliveTimer -= dt;
            if (oliveTimer <= 0) { spawnOlive(); oliveTimer = rand(3, 6); }
            formationTimer -= dt;
            if (formationTimer <= 0) {
                formationMode = formationMode === 'flock' ? 'v' : 'flock';
                formationTimer = formationMode === 'v' ? 6 : rand(15, 20);
            }
            // If V-formation mode: override dove velocities toward formation
            if (formationMode === 'v') {
                const doves = Engine.particles.filter(p => p.type === 'dove');
                const leaderX = Engine.width * 0.3;
                const leaderY = Engine.height * 0.35;
                const now = Engine.time;
                const direction = Math.cos(now * 0.3) >= 0 ? 1 : -1;
                doves.forEach((d, i) => {
                    // Target position: V shape behind leader
                    const row = Math.floor(i / 2);
                    const side = i % 2 === 0 ? -1 : 1;
                    const tx = leaderX + direction * (row + 1) * 35 * -1 + side * (row + 1) * 25;
                    const ty = leaderY + (row + 1) * 20;
                    // Steer toward target
                    const dx = tx - d.x, dy = ty - d.y;
                    d.vx += dx * 0.4 * dt;
                    d.vy += dy * 0.4 * dt;
                    d.vx *= 0.96; d.vy *= 0.96;
                });
            }
        };

        // Initial flock
        for (let i = 0; i < 6; i++) {
            setTimeout(() => spawnDove(rand(100, Engine.width - 100), rand(150, Engine.height - 250)), i * 400);
        }
    }

    // ──────────────────────────────────────────────────────────────────
    // THEME DISPATCH
    // ──────────────────────────────────────────────────────────────────

    const THEME_FUNCTIONS = {
        fireworks: themeFireworks,
        lanterns: themeLanterns,
        nature: themeNature,
        celebration: themeCelebration,
        spooky: themeSpooky,
        flags: themeFlags,
        doves: themeDoves,
    };

    // ──────────────────────────────────────────────────────────────────
    // BANNER + CLOCK DRIFT
    // ──────────────────────────────────────────────────────────────────

    function injectStyles(css) {
        let tag = document.getElementById(STYLE_TAG_ID);
        if (!tag) {
            tag = document.createElement('style');
            tag.id = STYLE_TAG_ID;
            document.head.appendChild(tag);
        }
        tag.textContent = css;
    }

    function showHolidayBanner(label, color) {
        let banner = document.getElementById('holiday-banner');
        if (banner) banner.remove();
        banner = document.createElement('div');
        banner.id = 'holiday-banner';
        banner.style.cssText = `
            position:fixed;top:20px;left:50%;transform:translateX(-50%) translateY(-10px);
            z-index:9999;padding:10px 22px;border-radius:999px;
            background:rgba(15,23,42,0.85);backdrop-filter:blur(12px);
            border:1px solid ${color}40;color:${color};
            font-family:'JetBrains Mono',monospace;font-size:11px;
            letter-spacing:0.15em;text-transform:uppercase;font-weight:700;
            box-shadow:0 0 24px ${color}30;
            opacity:0;pointer-events:none;
        `;
        banner.innerHTML = `<span style="margin-right:8px">✦</span>${label}<span style="margin-left:8px">✦</span>`;
        document.body.appendChild(banner);
        if (typeof gsap !== 'undefined') {
            gsap.to(banner, { opacity: 1, y: 0, duration: 0.8, delay: 0.5, ease: 'power2.out' });
            gsap.to(banner, { opacity: 0, duration: 1, delay: 6, ease: 'power2.in',
                              onComplete: () => banner.remove() });
        }
    }

    function themeColor(theme) {
        return ({
            fireworks: '#fbbf24', lanterns: '#fbbf24', nature: '#4ade80',
            celebration: '#a78bfa', spooky: '#f97316',
            flags: '#ef4444', doves: '#fbbf24',
        })[theme] || '#4ade80';
    }

    async function verifyClockOrSkip() {
        try {
            const resp = await fetch('https://qbgfduhsgrdfonxpqywu.supabase.co/rest/v1/', {
                method: 'HEAD',
                headers: { 'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFiZ2ZkdWhzZ3JkZm9ueHBxeXd1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjczNjQ0MzcsImV4cCI6MjA4Mjk0MDQzN30.0FGzq_Vg2oYwl8JZXBrAqNmqTBWUnzJTEAdgPap7up4' }
            });
            const serverDate = resp.headers.get('date');
            if (!serverDate) return true;
            const drift = Math.abs(new Date(serverDate).getTime() - Date.now());
            if (drift > 3600000) {
                console.warn('[HolidayEngine] Local clock drift > 1h. Server:', serverDate);
                return false;
            }
            return true;
        } catch (_) { return true; }
    }

    // ──────────────────────────────────────────────────────────────────
    // PUBLIC API
    // ──────────────────────────────────────────────────────────────────

    function start(forceHoliday) {
        stop();
        const id = forceHoliday || detectActiveHoliday();
        if (!id) return { active: null, theme: null };
        const cfg = HOLIDAYS[id];
        if (!cfg) return { active: null, theme: null };

        Engine.create();
        injectStyles('#holiday-canvas { will-change: transform; }');

        const spawnFn = THEME_FUNCTIONS[cfg.theme];
        if (spawnFn) {
            spawnFn();
            Engine.start();
        }

        showHolidayBanner(cfg.label, themeColor(cfg.theme));
        return { active: id, theme: cfg.theme, label: cfg.label };
    }

    function stop() {
        Choreo.clearAll();
        Engine.destroy();
        const style = document.getElementById(STYLE_TAG_ID);
        if (style) style.remove();
        const banner = document.getElementById('holiday-banner');
        if (banner) banner.remove();
    }

    function preview(holidayId) { return start(holidayId); }

    async function init() {
        // Skip the engine entirely for users who asked for reduced motion.
        // Holiday particles are pure decoration — there's no information
        // loss from not running the canvas.
        if (_prefersReducedMotion) return;
        if (document.readyState === 'loading') {
            await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
        }
        verifyClockOrSkip();

        // Don't celebrate on the landing page — the hero needs to land cold,
        // without "HAPPY EARTH DAY" floating over the title. Wait until the
        // landing element is gone (Alpine sets style.display=none when the
        // user clicks "INITIALIZE OPERATIONS", or it never renders for
        // returning visitors who skip landing).
        await waitForLandingDismissed();
        setTimeout(() => start(), 600);
    }

    function waitForLandingDismissed() {
        return new Promise(resolve => {
            // Note: do NOT use offsetParent — landing-page is position:fixed
            // which makes offsetParent always null even when visible.
            const isHidden = (el) => {
                if (!el) return true;
                if (el.style.display === 'none') return true;
                const cs = getComputedStyle(el);
                if (cs.display === 'none' || cs.visibility === 'hidden') return true;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) return true;
                return false;
            };

            const landing = document.getElementById('landing-page');
            if (isHidden(landing)) return resolve();

            // Watch for Alpine to drop display:none on the landing element.
            const observer = new MutationObserver(() => {
                if (isHidden(landing)) {
                    observer.disconnect();
                    resolve();
                }
            });
            observer.observe(landing, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });

            // Belt + suspenders: also poll on rAF in case Alpine swaps the
            // element rather than toggling display, or removes it from DOM.
            const poll = () => {
                if (!document.body.contains(landing) || isHidden(landing)) {
                    observer.disconnect();
                    resolve();
                    return;
                }
                requestAnimationFrame(poll);
            };
            requestAnimationFrame(poll);

            // Hard cap: if for any reason nothing fires, still spin up after
            // 60 s so the engine doesn't stay dormant forever.
            setTimeout(() => { observer.disconnect(); resolve(); }, 60000);
        });
    }

    init();

    window.HolidayEngine = {
        start, stop, preview,
        detectActive: detectActiveHoliday,
        getCairoDate, getHijriDate, copticOrthodoxEaster,
        _Engine: Engine,
    };
})();
