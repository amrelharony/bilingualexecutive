// Coarse, per-request weather for Amr. Do not pass on cookies, the reader's
// address, coordinates from the query string or the provider's location data.
'use strict';

function rounded(value, limit) {
    if (typeof value !== 'string' || !/^-?\d{1,3}(?:\.\d{1,12})?$/.test(value)) return null;
    const n = Number(value);
    return Math.abs(n) <= limit ? Math.round(n * 10) / 10 : null;
}

const reading = (value, min, max) =>
    Number.isFinite(value) && value >= min && value <= max ? Math.round(value) : null;
const current = stamp => Number.isInteger(stamp) &&
    Date.now() - stamp * 1000 >= -15 * 60000 && Date.now() - stamp * 1000 < 2 * 3600000;
const solar = stamp => Number.isInteger(stamp) && Math.abs(Date.now() - stamp * 1000) < 86400000
    ? stamp * 1000 : null;

async function request(url, timeout) {
    const response = await fetch(url, {
        signal:AbortSignal.timeout(timeout), cache:'no-store', redirect:'error'
    });
    if (!response.ok) return null;
    return response.json();
}

module.exports = async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return res.status(405).end();
    }
    const lat = rounded(req.headers['x-vercel-ip-latitude'], 90);
    const lon = rounded(req.headers['x-vercel-ip-longitude'], 180);
    if (lat === null || lon === null) return res.status(204).end();

    const where = 'latitude=' + lat + '&longitude=' + lon + '&timeformat=unixtime';
    const [forecast, air] = await Promise.all([
        request('https://api.open-meteo.com/v1/forecast?' + where +
            '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_gusts_10m' +
            '&daily=sunrise,sunset&forecast_days=1&timezone=auto', 5000).catch(() => null),
        request('https://air-quality-api.open-meteo.com/v1/air-quality?' + where + '&current=dust', 2500)
            .catch(() => null)
    ]);
    const sample = forecast?.current;
    const tempC = reading(sample?.temperature_2m, -100, 65);
    const code = sample?.weather_code;
    if (tempC === null || !Number.isInteger(code) || code < 0 || code > 99 || !current(sample?.time))
        return res.status(204).end();
    res.status(200).json({
        tempC, code, south:lat < 0, observedAt:sample.time * 1000,
        apparentC:reading(sample.apparent_temperature, -120, 95) ?? tempC,
        windKph:reading(sample.wind_speed_10m, 0, 500),
        gustKph:reading(sample.wind_gusts_10m, 0, 600),
        isDay:[0,1].includes(sample.is_day) ? sample.is_day : null,
        dust:current(air?.current?.time) ? reading(air.current.dust, 0, 100000) : null,
        sunriseAt:solar(forecast.daily?.sunrise?.[0]), sunsetAt:solar(forecast.daily?.sunset?.[0])
    });
};
