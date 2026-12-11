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
    let lastSensorCue = -9000, sensorZone = '', tiltStartled = false, gravityReady = false, lowSince = null, flying = null, tiltX = 0;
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
    let coffeeServed = false, quietVisits = 0;
    let previousPointer, touchY, scrollDirection, scrollAt = 0, scrollTimer, lastScrollCue = -10000;

    function cue(actor, pose, duration, source = 'attention', caption = '') {
        const detail = { pose, duration, source, caption, played: false };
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
            document.querySelector('[data-dragging]')) return;
        const actor = activeFigure();
        if (!actor) return;
        // A short contextual visit leaves the tool free to report the next edit immediately.
        const scene = quietVisits++ % 3 === 0 && window.AmrPose?.ambientScene?.();
        if (scene && cue(actor, scene.pose, 3100, 'ambience', scene.caption)) {
            scheduleRest(27000);
            return;
        }
        if (!coffeeServed || restStep === quietActions.length) {
            const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
            coffeeServed = cue(actor, hour >= 12 && hour <= 14 ? 'lunch' : 'coffee', 3300, 'rest');
            restStep = 0;
            scheduleRest(23000);
            return;
        }
        const [pose, duration, interval] = quietActions[restStep];
        if (cue(actor, pose, duration, 'rest') && pose === 'doze') { asleep = actor; wakeTimer = setTimeout(wake, duration); }
        restStep++;
        scheduleRest(interval);
    }
    function engaged() {
        if (asleep) wake();
        restStep = 0;
        scheduleRest(coffeeServed ? 30000 : 7200);
    }
    const bearings = ['right','down-right','down','down-left','left','up-left','up','up-right'];
    function direction(dx, dy, deadX, deadY, previous) {
        if (Math.abs(dx) <= deadX && Math.abs(dy) <= deadY) return 'center';
        const sector = Math.atan2(dy, dx) * 4 / Math.PI;
        const old = bearings.indexOf(previous);
        // Keep the current drawing near a sector boundary, even on noisy sensors.
        if (old >= 0 && Math.abs((sector - old + 12) % 8 - 4) < .61) return previous;
        return bearings[(Math.round(sector) + 8) % 8];
    }
    function forget(actor) {
        const state = attention.get(actor);
        if (state) {
            clearTimeout(state.hover);
            state.inside = false;
            state.zone = '';
        }
        actor?.dispatchEvent(new Event('amr-gaze-stop'));
    }
    function notice(actor, box) {
        if (look.control) { forget(actor); return; }
        const dx = look.x - box.left - box.width / 2;
        const dy = look.y - box.top - box.height * .21;
        const inside = look.x >= box.left && look.x <= box.right && look.y >= box.top && look.y <= box.bottom;
        if (look.pressed && inside) { forget(actor); return; }
        let state = attention.get(actor);
        if (!state) {
            state = { zone:'', inside:false, startled:-15000, listened:-15000, patted:-3000 };
            attention.set(actor, state);
        }
        const now = performance.now();
        const zone = direction(dx, dy, box.width * .12, box.height * .09, state.zone);
        if (zone !== state.zone && cue(actor, 'gaze-' + zone, 0, 'gaze')) state.zone = zone;
        if (inside && !state.inside && !look.pressed) {
            state.entryX = look.x;
            if (look.speed > 1.85 && now - state.startled > 15000 && cue(actor, 'startle', 650)) state.startled = now;
            if (now - state.listened > 14000) {
                state.hover = setTimeout(() => {
                    if (following && state.inside && !actor.matches(':active') && cue(actor, 'listen', 1550)) state.listened = performance.now();
                }, 1250);
            }
        } else if (!inside) clearTimeout(state.hover);
        else if (dy < box.height * .13 && Math.abs(look.x - state.entryX) > box.width * .34 && now - state.patted > 1300) {
            state.entryX = look.x;
            if (cue(actor, 'pat', 900)) state.patted = now;
        }
        state.inside = inside;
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
    }
    const clamp = value => Math.max(-1, Math.min(1, value));
    function applyLook() {
        frame = 0;
        if (!look || !following) return;
        const actor = activeFigure();
        if (actor) notice(actor, actor.getBoundingClientRect());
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

        } else if (event.buttons || event.type !== 'pointermove') return;
        const gap = previousPointer?.type === event.pointerType ? event.timeStamp - previousPointer.time : Infinity;
        const speed = previousPointer && gap < 150 ? Math.hypot(event.clientX - previousPointer.x, event.clientY - previousPointer.y) / Math.max(14, gap) : 0;
        previousPointer = { x: event.clientX, y: event.clientY, time: event.timeStamp, type: event.pointerType };
        const control = event.target.closest?.('input,select,textarea,[contenteditable=true],[role=slider]');
        engaged();
        clearTimeout(touchTimeout);
        touchTimeout = setTimeout(clearLook, event.pointerType === 'touch' ? 800 : 3300);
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
            const shell = document.querySelector('.app-shell');
            const reading = shell?._x_dataStack && window.Alpine?.$data(shell).viewMode === 'ebook';
            if (cue(actor, reading ? 'bookmark' : 'gaze-' + dir, reading ? 1800 : 640)) lastScrollCue = now;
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
        gravityReady = received = tiltStartled = false; lowSince = flying = null; tiltX = 0; sensorZone = ''; lastSensorCue = -9000;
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
        if (flying) return;
        const amount = Math.hypot(horizontal, vertical);
        if (amount < 32) tiltStartled = false;
        if (amount < 7) {
            if (sensorZone) activeFigure()?.dispatchEvent(new Event('amr-sensor-stop'));
            sensorZone = '';
            return;
        }
        const now = performance.now();
        const bearing = direction(horizontal, vertical, 7, 7, sensorZone);
        if (amount > 43 && !tiltStartled && cue(activeFigure(), 'startle', 850, 'sensor')) {
            tiltStartled = true; lastSensorCue = now; sensorZone = ''; return;
        }
        if (amount >= 11 && bearing !== sensorZone && now - lastSensorCue > (tiltStartled ? 850 : 120) &&
            cue(activeFigure(), 'gaze-' + bearing, 0, 'sensor')) {
            lastSensorCue = now; sensorZone = bearing;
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
