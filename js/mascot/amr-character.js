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
    const invitations = strip.querySelector('.amr-invitations');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let ambient = 'idle';
    let gaze = '';
    let toolActivity;
    let ambientCaption = caption.textContent;
    let localPose;
    let localSource = '';
    let localCaption;
    let sceneCaption;
    let poseTimer;
    let captionTimer;
    let holdTimer;
    let position = .4;
    let gesture;
    let suppressClick = false;
    let intersecting = false;
    const gestureCaptions = {
        'high-five-ready':'Release for a high-five.', 'high-five':'High five!',
        listen:'Amr is listening. Tap him to chat.', bookmark:'Amr marks your place.',
        doze:'Amr nods off over his book.', wake:'Amr looks up again.'
    };

    function render() {
        const pose = localPose || gaze || ambient;
        if (intersecting && !document.hidden && !document.querySelector('dialog[open]')) {
            sprite.toggleAttribute('data-resting', !localPose && !gaze && !['tool-input','tool-result','thinking','cheer','wave'].includes(ambient));
            window.AmrArt?.paint(sprite, pose, () => { stage.dataset.art = 'ready'; }, localPose || gaze ? undefined : toolActivity, !localPose && !gaze);
        }
        const gestureText = localPose && (sceneCaption || gestureCaptions[localPose]);
        caption.textContent = localCaption || gestureText || (pose.startsWith('gaze-') ? 'You have Amr’s attention.' : ambientCaption);
    }
    function setLocalPose(pose, duration, source = 'direct', message) {
        clearTimeout(poseTimer);
        localPose = pose;
        localSource = source;
        sceneCaption = message;
        render();
        if (duration) poseTimer = setTimeout(() => { localPose = null; render(); }, duration);
    }
    function sync({ pose, caption: text, activity }) {
        if (!window.AmrArt?.has(pose)) return;
        if (!gesture && ['tool-input','tool-result','thinking','cheer','wave','reading'].includes(pose)) {
            clearTimeout(poseTimer); localPose = null; gaze = '';
        }
        ambient = pose;
        toolActivity = activity;
        ambientCaption = text || 'Your book companion';
        stage.dataset.ambient = ambient;
        render();
    }
    function syncInvitations() {
        const scenes = window.AmrPose?.scenes || [];
        stage.dataset.sky = scenes.find(scene => scene.kind === 'weather')?.pose || '';
        stage.dataset.period = scenes.find(scene => scene.kind === 'time')?.pose || '';
        if (localSource === 'invitation' && localPose && !scenes.some(scene => scene.pose === localPose)) setLocalPose(null);
        for (const control of invitations.querySelectorAll('button')) {
            const scene = scenes.find(scene => scene.kind === control.dataset.amrScene);
            if (!scene && control === document.activeElement) button.focus({preventScroll:true});
            control.hidden = !scene;
            if (scene) control.textContent = scene.action;
        }
        invitations.hidden = !scenes.length;
    }
    invitations.addEventListener('click', event => {
        const control = event.target.closest('[data-amr-scene]');
        const scene = window.AmrPose?.scenes.find(item => item.kind === control?.dataset.amrScene);
        if (!scene || !window.AmrArt?.has(scene.pose)) return;
        if (!intersecting) stage.scrollIntoView({block:'center',behavior:'instant'});
        gaze = '';
        clearTimeout(captionTimer);
        localCaption = null;
        setLocalPose(scene.pose, 6500, 'invitation', scene.caption);
        window.AmrArt.replay(sprite);
        status.textContent = scene.caption;
    });
    window.addEventListener('amr-scenes-change', syncInvitations);
    syncInvitations();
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
        const { id, dragging, origin, held, speed, lastAt, direction } = gesture;
        gesture = null;
        delete button.dataset.dragging;
        button.style.removeProperty('--amr-pull');
        if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
        suppressClick = dragging || held || cancelled;
        if (cancelled) {
            move(origin);
            setLocalPose(null);
        } else if (dragging) {
            const fast = speed > 1.1 && event.timeStamp - lastAt < 95;
            stage.dataset.touchdown = fast ? 'brisk' : 'soft';
            if (reduced.matches) setLocalPose('land', 740);
            else {
                setLocalPose(fast ? 'fly-' + (direction || 'right') : 'fall');
                poseTimer = setTimeout(() => setLocalPose('land', fast ? 920 : 740), fast ? 320 : 220);
            }
            announcePosition();
        } else if (held) {
            setLocalPose('high-five', 900);
        } else {
            setLocalPose(null);
        }
    }

    button.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0 || gesture) return;
        window.AmrArt?.warm?.('high-five');
        clearTimeout(poseTimer);
        suppressClick = false;
        gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: position,
            lastX: event.clientX, lastAt: event.timeStamp, speed: 0,
            travel: rail.clientWidth - button.offsetWidth, dragging: false, held: false };
        button.setPointerCapture(event.pointerId);
        holdTimer = setTimeout(() => { if (gesture && !gesture.dragging) { gesture.held = true; setLocalPose('high-five-ready'); } }, 500);
    });
    button.addEventListener('pointermove', event => {
        if (!gesture || event.pointerId !== gesture.id || gesture.travel <= 0) return;
        const dx = event.clientX - gesture.x;
        const dy = event.clientY - gesture.y;
        if (!gesture.dragging && (Math.abs(dx) < 7 || Math.abs(dx) <= Math.abs(dy))) return;
        clearTimeout(holdTimer);
        if (!gesture.dragging) {
            gesture.dragging = true; gesture.startMove = event.timeStamp;
            setLocalPose('lifted');
        }
        button.dataset.dragging = '';
        move(gesture.origin + dx / gesture.travel);
        const step = event.clientX - gesture.lastX;
        if (Math.abs(step) >= 3) {
            const elapsed = Math.max(12, event.timeStamp - gesture.lastAt);
            const speed = Math.abs(step) / elapsed;
            gesture.speed = elapsed > 80 || !gesture.speed ? speed : .35 * gesture.speed + .65 * speed;
            const fast = gesture.speed > 1.1;
            gesture.direction = step > 0 ? 'right' : 'left';
            const pose = fast || event.timeStamp - gesture.startMove > 90 ? (fast ? 'swing-' : 'drag-') + gesture.direction : 'lifted';
            if (pose !== localPose) setLocalPose(pose);
            button.style.setProperty('--amr-pull', Math.max(-4, Math.min(4, -step * 2 / elapsed)).toFixed(2) + 'deg');
            gesture.lastX = event.clientX; gesture.lastAt = event.timeStamp;
        }
    });
    button.addEventListener('pointerup', event => endGesture(event, false));
    button.addEventListener('pointercancel', event => endGesture(event, true));
    button.addEventListener('lostpointercapture', event => endGesture(event, true));
    button.addEventListener('click', event => {
        if (event.detail && suppressClick) { suppressClick = false; return; }
        window.openAmr?.(button);
    });
    button.addEventListener('amr-chat-unavailable', () => {
        localCaption = 'Chat couldn’t load. Tap Amr to retry.';
        status.textContent = localCaption;
        clearTimeout(captionTimer);
        captionTimer = setTimeout(() => { localCaption = null; render(); }, 4800);
        render();
    });
    button.addEventListener('keydown', event => {
        const positions = { ArrowLeft: position - .17, ArrowRight: position + .17, Home: 0, End: 1 };
        if (!Object.hasOwn(positions, event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        const previous = position;
        move(positions[event.key]);
        if (previous !== position) setLocalPose(position > previous ? 'walk-right' : 'walk-left', 730);
        announcePosition();
    });
    button.addEventListener('amr-life', event => {
        if (!intersecting || gesture || reduced.matches || document.querySelector('dialog[open]') || ['tool-input','tool-result','thinking','cheer'].includes(ambient)) return;
        if (localPose && (localSource === 'direct' || localSource === 'invitation' || localSource === 'sensor' && event.detail.source !== 'sensor')) return;
        event.detail.played = true;
        if (event.detail.source === 'gaze') {
            if (localPose && (localSource === 'ambience' || localSource === 'rest')) {
                clearTimeout(poseTimer); localPose = null;
            }
            gaze = event.detail.pose;
            render();
            return;
        }
        setLocalPose(event.detail.pose, event.detail.duration, event.detail.source, event.detail.caption);
    });
    button.addEventListener('amr-sensor-stop', () => { if (localSource === 'sensor') setLocalPose(null); });
    button.addEventListener('amr-attention-stop', () => { if (localSource === 'attention') setLocalPose(null); });
    button.addEventListener('amr-gaze-stop', () => { if (gaze) { gaze = ''; render(); } });
    window.addEventListener('amr-pose-change', event => sync(event.detail));
    if (window.AmrPose?.current) sync(window.AmrPose.current);
    else render();

    function updateVisibility() {
        const visible = intersecting && !document.hidden && !document.querySelector('dialog[open]');
        stage.toggleAttribute('data-visible', visible);
        if (!visible && gesture) endGesture(null, true);
        if (visible) render();
        else { clearTimeout(poseTimer); localPose = null; gaze = ''; window.AmrArt?.cancel(sprite); }
    }
    const observer = new IntersectionObserver(([entry]) => {
        intersecting = entry.isIntersecting;
        updateVisibility();
    });
    observer.observe(stage);
    document.addEventListener('visibilitychange', updateVisibility);
    document.addEventListener('amr-scene-visibility', updateVisibility);
})();
