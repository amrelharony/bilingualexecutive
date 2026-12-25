document.addEventListener('alpine:init', () => {
    const decision = '[data-sim-choice],[data-sim-option],[data-sim-record],[data-sim-advance]';
    // A double click is one decision. Games advance at once, so its second
    // click would answer the next question before the visitor has read it.
    // The time between clicks decides. Browsers count quick single presses on one spot
    // as double clicks too, and pressing the same button every week is normal play.
    let last = { time: -Infinity };
    document.addEventListener('click', event => {
        const button = event.target.closest?.('button');
        if (!event.detail || !button?.closest('[x-sim-stage],.omar-sim')) return; // Enter and Space have detail 0
        const decides = button.matches(decision);
        // Only a second press on the same spot is a double click. Right after a decision
        // it may press nothing there, "Play Again" on the result included.
        if ((decides || last.decides) && event.timeStamp - last.time < 300 &&
            Math.hypot(event.clientX - last.x, event.clientY - last.y) < 40) {
            event.preventDefault();
            event.stopImmediatePropagation();
            return;
        }
        last = { time: event.timeStamp, x: event.clientX, y: event.clientY, decides };
    }, true);

    // Each game supplies only the state that advances its decision, never a ticking timer.
    Alpine.directive('sim-stage', (panel, { expression }, { evaluateLater, effect, cleanup }) => {
        const readStage = evaluateLater(expression);
        const id = panel.getAttributeNames().find(name => name.startsWith('x-sim-guide:'))?.split(':')[1];
        const state = Alpine.$data(panel);
        const clock = {
            silobreaker: ['timerInterval', 'startTimer'],
            zombieroom: ['timerInterval', 'startTimer'],
            redscreen: ['timerInterval', 'startTimer'],
            lighthouseconsole: ['demoTimerHandle', 'resumeDemoTimer'],
            future: ['timer', 'playSimulation']
        }[id];
        if (clock) {
            const [handle, start] = clock;
            let paused = false;
            let disposed = false;
            const stop = () => {
                clearInterval(state[handle]);
                state[handle] = null;
            };
            const syncClock = () => {
                if (disposed) return;
                const running = id === 'future' ? state.isPlaying && !state.activeEvent :
                    state.active && !state.gameOver && (id !== 'silobreaker' || state.roundActive) &&
                    (id !== 'lighthouseconsole' || state.inDemo);
                if (!running) { paused = false; return; }
                if (state.currentTab !== id || document.hidden) {
                    if (state[handle]) { stop(); paused = true; }
                } else if (paused) {
                    paused = false;
                    if (!state[handle]) state[start]();
                }
            };
            effect(() => {
                // Listen to navigation and timer replacement, never to each tick.
                void state.currentTab;
                void state[handle];
                queueMicrotask(syncClock);
            });
            document.addEventListener('visibilitychange', syncClock);
            cleanup(() => {
                disposed = true;
                document.removeEventListener('visibilitychange', syncClock);
                stop();
            });
        }
        let lastStage;
        let completed;
        const visible = node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
        const firstVisible = (root, selector) => [...root.querySelectorAll(selector)].find(visible);
        const remember = event => {
            if (event.type === 'submit' || event.target.closest(decision)) {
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
                if (stage === 'result') {
                    if (firstVisible(panel, '.sim-outcome')) {
                        Alpine.store('gamification')?.recordSimulation?.(id);
                        if (clock && window.AmrToolActivity?.simulationFinished) {
                            window.AmrToolActivity.simulationFinished(panel);
                        } else {
                            completed?.();
                        }
                    }
                    completed = null;
                }
                const focused = document.activeElement;
                // Tapping in WebKit often leaves focus on the scroll region.
                // Preserve focus in other controls and dialogs, including chat.
                if (focused && !panel.contains(focused) && !focused.contains(panel)) return;
                if (document.querySelector('dialog[open]')) return;
                const selector = stage === 'result' || stage === 'leaderboard' ? '.sim-outcome'
                    : stage === 'brief' ? '.sim-briefing, .sim-briefing-options' : '.sim-play';
                const content = firstVisible(panel, selector) || panel;
                const step = firstVisible(content, '[data-sim-feedback]') || content;
                const heading = firstVisible(step, '[data-sim-question]')
                    || [...step.querySelectorAll('h2,h3,h4,p')].find(node => visible(node) && !node.closest('button') && node.textContent.trim());
                const target = heading || step;
                target.setAttribute('tabindex', '-1');
                target.focus({ preventScroll: true });
                const result = stage === 'result';
                // Keep the opening icon and week label with their heading on
                // taller screens. In landscape, prioritize the verdict itself.
                const anchor = result && content !== panel &&
                    target.getBoundingClientRect().top - content.getBoundingClientRect().top < window.innerHeight / 4
                    ? content : target;
                anchor.scrollIntoView({ block: result ? 'start' : 'nearest', behavior: 'instant' });
                // Leaving controls can stay in layout while their Alpine transition runs.
                if (result) setTimeout(() => {
                    if (stage !== lastStage || !visible(panel) || document.activeElement !== target) return;
                    if (anchor.getBoundingClientRect().top < 64)
                        anchor.scrollIntoView({block:'start', behavior:'instant'});
                }, 250);
            }));
        }));
    });
});
