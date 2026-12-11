/* Reactions use the active tool's committed output. They stay in this page session. */
(() => {
    'use strict';
    const shell = document.querySelector('.app-shell');
    if (!shell) return;
    const excluded = 'nav,[role=tablist],.forge-field-guide,.forge-view-switch,.radar-page-picker,.radar-page-moves,.study-segments,[data-forge-display-unit]';
    const fields = 'textarea,select,input:not([type=button],[type=submit],[type=reset],[type=hidden],[type=password],[type=file])';
    const choices = '[data-amr-choice],[data-sim-choice],[data-sim-option],[role=radio],button[aria-pressed],[role=button][aria-pressed]';
    const acceptsEmpty = new Set(['translator','glossary','library','board']);
    let intent;
    let observer;
    let observeTimer;
    let resultTimer;
    let latest;
    let currentResult;
    // Each tab keeps only the last completed snapshot for a given tool and task.
    const histories = new Map();
    let receiver;
    let observingRoute = false;
    let lastInput;

    function route() {
        if (!window.Alpine || !shell._x_dataStack) return '';
        const app = Alpine.$data(shell);
        return !app.showLanding && !app.vipTerminal?.active && app.viewMode === 'tools' && app.currentTab !== 'dashboard'
            ? app.currentTab : '';
    }
    function workspace(target) {
        if (!target?.closest || document.hidden || target.closest('[inert]')) return null;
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
        stopObserving();
        intent = latest = lastInput = null;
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
            if (id !== previous) { stopPending(); previous = id; setCurrent(null); }
        });
    }
    function validIntent(action) {
        return action && intent === action && action.id === route() && workspace(action.panel) === action.panel;
    }
    function publish(action, kind, outcome) {
        if (!validIntent(action)) return;
        const detail = outcome || Object.freeze({tool:action.id, tone:'neutral',
            caption:window.AmrPropCaptions?.[action.id] || 'Working on your input…'});
        latest = { action, kind, detail, time: Date.now() };
        if (document.querySelector('.mascot-panel[open]')) return;
        if (receiver) receiver(kind, detail);
        else window.dispatchEvent(new Event('amr-activity-wake'));
    }
    function clearFeedback() {
        latest = null;
        setCurrent(null);
        receiver?.(null);
    }
    function commit(action, outcome) {
        const origin = action.liveOutput || action.origin;
        const api = window.AmrComparisons;
        const snapshot = api?.snapshot(action.id, action.panel, origin, outcome);
        let comparison = null, repeated = false;
        if (snapshot) {
            let tasks = histories.get(action.id);
            if (!tasks) { tasks = new Map(); histories.set(action.id, tasks); }
            const previous = tasks.get(snapshot.taskKey);
            if (previous) {
                comparison = api.compare(previous, snapshot);
                repeated = previous.fingerprint === snapshot.fingerprint;
            }
            tasks.set(snapshot.taskKey, snapshot);
        }
        const detail = Object.freeze({tool:action.id, tone:outcome.tone || 'neutral', caption:outcome.caption,
            taskKey:snapshot?.taskKey, comparison, nextStep:snapshot?.nextStep || '', repeated});
        setCurrent({action, detail, snapshot});
        if (repeated) {
            latest = null;
            receiver?.(null, detail);
        } else publish(action, 'tool-result', detail);
    }
    function remember(panel) {
        const id = route();
        const lastEdit = intent?.panel === panel && intent.id === id ? intent.lastEdit : 0;
        clearTimeout(resultTimer);
        stopObserving();
        intent = { panel, id, lastEdit, time: Date.now(), completed: false };
        return intent;
    }
    function validFields(panel) {
        return !Array.from(panel.querySelectorAll('input:invalid,textarea:invalid,select:invalid,[aria-invalid=true]'))
            .some(field => field.getClientRects().length);
    }
    function result(action, ready = () => true) {
        if (!validIntent(action) || action.completed || !validFields(action.panel)) return;
        clearTimeout(resultTimer);
        const delay = Math.max(0, 700 - (Date.now() - action.lastEdit));
        resultTimer = setTimeout(() => {
            if (!validIntent(action) || !validFields(action.panel) || !ready()) return;
            const read = window.AmrOutcomeReaders?.[action.id];
            const outcome = read?.(action.panel, action.liveOutput || action.origin);
            if (!outcome?.caption) return;
            action.completed = true;
            stopObserving();
            commit(action, outcome);
        }, delay);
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
                result(action, ready);
                break;
            }
        });
        outputs.forEach(output => observer.observe(output, { childList: true, subtree: true, characterData: true }));
        observeTimer = setTimeout(stopObserving, 3500);
    }
    function edit(target, panel) {
        // Several letters can refine the same search without replacing its final matching row.
        const prior = intent;
        const carry = prior?.editTarget === target && !prior.completed && Date.now() - prior.lastEdit < 700
            ? prior.liveReady : null;
        const action = remember(panel);
        clearTimeout(resultTimer);
        if ((target.validity && !target.validity.valid) || (target.matches('input[type=number]') && target.value === '')) {
            clearFeedback();
            return;
        }
        setCurrent(null);
        action.lastEdit = action.time;
        action.editTarget = target;
        action.liveReady = carry;
        if (carry) action.liveOutput = prior.liveOutput;
        publish(action, 'tool-input');
        // These catalog searches filter local data synchronously. Two different
        // queries can both return zero rows without a DOM mutation to observe.
        if (acceptsEmpty.has(action.id) && target.matches('input[type=search]')) {
            action.origin = target;
            result(action);
            return;
        }
        watchLive(action);
        if (carry) result(action, carry);
    }
    function fieldEdit(event) {
        const target = event.target;
        if (!target.matches?.(fields) || target.disabled || target.readOnly || target.closest(excluded)) return;
        if (event.type === 'change' && target === lastInput) { lastInput = null; return; }
        const panel = workspace(target);
        if (panel) {
            edit(target, panel);
            lastInput = event.type === 'input' ? target : null;
        }
    }
    // Capture before Alpine updates its bound outputs. The typed value is never read.
    document.addEventListener('input', fieldEdit, true);
    document.addEventListener('change', fieldEdit, true);
    function prepareProp(event) {
        const field = event.target.closest?.('input,textarea,select,button,[role=radio],[role=button]');
        if (field && workspace(field)) window.AmrArt?.warmTool(route());
    }
    document.addEventListener('focusin', prepareProp, true);
    document.addEventListener('pointerdown', prepareProp, { capture:true, passive:true });
    document.addEventListener('click', event => {
        const control = event.target.closest?.('button,[role=radio],[role=button],input[type=submit],summary,[data-amr-choice]');
        if (!control || control.matches(':disabled,[aria-disabled=true],[data-amr-single-choice][aria-pressed=true],[role=radio][aria-checked=true]') || control.closest(excluded)) return;
        const panel = workspace(control);
        if (!panel) return;
        if (control.matches('[data-forge-run],[data-radar-run],[type=submit]') && !validFields(panel)) {
            remember(panel);
            clearFeedback();
        } else if (control.matches(choices) || (control.dataset.simRecord && control.dataset.simRecord !== 'false')) edit(control, panel);
        else remember(panel).origin = control;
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
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopPending(); });
    document.addEventListener('alpine:initialized', watchRoute);
    watchRoute();
    window.AmrToolActivity = {
        lastOutcome() {
            if (!currentResult) return null;
            const {action, detail, snapshot} = currentResult;
            if (route() !== action.id || workspace(action.panel) !== action.panel) return null;
            // A reset, preset or new simulation can change the model without typing in a field.
            if (snapshot && action !== intent) {
                const origin = action.liveOutput || action.origin;
                const outcome = window.AmrOutcomeReaders?.[action.id]?.(action.panel, origin);
                const visible = outcome && window.AmrComparisons.snapshot(action.id, action.panel, origin, outcome);
                if (!visible || visible.taskKey !== snapshot.taskKey || visible.fingerprint !== snapshot.fingerprint) return null;
            }
            return detail;
        },
        resultFor(target) {
            const panel = workspace(target);
            const action = panel && intent?.panel === panel ? intent : null;
            return () => result(action);
        },
        subscribe(handler) {
            receiver = handler;
            if (latest && Date.now() - latest.time < 3500 && validIntent(latest.action)) handler(latest.kind, latest.detail);
            return () => { if (receiver === handler) receiver = null; };
        }
    };
})();
