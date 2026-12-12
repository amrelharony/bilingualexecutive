/* ═══════════════════════════════════════════════════════════════
   GSAP ANIMATION ENGINE — ULTRA EDITION
   Dramatic, high-impact animations for the entire app
   ═══════════════════════════════════════════════════════════════ */

if (window.gsap && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

const APP_ANIM = (() => {

    if (!window.gsap) {
        // Optional animation must never prevent component registration.
        const skip = () => {};
        return Object.fromEntries(['animateTabSwitch', 'animateBookHero', 'animateMetroMap', 'animateToolCards', 'animateVipGrant', 'animateVipBoot', 'animateVipAscii', 'animateGlitchScramble', 'animateResolvePhase', 'animateConfettiBurst', 'animateSidebar', 'initScrollReveal', 'rescanScrollReveal', 'refreshScrollTrigger'].map(name=>[name,skip]));
    }
    const _timelines = {};
    let _scrollRevealInit = false;

    function _kill(key) {
        if (_timelines[key]) { _timelines[key].kill(); delete _timelines[key]; }
    }

    function _splitChars(el) {
        if (!el) return [];
        if (el.querySelector('.gsap-char')) return [...el.querySelectorAll('.gsap-char')];
        const text = el.textContent;
        if (!text || !text.trim()) return [];
        el.textContent = '';
        el.setAttribute('aria-label', text);
        return [...text].map(ch => {
            const span = document.createElement('span');
            span.className = 'gsap-char';
            span.textContent = ch === ' ' ? '\u00A0' : ch;
            span.setAttribute('aria-hidden', 'true');
            el.appendChild(span);
            return span;
        });
    }

    function _isLight() {
        return document.documentElement.getAttribute('data-theme') === 'light';
    }

    function _glowHi() {
        return _isLight()
            ? '0 0 18px rgba(21,128,61,0.5), 0 0 40px rgba(21,128,61,0.2)'
            : '0 0 18px rgba(74,222,128,0.6), 0 0 40px rgba(74,222,128,0.25)';
    }

    function _glowNone() { return '0 0 0px transparent'; }


    // ─── TAB SWITCHING ───────────────────────────────────────────
    let _tabSwitching = false;
    function animateTabSwitch(newMode, oldMode, container) {
        if (_tabSwitching || !container) return;

        const leaving = container.querySelector(`[x-show="viewMode === '${oldMode}'"]`);
        const entering = container.querySelector(`[x-show="viewMode === '${newMode}'"]`);
        if (!entering) return;

        _tabSwitching = true;
        const tl = gsap.timeline({
            onComplete: () => { _tabSwitching = false; }
        });

        // Leaving page turns away
        if (leaving && leaving.offsetParent !== null) {
            tl.to(leaving, {
                opacity: 0, rotateY: 30,
                transformPerspective: 800, transformOrigin: 'left center',
                duration: 0.35, ease: 'power3.in',
                onComplete: () => { gsap.set(leaving, { clearProps: 'all' }); }
            });
        }

        // Entering page turns in from the other side
        tl.fromTo(entering,
            { opacity: 0, rotateY: -30, transformPerspective: 800, transformOrigin: 'right center' },
            { opacity: 1, rotateY: 0, duration: 0.5, ease: 'power3.out',
              onComplete: () => { gsap.set(entering, { clearProps: 'all' }); }
            }, leaving ? '-=0.15' : 0
        );
    }

    // ─── BOOK HERO ───────────────────────────────────────────────
    function animateBookHero() {
        const intro = document.querySelector('.book-intro');
        if (!intro || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        _kill('book');
        _timelines.book = gsap.fromTo(intro, { y: 6 }, {
            y: 0, duration: 0.25, ease: 'power2.out', clearProps: 'transform'
        });
    }

    // ─── ACADEMY METRO MAP ───────────────────────────────────────
    function animateMetroMap() {
        const map = document.querySelector('[x-show="!activeChapterId"]');
        if (!map || map.offsetParent === null) return;

        _kill('metro');
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
        _timelines.metro = tl;

        const header     = map.querySelector('h1');
        const headerDesc = map.querySelector('p[class*="text-slate-400"]');
        const headerBtns = map.querySelectorAll('button[class*="rounded-lg"]');
        const progressBar = map.querySelector('[class*="mb-8"][class*="backdrop-blur"]');
        const line       = map.querySelector('.absolute.left-4');
        const parts      = map.querySelectorAll('h3[class*="uppercase"]');
        const cards      = map.querySelectorAll('[role="button"]');

        // Phase 1 — Spine materializes from center with green glow pulse
        if (line) {
            gsap.set(line, { scaleY: 0, transformOrigin: 'center', boxShadow: _glowNone() });
            tl.to(line, { scaleY: 1, duration: 0.8, ease: 'back.out(1.5)' });
            tl.to(line, { boxShadow: _glowHi(), duration: 0.3, ease: 'power2.out' }, '-=0.3');
            tl.to(line, { boxShadow: _glowNone(), duration: 0.5, ease: 'power2.inOut' });
        }

        // Phase 2 — Header unfolds from center (like covers opening)
        if (header) {
            gsap.set(header, { opacity: 0, scaleX: 0, transformOrigin: 'center' });
            tl.to(header, { opacity: 1, scaleX: 1, duration: 0.6, ease: 'power3.out' }, line ? '-=0.7' : '0');
        }
        if (headerDesc) {
            gsap.set(headerDesc, { opacity: 0, scaleX: 0, transformOrigin: 'center' });
            tl.to(headerDesc, { opacity: 1, scaleX: 1, duration: 0.5 }, '-=0.3');
        }

        // Phase 3 — Toolbar buttons fan in with perspective flip
        if (headerBtns.length) {
            gsap.set(headerBtns, {
                opacity: 0, rotateY: -60,
                transformPerspective: 600, transformOrigin: 'left center'
            });
            tl.to(headerBtns, {
                opacity: 1, rotateY: 0,
                duration: 0.4, stagger: 0.08, ease: 'back.out(1.5)'
            }, '-=0.25');
        }

        // Phase 4 — Progress bar materializes with green shimmer.
        // No scale here: scale(0.92) is centered, so if the timeline ever
        // gets killed/interrupted before the to-state runs, the bar stays
        // visually narrower than the headline (an 8% width loss → ~52px
        // left/right offset on desktop) which looks like a misalignment bug.
        if (progressBar) {
            gsap.set(progressBar, { opacity: 0, boxShadow: _glowNone() });
            tl.to(progressBar, { opacity: 1, duration: 0.5, ease: 'power2.out' }, '-=0.15');
            tl.to(progressBar, { boxShadow: _glowHi(), duration: 0.25 }, '-=0.2');
            tl.to(progressBar, { boxShadow: _glowNone(), duration: 0.4, ease: 'power2.inOut' });
        }

        // Phase 5 — Part labels flip from the spine
        if (parts.length) {
            gsap.set(parts, {
                opacity: 0, rotateY: -30, x: -10,
                transformPerspective: 600, transformOrigin: 'left center'
            });
            tl.to(parts, {
                opacity: 1, rotateY: 0, x: 0,
                duration: 0.45, stagger: 0.12, ease: 'power3.out'
            }, '-=0.5');
        }

        // Phase 6 — Chapter cards page-turn in with green glow flash
        if (cards.length) {
            gsap.set(cards, {
                opacity: 0, rotateY: -90,
                transformPerspective: 800, transformOrigin: 'left center',
                boxShadow: _glowNone()
            });
            tl.to(cards, {
                opacity: 1, rotateY: 0,
                duration: 0.55, stagger: 0.1, ease: 'power3.out',
                onComplete: () => {
                    cards.forEach(card => {
                        gsap.to(card, { boxShadow: _glowHi(), duration: 0.2, ease: 'power2.out' });
                        gsap.to(card, { boxShadow: _glowNone(), duration: 0.4, delay: 0.2, ease: 'power2.inOut' });
                    });
                }
            }, '-=0.6');
        }
    }

    // ─── TOOL CARDS ──────────────────────────────────────────────
    function animateToolCards() {
        const directory = document.querySelector('.tool-directory');
        if (!directory || !directory.offsetWidth || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        gsap.fromTo(directory, { y: 4 }, { y: 0, duration: 0.2, overwrite: true, clearProps: 'transform' });
    }

    // ─── VIP TERMINAL ────────────────────────────────────────────
    function animateVipGrant(el) {
        if (!el) return;
        const chars = _splitChars(el);
        if (!chars.length) return;
        gsap.set(chars, { opacity: 0, y: -15, scale: 1.5 });
        gsap.to(chars, {
            opacity: 1, y: 0, scale: 1,
            duration: 0.1, stagger: 0.04,
            ease: 'power2.out',
            onUpdate: function() {
                const progress = this.progress();
                const idx = Math.floor(progress * chars.length);
                chars.forEach((c, i) => {
                    c.style.textShadow = i <= idx
                        ? '0 0 16px rgba(0,255,65,0.9), 0 0 6px rgba(0,255,65,0.5), 0 0 40px rgba(0,255,65,0.3)'
                        : 'none';
                });
            }
        });
    }

    function animateVipBoot(lineEl) {
        if (!lineEl) return Promise.resolve();
        gsap.set(lineEl, { opacity: 0, x: -15 });
        return gsap.to(lineEl, {
            opacity: 1, x: 0, duration: 0.25, ease: 'power2.out'
        }).then();
    }

    function animateVipAscii(container) {
        if (!container) return;
        const pre = container.querySelector('pre');
        const subtitle = container.querySelector('p');
        const tl = gsap.timeline();

        if (pre) {
            gsap.set(pre, { opacity: 0, scale: 0.8, filter: 'blur(10px)', rotateX: -20 });
            tl.to(pre, {
                opacity: 1, scale: 1, filter: 'blur(0px)', rotateX: 0,
                duration: 0.8, ease: 'power4.out', transformPerspective: 600
            });
        }
        if (subtitle) {
            gsap.set(subtitle, { opacity: 0, y: 15 });
            tl.to(subtitle, { opacity: 1, y: 0, duration: 0.5 }, '-=0.3');
        }
    }

    // ─── NEW: GLITCH SCRAMBLE (char-cycle resolving to real text) ──
    function animateGlitchScramble(el, finalText, duration) {
        if (!el || !finalText) return;
        duration = duration || 1200;
        const GLYPHS = '!<>-_\\/[]{}—=+*^?#________';
        const chars = finalText.split('');
        const frames = 30;
        const interval = duration / frames;

        let frame = 0;
        const timer = setInterval(() => {
            frame++;
            const progress = frame / frames;
            const resolved = Math.floor(progress * chars.length);
            el.textContent = chars.map((c, i) => {
                if (i < resolved) return c;
                if (c === ' ') return ' ';
                return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
            }).join('');
            // Add RGB jitter
            if (typeof gsap !== 'undefined') {
                gsap.set(el, { x: gsap.utils.random(-4, 4), skewX: gsap.utils.random(-3, 3) });
            }
            if (frame >= frames) {
                clearInterval(timer);
                el.textContent = finalText;
                if (typeof gsap !== 'undefined') gsap.to(el, { x: 0, skewX: 0, duration: 0.2 });
            }
        }, interval);
    }

    // ─── NEW: RESOLVE PHASE (matrix fade + globe reveal + palette shift) ──
    function animateResolvePhase(container) {
        if (!container || typeof gsap === 'undefined') return;
        const globe = container.querySelector('.vip-globe-backdrop svg');
        const heading = container.querySelector('h1');
        const intro = container.querySelector('p');
        const status = container.querySelector('.mt-8');

        // Fade the matrix rain (sibling element)
        const rain = document.querySelector('.matrix-rain');
        if (rain) gsap.to(rain, { opacity: 0.1, duration: 1.2, ease: 'power2.out' });

        // Globe fade + scale in
        if (globe) {
            gsap.set(globe, { opacity: 0, scale: 0.6, rotation: -30 });
            gsap.to(globe, { opacity: 1, scale: 1, rotation: 0, duration: 1.4, ease: 'power3.out' });
        }
        // Heading character reveal
        if (heading) {
            const chars = _splitChars(heading);
            gsap.set(chars, { opacity: 0, y: 20, rotateX: -90 });
            gsap.to(chars, {
                opacity: 1, y: 0, rotateX: 0,
                duration: 0.5, stagger: 0.04, ease: 'back.out(1.4)', delay: 0.3
            });
        }
        if (intro) {
            gsap.set(intro, { opacity: 0, y: 10 });
            gsap.to(intro, { opacity: 1, y: 0, duration: 0.6, delay: 0.9 });
        }
        if (status) {
            gsap.set(status, { opacity: 0 });
            gsap.to(status, { opacity: 1, duration: 0.5, delay: 1.3 });
        }
    }

    // ─── NEW: CONFETTI BURST (celebration particles) ──
    function animateConfettiBurst(container, colors) {
        if (!container || typeof gsap === 'undefined') return;
        colors = colors || ['#06b6d4', '#fbbf24', '#00ff41'];
        const burst = document.createElement('div');
        burst.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:9999;overflow:hidden';
        container.appendChild(burst);

        const particles = [];
        for (let i = 0; i < 32; i++) {
            const p = document.createElement('span');
            const color = colors[i % colors.length];
            p.style.cssText = `position:absolute;left:50%;top:50%;width:8px;height:8px;background:${color};border-radius:2px;box-shadow:0 0 10px ${color};transform:translate(-50%,-50%);opacity:0`;
            burst.appendChild(p);
            particles.push(p);
        }

        gsap.to(particles, {
            x: () => gsap.utils.random(-400, 400),
            y: () => gsap.utils.random(-400, 400),
            rotation: () => gsap.utils.random(-360, 360),
            opacity: 1,
            duration: 0.9,
            ease: 'power3.out',
            stagger: 0.01,
            onComplete: () => {
                gsap.to(particles, {
                    opacity: 0,
                    y: '+=200',
                    duration: 0.6,
                    ease: 'power2.in',
                    onComplete: () => burst.remove()
                });
            }
        });
    }

    // ─── FLOATING SIDEBAR ────────────────────────────────────────
    function animateSidebar(container, show) {
        if (!container) return;
        const items = container.querySelectorAll('.sidebar-item');
        if (show) {
            gsap.to(container, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out', overwrite: true });
            if (items.length) {
                gsap.fromTo(items,
                    { opacity: 0, x: 25, scale: 0.9, rotateY: -20, transformPerspective: 600 },
                    { opacity: 1, x: 0, scale: 1, rotateY: 0, duration: 0.35, stagger: 0.06, ease: 'back.out(2)', overwrite: true }
                );
            }
        } else {
            gsap.to(container, { opacity: 0, x: 25, duration: 0.3, ease: 'power2.in', overwrite: true });
        }
    }

    // ─── SCROLL REVEAL ───────────────────────────────────────────
    // Reveals data-gsap="reveal" elements as they enter the viewport.
    //
    // Why IntersectionObserver instead of GSAP ScrollTrigger:
    // The page's actual scroll container is <main class="overflow-y-auto">,
    // but ScrollTrigger listens to window scroll. Result: triggers were
    // created at init, evaluated once against an unsettled layout (often
    // while the landing/preloader was still in front), and never re-fired
    // because the window never scrolled. Elements that didn't fire stayed
    // at the from-state (opacity:0, x/y offset) — most visibly the
    // Executive Summary header on the book tab. Refreshing ScrollTrigger
    // on viewMode change masked the bug (which is why it appeared after
    // navigating away and back), but never on first load.
    //
    // IntersectionObserver works against any ancestor scroll container and
    // re-fires whenever an element crosses the threshold, regardless of
    // which element the scroll happens on. It also fires on layout shifts
    // (fonts loading, images sizing, parents un-hiding) without needing a
    // manual refresh.
    let _ioReveal = null;
    let _ioRevealAttached = new WeakSet();
    function initScrollReveal() {
        if (_scrollRevealInit) return;
        _scrollRevealInit = true;
        const reduced = typeof window._reducedMotion === 'function' && window._reducedMotion();
        const els = document.querySelectorAll('[data-gsap="reveal"]');

        if (reduced) {
            els.forEach(el => gsap.set(el, { opacity: 1, clearProps: 'transform,filter' }));
            return;
        }

        const profile = (typeof window._getMoodProfile === 'function') ? window._getMoodProfile() : { ds: 1, ease: 'power3.out' };

        const playReveal = (el) => {
            if (el.dataset.gsapPlayed === '1') return;
            el.dataset.gsapPlayed = '1';

            const from = el.dataset.gsapFrom || 'bottom';
            const delay = parseFloat(el.dataset.gsapDelay) || 0;
            // Use fromTo so we don't depend on the element's "current" value
            // at call time (gsap.set above pre-applied opacity:0, so gsap.from
            // would animate from 0 to 0).
            const fromState = { opacity: 0 };
            const toState = { opacity: 1, x: 0, y: 0, scale: 1, rotateY: 0,
                              duration: 0.8 * profile.ds, ease: profile.ease,
                              delay, overwrite: true };
            if (from === 'bottom') { fromState.y = 40; }
            else if (from === 'left') { fromState.x = -40; }
            else if (from === 'right') { fromState.x = 40; }
            else if (from === 'scale') { fromState.scale = 0.85; fromState.y = 20; }
            else if (from === 'page') {
                fromState.rotateY = -30;
                fromState.transformPerspective = 800;
                fromState.transformOrigin = 'left center';
            }
            gsap.fromTo(el, fromState, toState);
        };

        // Pre-set the from-state so elements don't flash at full opacity
        // before the IntersectionObserver fires. (gsap.set is synchronous.)
        els.forEach(el => {
            const from = el.dataset.gsapFrom || 'bottom';
            const fromState = { opacity: 0 };
            if (from === 'bottom') fromState.y = 40;
            else if (from === 'left') fromState.x = -40;
            else if (from === 'right') fromState.x = 40;
            else if (from === 'scale') { fromState.scale = 0.85; fromState.y = 20; }
            else if (from === 'page') {
                fromState.rotateY = -30;
                fromState.transformPerspective = 800;
                fromState.transformOrigin = 'left center';
            }
            gsap.set(el, fromState);
        });

        // Build (or rebuild) a single shared observer rooted at <main>.
        const root = document.querySelector('main') || null;
        if (_ioReveal) _ioReveal.disconnect();
        _ioReveal = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                if (entry.isIntersecting && entry.intersectionRatio > 0) {
                    playReveal(entry.target);
                    _ioReveal.unobserve(entry.target);
                }
            }
        }, {
            root,
            // Trigger when ~8% of the element is in view (matches the old
            // ScrollTrigger 'top 92%' behavior — element top crosses the
            // 92% line of the viewport).
            rootMargin: '0px 0px -8% 0px',
            threshold: 0.01,
        });
        els.forEach(el => {
            if (!_ioRevealAttached.has(el)) {
                _ioReveal.observe(el);
                _ioRevealAttached.add(el);
            }
        });

        // Safety net: if any reveal element is already in the viewport at
        // init time but the observer hasn't fired yet (very rare race in
        // some browsers when the root is just-rendered), force-play it on
        // the next frame. This guarantees the user never lands on a page
        // with stuck opacity:0 content.
        requestAnimationFrame(() => {
            const vh = window.innerHeight;
            els.forEach(el => {
                if (el.dataset.gsapPlayed === '1') return;
                const r = el.getBoundingClientRect();
                if (r.height === 0) return; // hidden parent — wait for IO
                if (r.top < vh && r.bottom > 0) {
                    playReveal(el);
                    if (_ioReveal) _ioReveal.unobserve(el);
                }
            });
        });
    }

    // Re-scan for any new reveal targets that were added after initial init
    // (e.g., when a tab swap renders content that wasn't measurable before).
    // Idempotent: already-played elements are skipped via the dataset flag.
    function rescanScrollReveal() {
        if (!_scrollRevealInit) { initScrollReveal(); return; }
        const els = document.querySelectorAll('[data-gsap="reveal"]');
        const vh = window.innerHeight;
        els.forEach(el => {
            if (el.dataset.gsapPlayed === '1') return;
            if (_ioReveal && !_ioRevealAttached.has(el)) {
                _ioReveal.observe(el);
                _ioRevealAttached.add(el);
            }
            const r = el.getBoundingClientRect();
            if (r.height > 0 && r.top < vh && r.bottom > 0) {
                // Already in viewport now — fire directly so we don't wait
                // for the IO callback (which can be a frame late).
                if (el.dataset.gsapFrom) {
                    el.dataset.gsapPlayed = '1';
                    gsap.fromTo(el,
                        (() => {
                            const from = el.dataset.gsapFrom;
                            const s = { opacity: 0 };
                            if (from === 'left') s.x = -40;
                            else if (from === 'right') s.x = 40;
                            else if (from === 'scale') { s.scale = 0.85; s.y = 20; }
                            else if (from === 'page') { s.rotateY = -30; s.transformPerspective = 800; s.transformOrigin = 'left center'; }
                            else s.y = 40;
                            return s;
                        })(),
                        { opacity: 1, x: 0, y: 0, scale: 1, rotateY: 0, duration: 0.6, ease: 'power3.out', overwrite: true }
                    );
                    if (_ioReveal) _ioReveal.unobserve(el);
                }
            }
        });
    }

    function refreshScrollTrigger() {
        window.ScrollTrigger?.refresh();
        // Reveals are now driven by IntersectionObserver, not ScrollTrigger,
        // so callers that "refresh on tab change" also need to re-scan
        // for in-viewport reveal targets that were previously hidden.
        rescanScrollReveal();
    }

    return {
        animateTabSwitch,
        animateBookHero,
        animateMetroMap,
        animateToolCards,
        animateVipGrant,
        animateVipBoot,
        animateVipAscii,
        animateGlitchScramble,
        animateResolvePhase,
        animateConfettiBurst,
        animateSidebar,
        initScrollReveal,
        rescanScrollReveal,
        refreshScrollTrigger,
    };
})();
