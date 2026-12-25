/* Amr looks toward the pointer, or follows relative phone tilt after a reader opts in. */
(() => {
    'use strict';
    const companion = document.getElementById('amr-page-companion');
    if (!companion) return;
    const controls = Array.from(document.querySelectorAll('[data-amr-tilt]'));
    const pageToggle = document.querySelector('[data-amr-page-toggle]');
    const pageOff = () => pageToggle?.getAttribute?.('aria-pressed') === 'false';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const touch = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches || matchMedia('(any-pointer: coarse)').matches;
    const orientation = window.DeviceOrientationEvent;
    const motion = window.DeviceMotionEvent;
    const supported = window.isSecureContext && !!(orientation || motion);
    let inView = false;
    let enabled = false;
    let listening = false;
    let preview = false;
    let following = false;
    let paused = false;
    let requesting = false;
    let attempt = 0;
    let feedback = '';
    let neutral, gravitySign, lastLean = '';
    let orientationAllowed = false, motionAllowed = false, motionReady = false, received = '';
    let lastSensorCue = -9000, sensorZone = '', tiltStartled = false, gravityReady = false, lowSince = null, flying = null, tiltX = 0;
    let readingTimeout;
    let touchTimeout, glanceTimer, tiltSector;
    let touching = false;
    let frame = 0;
    let look = null;
    const pageFigure = companion.querySelector('.amr-page-figure');
    const attention = new WeakMap();
    let previousPointer;
    const formField = 'input,textarea,select,[contenteditable=true],[role=slider],[role=textbox]';
    const mode = () => window.AmrLife?.mode || 'balanced';
    const playful = () => mode() === 'playful';
    const checkingTilt = () => !!document.getElementById('amr-phone-check')?.getClientRects().length;
    const activeTask = () => /^(?:tool-|thinking$|reading$|cheer$)/.test(window.AmrPose?.current?.pose || '');
    const interrupted = () => !following || companion.dataset.yielding || companion.dataset.scrolling ||
        document.activeElement?.matches(formField) || window.AmrStage?.eligible() === false;
    const expressive = () => playful() && !activeTask() && !interrupted();
    // Deliberate phone gestures come with tilt. Keep ambient activity and
    // incidental jolts independent of the reader’s permission decision.
    const gestureReady = () => (playful() || mode() === 'balanced') && !activeTask() && !interrupted();
    const physics = (pose,force) => window.AmrCharacter?.motion(pose,force) || pose;
    const cooldown = duration => mode() === 'playful' ? duration * .53 : duration;
    let hoverTarget, hoverId = '', hoverTimer;
    let swiping, lastSwipe = -6000, lastStartle = -16000;
    let lastRotate = -4000, lastShake = -12000, sensorLockedUntil = 0;
    const shakeSteps = new Map();
    let incidentalStartle = false;
    let lastSkid = -Infinity, spinUntil = 0;
    let physicalPose = '';

    const canGreet = () => (playful() || mode() === 'balanced') && !activeTask() && !interrupted() && !checkingTilt();
    function cue(actor, pose, duration, source = 'attention', caption = '', after) {
        if (interrupted() || mode() === 'quiet' || reduced.matches) return false;
        if (source === 'contact') {
            // A deliberate stroke may interrupt a shy hover, never a hold or a tool.
            if (!canGreet() || pose === 'bashful' && window.AmrStage?.busy?.()) return false;
            source = 'attention';
        } else if (source === 'sensor' ? !gestureReady() : source !== 'gaze' && !expressive()) return false;
        const detail = { pose, duration, source, caption, after, played: false };
        actor?.dispatchEvent(new CustomEvent('amr-life', { detail }));
        return detail.played;
    }
    // Use actual mouse samples, not the slower frames that drive the gaze.
    // A quick stroke can enter and leave the head in one animation frame.
    let dwellAt, dwellTimer, greeted = false, lastBashful = -Infinity, lastPat = -Infinity;
    const stroke = [];
    // A single glance back to the reader after following a point of interest.
    // Let the current illustration keep its expression, stance and props.
    let faceTimer, contactTimer, lastContact = -Infinity;
    function endContact() {
        if (look) look.canReturn = false;
        clearTimeout(faceTimer);
        clearTimeout(contactTimer);
        delete pageFigure.dataset.amrContact;
    }
    function meetReader(kind) {
        const now = performance.now();
        if (!canGreet() || !activeFigure() || window.AmrRest?.active || window.AmrStage?.busy?.() ||
            window.AmrLife?.cautious?.() || reduced.matches || navigator.connection?.saveData ||
            document.hidden || hoverTarget || lastLean || nodTimer || glanceTimer ||
            now-lastContact < (playful() ? 4000 : 7000)) return;
        lastContact = now;
        pageFigure.dataset.amrContact = kind;
        contactTimer = setTimeout(endContact,820);
    }
    function settleLook() {
        const acknowledge = look?.canReturn && !interrupted() && Math.hypot(targetX,targetY) > .22;
        clearLook();
        if (acknowledge) meetReader('return');
    }
    for (const event of ['amr-pose-change','amr-rest-change','amr-mode-change','hashchange'])
        window.addEventListener(event,endContact);
    for (const event of ['pointerdown','keydown','input'])
        document.addEventListener(event,endContact,{capture:true,passive:true});
    document.addEventListener('focusin',event=>{
        // A first tap can focus the scrollable reading surface in Chrome.
        // Keep that tap's glance while handing real controls their focus.
        if (look?.pressed && event.target.matches?.('#app-content,.reader-scroll')) return;
        endContact();
    },{capture:true,passive:true});
    function leaveFigure() {
        clearTimeout(faceTimer);
        if (pageFigure.dataset.amrContact === 'face') endContact();
        if (!dwellAt && !greeted && !stroke.length) return;
        clearTimeout(dwellTimer);
        dwellAt = null;
        greeted = false;
        stroke.length = 0;
    }
    window.addEventListener('amr-life-play', ({detail}) => {
        // Ending a traced gesture on his head is not a second hover request.
        if (detail?.played && ['circle-spin','tickle-zigzag','wave-back'].includes(detail.pose)) leaveFigure();
    });
    function onFigure(event) {
        if (event.pointerType !== 'mouse' || event.buttons || event.type !== 'pointermove' ||
            !(event.target === pageFigure || pageFigure.contains?.(event.target)) || !canGreet()) {
            leaveFigure();
            return;
        }
        const box = pageFigure.getBoundingClientRect();
        const x = event.clientX - box.left, y = event.clientY - box.top;
        if (x < 0 || y < 0 || x > box.width || y > box.height) {
            leaveFigure();
            return;
        }
        if (!greeted && (!dwellAt || Math.hypot(x - dwellAt.x, y - dwellAt.y) > 6)) {
            clearTimeout(dwellTimer);
            if (!dwellAt && performance.now()-lastBashful >= 20000) window.AmrArt?.warm?.('bashful');
            dwellAt = { x, y };
            clearTimeout(faceTimer);
            if (y <= box.height*.34 && Math.abs(x-box.width/2) < box.width*.3) {
                faceTimer = setTimeout(() => {
                    if (!greeted && !pageFigure.matches(':active')) meetReader('face');
                },210);
            } else if (pageFigure.dataset.amrContact) endContact();
            dwellTimer = setTimeout(() => {
                const now = performance.now();
                if (now - lastBashful < 20000 || pageFigure.matches(':active')) return;
                if (cue(pageFigure, 'bashful', 1520, 'contact')) {
                    lastBashful = now;
                    greeted = true;
                }
            }, 1200);
        }
        if (y >= box.height * .34) { stroke.length = 0; return; }
        const now = performance.now();
        while (stroke.length && now - stroke[0].at > 500) stroke.shift();
        if (!stroke.length) window.AmrArt?.warm?.('pat');
        stroke.push({ x, at:now });
        const dx = x - stroke[0].x;
        if (Math.abs(dx) <= box.width * .55 || now - lastPat < 1500 ||
            stroke.some((p,i) => i && (p.x - stroke[i - 1].x) * dx < 0)) return;
        const side = dx < 0 ? 'pat-left' : 'pat-right';
        if (cue(pageFigure, window.AmrArt?.has?.(side) ? side : 'pat', 1200, 'contact')) {
            window.AmrInteractions?.record?.('pat');
            lastPat = now;
            greeted = true;
            stroke.length = 0;
            clearTimeout(dwellTimer);
        }
    }
    pageFigure.addEventListener('pointerleave', leaveFigure);
    pageFigure.addEventListener('pointercancel', leaveFigure);
    window.addEventListener('amr-pose-change', leaveFigure);
    window.addEventListener('hashchange', leaveFigure);
    // The rig can follow sixteen directions. Static fallbacks have eight views.
    const bearings = ['up','up-right','right','down-right','down','down-left','left','up-left'];
    function aim(dx, dy, previous, dead, range) {
        const distance = Math.hypot(dx, dy);
        if (distance < dead) { track(0, 0); return null; }
        const angle = (Math.atan2(dx, -dy) * 8 / Math.PI + 16) % 16;
        // Hysteresis keeps a stationary finger or noisy sensor from flickering.
        const sector = previous != null && Math.abs((angle - previous + 24) % 16 - 8) < .63
            ? previous : Math.round(angle) % 16;
        const radians = sector * Math.PI / 8;
        const reach = Math.min(1, distance / range);
        track(Math.sin(radians) * reach, -Math.cos(radians) * reach);
        return sector;
    }
    const direction = sector => sector == null ? 'center' : bearings[Math.round(sector / 2) % 8];
    function forget(actor) {
        const state = attention.get(actor);
        if (state) {
            clearTimeout(state.turn);
            state.waiting = '';
            state.zone = '';
            state.sector = null;
        }
        actor?.dispatchEvent(new Event('amr-gaze-stop'));
    }
    // In Playful a deliberate pause can preview a card. Reading a list or
    // navigating it by keyboard should never start a series of prop changes.
    function hover(card) {
        if (card && !expressive()) card = null;
        if (hoverTarget === card) return;
        clearTimeout(hoverTimer);
        hoverTarget = card;
        if (hoverId) {
            hoverId = '';
            window.dispatchEvent(new CustomEvent('amr-tool-hover', {detail:{tool:''}}));
        }
        if (card) hoverTimer = setTimeout(() => {
            if (!expressive() || hoverTarget !== card || !card.isConnected || !card.getClientRects().length ||
                card.disabled || card.closest('[inert], [aria-disabled=true]')) return;
            const app = window.Alpine?.$data(document.querySelector('.app-shell'));
            if (!app?.isVipMode && (app?.currentGroup === 'sims' ||
                card.querySelector('.directory-vip')?.getClientRects().length)) return;
            hoverId = card.dataset.toolId;
            window.dispatchEvent(new CustomEvent('amr-tool-hover', {detail:{tool:hoverId}}));
        }, 750);
    }

    // Smooth from one target to the next, tracking the eyes first. The two
    // slower joints trail their parents. Stop requesting frames at rest.
    const joints = [
        {part:'eyes', tau:31, x:0, y:0},
        {part:'head', tau:68, x:0, y:0},
        {part:'shoulders', tau:112, x:0, y:0}
    ];
    let targetX = 0, targetY = 0, followFrame = 0, lastTick = 0, headOnly = false, nodTimer, nodHome;
    function trace(now) {
        followFrame = 0;
        const dt = Math.min(50, Math.max(1, now - lastTick));
        lastTick = now;
        let x = targetX, y = targetY, moving = false;
        for (const joint of joints) {
            const fixed = headOnly && joint.part === 'shoulders';
            if (fixed) x = y = 0;
            const alpha = 1 - Math.exp(-dt / joint.tau);
            const nx = joint.x + alpha * (x - joint.x);
            const ny = joint.y + alpha * (y - joint.y);
            const tx = fixed ? 0 : targetX, ty = fixed ? 0 : targetY;
            const settled = Math.abs(nx - tx) + Math.abs(ny - ty) < .009;
            x = settled ? tx : nx;
            y = settled ? ty : ny;
            if (!settled) moving = true;
            if (joint.x.toFixed(2) !== x.toFixed(2)) pageFigure.style.setProperty('--amr-' + joint.part + '-x', x.toFixed(2));
            if (joint.y.toFixed(2) !== y.toFixed(2)) pageFigure.style.setProperty('--amr-' + joint.part + '-y', y.toFixed(2));
            joint.x = x; joint.y = y;
        }
        if (moving && following) followFrame = requestAnimationFrame(trace);
    }
    function track(x, y, head = false) {
        // A fresh input owns the joints, even when it matches the reading target.
        if (nodTimer) { clearTimeout(nodTimer); nodTimer = 0; nodHome = ''; }
        if (glanceTimer) { clearTimeout(glanceTimer); glanceTimer = 0; }
        const strength = mode() === 'professional' ? .35 : playful() || listening && checkingTilt() ? 1 : .62;
        if (following && headOnly === head && targetX === clamp(x) * strength && targetY === clamp(y) * strength) return;
        headOnly = head;
        targetX = clamp(x) * strength;
        targetY = clamp(y) * strength;
        if (!following) {
            cancelAnimationFrame(followFrame);
            followFrame = 0;
            for (const joint of joints) {
                joint.x = joint.y = 0;
                pageFigure.style.removeProperty('--amr-' + joint.part + '-x');
                pageFigure.style.removeProperty('--amr-' + joint.part + '-y');
            }
        } else if (!followFrame) {
            lastTick = performance.now();
            followFrame = requestAnimationFrame(trace);
        }
    }
    // A correction is not a result. Move only the head and eyes, leaving
    // the current tool, hands, shoulders and painted sprite untouched.
    function stopNod() {
        if (nodTimer) track(0,0,true);
    }
    window.addEventListener('amr-field-corrected',()=>{
        if (interrupted() || reduced.matches || (!playful() && mode() !== 'balanced') ||
            !activeFigure() || checkingTilt() || glanceTimer || touching || look || lastLean ||
            targetX || targetY || document.activeElement?.matches('button,a[href],[role=button]')) return;
        track(0,.86,true);
        const current = window.AmrPose?.current;
        nodHome = current?.pose === 'tool-input' && current.activity?.tool
            ? 'tool-' + current.activity.tool : '';
        nodTimer = setTimeout(stopNod,195);
    });
    window.addEventListener('amr-pose-change',({detail})=>{
        // Finishing the input animation returns to the same tool. Its
        // neutral pose can carry the rest of the nod without restarting it.
        if (nodHome && detail?.pose === nodHome && !detail.activity) return;
        stopNod();
    });
    window.addEventListener('amr-mode-change',stopNod);
    for (const name of ['input','keydown','pointerdown','focusin'])
        document.addEventListener(name,stopNod,{capture:true,passive:true});
    function notice(actor, box) {
        const dx = look.x - box.left - box.width / 2;
        const dy = look.y - box.top - box.height * .21;
        const inside = look.x >= box.left && look.x <= box.right && look.y >= box.top && look.y <= box.bottom;
        if (look.pressed && inside) { forget(actor); track(0, 0); return; }
        let state = attention.get(actor);
        if (!state) {
            state = { zone:'' };
            attention.set(actor, state);
        }
        const now = performance.now();
        state.sector = aim(dx, dy, state.sector, 48, Math.max(box.height, Math.min(innerWidth, innerHeight) * .27));
        // A touch on reading content can guide the eyes without changing pose.
        if (look.pressed && !look.control && !expressive()) return;
        const zone = direction(state.sector);
        if (zone !== state.zone && zone !== state.waiting) {
            clearTimeout(state.turn);
            state.waiting = zone;
            state.turn = setTimeout(() => {
                state.waiting = '';
                if (following && look && cue(actor, 'gaze-' + zone, 0, 'gaze')) state.zone = zone;
            }, playful() ? 90 : 165);
        } else if (zone === state.zone && state.waiting) {
            clearTimeout(state.turn); state.waiting = '';
        }
        if (!inside && expressive() && look.speed > 1.7 && now - lastStartle > cooldown(15000) &&
            Math.abs(dx) < box.width && dy > -box.height * .45 && dy < box.height &&
            !look.pressed && !look.control && cue(actor, physics('startle',look.speed/5), 930, 'attention', '',
                () => expressive() && cue(actor, 'curious-return', 950))) {
            lastStartle = now;
            window.AmrInteractions?.record?.('startled');
        }
    }

    // The phone check and chat popover reuse the ordinary tilt switch.
    // Keep that permission-bound button intact, even when it is reparented.
    function motionSetup() {
        const simple = document.querySelector('#app-options-panel [data-amr-tilt]');
        if (!touch || !simple) return;
        const box = document.createElement('section');
        box.className = 'amr-motion-setup';
        box.setAttribute('aria-labelledby','amr-motion-title');
        box.innerHTML = `
            <header><strong id="amr-motion-title">Phone motion</strong>
                <span data-motion-status></span></header>
            <p id="amr-motion-tip" role="status" aria-atomic="true"></p>
            <div class="amr-motion-track" hidden aria-hidden="true">
                <span>Left</span><i></i><span>Right</span>
            </div>
            <div class="amr-motion-buttons"></div>
            <details hidden>
                <summary>Try phone gestures</summary>
                <p>Close Settings and pause outside a tool. Keep a firm grip and leave a few seconds between gestures.</p>
                <ul>
                    <li>Lean farther to either side and Amr catches his balance.</li>
                    <li>Turn to landscape and he looks around. A quick steering motion with the screen facing up makes him spin.</li>
                    <li>Gently shake side to side to make him dizzy.</li>
                    <li>Rest the phone face up for 12 seconds, then pick it up. Amr wakes once.</li>
                    <li>Turn the top edge down briefly. He hangs on until you turn back.</li>
                </ul>
            </details>`;
        simple.before(box);
        box.querySelector('.amr-motion-buttons').append(simple);
        simple.setAttribute('aria-describedby','amr-motion-tip');
        const badge = box.querySelector('[data-motion-status]');
        const tip = box.querySelector('#amr-motion-tip');
        const meter = box.querySelector('.amr-motion-track');
        const guide = box.querySelector('details');
        const menu = document.querySelector('[aria-controls="app-options-panel"]');
        let left = false, right = false, last = 0;
        function update(state) {
            const ready = state === 'ready' || state === 'gravity';
            guide.hidden = !ready || mode() === 'professional';
            if (guide.hidden) guide.open = false;
            box.dataset.state = state;
            const name = {ready:'Ready', gravity:'Ready', off:'Off', motion:'Motion only',
                requesting:'Allow access', listening:'Connecting', paused:'Paused', armed:'On',
                blocked:'Blocked', unavailable:feedback?'Retry':'Unavailable'}[state];
            if (badge.textContent !== name) badge.textContent = name;
            if (!ready) {
                left = right = false;
                last = 0;
                meter.style.removeProperty('--lean');
            }
            meter.hidden = !ready;
            const help = {
                paused: reduced.matches ? 'Your device’s reduced motion setting keeps Amr still.' :
                    pageOff() ? 'Tap Show Amr on page to try motion.' : 'Turn off Reduce Amr’s motion to use tilt.',
                requesting:'Allow motion in the browser prompt. Readings stay on your device.',
                listening:'Hold the phone still for a moment to set the center.',
                armed:'Close the chat or menu and hold your phone still to set the center.',
                blocked:'Allow motion in your browser’s site settings, then retry.',
                unavailable:feedback ? 'No signal yet. Check motion access and retry in Chrome or Safari.' :
                    window.isSecureContext ? 'Use a phone browser that supports motion.' : 'Open the secure site to use tilt.',
                motion:'Movement detected. Check your browser’s motion access for tilt.',
                off:'Let Amr lean with your phone? Motion stays on this device. Tilt lasts for this tab.'
            };
            const text = ready ?
                left && right ? 'Both sides work. Close Settings to continue.' :
                left ? 'Left detected. Now tilt right.' : right ? 'Right detected. Now tilt left.' :
                    'Tilt slightly left, then right. The dot follows your phone.' :
                help[state];
            if (text && tip.textContent !== text) tip.textContent = text;
        }
        function sample(roll) {
            if (meter.hidden || menu?.getAttribute('aria-expanded') !== 'true') return;
            const value = Math.round(clamp(roll * 5) * 100);
            if (value === last) return;
            last = value;
            meter.style.setProperty('--lean',String(value / 100));
            if ((!left && value < -34) || (!right && value > 34)) {
                left ||= value < -34;
                right ||= value > 34;
                update(simple.dataset.tiltState);
            }
        }
        return { update, sample, menu, visible:() => menu?.getAttribute('aria-expanded') === 'true' && !!box.getClientRects().length };
    }
    const setup = motionSetup();
    function updateButtons() {
        let label = enabled ? 'Disable tilt' : 'Allow tilt';
        if (!window.isSecureContext) label = 'Tilt needs HTTPS';
        else if (!supported) label = 'Tilt unavailable on this device';
        else if (reduced.matches) label = 'Tilt paused for reduced motion';
        else if (mode() === 'quiet' && !enabled) label = 'Tilt paused for reduced motion';
        else if (pageOff() && !enabled) label = 'Show Amr to enable tilt';
        else if (requesting) label = 'Requesting tilt access…';
        else if (feedback) label = feedback;
        else if (listening && !received) label = 'Waiting for phone tilt…';
        else if (enabled && received === 'motion') label = 'Motion only · turn off';
        else if (enabled && received === 'gravity') label = 'Tilt via motion · turn off';
        else if (enabled && !received) label = orientationAllowed ? 'Tilt on · close menu to start' : 'Motion only · turn off';
        const state = !supported ? 'unavailable' : reduced.matches || mode() === 'quiet' || pageOff() ? 'paused'
            : requesting ? 'requesting' : !enabled ? feedback ? feedback.startsWith('Tilt blocked') ? 'blocked' : 'unavailable' : 'off'
            : received === 'tilt' ? 'ready' : received || (listening ? 'listening' : 'armed');
        controls.forEach(button => {
            button.dataset.tiltState = state;
            if (button.hidden !== !touch) button.hidden = !touch;
            button.disabled = !supported || reduced.matches || requesting || (mode() === 'quiet' || pageOff()) && !enabled;
            button.setAttribute('aria-pressed', String(enabled));
            const text = button.querySelector('[data-tilt-label]');
            const compact = button.closest('.amr-motion-setup') && !requesting;
            const action = compact && enabled ? 'Disable tilt' : compact && feedback ? 'Retry tilt' : label;
            if (text.textContent !== action) text.textContent = action;
        });
        setup?.update(state);
    }
    function clearLook() {
        endContact();
        cancelAnimationFrame(frame);
        frame = 0;
        look = null;
        clearTimeout(touchTimeout);
        touching = false;
        hover(null);
        lean(0);
        track(0, 0);
        forget(pageFigure);
    }
    const clamp = value => Math.max(-1, Math.min(1, value));
    function applyLook() {
        frame = 0;
        if (!look || interrupted()) return;
        const actor = activeFigure();
        if (actor) notice(actor, actor.getBoundingClientRect());
    }
    function schedule(direction) {
        look = direction;
        if (!frame) frame = requestAnimationFrame(applyLook);
    }
    function pointer(event) {
        if (!event.isPrimary && event.pointerType === 'touch') endContact();
        if (pageFigure.dataset.amrContact === 'return' && event.isPrimary) endContact();
        if (event.isPrimary) onFigure(event);
        if (!event.isPrimary || interrupted() || event.target.closest?.('[data-amr-tilt],.amr-invitations')) return;
        const control = event.target.closest?.(formField);
        if (event.pointerType === 'touch') {
            if (event.type !== 'pointerdown' || companion.contains(event.target)) return;
            // A phone may be leaning without a pointer target. Let the touch
            // take over the whole pose while preserving the calibrated angle.
            pauseTracking(true);
            if ((!playful() && mode() !== 'balanced') || control ||
                event.target.closest?.('button,a[href],label,summary,[role=button],[role=radio]')) return;
            touching = true;
            if (expressive()) swiping = {x:event.clientX, y:event.clientY, time:event.timeStamp};
        } else if (event.buttons || event.type !== 'pointermove') return;
        const gap = previousPointer?.type === event.pointerType ? event.timeStamp - previousPointer.time : Infinity;
        const speed = previousPointer && gap < 150 ? Math.hypot(event.clientX - previousPointer.x, event.clientY - previousPointer.y) / Math.max(14, gap) : 0;
        previousPointer = { x: event.clientX, y: event.clientY, time: event.timeStamp, type: event.pointerType };
        if (event.pointerType !== 'touch') hover(event.target.closest?.('.directory-card[data-tool-id]'));
        clearTimeout(touchTimeout);
        // When tilt is enabled, touchEnd owns the handoff. A timer here
        // would let the sensors take over while a finger is still down.
        const pressed = event.type === 'pointerdown';
        const canReturn = !control && canGreet() && !companion.contains(event.target) &&
            !event.target.closest?.('a,button,label,summary,select,dialog,canvas,[role=button],[role=link],[draggable=true]');
        if (event.pointerType !== 'touch' || !listening)
            touchTimeout = setTimeout(pressed ? clearLook : settleLook, pressed ? 900 : 2250);
        schedule({ x: event.clientX, y: event.clientY, pressed, speed, control: !!control, canReturn });
    }
    // The thumb can move while the pointer stays put, especially when an
    // arrow key or accessibility control changes the slider.
    function thumb(event) {
        const el=event.target;
        if(interrupted() || !el.matches?.('input[type=range]') || !el.closest('#app-content')) return;
        const r=el.getBoundingClientRect(),css=getComputedStyle(el);
        const min=Number(el.min||0),span=Number(el.max||100)-min;
        if(!(span>0) || !Number.isFinite(el.valueAsNumber)) return;
        const raw=(el.valueAsNumber-min)/span, pct=css.direction==='rtl'?1-raw:raw;
        const vertical=css.writingMode.startsWith('vertical');
        clearTimeout(touchTimeout);
        touchTimeout=setTimeout(clearLook,1450);
        schedule({x:r.left+r.width*(vertical ? .5 : pct),y:r.top+r.height*(vertical?pct:.5),speed:0,pressed:true,control:true});
    }
    for(const event of ['focusin','input']) document.addEventListener(event,thumb,{passive:true});
    function touchMove(event) {
        if (look?.pressed && (event.touches.length !== 1 ||
            Math.hypot(event.touches[0].clientX-look.x,event.touches[0].clientY-look.y) > 12)) look.canReturn = false;
        if (event.touches.length !== 1) { swiping = null; return; }
        const y = event.touches[0]?.clientY;
        if (swiping && expressive()) {
            const x = event.touches[0].clientX, dx = x - swiping.x;
            const dt = event.timeStamp - swiping.time;
            const now = performance.now();
            if (dt > 400 || Math.abs(y - swiping.y) > 58) swiping = null;
            else if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(y - swiping.y) * 1.4 &&
                now - lastSwipe > cooldown(4400)) {
                const b = pageFigure.getBoundingClientRect();
                if (y >= b.top && y <= b.bottom && Math.max(x, swiping.x) > b.left &&
                    Math.min(x, swiping.x) < b.right && cue(pageFigure, physics(dx < 0 ? 'jacket-left' : 'jacket-right',Math.abs(dx)/Math.max(1,dt)), 940)) {
                    lastSwipe = now;
                    swiping = null;
                }
            }
        }
    }
    function touchEnd(event) {
        swiping = null;
        if (!touching || !event) return;
        if (event.type === 'touchcancel') { clearLook(); return; }
        if (event.touches?.length) { if (look) look.canReturn = false; return; }
        // Keep the glance readable after a tap, then return control to tilt.
        clearTimeout(touchTimeout);
        touchTimeout = setTimeout(settleLook, listening ? 320 : 460);
    }
    function pauseTracking(stopSensor = false) {
        endContact();
        if (leanRest?.poseTimer) forgetRest();
        spinUntil = 0;
        resetPhone();
        leaveFigure();
        // Tilt can be active without a pointer target. Settle the current
        // joints and discard any pending recovery without losing calibration.
        if (look || hoverTarget || lastLean || targetX || targetY || glanceTimer) clearLook();
        if (stopSensor || sensorZone || physicalPose || flying || sensorLockedUntil) {
            activeFigure()?.dispatchEvent(new Event('amr-sensor-stop'));
            sensorLockedUntil = 0;
        }
        tiltSector = null;
        sensorZone = physicalPose = '';
        flying = lowSince = null;
        gravityReady = false;
        tiltX = 0;
        swiping = null;
    }
    function scrolling() {
        gyro?.reset();
        // Scrolling is reading, not a request for a gesture or a new prop.
        if (!glanceTimer) pauseTracking();
        else leaveFigure();
    }
    // A section crossing can happen before or after our capture-phase scroll
    // handler. Use the existing joints only, so a tool stays in Amr's hands.
    window.addEventListener('amr-reading-glance', event => {
        const sign = event.detail?.direction;
        if ((sign !== 1 && sign !== -1) || !following || (!playful() && mode() !== 'balanced') ||
            !activeFigure() || companion.dataset.yielding || companion.matches('[data-dragging]') ||
            document.activeElement?.matches(formField) || checkingTilt()) return;
        if (!glanceTimer) pauseTracking();
        track(0, sign * .72);
        glanceTimer = setTimeout(() => track(0, 0), 900);
    });
    function leave(event) {
        if (event.pointerType !== 'touch' && !event.relatedTarget) { leaveFigure(); clearLook(); }
    }
    function screenAngle() {
        return window.AmrTilt?.screenAngle() ?? screen.orientation?.angle ?? window.orientation ?? 0;
    }
    function calibrate(keepSpin = false) {
        leaveFigure();
        forgetRest();
        resetPhone();
        tiltSector = null;
        readingLift = null;
        neutral = gravitySign = null;
        gravityReady = motionReady = tiltStartled = false; lowSince = flying = null; tiltX = 0; sensorZone = ''; lastSensorCue = -9000;
        if (!keepSpin) spinUntil = 0;
        sensorLockedUntil = spinUntil; physicalPose = '';
        if (!keepSpin) pageFigure?.dispatchEvent(new Event('amr-sensor-stop'));
        clearLook();
    }
    function activeFigure() { return inView && !companion.hidden ? pageFigure : null; }
    // An editor owns its focus and the tool owns its prop. Look toward the
    // field's visible rectangle on desktop, without reading a key or a value.
    let lastWatch = -Infinity;
    function watchField(event) {
        const el = event.target;
        if (!following || !playful() || touch || document.activeElement !== el ||
            companion.dataset.yielding || companion.dataset.scrolling || companion.matches('[data-dragging]') ||
            !activeFigure() || document.querySelector('dialog[open]') || !el.closest?.('#app-content') ||
            el.closest('dialog,[inert],[aria-hidden=true],[role=combobox]') ||
            !el.matches('textarea,input:not([type]),input[type=text],input[type=search],input[type=number],[contenteditable=true]') ||
            !el.getClientRects().length) return;
        const now = performance.now();
        if (!headOnly && now-lastWatch < 45000) return;
        const box = el.getBoundingClientRect(), face = pageFigure.getBoundingClientRect();
        if (box.bottom <= 0 || box.right <= 0 || box.top >= innerHeight || box.left >= innerWidth) return;
        const dx = box.left + box.width/2 - face.left - face.width/2;
        const dy = box.top + box.height/2 - face.top - face.height*.2;
        const reach = .72/Math.max(100,Math.hypot(dx,dy));
        if (!headOnly) lastWatch = now;
        track(dx*reach,dy*reach,true);
        clearTimeout(touchTimeout);
        touchTimeout = setTimeout(clearLook,2500);
    }
    document.addEventListener('input', watchField, {passive:true});
    document.addEventListener('focusout', () => { if (headOnly) clearLook(); });
    document.addEventListener('focusin', event => {
        if (!following) return;
        const card = event.target.closest?.('.directory-card[data-tool-id]');
        if (!card && !event.target.matches?.(formField)) { hover(null); return; }
        pauseTracking(true);
        if (!card) watchField(event);
        if (interrupted() || !card) return;
        const b = event.target.getBoundingClientRect();
        if (!b.width || !b.height) return;
        hover(card);
        schedule({x:b.left + b.width / 2, y:b.top + b.height / 2, control:true});
        touchTimeout = setTimeout(clearLook, 2000);
    });
    function signal(kind) {
        if (received === kind) return;
        clearTimeout(readingTimeout);
        if (received === 'motion' && kind !== 'motion') advise('');
        received = kind;
        updateButtons();
    }
    function advise(text) {
        window.dispatchEvent(new CustomEvent('amr-tilt-advice', { detail: { text } }));
    }
    function waitForSignal() {
        clearTimeout(readingTimeout);
        received = '';
        readingTimeout = setTimeout(() => {
            // A working accelerometer does not mean the browser supplies tilt.
            if (motionReady) {
                signal('motion');
                advise('Motion detected, but no tilt. Check motion access in your browser.');
                return;
            }
            enabled = false;
            window.AmrTilt?.remember(false);
            feedback = 'No tilt signal · retry';
            availability();
            advise('No tilt signal. Allow motion in your browser, then try again.');
        }, 5000);
    }
    let lastTurn = -Infinity;
    function screenChanged() {
        const now = performance.now();
        if (now - lastRotate < 320) return;
        lastRotate = now;
        const keepSpin = (now < spinUntil || now-lastTurn < 900) && freePhone();
        calibrate(keepSpin);
        if (keepSpin) sensorLockedUntil = Math.max(sensorLockedUntil, lastTurn + 900);
        if (listening) { waitForSignal(); updateButtons(); }
        // Recalibrate the screen without cutting short a deliberate twist.
        // The figure never changes anchors, even when the aspect ratio flips.
        if (!keepSpin && freePhone() && now-lastTurn >= 5000 && !window.AmrStage?.busy?.() &&
            cue(activeFigure(),'look-around',900,'sensor')) {
            lastTurn = now;
            incidentalStartle = true;
            sensorLockedUntil = now + 900;
        }
    }
    function shareTilt(roll, pitch) {
        // While the setting is open the meter is the only consumer. In
        // particular, a calibration check never drives page audio or effects.
        if (preview) {
            setup.sample(roll);
            return;
        }
        window.dispatchEvent(new CustomEvent('app-tilt-sample', { detail: { roll, pitch } }));
    }
    // A small tilt past the edge of the gamma range can flip both Euler angles
    // by nearly 180 degrees. Compare unit vectors in screen coordinates instead.
    function relativeTilt(u, v, z, angle, source, angles) {
        const rad = Math.PI / 180;
        const a = angle * rad;
        const x = u * Math.cos(a) + v * Math.sin(a);
        const y = v * Math.cos(a) - u * Math.sin(a);
        if (!neutral || neutral.angle !== angle || neutral.source !== source) {
            neutral = { x, y, z, angle, source, angles };
            return [0, 0];
        }
        // Rotate the resting direction to +Z, keeping left/right and up/down
        // aligned with the display. Use the opposite pole for a face-down start.
        const n = neutral, sign = n.z < -.95 ? -1 : 1;
        const dot = x * n.x + y * n.y + z * n.z;
        const k = (dot + sign * z) / (1 + sign * n.z);
        const dx = x - n.x * k, dy = sign * (y - n.y * k);
        const length = Math.hypot(dx, dy);
        if (length < 1e-6 && dot < 0) return [0, 180];
        const scale = length < 1e-6 ? 0 : Math.atan2(length, dot) / (length * rad);
        let horizontal = dx * scale;
        // Upright, a turn toward one side barely moves the gravity vector.
        // Compare screen normals in the starting phone frame. The paired
        // alpha/gamma changes at the vertical singularity cancel each other.
        const rest = n.angles;
        if (angles && rest && Math.abs(n.z) < .72 && Math.abs(horizontal) < 12) {
            const turn = angles.alpha - rest.alpha;
            const nx = Math.sin(angles.g), ny = -Math.sin(angles.b) * Math.cos(angles.g);
            const rx = nx * Math.cos(turn) - ny * Math.sin(turn);
            const ry = nx * Math.sin(turn) + ny * Math.cos(turn);
            const rz = z * Math.cos(rest.b) - ry * Math.sin(rest.b);
            const right = rx * Math.cos(rest.g) - rz * Math.sin(rest.g);
            const down = -ry * Math.cos(rest.b) - z * Math.sin(rest.b);
            const side = Math.asin(clamp(right * Math.cos(a) + down * Math.sin(a))) / rad;
            const weight = Math.min(1, (.72 - Math.abs(n.z)) / .42, (12 - Math.abs(horizontal)) / 6);
            if (Math.abs(side) > Math.abs(horizontal) && (Math.abs(horizontal) < 3 || horizontal * side > 0)) {
                horizontal += (clamp(side / 22) * 22 - horizontal) * weight;
            }
        }
        return [horizontal, dy * scale];
    }
    function lean(degrees) {
        const strength = mode() === 'professional' ? .4 : playful() || checkingTilt() ? 1 : .84;
        const value = Math.sign(degrees) * Math.min(1, Math.max(0, Math.abs(degrees) - 2.5) / 17) * strength;
        const next = value ? value.toFixed(2) : '';
        if (next === lastLean) return;
        lastLean = next;
        if (next) pageFigure.style.setProperty('--amr-tilt-x', next);
        else pageFigure.style.removeProperty('--amr-tilt-x');
    }
    function rotate(event) {
        if (!Number.isFinite(event.gamma) || !Number.isFinite(event.beta)) return;
        const rad = Math.PI / 180, b = event.beta * rad, g = event.gamma * rad;
        const angles = Number.isFinite(event.alpha) ? {alpha:event.alpha * rad,b,g} : null;
        applyTilt('tilt', Math.sin(g) * Math.cos(b), Math.sin(b), Math.cos(g) * Math.cos(b), angles);
    }
    // A steady reading angle should not leave the character tilted all day.
    // Keep the original sensor calibration and let a real change wake him.
    let leanRest, leanTimer;
    function forgetRest() {
        clearTimeout(leanTimer);
        clearTimeout(leanRest?.poseTimer);
        leanRest = null;
    }
    function settleLean(rest) {
        if (rest !== leanRest) return;
        // Reading touches and glances own the head until they finish.
        if (!listening || touching || look || headOnly || glanceTimer || flying || checkingTilt()) {
            forgetRest();
            return;
        }
        // Don't move under a pressing finger. Retry on release, even on
        // phones that stop sending orientation samples at a steady angle.
        if (interrupted()) {
            rest.pending = true;
            return;
        }
        rest.pending = false;
        rest.still = true;
        lean(0);
        track(0, 0);
        tiltSector = null;
        if (physicalPose || sensorZone) {
            physicalPose = sensorZone = '';
            activeFigure()?.dispatchEvent(new Event('amr-sensor-stop'));
        }
    }
    for (const event of ['pointerup','pointercancel','lostpointercapture']) {
        pageFigure.addEventListener(event, () => {
            if (leanRest?.pending) settleLean(leanRest);
        });
    }
    function heldSteady(x, y) {
        if (checkingTilt() || Math.hypot(x, y) < 3) {
            if (leanRest) forgetRest();
            return false;
        }
        if (leanRest && Math.hypot(x - leanRest.x, y - leanRest.y) < (leanRest.still ? 5 : 3)) {
            if (leanRest.pending) settleLean(leanRest);
            return !!leanRest?.still;
        }
        forgetRest();
        const rest = leanRest = {x, y, still:false};
        leanTimer = setTimeout(() => settleLean(rest), 2600);
        return false;
    }
    // Share the existing opt-in and lifecycle. No additional listeners,
    // permissions or storage are used by the Playful phone gestures.
    const phonePlay = window.AmrInteractions?.sensors();
    const gyro = window.AmrGyro?.createGyro();
    if (gyro) window.AmrGyroArt?.connect(pageFigure,gyro);
    let lastFlat = -Infinity, gyroUntil = 0;
    let flatAt, restTimer, hangingTimer, bumpTimer, flightTimer, hanging = false, napping = false;
    let knockAt = -Infinity, lastBump = -Infinity, lastImpact = -Infinity;
    const freePhone = () => listening && !preview && gestureReady() && !checkingTilt() && !touching && !look &&
        !window.AmrLife?.cautious?.();
    // Touching a sleeping phone wakes Amr before the phone actually moves.
    // Keep the lift independent of the nap and of subsequent scroll events.
    // Learn pitch only, so a side tilt during pickup is still visible.
    let readingLift;
    let pickupTimer, lastPickup = -Infinity;
    // The first few degrees wake Amr while the screen is still on the table.
    // Save the visible gesture for a sustained, reader-facing lift.
    function greetOnLift(up, z, now) {
        const lift = readingLift;
        if (!lift || up < .32 || z < -.18) {
            clearTimeout(pickupTimer);
            return;
        }
        if (lift.greeted || up < .45 || now - lastPickup < 2500) return;
        lift.greeted = true;
        clearTimeout(pickupTimer);
        pickupTimer = setTimeout(() => {
            if (readingLift !== lift || !freePhone() || hanging || flying || napping) return;
            const repeat = lift.repeat;
            const pose = repeat ? 'pickup-book' : 'pickup-wave';
            const duration = repeat ? 2150 : 2300;
            if (!cue(activeFigure(), pose, duration, 'sensor', repeat ? 'Let’s read' : 'Welcome back!')) return;
            lastPickup = lastSensorCue = performance.now();
            sensorLockedUntil = lastPickup + duration;
            tiltStartled = true;
            physicalPose = sensorZone = '';
            forgetRest();
            lean(0);
            track(0,0);
        }, 400);
    }
    function readingPitch(pitch, z, now) {
        const lift = readingLift;
        if (!lift) return pitch;
        if (neutral.z < .9 || pitch < -10 || pitch > 100) {
            readingLift = null;
            return pitch;
        }
        if (pitch < 8) {
            // A quick set-down after a pickup may last only a fraction of
            // a second. Re-arm without requiring a second 12-second nap.
            if (lift.until && z > .96) readingLift = {repeat:lift.greeted || lift.repeat};
            return pitch;
        }
        lift.until ??= now + 2400;
        if (now <= lift.until) lift.pitch = pitch;
        // Fade the offset on the way back to the table. Setting a phone
        // down should not produce a second, opposite startle.
        return Math.max(pitch - lift.pitch, -Math.min(28, pitch / 2));
    }
    function phoneRest(resting) {
        if (napping === resting) return;
        napping = resting;
        if (resting) readingLift = {};
        window.dispatchEvent(new CustomEvent('amr-phone-rest',{detail:{resting}}));
    }
    function resetPhone() {
        gyro?.reset();
        lastFlat = -Infinity;
        gyroUntil = 0;
        clearTimeout(pickupTimer);
        phonePlay?.reset();
        shakeSteps.clear();
        incidentalStartle = false;
        clearTimeout(restTimer);
        clearTimeout(hangingTimer);
        clearTimeout(bumpTimer);
        clearTimeout(flightTimer);
        hangingTimer = flatAt = undefined;
        knockAt = -Infinity;
        phoneRest(false);
        hanging = false;
    }
    function settlePhone() {
        activeFigure()?.dispatchEvent(new Event('amr-sensor-stop'));
        physicalPose = sensorZone = '';
        sensorLockedUntil = spinUntil = 0;
        incidentalStartle = false;
        tiltStartled = false;
        forgetRest();
        lean(0);
        track(0,0);
    }
    // Timers also work when a stationary device stops sending readings.
    // Inversion uses gravity, independent of the angle at calibration.
    function posture(x,y,z,now) {
        const response = phonePlay.posture(x,y,z,now);
        if (flatAt !== phonePlay.flatSince) {
            clearTimeout(restTimer);
            flatAt = phonePlay.flatSince;
            phoneRest(false);
            if (flatAt != null) restTimer = setTimeout(() => {
                if (!freePhone() || flying || hanging) return;
                if (physicalPose || sensorZone) settlePhone();
                if (window.AmrStage?.busy?.()) return;
                // The phone may have been upright when tilt was enabled.
                // Use the stable tabletop direction for the next pickup.
                if (neutral) {
                    const source = neutral.source;
                    neutral = null;
                    relativeTilt(x, y, z, screenAngle(), source, null);
                }
                phoneRest(true);
            },12000);
        }
        if (napping) return true;
        const side = Math.sin(screenAngle()*Math.PI/180);
        // Android can retain the previous landscape angle when a portrait
        // phone is held top down. Both the screen and the handset count.
        // Neither normal landscape orientation points the handset top down.
        const up = Math.abs(side) > .5 ? Math.min(y, -x*side) : y;
        greetOnLift(up,z,now);
        if (up >= -.75) {
            clearTimeout(hangingTimer);
            hangingTimer = undefined;
        }
        if (hanging && up > -.3) {
            hanging = false;
            settlePhone();
            if (z >= -.75) return phoneReaction('recover',now);
        }
        if (hanging) return true;
        if (up < -.75) {
            if (!hangingTimer) hangingTimer = setTimeout(() => {
                if (!freePhone() || flying) return;
                settlePhone();
                hanging = cue(activeFigure(),physics('fall',.35),0,'sensor');
            },400);
            return true;
        }
        if (z < -.75) {
            if (tiltStartled || physicalPose || sensorZone) settlePhone();
            return true;
        }
        return phoneReaction(response,now);
    }
    window.addEventListener('amr-task-changing',() => pauseTracking(true));
    window.addEventListener('amr-pose-change',() => {
        if (listening && activeTask()) {
            if (hanging || napping || flying || physicalPose || sensorZone || sensorLockedUntil) settlePhone();
            resetPhone();
            flying = lowSince = null;
            gravityReady = false;
        }
    });
    function phoneReaction(pose, now) {
        if (!pose || flying || !freePhone()) return false;
        // Tilting past the startle threshold is often the beginning of a
        // deliberate shake, pickup or flip. Retire only our own sensor clip.
        const performanceTrack = window.AmrGyroArt?.tracks[pose];
        const deliberate = !!performanceTrack || ['dizzy','spin','curious-return','peek'].includes(pose);
        if (deliberate && incidentalStartle) settlePhone();
        if (pose !== 'curious-return') clearTimeout(pickupTimer);
        if (now < sensorLockedUntil ||
            pose !== 'dizzy' && window.AmrStage?.busy?.() && !physicalPose && !sensorZone) return false;
        const duration = performanceTrack?.duration || (pose === 'peek' ? 1620 : pose === 'dizzy' || pose === 'spin' ? 1500 : 980);
        if (!cue(activeFigure(), pose, duration, 'sensor')) return false;
        if (pose === 'dizzy') window.AmrInteractions?.record?.('shaken');
        if (pose === 'spin' || pose === 'gyro-twist') {
            spinUntil = now + duration;
            window.AmrInteractions?.record?.('played');
        }
        incidentalStartle = pose.endsWith('startle');
        if (incidentalStartle) window.AmrInteractions?.record?.('startled');
        // A deliberate gesture plays once. Do not startle again from the
        // same resting angle when the gesture's timer expires.
        if (deliberate || pose === 'recover') {
            tiltStartled = true;
            shakeSteps.clear();
            clearTimeout(bumpTimer);
        }
        physicalPose = sensorZone = '';
        sensorLockedUntil = now + duration;
        lastSensorCue = now;
        // Rotation animates within the existing lean. Keep following the
        // actual angle even if the phone stops sending events at the apex.
        gyroUntil = performanceTrack ? sensorLockedUntil : 0;
        if (!performanceTrack) lean(0);
        track(0, 0);
        return true;
    }
    function applyTilt(source, x, y, z, angles) {
        const [horizontal, pitch] = relativeTilt(x, y, z, screenAngle(), source, angles);
        const now = performance.now();
        const vertical = readingPitch(pitch, z, now);
        signal(source);
        shareTilt(clamp(horizontal / 90), clamp(vertical / 120));
        if (preview || touching || look || document.activeElement?.matches(formField) || interrupted() && !checkingTilt()) return;
        if (phonePlay && freePhone()) {
            if (z>.89) lastFlat=now;
            const spin = !gyro?.active(now) && phonePlay.wheel?.(angles ? angles.alpha*180/Math.PI : null,z,now);
            if (spin) {
                phoneRest(false);
                if (phoneReaction(spin,now)) return;
            }
            if (posture(x,y,z,now)) return;
        }
        if (now < sensorLockedUntil) {
            if (now < gyroUntil) lean(horizontal);
            return;
        }
        tiltX = horizontal;
        if (flying || heldSteady(horizontal, vertical)) return;
        lean(horizontal);
        const amount = Math.hypot(horizontal, vertical);
        if (amount < 32) tiltStartled = false;
        if (amount < 4) {
            if (sensorZone) activeFigure()?.dispatchEvent(new Event('amr-sensor-stop'));
            if (physicalPose) cue(activeFigure(), 'recover', 650, 'sensor');
            tiltSector = null;
            sensorZone = '';
            physicalPose = '';
            if (!glanceTimer) track(0, 0);
            return;
        }
        if (pageFigure.dataset.amrContact) endContact();
        tiltSector = aim(horizontal, vertical, tiltSector, 4, 25);
        // Ordinary tilt only moves the head and gently leans the current pose.
        // Rich reactions are reserved for Playful outside tools and the check.
        if (!playful() || !freePhone()) return;
        const bearing = direction(tiltSector);
        // A steep sideways lean is a single illustrated slip, never a change
        // to layout. A real shake or twist can immediately take precedence.
        const steep = Math.abs(horizontal) >= 32 && Math.abs(horizontal) > Math.abs(vertical);
        if ((steep || amount > 35) && !tiltStartled && (!steep || now-lastSkid >= 4200) &&
            cue(activeFigure(), steep ? (horizontal < 0 ? 'skid-left' : 'skid-right') :
                physics('startle',amount/100), steep ? 1200 : 930, 'sensor')) {
            if (steep) {
                lastSkid = now;
                lean(0);
                track(0,0);
            }
            window.AmrInteractions?.record?.('startled');
            incidentalStartle = tiltStartled = true; lastSensorCue = now; sensorLockedUntil = now + (steep ? 1200 : 930);
            sensorZone = physicalPose = '';
            return;
        }
        const stance = Math.abs(horizontal) >= (physicalPose ? 10 : 14)
            ? (horizontal < 0 ? 'balance-left' : 'balance-right') : vertical <= (physicalPose ? -14 : -19) ? 'lean-in' : '';
        if (amount < 11 && (physicalPose || sensorZone)) {
            // Release the broad stance even if a sampled turn skipped neutral.
            physicalPose = sensorZone = '';
            activeFigure()?.dispatchEvent(new Event('amr-sensor-stop'));
        }
        const changed = stance !== physicalPose || !stance && bearing !== sensorZone;
        if (amount < 11 || !changed) {
            if (leanRest?.poseTimer) {
                clearTimeout(leanRest.poseTimer);
                leanRest.poseTimer = null;
            }
            return;
        }
        const showPose = () => {
            const at = performance.now();
            if (!freePhone() || hanging || flying || napping || at < sensorLockedUntil || at - lastSensorCue <= 145) return;
            if (cue(activeFigure(), stance ? physics(stance,amount/53) : 'gaze-' + bearing, 0, 'sensor')) {
                lastSensorCue = at; sensorZone = bearing; physicalPose = stance;
            }
        };
        // During a pickup or set-down the joints still follow immediately.
        // Wait for a steady angle before replacing the whole sprite. A new
        // angle, touch or scroll cancels the old pose even without more samples.
        if (readingLift && leanRest) {
            const rest = leanRest;
            if (!rest.poseTimer) rest.poseTimer = setTimeout(() => {
                rest.poseTimer = null;
                if (rest === leanRest && !rest.still) showPose();
            }, 280);
        } else showPose();
    }
    // A single sharp knock must stand alone. A second impact, shake or
    // landing takes priority. Normal gravity cannot qualify as a knock.
    function impact(vector, magnitude, now) {
        if (!freePhone() || hanging || flying || magnitude < 12 || now < sensorLockedUntil && !incidentalStartle) return;
        if (now >= sensorLockedUntil && now-knockAt > 120) {
            clearTimeout(bumpTimer);
            if (magnitude >= 18 && now-knockAt > 450 && now-lastBump >= 6000) {
                bumpTimer = setTimeout(() => {
                    const at = performance.now();
                    if (freePhone() && !hanging && at-lastImpact > 1500 &&
                        phoneReaction(physics('startle',.3), at)) lastBump = at;
                },450);
            }
            knockAt = now;
        }
        if (now-lastShake < 6000) return;
        // The largest component can change from one sample to the next
        // during a diagonal shake. Still require both reversals on one axis.
        for (const axis of ['x','y','z']) {
            const peak = vector[axis];
            if (Math.abs(peak) < 12) continue;
            const step = shakeSteps.get(axis);
            if (!step || now - step.time > 360) {
                shakeSteps.set(axis,{peak, time:now, count:1});
                continue;
            }
            if (peak * step.peak >= 0 || now - step.time < 45) continue;
            step.peak = peak;
            step.time = now;
            if (++step.count >= 3 && phoneReaction('dizzy',now)) {
                lastImpact = lastShake = now;
                break;
            }
        }
    }
    function accelerate(event) {
        const vector = event.accelerationIncludingGravity;
        const valid = sample => sample && [sample.x, sample.y, sample.z].every(Number.isFinite);
        const linear = valid(event.acceleration);
        const sample = linear ? event.acceleration : vector;
        const now = performance.now();
        if (gyro && window.AmrGyroArt) {
            if (!freePhone() || hanging || flying || window.navigator?.connection?.saveData) gyro.reset();
            else {
                const turn=gyro.sample(event.rotationRate,now,screenAngle());
                // Ignore the pitch arc of a pickup/set-down. A flat steering
                // gesture can wake the companion without claiming a pickup.
                if (turn && !(turn.startsWith('pitch') && (now-lastFlat<1050 || napping)) &&
                    (now-lastSensorCue>=2600 || turn==='twist' && incidentalStartle) &&
                    !Array.from(shakeSteps.values()).some(step=>now-step.time<360)) {
                    phoneRest(false);
                    if (phoneReaction('gyro-'+turn,now)) return;
                }
            }
        } else if (phonePlay && freePhone() && !hanging && !flying &&
            phoneReaction(phonePlay.rotation(event.rotationRate?.alpha, now), now)) return;
        if (!valid(sample)) return;
        motionReady = true;
        if (!orientationAllowed && !received) signal('motion');
        const strength = Math.hypot(sample.x,sample.y,sample.z);
        impact(sample,linear ? strength : Math.abs(strength - 9.81),now);
        if (now < sensorLockedUntil && now >= gyroUntil || !valid(vector)) return;
        const magnitude = Math.hypot(vector.x, vector.y, vector.z);
        // Some phones supply only gravity samples. Ignore bumps, never work
        // around an explicit orientation refusal, and yield to orientation
        // as soon as it arrives. Platforms disagree on the gravity sign.
        if (received !== 'tilt' && (orientationAllowed || !orientation) && magnitude > 8 && magnitude < 11.5) {
            if (!gravitySign) {
                const angle = screenAngle() * Math.PI / 180;
                const up = vector.y * Math.cos(angle) + vector.x * Math.sin(angle);
                gravitySign = Math.sign(Math.abs(vector.z) > 3 ? vector.z : up) || 1;
            }
            const unit = gravitySign / magnitude;
            applyTilt('gravity', -vector.x * unit, vector.y * unit, vector.z * unit);
        }
        if (!freePhone() || hanging) return;
        if (magnitude > 7) {
            lowSince = null;
            if (flying) land();
            if (magnitude <= 14) gravityReady = true;
            return;
        }
        if (!gravityReady || magnitude >= 3 || touching) { lowSince = null; return; }
        if (lowSince === null || now - lowSince > 700) { lowSince = now; return; }
        if (now - lowSince >= 120) {
            const actor = activeFigure();
            if (cue(actor, tiltX < 0 || !tiltX && vector.x < 0 ? 'fly-left' : 'fly-right', 2000, 'sensor')) {
                flying = actor;
                clearTimeout(bumpTimer);
                flightTimer = setTimeout(land,2000);
            }
            gravityReady = false; lowSince = null;
        }
    }
    function land() {
        clearTimeout(flightTimer);
        if (flying && freePhone()) {
            cue(flying,'land',820,'sensor');
            lastSensorCue = lastImpact = performance.now();
        }
        flying = null;
    }
    function availability() {
        const viewAvailable = !document.hidden && !paused && !document.querySelector('dialog[open]');
        const blocked = !viewAvailable || mode() === 'quiet' || reduced.matches || document.body.classList.contains('zen-mode') ||
            companion.matches('[data-dragging]');
        const active = !blocked && !!activeFigure();
        if (Boolean(active) !== following) {
            following = Boolean(active);
            if (following) {
                document.addEventListener('pointermove', pointer, { passive: true });
                document.addEventListener('pointerdown', pointer, { passive: true });
                document.addEventListener('pointerout', leave, { passive: true });
                document.addEventListener('pointercancel', clearLook, { passive: true });
                document.addEventListener('keydown', leaveFigure, { passive: true });
                document.addEventListener('touchmove', touchMove, { passive: true });
                document.addEventListener('touchend', touchEnd, { passive: true });
                document.addEventListener('touchcancel', touchEnd, { passive: true });
                document.addEventListener('scroll', scrolling, { capture: true, passive: true });
            } else {
                document.removeEventListener('pointermove', pointer);
                document.removeEventListener('pointerdown', pointer);
                document.removeEventListener('pointerout', leave);
                document.removeEventListener('pointercancel', clearLook);
                document.removeEventListener('keydown', leaveFigure);
                document.removeEventListener('touchmove', touchMove);
                document.removeEventListener('touchend', touchEnd);
                document.removeEventListener('touchcancel', touchEnd);
                document.removeEventListener('scroll', scrolling, true);
                touchEnd();
                previousPointer = null;
                leaveFigure();
                pageFigure?.dispatchEvent(new Event('amr-attention-stop'));
                clearLook();
            }
        }
        // The app hides the figure under Settings. Give its opt-in meter
        // the same listener and permission lifecycle as the page figure.
        const nextPreview = !!(enabled && !blocked && !pageOff() && setup?.visible());
        const switched = preview !== nextPreview;
        preview = nextPreview;
        const readSensor = enabled && (following || preview);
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
        } else if (switched) {
            // A new check starts from the reader’s current holding angle.
            calibrate();
            waitForSignal();
        }
        updateButtons();
    }
    async function permission(api) {
        if (!api) return false;
        if (typeof api.requestPermission !== 'function') return true;
        try { return await api.requestPermission() === 'granted'; }
        catch { return false; }
    }
    const blocked = () => reduced.matches || mode() === 'quiet' || pageOff() || !supported;
    async function toggle(event) {
        if (!event.isTrusted || requesting || blocked() && !enabled) return;
        feedback = '';
        received = '';
        advise('');
        if (enabled) {
            enabled = false;
            window.AmrTilt?.remember(false);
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
            if (current === attempt && !reduced.matches && mode() !== 'quiet' && !pageOff()) {
                orientationAllowed = canTilt; motionAllowed = canMove;
                enabled = canTilt || canMove;
                if (!enabled) feedback = 'Tilt blocked · allow motion and retry';
                else preparePhoneArt();
                window.AmrTilt?.remember({orientation:canTilt,motion:canMove});
            }
        } finally {
            if (current === attempt) requesting = false;
            availability();
        }
    }
    function preparePhoneArt() {
        if (!enabled || mode() === 'professional' || reduced.matches || navigator.connection?.saveData) return;
        for (const pose of ['pickup-wave','pickup-book','spin','skid-left','skid-right','look-around']) window.AmrArt?.warm?.(pose);
    }
    const previousGrant = window.AmrTilt?.read();
    if (previousGrant && !blocked()) {
        orientationAllowed = previousGrant.orientation;
        motionAllowed = previousGrant.motion;
        enabled = true;
        preparePhoneArt();
    }
    window.addEventListener('amr-tilt-change', () => {
        if (requesting) return;
        const grant = !blocked() && window.AmrTilt?.read();
        if (!!grant === enabled) return;
        orientationAllowed = !!grant?.orientation;
        motionAllowed = !!grant?.motion;
        enabled = !!grant;
        if (enabled) preparePhoneArt(); else clearLook();
        availability();
    });
    window.addEventListener('amr-chat-loaded', () => {
        if (!enabled && !requesting) window.AmrTilt?.offer(document.getElementById('amr-chat'), toggle, blocked);
    });
    controls.forEach(button => button.addEventListener('click', toggle));
    const intersection = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        availability();
    });
    intersection.observe(companion);
    const state = new MutationObserver(availability);
    if (setup?.menu) state.observe(setup.menu, { attributes: true, attributeFilter: ['aria-expanded'] });
    if (pageToggle) state.observe(pageToggle, { attributes: true, attributeFilter: ['aria-pressed'] });
    state.observe(companion, { subtree: true, attributes: true, attributeFilter: ['hidden', 'data-dragging'] });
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
    window.addEventListener('amr-mode-change', () => {
        if (mode() === 'quiet') {
            if (enabled || requesting) window.AmrTilt?.remember(false);
            ++attempt; requesting = enabled = false;
        }
        calibrate();
        if (listening) waitForSignal();
        preparePhoneArt();
        availability();
    });
    document.addEventListener('visibilitychange', availability);
    window.addEventListener('pagehide', () => { paused = true; availability(); });
    window.addEventListener('pageshow', () => { paused = false; availability(); });
    window.addEventListener('orientationchange', screenChanged);
    screen.orientation?.addEventListener?.('change', screenChanged);
    updateButtons();
})();
