/* ═══════════════════════════════════════════════════════════════
   EMOTION-DRIVEN GSAP ANIMATION PROFILES (F4)
   Duration / stagger / ease scalars keyed by the Mood Engine.
   animations.js reads via window._getMoodProfile().
   ═══════════════════════════════════════════════════════════════ */

(function () {
    const MOOD_PROFILES = {
        warm:       { ds: 1.0, ss: 0.08, ease: 'power2.out',          parallax: 0.6 },
        focused:    { ds: 0.7, ss: 0.04, ease: 'power4.out',          parallax: 0.3 },
        playful:    { ds: 1.1, ss: 0.10, ease: 'elastic.out(1,0.45)', parallax: 0.8 },
        melancholy: { ds: 1.4, ss: 0.12, ease: 'power2.inOut',        parallax: 0.4 },
        intense:    { ds: 0.8, ss: 0.05, ease: 'power3.out',          parallax: 1.1 },
    };

    window._MOOD_PROFILES = MOOD_PROFILES;

    window._getMoodProfile = function () {
        try {
            const m = (window.Alpine && Alpine.store && Alpine.store('mood'))
                ? Alpine.store('mood').current
                : 'warm';
            return MOOD_PROFILES[m] || MOOD_PROFILES.warm;
        } catch (_) {
            return MOOD_PROFILES.warm;
        }
    };

    window._reducedMotion = function () {
        try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
        catch (_) { return false; }
    };
})();
