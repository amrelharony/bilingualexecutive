document.addEventListener('alpine:init', () => {
    Alpine.data('fintechImmuneComponent', () => ({
        competitors: [
            { name: 'Stripe / Adyen', threatLevel: 7, capability: 3, revenueAtRisk: 15 },
            { name: 'Revolut / Neobank', threatLevel: 8, capability: 4, revenueAtRisk: 25 },
            { name: 'Buy Now Pay Later', threatLevel: 6, capability: 2, revenueAtRisk: 12 },
            { name: 'Embedded Finance', threatLevel: 5, capability: 5, revenueAtRisk: 20 },
            { name: 'DeFi / Crypto Rails', threatLevel: 4, capability: 2, revenueAtRisk: 8 }
        ],
        result: null,
        loading: false,
        chartInstance: null,
        history: [],

        benchmarks: {
            tier1Bank: [5, 4, 6, 3, 7],
            fintechAvg: [8, 7, 3, 9, 4]
        },

        init() {
            this.history = window.StorageHelpers.load('fintechimmune');
        },

        get historyTrend() {
            const trend = window.StorageHelpers.getTrend(this.history, 'immunityScore');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        addCompetitor() {
            if (this.competitors.length >= 8) return;
            this.competitors.push({ name: 'New Threat', threatLevel: 5, capability: 5, revenueAtRisk: 10 });
        },

        removeCompetitor(index) {
            if (this.competitors.length <= 1) return;
            this.competitors.splice(index, 1);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('fintechimmune', 'radar');
            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 600);
        },

        getQuadrant(threat, capability) {
            const highThreat = threat >= 6;
            const highCapability = capability >= 6;
            if (highThreat && !highCapability) return { label: 'BUY / PARTNER', color: 'text-red-400', strategy: 'Acquire capability fast through partnerships or M&A' };
            if (highThreat && highCapability) return { label: 'BUILD', color: 'text-green-400', strategy: 'Invest aggressively in internal capability' };
            if (!highThreat && highCapability) return { label: 'MONITOR', color: 'text-blue-400', strategy: 'Maintain capability, watch for threat escalation' };
            return { label: 'IGNORE', color: 'text-gray-400', strategy: 'Deprioritize - low threat and low capability overlap' };
        },

        runAnalysis() {
            const mapped = this.competitors.map(c => {
                const threat = Math.max(1, Math.min(10, parseInt(c.threatLevel) || 5));
                const cap = Math.max(1, Math.min(10, parseInt(c.capability) || 5));
                const revRisk = Math.max(0, Math.min(100, parseFloat(c.revenueAtRisk) || 10));
                const quadrant = this.getQuadrant(threat, cap);

                // Multi-factor severity: threat intensity weighted by financial exposure
                const severity = threat * (revRisk / 100);
                // Urgency incorporates capability gap: bigger gap + higher severity = more urgent
                const urgency = severity * (10 - cap);
                // Revenue weight for weighted immunity calculation
                const revenueWeight = revRisk / 100;

                return { ...c, threatLevel: threat, capability: cap, revenueAtRisk: revRisk, quadrant, severity: Math.round(severity * 100) / 100, urgency: Math.round(urgency * 100) / 100, revenueWeight };
            });

            // Weighted immunity: sum(capability * revenue_weight) / sum(revenue_weight)
            const totalRevWeight = mapped.reduce((s, c) => s + c.revenueWeight, 0);
            const weightedImmunity = totalRevWeight > 0
                ? mapped.reduce((s, c) => s + (c.capability * c.revenueWeight), 0) / totalRevWeight
                : mapped.reduce((s, c) => s + c.capability, 0) / mapped.length;

            // Quadrant distribution
            const quadrants = { 'BUY / PARTNER': [], 'BUILD': [], 'MONITOR': [], 'IGNORE': [] };
            mapped.forEach(c => quadrants[c.quadrant.label].push(c.name));

            // Strategic bias
            const avgThreat = mapped.reduce((s, c) => s + c.threatLevel, 0) / mapped.length;
            const avgCap = mapped.reduce((s, c) => s + c.capability, 0) / mapped.length;
            let bias, biasColor;
            if (avgThreat >= 6 && avgCap < 5) { bias = 'DEFENSIVE - High threat exposure, low internal readiness'; biasColor = 'text-red-400'; }
            else if (avgThreat >= 6 && avgCap >= 5) { bias = 'COMPETITIVE - Threats are real but you have muscle'; biasColor = 'text-yellow-400'; }
            else if (avgThreat < 6 && avgCap >= 5) { bias = 'FORTIFIED - Low threat, strong capabilities'; biasColor = 'text-green-400'; }
            else { bias = 'COMPLACENT - Low threat today, but no capability buffer'; biasColor = 'text-orange-400'; }

            // Immunity Score: weighted by financial exposure
            const immunityScore = Math.round(((weightedImmunity / 10) * 60) + (((10 - avgThreat) / 10) * 40));

            // Priority ranking by urgency (severity x capability gap)
            const priorityRanked = [...mapped].sort((a, b) => b.urgency - a.urgency);

            // Existential threat detection: highest severity competitor
            const existentialThreat = [...mapped].sort((a, b) => b.severity - a.severity)[0];

            // Total revenue at risk across all competitors
            const totalRevenueAtRisk = mapped.reduce((s, c) => s + c.revenueAtRisk, 0);

            this.result = {
                mapped,
                quadrants,
                avgThreat: avgThreat.toFixed(1),
                avgCap: avgCap.toFixed(1),
                weightedImmunity: weightedImmunity.toFixed(1),
                bias,
                biasColor,
                immunityScore,
                priorityRanked,
                existentialThreat,
                totalRevenueAtRisk,
                verdict: immunityScore >= 70 ? 'IMMUNE' : immunityScore >= 40 ? 'EXPOSED' : 'VULNERABLE',
                verdictColor: immunityScore >= 70 ? 'text-green-400' : immunityScore >= 40 ? 'text-yellow-400' : 'text-red-400'
            };

            // Render radar chart: capability spider with benchmarks
            const labels = mapped.map(c => c.name);
            const values = mapped.map(c => c.capability);
            const benchValues = this.benchmarks.fintechAvg.slice(0, mapped.length);
            this.$nextTick(() => {
                this.chartInstance = window.ChartHelpers.renderRadarChart(
                    'fintechImmuneRadar', labels, values, benchValues, this.chartInstance,
                    { max: 10, label: 'Your Capability', benchmarkLabel: 'Fintech Avg' }
                );
            });

            // Persist to localStorage
            window.StorageHelpers.save('fintechimmune', this.result, 10);
            this.history = window.StorageHelpers.load('fintechimmune');
        },

        generatePrompt() {
            if (!this.result) return 'Run the analysis first.';
            const r = this.result;
            const competitorLines = r.mapped.map(c =>
                `- ${c.name}: Threat=${c.threatLevel}/10, Capability=${c.capability}/10, Revenue@Risk=${c.revenueAtRisk}%, Severity=${c.severity}, Urgency=${c.urgency} => ${c.quadrant.label}`
            ).join('\n');
            const et = r.existentialThreat;

            return `ACT AS: A fintech strategy consultant advising a bank CEO.

## FINTECH IMMUNITY ASSESSMENT
- **Immunity Score:** ${r.immunityScore}/100 (${r.verdict})
- **Weighted Immunity (by revenue exposure):** ${r.weightedImmunity}/10
- **Avg Threat Level:** ${r.avgThreat}/10
- **Avg Internal Capability:** ${r.avgCap}/10
- **Total Revenue at Risk:** ${r.totalRevenueAtRisk}%
- **Strategic Bias:** ${r.bias}
${this.historyTrend.label !== 'insufficient' ? `- **Trend:** ${this.historyTrend.arrow} ${this.historyTrend.label} vs last assessment` : ''}

## COMPETITOR MATRIX (ranked by urgency)
${competitorLines}

## EXISTENTIAL THREAT ANALYSIS
**${et.name}** has the highest severity score (${et.severity}) combining threat level ${et.threatLevel}/10 with ${et.revenueAtRisk}% revenue at risk. Your internal capability against this threat is only ${et.capability}/10.

## QUADRANT DISTRIBUTION
- BUY/PARTNER: ${r.quadrants['BUY / PARTNER'].join(', ') || 'None'}
- BUILD: ${r.quadrants['BUILD'].join(', ') || 'None'}
- MONITOR: ${r.quadrants['MONITOR'].join(', ') || 'None'}
- IGNORE: ${r.quadrants['IGNORE'].join(', ') || 'None'}

## MISSION
1. Explain specifically WHY **${et.name}** is the existential threat: what market dynamics, customer behaviors, and technology trends make this competitor category uniquely dangerous to ${et.revenueAtRisk}% of revenue.
2. For each BUY/PARTNER threat, recommend a specific partnership or acquisition target with estimated deal size.
3. For each BUILD area, outline a 90-day sprint to close the capability gap with specific team composition and budget.
4. Given the weighted immunity of ${r.weightedImmunity}/10, propose a "Fintech Immunity Roadmap" with quarterly milestones to reach 8.0+.
5. Rank the ${r.mapped.length} threats by urgency and propose resource allocation percentages.

TONE: Strategic, urgent, backed by competitive intelligence and financial data.`;
        }
    }));
});
