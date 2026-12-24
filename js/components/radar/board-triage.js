document.addEventListener('alpine:init', () => {
    Alpine.data('boardTriageComponent', () => ({
        // Tool E #1 — Board Director's Three Existential Risks (90-second triage)
        // Anchored to: Tool E in book appendix (Ch.10). For non-exec directors who
        // need a fast read on whether the bank is on track or sleep-walking into
        // a Dumb-Pipe / Data-Swamp / Missing-Bench failure.
        loading: false,
        result: null,
        chartInstance: null,

        risks: {
            dumbPipe:     { score: 3, q1: false, q2: false },
            dataSwamp:    { score: 3, q1: false, q2: false },
            missingBench: { score: 3, q1: false, q2: false }
        },

        riskMeta: {
            dumbPipe: {
                label: 'Dumb Pipe Risk',
                icon: 'fa-link-slash',
                color: 'text-red-400',
                question: "How exposed is the bank to losing the customer interface to fintechs?",
                q1: "Are we known to customers for THE customer experience (not 'just one of many banks')?",
                q2: "Do we own at least one differentiated digital service customers cannot get elsewhere?"
            },
            dataSwamp: {
                label: 'Data Swamp Risk',
                icon: 'fa-water',
                color: 'text-amber-400',
                question: "How fit-for-purpose is the bank's data infrastructure for AI-era decisions?",
                q1: "Can a junior analyst answer a non-trivial customer-360 question in under one day?",
                q2: "Are critical risk/credit decisions backed by automatically refreshed, governed data?"
            },
            missingBench: {
                label: 'Missing Bench Risk',
                icon: 'fa-users-slash',
                color: 'text-violet-400',
                question: "Does the bank have the bilingual leadership bench for the next decade?",
                q1: "Are there at least 2 internal C-suite candidates fluent in BOTH banking AND tech?",
                q2: "Can the bank close a senior tech-banking hybrid hire in under 90 days?"
            }
        },

        riskKeys: ['dumbPipe', 'dataSwamp', 'missingBench'],

        verdictFor(rk) {
            const r = this.risks[rk];
            const raw = 5 - (parseInt(r.score) || 3);                  // 0..4 (higher = worse)
            const mitigators = (r.q1 ? 1 : 0) + (r.q2 ? 1 : 0);          // 0..2
            const net = Math.max(0, raw - mitigators);
            if (net >= 3) return { label: 'CRITICAL', color: 'text-red-400',    bg: 'bg-red-500/15 border-red-500/40' };
            if (net >= 2) return { label: 'AT RISK',  color: 'text-amber-400',  bg: 'bg-amber-500/15 border-amber-500/40' };
            if (net >= 1) return { label: 'WATCH',    color: 'text-yellow-400', bg: 'bg-yellow-500/15 border-yellow-500/40' };
            return            { label: 'HEALTHY',  color: 'text-green-400',  bg: 'bg-green-500/15 border-green-500/40' };
        },

        get confidence() {
            // 0..12 raw risk -> 100..0 board confidence
            let total = 0;
            for (const rk of this.riskKeys) {
                const r = this.risks[rk];
                const raw = 5 - (parseInt(r.score) || 3);
                const mit = (r.q1 ? 1 : 0) + (r.q2 ? 1 : 0);
                total += Math.max(0, raw - mit);
            }
            return Math.round((1 - total / 12) * 100);
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('boardtriage', 'radar');
                Alpine.store('gamification')?.trackCalculation('Board Triage');
            } catch (_) {}
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const summary = this.riskKeys.map(rk => ({
                key: rk,
                label: this.riskMeta[rk].label,
                icon: this.riskMeta[rk].icon,
                color: this.riskMeta[rk].color,
                score: parseInt(this.risks[rk].score) || 3,
                q1: this.risks[rk].q1, q2: this.risks[rk].q2,
                verdict: this.verdictFor(rk)
            }));
            const conf = this.confidence;
            // One serious risk is enough to rule out STRONG, however good the average looks.
            const active = summary.some(s => s.verdict.label === 'CRITICAL' || s.verdict.label === 'AT RISK');
            let tier;
            if (conf >= 75 && !active) tier = { label: 'STRONG',    color: 'text-green-400',  desc: 'No existential risks active. Maintain disciplined oversight cadence.' };
            else if (conf >= 50)       tier = { label: 'MIXED',     color: 'text-amber-400',  desc: 'One or more risks gaining velocity. Convene a focused board session.' };
            else if (conf >= 25)       tier = { label: 'EXPOSED',   color: 'text-orange-400', desc: 'Multiple existential risks active. Demand a 90-day mitigation plan.' };
            else                       tier = { label: 'CRITICAL',  color: 'text-red-400',    desc: 'Exposed on all three fronts. Demand a CEO recovery plan within 30 days.' };

            // Board script — a paragraph the director can paste into a board-pack
            const ranked = [...summary].sort((a, b) => {
                const order = { CRITICAL: 4, 'AT RISK': 3, WATCH: 2, HEALTHY: 1 };
                return order[b.verdict.label] - order[a.verdict.label];
            });
            const worst = ranked[0];
            const open = `Based on this 90-second triage, the board's top concern is ${worst.label} (${worst.verdict.label}). Overall board confidence is ${conf}/100 — ${tier.label}. ${tier.desc}`;
            const acts = ranked.filter(s => s.verdict.label === 'CRITICAL' || s.verdict.label === 'AT RISK')
                                .map(s => 'address ' + s.label);
            const close = acts.length
                ? ' Specific board actions this quarter: ' + acts.join('; ') + '.'
                : ' Continue current oversight cadence.';
            const boardScript = open + close;

            this.result = {
                summary, confidence: conf, tier, boardScript,
                radarLabels: summary.map(s => s.label),
                // Higher = better (we already start with 5=high confidence, so radar value = score directly)
                radarValues: summary.map(s => s.score)
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'boardTriageChart',
                        this.result.radarLabels,
                        this.result.radarValues,
                        [4, 4, 4],
                        this.chartInstance,
                        { max: 5, label: 'Board confidence', benchmarkLabel: 'Healthy threshold' }
                    );
                }
            });

            try {
                window.StorageHelpers?.save('boardtriage', {
                    confidence: conf, tier: tier.label, timestamp: Date.now()
                }, 10);
            } catch (_) {}
        },

        copyScript() {
            if (!this.result) return;
            navigator.clipboard.writeText(this.result.boardScript).then(() => {
                if (typeof _toast === 'function') _toast('Board script copied.', 'success');
            });
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const detail = r.summary.map(s =>
                `- ${s.label}: confidence ${s.score}/5; ` +
                `differentiated (${s.q1 ? 'YES' : 'NO'}); ` +
                `mitigation in place (${s.q2 ? 'YES' : 'NO'}); ` +
                `verdict: ${s.verdict.label}`
            ).join('\n');
            return `ACT AS: A board-director advisor for a major bank, briefing the audit & risk committee.

## DATA (THREE EXISTENTIAL RISKS — TOOL E)
Board Confidence: ${r.confidence}/100 (${r.tier.label})
${r.tier.desc}

${detail}

## YOUR MISSION
1. **Board Pack Appendix.** Write a one-page board-pack appendix framing these three risks for the next quarterly board meeting. Lead with the critical one.
2. **Three Questions.** Draft three questions the board should ask the CEO at the next meeting — specific, evidence-based, not soft-ball.
3. **Combined Risk.** Highlight any combination that is more dangerous than the sum of its parts (e.g. Data Swamp + Missing Bench = guaranteed slow AI failure).
4. **30-60-90 Plan.** For the most critical risk only, propose a 30/60/90-day mitigation plan with named accountable executives.
5. **Bench Strength.** If Missing Bench is exposed, name three external talent pools the bank should be courting today (e.g. fintech operators, regulator alumni, big-tech-finance crossovers).

TONE: Board-level. Calm, evidence-driven, no jargon. End with: "What we will see in the next 90 days that confirms this is working."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try {
                    Alpine.store('gamification')?.trackPromptGenerated('radar');
                } catch (_) {}
                if (typeof _toast === 'function') _toast('Prompt copied to clipboard.', 'success');
            });
        }
    }));
});
