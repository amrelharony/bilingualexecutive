// Ch.4 — Definition of Done audit (regulated agile)
document.addEventListener('alpine:init', () => {
    Alpine.data('dodAuditComponent', () => ({
        result: null,
        loading: false,
        _chartInst: null,
        riskWeights: { Security: 3.0, Compliance: 2.5, Functional: 1.5, Operational: 1.0 },
        categories: [
            {
                name: 'Functional', items: [
                    { id: 'f1', label: 'All acceptance criteria verified and passing', checked: false },
                    { id: 'f2', label: 'Feature tested in production-like environment', checked: false },
                    { id: 'f3', label: 'Edge cases and error handling validated', checked: false }
                ]
            },
            {
                name: 'Compliance', items: [
                    { id: 'c1', label: 'Regulatory requirements documented and verified', checked: false },
                    { id: 'c2', label: 'Audit trail / logging for sensitive operations', checked: false },
                    { id: 'c3', label: 'Data retention and privacy policies enforced', checked: false }
                ]
            },
            {
                name: 'Security', items: [
                    { id: 's1', label: 'Security scan completed with no critical/high findings', checked: false },
                    { id: 's2', label: 'Authentication and authorization tested', checked: false },
                    { id: 's3', label: 'Secrets management verified (no hardcoded creds)', checked: false }
                ]
            },
            {
                name: 'Operational', items: [
                    { id: 'o1', label: 'Monitoring and alerting configured', checked: false },
                    { id: 'o2', label: 'Rollback procedure documented and tested', checked: false },
                    { id: 'o3', label: 'Performance benchmarks met under expected load', checked: false }
                ]
            }
        ],

        calculate() {
            Alpine.store('gamification').trackToolUse('dodaudit', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            let totalWeightedChecked = 0;
            let totalWeightedAll = 0;
            const criticalGaps = [];
            const categoryResults = [];

            this.categories.forEach(cat => {
                const rw = this.riskWeights[cat.name] || 1.0;
                const checked = cat.items.filter(i => i.checked).length;
                const total = cat.items.length;
                const pct = Math.round((checked / total) * 100);

                totalWeightedChecked += checked * rw;
                totalWeightedAll += total * rw;

                const missing = cat.items.filter(i => !i.checked);
                missing.forEach(m => {
                    if (rw >= 2.5) {
                        criticalGaps.push({ category: cat.name, label: m.label, riskWeight: rw });
                    }
                });

                categoryResults.push({
                    name: cat.name, checked, total, pct, riskWeight: rw,
                    missing: missing.map(i => ({ label: i.label, riskWeight: rw })),
                    weightedScore: Math.round((checked * rw) / (total * rw) * 100)
                });
            });

            const coverageScore = Math.round((totalWeightedChecked / totalWeightedAll) * 100);

            // Maturity tier
            let maturityTier, tierColor, tierDesc;
            if (coverageScore < 40) {
                maturityTier = 'Immature'; tierColor = 'text-risk';
                tierDesc = 'DoD largely unmet. Shipping introduces serious risk. Stop and remediate.';
            } else if (coverageScore < 60) {
                maturityTier = 'Developing'; tierColor = 'text-warn';
                tierDesc = 'Significant gaps. Critical items may be missing. Risky to ship.';
            } else if (criticalGaps.length) {
                // A high share of ticked items cannot cover for an open critical one.
                maturityTier = 'Solid with critical gaps'; tierColor = 'text-warn';
                tierDesc = 'Good coverage, but critical items are open. Close them before you ship.';
            } else if (coverageScore < 80) {
                maturityTier = 'Solid'; tierColor = 'text-primary';
                tierDesc = 'Good coverage. Some gaps remain but risk is manageable.';
            } else {
                maturityTier = 'Exemplary'; tierColor = 'text-green-400';
                tierDesc = coverageScore === 100 ? 'Full DoD coverage. Ship with confidence.'
                    : 'All critical items are covered. Ship with confidence.';
            }

            const weakest = [...categoryResults].sort((a, b) => a.weightedScore - b.weightedScore)[0];

            this.result = {
                coverageScore, maturityTier, tierColor, tierDesc,
                categoryResults, criticalGaps, weakestCategory: weakest,
                totalChecked: this.categories.reduce((s, c) => s + c.items.filter(i => i.checked).length, 0),
                totalItems: this.categories.reduce((s, c) => s + c.items.length, 0),
                barLabels: categoryResults.map(c => c.name),
                barValues: categoryResults.map(c => c.weightedScore)
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chartInst = window.ChartHelpers.renderBarChart(
                        'dod-audit-bar',
                        this.result.barLabels,
                        [{ label: 'Weighted Coverage %', values: this.result.barValues, color: '#6366f1' }],
                        this._chartInst,
                        { title: 'DoD Coverage by Category (risk-weighted)', yMax: 100 }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('dod-audit', {
                    coverageScore, maturityTier, criticalGapCount: criticalGaps.length, ts: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const catBreakdown = r.categoryResults.map(c => {
                const missingList = c.missing.map(m => `    - [rw ${m.riskWeight}] ${m.label}`).join('\n');
                return `### ${c.name} (rw ${c.riskWeight}): ${c.weightedScore}% (${c.checked}/${c.total})\n${missingList || '    - All items satisfied'}`;
            }).join('\n\n');
            const critList = r.criticalGaps.map(g => `- [${g.category}, rw ${g.riskWeight}] ${g.label}`).join('\n');

            const hist = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('dod-audit') : null;
            const trend = hist && hist.length > 1 ? `Trend: ${hist.map(h => h.coverageScore).join(' -> ')}` : 'No prior data.';

            return `ACT AS: Quality Engineering Lead and DevOps Architect for regulated software delivery.

## DATA (DEFINITION OF DONE AUDIT)
Risk-Weighted Coverage: ${r.coverageScore}% (${r.totalChecked}/${r.totalItems} items, weighted by category risk)
Maturity Tier: ${r.maturityTier} -- ${r.tierDesc}
Critical Gaps (unchecked with risk weight >= 2.5): ${r.criticalGaps.length}
Risk Weights: Security=${this.riskWeights.Security}, Compliance=${this.riskWeights.Compliance}, Functional=${this.riskWeights.Functional}, Operational=${this.riskWeights.Operational}
${trend}

### Category Breakdown:
${catBreakdown}

### Critical Gaps (HIGH-RISK UNCHECKED ITEMS):
${critList || '- None. All high-risk items covered.'}

### Weakest Category: ${r.weakestCategory.name} (${r.weakestCategory.weightedScore}%, risk weight ${r.weakestCategory.riskWeight})

## MISSION
1. **High-Risk Gap Analysis:** ${r.criticalGaps.length} items with risk weight >= 2.5 are unchecked. For each, explain the specific risk of shipping without it. Security (rw 3.0) and Compliance (rw 2.5) gaps are especially dangerous.
2. **Remediation Priority:** Rank all missing items by risk_weight x impact. Which MUST be fixed before release vs. accepted with a risk ticket?
3. **Weakest Category:** ${r.weakestCategory.name} scores ${r.weakestCategory.weightedScore}%. Diagnose why and propose improvements.
4. **Automation Opportunities:** For each DoD criterion, indicate: Fully automated (CI gate), Partially automated, or Manual only.
5. **Maturity Roadmap:** Plan to move from "${r.maturityTier}" to "Exemplary" within 3 sprints.

TONE: Quality-focused, risk-aware. Reference Scrum Guide DoD, ISO 27001, and continuous delivery.`;
        }
    }));
});
