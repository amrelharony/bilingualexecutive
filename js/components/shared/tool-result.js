// Custom workspaces identify their result value and the actions that can produce it.
// A restored report, opening a page, or a run that fails validation produces no signal.
window.captureBookToolResult = panel => window.AmrToolActivity?.resultFor?.(panel)
    || (() => panel.dispatchEvent(new CustomEvent('amr-tool-result', { bubbles: true })));

document.addEventListener('alpine:init', () => {
    Alpine.directive('amr-result', (panel, { expression }, { evaluateLater, effect, cleanup }) => {
        const read = evaluateLater(expression);
        const inputs = panel.querySelector('[data-review-inputs]');
        if (inputs) {
            const run = inputs.querySelector('.immune-actions, button[data-amr-run]');
            const dispose = window.RunReview.mount(panel, inputs, panel.querySelector('[data-review-report]'), run);
            if (dispose) cleanup(dispose);
        }
        let value;
        let requested = false;
        let baseline;
        function request(event) {
            const trigger = event.target.closest('[data-amr-run]');
            if (!trigger || trigger.matches(':disabled')) return;
            if (trigger.matches('form') && event.type !== 'submit') return;
            if (event.type === 'keydown' && (event.key !== 'Enter' || !trigger.matches('input'))) return;
            baseline = value;
            requested = window.captureBookToolResult(panel);
        }
        const events = ['click', 'keydown', 'submit'];
        events.forEach(type => panel.addEventListener(type, request, true));
        effect(() => read(next => {
            value = next;
            if (!requested || next === baseline || next == null || next === false || next === '') return;
            if (!window.RunReview?.discard?.(panel) && panel.getClientRects().length) requested();
            requested = false;
        }));
        cleanup(() => events.forEach(type => panel.removeEventListener(type, request, true)));
    });
});
