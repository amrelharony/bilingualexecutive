/* The book's Egyptian calendar and the visitor's local day share one quiet scene queue. */
(() => {
    'use strict';
    const holidays = {
        newYear: {action:'Ring the bell', caption:'Happy New Year! Amr rings in the new year.'},
        egyptNational: {action:'Wave the flag', caption:'Egyptian National Day · Amr waves the Egyptian flag.'},
        juneRevolution: {action:'Wave the flag', caption:'June 30 Revolution Day · Amr waves the flag for the occasion.'},
        januaryRevolution: {action:'Open the Cairo sketchbook', caption:'January 25 Revolution Day · Amr opens his Cairo sketchbook.'},
        copticChristmas: {action:'Lift the Christmas star', caption:'Merry Coptic Christmas! A star for the tree.'},
        sinaiLiberation: {action:'Raise the flag', caption:'Sinai Liberation Day · Amr raises the Egyptian flag.'},
        labourDay: {action:'Build a small bank', caption:'Labour Day · Piece by piece, for the people who do the work.'},
        eidFitr: {action:'Share the kahk', caption:'Eid al-Fitr Mubarak! Have a piece of kahk.'},
        eidAdha: {action:'Offer a gift', caption:'Eid al-Adha Mubarak! Amr has a gift to share.'},
        mothersDay: {action:'Bring the roses', caption:'Happy Mother’s Day! Amr brings roses.'},
        halloween: {action:'Light a candle', caption:'Happy Halloween! Amr keeps his candle out of the draught.'},
        hijriNewYear: {action:'Lift the lantern', caption:'Happy Hijri New Year! Amr lifts a lantern.'},
        copticEaster: {action:'Share the candlelight', caption:'Happy Coptic Easter! Amr shares the candlelight.'},
        mawlid: {action:'Share the sweets', caption:'Mawlid al-Nabi · Amr offers traditional sweets.'},
        shamElNessim: {action:'Choose a spring egg', caption:'Happy Sham El-Nessim! Take a look at the spring eggs.'},
        earthDay: {action:'See the seedling', caption:'Earth Day · A little care for a new seedling.'},
        ramadan: {action:'Lift the lantern', caption:'Ramadan Kareem! Amr lifts his fanous.'}
    };
    const periods = {
        dawn: 'Early in Cairo · Amr rubs his eyes and wakes up.',
        morning: 'Morning in Cairo · Time for a cup of coffee.',
        midday: 'Midday in Cairo · Nearly time for lunch.',
        afternoon: 'Afternoon in Cairo · Amr pauses for tea.',
        sunset: 'Sunset in Cairo · Amr packs up for the day.',
        evening: 'Evening in Cairo · Amr closes his planner.',
        night: 'Night in Cairo · One more page by book light.'
    };
    const conditions = {
        clear: 'Clear skies', cloud: 'Clouds', fog: 'Fog', rain: 'Rain',
        snow: 'Snow', storm: 'Thunderstorms', wind: 'Windy weather',
        hot: 'Hot weather', cold: 'Cool weather', dust: 'Dust in the air',
        drizzle: 'Drizzle', clearNight: 'Clear night skies'
    };
    // These use the dedicated layered artwork, not the four-frame scene atlases.
    const extremes = {scorch:'Extreme heat', downpour:'Heavy rain'};
    const seasons = {
        weekend:['Read on the weekend', 'Amr settles in for a quiet weekend read.'],
        winter:['See a frosty breath', 'Amr catches his breath in the winter air.'],
        summer:['Try on summer shades', 'Amr tries on sunglasses at the beach.'],
        school:['Mark the first school lesson', 'Amr highlights a line in his school notebook.']
    };
    const festive = new Set(['eidFitr','eidAdha','newYearEve','newYear','januaryRevolution','sinaiLiberation',
        'juneRevolution','egyptNational','suezCanal','octoberSix']);
    const invitations = {
        ramadan: ['ramadanDates', 'Share the dates', 'Ramadan evening · Amr offers you a date.'],
        eidFitr: ['eidFitrEnvelope', 'Receive the eidiya', 'Eid al-Fitr · Amr brings an eidiya envelope.'],
        shamElNessim: ['shamElNessimKite', 'Fly the kite', 'Sham El-Nessim · Amr takes his spring kite outside.'],
        copticChristmas: ['copticChristmasGift', 'Exchange gifts', 'Coptic Christmas · Amr offers a ribboned gift.'],
        earthDay: ['earthDayWater', 'Water the seedling', 'Earth Day · Amr waters the seedling.'],
        mothersDay: ['mothersDayCard', 'Smell the roses', 'Mother’s Day · Amr smells the roses before he gives them away.']
    };
    const timeActions = { dawn:'Wake up with Amr', morning:'Take a coffee break', midday:'Check the time',
        afternoon:'Take a tea break', sunset:'Pack up with Amr', evening:'Close the planner', night:'Read by lamplight' };
    const skyActions = {
        clear:'Try the sunglasses', cloud:'Spot a passing cloud', fog:'Look through the fog',
        rain:'Open the umbrella', snow:'Keep warm in the snow', storm:'Open the umbrella',
        wind:'Hold the jacket', hot:'Shade your eyes', cold:'Put on a scarf', dust:'Cover up for dust',
        drizzle:'Open the umbrella', clearNight:'Look up at the stars',
        scorch:'Beat the heat', downpour:'Shelter from the downpour'
    };
    const timeZone = window.navigator && Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
    const clock = new Intl.DateTimeFormat('en-GB', {
        timeZone, hour:'2-digit', minute:'2-digit', hourCycle:'h23', year:'numeric', month:'2-digit', day:'2-digit'
    });
    const localDate = new Intl.DateTimeFormat('en-CA', { timeZone, year:'numeric', month:'2-digit', day:'2-digit' });
    function visitorWeekend() {
        if (timeZone === 'Africa/Cairo') return [5,6];
        try {
            const locale = new Intl.Locale(window.navigator.language);
            const weekend = (locale.getWeekInfo?.() || locale.weekInfo)?.weekend;
            if (locale.region && weekend?.length) return weekend.map(day => day % 7);
        } catch {}
        return [6,0];
    }
    const weekends = visitorWeekend();
    function localParts(now) {
        const parts = {};
        for (const {type,value} of clock.formatToParts(now)) {
            if (type !== 'literal') parts[type] = Number(value);
        }
        parts.hour += parts.minute / 60;
        parts.weekday = new Date(Date.UTC(parts.year,parts.month-1,parts.day)).getUTCDay();
        return parts;
    }
    function addSeasons(list, {month,day,hour,weekday}, weather) {
        const add = key => {
            const [action, caption] = seasons[key];
            list.push({kind:'season', pose:'season-' + key, action, caption});
        };
        if (weekends.includes(weekday) && hour >= 10 && hour < 22) add('weekend');
        const south = weather?.south ?? /^(Australia\/|Pacific\/(Auckland|Chatham)|Africa\/(Cape_Town|Johannesburg|Harare)|America\/(Argentina\/|Santiago|Sao_Paulo|Buenos_Aires|Montevideo))/.test(timeZone);
        if (south ? month >= 6 && month <= 8 : month >= 12 || month <= 2) add('winter');
        if (south ? month <= 2 : month === 7 || month === 8) add('summer');
        if (!south && (month === 9 && day >= 15 || month === 10 && day <= 10)) add('school');
    }

    function todaysSunset(data, now) {
        const sunset = data?.sunsetAt;
        return Number.isFinite(sunset) && localDate.format(sunset) === localDate.format(now) ? sunset : null;
    }
    function daypart(now, sunset, hour) {
        if (sunset !== null && Math.abs(now - sunset) <= 25 * 60000) return 'sunset';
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
        const { code, tempC, windKph, gustKph, dust, isDay } = data;
        const feels = Number.isFinite(data.apparentC) ? data.apparentC : tempC;
        if (code >= 95 && code <= 99) return 'storm';
        if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
        if (code === 51 || code === 53 || code === 55) return 'drizzle';
        if ([65,67,81,82].includes(code)) return 'downpour';
        if ((code >= 56 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
        if (code === 45 || code === 48) return 'fog';
        if (Number.isFinite(dust) && dust >= (data.local ? 150 : 50)) return 'dust';
        if ((Number.isFinite(windKph) && windKph >= (data.local ? 35 : 30)) || (Number.isFinite(gustKph) && gustKph >= 55)) return 'wind';
        if (Number.isFinite(feels) && feels <= 12) return 'cold';
        if (Number.isFinite(feels) && feels >= 38) return 'scorch';
        if (Number.isFinite(feels) && feels >= 32) return 'hot';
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
        if (!seasonal() && /holiday-|season-|^(iftar-clock|offer-dates|gift-envelope)$/.test(pose)) return false;
        if (!fasting(scenes)) return true;
        if (window.AmrContext?.catalog[pose]?.food) return false;
        return !/(?:^|-)(?:time-(?:morning|midday|afternoon)|coffee|coffee-break|tea|story-ahwa|lunch|lunch-break|take-bite|hydrate|cool-lemonade|offer-dates|warm-hands|holiday-ramadan(?:Dates|Sweets))(?:$|-)/.test(pose);
    }
    function choices(holiday, weather, now = new Date()) {
        if (!seasonal()) holiday=null;
        const list = [];
        const sunset = todaysSunset(weather, now);
        const parts = localParts(now);
        const period = daypart(now, sunset, parts.hour);
        if (Object.hasOwn(holidays, holiday)) {
            list.push({kind:'occasion', pose:'holiday-' + holiday, ...holidays[holiday]});
        } else if (holiday && Object.hasOwn(window.AmrContext?.occasions || {}, holiday)) {
            list.push({kind:'occasion', pose:'holiday-' + holiday, ...window.AmrContext.occasions[holiday]});
        }
        const sky = condition(weather, now);
        if (sky) {
            const temperature = Number.isFinite(weather.tempC) ? ' · ' + weather.tempC + '°C' : '';
            const place = weather.local ? ' nearby' : ' in Cairo';
            list.push({kind:'weather', pose:'weather-' + sky, caption:(conditions[sky] || extremes[sky]) + place + temperature,
                action:skyActions[sky]});
        }
        // A higher-priority holiday can replace Ramadan's banner without
        // changing the daylight routine. Never infer a user's observance.
        const afterSunset = sunset === null ? parts.hour >= 20 && weather?.isDay !== 1 : now >= sunset;
        const ramadan = seasonal() && (holiday==='ramadan' || window.HolidayEngine?.getHijriDate?.(now)?.month===9);
        const caption = timeZone === 'Africa/Cairo' ? periods[period] : periods[period].replace(' in Cairo','');
        list.push({kind:'time', pose:'time-' + period, caption, action:timeActions[period], fasting:ramadan && !afterSunset});
        const sunrise = weather?.sunriseAt;
        const beforeDawn = parts.hour >= 1 && parts.hour < 4.5 &&
            (!Number.isFinite(sunrise) || localDate.format(sunrise) !== localDate.format(now) || sunrise > now);
        if (ramadan && beforeDawn) {
            list.push({kind:'invitation', pose:'holiday-ramadanSuhoor', action:'See the suhoor drum',
                caption:'Before dawn · Amr taps a silent suhoor rhythm.'});
        } else if (ramadan && sunset !== null && now - sunset >= 3600000) {
            list.push({kind:'invitation', pose:'holiday-ramadanSweets', action:'Share the sweets',
                caption:'After iftar · Amr offers a tray of sweets.'});
        }
        if (Object.hasOwn(invitations, holiday) && (holiday !== 'ramadan' || afterSunset)) {
            const [pose, action, caption] = invitations[holiday];
            list.push({kind:'invitation', pose:'holiday-' + pose, caption, action});
        }
        // Optional invitations are available from Today and the idle queue.
        // They never displace the main occasion or a weather warning.
        if (window.AmrContext && parts.hour >= 19 && festive.has(holiday)) {
            list.push({kind:'invitation', pose:'holiday-festiveEvening', action:'Watch the evening lights',
                caption:'Festive evening · Amr watches the lights against the night sky.'});
        }
        if (window.AmrContext && parts.hour >= 7 && parts.hour < 11 && !ramadan && period==='morning') {
            list.push({kind:'invitation', pose:'time-breakfast', action:'Join Amr for breakfast',
                caption:'A breakfast break · Amr opens his breakfast box.'});
        }
        if (seasonal()) addSeasons(list,parts,weather);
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
    const layered = Object.freeze([
        ...Object.keys(extremes).map(key => 'weather-' + key),
        ...Object.keys(seasons).map(key => 'season-' + key),
        'holiday-ramadanSuhoor','holiday-ramadanSweets'
    ]);
    window.AmrScenes = Object.freeze({
        get extraIds() {
            return window.AmrContext ? [...layered, ...Object.keys(window.AmrContext.catalog)] : layered;
        },
        ids: Object.freeze([
            ...Object.keys(holidays).map(key => 'holiday-' + key),
            ...Object.keys(conditions).map(key => 'weather-' + key),
            ...Object.keys(periods).map(key => 'time-' + key),
            ...Object.values(invitations).map(([pose]) => 'holiday-' + pose)
        ]),
        choices,fasting,allowed,seasonal,replay
    });
})();
