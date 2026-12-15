document.addEventListener('alpine:init', () => {
    Alpine.data('cloudBillShockComponent', () => ({
        // Phase 2.5 — Cloud Bill Shock Diagnostic (Ch.5)
        // Detects FinOps hygiene leaks: idle resources, missing tags, no auto-shutdown,
        // surprise OPEX growth. Outputs bill-shock probability, top leaks, savings prediction.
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

            // Probability of bill-shock event in next 90 days
            // Low hygiene + high MoM growth → high probability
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
                verdict = 'IMMINENT BILL SHOCK';
                color = 'text-red-400';
                desc = 'Hygiene is poor and spend is climbing. A surprise overrun in the next 90 days is highly likely. Stop new workloads until tagging + auto-shutdown are in place.';
            } else if (shockProb >= 50) {
                verdict = 'EXPOSED';
                color = 'text-orange-400';
                desc = 'Several FinOps levers are underused. The next product launch or migration will likely cause a bill spike.';
            } else if (shockProb >= 25) {
                verdict = 'WATCH-LIST';
                color = 'text-yellow-400';
                desc = 'Hygiene is okay, but anomaly detection and reserved-instance coverage are weak. Improve before scaling.';
            } else {
                verdict = 'HEALTHY FINOPS';
                color = 'text-green-400';
                desc = 'Tight hygiene, predictable spend. Maintain via continuous reviews.';
            }

            this.result = {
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
            const detail = this.questions.map(q => `- ${q.text} → ${q.scale[parseInt(this.answers[q.id]) || 0]}`).join('\n');
            const leaks = r.topLeaks.map(l => `- ${l.lever}: ~$${l.savings.toLocaleString()}/mo recoverable`).join('\n');
            return `ACT AS: A FinOps platform lead writing a 90-day remediation plan.

## DATA (CLOUD BILL SHOCK)
Current monthly spend: $${r.currentMonthly.toLocaleString()}
Compound monthly change over 3 months: ${r.mom == null ? 'New spend, no previous base' : r.mom + '% / month'}
FinOps hygiene score: ${r.hygieneScore}/100
Bill-shock probability (90d): ${r.shockProb}%
Verdict: ${r.verdict} — ${r.desc}

### Survey
${detail}

### Top recoverable leaks
${leaks || "No recoverable leaks identified."}
Estimated savings: $${r.totalSavings.toLocaleString()}/mo (~$${r.annualSavings.toLocaleString()}/yr)

## YOUR MISSION
1. ${r.topLeaks.length ? 'Prioritize only the listed savings opportunities over the next 90 days.' : 'Check for overlooked costs before recommending cuts.'}
2. ${r.topLeaks.length ? 'For the top lever, identify the owner, engineering dependencies and when to stop if savings fall short.' : 'Name the owner of the next cost review and the measurements to check.'}
3. Define the FinOps KPI tree the CFO should see weekly (3 leading + 2 lagging metrics).
4. Predict the political objections from Engineering / Product and pre-write the 1-line response to each.
5. Draft the 100-word memo to the CTO arguing why FinOps needs a dedicated squad, not a hat worn by infra leads.

TONE: Operational, blunt, ROI-first. End with: "If we don't, the next bill is on you."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('FinOps memo prompt copied.', 'success');
            });
        }
    }));
});
