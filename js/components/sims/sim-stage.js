document.addEventListener('alpine:init', () => {
    // Each game supplies only the state that advances its decision, never a ticking timer.
    Alpine.directive('sim-stage', (panel, { expression }, { evaluateLater, effect, cleanup }) => {
        const readStage = evaluateLater(expression);
        let lastStage;
        let completed;
        const visible = node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
        const firstVisible = (root, selector) => [...root.querySelectorAll(selector)].find(visible);
        const remember = event => {
            if (event.type === 'submit' || event.target.closest('[data-sim-choice],[data-sim-option],[data-sim-record],[data-sim-advance]')) {
                completed = window.captureBookToolResult(panel);
            }
        };
        panel.addEventListener('click', remember, true);
        panel.addEventListener('submit', remember, true);
        cleanup(() => {
            panel.removeEventListener('click', remember, true);
            panel.removeEventListener('submit', remember, true);
        });

        effect(() => readStage(stage => {
            const previous = lastStage;
            lastStage = stage;
            if (previous === undefined || previous === stage || !visible(panel)) return;

            Alpine.nextTick(() => requestAnimationFrame(() => {
                if (stage !== lastStage || !visible(panel)) return;
                if (stage === 'result') { completed?.(); completed = null; }
                const focused = document.activeElement;
                if (focused !== document.body && !panel.contains(focused)) return;
                const selector = stage === 'result' || stage === 'leaderboard' ? '.sim-outcome'
                    : stage === 'brief' ? '.sim-briefing, .sim-briefing-options' : '.sim-play';
                const content = firstVisible(panel, selector) || panel;
                const step = firstVisible(content, '[data-sim-feedback]') || content;
                const heading = firstVisible(step, '[data-sim-question]')
                    || [...step.querySelectorAll('h2,h3,h4,p')].find(node => visible(node) && !node.closest('button') && node.textContent.trim());
                const target = heading || step;
                target.setAttribute('tabindex', '-1');
                target.focus({ preventScroll: true });
                target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            }));
        }));
    });
});
