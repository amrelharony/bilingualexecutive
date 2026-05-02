/* ═══════════════════════════════════════════════════════════════
   WEATHER AMBIENCE — second canvas, z-index -1 above #particle-bg
   Four renderers: rain streaks, dust motes, sun flares, heat
   shimmer. Short-lived + state-dependent, so main-thread RAF
   is simpler than a worker. Capped at 200 particles total.

   Renderer triggers (from sensor bundle, fan-out'd by weather-engine):
     • rain     — WMO 51–67 or 80–82
     • dust     — WMO 45 / 48 or aq.pm10 > 100
     • sunflare — WMO 0–3 with uv > 7
     • shimmer  — apparent_temp > 38°C and viewport ≥ 768px

   Debug: append ?debug=1 to the URL and call
     window._weatherDebugForce({ wmo:63 }) or { apparent:42 }
   to force a renderer state without waiting for real weather.
   ═══════════════════════════════════════════════════════════════ */

(function () {
    'use strict';

    if (typeof window === 'undefined') return;

    const reducedMotion = () => {
        try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
        catch (_) { return false; }
    };

    const isDebug = (() => {
        try { return new URLSearchParams(location.search).has('debug'); }
        catch (_) { return false; }
    })();

    const MAX_TOTAL = 200;

    let canvas, ctx, dpr = 1;
    let w = 0, h = 0;
    let rafId = null;
    let fallbackId = null;
    let fallbackArmed = false;
    let lastTs = 0;
    let state = {
        rain: [],
        dust: [],
        flare: null,        // { intensity }
        shimmer: false,
        windKph: 0,
        wmo: null,
        apparent: null,
        uv: 0,
        pm10: null,
        hidden: false,
    };

    // ----- setup ------------------------------------------------------------

    function acquireCanvas() {
        canvas = document.getElementById('weather-ambience');
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.id = 'weather-ambience';
            canvas.setAttribute('aria-hidden', 'true');
            document.body.appendChild(canvas);
        }
        ctx = canvas.getContext('2d');
        resize();
    }

    function resize() {
        if (!canvas) return;
        dpr = Math.min(2, window.devicePixelRatio || 1);
        w = Math.floor(window.innerWidth * dpr);
        h = Math.floor(window.innerHeight * dpr);
        canvas.width = w;
        canvas.height = h;
    }

    // ----- renderers --------------------------------------------------------

    function seedRain(intensity) {
        const target = Math.min(140, Math.floor(80 * intensity));
        while (state.rain.length < target) {
            state.rain.push({
                x: Math.random() * w,
                y: Math.random() * h,
                len: 10 + Math.random() * 18,
                speed: 7 + Math.random() * 9,
                alpha: 0.25 + Math.random() * 0.45,
            });
        }
        if (state.rain.length > target) state.rain.length = target;
    }

    function drawRain(dt) {
        if (!state.rain.length) return;
        const wind = (state.windKph / 30) * dpr * 2;
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 197, 253, 0.55)';
        ctx.lineCap = 'round';
        ctx.lineWidth = 1.1 * dpr;
        for (const p of state.rain) {
            p.x += wind * (dt / 16.67);
            p.y += p.speed * (dt / 16.67) * dpr;
            if (p.y > h + 20) { p.y = -20; p.x = Math.random() * w; }
            if (p.x > w + 20) p.x = -20;
            ctx.globalAlpha = p.alpha;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - wind * 2, p.y - p.len * dpr);
            ctx.stroke();
        }
        ctx.restore();
    }

    function seedDust(intensity) {
        const target = Math.min(60, Math.floor(40 * intensity));
        while (state.dust.length < target) {
            state.dust.push({
                x: Math.random() * w,
                y: Math.random() * h,
                r: (1 + Math.random() * 2.2) * dpr,
                vx: (Math.random() - 0.5) * 0.4,
                vy: (Math.random() - 0.5) * 0.2,
                phase: Math.random() * Math.PI * 2,
                alpha: 0.15 + Math.random() * 0.35,
            });
        }
        if (state.dust.length > target) state.dust.length = target;
    }

    function drawDust(dt) {
        if (!state.dust.length) return;
        ctx.save();
        ctx.fillStyle = 'rgba(202, 138, 4, 1)';
        for (const p of state.dust) {
            p.phase += dt * 0.0008;
            p.x += (p.vx + Math.sin(p.phase) * 0.3) * (dt / 16.67) * dpr;
            p.y += (p.vy + Math.cos(p.phase * 0.7) * 0.2) * (dt / 16.67) * dpr;
            if (p.x < -10) p.x = w + 10;
            if (p.x > w + 10) p.x = -10;
            if (p.y < -10) p.y = h + 10;
            if (p.y > h + 10) p.y = -10;
            ctx.globalAlpha = p.alpha;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    function drawFlare(ts) {
        if (!state.flare) return;
        const cx = w * 0.82;
        const cy = h * 0.18;
        const pulse = 0.85 + 0.15 * Math.sin(ts * 0.0008);
        const radius = Math.min(w, h) * 0.45 * pulse;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        const alpha = 0.25 * state.flare.intensity;
        grad.addColorStop(0, `rgba(253, 224, 71, ${alpha})`);
        grad.addColorStop(0.5, `rgba(251, 146, 60, ${alpha * 0.5})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
    }

    function drawShimmer(ts) {
        if (!state.shimmer) return;
        if (window.innerWidth < 768) return;
        // Subtle sinusoidal horizontal warp at the horizon band.
        const bandY = h * 0.72;
        const bandH = h * 0.12;
        ctx.save();
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = 'rgba(253, 186, 116, 1)';
        for (let y = 0; y < bandH; y += 2 * dpr) {
            const offset = Math.sin((y * 0.05) + ts * 0.003) * 3 * dpr;
            ctx.fillRect(offset, bandY + y, w, 1);
        }
        ctx.restore();
    }

    // ----- tick -------------------------------------------------------------

    function tick(ts) {
        if (state.hidden) { if (!fallbackId) schedule(); return; }
        const dt = Math.min(48, ts - (lastTs || ts));
        lastTs = ts;
        ctx.clearRect(0, 0, w, h);

        drawFlare(ts);
        drawDust(dt);
        drawRain(dt);
        drawShimmer(ts);

        if (!fallbackId) schedule();
    }

    function schedule() {
        if (rafId != null || fallbackId != null) return;
        rafId = requestAnimationFrame((ts) => {
            rafId = null;
            fallbackArmed = true;
            tick(ts);
        });
        // If RAF doesn't fire within 600ms (tab hidden, throttled, or headless
        // preview), switch to a setInterval fallback so the loop still advances.
        if (!fallbackArmed) {
            setTimeout(() => {
                if (rafId != null && !fallbackArmed) {
                    cancelAnimationFrame(rafId);
                    rafId = null;
                    startFallback();
                }
            }, 600);
        }
    }

    function startFallback() {
        if (fallbackId != null) return;
        fallbackId = setInterval(() => tick(performance.now()), 33);
    }

    // ----- state derivation from sensors -----------------------------------

    function applySensors(sensors) {
        sensors = sensors || {};
        state.windKph = sensors.windKph || 0;
        state.wmo = sensors.wmo ?? null;
        state.apparent = sensors.apparentC ?? null;
        state.uv = sensors.uv || 0;
        state.pm10 = (sensors.aq && sensors.aq.pm10) ?? null;
        deriveRenderers();
    }

    function deriveRenderers() {
        const wmo = state.wmo;
        const isRain = (wmo >= 51 && wmo <= 67) || (wmo >= 80 && wmo <= 82);
        const isDust = (wmo === 45 || wmo === 48) || (state.pm10 != null && state.pm10 > 100);
        const isClear = wmo != null && wmo >= 0 && wmo <= 3 && state.uv > 7;
        const isShimmer = state.apparent != null && state.apparent > 38;

        if (isRain) {
            const stormBoost = (wmo >= 80 && wmo <= 82) ? 1.4 : 1.0;
            const codeBoost = wmo >= 63 ? 1.2 : 1.0;
            seedRain(Math.min(1.5, stormBoost * codeBoost));
        } else {
            state.rain.length = 0;
        }

        if (isDust) {
            const intensity = state.pm10 != null ? Math.min(1.5, state.pm10 / 150) : 1;
            seedDust(intensity);
        } else {
            state.dust.length = 0;
        }

        if (isClear) {
            state.flare = { intensity: Math.min(1, state.uv / 10) };
        } else {
            state.flare = null;
        }

        state.shimmer = isShimmer;

        // Enforce total cap.
        const total = state.rain.length + state.dust.length;
        if (total > MAX_TOTAL) {
            const over = total - MAX_TOTAL;
            if (state.dust.length > over) state.dust.length -= over;
            else {
                state.rain.length = Math.max(0, state.rain.length - over);
            }
        }
    }

    // ----- wiring -----------------------------------------------------------

    function boot() {
        if (reducedMotion()) return;
        acquireCanvas();

        window.addEventListener('resize', resize, { passive: true });
        document.addEventListener('visibilitychange', () => {
            state.hidden = document.hidden;
            if (!state.hidden) schedule();
        });

        function wireStore() {
            if (!window.Alpine || !Alpine.store('weather')) return false;
            const wx = Alpine.store('weather');
            wx.onUpdate(applySensors);
            return true;
        }
        if (!wireStore()) {
            document.addEventListener('alpine:init', () => {
                // alpine:init fires before our store exists, so wait one tick.
                setTimeout(wireStore, 0);
            });
            // Final fallback poll.
            let tries = 0;
            const poll = setInterval(() => {
                tries++;
                if (wireStore() || tries > 20) clearInterval(poll);
            }, 500);
        }

        schedule();
    }

    // Boot after DOM is interactive.
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }

    // Debug helper — gated by ?debug=1
    if (isDebug) {
        window._weatherDebugForce = (patch) => {
            const merged = Object.assign({
                windKph: 10, wmo: 0, apparentC: 28, uv: 5, aq: { pm10: 30 },
            }, patch || {});
            applySensors(merged);
            console.log('[weather-ambience] forced', merged);
        };
    }
})();
