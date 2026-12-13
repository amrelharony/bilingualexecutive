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
    const closeQr = desktop.querySelector('[data-amr-qr-close]');
    const feedback = document.querySelector('[data-amr-sync-feedback]');
    const cancelWarning = 'Could not confirm cancellation. The QR code expires 5 minutes after it was created.';
    const confirm = phone.querySelector('[data-amr-pair-confirm]');
    const cancel = phone.querySelector('[data-amr-pair-cancel]');
    const done = phone.querySelector('[data-amr-pair-done]');
    const browse = phone.querySelector('[data-amr-pair-browse]');
    const intro = desktop.querySelector('[data-amr-qr-intro]');
    const app = () => window.Alpine?.$data(document.querySelector('.app-shell'));
    const toolById = id => id && Object.values(app()?.tools || {}).flat().find(t => t.id === id);
    const phoneStatus = phone.querySelector('[data-amr-pair-status]');
    const description = phone.querySelector('[data-amr-pair-description]');
    const heading = phone.querySelector('h2');
    let display = 0, expiresAt = 0, expiryTimer = 0, issuing = Promise.resolve();
    let activeScan = null, joining = false, invitation = null;
    let poll, subscription, resumeTool, resumeTask;

    // A one-off acknowledgement is independent of the private link and its lookup ticket.
    // The channel receives no inputs or results. It can only dismiss this invitation.
    async function signal(token) {
        const sb = window.Alpine?.store('app')?.supabase;
        if (!sb?.channel) return null;
        const digest = async label => {
            const bytes = new TextEncoder().encode('amr-qr-' + label + '/' + token);
            const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
            return Array.from(hash, n => n.toString(16).padStart(2,'0')).join('');
        };
        const channel = sb.channel('amr-confirm-' + await digest('channel'));
        return {channel, proof:await digest('received'), close:() => sb.removeChannel(channel)};
    }
    async function acknowledge(token) {
        // Only retire the invitation after the phone durably connects. A lost claim
        // response must still be recoverable by that phone.
        sync.cancelQrInvite(token).catch(() => {});
        const receipt = await signal(token);
        if (!receipt) return;
        try {
            await receipt.channel.send({type:'broadcast',event:'linked',payload:{proof:receipt.proof}});
        } finally { receipt.close(); }
    }
    function watch(invite, request) {
        const current = () => request === display && desktop.open && expiresAt > Date.now();
        const closed = confirmed => {
            if (!current()) return;
            clearPicture();
            intro.hidden = true;
            status.textContent = confirmed ? 'Phone linked. Amr will compare your results on both devices.' :
                'QR code closed. Look for “Your phone is linked” on your phone. If it didn’t link, generate a new code.';
            retry.hidden = confirmed;
            if (confirmed) window.dispatchEvent(new Event('amr-device-linked'));
        };
        signal(invite.token).then(receipt => {
            if (!receipt) return;
            if (!current()) { receipt.close(); return; }
            subscription = receipt;
            receipt.channel.on('broadcast',{event:'linked'}, event => {
                if (event.payload?.proof === receipt.proof) closed(true);
            }).subscribe();
        }).catch(() => {});
        // If realtime is unavailable, inspect for retirement while the code is visible.
        // Replacement in another tab can also retire a code, so do not claim success here.
        async function check() {
            if (!current()) return;
            if (!document.hidden) {
                try {
                    if (!(await sync.qrActive(invite.token))) {
                        if (!current()) return;
                        // The phone retires the code and sends its acknowledgement
                        // independently. The poll can win that race. Hide the QR
                        // immediately but allow a delayed confirmation to arrive.
                        image.hidden = true;
                        qr.clear(canvas);
                        invitation = null;
                        closeQr.textContent = 'Close';
                        intro.hidden = true;
                        status.textContent = 'Checking for confirmation from your phone…';
                        poll = setTimeout(() => closed(false), 4500);
                        return;
                    }
                }
                catch { /* Keep showing the time-limited code during a network interruption. */ }
            }
            if (current()) poll = setTimeout(check, 4500);
        }
        poll = setTimeout(check, 3000);
    }

    function clearPicture() {
        clearTimeout(poll);
        subscription?.close();
        subscription = null;
        clearTimeout(expiryTimer);
        expiresAt = 0;
        invitation = null;
        closeQr.textContent = 'Close';
        image.hidden = true;
        qr.clear(canvas);
    }
    async function retire(invite, dismissed) {
        if (!invite || invite.expiresAt <= Date.now()) return;
        const prior = feedback?.textContent;
        try { await sync.cancelQrInvite(invite.token); }
        catch {
            // A delayed response must not overwrite a new pairing or settings action.
            if (dismissed === display && !desktop.open && feedback && feedback.textContent === prior)
                feedback.textContent = cancelWarning;
        }
    }
    function dismiss(revoke) {
        if (!desktop.open) return;
        display++;
        // Start cancellation while the issuing link is still available. A page
        // leaving the foreground can have a scan awaiting confirmation elsewhere.
        if (revoke) void retire(invitation, display);
        clearPicture();
        desktop.close();
    }
    function expired() {
        clearPicture();
        status.textContent = 'This QR code has expired. Generate a new one to link your phone.';
        retry.hidden = false;
    }
    function generate() {
        const request = ++display;
        void retire(invitation);
        clearPicture();
        if (feedback?.textContent === cancelWarning) feedback.textContent = '';
        closeQr.textContent = 'Cancel QR code';
        retry.hidden = true;
        intro.hidden = false;
        status.textContent = 'Preparing your QR code…';
        if (!desktop.open) desktop.showModal();
        issuing = issuing.then(async () => {
            if (request !== display) return;
            const id = app()?.currentTool?.id;
            const tasks = window.AmrTasks;
            const selected = window.AmrComparisons?.supportsTasks(id) ? tasks?.key(id) : null;
            if (!sync.state().linked) await sync.create();
            if (request !== display) return;
            const invite = await sync.createQrInvite();
            if (request !== display || !desktop.open) return void retire(invite);
            invitation = invite;
            // Only saved tasks can travel. The hint is different for every invitation.
            const hint = selected && sync.qrTaskHint ?
                await sync.qrTaskHint(invite.token,id,selected).catch(() => '') : '';
            const suffix = /^[a-z0-9_-]{1,48}$/i.test(id || '') ? '~' + id + (hint ? '~' + hint : '') : '';
            if (request !== display) return;
            await qr.draw(canvas, invite.url + suffix);
            if (request !== display) { qr.clear(canvas); return; }
            expiresAt = invite.expiresAt;
            if (expiresAt <= Date.now()) { expired(); return; }
            image.hidden = false;
            watch(invite, request);
            status.textContent = 'Single use · Valid until ' + new Date(expiresAt).toLocaleTimeString(undefined, {hour:'numeric',minute:'2-digit'}) +
                '. Keep this open until your phone confirms. If cancellation fails, the code expires 5 minutes after creation.';
            expiryTimer = setTimeout(expired, expiresAt - Date.now());
        }).catch(error => {
            if (request !== display) return;
            void retire(invitation);
            clearPicture();
            status.textContent = error?.message || 'Could not prepare the QR code. Please try again.';
            retry.hidden = false;
        });
    }
    launch.addEventListener('click', generate);
    retry.addEventListener('click', generate);
    closeQr.addEventListener('click', () => dismiss(true));
    desktop.addEventListener('cancel', event => {
        event.preventDefault();
        dismiss(true);
    });
    desktop.addEventListener('close', () => {
        if (desktop.open) return; // A previous close event can arrive after a quick reopen.
        if (invitation) {
            void retire(invitation, ++display);
            clearPicture();
        }
        if (launch.offsetWidth) launch.focus({preventScroll:true});
    });
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && desktop.open && expiresAt && expiresAt <= Date.now()) expired();
    });
    window.addEventListener('amr-sync-scope-change', () => {
        if (invitation || expiresAt) dismiss(false);
    });

    function finish(title, message, tool) {
        heading.textContent = title;
        description.hidden = confirm.hidden = cancel.hidden = true;
        done.hidden = false;
        resumeTool = tool;
        done.textContent = tool ? 'Continue ' + tool.label : 'Open toolkit';
        browse.hidden = !tool;
        phoneStatus.textContent = message;
        scan.forget();
        done.focus({preventScroll:true});
    }
    function present() {
        const next = scan.read();
        if (!next || joining) return;
        dismiss(false);
        if (!phone.open) phone.showModal();
        activeScan = next;
        resumeTool = resumeTask = null;
        browse.hidden = true;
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
            if (!result.alreadyLinked) window.dispatchEvent(new Event('amr-device-linked'));
            acknowledge(attempt.token).catch(() => {});
            const tool = toolById(attempt.tool);
            let task = null;
            if (tool && attempt.hint && sync.qrTaskHint) {
                if (result.alreadyLinked) await sync.refresh().catch(() => {});
                const rows = window.AmrResultMemory.all().filter(r => r.snapshot.tool === tool.id);
                const matches = await Promise.all(rows.map(async ({snapshot:s}) =>
                    (await sync.qrTaskHint(attempt.token,tool.id,s.taskKey).catch(() => '')) === attempt.hint ?
                        s.taskKey : null));
                task = matches.find(Boolean);
            }
            if (scan.read() === attempt) {
                resumeTask = task;
                const message = task ? 'Continue with ' + window.AmrTasks.label(tool.id,task) + ' on this phone.' :
                    attempt.hint ? 'Check the selected task before your next run. The desktop task is not available here yet.' :
                    result.phase === 'synced' ? 'Amr can now compare your results across both devices.' : 'Amr will sync your saved results when the connection is ready.';
                finish(result.alreadyLinked ? 'Already linked' : 'Your phone is linked', message, tool);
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
    function leave(tool) {
        phone.close();
        const view = app();
        if (view?.showLanding) view.enterApp();
        if (tool) {
            if (resumeTask && window.AmrResultMemory?.get(tool.id,resumeTask)) window.AmrTasks?.select(tool.id,resumeTask);
            view?.resumeById(tool.id);
        }
        else view?.navigateToSection?.('forge');
    }
    done.addEventListener('click', () => leave(resumeTool));
    browse.addEventListener('click', () => leave(null));
    window.addEventListener('amr-qr-scanned', present);
    window.addEventListener('pageshow', () => { if (!phone.open) present(); });
    window.addEventListener('pagehide', () => dismiss(false));
    present();
})();
