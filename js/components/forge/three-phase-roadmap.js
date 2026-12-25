document.addEventListener('alpine:init', () => {
    Alpine.data('threePhaseRoadmapComponent', () => ({
        // Phase 3.4 — Now / +2yr Bionic / +5yr Invisible (Ch.10)
        // Long-horizon roadmap. Distinct from roadmap-12week (short tactical)
        // and bilingual-90day (sim).
        loading: false,
        calculationTimer: null,
        result: null,

        org: 'Bank of Tomorrow',
        currency: '$',

        phases: [
            {
                key: 'now',
                label: 'NOW (0-12 months)',
                stance: 'Stabilise and prove the operating model.',
                investmentPct: 60,
                bets: [
                    { theme: 'Lighthouse pilots', goal: 'Ship 2 Lighthouse outcomes; build playbook v1', confidence: 4 },
                    { theme: 'Data foundation',   goal: 'Single-customer-view + lineage; close 5 EUC sheets', confidence: 3 },
                    { theme: 'Talent magnet',     goal: 'Hire / retain 20 senior engineers; fix attrition', confidence: 3 }
                ],
                exitCriteria: ['2 pilots show outcome lift ≥30%', 'Top-quartile attrition', 'Board signs Bionic strategy'],
                killSignals: ['Pilot outcomes flat at month 9', 'Senior eng attrition >15%', 'EUC sheet count rises']
            },
            {
                key: 'bionic',
                label: 'BIONIC (1-2 years)',
                stance: 'Augment the human bank. Branch + advisor + AI assist on every interaction. Tikkie-class digital products in 2-3 lines.',
                investmentPct: 30,
                bets: [
                    { theme: 'Bionic advisor',     goal: 'Every advisor has AI co-pilot; advice quality up, time-to-decision down', confidence: 3 },
                    { theme: 'Phygital branch',    goal: 'Branch transforms to advisory hub; transactions self-serve in app', confidence: 3 },
                    { theme: 'Tikkie-class lines', goal: 'Stand up 2 standalone digital lines under sub-brand', confidence: 2 },
                    { theme: 'Embedded finance',   goal: 'API-first lending + payments embedded in 3 partner journeys', confidence: 2 }
                ],
                exitCriteria: ['Sub-brand product reaches 100k+ active users', 'Advisor productivity +20%', 'Embedded finance ARR > $25M'],
                killSignals: ['Sub-brand product growth flat', 'Advisor adoption < 50%', 'Embedded partners churning']
            },
            {
                key: 'invisible',
                label: 'INVISIBLE (3-5 years)',
                stance: 'Be the rails, not the storefront. Customers experience finance everywhere; the bank is invisible plumbing.',
                investmentPct: 10,
                bets: [
                    { theme: 'Selective Invisibility', goal: 'Bank disappears from transaction touchpoints; visible only in advisory + life moments', confidence: 2 },
                    { theme: 'API monetisation',       goal: 'API revenue > 10% of group revenue', confidence: 2 },
                    { theme: 'Trust premium',          goal: 'NPS in advisory ≥ 70; price premium captured', confidence: 2 },
                    { theme: 'Compliance-as-code',     goal: 'Policy encoded; regulators audit code, not artefacts', confidence: 1 }
                ],
                exitCriteria: ['API revenue ≥ 10%', 'NPS in advisory ≥ 70', 'Regulator publicly references bank as compliance-by-design exemplar'],
                killSignals: ['API revenue stuck < 3%', 'Advisory NPS < 50', 'Compliance still review-by-document']
            }
        ],

        addBet(phaseKey) {
            const p = this.phases.find(ph => ph.key === phaseKey);
            if (p) p.bets.push({ theme: 'New bet', goal: '', confidence: 3 });
        },
        removeBet(phaseKey, idx) {
            const p = this.phases.find(ph => ph.key === phaseKey);
            if (p) p.bets.splice(idx, 1);
        },

        calculate() {
            try { Alpine.store('gamification')?.trackToolUse('threephaseroadmap', 'forge'); Alpine.store('gamification')?.trackCalculation('Three-Phase Roadmap'); } catch (_) {}
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runAnalysis(), 400);
        },

        runAnalysis() {
            // Validate investment % sums to ≤100; warn if not
            const totalPct = Number(this.phases.reduce((s, p) => s + Number(p.investmentPct), 0).toFixed(8));
            const warn = totalPct !== 100;

            // Per-phase confidence + bet count
            const phaseStats = this.phases.map(p => {
                const bets = p.bets.length;
                const avgConf = bets === 0 ? 0 : (p.bets.reduce((s, b) => s + (parseInt(b.confidence) || 0), 0) / bets).toFixed(1);
                const lowConf = p.bets.filter(b => parseInt(b.confidence) <= 2).length;
                return { ...p, bets, submittedBets: p.bets.map(b => ({ ...b })), avgConf, lowConf };
            });

            // Coherence score: balance of investment, confidence drop-off, bet count
            // Investment balance: 100 at the 70/20/10 split, minus every point in the wrong phase, left over or overspent.
            const misplaced = this.phases.reduce((s, p, i) => s + Math.abs(Number(p.investmentPct) - [70, 20, 10][i]), 0);
            const investBalance = Math.max(0, 100 - (misplaced + Math.abs(totalPct - 100)) / 2);
            const safeLen = Math.max(1, phaseStats.length);
            const confSum = phaseStats.map(p => parseFloat(p.avgConf) || 0).reduce((s, c) => s + c, 0);
            const confLevel = confSum / safeLen / 5 * 100;
            // Bonus: lower confidence on later phases is healthy (future is uncertain)
            const c0 = parseFloat(phaseStats[0]?.avgConf) || 0;
            const c1 = parseFloat(phaseStats[1]?.avgConf) || 0;
            const c2 = parseFloat(phaseStats[2]?.avgConf) || 0;
            const monotonic = phaseStats.length >= 3 && c0 >= c1 && c1 >= c2 ? 10 : 0;
            const coherence = Math.round((investBalance * 0.4 + confLevel * 0.5 + monotonic) / 1.0);

            // Verdict
            let verdict, color, desc;
            if (coherence >= 80) {
                verdict = 'COHERENT THREE-HORIZON PLAN';
                color = 'text-green-400';
                desc = 'Now bets fund Bionic; Bionic learnings unlock Invisible. Confidence decays sensibly into the future.';
            } else if (coherence >= 60) {
                verdict = 'PARTIALLY COHERENT';
                color = 'text-yellow-400';
                desc = 'Plan exists but investment mix or confidence pattern signals risk. Re-balance.';
            } else if (coherence >= 35) {
                verdict = 'WEAK PLAN';
                color = 'text-orange-400';
                desc = 'Either over-investing in distant horizon or under-funding Now. Use 70/20/10 as a starting heuristic.';
            } else {
                verdict = 'INCOHERENT';
                color = 'text-red-400';
                desc = 'Investment mix and confidence pattern do not align. The plan likely cannot survive board scrutiny.';
            }

            this.result = {
                org: this.org, totalPct, warn, phaseStats, coherence,
                verdict, color, desc
            };

            try { window.StorageHelpers?.save('threephaseroadmap', { verdict, coherence, totalPct, timestamp: Date.now() }, 10); } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const phaseLines = r.phaseStats.map(p => {
                const bets = p.submittedBets.length === 0 ? '- No bets defined' : p.submittedBets.map(b => `  • ${b.theme}: ${b.goal} (conf ${b.confidence}/5)`).join('\n');
                return `### ${p.label} — ${p.investmentPct}% of investment
Stance: ${p.stance}
Bets:
${bets}
Exit criteria: ${p.exitCriteria.join('; ')}
Kill signals: ${p.killSignals.join('; ')}`;
            }).join('\n\n');

            return `ACT AS: A bank CEO defending a 5-year three-horizon strategy to the board.

## DATA (THREE-PHASE ROADMAP)
Org: ${r.org}
Coherence score: ${r.coherence}/100
Verdict: ${r.verdict} — ${r.desc}
Investment mix: ${r.totalPct}% (target 100%)

${phaseLines}

## YOUR MISSION
1. Defend the investment mix in one paragraph. If it is not 70/20/10, justify the deviation.
2. Pick the SINGLE riskiest bet in the Bionic phase. Write the 30-day discovery experiment that retires the risk before scaling.
3. For the Invisible phase, identify the strategic precondition (org culture, talent, regulator relationship) that must be true at Year 2 — and how Now bets pay for it.
4. Pre-empt the board challenge "what about ROI on Invisible bets" — write the 100-word answer that reframes ROI as optionality.
5. Define the SINGLE metric the board reviews quarterly to confirm the bank is moving from Now → Bionic → Invisible (one number, leading-indicator).

TONE: CEO-level, long-horizon, realist. End with: "Bionic protects today. Invisible protects the next decade. Now pays for both."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('CEO three-horizon prompt copied.', 'success');
            });
        }
    }));
});
