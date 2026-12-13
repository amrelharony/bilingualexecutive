/* Quick settings for the on-page character. The chat owns its draft throughout. */
(() => {
    'use strict';

    const corners = [
        ['top-left', 'Top left'], ['top-right', 'Top right'],
        ['bottom-left', 'Bottom left'], ['bottom-right', 'Bottom right'],
        ['auto', 'Automatic']
    ];
    const looks = [['agile', 'Agile Amr'], ['executive', 'Executive Amr']];
    const shortcut = 'Control+J Meta+J';
    const launcher = '.amr-page-figure,[data-amr-settings-ask],.chapter-chat';
    document.querySelectorAll(launcher).forEach(el => el.setAttribute('aria-keyshortcuts', shortcut));

    function choices(group, items) {
        return items.map(([value, name]) =>
            '<label><input type="radio" name="amr-' + group + '" value="' + value + '"><span>' + name + '</span></label>'
        ).join('');
    }

    function attach(panel) {
        const trigger = panel?.querySelector('.amr-chat-more');
        if (!trigger || panel.querySelector('#amr-placement')) return;
        const pop = document.createElement('section');
        pop.id = 'amr-placement';
        pop.hidden = true;
        pop.setAttribute('role', 'dialog');
        pop.setAttribute('aria-label', 'Amr options');
        pop.innerHTML =
            '<fieldset><legend>Move Amr</legend><div class="amr-placement-grid">' + choices('corner', corners) + '</div></fieldset>' +
            '<fieldset><legend>Appearance</legend><div class="amr-placement-grid">' + choices('look', looks) + '</div></fieldset>' +
            '<div class="amr-placement-motion"></div>' +
            '<p role="status" aria-atomic="true"></p>' +
            '<footer><span>Toggle chat <kbd></kbd></span><button type="button">Done</button></footer>';
        pop.querySelector('kbd').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ J' : 'Ctrl J';
        const status = pop.querySelector('[role=status]');
        const motion = pop.querySelector('.amr-placement-motion');
        const controls = pop.querySelectorAll('input');
        trigger.setAttribute('aria-controls', pop.id);
        trigger.setAttribute('aria-expanded', 'false');
        panel.append(pop);

        function refresh() {
            const corner = window.AmrStage?.corner?.();
            const appearance = window.AmrAgile?.appearance;
            for (const control of controls) {
                const position = control.name === 'amr-corner';
                control.checked = control.value === (position ? corner : appearance);
                control.disabled = position ? !window.AmrStage?.place : !window.AmrAgile?.setAppearance;
            }
            if (corner === 'custom') status.textContent = 'Amr is pinned where you dragged him.';
        }

        function size() {
            const header = trigger.closest('.amr-chat-bar') || trigger;
            const top = Math.round(header.getBoundingClientRect().bottom - panel.getBoundingClientRect().top);
            pop.style.setProperty('--amr-menu-top', Math.max(0, top) + 'px');
        }
        const resize = window.ResizeObserver && new ResizeObserver(size);
        let tiltHome;
        function open(keyboard) {
            // Move the actual, pre-bound control. The sensor permission request
            // needs the reader's trusted tap, which a proxy click would lose.
            const tilt = document.querySelector('.app-options-panel [data-amr-tilt]');
            if (tilt && !tilt.hidden) {
                tiltHome = document.createComment('Amr tilt control');
                tilt.before(tiltHome);
                motion.append(tilt);
            }
            status.textContent = '';
            refresh();
            trigger.setAttribute('aria-expanded', 'true');
            pop.hidden = false;
            pop.scrollTop = 0;
            size();
            resize?.observe(trigger.closest('.amr-chat-bar') || trigger);
            const selected = pop.querySelector('input:checked:enabled') || pop.querySelector('input:enabled') ||
                pop.querySelector('footer button');
            selected.focus({preventScroll:!keyboard});
        }
        function close(restoreFocus = true) {
            if (pop.hidden) return;
            resize?.disconnect();
            pop.hidden = true;
            trigger.setAttribute('aria-expanded', 'false');
            if (tiltHome) {
                tiltHome.replaceWith(motion.firstElementChild);
                tiltHome = null;
            }
            if (restoreFocus && panel.open) trigger.focus({preventScroll:true});
        }

        trigger.addEventListener('click', event => pop.hidden ? open(event.detail === 0) : close());
        pop.querySelector('footer button').addEventListener('click', () => close());
        pop.addEventListener('change', event => {
            const control = event.target;
            if (control.name === 'amr-corner') {
                window.AmrStage.place(control.value);
                refresh();
                const choice = corners.find(([id]) => id === window.AmrStage.corner());
                const off = document.querySelector('[data-amr-page-toggle]')?.getAttribute('aria-pressed') === 'false';
                status.textContent = !control.checked || !choice ? 'Could not change the position.' :
                    off ? choice[1] + ' selected. Turn on Amr in Settings to see him.' :
                    control.value === 'auto' ? 'Automatic positioning is on.' :
                    'Amr will appear at the ' + choice[1].toLowerCase() + ' when you close chat.';
            } else if (control.name === 'amr-look') {
                window.AmrAgile.setAppearance(control.value);
                refresh();
                status.textContent = control.checked ?
                    looks.find(([id]) => id === control.value)[1] + ' selected.' : 'Could not switch appearance.';
            }
        });
        panel.addEventListener('close', () => close(false));
        panel.addEventListener('cancel', event => {
            if (pop.hidden) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            close();
        }, true);
        panel.addEventListener('focusin', event => {
            // A pointer on label text can focus the parent dialog before the
            // label's native click forwards to its radio. Let that click finish.
            if (!pop.hidden && event.target !== panel && !trigger.contains(event.target) && !pop.contains(event.target)) close(false);
        });
        panel.addEventListener('click', event => {
            if (pop.hidden || trigger.contains(event.target) || pop.contains(event.target)) return;
            // A backdrop tap dismisses one layer at a time.
            if (event.target === panel) event.stopImmediatePropagation();
            close(event.target === panel);
        }, true);
    }

    const chat = () => document.getElementById('amr-chat');
    window.addEventListener('amr-chat-loaded', () => attach(chat()));
    // Direct opens (e.g. the command palette) may skip the deferred loader.
    document.addEventListener('click', event => {
        if (event.target.closest?.('#amr-chat .amr-chat-more')) attach(chat());
    }, true);
    attach(chat());

    document.addEventListener('keydown', event => {
        if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.shiftKey ||
            event.ctrlKey === event.metaKey || event.key.toLowerCase() !== 'j') return;
        const panel = chat();
        const modals = document.querySelectorAll('dialog[open]:not(#amr-chat),[aria-modal="true"]:not(#amr-chat):not(dialog)');
        if (Array.from(modals).some(el => el.getClientRects().length)) return;
        const active = event.target instanceof Element ? event.target : document.activeElement;
        if (active.isContentEditable || active.closest?.('input:not([type=radio]),select,textarea,[role=textbox],[role=combobox]')) {
            if (!panel?.open || !active.matches('.mascot-input') || active.value) return;
        }
        if (panel?.open) {
            event.preventDefault();
            panel.close();
            return;
        }
        const invoker = Array.from(document.querySelectorAll(launcher + ',.app-options-toggle'))
            .find(button => !button.closest('[hidden],[inert]') && button.getClientRects().length);
        if (!invoker || !window.openAmr || document.body.classList.contains('zen-mode')) return;
        event.preventDefault();
        window.openAmr(active === document.body ? invoker : active);
    });
})();
