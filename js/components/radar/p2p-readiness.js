// Ch.6 — Project-to-Product readiness
document.addEventListener('alpine:init', () => {
    Alpine.data('p2pReadinessComponent', () => ({
        result: null,
        loading: false,
        chartInstance: null,
        questions: [
            { id: 'fm1', dim: 'Funding Model', label: 'Product budgets are allocated per value stream, not per project', value: 3, weight: 0.6 },
            { id: 'fm2', dim: 'Funding Model', label: 'Funding cycles are quarterly or continuous, not annual big-bang', value: 3, weight: 0.4 },
            { id: 'ts1', dim: 'Team Stability', label: 'Teams stay together across initiatives (no project-to-project reshuffling)', value: 3, weight: 0.55 },
            { id: 'ts2', dim: 'Team Stability', label: 'Team members are dedicated (not split across 3+ projects)', value: 3, weight: 0.45 },
            { id: 'om1', dim: 'Outcome Metrics', label: 'Success is measured by customer/business outcomes, not output or velocity', value: 3, weight: 0.5 },
            { id: 'om2', dim: 'Outcome Metrics', label: 'Teams have access to live usage and outcome data', value: 3, weight: 0.5 },
            { id: 'po1', dim: 'PO Empowerment', label: 'Product Owners can say NO to stakeholder requests without escalation', value: 3, weight: 0.55 },
            { id: 'po2', dim: 'PO Empowerment', label: 'Product Owners own the roadmap, not a steering committee', value: 3, weight: 0.45 },
            { id: 'vs1', dim: 'Value Streams', label: 'Work is organized around end-to-end value streams, not functional silos', value: 3, weight: 0.5 },
            { id: 'vs2', dim: 'Value Streams', label: 'Cross-functional dependencies are minimized (team can deliver independently)', value: 3, weight: 0.5 }
        ],
        dimensions: ['Funding Model', 'Team Stability', 'Outcome Metrics', 'PO Empowerment', 'Value Streams'],
        benchmarkData: {
            product_led:   [4.5, 4.8, 4.2, 4.5, 4.0],
            project_heavy: [2.0, 1.5, 2.5, 1.8, 1.5]
        },
        effortPerPoint: [8, 6, 5, 7, 9],

        calculate() {
            Alpine.store('gamification').trackToolUse('p2pready', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const dimScores = {};
            this.dimensions.forEach(dim => {
                const qs = this.questions.filter(q => q.dim === dim);
                const weightSum = qs.reduce((s, q) => s + q.weight, 0);
                dimScores[dim] = Math.round((qs.reduce((s, q) => {
                    const v = Math.max(1, Math.min(5, parseInt(q.value) || 3));
                    return s + v * q.weight;
                }, 0) / weightSum) * 10) / 10;
            });

            const vals = this.dimensions.map(d => dimScores[d]);
            const recipSum = vals.reduce((s, v) => s + (v > 0 ? 1 / v : 0), 0);
            const harmonicMean = vals.length / recipSum;
            const readiness = Math.min(100, Math.max(0, Math.round(harmonicMean * 20)));

            const benchmark = this.benchmarkData.product_led;
            const gapPerDim = this.dimensions.map((d, i) => ({
                dimension: d,
                actual: dimScores[d],
                benchmark: benchmark[i],
                gap: Math.round((benchmark[i] - dimScores[d]) * 10) / 10
            }));
            const migrationEffort = gapPerDim.reduce((s, g, i) => s + Math.max(0, g.gap) * this.effortPerPoint[i], 0);
            const migrationWeeks = Math.round(migrationEffort);

            let tier, tierColor;
            if (readiness >= 80) { tier = 'Product-Led'; tierColor = 'text-green-400'; }
            else if (readiness >= 60) { tier = 'Transitioning'; tierColor = 'text-blue-400'; }
            else if (readiness >= 40) { tier = 'Project-Heavy'; tierColor = 'text-yellow-400'; }
            else { tier = 'Project-Locked'; tierColor = 'text-red-400'; }

            const sorted = [...this.dimensions].sort((a, b) => dimScores[a] - dimScores[b]);
            const biggestGaps = [...gapPerDim].sort((a, b) => b.gap - a.gap).slice(0, 3);

            const radarLabels = this.dimensions;
            const radarValues = vals;
            const radarBenchmarks = benchmark;

            this.result = {
                readiness, tier, tierColor, dimScores,
                radarLabels, radarValues, radarBenchmarks,
                gapPerDim, biggestGaps, migrationWeeks,
                weakest: sorted[0], strongest: sorted[sorted.length - 1],
                harmonicMean: Math.round(harmonicMean * 100) / 100
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'p2pRadarChart', radarLabels, radarValues, radarBenchmarks, this.chartInstance,
                        { title: 'P2P Readiness vs Product-Led Benchmark', benchmarkLabel: 'Product-led benchmark' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('p2pready', {
                    readiness, tier, dimScores, timestamp: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const dimDetail = r.radarLabels.map((l, i) =>
                `- ${l}: ${r.radarValues[i]}/5 (Benchmark: ${r.radarBenchmarks[i]}, Gap: ${r.gapPerDim[i].gap})`
            ).join('\n');
            const gapSummary = r.biggestGaps.map(g =>
                `- ${g.dimension}: gap of ${g.gap} points from product-led benchmark`
            ).join('\n');

            return `ACT AS: An Agile Transformation Consultant specializing in Project-to-Product transitions (Mik Kersten Flow Framework).

## THE DATA (P2P READINESS DIAGNOSTIC)
Readiness Score: ${r.readiness}/100 (Harmonic Mean: ${r.harmonicMean}/5)
Current Tier: ${r.tier}
Estimated Migration Effort: ${r.migrationWeeks} team-weeks to reach Product-Led
Weakest: ${r.weakest} (${r.dimScores[r.weakest]}/5) | Strongest: ${r.strongest} (${r.dimScores[r.strongest]}/5)

### Dimensions vs Product-Led Benchmark:
${dimDetail}

### Biggest Gaps (highest migration effort):
${gapSummary}

## YOUR MISSION
1. **Harmonic Mean Diagnosis:** The harmonic mean of ${r.harmonicMean} penalizes the weakest dimension disproportionately. Explain why ${r.weakest} is the true bottleneck and what systemic dysfunction it signals.
2. **Migration Roadmap:** With ${r.migrationWeeks} team-weeks estimated, propose a phased plan: Phase 1 (quick wins, 0-30 days), Phase 2 (structural changes, 30-90 days), Phase 3 (cultural shift, 90-180 days).
3. **Funding Model Redesign:** Score is ${r.dimScores['Funding Model']}/5. Propose specific thin-slice funding and persistent team budget models.
4. **Resistance Playbook:** Anticipate top 3 political objections to this P2P shift and script executive-level responses.
5. **Leading Indicators:** Define 5 metrics to track weekly that prove the transition is working (not lagging indicators).

TONE: Strategic, evidence-based, tailored to banking/financial services contexts.`;
        }
    }));
});
