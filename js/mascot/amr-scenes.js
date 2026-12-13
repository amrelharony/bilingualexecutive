/* The calendar and Open-Meteo store share one Cairo clock with the mascot. */
(() => {
    'use strict';
    const holidays = {
        newYear: {action:'Ring the bell', caption:'Happy New Year! Amr rings in the new year.'},
        egyptNational: {action:'Unfurl the flag', caption:'Egyptian National Day · Amr unfurls the Egyptian flag.'},
        juneRevolution: {action:'Pin the rosette', caption:'June 30 Revolution Day · A tricolor rosette for the occasion.'},
        januaryRevolution: {action:'Open the Cairo sketchbook', caption:'January 25 Revolution Day · Amr opens his Cairo sketchbook.'},
        copticChristmas: {action:'Lift the Christmas star', caption:'Merry Coptic Christmas! A star for the tree.'},
        sinaiLiberation: {action:'Unfold the Sinai map', caption:'Sinai Liberation Day · Amr opens his map of Sinai.'},
        labourDay: {action:'Try the hard hat', caption:'Labour Day · A salute to the people who do the work.'},
        eidFitr: {action:'Share the kahk', caption:'Eid al-Fitr Mubarak! Have a piece of kahk.'},
        eidAdha: {action:'Offer a gift', caption:'Eid al-Adha Mubarak! Amr has a gift to share.'},
        mothersDay: {action:'Bring the roses', caption:'Happy Mother’s Day! Amr brings roses.'},
        halloween: {action:'Light the pumpkin', caption:'Happy Halloween! Amr shows his jack-o’-lantern.'},
        hijriNewYear: {action:'Turn the calendar page', caption:'Happy Hijri New Year! Amr turns a new page.'},
        copticEaster: {action:'Share the candlelight', caption:'Happy Coptic Easter! Amr shares the candlelight.'},
        mawlid: {action:'Share the sweets', caption:'Mawlid al-Nabi · Amr offers traditional sweets.'},
        shamElNessim: {action:'Choose a spring egg', caption:'Happy Sham El-Nessim! Take a look at the spring eggs.'},
        earthDay: {action:'See the seedling', caption:'Earth Day · A little care for a new seedling.'},
        ramadan: {action:'Lift the lantern', caption:'Ramadan Kareem! Amr lifts his fanous.'}
    };
    const periods = {
        dawn: 'Early in Cairo · Amr rubs his eyes as his alarm rings.',
        morning: 'Morning in Cairo · Time for a cup of coffee.',
        midday: 'Midday in Cairo · Amr takes a lunch break.',
        afternoon: 'Afternoon in Cairo · Amr pauses for tea.',
        sunset: 'Sunset in Cairo · Amr checks his pocket watch.',
        evening: 'Evening in Cairo · Amr closes his planner.',
        night: 'Night in Cairo · One more page by book light.'
    };
    const conditions = {
        clear: 'Clear skies', cloud: 'Clouds', fog: 'Fog', rain: 'Rain',
        snow: 'Snow', storm: 'Thunderstorms', wind: 'Windy weather',
        hot: 'Hot weather', cold: 'Cool weather', dust: 'Dust in the air',
        drizzle: 'Drizzle', clearNight: 'Clear night skies'
    };
    const invitations = {
        ramadan: ['ramadanDates', 'Share the dates', 'Ramadan evening · Amr offers you a date.'],
        eidFitr: ['eidFitrEnvelope', 'Receive the eidiya', 'Eid al-Fitr · Amr brings an eidiya envelope.'],
        shamElNessim: ['shamElNessimKite', 'Fly the kite', 'Sham El-Nessim · Amr takes his spring kite outside.'],
        copticChristmas: ['copticChristmasGift', 'Exchange gifts', 'Coptic Christmas · Amr offers a ribboned gift.'],
        earthDay: ['earthDayWater', 'Water the seedling', 'Earth Day · Amr waters the seedling.'],
        mothersDay: ['mothersDayCard', 'Open the card', 'Mother’s Day · Amr opens a handmade flower card.']
    };
    const timeActions = { dawn:'Wake up with Amr', morning:'Take a coffee break', midday:'Pause for lunch',
        afternoon:'Take a tea break', sunset:'Check the sunset', evening:'Close the planner', night:'Read by lamplight' };
    const skyActions = {
        clear:'Try the sunglasses', cloud:'Read the cloud chart', fog:'Look through the fog',
        rain:'Open the umbrella', snow:'Catch a snowflake', storm:'Zip the raincoat',
        wind:'Hold the scarf', hot:'Unfold the fan', cold:'Warm your hands', dust:'Cover up for dust',
        drizzle:'Check for drizzle', clearNight:'Look through the telescope'
    };
    const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' });
    const cairoDate = new Intl.DateTimeFormat('en-CA', { timeZone:'Africa/Cairo', year:'numeric', month:'2-digit', day:'2-digit' });

    function todaysSunset(data, now) {
        const sunset = data?.sunsetAt;
        return Number.isFinite(sunset) && cairoDate.format(sunset) === cairoDate.format(now) ? sunset : null;
    }
    function daypart(now, sunset) {
        if (sunset !== null && Math.abs(now - sunset) <= 25 * 60000) return 'sunset';
        const hour = Number(clock.format(now));
        if (hour < 5 || hour >= 20) return 'night';
        if (hour < 7) return 'dawn';
        if (hour < 12) return 'morning';
        if (hour < 14) return 'midday';
        if (hour < 16) return 'afternoon';
        return 'evening';
    }

    // WMO interpretation codes from Open-Meteo. Precipitation outranks a temperature accessory.
    function condition(data, now) {
        if (!data?.ready) return null;
        const age = now - data.observedAt;
        if (data.observedAt !== undefined && (!Number.isFinite(data.observedAt) || age < -15 * 60000 || age >= 2 * 3600000)) return null;
        const { code, tempC, windKph, dust, isDay } = data;
        if (code >= 95 && code <= 99) return 'storm';
        if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
        if (code === 51 || code === 53 || code === 55) return 'drizzle';
        if ((code >= 56 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
        if (code === 45 || code === 48) return 'fog';
        if (Number.isFinite(dust) && dust >= 50) return 'dust';
        if (Number.isFinite(windKph) && windKph >= 30) return 'wind';
        if (Number.isFinite(tempC) && tempC <= 12) return 'cold';
        if (Number.isFinite(tempC) && tempC >= 34) return 'hot';
        if (code === 2 || code === 3) return 'cloud';
        if ((code === 0 || code === 1) && (isDay === 1 || isDay === true)) return 'clear';
        if ((code === 0 || code === 1) && (isDay === 0 || isDay === false)) return 'clearNight';
        return null;
    }

    // The current switch must work even when storage is blocked or full.
    let seasonalPreference;
    const seasonal=()=>seasonalPreference ?? (window.safeStorage?.get('amr-seasonal')!=='false');
    const seasonalToggle=window.document?.getElementById('amr-seasonal');
    if (seasonalToggle) {
        seasonalToggle.checked=seasonal();
        seasonalToggle.addEventListener('change',()=>{
            const enabled=seasonalPreference=seasonalToggle.checked;
            window.safeStorage?.set('amr-seasonal',String(enabled));
            window.dispatchEvent(new CustomEvent('amr-seasonal-change',{detail:{enabled}}));
        });
    }
    function fasting(scenes=window.AmrPose?.scenes || []) {
        if (!seasonal()) return false;
        const clockScene=scenes.find(s=>s.kind==='time');
        return clockScene?.fasting ?? (scenes.some(s=>s.pose==='holiday-ramadan') &&
            !scenes.some(s=>s.pose==='holiday-ramadanDates'));
    }
    function allowed(pose,scenes=window.AmrPose?.scenes || []) {
        if (!seasonal() && /holiday-|^(iftar-clock|offer-dates|gift-envelope)$/.test(pose)) return false;
        if (!fasting(scenes)) return true;
        return !/(?:^|-)(?:time-(?:morning|midday|afternoon)|coffee|coffee-break|tea|lunch|lunch-break|take-bite|hydrate|cool-lemonade|offer-dates|warm-hands|holiday-ramadanDates)(?:$|-)/.test(pose);
    }
    function choices(holiday, weather, now = new Date()) {
        if (!seasonal()) holiday=null;
        const list = [];
        const sunset = todaysSunset(weather, now);
        const period = daypart(now, sunset);
        if (Object.hasOwn(holidays, holiday)) {
            list.push({kind:'occasion', pose:'holiday-' + holiday, ...holidays[holiday]});
        }
        const sky = condition(weather, now);
        if (sky) {
            const temperature = Number.isFinite(weather.tempC) ? ' · ' + weather.tempC + '°C' : '';
            list.push({kind:'weather', pose:'weather-' + sky, caption:conditions[sky] + ' in Cairo' + temperature,
                action:skyActions[sky]});
        }
        // A higher-priority holiday can replace Ramadan's banner without
        // changing the daylight routine. Never infer a user's observance.
        const afterSunset = sunset === null ? Number(clock.format(now)) >= 20 : now >= sunset;
        const ramadan = seasonal() && (holiday==='ramadan' || window.HolidayEngine?.getHijriDate?.(now)?.month===9);
        list.push({kind:'time', pose:'time-' + period, caption:periods[period], action:timeActions[period], fasting:ramadan && !afterSunset});
        if (Object.hasOwn(invitations, holiday)) {
            if (holiday !== 'ramadan' || afterSunset) {
                const [pose, action, caption] = invitations[holiday];
                list.push({kind:'invitation', pose:'holiday-' + pose, caption, action});
            }
        }
        const clockScene=list.find(s=>s.kind==='time');
        if (!allowed(clockScene.pose,list)) {
            Object.assign(clockScene,{period,pose:'stretch',action:'Take a stretch',caption:'A quiet stretch with Amr.'});
        }
        return list;
    }


    // Replays are requested by the reader. Skip stale menu entries.
    const replayCounts=new Map();
    function replay(scene) {
        const current=(window.AmrPose?.scenes || []).find(s=>s.kind===scene.kind&&s.pose===scene.pose);
        if (!current || !allowed(current.pose)) return null;
        const id=current.pose;
        const variants=['encore','inspect','return'];
        if (/^(time|weather)-/.test(id)) variants.push('settle');
        if (id.startsWith('time-')) variants.push('start','pause','repeat','unwind','finish');
        const takes=variants.map(v=>v+'-'+id).filter(p=>allowed(p)&&window.AmrArt?.has(p));
        if (!takes.length) return id;
        const next=(replayCounts.get(id)||0)%takes.length;
        replayCounts.set(id,next+1);
        return takes[next];
    }
    window.AmrScenes = Object.freeze({
        ids: Object.freeze([
            ...Object.keys(holidays).map(key => 'holiday-' + key),
            ...Object.keys(conditions).map(key => 'weather-' + key),
            ...Object.keys(periods).map(key => 'time-' + key),
            ...Object.values(invitations).map(([pose]) => 'holiday-' + pose)
        ]),
        choices,fasting,allowed,seasonal,replay
    });
})();
