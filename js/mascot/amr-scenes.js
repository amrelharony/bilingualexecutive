/* The calendar and Open-Meteo store share one Cairo clock with the mascot. */
(() => {
    'use strict';
    const holidays = {
        newYear: 'Happy New Year! Amr rings in the new year.',
        egyptNational: 'Egyptian National Day · Amr unfurls the Egyptian flag.',
        juneRevolution: 'June 30 Revolution Day · A tricolor rosette for the occasion.',
        januaryRevolution: 'January 25 Revolution Day · Amr opens his Cairo sketchbook.',
        copticChristmas: 'Merry Coptic Christmas! A star for the tree.',
        sinaiLiberation: 'Sinai Liberation Day · Amr opens his map of Sinai.',
        labourDay: 'Labour Day · A salute to the people who do the work.',
        eidFitr: 'Eid al-Fitr Mubarak! Have a piece of kahk.',
        eidAdha: 'Eid al-Adha Mubarak! Amr has a gift to share.',
        mothersDay: 'Happy Mother’s Day! Amr brings roses.',
        halloween: 'Happy Halloween! Amr shows his jack-o’-lantern.',
        hijriNewYear: 'Happy Hijri New Year! Amr turns a new page.',
        copticEaster: 'Happy Coptic Easter! Amr shares the candlelight.',
        mawlid: 'Mawlid al-Nabi · Amr offers traditional sweets.',
        shamElNessim: 'Happy Sham El-Nessim! Take a look at the spring eggs.',
        earthDay: 'Earth Day · A little care for a new seedling.',
        ramadan: 'Ramadan Kareem! Amr lifts his fanous.'
    };
    const periods = {
        dawn: 'Early in Cairo · Amr stretches as his alarm rings.',
        morning: 'Morning in Cairo · Time for a cup of coffee.',
        midday: 'Midday in Cairo · Amr takes a lunch break.',
        evening: 'Evening in Cairo · Amr closes his planner.',
        night: 'Night in Cairo · One more page by book light.'
    };
    const conditions = {
        clear: 'Clear skies', cloud: 'Clouds', fog: 'Fog', rain: 'Rain',
        snow: 'Snow', storm: 'Thunderstorms', wind: 'Windy weather',
        hot: 'Hot weather', cold: 'Cool weather', dust: 'Dust in the air'
    };
    const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' });

    function daypart(now) {
        const hour = Number(clock.format(now));
        if (hour < 5 || hour >= 20) return 'night';
        if (hour < 7) return 'dawn';
        if (hour < 12) return 'morning';
        if (hour < 16) return 'midday';
        return 'evening';
    }

    // WMO interpretation codes from Open-Meteo. Precipitation outranks a temperature accessory.
    function condition(data, now) {
        if (!data?.ready || (Number.isFinite(data.observedAt) && now - data.observedAt >= 2 * 3600000)) return null;
        const { code, tempC, windKph, dust, isDay } = data;
        if (code >= 95 && code <= 99) return 'storm';
        if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
        if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
        if (code === 45 || code === 48) return 'fog';
        if (Number.isFinite(dust) && dust >= 50) return 'dust';
        if (Number.isFinite(windKph) && windKph >= 30) return 'wind';
        if (Number.isFinite(tempC) && tempC <= 12) return 'cold';
        if (Number.isFinite(tempC) && tempC >= 34) return 'hot';
        if (code === 2 || code === 3) return 'cloud';
        // The clear scene uses sunglasses; use the clock scene after sunset.
        if ((code === 0 || code === 1) && (isDay === 1 || isDay === true)) return 'clear';
        return null;
    }

    function choices(holiday, weather, now = new Date()) {
        const list = [];
        if (Object.hasOwn(holidays, holiday)) list.push({ pose: 'holiday-' + holiday, caption: holidays[holiday] });
        const sky = condition(weather, now);
        if (sky) {
            const temperature = Number.isFinite(weather.tempC) ? ' · ' + weather.tempC + '°C' : '';
            list.push({ pose: 'weather-' + sky, caption: conditions[sky] + ' in Cairo' + temperature });
        }
        const period = daypart(now);
        list.push({ pose: 'time-' + period, caption: periods[period] });
        return list;
    }

    window.AmrScenes = Object.freeze({
        ids: Object.freeze([
            ...Object.keys(holidays).map(key => 'holiday-' + key),
            ...Object.keys(conditions).map(key => 'weather-' + key),
            ...Object.keys(periods).map(key => 'time-' + key)
        ]),
        choices
    });
})();
