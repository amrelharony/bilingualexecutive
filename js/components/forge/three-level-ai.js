document.addEventListener('alpine:init', () => {
    Alpine.data('threeLevelAiComponent', () => ({
        // Tier B #6 — Three-Level AI Strategy Designer
        // Anchored to: Ch.10 Oracle / Creator / Actor taxonomy
        loading: false,
        calculationTimer: null,
        result: null,
        history: [],
        chartInstance: null,

        useCases: [
            { id: 'loan',     label: 'Loan Approval',          dataRichness: 7, riskTolerance: 4 },
            { id: 'fraud',    label: 'Fraud Detection',         dataRichness: 9, riskTolerance: 7 },
            { id: 'advisory', label: 'Wealth Advisory',         dataRichness: 6, riskTolerance: 3 },
            { id: 'service',  label: 'Customer Service',        dataRichness: 7, riskTolerance: 6 },
            { id: 'marketing',label: 'Marketing Personalization', dataRichness: 8, riskTolerance: 8 },
            { id: 'compliance', label: 'Compliance Reporting',  dataRichness: 5, riskTolerance: 2 },
            { id: 'trading',  label: 'Algorithmic Trading',     dataRichness: 9, riskTolerance: 5 }
        ],
        useCaseId: 'loan',

        levels: {
            1: {
                name: 'ORACLE (Predictive AI)', icon: 'fa-eye', color: 'text-blue-400',
                role: 'Insight', summary: 'Analyzes historical data to predict the future',
                examples: { loan: 'PD/LGD model predicting default probability', fraud: 'Score every transaction against historical patterns', advisory: 'Predict customer life-event triggers', service: 'Predict call-volume spikes', marketing: 'Churn-risk score', compliance: 'Predict missing data risk', trading: 'Pattern-based price forecast' },
                dataNeeds: 'Clean labeled history, lineage docs, basic SLOs (Bronze tier)',
                governanceBumps: 'Model card, bias monitoring, explainability dashboard',
                roiMonths: 6,
                factsChecks: ['F: bias scan on protected groups', 'A: model-card owner named']
            },
            2: {
                name: 'CREATOR (Generative AI)', icon: 'fa-pen-fancy', color: 'text-purple-400',
                role: 'Efficiency', summary: 'Creates new content based on learned patterns',
                examples: { loan: 'Draft empathetic rejection emails citing exact policy', fraud: 'Generate SAR narratives auto-filled', advisory: 'Personalized portfolio commentary', service: 'Chatbot resolves disputes 24/7 (Klarna 700-agent pattern)', marketing: 'On-demand campaign copy by segment', compliance: 'Auto-draft regulator responses', trading: 'Research note synthesis (Morgan Stanley RAG)' },
                dataNeeds: 'RAG over verified internal docs, Gold-tier data product, prompt registry',
                governanceBumps: 'AI Gateway (vendor abstraction), grounding tests, hallucination thresholds',
                roiMonths: 12,
                factsChecks: ['F+T: RAG forces citations', 'C: PII redaction in prompts', 'S: kill-switch']
            },
            3: {
                name: 'ACTOR (Agentic AI)', icon: 'fa-robot', color: 'text-cyan-400',
                role: 'Agency', summary: 'Takes autonomous action without human intervention',
                examples: { loan: 'Auto-approve under thresholds; route edge cases (Kabbage 3-min loan)', fraud: 'Auto-block + auto-investigate; escalate only edge cases', advisory: 'Aria-style auto-rebalance with consent rules (RBC NOMI)', service: 'AI completes refund/chargeback end-to-end', marketing: 'Bot negotiates retention offers', compliance: 'Self-audit with stop-the-line on violations', trading: 'Execute trades 24/7 within risk envelope' },
                dataNeeds: 'Real-time event streaming, Platinum-tier data products, full lineage',
                governanceBumps: 'Full FACTS shield, embedded guardrails as code, on-call human override',
                roiMonths: 24,
                factsChecks: ['F+A+C+T+S: full FACTS shield required', 'Onyx-style audit trail', 'Hard kill-switch']
            }
        },

        readiness: {
            dataMaturity: 5,         // 1-10
            governanceMaturity: 4,   // 1-10
            engineeringMaturity: 6,  // 1-10
            cultureRisk: 5           // 1-10 (how risk-tolerant is your culture)
        },

        init() {
            this.history = window.StorageHelpers ? window.StorageHelpers.load('threelevelai') : [];
        },

        get currentUseCase() {
            return this.useCases.find(u => u.id === this.useCaseId);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('threelevelai', 'forge');
            Alpine.store('gamification').trackCalculation('Three-Level AI Strategy');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const uc = this.currentUseCase;
            const r = this.readiness;
            const dataMat = r.dataMaturity, govMat = r.governanceMaturity, engMat = r.engineeringMaturity, culture = r.cultureRisk;

            // Compute readiness per level (gates rise with level)
            const level1Ready = dataMat >= 4 && govMat >= 3 && engMat >= 4;
            const level2Ready = dataMat >= 6 && govMat >= 5 && engMat >= 6;
            const level3Ready = dataMat >= 8 && govMat >= 7 && engMat >= 8 && culture >= 6;

            const levels = [1, 2, 3].map(n => {
                const lev = this.levels[n];
                const dataGap = Math.max(0, [4, 6, 8][n - 1] - dataMat);
                const govGap = Math.max(0, [3, 5, 7][n - 1] - govMat);
                const engGap = Math.max(0, [4, 6, 8][n - 1] - engMat);
                const totalGap = dataGap + govGap + engGap;
                const ready = n === 1 ? level1Ready : n === 2 ? level2Ready : level3Ready;
                const goNoGo = ready ? 'GO' : (totalGap <= 2 ? 'AMBER' : 'NO-GO');
                const example = lev.examples[uc.id] || 'Custom application';
                return { n, ...lev, example, dataGap, govGap, engGap, totalGap, ready, goNoGo };
            });

            // Recommended starting level
            const startLevel = level3Ready ? 3 : level2Ready ? 2 : level1Ready ? 1 : 0;

            // Phasing
            const phasing = [];
            // The first step always starts now. With no level ready, that step closes the Level 1 gaps.
            const slots = ['Q1-Q2', 'Q3-Q4', 'Year 2', 'Year 3'];
            const next = () => slots[phasing.length];
            if (startLevel === 0) {
                const gaps = [['data', levels[0].dataGap], ['governance', levels[0].govGap], ['engineering', levels[0].engGap]]
                    .filter(([, gap]) => gap > 0).map(([name, gap]) => `${name} +${gap}`).join(', ');
                phasing.push({ phase: next(), level: 0, action: `Close the Level 1 gaps: ${gaps}. Do not ship AI yet.` });
            }
            if (startLevel <= 1) phasing.push({ phase: next(), level: 1, action: 'Ship Oracle (Predictive). Establish bias monitoring + model cards.' });
            if (startLevel <= 2) phasing.push({ phase: next(), level: 2, action: 'Add Creator (Generative). Deploy AI Gateway + RAG over Gold-tier data.' });
            if (startLevel <= 3) phasing.push({ phase: next(), level: 3, action: 'Promote to Actor (Agentic). Full FACTS + kill-switch + on-call humans.' });

            // Verdict
            let verdict, verdictColor;
            if (startLevel === 0) { verdict = 'BUILD FOUNDATIONS FIRST'; verdictColor = 'text-red-400'; }
            else if (startLevel === 1) { verdict = 'START WITH ORACLE'; verdictColor = 'text-blue-400'; }
            else if (startLevel === 2) { verdict = 'BIONIC READY'; verdictColor = 'text-purple-400'; }
            else { verdict = 'AGENTIC READY'; verdictColor = 'text-cyan-400'; }

            // Data-richness vs competitor (Tesla-style)
            const competitorAdvantage = uc.dataRichness < 8 ? 'WEAK — non-bank players have richer signal (Tesla-pattern risk)' : 'STRONG — your data moat holds';

            this.result = { levels, startLevel, phasing, verdict, verdictColor, competitorAdvantage, uc };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    const labels = ['Data', 'Governance', 'Engineering', 'Culture-Risk', 'Data Richness'];
                    const values = [dataMat, govMat, engMat, culture, uc.dataRichness];
                    const target3 = [8, 7, 8, 6, 8];
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'threeLevelAiRadar', labels, values, target3, this.chartInstance,
                        { max: 10, label: 'Current State', benchmarkLabel: 'Level-3 Threshold' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('threelevelai', { startLevel, useCase: uc.label }, 10);
                this.history = window.StorageHelpers.load('threelevelai');
            }
        },

        generatePrompt() {
            if (!this.result) return 'Run the design first.';
            const r = this.result;
            const levLines = r.levels.map(l => `### Level ${l.n}: ${l.name}\n- Status: ${l.goNoGo}\n- Application for ${r.uc.label}: ${l.example}\n- Data needs: ${l.dataNeeds}\n- Governance: ${l.governanceBumps}\n- ROI horizon: ${l.roiMonths} months\n- FACTS checks: ${l.factsChecks.join(', ')}\n- Gaps to close: data ${l.dataGap}, gov ${l.govGap}, eng ${l.engGap}`).join('\n\n');

            const phaseLines = r.phasing.map(p => `- ${p.phase}: ${p.level ? 'Level ' + p.level : 'Prepare'} — ${p.action}`).join('\n');

            return `ACT AS: A Bilingual Executive AI Strategy Consultant designing a Ch.10 Three-Level AI roadmap.

## USE CASE
**${r.uc.label}** | Data Richness: ${r.uc.dataRichness}/10 | Risk Tolerance: ${r.uc.riskTolerance}/10

## VERDICT
${r.verdict} — ${r.startLevel ? 'Recommend starting at Level ' + r.startLevel : 'No level is ready yet. Close the Level 1 gaps first'}
Competitor data advantage: ${r.competitorAdvantage}

## LEVEL-BY-LEVEL ANALYSIS
${levLines}

## RECOMMENDED PHASING
${phaseLines}

## YOUR MISSION
1. ${r.startLevel ? `For Level ${r.startLevel} (the GO level), draft a 90-day Lighthouse charter aligned with Ch.7's pattern.` : 'No level has a GO. Draft a 90-day plan that closes the Level 1 gaps.'}
2. Identify the **single biggest risk** of jumping to Level 3 prematurely. Anchor to the Zillow Offers collapse (Ch.10) or Apple Card explainability failure.
3. Recommend the **FACTS Trust Shield** controls to install before promoting to the next level.
4. Quantify the **Velocity Trap** risk (Ch.4): if we ship Level 2 GenAI without automated governance, what compliance-review backlog do we create?
5. Map this to the **Selective Invisibility** strategy (Ch.10): should this use case be visible (advice) or invisible (utility)?
6. End with the Bilingual Move from Ch.10: "Build safer transaction rails, not smarter chatbots." How does this strategy honor that?

TONE: Strategic, calibrated for a Tier-1 bank Tech Strategy Committee. Reference Morgan Stanley RAG, RBC NOMI, JPM Onyx, Klarna AI assistant when relevant.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('AI Strategy Brief copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
            Alpine.store('gamification').trackPromptGenerated('forge');
        },

        // ─── UPGRADE: PERT Three-Point Estimation (Round 8 #3) ───────────────
        // For each Level 1 → 2 → 3 transition, estimate three points:
        //   O = Optimistic (everything goes right)
        //   M = Most likely (realistic baseline)
        //   P = Pessimistic (regulator + ops + cultural pushback)
        // PERT formula: μ = (O + 4M + P) / 6, σ = (P - O) / 6
        // Beta distribution captures the asymmetric uncertainty better than
        // Monte Carlo for cases where we know the bounds but not the shape.
        // Outputs P50/P85/P95 by chaining transitions through Central Limit Theorem.
        showPert: false,
        pertTransitions: [
            // Each transition has Optimistic / Most-likely / Pessimistic months estimates
            { from: 'L1: Oracle (predictive)',  to: 'L2: Creator (generative)', O: 6,  M: 12, P: 24, label: 'L1 → L2' },
            { from: 'L2: Creator (generative)', to: 'L3: Actor (agentic)',      O: 12, M: 24, P: 48, label: 'L2 → L3' }
        ],
        pertResult: null,

        runPert() {
            const transitions = this.pertTransitions.map(t => {
                const O = parseFloat(t.O) || 0;
                const M = parseFloat(t.M) || 0;
                const P = parseFloat(t.P) || 0;
                if (P < O) return { ...t, error: 'Pessimistic must be ≥ Optimistic' };
                // PERT mean & variance (Beta-PERT): σ² = ((P - O) / 6)²
                const mean = (O + 4 * M + P) / 6;
                const variance = Math.pow((P - O) / 6, 2);
                const stddev = Math.sqrt(variance);
                // Approximate percentiles via normal approximation
                const p50 = mean;
                const p85 = mean + 1.04 * stddev;  // z=1.04 for 85th percentile
                const p95 = mean + 1.645 * stddev;
                return { ...t, mean, variance, stddev, p50, p85, p95 };
            });

            // Total project time = sum of transitions (chained)
            const totalMean = transitions.reduce((s, t) => s + (t.mean || 0), 0);
            const totalVariance = transitions.reduce((s, t) => s + (t.variance || 0), 0);
            const totalStddev = Math.sqrt(totalVariance);
            const totalP50 = totalMean;
            const totalP85 = totalMean + 1.04 * totalStddev;
            const totalP95 = totalMean + 1.645 * totalStddev;

            // Probability of completing within X months (using normal CDF approximation)
            const probWithin = (target) => {
                const z = (target - totalMean) / Math.max(0.01, totalStddev);
                // Normal CDF approximation
                const sign = z >= 0 ? 1 : -1;
                const x = Math.abs(z) / Math.sqrt(2);
                const t = 1 / (1 + 0.3275911 * x);
                const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x*x);
                return 0.5 * (1 + sign * y);
            };

            const within24 = Math.round(probWithin(24) * 100);
            const within36 = Math.round(probWithin(36) * 100);
            const within48 = Math.round(probWithin(48) * 100);
            const within60 = Math.round(probWithin(60) * 100);

            // Identify highest-uncertainty transition
            const sortedByVariance = [...transitions].sort((a, b) => (b.variance || 0) - (a.variance || 0));
            const mostUncertain = sortedByVariance[0];

            // Skewness check: PERT distributions are skewed when P-M ≠ M-O
            const skews = transitions.map(t => {
                if (!t.mean) return null;
                const upRange = t.P - t.M;
                const downRange = t.M - t.O;
                const skew = (upRange - downRange) / Math.max(0.01, t.stddev);
                return { label: t.label, skew: Math.round(skew * 100) / 100, asymmetry: Math.abs(skew) > 0.5 ? (upRange > downRange ? 'right (pessimistic tail)' : 'left (optimistic tail)') : 'symmetric' };
            }).filter(Boolean);

            // Verdict
            let verdict, verdictColor;
            if (within36 >= 80) {
                verdict = `CONFIDENT — ${within36}% chance of full L1→L3 within 3 years.`;
                verdictColor = 'text-green-400';
            } else if (within36 >= 50) {
                verdict = `LIKELY — ${within36}% chance within 3 years; communicate P85 (${totalP85.toFixed(1)}mo) externally.`;
                verdictColor = 'text-yellow-400';
            } else {
                verdict = `UNCERTAIN — only ${within36}% chance within 3 years. Plan for 4-5 year horizon.`;
                verdictColor = 'text-orange-400';
            }

            this.pertResult = {
                transitions, totalMean: Math.round(totalMean * 10) / 10,
                totalStddev: Math.round(totalStddev * 10) / 10,
                totalP50: Math.round(totalP50 * 10) / 10,
                totalP85: Math.round(totalP85 * 10) / 10,
                totalP95: Math.round(totalP95 * 10) / 10,
                within24, within36, within48, within60,
                mostUncertain, skews,
                verdict, verdictColor
            };
            _toast(`PERT: P50 ${this.pertResult.totalP50}mo · P85 ${this.pertResult.totalP85}mo · ${within36}% within 36mo.`, 'success');
        },

        copyPert() {
            if (!this.pertResult) return;
            const r = this.pertResult;
            const lines = [];
            lines.push('# AI Maturity Roadmap — PERT Three-Point Estimation');
            lines.push(`Verdict: ${r.verdict}`);
            lines.push('');
            lines.push('## Per-Transition Estimates');
            lines.push('| Transition | O | M | P | μ (PERT) | σ | P85 | P95 |');
            lines.push('|---|---|---|---|---|---|---|---|');
            r.transitions.forEach(t => {
                if (t.error) lines.push(`| ${t.label} | ERROR: ${t.error} |`);
                else lines.push(`| ${t.label} | ${t.O} | ${t.M} | ${t.P} | ${t.mean.toFixed(1)} | ${t.stddev.toFixed(1)} | ${t.p85.toFixed(1)} | ${t.p95.toFixed(1)} |`);
            });
            lines.push('');
            lines.push('## Cumulative (Total L1→L3)');
            lines.push(`- Mean total time: **${r.totalMean} months**`);
            lines.push(`- Standard deviation: ${r.totalStddev} months`);
            lines.push(`- P50: ${r.totalP50}mo · P85: ${r.totalP85}mo · P95: ${r.totalP95}mo`);
            lines.push('');
            lines.push('## Probability of Completion');
            lines.push(`- Within 24 months: ${r.within24}%`);
            lines.push(`- Within 36 months: ${r.within36}%`);
            lines.push(`- Within 48 months: ${r.within48}%`);
            lines.push(`- Within 60 months: ${r.within60}%`);
            lines.push('');
            lines.push(`## Highest-Uncertainty Transition: ${r.mostUncertain.label}`);
            lines.push(`σ = ${r.mostUncertain.stddev.toFixed(1)} months. Reduce uncertainty here first — pilot at smaller scale, get regulator pre-clearance, or buy proven tooling.`);
            lines.push('');
            lines.push('## Distribution Asymmetry');
            r.skews.forEach(s => lines.push(`- ${s.label}: ${s.asymmetry} (skew ${s.skew})`));
            lines.push('');
            lines.push('**PERT note:** Use **P50** for the commit date you tell the team, **P85** for the date you tell the board, **P95** for the contingency reserve. Never quote the optimistic time.');
            const text = lines.join('\n');
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('PERT roadmap copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
        }
    }));
});
