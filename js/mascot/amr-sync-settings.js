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
    const recent = document.getElementById('amr-recent-settings');
    const list = document.getElementById('recent-results-list');
    function renderRecent() {
        if (!recent.open) list.replaceChildren();
        const app = window.Alpine?.$data(document.querySelector('.app-shell'));
        if (!app) return;
        const tools = new Map(Object.values(app.tools).flat().map(tool => [tool.id,tool.label]));
        const runs = (window.AmrResultMemory?.all() || []).filter(r => tools.has(r.snapshot.tool))
            .sort((a,b) => b.savedAt-a.savedAt);
        const quick=document.querySelector('[data-open-last]');
        if (quick) {
            const last=runs[0]?.snapshot;
            quick.hidden=!last;
            quick.parentElement?.classList.toggle('has-last-result', !!last && app.resumeTool?.id===last.tool);
            if (last) {
                const name=window.AmrTasks?.label(last.tool,last.taskKey);
                quick.querySelector('strong').textContent=tools.get(last.tool)+(name?' · '+name:'');
                quick.onclick=()=>{
                    if(name&&!window.AmrTasks.select(last.tool,last.taskKey)) {
                        window._toast?.('Wait for the current calculation to finish.','warn');
                        return;
                    }
                    app.resumeById(last.tool);
                };
            } else quick.onclick=null;
        }
        if(!recent.open)return;
        const summary = document.createElement('p');
        summary.textContent = runs.length ? 'Latest result per task · ' + (sync?.state().linked ? 'Linked history' : 'This browser') :
            'No saved results yet. Run a tool with your own values to start a history.';
        const fragment = document.createDocumentFragment();
        fragment.append(summary);
        for (const {snapshot,savedAt,comparison,persisted} of runs) {
            const row = document.createElement('details');
            const label = document.createElement('summary');
            const taskLabel = window.AmrTasks?.label(snapshot.tool,snapshot.taskKey);
            label.textContent = tools.get(snapshot.tool) + (taskLabel ? ' · '+taskLabel : '');
            const time = document.createElement('time');
            time.dateTime = new Date(savedAt).toISOString();
            time.textContent = new Date(savedAt).toLocaleString(undefined,{dateStyle:'medium', timeStyle:'short'}) +
                (persisted === false ? ' · This visit only' : '');
            label.append(time);
            const description = document.createElement('p');
            description.textContent = comparison?.summary || snapshot.caption;
            const open = document.createElement('button');
            open.type = 'button';
            open.textContent = 'Open tool';
            open.addEventListener('click', () => {
                if (taskLabel && !window.AmrTasks.select(snapshot.tool,snapshot.taskKey)) {
                    description.textContent='Let the current calculation finish and try again.';
                    return;
                }
                document.querySelector('.app-options-toggle').click();
                if (app.currentTab !== snapshot.tool) app.resumeById(snapshot.tool);
                else document.getElementById('active-tool-name')?.focus();
            });
            row.append(label,description,open);
            fragment.append(row);
        }
        list.replaceChildren(fragment);
    }
    recent.addEventListener('toggle', renderRecent);
    window.addEventListener('pageshow',renderRecent);
    renderRecent();
    window.addEventListener('amr-sync-scope-change', renderRecent);
    window.addEventListener('amr-result-memory-change', renderRecent);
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
        control('retry').hidden = !linked;
        if (!linked) reveal = false;
        sharing.hidden = !linked || !reveal;
        code.value = sharing.hidden ? '' : state.code;
        control('reveal').textContent = reveal ? 'Hide private code' : 'Show private code';
        control('reveal').setAttribute('aria-expanded', String(reveal));
        control('confirmation').hidden = !confirmClear;
        control('clear').hidden = confirmClear;
        control('clear').textContent = linked ? 'Clear linked history…' : 'Clear saved results…';
        control('confirm-message').textContent = linked ?
            'Clear linked results and their calculator history across all paired devices when they sync? Unlinked histories stay intact.' :
            'Clear Amr’s saved results and calculator histories on this browser, including earlier scores? Your journal and Academy progress stay intact.';
        control('confirm-clear').textContent = linked ? 'Clear linked results' : 'Clear results';
        for (const button of panel.querySelectorAll('button')) button.disabled = busy;
        control('retry').disabled = busy || state.phase === 'syncing';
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
        confirmClear = true;
        render();
        control('cancel').focus();
    });
    control('cancel').addEventListener('click', () => {
        confirmClear = false;
        render();
        control('clear').focus();
    });
    control('confirm-clear').addEventListener('click', () => act(async () => {
        if (!confirmClear) return;
        const linked=sync?.state().linked;
        confirmClear = false;
        if (linked) {
            await sync.clear();
            feedback.textContent = 'Linked results and calculator history cleared.';
        } else {
            feedback.textContent = window.AmrToolActivity?.clearSavedResults() ?
                'Saved results and calculator history cleared.' : 'Some results could not be cleared. Check this browser’s storage permissions.';
        }
    }));
    panel.addEventListener('toggle', () => {
        if (!panel.open) {
            reveal = confirmClear = false;
            entry.value = '';
            feedback.textContent = '';
        }
        render();
    });
    window.addEventListener('amr-sync-scope-change',()=>{
        confirmClear=false;
        reveal=false;
        render();
    });
    window.addEventListener('amr-sync-state', render);
    render();
})();
