document.addEventListener('alpine:init', () => {
    Alpine.data('dataSloComponent', () => ({
        datasets: [
            {
                id: 1, name: 'Customer Transactions',
                targetFreshness: 5, targetCompleteness: 99.5, targetAccuracy: 99.9, targetAvailability: 99.95,
                actualFreshness: 8, actualCompleteness: 98.2, actualAccuracy: 99.7, actualAvailability: 99.90
            },
            {
                id: 2, name: 'Product Catalog',
                targetFreshness: 60, targetCompleteness: 99.0, targetAccuracy: 99.5, targetAvailability: 99.9,
                actualFreshness: 45, actualCompleteness: 99.3, actualAccuracy: 99.6, actualAvailability: 99.92
            },
            {
                id: 3, name: 'User Events Stream',
                targetFreshness: 1, targetCompleteness: 98.0, targetAccuracy: 99.0, targetAvailability: 99.99,
                actualFreshness: 3, actualCompleteness: 96.5, actualAccuracy: 99.1, actualAvailability: 99.85
            }
        ],
        daysElapsed: 15,
        errorBudgetWindow: 30,
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        addDataset() {
            if (this.datasets.length >= 5) return;
            this.datasets.push({
                id: Date.now(), name: 'New Dataset',
                targetFreshness: 10, targetCompleteness: 99.0, targetAccuracy: 99.5, targetAvailability: 99.9,
                actualFreshness: 10, actualCompleteness: 99.0, actualAccuracy: 99.5, actualAvailability: 99.9
            });
        },

        removeDataset(id) {
            if (this.datasets.length <= 1) return;
            this.datasets = this.datasets.filter(d => d.id !== id);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('dataslo', 'forge');
            Alpine.store('gamification').trackCalculation('Data SLO Compliance');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const budgetWindow = this.errorBudgetWindow;
            const elapsed = this.daysElapsed;
            if (!Number.isInteger(budgetWindow) || budgetWindow < 1 || budgetWindow > 365 ||
                !Number.isInteger(elapsed) || elapsed < 0 || elapsed > budgetWindow) {
                this.result = null;
                return;
            }

            const datasetResults = this.datasets.map(d => {
                const sloCalc = (target, actual, isLowerBetter) => {
                    const t = parseFloat(target) || 0;
                    const a = parseFloat(actual) || 0;
                    let compliant, errorBudget, consumed, budgetRemainingPct, burnRate, timeToBreachDays;

                    if (isLowerBetter) {
                        compliant = a <= t;
                        errorBudget = t;
                        // An age does not use itself up. A missed target has spent the whole budget.
                        consumed = compliant ? 0 : Math.max(t, a - t);
                        budgetRemainingPct = errorBudget > 0 ? Math.max(0, ((errorBudget - consumed) / errorBudget) * 100) : (compliant ? 100 : 0);
                    } else {
                        compliant = a >= t;
                        errorBudget = 100 - t;
                        consumed = 100 - a; // every failure counts, not only those past the target
                        budgetRemainingPct = errorBudget > 0 ? Math.max(0, ((errorBudget - consumed) / errorBudget) * 100) : (compliant ? 100 : 0);
                    }

                    // Burn rate: consumed budget per day elapsed
                    const dailyBurn = elapsed > 0 ? consumed / elapsed : null;
                    burnRate = dailyBurn == null ? null : Math.round(dailyBurn * 10000) / 10000;
                    const budgetRemaining = errorBudget - consumed;
                    const exhausted = consumed > 0 && budgetRemaining <= 0;
                    timeToBreachDays = exhausted ? 0 : dailyBurn > 0 ? Math.round((budgetRemaining / dailyBurn) * 10) / 10 : null;
                    const projection = exhausted ? 'Budget exhausted' : elapsed === 0 ? 'No burn rate yet' :
                        timeToBreachDays == null ? 'No current burn' : 'Budget exhausted in ' + timeToBreachDays + ' days';

                    return {
                        target: t, actual: a, compliant,
                        errorBudget: Math.round(errorBudget * 1000) / 1000,
                        consumed: Math.round(consumed * 1000) / 1000,
                        budgetRemainingPct: Math.round(budgetRemainingPct * 10) / 10,
                        burnRate, timeToBreachDays, projection
                    };
                };

                const freshness = sloCalc(d.targetFreshness, d.actualFreshness, true);
                freshness.unit = 'min';
                const completeness = sloCalc(d.targetCompleteness, d.actualCompleteness, false);
                completeness.unit = '%';
                const accuracy = sloCalc(d.targetAccuracy, d.actualAccuracy, false);
                accuracy.unit = '%';
                const availability = sloCalc(d.targetAvailability, d.actualAvailability, false);
                availability.unit = '%';

                const slos = { freshness, completeness, accuracy, availability };
                const slosMet = Object.values(slos).filter(s => s.compliant).length;
                const overallCompliant = slosMet === 4;
                const minBudget = Math.min(...Object.values(slos).map(s => s.budgetRemainingPct));
                const estimates = Object.values(slos).map(s => s.timeToBreachDays).filter(Number.isFinite);
                const minTimeToBreak = estimates.length ? Math.min(...estimates) : null;

                // Breach risk assessment
                let breachRisk, riskColor;
                if (!overallCompliant) {
                    breachRisk = 'BREACHED'; riskColor = 'text-red-500';
                } else if (minBudget < 20 || (minTimeToBreak != null && minTimeToBreak < budgetWindow - elapsed)) {
                    breachRisk = 'HIGH'; riskColor = 'text-orange-400';
                } else if (minBudget < 50) {
                    breachRisk = 'MEDIUM'; riskColor = 'text-yellow-400';
                } else {
                    breachRisk = 'LOW'; riskColor = 'text-green-400';
                }

                return {
                    name: d.name, slos, slosMet, totalSlos: 4,
                    overallCompliant, minBudget, minTimeToBreak,
                    breachRisk, riskColor
                };
            });

            const totalSlosMet = datasetResults.reduce((a, d) => a + d.slosMet, 0);
            const totalSlos = datasetResults.length * 4;
            const overallHealth = Math.round((totalSlosMet / totalSlos) * 100);

            const breachedDatasets = datasetResults.filter(d => !d.overallCompliant);
            const atRiskDatasets = datasetResults.filter(d => d.overallCompliant && d.breachRisk === 'HIGH');

            let healthLabel, healthColor;
            if (overallHealth === 100) { healthLabel = 'ALL SLOs MET'; healthColor = 'text-green-400'; }
            else if (overallHealth >= 75) { healthLabel = 'PARTIAL COMPLIANCE'; healthColor = 'text-yellow-400'; }
            else { healthLabel = 'CRITICAL BREACHES'; healthColor = 'text-red-500'; }

            this.result = {
                datasetResults, totalSlosMet, totalSlos, overallHealth,
                breachedDatasets, atRiskDatasets, healthLabel, healthColor,
                errorBudgetWindow: budgetWindow, daysElapsed: elapsed
            };

            this.$nextTick(() => this.renderChart());
            if (window.StorageHelpers) {
                window.StorageHelpers.save('data-slo', {
                    input: this.datasets, output: this.result, timestamp: Date.now()
                });
            }
        },

        renderChart() {
            if (!window.ChartHelpers || !this.result) return;
            const sloTypes = ['freshness', 'completeness', 'accuracy', 'availability'];
            const dsLabels = this.result.datasetResults.map(d => d.name);
            const datasets = [];

            const colors = [
                { bg: 'rgba(59,130,246,0.7)', border: '#3b82f6' },
                { bg: 'rgba(16,185,129,0.7)', border: '#10b981' },
                { bg: 'rgba(245,158,11,0.7)', border: '#f59e0b' },
                { bg: 'rgba(168,85,247,0.7)', border: '#a855f7' }
            ];

            sloTypes.forEach((slo, i) => {
                datasets.push({
                    label: `${slo.charAt(0).toUpperCase() + slo.slice(1)} (Target)`,
                    data: this.result.datasetResults.map(d => slo === 'freshness' ? d.slos[slo].target : d.slos[slo].target),
                    backgroundColor: colors[i].bg.replace('0.7', '0.3'),
                    borderColor: colors[i].border, borderWidth: 2, borderDash: [5, 5]
                });
                datasets.push({
                    label: `${slo.charAt(0).toUpperCase() + slo.slice(1)} (Actual)`,
                    data: this.result.datasetResults.map(d => d.slos[slo].actual),
                    backgroundColor: colors[i].bg, borderColor: colors[i].border, borderWidth: 1
                });
            });

            const barDatasets = datasets.map(ds => ({
                label: ds.label,
                data: ds.data,
                color: ds.borderColor
            }));

            this.chartInstance = window.ChartHelpers.renderBarChart(
                'dataslo-chart',
                dsLabels,
                barDatasets,
                Alpine.raw(this.chartInstance),
                {}
            );
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const dsData = r.datasetResults.map(d => {
                const sloLines = Object.entries(d.slos).map(([key, s]) =>
                    `  ${key}: target=${s.target}${s.unit} actual=${s.actual}${s.unit} ${s.compliant ? 'PASS' : 'FAIL'} | budget_remaining=${s.budgetRemainingPct}% | burn_rate=${s.burnRate == null ? "unavailable" : s.burnRate + (key === "freshness" ? " min/day" : " %/day")} | ${s.projection}`
                ).join('\n');
                return `${d.name} [${d.breachRisk}] (${d.slosMet}/4 SLOs met):\n${sloLines}`;
            }).join('\n\n');

            return `Data SLO Compliance Report:

${dsData}

Summary:
- Overall Health: ${r.overallHealth}% (${r.totalSlosMet}/${r.totalSlos} SLOs met)
- Status: ${r.healthLabel}
- Error Budget Window: ${r.errorBudgetWindow} days (${r.daysElapsed} elapsed)
- Breached Datasets: ${r.breachedDatasets.length > 0 ? r.breachedDatasets.map(d => d.name).join(', ') : 'None'}
- At-Risk Datasets: ${r.atRiskDatasets.length > 0 ? r.atRiskDatasets.map(d => d.name).join(', ') : 'None'}

Burn Rate Projections:
${r.datasetResults.map(d => {
    if (r.daysElapsed === 0) return '- ' + d.name + ': No burn rate yet.';
    const critical = Object.entries(d.slos).filter(([, s]) => s.timeToBreachDays != null && s.timeToBreachDays <= r.errorBudgetWindow - r.daysElapsed);
    return critical.length > 0 ? `- ${d.name}: ${critical.map(([k, s]) => `${k} — ${s.projection} at ${s.burnRate}/day`).join('; ')}` : `- ${d.name}: No projected breaches within window`;
}).join('\n')}

Based on this SLO analysis, provide:
1. Remediation priority order for breached SLOs with specific technical fixes
2. Burn rate projection: which at-risk datasets will breach before day ${r.errorBudgetWindow}?
3. Recommended SLO adjustments (are targets too aggressive or too lenient?)
4. Data observability stack recommendations to catch SLO degradation earlier
5. Incident response playbook template for data SLO breaches`;
        }
    }));
});
