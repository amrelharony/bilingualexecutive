/* The book-home illustration shares the chat's Cairo weather and occasion. */
(() => {
    'use strict';
    const strip = document.getElementById('meet-amr');
    if (!strip) return;
    const stage = strip.querySelector('.amr-stage');
    const rail = strip.querySelector('.amr-rail');
    const button = strip.querySelector('.amr-character');
    const sprite = strip.querySelector('.amr-body-sprite');
    const caption = strip.querySelector('.amr-caption');
    const status = strip.querySelector('.amr-status');
    let ambient = 'idle';
    let ambientCaption = caption.textContent;
    let localPose;
    let localCaption;
    let poseTimer;
    let captionTimer;
    let holdTimer;
    let position = .4;
    let gesture;
    let suppressClick = false;
    let intersecting = false;

    function render() {
        const pose = localPose || ambient;
        if (intersecting && !document.hidden || stage.dataset.art === 'ready') {
            window.AmrArt?.paint(sprite, pose, () => { stage.dataset.art = 'ready'; });
        }
        caption.textContent = localCaption || ambientCaption;
    }
    function setLocalPose(pose, duration) {
        clearTimeout(poseTimer);
        localPose = pose;
        render();
        if (duration) poseTimer = setTimeout(() => { localPose = null; render(); }, duration);
    }
    function sync({ pose, caption: text }) {
        if (!window.AmrArt?.has(pose)) return;
        ambient = pose;
        ambientCaption = text || 'Your book companion';
        stage.dataset.ambient = ambient;
        render();
    }
    function move(value) {
        position = Math.max(0, Math.min(1, value));
        button.style.setProperty('--amr-position', position * 100 + '%');
    }
    function announcePosition() {
        const where = position < .3 ? 'on the left' : position > .7 ? 'on the right' : 'near the middle';
        localCaption = 'Amr is ' + where + '.';
        status.textContent = localCaption;
        clearTimeout(captionTimer);
        captionTimer = setTimeout(() => { localCaption = null; render(); }, 1800);
        render();
    }
    function endGesture(event, cancelled) {
        if (!gesture || (event && event.pointerId !== gesture.id)) return;
        clearTimeout(holdTimer);
        const { id, dragging, origin } = gesture;
        gesture = null;
        delete button.dataset.dragging;
        if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
        suppressClick = dragging || cancelled;
        if (cancelled) {
            move(origin);
            setLocalPose(null);
        } else if (dragging) {
            setLocalPose('land', 330);
            announcePosition();
        } else {
            setLocalPose(null);
        }
    }

    button.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0 || gesture) return;
        suppressClick = false;
        gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: position,
            travel: rail.clientWidth - button.offsetWidth, dragging: false };
        button.setPointerCapture(event.pointerId);
        holdTimer = setTimeout(() => setLocalPose('lifted'), 190);
    });
    button.addEventListener('pointermove', event => {
        if (!gesture || event.pointerId !== gesture.id || gesture.travel <= 0) return;
        const dx = event.clientX - gesture.x;
        const dy = event.clientY - gesture.y;
        if (!gesture.dragging && (Math.abs(dx) < 7 || Math.abs(dx) <= Math.abs(dy))) return;
        const previous = position;
        clearTimeout(holdTimer);
        gesture.dragging = true;
        button.dataset.dragging = '';
        move(gesture.origin + dx / gesture.travel);
        if (position !== previous) setLocalPose(position > previous ? 'walk-right' : 'walk-left');
    });
    button.addEventListener('pointerup', event => endGesture(event, false));
    button.addEventListener('pointercancel', event => endGesture(event, true));
    button.addEventListener('lostpointercapture', event => endGesture(event, true));
    button.addEventListener('click', event => {
        if (event.detail && suppressClick) { suppressClick = false; return; }
        window.openAmr?.(button);
    });
    button.addEventListener('keydown', event => {
        const positions = { ArrowLeft: position - .17, ArrowRight: position + .17, Home: 0, End: 1 };
        if (!Object.hasOwn(positions, event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        const previous = position;
        move(positions[event.key]);
        if (previous !== position) setLocalPose(position > previous ? 'walk-right' : 'walk-left', 450);
        announcePosition();
    });
    button.addEventListener('pointerenter', event => {
        if (event.pointerType === 'mouse' && !gesture) setLocalPose('greet', 750);
    });
    window.addEventListener('amr-pose-change', event => sync(event.detail));
    const initial = document.querySelector('.mascot-float')?.dataset;
    if (initial?.amrPose) sync({ pose: initial.amrPose, caption: initial.amrCaption });
    else render();

    function updateVisibility() {
        const visible = intersecting && !document.hidden;
        stage.toggleAttribute('data-visible', visible);
        if (!visible && gesture) endGesture(null, true);
        if (visible) render();
    }
    const observer = new IntersectionObserver(([entry]) => {
        intersecting = entry.isIntersecting;
        updateVisibility();
    });
    observer.observe(stage);
    document.addEventListener('visibilitychange', updateVisibility);
})();
