/* Shared contact history for the page and the chat portrait. All reactions
   use the book's frame library. No gesture or motion data leaves this page. */
(() => {
    'use strict';
    const families = [
        ['turn-page', 'highlight', 'bookmark', 'save-place'],
        ['drop-pen', 'polish', 'fix-hair'],
        ['paper-storm', 'catch-papers', 'pick-up-papers'],
        ['make-chair', 'edge-seat'],
        ['play-ball', 'play-kick', 'play-spinBall'],
        ['play-music', 'play-drum'],
        ['play-phone', 'play-scroll', 'selfie'],
        ['time-breakfast', 'time-breakfastOffer'],
        ['time-dawn', 'stretch', 'straighten'],
        ['time-morning', 'coffee-break', 'clock-in'],
        ['time-midday', 'lunch-break', 'hydrate'],
        ['time-afternoon', 'tea', 'check-math'],
        ['time-sunset', 'pack-report', 'clock-in'],
        ['time-evening', 'loosen-collar', 'turn-page'],
        ['time-night', 'sleepy', 'wake'],
        ['weather-rain', 'dry-umbrella', 'weather-drizzle', 'make-umbrella'],
        ['weather-downpour', 'weather-splash', 'dry-umbrella'],
        ['weather-scorch', 'weather-fanBreeze', 'weather-coolShade'],
        ['weather-storm', 'weather-stormPeek', 'weather-rain'],
        ['weather-cold', 'weather-warmCup', 'warm-hands', 'season-winter'],
        ['weather-snow', 'weather-snowball', 'weather-snowStar'],
        ['weather-wind', 'jacket-left', 'catch-papers'],
        ['weather-dust', 'weather-dustGuard'],
        ['weather-hot', 'weather-fanBreeze', 'hydrate'],
        ['weather-cloud', 'weather-cloudShape', 'weather-cloudDream'],
        ['weather-fog', 'weather-cloud'],
        ['weather-clear', 'weather-sunPeek'],
        ['weather-clearNight', 'weather-shootingStar', 'weather-wish'],
        ['season-weekend', 'season-weekendRest', 'turn-page'],
        ['season-winter', 'season-winterSnack', 'season-winterMittens'],
        ['season-summer', 'season-watermelon', 'season-iceCream', 'season-beachShade'],
        ['season-school', 'season-schoolNotes', 'season-schoolIdea'],
        ['holiday-ramadanSuhoor', 'holiday-ramadanMoon', 'holiday-ramadan'],
        ['holiday-ramadanSweets', 'holiday-ramadanDates', 'holiday-ramadan'],
        ['holiday-ramadan', 'iftar-clock', 'holiday-ramadanDates'],
        ['holiday-copticChristmas', 'holiday-copticChristmasGift'],
        ['holiday-mothersDay', 'holiday-mothersDayCard'],
        ['holiday-shamElNessim', 'holiday-shamElNessimKite'],
        ['holiday-earthDay', 'holiday-earthDayWater'],
        ['holiday-eidFitr', 'holiday-eidFitrEnvelope'],
        ['holiday-halloween', 'holiday-ghost'],
        ['holiday-festiveEvening', 'holiday-eveningStar']
    ];
    // A follow-up must not announce a different occasion. These actions
    // work in one direction only (e.g. a calculator never triggers Pi Day).
    const followUps = new Map([
        ['newYearEve','holiday-festiveEvening'], ['newYear','holiday-festiveEvening'],
        ['israMiraj','holiday-eveningStar'], ['midShaban','holiday-eveningStar'],
        ['ashura','feel-reflective-1'], ['arafah','feel-reflective-1'],
        ['hijriNewYear','turn-page'], ['nayrouz','holiday-eveningStar'],
        ['suezCanal','holiday-flagWave'], ['octoberSix','holiday-flagWave'],
        ['januaryRevolution','holiday-flagWave'], ['juneRevolution','holiday-flagWave'],
        ['sinaiLiberation','holiday-flagWave'], ['egyptNational','holiday-flagWave'],
        ['christmas','holiday-giftBow'], ['eidAdha','holiday-giftBow'],
        ['valentine','holiday-heart'], ['womensDay','holiday-bloom'],
        ['piDay','check-math'], ['aprilFools','feel-playful-1'],
        ['environment','holiday-bloom'], ['peaceDay','feel-relaxed-2'],
        ['teachersDay','highlight'], ['labourDay','straighten'],
        ['copticEaster','holiday-eveningStar'], ['mawlid','holiday-giftBow']
    ].map(([key,next])=>['holiday-'+key,next]));
    let previous = [], knocked = false, taps = 0, last = -Infinity, pokes = [], patience = 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const playable = id => window.AmrArt?.has(id) && window.AmrScenes?.allowed?.(id) !== false;
    // Session-only. Each signal fades towards its resting level on the next
    // event, so idle tabs need no timer. Never store message or tool contents.
    const effects = {
        poke: {fun:.06, patience:-.12, surprise:.10}, pat:{warmth:.14, patience:.10},
        tickle:{fun:.16, patience:-.08, surprise:.2}, highFive:{warmth:.16, fun:.10, patience:.20},
        carried:{surprise:.20, fun:.05}, thrown:{surprise:.50, fun:.12, patience:-.10},
        shaken:{surprise:.60, patience:-.22, energy:-.05}, startled:{surprise:.35},
        played:{fun:.08, energy:-.03}, thanked:{warmth:.22, patience:.30},
        chatted:{warmth:.05}, finished:{warmth:.04, fun:.05}
    };
    const seconds = {fun:240, warmth:420, patience:45, surprise:12, energy:600};
    const rhythm = {calm:[1,1], sleepy:[.7,1.5], playful:[1.3,.6], affectionate:[1.1,.8],
        shy:[1,1.3], grumpy:[.9,1.5]};
    function baseline() {
        const h = new Date().getHours();
        const energy = h >= 23 || h < 5 ? .25 : h < 7 ? .45 : h < 12 ? .8 : h < 15 ? .65 : h < 20 ? .7 : .5;
        return {fun:.35, warmth:.4, patience:1, surprise:0, energy};
    }
    let drives = baseline(), at = performance.now();
    function settle() {
        const now = performance.now(), dt = Math.max(0,now-at)/1000;
        const rest = baseline();
        for (const k of Object.keys(seconds)) {
            drives[k] = rest[k] + (drives[k]-rest[k])*Math.exp(-dt/seconds[k]);
        }
        at = now;
    }
    function record(kind) {
        if (!Object.hasOwn(effects,kind) || document.hidden || reduced.matches ||
            !['playful','balanced'].includes(window.AmrLife?.mode)) return;
        settle();
        for (const [key,value] of Object.entries(effects[kind]))
            drives[key] = Math.min(1,Math.max(0,drives[key]+value));
    }
    function temperament() {
        settle();
        const {patience, energy, fun, warmth, surprise} = drives;
        const name = patience <= .4 ? 'grumpy' : energy <= .32 ? 'sleepy' :
            fun >= .6 && fun >= warmth ? 'playful' : warmth >= .62 ? 'affectionate' :
            surprise >= .55 && warmth < .45 ? 'shy' : 'calm';
        const [pace,cooldown] = rhythm[name];
        return {name,pace,cooldown};
    }

    // A short run earns one extra gesture only for real, positive results.
    // Existing receipt verification still decides whether it can play.
    let finishes = [];
    function completed(receipt) {
        if (!receipt || !receipt.savedAt || !receipt.tool || receipt.historical || receipt.repeated ||
            receipt.preview || receipt.comparison?.tradeoff || receipt.tone !== 'positive' ||
            ['same','preview','decision','invalid','lookup','worse'].includes(receipt.phase) ||
            ['decision','lookup'].includes(receipt.kind) || document.hidden || reduced.matches ||
            !['playful','balanced'].includes(window.AmrLife?.mode)) return false;
        const now = performance.now();
        finishes = finishes.filter(f => now - f.at < 300000);
        if (finishes.some(f=>f.when === receipt.savedAt && f.tool === receipt.tool)) return false;
        record('finished');
        finishes.push({at:now,when:receipt.savedAt,tool:receipt.tool});
        if (finishes.length < 3) return false;
        finishes = [];
        return true;
    }

    // Never collect a history of keys. Keep just an index into the play
    // shortcut and ignore editors, work controls, modifiers and dialogs.
    const sequence = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
    let matched = 0, keyTime = -Infinity;
    function playKey(e) {
        if (e.repeat) return false;
        if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.defaultPrevented ||
            !['balanced','playful'].includes(window.AmrLife?.mode) || document.hidden || reduced.matches ||
            e.target?.closest?.('input,textarea,select,[contenteditable],dialog,button,[role=slider],[role=textbox],.tool-overlay')) {
            matched = 0;
            return false;
        }
        const now = performance.now();
        if (now-keyTime > 2000) matched = 0;
        keyTime = now;
        const key = e.key?.length === 1 ? e.key.toLowerCase() : e.key;
        matched = sequence[matched] === key ? matched + 1 : key === sequence[0] ? 1 : 0;
        if (matched < sequence.length) return false;
        matched = 0;
        return true;
    }

    function nextScene(pose, consume=true) {
        // The Today tray can play a reprise of the same event.
        const base = pose?.replace(/^(?:encore|inspect|return|settle|start|pause|repeat|unwind|finish)-(?=holiday-|weather-|time-|season-)/,'');
        if (followUps.has(base)) {
            const next = followUps.get(base);
            return playable(next) ? next : undefined;
        }
        // A scene can be a destination as well as the start of its own
        // sequence. Always prefer its own next beat on a fresh touch.
        const group = families.find(items => items[0]===base) || families.find(items => items.includes(base));
        if (!group) return;
        const start = group.indexOf(base) + 1;
        const choices = group.slice(start).concat(group.slice(0, start - 1)).filter(id =>
            playable(id) && (!id.startsWith('holiday-') || window.AmrGallery?.duration(id)));
        const choice = choices.find(id => !previous.includes(id)) || choices[0];
        if (consume && choice) previous = [choice, base];
        return choice;
    }
    function continuation(pose, consume=true) {
        const style = window.AmrLife?.mode;
        if (!pose || document.hidden || reduced.matches || style === 'quiet' || style === 'professional' ||
            window.AmrLife?.cautious?.() || !playable(pose)) return;
        return nextScene(pose, consume);
    }
    const hasContinuation = pose => !!continuation(pose, false);
    function tap({pose, head, side}) {
        const style = window.AmrLife?.mode;
        if (document.hidden || reduced.matches || style === 'quiet' || style === 'professional') return '';
        const now = performance.now();
        taps = now - last < 1000 ? taps + 1 : 1;
        last = now;
        if (taps === 7) taps = 0;
        if (taps !== 0 && taps !== 1 && taps !== 3) return '';
        if (taps === 1 && head) {
            record('pat');
            return side === 'left' ? 'pat-left' : 'pat-right';
        }
        if (window.AmrLife?.cautious?.()) return 'listen';
        if (taps === 0) { record('shaken'); return 'dizzy'; }
        if (taps === 3) { record('tickle'); knocked = !knocked; return knocked ? 'knock-glass' : 'tickle'; }
        const next = continuation(pose);
        if (next) { record('played'); return next; }
        pokes = pokes.filter(t => now - t < 60000);
        // Choose patience once for a series, so a shrug cannot regress to a giggle.
        if (!pokes.length) {
            const mood = temperament().name;
            patience = mood === 'grumpy' ? -1 : style === 'playful' || mood === 'playful' ? 2 : 0;
        }
        record('poke');
        pokes.push(now);
        const count = pokes.length - patience;
        if (count <= 2) return 'poke';
        if (count === 3) return 'bashful';
        return count === 4 ? 'shrug' : 'shy';
    }

    // Recognise a loop about its own centre, including at a screen edge
    // where a complete circle around the figure would go off screen.
    function gesture(points) {
        if (points.length < 6) return;
        const xs = points.map(p => p.x), ys = points.map(p => p.y);
        const width = Math.max(...xs) - Math.min(...xs), height = Math.max(...ys) - Math.min(...ys);
        if (width < 32) return;
        const mean = values => values.reduce((a,b) => a+b, 0) / values.length;
        const x = mean(xs), y = mean(ys);
        let turn = 0, reversals = 0, heading = 0, pivot = xs[0], lastAngle;
        for (const p of points) {
            const angle = Math.atan2(p.y-y, p.x-x);
            if (lastAngle !== undefined) {
                const change = angle-lastAngle;
                turn += Math.atan2(Math.sin(change),Math.cos(change));
            }
            lastAngle = angle;
            const dx = p.x-pivot;
            if (Math.abs(dx) < 9) continue;
            if (heading && Math.sign(dx) !== heading) reversals++;
            heading = Math.sign(dx);
            pivot = p.x;
        }
        if (points.length >= 12 && height >= 32 && Math.abs(turn) > 5) return 'circle-spin';
        if (reversals >= 4) return points.length >= 12 ? 'tickle-zigzag' : undefined;

        // A wave needs three full sweeps. Measure from each turning point so
        // a long swipe with a couple of small corrections cannot qualify.
        if (width < 40 || height > Math.min(24, width * .45)) return;
        const sweep = Math.max(32, width * .55);
        let edge = xs[0], direction = 0, passes = 0;
        for (const current of xs) {
            const travel = current - edge;
            if (direction * travel > 0) edge = current;
            else if (Math.abs(travel) >= sweep) {
                edge = current;
                direction = Math.sign(travel);
                passes++;
            }
        }
        if (passes >= 3) return 'wave-back';
    }

    // Called only by the permission-gated listener. The flat phone may
    // stop sending samples entirely until it is picked up again.
    function sensors() {
        // Repeating a gesture has a cooldown. A different gesture can still
        // respond once the renderer has finished the current reaction.
        const next = Object.create(null);
        let down, flat, twist, heading;
        function reset() { down = flat = twist = heading = null; }
        function offer(pose, now, delay) {
            reset();
            if (now < (next[pose] ?? 0)) return;
            next[pose] = now + delay;
            return pose;
        }
        function posture(x, y, z, now) {
            if (z < -.75) {
                down ??= now;
                flat = null;
                return;
            }
            if (down != null && z > -.3) {
                const elapsed = now - down;
                down = null;
                if (elapsed >= 500) return offer('peek', now, 8000);
            }
            const drift = flat ? Math.hypot(x-flat.x, y-flat.y) : 0;
            if (flat && now-flat.at >= 12000 && (z < .92 || drift > .105))
                return offer('curious-return', now, 10000);
            if (z <= .92) flat = null;
            else if (!flat || (drift > .052 && now-flat.at < 12000)) flat = {x,y,at:now};
        }
        // A comfortable turn on a flat phone can be well below a gyroscope's
        // spike threshold. Measure a continuous arc instead. Reject compass
        // jumps, drift, rocking, posture changes and ordinary screen turns.
        function wheel(deg, z, now) {
            if (!Number.isFinite(deg) || z < .83) { heading=null; return; }
            const start = () => ({angle:deg,at:now,last:now,arc:0});
            if (!heading || now-heading.last>140 || now-heading.at>640) {
                heading=start();
                return;
            }
            const delta=((deg-heading.angle+540)%360)-180;
            if (Math.abs(delta)>35 || delta * Math.sign(heading.arc) < -3) {
                heading=start();
                return;
            }
            heading.angle=deg;
            heading.last=now;
            heading.arc+=delta;
            if (now-heading.at>=100 && Math.abs(heading.arc)>=46)
                return offer('spin',now,5000);
        }
        function rotation(rate, now) {
            if (!Number.isFinite(rate) || Math.abs(rate) < 120) { twist = null; return; }
            if (Math.abs(rate) < 300 || twist?.done) return;
            if (!twist || rate*twist.rate < 0 || now-twist.last > 120) twist = {rate, at:now};
            twist.last = now;
            if (now-twist.at < 150) return;
            const result = offer('spin', now, 5000);
            twist = {done:true};
            return result;
        }
        return {posture, rotation, wheel, reset, get flatSince(){ return flat?.at; }};
    }
    function reset() {
        matched = 0;
        finishes = [];
        drives = baseline();
        at = performance.now();
        previous = [];
        taps = 0;
        pokes = [];
        last = -Infinity;
    }
    window.addEventListener('amr-mode-change', reset);
    window.addEventListener('amr-sync-scope-change', reset);
    window.AmrInteractions = Object.freeze({tap, continuation, hasContinuation, gesture, sensors, temperament, record, completed, playKey});
})();
