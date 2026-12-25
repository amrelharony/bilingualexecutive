document.addEventListener('alpine:init', () => {
    Alpine.data('strategyCompassComponent', () => ({
        result: null,
        loading: false,
        chartInstance: null,
        allocations: { growth: 30, cost: 25, innovation: 25, compliance: 20 },
        quadrants: ['growth', 'cost', 'innovation', 'compliance'],
        quadrantLabels: { growth: 'Growth', cost: 'Cost Optimization', innovation: 'Innovation', compliance: 'Compliance' },
        quadrantIcons: { growth: 'fa-chart-line', cost: 'fa-scissors', innovation: 'fa-lightbulb', compliance: 'fa-shield-halved' },

        get totalAllocation() {
            return Object.values(this.allocations).reduce((s, v) => s + (parseInt(v) || 0), 0);
        },
        get isValidTotal() {
            return this.totalAllocation === 100;
        },

        calculate() {
            if (!this.isValidTotal) return;
            Alpine.store('gamification').trackToolUse('stratcompass', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const alloc = {};
            this.quadrants.forEach(q => {
                alloc[q] = Math.max(0, Math.min(100, parseInt(this.allocations[q]) || 0));
            });
            const vals = this.quadrants.map(q => alloc[q]);

            // Balance score = 100 - std_dev(allocations) * 2.5
            const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
            const stdDev = Math.sqrt(vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / vals.length);
            const balanceScore = Math.max(0, Math.round(100 - stdDev * 2.5));

            // Strategic posture classification per spec. Two quadrants can pass 40%, so the largest one decides.
            const dominant = this.quadrants.reduce((a, b) => alloc[a] >= alloc[b] ? a : b);
            let posture, postureColor, postureDesc;
            if (dominant === 'growth' && alloc.growth > 40) {
                posture = 'Growth Aggressor'; postureColor = 'text-blue-400';
                postureDesc = 'Betting big on expansion. Watch for compliance debt and operational strain.';
            } else if (dominant === 'cost' && alloc.cost > 40) {
                posture = 'Efficiency Machine'; postureColor = 'text-yellow-400';
                postureDesc = 'Cost-focused. Risk of cutting muscle, not just fat. Innovation starves.';
            } else if (dominant === 'innovation' && alloc.innovation > 40) {
                posture = 'Innovation Lab'; postureColor = 'text-purple-400';
                postureDesc = 'High R&D bet. Ensure experiments convert to revenue before runway depletes.';
            } else if (dominant === 'compliance' && alloc.compliance > 40) {
                posture = 'Fortress'; postureColor = 'text-orange-400';
                postureDesc = 'Defensive posture. May survive regulation but lose market share to agile competitors.';
            } else if (balanceScore > 80) {
                posture = 'Balanced Explorer'; postureColor = 'text-green-400';
                postureDesc = 'Diversified strategy. Strong across all dimensions. Sustainable but may lack bold bets.';
            } else {
                posture = 'Tilted Strategy'; postureColor = 'text-cyan-400';
                postureDesc = `Leaning toward ${this.quadrantLabels[dominant]} without full commitment. Clarify strategic intent.`;
            }

            // Tension pairs analysis
            const tensionPairs = [];
            const growthCostDelta = Math.abs(alloc.growth - alloc.cost);
            if (growthCostDelta > 20) {
                tensionPairs.push({
                    pair: 'Growth vs Cost', delta: growthCostDelta,
                    analysis: alloc.growth > alloc.cost
                        ? 'Growth-heavy: scaling without efficiency creates unsustainable burn rate.'
                        : 'Cost-heavy: over-optimizing current state while competitors capture new markets.'
                });
            }
            const innovCompDelta = Math.abs(alloc.innovation - alloc.compliance);
            if (innovCompDelta > 20) {
                tensionPairs.push({
                    pair: 'Innovation vs Compliance', delta: innovCompDelta,
                    analysis: alloc.innovation > alloc.compliance
                        ? 'Innovation-heavy: moving fast and breaking things in a regulated industry is dangerous.'
                        : 'Compliance-heavy: regulatory paralysis kills experimentation and attracts talent-repelling bureaucracy.'
                });
            }

            // Hidden risks per extreme allocation
            const hiddenRisks = [];
            if (alloc.growth > 50) hiddenRisks.push('Hyper-growth without governance creates technical debt that compounds exponentially.');
            if (alloc.cost > 50) hiddenRisks.push('Deep cost-cutting triggers talent attrition of your best people who have options.');
            if (alloc.innovation > 50) hiddenRisks.push('Innovation theater: many experiments, few scaled. Risk of science fair syndrome.');
            if (alloc.compliance > 50) hiddenRisks.push('Compliance fortress becomes a golden cage: safe but unable to compete or attract talent.');
            this.quadrants.forEach(q => {
                if (alloc[q] < 10) hiddenRisks.push(`${this.quadrantLabels[q]} at ${alloc[q]}%: critical blind spot forming. Will manifest as crisis within 12 months.`);
            });

            const compassData = this.quadrants.map(q => ({
                id: q, label: this.quadrantLabels[q], icon: this.quadrantIcons[q], value: alloc[q]
            }));

            // Radar chart
            const radarLabels = this.quadrants.map(q => this.quadrantLabels[q]);
            const radarValues = vals;
            const scale = Math.max(...vals) > 50 ? 100 : 50; // percent

            this.result = {
                allocations: alloc, compassData, balanceScore, stdDev: Math.round(stdDev * 10) / 10,
                posture, postureColor, postureDesc,
                tensionPairs, hiddenRisks, radarLabels, radarValues,
                dominant: this.quadrantLabels[dominant],
                smallest: this.quadrantLabels[this.quadrants.reduce((a, b) => alloc[a] <= alloc[b] ? a : b)]
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'strategyRadarChart', radarLabels, radarValues, [25, 25, 25, 25], this.chartInstance,
                        { max: scale, stepSize: scale / 5, label: 'Your allocation (%)', benchmarkLabel: 'Balanced 25% each' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('stratcompass', {
                    posture, balanceScore, allocations: alloc, timestamp: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const allocDetail = r.compassData.map(d => `- ${d.label}: ${d.value}%`).join('\n');
            const tensionDetail = r.tensionPairs.length > 0
                ? r.tensionPairs.map(t => `- ${t.pair} (delta ${t.delta}%): ${t.analysis}`).join('\n')
                : 'No major tensions detected.';
            const riskDetail = r.hiddenRisks.length > 0
                ? r.hiddenRisks.map(h => `- ${h}`).join('\n')
                : 'No extreme allocation risks.';

            return `ACT AS: A Chief Strategy Officer advisor for banking and financial services portfolio strategy.

## THE DATA (STRATEGY COMPASS)
Balance Score: ${r.balanceScore}/100 (StdDev: ${r.stdDev})
Strategic Posture: ${r.posture} -- ${r.postureDesc}
Dominant: ${r.dominant} | Most Neglected: ${r.smallest}

### Budget Allocation:
${allocDetail}

### Strategic Tensions:
${tensionDetail}

### Hidden Risks:
${riskDetail}

## YOUR MISSION
1. **Posture Critique:** Is "${r.posture}" appropriate for a bank in the current competitive landscape (neobanks, embedded finance, regulatory pressure)? Challenge or validate with evidence.
2. **Tension Resolution:** For each tension pair, propose a rebalancing that resolves the strategic contradiction without diluting focus.
3. **Hidden Risk Mitigation:** For each hidden risk, propose one specific action the board should take this quarter.
4. **Alternative Allocation:** Propose a "survive and thrive" allocation with percentage justification for each shift.
5. **Board Narrative:** Write a 3-sentence executive summary framing this allocation as a deliberate strategic choice.

TONE: Strategic, board-level, grounded in financial services competitive dynamics.`;
        }
    }));
});
