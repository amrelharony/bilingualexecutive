/**
 * DialectEngine — shared multi-archetype dialect translator
 *
 * Consumed by:
 *  - js/components/radar/bilingual-boardroom.js (Tier A #1, Round 1)
 *  - js/components/forge/jargon-builder.js (Live Bilingual Translator upgrade, Round 2)
 *
 * Loaded BEFORE both consumer scripts in index.html. Must remain backward-compatible —
 * boardroom delegates `translateFor(arch)` to `translate(text, arch.id)` here.
 *
 * Anchored to: Ch.8 Bilingual Compass (Money / Risk / Code / Brand archetypes).
 */
(function () {
    'use strict';

    const archetypes = [
        {
            id: 'cfo', label: 'CFO HIPPO', icon: 'fa-money-bill-trend-up', color: 'text-green-400',
            language: 'Money', kpi: 'EPS, Cost-to-Income, Capital Adequacy', fears: 'P&L hit, OPEX explosion, regulator fines',
            vocab: ['ROI', 'NPV', 'payback period', 'CAPEX vs OPEX', 'cost of delay', 'basis points'],
            openingMove: 'What is the payback period and where does it land in CAPEX vs OPEX?'
        },
        {
            id: 'cro', label: 'CRO Skeptic', icon: 'fa-shield-halved', color: 'text-red-400',
            language: 'Risk', kpi: 'Loss events, audit findings, regulator letters', fears: 'Black swan, fraud, audit reopen, license loss',
            vocab: ['guardrails', 'control gap', 'data lineage', 'KRI', 'three lines of defense', 'inherent vs residual'],
            openingMove: 'Where is the control gap and how does this not become a JP Morgan Whale moment?'
        },
        {
            id: 'cto', label: 'CTO Cynic', icon: 'fa-microchip', color: 'text-cyan-400',
            language: 'Code', kpi: 'DORA metrics, MTTR, deploy frequency, change-fail rate', fears: 'Tech debt, vendor lock-in, on-call burnout',
            vocab: ['microservices', 'CI/CD', 'idempotency', 'observability', 'SLO/SLA', 'anti-corruption layer'],
            openingMove: 'What does this do to our deployment frequency and change-failure rate?'
        },
        {
            id: 'cmo', label: 'CMO Visionary', icon: 'fa-bullhorn', color: 'text-pink-400',
            language: 'Brand', kpi: 'NPS, brand equity, share-of-wallet, CAC/LTV', fears: 'Reputation hit, customer churn, brand dilution',
            vocab: ['NPS lift', 'CAC payback', 'jobs-to-be-done', 'moments of truth', 'cohort retention', 'share of voice'],
            openingMove: 'Where does this move our NPS and what is the moment-of-truth we own?'
        }
    ];

    /**
     * Translate text into one archetype's dialect; score how strong the original
     * already speaks that dialect.
     * @param {string} text — user text
     * @param {string} archetypeId — 'cfo' | 'cro' | 'cto' | 'cmo'
     * @returns {{translated, score, hits, misses, threatCoverage, winProb, archetype}}
     */
    function translate(text, archetypeId) {
        const arch = archetypes.find(a => a.id === archetypeId);
        if (!arch) return { translated: '', score: 0, hits: [], misses: [], threatCoverage: 0, winProb: 0, archetype: null };
        const trimmed = (text || '').trim();
        if (!trimmed) return { translated: '', score: 0, hits: [], misses: [], threatCoverage: 0, winProb: 0, archetype: arch };

        const lower = trimmed.toLowerCase();

        // Whole words only, or "Android" would count as ROI. A plural still counts.
        const escaped = v => v.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const has = v => new RegExp('(^|[^a-z0-9])' + escaped(v) + 's?(?![a-z0-9])').test(lower);

        // Vocab hits — how many archetype-specific terms appear in original
        const hits = arch.vocab.filter(has);
        const hitRatio = hits.length / arch.vocab.length;
        const misses = arch.vocab.filter(v => !has(v)).slice(0, 3);

        // Dialect framing — append a per-archetype "frame" sentence
        const framing = {
            cfo: `In ${arch.language} terms — ${trimmed} The frame: how does this affect EPS this fiscal year, and is the spend CAPEX-eligible under IAS 38? Cost of delay if we do nothing for 4 quarters: estimated material.`,
            cro: `In ${arch.language} terms — ${trimmed} The frame: where are the control gaps, how is data lineage preserved, and what are the residual risks after the guardrails are in place?`,
            cto: `In ${arch.language} terms — ${trimmed} The frame: deploy frequency impact, observability surface, anti-corruption layer for legacy, and SLO targets for the new path.`,
            cmo: `In ${arch.language} terms — ${trimmed} The frame: which moment-of-truth does this win, what NPS lift do we expect, and how does the brand promise change in market?`
        }[arch.id];

        const fidelity = Math.round(40 + hitRatio * 60);
        const fearKeywords = arch.fears.toLowerCase().split(/[,\s]+/).filter(w => w.length > 3);
        // A fear counts from the start of a word: "regulatory" is one, "defines" is not a fine.
        const threatHits = fearKeywords.filter(f => new RegExp('(^|[^a-z0-9])' + escaped(f)).test(lower)).length;
        const threatCoverage = Math.min(100, Math.round((threatHits / Math.max(1, fearKeywords.length)) * 100 + 30));
        const winProb = Math.round((fidelity * 0.55) + (threatCoverage * 0.45));

        return { translated: framing, score: fidelity, hits, misses, threatCoverage, winProb, archetype: arch };
    }

    /**
     * Translate into all 4 archetype dialects at once.
     * @param {string} text
     * @returns {Array<{archetype, translated, score, hits, misses, threatCoverage, winProb}>}
     */
    function translateAll(text) {
        return archetypes.map(a => ({ archetype: a, ...translate(text, a.id) }));
    }

    /**
     * Round-trip fidelity — how many distinctive words from the original survive
     * across the merged 4-dialect rendering.
     * @param {string} text
     * @returns {{fidelityScore, renderings}}
     */
    function roundTrip(text) {
        const renderings = translateAll(text);
        const origWords = new Set(
            (text || '').toLowerCase()
                .split(/\W+/)
                .filter(w => w.length > 4)
        );
        if (origWords.size === 0) return { fidelityScore: 0, renderings };
        const merged = renderings.map(r => r.translated || '').join(' ').toLowerCase();
        const surviving = [...origWords].filter(w => merged.includes(w)).length;
        return { fidelityScore: Math.round((surviving / origWords.size) * 100), renderings };
    }

    window.DialectEngine = {
        archetypes,
        translate,
        translateAll,
        roundTrip
    };
})();
