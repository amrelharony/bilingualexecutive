// Native modal dialogs make the rest of the app inert, including the fixed
// Settings button. The menu item that opened the dialog is hidden on return.
document.addEventListener('alpine:init', () => {
    Alpine.data('communityDialog', () => ({
        syncPanel(visible) {
            const panel = this.$root;
            if (visible && !panel.open) {
                panel.showModal();
                panel.querySelector('.community-close').focus({ preventScroll: true });
                panel.scrollTop = 0;
            } else if (!visible && panel.open) {
                panel.close();
                document.querySelector('.app-options-toggle')?.focus({ preventScroll: true });
            }
        },
        // Wrap both directions within the currently visible tab or thread.
        trapTab(event) {
            const controls = [...this.$root.querySelectorAll('button, input, textarea, select, a[href], [tabindex]')]
                .filter(node => node.tabIndex >= 0 && !node.disabled && node.getClientRects().length);
            const first = controls[0], last = controls[controls.length - 1];
            if (!first) return;
            if (event.target === (event.shiftKey ? first : last)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            }
        }
    }));
});
