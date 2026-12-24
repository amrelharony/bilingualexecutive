// Ch.10 — Super-App displacement risk (WeChat / Grab / Paytm)
document.addEventListener('alpine:init', () => {
    Alpine.data('superAppRiskComponent', () => ({
        dimensions: [
            { name: 'API Openness', score: 3, weight: 20, description: 'How open are your APIs to third-party integration?' },
            { name: 'Ecosystem Partners', score: 2, weight: 20, description: 'How many non-financial partners are embedded in your app?' },
            { name: 'Data Portability', score: 4, weight: 15, description: 'How easily can customers export their data to competitors?' },
            { name: 'Brand Loyalty', score: 3, weight: 15, description: 'Would customers stay if a super-app offered equivalent services?' },
            { name: 'Switching Costs', score: 3, weight: 15, description: 'How costly/painful is it for a customer to leave your platform?' },
            { name: 'Regulatory Moat', score: 4, weight: 15, description: 'Do regulations protect you from platform displacement?' }
        ],
        result: null,
        loading: false,
        chartInstance: null,
        history: [],

        // Benchmark profiles for global super-apps
        superAppBenchmarks: {
            WeChat: [5, 5, 2, 5, 5, 1],
            Grab: [4, 4, 3, 4, 4, 2],
            Paytm: [3, 4, 3, 3, 3, 2]
        },

        init() {
            this.history = window.StorageHelpers.load('superapp');
        },

        get historyTrend() {
            const trend = window.StorageHelpers.getTrend(this.history, 'displacementScore', 'superapp');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('superapp', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const totalWeight = this.dimensions.reduce((s, d) => s + (parseInt(d.weight) || 0), 0);

            // Find specific dimension scores for computed metrics
            const getScore = (name) => {
                const dim = this.dimensions.find(d => d.name === name);
                return dim ? Math.max(1, Math.min(5, parseInt(dim.score) || 3)) : 3;
            };

            const apiOpenness = getScore('API Openness');
            const ecosystemPartners = getScore('Ecosystem Partners');
            const dataPortability = getScore('Data Portability');
            const switchingCosts = getScore('Switching Costs');
            const regulatoryMoat = getScore('Regulatory Moat');

            // Computed interdependent metrics
            const networkEffectScore = Math.round((apiOpenness * ecosystemPartners) / 5 * 100) / 100;
            const platformLockIn = Math.round((1 - dataPortability / 5) * (switchingCosts / 5) * 100 * 10) / 10;
            // Note: low platformLockIn = customers can leave easily = high displacement risk
            const displacementRisk = Math.round((100 - platformLockIn) * (1 - regulatoryMoat / 5) * 10) / 10;

            const analyzed = this.dimensions.map(d => {
                const score = Math.max(1, Math.min(5, parseInt(d.score) || 3));
                const weight = Math.max(1, parseInt(d.weight) || 15);
                const normalizedWeight = totalWeight > 0 ? weight / totalWeight : 1 / this.dimensions.length;
                const riskContribution = (5 - score) / 4 * 100 * normalizedWeight;
                let riskLevel, riskColor;
                if (score <= 2) { riskLevel = 'Vulnerable'; riskColor = 'text-red-400'; }
                else if (score <= 3) { riskLevel = 'Exposed'; riskColor = 'text-yellow-400'; }
                else { riskLevel = 'Protected'; riskColor = 'text-green-400'; }
                return { ...d, score, weight, normalizedWeight, riskContribution, riskLevel, riskColor };
            });

            const displacementScore = Math.round(analyzed.reduce((s, d) => s + d.riskContribution, 0));

            // Compare against super-app benchmarks
            const bankScores = analyzed.map(d => d.score);
            const benchmarkComparison = Object.entries(this.superAppBenchmarks).map(([name, scores]) => {
                const avgDelta = scores.reduce((s, v, i) => s + (v - (bankScores[i] || 3)), 0) / scores.length;
                const threatLevel = avgDelta > 1 ? 'HIGH' : avgDelta > 0 ? 'MODERATE' : 'LOW';
                return { name, scores, avgDelta: Math.round(avgDelta * 10) / 10, threatLevel };
            });
            const biggestThreat = [...benchmarkComparison].sort((a, b) => b.avgDelta - a.avgDelta)[0];

            let tier, tierColor, tierDescription;
            if (displacementScore <= 30) { tier = 'SAFE'; tierColor = 'text-green-400'; tierDescription = 'Strong platform defensibility. Super-apps would struggle to displace you.'; }
            else if (displacementScore <= 60) { tier = 'EXPOSED'; tierColor = 'text-yellow-400'; tierDescription = 'Moderate vulnerability. A well-funded super-app could capture customers within 2-3 years.'; }
            else { tier = 'CRITICAL'; tierColor = 'text-red-400'; tierDescription = 'High displacement risk. Your bank could become a back-end utility within 18 months.'; }

            const weakest = [...analyzed].sort((a, b) => a.score - b.score);

            this.result = {
                analyzed, displacementScore, tier, tierColor, tierDescription,
                weakest, networkEffectScore, platformLockIn, displacementRisk,
                benchmarkComparison, biggestThreat,
                strongCount: analyzed.filter(d => d.score >= 4).length,
                weakCount: analyzed.filter(d => d.score <= 2).length,
                avgScore: (analyzed.reduce((s, d) => s + d.score, 0) / analyzed.length).toFixed(1)
            };

            // Render radar chart with WeChat benchmark
            const labels = analyzed.map(d => d.name);
            const values = analyzed.map(d => d.score);
            const weChatBench = this.superAppBenchmarks.WeChat;
            this.$nextTick(() => {
                this.chartInstance = window.ChartHelpers.renderRadarChart(
                    'superAppRadar', labels, values, weChatBench, this.chartInstance,
                    { max: 5, label: 'Your Bank', benchmarkLabel: 'WeChat (benchmark)' }
                );
            });

            window.StorageHelpers.save('superapp', this.result, 10);
            this.history = window.StorageHelpers.load('superapp');
        },

        generatePrompt() {
            if (!this.result) return 'Run the analysis first.';
            const r = this.result;
            const dimLines = r.analyzed.map(d =>
                `- ${d.name}: ${d.score}/5 (${d.riskLevel}) [Weight: ${d.weight}%]`
            ).join('\n');
            const benchLines = r.benchmarkComparison.map(b =>
                `- vs ${b.name}: Avg Delta ${b.avgDelta > 0 ? '+' : ''}${b.avgDelta} (${b.threatLevel} threat)`
            ).join('\n');
            const weakDims = r.weakest.filter(d => d.score <= 2).map(d => d.name).join(', ');

            return `ACT AS: A platform strategy advisor specializing in super-app economics.

## SUPER-APP DISPLACEMENT RISK
- **Platform Displacement Score:** ${r.displacementScore}/100
- **Risk Tier:** ${r.tier}
- **Assessment:** ${r.tierDescription}
- **Network Effect Score:** ${r.networkEffectScore}/5 (API Openness x Ecosystem Partners / 5)
- **Platform Lock-In:** ${r.platformLockIn}% (low = customers leave easily)
- **Displacement Risk Index:** ${r.displacementRisk} ((100 - lock-in) x regulatory gap)
${this.historyTrend.label !== 'insufficient' ? `- **Trend:** ${this.historyTrend.arrow} Displacement risk ${this.historyTrend.label}` : ''}

## DIMENSION SCORES
${dimLines}

## SUPER-APP BENCHMARK COMPARISON
${benchLines}
**Biggest Threat:** ${r.biggestThreat.name} (outscores you by avg ${r.biggestThreat.avgDelta} points across all dimensions)

## CRITICAL VULNERABILITIES
${weakDims || 'None identified'}

## COMPUTED METRICS EXPLANATION
- Network Effect = (API Openness x Ecosystem Partners) / 5 = ${r.networkEffectScore}
- Platform Lock-In = (1 - DataPortability/5) x (SwitchingCosts/5) x 100 = ${r.platformLockIn}%
- Displacement Risk = (100 - Lock-In) x (1 - RegulatoryMoat/5) = ${r.displacementRisk}

## MISSION
1. ${r.biggestThreat.name} outscores you by ${r.biggestThreat.avgDelta} points on average. Analyze specifically which dimensions ${r.biggestThreat.name} dominates and what your bank must do to close each gap.
2. Your network effect score is ${r.networkEffectScore}/5. ${r.networkEffectScore < 3.5 ? 'Propose 3 non-financial services to embed that would increase this to 3.5+.' : 'It already meets the 3.5 target. Propose 3 non-financial services to embed that would defend it.'}
3. Platform lock-in is ${r.platformLockIn}%. Design 3 value-added features that increase switching costs WITHOUT harming customer experience.
4. Should this bank pursue a "become the super-app" strategy or a "best-in-class niche" strategy? Argue both sides with financial projections.

TONE: Platform economics expert, strategic, forward-looking.`;
        }
    }));
});
