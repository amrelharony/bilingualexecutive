/* Amr looks toward the pointer, or follows relative phone tilt after a reader opts in. */
(() => {
    'use strict';
    const companion = document.getElementById('amr-page-companion');
    const home = document.getElementById('meet-amr');
    if (!companion || !home) return;
    const figure = home.querySelector('.amr-character');
    const stage = home.querySelector('.amr-stage');
    const controls = Array.from(document.querySelectorAll('[data-amr-tilt]'));
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const touch = navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches;
    const orientation = window.DeviceOrientationEvent;
    const motion = window.DeviceMotionEvent;
    const supported = window.isSecureContext && !!(orientation || motion);
    const visible = new Set();
    let enabled = false;
    let listening = false;
    let following = false;
    let paused = false;
    let requesting = false;
    let attempt = 0;
    let feedback = '';
    let neutral;
    let orientationAllowed = false, motionAllowed = false, received = false;
    let lastSensorCue = -9000, sensorZone = '', gravityReady = false, lowSince = null, flying = null, tiltX = 0;
    let readingTimeout;
    let touchTimeout;
    let touching = false;
    let sceneVisible;
    let frame = 0;
    let look = null;
    const pageFigure = companion.querySelector('.amr-page-figure');
    const attention = new WeakMap();
    const quietActions = [
        ['idle', 3650, 14000], ['doze', 3550, 31000], ['look-up', 650, 27000], ['thinking', 1700, 33000]
    ];
    let restTimer, wakeTimer, asleep, restDue = 0, restStep = 0;
    let coffeeServed = false;
    let previousPointer, touchY, scrollDirection, scrollAt = 0, scrollTimer, lastScrollCue = -10000;

    function cue(actor, pose, duration, source = 'attention') {
        const detail = { pose, duration, source, played: false };
        actor?.dispatchEvent(new CustomEvent('amr-life', { detail }));
        return detail.played;
    }
    function scheduleRest(wait) {
        restDue = performance.now() + wait;
        if (following && !restTimer) restTimer = setTimeout(rest, wait);
    }
    function wake() {
        clearTimeout(wakeTimer);
        if (asleep) cue(asleep, 'wake', 820);
        asleep = null;
    }
    function rest() {
        restTimer = 0;
        if (!following) return;
        const wait = restDue - performance.now();
        if (wait > 0) { restTimer = setTimeout(rest, wait); return; }
        if (document.activeElement?.matches('input,textarea,select,[contenteditable=true]') ||
            document.querySelector('#amr-quick-actions:not([hidden])') || document.querySelector('[data-dragging]')) return;
        const actor = activeFigure();
        if (!actor) return;
        if (!coffeeServed || restStep === quietActions.length) {
            const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
            coffeeServed = cue(actor, hour >= 12 && hour <= 14 ? 'lunch' : 'coffee', 3300);
            restStep = 0;
            scheduleRest(23000);
            return;
        }
        const [pose, duration, interval] = quietActions[restStep];
        if (cue(actor, pose, duration) && pose === 'doze') { asleep = actor; wakeTimer = setTimeout(wake, duration); }
        restStep++;
        scheduleRest(interval);
    }
    function engaged() {
        if (asleep) wake();
        restStep = 0;
        scheduleRest(coffeeServed ? 30000 : 7200);
    }
    function forget(actor) {
        const prior = attention.get(actor);
        if (prior) { clearTimeout(prior.hover); prior.zone = ''; }
    }
    function notice(actor, box) {
        if (!actor || !('x' in look) || !('y' in look)) return;
        const dx = look.x - box.left - box.width / 2, dy = look.y - box.top - box.height / 2;
        const margin = Math.min(105, Math.max(52, box.width * .85));
        const inside = Math.abs(dx) <= box.width / 2 && Math.abs(dy) <= box.height / 2;
        let state = attention.get(actor);
        if (!state) { state = { last: -10000, bashful: -20000, startled: -14000, zone: '' }; attention.set(actor, state); }
        const distant = Math.abs(dx) > box.width / 2 + margin || Math.abs(dy) > box.height / 2 + margin;
        if (look.control || (!look.pressed && distant) || (look.pressed && inside)) {
            forget(actor); return;
        }
        const horizontal = dx < 0 ? 'left' : 'right', vertical = dy < 0 ? 'up' : 'down';
        const angle = Math.atan2(Math.abs(dy), Math.abs(dx));
        const direction = angle < .36 ? horizontal : angle > 1.21 ? vertical : vertical + '-' + horizontal;
        const zone = inside ? (look.y < box.top + box.height * .34 ? 'head' : 'body') : direction;
        const now = performance.now();
        if (zone !== state.zone) {
            clearTimeout(state.hover);
            const approaching = !state.zone;
            state.zone = zone;
            state.entryX = look.x;
            if (now - state.last > (inside ? 600 : 3400)) {
                if (approaching && !look.pressed && look.speed > 1.65 && now - state.startled > 14000) {
                    if (cue(actor, 'startle', 850)) state.startled = state.last = now;
                } else if (cue(actor, inside ? 'curious' : 'look-' + zone, inside ? 1050 : 650)) state.last = now;
            }
        } else if (zone === 'head' && Math.abs(look.x - state.entryX) > box.width * .34 && now - state.last > 650) {
            state.last = now; state.entryX = look.x; cue(actor, 'pat', 900);
        }
        if (inside && !look.pressed && now - state.bashful > 20000) {
            clearTimeout(state.hover);
            state.hover = setTimeout(() => {
                if (!following || !state.zone || actor.matches(':active')) return;
                if (cue(actor, 'bashful', 1080)) state.bashful = performance.now();
            }, 1220);
        }
    }

    function updateButtons() {
        let label = enabled ? 'Disable tilt' : 'Enable tilt';
        if (!window.isSecureContext) label = 'Tilt needs HTTPS';
        else if (!supported) label = 'Tilt unavailable on this device';
        else if (reduced.matches) label = 'Tilt paused for reduced motion';
        else if (requesting) label = 'Requesting tilt access…';
        else if (feedback) label = feedback;
        else if (listening && !received) label = 'Waiting for phone tilt…';
        else if (enabled && !orientationAllowed) label = 'Disable motion gestures';
        controls.forEach(button => {
            if (button.hidden !== !touch) button.hidden = !touch;
            button.disabled = !supported || reduced.matches || requesting;
            button.setAttribute('aria-pressed', String(enabled));
            const text = button.querySelector('[data-tilt-label]');
            if (text.textContent !== label) text.textContent = label;
        });
    }
    function clearLook() {
        cancelAnimationFrame(frame);
        frame = 0;
        look = null;
        clearTimeout(touchTimeout);
        touching = false;
        if (pageFigure) forget(pageFigure);
        if (figure) forget(figure);
        companion.style.removeProperty('--lean');
        companion.style.removeProperty('--shift');
        home.style.removeProperty('--amr-stage-lean');
    }
    const clamp = value => Math.max(-1, Math.min(1, value));
    function applyLook() {
        frame = 0;
        if (!look || !following) return;
        const relative = box => {
            if ('tilt' in look) return look.tilt;
            return clamp((look.x - box.left - box.width / 2) / Math.max(115, innerWidth * .36));
        };
        const pageVisible = visible.has(companion) && !companion.hidden;
        const homeVisible = visible.has(stage);
        const pageBox = pageVisible && 'x' in look ? companion.getBoundingClientRect() : null;
        const homeBox = homeVisible && 'x' in look ? figure.getBoundingClientRect() : null;
        if (pageVisible) {
            const offset = relative(pageBox);
            companion.style.setProperty('--lean', (offset * 7).toFixed(2) + 'deg');
            companion.style.setProperty('--shift', (offset * 3).toFixed(2) + 'px');
            if (pageBox) notice(pageFigure, pageBox);
        }
        if (homeVisible) {
            home.style.setProperty('--amr-stage-lean', (relative(homeBox) * 5).toFixed(2) + 'deg');
            if (homeBox) notice(figure, homeBox);
        }
    }
    function schedule(direction) {
        look = direction;
        if (!frame) frame = requestAnimationFrame(applyLook);
    }
    function pointer(event) {
        if (!event.isPrimary || event.target.closest?.('[data-amr-tilt]')) return;
        if (event.pointerType === 'touch') {
            if (event.type !== 'pointerdown') return;
            touchY = event.clientY;
            touching = true;
            clearTimeout(touchTimeout);
            touchTimeout = setTimeout(clearLook, 550);
        } else if (event.buttons || event.type !== 'pointermove') return;
        const gap = previousPointer?.type === event.pointerType ? event.timeStamp - previousPointer.time : Infinity;
        const speed = previousPointer && gap < 150 ? Math.hypot(event.clientX - previousPointer.x, event.clientY - previousPointer.y) / Math.max(14, gap) : 0;
        previousPointer = { x: event.clientX, y: event.clientY, time: event.timeStamp, type: event.pointerType };
        const control = event.target.closest?.('input,select,textarea,[contenteditable=true],#amr-quick-actions');
        engaged();
        schedule({ x: event.clientX, y: event.clientY, pressed: event.type === 'pointerdown', speed, control: !!control });
    }
    function wheel(event) {
        if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
            scrollDirection = event.deltaY > 0 ? 'down' : 'up'; scrollAt = performance.now();
        }
    }
    function keyActivity(event) {
        engaged();
        if (event.target.closest?.('input,select,textarea,button,[contenteditable=true]') || event.altKey || event.metaKey || event.ctrlKey) return;
        if (['PageDown','ArrowDown','PageUp','ArrowUp',' '].includes(event.key)) {
            scrollDirection = event.key.endsWith('Up') || event.key === ' ' && event.shiftKey ? 'up' : 'down';
            scrollAt = performance.now();
        }
    }
    function touchMove(event) {
        const y = event.touches[0]?.clientY;
        if (touchY != null && y != null && Math.abs(y - touchY) >= 4) {
            scrollDirection = y < touchY ? 'down' : 'up'; scrollAt = performance.now(); touchY = y;
        }
    }
    function scrolling() {
        if (!scrollDirection || performance.now() - scrollAt > 1200) return;
        engaged();
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
            const now = performance.now(), dir = scrollDirection;
            scrollDirection = null;
            if (!following || !dir || now - lastScrollCue < 5000 ||
                document.activeElement?.matches('input,textarea,select,[contenteditable=true]')) return;
            const actor = visible.has(companion) && !companion.hidden ? pageFigure : figure;
            if (cue(actor, 'look-' + dir, 640)) lastScrollCue = now;
        }, 190);
    }
    function leave(event) {
        if (event.pointerType !== 'touch' && !event.relatedTarget) clearLook();
    }
    function screenAngle() {
        return screen.orientation?.angle ?? window.orientation ?? 0;
    }
    function calibrate() {
        neutral = null;
        gravityReady = received = false; lowSince = flying = null; tiltX = 0; sensorZone = ''; lastSensorCue = -9000;
        pageFigure?.dispatchEvent(new Event('amr-sensor-stop'));
        figure?.dispatchEvent(new Event('amr-sensor-stop'));
        clearLook();
    }
    function activeFigure() { return visible.has(companion) && !companion.hidden ? pageFigure : visible.has(stage) ? figure : null; }
    function signal() {
        clearTimeout(readingTimeout);
        if (!received) { received = true; updateButtons(); }
    }
    function waitForSignal() {
        clearTimeout(readingTimeout);
        readingTimeout = setTimeout(() => {
            enabled = false;
            feedback = 'No tilt signal · retry';
            availability();
        }, 5000);
    }
    function screenChanged() {
        calibrate();
        if (listening) { waitForSignal(); updateButtons(); }
    }
    const delta = (value, initial) => (value - initial + 540) % 360 - 180;
    function shareTilt(roll, pitch) {
        window.dispatchEvent(new CustomEvent('app-tilt-sample', { detail: { roll, pitch } }));
    }
    function rotate(event) {
        if (!Number.isFinite(event.gamma) || !Number.isFinite(event.beta)) return;
        const angle = screenAngle();
        if (!neutral || neutral.angle !== angle) {
            neutral = { gamma: event.gamma, beta: event.beta, angle };
        }
        signal();
        shareTilt(clamp(event.gamma / 90), clamp(event.beta / 120));
        if (touching) return;
        const radians = angle * Math.PI / 180;
        const horizontal = delta(event.gamma, neutral.gamma) * Math.cos(radians) + delta(event.beta, neutral.beta) * Math.sin(radians);
        const vertical = delta(event.beta, neutral.beta) * Math.cos(radians) - delta(event.gamma, neutral.gamma) * Math.sin(radians);
        tiltX = horizontal;
        schedule({ tilt: clamp(horizontal / 25) });
        if (flying) return;
        const amount = Math.hypot(horizontal, vertical);
        if (amount < 7) { sensorZone = ''; return; }
        if (amount < 13) return;
        const bearing = Math.atan2(Math.abs(vertical), Math.abs(horizontal));
        const x = horizontal < 0 ? 'left' : 'right', y = vertical < 0 ? 'up' : 'down';
        const zone = amount > 43 ? 'startle' : 'look-' + (bearing < .36 ? x : bearing > 1.21 ? y : y + '-' + x);
        const now = performance.now();
        if (zone !== sensorZone && now - lastSensorCue > (zone === 'startle' ? 1250 : 2900) &&
            cue(activeFigure(), zone, zone === 'startle' ? 900 : 680, 'sensor')) {
            lastSensorCue = now; sensorZone = zone;
        }
    }
    function accelerate(event) {
        const vector = event.accelerationIncludingGravity;
        if (!vector || ![vector.x, vector.y, vector.z].every(Number.isFinite)) return;
        const magnitude = Math.hypot(vector.x, vector.y, vector.z);
        const now = performance.now();
        signal();
        if (magnitude >= 6) {
            lowSince = null;
            if (flying) { cue(flying, 'land', 820, 'sensor'); lastSensorCue = now; flying = null; }
            if (magnitude <= 14) gravityReady = true;
            return;
        }
        if (!gravityReady || magnitude >= 3 || touching) { lowSince = null; return; }
        if (lowSince === null || now - lowSince > 700) { lowSince = now; return; }
        if (now - lowSince >= 70) {
            const actor = activeFigure();
            if (cue(actor, tiltX < 0 || !tiltX && vector.x < 0 ? 'fly-left' : 'fly-right', 1250, 'sensor')) flying = actor;
            gravityReady = false; lowSince = null;
        }
    }
    function availability() {
        const viewAvailable = !document.hidden && !paused && !document.querySelector('dialog[open]');
        if (sceneVisible !== viewAvailable) {
            sceneVisible = viewAvailable;
            document.dispatchEvent(new Event('amr-scene-visibility'));
        }
        const blocked = !viewAvailable || reduced.matches || document.body.classList.contains('zen-mode') ||
            companion.matches('[data-dragging]') ||
            companion.querySelector('[data-dragging]') || stage.querySelector('[data-dragging]');
        const active = !blocked && ((visible.has(companion) && !companion.hidden) || visible.has(stage));
        if (Boolean(active) !== following) {
            following = Boolean(active);
            if (following) {
                engaged();
                document.addEventListener('pointermove', pointer, { passive: true });
                document.addEventListener('pointerdown', pointer, { passive: true });
                document.addEventListener('pointerout', leave, { passive: true });
                document.addEventListener('pointercancel', clearLook, { passive: true });
                document.addEventListener('keydown', keyActivity, { passive: true });
                document.addEventListener('wheel', wheel, { passive: true });
                document.addEventListener('touchmove', touchMove, { passive: true });
                document.addEventListener('scroll', scrolling, { capture: true, passive: true });
            } else {
                document.removeEventListener('pointermove', pointer);
                document.removeEventListener('pointerdown', pointer);
                document.removeEventListener('pointerout', leave);
                document.removeEventListener('pointercancel', clearLook);
                document.removeEventListener('keydown', keyActivity);
                document.removeEventListener('wheel', wheel);
                document.removeEventListener('touchmove', touchMove);
                document.removeEventListener('scroll', scrolling, true);
                clearTimeout(scrollTimer); scrollDirection = null; previousPointer = null;
                clearTimeout(restTimer); clearTimeout(wakeTimer); restTimer = 0; asleep = null;
                pageFigure?.dispatchEvent(new Event('amr-attention-stop'));
                figure?.dispatchEvent(new Event('amr-attention-stop'));
                clearLook();
            }
        }
        const readSensor = enabled && following;
        if (readSensor !== listening) {
            listening = readSensor;
            clearTimeout(readingTimeout);
            calibrate();
            if (listening) {
                if (orientationAllowed) window.addEventListener('deviceorientation', rotate, { passive: true });
                if (motionAllowed) window.addEventListener('devicemotion', accelerate, { passive: true });
                waitForSignal();
            } else {
                window.removeEventListener('deviceorientation', rotate);
                window.removeEventListener('devicemotion', accelerate);
                shareTilt(0, 0);
            }
        }
        updateButtons();
    }
    async function permission(api) {
        if (!api) return false;
        if (typeof api.requestPermission !== 'function') return true;
        try { return await api.requestPermission() === 'granted'; }
        catch { return false; }
    }
    async function toggle(event) {
        if (!event.isTrusted || requesting || reduced.matches || !supported) return;
        feedback = '';
        if (enabled) {
            enabled = false;
            clearLook();
            availability();
            return;
        }
        const current = ++attempt;
        try {
            requesting = true;
            // Both platform prompts start inside the trusted click, before its activation expires.
            const both = [permission(orientation), permission(motion)];
            updateButtons();
            const [canTilt, canMove] = await Promise.all(both);
            if (current === attempt && !reduced.matches) {
                orientationAllowed = canTilt; motionAllowed = canMove;
                enabled = canTilt || canMove;
                if (!enabled) feedback = 'Tilt blocked · retry';
            }
        } finally {
            if (current === attempt) requesting = false;
            availability();
        }
    }
    controls.forEach(button => button.addEventListener('click', toggle));
    const intersection = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) visible.add(entry.target);
            else visible.delete(entry.target);
        });
        availability();
    });
    intersection.observe(companion);
    intersection.observe(stage);
    const state = new MutationObserver(availability);
    state.observe(companion, { subtree: true, attributes: true, attributeFilter: ['hidden', 'data-dragging'] });
    state.observe(figure, { attributes: true, attributeFilter: ['data-dragging'] });
    state.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    function watchDialog(dialog) { state.observe(dialog, { attributes: true, attributeFilter: ['open'] }); }
    document.querySelectorAll('dialog').forEach(watchDialog);
    const dialogs = new MutationObserver(records => {
        for (const record of records) {
            for (const node of record.addedNodes) if (node.nodeName === 'DIALOG') watchDialog(node);
        }
        availability();
    });
    dialogs.observe(document.body, { childList: true });
    reduced.addEventListener('change', () => {
        if (reduced.matches) { ++attempt; requesting = enabled = false; feedback = ''; clearLook(); }
        availability();
    });
    document.addEventListener('visibilitychange', availability);
    window.addEventListener('pagehide', () => { paused = true; availability(); });
    window.addEventListener('pageshow', () => { paused = false; availability(); });
    window.addEventListener('orientationchange', screenChanged);
    screen.orientation?.addEventListener?.('change', screenChanged);
    updateButtons();
})();
