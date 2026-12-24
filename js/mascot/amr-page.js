/* Tap Amr to chat; a drag or a deliberate hold is a separate gesture. */
(() => {
    'use strict';
    const companion = document.getElementById('amr-page-companion');
    // A phone can cross the tablet breakpoint when turned sideways. Use
    // the short edge of its screen, independent of the keyboard and toolbar.
    const screenEdge = Math.min(window.screen?.width, window.screen?.height);
    // A pen or paired mouse can be primary while the touchscreen is available.
    const touchCapable = navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches ||
        matchMedia('(pointer: coarse)').matches;
    if (screenEdge > 0 && screenEdge <= 540 && touchCapable)
        companion.dataset.phone = 'true';
    const figure = companion.querySelector('.amr-page-figure');
    const sprite = companion.querySelector('.amr-page-sprite');
    const note = companion.querySelector('.amr-page-note');
    const settingsToggle = document.querySelector('[data-amr-page-toggle]');
    const shell = document.querySelector('.app-shell');
    const storage = window.safeStorage;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const preferredSide = storage?.get('amr-page-side') === 'left' ? 'left' : 'right';
    const preferredEdge = storage?.get('amr-page-edge') === 'top' ? 'top' : 'bottom';
    const validFraction = n => Number.isFinite(n) && n >= 0 && n <= 1;
    const saved = storage?.getJSON('amr-page-position');
    let userPosition = saved && validFraction(saved.x) && validFraction(saved.y) ? saved : null;
    const automatic=document.getElementById('amr-auto-position');
    const status=document.createElement('div');
    status.id='amr-page-status';
    status.className='amr-inline-status';
    const message=document.createElement('span');
    message.setAttribute('role','status');
    message.setAttribute('aria-atomic','true');
    const action=document.createElement('button'),dismiss=document.createElement('button');
    action.type=dismiss.type='button';
    dismiss.setAttribute('aria-label','Dismiss Amr notice');
    dismiss.textContent='×';
    status.append(message,action,dismiss);
    status.hidden=true;
    document.getElementById('app-content')?.before(status);
    let dismissTimer,undoPosition,announcement,noticeTrigger,undoTouch;
    function cancelUndoTouch() {
        clearTimeout(undoTouch?.timer);
        undoTouch = null;
    }
    function statusLayout() {
        if (status.hidden) return;
        const bar=noticeTrigger?.closest?.('.chapter-bar');
        const chapterTop=bar?.getBoundingClientRect().bottom;
        if (chapterTop>0) {
            status.dataset.chapter='true';
            status.style.setProperty('--amr-status-top',Math.ceil(chapterTop)+'px');
        } else {
            delete status.dataset.chapter;
            status.style.removeProperty('--amr-status-top');
        }
        if (status.dataset.notice==='chat' || status.dataset.notice==='tilt') {
            shell.dataset.amrRetry='true';
            shell.style.setProperty('--amr-status-height',status.offsetHeight+'px');
        } else if (shell.dataset.toolOpen==='true') {
            const toolbar=document.querySelector('.tool-return-bar')?.getBoundingClientRect();
            const top=companion.getBoundingClientRect().top;
            if (top < (toolbar?.bottom || 0)+status.offsetHeight+4) status.dataset.lower='true';
            else delete status.dataset.lower;
        }
    }
    if (window.ResizeObserver) new ResizeObserver(statusLayout).observe(status);
    function closeStatus(restore=false) {
        cancelUndoTouch();
        clearTimeout(dismissTimer);
        cancelAnimationFrame(announcement);
        if (restore && status.contains(document.activeElement)) {
            (noticeTrigger?.isConnected ? noticeTrigger : figure).focus({preventScroll:true});
        }
        noticeTrigger=null;
        delete shell.dataset.amrRetry;
        shell.style.removeProperty('--amr-status-height');
        status.hidden=true;
        delete status.dataset.lower;
        status.removeAttribute('data-notice');
        action.onclick=null;
        message.textContent='';
        schedulePosition();
    }
    function notice(kind,text,label,run,trigger=figure) {
        cancelUndoTouch();
        clearTimeout(dismissTimer);
        cancelAnimationFrame(announcement);
        status.dataset.notice=kind;
        noticeTrigger=trigger;
        action.textContent=label;
        action.onclick=run;
        status.hidden=false;
        // Make an empty status live before announcing, including on retry.
        message.textContent='';
        statusLayout();
        announcement=requestAnimationFrame(()=>{message.textContent=text;statusLayout();schedulePosition();});
    }
    dismiss.onclick=()=>closeStatus(true);
    // A touch drag can suppress the browser's next compatibility click, even
    // when the next tap lands on Undo. Give the normal click first priority.
    action.addEventListener('pointerdown', e => {
        if (status.dataset.notice !== 'pin' || e.pointerType !== 'touch' || !e.isPrimary || e.button !== 0) return;
        undoTouch = { id:e.pointerId, x:e.clientX, y:e.clientY, start:e.timeStamp, run:action.onclick };
    });
    action.addEventListener('pointercancel', cancelUndoTouch);
    for (const event of ['pointermove','pointerup']) action.addEventListener(event, e => {
        const tap = undoTouch;
        if (!tap || tap.id !== e.pointerId) return;
        if (Math.hypot(e.clientX-tap.x,e.clientY-tap.y) > 10 || e.timeStamp-tap.start > 700) {
            cancelUndoTouch();
            return;
        }
        if (event !== 'pointerup') return;
        tap.timer = setTimeout(() => {
            if (undoTouch !== tap) return;
            undoTouch = null;
            if (visible() && !status.hidden && status.dataset.notice === 'pin' && action.onclick === tap.run) tap.run();
        }, 340);
    });
    const inCorner = () => userPosition ? userPosition.x === 1 && userPosition.y === 1 :
        preferredSide === 'right' && preferredEdge === 'bottom';
    function positionControls() {
        if (automatic) automatic.hidden=!userPosition;
        shell.toggleAttribute?.('data-amr-corner',enabled && inCorner());
    }
    function restorePosition(prior) {
        stopGlide(false);
        userPosition=prior;
        if (prior) storage?.setJSON('amr-page-position',prior);
        else storage?.remove('amr-page-position');
        if (status.dataset.notice==='pin') closeStatus(true);
        if (document.activeElement===automatic) settingsToggle.focus({preventScroll:true});
        positionControls();
        schedulePosition();
    }
    automatic?.addEventListener('click',()=>restorePosition(null));
    function pinNotice(previous) {
        positionControls();
        if (status.dataset.notice==='chat' || status.dataset.notice==='tilt') return;
        if (status.dataset.notice!=='pin') undoPosition=previous;
        notice('pin','Amr stays where you put him.','Undo',()=>restorePosition(undoPosition));
        dismissTimer=setTimeout(()=>{
            if (!status.contains(document.activeElement)) closeStatus();
        },6500);
    }
    let reserved = false;
    let enabled = storage?.get('amr-page-visible') !== 'false';
    let inWorkspace = false;
    // The welcome page paints its own artwork first. Amr joins once it is idle.
    let onWelcome = false, settledIn = false;
    let route = '';
    let ambient = 'idle';
    let gaze = '';
    let toolActivity;
    let local = '';
    let localSource = '';
    let poseTimer, noteTimer, layoutFrame, layoutTimer, drag, activePanel, holdTimer, glide, scrollTimer;
    const isQuiet = () => reduced.matches || window.AmrLife?.mode === 'quiet';
    const editor = 'input,textarea,select,[contenteditable=true],[role=slider],[role=textbox]';
    const animated = () => !isQuiet() && window.AmrLife?.mode !== 'professional';
    const playful = () => animated() && window.AmrLife?.mode === 'playful';
    const move = (pose,force) => window.AmrCharacter?.motion(pose,force) || pose;
    const important = () => ['tool-input', 'tool-result', 'thinking', 'cheer'].includes(ambient);
    const visible = () => !companion.hidden && !document.hidden && !document.querySelector('dialog[open]');
    let readUntil = 0;
    // A deliberate press owns Amr from pointerdown, before a drag threshold
    // or a hold timer fires. Sensor tracking must not move him under a finger.
    const eligible = () => !drag && !glide && visible() && !companion.dataset.yielding && !companion.dataset.scrolling &&
        !document.activeElement?.matches(editor) && performance.now() >= readUntil;
    const busy = () => !!(drag || glide || important() || local && !['life','bench'].includes(localSource));
    function corner() {
        if (!userPosition) return 'auto';
        const {x,y}=userPosition;
        if (![0,1].includes(x) || ![0,1].includes(y)) return 'custom';
        return (y?'bottom-':'top-')+(x?'right':'left');
    }
    function placeCorner(name) {
        if (name==='auto') restorePosition(null);
        else if (/^(top|bottom)-(left|right)$/.test(name))
            restorePosition({x:Number(name.endsWith('right')),y:Number(name.startsWith('bottom'))});
        else return false;
        return true;
    }
    // Beside an open tool he answers with the prop he is holding. A field can
    // keep its focus long after the visitor stopped typing, so wait for a pause
    // in the typing and not for the focus to leave. Typing, results, scrolling
    // and a hand on him all come first.
    let lastEdit = -Infinity;
    for (const type of ['input','keydown']) document.addEventListener(type, event => {
        if (event.target?.closest?.(editor)) lastEdit = performance.now();
    }, {capture:true, passive:true});
    const touchKeyboard = matchMedia('(pointer: coarse)');
    function work(pose, duration, urgent) {
        const field = document.activeElement, now = performance.now();
        const writing = field?.matches?.('textarea,[contenteditable=true],[role=textbox],input:not([type=range],[type=checkbox],[type=radio],[type=button],[type=submit])');
        if (!window.AmrArt?.host(ambient) || important() || !visible() || !animated() || drag || glide ||
            companion.dataset.scrolling || now < readUntil || now - lastEdit < (writing ? 2600 : 900) ||
            writing && touchKeyboard.matches || local && !(urgent && localSource === 'bench') ||
            !window.AmrArt?.has(pose)) return false;
        gesturePose(pose, duration, 'bench');
        return true;
    }
    window.AmrStage = Object.freeze({ eligible, busy, indicate, work, place:placeCorner, corner,
        get inWorkspace() { return inWorkspace; },
        get welcome() { return onWelcome && !companion.hidden; },
        listen,
        get listening() { return listening; }
    });
    // A delayed pointer or slider cue must not replace an active tool prop.
    function indicate(pose,duration) {
        if (!eligible() || !animated() || drag || glide || !window.AmrArt?.has(pose) ||
            important() || (local && !['life','field'].includes(localSource))) return false;
        gesturePose(pose, duration, 'field');
        return true;
    }
    const layoutObserver = new MutationObserver(() => {
        if (layoutTimer || companion.hidden) return;
        layoutTimer = setTimeout(() => { layoutTimer = 0; schedulePosition(); }, 65);
    });
    let ignoreClick = false, tapTimer;

    function paint(onReady) {
        if (companion.hidden) return;
        // Keep the prop in hand. Tracking during a tool never swaps in a bare-handed body.
        // The skeleton already follows the eyes. Keep the body and its props
        // when a pointer crosses an ambient or section illustration. With
        // motion reduced the same figure stands still.
        const tracking = window.AmrStudio && ambient==='idle';
        const glance = !window.AmrStudio && gaze && (playful() || ambient === 'idle') &&
            !ambient.startsWith('tool-') && !important();
        const music = listening && !important() && !ambient.startsWith('tool-') && animated() && 'headphones-on';
        const pose = local || music || (tracking ? 'living' : (glance && gaze) || ambient);
        sprite.toggleAttribute('data-resting', !local && !glance && !important() && ambient !== 'wave');
        window.AmrArt?.paint(sprite, pose, onReady, local || glance ? undefined : toolActivity, !local && !glance);
    }
    // Headphones stay on while the page plays a chapter's audio, so he can
    // still point or wave and then go back to the music.
    let listening = false, unplugging, syncWorkspace = () => {};
    function listen(on) {
        if (listening === on) return;
        listening = on;
        clearTimeout(unplugging);
        // Leave time to take them off before he goes.
        unplugging = !on && setTimeout(() => { unplugging = 0; syncWorkspace(); }, 1250);
        syncWorkspace();
        if (!visible() || !animated() || drag || glide || important() || ambient.startsWith('tool-')) return paint();
        gesturePose(on ? 'headphones' : 'headphones-off', on ? 1320 : 1200);
    }
    let gestureId=0;
    function gesturePose(pose, milliseconds = 0, source = 'direct', after) {
        if (pose && (source==='direct' || source==='invitation')) {
            const vote=window.AmrBehavior?.decide(source,pose,milliseconds);
            if (vote && !vote.allowed) return;
        }
        const id=++gestureId;
        clearTimeout(poseTimer);
        local = pose;
        localSource = source;
        const active=()=>gestureId===id && local===pose;
        function finish(completed) {
            if (!active()) return;
            local='';localSource='';
            if (completed && after?.()) return;
            paint();
        }
        if (milliseconds && ((source === 'invitation' || pose==='x108' || pose==='x109' || pose.startsWith('demonstrate-') || pose.startsWith('gyro-')) && sprite.dataset.pose !== pose || /(?:^|-)startle$|^(wave-back|pat-smile|high-five-return|hop-land|pickup-wave|pickup-book|curious-return|spin|circle-spin|tickle-zigzag|skid-left|skid-right|look-around|scroll-rush|catch-book|keep-quote|lights-off|lights-on|popcorn|goodbye|glad-return|hello-again|spot-(?:left|right)-(?:up|middle|down))$/.test(pose))) {
            // Network latency does not count toward the painted reaction.
            // Drop an obsolete request instead of playing it over a later action.
            poseTimer=setTimeout(()=>finish(false),source==='invitation'?9500:2600);
            paint(()=>{
                if (!active()) return;
                clearTimeout(poseTimer);
                poseTimer=setTimeout(()=>finish(true),milliseconds);
            });
        } else {
            paint();
            if (milliseconds) poseTimer=setTimeout(()=>finish(true),milliseconds);
        }
    }
    function frameBounds(corner = false) {
        const view = window.visualViewport;
        const style = getComputedStyle(companion);
        const inset = edge => Math.max(8, parseFloat(style.getPropertyValue('--amr-safe-' + edge)) || 0);
        const left = (view?.offsetLeft || 0) + inset('left');
        const right = (view?.offsetLeft || 0) + (view?.width || innerWidth) - inset('right');
        const top = (view?.offsetTop || 0) + inset('top');
        const bottom = (view?.offsetTop || 0) + (view?.height || innerHeight) - inset('bottom');
        const nav = document.querySelector('.section-nav')?.getBoundingClientRect();
        const toolbar = document.querySelector(shell.dataset.toolOpen === 'true' ? '.tool-return-bar' : '.companion-bar')?.getBoundingClientRect();
        // Main navigation moves from the bottom of a phone to the top of a desktop.
        const navAtTop = nav?.height && nav.top < (top + bottom) / 2;
        const ceiling = Math.max(top, toolbar?.height ? toolbar.bottom + 5 : top, navAtTop ? nav.bottom + 5 : top,
            status.hidden || status.dataset.notice==='pin' ? top : status.getBoundingClientRect().bottom+4);
        const besideNav = corner && nav?.height && !navAtTop && (
            right - figure.offsetWidth >= nav.right + 2 ||
            (innerWidth < 700 && !view?.offsetLeft && (!view || view.scale === 1) && bottom <= nav.bottom && bottom - figure.offsetHeight >= nav.top)
        );
        const floor = Math.min(bottom, nav?.height && !navAtTop && !besideNav ? nav.top - 5 : bottom);
        const yMin = Math.max(top, Math.min(ceiling, floor - figure.offsetHeight));
        return {
            xMin: left, xMax: Math.max(left, right - figure.offsetWidth),
            yMin, yMax: Math.max(yMin, floor - figure.offsetHeight), besideNav,
            screenTop: top, screenSpan: Math.max(0, bottom - top - figure.offsetHeight)
        };
    }
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    function place(x, y, b) {
        // The visual viewport can turn a frame before Android's resize event.
        // Clip the old anchor to the new screen without touching saved fractions.
        const view=window.visualViewport;
        const liveBounds=companion.dataset.phone && view && view.scale===1 &&
            !view.offsetLeft && !view.offsetTop && window.CSS?.supports?.('height','100dvh');
        companion.style.left = liveBounds ? 'min('+Math.round(x)+'px, 100dvw - 56px)' : Math.round(x)+'px';
        companion.style.top = liveBounds ? 'min('+Math.round(y)+'px, 100dvh - 72px)' : Math.round(y)+'px';
        companion.dataset.side = x < (b.xMin + b.xMax) / 2 ? 'left' : 'right';
        companion.dataset.edge = y < (b.yMin + b.yMax) / 2 ? 'top' : 'bottom';
        companion.style.setProperty('--amr-note-space', Math.max(0, x - b.xMin - 3, b.xMax - x - 3) + 'px');
    }
    function overlap(a, b) {
        return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    }
    // Check one fixed rectangle, never search the page for another landing spot.
    // A control owns its whole hit area. For prose, only count actual lines.
    const interactive = 'button,a[href],input,select,textarea,label,summary,[role="button"],[role="slider"],[role="radio"],canvas,.book-jacket';
    function coversContent(box) {
        if (!activePanel) return false;
        const inside = r => r.width && r.height && overlap(r, box);
        for (const el of activePanel.querySelectorAll(interactive)) {
            if (inside(el.getBoundingClientRect())) return true;
        }
        const text = document.createTreeWalker(activePanel, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        for (let node = text.nextNode(); node; node = text.nextNode()) {
            if (!node.textContent.trim() || !inside(node.parentElement.getBoundingClientRect()) ||
                node.parentElement.closest('.sr-only,[hidden]')) continue;
            range.selectNodeContents(node);
            for (const rect of range.getClientRects()) if (inside(rect)) return true;
        }
        return false;
    }
    // Keep the illustration opaque. Only the part of the hit target that
    // intersects a control belongs to that control, even with nested labels.
    function shareTarget(box) {
        let free = [box];
        if (!reserved && activePanel) {
            for (const element of activePanel.querySelectorAll(interactive)) {
                const cut = element.getBoundingClientRect();
                if (!cut.width || !cut.height || !overlap(box, cut)) continue;
                free = free.flatMap(rect => {
                    if (!overlap(rect, cut)) return [rect];
                    const {left, right, top, bottom} = rect;
                    const a = Math.max(top, cut.top), b = Math.min(bottom, cut.bottom);
                    const parts = [];
                    if (a > top) parts.push({left, right, top, bottom:a});
                    if (b < bottom) parts.push({left, right, top:b, bottom});
                    if (cut.left > left) parts.push({left, right:cut.left, top:a, bottom:b});
                    if (cut.right < right) parts.push({left:cut.right, right, top:a, bottom:b});
                    return parts;
                });
                if (!free.length) break;
            }
        }
        delete companion.dataset.yielding;
        delete companion.dataset.shared;
        if (!free.length) companion.dataset.yielding = 'true';
        else if (free[0] !== box) {
            const path = free.map(r => 'M' + (r.left-box.left) + ' ' + (r.top-box.top) +
                'H' + (r.right-box.left) + 'V' + (r.bottom-box.top) + 'H' + (r.left-box.left) + 'Z').join('');
            companion.style.setProperty('--amr-hit-area', 'path("' + path + '")');
            companion.dataset.shared = 'true';
        }
    }
    function position() {
        if (companion.hidden || drag || glide) return;
        // A keyboard or pinch zoom can put the visual bottom in the middle
        // of the form. Only extend the chat target over reserved space.
        const view = window.visualViewport;
        const compact = !!view && (view.scale > 1.01 || view.offsetTop > 2 ||
            view.offsetLeft > 2 || view.height < innerHeight - 4);
        shell.toggleAttribute?.('data-amr-compact', compact);
        const b = frameBounds(inCorner());
        const x = userPosition?.x ?? (preferredSide === 'right' ? 1 : 0);
        const y = userPosition?.y ?? (preferredEdge === 'bottom' ? 1 : 0);
        // A pin belongs to the screen. Navigation and the keyboard can limit
        // the visible position without scaling or overwriting the saved point.
        place(b.xMin + x * (b.xMax - b.xMin), clamp(b.screenTop + y * b.screenSpan, b.yMin, b.yMax), b);
        if (status.dataset.notice==='pin') statusLayout();
        if (scrollTimer) return;
        const box = figure.getBoundingClientRect();
        // The welcome page scrolls long, wide cards behind him. He floats above
        // them like any chat button instead of giving way to each link.
        reserved = onWelcome || b.besideNav && innerWidth < 700 || !!figure.querySelector('.amr-tool-prompt')?.offsetWidth;
        shareTarget(box);
        delete companion.dataset.scrolling;
        if (!note.hidden && hidesContent()) note.hidden = true;
    }
    function schedulePosition() {
        if (layoutFrame || companion.hidden || drag || glide) return;
        layoutFrame = requestAnimationFrame(() => {
            layoutFrame = 0;
            position();
        });
    }
    const optionsButton=document.querySelector('[aria-controls="app-options-panel"]');
    function refresh() {
        const dialog=document.querySelector('dialog[open]');
        const unavailable=!enabled || !inWorkspace || document.hidden || document.body.classList.contains('zen-mode') ||
            optionsButton?.getAttribute?.('aria-expanded')==='true';
        const wasHidden = companion.hidden;
        companion.inert=!!dialog;
        companion.hidden = unavailable || !!dialog;
        shell.toggleAttribute?.('data-amr-off',!enabled);
        positionControls();
        settingsToggle.setAttribute('aria-pressed', String(enabled));
        settingsToggle.querySelector('.sidebar-label').textContent = enabled ? 'Amr on page' : 'Show Amr on page';
        if (companion.hidden) {
            clearTimeout(tapTimer);
            clearTimeout(scrollTimer);
            scrollTimer = 0;
            delete companion.dataset.scrolling;
            if (drag) cancelDrag();
            stopGlide(false);
            gaze = '';
            note.hidden = true; gesturePose('');
            window.AmrArt?.cancel(sprite);
        } else {
            if (wasHidden) position();
            paint();
            schedulePosition();
        }
    }
    function visibility(value) {
        enabled = value; storage?.set('amr-page-visible', String(value)); refresh();
    }
    settingsToggle.addEventListener('click', () => visibility(!enabled));
    function savePosition(x, y, origin) {
        const b = frameBounds();
        const prior=userPosition;
        x = clamp(x,b.xMin,b.xMax);
        y = clamp(y,b.yMin,b.yMax);
        // A blocked arrow key, a flick into the edge or a return to the start
        // must not change automatic placement, even after the next reload.
        if (Math.hypot(x-origin.left,y-origin.top)<2) { position();return false; }
        userPosition = {
            x: b.xMax > b.xMin ? (x-b.xMin)/(b.xMax-b.xMin) : userPosition?.x ?? .5,
            y: b.screenSpan > 0 ? clamp((y-b.screenTop)/b.screenSpan,0,1) : userPosition?.y ?? .5
        };
        // Preserve the user's exact position, even if the content beneath it changes.
        position();
        const settled=companion.getBoundingClientRect();
        if (Math.hypot(settled.left-origin.left,settled.top-origin.top)<4) {
            userPosition=prior;
            position();
            return false;
        }
        storage?.setJSON('amr-page-position',userPosition);
        pinNotice(prior);
        schedulePosition();
        return true;
    }
    function cancelDrag() {
        const id = drag.id;
        clearTimeout(holdTimer);
        clearTimeout(drag.still);
        companion.style.removeProperty('--amr-pull');
        ignoreClick = true; drag = null; delete companion.dataset.dragging;
        if (figure.hasPointerCapture(id)) figure.releasePointerCapture(id);
        gesturePose(''); position();
    }
    function stopGlide(keep) {
        if (!glide) return;
        const {frame, timer, x, y, origin} = glide;
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        glide = null;
        delete companion.dataset.dragging;
        if (!origin) schedulePosition();
        else if (keep) savePosition(x, y, origin);
        gesturePose('');
    }
    let acknowledgedCorner=false;
    function settle(markCorner, pose) {
        if (markCorner && animated() && eligible() && !important() && !ambient.startsWith('tool-') &&
            !acknowledgedCorner && !window.AmrRest?.active && !window.AmrLife?.cautious?.()) {
            acknowledgedCorner = true;
            gesturePose('x108',window.AmrArt?.preview?.('x108')?.duration || 3200);
        } else if (pose && animated() && !important()) gesturePose(pose, 940);
        else gesturePose('');
    }
    function land(brisk, markCorner) {
        companion.dataset.touchdown = brisk ? 'brisk' : 'soft';
        if (!animated()) { gesturePose(''); return; }
        // The landing ends with both hands on his lapels.
        gesturePose(move('land',brisk?1:.5));
        poseTimer = setTimeout(() => settle(markCorner), brisk ? 780 : 940);
    }
    // Two steps cover .98 of his width in thirteen drawings. Moving him at that
    // speed keeps each shoe on the spot where it was put down. He turns before
    // he leaves, picks up speed, and slows down as his feet come together.
    const stride = () => figure.offsetWidth * .98 / (13 * 62);
    function walk(from, to, y, endY, origin, done, arriving = false) {
        const span = to - from, distance = Math.abs(span), side = span < 0 ? 'left' : 'right';
        const turn = arriving ? 0 : 250, start = arriving ? 0 : 200, stop = 240;
        const speed = Math.min(stride(), distance / ((start + stop) / 2));
        const cruise = Math.min(4200, distance / speed - (start + stop) / 2);
        const duration = turn + start + cruise + stop, pace = distance / (cruise + (start + stop) / 2);
        const way = ms => ms < 0 ? 0 : ms < start ? pace * ms * ms / start / 2 : ms < start + cruise ? pace * (ms - start / 2) :
            distance - pace * (start + cruise + stop - ms) ** 2 / stop / 2;
        const bounds = frameBounds(true);
        let halting = false;
        let last = performance.now(), spent = 0;
        companion.dataset.dragging = 'walk';
        glide = {x:from, y, origin};
        place(from, y, bounds);
        gesturePose((arriving ? 'walk-' : 'set-off-') + side);
        function step(now) {
            // If the page is busy he waits for it. He never skips across the screen.
            spent += clamp(now - last, 0, 50);
            last = now;
            const t = clamp(spent / duration, 0, 1);
            glide.x = from + Math.sign(span) * way(spent - turn);
            if (!halting && spent >= duration - stop) {
                halting = true;
                gesturePose('halt-' + side);
            }
            // The free corner beside a phone's navigation is one step down.
            glide.y = y + (endY - y) * clamp((t - .75) * 4, 0, 1);
            place(glide.x, glide.y, bounds);
            if (t < 1) glide.frame = requestAnimationFrame(step);
            else glide.timer = setTimeout(done, 640);
        }
        glide.frame = requestAnimationFrame(step);
    }
    // Let go near the floor and he drops, finds his feet and walks to his corner.
    function drop(x, y, floor, origin, next) {
        const height = Math.max(0, floor - y), duration = Math.min(620, Math.sqrt(height * 640));
        const start = performance.now(), bounds = frameBounds();
        companion.dataset.dragging = 'glide';
        glide = {x, y, origin};
        gesturePose('fall');
        let reaching = false;
        function step(now) {
            const t = duration ? clamp((now - start) / duration, 0, 1) : 1;
            glide.y = y + height * t * t;
            place(x, glide.y, bounds);
            // From higher up there is time to reach for the floor.
            if (!reaching && duration > 300 && duration * (1 - t) < 130) {
                reaching = true;
                gesturePose('fall-end');
            }
            if (t < 1) { glide.frame = requestAnimationFrame(step); return; }
            companion.dataset.dragging = 'walk';
            gesturePose('touch-down');
            glide.timer = setTimeout(next, 420);
        }
        glide.frame = requestAnimationFrame(step);
    }
    // On the welcome page he walks in from the nearer edge, once a visit.
    function enter(done) {
        const box = companion.getBoundingClientRect();
        const from = companion.dataset.side === 'left' ? -box.width : innerWidth;
        walk(from, box.left, box.top, box.top, null, () => {
            glide = null;
            delete companion.dataset.dragging;
            gesturePose('');
            position();
            done();
        }, true);
    }
    function release(x, y, vx, vy, origin, keyboard) {
        const b = frameBounds();
        // Dropping inside the bottom navigation must not launch Amr into the page.
        if (!keyboard && !playful() && origin.top > b.yMax && y > b.yMax + figure.offsetHeight / 2) {
            gesturePose('');
            position();
            return;
        }
        if (!playful()) {
            x = clamp(x, b.xMin, b.xMax);
            y = clamp(y, b.yMin, b.yMax);
            savePosition(x,y,origin);
            gesturePose('');
            return;
        }
        // In Playful a deliberate release returns to the nearest corner.
        // A drag in Balanced still pins the exact point selected by the reader.
        const fast = Math.hypot(vx, vy) > 1.1;
        const right = keyboard?.right ?? (x >= (b.xMin + b.xMax) / 2);
        // He falls to the floor unless he is let go near the top edge.
        const bottom = keyboard?.bottom ?? (y >= b.yMin + (b.yMax - b.yMin) / (fast ? 2 : 4));
        const target = frameBounds(right && bottom);
        x = clamp(x, b.xMin, b.xMax);
        y = clamp(y, b.yMin, Math.max(b.yMax,origin.top));
        const endX = right ? target.xMax : target.xMin;
        const endY = bottom ? target.yMax : target.yMin;
        const distance = Math.hypot(endX-x, endY-y);
        function arrive(walked) {
            glide = null;
            delete companion.dataset.dragging;
            const prior = userPosition;
            if (Math.hypot(endX-origin.left, endY-origin.top) >= 4) {
                restorePosition({x:Number(right),y:Number(bottom)});
                pinNotice(prior);
            }
            position();
            const from=frameBounds(true);
            const crossed = !right && bottom && Math.abs(origin.left-from.xMax)<12 &&
                Math.abs(origin.top-from.yMax)<12;
            if (walked === true) settle(crossed, 'straighten');
            else land(fast, crossed);
        }
        if (distance < 6) { arrive(); return; }
        if (bottom && !fast && animated() && !important() && !ambient.startsWith('tool-')) {
            const floor = Math.min(b.yMax, endY);
            const go = () => Math.abs(endX - x) < 6 ? arrive() : walk(x, endX, Math.max(floor, y), endY, origin, () => arrive(true));
            if (keyboard && floor - y < 6) go();
            else drop(x, y, floor, origin, go);
            return;
        }
        const duration = Math.min(700, 240 + distance * .45);
        const arc = fast ? Math.min(140, 40 + distance * .3) : 0;
        const start = performance.now();
        companion.dataset.dragging = 'glide';
        glide = {x, y, origin};
        if (fast) window.AmrInteractions?.record?.('thrown');
        gesturePose(move(fast ? (right ? 'fly-right' : 'fly-left') : endY < y - 20 ? 'lifted' : keyboard ? (right?'walk-right':'walk-left') : 'fall',fast ? .9 : .35));
        function step(now) {
            const t = clamp((now - start) / duration, 0, 1);
            const fall = t*t;
            glide.x = x + (endX-x) * (fast ? t : fall);
            glide.y = clamp(y + (endY-y)*fall - arc*Math.sin(Math.PI*t), target.yMin, Math.max(y,target.yMax));
            place(glide.x, glide.y, target);
            if (t < 1) glide.frame = requestAnimationFrame(step);
            else arrive();
        }
        glide.frame = requestAnimationFrame(step);
    }
    function holdRegion(px,py) {
        const canvas=sprite.querySelector('canvas:not(.amr-look)');
        const points=window.AmrArt?.joints?.(sprite);
        // Check only the visible sprite. A transparent gutter or the gap
        // between Amr's shoes is still a tap target but has no hold gesture.
        if (canvas?.width) {
            const mirrored=sprite.style.scale.startsWith('-');
            const x=Math.floor((mirrored?1-px:px)*canvas.width);
            const y=Math.floor(py*canvas.height);
            try {
                const bytes=canvas.getContext('2d')?.getImageData(x-2,y-2,5,5).data;
                if (bytes && !bytes.some((value,i)=>i%4===3 && value>120)) return '';
            } catch { /* Canvas privacy settings can restrict pixel reads. */ }
        } else if (px<.22 || px>.78 || py<.025 || py>.98) return '';
        const distance=([x,y],width,height)=>((px-x)/width)**2+((py-y)/height)**2;
        const near=(point,w,h)=>distance(point,w,h)<=1;
        // Beside an open tool he stands to the left of his prop.
        const middle=.5+(window.AmrArt?.aside?.(sprite) || 0);
        const head=distance(points?.[0] || [middle,.174],.196,.16);
        // A raised wrist can overlap the head. Choose the nearer visible joint.
        const wrist=Math.min(...(points?.slice(5,7)||[]).filter(Boolean).map(pt=>distance(pt,.115,.105)));
        if (wrist<=1 && wrist<head) return 'high-five';
        // The ears sit either side of the face just below the eye line.
        // Preserve the centre for head pats, and wrists for a high five.
        const [cx,cy]=points?.[0] || [middle,.174];
        if (window.AmrActions?.holds?.ear && Math.abs(px-cx)>.082 && Math.abs(px-cx)<.212 && py>=cy-.025 && py<cy+.119) return 'ear';
        if (head<=1) return 'pat';
        const ankles=points?.slice(11) || [[middle-.1,.895],[middle+.1,.895]];
        if (ankles.filter(Boolean).some(([x,y])=>near([x,y+.045],.125,.064))) return 'poked';
        const waist=points ? Math.max(points[7][1],points[8][1]) : .65;
        const belt=points && [(points[7][0]+points[8][0])/2,waist];
        if ((belt && near(belt,.105,.105)) || (py>=.28 && py<waist+.045 && Math.abs(px-middle)<.33)) return 'high-five';
        return '';
    }
    let lastRelease;
    figure.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !e.isPrimary || drag) return;
        clearTimeout(tapTimer);
        stopGlide(true);
        ignoreClick = false;
        delete figure.dataset.amrGreeting;
        if (e.target.closest?.('.amr-tool-prompt')) return;
        const box = companion.getBoundingClientRect();
        // Movement uses the whole button. Holds are relative to the artwork,
        // which may have a mirrored transform.
        const art=(sprite.querySelector('canvas:not(.amr-look)') || sprite).getBoundingClientRect();
        const px=(e.clientX-art.left)/art.width,py=(e.clientY-art.top)/art.height;
        const tool = ambient.startsWith('tool-') && !important() ? ambient : '';
        const prop = !important() && window.AmrArt?.host?.(ambient) || '';
        const inside = animated() && !important() && px>=0 && px<=1 && py>=0 && py<=1;
        const region = inside ? holdRegion(px,py) : '';
        // Beside an open tool a hold on him is for him, and a hold on the prop
        // shows what it does. Where he carries the prop, both are the prop.
        const own = !prop || region && window.AmrProps?.apart(prop) && !window.AmrProps.covers(prop,px,py);
        const hold = own ? region : inside ? 'tool-' + prop : '';
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: box.left, top: box.top, bounds: frameBounds(inCorner()), hold,
            lastX: e.clientX, lastY: e.clientY, lastAt: e.timeStamp, vx: 0, vy: 0, moved: false, held: false };
        drag.contact = {head:py >= 0 && py < .34, side:px < .5 ? 'left' : 'right',
            pose:!tool && (window.AmrInteractions?.hasContinuation?.(sprite.dataset.pose) || localSource === 'invitation' || window.AmrArt?.playing?.(sprite)) ? sprite.dataset.pose : ''};
        // Whatever happens next, he may be picked up.
        if (animated()) window.AmrArt?.warm?.('lifted');
        if (hold) {
            const response = own && window.AmrActions?.holds?.[hold];
            if (own) window.AmrArt?.warm?.(response?.ready || hold);
            holdTimer = setTimeout(() => {
                if (!drag || drag.moved || !animated() || important()) return;
                if (!own) {
                    if (window.AmrArt.host(ambient) !== prop) return;
                    const demo = window.AmrArt.demonstration?.(prop);
                    if (!demo) return;
                    drag.held = true;
                    gesturePose(demo, 1700);
                    window.AmrArt.replay(sprite);
                } else if (tool || !ambient.startsWith('tool-')) {
                    drag.held = true;
                    if (response) {
                        const repeat=lastRelease?.hold===hold && performance.now()-lastRelease.at<11000;
                        drag.response = repeat ? {...response,release:response.release+'-again'} : response;
                        window.AmrArt?.warm?.(drag.response.release,{complete:true});
                    }
                    gesturePose(response?.ready || (hold==='high-five'?'high-five-ready':hold));
                }
            }, 500);
        }
        figure.setPointerCapture(e.pointerId);
    });
    figure.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        // Use the same movement budget for a hold, a tap and a drag. A short
        // drag must not cancel the hold yet release as a chat tap.
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) <= 8) return;
        if (!drag.moved) {
            clearTimeout(holdTimer);
            drag.moved = true; drag.startMove = e.timeStamp;
            window.AmrInteractions?.record?.('carried');
            if (playful()) {
                for (const pose of ['drag-left','drag-right','fall','fly-left','land']) window.AmrArt?.warm?.(pose);
            }
            companion.dataset.dragging = 'true'; note.hidden = true; gesturePose(animated() && !important() && !ambient.startsWith('tool-') ? 'lifted' : '');
        }
        const stepX = e.clientX - drag.lastX, stepY = e.clientY - drag.lastY;
        const elapsed = Math.max(12, e.timeStamp - drag.lastAt);
        if (Math.hypot(stepX, stepY) >= 3) {
            const weight = elapsed > 80 || !(drag.vx || drag.vy) ? 1 : .65;
            drag.vx += weight * (stepX / elapsed - drag.vx);
            drag.vy += weight * (stepY / elapsed - drag.vy);
            clearTimeout(drag.still);
            const direction = stepX < 0 ? 'left' : 'right';
            const fast = Math.hypot(drag.vx, drag.vy) > 1.1;
            const horizontal = Math.abs(stepX) > Math.abs(stepY) * .55;
            const physical = move(horizontal && (fast || e.timeStamp - drag.startMove > 90)
                ? (fast ? 'swing-' : 'drag-') + direction : /swing|drag|dangle|held/.test(local) ? 'held' : 'lifted',Math.hypot(drag.vx,drag.vy)/3);
            if (playful()) {
                if (physical !== local) gesturePose(physical);
                companion.style.setProperty('--amr-pull', clamp(-drag.vx * 2, -4, 4).toFixed(2) + 'deg');
                // A hand that stops leaves him swinging.
                if (/(?:drag|swing)-/.test(physical)) drag.still = setTimeout(() => {
                    if (!drag || !/(?:drag|swing)-/.test(local)) return;
                    companion.style.removeProperty('--amr-pull');
                    gesturePose('dangle-' + direction);
                }, 120);
            }
            drag.lastX = e.clientX; drag.lastY = e.clientY; drag.lastAt = e.timeStamp;
        }
        const b = drag.bounds;
        place(clamp(drag.left + dx,b.xMin,b.xMax),clamp(drag.top + dy,b.yMin,b.yMax),b);
    });
    figure.addEventListener('pointerup', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const { moved, held, hold, response, contact, left, top, x, y, vx, vy } = drag;
        const active = e.timeStamp - drag.lastAt < 80;
        clearTimeout(holdTimer);
        clearTimeout(drag.still);
        drag = null; delete companion.dataset.dragging;
        companion.style.removeProperty('--amr-pull');
        if (figure.hasPointerCapture(e.pointerId)) figure.releasePointerCapture(e.pointerId);
        if (moved) {
            ignoreClick = true;
            release(left + e.clientX - x, top + e.clientY - y, active ? vx : 0, active ? vy : 0, {left,top});
        } else if (held) {
            ignoreClick = true;
            if (animated() && !important() && !hold.startsWith('tool-')) {
                if (response) {
                    // Keep the handoff on the same frame even after a long hold.
                    const pose = response.release;
                    lastRelease = pose.endsWith('-again') ? undefined : {hold,at:performance.now()};
                    gesturePose(pose,window.AmrArt?.preview?.(pose)?.duration || 2100);
                } else gesturePose(hold,playful()?1040:900);
                if (hold==='high-five' || hold==='pat') window.AmrInteractions?.record?.(hold==='high-five'?'highFive':'pat');
                window.AmrAwareness?.played(hold);
            }
        } else if (animated() && !important()) {
            // Carry the contact point into the chat portrait without delaying the tap.
            figure.dataset.amrGreeting = ambient.startsWith('tool-') ? 'greet' :
                (window.AmrInteractions?.hasContinuation?.(contact.pose) && !contact.head ? contact.pose :
                    window.AmrInteractions?.tap(contact) ?? (hold || 'greet'));
        }
        if (!moved && !held && e.pointerType === 'touch') {
            // Some mobile browsers suppress the first compatibility click after a drag.
            // Let the native click win and only recover a clean, uncancelled tap.
            tapTimer = setTimeout(() => {
                if (!drag && visible() && !companion.dataset.yielding) {
                    ignoreClick = true;
                    window.openAmr?.(figure);
                }
            }, 340);
        }
    });
    for (const name of ['pointercancel','lostpointercapture']) figure.addEventListener(name, e => {
        if (drag?.id === e.pointerId) cancelDrag();
    });
    figure.addEventListener('click', e => {
        clearTimeout(tapTimer);
        if (ignoreClick && e.detail !== 0) { ignoreClick = false; return; }
        if (e.detail === 0 && animated() && !important())
            figure.dataset.amrGreeting = ambient.startsWith('tool-') ? 'greet' :
                window.AmrInteractions?.hasContinuation?.(sprite.dataset.pose) ? sprite.dataset.pose : window.AmrInteractions?.tap?.({head:false}) || '';
        window.openAmr?.(figure);
    });
    document.addEventListener('pointerdown', event => {
        // A fresh tap owns attention as soon as the scroll has settled.
        // Keep the longer pause for sensors, mouse drift and timed reactions.
        if (event.isPrimary && event.pointerType === 'touch' && !companion.dataset.scrolling &&
            !event.target.closest?.(editor)) readUntil = 0;
        clearTimeout(tapTimer);
        cancelUndoTouch();
    }, {capture:true, passive:true});
    // A deliberate keyboard game yields to the very next piece of work.
    // Arrow keys can have scrolled the page just before the final two letters.
    let trick;
    function cancelTrick() { clearTimeout(trick); }
    for (const event of ['pointerdown','keydown','focusin','visibilitychange'])
        document.addEventListener(event,cancelTrick,true);
    window.addEventListener('amr-task-changing',cancelTrick);
    window.addEventListener('amr-mode-change',cancelTrick);
    document.addEventListener('keydown',e=>{
        if (!window.AmrInteractions?.playKey?.(e)) return;
        trick = setTimeout(()=>{
            if (!eligible() || !animated() || important() || busy() || ambient.startsWith('tool-') ||
                window.AmrLife?.cautious?.()) return;
            gesturePose('dizzy',1370,'direct',()=>{
                if (!eligible() || !animated() || important() || ambient.startsWith('tool-')) return false;
                gesturePose('spin',window.AmrArt?.preview?.('spin')?.duration || 1700);
                return true;
            });
            window.AmrInteractions.record('played');
        },Math.max(0,readUntil - performance.now() + 100));
    });

    figure.addEventListener('keydown', e => {
        const delta = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]}[e.key];
        if (!delta || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (drag || playful() && e.repeat) return;
        stopGlide(true);
        const step = e.shiftKey ? 40 : 16, box = companion.getBoundingClientRect();
        const b = frameBounds(inCorner());
        if (playful() && !e.shiftKey) {
            const right = delta[0] ? delta[0] > 0 : box.left >= (b.xMin+b.xMax)/2;
            const bottom = delta[1] ? delta[1] > 0 : box.top >= (b.yMin+b.yMax)/2;
            const target = frameBounds(right && bottom);
            if (Math.hypot(box.left-(right?target.xMax:target.xMin),box.top-(bottom?target.yMax:target.yMin)) < 3) return;
            release(box.left,box.top,0,0,box,{right,bottom});
            return;
        }
        const x = clamp(box.left + delta[0]*step, b.xMin, b.xMax);
        const y = clamp(box.top + delta[1]*step, b.yMin, b.yMax);
        if (Math.hypot(x-box.left,y-box.top)<2 || !savePosition(x, y, box)) return;
        if (playful()) gesturePose(move(delta[0] < 0 ? 'walk-left' : delta[0] > 0 ? 'walk-right' : 'land',e.repeat?1:.28), 920);
    });
    figure.addEventListener('amr-life', e => {
        if (!eligible() || drag || glide || isQuiet() || important()) return;
        const sensor = e.detail.source === 'sensor';
        if (window.AmrRest?.active && !sensor && !['direct','gaze'].includes(e.detail.source)) return;
        if (/(?:^|-)startle$/.test(local) && e.detail.source!=='gaze') return;
        if (local && (localSource === 'direct' || localSource === 'invitation' || localSource === 'sensor' && !sensor)) return;
        // A real pickup is distinct from a speculative return while reading.
        if (local && localSource === 'life' && !sensor && ['listen','curious-return','bookmark','doze'].includes(e.detail.pose)) return;
        const vote=window.AmrBehavior?.decide(e.detail.source,e.detail.pose,e.detail.duration);
        if (vote && !vote.allowed) return;
        e.detail.played = true;
        if (e.detail.source === 'sensor' && e.detail.pose.startsWith('gaze-') && ambient.startsWith('tool-')) {
            if (localSource === 'sensor') gesturePose('');
            return;
        }
        if (e.detail.source === 'gaze') {
            if (local && (localSource === 'ambience' || localSource === 'rest')) {
                clearTimeout(poseTimer); local = ''; note.hidden = true;
            }
            gaze = e.detail.pose;
            paint();
            return;
        }
        if (localSource === 'life') note.hidden = true;
        gesturePose(e.detail.pose, vote?.duration ?? e.detail.duration, e.detail.source, e.detail.after);
        if (e.detail.caption) showNote(e.detail.caption, e.detail.duration);
    });
    figure.addEventListener('amr-rest-stop', () => { if (localSource === 'rest') gesturePose(''); });
    figure.addEventListener('amr-sensor-stop', () => { if (localSource === 'sensor') gesturePose(''); });
    figure.addEventListener('amr-attention-stop', () => { if (localSource === 'attention') gesturePose(''); });
    figure.addEventListener('amr-gaze-stop', () => { if (gaze) { gaze = ''; paint(); } });
    function stopIncidental() {
        note.hidden = true;
        if (drag || glide) return;
        const incidental = local && localSource !== 'direct';
        if (!incidental && !gaze) return;
        gaze = '';
        if (incidental) gesturePose('');
        else paint();
    }
    document.addEventListener('focusin', e => {
        if (companion.contains(e.target)) return;
        if (e.target.closest?.(editor)) stopIncidental();
        schedulePosition();
    });
    document.addEventListener('focusout', e => {
        if (userPosition && e.target.matches?.('input, textarea, select, [contenteditable="true"]')) schedulePosition();
    });
    function hidesContent() {
        if (!activePanel) return false;
        if (companion.dataset.yielding || companion.dataset.scrolling) return true;
        if (onWelcome) return false;
        const nav = document.querySelector('.section-nav')?.getBoundingClientRect();
        if (nav?.height && overlap(nav, note.getBoundingClientRect())) return true;
        const rect = note.getBoundingClientRect();
        return coversContent({left:rect.left-6, right:rect.right+6, top:rect.top-6, bottom:rect.bottom+6});
    }
    function showNote(message, duration) {
        clearTimeout(noteTimer);
        if (window.AmrBehavior?.silent()) {note.hidden=true;return;}
        note.textContent = message;
        note.hidden = false;
        const focus = document.activeElement;
        if (window.AmrBehavior?.anticipatingKeyboard() || focus?.closest(editor) || hidesContent()) note.hidden = true;
        noteTimer = setTimeout(() => { note.hidden = true; }, duration);
    }
    function cancelLife() {
        if (localSource === 'life' && local) {
            note.hidden = true;
            gesturePose('');
        }
    }
    window.addEventListener('amr-life-play', e => {
        const {pose, caption, duration = 2200} = e.detail || {};
        if (!eligible() || busy() || isQuiet() || !window.AmrArt?.has(pose)) return;
        note.hidden = true;
        gesturePose(pose, duration, 'life');
        if (caption) showNote(caption, duration);
        e.detail.played = true;
    });
    window.addEventListener('amr-life-cancel', cancelLife);
    window.addEventListener('amr-rest-change',()=>{
        if (window.AmrRest?.active && ['ambience','rest','life'].includes(localSource)) {
            note.hidden=true; gesturePose('');
        }
    });
    function clearMotion() {
        clearTimeout(tapTimer);
        if (drag) cancelDrag();
        stopGlide(true);
        gaze = ''; note.hidden = true;
        gesturePose('');
        schedulePosition();
    }
    window.addEventListener('amr-mode-change', clearMotion);
    reduced.addEventListener('change', clearMotion);
    window.addEventListener('pagehide', clearMotion);
    window.addEventListener('amr-chat-unavailable',e=>{
        const {trigger,mode}=e.detail || {};
        const retry=async()=>{
            action.setAttribute('aria-busy','true');
            try {await window.openAmr(trigger?.isConnected?trigger:figure,mode);}
            finally {action.removeAttribute('aria-busy');}
        };
        notice('chat','Chat couldn’t load.','Retry',retry,trigger);
        if (document.activeElement===trigger) action.focus({preventScroll:true});
    });
    window.addEventListener('amr-chat-loaded',()=>closeStatus());
    window.addEventListener('amr-tilt-advice', e => {
        if (!e.detail.text) {
            if (status.dataset.notice==='tilt') closeStatus();
            return;
        }
        if (!eligible() || !status.hidden || !optionsButton || isQuiet() || document.activeElement?.matches(editor)) return;
        notice('tilt',e.detail.text,'Settings',()=>{
            closeStatus();
            // Let the original tap finish bubbling to the outside-click handler.
            requestAnimationFrame(()=>{
                if (optionsButton.getAttribute('aria-expanded')!=='true') optionsButton.click();
                requestAnimationFrame(()=>document.querySelector('#app-options-panel [data-amr-tilt]')?.focus());
            });
        });
        dismissTimer=setTimeout(()=>{
            if (!status.contains(document.activeElement)) closeStatus();
        },8500);
    });
    window.addEventListener('amr-gallery-play', e => {
        const id=e.detail?.id, duration=window.AmrGallery?.duration(id);
        if (!duration || !enabled) return;
        requestAnimationFrame(()=>{
            refresh();
            if (!visible() || drag || glide || document.activeElement?.matches(editor)) return;
            gaze='';
            note.hidden=true;
            gesturePose(id, isQuiet()?3200:duration, 'invitation');
            window.AmrArt.replay(sprite);
        });
    });
    window.addEventListener('amr-scene-preview', e => {
        const scene = window.AmrPose?.scenes.find(item => item.kind === e.detail?.kind && (!e.detail.pose || e.detail.pose === item.pose));
        if (!scene || !window.AmrArt?.has(scene.pose) || !enabled || window.AmrScenes?.allowed?.(scene.pose)===false) return;
        requestAnimationFrame(() => {
            refresh();
            if (companion.hidden) return;
            gaze = '';
            const take=window.AmrScenes.replay(scene);
            if (!take) return;
            gesturePose(take, 6500, 'invitation');
            window.AmrArt.replay(sprite);
            showNote(scene.caption, 6500);
        });
    });
    // Reflect the same receipt that chat can actually explain. Never put
    // values or personal details on the page, or keep a stale result on edit.
    const subject = figure.querySelector('[data-amr-chat-subject]');
    let subjectFrame = 0;
    function syncSubject() {
        if (!subject || subjectFrame) return;
        subjectFrame = requestAnimationFrame(() => {
            subjectFrame = 0;
            const receipt = shell.dataset.toolOpen === 'true' && window.AmrToolActivity?.lastOutcome?.();
            const title = !receipt?.caption ? 'Chat about this tool' :
                receipt.preview ? 'Ask about the example' :
                window.AmrComparisons?.isLookup?.(receipt.tool) ? 'Ask about this search' :
                receipt.historical ? 'Review your last result' :
                receipt.comparison?.summary && !receipt.repeated ? 'Discuss what changed' :
                'Ask about this result';
            if (subject.textContent !== title) subject.textContent = title;
        });
    }
    window.addEventListener('amr-result-memory-change', syncSubject);
    window.addEventListener('amr-task-changing', syncSubject);
    document.addEventListener('visibilitychange', syncSubject);
    function updatePose({ pose, caption: message, activity }) {
        if (pose === 'tool-input' || pose === 'tool-result') syncSubject();
        if (!drag && !glide && ['tool-input','tool-result','thinking','cheer','wave','reading'].includes(pose)) {
            gaze = ''; local = ''; clearTimeout(poseTimer);
        }
        ambient = pose;
        toolActivity = activity;
        paint();
        if (local && localSource === 'invitation') return;
        clearTimeout(noteTimer); note.hidden = true;
        // Input gets a silent prop gesture. Even a rapid series of edits should
        // never place a speech bubble over the form or the virtual keyboard.
        if (!playful() || !eligible() || drag || glide || pose !== 'tool-result' ||
            !message || activity?.preview || activity?.repeated || activity?.historical) return;
        showNote(message, 4800);
    }
    window.addEventListener('amr-pose-change', e => updatePose(e.detail));
    if (window.AmrPose?.current) updatePose(window.AmrPose.current);
    function bindApp() {
        const app = window.Alpine.$data(shell);
        function workspace() {
            // An exercise keeps its originating chapter for Back, but the chapter chat is hidden there.
            const readingChapter = app.viewMode === 'academy' && app.activeChapterId;
            onWelcome = !!app.showLanding;
            companion.toggleAttribute?.('data-welcome', onWelcome);
            // A chapter has its own chat. He joins the wide page only to listen along.
            const alongside = !!(listening || unplugging) && innerWidth >= 1340 && animated();
            companion.toggleAttribute?.('data-alongside', !!readingChapter && alongside);
            inWorkspace = (!readingChapter || alongside) && (!onWelcome || settledIn) && !app.viewer?.active && !app.imageViewer?.active && !app.vipTerminal?.active;
            const next = [onWelcome, app.viewMode, app.currentTab, app.currentGroup, app.activeChapterId].join('/');
            if (next !== route) {
                if (!status.hidden) closeStatus();
                clearTimeout(tapTimer);
                if (drag) cancelDrag();
                stopGlide(false);
                route = next; note.hidden = true; gaze = ''; gesturePose('');
                layoutObserver.disconnect();
                activePanel = null;
                window.Alpine.nextTick(() => {
                    if (next !== route) return;
                    syncSubject();
                    activePanel = onWelcome ? document.getElementById('landing-page') : app.viewMode === 'tools' && app.currentTab !== 'dashboard'
                        ? shell.querySelector('[x-show="currentTab === \'' + CSS.escape(app.currentTab) + '\'"]')
                        : shell.querySelector('#app-content > [x-show="viewMode === \'' + CSS.escape(app.viewMode) + '\'"]');
                    if (activePanel) layoutObserver.observe(activePanel, {subtree:true, childList:true, attributes:true, attributeFilter:['hidden','style','open','class']});
                    schedulePosition();
                });
            }
            refresh();
        }
        syncWorkspace = workspace;
        window.Alpine.effect(workspace);
        const join = () => {
            const hello = () => window.dispatchEvent(new Event('amr-welcome'));
            const appear = ready => {
                settledIn = true;
                if (!onWelcome) return;
                workspace();
                if (companion.hidden) return;
                if (ready && eligible() && animated()) enter(hello);
                else hello();
            };
            // Bring him on once his steps have arrived, so he never slides in still.
            if (onWelcome && animated()) Promise.all(['walk-left','halt-left'].map(pose => window.AmrArt?.warm?.(pose,{complete:true})))
                .then(ready => appear(ready.every(sheets => sheets?.every(Boolean))));
            else appear();
        };
        const wait = () => window.requestIdleCallback ? requestIdleCallback(join, {timeout:2500}) : setTimeout(join, 1200);
        if (document.readyState === 'complete') wait();
        else window.addEventListener('load', wait, {once:true});
    }
    if (shell._x_dataStack) bindApp(); else document.addEventListener('alpine:initialized', bindApp, { once:true });
    new MutationObserver(records => {
        if (records.some(r => r.target.matches('dialog'))) refresh();
    }).observe(document.body, { subtree:true, attributes:true, attributeFilter:['open'] });
    new MutationObserver(refresh).observe(document.body, { attributes:true, attributeFilter:['class'] });
    if (optionsButton) new MutationObserver(refresh).observe(optionsButton,{attributes:true,attributeFilter:['aria-expanded']});
    document.addEventListener('visibilitychange', refresh);
    function resize() {
        statusLayout();
        if (drag) drag.bounds = frameBounds(inCorner());
        else {
            stopGlide(true);
            const view=window.visualViewport;
            if (companion.dataset.phone && view && !companion.hidden) {
                const r=figure.getBoundingClientRect();
                if (r.bottom>view.offsetTop+view.height || r.right>view.offsetLeft+view.width) {
                    position();
                    return;
                }
            }
            schedulePosition();
        }
    }
    window.addEventListener('resize', resize);
    // Recheck line wrapping if a downloaded font replaces the fallback after first paint.
    document.fonts?.addEventListener?.('loadingdone', schedulePosition);
    window.visualViewport?.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('scroll', schedulePosition);
    function settled() {
        clearTimeout(scrollTimer);
        scrollTimer = 0;
        schedulePosition();
    }
    const readingOffsets = new WeakMap();
    let nextGlance = 0;
    function readingGlance(target) {
        if (!target || !animated() || !visible() || important() || local ||
            document.activeElement?.matches(editor)) return;
        const y = target === document ? window.scrollY : target.scrollTop;
        if (!Number.isFinite(y)) return;
        const delta = y - (readingOffsets.get(target) || 0);
        if (Math.abs(delta) < 28) return;
        readingOffsets.set(target, y);
        const now = performance.now();
        if (now < nextGlance) return;
        nextGlance = now + 1900;
        window.dispatchEvent(new CustomEvent('amr-reading-glance', {detail:{direction:Math.sign(delta)}}));
    }
    document.addEventListener('scroll', event => {
        if (drag || glide || companion.hidden) return;
        readUntil = performance.now() + 450;
        if (localSource !== 'invitation') stopIncidental();
        readingGlance(event.target);
        // Let touch input reach a newly exposed control immediately. Only check
        // for control overlap once the scroll settles, including inertial scrolling.
        if (reserved) return;
        companion.dataset.scrolling = 'true';
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(settled, 150);
    }, {capture:true, passive:true});
    document.addEventListener('click', e => { if (!companion.contains(e.target)) schedulePosition(); });
    refresh();
})();
