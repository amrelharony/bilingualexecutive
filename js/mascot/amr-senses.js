/* Turns what a visitor does on any page into one cue for Amr. Both books and
   the welcome page share it. Nothing typed, copied or selected is ever read,
   and nothing is stored. The host decides whether Amr is free to answer. */
(() => {
    'use strict';
    if (window.AmrSenses) return;

    const control = 'a[href],button,summary,[role=button],[data-amr-say]';
    // Amr himself, chat, open tools and directory cards have their own replies.
    const own = '#amr-page-companion,.mentor-dock,.amr-visitor,dialog,.tool-overlay,.directory-card,[data-tool-open=true] #app-content';
    const field = 'input,textarea,select,[contenteditable=true],[role=slider],[role=textbox]';
    // Minimum wait before the same cue can play again, in milliseconds.
    const rests = {point:7000, arrive:9000, take:1500, watch:4000, copy:5000, theme:1500, rush:12000, end:60000, leave:30000, back:20000};
    // An answer to a click may cut in. Everything else waits its turn.
    const urgent = new Set(['take','watch','copy','theme','back']);

    function bearing(from, to) {
        const dx = to.left + to.width / 2 - from.left - from.width / 2;
        const dy = to.top + to.height / 2 - from.top - from.height * .35;
        const angle = Math.atan2(-dy, Math.abs(dx)) * 180 / Math.PI;
        return 'spot-' + (dx < 0 ? 'left' : 'right') + '-' + (angle > 22 ? 'up' : angle < -18 ? 'down' : 'middle');
    }
    const visible = box => box.width && box.height && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth;
    const download = link => link.hasAttribute('download') || /\.(?:pdf|epub)$/i.test(link.pathname || '');

    // play(cue, {pose, caption}) returns true when Amr takes the cue.
    // listen(on) follows sound recordings that the page itself is playing.
    function start({figure, play, listen, kinds = Object.keys(rests)}) {
        const wanted = new Set(kinds);
        const last = new Map();
        const said = new WeakSet();
        const stop = new AbortController();
        const on = (target, type, run, capture = true) =>
            target.addEventListener(type, run, {capture, passive:true, signal:stop.signal});
        let lastAny = -Infinity;

        function cue(kind, detail = {}) {
            const now = performance.now();
            if (!wanted.has(kind) || document.hidden || now - (last.get(kind) ?? -Infinity) < rests[kind] ||
                !urgent.has(kind) && now - lastAny < 2600 || document.activeElement?.matches?.(field)) return false;
            if (!play(kind, detail)) return false;
            last.set(kind, now);
            lastAny = now;
            return true;
        }

        // A caption is said once a visit. After that he only points.
        function show(kind, el) {
            const box = el.getBoundingClientRect(), home = figure()?.getBoundingClientRect();
            if (!home?.width || !visible(box)) return false;
            const caption = said.has(el) ? '' : el.dataset.amrSay || '';
            const played = cue(kind, {pose:bearing(home, box), caption});
            if (played && caption) said.add(el);
            return played;
        }

        // Resting the mouse on something is interest. Passing over it is not.
        let target = null, dwell;
        function release() { clearTimeout(dwell); target = null; }
        on(document, 'pointerover', event => {
            if (event.pointerType !== 'mouse' || event.buttons) return;
            const found = event.target.closest?.(control);
            const el = found && (found.closest('[data-amr-say]') || found);
            if (el === target) return;
            release();
            if (!el || el.closest(own)) return;
            target = el;
            dwell = setTimeout(() => { if (target === el && el.isConnected) show('point', el); }, 320);
        });
        // Remember a pressed control. He has no need to point at it again.
        on(document, 'pointerdown', () => clearTimeout(dwell));

        on(document, 'click', event => {
            const el = event.target.closest?.('a[href],button');
            if (!el || el.closest(own)) return;
            // The first word of thanks waits until pointerdown has cleared the stage.
            if (el.matches('a[href]') && download(el)) setTimeout(() => cue('take', {caption:'Enjoy the book.'}), 60);
            // The same button can close the trailer again.
            else if (el.matches('[data-amr-watch]')) {
                // Opening it can scroll the page. Ask again once that is over.
                const tries = [60, 700, 1500];
                (function next() {
                    if (!tries.length) return;
                    const wait = tries.shift();
                    setTimeout(() => { if (el.getAttribute('aria-expanded') !== 'false' && !cue('watch')) next(); }, wait);
                })();
            }
        });
        on(document, 'copy', event => {
            if (event.isTrusted && !event.target?.closest?.(field)) setTimeout(() => cue('copy'), 60);
        });
        const recordings = new Set();
        if (listen) on(document, 'play', ({target}) => {
            if (target.tagName !== 'AUDIO' || recordings.has(target)) return;
            const own = new AbortController();
            const finish = () => {
                own.abort();
                recordings.delete(target);
                if (!recordings.size) listen(false);
            };
            // A player that leaves the page still tells its own listeners.
            for (const type of ['pause','ended','emptied','error']) target.addEventListener(type, finish, {signal:own.signal});
            recordings.add(target);
            listen(true);
        });
        let theme = document.documentElement.dataset.theme;
        on(window, 'series:color', event => {
            const next = event.detail?.theme;
            const changed = theme && next && next !== theme;
            theme = next;
            if (changed) setTimeout(() => cue('theme', {dark:next === 'dark'}), 120);
        });

        // Measure the page itself, never individual touches.
        const panes = new WeakMap();
        let settle;
        on(document, 'scroll', event => {
            release();
            const pane = event.target === document ? document.scrollingElement : event.target;
            if (!pane || pane.clientHeight < innerHeight * .6 || pane.closest?.('dialog')) return;
            const now = performance.now(), top = pane.scrollTop;
            let run = panes.get(pane);
            if (!run || now - run.at > 450) run = {from:run?.top ?? 0, since:now, steps:0, fast:false};
            run.at = now;
            run.steps++;
            if (now - run.since > 1100) { run.from = top; run.since = now; }
            // On a short page, most of its length at once is already a rush.
            const far = Math.max(innerHeight * 1.1, Math.min(innerHeight * 1.6, (pane.scrollHeight - pane.clientHeight) * .6));
            // A link that jumps down the page scrolls it in one step.
            if (run.steps > 2 && Math.abs(top - run.from) > far) run.fast = true;
            const down = top >= (run.top ?? top);
            run.top = top;
            panes.set(pane, run);
            clearTimeout(settle);
            settle = setTimeout(() => {
                if (run.fast) { run.fast = false; if (cue('rush')) return; }
                if (down && top > innerHeight * .6 && top + pane.clientHeight >= pane.scrollHeight - 12 && cue('end')) return;
                arrive();
            }, 620);
        });
        // Touch has no hover. When the page settles, show what has come into view.
        function arrive() {
            for (const el of document.querySelectorAll('[data-amr-say]')) {
                if (said.has(el) || el.closest(own)) continue;
                const box = el.getBoundingClientRect(), middle = box.top + box.height / 2;
                if (visible(box) && middle > innerHeight * .15 && middle < innerHeight * .75) { show('arrive', el); return; }
            }
        }

        let away;
        on(document.documentElement, 'pointerleave', event => {
            if (event.target !== document.documentElement || event.pointerType !== 'mouse' || event.clientY > 8) return;
            clearTimeout(away);
            away = setTimeout(() => cue('leave'), 250);
        });
        on(document.documentElement, 'pointerleave', event => { if (event.target === document.documentElement) release(); });
        on(document.documentElement, 'pointerenter', () => clearTimeout(away));
        let hiddenAt;
        on(document, 'visibilitychange', () => {
            if (document.hidden) { hiddenAt = Date.now(); release(); clearTimeout(settle); }
            else if (hiddenAt && Date.now() - hiddenAt > 12000) setTimeout(() => cue('back'), 500);
        });
        return {cue, stop() { stop.abort(); release(); clearTimeout(settle); clearTimeout(away); }};
    }
    // Book 2 and the plain pages draw Amr with human-ai/amr-figure.js.
    const clips = {take:'catch-book', watch:'popcorn', copy:'keep-quote', rush:'scroll-rush', end:'approve', leave:'goodbye', back:'glad-return'};
    function figurePlayer(figure, speak, style) {
        let last = '';
        return (kind, {pose, caption, dark}) => {
            // The mouse rests on a link before it is clicked. The click may cut that short.
            if (['quiet','professional'].includes(style()) || !figure.free(urgent.has(kind) ? last : '')) return false;
            last = pose || (kind === 'theme' ? dark ? 'lights-off' : 'lights-on' : clips[kind]);
            figure.react(last);
            speak(caption);
            return true;
        };
    }
    window.AmrSenses = Object.freeze({start, bearing, figurePlayer});

    // Book 1 and the welcome page. AmrStage still owns the figure, so a drag,
    // a hold, a running tool or a dialog always comes before one of these.
    if (!window.AmrLife || !window.AmrStage) return;
    const poses = {take:'catch-book', watch:'popcorn', copy:'keep-quote', rush:'scroll-rush', end:'save-place', hello:'wave'};
    const welcome = () => window.AmrStage.welcome;
    function answer(kind, {pose, caption}) {
        const life = window.AmrLife;
        // With a tool open, only a fast scroll is for him. amr-bench.js has the rest.
        if (kind === 'rush' && life.mode === 'playful' && /^tool-(?!(?:input|result)$)/.test(window.AmrPose?.current?.pose || ''))
            return !!window.AmrStage.work?.(poses.rush, window.AmrArt?.preview?.(poses.rush)?.duration || 2600, true);
        if (!['playful','balanced'].includes(life.mode) || life.cautious() || window.AmrRest?.active ||
            /^(?:tool-|thinking$|reading$|cheer$)/.test(window.AmrPose?.current?.pose || '')) return false;
        // The workspace already answers copying and the end of a page.
        if (!welcome() && ['copy','end'].includes(kind)) return false;
        const id = pose || poses[kind];
        return life.offer(id, {priority:5, caption, duration:Math.max(caption ? 3000 : 0, window.AmrArt?.preview?.(id)?.duration || 1700)});
    }
    const page = start({
        figure:() => document.querySelector('.amr-page-figure'), play:answer, listen:window.AmrStage.listen,
        kinds:['point','arrive','take','watch','copy','rush','end']
    });
    window.addEventListener('amr-welcome', () => setTimeout(() => {
        if (welcome()) answer('hello', {caption:'Hi, I’m Amr. Tap me to ask about the books.'});
    }, 700));
    window.addEventListener('pagehide', event => { if (!event.persisted) page.stop(); });
})();
