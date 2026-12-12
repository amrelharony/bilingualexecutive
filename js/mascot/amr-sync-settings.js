/* Controls for linking the same private result history on another device. */
(() => {
    'use strict';
    const panel = document.getElementById('amr-memory-settings');
    if (!panel) return;
    const control = name => panel.querySelector('[data-amr-sync-' + name + ']');
    const sync = window.AmrMemorySync;
    const feedback = control('feedback');
    const entry = control('join-input');
    const code = control('code');
    const sharing = document.getElementById('amr-link-sharing');
    let busy = false, reveal = false, confirmClear = false;

    function render() {
        const state = sync?.state() || { linked:false };
        const linked = state.linked;
        control('local').hidden = linked;
        control('linked').hidden = !linked;
        let status = 'This device is linked.';
        if (state.phase === 'pending') status = state.error || 'Waiting to sync. Your results are saved on this device.';
        if (state.phase === 'error') status = state.error || 'Sync could not finish. Try again when you’re online.';
        if (state.phase === 'syncing' || state.phase === 'connecting') status = 'Syncing your results…';
        if (state.phase === 'synced' && state.lastSyncedAt) {
            const time = new Date(state.lastSyncedAt);
            if (Number.isFinite(time.getTime())) status = 'Last synced ' + time.toLocaleString(undefined, {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) + '.';
        }
        if (control('status').textContent !== status) control('status').textContent = status;
        control('retry').hidden = !['pending','error'].includes(state.phase);
        if (!linked) { reveal = false; confirmClear = false; }
        sharing.hidden = !linked || !reveal;
        code.value = sharing.hidden ? '' : state.code;
        control('reveal').textContent = reveal ? 'Hide private code' : 'Show private code';
        control('reveal').setAttribute('aria-expanded', String(reveal));
        control('confirmation').hidden = !confirmClear;
        control('clear').hidden = confirmClear;
        control('clear').textContent = linked ? 'Clear linked history…' : 'Clear saved results';
        for (const button of panel.querySelectorAll('button')) button.disabled = busy;
        entry.disabled = busy;
        if (!sync) {
            control('create').disabled = control('join').disabled = true;
            feedback.textContent = 'Device sync could not load. Reopen the app to try again.';
        }
    }

    async function act(work) {
        if (busy) return;
        busy = true;
        feedback.textContent = '';
        render();
        try { await work(); }
        catch (error) { feedback.textContent = error?.message || 'Could not finish. Please try again.'; }
        finally { busy = false; render(); }
    }

    control('create').addEventListener('click', () => act(async () => {
        await sync.create();
        reveal = panel.open;
        if (panel.open) feedback.textContent = 'Sync is on. Use your private code on the other device.';
    }));
    control('join-form').addEventListener('submit', event => {
        event.preventDefault();
        act(async () => {
            await sync.join(entry.value.trim());
            entry.value = '';
            feedback.textContent = 'Device linked.';
        });
    });
    control('reveal').addEventListener('click', () => {
        reveal = !reveal;
        feedback.textContent = '';
        render();
    });
    control('copy').addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(code.value);
            feedback.textContent = 'Private code copied.';
        } catch {
            code.focus();
            code.select();
            feedback.textContent = 'Copy the selected code.';
        }
    });
    control('retry').addEventListener('click', () => act(() => sync.refresh()));
    control('disconnect').addEventListener('click', () => act(async () => {
        await sync.disconnect();
        feedback.textContent = 'Device unlinked. You’re back to this browser’s own history.';
    }));
    control('clear').addEventListener('click', () => {
        feedback.textContent = '';
        if (sync?.state().linked) {
            confirmClear = true;
            render();
            control('cancel').focus();
        } else feedback.textContent = window.AmrToolActivity?.clearSavedResults() ? 'Saved results cleared.' : 'This browser could not clear saved results.';
    });
    control('cancel').addEventListener('click', () => {
        confirmClear = false;
        render();
        control('clear').focus();
    });
    control('confirm-clear').addEventListener('click', () => act(async () => {
        await sync.clear();
        confirmClear = false;
        feedback.textContent = 'Linked results cleared.';
    }));
    panel.addEventListener('toggle', () => {
        if (!panel.open) {
            reveal = confirmClear = false;
            entry.value = '';
            feedback.textContent = '';
        }
        render();
    });
    window.addEventListener('amr-sync-state', render);
    render();
})();
