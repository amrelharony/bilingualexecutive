/* ═══════════════════════════════════════════════════════════════
   AMBIENT PARTICLE BACKGROUND — interactive, theme-aware, subtle.
   ═══════════════════════════════════════════════════════════════
   Replaces the fluid sim (#fluid-bg) and the older mood-palette
   particles. One canvas, one engine, two interaction modes:

     • Desktop  → mouse hover. Particles within `INTERACT_RADIUS`
                  drift gently TOWARD the cursor (attraction, not
                  repulsion — feels like pieces being noticed,
                  not blown away).

     • Mobile   → touch + proximity. While a finger is down, the
                  same attraction applies to the touch point. On
                  touch-end the cursor "lingers" for 600 ms and
                  fades out so the effect doesn't snap to nothing.
                  deviceorientation is also wired so tilting the
                  phone produces a faint ambient drift.

   Theme-aware colors:
     The canvas reads `--ambient-particle-rgb` from :root every
     ~1 s (cheap getComputedStyle), so dark/light theme changes are
     reflected without restarting the engine. Falls back to a
     conservative slate.

   Performance:
     • DPR capped at 1.5 (lower-power devices: 1.0).
     • 55 particles desktop, 32 mobile.
     • Pauses on document.hidden.
     • Pauses while landing-page is visible (same gate as holiday
       engine — keeps the hero pristine).
     • Skips entirely on prefers-reduced-motion.
   ═══════════════════════════════════════════════════════════════ */

