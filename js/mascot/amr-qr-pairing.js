/* Desktop invitations and the phone's explicit confirmation share the existing result sync. */
(() => {
    'use strict';
    const desktop = document.getElementById('amr-qr-dialog');
    const phone = document.getElementById('amr-pair-dialog');
    const sync = window.AmrMemorySync;
    const qr = window.AmrLinkQR;
    const scan = window.AmrQRScan;
    const launch = document.querySelector('[data-amr-sync-qr]');
    const canvas = desktop.querySelector('canvas');
    const image = desktop.querySelector('[data-amr-qr-image]');
    const status = desktop.querySelector('[data-amr-qr-status]');
    const retry = desktop.querySelector('[data-amr-qr-retry]');
    const confirm = phone.querySelector('[data-amr-pair-confirm]');
    const cancel = phone.querySelector('[data-amr-pair-cancel]');
    const done = phone.querySelector('[data-amr-pair-done]');
    const phoneStatus = phone.querySelector('[data-amr-pair-status]');
    const description = phone.querySelector('[data-amr-pair-description]');
    const heading = phone.querySelector('h2');
    let display = 0, expiresAt = 0, expiryTimer = 0, issuing = Promise.resolve();
    let activeScan = null, joining = false;

    function clearPicture() {
        clearTimeout(expiryTimer);
        expiresAt = 0;
        image.hidden = true;
        qr.clear(canvas);
    }
    function expired() {
        clearPicture();
        status.textContent = 'This QR code has expired. Generate a new one to link your phone.';
        retry.hidden = false;
    }
    function generate() {
        const request = ++display;
        clearPicture();
        retry.hidden = true;
        status.textContent = 'Preparing your QR code…';
        if (!desktop.open) desktop.showModal();
        issuing = issuing.then(async () => {
            if (request !== display) return;
            if (!sync.state().linked) await sync.create();
            if (request !== display) return;
            const invite = await sync.createQrInvite();
            if (request !== display) {
                await sync.cancelQrInvite(invite.token).catch(() => {});
                return;
            }
            await qr.draw(canvas, invite.url);
            if (request !== display) return;
            expiresAt = invite.expiresAt;
            if (expiresAt <= Date.now()) { expired(); return; }
            image.hidden = false;
            status.textContent = 'Single use · Valid until ' + new Date(expiresAt).toLocaleTimeString(undefined, {hour:'numeric',minute:'2-digit'});
            expiryTimer = setTimeout(expired, expiresAt - Date.now());
        }).catch(error => {
            if (request !== display) return;
            clearPicture();
            status.textContent = error?.message || 'Could not prepare the QR code. Please try again.';
            retry.hidden = false;
        });
    }
    launch.addEventListener('click', generate);
    retry.addEventListener('click', generate);
    desktop.querySelector('[data-amr-qr-close]').addEventListener('click', () => desktop.close());
    desktop.addEventListener('close', () => {
        display++;
        clearPicture();
        if (launch.offsetWidth) launch.focus({preventScroll:true});
    });
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && desktop.open && expiresAt && expiresAt <= Date.now()) expired();
    });
    window.addEventListener('amr-sync-scope-change', () => {
        if (desktop.open && expiresAt) desktop.close();
    });

    function finish(title, message) {
        heading.textContent = title;
        description.hidden = confirm.hidden = cancel.hidden = true;
        done.hidden = false;
        phoneStatus.textContent = message;
        scan.forget();
        done.focus({preventScroll:true});
    }
    function present() {
        const next = scan.read();
        if (!next || joining) return;
        if (desktop.open) desktop.close();
        if (!phone.open) phone.showModal();
        activeScan = next;
        heading.textContent = 'Link this phone?';
        done.hidden = true;
        description.hidden = confirm.hidden = cancel.hidden = false;
        confirm.disabled = cancel.disabled = false;
        phoneStatus.textContent = '';
        if (!next.token || next.until <= Date.now())
            finish('QR code unavailable', 'Show a new QR code on your desktop and scan it again.');
    }
    confirm.addEventListener('click', async () => {
        if (joining || !activeScan) return;
        joining = true;
        const attempt = activeScan;
        confirm.disabled = cancel.disabled = true;
        phoneStatus.textContent = 'Linking this phone…';
        try {
            const result = await sync.joinQrInvite(attempt.token);
            if (scan.read() === attempt) {
                finish(result.alreadyLinked ? 'Already linked' : 'Your phone is linked',
                    result.phase === 'synced' ? 'Amr can now compare your results across both devices.' : 'Amr will sync your saved results when the connection is ready.');
            }
        } catch (error) {
            if (scan.read() === attempt) {
                if (error?.code === 'unavailable' || error?.code === 'different-history') {
                    finish(error.code === 'different-history' ? 'This phone has another linked history' : 'QR code unavailable', error.message);
                } else {
                    confirm.disabled = cancel.disabled = false;
                    phoneStatus.textContent = error?.message || 'Could not connect. Try again while the QR code is valid.';
                }
            }
        } finally {
            joining = false;
            if (scan.read() && scan.read() !== attempt) present();
        }
    });
    cancel.addEventListener('click', () => phone.close());
    phone.addEventListener('cancel', event => { if (joining) event.preventDefault(); });
    phone.addEventListener('close', () => { activeScan = null; scan.forget(); });
    done.addEventListener('click', () => {
        phone.close();
        const shell = document.querySelector('.app-shell');
        const app = shell && window.Alpine?.$data(shell);
        if (app?.showLanding) app.enterApp();
        app?.navigateToSection?.('forge');
    });
    window.addEventListener('amr-qr-scanned', present);
    window.addEventListener('pageshow', () => { if (!phone.open) present(); });
    window.addEventListener('pagehide', () => { if (desktop.open) desktop.close(); });
    present();
})();
