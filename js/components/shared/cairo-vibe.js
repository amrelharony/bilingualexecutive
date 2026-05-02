/* ═══════════════════════════════════════════════════════════════
   CAIRO VIBE — the brain
   Derives a 5-axis vibe vector (warmth / clarity / calm / radiance
   / reverence) from the full sensor bundle, ranks a contextual
   status label, writes CSS custom properties on :root, and
   (when webcam is inactive) overrides the particle palette.

   Palette authority contract:
     • Webcam GRANTED + active → vibe writes only --cairo-* vars.
     • Webcam otherwise        → vibe also writes --cairo-particle-rgb
                                  so the ambient particles track the
                                  Cairo weather instead of mood alone.
   This contract prevents mood-engine and vibe-engine from fighting
   silently over the particle color.

   Exposes: window.CairoVibe.{ compute, rankStatus, apply }
   ═══════════════════════════════════════════════════════════════ */

(function () {
    'use strict';

    // ----- utilities --------------------------------------------------------

    const clamp01 = x => Math.max(0, Math.min(1, x));
    const lerp = (a, b, t) => a + (b - a) * t;

    function cairoDateParts(date) {
        try {
            const parts = new Intl.DateTimeFormat('en-US', {
                timeZone: 'Africa/Cairo',
                hour: '2-digit', minute: '2-digit',
                hour12: false, weekday: 'short'
            }).formatToParts(date);
            const h = parts.find(p => p.type === 'hour');
            const m = parts.find(p => p.type === 'minute');
            const w = parts.find(p => p.type === 'weekday');
            const hour = h ? parseInt(h.value, 10) : date.getHours();
            const minute = m ? parseInt(m.value, 10) : date.getMinutes();
            const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
            const weekday = w && map[w.value] != null ? map[w.value] : date.getDay();
            return { hour, minute, weekday };
        } catch (_) {
            return { hour: date.getHours(), minute: date.getMinutes(), weekday: date.getDay() };
        }
    }

    function cairoIsoDate(date) {
        try {
            const p = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Africa/Cairo',
                year: 'numeric', month: '2-digit', day: '2-digit'
            }).formatToParts(date);
            const y = p.find(x => x.type === 'year').value;
            const m = p.find(x => x.type === 'month').value;
            const d = p.find(x => x.type === 'day').value;
            return `${y}-${m}-${d}`;
        } catch (_) {
            return date.toISOString().slice(0, 10);
        }
    }

    // ----- Egyptian holidays ------------------------------------------------
    // Fixed Gregorian dates (Egyptian national + Coptic Christmas)
    const FIXED_HOLIDAYS = [
        { m: 1,  d: 1,  name: 'NEW YEAR'            },
        { m: 1,  d: 7,  name: 'COPTIC CHRISTMAS'    },
        { m: 1,  d: 25, name: 'REVOLUTION DAY'      },
        { m: 4,  d: 25, name: 'SINAI LIBERATION'    },
        { m: 5,  d: 1,  name: 'LABOR DAY'           },
        { m: 6,  d: 30, name: 'JUNE 30 REVOLUTION'  },
        { m: 7,  d: 23, name: 'REVOLUTION DAY'      },
        { m: 10, d: 6,  name: 'ARMED FORCES DAY'    },
    ];

    // Moving holidays (Islamic + Coptic Easter). Update yearly.
    // Dates are Cairo local ISO (YYYY-MM-DD).
    const MOVING_HOLIDAYS = {
        // Eid al-Fitr (1 Shawwal + 2 days, Egyptian public holidays)
        '2026-03-19': 'EID AL-FITR',
        '2026-03-20': 'EID AL-FITR',
        '2026-03-21': 'EID AL-FITR',
        '2027-03-09': 'EID AL-FITR',
        '2027-03-10': 'EID AL-FITR',
        '2027-03-11': 'EID AL-FITR',
        // Eid al-Adha (Arafat + 10-12 Dhu al-Hijjah)
        '2026-05-26': 'ARAFAT DAY',
        '2026-05-27': 'EID AL-ADHA',
        '2026-05-28': 'EID AL-ADHA',
        '2026-05-29': 'EID AL-ADHA',
        '2027-05-16': 'ARAFAT DAY',
        '2027-05-17': 'EID AL-ADHA',
        '2027-05-18': 'EID AL-ADHA',
        '2027-05-19': 'EID AL-ADHA',
        // Islamic New Year (1 Muharram)
        '2026-06-16': 'ISLAMIC NEW YEAR',
        '2027-06-05': 'ISLAMIC NEW YEAR',
        // Prophet's Birthday (12 Rabi al-Awwal)
        '2026-08-25': 'MAWLID AL-NABI',
        '2027-08-14': 'MAWLID AL-NABI',
        // Coptic Easter (Orthodox, Sunday) + Sham El-Nessim (Monday)
        '2026-04-12': 'COPTIC EASTER',
        '2026-04-13': 'SHAM EL-NESSIM',
        '2027-05-02': 'COPTIC EASTER',
        '2027-05-03': 'SHAM EL-NESSIM',
    };
    // API-sourced holidays (authoritative when present). Hardcoded tables
    // above are offline fallbacks.
    const HOLIDAY_API = year => `https://date.nager.at/api/v3/PublicHolidays/${year}/EG`;
    const HOLIDAY_CACHE_KEY = 'cairo-vibe:holidays:v1';
    const HOLIDAY_CACHE_TTL = 30 * 24 * 60 * 60 * 1000;
    let _apiHolidays = null;

    function _loadHolidayCache() {
        try {
            const raw = localStorage.getItem(HOLIDAY_CACHE_KEY);
            if (!raw) return null;
            const { fetchedAt, byDate } = JSON.parse(raw);
            if (Date.now() - fetchedAt > HOLIDAY_CACHE_TTL) return null;
            return byDate;
        } catch (_) { return null; }
    }

    function _saveHolidayCache(byDate) {
        try {
            localStorage.setItem(HOLIDAY_CACHE_KEY, JSON.stringify({
                fetchedAt: Date.now(), byDate
            }));
        } catch (_) {}
    }

    async function _fetchHolidaysYear(year) {
        try {
            const res = await fetch(HOLIDAY_API(year));
            if (!res.ok) return null;
            const data = await res.json();
            const out = {};
            for (const h of data) {
                const label = (h.name || h.localName || '').toUpperCase();
                if (label) out[h.date] = label;
            }
            return out;
        } catch (_) { return null; }
    }

    async function loadHolidays() {
        const cached = _loadHolidayCache();
        if (cached) { _apiHolidays = cached; return; }
        const year = new Date().getFullYear();
        const [a, b] = await Promise.all([
            _fetchHolidaysYear(year),
            _fetchHolidaysYear(year + 1),
        ]);
        const merged = Object.assign({}, a || {}, b || {});
        if (Object.keys(merged).length) {
            _apiHolidays = merged;
            _saveHolidayCache(merged);
        }
    }

    loadHolidays();

    function cairoHoliday(date) {
        const iso = cairoIsoDate(date);
        if (_apiHolidays && _apiHolidays[iso]) return _apiHolidays[iso];
        if (MOVING_HOLIDAYS[iso]) return MOVING_HOLIDAYS[iso];
        const [, mStr, dStr] = iso.split('-');
        const m = parseInt(mStr, 10);
        const d = parseInt(dStr, 10);
        for (const h of FIXED_HOLIDAYS) {
            if (h.m === m && h.d === d) return h.name;
        }
        return null;
    }

    // ----- vibe computation -------------------------------------------------

    function compute(sensors) {
        sensors = sensors || {};
        const tempC = sensors.tempC ?? 25;
        const apparent = sensors.apparentC ?? tempC;
        const humidity = sensors.humidity ?? 50;
        const wind = sensors.windKph ?? 0;
        const uv = sensors.uv ?? 0;
        const visibility = sensors.visibility ?? 20000;
        const wmo = sensors.wmo ?? 0;
        const pm10 = (sensors.aq && sensors.aq.pm10) ?? null;
        const dust = (sensors.aq && sensors.aq.dust) ?? null;
        const now = sensors.now instanceof Date ? sensors.now : new Date();

        // warmth: -1..+1 mapped to 0..1 around 0..45°C
        const warmth = clamp01((apparent - 5) / 35);

        // clarity: visibility good + no haze/storm + low PM10
        let clarity = clamp01(visibility / 20000);
        if (wmo === 45 || wmo === 48) clarity -= 0.4;
        if (wmo >= 95 && wmo <= 99) clarity -= 0.3;
        if (pm10 != null) clarity -= clamp01((pm10 - 50) / 200) * 0.5;
        clarity = clamp01(clarity);

        // calm: low wind, low precip probability, no storm
        let calm = clamp01(1 - wind / 60);
        if (wmo >= 51 && wmo <= 82) calm *= 0.6;
        if (wmo >= 95) calm *= 0.3;
        calm = clamp01(calm);

        // radiance: UV + daytime + clear
        const parts = cairoDateParts(now);
        const hourFrac = parts.hour + parts.minute / 60;
        const dayCurve = Math.max(0, Math.sin(((hourFrac - 6) / 12) * Math.PI));
        let radiance = dayCurve;
        radiance *= (uv > 0 ? clamp01(uv / 10) + 0.3 : 0.5);
        if (wmo === 0) radiance = Math.min(1, radiance + 0.2);
        if (wmo >= 3 && wmo <= 99) radiance *= 0.7;
        radiance = clamp01(radiance);

        // reverence: prayer proximity + Ramadan
        let reverence = 0;
        try {
            if (window.CairoSolar) {
                const t = window.CairoSolar.prayerTimes(now);
                const ms = (p) => p ? Math.abs(p.getTime() - now.getTime()) : Infinity;
                const nearest = Math.min(ms(t.fajr), ms(t.dhuhr), ms(t.asr), ms(t.maghrib), ms(t.isha));
                reverence = clamp01(1 - nearest / (30 * 60 * 1000));
                if (window.CairoSolar.isRamadan(now)) reverence = Math.min(1, reverence + 0.3);
            }
        } catch (_) {}

        return { warmth, clarity, calm, radiance, reverence };
    }

    // ----- status ranker ----------------------------------------------------

    function rankStatus(ctx) {
        const s = ctx.sensors || {};
        const now = s.now instanceof Date ? s.now : new Date();
        const parts = cairoDateParts(now);
        const solar = window.CairoSolar;

        const ramadan = solar ? (function () {
            try { return solar.isRamadan(now); } catch (_) { return false; }
        })() : false;

        const prayers = solar ? (function () {
            try { return solar.prayerTimes(now); } catch (_) { return null; }
        })() : null;

        const goldenState = solar ? (function () {
            try { return solar.goldenHourState(now); } catch (_) { return null; }
        })() : null;

        // 1. SANDSTORM INCOMING — PM10 > 200 in next 3h (needs AQ)
        if (s.aq && s.aq.hourlyPm10 && s.aq.hourlyTime) {
            const nowIso = now.toISOString().slice(0, 13);
            let idx = s.aq.hourlyTime.findIndex(t => t.slice(0, 13) >= nowIso);
            if (idx < 0) idx = 0;
            for (let i = idx; i < Math.min(idx + 3, s.aq.hourlyPm10.length); i++) {
                if (s.aq.hourlyPm10[i] > 200) return 'SANDSTORM INCOMING';
            }
        }

        // 2. HEAT WAVE — apparent > 40
        if (s.apparentC != null && s.apparentC > 40) return 'HEAT WAVE';

        // 3. IFTAR SOON — Ramadan + within 15m of Maghrib
        if (ramadan && prayers && prayers.maghrib) {
            const delta = prayers.maghrib.getTime() - now.getTime();
            if (delta >= 0 && delta <= 15 * 60 * 1000) return 'IFTAR SOON';
        }

        // 4. HOLIDAY — Egyptian national, Islamic, Coptic
        const holiday = cairoHoliday(now);
        if (holiday) return holiday;

        // 5. PRE-DAWN BUILD — 03:00–06:00
        if (parts.hour >= 3 && parts.hour < 6) return 'PRE-DAWN BUILD';

        // 6. GOLDEN HOUR — goldenHourState + clarity > 0.6
        if (goldenState && ctx.vibe && ctx.vibe.clarity > 0.6) return 'GOLDEN HOUR';

        // 7. WEEKEND MODE
        if (parts.weekday === 5 || parts.weekday === 6) return 'WEEKEND MODE';

        // 8. BUILDING FINTECH
        if (parts.hour >= 9 && parts.hour < 17 && parts.weekday >= 1 && parts.weekday <= 4) {
            return 'BUILDING FINTECH';
        }

        // 9. OFFLINE (fallback)
        return 'OFFLINE';
    }

    // ----- palette library (HSL + particle RGB) ----------------------------
    // 5 vibe-dominants × 2 themes.
    //   h = hue (0-360), s,l = percent, glowA/tintA = alpha 0-1
    //   rgb = "r,g,b" string for --cairo-particle-rgb
    const PALETTES = {
        dark: {
            warmth:   { h: 25,  s: 85, l: 58, glowA: 0.28, tintA: 0.06, rgb: '251,146,60' },
            clarity:  { h: 210, s: 80, l: 62, glowA: 0.22, tintA: 0.05, rgb: '147,197,253' },
            calm:     { h: 170, s: 55, l: 55, glowA: 0.18, tintA: 0.04, rgb: '94,234,212' },
            radiance: { h: 45,  s: 95, l: 62, glowA: 0.35, tintA: 0.07, rgb: '253,224,71' },
            reverence:{ h: 280, s: 55, l: 62, glowA: 0.24, tintA: 0.06, rgb: '196,181,253' },
        },
        light: {
            warmth:   { h: 20,  s: 75, l: 48, glowA: 0.18, tintA: 0.08, rgb: '234,88,12' },
            clarity:  { h: 215, s: 70, l: 46, glowA: 0.14, tintA: 0.06, rgb: '37,99,235' },
            calm:     { h: 175, s: 55, l: 42, glowA: 0.12, tintA: 0.05, rgb: '15,118,110' },
            radiance: { h: 40,  s: 90, l: 50, glowA: 0.20, tintA: 0.08, rgb: '202,138,4' },
            reverence:{ h: 270, s: 50, l: 50, glowA: 0.16, tintA: 0.07, rgb: '124,58,237' },
        },
    };

    function dominantAxes(vibe) {
        const entries = Object.entries(vibe).sort((a, b) => b[1] - a[1]);
        return { primary: entries[0], secondary: entries[1] };
    }

    function mixPalette(p1, p2, t) {
        return {
            h: lerp(p1.h, p2.h, t),
            s: lerp(p1.s, p2.s, t),
            l: lerp(p1.l, p2.l, t),
            glowA: lerp(p1.glowA, p2.glowA, t),
            tintA: lerp(p1.tintA, p2.tintA, t),
            rgb: t < 0.5 ? p1.rgb : p2.rgb,
        };
    }

    // ----- webcam presence --------------------------------------------------

    let _webcamActive = false;
    let _webcamDebounce = null;

    async function _probeWebcam() {
        try {
            if (!navigator.permissions || !navigator.permissions.query) return false;
            const res = await navigator.permissions.query({ name: 'camera' });
            return res.state === 'granted';
        } catch (_) {
            return false;
        }
    }

    function _setWebcamActive(v) {
        if (_webcamDebounce) clearTimeout(_webcamDebounce);
        _webcamDebounce = setTimeout(() => {
            _webcamActive = !!v;
            if (window._lastVibe) apply(window._lastVibe, _currentThemeMode(), _webcamActive);
        }, 3000);
    }

    function _currentThemeMode() {
        try {
            const attr = document.documentElement.getAttribute('data-theme');
            if (attr === 'light' || attr === 'dark') return attr;
            if (window.Alpine && Alpine.store('app') && Alpine.store('app').effectiveTheme) {
                return Alpine.store('app').effectiveTheme;
            }
        } catch (_) {}
        return 'dark';
    }

    // ----- apply: writes CSS custom properties on :root --------------------

    function apply(vibe, themeMode, webcamActive) {
        themeMode = themeMode === 'light' ? 'light' : 'dark';
        const lib = PALETTES[themeMode];
        const { primary, secondary } = dominantAxes(vibe);
        const p1 = lib[primary[0]] || lib.clarity;
        const p2 = lib[secondary[0]] || p1;
        // Blend weight — how close secondary is to primary (max 0.5 weight)
        const weight = primary[1] > 0 ? Math.max(0, Math.min(0.5, secondary[1] / (primary[1] + 1e-6) * 0.5)) : 0;
        let blended = mixPalette(p1, p2, weight);

        // Reverence post-filter: clamp saturation −20%
        if (vibe.reverence > 0.35) {
            blended = { ...blended, s: Math.max(0, blended.s - 20 * vibe.reverence) };
        }

        const root = document.documentElement;
        root.style.setProperty('--cairo-accent-h', blended.h.toFixed(1));
        root.style.setProperty('--cairo-accent-s', blended.s.toFixed(1) + '%');
        root.style.setProperty('--cairo-accent-l', blended.l.toFixed(1) + '%');
        root.style.setProperty('--cairo-glow-alpha', blended.glowA.toFixed(3));
        root.style.setProperty('--cairo-tint-alpha', blended.tintA.toFixed(3));

        // Webcam-off hidden logic: also drive particle RGB.
        if (!webcamActive) {
            root.style.setProperty('--cairo-particle-rgb', blended.rgb);
            // Best-effort bridge to particle worker if it accepts a palette set.
            try {
                if (window.ParticleBG && typeof window.ParticleBG.setPaletteRGB === 'function') {
                    window.ParticleBG.setPaletteRGB(blended.rgb);
                }
            } catch (_) {}
        } else {
            root.style.removeProperty('--cairo-particle-rgb');
        }

        window._lastVibe = vibe;
    }

    // ----- wiring: subscribe to weather-engine -----------------------------

    document.addEventListener('alpine:init', () => {
        if (!window.Alpine || !Alpine.store('weather')) return;
        const weather = Alpine.store('weather');

        _probeWebcam().then(v => { _webcamActive = v; });
        // Listen for future permission flips.
        try {
            navigator.permissions.query({ name: 'camera' }).then(status => {
                status.addEventListener && status.addEventListener('change', () => {
                    _setWebcamActive(status.state === 'granted');
                });
            }).catch(() => {});
        } catch (_) {}

        function refreshFromSensors(sensors) {
            try {
                const vibe = compute(sensors);
                const status = rankStatus({ sensors, vibe });
                weather.contextualStatus = status;
                apply(vibe, _currentThemeMode(), _webcamActive);
            } catch (e) {
                console.warn('[cairo-vibe] update failed', e);
            }
        }

        weather.onUpdate(refreshFromSensors);

        // Recompute every 60s so prayer/ramadan/golden-hour transitions show
        // without waiting for the 60-min fetch.
        setInterval(() => {
            if (weather.sensors) refreshFromSensors(weather.sensors);
        }, 60 * 1000);

        // Re-apply palette when theme flips.
        const themeObserver = new MutationObserver(() => {
            if (window._lastVibe) apply(window._lastVibe, _currentThemeMode(), _webcamActive);
        });
        themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    });

    window.CairoVibe = { compute, rankStatus, apply };
})();
