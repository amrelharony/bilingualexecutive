document.addEventListener('alpine:init', () => {
    Alpine.data('marginErosionComponent', () => ({
        products: [
            { name: 'Payments', revenue: 50, currentPenetration: 25, ceiling: 70, growthRate: 20, midpoint: 3 },
            { name: 'Lending', revenue: 120, currentPenetration: 15, ceiling: 55, growthRate: 15, midpoint: 4 },
            { name: 'Savings', revenue: 40, currentPenetration: 10, ceiling: 45, growthRate: 12, midpoint: 5 },
            { name: 'FX', revenue: 30, currentPenetration: 35, ceiling: 80, growthRate: 25, midpoint: 2 },
            { name: 'Wealth', revenue: 60, currentPenetration: 8, ceiling: 35, growthRate: 10, midpoint: 5 }
        ],
        projectionYears: 5,
        result: null,
        loading: false,
        chartInstance: null,
        history: [],

        init() {
            this.history = window.StorageHelpers.load('marginrisk');
        },

        get historyTrend() {
            const trend = window.StorageHelpers.getTrend(this.history, 'projectedErosionRate', 'marginrisk');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('marginrisk', 'radar');
            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 600);
        },

        // S-curve adoption model: penetration_t = ceiling / (1 + e^(-growth*(t-midpoint)))
        sCurve(ceiling, growth, midpoint, t) {
            return ceiling / (1 + Math.exp(-growth * (t - midpoint)));
        },

        runAnalysis() {
            const years = Math.max(1, Math.min(10, parseInt(this.projectionYears) || 5));

            const analyzed = this.products.map(p => {
                const revenue = Math.max(0, parseFloat(p.revenue) || 0);
                const currentPen = Math.max(0, Math.min(100, parseFloat(p.currentPenetration) || 0));
                const ceiling = Math.max(currentPen + 1, Math.min(100, parseFloat(p.ceiling) || 60));
                const growthRate = Math.max(0.1, Math.min(2.0, parseFloat(p.growthRate) / 10 || 0.15));
                const midpoint = Math.max(1, Math.min(10, parseFloat(p.midpoint) || 3));

                // Generate S-curve projections for each year
                const yearlyProjection = [];
                let criticalYear = null;
                for (let t = 0; t <= years; t++) {
                    const penetration = Math.min(ceiling, this.sCurve(ceiling, growthRate, midpoint, t));
                    const atRisk = revenue * (penetration / 100);
                    yearlyProjection.push({ year: t, penetration: Math.round(penetration * 10) / 10, atRisk: Math.round(atRisk * 10) / 10 });
                    if (!criticalYear && penetration >= 50) criticalYear = t;
                }

                const currentAtRisk = revenue * (currentPen / 100);
                const finalProjection = yearlyProjection[yearlyProjection.length - 1];

                // Vulnerability score: compound of ceiling height, growth speed, and revenue magnitude
                const vulnerabilityScore = Math.round((ceiling / 100) * (growthRate * 10) * Math.log10(revenue + 1) * 10) / 10;

                let severity, severityColor;
                if (finalProjection.penetration >= 50) { severity = 'CRITICAL'; severityColor = 'text-red-400'; }
                else if (finalProjection.penetration >= 30) { severity = 'HIGH'; severityColor = 'text-orange-400'; }
                else if (finalProjection.penetration >= 15) { severity = 'MEDIUM'; severityColor = 'text-yellow-400'; }
                else { severity = 'LOW'; severityColor = 'text-green-400'; }

                return {
                    name: p.name, revenue, currentPenetration: currentPen, ceiling, growthRate: Math.round(growthRate * 100) / 10,
                    midpoint, currentAtRisk: Math.round(currentAtRisk * 10) / 10,
                    projectedPenetration: finalProjection.penetration, projectedRisk: finalProjection.atRisk,
                    yearlyProjection, vulnerabilityScore, criticalYear,
                    severity, severityColor
                };
            });

            // Totals
            const totalRevenue = analyzed.reduce((s, p) => s + p.revenue, 0);
            const totalAtRisk = analyzed.reduce((s, p) => s + p.currentAtRisk, 0);
            const totalProjectedRisk = analyzed.reduce((s, p) => s + p.projectedRisk, 0);
            const erosionRate = totalRevenue > 0 ? Math.round((totalAtRisk / totalRevenue) * 100) : 0;
            const projectedErosionRate = totalRevenue > 0 ? Math.round((totalProjectedRisk / totalRevenue) * 100) : 0;

            // Risk-ranked by vulnerability score
            const riskRanked = [...analyzed].sort((a, b) => b.vulnerabilityScore - a.vulnerabilityScore);

            // Find earliest critical year across all products
            const earliestCritical = analyzed.filter(p => p.criticalYear).sort((a, b) => a.criticalYear - b.criticalYear)[0];

            let verdict, verdictColor;
            if (projectedErosionRate >= 50) { verdict = 'EXISTENTIAL THREAT'; verdictColor = 'text-red-500'; }
            else if (projectedErosionRate >= 30) { verdict = 'SEVERE EROSION'; verdictColor = 'text-red-400'; }
            else if (projectedErosionRate >= 15) { verdict = 'MODERATE EROSION'; verdictColor = 'text-yellow-400'; }
            else { verdict = 'MANAGEABLE'; verdictColor = 'text-green-400'; }

            this.result = {
                analyzed, riskRanked, totalRevenue,
                totalAtRisk: Math.round(totalAtRisk * 10) / 10,
                totalProjectedRisk: Math.round(totalProjectedRisk * 10) / 10,
                erosionRate, projectedErosionRate, years,
                earliestCritical, verdict, verdictColor
            };

            // Render line chart: 5-year S-curve projections per product
            const yearLabels = Array.from({ length: years + 1 }, (_, i) => `Year ${i}`);
            const datasets = analyzed.map(p => ({
                label: p.name,
                data: p.yearlyProjection.map(yp => yp.penetration)
            }));
            this.$nextTick(() => {
                this.chartInstance = window.ChartHelpers.renderLineChart(
                    'marginErosionChart', yearLabels, datasets, this.chartInstance,
                    { yMin: 0, yMax: 100, fill: false }
                );
            });

            // Persist
            window.StorageHelpers.save('marginrisk', this.result, 10);
            this.history = window.StorageHelpers.load('marginrisk');
        },

        generatePrompt() {
            if (!this.result) return 'Run the analysis first.';
            const r = this.result;
            const productLines = r.riskRanked.map(p =>
                `- ${p.name}: Revenue $${p.revenue}M | Today: ${p.currentPenetration}% ($${p.currentAtRisk}M at risk) | ${r.years}yr S-curve: ${p.projectedPenetration}% ($${p.projectedRisk}M) | Ceiling: ${p.ceiling}% | Vulnerability: ${p.vulnerabilityScore} | ${p.severity}${p.criticalYear ? ' | CRITICAL YEAR: ' + p.criticalYear : ''}`
            ).join('\n');
            const ec = r.earliestCritical;

            return `ACT AS: A revenue protection strategist for a bank CFO.

## MARGIN EROSION FORECAST (S-Curve Model)
- **Total Annual Revenue:** $${r.totalRevenue}M
- **Revenue at Risk Today:** $${r.totalAtRisk}M (${r.erosionRate}%)
- **${r.years}-Year S-Curve Projected Risk:** $${r.totalProjectedRisk}M (${r.projectedErosionRate}%)
- **Verdict:** ${r.verdict}
${ec ? `- **Earliest Critical Erosion:** ${ec.name} reaches 50% penetration at Year ${ec.criticalYear}` : ''}
${this.historyTrend.label !== 'insufficient' ? `- **Trend:** ${this.historyTrend.arrow} Erosion rate ${this.historyTrend.label} vs last assessment` : ''}

## PRODUCT LINE RISK RANKING (by vulnerability score)
${productLines}

## S-CURVE MODEL EXPLANATION
Each product uses a logistic S-curve: penetration(t) = ceiling / (1 + e^(-growth*(t-midpoint))). This models the reality that fintech adoption accelerates through a midpoint then decelerates near market saturation.

## MISSION
1. **${r.riskRanked[0].name}** has the highest vulnerability score (${r.riskRanked[0].vulnerabilityScore}). Propose a defensive pricing or bundling strategy specific to this product.
${ec ? `2. **${ec.name}** hits critical 50% erosion at Year ${ec.criticalYear}. What must happen BEFORE that year to prevent revenue collapse?` : '2. No product reaches critical erosion within the projection window, but which is closest and what preventive measures should be taken?'}
3. Identify which product line should be "surrendered" to fintechs vs. defended aggressively, given the S-curve ceilings.
4. Propose 3 new revenue streams leveraging regulatory moat advantages that fintechs cannot replicate.

TONE: CFO-level, data-driven, commercially focused.`;
        }
    }));
});
