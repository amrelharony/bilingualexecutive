/* Only loaded for the opt-in phone check. Read the same state the avatar
   renders. No sensor recording, analytics events or automatic audio. */
(() => {
    'use strict';
    const panel = document.getElementById('amr-phone-check');
    if (!panel) return;
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = 'assets/amr-phone-check.css?v=phone-1';
    document.head.appendChild(style);

    function start() {
        const tilt = panel.querySelector('[data-amr-tilt]');
        const figure = document.querySelector('.amr-page-figure');
        const tool = 'dataswamp';
        const section = panel.closest('.radar-tool');
        panel.insertAdjacentHTML('beforeend', `
            <header><strong>Amr phone check</strong><button type="button" data-dismiss>Done</button></header>
            <div class="amr-check-actions"><button type="button" data-voice>Test voice</button></div>
            <p data-signal role="status"></p>
            <div class="amr-check-lean" hidden aria-hidden="true">
                <span>Left</span><i></i><span>Right</span>
            </div>
            <p data-check-voice>Open Test voice and tap Listen in the chat.</p>
            <div data-check-sync hidden>
                <p role="status"></p>
                <button type="button" data-refresh>Sync now</button>
                <p data-save-tip>Example values stay in preview. Tap Confirm values for history above Diagnose Swamp to save and sync them.</p>
                <button type="button" data-show-run>Review and run</button>
            </div>`);
        const find = s => panel.querySelector(s);
        const actions = find('.amr-check-actions');
        actions.prepend(tilt);
        const status = find('[data-signal]');
        const bar = find('.amr-check-lean');
        const sync = find('[data-check-sync]');
        const voice = find('[data-voice]');
        let left = false, right = false, direction = 0;
        const statuses = {
            off: 'Tap Enable tilt. Hold still for a moment, then lean left and right.',
            blocked: 'Motion access was blocked. Check this site’s motion permission, then retry.',
            unavailable: 'This browser has no usable tilt signal. Try opening this page directly in Chrome or Safari.',
            requesting: 'Waiting for permission to use the motion sensor.',
            listening: 'Keep the phone still for a moment while Amr gets his bearings.',
            motion: 'Movement detected, but tilt readings are missing.',
            paused: 'Tilt is paused. Close the chat and check that Amr is visible and motion is enabled.',
            armed: 'Close any open menu or chat to start tilt.'
        };
        function updateTilt() {
            const state = tilt.dataset.tiltState || 'off';
            const active = !tilt.hidden && (state === 'ready' || state === 'gravity');
            if (state === 'off') { left = right = false; direction = 0; }
            bar.hidden = !active;
            let text;
            if (tilt.hidden) text = 'Open this link on a phone to try tilt.';
            else if (active) {
                if (direction < -.22) left = true;
                if (direction > .22) right = true;
                text = left && right ? (window.AmrLife?.mode === 'playful' ?
                    'Both directions work. Close the tool to try a gentle twist or shake.' :
                    'Both directions work. Choose Use Playful in Settings to try gestures outside tools.') :
                    left ? 'Left detected. Now lean right.' : right ? 'Right detected. Now lean left.' :
                    'Tilt is ready. Slowly lean your phone left, then right.';
            } else text = statuses[state] || tilt.innerText;
            if (text && text !== status.textContent) status.textContent = text;
        }
        function lean() {
            const x = Number(figure?.style.getPropertyValue('--amr-tilt-x')) || 0;
            if (x === direction) return;
            direction = x;
            bar.style.setProperty('--lean', String(x));
            updateTilt();
        }
        const buttonObserver = new MutationObserver(updateTilt);
        buttonObserver.observe(tilt, {attributes:true, attributeFilter:['data-tilt-state','hidden']});
        const motion = new MutationObserver(lean);
        if (figure) motion.observe(figure, {attributes:true, attributeFilter:['style']});
        voice.addEventListener('click', () => window.openAmr(voice, 'check-voice'));
        const events = ['amr-sync-state','amr-task-changed','amr-sync-scope-change','amr-result-memory-change'];
        function showSync() {
            const state = window.AmrMemorySync?.state();
            sync.hidden = !state?.linked;
            if (!state?.linked) { sync.querySelector('p').textContent = ''; return; }
            const task = window.AmrTasks?.key(tool);
            const score = window.AmrResultMemory?.get(tool,task)?.snapshot.metric?.value;
            const value = Number.isFinite(score) ? 'Saved score ' + score + '/5' : 'No score for this task yet';
            const waiting = state.phase === 'syncing';
            const phase = waiting ? 'Syncing' : state.phase === 'synced' ? 'Synced' : 'Waiting to sync';
            sync.querySelector('[data-refresh]').disabled = waiting;
            const line = phase + ' · ' + value;
            if (sync.querySelector('p').textContent !== line) sync.querySelector('p').textContent = line;
        }
        const review = section.querySelector('.run-review');
        function updateHint() {
            const personal = review?.dataset.personal === 'true';
            const tip = find('[data-save-tip]');
            const text = personal ? 'Your next run will be saved and synced. You can switch to preview before running.' :
                'To sync a new score, tap Confirm values for history, then Diagnose Swamp. Otherwise this run stays in preview.';
            if (tip.textContent !== text) tip.textContent = text;
        }
        const changes = new MutationObserver(updateHint);
        if (review) changes.observe(review,{attributes:true,attributeFilter:['data-personal']});
        updateHint();
        sync.querySelector('[data-show-run]').addEventListener('click', () => {
            const run = section.querySelector('[data-radar-run]');
            const target = section.querySelector('.run-review[data-personal="false"] button') || run;
            target?.scrollIntoView({block:'center'});
            target?.focus({preventScroll:true});
        });
        sync.querySelector('[data-refresh]').addEventListener('click', async () => {
            try { await window.AmrMemorySync.refresh(); showSync(); }
            catch { sync.querySelector('p').textContent = 'Could not sync. Check your connection and retry.'; }
        });
        events.forEach(name => window.addEventListener(name,showSync));
        find('[data-dismiss]').addEventListener('click', () => {
            buttonObserver.disconnect();
            changes.disconnect();
            motion.disconnect();
            events.forEach(name => window.removeEventListener(name,showSync));
            const url = new URL(location.href);
            url.searchParams.delete('amr-check');
            history.replaceState(history.state,'',url);
            panel.hidden = true;
            section.querySelector('.amr-task-switch')?.focus({preventScroll:true});
        });
        updateTilt();
        showSync();
        panel.hidden = false;
    }
    // Alpine creates the tool lazily, including after a scanned invite
    // is accepted. Bind the original button before moving it into the tool.
    function mount() {
        const heading = document.querySelector('[x-data="dataSwampComponent"] h2');
        if (!heading) return;
        observer.disconnect();
        heading.after(panel);
        start();
    }
    const observer = new MutationObserver(mount);
    observer.observe(document.getElementById('app-content') || document.body, {childList:true,subtree:true});
    mount();
})();
