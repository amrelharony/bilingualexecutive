document.addEventListener('alpine:init', () => {
    // Keep the existing form and its report mounted so edits, charts and downloads
    // use exactly the same Alpine state as the two-column desktop workspace.
    const phone = window.matchMedia('(max-width: 699px)');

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
        let pending = false;
        let current = 0;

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
            if (moveFocus) {
                Alpine.nextTick(() => {
                    if (!phone.matches || !grid.getClientRects().length || index !== current) return;
                    panels[index].focus({ preventScroll: true });
                    panels[index].scrollIntoView({ block: 'start', behavior: 'instant' });
                });
            }
        }

        function requestReport(event) {
            if (phone.matches && event.target.closest('[data-forge-run]')) pending = true;
        }
        inputs.addEventListener('click', requestReport, true);
        select(0, false);
        effect(() => getResult(value => {
            const available = Boolean(value && !value.error);
            // Until the first result, the original instructions remain below the form.
            nav.hidden = !available;
            grid.classList.toggle('forge-has-results', available);
            if (!available) {
                if (current) select(0, false);
                if (value?.error) pending = false;
                return;
            }
            if (pending) {
                pending = false;
                if (phone.matches && grid.getClientRects().length) select(1, true);
            }
        }));
        cleanup(() => {
            inputs.removeEventListener('click', requestReport, true);
            nav.remove();
        });
    });
});