(function () {
    'use strict';

    // ── Capability detection ────────────────────────────────────────
    const _isMobileUA = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const _isLowPower = (navigator.hardwareConcurrency || 4) <= 4 || _isMobileUA;
    const _hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    function reducedMotion() {
        try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
        catch (_) { return false; }
    }

    // ── Tunables ────────────────────────────────────────────────────
    const CONFIG = {
        COUNT_DESKTOP: 55,
        COUNT_MOBILE:  32,
        DPR_CAP:       _isLowPower ? 1.0 : 1.5,

        // Particle physics
        SPEED:           0.10,      // base initial velocity scale
        DAMPING:         0.97,      // velocity bleed per frame
        BASE_RADIUS:     [1.0, 2.2],// min/max particle radius (CSS px)

        // Interaction
        INTERACT_RADIUS: _hasTouch ? 110 : 140,  // CSS px
        ATTRACT_STRENGTH: 0.0028,    // pull per frame, scales with 1/d

        // Constellation
        LINK_DIST:        90,        // CSS px
        LINK_ALPHA_MAX:   0.10,      // max alpha for connecting lines

        // Cursor lingering on touch end
        CURSOR_LINGER_MS: 600,

        // Visual — always-visible floor. Going lower (e.g. 0.20) makes the
        // dots disappear at breath trough and the user perceives them as
        // hidden, even though the engine is drawing them.
        DOT_ALPHA_RANGE: [0.55, 0.85],
    };

    // ── Theme color reader ──────────────────────────────────────────
    // Falls back to slate-400 if the CSS var isn't set.
    let cachedTheme = { r: 148, g: 163, b: 184 };
    let cachedThemeAt = 0;

    function readThemeColor() {
        const now = performance.now();
        if (now - cachedThemeAt < 800) return cachedTheme;  // throttle
        cachedThemeAt = now;
        try {
            const v = getComputedStyle(document.documentElement)
                .getPropertyValue('--ambient-particle-rgb').trim();
            if (v) {
                const parts = v.split(',').map(n => parseFloat(n));
                if (parts.length === 3 && parts.every(n => !isNaN(n))) {
                    cachedTheme = { r: parts[0], g: parts[1], b: parts[2] };
                    return cachedTheme;
                }
            }
            // Fallback: pick based on data-theme
            const isLight = document.documentElement.getAttribute('data-theme') === 'light';
            cachedTheme = isLight
                ? { r: 71,  g: 85,  b: 105 }   // slate-600 — dark dots on light bg
                : { r: 148, g: 163, b: 184 };  // slate-400 — light dots on dark bg
        } catch (_) { /* keep cached */ }
        return cachedTheme;
    }

    // ── Landing-page gate (same as holiday-engine) ──────────────────
    function isHidden(el) {
        if (!el) return true;
        if (el.style.display === 'none') return true;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return true;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return true;
        return false;
    }

    function waitForLandingDismissed() {
        return new Promise(resolve => {
            const landing = document.getElementById('landing-page');
            if (isHidden(landing)) return resolve();
            const observer = new MutationObserver(() => {
                if (isHidden(landing)) { observer.disconnect(); resolve(); }
            });
            observer.observe(landing, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
            const poll = () => {
                if (!document.body.contains(landing) || isHidden(landing)) {
                    observer.disconnect();
                    resolve();
                    return;
                }
                requestAnimationFrame(poll);
            };
            requestAnimationFrame(poll);
            setTimeout(() => { observer.disconnect(); resolve(); }, 60000);
        });
    }

    // ── Engine ──────────────────────────────────────────────────────
    async function start() {
        if (reducedMotion()) return;
        await waitForLandingDismissed();

        // Get or create the canvas
        let canvas = document.getElementById('particle-bg');
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.id = 'particle-bg';
            canvas.setAttribute('aria-hidden', 'true');
            document.body.insertBefore(canvas, document.body.firstChild);
        }
        // Sit BEHIND content. Theme-aware opacity + z-index are set in
        // styles.css under #particle-bg. We only need to ensure the
        // dimensions and pointer behavior here; CSS wins on the rest.
        canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;';

        const dpr = Math.min(window.devicePixelRatio || 1, CONFIG.DPR_CAP);
        const ctx = canvas.getContext('2d', { alpha: true });
        if (!ctx) return;

        let W = 0, H = 0;
        function size() {
            W = window.innerWidth;
            H = window.innerHeight;
            canvas.width  = Math.floor(W * dpr);
            canvas.height = Math.floor(H * dpr);
            // Coordinate system in CSS pixels — physics is DPR-agnostic.
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        size();

        // Seed particles
        const N = _isLowPower ? CONFIG.COUNT_MOBILE : CONFIG.COUNT_DESKTOP;
        const particles = [];
        const [rMin, rMax] = CONFIG.BASE_RADIUS;
        for (let i = 0; i < N; i++) {
            particles.push({
                x:    Math.random() * W,
                y:    Math.random() * H,
                vx:  (Math.random() - 0.5) * CONFIG.SPEED * 2,
                vy:  (Math.random() - 0.5) * CONFIG.SPEED * 2,
                r:    rMin + Math.random() * (rMax - rMin),
                phase: Math.random() * Math.PI * 2,
                phaseSpeed: 0.008 + Math.random() * 0.012,
            });
        }

        // Cursor / touch tracking
        const cursor = {
            x: -9999, y: -9999,
            active: false,
            // For touch-end linger
            fadeAt: 0,
        };

        function setCursor(x, y) {
            cursor.x = x; cursor.y = y;
            cursor.active = true;
            cursor.fadeAt = 0;
        }
        function deactivateCursor(immediate) {
            if (immediate) {
                cursor.active = false;
                cursor.x = -9999; cursor.y = -9999;
            } else {
                cursor.fadeAt = performance.now() + CONFIG.CURSOR_LINGER_MS;
            }
        }

        // ── Mouse (desktop) ─────────────────────────────────────────
        if (!_hasTouch) {
            window.addEventListener('mousemove', (e) => setCursor(e.clientX, e.clientY), { passive: true });
            window.addEventListener('mouseleave', () => deactivateCursor(true));
        }

        // ── Touch (mobile) ──────────────────────────────────────────
        if (_hasTouch) {
            const onTouch = (e) => {
                if (e.touches && e.touches.length) {
                    setCursor(e.touches[0].clientX, e.touches[0].clientY);
                }
            };
            window.addEventListener('touchstart', onTouch, { passive: true });
            window.addEventListener('touchmove',  onTouch, { passive: true });
            window.addEventListener('touchend',   () => deactivateCursor(false),  { passive: true });
            window.addEventListener('touchcancel',() => deactivateCursor(true),   { passive: true });
        }

        // ── Ambient tilt (mobile only) ──────────────────────────────
        const tilt = { gx: 0, gy: 0 };
        if (_hasTouch && 'DeviceOrientationEvent' in window) {
            window.addEventListener('deviceorientation', (e) => {
                if (typeof e.gamma !== 'number' || typeof e.beta !== 'number') return;
                // Normalize to small drift contribution
                tilt.gx = Math.max(-1, Math.min(1, e.gamma / 45)) * 0.015;
                tilt.gy = Math.max(-1, Math.min(1, e.beta  / 45)) * 0.015;
            }, { passive: true });
        }

        // ── Resize ──────────────────────────────────────────────────
        let resizeTimer = null;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(size, 120);
        });

        // ── Visibility pause ────────────────────────────────────────
        let rafId = 0;
        let running = true;
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                if (rafId) cancelAnimationFrame(rafId);
                rafId = 0;
            } else if (running && !rafId) {
                rafId = requestAnimationFrame(loop);
            }
        });

        // ── Render loop ─────────────────────────────────────────────
        function loop() {
            if (!running) return;
            if (document.hidden) { rafId = 0; return; }

            // Cursor linger expiry
            if (cursor.fadeAt && performance.now() > cursor.fadeAt) {
                cursor.active = false;
                cursor.x = -9999; cursor.y = -9999;
                cursor.fadeAt = 0;
            }

            const theme = readThemeColor();
            const colorRGB = `${theme.r|0}, ${theme.g|0}, ${theme.b|0}`;

            ctx.clearRect(0, 0, W, H);

            const R  = CONFIG.INTERACT_RADIUS;
            const R2 = R * R;
            const LD  = CONFIG.LINK_DIST;
            const LD2 = LD * LD;

            // Update + draw dots
            for (let i = 0; i < N; i++) {
                const p = particles[i];

                // Cursor attraction (gentle pull)
                if (cursor.active) {
                    const dx = cursor.x - p.x;
                    const dy = cursor.y - p.y;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < R2 && d2 > 1) {
                        const d = Math.sqrt(d2);
                        // Linear falloff so close particles get pulled, far ones barely move.
                        const f = (1 - d / R) * CONFIG.ATTRACT_STRENGTH * 60;
                        p.vx += (dx / d) * f;
                        p.vy += (dy / d) * f;
                    }
                }

                // Ambient tilt drift
                p.vx += tilt.gx;
                p.vy += tilt.gy;

                // Integrate
                p.x += p.vx;
                p.y += p.vy;
                p.vx *= CONFIG.DAMPING;
                p.vy *= CONFIG.DAMPING;

                // Wrap
                if (p.x < -10) p.x = W + 10;
                else if (p.x > W + 10) p.x = -10;
                if (p.y < -10) p.y = H + 10;
                else if (p.y > H + 10) p.y = -10;

                // Breath alpha
                p.phase += p.phaseSpeed;
                const [aMin, aMax] = CONFIG.DOT_ALPHA_RANGE;
                let a = aMin + (aMax - aMin) * (0.5 + 0.5 * Math.sin(p.phase));

                // Highlight particles inside the interaction radius
                if (cursor.active) {
                    const dx = cursor.x - p.x;
                    const dy = cursor.y - p.y;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < R2) {
                        const t = 1 - Math.sqrt(d2) / R;
                        a = Math.min(0.85, a + t * 0.4);
                    }
                }

                ctx.fillStyle = `rgba(${colorRGB}, ${a.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fill();
            }

            // Constellation lines (only for nearby pairs)
            ctx.lineWidth = 1;
            for (let i = 0; i < N; i++) {
                const a = particles[i];
                for (let j = i + 1; j < N; j++) {
                    const b = particles[j];
                    const dx = a.x - b.x;
                    const dy = a.y - b.y;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < LD2) {
                        const t = 1 - Math.sqrt(d2) / LD;
                        const la = (t * CONFIG.LINK_ALPHA_MAX).toFixed(3);
                        ctx.strokeStyle = `rgba(${colorRGB}, ${la})`;
                        ctx.beginPath();
                        ctx.moveTo(a.x, a.y);
                        ctx.lineTo(b.x, b.y);
                        ctx.stroke();
                    }
                }
            }

            rafId = requestAnimationFrame(loop);
        }

        rafId = requestAnimationFrame(loop);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
