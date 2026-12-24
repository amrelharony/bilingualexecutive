document.addEventListener('alpine:init', () => {
    Alpine.data('velocityValueComponent', () => ({
        sprints: [
            { id: 1, sprintNum: 'Sprint 1', velocity: 34, revenueImpact: 50000, custSatDelta: 2.1, costSaved: 8000 },
            { id: 2, sprintNum: 'Sprint 2', velocity: 38, revenueImpact: 45000, custSatDelta: 1.5, costSaved: 6000 },
            { id: 3, sprintNum: 'Sprint 3', velocity: 42, revenueImpact: 62000, custSatDelta: 3.0, costSaved: 12000 },
            { id: 4, sprintNum: 'Sprint 4', velocity: 40, revenueImpact: 55000, custSatDelta: 2.8, costSaved: 9500 },
            { id: 5, sprintNum: 'Sprint 5', velocity: 45, revenueImpact: 70000, custSatDelta: 3.5, costSaved: 15000 },
            { id: 6, sprintNum: 'Sprint 6', velocity: 48, revenueImpact: 68000, custSatDelta: 3.2, costSaved: 14000 }
        ],
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        addSprint() {
            if (this.sprints.length >= 6) return;
            this.sprints.push({
                id: Date.now(),
                sprintNum: `Sprint ${this.sprints.length + 1}`,
                velocity: 0, revenueImpact: 0, custSatDelta: 0, costSaved: 0
            });
        },

        removeSprint(id) {
            if (this.sprints.length <= 2) return;
            this.sprints = this.sprints.filter(s => s.id !== id);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('velvalue', 'forge');
            Alpine.store('gamification').trackCalculation('Velocity-Value Correlation');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const n = this.sprints.length;
            if (n < 2) return;

            const velocities = this.sprints.map(s => parseFloat(s.velocity) || 0);
            const revenues = this.sprints.map(s => parseFloat(s.revenueImpact) || 0);
            const custSats = this.sprints.map(s => parseFloat(s.custSatDelta) || 0);
            const costSavings = this.sprints.map(s => parseFloat(s.costSaved) || 0);

            const normalize = (arr) => {
                const min = Math.min(...arr);
                const max = Math.max(...arr);
                if (max === min) return arr.map(() => 0.5);
                return arr.map(v => (v - min) / (max - min));
            };

            const normRevenue = normalize(revenues);
            const normCustSat = normalize(custSats);
            const normCostSaved = normalize(costSavings);

            // Composite value: revenue 40%, custSat 30%, costSaved 30%
            const compositeScores = normRevenue.map((r, i) =>
                r * 0.4 + normCustSat[i] * 0.3 + normCostSaved[i] * 0.3
            );

            // Pearson correlation
            const meanV = velocities.reduce((a, b) => a + b, 0) / n;
            const meanC = compositeScores.reduce((a, b) => a + b, 0) / n;
            let numerator = 0, denomV = 0, denomC = 0;
            for (let i = 0; i < n; i++) {
                const dv = velocities[i] - meanV;
                const dc = compositeScores[i] - meanC;
                numerator += dv * dc;
                denomV += dv * dv;
                denomC += dc * dc;
            }
            const denominator = Math.sqrt(denomV * denomC);
            const correlation = denominator === 0 ? 0 : numerator / denominator;
            const r = Math.round(correlation * 1000) / 1000;
            const rSquared = Math.round(r * r * 1000) / 1000;
            const absR = Math.abs(r);

            // Classification
            let classification, classColor, classDescription;
            if (r > 0.6) {
                classification = 'Value-Driven';
                classColor = 'text-green-400';
                classDescription = 'Strong alignment between velocity and business value. Your team delivers speed AND outcomes.';
            } else if (r >= 0.2) {
                classification = 'Mixed';
                classColor = 'text-yellow-400';
                classDescription = 'Partial relationship between velocity and value. Some sprints deliver value, others deliver volume.';
            } else {
                classification = 'Velocity Theater';
                classColor = 'text-red-500';
                classDescription = r <= -0.2
                    ? 'Sprints with more points brought less business value. Extra speed is not turning into outcomes.'
                    : 'Velocity is decoupled from business value. Points are inflated or work is not outcome-oriented.';
            }

            // Trend analysis: first 3 vs last 3
            const firstHalf = Math.min(3, Math.floor(n / 2));
            const lastHalf = Math.min(3, n - firstHalf);
            const first3Vel = velocities.slice(0, firstHalf).reduce((a, b) => a + b, 0) / firstHalf;
            const last3Vel = velocities.slice(n - lastHalf).reduce((a, b) => a + b, 0) / lastHalf;
            const first3Val = compositeScores.slice(0, firstHalf).reduce((a, b) => a + b, 0) / firstHalf;
            const last3Val = compositeScores.slice(n - lastHalf).reduce((a, b) => a + b, 0) / lastHalf;

            // The weakest sprint has a value of exactly 0, so any rise from 0 counts as +100%.
            const change = (first, last) => first > 0 ? Math.round(((last - first) / first) * 100) : last > 0 ? 100 : 0;
            const velChange = change(first3Vel, last3Vel);
            const valChange = change(first3Val, last3Val);

            const velTrend = velChange > 5 ? 'Increasing' : velChange < -5 ? 'Decreasing' : 'Stable';
            const valTrend = valChange > 5 ? 'Increasing' : valChange < -5 ? 'Decreasing' : 'Stable';

            let trendInsight;
            if (velTrend === 'Increasing' && valTrend === 'Increasing') {
                trendInsight = `Both velocity (+${velChange}%) and value (+${valChange}%) trending up. Sustainable growth trajectory.`;
            } else if (velTrend === 'Increasing' && valTrend !== 'Increasing') {
                trendInsight = `Velocity rising (+${velChange}%) but value ${valTrend.toLowerCase()} (${valChange}%). Risk of velocity inflation.`;
            } else if (velTrend !== 'Increasing' && valTrend === 'Increasing') {
                trendInsight = `Value improving (+${valChange}%) while velocity ${velTrend.toLowerCase()} (${velChange}%). Team becoming more effective per point.`;
            } else {
                trendInsight = `Both metrics flat or declining (vel: ${velChange}%, val: ${valChange}%). Investigate capacity and product-market alignment.`;
            }

            // Per-sprint value efficiency (value per velocity point)
            const sprintDetails = this.sprints.map((s, i) => ({
                name: s.sprintNum,
                velocity: velocities[i],
                compositeValue: Math.round(compositeScores[i] * 1000) / 1000,
                revenue: revenues[i],
                custSat: custSats[i],
                costSaved: costSavings[i],
                valuePerPoint: velocities[i] > 0 ? Math.round((compositeScores[i] / velocities[i]) * 10000) / 10000 : 0
            }));

            // Best and worst sprints by value-per-point
            const sortedByEfficiency = [...sprintDetails].sort((a, b) => b.valuePerPoint - a.valuePerPoint);
            const bestSprint = sortedByEfficiency[0];
            const worstSprint = sortedByEfficiency[sortedByEfficiency.length - 1];

            this.result = {
                correlation: r,
                rSquared,
                absCorrelation: absR,
                classification, classColor, classDescription,
                velTrend, valTrend, velChange, valChange,
                trendInsight,
                sprintDetails,
                bestSprint, worstSprint,
                avgVelocity: Math.round(meanV * 10) / 10,
                avgComposite: Math.round(meanC * 1000) / 1000,
                totalRevenue: revenues.reduce((a, b) => a + b, 0),
                totalCostSaved: costSavings.reduce((a, b) => a + b, 0),
                first3Vel: Math.round(first3Vel * 10) / 10,
                last3Vel: Math.round(last3Vel * 10) / 10,
                first3Val: Math.round(first3Val * 1000) / 1000,
                last3Val: Math.round(last3Val * 1000) / 1000
            };

            this.$nextTick(() => this.renderChart());
            if (window.StorageHelpers) {
                window.StorageHelpers.save('velocity-value', {
                    input: this.sprints, output: this.result, timestamp: Date.now()
                });
            }
        },

        renderChart() {
            if (!window.ChartHelpers || !this.result) return;
            const labels = this.result.sprintDetails.map(s => s.name);
            const velData = this.result.sprintDetails.map(s => s.velocity);
            const valData = this.result.sprintDetails.map(s => s.compositeValue);

            this.chartInstance = window.ChartHelpers.renderLineChart(
                'velvalue-chart',
                labels,
                [
                    { label: 'Velocity (pts)', data: velData, color: '#3b82f6' },
                    { label: 'Value Composite', data: valData, color: '#10b981', dashed: false, yAxisID: 'y1' }
                ],
                Alpine.raw(this.chartInstance),
                { fill: true, y1: { title: { text: 'Value Composite' } } }
            );
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const sprintData = r.sprintDetails.map(s =>
                `${s.name}: Velocity=${s.velocity}pts, Composite=${s.compositeValue}, Revenue=$${s.revenue.toLocaleString()}, CustSat=${s.custSat}, CostSaved=$${s.costSaved.toLocaleString()}, ValuePerPoint=${s.valuePerPoint}`
            ).join('\n');

            return `Velocity-Value Correlation Analysis:

Sprint Data:
${sprintData}

Statistical Results:
- Pearson Correlation (r): ${r.correlation}
- R-Squared: ${r.rSquared} (${Math.round(r.rSquared * 100)}% of value variance explained by velocity)
- Classification: ${r.classification}
- ${r.classDescription}

Trend Analysis (First 3 vs Last 3 Sprints):
- Velocity: ${r.first3Vel} -> ${r.last3Vel} (${r.velChange > 0 ? '+' : ''}${r.velChange}%, ${r.velTrend})
- Value Composite: ${r.first3Val} -> ${r.last3Val} (${r.valChange > 0 ? '+' : ''}${r.valChange}%, ${r.valTrend})
- Insight: ${r.trendInsight}

Efficiency Extremes:
- Best Sprint: ${r.bestSprint.name} (${r.bestSprint.valuePerPoint} value/point)
- Worst Sprint: ${r.worstSprint.name} (${r.worstSprint.valuePerPoint} value/point)

Aggregates:
- Average Velocity: ${r.avgVelocity} pts/sprint
- Total Revenue Impact: $${r.totalRevenue.toLocaleString()}
- Total Cost Saved: $${r.totalCostSaved.toLocaleString()}

Based on this data with r=${r.correlation} and R-squared=${r.rSquared}, provide:
1. Root cause analysis of why velocity and value are ${r.classification === 'Value-Driven' ? 'aligned' : 'misaligned'}, referencing specific sprints (e.g., ${r.worstSprint.name} had lowest value-per-point)
2. Three actions to improve the velocity-to-value ratio, prioritized by the ${r.rSquared < 0.36 ? 'weak' : 'strong'} R-squared
3. Sprint planning changes ensuring every velocity point maps to measurable business outcomes
4. Warning signs of velocity theater and how ${r.bestSprint.name} vs ${r.worstSprint.name} illustrate the difference
5. Recommended composite weight adjustments if revenue vs customer satisfaction priorities shift`;
        }
    }));
});
