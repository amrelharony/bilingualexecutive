// Editable labels can repeat, even after a row is removed and replaced.
// Give generated values unused names and annotate duplicates before ranking.
window.RadarRows = Object.freeze({
    next(rows, stem, field = 'name') {
        const used = new Set(rows.map(r => r[field]?.trim().toLowerCase()));
        let n = 1;
        while (used.has((stem + ' ' + n).toLowerCase())) n++;
        return stem + ' ' + n;
    },
    labeled(rows, field = 'name') {
        const names = rows.map(r => (r[field] || '').trim().toLowerCase());
        return rows.map((row, i) => {
            const key = names[i];
            if (key && names.indexOf(key) === names.lastIndexOf(key)) return row;
            const label = key ? row[field].trim() + ' · ' : '';
            return { ...row, [field]: label + 'Row ' + (i + 1) };
        });
    }
});

document.addEventListener('alpine:init', () => {

    function button(label) {
        const element = document.createElement('button');
        element.type = 'button';
        element.textContent = label;
        return element;
    }

    function focusSection(element) {
        element.focus({ preventScroll: true });
        element.scrollIntoView({ block: 'start', behavior:'instant' });
    }

    // Keep one editable record on screen. x-for still owns every record, so switching
    // questions or returning to the full form preserves input values and validation.
    Alpine.directive('radar-pages', (template, { expression: noun }, { cleanup }) => {
        const parent = template.parentElement;
        const bar = document.createElement('div');
        bar.className = 'radar-page-picker';
        const label = document.createElement('label');
        const count = document.createElement('span');
        const select = document.createElement('select');
        select.setAttribute('aria-label', 'Choose ' + noun.toLowerCase() + ' or show all');
        label.append(count, select);
        bar.append(label);
        const nav = document.createElement('div');
        nav.className = 'radar-page-moves';
        const previous = button('Previous');
        const next = button('Next');
        previous.setAttribute('aria-label', 'Previous ' + noun.toLowerCase());
        next.setAttribute('aria-label', 'Next ' + noun.toLowerCase());
        nav.append(previous, next);
        template.before(bar);
        let last = template;
        while (last.nextElementSibling?.hasAttribute('data-radar-page')) last = last.nextElementSibling;
        last.after(nav);

        let rows = [];
        let index = 0;
        let all = false;
        function render() {
            const enabled = rows.length >= Number(template.dataset.minPages || 3);
            const single = enabled && !all;
            bar.hidden = !enabled;
            nav.hidden = !single;
            previous.disabled = index === 0;
            next.disabled = index === rows.length - 1;
            count.textContent = all ? noun + ' overview · ' + rows.length : noun + ' ' + (index + 1) + ' of ' + rows.length;
            select.value = all ? 'all' : String(index);
            rows.forEach((row, at) => {
                row.toggleAttribute('data-radar-folded', single && at !== index);
            });
        }
        function move(to, focus) {
            all = to === 'all';
            if (!all) index = Math.max(0, Math.min(Number(to), rows.length - 1));
            render();
            if (focus && rows[index] && !all) {
                rows[index].tabIndex = -1;
                focusSection(rows[index]);
            }
        }
        function update() {
            const old = rows;
            rows = [];
            let row = template.nextElementSibling;
            while (row?.hasAttribute('data-radar-page')) {
                rows.push(row);
                row = row.nextElementSibling;
            }
            if (old.length && rows.length > old.length) index = rows.length - 1;
            index = Math.max(0, Math.min(index, rows.length - 1));
            const options = rows.map((entry, at) => {
                const name = entry.dataset.radarItem?.trim();
                return new Option((at + 1) + '. ' + (name || noun), String(at));
            });
            options.push(new Option('Show all (' + rows.length + ')', 'all'));
            select.replaceChildren(...options);
            render();
        }
        function reveal(event) {
            const at = rows.indexOf(event.target.closest('[data-radar-page]'));
            if (at >= 0 && !all) move(at, false);
        }
        previous.addEventListener('click', () => move(index - 1, true));
        next.addEventListener('click', () => move(index + 1, true));
        select.addEventListener('change', () => move(select.value, false));
        parent.addEventListener('radar-reveal', reveal);
        const observer = new MutationObserver(records => {
            if (records.some(record => record.target === parent || rows.includes(record.target))) update();
        });
        observer.observe(parent, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-radar-item'] });
        Alpine.nextTick(update);
        cleanup(() => {
            observer.disconnect();
            parent.removeEventListener('radar-reveal', reveal);
            bar.remove();
            nav.remove();
        });
    });

    // Most diagnostics stack the report below a long form on phones.
    Alpine.directive('radar-results', (panel, { expression }, { evaluateLater, effect, cleanup }) => {
        const tool = panel.closest('.radar-tool');
        const inputs = tool.querySelector('[data-radar-inputs]');
        const run = inputs.querySelector('[data-radar-run]');
        const readResult = evaluateLater(expression);
        let requested = false;
        let showingResult = false;

        const toolbar = document.createElement('div');
        toolbar.className = 'radar-report-nav';
        const title = document.createElement('h3');
        title.textContent = 'Results';
        title.tabIndex = -1;
        const edit = button('Edit inputs');
        toolbar.append(title, edit);
        const guide = panel.querySelector(':scope > .radar-result-note');
        if (guide) {
            const details = document.createElement('details');
            details.className = 'run-guide';
            const label = document.createElement('summary');
            label.textContent = guide.querySelector('strong')?.textContent || 'How to read this result';
            guide.before(details);
            details.append(label,guide);
            details.hidden = true;
        }
        if (!inputs.hasAttribute('tabindex')) inputs.tabIndex = -1;
        const changed = document.createElement('div');
        changed.className = 'radar-recalculate';
        changed.hidden = true;
        // The report's live region announces the draft against the saved baseline.
        const recalculate = button('Update results');
        changed.append(recalculate);
        panel.prepend(toolbar, changed);
        const removeReview = window.RunReview.mount(tool, inputs, panel, run);

        // Some brief generators combine report metrics with editable fields.
        // Keep review unavailable until the user has run the edited scenario.
        function setStale(stale) {
            changed.hidden = !stale;
            window.RunReview.draft(tool, stale);
            for (const action of panel.querySelectorAll('button.tool-prompt-action, button[data-radar-export], button[data-review-prompt]')) {
                if (stale && !action.disabled) {
                    action.dataset.radarStale = '';
                    action.disabled = true;
                } else if (!stale && action.hasAttribute('data-radar-stale')) {
                    delete action.dataset.radarStale;
                    action.disabled = false;
                }
            }
        }
        const edited = event => {
            if (!showingResult || event.target.closest('.radar-page-picker, .radar-page-moves, .run-review, .run-undo')) return;
            setStale(true);
            if (tool.matches('[x-data="dataSwampComponent"]')) {
                Alpine.nextTick(() => { if (showingResult) setStale(window.RunReview.changed(tool)); });
            }
        };
        const editedButton = event => {
            const control = event.target.closest('button');
            if (control !== run && control?.getAttributeNames().some(name => name === '@click' || name.startsWith('@click.'))) edited(event);
        };
        inputs.addEventListener('input', edited);
        inputs.addEventListener('change', edited);
        inputs.addEventListener('amr-tool-input', edited);
        inputs.addEventListener('click', editedButton);
        recalculate.addEventListener('click', () => {
            if (run.disabled) focusSection(inputs);
            else {
                run.focus({ preventScroll: true });
                run.click();
            }
        });
        edit.addEventListener('click', () => focusSection(inputs));
        let focusAtRun;
        const onRun = event => {
            const invalid = [...inputs.querySelectorAll('input[type=number], input[required], select[required], textarea[required]')].find(field => field.willValidate && !field.validity.valid);
            if (invalid) {
                event.preventDefault();
                event.stopImmediatePropagation();
                invalid.dispatchEvent(new Event('radar-reveal', { bubbles: true }));
                Alpine.nextTick(() => {
                    focusSection(invalid);
                    invalid.reportValidity();
                });
                return;
            }
            focusAtRun = document.activeElement;
            window.RunReview.decision(tool);
            requested = window.captureBookToolResult(tool);
        };
        run.addEventListener('click', onRun, true);

        effect(() => readResult(result => {
            if (requested && result && window.RunReview.discard(tool)) {
                requested=false;
                result=null;
            }
            showingResult = !!result;
            toolbar.hidden = !result;
            if (guide) guide.parentElement.hidden = !result;
            window.RunReview.present(tool, result);
            setStale(false);
            if (!result || !requested) return;
            if (!result.error) requested();
            requested = false;
            Alpine.nextTick(() => requestAnimationFrame(() => {
                if (panel.getClientRects().length &&
                    (document.activeElement === focusAtRun || document.activeElement === run || document.activeElement === document.body)) {
                    focusSection(title);
                }
            }));
        }));

        cleanup(() => {
            removeReview?.();
            run.removeEventListener('click', onRun, true);
            inputs.removeEventListener('input', edited);
            inputs.removeEventListener('change', edited);
            inputs.removeEventListener('amr-tool-input', edited);
            inputs.removeEventListener('click', editedButton);
            if (guide) guide.parentElement.replaceWith(guide);
            toolbar.remove();
            changed.remove();
        });
    });
});
