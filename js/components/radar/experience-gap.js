document.addEventListener('alpine:init', () => {
    Alpine.data('experienceGapComponent', () => ({
        touchpoints: [
            { name: 'Onboarding', score: 5, benchmark: 9, impactWeight: 1.5 },
            { name: 'Payments', score: 6, benchmark: 9, impactWeight: 2.0 },
            { name: 'Lending', score: 4, benchmark: 8, impactWeight: 1.8 },
            { name: 'Support', score: 5, benchmark: 7, impactWeight: 1.2 },
            { name: 'Notifications', score: 3, benchmark: 8, impactWeight: 1.0 },
            { name: 'Personalization', score: 4, benchmark: 9, impactWeight: 1.6 },
            { name: 'Mobile', score: 6, benchmark: 9, impactWeight: 1.9 },
            { name: 'Speed', score: 5, benchmark: 8, impactWeight: 1.4 }
        ],
        result: null,
        loading: false,
        chartInstance: null,
        history: [],

        init() {
            this.history = window.StorageHelpers.load('expgap');
        },

        get historyTrend() {
            const trend = window.StorageHelpers.getTrend(this.history, 'cxDebt');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('expgap', 'radar');
            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 600);
        },

        getGapColor(weightedGap) {
            if (weightedGap <= 2) return 'text-green-400';
            if (weightedGap <= 5) return 'text-yellow-400';
            if (weightedGap <= 8) return 'text-orange-400';
            return 'text-red-400';
        },

        getGapLabel(weightedGap) {
            if (weightedGap <= 2) return 'On Par';
            if (weightedGap <= 5) return 'Lagging';
            if (weightedGap <= 8) return 'Critical Gap';
            return 'Severe Gap';
        },

        runAnalysis() {
            const analyzed = this.touchpoints.map(tp => {
                const score = Math.max(1, Math.min(10, parseInt(tp.score) || 5));
                const benchmark = Math.max(1, Math.min(10, parseInt(tp.benchmark) || 8));
                const weight = Math.max(0.5, Math.min(3.0, parseFloat(tp.impactWeight) || 1.0));
                const rawGap = Math.max(0, benchmark - score);
                // Weighted gap: raw gap amplified by customer impact weight
                const weightedGap = Math.round(rawGap * weight * 100) / 100;
                const gapPct = benchmark > 0 ? Math.round((rawGap / benchmark) * 100) : 0;

                return {
                    name: tp.name, score, benchmark, impactWeight: weight,
                    rawGap, weightedGap, gapPct,
                    color: this.getGapColor(weightedGap),
                    label: this.getGapLabel(weightedGap),
                    barWidth: Math.round((score / 10) * 100)
                };
            });

            // Weighted CX Debt score: sum of weighted gaps / sum of weights, normalized
            const totalWeightedGap = analyzed.reduce((s, t) => s + t.weightedGap, 0);
            const totalWeight = analyzed.reduce((s, t) => s + t.impactWeight, 0);
            const avgWeightedGap = totalWeight > 0 ? totalWeightedGap / totalWeight : 0;
            const maxPossibleGap = 9; // max benchmark 10 - min score 1
            const cxDebt = Math.min(100, Math.round((avgWeightedGap / maxPossibleGap) * 100));

            // Experience Gap Index: average weighted gap
            const experienceGapIndex = Math.round(avgWeightedGap * 10) / 10;

            // Worst 3 touchpoints by weighted gap
            const worstFirst = [...analyzed].sort((a, b) => b.weightedGap - a.weightedGap);
            const worst3 = worstFirst.slice(0, 3);
            const criticalCount = analyzed.filter(t => t.weightedGap >= 6).length;

            // Overall verdict
            let verdict, verdictColor;
            if (experienceGapIndex <= 1.5) { verdict = 'FINTECH COMPETITIVE'; verdictColor = 'text-green-400'; }
            else if (experienceGapIndex <= 3.5) { verdict = 'CATCHING UP'; verdictColor = 'text-yellow-400'; }
            else if (experienceGapIndex <= 6) { verdict = 'FALLING BEHIND'; verdictColor = 'text-orange-400'; }
            else { verdict = 'EXPERIENCE DESERT'; verdictColor = 'text-red-400'; }

            const avgScore = (analyzed.reduce((s, t) => s + t.score, 0) / analyzed.length).toFixed(1);
            const avgBenchmark = (analyzed.reduce((s, t) => s + t.benchmark, 0) / analyzed.length).toFixed(1);

            // Revenue impact estimate: each point of weighted gap ~ 2% churn risk
            const churnRiskPct = Math.min(50, Math.round(avgWeightedGap * 2.5));

            this.result = {
                analyzed, experienceGapIndex, cxDebt, totalWeightedGap: Math.round(totalWeightedGap * 10) / 10,
                criticalCount, worstFirst, worst3, verdict, verdictColor,
                avgScore, avgBenchmark, churnRiskPct
            };

            // Render radar chart with fintech benchmark overlay
            const labels = analyzed.map(t => t.name);
            const values = analyzed.map(t => t.score);
            const benchmarks = analyzed.map(t => t.benchmark);
            this.$nextTick(() => {
                this.chartInstance = window.ChartHelpers.renderRadarChart(
                    'experienceGapRadar', labels, values, benchmarks, this.chartInstance,
                    { max: 10, label: 'Your Score', benchmarkLabel: 'Fintech Benchmark' }
                );
            });

            // Persist
            window.StorageHelpers.save('expgap', this.result, 10);
            this.history = window.StorageHelpers.load('expgap');
        },

        generatePrompt() {
            if (!this.result) return 'Run the analysis first.';
            const r = this.result;
            const touchpointLines = r.analyzed.map(t =>
                `- ${t.name}: Score ${t.score}/10 vs Benchmark ${t.benchmark}/10 | Raw Gap: ${t.rawGap} | Weight: ${t.impactWeight}x | Weighted Gap: ${t.weightedGap} (${t.label})`
            ).join('\n');
            const w3 = r.worst3.map(t => `**${t.name}** (weighted gap ${t.weightedGap}, weight ${t.impactWeight}x)`).join(', ');

            return `ACT AS: A CX transformation consultant for a retail bank.

## EXPERIENCE GAP ANALYSIS
- **Experience Gap Index:** ${r.experienceGapIndex} (weighted, 0 = parity, 9+ = worst)
- **CX Debt Score:** ${r.cxDebt}/100
- **Bank Average Score:** ${r.avgScore}/10 vs Fintech Average: ${r.avgBenchmark}/10
- **Total Weighted Gap:** ${r.totalWeightedGap} points
- **Estimated Churn Risk:** ${r.churnRiskPct}% of digitally active customers
- **Verdict:** ${r.verdict}
- **Critical Gaps (weighted 6+):** ${r.criticalCount} touchpoints
${this.historyTrend.label !== 'insufficient' ? `- **Trend:** ${this.historyTrend.arrow} CX Debt ${this.historyTrend.label} vs last assessment` : ''}

## TOUCHPOINT SCORES (impact-weighted)
${touchpointLines}

## WORST 3 TOUCHPOINTS
${w3}

These three touchpoints carry the highest customer impact weights and the largest gaps. ${r.worst3[0].name} alone has a weighted gap of ${r.worst3[0].weightedGap} with a ${r.worst3[0].impactWeight}x customer impact multiplier, meaning failures here disproportionately drive churn.

## MISSION
1. For each of the 3 worst touchpoints (${r.worst3.map(t => t.name).join(', ')}), describe exactly what a fintech competitor does differently and propose a "Quick Win" achievable in 30 days.
2. Estimate the NPS impact if ${r.worst3[0].name} (worst touchpoint, weighted gap ${r.worst3[0].weightedGap}) improves by 3 points.
3. The churn risk of ${r.churnRiskPct}% suggests potential annual revenue loss. Quantify this for a bank with 2M digital customers.
4. Design a 6-month CX Transformation Sprint Plan prioritized by the impact weights provided.

TONE: Customer-obsessed, specific, action-oriented.`;
        }
    }));
});
