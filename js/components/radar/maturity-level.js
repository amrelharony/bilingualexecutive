document.addEventListener('alpine:init', () => {
    Alpine.data('maturityLevelComponent', () => ({
        result: null,
        loading: false,
        chartInstance: null,
        capabilities: [
            { id: 'data', label: 'Data', desc: 'Data availability, quality, and decision-making integration', value: 3 },
            { id: 'delivery', label: 'Delivery', desc: 'Speed, predictability, and continuous delivery practices', value: 3 },
            { id: 'governance', label: 'Governance', desc: 'Decision rights, oversight, and adaptive governance models', value: 3 },
            { id: 'culture', label: 'Culture', desc: 'Psychological safety, learning orientation, and collaboration norms', value: 3 },
            { id: 'technology', label: 'Technology', desc: 'Platform maturity, automation, and architectural fitness', value: 3 },
            { id: 'leadership', label: 'Leadership', desc: 'Vision clarity, empowerment, and servant leadership behaviors', value: 3 }
        ],
        stageNames: { 1: 'Siloed', 2: 'Connected', 3: 'Flow', 4: 'Outcome', 5: 'Adaptive' },
        stageColors: { 1: 'text-red-400', 2: 'text-orange-400', 3: 'text-yellow-400', 4: 'text-blue-400', 5: 'text-green-400' },
        stageDescs: {
            1: 'Isolated teams, no cross-functional flow, heroics-driven.',
            2: 'Awareness exists but handoffs dominate. Metrics are output-focused.',
            3: 'Value streams forming. Some end-to-end ownership. WIP managed.',
            4: 'Teams own outcomes. Data-informed decisions. Continuous improvement.',
            5: 'Self-organizing. Rapid pivots. Culture of experimentation and learning.'
        },
        benchmark: { adaptive_org: [4.5, 4.8, 4.2, 4.5, 4.0, 4.3] },

        calculate() {
            Alpine.store('gamification').trackToolUse('maturity', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const scores = this.capabilities.map(c => ({
                id: c.id, label: c.label, desc: c.desc,
                value: Math.max(1, Math.min(5, parseInt(c.value) || 3))
            }));
            const values = scores.map(s => s.value);
            const avg = values.reduce((a, b) => a + b, 0) / values.length;
            const variance = values.reduce((s, v) => s + Math.pow(v - avg, 2), 0) / values.length;
            const stdDev = Math.sqrt(variance);

            // Balance score: 100 - (stdDev * 20), floored at 0
            const balanceScore = Math.max(0, Math.round(100 - stdDev * 20));

            // Weakest link effect: overall capped at (weakest + 1)
            const weakestVal = Math.min(...values);
            const cappedAvg = Math.min(avg, weakestVal + 1);
            const effectiveLevel = Math.round(cappedAvg);
            const maturityStage = this.stageNames[Math.max(1, Math.min(5, effectiveLevel))];

            // Benchmark comparison and investment priority
            const bmk = this.benchmark.adaptive_org;
            const investmentPriority = scores.map((s, i) => {
                const nextLevel = Math.min(5, s.value + 1);
                const gapFromNext = nextLevel - s.value;
                const gapFromBenchmark = Math.round((bmk[i] - s.value) * 10) / 10;
                return {
                    capability: s.label, current: s.value, benchmark: bmk[i],
                    gapFromBenchmark, nextLevel,
                    nextStageName: this.stageNames[nextLevel],
                    priority: gapFromBenchmark > 0 ? 'INVEST' : 'MAINTAIN'
                };
            }).sort((a, b) => b.gapFromBenchmark - a.gapFromBenchmark);

            // Next-level roadmap per capability
            const roadmap = scores.filter(s => s.value < 5).map(s => ({
                capability: s.label, current: s.value,
                currentStage: this.stageNames[s.value],
                target: s.value + 1,
                targetStage: this.stageNames[Math.min(5, s.value + 1)]
            }));

            const radarLabels = scores.map(s => s.label);
            const radarValues = values;
            const radarBenchmarks = bmk;

            this.result = {
                scores, values, avgMaturity: Math.round(avg * 10) / 10,
                effectiveLevel, maturityStage, stageColor: this.stageColors[effectiveLevel] || 'text-gray-400',
                stageDesc: this.stageDescs[effectiveLevel] || '',
                balanceScore, stdDev: Math.round(stdDev * 100) / 100,
                weakestLink: scores.reduce((a, b) => a.value <= b.value ? a : b),
                strongestLink: scores.reduce((a, b) => a.value >= b.value ? a : b),
                investmentPriority, roadmap,
                radarLabels, radarValues, radarBenchmarks
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'maturityRadarChart', radarLabels, radarValues, radarBenchmarks, this.chartInstance,
                        { title: 'Maturity vs Adaptive Org Benchmark', benchmarkLabel: 'Adaptive organization' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('maturity', {
                    effectiveLevel, maturityStage, balanceScore, timestamp: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const capDetail = r.scores.map((s, i) =>
                `- ${s.label}: Level ${s.value} (${this.stageNames[s.value]}) | Benchmark: ${r.radarBenchmarks[i]} | Gap: ${Math.round((r.radarBenchmarks[i] - s.value) * 10) / 10}`
            ).join('\n');
            const topInvest = r.investmentPriority.filter(p => p.priority === 'INVEST').slice(0, 3).map(p =>
                `- ${p.capability}: gap of ${p.gapFromBenchmark} from benchmark, advance to ${p.nextStageName}`
            ).join('\n');
            const roadmapDetail = r.roadmap.slice(0, 4).map(rm =>
                `- ${rm.capability}: ${rm.currentStage} -> ${rm.targetStage}`
            ).join('\n');

            return `ACT AS: A Digital Transformation Maturity Assessor (CMMI, SAFe, Spotify model expertise).

## THE DATA (MATURITY DIAGNOSTIC)
Effective Level: ${r.effectiveLevel} (${r.maturityStage}) -- capped by weakest-link effect
Raw Average: ${r.avgMaturity}/5 | Balance Score: ${r.balanceScore}/100 (StdDev: ${r.stdDev})
Weakest Link: ${r.weakestLink.label} at Level ${r.weakestLink.value} (${this.stageNames[r.weakestLink.value]})
Strongest: ${r.strongestLink.label} at Level ${r.strongestLink.value}

### Capability Scores vs Adaptive Org Benchmark:
${capDetail}

### Investment Priority (biggest gaps):
${topInvest}

### Progression Roadmap:
${roadmapDetail}

## YOUR MISSION
1. **Weakest-Link Analysis:** Effective level is capped at ${r.effectiveLevel} because ${r.weakestLink.label} scores only ${r.weakestLink.value}. Using Theory of Constraints, explain the systemic impact and why raising this one capability unlocks the entire organization.
2. **Balance Diagnosis:** Balance score is ${r.balanceScore}/100. If below 60, explain why lopsided maturity creates organizational friction and propose rebalancing investments.
3. **Stage Progression Plan:** For each capability below Level 4, provide one specific practice, tool, or structural change to advance within 90 days.
4. **Interdependency Map:** Identify which capabilities block each other (e.g., weak Governance preventing Data maturity).
5. **Executive Narrative:** Write a 3-sentence "State of Maturity" briefing translating scores into business risk and opportunity.

TONE: Strategic, framework-literate, oriented toward enterprise transformation in regulated industries.`;
        }
    }));
});
