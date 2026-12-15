// Keep demo calculations out of both the tool's trend and Amr's device history.
// Review belongs to the input set. It is never stored or transferred between sessions.
(() => {
    const reviews = new WeakMap();
    const mounted = new Set();
    const decisions = new Map();
    const ignore = '.radar-page-picker,.radar-page-moves,.forge-field-guide,[data-forge-display-unit],.run-review';
    function displayNotice(notice, detail) {
        const message = detail.preview ? (detail.example ? 'Example result' : 'Preview') + ' · Excluded from history and sync.' :
            detail.historical ? 'Earlier report · Open Amr for the latest saved result for this task.' :
            detail.persisted ? (detail.comparison?.summary || (detail.repeated ? 'Same result as your previous run.' : 'Saved with Amr for your next comparison.')) :
            'Result available this visit. Could not save to this browser.';
        if (!notice.hidden && notice.textContent === message) return;
        notice.hidden = false;
        notice.dataset.preview = String(!!detail.preview);
        notice.textContent = message;
    }
    function mount(tool, inputs, report, run) {
        if (!run || !tool || reviews.has(tool)) return;
        const id = tool.getAttribute('x-show').match(/'([^']+)'/)[1];
        const bar = document.createElement('div');
        bar.className = 'run-review';
        const text = document.createElement('span');
        text.setAttribute('aria-live', 'polite');
        const approve = document.createElement('button');
        approve.type = 'button';
        bar.append(text, approve);
        // Keep the review separate from the Run / Reset row. Sharing its
        // flex space left only a few pixels for actions on small phones.
        const row = run.parentElement;
        const grouped = row && row !== inputs && row.querySelectorAll(':scope > button').length > 1;
        if (grouped) row.classList.add('run-actions');
        (grouped ? row : run).before(bar);
        const notice = document.createElement('div');
        notice.className = 'report-origin';
        notice.hidden = true;
        notice.setAttribute('role', 'status');
        const toolbar = report.querySelector('.radar-report-nav');
        if (toolbar) toolbar.after(notice);
        else report.prepend(notice);

        let touched = new WeakSet();
        let edited = false, choice = null, original, confirmed, carried = false;
        const list = { jargonbuilder: 'terms', claylayer: 'layers' }[id];
        function signature() {
            const values = [...inputs.querySelectorAll('input,textarea,select,[role=radio],button[aria-pressed]')]
                .filter(el => !el.closest(ignore))
                .map(el => el.matches('[role=radio],button') ? el.getAttribute('aria-checked') ?? el.getAttribute('aria-pressed') :
                    el.matches('[type=checkbox],[type=radio]') ? el.checked : el.value);
            // Both tools clear the editor when committing an item to the list.
            if (list) values.push(Alpine.$data(tool)[list].map(({id, ...fields}) => fields));
            return JSON.stringify(values);
        }
        function status() {
            if (choice === true && confirmed !== signature()) choice = null;
            const rows = Array.from(inputs.querySelectorAll('[data-radar-page]'));
            const count = rows.filter(r => touched.has(r)).length;
            const changed = edited && original !== undefined && signature() !== original;
            const personal = choice ?? (changed && count === rows.length);
            return {personal, changed, count, total:rows.length};
        }
        function render() {
            const {personal, changed, count, total} = status();
            const prefix = total ? count + ' of ' + total + ' items edited · ' : '';
            const statusLabel = personal ? 'Amr will remember this run.' :
                prefix + (changed || count || carried ? 'Preview only' : 'Example values') + ' · not saved';
            const actionLabel = personal ? 'Preview without saving' : 'Confirm values for history';
            // First focus can land between press and release in WebKit. Replacing
            // the tapped text node here can cancel the native click.
            if (text.textContent !== statusLabel) text.textContent = statusLabel;
            if (approve.textContent !== actionLabel) approve.textContent = actionLabel;
            approve.setAttribute('aria-pressed', String(personal));
            bar.dataset.personal = String(personal);
        }
        approve.addEventListener('click', () => {
            choice = !status().personal;
            confirmed = choice ? signature() : undefined;
            render();
        });
        function adjust(event) {
            if (event.target.closest(ignore)) return;
            if (event.type === 'click' && !event.target.closest('[role=radio],button[aria-pressed],[data-amr-choice]')) {
                const button = event.target.closest('button');
                if (!list || !button || button === run || !button.hasAttribute('@click')) return;
            }
            const item = event.target.closest('[data-radar-page]');
            if (item) touched.add(item);
            edited = true;
            if (choice === true) choice = null;
            if (list) Alpine.nextTick(render);
            else queueMicrotask(render);
        }
        const handlers = ['click','input','change','amr-tool-input'];
        handlers.forEach(type => inputs.addEventListener(type, adjust, true));
        // Terms can be removed from the report, outside of the editor.
        const remove = event => { if (event.target.closest('[data-amr-manipulate="remove"]')) adjust(event); };
        if (list) report.addEventListener('click', remove, true);
        function decide() {
            const {personal,changed,count} = status();
            const decision = {personal,example:!changed && !count && !carried};
            decisions.set(id, decision);
            render();
            return decision;
        }
        function reset() {
            // Approval and edited-row counts belong to this task, not to
            // the form values carried into a different task or linked vault.
            touched = new WeakSet();
            carried = true;
            edited = false;
            choice = confirmed = null;
            original = signature();
            const pending = decisions.get(id);
            if (pending) pending.cancelled=true;
            notice.hidden = true;
            notice.textContent = '';
            render();
        }
        // If a clear arrives during the simulated calculation delay, do
        // not reopen an old report or move focus to it when the timer fires.
        function discard() {
            if (!decisions.get(id)?.cancelled) return false;
            const model=window.Alpine?.$data?.(tool);
            if (model?.result && typeof model.result==='object') model.result=null;
            if (model?.showingResults) model.showingResults=false;
            return true;
        }
        reviews.set(tool,{decide,notice,reset,discard});
        mounted.add(reset);
        // Capture before the first user action, after Alpine has populated x-for inputs.
        const init = () => { if (original === undefined) original = signature(); render(); };
        inputs.addEventListener('focusin', init, {once:true});
        inputs.addEventListener('pointerdown', init, {once:true});
        Alpine.nextTick(init);
        return () => {
            handlers.forEach(type => inputs.removeEventListener(type, adjust, true));
            if (list) report.removeEventListener('click', remove, true);
            if (grouped) row.classList.remove('run-actions');
            inputs.removeEventListener('focusin', init);
            inputs.removeEventListener('pointerdown', init);
            mounted.delete(reset);
            reviews.delete(tool);
            decisions.delete(id);
            bar.remove();
            notice.remove();
        };
    }
    window.RunReview = {
        mount,
        decision:tool => reviews.get(tool)?.decide(),
        display(tool, detail) {
            // Some tools accept only explicit inputs and have no example review bar.
            const notice = reviews.get(tool)?.notice || tool.querySelector('[data-result-notice]');
            if (notice) displayNotice(notice, detail);
        },
        reset:tool => reviews.get(tool)?.reset(),
        discard:tool => reviews.get(tool)?.discard(),
        resetAll() {
            mounted.forEach(reset=>reset());
            document.querySelectorAll('[data-result-notice]').forEach(notice=>{
                notice.hidden = true;
                notice.textContent = '';
            });
        },
        isPreview:id => decisions.get(id)?.personal === false || !!decisions.get(id)?.cancelled
    };
})();
