// Ch.5 — Agile Data Governance Matrix (Velocity × Control 2×2)
document.addEventListener('alpine:init', () => {
    Alpine.data('govQuadrantComponent', () => ({
        result: null,
        loading: false,
        _chartInst: null,
        questions: {
            agility: [
                { id: 'speed',           label: 'Data Access Speed',     desc: 'How quickly can teams access data for decisions?', value: 3, weight: 0.4 },
                { id: 'selfService',     label: 'Self-Service Analytics',desc: 'Can business users query data without engineering?', value: 3, weight: 0.3 },
                { id: 'experimentation', label: 'Data Experimentation',  desc: 'Can teams run A/B tests with production data safely?', value: 3, weight: 0.3 }
            ],
            governance: [
                { id: 'lineage',  label: 'Data Lineage',      desc: 'Can you trace where data came from and how it was transformed?', value: 3, weight: 0.3 },
                { id: 'slos',     label: 'Data Quality SLOs',  desc: 'Are there defined and monitored SLOs for data quality?', value: 3, weight: 0.4 },
                { id: 'catalog',  label: 'Data Catalog',       desc: 'Is there a searchable, maintained catalog with ownership?', value: 3, weight: 0.3 }
            ]
        },

        quadrantDefs: {
            'Data Swamp':     { color: 'text-risk',       risk: 'Highest risk. Regulatory exposure AND inability to compete on data.' },
            'Fragile Fintech':{ color: 'text-warn',       risk: 'Speed creates risk. One audit finding could freeze all data initiatives.' },
            'Fortress':       { color: 'text-primary',    risk: 'Compliant but slow. Teams bypass channels, creating shadow data.' },
            'Agile Bank':     { color: 'text-green-400',  risk: 'Lowest risk. Maintain by evolving both dimensions.' }
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('govquadrant', 'radar');
            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 600);
        },

        runAnalysis() {
            // Weighted averages
            const wAvg = (qs) => {
                const totalW = qs.reduce((s, q) => s + q.weight, 0);
                return qs.reduce((s, q) => s + q.value * q.weight, 0) / totalW;
            };

            const agilityRaw = wAvg(this.questions.agility);
            const governanceRaw = wAvg(this.questions.governance);
            const dataAgility = Math.round((agilityRaw / 5) * 100);
            const governanceMaturity = Math.round((governanceRaw / 5) * 100);

            // Quadrant classification (50% midpoint)
            const highA = dataAgility >= 50;
            const highG = governanceMaturity >= 50;
            let quadrant;
            if (!highA && !highG) quadrant = 'Data Swamp';
            else if (highA && !highG) quadrant = 'Fragile Fintech';
            else if (!highA && highG) quadrant = 'Fortress';
            else quadrant = 'Agile Bank';

            const qDef = this.quadrantDefs[quadrant];

            // Migration vector: direction from current to Agile Bank corner (100, 100)
            const dA = 100 - dataAgility;
            const dG = 100 - governanceMaturity;
            const migrationDistance = Math.round(Math.sqrt(dA * dA + dG * dG));
            const migrationAngle = Math.round(Math.atan2(dG, dA) * (180 / Math.PI));

            // Migration cost heuristic: each point costs ~$5k
            const migrationCost = migrationDistance * 5000;

            // Migration path
            let migrationPath;
            if (quadrant === 'Data Swamp') {
                migrationPath = [
                    { step: 1, action: 'Establish data catalog and ownership (governance first)', target: 'Fortress' },
                    { step: 2, action: 'Add self-service analytics layer', target: 'Agile Bank' }
                ];
            } else if (quadrant === 'Fragile Fintech') {
                migrationPath = [
                    { step: 1, action: 'Implement lineage and quality SLOs', target: 'Agile Bank' },
                    { step: 2, action: 'Formalize catalog with ownership', target: 'Sustain' }
                ];
            } else if (quadrant === 'Fortress') {
                migrationPath = [
                    { step: 1, action: 'Build self-service access with guardrails', target: 'Agile Bank' },
                    { step: 2, action: 'Enable safe experimentation', target: 'Sustain' }
                ];
            } else {
                migrationPath = [
                    { step: 1, action: 'Automate governance (policy-as-code)', target: 'Sustain' },
                    { step: 2, action: 'Expand self-service to ML/AI workloads', target: 'Next-gen' }
                ];
            }

            // Weakest/strongest dimension
            const allDims = [
                ...this.questions.agility.map(q => ({ ...q, axis: 'Agility' })),
                ...this.questions.governance.map(q => ({ ...q, axis: 'Governance' }))
            ].sort((a, b) => a.value - b.value);

            this.result = {
                dataAgility, governanceMaturity, quadrant,
                quadrantColor: qDef.color, quadrantRisk: qDef.risk,
                migrationDistance, migrationAngle, migrationCost, migrationPath,
                weakest: allDims[0], strongest: allDims[allDims.length - 1],
                agilityBreakdown: this.questions.agility.map(q => ({ label: q.label, value: q.value, weight: q.weight, pct: Math.round((q.value / 5) * 100) })),
                govBreakdown: this.questions.governance.map(q => ({ label: q.label, value: q.value, weight: q.weight, pct: Math.round((q.value / 5) * 100) })),
                plotX: dataAgility, plotY: governanceMaturity
            };

            // Render scatter/quadrant using bar chart (agility vs governance breakdown)
            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    const labels = [...this.questions.agility, ...this.questions.governance].map(q => q.label);
                    const vals = [...this.questions.agility, ...this.questions.governance].map(q => q.value);
                    this._chartInst = window.ChartHelpers.renderBarChart(
                        'gov-quadrant-chart', labels,
                        [{ label: 'Score (1-5)', values: vals, color: '#8b5cf6' }],
                        this._chartInst,
                        { title: `Quadrant: ${this.result.quadrant} (Agility ${dataAgility}% | Gov ${governanceMaturity}%)`, yMax: 5 }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('gov-quadrant', {
                    dataAgility, governanceMaturity, quadrant, migrationDistance, ts: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const aList = r.agilityBreakdown.map(d => `- ${d.label} (w${d.weight}): ${d.value}/5 (${d.pct}%)`).join('\n');
            const gList = r.govBreakdown.map(d => `- ${d.label} (w${d.weight}): ${d.value}/5 (${d.pct}%)`).join('\n');
            const migration = r.migrationPath.map(m => `Step ${m.step}: ${m.action} -> ${m.target}`).join('\n');

            return `ACT AS: Chief Data Officer and Data Governance Strategist for regulated financial services.

## DATA (DATA GOVERNANCE QUADRANT)
Quadrant: ${r.quadrant}
Data Agility: ${r.dataAgility}/100 (weighted: speed 0.4, self-service 0.3, experimentation 0.3)
Governance Maturity: ${r.governanceMaturity}/100 (weighted: lineage 0.3, SLOs 0.4, catalog 0.3)
Risk: ${r.quadrantRisk}

### Migration Vector:
- Distance to "Agile Bank": ${r.migrationDistance} units
- Direction: ${r.migrationAngle} degrees
- Estimated Migration Cost: $${r.migrationCost.toLocaleString()} (heuristic: $5k per unit distance)

### Agility Breakdown:
${aList}

### Governance Breakdown:
${gList}

### Weakest: ${r.weakest.label} (${r.weakest.value}/5, ${r.weakest.axis})
### Strongest: ${r.strongest.label} (${r.strongest.value}/5, ${r.strongest.axis})

### Migration Path:
${migration}

## MISSION
1. **Quadrant Analysis:** Explain why "${r.quadrant}" is ${r.quadrant === 'Agile Bank' ? 'the target state to maintain' : 'problematic'}. Reference real-world examples.
2. **Migration Path:** The distance to Agile Bank is ${r.migrationDistance} units at estimated cost $${r.migrationCost.toLocaleString()}. Design a 90-day plan (one deliverable per month).
3. **Weighted Dimension Analysis:** SLOs have the highest governance weight (0.4). Explain why data quality SLOs are the foundation of governance maturity.
4. **Technology Stack:** Recommend tool categories for each weak dimension.
5. **Organizational Model:** Propose centralized, federated, or mesh data team structure for this migration.
6. **Regulatory Alignment:** How to balance speed with GDPR/SOX/PCI-DSS during migration?

TONE: Strategic, executive-level. Reference Data Mesh, DAMA-DMBOK, modern governance.`;
        }
    }));
});
