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
    // Use only committed values. The focused summary is the first thing after
    // the Results heading, including when the form is much taller than its report.
    const headlines = {
        dataswamp: r => r.classification + ' · ' + r.swampIndex + '/5 · $' + r.annualDataTax.toLocaleString('en') + ' estimated annual cost',
        expgap: r => r.verdict + ' · Gap index ' + r.experienceGapIndex,
        marginrisk: r => r.verdict + ' · ' + r.projectedErosionRate + '% projected erosion',
        compdef: r => r.verdict + ' · Defense score ' + r.avgDefense + '/100',
        dumbpipe: r => r.verdict + ' · Utility risk ' + r.score + '/100',
        cloudbillshock: r => (r.scenario ? 'Scenario · ' : '') + r.verdict + ' · Risk score ' + r.shockProb + '/100' +
            (r.assumptions.length || r.assumedSpend.length ? ' · ' + r.assumptions.length + ' unconfirmed answers · ' +
                r.assumedSpend.length + ' unconfirmed spend inputs. Review these values.' : ''),
        sprintcheck: r => r.complete ? r.prescription : r.weather + ' · Health score ' + r.score + '/100 · ' +
            r.inputs.completedPts + ' of ' + r.totalScope + ' points delivered',
        unbundle: r => r.totals.endErosionPct + '% total exposure in year ' + r.projectionYears + ' · $' +
            r.totals.additionalAtRisk.toLocaleString('en') + ' additional exposure',
        fintechplan: r => r.recommendation + ' · Urgency ' + r.response_urgency + '/10',
        hiddenspread: r => r.verdict + ' · Asymmetry ' + r.totalAsymmetry + '/100',
        excel: r => r.verdict + ' · ' + r.annualHours.toLocaleString('en') + ' estimated hours per year'
    };
    function receipt(tool, report, notice, id, toolbar, inputs) {
        const headline = document.createElement('p');
        headline.className = 'run-headline';
        headline.id = 'run-headline-' + id;
        headline.hidden = true;
        notice.before(headline);
        const target = toolbar?.querySelector('h3') || report;
        const before = target.getAttribute('aria-describedby');
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'run-back';
        back.textContent = 'Edit inputs';
        back.hidden = true;
        back.onclick = () => {
            inputs.focus({preventScroll: true});
            inputs.scrollIntoView({block: 'start', behavior: 'instant'});
        };
        if (!toolbar && tool.classList.contains('forge-tool')) headline.before(back);
        function present(value) {
            back.hidden = !value;
            headline.textContent = value && headlines[id] ? headlines[id](value) : '';
            headline.hidden = !headline.textContent;
            const described = [before, !headline.hidden && headline.id].filter(Boolean).join(' ');
            if (described) target.setAttribute('aria-describedby', described);
            else target.removeAttribute('aria-describedby');
        }
        function dispose() {
            present(null);
            back.remove();
            headline.remove();
        }
        return {present,dispose};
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

        const header = receipt(tool, report, notice, id, toolbar, inputs);
        let touched = new WeakSet();
        const spend = new Set();
        let submitted, lastNotice, stale = false;
        function publish(detail) {
            lastNotice = detail;
            if (!stale) displayNotice(notice, detail);
        }
        function draft(value) {
            stale = value;
            if (value) {
                notice.hidden = false;
                notice.dataset.preview = 'true';
                notice.textContent = lastNotice?.persisted ? 'Previous run saved. Current edits are a draft.' :
                    'Earlier result. Current edits are a draft.';
            } else if (lastNotice) displayNotice(notice,lastNotice);
            else notice.hidden = true;
        }
        // x-for reuses DOM elements by index. Track the model object instead
        // of the element so editing/removing a row cannot credit its neighbour.
        const rowSelector = '[data-radar-page],[data-review-product]';
        const products = ['marginrisk','compdef','unbundle','hiddenspread'].includes(id);
        const rows = () => [...inputs.querySelectorAll(rowSelector)];
        const items = () => {
            const model = Alpine.$data(tool);
            return id === 'compdef' ? model.excuses : id === 'unbundle' ? model.inputs.products : model.products;
        };
        const key = (element, index) => products ? Alpine.raw(items()[index]) : element;
        const undoBar = document.createElement('div');
        undoBar.className = 'run-undo';
        const announcement = document.createElement('span');
        announcement.setAttribute('role', 'status');
        const undo = document.createElement('button');
        undo.type = 'button';
        undo.textContent = 'Undo';
        undoBar.append(announcement, undo);
        let removed = null;
        function forgetRemoval() { removed = null; undoBar.remove(); }
        function focusRow(index, message) {
            const records = rows();
            const row = records[Math.min(index, records.length - 1)];
            if (!row || !tool.getClientRects().length) return;
            row.dispatchEvent(new Event('radar-reveal', {bubbles: true}));
            // Keep a repeated Enter from adding a newline to the next objection.
            const field = row.querySelector('input[type=text],input[type=number]');
            if (message) {
                announcement.textContent = '';
                row.prepend(undoBar);
            }
            Alpine.nextTick(() => {
                if (!field?.getClientRects().length) return;
                field.focus({preventScroll: true});
                row.scrollIntoView({block:'start',behavior:'instant'});
                if (message) announcement.textContent = message;
            });
        }
        undo.onclick = () => {
            if (!removed) return;
            const {record,index} = removed;
            items().splice(index,0,record);
            forgetRemoval();
            Alpine.nextTick(() => {
                inputs.dispatchEvent(new CustomEvent('amr-tool-input',{bubbles:true}));
                focusRow(index);
            });
        };
        function structuralChange(button) {
            const action = button.dataset.amrManipulate;
            const index = rows().indexOf(button.closest(rowSelector));
            const record = products && index >= 0 ? items()[index] : null;
            const length = products ? items().length : 0;
            // x-for can reuse this Remove button before nextTick. A held Enter
            // must not activate the next record while focus is being restored.
            if (action === 'remove' && record && document.activeElement === button) {
                inputs.focus({preventScroll:true});
            }
            Alpine.nextTick(() => {
                if (!tool.isConnected) return;
                if (products && length !== items().length) {
                    forgetRemoval();
                    if (action === 'remove' && record && length === items().length + 1) {
                        removed = {record, index};
                        const label = id === 'compdef' ? 'Objection ' + (index+1) : record.name || 'Product ' + (index+1);
                        focusRow(index, label + ' removed.');
                    }
                }
                render();
                inputs.dispatchEvent(new CustomEvent('amr-tool-input',{bubbles:true}));
            });
        }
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
            const version = signature();
            const records = rows();
            const reviewed = records.flatMap((r, i) => touched.has(key(r,i)) ? [i] : []);
            const count = reviewed.length;
            const changed = edited && original !== undefined && version !== original;
            const approved = choice === true && confirmed === version;
            const ready = count === records.length && (id !== 'cloudbillshock' || spend.size === 3);
            const personal = approved || (choice !== false && changed && ready);
            return {personal, changed, count, total:records.length, reviewed, approved, version};
        }
        function render() {
            const {personal, changed, count, total, reviewed, approved} = status();
            if (id === 'unbundle') rows().forEach((row, index) => {
                const label = row.querySelector('.row-review-status');
                const state = approved ? 'Confirmed' : reviewed.includes(index) ? 'Edited' : 'Unconfirmed values';
                if (label && label.textContent !== state) label.textContent = state;
            });
            const noun = id === 'dataswamp' ? 'quality dimensions' : id === 'cloudbillshock' ? 'survey answers' :
                products ? (id === 'compdef' ? 'objections' : 'products') : 'items';
            const prefix = total ? count + ' of ' + total + ' ' + noun + ' edited · ' : '';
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
            const structural = event.type === 'click' && event.target.closest('button[data-amr-manipulate]');
            if (structural && ['add','remove'].includes(structural.dataset.amrManipulate)) {
                edited = true;
                structuralChange(structural);
                return;
            }
            if (event.type === 'click' && !event.target.closest('[role=radio],button[aria-pressed],[data-amr-choice]')) {
                const button = event.target.closest('button');
                if (!list || !button || button === run || !button.hasAttribute('@click')) return;
            }
            const item = event.target.closest(rowSelector);
            if (item) touched.add(key(item,rows().indexOf(item)));
            if (id === 'cloudbillshock') {
                const model = event.target.getAttribute('x-model.number');
                if (model?.startsWith('spend.')) spend.add(model.slice(6));
            }
            edited = true;
            Alpine.nextTick(render);
        }
        const handlers = ['click','input','change','amr-tool-input'];
        handlers.forEach(type => inputs.addEventListener(type, adjust, true));
        // Terms can be removed from the report, outside of the editor.
        const remove = event => { if (event.target.closest('[data-amr-manipulate="remove"]')) adjust(event); };
        if (list) report.addEventListener('click', remove, true);
        function decide() {
            const {personal,changed,count,reviewed,approved,version} = status();
            const decision = {personal,example:!changed && !count && !carried, reviewed,
                confirmed:approved, spend:[...spend]};
            submitted = version;
            lastNotice = null;
            stale = false;
            notice.hidden = true;
            decisions.set(id, decision);
            render();
            return decision;
        }
        // Keep exports blocked until Alpine has settled input bindings and row
        // mutations. Only compare forms whose report inputs are fully represented
        // by signature(), and never revive a pending or cleared calculation.
        function reconcile(restore) {
            if (!headlines[id] || !lastNotice || submitted === undefined) return;
            const receipt = lastNotice;
            Alpine.nextTick(() => {
                if (stale && receipt === lastNotice && submitted === signature()) restore();
            });
        }
        function reset() {
            // Approval and edited-row counts belong to this task, not to
            // the form values carried into a different task or linked vault.
            touched = new WeakSet();
            spend.clear();
            forgetRemoval();
            submitted = lastNotice = undefined;
            stale = false;
            header.present(null);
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
        reviews.set(tool,{decide,publish,reset,discard,draft,reconcile,present:header.present,
            changed:() => submitted === undefined || submitted !== signature()});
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
            forgetRemoval();
            header.dispose();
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
        snapshot:id => decisions.get(id),
        present:(tool,value) => reviews.get(tool)?.present(value),
        draft:(tool,state) => reviews.get(tool)?.draft(state),
        reconcile:(tool,restore) => reviews.get(tool)?.reconcile(restore),
        changed:tool => reviews.get(tool)?.changed() ?? true,
        display(tool, detail) {
            // Some tools accept only explicit inputs and have no example review bar.
            const review = reviews.get(tool);
            if (review) return review.publish(detail);
            const notice = tool.querySelector('[data-result-notice]');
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
