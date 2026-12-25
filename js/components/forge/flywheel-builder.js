document.addEventListener('alpine:init', () => {
    Alpine.data('flywheelBuilderComponent', () => ({
        inputs: { nodeName: '' },
        nodes: [],
        links: [],
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        addNode() {
            if (!this.inputs.nodeName) return _toast('Enter a node name.', 'warning');
            if (this.nodes.length >= 6) return _toast('Maximum 6 nodes.', 'warning');
            if (this.nodes.find(n => n.name.toLowerCase() === this.inputs.nodeName.toLowerCase())) {
                return _toast('Node already exists.', 'warning');
            }
            this.nodes.push({ id: Date.now(), name: this.inputs.nodeName });
            this.inputs.nodeName = '';
            this.rebuildLinks();
            _toast('Node added!', 'success');
        },

        removeNode(id) {
            this.nodes = this.nodes.filter(n => n.id !== id);
            this.rebuildLinks();
        },

        rebuildLinks() {
            if (this.nodes.length < 2) { this.links = []; return; }
            const newLinks = [];
            for (let i = 0; i < this.nodes.length; i++) {
                const from = this.nodes[i];
                const to = this.nodes[(i + 1) % this.nodes.length];
                const existing = this.links.find(l => l.fromId === from.id && l.toId === to.id);
                newLinks.push({
                    fromId: from.id, fromName: from.name,
                    toId: to.id, toName: to.name,
                    strength: existing ? existing.strength : 3
                });
            }
            this.links = newLinks;
        },

        updateLinkStrength(idx, val) { this.links[idx].strength = parseInt(val, 10); },

        calculate() {
            Alpine.store('gamification').trackToolUse('flywheel', 'forge');
            Alpine.store('gamification').trackCalculation('Flywheel Builder');
            if (this.nodes.length < 4) return _toast('Need at least 4 nodes for a flywheel.', 'warning');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            if (this.links.length < 4) { this.result = null; return; }
            const n = this.links.length;
            const strengths = this.links.map(l => l.strength);
            const product = strengths.reduce((acc, s) => acc * s, 1);
            const momentum = Math.round(Math.pow(product, 1 / n) * 20);

            // Weakest link with recommendation
            let weakestIdx = 0;
            strengths.forEach((s, i) => { if (s < strengths[weakestIdx]) weakestIdx = i; });
            const weakestLink = this.links[weakestIdx];
            const weakRecommendations = [
                `Audit the handoff from "${weakestLink.fromName}" to "${weakestLink.toName}" for friction points`,
                `Assign a dedicated owner to strengthen the ${weakestLink.fromName}-${weakestLink.toName} connection`,
                `Add a measurable feedback loop between these two nodes`,
                `Interview stakeholders who operate in both areas for hidden blockers`
            ];

            // Strongest segment: consecutive pair with highest combined strength
            let bestSegStart = 0, bestSegScore = 0;
            for (let i = 0; i < n; i++) {
                const j = (i + 1) % n;
                const combined = strengths[i] + strengths[j];
                if (combined > bestSegScore) { bestSegScore = combined; bestSegStart = i; }
            }
            const segNext = (bestSegStart + 1) % n;
            const strongestSegment = {
                links: [this.links[bestSegStart], this.links[segNext]],
                score: bestSegScore
            };

            // Investment priority sorted by ascending strength
            const investmentPriority = this.links.map((l, i) => ({
                link: `${l.fromName} -> ${l.toName}`,
                strength: l.strength,
                priority: i
            })).sort((a, b) => a.strength - b.strength);

            // Flywheel velocity and energy leakage
            const flywheelVelocity = Math.round(momentum * this.nodes.length / 10);
            const energyLeakage = this.links.filter(l => l.strength < 3);

            let verdict = 'Spinning Strong', color = 'text-green-400';
            if (momentum < 40) { verdict = 'Stuck Flywheel'; color = 'text-red-500'; }
            else if (momentum < 60) { verdict = 'Grinding Gears'; color = 'text-yellow-500'; }
            else if (momentum < 80) { verdict = 'Building Momentum'; color = 'text-blue-400'; }

            this.result = {
                momentum, flywheelVelocity,
                avgStrength: (strengths.reduce((a, b) => a + b, 0) / n).toFixed(1),
                weakestLink: { ...weakestLink, strength: strengths[weakestIdx], recommendations: weakRecommendations },
                strongestSegment, investmentPriority, energyLeakage,
                verdict, color,
                nodeCount: this.nodes.length, linkCount: n,
                strengths
            };

            this.renderChart();
            this.saveState();
        },

        renderChart() {
            if (!this.result || typeof window.ChartHelpers === 'undefined') return;
            const labels = this.links.map(l => `${l.fromName} > ${l.toName}`);
            const data = this.result.strengths;
            this.$nextTick(() => {
                const el = this.$refs.flywheelChart;
                if (!el) return;
                if (this.chartInstance) this.chartInstance.destroy();
                this.chartInstance = window.ChartHelpers.radar(el, {
                    labels,
                    datasets: [{
                        label: 'Link Strength',
                        data,
                        backgroundColor: 'rgba(139,92,246,0.25)',
                        borderColor: 'rgba(139,92,246,1)',
                        pointBackgroundColor: 'rgba(139,92,246,1)'
                    }],
                    options: { scales: { r: { min: 0, max: 5, ticks: { stepSize: 1 } } } }
                });
            });
        },

        saveState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            window.StorageHelpers.save('forge_flywheel', {
                nodes: this.nodes, links: this.links, result: this.result, ts: Date.now()
            });
        },

        loadState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            const saved = window.StorageHelpers.loadLatest('forge_flywheel');
            if (saved && saved.nodes) {
                this.nodes = saved.nodes;
                this.links = saved.links;
                this.result = saved.result;
                if (this.result) this.renderChart();
                _toast('Previous flywheel restored.', 'success');
            }
        },

        generatePrompt() {
            if (!this.result) return 'Calculate first.';
            const r = this.result;
            const cycleText = this.links.map(l => `${l.fromName} --(${l.strength}/5)--> ${l.toName}`).join('\n');
            const investText = r.investmentPriority.map((ip, i) => `${i + 1}. ${ip.link} (strength: ${ip.strength}/5)`).join('\n');
            const leakText = r.energyLeakage.length > 0
                ? r.energyLeakage.map(l => `- ${l.fromName} -> ${l.toName} (${l.strength}/5)`).join('\n')
                : 'None detected';

            return `ACT AS: A Growth Strategy Consultant specializing in Flywheel Economics (Jeff Bezos / Jim Collins model).

## FLYWHEEL DYNAMICS ANALYSIS
- **Nodes:** ${r.nodeCount} | **Links:** ${r.linkCount}
- **Flywheel Momentum (geometric mean x20):** ${r.momentum}/100 (${r.verdict})
- **Flywheel Velocity (momentum x nodes / 10):** ${r.flywheelVelocity}
- **Average Link Strength:** ${r.avgStrength}/5
- **Energy Leakage Count (links below 3):** ${r.energyLeakage.length}

## THE CYCLE
${cycleText}

## WEAKEST LINK
${r.weakestLink.fromName} -> ${r.weakestLink.toName} (${r.weakestLink.strength}/5)
Recommendations:
${r.weakestLink.recommendations.map((rec, i) => `${i + 1}. ${rec}`).join('\n')}

## STRONGEST SEGMENT (consecutive pair)
${r.strongestSegment.links.map(l => l.fromName).join(' -> ')} -> ${r.strongestSegment.links[1].toName} (combined: ${r.strongestSegment.score}/10)

## INVESTMENT PRIORITY (weakest first)
${investText}

## ENERGY LEAKAGE (links below 3/5)
${leakText}

## YOUR MISSION
1. **Flywheel Validation:** Does this cycle create a genuine self-reinforcing loop? Identify any node that leaks energy or breaks the compounding effect.
2. **Weakest Link Fix:** Provide 3 concrete actions to double the strength of "${r.weakestLink.fromName} -> ${r.weakestLink.toName}".
3. **Acceleration Play:** Which single node, if supercharged, would spin the entire flywheel fastest? Why?
4. **Competitor Disruption:** How could a competitor break this flywheel? Which link would they target?
5. **Measurement Framework:** For each link, define one leading metric proving the connection strengthens over time.
6. **Velocity Projection:** At current momentum (${r.momentum}/100), estimate months to self-sustaining flywheel. What must change to halve that timeline?

TONE: Strategic, systems-thinking, obsessed with compounding effects. Think Amazon flywheel analysis.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
            }
        },

        reset() {
            window.ForgeRuns?.cancel(this);
            window.StorageHelpers?.clear('forge_flywheel');
            this.inputs = { nodeName: '' };
            this.nodes = [];
            this.links = [];
            this.result = null;
            if (this.chartInstance) { this.chartInstance.destroy(); this.chartInstance = null; }
        }
    }));
});
