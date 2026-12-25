/* Reactions use committed output. Device memory restores a saved receipt independently of a draft. */
(() => {
    'use strict';
    const shell = document.querySelector('.app-shell');
    if (!shell) return;
    const excluded = 'nav,[role=tablist],.forge-field-guide,.forge-view-switch,.radar-page-picker,.radar-page-moves,.study-segments,[data-forge-display-unit],.run-review,.amr-scenario-open,.amr-task-switch';
    const fields = 'textarea,select,input:not([type=button],[type=submit],[type=reset],[type=hidden],[type=password],[type=file])';
    const choices = '[data-amr-choice],[data-amr-manipulate],[data-sim-choice],[data-sim-option],[role=radio],button[aria-pressed],[role=button][aria-pressed]';
    const acceptsEmpty = new Set(['translator','glossary','library','board']);
    let intent;
    let observer;
    let observeTimer;
    let resultTimer;
    let pendingCue;
    let latest;
    let currentResult;
    const editedPanels = new WeakSet();
    const touched = new WeakSet();
    let finishPending;
    let receiver;
    let observingRoute = false;

    function route() {
        if (!window.Alpine || !shell._x_dataStack) return '';
        const app = Alpine.$data(shell);
        return !app.showLanding && !app.vipTerminal?.active && app.viewMode === 'tools' && app.currentTab !== 'dashboard'
            ? app.currentTab : '';
    }
    function workspace(target, leaving = false) {
        if (!target?.closest || (document.hidden && !leaving) || target.closest('[inert]')) return null;
        const id = route();
        if (!id) return null;
        const panel = target.closest('[x-show="currentTab === \'' + CSS.escape(id) + '\'"]');
        return panel?.getClientRects().length ? panel : null;
    }
    function stopObserving() {
        clearTimeout(observeTimer);
        observer?.disconnect();
        observer = null;
    }
    function stopPending() {
        clearTimeout(resultTimer);
        clearTimeout(pendingCue);
        stopObserving();
        intent = latest = finishPending = null;
    }
    function setCurrent(record) {
        if (!record && !currentResult) return;
        currentResult = record;
        window.dispatchEvent(new Event('amr-result-memory-change'));
    }
    function watchRoute() {
        if (observingRoute || !shell._x_dataStack || !window.Alpine?.effect) return;
        observingRoute = true;
        let previous;
        Alpine.effect(() => {
            const id = route();
            if (id !== previous) {
                if (intent?.receipt && !intent.completed) commit(intent, intent.receipt, false);
                stopPending();
                previous = id;
                setCurrent(null);
                if (window.AmrTasks) Alpine.nextTick(()=>{
                    if (route()!==id) return;
                    const panel=id && shell.querySelector('[x-show="currentTab === \''+CSS.escape(id)+'\'"]');
                    window.AmrTasks.attach(id,panel);
                });
            }
        });
    }
    function validIntent(action, leaving = false) {
        return action && intent === action && action.id === route() && workspace(action.panel, leaving) === action.panel;
    }
    function canFinish(action) {
        return validIntent(action) && !action.completed && !action.composing && !action.draftOnly;
    }
    function publish(action, kind, outcome) {
        if (!validIntent(action)) return;
        const detail = outcome || Object.freeze({tool:action.id, tone:'neutral',
            caption:window.AmrPropCaptions?.[action.id] || 'Working on your input…'});
        // Keep the saved receipt, but never queue a performance underneath a dialog.
        if (document.querySelector('dialog[open]')) { latest = null; return; }
        latest = { action, kind, detail, time: Date.now() };
        if (receiver) receiver(kind, detail);
        else window.dispatchEvent(new Event('amr-activity-wake'));
    }
    function working(action, phase, target, prior, correcting = false) {
        const director = window.AmrToolChoreography;
        if (!director) {
            if (phase !== 'invalid' && phase !== 'calculating') publish(action, 'tool-input');
            return;
        }
        const now = Date.now();
        const control = director.controlFor?.(target) || '';
        window.AmrProgress?.working?.(action.id);
        window.AmrBehavior?.working(action.id,target,phase,control,correcting);
        const continuous = prior?.editTarget === target && prior?.gesture?.control === control && !prior.completed;
        const elapsed = continuous ? now - prior.gestureAt : Infinity;
        // His eyes keep up with the thumb of a slider.
        const at = control === 'slider' ? director.position?.(target) : undefined;
        const followed = continuous && elapsed > 140 && Math.abs(at - prior.gesture.at) >= .12;
        // A held slider or keyboard produces many native events. Let the
        // hands complete one motion before starting another, even on edits.
        if (elapsed < 900 && !followed && phase !== 'invalid' && prior.gesture.phase !== 'invalid' &&
            phase !== 'calculating' && prior.gesture.phase !== 'calculating' &&
            !(phase === 'edit' && prior.gesture.phase !== 'edit')) {
            action.gesture = prior.gesture;
            action.gestureAt = prior.gestureAt;
        } else {
            action.gestureAt = now;
            action.gesture = Object.freeze({tool:action.id, phase, control, at, tone:'neutral',
                inputCue:director.inputCue(action.id, target),
                caption:phase === 'invalid' || phase === 'calculating' ? '' : window.AmrPropCaptions?.[action.id] || ''});
        }
        // The exact-value editor commits its range before it closes. Wait
        // for that close event so Amr is visible again. Typing in the dialog
        // and cancelling it never emit this underlying range input.
        const editor = control === 'slider' && document.querySelector('#precise-value-dialog[open]');
        if (editor) {
            editor.addEventListener('close', () => {
                if (!document.hidden && !editor.open && canFinish(action) && Date.now()-action.time < 1000)
                    publish(action, 'tool-input', action.gesture);
            }, {once:true});
            return;
        }
        publish(action, 'tool-input', action.gesture);
    }
    function clearFeedback() {
        latest = null;
        setCurrent(null);
        receiver?.(null);
    }
    function readReceipt(action) {
        const origin = action.liveOutput || action.origin;
        const outcome = window.AmrOutcomeReaders?.[action.id]?.(action.panel, origin);
        if (!outcome?.caption) return null;
        return {outcome, snapshot:window.AmrComparisons?.snapshot(action.id, action.panel, origin, outcome)};
    }
    function persist(action, {outcome, snapshot}) {
        if (action.review?.personal === false || action.review?.cancelled) {
            return Object.freeze({tool:action.id, phase:'preview', preview:true, example:action.review.example, tone:'neutral',
                caption:outcome.caption, nextStep:snapshot?.nextStep || '', historical:false, persisted:false});
        }
        const api = window.AmrComparisons;
        const saved = action.saved;
        const sameTask = snapshot && saved?.snapshot?.taskKey === snapshot.taskKey;
        if (sameTask && saved.snapshot.fingerprint === snapshot.fingerprint) return saved.detail;
        const previous = sameTask ? saved.previous : snapshot && window.AmrResultMemory?.get(action.id, snapshot.taskKey);
        const comparison = previous ? api.compare(previous.snapshot, snapshot) : null;
        const repeated = Boolean(previous && previous.snapshot.fingerprint === snapshot.fingerprint);
        const savedAt = window.AmrMemorySync?.timestamp(previous?.savedAt) ?? Math.max(Date.now(), (previous?.savedAt || 0) + 1);
        const previousAt = previous?.savedAt;
        let persisted = false;
        const record = {snapshot, savedAt, previousAt, comparison, repeated};
        if (snapshot) persisted = window.AmrResultMemory?.save(record) || false;
        const detail = Object.freeze({tool:action.id, tone:outcome.tone || 'neutral', caption:outcome.caption,
            phase:window.AmrToolChoreography?.compare(snapshot,previous?.snapshot),
            taskKey:snapshot?.taskKey, comparison, nextStep:snapshot?.nextStep || '', repeated, savedAt, previousAt,
            persisted, historical:false, runId:record.runId});
        action.saved = {snapshot, previous, detail};
        return detail;
    }
    function commit(action, receipt, show = true) {
        clearTimeout(pendingCue);
        if (action.review?.cancelled) return;
        const detail = persist(action, receipt);
        if (!detail.preview && receipt.snapshot?.kind !== 'decision') {
            window.AmrProgress?.completed?.(action.id);
            if (!detail.repeated && receipt.snapshot && typeof CustomEvent === 'function') {
                document.dispatchEvent?.(new CustomEvent('ae:outcome',{detail:{action:'completed',content:'book-tool'}}));
            }
        }
        window.RunReview?.display(action.panel, detail);
        editedPanels.delete(action.panel);
        if (!show) return;
        setCurrent({action, detail, snapshot:receipt.snapshot});
        if (detail.repeated) {
            latest = null;
            if (!document.hidden && !document.querySelector('.mascot-panel[open]')) receiver?.(null, detail);
        } else {
            // Stage only the live reaction. Its cues never enter memory, sync
            // or chat, including when a task is a preview of example values.
            const staging = window.AmrToolChoreography?.details(action.id, Alpine.$data(action.panel),
                receipt.snapshot, action.saved?.previous?.snapshot, detail.phase);
            const kind = acceptsEmpty.has(action.id) && action.origin?.matches?.('input[type=search]') ?
                'lookup' : receipt.snapshot?.kind;
            publish(action, 'tool-result', Object.freeze({...detail, kind, live:!!action.liveOutput, staging}));
        }
    }
    function remember(panel) {
        const id = route();
        const lastEdit = intent?.panel === panel && intent.id === id ? intent.lastEdit : 0;
        clearTimeout(resultTimer);
        clearTimeout(pendingCue);
        finishPending = null;
        stopObserving();
        latest = null;
        intent = { panel, id, lastEdit, time: Date.now(), completed: false };
        return intent;
    }
    function validFields(panel) {
        // An optional team join/create form must not block an individual audit.
        const inputs = panel.querySelector('[data-review-inputs]') || panel;
        return !Array.from(inputs.querySelectorAll('input:invalid,textarea:invalid,select:invalid,[aria-invalid=true]'))
            .some(field => field.getClientRects().length);
    }
    function result(action, ready = () => true, source = 'explicit') {
        if (!canFinish(action) || !validFields(action.panel)) return;
        clearTimeout(resultTimer);
        const delay = Math.max(0, 700 - (Date.now() - action.lastEdit));
        // Read a confirmed output after the current bindings settle, while its panel is still visible.
        // Navigation can then save this receipt without reading a reset panel or waking the next tool.
        // A native search event reaches our capture listener before Alpine's input binding.
        const afterBindings = source === 'lookup' ? Alpine.nextTick : queueMicrotask;
        if (source !== 'pending') afterBindings(() => {
            if (validIntent(action) && !action.completed && validFields(action.panel) && ready()) {
                action.receipt = readReceipt(action);
                // Mobile operating systems can terminate a page without a final lifecycle event.
                if (action.receipt && source === 'explicit') persist(action, action.receipt);
            }
        });
        finishPending = (leaving = false) => {
            if (!validIntent(action, leaving) || action.completed || !validFields(action.panel) || !ready()) return;
            const receipt = readReceipt(action);
            if (!receipt) return;
            action.completed = true;
            finishPending = null;
            stopObserving();
            commit(action, receipt);
        };
        resultTimer = setTimeout(finishPending, delay);
    }
    function watchLive(action) {
        stopObserving();
        const panel = action.panel;
        const outputs = [...panel.querySelectorAll('[data-amr-live]')];
        const grid = panel.querySelector('[x-forge-sections]');
        if (grid && !grid.querySelector('[data-forge-run]')) {
            const report = grid.querySelector('.forge-results');
            if (report) outputs.push(report);
        }
        if (!outputs.length) return;
        observer = new MutationObserver(records => {
            // A changed bound output is evidence of a completed live update. Navigation,
            // timestamps, focus and the mere existence of an old report are not signals.
            for (const record of records) {
                const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
                const output = outputs.find(el => el.contains(target));
                if (!output || target.closest('.forge-field-guide,.forge-review-changes,[role=alert]')) continue;
                if (output.matches('.forge-results') && !target.closest('[x-text],output,pre')) continue;
                const ready = () => !output.closest('[aria-busy=true]') &&
                    (acceptsEmpty.has(action.id) || !output.closest('[data-amr-ready=false]')) &&
                    (output.matches('.forge-results') ? grid.classList.contains('forge-has-results') :
                        output.getClientRects().length > 0);
                if (!ready()) continue;
                action.liveReady = ready;
                action.liveOutput = output;
                result(action, ready, 'live');
                break;
            }
        });
        outputs.forEach(output => observer.observe(output, { childList: true, subtree: true, characterData: true }));
        observeTimer = setTimeout(stopObserving, 3500);
    }
    function edit(target, panel, correcting = false, nativeEvent = '') {
        // Several letters can refine the same search without replacing its final matching row.
        const prior = intent;
        const carry = prior?.editTarget === target && !prior.completed && Date.now() - prior.lastEdit < 700
            ? prior.liveReady : null;
        const action = remember(panel);
        if (nativeEvent === 'input' || nativeEvent === 'compositionend') action.nativeTarget = target;
        if (nativeEvent === 'compositionend') action.committedIME = true;
        action.draftOnly = target.dataset?.amrManipulate != null;
        editedPanels.add(panel);
        clearTimeout(resultTimer);
        if ((target.validity && !target.validity.valid) || (target.matches('input[type=number]') && target.value === '')) {
            clearFeedback();
            if (window.AmrToolChoreography && target.validity && !target.validity.valid && !target.validity.valueMissing) {
                // Blanking a required field while editing is routine. Save the actual
                // validation response for submit or a nonempty error left in place.
                pendingCue = setTimeout(() => {
                    if (validIntent(action) && !target.validity.valid && !target.validity.valueMissing)
                        working(action, 'invalid', target);
                }, 1400);
            }
            return;
        }
        setCurrent(null);
        action.lastEdit = action.time;
        action.editTarget = target;
        action.liveReady = carry;
        if (carry) action.liveOutput = prior.liveOutput;
        const resuming = prior?.editTarget === target && action.time - prior.lastEdit < 700 && !prior.completed;
        const phase = correcting ? 'edit' : resuming ? 'work' : touched.has(target) ? 'edit' :
            prior?.editTarget ? 'work' : 'start';
        touched.add(target);
        working(action,phase,target,prior,correcting);
        // Adding or rearranging draft rows can rebuild the visible output
        // container without producing a fresh result.
        if (action.draftOnly) return;
        // These catalog searches filter local data synchronously. Two different
        // queries can both return zero rows without a DOM mutation to observe.
        if (acceptsEmpty.has(action.id) && target.matches('input[type=search]')) {
            action.origin = target;
            result(action, undefined, 'lookup');
            return;
        }
        watchLive(action);
        if (carry) result(action, carry, 'pending');
    }
    function fieldEdit(event) {
        const target = event.target;
        if (!target.matches?.(fields) || target.disabled || target.readOnly || target.closest(excluded)) return;
        const panel = workspace(target);
        if (!panel) return;
        // IME candidates can update bound outputs. Cancel the old observation
        // immediately, but wait for the committed edit before reacting or saving.
        if (event.isComposing) {
            if (intent?.composing !== target) {
                remember(panel).composing = target;
                editedPanels.add(panel);
                clearFeedback();
            }
            return;
        }
        if (event.type === 'compositionend' && (intent?.composing !== target || event.data === '')) return;
        // Some browsers send a final input after compositionend. A native
        // change paired with input must also leave the pending receipt intact.
        if (intent?.nativeTarget === target) {
            if (event.type === 'change') { intent.nativeTarget = null; return; }
            if (intent.committedIME && /^(insertFromComposition|insertCompositionText)$/.test(event.inputType)) {
                intent.committedIME = false;
                return;
            }
        }
        edit(target, panel, /^(delete|history|insertReplacement)/.test(event.inputType || ''), event.type);
    }
    // Capture before Alpine updates its bound outputs. The typed value is never read.
    document.addEventListener('input', fieldEdit, true);
    document.addEventListener('compositionend', fieldEdit, true);
    document.addEventListener('change', fieldEdit, true);
    document.addEventListener('beforetoggle', event => {
        if (event.newState === 'open' && event.target.matches?.('dialog')) {
            latest = null;
            clearTimeout(pendingCue);
        }
    }, true);
    function prepareProp(event) {
        const field = event.target.closest?.('input,textarea,select,button,[role=radio],[role=button]');
        if (field && workspace(field)) {
            if (event.type === 'focusin') window.AmrBehavior?.focus(route(),field);
            window.AmrArt?.warmTool(route());
        }
    }
    document.addEventListener('focusin', prepareProp, true);
    document.addEventListener('pointerdown', prepareProp, { capture:true, passive:true });
    document.addEventListener('click', event => {
        const control = event.target.closest?.('button,[role=radio],[role=button],input[type=submit],summary,[data-amr-choice],[data-amr-manipulate]');
        if (!control || control.matches(':disabled,[aria-disabled=true],[data-amr-single-choice][aria-pressed=true],[role=radio][aria-checked=true]') || control.closest(excluded)) return;
        const panel = workspace(control);
        if (!panel) return;
        const advance = control.matches('[data-sim-advance]');
        const record = control.dataset?.simRecord;
        if (control.matches('[data-forge-run],[data-radar-run],[data-amr-run],[type=submit]') && !validFields(panel)) {
            const invalid = remember(panel);
            editedPanels.add(panel);
            clearFeedback();
            working(invalid,'invalid',control);
        } else if (!advance && record !== 'false' && (control.matches(choices) || record)) edit(control, panel);
        else {
            const action = remember(panel);
            action.origin = control;
            if (advance && record !== 'false') working(action, 'work', control);
        }
    }, true);
    document.addEventListener('submit', event => {
        const panel = workspace(event.target);
        if (panel && !event.defaultPrevented) remember(panel);
    }, true);
    document.addEventListener('amr-tool-input', event => {
        const panel = workspace(event.target);
        if (panel) edit(event.target, panel);
    });
    document.addEventListener('amr-tool-result', event => {
        const panel = workspace(event.target);
        if (panel && intent?.panel === panel) {
            intent.origin = event.target;
            result(intent);
        }
    });
    function flushOnExit() {
        // The UI can finish a calculation while its short animation delay is still running.
        finishPending?.(true);
        stopPending();
    }
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) flushOnExit();
        else refreshReport();
    });
    window.addEventListener('pageshow', refreshReport);
    window.addEventListener('pagehide', flushOnExit);
    window.addEventListener('amr-task-changing',event=>{
        if (event.detail.tool!==route()) return;
        // Settle a completed edit against its original task before switching.
        flushOnExit();
        const panel=shell.querySelector('[x-show="currentTab === \''+CSS.escape(route())+'\'"]');
        if (panel) {
            editedPanels.delete(panel);
            const prior=panel.querySelector('.report-origin');
            if (prior) {prior.textContent='';prior.hidden=true;}
        }
        clearFeedback();
    });
    window.addEventListener('amr-task-changed',event=>{
        if(event.detail.tool===route())window.dispatchEvent(new Event('amr-result-memory-change'));
    });
    window.addEventListener('amr-sync-scope-change', () => {
        stopPending();
        setCurrent(null);
        window.dispatchEvent(new Event('amr-result-memory-change'));
    });
    window.addEventListener('amr-stored-results-change', event => {
        const detail = currentResult?.detail;
        if (event.detail.removed && intent && (!event.detail.key ||
            event.detail.key === intent.id+'/'+window.AmrComparisons?.taskKeyFor?.(intent.id,intent.panel))) stopPending();
        if (event.detail.removed && detail &&
            (!event.detail.key || event.detail.key === detail.tool + '/' + detail.taskKey)) setCurrent(null);
        else window.dispatchEvent(new Event('amr-result-memory-change'));
    });
    document.addEventListener('alpine:initialized', watchRoute);
    watchRoute();

    function savedOutcome(record, recallScope) {
        const {snapshot, savedAt, previousAt, comparison, repeated} = record;
        return {tool:snapshot.tool, tone:snapshot.tone, caption:snapshot.caption, taskKey:snapshot.taskKey,
            nextStep:snapshot.nextStep, comparison, repeated, savedAt, previousAt, historical:true,
            persisted:record.persisted !== false, recallScope};
    }
    function recall(exactOnly) {
        const id = route();
        if (!id || document.hidden) return null;
        const panel = shell.querySelector('[x-show="currentTab === \'' + CSS.escape(id) + '\'"]');
        if (!workspace(panel) || (!exactOnly && (editedPanels.has(panel) || intent))) return null;
        const key = window.AmrComparisons?.taskKeyFor(id, panel);
        if (!key) return null;
        const memory = window.AmrResultMemory;
        const same = memory?.get(id, key);
        const record = same || (!exactOnly && !window.AmrComparisons?.supportsTasks?.(id) && memory?.latest(id));
        return record ? savedOutcome(record, same ? 'task' : 'tool') : null;
    }
    function lastOutcome() {
        if (!currentResult) return recall(false);
        const {action, detail, snapshot} = currentResult;
        if (route() !== action.id || workspace(action.panel) !== action.panel) return null;
        // A reset, preset or new simulation can change the model without typing in a field.
        if (snapshot && action !== intent) {
            const origin = action.liveOutput || action.origin;
            const outcome = window.AmrOutcomeReaders?.[action.id]?.(action.panel, origin);
            const visible = outcome && window.AmrComparisons.snapshot(action.id, action.panel, origin, outcome);
            if (!visible || visible.taskKey !== snapshot.taskKey || visible.fingerprint !== snapshot.fingerprint) return null;
        }
        if (!detail.runId) return detail;
        const record = window.AmrResultMemory.get(detail.tool, detail.taskKey);
        // An atomic cloud write may have corrected this report's baseline.
        if (record?.runId === detail.runId) return {...detail, comparison:record.comparison,
            phase:record.repeated ? 'same' : record.previousAt !== detail.previousAt ?
                (record.previousAt ? 'changed' : 'first') : detail.phase,
            repeated:record.repeated, previousAt:record.previousAt};
        // Match the sync service's timestamp and run ID ordering. A later receipt
        // belongs in chat as saved history, never as output from this screen.
        if (record?.runId && (record.savedAt > detail.savedAt ||
            (record.savedAt === detail.savedAt && record.runId > detail.runId)))
            return savedOutcome(record, 'task');
        return detail;
    }
    function refreshReport() {
        if (!currentResult?.detail.runId || !window.RunReview) return;
        const outcome = lastOutcome();
        if (outcome) window.RunReview.display(currentResult.action.panel, outcome);
    }
    window.addEventListener('amr-result-memory-change', refreshReport);
    window.AmrToolActivity = {
        lastOutcome,
        savedForCurrentTask() { return recall(true); },
        clearSavedResults() {
            const calculators = window.StorageHelpers?.clearCalculatorHistory?.() ?? true;
            const cleared = window.AmrResultMemory?.clear();
            window.AmrTasks?.clear();
            stopPending();
            if (currentResult) setCurrent(null);
            else window.dispatchEvent(new Event('amr-result-memory-change'));
            return Boolean(cleared && calculators);
        },
        simulationFinished(panel) {
            // A timer may finish long after the previous move was already saved.
            if (workspace(panel) !== panel || !panel.querySelector('.sim-outcome')?.getClientRects().length) return;
            result(remember(panel));
        },
        resultFor(target) {
            const panel = workspace(target);
            const action = panel && intent?.panel === panel && canFinish(intent) ? intent : null;
            if (action) action.review = window.RunReview?.decision(panel);
            if (action && window.AmrToolChoreography) {
                clearTimeout(pendingCue);
                pendingCue = setTimeout(() => {
                    if (!validIntent(action) || action.completed || action.receipt || !validFields(panel)) return;
                    const busy = panel.querySelector('[aria-busy=true], [role=progressbar], [data-amr-run]:disabled');
                    if (busy?.getClientRects().length) working(action,'calculating',target);
                }, 800);
            }
            return () => result(action);
        },
        subscribe(handler) {
            receiver = handler;
            if (latest && Date.now() - latest.time < (latest.kind === 'tool-result' ? 1400 : 500) &&
                !document.querySelector('dialog[open]') && validIntent(latest.action)) handler(latest.kind, latest.detail);
            return () => { if (receiver === handler) receiver = null; };
        }
    };
})();
