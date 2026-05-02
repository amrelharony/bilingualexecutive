/* ═══════════════════════════════════════════════════════════════
   CAIRO SOLAR — pure math, no DOM
   Inline solar-angle computation using Egyptian General Authority
   angles (Fajr 19.5°, Isha 17.5°). ±2 min accuracy — fine for
   30-min status windows. Ramadan is a hardcoded lookup table,
   honest and trivially updatable yearly.

   Implementation is the canonical "U.S. Naval Observatory" approach:
   we compute the sun's declination + equation of time for the given
   date, then solve the hour angle for each prayer altitude, then
   convert UTC times to Date objects.

   Exposes: window.CairoSolar.{ prayerTimes, isRamadan, goldenHourState }
   ═══════════════════════════════════════════════════════════════ */

(function () {
    'use strict';

    const CAIRO_LAT = 30.0444;
    const CAIRO_LON = 31.2357;
    const FAJR_ANGLE = 19.5;
    const ISHA_ANGLE = 17.5;

    const CAIRO_RAMADAN_WINDOWS = [
        { start: '2026-02-17', end: '2026-03-18' },
    ];
    let _ramadanWarned = false;

    const DEG = Math.PI / 180;
    const sinD = x => Math.sin(x * DEG);
    const cosD = x => Math.cos(x * DEG);
    const tanD = x => Math.tan(x * DEG);
    const asinD = x => Math.asin(x) / DEG;
    const acosD = x => Math.acos(x) / DEG;
    const atan2D = (y, x) => Math.atan2(y, x) / DEG;
    const atanD = x => Math.atan(x) / DEG;
    const norm = (x, r) => { const m = x % r; return m < 0 ? m + r : m; };

    function julianDayUTC(date) {
        const y = date.getUTCFullYear();
        const m = date.getUTCMonth() + 1;
        const d = date.getUTCDate()
                + date.getUTCHours() / 24
                + date.getUTCMinutes() / 1440
                + date.getUTCSeconds() / 86400;
        let Y = y, M = m;
        if (M <= 2) { Y -= 1; M += 12; }
        const A = Math.floor(Y / 100);
        const B = 2 - A + Math.floor(A / 4);
        return Math.floor(365.25 * (Y + 4716))
             + Math.floor(30.6001 * (M + 1))
             + d + B - 1524.5;
    }

    // Sun position for a given JD (NOAA-style, simplified).
    // Returns declination (deg) + equation of time (minutes).
    function sunPosition(jd) {
        const D = jd - 2451545.0;
        const g = norm(357.529 + 0.98560028 * D, 360);
        const q = norm(280.459 + 0.98564736 * D, 360);
        const L = norm(q + 1.915 * sinD(g) + 0.020 * sinD(2 * g), 360);
        const e = 23.439 - 0.00000036 * D;
        const decl = asinD(sinD(e) * sinD(L));
        const RA = norm(atan2D(cosD(e) * sinD(L), cosD(L)) / 15, 24); // hours
        const eqtHours = (q / 15 - RA);
        // Normalize equation of time to (-0.5, 0.5) hours
        let eqt = eqtHours;
        if (eqt > 12) eqt -= 24;
        if (eqt < -12) eqt += 24;
        return { decl, eqt };
    }

    // Hour angle in hours for a sun altitude (angle below horizon).
    // Returns null if sun never reaches that altitude at the given latitude.
    function hourAngle(altitudeDeg, lat, declDeg) {
        const cosH = (sinD(-altitudeDeg) - sinD(lat) * sinD(declDeg))
                   / (cosD(lat) * cosD(declDeg));
        if (cosH < -1 || cosH > 1) return null;
        return acosD(cosH) / 15;
    }

    // Asr (Shafi): altitude where shadow length = object length + shadow at noon.
    function asrHourAngle(lat, declDeg) {
        const factor = 1; // Shafi/Hanbali/Maliki (use 2 for Hanafi)
        const shadowAngle = atanD(1 / (factor + tanD(Math.abs(lat - declDeg))));
        const altitude = shadowAngle; // altitude above horizon in degrees
        // cosH = (sin(alt) - sin(lat)*sin(decl)) / (cos(lat)*cos(decl))
        const cosH = (sinD(altitude) - sinD(lat) * sinD(declDeg))
                   / (cosD(lat) * cosD(declDeg));
        if (cosH < -1 || cosH > 1) return null;
        return acosD(cosH) / 15;
    }

    function makeDateUTC(base, utcHoursFloat) {
        const d = new Date(Date.UTC(
            base.getUTCFullYear(),
            base.getUTCMonth(),
            base.getUTCDate(),
            0, 0, 0, 0
        ));
        d.setTime(d.getTime() + utcHoursFloat * 3600 * 1000);
        return d;
    }

    function prayerTimes(date, lat, lon) {
        lat = lat != null ? lat : CAIRO_LAT;
        lon = lon != null ? lon : CAIRO_LON;
        const base = date instanceof Date ? date : new Date();
        // Use noon JD for stable declination (avoids drift at midnight).
        const noonProxy = new Date(Date.UTC(
            base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), 12, 0, 0
        ));
        const jd = julianDayUTC(noonProxy);
        const { decl, eqt } = sunPosition(jd);

        // Solar noon (UTC) for the location.
        const dhuhrUtc = 12 - eqt - lon / 15;

        const fajrH = hourAngle(FAJR_ANGLE, lat, decl);
        const sunH  = hourAngle(0.833, lat, decl);
        const ishaH = hourAngle(ISHA_ANGLE, lat, decl);
        const asrH  = asrHourAngle(lat, decl);

        const toDate = (u) => u == null ? null : makeDateUTC(base, u);

        return {
            fajr:    toDate(fajrH != null ? dhuhrUtc - fajrH : null),
            sunrise: toDate(sunH  != null ? dhuhrUtc - sunH  : null),
            dhuhr:   toDate(dhuhrUtc),
            asr:     toDate(asrH  != null ? dhuhrUtc + asrH  : null),
            maghrib: toDate(sunH  != null ? dhuhrUtc + sunH  : null),
            isha:    toDate(ishaH != null ? dhuhrUtc + ishaH : null),
        };
    }

    function isRamadan(date) {
        const d = date instanceof Date ? date : new Date();
        const iso = d.toISOString().slice(0, 10);
        for (const w of CAIRO_RAMADAN_WINDOWS) {
            if (iso >= w.start && iso <= w.end) return true;
        }
        const last = CAIRO_RAMADAN_WINDOWS[CAIRO_RAMADAN_WINDOWS.length - 1];
        if (last && iso > last.end && !_ramadanWarned) {
            _ramadanWarned = true;
            console.warn('[cairo-solar] Ramadan window list is out of date — append next year to CAIRO_RAMADAN_WINDOWS');
        }
        return false;
    }

    function goldenHourState(date, lat, lon) {
        try {
            const t = prayerTimes(date, lat, lon);
            if (!t.sunrise || !t.maghrib) return null;
            const now = (date instanceof Date ? date : new Date()).getTime();
            const within = (target) => Math.abs(now - target.getTime()) <= 30 * 60 * 1000;
            if (within(t.sunrise)) return 'sunrise';
            if (within(t.maghrib)) return 'sunset';
            return null;
        } catch (_) { return null; }
    }

    window.CairoSolar = { prayerTimes, isRamadan, goldenHourState };
})();
