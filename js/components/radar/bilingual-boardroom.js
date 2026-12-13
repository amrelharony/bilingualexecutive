document.addEventListener('alpine:init', () => {
    Alpine.data('bilingualBoardroomComponent', () => ({
        // Tier A #1 — The Bilingual Boardroom
        // Anchored to: Ch.8 Bilingual Compass, Three Conflict Scripts, HIPPO Effect
        // Mechanic: multi-agent dialect translation; grades user's pitch across 4 archetypes
        pitch: '',
        loading: false,
        result: null,
        history: [],
        chartInstance: null,

        // Archetypes now sourced from shared DialectEngine (Round 2 Upgrade 6).
        // Fallback array preserves behavior if DialectEngine fails to load.
        get archetypes() {
            return (window.DialectEngine && window.DialectEngine.archetypes) || [];
        },

        // Sample/preset pitches for quick fills
        presets: [
            { label: 'Real-Time Payments', text: 'We need to migrate our payment rails to real-time settlement on a new event-streaming platform within 18 months.' },
            { label: 'Data Mesh', text: 'I am proposing we adopt Data Mesh: decentralize ownership to domain teams and treat every dataset as a Product with its own SLOs.' },
            { label: 'Agentic AI', text: 'We should ship a Level-3 Agentic AI assistant that moves customer money on their behalf based on cash-flow rules they configure.' },
            { label: 'Kill Project Olympus', text: 'I want to kill Project Olympus today, write off the $30M sunk cost, and redirect the remaining $20M to a 90-day Lighthouse pilot.' }
        ],

        init() {
            this.history = window.StorageHelpers ? window.StorageHelpers.load('boardroom') : [];
        },

        get historyTrend() {
            if (!window.StorageHelpers || !this.history || this.history.length < 2) return { arrow: '', color: '', label: 'insufficient' };
            const trend = window.StorageHelpers.getTrend(this.history, 'consensusScore', 'boardroom');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        loadPreset(p) {
            this.pitch = p.text;
            this.result = null;
        },

        // Translation engine — delegates to shared DialectEngine (Round 2 Upgrade 6)
        translateFor(arch) {
            if (!window.DialectEngine) return { translated: '', score: 0, hits: [], misses: [], threatCoverage: 0, winProb: 0 };
            return window.DialectEngine.translate(this.pitch, arch.id);
        },

        calculate() {
            const text = this.pitch.trim();
            if (!text) { _toast('Write your pitch first.', 'warning'); return; }
            if (text.length < 30) { _toast('Pitch is too short — at least one full sentence please.', 'warning'); return; }

            Alpine.store('gamification').trackToolUse('boardroom', 'radar');
            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 600);
        },

        runAnalysis() {
            const translations = this.archetypes.map(arch => ({
                archetype: arch,
                ...this.translateFor(arch)
            }));

            const consensusScore = Math.round(translations.reduce((s, t) => s + t.winProb, 0) / translations.length);
            const weakest = [...translations].sort((a, b) => a.winProb - b.winProb)[0];
            const strongest = [...translations].sort((a, b) => b.winProb - a.winProb)[0];

            // Verdict
            let verdict, verdictColor, verdictDetail;
            if (consensusScore >= 75) {
                verdict = 'CONSENSUS LIKELY';
                verdictColor = 'text-green-400';
                verdictDetail = 'Your pitch already speaks all four dialects. Walk in confident.';
            } else if (consensusScore >= 55) {
                verdict = 'TWO VOTES, TWO HOLDOUTS';
                verdictColor = 'text-yellow-400';
                verdictDetail = `Reframe specifically for ${weakest.archetype.label} before the meeting.`;
            } else {
                verdict = 'BLOCKED IN STEERCO';
                verdictColor = 'text-red-400';
                verdictDetail = 'Currently a one-language pitch. Translate before sending.';
            }

            // Strategic bias
            const langCoverage = translations.map(t => ({ lang: t.archetype.language, score: t.winProb }));
            const bias = langCoverage.sort((a, b) => b.score - a.score)[0].lang;

            this.result = {
                translations,
                consensusScore,
                verdict, verdictColor, verdictDetail,
                weakest, strongest, bias
            };

            // Render radar
            const labels = translations.map(t => t.archetype.label);
            const winValues = translations.map(t => t.winProb);
            const fidelityValues = translations.map(t => t.score);
            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'boardroomRadar', labels, winValues, fidelityValues, this.chartInstance,
                        { max: 100, label: 'Win Probability', benchmarkLabel: 'Translation Fidelity' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('boardroom', { consensusScore, bias, verdict }, 10);
                this.history = window.StorageHelpers.load('boardroom');
            }
        },

        generatePrompt() {
            if (!this.result) return 'Run the analysis first.';
            const r = this.result;
            const tLines = r.translations.map(t =>
                `### ${t.archetype.label} (${t.archetype.language})\n- KPI: ${t.archetype.kpi}\n- Fears: ${t.archetype.fears}\n- Translation Fidelity: ${t.score}/100\n- Threat Coverage: ${t.threatCoverage}/100\n- Win Probability: ${t.winProb}/100\n- Vocabulary HIT in pitch: ${t.hits.join(', ') || 'none'}\n- Vocabulary MISSING (worth adding): ${t.misses.join(', ')}\n- Dialect-rendered version: ${t.translated}\n- Likely opening question: "${t.archetype.openingMove}"`
            ).join('\n\n');

            return `ACT AS: A Bilingual Executive Coach preparing me for a Steering Committee.

## MY ORIGINAL PITCH
"${this.pitch}"

## BOARDROOM CONSENSUS SCORE: ${r.consensusScore}/100 — ${r.verdict}
${r.verdictDetail}
Strongest in: ${r.strongest.archetype.label}. Weakest in: ${r.weakest.archetype.label}.
Strategic bias of pitch: ${r.bias}.
${this.historyTrend.label !== 'insufficient' ? `Trend vs last attempt: ${this.historyTrend.arrow} ${this.historyTrend.label}` : ''}

## PER-ARCHETYPE TRANSLATIONS

${tLines}

## YOUR MISSION
1. Rewrite my pitch FOUR times — one optimised for each archetype's language and KPIs (CFO Money, CRO Risk, CTO Code, CMO Brand). Keep each version under 80 words.
2. For the weakest archetype (${r.weakest.archetype.label}, ${r.weakest.winProb}/100), give me three rebuttal-ready answers to their opening question: "${r.weakest.archetype.openingMove}".
3. Identify one HIPPO-level objection I should pre-empt before walking in (per Ch.3 HIPPO Effect: $5,000 of data beats $1B of opinion).
4. Give me the single sentence I should open with so all four archetypes lean in within the first 10 seconds.
5. Suggest one piece of evidence I should attach (a Klarna/DBS/Wise/Apple Card-style data point) to make the pitch undeniable.
6. End with the **Bilingual Move** from Ch.8: "Tech Literacy is the new Financial Literacy." Apply it to which one of the four archetypes I should personally invest the most time learning to speak fluently before next quarter.

TONE: Strategic, practical, calibrated for a Tier-1 bank Steering Committee. Reference Ch.8 Bilingual Compass directions when relevant.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Boardroom Brief copied. Paste into ChatGPT or Claude.', 'success'),
                    () => _toast('Copy failed. Select & copy manually.', 'warning')
                );
            } else {
                _toast('Clipboard unavailable. Copy manually.', 'warning');
            }
            Alpine.store('gamification').trackPromptGenerated('radar');
        },

        reset() {
            this.pitch = '';
            this.result = null;
        }
    }));
});
