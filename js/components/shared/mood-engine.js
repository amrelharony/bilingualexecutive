/* ═══════════════════════════════════════════════════════════════
   HEURISTIC EMOTION ENGINE
   Infers a mood from time-of-day (Cairo), weather code, scroll
   velocity, and idle time. No webcam. Mood drives audio scales,
   GSAP easings, and particle palette.
   ═══════════════════════════════════════════════════════════════ */

document.addEventListener('alpine:init', () => {
    const VALID = ['warm', 'focused', 'playful', 'melancholy', 'intense'];

    Alpine.store('mood', {
        current: 'warm',
        override: null,
        _lastScrollY: 0,
        _lastScrollTs: 0,
        _scrollVel: 0,
        _idleSince: Date.now(),
        _listeners: [],
        _weatherCode: null,

        init() {
            try {
                const saved = localStorage.getItem('mood.override');
                if (saved && VALID.indexOf(saved) >= 0) {
                    this.override = saved;
                    this.current = saved;
                }
            } catch (_) {}

            const resetIdle = () => { this._idleSince = Date.now(); };
            window.addEventListener('pointermove', resetIdle, { passive: true });
            window.addEventListener('keydown', resetIdle);
            window.addEventListener('touchstart', resetIdle, { passive: true });

            window.addEventListener('scroll', () => {
                const now = performance.now();
                const dy = Math.abs(window.scrollY - this._lastScrollY);
                const dt = Math.max(1, now - this._lastScrollTs);
                this._scrollVel = this._scrollVel * 0.7 + (dy / dt) * 1000 * 0.3;
                this._lastScrollY = window.scrollY;
                this._lastScrollTs = now;
            }, { passive: true });

            window._setWeatherMood = (code) => {
                this._weatherCode = code;
                this._recompute();
            };

            // Run every 2s
            setInterval(() => this._recompute(), 2000);
            this._recompute();
        },

        set(m) {
            if (VALID.indexOf(m) < 0) return;
            this.override = m;
            try { localStorage.setItem('mood.override', m); } catch (_) {}
            this._emit(m);
        },

        clearOverride() {
            this.override = null;
            try { localStorage.removeItem('mood.override'); } catch (_) {}
            this._recompute();
        },

        onChange(cb) {
            if (typeof cb === 'function') this._listeners.push(cb);
        },

        _recompute() {
            if (this.override) {
                if (this.override !== this.current) this._emit(this.override);
                return;
            }

            let next = 'warm';
            const now = Date.now();
            const idleSec = (now - this._idleSince) / 1000;

            let hour = new Date().getHours();
            let weekday = new Date().getDay();
            try {
                const parts = new Intl.DateTimeFormat('en-US', {
                    timeZone: 'Africa/Cairo',
                    hour: '2-digit', hour12: false, weekday: 'short'
                }).formatToParts(new Date());
                const h = parts.find(p => p.type === 'hour');
                const w = parts.find(p => p.type === 'weekday');
                if (h) hour = parseInt(h.value, 10);
                if (w) {
                    const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
                    if (map[w.value] != null) weekday = map[w.value];
                }
            } catch (_) {}

            const code = this._weatherCode;
            if (code != null) {
                if (code >= 95) next = 'intense';
                else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) next = 'melancholy';
                else if (code >= 71 && code <= 77) next = 'playful';
                else if (code >= 0 && code <= 3) next = 'warm';
            }

            if (this._scrollVel > 2000) next = 'intense';
            else if (idleSec > 120) next = 'melancholy';
            else if (hour >= 9 && hour < 17 && weekday >= 1 && weekday <= 4) {
                if (next === 'warm') next = 'focused';
            } else if (hour >= 22 || hour < 6) {
                if (next !== 'intense') next = 'melancholy';
            }

            if (next !== this.current) this._emit(next);
        },

        _emit(next) {
            const prev = this.current;
            this.current = next;
            try {
                window.dispatchEvent(new CustomEvent('moodchange', {
                    detail: { from: prev, to: next }
                }));
            } catch (_) {}
            this._listeners.forEach(fn => { try { fn(next, prev); } catch (_) {} });
        },
    });

    Alpine.store('mood').init();
});
