document.addEventListener('alpine:init', () => {
    Alpine.data('cloudBillShockComponent', () => ({
        // Phase 2.5 — Cloud Bill Shock Diagnostic (Ch.5)
        // Detects FinOps hygiene leaks: idle resources, missing tags, no auto-shutdown,
        // surprise OPEX growth. The risk score and potential savings are planning estimates.
        loading: false,
        result: null,

        spend: { currentMonthly: 250000, threeMoAgo: 180000, prodPct: 70 },

        questions: [
            { id: 'tagging',     text: 'What % of cloud resources have a complete cost-allocation tag (owner, env, project)?', scale: ['<20%', '20-50%', '50-75%', '75-90%', '>90%'] },
            { id: 'idle',        text: 'Estimated % of compute that is idle (CPU <10% for 7+ days)',                            scale: ['>40%', '20-40%', '10-20%', '5-10%', '<5%'] },
            { id: 'shutdown',    text: 'Auto-shutdown for non-prod / dev environments overnight & weekends?',                   scale: ['None', 'Manual / occasional', 'Some envs', 'Most envs', 'All envs, automated'] },
            { id: 'rightsize',   text: 'How often are instance sizes reviewed against actual utilisation?',                     scale: ['Never', 'Annually', 'Quarterly', 'Monthly', 'Continuously (auto)'] },
            { id: 'reserved',    text: 'What % of stable workloads are on Reserved / Savings Plans / committed-use?',           scale: ['<10%', '10-30%', '30-50%', '50-75%', '>75%'] },
            { id: 'forecast',    text: 'Is next month\'s cloud spend forecast accurate within ±10%?',                           scale: ['No forecast', '>30% variance', '20-30%', '10-20%', '<10%'] },
            { id: 'showback',    text: 'Are teams shown / charged back their cloud cost monthly?',                              scale: ['Never', 'Visibility only, no impact', 'Showback', 'Partial chargeback', 'Full chargeback'] },
            { id: 'anomaly',     text: 'Is there an anomaly alarm on daily cloud spend?',                                       scale: ['None', 'Manual review', 'Threshold alert', 'ML anomaly detect', 'ML + auto-pause'] },
            { id: 'orphans',     text: 'Are unattached storage volumes / IPs / snapshots reaped?',                              scale: ['Never', 'Annually', 'Quarterly', 'Monthly', 'Daily / automated'] },
            { id: 'engineering', text: 'Is FinOps engineering capacity dedicated (not a part-time hat)?',                       scale: ['No FinOps', 'One person, part-time', '1 FTE', '2-3 FTE squad', 'FinOps platform team'] }
        ],

        answers: { tagging: 1, idle: 1, shutdown: 1, rightsize: 1, reserved: 1, forecast: 1, showback: 1, anomaly: 1, orphans: 1, engineering: 1 },

        get hygieneScore() {
            const vals = Object.values(this.answers).map(v => parseInt(v) || 0);
            const sum = vals.reduce((s, v) => s + v, 0);  // 0..40
            return Math.round((sum / 40) * 100);
        },

        get momGrowth() {
            const cur = Math.max(0, parseFloat(this.spend.currentMonthly) || 0);
            const past = Math.max(0, Number(this.spend.threeMoAgo));
            if (!past) return cur ? null : 0;
            return Math.round(((cur / past) ** (1 / 3) - 1) * 100); // monthly compound rate
        },

        calculate() {
            try { Alpine.store('gamification')?.trackToolUse('cloudbillshock', 'radar'); Alpine.store('gamification')?.trackCalculation('Cloud Bill Shock'); } catch (_) {}
            this.runAnalysis();
        },

        runAnalysis() {
            const hygiene = this.hygieneScore;
            const mom = this.momGrowth;
            const cur = Math.max(0, parseFloat(this.spend.currentMonthly) || 0);

            // This capped points model has no calibrated probability or forecast horizon.
            const hygienePenalty = (100 - hygiene);                // 0..100
            const growthPenalty = mom === null ? 0 : Math.max(0, Math.min(50, mom * 5)); // each 1pp adds 5
            const shockProb = Math.min(100, Math.round(hygienePenalty * 0.7 + growthPenalty));

            // Estimated savings (from typical FinOps benchmarks)
            // Tagging gap, idle, shutdown, rightsize, reserved each unlock ~5-15%
            const a = this.answers;
            const idleSavings      = Math.max(0, (4 - parseInt(a.idle)))      * 0.04 * cur;
            const eligible = cur * (1 - Math.min(100, Math.max(0, Number(this.spend.prodPct))) / 100);
            const shutdownSavings  = Math.max(0, (4 - parseInt(a.shutdown)))  * 0.03 * eligible;
            const rightsizeSavings = Math.max(0, (4 - parseInt(a.rightsize))) * 0.025 * cur;
            const reservedSavings  = Math.max(0, (4 - parseInt(a.reserved)))  * 0.06 * cur;
            const orphanSavings    = Math.max(0, (4 - parseInt(a.orphans)))   * 0.015 * cur;
            const totalSavings = Math.round(idleSavings + shutdownSavings + rightsizeSavings + reservedSavings + orphanSavings);
            const annualSavings = totalSavings * 12;

            // Top leaks
            const leakTable = [
                { lever: 'Idle compute (auto-stop)',       savings: Math.round(idleSavings),      level: parseInt(a.idle) },
                { lever: 'Non-prod auto-shutdown',         savings: Math.round(shutdownSavings),  level: parseInt(a.shutdown) },
                { lever: 'Right-sizing review',            savings: Math.round(rightsizeSavings), level: parseInt(a.rightsize) },
                { lever: 'Reserved / committed-use plans', savings: Math.round(reservedSavings),  level: parseInt(a.reserved) },
                { lever: 'Orphan resource cleanup',        savings: Math.round(orphanSavings),    level: parseInt(a.orphans) }
            ].filter(row => row.savings > 0).sort((a, b) => b.savings - a.savings);
            const topLeaks = leakTable.slice(0, 3);

            // Verdict
            let verdict, color, desc;
            if (shockProb >= 75) {
                verdict = 'HIGH EXPOSURE';
                color = 'text-red-400';
                desc = 'Check the survey and billing period. Verify which growth is planned before changing workloads.';
            } else if (shockProb >= 50) {
                verdict = 'EXPOSED';
                color = 'text-orange-400';
                desc = 'Review cost controls and planned changes against actual billing records.';
            } else if (shockProb >= 25) {
                verdict = 'WATCH-LIST';
                color = 'text-yellow-400';
                desc = 'Check the lowest-rated controls with their owners.';
            } else {
                verdict = 'HEALTHY FINOPS';
                color = 'text-green-400';
                desc = 'Continue to check actual costs against the budget.';
            }

            const review = window.RunReview?.snapshot?.('cloudbillshock');
            const assumptions = this.questions.filter((q, index) =>
                !review?.confirmed && !review?.reviewed?.includes(index)).map(q => q.id);
            const assumedSpend = ['currentMonthly','threeMoAgo','prodPct'].filter(key =>
                !review?.confirmed && !review?.spend?.includes(key));
            const scenario = Boolean(assumptions.length || assumedSpend.length || !review?.personal);
            this.result = {
                assumptions, assumedSpend, scenario, baseline: Number(this.spend.threeMoAgo), prodPct: Number(this.spend.prodPct),
                hygieneScore: hygiene, shockProb, mom,
                currentMonthly: cur, totalSavings, annualSavings,
                topLeaks, leakTable, verdict, color, desc,
                radarLabels: this.questions.map(q => q.id),
                radarValues: this.questions.map(q => parseInt(this.answers[q.id]) || 0)
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chart = window.ChartHelpers.renderRadarChart(
                        'cloudBillShockChart',
                        this.result.radarLabels,
                        this.result.radarValues,
                        [3, 3, 3, 3, 3, 3, 3, 3, 3, 3],
                        this._chart,
                        { max: 4, label: 'FinOps maturity', benchmarkLabel: 'Healthy threshold' }
                    );
                }
            });

            try { window.StorageHelpers?.save('cloudbillshock', { hygieneScore: hygiene, shockProb, verdict, timestamp: Date.now() }, 10); } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const detail = this.questions.map((q, index) => `- ${q.text} → ${q.scale[r.radarValues[index]]}${r.assumptions.includes(q.id) ? " (assumed)" : ""}`).join('\n');
            const leaks = r.topLeaks.map(l => `- ${l.lever}: ~$${l.savings.toLocaleString()}/mo recoverable`).join('\n');
            return `${r.scenario ? "Scenario preview. Verify all assumptions against actual invoices and controls." : "Reviewed scenario. Validate estimates against actual billing."}\nACT AS: A FinOps platform lead reviewing a 90-day plan.

## DATA (CLOUD BILL SHOCK)
Current monthly spend: $${r.currentMonthly.toLocaleString()}${r.assumedSpend.includes('currentMonthly') ? ' (assumed)' : ''}
Three months ago: $${r.baseline.toLocaleString()}${r.assumedSpend.includes('threeMoAgo') ? ' (assumed)' : ''}
Production share: ${r.prodPct}%${r.assumedSpend.includes('prodPct') ? ' (assumed)' : ''}
Compound monthly change over 3 months: ${r.mom == null ? 'New spend, no previous base' : r.mom + '% / month'}
FinOps hygiene score: ${r.hygieneScore}/100
Exposure score: ${r.shockProb}/100. This is a planning score. Do not infer a likelihood or deadline from it.
Verdict: ${r.verdict} — ${r.desc}

### Survey
${detail}

### Top recoverable leaks
${leaks || "No recoverable leaks identified."}
Illustrative potential savings before checking for overlap: $${r.totalSavings.toLocaleString()}/mo (~$${r.annualSavings.toLocaleString()}/yr)

## YOUR MISSION
1. ${r.topLeaks.length ? 'Prioritize only the listed savings opportunities over the next 90 days.' : 'Check for overlooked costs before recommending cuts.'}
2. ${r.topLeaks.length ? 'For the top lever, identify the owner, engineering dependencies and when to stop if savings fall short.' : 'Name the owner of the next cost review and the measurements to check.'}
3. Define the FinOps KPI tree the CFO should see weekly (3 leading + 2 lagging metrics).
4. List evidence that would invalidate the estimates, including overlapping savings.
5. Draft a neutral 100-word CTO summary distinguishing verified figures from assumptions.`;
        }
    }));
});
