/* Amr stays with the workspace. Opening his conversation is a separate action. */
(() => {
    'use strict';
    const companion = document.getElementById('amr-page-companion');
    const figure = companion.querySelector('.amr-page-figure');
    const sprite = companion.querySelector('.amr-page-sprite');
    const actions = document.getElementById('amr-quick-actions');
    const note = companion.querySelector('.amr-page-note');
    const caption = actions.querySelector('.amr-page-caption');
    const settingsToggle = document.querySelector('[data-amr-page-toggle]');
    const shell = document.querySelector('.app-shell');
    const storage = window.safeStorage;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const sides = ['left', 'right'];
    let preferredSide = storage?.get('amr-page-side') === 'left' ? 'left' : 'right';
    let preferredEdge = storage?.get('amr-page-edge') === 'top' ? 'top' : 'bottom';
    let enabled = storage?.get('amr-page-visible') !== 'false';
    let inWorkspace = false;
    let onBook = false;
    let stageInView = false;
    let route = '';
    let userDock = false;
    let ambient = 'idle';
    let toolActivity;
    let local = '';
    let localSource = '';
    let poseTimer, noteTimer, layoutFrame, layoutTimer, drag, activePanel, holdTimer, docking;
    let lastTap = 0;
    let taps = 0;
    let tapPose = 'pat';
    const layoutObserver = new MutationObserver(() => {
        if (layoutTimer || companion.hidden || !actions.hidden) return;
        layoutTimer = setTimeout(() => { layoutTimer = 0; schedulePosition(); }, 65);
    });
    let ignoreClick = false;

    function paint() {
        if (companion.hidden) return;
        const pose = local || ambient;
        sprite.toggleAttribute('data-resting', !local && !['tool-input','tool-result','thinking','cheer','wave'].includes(ambient));
        window.AmrArt?.paint(sprite, pose, undefined, local ? undefined : toolActivity);
    }
    function gesturePose(pose, milliseconds = 0, source = 'direct') {
        clearTimeout(poseTimer);
        local = pose;
        localSource = source;
        paint();
        if (milliseconds) poseTimer = setTimeout(() => { local = ''; paint(); }, milliseconds);
    }
    function menu(open) {
        actions.hidden = !open;
        figure.setAttribute('aria-expanded', String(open));
        if (open) {
            note.hidden = true;
            const outcome = window.AmrToolActivity?.lastOutcome();
            if (outcome) caption.textContent = outcome.caption;
        }
    }
    function frameBounds() {
        const view = window.visualViewport;
        const left = (view?.offsetLeft || 0) + 8;
        const top = (view?.offsetTop || 0) + 8;
        const bottom = top + (view?.height || innerHeight) - 16;
        const nav = document.querySelector('.section-nav')?.getBoundingClientRect();
        const toolbar = document.querySelector(shell.dataset.toolOpen === 'true' ? '.tool-return-bar' : '.companion-bar')?.getBoundingClientRect();
        const yMin = Math.max(top, toolbar?.height ? toolbar.bottom + 5 : top);
        return {
            xMin: left, xMax: Math.max(left, left + (view?.width || innerWidth) - 16 - figure.offsetWidth),
            yMin, yMax: Math.max(yMin, Math.min(bottom, nav?.height ? nav.top - 5 : bottom) - figure.offsetHeight)
        };
    }
    function place(x, y, side, edge) {
        companion.style.left = Math.round(x) + 'px';
        companion.style.top = Math.round(y) + 'px';
        companion.dataset.side = side;
        companion.dataset.edge = edge;
    }
    function overlap(a, b) {
        return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    }
    function controlRects(bounds, width, height) {
        if (!activePanel) return [];
        const boxes = [];
        for (const control of activePanel.querySelectorAll('button,a[href],input,select,textarea,label,summary,[role="button"],[role="slider"]')) {
            const rect = control.getBoundingClientRect();
            if (!rect.width || !rect.height || rect.bottom < bounds.yMin || rect.top > bounds.yMax + height) continue;
            if (rect.left < bounds.xMin + width || rect.right > bounds.xMax) boxes.push(rect);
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
    function position(checkControls = true) {
        if (companion.hidden || drag || !actions.hidden) return;
        const b = frameBounds(), w = figure.offsetWidth, h = figure.offsetHeight;
        const focus = document.activeElement;
        const focusBox = focus && focus.matches('input, textarea, select, [contenteditable="true"]') ? focus.getBoundingClientRect() : null;
        const controls = checkControls ? controlRects(b, w, h) : [];
        const lines = checkControls ? printedLines(b, w, h) : [];
        let best;
        // A tool can replace its form with results in place. Try other heights along
        // either edge before covering Calculate, Edit inputs or Reset.
        const steps = checkControls ? Math.max(1, Math.ceil((b.yMax - b.yMin) / 24)) : 0;
        for (let step = 0; step <= steps; step++) {
            const offset = steps ? step / steps : 0;
            const fraction = preferredEdge === 'top' ? offset : 1 - offset;
            const edge = fraction < .5 ? 'top' : 'bottom';
            for (const side of userDock ? [preferredSide] : [preferredSide, ...sides.filter(value => value !== preferredSide)]) {
                const x = side === 'left' ? b.xMin : b.xMax, y = b.yMin + fraction * (b.yMax-b.yMin);
                let cost = (preferredSide === side ? 0 : 1) + offset * 3;
                if (checkControls) {
                    const bounds = { left:x-2, right:x+w+2, top:y-2, bottom:y+h+2 };
                    if (focusBox && overlap(bounds, focusBox)) cost += 70;
                    if (controls.some(rect => overlap(bounds, rect))) cost += 50;
                    if (best && cost >= best.cost) continue;
                    for (const line of lines) if (overlap(bounds, line)) cost += 4;
                    if (best && cost >= best.cost) continue;
                    for (const fraction of [.3,.78]) {
                        const content = document.elementsFromPoint(x+w/2, y+h*fraction).find(el => !companion.contains(el));
                        if (content?.closest('button,a,input,select,textarea,label,summary,[role="button"]')) cost += 4;
                    }
                }
                if (cost === 0) { place(x,y,side,edge); return; }
                if (!best || cost < best.cost) best = { x, y, side, edge, cost };
            }
        }
        place(best.x, best.y, best.side, best.edge);
    }
    function schedulePosition() {
        if (layoutFrame || !actions.hidden || companion.hidden || drag || docking) return;
        layoutFrame = requestAnimationFrame(() => {
            layoutFrame = 0;
            if (!docking) position();
        });
    }
    function refresh() {
        companion.hidden = !enabled || !inWorkspace || document.hidden || (onBook && stageInView)
            || document.body.classList.contains('zen-mode') || !!document.querySelector('dialog[open]');
        settingsToggle.setAttribute('aria-pressed', String(enabled));
        settingsToggle.querySelector('.sidebar-label').textContent = enabled ? 'Amr on page' : 'Show Amr on page';
        if (companion.hidden) {
            if (drag) cancelDrag();
            menu(false); note.hidden = true; gesturePose('');
            docking?.cancel(); docking = null;
            window.AmrArt?.cancel(sprite);
        } else { paint(); schedulePosition(); }
    }
    function visibility(value) {
        enabled = value; storage?.set('amr-page-visible', String(value)); refresh();
    }
    settingsToggle.addEventListener('click', () => visibility(!enabled));
    actions.querySelector('[data-amr-hide]').addEventListener('click', () => {
        visibility(false);
        document.querySelector('.app-options-toggle')?.focus({ preventScroll: true });
    });
    actions.querySelector('[data-amr-ask]').addEventListener('click', () => {
        menu(false);
        window.openAmr?.(figure);
    });
    function saveDock(side, edge, speed = 0) {
        const from = figure.getBoundingClientRect();
        docking?.cancel();
        docking = null;
        userDock = true;
        preferredSide = side; preferredEdge = edge;
        storage?.set('amr-page-side', side); storage?.set('amr-page-edge', edge);
        position();
        const to = figure.getBoundingClientRect();
        const dx = from.left - to.left, dy = from.top - to.top;
        const distance = Math.hypot(dx, dy);
        let ms = 0;
        if (!reduced.matches && distance > 3) {
            const brisk = speed > 1.1;
            ms = Math.min(460, Math.max(185, distance / (brisk ? 1.9 : 1.35)));
            const lift = brisk ? Math.min(19, distance * .09) : 0;
            const middleY = Math.max(frameBounds().yMin, (from.top + to.top) / 2 - lift);
            docking = companion.animate([
                { transform: 'translate(' + dx + 'px,' + dy + 'px)' },
                { transform: 'translate(' + dx / 2 + 'px,' + (middleY - to.top) + 'px)' },
                { transform: 'translate(0,0)' }
            ], { duration: ms,
                easing: 'cubic-bezier(.2,.66,.24,1)' });
            docking.onfinish = () => { docking = null; schedulePosition(); };
        }
        schedulePosition();
        return ms;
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
        const box = figure.getBoundingClientRect();
        if (docking) { docking.cancel(); docking = null; place(box.left, box.top, companion.dataset.side, companion.dataset.edge); }
        tapPose = e.clientY - box.top < box.height * .34 ? 'pat' : 'poke';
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
            companion.dataset.dragging = 'true'; menu(false); note.hidden = true; gesturePose('lifted');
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
        const x = Math.max(b.xMin, Math.min(b.xMax, drag.left + dx));
        const y = Math.max(b.yMin, Math.min(b.yMax, drag.top + dy));
        place(x, y, x < (b.xMin+b.xMax)/2 ? 'left' : 'right', y < (b.yMin+b.yMax)/2 ? 'top' : 'bottom');
    });
    figure.addEventListener('pointerup', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const { moved, held, direction } = drag;
        const speed = e.timeStamp - drag.lastAt < 95 ? drag.speed : 0;
        clearTimeout(holdTimer);
        drag = null; delete companion.dataset.dragging;
        companion.style.removeProperty('--amr-pull');
        if (figure.hasPointerCapture(e.pointerId)) figure.releasePointerCapture(e.pointerId);
        if (moved) {
            ignoreClick = true;
            const fast = speed > 1.1;
            companion.dataset.touchdown = fast ? 'brisk' : 'soft';
            const ms = saveDock(companion.dataset.side, companion.dataset.edge, speed);
            if (reduced.matches) gesturePose('land', 740);
            else {
                gesturePose(fast ? 'fly-' + (direction || companion.dataset.side) : 'fall');
                poseTimer = setTimeout(() => gesturePose('land', fast ? 920 : 740), Math.max(210, ms));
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
        const repeat = e.detail !== 0 && performance.now() - lastTap < 800 && lastTap > 0;
        taps = repeat ? taps + 1 : 1;
        lastTap = e.detail ? performance.now() : 0;
        if (repeat) { menu(true); gesturePose(taps >= 3 ? 'delight' : tapPose, 1100); return; }
        const opening = actions.hidden;
        menu(opening);
        if (opening) gesturePose(e.detail ? tapPose : 'wave', 1080);
        else gesturePose('');
    });
    figure.addEventListener('keydown', e => {
        const side = { ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
        const edge = { ArrowUp: 'top', ArrowDown: 'bottom' }[e.key];
        if (!side && !edge || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault(); menu(false);
        saveDock(side || companion.dataset.side, edge || companion.dataset.edge);
        gesturePose(side === 'left' ? 'walk-left' : side === 'right' ? 'walk-right' : 'land', 730);
    });
    figure.addEventListener('amr-life', e => {
        if (companion.hidden || drag || !actions.hidden || reduced.matches || ['tool-input','tool-result','thinking','cheer'].includes(ambient)) return;
        if (local && (localSource === 'direct' || localSource === 'sensor' && e.detail.source !== 'sensor')) return;
        e.detail.played = true;
        gesturePose(e.detail.pose, e.detail.duration, e.detail.source);
    });
    figure.addEventListener('amr-sensor-stop', () => { if (localSource === 'sensor') gesturePose(''); });
    figure.addEventListener('amr-attention-stop', () => { if (localSource === 'attention') gesturePose(''); });
    document.addEventListener('pointerdown', e => { if (!actions.hidden && !companion.contains(e.target)) menu(false); }, true);
    document.addEventListener('focusin', e => { if (!companion.contains(e.target)) { menu(false); schedulePosition(); } });
    companion.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !actions.hidden) { menu(false); figure.focus({ preventScroll: true }); }
    });
    function updatePose({ pose, caption: message, activity }) {
        if (pose !== ambient && !drag && actions.hidden) gesturePose('');
        ambient = pose;
        toolActivity = activity;
        const previousResult = !actions.hidden && !activity && window.AmrToolActivity?.lastOutcome();
        caption.textContent = previousResult?.caption || message;
        paint();
        clearTimeout(noteTimer); note.hidden = true;
        if (companion.hidden || !actions.hidden || drag || !['tool-input','tool-result'].includes(pose)) return;
        note.textContent = message;
        note.hidden = false;
        const focus = document.activeElement;
        if (focus?.matches('input, textarea, select') && overlap(note.getBoundingClientRect(), focus.getBoundingClientRect())) note.hidden = true;
        noteTimer = setTimeout(() => { note.hidden = true; }, pose === 'tool-result' ? 4800 : 1800);
    }
    window.addEventListener('amr-pose-change', e => updatePose(e.detail));
    if (window.AmrPose?.current) updatePose(window.AmrPose.current);
    function bindApp() {
        const app = window.Alpine.$data(shell);
        window.Alpine.effect(() => {
            inWorkspace = !app.showLanding && !app.viewer?.active && !app.imageViewer?.active && !app.vipTerminal?.active;
            onBook = app.viewMode === 'ebook';
            const next = [app.viewMode, app.currentTab, app.currentGroup, app.activeChapterId].join('/');
            if (next !== route) {
                if (drag) cancelDrag();
                route = next; userDock = false; docking?.cancel(); docking = null; menu(false); note.hidden = true; gesturePose('');
                layoutObserver.disconnect();
                activePanel = null;
                window.Alpine.nextTick(() => {
                    if (next !== route || app.viewMode !== 'tools' || app.currentTab === 'dashboard') return;
                    activePanel = shell.querySelector('[x-show="currentTab === \'' + CSS.escape(app.currentTab) + '\'"]');
                    if (activePanel) layoutObserver.observe(activePanel, {subtree:true, childList:true, attributes:true, attributeFilter:['hidden','style','open','class']});
                    schedulePosition();
                });
            }
            refresh();
        });
    }
    if (shell._x_dataStack) bindApp(); else document.addEventListener('alpine:initialized', bindApp, { once:true });
    new IntersectionObserver(([entry]) => {
        stageInView = entry.intersectionRatio > .45; refresh();
    }, { threshold:[0,.45,1] }).observe(document.querySelector('#meet-amr .amr-character'));
    new MutationObserver(records => {
        if (records.some(r => r.target.matches('dialog'))) refresh();
    }).observe(document.body, { subtree:true, attributes:true, attributeFilter:['open'] });
    new MutationObserver(refresh).observe(document.body, { attributes:true, attributeFilter:['class'] });
    document.addEventListener('visibilitychange', refresh);
    function resize() { docking?.cancel(); docking = null; schedulePosition(); }
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('scroll', schedulePosition);
    document.addEventListener('scrollend', schedulePosition, true);
    document.addEventListener('click', e => { if (!companion.contains(e.target)) schedulePosition(); });
    refresh();
})();
