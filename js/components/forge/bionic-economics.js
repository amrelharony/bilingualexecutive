document.addEventListener('alpine:init', () => {
    Alpine.data('bionicEconomicsComponent', () => ({
        // Tier B #10 — Bionic Squad Economics Modeler
        // Anchored to: Ch.4 Klarna's "code is cheap" + Bionic Squad + Velocity Trap
        loading: false,
        calculationTimer: null,
        result: null,
        history: [],
        chartInstance: null,

        squad: {
            engineers: 6,
            avgFTECostK: 180,           // $K/yr fully loaded
            currentReleasesPerMonth: 2,
            currentPrCycleDays: 7,
            complianceReviewDays: 14,
            genaiAdoptionPct: 0,         // baseline
            genaiToolingPerSeatK: 4      // $K/yr GitHub Copilot+ChatGPT Enterprise+etc
        },

        bionicAdoptionTarget: 80,        // % of devs using GenAI daily (Klarna hit 89%)
        velocityMultiplierAtTarget: 1.5, // 50% productivity boost at 80% adoption

        init() {
            this.history = window.StorageHelpers ? window.StorageHelpers.load('bionic') : [];
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('bioniceconomics', 'forge');
            Alpine.store('gamification').trackCalculation('Bionic Economics');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => {
                const s = this.squad;
                const bounds = [
                    [s.engineers, 1, 50, 1], [s.avgFTECostK, 50, 500],
                    [s.currentReleasesPerMonth, 0, 60, 1], [s.currentPrCycleDays, 1, 60],
                    [s.complianceReviewDays, 1, 180, 1], [s.genaiToolingPerSeatK, 0, 20, 0.5]
                ];
                if (bounds.some(([v, min, max, step]) => !Number.isFinite(v) || v < min || v > max || (step && v % step))) {
                    this.loading = false;
                    return;
                }
                const baselineCost = s.engineers * s.avgFTECostK;

                // Bionic squad scenarios
                const adoptionFraction = this.bionicAdoptionTarget / 80; // the multiplier is defined at 80% adoption
                const effectiveMultiplier = 1 + (this.velocityMultiplierAtTarget - 1) * adoptionFraction;
                const equivalentCapacity = s.engineers * effectiveMultiplier; // FTE-equivalent capacity

                const toolingCost = s.engineers * s.genaiToolingPerSeatK;
                const bionicTotalCost = baselineCost + toolingCost;

                // Productivity gain in $ terms
                const productivityValueK = (effectiveMultiplier - 1) * baselineCost;

                // Klarna math: replace 700 agents with 1 AI assistant. Calibrate "smaller team for same output"
                const smallerSquadSize = Math.ceil(s.engineers / effectiveMultiplier);
                const savingsIfShrinkK = smallerSquadSize === s.engineers ? 0 : (s.engineers - smallerSquadSize) * s.avgFTECostK - (smallerSquadSize * s.genaiToolingPerSeatK);

                // Velocity Trap: code generation outpaces compliance review
                const newPrCycleDays = Math.max(1, Math.round(s.currentPrCycleDays / effectiveMultiplier * 10) / 10);
                const codeToReviewRatio = s.complianceReviewDays / newPrCycleDays;
                const velocityTrapHeat = Math.max(0, Math.min(100, Math.round((codeToReviewRatio - 1) * 12)));

                let trapVerdict, trapColor;
                if (codeToReviewRatio >= 10) { trapVerdict = 'CRITICAL TRAP — Ferrari engine in rush hour'; trapColor = 'text-red-400'; }
                else if (codeToReviewRatio >= 5) { trapVerdict = 'BUILDING TRAP'; trapColor = 'text-orange-400'; }
                else if (codeToReviewRatio >= 2) { trapVerdict = 'MANAGEABLE'; trapColor = 'text-yellow-400'; }
                else { trapVerdict = 'BALANCED'; trapColor = 'text-green-400'; }

                // Reinvestment plan — saved hours per engineer per week
                const hoursPerWeek = 40;
                const savedHoursPerEngPerWeek = Math.round(hoursPerWeek * (effectiveMultiplier - 1) / effectiveMultiplier);
                const totalSavedHoursPerWeek = savedHoursPerEngPerWeek * s.engineers;

                const reinvestmentPlan = [
                    { area: 'Architecture & Design',     pct: 30, hoursPerWeek: Math.round(totalSavedHoursPerWeek * 0.30) },
                    { area: 'Customer Research',         pct: 20, hoursPerWeek: Math.round(totalSavedHoursPerWeek * 0.20) },
                    { area: 'Technical Debt Reduction',  pct: 20, hoursPerWeek: Math.round(totalSavedHoursPerWeek * 0.20) },
                    { area: 'Strategy & Product',        pct: 15, hoursPerWeek: Math.round(totalSavedHoursPerWeek * 0.15) },
                    { area: 'Mentoring & Hiring',        pct: 15, hoursPerWeek: Math.round(totalSavedHoursPerWeek * 0.15) }
                ];

                let verdict, verdictColor;
                if (productivityValueK >= 500) { verdict = 'STRONG BIONIC CASE'; verdictColor = 'text-green-400'; }
                else if (productivityValueK >= 200) { verdict = 'BUILDABLE CASE'; verdictColor = 'text-yellow-400'; }
                else { verdict = 'EXPERIMENTAL — Klarna early-days'; verdictColor = 'text-orange-400'; }

                this.result = {
                    baselineCost: Math.round(baselineCost),
                    bionicTotalCost: Math.round(bionicTotalCost),
                    toolingCost: Math.round(toolingCost),
                    productivityValueK: Math.round(productivityValueK),
                    equivalentCapacity: equivalentCapacity.toFixed(1),
                    smallerSquadSize,
                    savingsIfShrinkK: Math.round(savingsIfShrinkK),
                    newPrCycleDays,
                    codeToReviewRatio: codeToReviewRatio.toFixed(1),
                    velocityTrapHeat,
                    trapVerdict, trapColor,
                    savedHoursPerEngPerWeek,
                    totalSavedHoursPerWeek,
                    reinvestmentPlan,
                    verdict, verdictColor
                };

                this.$nextTick(() => {
                    if (window.ChartHelpers) {
                        const labels = reinvestmentPlan.map(r => r.area);
                        const values = reinvestmentPlan.map(r => r.hoursPerWeek);
                        this.chartInstance = window.ChartHelpers.renderRadarChart(
                            'bionicRadar', labels, values, null, this.chartInstance,
                            { max: Math.max(...values, 10) * 1.2, label: 'Reinvested Hours/Week' }
                        );
                    }
                });

                if (window.StorageHelpers) {
                    window.StorageHelpers.save('bionic', { productivityValueK, verdict }, 10);
                    this.history = window.StorageHelpers.load('bionic');
                }
            }, 600);
        },

        generatePrompt() {
            if (!this.result) return 'Run the model first.';
            const r = this.result;
            const reinvLines = r.reinvestmentPlan.map(p => `- ${p.area}: ${p.pct}% (${p.hoursPerWeek} hours/week)`).join('\n');
            return `ACT AS: An Engineering Leader applying Klarna-grade Bionic Squad economics (Ch.4) to my squad.

## SQUAD ECONOMICS
- **Verdict:** ${r.verdict}
- Baseline annual cost: $${r.baselineCost}K
- Bionic annual cost (with tooling): $${r.bionicTotalCost}K
- Productivity value created: $${r.productivityValueK}K/yr
- Effective FTE-equivalent capacity: ${r.equivalentCapacity} (with same headcount)
- Could ship same output with: ${r.smallerSquadSize} engineers (saves $${r.savingsIfShrinkK}K/yr if we shrink)

## VELOCITY TRAP RISK (Ch.4)
- New PR cycle: ${r.newPrCycleDays} days
- Compliance review still: ${this.squad.complianceReviewDays} days
- Code-to-Review ratio: ${r.codeToReviewRatio}x
- Trap heat: ${r.velocityTrapHeat}/100 — **${r.trapVerdict}**

## REINVESTMENT PLAN — saved ${r.totalSavedHoursPerWeek} hrs/week across squad
${reinvLines}

## YOUR MISSION
1. Reference **Klarna 89% adoption + 700-agent replacement** (Ch.4): is our ${this.bionicAdoptionTarget}% target ambitious enough?
2. The **Velocity Trap** is the real threat. If code-to-review ratio is ${r.codeToReviewRatio}x, what specific automated governance must ship before we celebrate productivity gains? (Reference DBS Gandalf 47-rule pipeline.)
3. Decide: do we (a) keep the squad size and ship 1.5× more, or (b) shrink squad and bank $${r.savingsIfShrinkK}K? Recommend with the Klarna lesson — they did neither — they restructured around "code is cheap."
4. Draft a 90-day **AI Adoption Playbook** to hit the ${this.bionicAdoptionTarget}% adoption target, including the specific tools, training, and metrics.
5. Identify the **single biggest cultural risk** of Bionic adoption (developer identity? skill atrophy? prompt-injection security?). Reference Ch.3 Cultural Debt.
6. End with the Bilingual Move from Ch.4: "Reinvest AI efficiency gains into strategic thinking, not just faster typing." Apply it to one concrete strategic project.

TONE: Practical, engineering-grounded, calibrated for a VP Engineering + CTO discussion.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Bionic Economics report copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
            Alpine.store('gamification').trackPromptGenerated('forge');
        },

        // ─── UPGRADE: M/M/1 Queue Model (Round 6 #7) ─────────────────────────
        // Goes beyond "code-to-review ratio" — applies Little's Law and M/M/1
        // queueing theory to model the compliance review backlog as a queue.
        // ρ = λ/μ. As ρ → 1, queue length → ∞ (this is the actual math behind
        // the Velocity Trap from Ch.4). User-tunable: PRs/day, reviewers, capacity.
        showQueue: false,
        queue: {
            prsPerDayBaseline: 4,    // current PRs/day (before bionic)
            reviewerCount: 2,         // compliance reviewers
            reviewsPerReviewerPerDay: 3, // capacity per reviewer
            minReviewHours: 4         // lower bound on review time
        },
        queueResult: null,

        runQueueModel() {
            const q = this.queue;
            // Apply bionic multiplier to PR rate
            const adoptionFraction = this.bionicAdoptionTarget / 80;
            const effectiveMultiplier = 1 + (this.velocityMultiplierAtTarget - 1) * adoptionFraction;
            const lambdaBaseline = parseFloat(q.prsPerDayBaseline) || 4; // arrivals/day BEFORE bionic
            const lambda = lambdaBaseline * effectiveMultiplier;          // arrivals/day AFTER bionic
            const mu = (parseFloat(q.reviewerCount) || 1) * (parseFloat(q.reviewsPerReviewerPerDay) || 1);

            // Utilization
            const rho = lambda / mu;

            // M/M/1 metrics — only valid for ρ < 1
            let avgQueueLength, avgWaitDays, avgTimeInSystemDays;
            let blowsUp = rho >= 1;
            if (blowsUp) {
                avgQueueLength = Infinity;
                avgWaitDays = Infinity;
                avgTimeInSystemDays = Infinity;
            } else {
                avgQueueLength = (rho * rho) / (1 - rho);                 // L_q
                avgWaitDays = rho / (mu - lambda);                         // W_q (wait BEFORE service)
                avgTimeInSystemDays = 1 / (mu - lambda);                   // W (total time in system)
            }

            // Steady-state warning threshold
            let verdict, verdictColor, tipPoint;
            if (rho >= 1.0) {
                verdict = 'QUEUE EXPLOSION — code shipping faster than compliance can review. Backlog grows infinitely.';
                verdictColor = 'text-red-500';
            } else if (rho >= 0.90) {
                verdict = 'TIPPING POINT — utilization 90%+. Single sick day → meltdown.';
                verdictColor = 'text-red-400';
            } else if (rho >= 0.75) {
                verdict = 'CRITICAL ZONE — wait times non-linear. Plan automation now.';
                verdictColor = 'text-orange-400';
            } else if (rho >= 0.50) {
                verdict = 'HEALTHY — queue is manageable but watch trend.';
                verdictColor = 'text-yellow-400';
            } else {
                verdict = 'UNDER-UTILIZED — reviewers idle, can absorb more flow.';
                verdictColor = 'text-green-400';
            }

            // Sensitivity analysis: add 1 more reviewer
            const muPlus1 = mu + (parseFloat(q.reviewsPerReviewerPerDay) || 1);
            const rhoPlus1 = lambda / muPlus1;
            const waitPlus1 = rhoPlus1 < 1 ? rhoPlus1 / (muPlus1 - lambda) : Infinity;

            // Tipping point: when does ρ = 1?
            tipPoint = mu;  // λ at which queue blows up

            // DBS Gandalf benchmark — 47-rule pipeline auto-approves ~80% of PRs
            const automationGain = 0.80;
            const lambdaAuto = lambda * (1 - automationGain); // only 20% need human review
            const rhoAuto = lambdaAuto / mu;
            const waitAuto = rhoAuto < 1 ? rhoAuto / (mu - lambdaAuto) : Infinity;

            // Recommendations
            const recs = [];
            if (rho >= 1) {
                recs.push('🚨 SHED LOAD: pause new PR generation OR fast-track 50% via Definition-of-Done auto-approval. Current state mathematically guarantees failure.');
            }
            if (rho >= 0.85) {
                recs.push('Add reviewer: ρ would drop from ' + (rho * 100).toFixed(0) + '% to ' + (rhoPlus1 * 100).toFixed(0) + '%; wait drops from ' + avgWaitDays.toFixed(1) + 'd to ' + waitPlus1.toFixed(1) + 'd.');
            }
            if (rho >= 0.5) {
                recs.push('Auto-approve via DBS Gandalf-style rules pipeline: at 80% auto-approval, ρ = ' + (rhoAuto * 100).toFixed(0) + '%, wait = ' + waitAuto.toFixed(1) + 'd.');
            }
            if (rho < 0.5) {
                recs.push('You can absorb more flow. Bionic adoption can grow without queue concerns.');
            }

            this.queueResult = {
                lambda: Math.round(lambda * 10) / 10,
                lambdaBaseline,
                mu, rho: Math.round(rho * 1000) / 1000, blowsUp,
                avgQueueLength: blowsUp ? '∞' : Math.round(avgQueueLength * 10) / 10,
                avgWaitDays: blowsUp ? '∞' : Math.round(avgWaitDays * 10) / 10,
                avgTimeInSystemDays: blowsUp ? '∞' : Math.round(avgTimeInSystemDays * 10) / 10,
                verdict, verdictColor, tipPoint,
                rhoPlus1: Math.round(rhoPlus1 * 1000) / 1000,
                waitPlus1: rhoPlus1 < 1 ? Math.round(waitPlus1 * 10) / 10 : '∞',
                rhoAuto: Math.round(rhoAuto * 1000) / 1000,
                waitAuto: rhoAuto < 1 ? Math.round(waitAuto * 10) / 10 : '∞',
                recs, automationGain
            };
            _toast(`Queue ρ=${this.queueResult.rho}. ${blowsUp ? 'EXPLOSION' : 'Stable'}.`, blowsUp ? 'warning' : 'success');
        },

        copyQueueModel() {
            if (!this.queueResult) return;
            const r = this.queueResult;
            const lines = [];
            lines.push('# Compliance Review Queue — M/M/1 Model');
            lines.push('Little\'s Law: L = λW. M/M/1: ρ = λ/μ; W_q = ρ/(μ-λ).');
            lines.push('');
            lines.push(`## Verdict: ${r.verdict}`);
            lines.push('');
            lines.push('## Parameters');
            lines.push(`- Arrival rate (λ): ${r.lambda} PRs/day (baseline ${r.lambdaBaseline}, bionic-multiplied)`);
            lines.push(`- Service rate (μ): ${r.mu} reviews/day`);
            lines.push(`- **Utilization (ρ): ${(r.rho * 100).toFixed(1)}%**`);
            lines.push('');
            lines.push('## Queue Metrics (steady state)');
            lines.push(`- Avg queue length: ${r.avgQueueLength} PRs waiting`);
            lines.push(`- Avg wait before review: ${r.avgWaitDays} days`);
            lines.push(`- Avg total time (wait + review): ${r.avgTimeInSystemDays} days`);
            lines.push('');
            lines.push('## Sensitivity');
            lines.push(`- **+1 reviewer:** ρ drops to ${(r.rhoPlus1 * 100).toFixed(0)}%, wait → ${r.waitPlus1}d`);
            lines.push(`- **DBS Gandalf-style auto-approval (80% bypass):** ρ drops to ${(r.rhoAuto * 100).toFixed(0)}%, wait → ${r.waitAuto}d`);
            lines.push('');
            lines.push('## Actions');
            r.recs.forEach(rec => lines.push(`- ${rec}`));
            lines.push('');
            lines.push('**Klarna lesson (Ch.4):** "code is cheap" but the queue downstream isn\'t. Bionic productivity creates a velocity trap unless you automate the gate. The math: when ρ → 1, avg wait → ∞.');
            const text = lines.join('\n');
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Queue analysis copied — show this to procurement before signing more bionic seats.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
        }
    }));
});
