/* Number inputs can discard individual clipboard characters before 'input'
 * fires, turning a decimal into a much larger number or dropping a minus. */
(() => {
    function parseAmount(raw) {
        let text = raw.trim()
            .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660))
            .replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x6f0))
            .replace(/^[\u061c\u200e\u200f]*[−-]/, '-')
            .replace(/^\+/, '');
        // Accept groups only when unambiguous. A lone comma before three
        // digits could mean thousands OR a decimal. Ask instead of guessing.
        // Two or more groups can only be thousands.
        if (/^-?\d{1,3}(?:,\d{3})+\.\d+$/.test(text) || /^-?\d{1,3}(?:,\d{3}){2,}$/.test(text)) text = text.replaceAll(',', '');
        if (/^-?\d{1,3}(?:[ \u00a0\u202f٬]\d{3})+(?:[٫.,]\d+)?$/.test(text)) {
            text = text.replace(/[ \u00a0\u202f٬]/g, '');
        }
        if (/^-?\d{1,3},\d{3}$/.test(text)) return null;
        text = text.replace(/[٫,]/, '.');
        if (!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) || !Number.isFinite(Number(text))) return null;
        return text;
    }

    document.addEventListener('paste', event => {
        const field = event.target;
        if (event.defaultPrevented || !field.matches?.('input[type="number"]') ||
            field.disabled || field.readOnly || !event.clipboardData) return;
        const raw = event.clipboardData.getData('text/plain');
        if (!raw) return;
        const value = parseAmount(raw);
        if (value !== null && value === raw) return; // Keep native selection and undo for plain numbers.
        event.preventDefault();
        if (value === null) {
            const message = 'Number not pasted. Use digits and a decimal point, for example 1250.50.';
            field.setCustomValidity(message);
            field.reportValidity();
            window._toast?.(message, 'error');
            field.addEventListener('input', () => field.setCustomValidity(''), { once:true, capture:true });
            return;
        }
        // Number controls do not expose selection offsets. Localized amounts
        // replace the entire field, then use the tool's normal validation.
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles:true }));
        field.dispatchEvent(new Event('change', { bubbles:true }));
        if (!field.validity.valid) field.reportValidity();
    }, true);
})();
