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
    let dismissTimer,undoPosition,announcement,noticeTrigger;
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
    function positionControls() {
        if (automatic) automatic.hidden=!userPosition;
    }
    positionControls();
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
    function pinNotice(previous,adjusted) {
        positionControls();
        if (status.dataset.notice==='chat' || status.dataset.notice==='tilt') return;
        if (status.dataset.notice!=='pin') undoPosition=previous;
        notice('pin',adjusted?'Amr moved nearby to keep the page clear.':'Amr stays where you put him.','Undo',()=>restorePosition(undoPosition));
        dismissTimer=setTimeout(()=>{
            if (!status.contains(document.activeElement)) closeStatus();
        },6500);
    }
    let enabled = storage?.get('amr-page-visible') !== 'false';
    let inWorkspace = false;
    let route = '';
    let ambient = 'idle';
    let gaze = '';
    let toolActivity;
    let local = '';
    let localSource = '';
    let poseTimer, noteTimer, layoutFrame, layoutTimer, drag, activePanel, holdTimer, glide;
    const isQuiet = () => reduced.matches || window.AmrLife?.mode === 'quiet';
    const editor = 'input,textarea,select,[contenteditable=true],[role=slider],[role=textbox]';
    const animated = () => !isQuiet() && window.AmrLife?.mode !== 'professional';
    const move = (pose,force) => window.AmrCharacter?.motion(pose,force) || pose;
    const important = () => ['tool-input', 'tool-result', 'thinking', 'cheer'].includes(ambient);
    const eligible = () => !companion.hidden && !document.hidden && !document.querySelector('dialog[open]');
    const busy = () => !!(drag || glide || important() || local && localSource !== 'life');
    window.AmrStage = Object.freeze({ eligible, busy, visit, indicate });
    let returnTimer, visitMotion;
    // A user-set position is authoritative. For automatic placement, approach
    // a card only if the full horizontal route is clear, including printed text.
    function visit(target, sit=false,progress=null) {
        if (userPosition || !animated() || busy() || !eligible() || companion.dataset.compact || !target?.isConnected) return false;
        const r=target.getBoundingClientRect(), b=frameBounds(), here=figure.getBoundingClientRect();
        if (!r.width || !r.height || here.width<1 || r.bottom<b.yMin || r.top>b.yMax+here.height) return false;
        const w=here.width, h=here.height;
        // Place the ladder over the current value on the actual control.
        const climb=Number.isFinite(progress);
        const fraction=climb && getComputedStyle(target).direction==='rtl'?1-progress:progress;
        const x=climb?clamp(r.left+fraction*r.width-w/2,b.xMin,b.xMax):
            here.left+w/2<r.left+r.width/2 ? (sit?r.left+5:r.left-w-10) : (sit?r.right-w-5:r.right+10);
        const y=climb?r.top-h*.975:sit ? r.top-h*.65 : clamp(r.top+(r.height-h)/2,b.yMin,b.yMax);
        if (x<b.xMin || x>b.xMax || y<b.yMin || y>b.yMax || Math.hypot(x-here.left,y-here.top)>430) return false;
        const path={left:Math.min(x,here.left)-2,right:Math.max(x+w,here.right)+2,top:Math.min(y,here.top)-2,bottom:Math.max(y+h,here.bottom)+2};
        if (controlRects(b,w,h).concat(printedLines(b,innerWidth,h)).some(o=>overlap(o,path))) return false;
        const distance=Math.hypot(x-here.left,y-here.top);
        const fast=window.AmrStudio && distance>172;
        const stride=(fast?'run-':'walk-')+(x<here.left?'left':'right');
        const duration=climb?1020:Math.round(clamp(distance*(fast?2.4:4.1),380,900));
        const played=window.AmrLife.offer(sit?'edge-seat':climb?'climb-progress':stride,
            {priority:2,duration:sit?2850:climb?2400:duration+10,caption:climb?Math.round(progress*100)+'% complete.':''});
        if (!played) return false;
        place(x,y,b);
        visitMotion=companion.animate?.([{translate:(here.left-x)+'px '+(here.top-y)+'px'},{translate:'0px 0px'}],{duration,easing:'ease-out'});
        clearTimeout(returnTimer);
        returnTimer=setTimeout(schedulePosition,2850);
        return duration;
    }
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
        const glance = gaze && !ambient.startsWith('tool-') && !important();
        const tracking = window.AmrStudio && animated() && (glance || ambient==='idle');
        const pose = local || (tracking ? 'living' : (glance && gaze) || ambient);
        sprite.toggleAttribute('data-resting', !local && !glance && !important() && ambient !== 'wave');
        window.AmrArt?.paint(sprite, pose, onReady, local || glance ? undefined : toolActivity, !local && !glance);
    }
    let gestureId=0;
    function gesturePose(pose, milliseconds = 0, source = 'direct', after) {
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
        if (milliseconds && /(?:^|-)startle$|^curious-return$/.test(pose)) {
            // Network latency does not count toward the painted reaction.
            // Drop an obsolete request instead of playing it over a later action.
            poseTimer=setTimeout(()=>finish(false),2600);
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
        const ceiling = Math.max(top, toolbar?.height ? toolbar.bottom + 5 : top, navAtTop ? nav.bottom + 5 : top,
            status.hidden || status.dataset.notice==='pin' ? top : status.getBoundingClientRect().bottom+4);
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
        for (const control of activePanel.querySelectorAll('button,a[href],input,select,textarea,label,summary,[role="button"],[role="slider"],[role="radio"],canvas,.book-jacket')) {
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
            if (!node.textContent.trim() || !nearEdge(node.parentElement.getBoundingClientRect()) ||
                node.parentElement.closest('.sr-only,[hidden]')) continue;
            range.selectNodeContents(node);
            for (const rect of range.getClientRects()) if (nearEdge(rect)) lines.push(rect);
        }
        return lines;
    }
    function nearestSpace(x, y, b, w, h, obstacles) {
        // If a flick ends over a label, find the nearest clear rectangle instead
        // of sending him back to the default corner. Each candidate lies at the
        // requested coordinate, the viewport edge, or an obstacle edge.
        const xs = new Set([x, b.xMin, b.xMax]);
        for (const r of obstacles) {
            if (r.left - w - 3 >= b.xMin) xs.add(r.left - w - 3);
            if (r.right + 3 <= b.xMax) xs.add(r.right + 3);
        }
        const rows = obstacles.slice().sort((a, b) => a.top - b.top);
        let best;
        for (const left of xs) {
            const dx = Math.abs(left - x);
            if (best && dx >= best.distance) continue;
            let top = b.yMin;
            function consider(bottom) {
                if (bottom < top) return;
                const nextY = clamp(y, top, bottom);
                const distance = Math.hypot(dx, nextY - y);
                if (!best || distance < best.distance) best = {x:left, y:nextY, distance};
            }
            for (const r of rows) {
                if (r.right + 2 <= left || r.left - 2 >= left + w) continue;
                consider(Math.min(b.yMax, r.top - h - 3));
                top = Math.max(top, r.bottom + 3);
                if (top > b.yMax) break;
            }
            consider(b.yMax);
            if (best?.distance === 0) return best;
        }
        return best;
    }
    function position() {
        if (companion.hidden || drag || glide) return;
        visitMotion?.cancel();
        delete companion.dataset.compact;
        delete shell.dataset.amrDock;
        locate(false);
        if (status.dataset.notice==='pin') statusLayout();
        if (!note.hidden && hidesContent()) note.hidden = true;
    }
    function locate(compact) {
        const b = frameBounds(), w = figure.offsetWidth, h = figure.offsetHeight;
        const controls = controlRects(b, w, h);
        const focus = document.activeElement;
        const focusBox = focus && focus.matches('input, textarea, select, [contenteditable="true"]') ? focus.getBoundingClientRect() : null;
        let lines;
        if (userPosition) {
            const x = b.xMin + userPosition.x * (b.xMax - b.xMin);
            const y = b.yMin + userPosition.y * (b.yMax - b.yMin);
            // Keep the chosen point. Fall back to automatic placement temporarily
            // if the virtual keyboard or a scrolled field would put Amr over the editor.
            lines = printedLines(b, innerWidth, h);
            // On a tight form try a 44px square, with the narrower visible
            // character centered inside. Keep the whole hit box off controls.
            const small=companion.dataset.compact==='pinned';
            const textBounds=small ? lines.map(r=>({
                left:r.left+9, right:r.right-9, top:r.top, bottom:r.bottom
            })) : lines;
            const spot = nearestSpace(x, y, b, w, h, controls.concat(textBounds));
            if (spot && (small || spot.distance <= w * .8)) {
                place(spot.x, spot.y, b);
                return;
            }
            if (!small) {
                companion.dataset.compact = compact?'pinned':'true';
                locate(true);
                return;
            }
        }
        lines ||= printedLines(b, w, h);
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
        if (layoutFrame || companion.hidden || drag || glide) return;
        layoutFrame = requestAnimationFrame(() => {
            layoutFrame = 0;
            position();
        });
    }
    let exit;
    const optionsButton=document.querySelector('[aria-controls="app-options-panel"]');
    function refresh() {
        const dialog=document.querySelector('dialog[open]');
        const unavailable=!enabled || !inWorkspace || document.hidden || document.body.classList.contains('zen-mode') ||
            optionsButton?.getAttribute?.('aria-expanded')==='true';
        // The modal keeps focus. If there is a free side margin, take one
        // step behind its backdrop before pausing the actor entirely.
        const aside=dialog && !unavailable && !companion.hidden && animated() && !drag && !glide &&
            !dialog.id.startsWith('amr-') && !companion.dataset.compact && companion.animate;
        if(aside && exit) return;
        exit?.cancel();exit=null;
        companion.inert=!!dialog;
        if(aside){
            const r=figure.getBoundingClientRect(),d=dialog.getBoundingClientRect();
            const left=r.left+r.width/2<innerWidth/2;
            const gap=left?d.left:innerWidth-d.right;
            if(gap>=r.width+15){
                visitMotion?.cancel();
                note.hidden=true;
                gesturePose(left?'walk-left':'walk-right',340);
                const offset=left?-r.right:innerWidth-r.left;
                exit=companion.animate([{translate:'0px 0px'},{translate:offset+'px 0px',opacity:0}],
                    {duration:320,easing:'ease-out'});
                exit.onfinish=()=>{exit=null;companion.hidden=true;refresh();};
                return;
            }
        }
        companion.hidden = unavailable || !!dialog;
        shell.toggleAttribute?.('data-amr-off',!enabled);
        settingsToggle.setAttribute('aria-pressed', String(enabled));
        settingsToggle.querySelector('.sidebar-label').textContent = enabled ? 'Amr on page' : 'Show Amr on page';
        if (companion.hidden) {
            clearTimeout(tapTimer);
            delete shell.dataset.amrDock;
            if (drag) cancelDrag();
            stopGlide(false);
            gaze = '';
            note.hidden = true; gesturePose('');
            window.AmrArt?.cancel(sprite);
        } else { paint(); schedulePosition(); }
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
            y: b.yMax > b.yMin ? (y-b.yMin)/(b.yMax-b.yMin) : userPosition?.y ?? .5
        };
        // Verify the actual landing after control avoidance, not just the pointer.
        position();
        const settled=companion.getBoundingClientRect();
        if (companion.dataset.compact==='dock' || Math.hypot(settled.left-origin.left,settled.top-origin.top)<4) {
            userPosition=prior;
            position();
            return false;
        }
        storage?.setJSON('amr-page-position',userPosition);
        pinNotice(prior,Math.hypot(settled.left-x,settled.top-y)>12);
        schedulePosition();
        return true;
    }
    function cancelDrag() {
        const id = drag.id;
        clearTimeout(holdTimer);
        companion.style.removeProperty('--amr-pull');
        ignoreClick = true; drag = null; delete companion.dataset.dragging;
        if (figure.hasPointerCapture(id)) figure.releasePointerCapture(id);
        gesturePose(''); position();
    }
    function stopGlide(keep) {
        if (!glide) return;
        const {frame, x, y, origin} = glide;
        cancelAnimationFrame(frame);
        glide = null;
        delete companion.dataset.dragging;
        if (keep) savePosition(x, y, origin);
        gesturePose('');
    }
    function land(brisk) {
        companion.dataset.touchdown = brisk ? 'brisk' : 'soft';
        if (!animated()) { gesturePose(''); return; }
        gesturePose(move('land',brisk?1:.27));
        poseTimer = setTimeout(() => {
            if (animated() && !important()) gesturePose('straighten', 940);
            else gesturePose('');
        }, brisk ? 780 : 620);
    }
    function release(x, y, vx, vy, origin) {
        const b = frameBounds();
        x = clamp(x, b.xMin, b.xMax);
        y = clamp(y, b.yMin, b.yMax);
        const speed = Math.hypot(vx, vy);
        if (speed < .65 || !animated()) {
            savePosition(x, y, origin);
            if (!animated()) { gesturePose(''); return; }
            gesturePose(move('fall',speed/.65));
            poseTimer = setTimeout(() => land(false), 200);
            return;
        }
        // A short decelerating throw, capped at a fraction of the visible workspace.
        // Clamp both ends before interpolating so even a flick against an edge is safe.
        const duration = Math.min(360, 170 + 80 * speed);
        const travel = Math.min(duration / 2, Math.min(220, innerWidth * .34) / speed);
        const endX = clamp(x + vx * travel, b.xMin, b.xMax);
        const endY = clamp(y + vy * travel, b.yMin, b.yMax);
        if (Math.hypot(endX - x, endY - y) < 6) {
            savePosition(endX, endY, origin);
            land(true);
            return;
        }
        const start = performance.now();
        companion.dataset.dragging = 'glide';
        glide = {x, y, origin};
        gesturePose(move(vx < 0 ? 'fly-left' : 'fly-right',speed/2.4));
        function step(now) {
            const t = clamp((now - start) / duration, 0, 1);
            const ease = t * (2 - t);
            glide.x = x + (endX - x) * ease;
            // Apply a bounded ballistic arc without disturbing the landing point.
            const arc = Math.min(36, duration*duration*.00032, Math.hypot(endX-x,endY-y)*.22);
            glide.y = clamp(y + (endY - y) * ease - 4*arc*t*(1-t), b.yMin, b.yMax);
            place(glide.x, glide.y, b);
            if (t < 1) { glide.frame = requestAnimationFrame(step); return; }
            glide = null;
            delete companion.dataset.dragging;
            savePosition(endX, endY, origin);
            land(true);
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
        const head=distance(points?.[0] || [.5,.174],.196,.16);
        // A raised wrist can overlap the head. Choose the nearer visible joint.
        const wrist=Math.min(...(points?.slice(5,7)||[]).filter(Boolean).map(pt=>distance(pt,.115,.105)));
        if (wrist<=1 && wrist<head) return 'high-five';
        if (head<=1) return 'pat';
        const ankles=points?.slice(11) || [[.4,.895],[.60,.895]];
        if (ankles.filter(Boolean).some(([x,y])=>near([x,y+.045],.125,.064))) return 'poked';
        const waist=points ? Math.max(points[7][1],points[8][1]) : .65;
        const belt=points && [(points[7][0]+points[8][0])/2,waist];
        if ((belt && near(belt,.105,.105)) || (py>=.28 && py<waist+.045 && px>.17 && px<.83)) return 'high-five';
        return '';
    }
    figure.addEventListener('pointerdown', e => {
        visitMotion?.cancel(); clearTimeout(returnTimer);
        if (e.button !== 0 || !e.isPrimary || drag) return;
        clearTimeout(tapTimer);
        stopGlide(true);
        ignoreClick = false;
        const box = companion.getBoundingClientRect();
        // Movement uses the whole button. Holds are relative to the artwork,
        // which is inset in the square dock and may have a mirrored transform.
        const art=(sprite.querySelector('canvas:not(.amr-look)') || sprite).getBoundingClientRect();
        const px=(e.clientX-art.left)/art.width,py=(e.clientY-art.top)/art.height;
        const hold=!isQuiet() && px>=0 && px<=1 && py>=0 && py<=1 ? holdRegion(px,py) : '';
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: box.left, top: box.top, bounds: frameBounds(), hold,
            lastX: e.clientX, lastY: e.clientY, lastAt: e.timeStamp, vx: 0, vy: 0, moved: false, held: false };
        if (hold) {
            window.AmrArt?.warm?.(hold);
            holdTimer = setTimeout(() => {
                if (drag && !drag.moved && !isQuiet()) {
                    drag.held = true;
                    gesturePose(hold==='high-five'?'high-five-ready':hold);
                }
            }, 500);
        }
        figure.setPointerCapture(e.pointerId);
    });
    figure.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx,dy) < (e.pointerType==='touch'?18:14)) return;
        if (!drag.moved) {
            clearTimeout(holdTimer);
            drag.moved = true; drag.startMove = e.timeStamp;
            companion.dataset.dragging = 'true'; note.hidden = true; gesturePose(animated() ? 'lifted' : '');
        }
        const stepX = e.clientX - drag.lastX, stepY = e.clientY - drag.lastY;
        const elapsed = Math.max(12, e.timeStamp - drag.lastAt);
        if (Math.hypot(stepX, stepY) >= 3) {
            const weight = elapsed > 80 || !(drag.vx || drag.vy) ? 1 : .65;
            drag.vx += weight * (stepX / elapsed - drag.vx);
            drag.vy += weight * (stepY / elapsed - drag.vy);
            const direction = stepX < 0 ? 'left' : 'right';
            const fast = Math.hypot(drag.vx, drag.vy) > 1.1;
            const horizontal = Math.abs(stepX) > Math.abs(stepY) * .55;
            const physical = move(horizontal && (fast || e.timeStamp - drag.startMove > 90)
                ? (fast ? 'swing-' : 'drag-') + direction : 'lifted',Math.hypot(drag.vx,drag.vy)/3);
            if (animated()) {
                if (physical !== local) gesturePose(physical);
                companion.style.setProperty('--amr-pull', clamp(-drag.vx * 2, -4, 4).toFixed(2) + 'deg');
            }
            drag.lastX = e.clientX; drag.lastY = e.clientY; drag.lastAt = e.timeStamp;
        }
        const b = drag.bounds;
        place(clamp(drag.left + dx,b.xMin,b.xMax),clamp(drag.top + dy,b.yMin,b.yMax),b);
    });
    figure.addEventListener('pointerup', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const { moved, held, hold, left, top, x, y, vx, vy } = drag;
        const active = e.timeStamp - drag.lastAt < 95;
        clearTimeout(holdTimer);
        drag = null; delete companion.dataset.dragging;
        companion.style.removeProperty('--amr-pull');
        if (figure.hasPointerCapture(e.pointerId)) figure.releasePointerCapture(e.pointerId);
        if (moved) {
            ignoreClick = true;
            release(left + e.clientX - x, top + e.clientY - y, active ? vx : 0, active ? vy : 0, {left,top});
        } else if (held) {
            ignoreClick = true;
            if (!isQuiet()) {
                gesturePose(hold,900);
                window.AmrAwareness?.played(hold);
            }
        } else if (e.pointerType === 'touch') {
            // Some mobile browsers suppress the first compatibility click after a drag.
            // Let the native click win and only recover a clean, uncancelled tap.
            tapTimer = setTimeout(() => {
                if (!drag && eligible()) {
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
        window.openAmr?.(figure);
    });
    document.addEventListener('pointerdown', () => clearTimeout(tapTimer), {capture:true, passive:true});
    figure.addEventListener('keydown', e => {
        const delta = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]}[e.key];
        if (!delta || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (drag) return;
        stopGlide(true);
        const step = e.shiftKey ? 40 : 16, box = companion.getBoundingClientRect();
        // A crowded form can have a narrow gap on either side of a label.
        // A key press may cross that label, but never pins at a blocked edge.
        const b=frameBounds();
        for (let distance=step;;distance+=step) {
            const x=box.left + delta[0]*distance, y=box.top + delta[1]*distance;
            if (savePosition(x, y, box)) break;
            if (distance>=96 || x<b.xMin || x>b.xMax || y<b.yMin || y>b.yMax) return;
        }
        if (!isQuiet()) gesturePose(move(delta[0] < 0 ? 'walk-left' : delta[0] > 0 ? 'walk-right' : 'land',e.repeat?1:.28), 920);
    });
    figure.addEventListener('amr-life', e => {
        if (companion.hidden || drag || glide || isQuiet() || important()) return;
        if (/(?:^|-)startle$/.test(local) && e.detail.source!=='gaze') return;
        if (local && (localSource === 'direct' || localSource === 'invitation' || localSource === 'sensor' && e.detail.source !== 'sensor')) return;
        if (local && localSource === 'life' && ['listen','curious-return','bookmark','doze'].includes(e.detail.pose)) return;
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
        gesturePose(e.detail.pose, e.detail.duration, e.detail.source, e.detail.after);
        if (e.detail.caption) showNote(e.detail.caption, e.detail.duration);
    });
    figure.addEventListener('amr-sensor-stop', () => { if (localSource === 'sensor') gesturePose(''); });
    figure.addEventListener('amr-attention-stop', () => { if (localSource === 'attention') gesturePose(''); });
    figure.addEventListener('amr-gaze-stop', () => { if (gaze) { gaze = ''; paint(); } });
    document.addEventListener('focusin', e => {
        if (companion.contains(e.target)) return;
        if (e.target.closest?.(editor)) note.hidden = true;
        schedulePosition();
    });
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
        if (focus?.closest(editor) || hidesContent()) note.hidden = true;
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
    window.addEventListener('amr-scene-preview', e => {
        const scene = window.AmrPose?.scenes.find(item => item.kind === e.detail?.kind);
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
    function updatePose({ pose, caption: message, activity }) {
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
        if (companion.hidden || drag || glide || window.AmrLife?.mode === 'quiet' || pose !== 'tool-result' ||
            !message || activity?.preview || activity?.repeated) return;
        showNote(message, 4800);
    }
    window.addEventListener('amr-pose-change', e => updatePose(e.detail));
    if (window.AmrPose?.current) updatePose(window.AmrPose.current);
    function bindApp() {
        const app = window.Alpine.$data(shell);
        window.Alpine.effect(() => {
            inWorkspace = !app.activeChapterId && !app.showLanding && !app.viewer?.active && !app.imageViewer?.active && !app.vipTerminal?.active;
            const next = [app.viewMode, app.currentTab, app.currentGroup, app.activeChapterId].join('/');
            if (next !== route) {
                if (!status.hidden) closeStatus();
                const moving=route && route.split('/')[0]!==app.viewMode && inWorkspace;
                clearTimeout(tapTimer);
                if (drag) cancelDrag();
                stopGlide(false);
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
                    if (moving && window.AmrStudio && !userPosition && animated() && !app.activeChapterId) {
                        requestAnimationFrame(()=>{
                            if (next!==route || !eligible() || busy() || companion.dataset.compact) return;
                            const b=frameBounds(),r=figure.getBoundingClientRect();
                            const avoid=controlRects(b,r.width,r.height).concat(printedLines(b,innerWidth,r.height));
                            for(const length of [210,114,63,30]){
                                const offset=r.left>innerWidth/2?-length:length;
                                if(r.left+offset<b.xMin || r.left+offset>b.xMax) continue;
                                const path={left:Math.min(r.left,r.left+offset),right:Math.max(r.right,r.right+offset),top:r.top,bottom:r.bottom};
                                if (avoid.some(o=>overlap(o,path))) continue;
                                const pose=length>160?(offset<0?'run-right':'run-left'):(offset<0?'walk-across':'walk-left');
                                const duration=length>100?830:560;
                                if (window.AmrLife?.offer(pose,{duration:duration+30,priority:1}))
                                    visitMotion=companion.animate?.([{translate:offset+'px 0'},{translate:'0px 0'}],{duration,easing:'ease-out'});
                                break;
                            }
                        });
                    }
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
    if (optionsButton) new MutationObserver(refresh).observe(optionsButton,{attributes:true,attributeFilter:['aria-expanded']});
    document.addEventListener('visibilitychange', refresh);
    function resize() {
        statusLayout();
        if (drag) drag.bounds = frameBounds();
        else { stopGlide(true); schedulePosition(); }
    }
    window.addEventListener('resize', resize);
    // Recheck line wrapping if a downloaded font replaces the fallback after first paint.
    document.fonts?.addEventListener?.('loadingdone', schedulePosition);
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
