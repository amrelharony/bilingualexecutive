// Ch.5 — Shadow IT exposure (Cisco 730 services pattern)
document.addEventListener('alpine:init', () => {
    Alpine.data('shadowRiskDeepComponent', () => ({
        result: null,
        loading: false,
        _chartInst: null,
        tools: [],
        maxTools: 8,
        newToolName: '',

        addTool() {
            const name = this.newToolName.trim();
            if (!name || this.tools.length >= this.maxTools) return;
            this.tools.push({
                name, dataSensitivity: 3, userCount: 10, monthlyCost: 500,
                manualHoursPerMonth: 8,
                hasBackup: null, hasAuditTrail: null, approvedVendor: null
            });
            this.newToolName = '';
        },

        removeTool(index) { this.tools.splice(index, 1); },

        get canCalculate() {
            return this.tools.length >= 1 &&
                this.tools.every(t => t.hasBackup !== null && t.hasAuditTrail !== null && t.approvedVendor !== null);
        },

        calculate() {
            if (!this.canCalculate) return;
            Alpine.store('gamification').trackToolUse('shadowrisk', 'radar');
            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 600);
        },

        runAnalysis() {
            const toolResults = this.tools.map(t => {
                const sensitivity = Number(t.dataSensitivity);
                const users = Math.max(1, Number(t.userCount));
                const cost = Math.max(0, Number(t.monthlyCost));
                const manualHours = Math.max(0, Number(t.manualHoursPerMonth));

                // Control score: has_backup*0.3 + has_audit*0.4 + approved*0.3
                const controlScore =
                    (t.hasBackup === 'yes' ? 0.3 : 0) +
                    (t.hasAuditTrail === 'yes' ? 0.4 : 0) +
                    (t.approvedVendor === 'yes' ? 0.3 : 0);

                // Risk = sensitivity * log2(users+1) * (1 - controlScore)
                const rawRisk = sensitivity * Math.log2(users + 1) * (1 - controlScore);
                const riskScore = Math.min(100, Math.round(rawRisk * 4)); // Scale to 0-100

                // Exposure = tool_cost * risk_score / 100
                const exposure = Math.round(cost * (riskScore / 100) * 12); // Annualized

                // Integration tax = manual hours
                const integrationTax = manualHours;

                let riskLevel, riskColor;
                if (riskScore < 30) { riskLevel = 'Low'; riskColor = 'text-green-400'; }
                else if (riskScore < 55) { riskLevel = 'Medium'; riskColor = 'text-primary'; }
                else if (riskScore < 75) { riskLevel = 'High'; riskColor = 'text-warn'; }
                else { riskLevel = 'Critical'; riskColor = 'text-risk'; }

                const riskFactors = [];
                if (sensitivity >= 4) riskFactors.push('High data sensitivity');
                if (users >= 50) riskFactors.push('Wide user exposure');
                if (t.hasBackup === 'no') riskFactors.push('No backup');
                if (t.hasAuditTrail === 'no') riskFactors.push('No audit trail');
                if (t.approvedVendor === 'no') riskFactors.push('Unapproved vendor');

                return {
                    name: t.name, riskScore, riskLevel, riskColor,
                    sensitivity, users, cost, manualHours,
                    controlScore: Math.round(controlScore * 100), exposure, integrationTax,
                    hasBackup: t.hasBackup, hasAuditTrail: t.hasAuditTrail, approvedVendor: t.approvedVendor,
                    riskFactors
                };
            });

            // Aggregate exposure
            const aggregateExposure = toolResults.reduce((s, t) => s + t.exposure, 0);

            // Integration tax total
            const totalIntegrationTax = toolResults.reduce((s, t) => s + t.integrationTax, 0);
            const integrationTaxCost = Math.round(totalIntegrationTax * 12 * 100); // annual, $100/hr assumed

            // Sort by exposure for remediation priority
            const prioritized = [...toolResults].sort((a, b) => b.exposure - a.exposure);

            // Aggregate risk
            const avgRisk = Math.round(toolResults.reduce((s, t) => s + t.riskScore, 0) / toolResults.length);
            const totalMonthlyCost = toolResults.reduce((s, t) => s + t.cost, 0);
            const totalShadowCost = Math.round(totalMonthlyCost * 12 + integrationTaxCost + aggregateExposure);

            let aggregateLevel, aggregateColor;
            if (avgRisk < 30) { aggregateLevel = 'Low'; aggregateColor = 'text-green-400'; }
            else if (avgRisk < 55) { aggregateLevel = 'Elevated'; aggregateColor = 'text-primary'; }
            else if (avgRisk < 75) { aggregateLevel = 'High'; aggregateColor = 'text-warn'; }
            else { aggregateLevel = 'Critical'; aggregateColor = 'text-risk'; }

            this.result = {
                avgRisk, aggregateLevel, aggregateColor,
                aggregateExposure, totalIntegrationTax, integrationTaxCost,
                totalMonthlyCost, totalShadowCost,
                toolResults, prioritized,
                barLabels: prioritized.map(t => t.name),
                barValues: prioritized.map(t => t.exposure)
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chartInst = window.ChartHelpers.renderBarChart(
                        'shadow-risk-bar',
                        this.result.barLabels,
                        [{ label: 'Annual Exposure $', values: this.result.barValues, color: '#ef4444' }],
                        this._chartInst,
                        { title: 'Shadow IT Risk Exposure by Tool' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('shadow-risk-deep', {
                    avgRisk, aggregateExposure, totalShadowCost, toolCount: toolResults.length, ts: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const toolDetails = r.prioritized.map((t, i) => {
                const factors = t.riskFactors.map(f => `    - ${f}`).join('\n');
                return `### ${i + 1}. ${t.name} (Risk: ${t.riskScore}/100 - ${t.riskLevel})
  Sensitivity: ${t.sensitivity}/5 | Users: ${t.users} | Controls: ${t.controlScore}%
  Monthly Cost: $${t.cost} | Manual Hours/mo: ${t.manualHours}
  Annual Exposure: $${t.exposure.toLocaleString()}
  Factors:\n${factors || '    - None'}`;
            }).join('\n\n');

            return `ACT AS: CISO and Shadow IT Risk Analyst for regulated industries.

## DATA (SHADOW IT DEEP RISK ANALYSIS)
Aggregate Risk: ${r.avgRisk}/100 (${r.aggregateLevel})
Total Shadow IT Cost: $${r.totalShadowCost.toLocaleString()}/year
  - Tool Licensing: $${(r.totalMonthlyCost * 12).toLocaleString()}/yr
  - Risk Exposure: $${r.aggregateExposure.toLocaleString()}/yr
  - Integration Tax: $${r.integrationTaxCost.toLocaleString()}/yr (${r.totalIntegrationTax} manual hrs/mo)

### Risk Formula: risk = sensitivity x log2(users+1) x (1 - control_score)
### Exposure Formula: annual_exposure = monthly_cost x (risk/100) x 12
### Tools Analyzed: ${r.toolResults.length}

### Remediation Priority (by exposure):
${toolDetails}

## MISSION
1. **Total Shadow IT Cost:** $${r.totalShadowCost.toLocaleString()}/year is the true cost. Break down licensing vs. risk exposure vs. integration tax. Which component dominates?
2. **Risk Ranking:** The highest-exposure tool is "${r.prioritized[0]?.name}" at $${r.prioritized[0]?.exposure.toLocaleString()}/yr. Design a 48-hour containment plan.
3. **Integration Tax:** ${r.totalIntegrationTax} manual hours/month are spent on shadow tool integration. Propose automation or consolidation to cut this by 50%.
4. **Adopt/Replace/Sunset:** For each tool, recommend Adopt (bring official with controls), Replace (migrate to approved), or Sunset (decommission).
5. **Shadow IT Amnesty Program:** Design a program encouraging self-reporting without punishment.
6. **Compliance Exposure:** Assess GDPR/SOX/PCI-DSS risk from the current portfolio.

TONE: Risk-aware, pragmatic, non-punitive. Reference NIST CSF, CIS Controls, shadow IT governance.`;
        }
    }));
});
