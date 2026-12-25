/* One decision per tab across both books. Never persist or transmit readings.
   A dismissal survives reloads until someone explicitly enables tilt. */
(() => {
    'use strict';
    const key = 'amr:tilt:v1';
    let decision = '';
    try {
        decision = sessionStorage.getItem(key) || '';
        if (!decision && sessionStorage.getItem('human-ai:motion') === 'on') decision = 'both';
    } catch {}
    try { if (localStorage.getItem(key) === 'off') decision = 'off'; } catch {}
    const touch = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches || matchMedia('(any-pointer: coarse)').matches;
    const available = touch && window.isSecureContext && !!(window.DeviceOrientationEvent || window.DeviceMotionEvent);
    let card;
    function read() {
        if (!available) return;
        const orientation = !!window.DeviceOrientationEvent && ['orientation','both'].includes(decision);
        const motion = !!window.DeviceMotionEvent && ['motion','both'].includes(decision);
        if (orientation || motion) return {orientation,motion};
    }
    function remember(grant) {
        decision = grant?.orientation ? grant.motion ? 'both' : 'orientation' : grant?.motion ? 'motion' : 'off';
        try {
            sessionStorage.setItem(key, decision);
            sessionStorage.removeItem('human-ai:motion');
        } catch {}
        try {
            if (decision === 'off') localStorage.setItem(key, 'off');
            else localStorage.removeItem(key);
        } catch {}
        window.dispatchEvent?.(new Event('amr-tilt-change'));
        if (card && !card.hasAttribute('aria-busy')) card.remove();
    }
    function offer(dialog, allow, blocked) {
        if (!available || !dialog?.open || decision || blocked() || card?.isConnected) return;
        card = document.createElement('section');
        const row = card;
        row.className = 'amr-tilt-consent';
        row.setAttribute('aria-label', 'Phone tilt');
        row.innerHTML = '<div role="status"><strong>Let Amr and the artwork lean with your phone?</strong>' +
            '<span>Motion stays on this device. Tilt lasts for this tab.</span></div>' +
            '<button type="button">Allow tilt</button><button type="button">Not now</button>';
        const [accept,skip] = row.querySelectorAll('button');
        const anchor = dialog.querySelector('header');
        anchor.after(row);
        const back = () => dialog.querySelector('[aria-label="Close chat"]')?.focus({preventScroll:true});
        dialog.addEventListener('close', () => row.remove(), {once:true});
        skip.onclick = () => { back(); remember(false); };
        accept.onclick = async event => {
            if (!event.isTrusted || blocked() || accept.disabled) return;
            row.setAttribute('aria-busy','true');
            accept.disabled = skip.disabled = true;
            accept.textContent = 'Allowing…';
            await allow(event);
            row.removeAttribute('aria-busy');
            if (!row.isConnected || !dialog.open) return;
            if (document.activeElement === document.body || document.activeElement === dialog ||
                row.contains(document.activeElement)) back();
            accept.remove();
            skip.remove();
            const granted = read();
            row.querySelector('div').textContent = granted
                ? 'Tilt is on. Close chat and gently lean left or right.'
                : 'Motion unavailable. You can still tap Amr or retry in settings.';
            // No layout shift while someone is writing. The confirmation leaves
            // with this dialog or when another control changes the decision.
        };
    }
    // In WebKit the screen angle can be landscape in a portrait window.
    // Prefer the handset angle only when it resolves that disagreement.
    function screenAngle() {
        const {angle,type} = screen.orientation || {};
        const handset = window.orientation;
        if (Number.isFinite(handset) && handset%90===0 && type) {
            const portrait = type.startsWith('portrait');
            if ((angle%180===0)!==portrait && (handset%180===0)===portrait) return handset;
        }
        return angle ?? handset ?? 0;
    }
    window.AmrTilt = Object.freeze({available, read, remember, offer, screenAngle});
})();
