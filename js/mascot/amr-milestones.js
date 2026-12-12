/* Observe the existing Academy and committed receipts. Never read note text,
   selected passages, quiz answers, pair codes or individual form values. */
(() => {
    'use strict';
    const shell = document.querySelector('.app-shell');
    if (!shell) return;
    const storage = window.safeStorage;
    const visitKey = 'amr-visit-v1';
    const gainKey = 'amr-last-gain-v1';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const disabled = () => document.hidden || reduced.matches || window.AmrLife?.mode === 'quiet'
        || document.body.classList.contains('zen-mode')
        || document.querySelector('[data-amr-page-toggle]')?.getAttribute('aria-pressed') === 'false';
    const typing = () => document.activeElement?.matches('input,textarea,[contenteditable=true]');
    // A marker lives only as long as the mounted form, and never leaves
    // this tab. It doesn't claim that a draft has been saved or restored.
    const unfinished = new Set();
    let pending, timer;
    function forget() {
        clearTimeout(timer);
        pending = null;
    }
    function play() {
        if (!pending) return;
        if (disabled() || typing() || Date.now() > pending.until) return forget();
        // Don't cut off an explanation or an ongoing tool demonstration.
        if (document.querySelector('dialog[open]') ||
            ['tool-result','cheer','thinking'].includes(window.AmrPose?.current?.pose)) return;
        const cue = pending;
        forget();
        if (cue.valid()) window.AmrLife?.offer(cue.pose, {priority:cue.priority, caption:cue.caption});
    }
    function offer(pose, priority, caption = '', valid = () => true) {
        if (disabled() || (pending && pending.until > Date.now() && pending.priority > priority)) return;
        forget();
        pending = {pose, priority, caption, valid, until:Date.now() + (priority >= 3 ? 7200 : 2000)};
        timer = setTimeout(play, 180);
    }
    function resume() {
        if (!pending) return;
        clearTimeout(timer);
        timer = setTimeout(play, 180);
    }
    window.addEventListener('amr-pose-change', event => {
        const {pose,activity} = event.detail;
        if (pose === 'tool-input' && ['start','work','edit'].includes(activity?.phase)) unfinished.add(activity.tool);
        if (pose === 'tool-result' && activity) unfinished.delete(activity.tool);
        if (pose === 'tool-input' || activity?.tone==='caution' || activity?.phase==='worse') forget();
        else resume();
    });
    document.addEventListener('input', forget, true);
    document.addEventListener('close', resume, true);

    // The page figure is hidden while a native dialog is open. Use only a
    // clear gap beside the heading. Do not resize labels, add focus stops,
    // cover text, or attach a second interactive mascot to the dialog.
    let badge, badgeTimer, onReaderExit;
    function removeBadge() {
        clearTimeout(badgeTimer);
        if (!badge) return;
        window.AmrArt?.cancel(badge);
        badge.remove();
        badge = null;
    }
    function badgeFor(id, pose) {
        removeBadge();
        if (disabled() || window.AmrLife?.mode === 'professional' || !window.AmrArt) return;
        const dialog = document.getElementById(id);
        const header = dialog?.open && dialog.querySelector('header');
        if (!header || document.getElementById('amr-page-companion')?.hidden === false) return;
        const [title, ...controls] = [...header.children].map(el => el.getBoundingClientRect());
        const bounds = header.getBoundingClientRect();
        const edge = Math.min(bounds.right, ...controls.filter(r => r.width).map(r => r.left));
        if (!title?.width || edge - title.right < 52 || bounds.height < 50) {
            // Narrow phone or full-screen reader. Wait for the reading
            // surface to close instead of squeezing a figure into it.
            if (id === 'document-reader') onReaderExit = pose;
            return;
        }
        onReaderExit = null;
        badge = document.createElement('span');
        badge.className = 'amr-study-sprite';
        badge.setAttribute('aria-hidden','true');
        badge.style.left = Math.round(title.right - bounds.left + 8) + 'px';
        badge.style.top = Math.max(0, Math.min(bounds.height - 48, title.top + title.height/2 - bounds.top - 24)) + 'px';
        header.append(badge);
        window.AmrArt.paint(badge, pose);
        badgeTimer = setTimeout(removeBadge, 1850);
    }
    window.addEventListener('resize', removeBadge);
    document.addEventListener('close', event => {
        removeBadge();
        if (event.target?.id === 'document-reader' && onReaderExit) {
            offer(onReaderExit, 2);
            onReaderExit = null;
        }
    }, true);
    document.fonts?.addEventListener('loadingdone', removeBadge);
    reduced.addEventListener('change', () => { removeBadge(); forget(); });

    let entered = false, seenAt = 0;
    function markVisit() {
        if (!entered) return;
        seenAt = Date.now();
        storage?.set(visitKey, String(seenAt));
    }
    function greet() {
        // Retain the session clock in memory if storage is unavailable.
        const prior = Math.max(seenAt, Number(storage?.get(visitKey)) || 0);
        const away = Date.now() - prior;
        if (!prior) offer('welcome', 2, 'I’m Amr. Tap me to ask a question.');
        else if (away >= 3 * 86400000) offer('retrieve-folder', 2, 'Welcome back. Ready to pick up where you left off?');
        else if (away >= 1800000) offer('welcome-back', 2, 'Welcome back!');
        markVisit();
    }
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { markVisit(); removeBadge(); forget(); }
        else if (entered) greet();
    });

    function observe() {
        const alpine = window.Alpine;
        const app = alpine.$data(shell);
        const academy = alpine.store('academy');
        let chapter, tool, completed, bookmarks, quiz, notes, page, pageTimer;
        document.addEventListener('reset', () => unfinished.delete(tool), true);
        document.addEventListener('click', event => {
            if (!unfinished.has(tool)) return;
            const button = event.target.closest?.('button');
            if (!button || !button.closest('[x-show^="currentTab ==="]')) return;
            if (button.matches('[type=reset],[data-radar-run],[data-forge-run],[data-amr-run]') ||
                /reset|restart|clear/i.test(button.getAttribute('@click') || '')) unfinished.delete(tool);
        }, true);
        alpine.effect(() => {
            if (app.showLanding) return;
            const nextChapter = app.viewMode === 'academy' && app.activeChapterId;
            const nextTool = app.viewMode === 'tools' && app.currentTab !== 'dashboard' && app.currentTab;
            const opened = !entered;
            entered = true;
            if (opened && !document.hidden) greet();
            if (!opened && (nextChapter !== chapter || nextTool !== tool)) {
                // A QR continuation may open the app, close the pairing
                // sheet and then mount its source tool in separate turns.
                if (pending?.pose !== 'device-transfer' || pending.priority !== 4) forget();
                if (nextChapter) offer(academy.isBookmarked(nextChapter) ? 'retrieve-bookmark' : 'turn-page', 2);
                if (unfinished.has(nextTool)) {
                    offer('retrieve-folder', 2, 'Check the inputs before continuing.');
                } else if (nextTool) {
                    const record = window.AmrResultMemory?.latest(nextTool);
                    if (record?.persisted !== false && record?.snapshot && record.snapshot.kind !== 'decision') {
                        offer(record.runId && window.AmrMemorySync?.state().linked ? 'device-transfer' : 'retrieve-folder', 2,
                            'I have a previous result for this tool.');
                    } else if (tool && window.AmrCharacter) offer('change-tools', 2);
                }
            }
            chapter = nextChapter;
            tool = nextTool;
        });
        alpine.effect(() => {
            const rows = app.metroMap.flatMap(part => part.chapters);
            const count = rows.filter(ch => ch.status === 'completed').length;
            // Completion also closes the chapter. Wait for that navigation
            // to settle so its cleanup cannot discard the achievement.
            if (count > completed) alpine.nextTick(() => {
                if (app.viewMode !== 'academy' || app.activeChapterId) return;
                if (count === rows.length) offer(window.AmrStudio?'graduate-ten':'graduate', 4, 'You’ve completed every chapter!');
                else if (window.AmrStudio && count % 2 === 0) offer('climb-progress', 3, count + ' of ' + rows.length + ' chapters complete.');
                else if (count === 1) offer('first-chapter', 4, 'Your first chapter is complete.');
                else offer('chapter-done', 3, count + ' of ' + rows.length + ' chapters complete.');
            });
            completed = count;
        });
        alpine.effect(() => {
            const count = academy.bookmarks.length + app.savedToolIds.length;
            if (count > bookmarks) offer('bookmark', 2);
            bookmarks = count;
        });
        alpine.effect(() => {
            const now = academy.quiz;
            if (now.active && now.answered && !quiz?.answered) {
                alpine.nextTick(() => { if (now.active && now.answered) badgeFor('study-quiz','mark-quiz'); });
            }
            if (quiz?.active && !now.active && quiz.score !== null) {
                if (quiz.passed) offer('quiz-passed', 3, 'Quiz passed. Well done!');
                else offer('quiz-review', 3, 'Revisit the chapter and try again when you’re ready.');
            }
            quiz = {active:now.active, answered:now.answered, score:now.score, passed:now.passed};
        });
        alpine.effect(() => {
            const draft = academy.notes;
            if (notes && !draft.active && !draft.error && draft.status === 'Saved on this device') {
                offer('note-saved', 2, 'Your notes are saved on this device.');
            }
            notes = draft.active;
        });
        alpine.effect(() => {
            const next = app.viewer?.active && app.viewer.type === 'pdf' &&
                !app.viewer.loading && !app.viewer.error && app.pdfState.pageNum;
            clearTimeout(pageTimer);
            if (page && next && next !== page) {
                pageTimer = setTimeout(() => badgeFor('document-reader','turn-page'), 220);
            }
            page = next;
        });
        let selectionTimer, lastHighlight = 0;
        document.addEventListener('selectionchange', () => {
            clearTimeout(selectionTimer);
            if (disabled() || typing() || (!chapter && !page) || Date.now() - lastHighlight < 6000) return;
            selectionTimer = setTimeout(() => {
                const selection = document.getSelection();
                if (!selection || selection.isCollapsed) return;
                const parent = selection.anchorNode?.parentElement;
                if (page && parent?.closest('#reader-page-text')) badgeFor('document-reader','highlight');
                else if (chapter && parent?.closest('#chapter-detail')) offer('highlight', 2);
                else return;
                lastHighlight = Date.now();
            }, 400);
        });
    }
    if (shell._x_dataStack) observe();
    else document.addEventListener('alpine:initialized', observe, {once:true});

    // Use saved receipts for the count. A preview, a decision midway through
    // a simulation or a duplicate storage notification never earns a milestone.
    let lastRun, fiveSeen = false;
    function onResult() {
        const run = window.AmrToolActivity?.lastOutcome();
        if (run && !run.historical) unfinished.delete(run.tool);
        if (!run?.persisted || run.historical || run.preview || !run.savedAt || !run.taskKey) return;
        const memory = window.AmrResultMemory;
        const sameReceipt = () => {
            const receipt = memory?.get(run.tool, run.taskKey);
            return receipt?.savedAt === run.savedAt && receipt.runId === run.runId &&
                receipt.previousAt === run.previousAt && receipt.snapshot.kind !== 'decision';
        };
        const key = run.runId || [run.tool,run.taskKey,run.savedAt].join('/');
        if (key === lastRun || !sameReceipt()) return;
        lastRun = key;
        if (run.tone==='caution' || run.phase==='worse' || memory.get(run.tool,run.taskKey)?.snapshot.tone==='caution') {
            forget();
            storage?.remove(gainKey);
            return;
        }
        if (!fiveSeen && !run.previousAt) {
            const completed = memory.all().filter(r => r.persisted !== false && r.snapshot.kind !== 'decision');
            const tools = new Set(completed.map(r => r.snapshot.tool));
            fiveSeen = tools.size >= 5;
            if (tools.size === 5 && completed.filter(r => r.snapshot.tool === run.tool).length === 1) {
                offer('five-tools', 4, 'You’ve completed five different tools.', sameReceipt);
            }
        }
        // previousAt is assigned by the comparison engine only for the same
        // task. The only extra saved signal is the time of the last gain.
        if (run.phase === 'improved' && run.previousAt && !run.repeated) {
            if (Number(storage?.get(gainKey)) === run.previousAt) {
                offer('progress-chart', 3, 'This measure improved two runs in a row.', sameReceipt);
            }
            storage?.set(gainKey, String(run.savedAt));
        }
    }
    window.addEventListener('amr-result-memory-change', onResult);
    function resetProgress() {
        forget();
        unfinished.clear();
        fiveSeen = false;
        lastRun = null;
        storage?.remove(gainKey);
    }
    window.addEventListener('amr-sync-scope-change', resetProgress);
    document.querySelector('[data-amr-sync-clear]')?.addEventListener('click', () => {
        if (!window.AmrMemorySync?.state().linked) resetProgress();
    });
    // A generated, expired or merely dismissed QR invitation is not a link.
    let transfer = false, joining = false;
    function showTransfer() {
        if (!transfer || document.querySelector('dialog[open]')) return;
        transfer = false;
        const linked = () => window.AmrMemorySync?.state().linked;
        if (linked()) offer('device-transfer', 4, 'This device is linked.', linked);
    }
    window.addEventListener('amr-device-linked', () => { transfer = true; showTransfer(); });
    document.addEventListener('submit', event => {
        if (event.target.matches?.('[data-amr-sync-join-form]')) {
            joining = window.AmrMemorySync?.state().phase === 'connecting';
        }
    });
    window.addEventListener('amr-sync-state', () => {
        const state = window.AmrMemorySync.state();
        if (joining && state.linked) {
            transfer = true;
            showTransfer();
        }
        if (state.phase !== 'connecting') joining = false;
        if (!state.linked) transfer = false;
    });
    document.addEventListener('close', showTransfer, true);
})();
