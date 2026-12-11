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
    const supported = window.isSecureContext && !!orientation;
    const visible = new Set();
    let enabled = false;
    let listening = false;
    let following = false;
    let paused = false;
    let requesting = false;
    let attempt = 0;
    let feedback = '';
    let neutral;
    let readingTimeout;
    let touchTimeout;
    let touching = false;
    let frame = 0;
    let look = null;

    function updateButtons() {
        let label = enabled ? 'Disable tilt' : 'Enable tilt';
        if (!window.isSecureContext) label = 'Tilt needs HTTPS';
        else if (!orientation) label = 'Tilt unavailable on this device';
        else if (reduced.matches) label = 'Tilt paused for reduced motion';
        else if (requesting) label = 'Requesting tilt access…';
        else if (feedback) label = feedback;
        else if (listening && !neutral) label = 'Waiting for phone tilt…';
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
        companion.style.removeProperty('--lean');
        companion.style.removeProperty('--shift');
        home.style.removeProperty('--amr-stage-lean');
    }
    const clamp = value => Math.max(-1, Math.min(1, value));
    function applyLook() {
        frame = 0;
        if (!look || !following) return;
        const relative = el => {
            if ('tilt' in look) return look.tilt;
            const box = el.getBoundingClientRect();
            return clamp((look.x - box.left - box.width / 2) / Math.max(115, innerWidth * .36));
        };
        if (visible.has(companion) && !companion.hidden) {
            const offset = relative(companion);
            companion.style.setProperty('--lean', (offset * 7).toFixed(2) + 'deg');
            companion.style.setProperty('--shift', (offset * 3).toFixed(2) + 'px');
        }
        if (visible.has(stage)) home.style.setProperty('--amr-stage-lean', (relative(figure) * 5).toFixed(2) + 'deg');
    }
    function schedule(direction) {
        look = direction;
        if (!frame) frame = requestAnimationFrame(applyLook);
    }
    function pointer(event) {
        if (!event.isPrimary || event.target.closest?.('[data-amr-tilt]')) return;
        if (event.pointerType === 'touch') {
            if (event.type !== 'pointerdown') return;
            touching = true;
            clearTimeout(touchTimeout);
            touchTimeout = setTimeout(clearLook, 550);
        } else if (event.buttons || event.type !== 'pointermove') return;
        schedule({ x: event.clientX });
    }
    function leave(event) {
        if (event.pointerType !== 'touch' && !event.relatedTarget) clearLook();
    }
    function screenAngle() {
        return screen.orientation?.angle ?? window.orientation ?? 0;
    }
    function calibrate() {
        neutral = null;
        clearLook();
    }
    const delta = (value, initial) => (value - initial + 540) % 360 - 180;
    function shareTilt(roll, pitch) {
        window.dispatchEvent(new CustomEvent('app-tilt-sample', { detail: { roll, pitch } }));
    }
    function rotate(event) {
        if (!Number.isFinite(event.gamma) || !Number.isFinite(event.beta)) return;
        clearTimeout(readingTimeout);
        const angle = screenAngle();
        if (!neutral || neutral.angle !== angle) {
            neutral = { gamma: event.gamma, beta: event.beta, angle };
            updateButtons();
        }
        shareTilt(clamp(event.gamma / 90), clamp(event.beta / 120));
        if (touching) return;
        const radians = angle * Math.PI / 180;
        const horizontal = delta(event.gamma, neutral.gamma) * Math.cos(radians) + delta(event.beta, neutral.beta) * Math.sin(radians);
        schedule({ tilt: clamp(horizontal / 25) });
    }
    function availability() {
        const blocked = document.hidden || paused || reduced.matches || document.body.classList.contains('zen-mode') ||
            document.querySelector('dialog[open]') || companion.matches('[data-dragging]') ||
            companion.querySelector('[data-dragging]') || stage.querySelector('[data-dragging]');
        const active = !blocked && ((visible.has(companion) && !companion.hidden) || visible.has(stage));
        if (Boolean(active) !== following) {
            following = Boolean(active);
            if (following) {
                document.addEventListener('pointermove', pointer, { passive: true });
                document.addEventListener('pointerdown', pointer, { passive: true });
                document.addEventListener('pointerout', leave, { passive: true });
                document.addEventListener('pointercancel', clearLook, { passive: true });
            } else {
                document.removeEventListener('pointermove', pointer);
                document.removeEventListener('pointerdown', pointer);
                document.removeEventListener('pointerout', leave);
                document.removeEventListener('pointercancel', clearLook);
                clearLook();
            }
        }
        const readSensor = enabled && following;
        if (readSensor !== listening) {
            listening = readSensor;
            clearTimeout(readingTimeout);
            calibrate();
            if (listening) {
                window.addEventListener('deviceorientation', rotate, { passive: true });
                readingTimeout = setTimeout(() => {
                    enabled = false;
                    feedback = 'No tilt signal · retry';
                    availability();
                }, 5000);
            } else {
                window.removeEventListener('deviceorientation', rotate);
                shareTilt(0, 0);
            }
        }
        updateButtons();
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
            if (typeof orientation.requestPermission === 'function') {
                requesting = true;
                // Call directly in the original click before yielding its transient user activation.
                const permission = orientation.requestPermission();
                updateButtons();
                if (await permission !== 'granted') throw new Error('denied');
            }
            if (current === attempt && !reduced.matches) enabled = true;
        } catch {
            if (current === attempt) feedback = 'Tilt blocked · retry';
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
    window.addEventListener('orientationchange', calibrate);
    screen.orientation?.addEventListener?.('change', calibrate);
    updateButtons();
})();
