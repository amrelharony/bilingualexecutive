/* ═══════════════════════════════════════════════════════════════
   LIVE CAIRO WEATHER & TIME-OF-DAY MATRIX (F3 — Ultra Revamp)
   Single network authority. Fetches:
     • Open-Meteo forecast (current + 6h hourly + UV + humidity + visibility)
     • Open-Meteo air-quality (PM10 / PM2.5 / dust)
   Hides chip silently on forecast failure. AQ failure → aq=null
   (never falls back to stale — a 6h-old dust reading is worse than none).

   Contracts:
     • Writes Alpine store `weather`.
     • Fans out full sensor bundle to subscribers via onUpdate(cb).
     • Keeps calling window._setWeatherMood(code) for mood-engine.
   ═══════════════════════════════════════════════════════════════ */

document.addEventListener('alpine:init', () => {
    const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
        + '?latitude=30.0444&longitude=31.2357'
        + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,'
        + 'weather_code,wind_speed_10m,uv_index,visibility,is_day'
        + '&hourly=temperature_2m,weather_code,precipitation_probability'
        + '&daily=sunset'
        + '&forecast_days=1'
        + '&timezone=Africa%2FCairo';

    const AQ_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
        + '?latitude=30.0444&longitude=31.2357'
        + '&current=pm10,pm2_5,dust'
        + '&hourly=pm10'
        + '&forecast_days=1'
        + '&timezone=Africa%2FCairo';

    function wmoMap(code, isDay) {
        const night = isDay === 0 || isDay === false;
        if (code === 0) {
            return night
                ? { icon: 'fa-solid fa-moon',      color: '#cbd5e1' }
                : { icon: 'fa-solid fa-sun',       color: '#fbbf24' };
        }
        if (code >= 1 && code <= 3) {
            return night
                ? { icon: 'fa-solid fa-cloud-moon', color: '#94a3b8' }
                : { icon: 'fa-solid fa-cloud-sun',  color: '#94a3b8' };
        }
        if (code === 45 || code === 48)     return { icon: 'fa-solid fa-smog',                 color: '#64748b' };
        if (code >= 51 && code <= 67)       return { icon: 'fa-solid fa-cloud-rain',           color: '#60a5fa' };
        if (code >= 71 && code <= 77)       return { icon: 'fa-solid fa-snowflake',            color: '#e0f2fe' };
        if (code >= 80 && code <= 82)       return { icon: 'fa-solid fa-cloud-showers-heavy',  color: '#3b82f6' };
        if (code >= 95 && code <= 99)       return { icon: 'fa-solid fa-bolt',                 color: '#a78bfa' };
        return { icon: 'fa-solid fa-cloud', color: '#94a3b8' };
    }

    function baseStatusLabel() {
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
        if (weekday === 5 || weekday === 6) return 'WEEKEND MODE';
        if (hour >= 9 && hour < 17 && weekday >= 1 && weekday <= 4) return 'BUILDING FINTECH';
        return 'LATE SHIFT';
    }

    async function fetchJSON(url, ms) {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), ms);
        try {
            const res = await fetch(url, { signal: ctrl.signal });
            if (!res.ok) throw new Error('bad status ' + res.status);
            return await res.json();
        } finally {
            clearTimeout(t);
        }
    }

    // Open-Meteo sends wall time in the requested zone and its UTC offset in seconds.
    // The offset comes from the response so Cairo's seasonal time changes are respected.
    function cairoTimestamp(local, offset) {
        if (!local || !Number.isFinite(offset)) return null;
        const stamp = Date.parse(local + 'Z') - offset * 1000;
        return Number.isFinite(stamp) ? stamp : null;
    }
    function readingTime(payload, maxAge) {
        const stamp = cairoTimestamp(payload?.current?.time, payload?.utc_offset_seconds);
        if (stamp === null) return null;
        const age = Date.now() - stamp;
        return age >= -15 * 60000 && age < maxAge ? stamp : null;
    }

    // The background and office keep their original Cairo reference. Amr's
    // own scenes can follow the visitor, without prompting for GPS. The
    // same-origin endpoint returns only the weather, never a location.
    async function nearbyWeather() {
        if (!window.location || window.navigator?.onLine === false ||
            window.navigator?.connection?.saveData || window.safeStorage?.get('amr-page-visible') === 'false') return null;
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 6500);
        try {
            const response = await fetch('/api/amr-weather', {
                signal:ctrl.signal, cache:'no-store', mode:'same-origin', credentials:'omit', referrerPolicy:'no-referrer'
            });
            if (response.status !== 200) return null;
            const data = await response.json();
            if (!Number.isFinite(data?.observedAt) || data.observedAt > Date.now() + 900000 ||
                Date.now() - data.observedAt >= 7200000 || !Number.isFinite(data.tempC) ||
                !Number.isInteger(data.code) || data.code < 0 || data.code > 99) return null;
            return { ...data, ready:true, local:true, icon:wmoMap(data.code, data.isDay).icon };
        } catch { return null; }
        finally { clearTimeout(timer); }
    }

    Alpine.store('weather', {
        nearby:null,
        _nearbyPending:false,
        get companionWeather() {
            if (this.nearby) return this.nearby;
            if (this._nearbyPending || !this.ready || Intl.DateTimeFormat().resolvedOptions().timeZone !== 'Africa/Cairo') return null;
            const { ready, observedAt, code, tempC, apparentC, windKph, isDay, sunsetAt, icon } = this;
            return { ready, observedAt, code, tempC, apparentC, windKph, isDay, sunsetAt, icon, dust:this.aq?.dust };
        },
        ready: false,
        observedAt: null,
        sunsetAt: null,
        tempC: null,
        apparentC: null,
        humidity: null,
        code: null,
        windKph: null,
        uv: null,
        visibility: null,
        isDay: null,
        icon: 'fa-solid fa-cloud',
        color: '#94a3b8',
        statusLabel: baseStatusLabel(),
        contextualStatus: baseStatusLabel(),
        trendArrow: '→',
        aq: null,
        hourly: null,
        sensors: null,
        _subscribers: [],
        _timer: null,
        _lastRequest: 0,
        _requestId: 0,

        init() {
            if (this._timer !== null) return;
            this.refresh();
            const refreshWhenDue = () => {
                const age = Date.now() - this._lastRequest;
                if (!document.hidden && age >= (this.ready ? 3600000 : 300000)) this.refresh();
            };
            this._timer = setInterval(refreshWhenDue, 5 * 60 * 1000);
            document.addEventListener('visibilitychange', refreshWhenDue);
            window.addEventListener('online', () => {
                if (!document.hidden && (!this.ready || !this.nearby)) this.refresh();
            });
            setInterval(() => {
                this.statusLabel = baseStatusLabel();
                if (!this.contextualStatus) this.contextualStatus = this.statusLabel;
            }, 60 * 1000);
        },

        onUpdate(cb) {
            if (typeof cb === 'function') this._subscribers.push(cb);
            if (this.sensors) {
                try { cb(this.sensors); } catch (_) {}
            }
        },

        async refresh() {
            const request = ++this._requestId;
            this._lastRequest = Date.now();
            // Don't play a Cairo pose and immediately replace it when the
            // visitor forecast arrives a few milliseconds later.
            this._nearbyPending = !this.nearby && !this.ready;
            nearbyWeather().then(reading => {
                if (request !== this._requestId) return;
                this.nearby = reading;
                this._nearbyPending = false;
            });
            let forecast;
            try {
                forecast = await fetchJSON(FORECAST_URL, 6000);
                if (request !== this._requestId) return;
                const c = forecast && forecast.current;
                const observedAt = readingTime(forecast, 2 * 3600000);
                if (observedAt === null || !Number.isFinite(c?.temperature_2m) || !Number.isInteger(c.weather_code)) throw new Error('incomplete or expired current weather');

                this.observedAt = observedAt;
                this.sunsetAt = cairoTimestamp(forecast.daily?.sunset?.[0], forecast.utc_offset_seconds);
                this.aq = null;
                this.tempC      = Math.round(c.temperature_2m);
                this.apparentC  = c.apparent_temperature != null ? Math.round(c.apparent_temperature) : this.tempC;
                this.humidity   = c.relative_humidity_2m != null ? Math.round(c.relative_humidity_2m) : null;
                this.code       = c.weather_code;
                this.windKph    = Number.isFinite(c.wind_speed_10m) ? Math.round(c.wind_speed_10m) : null;
                this.uv         = c.uv_index != null ? c.uv_index : null;
                this.visibility = c.visibility != null ? c.visibility : null;
                this.isDay      = c.is_day;
                this.hourly     = forecast.hourly || null;

                const m = wmoMap(this.code, this.isDay);
                this.icon = m.icon;
                this.color = m.color;
                if (this.tempC < 5)  this.color = '#60a5fa';
                if (this.tempC > 35) this.color = '#ef4444';

                this.trendArrow = this._computeTrend(c.time);
                this.statusLabel = baseStatusLabel();
                this.ready = true;

                if (typeof window._setWeatherMood === 'function') {
                    window._setWeatherMood(this.code);
                }
            } catch (e) {
                if (request !== this._requestId) return;
                this.ready = false;
                this.observedAt = null;
                this.sunsetAt = null;
                this.aq = null;
                this.sensors = null;
                return;
            }

            // AQ is best-effort. Never stale.
            try {
                const aq = await fetchJSON(AQ_URL, 6000);
                if (request !== this._requestId) return;
                const ac = aq && aq.current;
                if (!ac || readingTime(aq, 3 * 3600000) === null) throw new Error('no current air quality');
                this.aq = {
                    pm10: ac.pm10 != null ? Math.round(ac.pm10) : null,
                    pm25: ac.pm2_5 != null ? Math.round(ac.pm2_5) : null,
                    dust: ac.dust != null ? Math.round(ac.dust) : null,
                    hourlyPm10: (aq.hourly && aq.hourly.pm10) || null,
                    hourlyTime: (aq.hourly && aq.hourly.time) || null,
                };
            } catch (_) {
                if (request !== this._requestId) return;
                this.aq = null;
            }

            this.sensors = this._buildSensors();
            this._fanOut();
        },

        _computeTrend(cairoTime) {
            try {
                if (!this.hourly || !this.hourly.time || !this.hourly.temperature_2m) return '→';
                const nowIso = cairoTime.slice(0, 13);
                let idx = this.hourly.time.findIndex(t => t.slice(0, 13) >= nowIso);
                if (idx < 0) idx = 0;
                const future = this.hourly.temperature_2m[idx + 3];
                if (future == null) return '→';
                const delta = future - this.tempC;
                if (delta >= 2) return '↑';
                if (delta <= -2) return '↓';
                return '→';
            } catch (_) { return '→'; }
        },

        _buildSensors() {
            return {
                tempC: this.tempC,
                apparentC: this.apparentC,
                humidity: this.humidity,
                wmo: this.code,
                windKph: this.windKph,
                uv: this.uv,
                visibility: this.visibility,
                hourly: this.hourly,
                aq: this.aq,
                now: new Date(),
            };
        },

        _fanOut() {
            for (const cb of this._subscribers) {
                try { cb(this.sensors); } catch (e) { console.warn('[weather] subscriber failed', e); }
            }
        },
    });

    Alpine.store('weather').init();
});
