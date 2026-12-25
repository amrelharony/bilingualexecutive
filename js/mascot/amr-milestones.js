/* Keep the Office shelf accurate independently of whether a gesture plays.
   The form, quiz and reader already provide their own inline feedback. */
(() => {
    'use strict';
    const shell = document.querySelector('.app-shell');
    if (!shell) return;
    const storage = window.safeStorage;
    const visitKey = 'amr-visit-v1';
    // Retire the old cross-task improvement timestamp.
    if (storage?.get('amr-last-gain-v1')) storage.remove?.('amr-last-gain-v1');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const mode = () => window.AmrLife?.mode || 'balanced';
    const discover = pose => window.AmrOffice?.discover(pose);
    let app, timer, entered = false, seenAt = 0;
    const onOverview = () => app && !app.showLanding && !app.activeChapterId && !app.viewer?.active &&
        !app.vipTerminal?.active && !app.imageViewer?.active && ['ebook','book','academy'].includes(app.viewMode);
    const available = () => onOverview() && !document.hidden && !reduced.matches &&
        !document.body.classList.contains('zen-mode') && !document.querySelector('dialog[open]') &&
        document.querySelector('[data-amr-page-toggle]')?.getAttribute('aria-pressed') !== 'false' &&
        !document.activeElement?.matches('input,textarea,select,[role=slider],[role=textbox],[contenteditable=true]') &&
        !window.AmrStage?.busy() && !window.AmrLife?.cautious?.();
    function cancel() {
        clearTimeout(timer);
        timer = null;
    }
    // Allow one short acknowledgement on the same overview only. A missed
    // acknowledgement never plays after a dialog, a task change or a scroll.
    function show(pose, caption, priority, duration) {
        cancel();
        const style = mode(), route = app.viewMode;
        if (!available() || (style !== 'playful' && (style !== 'balanced' || priority < 3))) return;
        timer = setTimeout(() => {
            timer = null;
            if (mode() === style && app.viewMode === route && available())
                window.AmrLife?.offer(pose, {priority, caption, duration});
        }, 180);
    }
    for (const event of ['pointerdown','keydown','input','scroll','focusin'])
        document.addEventListener(event, cancel, {capture:true,passive:true});
    for (const event of ['amr-mode-change','amr-task-changing','amr-sync-scope-change','pagehide'])
        window.addEventListener(event, cancel);
    reduced.addEventListener('change', cancel);
    window.addEventListener('amr-pose-change', ({detail}) => {
        if (detail?.pose?.startsWith('tool-') || ['thinking','cheer','reading'].includes(detail?.pose)) cancel();
    });

    function markVisit() {
        if (!entered) return;
        seenAt = Date.now();
        storage?.set(visitKey, String(seenAt));
    }
    function greet() {
        const prior = Math.max(seenAt, Number(storage?.get(visitKey)) || 0);
        const away = Date.now() - prior;
        markVisit();
        const run=window.AmrAwareness?.visit?.();
        if (mode() !== 'playful' || !onOverview() || window.AmrRest?.active) return;
        if (run===3 || run===7) show('delight',run+' days in a row.',2,1850);
        else if (!prior) show('welcome', 'Tap Amr to find a chapter or tool.', 2, 1200);
        else if (away >= 1800000) show('welcome-back', '', 2, 1100);
    }
    document.addEventListener('visibilitychange', () => {
        cancel();
        if (document.hidden) markVisit();
        else if (entered) greet();
        else if (app && !app.showLanding) { entered = true; greet(); }
    });

    function observe() {
        const alpine = window.Alpine;
        app = alpine.$data(shell);
        let completed, active, route;
        alpine.effect(() => {
            const next = [app.viewMode, app.activeChapterId, app.currentTab, app.showLanding,
                app.viewer?.active, app.vipTerminal?.active, app.imageViewer?.active].join('/');
            if (route !== next) cancel();
            route = next;
            if (!entered && !app.showLanding && !document.hidden) {
                entered = true;
                greet();
            }
        });
        alpine.effect(() => {
            const rows = app.metroMap.flatMap(part => part.chapters);
            const finished = new Set(rows.filter(ch => ch.status === 'completed').map(ch => ch.id));
            const count = finished.size;
            const previous = active;
            const earned = previous && finished.has(previous) && !completed.has(previous) && count === completed.size + 1;
            active = app.activeChapterId;
            completed = finished;
            if (!earned) return;
            const last = count === rows.length;
            if (count === 1) discover('first-chapter');
            if (last) discover(window.AmrStudio ? 'graduate-ten' : 'graduate');
            else if (window.AmrStudio && count % 2 === 0) discover('climb-progress');
            // Give a required-access message the entire feedback slot.
            const next = rows[rows.findIndex(row=>row.id===previous) + 1];
            if (next?.vip && !app.isVipMode) return;
            // Closing a completed chapter returns to its Academy overview.
            alpine.nextTick(() => {
                if (app.viewMode !== 'academy' || !onOverview() || completed.size !== count) return;
                const playful = mode() === 'playful';
                const pose = playful && last ? (window.AmrStudio ? 'graduate-ten' : 'graduate') :
                    playful && count === 1 ? 'first-chapter' : 'chapter-done';
                show(pose, count + ' of ' + rows.length + ' chapters complete.', 3, playful ? 1600 : 950);
            });
        });
    }
    if (shell._x_dataStack) observe();
    else document.addEventListener('alpine:initialized', observe, {once:true});

    // The active tool already explains its result and any comparison. Keep
    // its prop and verdict uninterrupted, including warnings or trade-offs.
    let fiveSeen = false;
    function onResult() {
        if (fiveSeen) return;
        const run = window.AmrToolActivity?.lastOutcome();
        if (!run?.persisted || run.historical || run.preview || !run.savedAt || !run.taskKey) return;
        const memory = window.AmrResultMemory;
        const record = memory?.get(run.tool, run.taskKey);
        if (!record || record.savedAt !== run.savedAt || record.runId !== run.runId ||
            record.previousAt !== run.previousAt || record.snapshot.kind === 'decision') return;
        const completed = memory.all().filter(row => row.persisted !== false && row.snapshot.kind !== 'decision');
        if (new Set(completed.map(row => row.snapshot.tool)).size >= 5) {
            discover('five-tools');
            fiveSeen = true;
        }
    }
    window.addEventListener('amr-result-memory-change', onResult);
    window.addEventListener('amr-sync-scope-change', () => { fiveSeen = false; });
    document.querySelector('[data-amr-sync-clear]')?.addEventListener('click', () => {
        if (!window.AmrMemorySync?.state().linked) fiveSeen = false;
    });
    // A confirmed link earns the discovery even in Quiet. The link screen
    // owns confirmation. A stored result in a linked vault isn't a transfer.
    let joining = false;
    function confirmLink() {
        if (window.AmrMemorySync?.state().linked) discover('device-transfer');
    }
    window.addEventListener('amr-device-linked', confirmLink);
    document.addEventListener('submit', event => {
        if (event.target.matches?.('[data-amr-sync-join-form]'))
            joining = window.AmrMemorySync?.state().phase === 'connecting';
    });
    window.addEventListener('amr-sync-state', () => {
        const state = window.AmrMemorySync.state();
        if (joining && state.linked) confirmLink();
        if (state.phase !== 'connecting') joining = false;
    });
})();
