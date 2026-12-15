document.addEventListener('alpine:init', () => {
    const dialog = document.getElementById('precise-value-dialog');
    const form = dialog.querySelector('form');
    const field = form.elements.namedItem('amount');
    const heading = dialog.querySelector('h2');
    const limits = dialog.querySelector('[data-limits]');
    const error = dialog.querySelector('[role="alert"]');
    let activeRange;
    let opener;

    function nameOf(range) {
        const name = range.getAttribute('aria-label') || range.labels?.[0]?.textContent ||
            range.parentElement.querySelector('label')?.textContent;
        return name?.replace(/\s+/g, ' ').trim() || 'Slider value';
    }

    function open(range, button) {
        activeRange = range;
        opener = button;
        heading.textContent = nameOf(range);
        field.min = range.min || '0';
        field.max = range.max || '100';
        field.step = range.step || '1';
        field.inputMode = Number(field.min) < 0 ? 'text' : field.step === 'any' || Number(field.step) % 1 ? 'decimal' : 'numeric';
        field.value = range.value;
        limits.textContent = 'From ' + field.min + ' to ' + field.max +
            (field.step !== 'any' && field.step !== '1' ? ', in steps of ' + field.step : '') + '.';
        error.textContent = '';
        field.removeAttribute('aria-invalid');
        dialog.showModal();
        field.focus();
        field.select();
    }

    field.addEventListener('input', () => {
        field.removeAttribute('aria-invalid');
        error.textContent = '';
    });
    form.addEventListener('submit', event => {
        event.preventDefault();
        if (!activeRange || !activeRange.isConnected) { dialog.close(); return; }
        if (!field.validity.valid) {
            field.setAttribute('aria-invalid', 'true');
            error.textContent = field.validity.stepMismatch ? 'Use increments of ' + field.step + ', starting at ' + field.min + '.' :
                'Enter a number from ' + field.min + ' to ' + field.max + '.';
            field.focus();
            return;
        }
        if (Number(activeRange.value) !== Number(field.value)) {
            activeRange.value = field.value;
            activeRange.dispatchEvent(new Event('input', { bubbles: true }));
            activeRange.dispatchEvent(new Event('change', { bubbles: true }));
        }
        dialog.close();
    });
    dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
        if (opener?.getClientRects().length) opener.focus({ preventScroll: true });
        opener = activeRange = null;
    });
    window.addEventListener('hashchange', () => { if (dialog.open) dialog.close(); });

    Alpine.directive('precise-value', (range, _, { evaluateLater, effect, cleanup }) => {
        if (range.hasAttribute('data-native-range')) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'precise-value-button';
        button.setAttribute('aria-haspopup', 'dialog');
        button.innerHTML = '<i class="fa-regular fa-keyboard" aria-hidden="true"></i> Type value';
        const anchor = range.closest('label') || range;
        anchor.after(button);
        const setAccessibleName = () => {
            button.setAttribute('aria-label', 'Type value for ' + nameOf(range));
            button.disabled = range.disabled;
        };
        const paintTrack = () => {
            const min = Number(range.min || 0);
            const span = Number(range.max || 100) - min;
            range.style.setProperty('--range-progress', (span > 0 ? 100 * (range.valueAsNumber - min) / span : 0) + '%');
        };
        const binding = range.getAttributeNames().find(name => name.startsWith('x-model') || name === ':value');
        if (binding) {
            const read = evaluateLater(range.getAttribute(binding));
            effect(() => read(() => Alpine.nextTick(() => { paintTrack(); setAccessibleName(); })));
        }
        range.addEventListener('input', paintTrack);
        Alpine.nextTick(setAccessibleName);
        const observer = new MutationObserver(setAccessibleName);
        observer.observe(range, { attributes: true, attributeFilter: ['aria-label', 'disabled'] });
        button.addEventListener('click', () => open(range, button));
        cleanup(() => {
            if (range === activeRange && dialog.open) dialog.close();
            range.removeEventListener('input', paintTrack);
            observer.disconnect();
            button.remove();
        });
    });
});
