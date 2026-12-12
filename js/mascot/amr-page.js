/* Tap Amr to chat; a drag or a deliberate hold is a separate gesture. */
(() => {
    'use strict';
    const companion = document.getElementById('amr-page-companion');
    const figure = companion.querySelector('.amr-page-figure');
    const sprite = companion.querySelector('.amr-page-sprite');
    const note = companion.querySelector('.amr-page-note');
    const settingsToggle = document.querySelector('[data-amr-page-toggle]');
    const shell = document.querySelector('.app-shell');
    const storage = window.safeStorage;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const sides = ['left', 'right'];
    const preferredSide = storage?.get('amr-page-side') === 'left' ? 'left' : 'right';
    const preferredEdge = storage?.get('amr-page-edge') === 'top' ? 'top' : 'bottom';
    const validFraction = n => Number.isFinite(n) && n >= 0 && n <= 1;
    const saved = storage?.getJSON('amr-page-position');
    let userPosition = saved && validFraction(saved.x) && validFraction(saved.y) ? saved : null;
    let enabled = storage?.get('amr-page-visible') !== 'false';
    let inWorkspace = false;
    let route = '';
    let ambient = 'idle';
    let gaze = '';
    let toolActivity;
    let local = '';
    let localSource = '';
    let poseTimer, noteTimer, layoutFrame, layoutTimer, drag, activePanel, holdTimer;
    const layoutObserver = new MutationObserver(() => {
        if (layoutTimer || companion.hidden) return;
        layoutTimer = setTimeout(() => { layoutTimer = 0; schedulePosition(); }, 65);
    });
    let ignoreClick = false;

    function paint() {
        if (companion.hidden) return;
        const pose = local || gaze || ambient;
        sprite.toggleAttribute('data-resting', !local && !gaze && !['tool-input','tool-result','thinking','cheer','wave'].includes(ambient));
        window.AmrArt?.paint(sprite, pose, undefined, local || gaze ? undefined : toolActivity, !local && !gaze);
    }
    function gesturePose(pose, milliseconds = 0, source = 'direct') {
        clearTimeout(poseTimer);
        local = pose;
        localSource = source;
        paint();
        if (milliseconds) poseTimer = setTimeout(() => { local = ''; paint(); }, milliseconds);
    }
    function frameBounds() {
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
        const ceiling = Math.max(top, toolbar?.height ? toolbar.bottom + 5 : top, navAtTop ? nav.bottom + 5 : top);
        const floor = Math.min(bottom, nav?.height && !navAtTop ? nav.top - 5 : bottom);
        const yMin = Math.max(top, Math.min(ceiling, floor - figure.offsetHeight));
        return {
            xMin: left, xMax: Math.max(left, right - figure.offsetWidth),
            yMin, yMax: Math.max(yMin, floor - figure.offsetHeight)
        };
    }
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    function place(x, y, b) {
        companion.style.left = Math.round(x) + 'px';
        companion.style.top = Math.round(y) + 'px';
        companion.dataset.side = x < (b.xMin + b.xMax) / 2 ? 'left' : 'right';
        companion.dataset.edge = y < (b.yMin + b.yMax) / 2 ? 'top' : 'bottom';
        companion.style.setProperty('--amr-note-space', Math.max(0, x - b.xMin - 3, b.xMax - x - 3) + 'px');
    }
    function overlap(a, b) {
        return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    }
    function controlRects(bounds, width, height) {
        if (!activePanel) return [];
        const boxes = [];
        for (const control of activePanel.querySelectorAll('button,a[href],input,select,textarea,label,summary,[role="button"],[role="slider"],[role="radio"],canvas')) {
            const rect = control.getBoundingClientRect();
            if (!rect.width || !rect.height || rect.bottom < bounds.yMin || rect.top > bounds.yMax + height) continue;
            boxes.push(rect);
        }
        return boxes;
    }
    function printedLines(bounds, width, height) {
        if (!activePanel) return [];
        const nearEdge = r => r.width && r.height && r.bottom > bounds.yMin && r.top < bounds.yMax + height
            && (r.left < bounds.xMin + width || r.right > bounds.xMax);
        const text = document.createTreeWalker(activePanel, NodeFilter.SHOW_TEXT);
        const range = document.createRange(), lines = [];
        for (let node = text.nextNode(); node; node = text.nextNode()) {
            if (!node.textContent.trim() || !nearEdge(node.parentElement.getBoundingClientRect())) continue;
            range.selectNodeContents(node);
            for (const rect of range.getClientRects()) if (nearEdge(rect)) lines.push(rect);
        }
        return lines;
    }
    function position() {
        if (companion.hidden || drag) return;
        delete companion.dataset.compact;
        delete shell.dataset.amrDock;
        locate(false);
        if (!note.hidden && hidesContent()) note.hidden = true;
    }
    function locate(compact) {
        const b = frameBounds(), w = figure.offsetWidth, h = figure.offsetHeight;
        const controls = controlRects(b, w, h);
        const focus = document.activeElement;
        const focusBox = focus && focus.matches('input, textarea, select, [contenteditable="true"]') ? focus.getBoundingClientRect() : null;
        if (userPosition) {
            const x = b.xMin + userPosition.x * (b.xMax - b.xMin);
            const y = b.yMin + userPosition.y * (b.yMax - b.yMin);
            // Keep the chosen point. Fall back to automatic placement temporarily
            // if the virtual keyboard or a scrolled field would put Amr over the editor.
            if (!controls.some(rect => overlap({left:x, top:y, right:x+w, bottom:y+h}, rect))) {
                place(x,y,b);
                return;
            }
        }
        const lines = printedLines(b, w, h);
        let best;
        // A tool can replace its form with results in place. Try other heights along
        // either edge before covering Calculate, Edit inputs or Reset.
        const steps = Math.max(1, Math.ceil((b.yMax - b.yMin) / 12));
        for (let step = 0; step <= steps; step++) {
            const offset = step / steps;
            const fraction = preferredEdge === 'top' ? offset : 1 - offset;
            for (const side of sides) {
                const x = side === 'left' ? b.xMin : b.xMax, y = b.yMin + fraction * (b.yMax-b.yMin);
                let cost = (preferredSide === side ? 0 : 1) + offset * 3;
                const bounds = { left:x-2, right:x+w+2, top:y-2, bottom:y+h+2 };
                if (focusBox && overlap(bounds, focusBox)) cost += 70;
                if (controls.some(rect => overlap(bounds, rect))) continue;
                if (best && cost >= best.cost) continue;
                for (const line of lines) if (overlap(bounds, line)) cost += 4;
                if (best && cost >= best.cost) continue;
                for (const height of [.3,.78]) {
                    const content = document.elementsFromPoint(x+w/2, y+h*height).find(el => !companion.contains(el));
                    if (content?.closest('button,a,input,select,textarea,label,summary,[role="button"]')) cost += 4;
                }
                if (cost === 0) { place(x,y,b); return; }
                if (!best || cost < best.cost) best = { x, y, cost };
            }
        }
        if (best && best.cost < 4) {
            place(best.x, best.y, b);
        } else if (!compact) {
            companion.dataset.compact = 'true';
            locate(true);
        } else {
            // When every edge is crowded, reserve a real slot for the same draggable figure.
            shell.dataset.amrDock = 'true';
            companion.dataset.compact = 'dock';
            const anchor = shell.querySelector(shell.dataset.toolOpen === 'true' ? '.tool-save' : '.finder-open');
            const target = anchor?.getBoundingClientRect();
            place(target?.width ? target.left - 48 : b.xMax, target?.width ? target.top : b.yMin, b);
        }
    }
    function schedulePosition() {
        if (layoutFrame || companion.hidden || drag) return;
        layoutFrame = requestAnimationFrame(() => {
            layoutFrame = 0;
            position();
        });
    }
    function refresh() {
        companion.hidden = !enabled || !inWorkspace || document.hidden
            || document.body.classList.contains('zen-mode') || !!document.querySelector('dialog[open]');
        settingsToggle.setAttribute('aria-pressed', String(enabled));
        settingsToggle.querySelector('.sidebar-label').textContent = enabled ? 'Amr on page' : 'Show Amr on page';
        if (companion.hidden) {
            delete shell.dataset.amrDock;
            if (drag) cancelDrag();
            gaze = '';
            note.hidden = true; gesturePose('');
            window.AmrArt?.cancel(sprite);
        } else { paint(); schedulePosition(); }
    }
    function visibility(value) {
        enabled = value; storage?.set('amr-page-visible', String(value)); refresh();
    }
    settingsToggle.addEventListener('click', () => visibility(!enabled));
    function savePosition(x, y) {
        const b = frameBounds();
        x = clamp(x,b.xMin,b.xMax);
        y = clamp(y,b.yMin,b.yMax);
        userPosition = {
            x: b.xMax > b.xMin ? (x-b.xMin)/(b.xMax-b.xMin) : userPosition?.x ?? .5,
            y: b.yMax > b.yMin ? (y-b.yMin)/(b.yMax-b.yMin) : userPosition?.y ?? .5
        };
        storage?.setJSON('amr-page-position',userPosition);
        place(x,y,b);
        schedulePosition();
    }
    function cancelDrag() {
        const id = drag.id;
        clearTimeout(holdTimer);
        companion.style.removeProperty('--amr-pull');
        ignoreClick = true; drag = null; delete companion.dataset.dragging;
        if (figure.hasPointerCapture(id)) figure.releasePointerCapture(id);
        gesturePose(''); position();
    }
    figure.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !e.isPrimary || drag) return;
        ignoreClick = false;
        window.AmrArt?.warm?.('high-five');
        clearTimeout(poseTimer);
        const box = companion.getBoundingClientRect();
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: box.left, top: box.top, bounds: frameBounds(),
            lastX: e.clientX, lastY: e.clientY, lastAt: e.timeStamp, speed: 0, moved: false, held: false };
        holdTimer = setTimeout(() => {
            if (drag && !drag.moved) { drag.held = true; gesturePose('high-five-ready'); }
        }, 500);
        figure.setPointerCapture(e.pointerId);
    });
    figure.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx,dy) < 7) return;
        if (!drag.moved) {
            clearTimeout(holdTimer);
            drag.moved = true; drag.startMove = e.timeStamp;
            companion.dataset.dragging = 'true'; note.hidden = true; gesturePose('lifted');
        }
        const stepX = e.clientX - drag.lastX, stepY = e.clientY - drag.lastY;
        const elapsed = Math.max(12, e.timeStamp - drag.lastAt);
        if (Math.hypot(stepX, stepY) >= 3) {
            const currentSpeed = Math.hypot(stepX, stepY) / elapsed;
            drag.speed = elapsed > 80 || !drag.speed ? currentSpeed : .35 * drag.speed + .65 * currentSpeed;
            const direction = stepX < 0 ? 'left' : 'right';
            drag.direction = direction;
            const fast = drag.speed > 1.1;
            const horizontal = Math.abs(stepX) > Math.abs(stepY) * .55;
            const physical = horizontal && (fast || e.timeStamp - drag.startMove > 90)
                ? (fast ? 'swing-' : 'drag-') + direction : 'lifted';
            if (physical !== local) gesturePose(physical);
            companion.style.setProperty('--amr-pull', Math.max(-4, Math.min(4, -stepX * 2 / elapsed)).toFixed(2) + 'deg');
            drag.lastX = e.clientX; drag.lastY = e.clientY; drag.lastAt = e.timeStamp;
        }
        const b = drag.bounds;
        place(clamp(drag.left + dx,b.xMin,b.xMax),clamp(drag.top + dy,b.yMin,b.yMax),b);
    });
    figure.addEventListener('pointerup', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const { moved, held, direction, left, top, x, y } = drag;
        const speed = e.timeStamp - drag.lastAt < 95 ? drag.speed : 0;
        clearTimeout(holdTimer);
        drag = null; delete companion.dataset.dragging;
        companion.style.removeProperty('--amr-pull');
        if (figure.hasPointerCapture(e.pointerId)) figure.releasePointerCapture(e.pointerId);
        if (moved) {
            ignoreClick = true;
            const fast = speed > 1.1;
            companion.dataset.touchdown = fast ? 'brisk' : 'soft';
            savePosition(left + e.clientX - x, top + e.clientY - y);
            if (reduced.matches) gesturePose('land', 740);
            else {
                gesturePose(fast ? 'fly-' + (direction || companion.dataset.side) : 'fall');
                poseTimer = setTimeout(() => gesturePose('land', fast ? 920 : 740), 210);
            }
        } else if (held) {
            ignoreClick = true;
            gesturePose('high-five', 900);
        }
    });
    for (const name of ['pointercancel','lostpointercapture']) figure.addEventListener(name, e => {
        if (drag?.id === e.pointerId) cancelDrag();
    });
    figure.addEventListener('click', e => {
        if (ignoreClick && e.detail !== 0) { ignoreClick = false; return; }
        window.openAmr?.(figure);
    });
    figure.addEventListener('keydown', e => {
        const delta = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]}[e.key];
        if (!delta || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        const step = e.shiftKey ? 40 : 16, box = companion.getBoundingClientRect();
        savePosition(box.left + delta[0]*step, box.top + delta[1]*step);
        gesturePose(delta[0] < 0 ? 'walk-left' : delta[0] > 0 ? 'walk-right' : 'land', 730);
    });
    figure.addEventListener('amr-life', e => {
        if (companion.hidden || drag || reduced.matches || ['tool-input','tool-result','thinking','cheer'].includes(ambient)) return;
        if (local && (localSource === 'direct' || localSource === 'invitation' || localSource === 'sensor' && e.detail.source !== 'sensor')) return;
        e.detail.played = true;
        if (e.detail.source === 'gaze') {
            if (local && (localSource === 'ambience' || localSource === 'rest')) {
                clearTimeout(poseTimer); local = ''; note.hidden = true;
            }
            gaze = e.detail.pose;
            paint();
            return;
        }
        gesturePose(e.detail.pose, e.detail.duration, e.detail.source);
        if (e.detail.caption) showNote(e.detail.caption, e.detail.duration);
    });
    figure.addEventListener('amr-sensor-stop', () => { if (localSource === 'sensor') gesturePose(''); });
    figure.addEventListener('amr-attention-stop', () => { if (localSource === 'attention') gesturePose(''); });
    figure.addEventListener('amr-gaze-stop', () => { if (gaze) { gaze = ''; paint(); } });
    document.addEventListener('focusin', e => { if (!companion.contains(e.target)) schedulePosition(); });
    document.addEventListener('focusout', e => {
        if (userPosition && e.target.matches?.('input, textarea, select, [contenteditable="true"]')) schedulePosition();
    });
    function hidesContent() {
        if (!activePanel) return false;
        if (companion.dataset.compact === 'dock') return true;
        const rect = note.getBoundingClientRect(), b = frameBounds();
        const box = {left:rect.left-6, right:rect.right+6, top:rect.top-6, bottom:rect.bottom+6, height:rect.height+12};
        return controlRects(b, innerWidth, box.height).some(rect => overlap(rect, box)) ||
            printedLines(b, innerWidth, box.height).some(rect => overlap(rect, box));
    }
    function showNote(message, duration) {
        clearTimeout(noteTimer);
        note.textContent = message;
        note.hidden = false;
        const focus = document.activeElement;
        if (focus?.matches('input, textarea, select') || hidesContent()) note.hidden = true;
        noteTimer = setTimeout(() => { note.hidden = true; }, duration);
    }
    figure.addEventListener('amr-chat-unavailable', () => showNote('Chat couldn’t load. Tap Amr to retry.', 4800));
    window.addEventListener('amr-scene-preview', e => {
        const scene = window.AmrPose?.scenes.find(item => item.kind === e.detail?.kind);
        if (!scene || !window.AmrArt?.has(scene.pose) || !enabled) return;
        requestAnimationFrame(() => {
            refresh();
            if (companion.hidden) return;
            gaze = '';
            gesturePose(scene.pose, 6500, 'invitation');
            window.AmrArt.replay(sprite);
            showNote(scene.caption, 6500);
        });
    });
    function updatePose({ pose, caption: message, activity }) {
        if (!drag && ['tool-input','tool-result','thinking','cheer','wave','reading'].includes(pose)) {
            gaze = ''; local = ''; clearTimeout(poseTimer);
        }
        ambient = pose;
        toolActivity = activity;
        paint();
        if (local && localSource === 'invitation') return;
        clearTimeout(noteTimer); note.hidden = true;
        if (companion.hidden || drag || !['tool-input','tool-result'].includes(pose) || activity?.preview) return;
        showNote(message, pose === 'tool-result' ? 4800 : 1800);
    }
    window.addEventListener('amr-pose-change', e => updatePose(e.detail));
    if (window.AmrPose?.current) updatePose(window.AmrPose.current);
    function bindApp() {
        const app = window.Alpine.$data(shell);
        window.Alpine.effect(() => {
            inWorkspace = !app.showLanding && !app.viewer?.active && !app.imageViewer?.active && !app.vipTerminal?.active;
            const next = [app.viewMode, app.currentTab, app.currentGroup, app.activeChapterId].join('/');
            if (next !== route) {
                if (drag) cancelDrag();
                route = next; note.hidden = true; gaze = ''; gesturePose('');
                layoutObserver.disconnect();
                activePanel = null;
                window.Alpine.nextTick(() => {
                    if (next !== route) return;
                    activePanel = app.viewMode === 'tools' && app.currentTab !== 'dashboard'
                        ? shell.querySelector('[x-show="currentTab === \'' + CSS.escape(app.currentTab) + '\'"]')
                        : shell.querySelector('#app-content > [x-show="viewMode === \'' + CSS.escape(app.viewMode) + '\'"]');
                    if (activePanel) layoutObserver.observe(activePanel, {subtree:true, childList:true, attributes:true, attributeFilter:['hidden','style','open','class']});
                    schedulePosition();
                });
            }
            refresh();
        });
    }
    if (shell._x_dataStack) bindApp(); else document.addEventListener('alpine:initialized', bindApp, { once:true });
    new MutationObserver(records => {
        if (records.some(r => r.target.matches('dialog'))) refresh();
    }).observe(document.body, { subtree:true, attributes:true, attributeFilter:['open'] });
    new MutationObserver(refresh).observe(document.body, { attributes:true, attributeFilter:['class'] });
    document.addEventListener('visibilitychange', refresh);
    function resize() { if (drag) drag.bounds = frameBounds(); else schedulePosition(); }
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('scroll', schedulePosition);
    document.addEventListener('scrollend', schedulePosition, true);
    let scrollTimer;
    document.addEventListener('scroll', () => {
        if (!drag && !companion.hidden) {
            note.hidden = true;
            clearTimeout(scrollTimer);
            scrollTimer = setTimeout(schedulePosition, 80);
        }
    }, {capture:true, passive:true});
    document.addEventListener('click', e => { if (!companion.contains(e.target)) schedulePosition(); });
    refresh();
})();
