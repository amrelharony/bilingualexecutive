document.addEventListener('alpine:init', () => {
    Alpine.data('onyxLiquidityComponent', () => ({
        // Tier B #9 — Onyx Tokenization Liquidity Calculator
        // Anchored to: Ch.10 T+2 Problem + JPM Onyx + tokenization of RWA
        loading: false,
        calculationTimer: null,
        result: null,
        history: [],
        chartInstance: null,

        portfolio: {
            fxDailyVolume: 5000,        // $M
            fxCurrentSettlement: 2,      // T+N days
            secDailyVolume: 8000,        // $M
            secCurrentSettlement: 2,
            repoDailyVolume: 12000,      // $M
            repoCurrentSettlement: 1,
            crossBorderDailyVolume: 3000,
            crossBorderCurrentSettlement: 3,
            costOfFundsBp: 50            // basis points (annual)
        },

        // From book: JPM Onyx processes ~$1B/day; saves "millions in intraday liquidity"
        // Calibration: each $1B trapped overnight at 50bp = ~$137k/day = $50M/year
        annualBpToDaily(bp) { return (bp / 10000) / 365; },

        init() {
            this.history = window.StorageHelpers ? window.StorageHelpers.load('onyx') : [];
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('onyx', 'forge');
            Alpine.store('gamification').trackCalculation('Onyx Liquidity');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => {
                const p = this.portfolio;
                const dailyRate = this.annualBpToDaily(p.costOfFundsBp);

                const buckets = [
                    { name: 'FX',          vol: p.fxDailyVolume,          tn: p.fxCurrentSettlement },
                    { name: 'Securities',  vol: p.secDailyVolume,         tn: p.secCurrentSettlement },
                    { name: 'Repo',        vol: p.repoDailyVolume,        tn: p.repoCurrentSettlement },
                    { name: 'Cross-Border',vol: p.crossBorderDailyVolume, tn: p.crossBorderCurrentSettlement }
                ];

                let totalTrapped = 0;
                let totalDailyCost = 0;
                const detailed = buckets.map(b => {
                    const trapped = b.vol * b.tn; // $M trapped at any moment
                    const annualCost = trapped * dailyRate * 365;
                    totalTrapped += trapped;
                    totalDailyCost += annualCost / 365;
                    return {
                        ...b,
                        trapped: Math.round(trapped),
                        annualCost: Math.round(annualCost),
                        dailyCost: Math.round((annualCost / 365) * 1000) / 1000,
                        savingsAfterOnyx: Math.round(annualCost * 0.85) // Onyx removes most of the float
                    };
                });

                const totalAnnualCost = detailed.reduce((s, b) => s + b.annualCost, 0);
                const totalSavings = detailed.reduce((s, b) => s + b.savingsAfterOnyx, 0);

                // Additional revenue opportunity: 24/7 repo trading
                const repoExtraRevenue = Math.round(p.repoDailyVolume * 0.0002 * 250 * 0.20); // 2bp spread × 250 weekend days × 20% capture
                const totalNetBenefit = totalSavings + repoExtraRevenue;

                let verdict, verdictColor;
                if (totalNetBenefit >= 100) { verdict = 'STRONG ONYX CASE'; verdictColor = 'text-green-400'; }
                else if (totalNetBenefit >= 30) { verdict = 'BUILDABLE CASE'; verdictColor = 'text-yellow-400'; }
                else { verdict = 'WAIT FOR SCALE'; verdictColor = 'text-orange-400'; }

                this.result = {
                    detailed,
                    totalTrapped: Math.round(totalTrapped),
                    totalAnnualCost: Math.round(totalAnnualCost),
                    totalSavings: Math.round(totalSavings),
                    repoExtraRevenue,
                    totalNetBenefit,
                    verdict, verdictColor
                };

                this.$nextTick(() => {
                    if (window.ChartHelpers) {
                        const labels = detailed.map(b => b.name);
                        const trapped = detailed.map(b => b.trapped / 1000); // $B
                        const costs = detailed.map(b => b.annualCost);
                        this.chartInstance = window.ChartHelpers.renderRadarChart(
                            'onyxRadar', labels, trapped, costs.map(c => c / 1000), this.chartInstance,
                            { max: Math.max(...trapped, ...costs.map(c => c / 1000)) * 1.2, label: 'Trapped Capital ($B)', benchmarkLabel: 'Annual Cost ($B)' }
                        );
                    }
                });

                if (window.StorageHelpers) {
                    window.StorageHelpers.save('onyx', { totalNetBenefit, verdict }, 10);
                    this.history = window.StorageHelpers.load('onyx');
                }
            }, 600);
        },

        generatePrompt() {
            if (!this.result) return 'Run the calc first.';
            const r = this.result;
            const lines = r.detailed.map(b =>
                `- **${b.name}**: $${b.vol}M daily vol × T+${b.tn} = $${b.trapped}M trapped overnight | Annual cost @ ${this.portfolio.costOfFundsBp}bp = $${b.annualCost}M | Onyx savings ~$${b.savingsAfterOnyx}M/yr`
            ).join('\n');

            return `ACT AS: A Treasury Strategy Director making the JPM Onyx case for our bank.

## TOKENIZATION LIQUIDITY ANALYSIS
- **Verdict:** ${r.verdict}
- **Total Trapped Capital (overnight float):** $${r.totalTrapped}M
- **Total Annual Liquidity Cost:** $${r.totalAnnualCost}M
- **Onyx Savings (85% capture):** $${r.totalSavings}M/yr
- **Repo 24/7 Extra Revenue Opportunity:** $${r.repoExtraRevenue}M/yr
- **Total Net Benefit:** $${r.totalNetBenefit}M/yr

## ASSET-CLASS BREAKDOWN
${lines}

## YOUR MISSION
1. Reference **JPM Onyx Network** (Ch.10): they process $1B/day on private blockchain. Validate or challenge our $${r.totalSavings}M/yr savings projection — what assumptions break it?
2. Identify the **two business stakeholders** most likely to oppose an Onyx-style migration (Treasury Ops? Settlement? Custody?). Draft 1-paragraph rebuttal for each.
3. Map this to the **Real World Assets (RWA) tokenization** trend: what additional asset classes (commercial bonds, real estate, private equity) should we put on the same private chain in years 2-3?
4. Recommend the **regulatory engagement** path: which regulator (SEC / FCA / SAMA / CBE etc.) do we approach first, and with what proof-of-concept?
5. Identify the **Bilingual Move** from Ch.10: "Ignore Bitcoin price; focus on Bond velocity." Translate that into our specific 90-day Onyx Lighthouse pilot.
6. Quantify the **opportunity cost of waiting** — if we delay 18 months while a competitor (Goldman? Citi? HSBC?) launches their version, what does ${r.totalNetBenefit} compounding cost us?

TONE: Treasury-grounded, calibrated for a CFO + CTO + Head of Markets joint review.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Onyx case copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
            Alpine.store('gamification').trackPromptGenerated('forge');
        },

        // ─── UPGRADE: Bayesian A/B Test (Round 8 #4) ─────────────────────────
        // Run a Bayesian A/B test on T+0 (Onyx tokenized rail) vs T+2 (legacy SWIFT).
        // Each rail has Beta-distributed posterior over success rate.
        // Beta(α + successes, β + failures) — conjugate prior for Bernoulli trials.
        // Computes posterior probability that T+0 is faster, expected lift,
        // and credible interval. Different from frequentist hypothesis testing —
        // gives you "the probability T+0 is better" as a number you can act on.
        showAb: false,
        ab: {
            // T+2 control rail
            ctlTrials: 200,        // sample size (transactions observed)
            ctlSuccesses: 174,     // T+2 settlements completed within 48h SLA
            // T+0 Onyx variant
            varTrials: 80,         // smaller pilot
            varSuccesses: 76,      // settled within 1h
            // Prior strength (uninformative = 1/1 = uniform Beta)
            priorAlpha: 1,
            priorBeta: 1,
            // What's the minimum lift we care about?
            minLiftPct: 5,
            // Monte Carlo samples
            mcSamples: 5000
        },
        abResult: null,

        // Sample from Beta(α, β) using two Gamma samples (Marsaglia & Tsang)
        _sampleGamma(shape) {
            // Marsaglia & Tsang's method for shape >= 1
            if (shape < 1) {
                // Boost: Gamma(shape) = Gamma(shape+1) × U^(1/shape)
                return this._sampleGamma(shape + 1) * Math.pow(Math.random(), 1 / shape);
            }
            const d = shape - 1/3;
            const c = 1 / Math.sqrt(9 * d);
            for (;;) {
                let x, v;
                // Box-Muller for normal sample
                do {
                    const u1 = Math.random(), u2 = Math.random();
                    x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
                    v = 1 + c * x;
                } while (v <= 0);
                v = v * v * v;
                const u = Math.random();
                if (u < 1 - 0.0331 * x * x * x * x) return d * v;
                if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
            }
        },
        _sampleBeta(alpha, beta) {
            const x = this._sampleGamma(alpha);
            const y = this._sampleGamma(beta);
            return x / (x + y);
        },

        runAb() {
            const a = this.ab;
            const ctlA = (parseFloat(a.priorAlpha) || 1) + (parseInt(a.ctlSuccesses) || 0);
            const ctlB = (parseFloat(a.priorBeta) || 1) + (parseInt(a.ctlTrials) || 0) - (parseInt(a.ctlSuccesses) || 0);
            const varA = (parseFloat(a.priorAlpha) || 1) + (parseInt(a.varSuccesses) || 0);
            const varB = (parseFloat(a.priorBeta) || 1) + (parseInt(a.varTrials) || 0) - (parseInt(a.varSuccesses) || 0);

            // Posterior means
            const ctlMean = ctlA / (ctlA + ctlB);
            const varMean = varA / (varA + varB);

            // Beta variance: αβ / ((α+β)²(α+β+1))
            const ctlVar = (ctlA * ctlB) / (Math.pow(ctlA + ctlB, 2) * (ctlA + ctlB + 1));
            const varVar = (varA * varB) / (Math.pow(varA + varB, 2) * (varA + varB + 1));

            // Monte Carlo: P(variant > control), P(variant > control × (1 + minLift))
            const N = parseInt(a.mcSamples) || 5000;
            let varBetter = 0, varBetterByLift = 0;
            const lifts = [];
            const ctlSamples = [];
            const varSamples = [];
            const minLift = (parseFloat(a.minLiftPct) || 5) / 100;

            for (let i = 0; i < N; i++) {
                const cs = this._sampleBeta(ctlA, ctlB);
                const vs = this._sampleBeta(varA, varB);
                ctlSamples.push(cs);
                varSamples.push(vs);
                const lift = (vs - cs) / Math.max(0.001, cs);
                lifts.push(lift);
                if (vs > cs) varBetter++;
                if (vs > cs * (1 + minLift)) varBetterByLift++;
            }

            const probVarBetter = varBetter / N;
            const probMeaningfulLift = varBetterByLift / N;

            // 95% credible interval on lift
            lifts.sort((a, b) => a - b);
            const lift_p025 = lifts[Math.floor(N * 0.025)];
            const lift_p50 = lifts[Math.floor(N * 0.50)];
            const lift_p975 = lifts[Math.floor(N * 0.975)];

            // Expected loss if we ship variant and it's actually worse
            // E[loss | variant chosen] = E[max(0, ctl - var) | var chosen]
            let expLoss = 0;
            for (let i = 0; i < N; i++) {
                if (varSamples[i] > ctlSamples[i]) {
                    // No loss
                } else {
                    expLoss += (ctlSamples[i] - varSamples[i]);
                }
            }
            const expectedLossPct = (expLoss / N) * 100;

            // Decision: ship if P(better by min-lift) >= 95%
            let decision, decisionColor;
            if (probMeaningfulLift >= 0.95) {
                decision = `✅ SHIP TOKENIZATION — ${(probMeaningfulLift * 100).toFixed(1)}% probability of meaningful improvement.`;
                decisionColor = 'text-green-400';
            } else if (probVarBetter >= 0.90 && probMeaningfulLift >= 0.50) {
                decision = `🤔 PROBABLY BETTER — ${(probVarBetter * 100).toFixed(1)}% prob better, but lift uncertain. Run pilot longer.`;
                decisionColor = 'text-yellow-400';
            } else if (probVarBetter < 0.5) {
                decision = `❌ T+2 RAIL WINS — only ${(probVarBetter * 100).toFixed(1)}% prob T+0 better. Don't migrate.`;
                decisionColor = 'text-red-400';
            } else {
                decision = `⏳ INCONCLUSIVE — ${(probVarBetter * 100).toFixed(1)}% prob T+0 better. Need more samples.`;
                decisionColor = 'text-orange-400';
            }

            this.abResult = {
                ctlA, ctlB, varA, varB,
                ctlMean: Math.round(ctlMean * 1000) / 10,
                varMean: Math.round(varMean * 1000) / 10,
                ctlStdDev: Math.round(Math.sqrt(ctlVar) * 1000) / 10,
                varStdDev: Math.round(Math.sqrt(varVar) * 1000) / 10,
                probVarBetter: Math.round(probVarBetter * 1000) / 10,
                probMeaningfulLift: Math.round(probMeaningfulLift * 1000) / 10,
                lift_p025: Math.round(lift_p025 * 1000) / 10,
                lift_p50: Math.round(lift_p50 * 1000) / 10,
                lift_p975: Math.round(lift_p975 * 1000) / 10,
                expectedLossPct: Math.round(expectedLossPct * 100) / 100,
                decision, decisionColor,
                samples: N
            };
            _toast(`Bayesian A/B: P(T+0 better) = ${this.abResult.probVarBetter}%. ${decision.split(' — ')[0]}`, 'success');
        },

        copyAb() {
            if (!this.abResult) return;
            const r = this.abResult;
            const lines = [];
            lines.push('# Bayesian A/B Test — Onyx T+0 vs T+2 SWIFT');
            lines.push(`Decision: ${r.decision}`);
            lines.push('');
            lines.push('## Posterior Distributions (Beta)');
            lines.push(`- Control (T+2): Beta(${r.ctlA}, ${r.ctlB}) — mean ${r.ctlMean}% ± ${r.ctlStdDev}%`);
            lines.push(`- Variant (T+0): Beta(${r.varA}, ${r.varB}) — mean ${r.varMean}% ± ${r.varStdDev}%`);
            lines.push('');
            lines.push('## Probability Statements');
            lines.push(`- P(T+0 better than T+2): **${r.probVarBetter}%**`);
            lines.push(`- P(T+0 better by ≥ ${this.ab.minLiftPct}%): **${r.probMeaningfulLift}%**`);
            lines.push(`- 95% credible interval on lift: [${r.lift_p025}%, ${r.lift_p975}%]`);
            lines.push(`- Median lift: ${r.lift_p50}%`);
            lines.push(`- Expected loss if we ship and we're wrong: ${r.expectedLossPct}pp`);
            lines.push('');
            lines.push(`## Methodology`);
            lines.push(`- Beta-Binomial conjugate prior with α=${this.ab.priorAlpha}, β=${this.ab.priorBeta} (uninformative)`);
            lines.push(`- ${r.samples} Monte Carlo samples drawn from posterior`);
            lines.push('');
            lines.push('**Bayesian advantage:** instead of "p < 0.05", we get "78% probability T+0 is better." That is the number a CFO can use to size a bet. Combine with expected-loss to compute risk-adjusted go/no-go.');
            const text = lines.join('\n');
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Bayesian A/B brief copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
        }
    }));
});
