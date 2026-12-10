document.addEventListener('alpine:init', () => {
    Alpine.directive('study-copy', (button, { expression }, { evaluate, cleanup }) => {
        const notice = document.createElement('span');
        notice.className = 'study-copy-status';
        notice.setAttribute('role', 'status');
        button.after(notice);
        let manual;
        let timer;

        async function copy() {
            const content = evaluate(expression);
            if (!content) return;
            manual?.remove();
            clearTimeout(timer);
            try {
                await navigator.clipboard.writeText(content);
                notice.textContent = 'Copied';
                timer = setTimeout(() => { notice.textContent = ''; }, 2500);
            } catch {
                notice.textContent = 'Select and copy the text below.';
                manual = document.createElement('textarea');
                manual.className = 'study-manual-copy';
                manual.readOnly = true;
                manual.setAttribute('aria-label', 'Text to copy');
                manual.value = content;
                notice.after(manual);
                manual.focus();
                manual.select();
            }
        }

        button.addEventListener('click', copy);
        cleanup(() => {
            clearTimeout(timer);
            button.removeEventListener('click', copy);
            notice.remove();
            manual?.remove();
        });
    });
});
