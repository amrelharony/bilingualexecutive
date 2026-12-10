document.addEventListener('alpine:init', () => {
    // Most diagnostics stack the report below a long form on phones.
    Alpine.directive('radar-results', (panel, { expression }, { evaluateLater, effect, cleanup }) => {
        const tool = panel.closest('.radar-tool');
        const inputs = tool.querySelector('[data-radar-inputs]');
        const run = inputs.querySelector('[data-radar-run]');
        const phone = window.matchMedia('(max-width: 699px)');
        const readResult = evaluateLater(expression);
        let requested = false;

        const toolbar = document.createElement('div');
        toolbar.className = 'radar-report-nav';
        const title = document.createElement('h3');
        title.textContent = 'Results';
        title.tabIndex = -1;
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.textContent = 'Edit inputs';
        toolbar.append(title, edit);
        panel.prepend(toolbar);

        const focusSection = (element) => {
            element.focus({ preventScroll: true });
            element.scrollIntoView({ block: 'start' });
        };
        edit.addEventListener('click', () => focusSection(inputs));
        const onRun = () => { requested = phone.matches; };
        run.addEventListener('click', onRun, true);

        effect(() => readResult(result => {
            toolbar.hidden = !result;
            if (!result || !requested) return;
            requested = false;
            Alpine.nextTick(() => {
                if (phone.matches && panel.getClientRects().length &&
                    (document.activeElement === run || document.activeElement === document.body)) {
                    focusSection(title);
                }
            });
        }));

        cleanup(() => {
            run.removeEventListener('click', onRun, true);
            toolbar.remove();
        });
    });
});
