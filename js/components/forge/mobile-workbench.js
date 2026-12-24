// Calculations run after a short delay. Only the most recent, unedited request
// may write a report, chart or history entry. The timer belongs to this tool.
window.ForgeRuns = {
    cancel(model) {
        if (model?.calculationTimer == null) return false;
        clearTimeout(model.calculationTimer);
        model.calculationTimer = null;
        model.loading = false;
        return true;
    },

    // Isolated what-if models use a synchronous setTimeout shim instead.
    scheduler(model) {
        return (compute, delay) => {
            this.cancel(model);
            model.loading = true;
            const job = setTimeout(() => {
                if (model.calculationTimer !== job) return;
                model.calculationTimer = null;
                try { compute(); }
                finally { model.loading = false; }
            }, delay);
            model.calculationTimer = job;
        };
    }
};

document.addEventListener('alpine:init', () => {
    const phone = window.matchMedia('(max-width: 699px)');

    function fieldName(field) {
        return (field.getAttribute('aria-label') || field.labels?.[0]?.textContent || field.placeholder || 'This field').trim();
    }

    function fieldError(field) {
        const name = fieldName(field);
        if (field.validity.badInput) return name + ' needs a number.';
        if (field.id === 'forge-shields-volume-bankcapital' && field.validity.rangeUnderflow) return 'Bank capital must be greater than zero.';
        if (field.validity.valueMissing) return 'Enter a value for ' + name + '.';
        if (field.id.includes('unbundle-prod-ceiling') && field.validity.rangeUnderflow) return 'Raise the ceiling to at least ' + field.min + '% or correct the current share.';
        if (field.validity.rangeUnderflow || field.validity.rangeOverflow) {
            if (field.min !== '' && field.max !== '') return name + ' must be between ' + field.min + ' and ' + field.max + '.';
            return name + (field.validity.rangeUnderflow ? ' must be at least ' + field.min : ' must be at most ' + field.max) + '.';
        }
        if (field.validity.stepMismatch) return name + (field.step && field.step !== '1' ? ' uses increments of ' + field.step + '.' : ' needs a whole number.');
        return name + ' — ' + field.validationMessage;
    }

    function inputValidator(panel, id) {
        const alert = document.createElement('p');
        alert.className = 'forge-field-error';
        alert.id = 'forge-field-error-' + id;
        alert.setAttribute('role', 'alert');
        alert.hidden = true;
        let invalid = null;

        function clear() {
            if (invalid) {
                invalid.removeAttribute('aria-invalid');
                const refs = (invalid.getAttribute('aria-describedby') || '').split(/\s+/).filter(ref => ref && ref !== alert.id);
                if (refs.length) invalid.setAttribute('aria-describedby', refs.join(' '));
                else invalid.removeAttribute('aria-describedby');
            }
            invalid = null;
            alert.hidden = true;
            alert.remove();
        }

        function check() {
            clear();
            let field = Array.from(panel.querySelectorAll('input, textarea, select')).find(el =>
                el.willValidate && el.getClientRects().length && !el.validity.valid);
            let issue;
            if (!field && (id === 'flow' || id === 'vsm')) {
                const times = [...panel.querySelectorAll('input[id*="-step-work"], input[id*="-step-wait"]')];
                if (times.length && !times.some(input => input.valueAsNumber > 0)) {
                    field = times[0];
                    issue = 'Enter work or wait time for at least one step.';
                }
            }
            if (!field) return true;
            invalid = field;
            field.setAttribute('aria-invalid', 'true');
            field.setAttribute('aria-describedby', [field.getAttribute('aria-describedby'), alert.id].filter(Boolean).join(' '));
            alert.textContent = issue || fieldError(field);
            alert.hidden = false;
            (field.closest('label') || field).after(alert);
            field.focus({ preventScroll: true });
            field.scrollIntoView({ block: 'center', behavior: 'instant' });
            return false;
        }

        function recheck(event) {
            if (invalid && (id === 'flow' || id === 'vsm') && invalid.validity.valid && event.target.valueAsNumber > 0) clear();
            if (event.target !== invalid) return;
            if (invalid.validity.valid) clear();
            else alert.textContent = fieldError(invalid);
        }
        panel.addEventListener('input', recheck);
        panel.addEventListener('change', recheck);
        return { check, destroy() {
            clear();
            panel.removeEventListener('input', recheck);
            panel.removeEventListener('change', recheck);
        } };
    }

    function sectionGuide(panel, text, result) {
        const card = document.createElement('aside');
        card.className = 'forge-field-guide';
        card.setAttribute('aria-label', result ? 'Reading the result' : 'Entering your information');
        const hint = document.createElement('p');
        hint.textContent = text;
        const select = document.createElement('select');
        const placeholder = result ? 'Jump to a result section' : 'Jump to an input section';
        select.setAttribute('aria-label', placeholder);
        select.hidden = true;
        if (text) card.append(hint);
        card.append(select);
        panel.prepend(card);

        let targets = [];
        function update() {
            if (!phone.matches || !panel.getClientRects().length) return;
            // Existing tools use semantic headings and small title bars for their sections.
            // Favor the actual form and report headings; skip item rows and generated values.
            const seen = new Set();
            targets = Array.from(panel.querySelectorAll('h3,h4,div.uppercase.border-b,div.font-mono.uppercase.font-bold.mb-3')).filter(node => {
                const title = node.textContent.trim();
                if (node.closest('template,pre,button') || node.hasAttribute('x-text') || !node.getClientRects().length ||
                    title.length < 2 || title.length > 80 || seen.has(title)) return false;
                seen.add(title);
                return true;
            });
            select.replaceChildren(new Option(placeholder, ''));
            targets.forEach((node, index) => select.add(new Option(node.textContent.trim(), String(index))));
            select.hidden = targets.length < 2;
        }
        select.addEventListener('change', () => {
            if (select.value === '') return;
            const heading = targets[Number(select.value)];
            select.value = '';
            if (!heading?.isConnected) return;
            heading.setAttribute('tabindex', '-1');
            heading.focus({ preventScroll: true });
            heading.scrollIntoView({ block: 'start', behavior: 'instant' });
        });
        return { card, update };
    }

    Alpine.directive('forge-sections', (grid, { expression }, { effect, evaluateLater, cleanup }) => {
        const [inputs, results] = grid.children;
        const getResult = evaluateLater(expression);
        const nav = document.createElement('div');
        const tool = grid.closest('.forge-tool');
        const slug = tool.getAttribute('x-show').match(/'([^']+)'/)[1];
        const names = { canvas: ['Inputs', 'Preview'], lighthouse: ['Checklist', 'Readiness'], adr: ['Matrix', 'Decision'] };
        const captions = names[slug] || ['Inputs', 'Results'];
        const buttons = [];
        const panels = [inputs, results];
        const copy = window.forgeFieldGuides?.[slug] || [];
        const guides = panels.map((panel, i) => sectionGuide(panel, copy[i], i === 1));
        const validator = inputValidator(inputs, slug);
        const run = inputs.querySelector('[data-forge-run]');
        // Some tools keep a name field or list buttons above the two panels
        const above = tool.querySelector('[data-forge-inputs]');
        const stale = document.createElement('div');
        stale.className = 'forge-review-changes';
        stale.hidden = true;
        const refresh = document.createElement('button');
        refresh.type = 'button';
        refresh.textContent = 'Update result';
        stale.append(refresh);
        results.prepend(stale);
        const removeReview = window.RunReview.mount(tool, inputs, results, run);
        let pending = false, focusAtRun;
        let current = 0;
        let hasResult = false;

        nav.className = 'forge-view-switch';
        nav.setAttribute('role', 'group');
        nav.setAttribute('aria-label', 'Workspace view');
        panels.forEach((panel, index) => {
            panel.classList.add(index ? 'forge-results' : 'forge-inputs');
            panel.id = 'forge-' + slug + (index ? '-report' : '-form');
            panel.tabIndex = -1;
            panel.setAttribute('role', 'region');
            panel.setAttribute('aria-label', captions[index]);
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = captions[index];
            button.setAttribute('aria-controls', panel.id);
            button.addEventListener('click', () => select(index, true));
            buttons.push(button);
            nav.append(button);
        });
        grid.before(nav);

        function select(index, moveFocus) {
            current = index;
            grid.dataset.forgeView = index ? 'results' : 'inputs';
            buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
            Alpine.nextTick(() => {
                if (!phone.matches || !grid.getClientRects().length || index !== current) return;
                guides[index].update();
                if (moveFocus) {
                    panels[index].focus({ preventScroll: true });
                    // Let Alpine finish replacing the empty state before aligning
                    // the new report below its sticky Inputs / Results controls.
                    requestAnimationFrame(() => {
                        if (phone.matches && current === index && panels[index].getClientRects().length) {
                            panels[index].scrollIntoView({ block: 'start', behavior: 'instant' });
                        }
                    });
                }
            });
        }

        function showStale(value) {
            stale.hidden = !value;
            window.RunReview.draft(tool,value);
            for (const button of results.querySelectorAll('.tool-prompt-action, [data-review-prompt]')) {
                if (value && !button.disabled) {
                    button.dataset.forgeStale = '';
                    button.disabled = true;
                } else if (!value && button.hasAttribute('data-forge-stale')) {
                    delete button.dataset.forgeStale;
                    button.disabled = false;
                }
            }
        }

        function markChanged(event) {
            if (event.target.closest('.forge-field-guide, [data-forge-display-unit], .run-review')) return;
            if (window.ForgeRuns.cancel(Alpine.$data(tool))) pending = false;
            if (run && hasResult) {
                showStale(true);
                window.RunReview.reconcile?.(tool, () => {
                    if (hasResult && !pending) showStale(false);
                });
            }
        }

        function editList(event) {
            if (event.target.closest('[data-amr-manipulate="remove"]')) markChanged(event);
        }

        function requestReport(event) {
            if (!event.target.closest('[data-forge-run]')) {
                if (event.target.closest('button')?.hasAttribute('@click')) markChanged(event);
                return;
            }
            if (!validator.check()) {
                pending = false;
                event.preventDefault();
                event.stopImmediatePropagation();
                return;
            }
            focusAtRun = document.activeElement;
            window.RunReview.decision(tool);
            pending = window.captureBookToolResult(tool);
        }

        refresh.addEventListener('click', () => {
            select(0, false);
            Alpine.nextTick(() => run?.click());
        });
        inputs.addEventListener('click', requestReport, true);
        results.addEventListener('click', editList, true);
        inputs.addEventListener('input', markChanged);
        inputs.addEventListener('change', markChanged);
        inputs.addEventListener('amr-tool-input', markChanged);
        above?.addEventListener('click', requestReport, true);
        above?.addEventListener('input', markChanged);
        above?.addEventListener('change', markChanged);
        const updateGuide = () => Alpine.nextTick(() => guides[current].update());
        phone.addEventListener('change', updateGuide);
        select(0, false);
        effect(() => getResult(value => {
            if (pending && value && window.RunReview.discard(tool)) {
                pending=false;
                value=null;
            }
            hasResult = Boolean(value && !value.error);
            nav.hidden = !hasResult;
            window.RunReview.present(tool,hasResult ? value : null);
            grid.classList.toggle('forge-has-results', hasResult);
            guides[1].card.hidden = !hasResult;
            showStale(false);
            if (!hasResult) {
                if (current) select(0, false);
                if (value?.error) pending = false;
                return;
            }
            if (pending) {
                pending();
                pending = false;
                if (phone.matches && grid.getClientRects().length) select(1, true);
                else Alpine.nextTick(() => requestAnimationFrame(() => {
                    if (!results.getClientRects().length || !hasResult || ![focusAtRun,run,document.body].includes(document.activeElement)) return;
                    results.focus({preventScroll:true});
                    results.scrollIntoView({block:'start', behavior:'instant'});
                }));
            }
        }));
        cleanup(() => {
            removeReview?.();
            window.ForgeRuns.cancel(Alpine.$data(tool));
            inputs.removeEventListener('click', requestReport, true);
            results.removeEventListener('click', editList, true);
            inputs.removeEventListener('input', markChanged);
            inputs.removeEventListener('change', markChanged);
            inputs.removeEventListener('amr-tool-input', markChanged);
            above?.removeEventListener('click', requestReport, true);
            above?.removeEventListener('input', markChanged);
            above?.removeEventListener('change', markChanged);
            phone.removeEventListener('change', updateGuide);
            validator.destroy();
            guides.forEach(guide => guide.card.remove());
            stale.remove();
            nav.remove();
        });
    });
});
