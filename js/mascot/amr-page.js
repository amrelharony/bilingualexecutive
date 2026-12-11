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
    const sides = ['left', 'right'];
    let preferredSide = storage?.get('amr-page-side') === 'left' ? 'left' : 'right';
    let preferredEdge = storage?.get('amr-page-edge') === 'top' ? 'top' : 'bottom';
    let enabled = storage?.get('amr-page-visible') !== 'false';
    let inWorkspace = false;
    let onBook = false;
    let stageInView = false;
    let route = '';
    let ambient = 'idle';
    let local = '';
    let poseTimer, noteTimer, layoutFrame, layoutTimer, drag, activePanel;
    const layoutObserver = new MutationObserver(() => {
        if (layoutTimer || companion.hidden || !actions.hidden) return;
        layoutTimer = setTimeout(() => { layoutTimer = 0; schedulePosition(); }, 65);
    });
    let ignoreClick = false;

    function paint() {
        if (!companion.hidden) window.AmrArt?.paint(sprite, local || ambient);
    }
    function gesturePose(pose, milliseconds = 0) {
        clearTimeout(poseTimer);
        local = pose;
        paint();
        if (milliseconds) poseTimer = setTimeout(() => { local = ''; paint(); }, milliseconds);
    }
    function menu(open) {
        actions.hidden = !open;
        figure.setAttribute('aria-expanded', String(open));
        if (open) note.hidden = true;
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
        if (companion.hidden || drag) return;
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
            for (const side of [preferredSide, ...sides.filter(value => value !== preferredSide)]) {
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
        if (layoutFrame || !actions.hidden || companion.hidden || drag) return;
        layoutFrame = requestAnimationFrame(() => { layoutFrame = 0; position(); });
    }
    function refresh() {
        companion.hidden = !enabled || !inWorkspace || document.hidden || (onBook && stageInView)
            || document.body.classList.contains('zen-mode') || !!document.querySelector('dialog[open]');
        settingsToggle.setAttribute('aria-pressed', String(enabled));
        settingsToggle.querySelector('.sidebar-label').textContent = enabled ? 'Amr on page' : 'Show Amr on page';
        if (companion.hidden) {
            if (drag) cancelDrag();
            menu(false); note.hidden = true; gesturePose('');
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
    function saveDock(side, edge) {
        preferredSide = side; preferredEdge = edge;
        storage?.set('amr-page-side', side); storage?.set('amr-page-edge', edge);
        position(false);
    }
    function cancelDrag() {
        const id = drag.id;
        ignoreClick = true; drag = null; delete companion.dataset.dragging;
        if (figure.hasPointerCapture(id)) figure.releasePointerCapture(id);
        gesturePose(''); position();
    }
    figure.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !e.isPrimary || drag) return;
        ignoreClick = false;
        const box = figure.getBoundingClientRect();
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: box.left, top: box.top, bounds: frameBounds(), moved: false };
        figure.setPointerCapture(e.pointerId);
    });
    figure.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx,dy) < 7) return;
        if (!drag.moved) {
            drag.moved = true; companion.dataset.dragging = 'true'; menu(false); note.hidden = true; gesturePose('lifted');
        }
        const b = drag.bounds;
        const x = Math.max(b.xMin, Math.min(b.xMax, drag.left + dx));
        const y = Math.max(b.yMin, Math.min(b.yMax, drag.top + dy));
        place(x, y, x < (b.xMin+b.xMax)/2 ? 'left' : 'right', y < (b.yMin+b.yMax)/2 ? 'top' : 'bottom');
    });
    figure.addEventListener('pointerup', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const moved = drag.moved;
        drag = null; delete companion.dataset.dragging;
        if (figure.hasPointerCapture(e.pointerId)) figure.releasePointerCapture(e.pointerId);
        if (moved) { ignoreClick = true; saveDock(companion.dataset.side, companion.dataset.edge); gesturePose('land', 360); }
    });
    for (const name of ['pointercancel','lostpointercapture']) figure.addEventListener(name, e => {
        if (drag?.id === e.pointerId) cancelDrag();
    });
    figure.addEventListener('click', e => {
        if (ignoreClick && e.detail !== 0) { ignoreClick = false; return; }
        const opening = actions.hidden;
        menu(opening);
        if (opening) gesturePose('wave', 850);
    });
    figure.addEventListener('keydown', e => {
        const side = { ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
        const edge = { ArrowUp: 'top', ArrowDown: 'bottom' }[e.key];
        if (!side && !edge || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault(); menu(false);
        saveDock(side || companion.dataset.side, edge || companion.dataset.edge);
        gesturePose(side === 'left' ? 'walk-left' : side === 'right' ? 'walk-right' : 'greet', 420);
    });
    document.addEventListener('pointerdown', e => { if (!actions.hidden && !companion.contains(e.target)) menu(false); }, true);
    document.addEventListener('focusin', e => { if (!companion.contains(e.target)) { menu(false); schedulePosition(); } });
    companion.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !actions.hidden) { menu(false); figure.focus({ preventScroll: true }); }
    });
    function updatePose({ pose, caption: message }) {
        ambient = pose;
        caption.textContent = message;
        paint();
        clearTimeout(noteTimer); note.hidden = true;
        if (companion.hidden || !actions.hidden || drag || !['tool-input','tool-result'].includes(pose)) return;
        note.textContent = pose === 'tool-input' ? 'Taking notes…' : 'Your results are ready.';
        note.hidden = false;
        const focus = document.activeElement;
        if (focus?.matches('input, textarea, select') && overlap(note.getBoundingClientRect(), focus.getBoundingClientRect())) note.hidden = true;
        noteTimer = setTimeout(() => { note.hidden = true; }, 1800);
    }
    window.addEventListener('amr-pose-change', e => updatePose(e.detail));
    const initial = document.querySelector('.mascot-float')?.dataset;
    if (initial?.amrPose) updatePose({pose: initial.amrPose, caption: initial.amrCaption});
    function bindApp() {
        const app = window.Alpine.$data(shell);
        window.Alpine.effect(() => {
            inWorkspace = !app.showLanding && !app.viewer?.active && !app.imageViewer?.active && !app.vipTerminal?.active;
            onBook = app.viewMode === 'ebook';
            const next = [app.viewMode, app.currentTab, app.currentGroup, app.activeChapterId].join('/');
            if (next !== route) {
                route = next; menu(false); note.hidden = true; gesturePose('');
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
    window.addEventListener('resize', schedulePosition);
    window.visualViewport?.addEventListener('resize', schedulePosition);
    window.visualViewport?.addEventListener('scroll', schedulePosition);
    document.addEventListener('scrollend', schedulePosition, true);
    document.addEventListener('click', e => { if (!companion.contains(e.target)) schedulePosition(); });
    refresh();
})();
