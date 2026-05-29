// Ch.2 — Conway's Law silo density (Wells Fargo pattern)
document.addEventListener('alpine:init', () => {
    Alpine.data('siloDensityComponent', () => ({
        result: null,
        loading: false,
        _chartInst: null,
        deptInput: '',
        departments: [],
        pairs: [],
        maxDepts: 6,
        minDepts: 3,
        avgHandoffDelay: 2,
        hourlyRate: 150,

        addDepartment() {
            const name = this.deptInput.trim();
            if (!name || this.departments.length >= this.maxDepts) return;
            if (this.departments.find(d => d.name.toLowerCase() === name.toLowerCase())) return;
            this.departments.push({ name });
            this.deptInput = '';
            this.rebuildPairs();
        },

        removeDepartment(index) {
            this.departments.splice(index, 1);
            this.rebuildPairs();
        },

        rebuildPairs() {
            const newPairs = [];
            for (let i = 0; i < this.departments.length; i++) {
                for (let j = i + 1; j < this.departments.length; j++) {
                    const existing = this.pairs.find(p =>
                        p.deptA === this.departments[i].name && p.deptB === this.departments[j].name
                    );
                    newPairs.push({
                        deptA: this.departments[i].name,
                        deptB: this.departments[j].name,
                        collaboration: existing ? existing.collaboration : 3
                    });
                }
            }
            this.pairs = newPairs;
        },

        get canCalculate() {
            return this.departments.length >= this.minDepts;
        },

        calculate() {
            if (!this.canCalculate) return;
            Alpine.store('gamification').trackToolUse('silodensity', 'radar');
            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 600);
        },

        runAnalysis() {
            const n = this.departments.length;
            const maxEdges = n * (n - 1) / 2;

            // Build adjacency/collaboration matrix
            const matrix = {};
            this.departments.forEach(d => { matrix[d.name] = {}; });
            this.pairs.forEach(p => {
                matrix[p.deptA][p.deptB] = p.collaboration;
                matrix[p.deptB][p.deptA] = p.collaboration;
            });

            // Count "actual edges" -- pairs with collaboration >= 3 (meaningful)
            const threshold = 3;
            const actualEdges = this.pairs.filter(p => p.collaboration >= threshold).length;
            const graphDensity = maxEdges > 0 ? Math.round((2 * actualEdges / (n * (n - 1))) * 100) / 100 : 0;

            // Per-department isolation
            const deptStats = this.departments.map(d => {
                const connections = Object.values(matrix[d.name]);
                const maxPossible = n - 1;
                const strongConnections = connections.filter(c => c >= threshold).length;
                const avgCollab = connections.length > 0 ? connections.reduce((a, b) => a + b, 0) / connections.length : 0;
                const isolationScore = Math.round((1 - (strongConnections / Math.max(maxPossible, 1))) * 100) / 100;
                return { name: d.name, avgCollab: Math.round(avgCollab * 10) / 10, strongConnections, maxPossible, isolationScore };
            });

            deptStats.sort((a, b) => b.isolationScore - a.isolationScore);
            const mostIsolated = deptStats[0];

            // Friction cost: isolated pairs (collab < threshold)
            const isolatedPairs = this.pairs.filter(p => p.collaboration < threshold);
            const frictionCost = Math.round(isolatedPairs.length * this.avgHandoffDelay * this.hourlyRate * 8);

            // Highest friction pair
            const sortedPairs = [...this.pairs].sort((a, b) => a.collaboration - b.collaboration);
            const highestFrictionPair = sortedPairs[0] || null;

            // Silo density index
            const siloDensityIndex = Math.round((1 - graphDensity) * 100);

            let severity, severityColor;
            if (siloDensityIndex < 25) { severity = 'Collaborative'; severityColor = 'text-green-400'; }
            else if (siloDensityIndex < 50) { severity = 'Mild Silos'; severityColor = 'text-primary'; }
            else if (siloDensityIndex < 75) { severity = 'Significant Silos'; severityColor = 'text-warn'; }
            else { severity = 'Fortress Mentality'; severityColor = 'text-risk'; }

            this.result = {
                siloDensityIndex, graphDensity, severity, severityColor,
                actualEdges, maxEdges, n, mostIsolated, highestFrictionPair,
                frictionCost, isolatedPairCount: isolatedPairs.length,
                deptStats,
                barLabels: deptStats.map(d => d.name),
                barValues: deptStats.map(d => Math.round(d.isolationScore * 100)),
                pairDetails: this.pairs.map(p => ({
                    label: `${p.deptA} <-> ${p.deptB}`,
                    collaboration: p.collaboration,
                    isolated: p.collaboration < threshold
                }))
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chartInst = window.ChartHelpers.renderBarChart(
                        'silo-density-bar',
                        this.result.barLabels,
                        [{ label: 'Isolation Score %', values: this.result.barValues, color: '#ef4444' }],
                        this._chartInst,
                        { title: 'Department Isolation Scores', yMax: 100 }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('silo-density', {
                    siloDensityIndex, graphDensity, frictionCost, mostIsolated: mostIsolated.name, ts: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const deptList = r.deptStats.map(d =>
                `- ${d.name}: Isolation ${Math.round(d.isolationScore * 100)}%, Avg Collab ${d.avgCollab}/5, Strong Connections ${d.strongConnections}/${d.maxPossible}`
            ).join('\n');
            const pairList = r.pairDetails.map(p =>
                `- ${p.label}: ${p.collaboration}/5 ${p.isolated ? '[ISOLATED]' : ''}`
            ).join('\n');

            return `ACT AS: Organizational Design Consultant specializing in cross-functional collaboration and silo-breaking.

## DATA (SILO DENSITY DIAGNOSTIC)
Silo Density Index: ${r.siloDensityIndex}/100 (0=collaborative, 100=total isolation)
Graph Density: ${r.graphDensity} (actual meaningful edges / max possible)
Severity: ${r.severity}
Departments: ${r.n} | Meaningful Edges: ${r.actualEdges}/${r.maxEdges}
Isolated Pairs: ${r.isolatedPairCount}
Estimated Friction Cost: $${r.frictionCost.toLocaleString()}/sprint (${r.isolatedPairCount} isolated pairs x ${this.avgHandoffDelay}day delay x $${this.hourlyRate}/hr)

### Department Isolation Rankings:
${deptList}

### Most Isolated: ${r.mostIsolated.name} (${Math.round(r.mostIsolated.isolationScore * 100)}%)
### Highest-Friction Pair: ${r.highestFrictionPair ? `${r.highestFrictionPair.deptA} <-> ${r.highestFrictionPair.deptB} (${r.highestFrictionPair.collaboration}/5)` : 'N/A'}

### Pairwise Collaboration:
${pairList}

## MISSION
1. **Friction Cost Analysis:** $${r.frictionCost.toLocaleString()} is lost per sprint to handoff delays between isolated pairs. Identify the highest-friction pair (${r.highestFrictionPair ? r.highestFrictionPair.deptA + ' & ' + r.highestFrictionPair.deptB : 'N/A'}) and propose 3 interventions to halve that cost.
2. **Graph Density Strategy:** Current density is ${r.graphDensity}. Propose specific structural changes (guilds, liaison roles, shared demos) to raise density above 0.6.
3. **Most Isolated Department:** ${r.mostIsolated.name} has ${r.mostIsolated.strongConnections} strong connections out of ${r.mostIsolated.maxPossible} possible. Diagnose 3 structural or cultural causes.
4. **90-Day Roadmap:** Phased plan to reduce Silo Density from ${r.siloDensityIndex} to below 40.

TONE: Strategic, pragmatic. Reference Conway's Law and Team Topologies.`;
        }
    }));
});
