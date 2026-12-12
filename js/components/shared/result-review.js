// Keep demo calculations out of both the tool's trend and Amr's device history.
// Review belongs to the input set. It is never stored or transferred between sessions.
(() => {
    const reviews = new WeakMap();
    const decisions = new Map();
    const ignore = '.radar-page-picker,.radar-page-moves,.forge-field-guide,[data-forge-display-unit],.run-review';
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
        run.before(bar);
        const notice = document.createElement('div');
        notice.className = 'report-origin';
        notice.hidden = true;
        notice.setAttribute('role', 'status');
        const toolbar = report.querySelector('.radar-report-nav');
        if (toolbar) toolbar.after(notice);
        else report.prepend(notice);

        const touched = new WeakSet();
        let edited = false, choice = null, original, confirmed;
        const signature = () => JSON.stringify([...inputs.querySelectorAll('input,textarea,select,[role=radio],button[aria-pressed]')]
            .filter(el => !el.closest(ignore))
            .map(el => el.matches('[role=radio],button') ? el.getAttribute('aria-checked') ?? el.getAttribute('aria-pressed') :
                el.matches('[type=checkbox],[type=radio]') ? el.checked : el.value));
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
            text.textContent = personal ? 'Amr will remember this run.' :
                prefix + (changed || count ? 'Preview only' : 'Example values') + ' · not saved';
            approve.textContent = personal ? 'Preview without saving' : 'Confirm values for history';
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
            if (event.type === 'click' && !event.target.closest('[role=radio],button[aria-pressed],[data-amr-choice]')) return;
            const item = event.target.closest('[data-radar-page]');
            if (item) touched.add(item);
            edited = true;
            if (choice === true) choice = null;
            queueMicrotask(render);
        }
        const handlers = ['click','input','change','amr-tool-input'];
        handlers.forEach(type => inputs.addEventListener(type, adjust, true));
        function decide() {
            const {personal,changed,count} = status();
            const decision = {personal,example:!changed && !count};
            decisions.set(id, decision);
            render();
            return decision;
        }
        function display(detail) {
            notice.hidden = false;
            notice.dataset.preview = String(!!detail.preview);
            notice.textContent = detail.preview ? (detail.example ? 'Example result' : 'Preview') + ' · Excluded from history and sync.' :
                detail.persisted ? (detail.comparison?.summary || (detail.repeated ? 'Same result as your previous run.' : 'Saved with Amr for your next comparison.')) :
                'Result available this visit. Could not save to this browser.';
        }
        reviews.set(tool,{decide,display});
        // Capture before the first user action, after Alpine has populated x-for inputs.
        const init = () => { if (original === undefined) original = signature(); render(); };
        inputs.addEventListener('focusin', init, {once:true});
        inputs.addEventListener('pointerdown', init, {once:true});
        Alpine.nextTick(init);
        return () => {
            handlers.forEach(type => inputs.removeEventListener(type, adjust, true));
            inputs.removeEventListener('focusin', init);
            inputs.removeEventListener('pointerdown', init);
            reviews.delete(tool);
            decisions.delete(id);
            bar.remove();
            notice.remove();
        };
    }
    window.RunReview = {
        mount,
        decision:tool => reviews.get(tool)?.decide(),
        display:(tool,detail) => reviews.get(tool)?.display(detail),
        isPreview:id => decisions.get(id)?.personal === false
    };
})();
