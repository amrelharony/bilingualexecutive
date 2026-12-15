document.addEventListener('alpine:init', () => {
    Alpine.data('agileComplianceComponent', () => ({
        regulations: [
            { id: 'sox', label: 'SOX (Sarbanes-Oxley)', selected: false },
            { id: 'psd2', label: 'PSD2 (Payment Services Directive)', selected: false },
            { id: 'dora', label: 'DORA (Digital Operational Resilience Act)', selected: false },
            { id: 'gdpr', label: 'GDPR (General Data Protection Regulation)', selected: false },
            { id: 'basel3', label: 'Basel III (Capital Requirements)', selected: false },
            { id: 'aml', label: 'AML (Anti-Money Laundering)', selected: false }
        ],
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        get selectedCount() {
            return this.regulations.filter(r => r.selected).length;
        },

        calculate() {
            if (this.selectedCount === 0) return;
            Alpine.store('gamification').trackToolUse('agilecompliance', 'forge');
            Alpine.store('gamification').trackCalculation('Agile Compliance');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        // Regulation DB: requirements mapped to agile artifacts with severity weights
        _regDB() {
            const artifacts = ['User Stories', 'Definition of Done', 'Sprint Review', 'Automated Tests'];
            const db = {
                sox: {
                    label: 'SOX', severity: 9, requirements: [
                        { name: 'Segregation of Duties', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': true } },
                        { name: 'Change Management Controls', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': true } },
                        { name: 'Audit Trail & Evidence', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': false } }
                    ]
                },
                psd2: {
                    label: 'PSD2', severity: 7, requirements: [
                        { name: 'Strong Customer Auth', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': true } },
                        { name: 'Open Banking API', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': false, 'Automated Tests': true } },
                        { name: 'Consent Management', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': true } }
                    ]
                },
                dora: {
                    label: 'DORA', severity: 9, requirements: [
                        { name: 'ICT Risk Management', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': true } },
                        { name: 'Incident Reporting', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': false, 'Automated Tests': false } },
                        { name: 'Resilience Testing', mapped: { 'User Stories': true, 'Definition of Done': false, 'Sprint Review': true, 'Automated Tests': true } }
                    ]
                },
                gdpr: {
                    label: 'GDPR', severity: 8, requirements: [
                        { name: 'Privacy by Design', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': true } },
                        { name: 'Data Subject Rights', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': true } },
                        { name: 'Breach Notification 72h', mapped: { 'User Stories': true, 'Definition of Done': false, 'Sprint Review': true, 'Automated Tests': false } }
                    ]
                },
                basel3: {
                    label: 'Basel III', severity: 10, requirements: [
                        { name: 'Capital Adequacy', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': true } },
                        { name: 'Liquidity Coverage', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': false } },
                        { name: 'Risk Aggregation BCBS239', mapped: { 'User Stories': true, 'Definition of Done': false, 'Sprint Review': false, 'Automated Tests': true } }
                    ]
                },
                aml: {
                    label: 'AML', severity: 8, requirements: [
                        { name: 'KYC / CDD', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': true } },
                        { name: 'Transaction Monitoring', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': false, 'Automated Tests': true } },
                        { name: 'SAR Filing', mapped: { 'User Stories': true, 'Definition of Done': true, 'Sprint Review': true, 'Automated Tests': false } }
                    ]
                }
            };
            return { artifacts, db };
        },

        // Remediation map for specific gap types
        _remediationMap() {
            return {
                'User Stories': 'Add acceptance criteria referencing the regulatory control objective.',
                'Definition of Done': 'Embed a compliance checklist item in the team DoD template.',
                'Sprint Review': 'Add a compliance demo slot to the sprint review agenda.',
                'Automated Tests': 'Create a CI pipeline stage with regulatory policy-as-code tests.'
            };
        },

        runMath() {
            const selected = this.regulations.filter(r => r.selected);
            const { artifacts, db } = this._regDB();
            const remediation = this._remediationMap();

            // Per-regulation coverage and gap_risk
            const regResults = [];
            let totalGapRisk = 0;

            selected.forEach(reg => {
                const entry = db[reg.id];
                if (!entry) return;
                let mapped = 0, total = 0, unmappedSeverity = 0;
                const gaps = [];

                entry.requirements.forEach(req => {
                    artifacts.forEach(art => {
                        total++;
                        if (req.mapped[art]) { mapped++; }
                        else {
                            unmappedSeverity += entry.severity;
                            gaps.push({ requirement: req.name, artifact: art, action: remediation[art] });
                        }
                    });
                });

                const coverage = total > 0 ? Math.round((mapped / total) * 100) : 0;
                regResults.push({
                    id: reg.id, label: entry.label, severity: entry.severity,
                    mapped, total, coverage, gapRisk: unmappedSeverity, gaps
                });
                totalGapRisk += unmappedSeverity;
            });

            // Totals
            const totalMapped = regResults.reduce((s, r) => s + r.mapped, 0);
            const totalAll = regResults.reduce((s, r) => s + r.total, 0);
            const overallCoverage = totalAll > 0 ? Math.round((totalMapped / totalAll) * 100) : 0;

            // Sprint template with compliance checkpoints
            const sprintTemplate = this._buildSprintTemplate(selected, db);

            // Chart
            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    const labels = regResults.map(r => r.label);
                    const datasets = [
                        { label: 'Mapped', data: regResults.map(r => r.mapped), backgroundColor: 'rgba(34,197,94,0.7)' },
                        { label: 'Gaps', data: regResults.map(r => r.total - r.mapped), backgroundColor: 'rgba(239,68,68,0.7)' }
                    ];
                    this.chartInstance = window.ChartHelpers.renderBarChart(
                        'agileComplianceChart', labels, datasets, this.chartInstance,
                        { stacked: true, title: 'Regulation Coverage (Stacked)' }
                    );
                }
            });

            this.result = {
                regResults, totalMapped, totalAll, overallCoverage,
                totalGapRisk, sprintTemplate,
                overallRisk: totalGapRisk === 0 ? 'LOW' : totalGapRisk <= 30 ? 'MEDIUM' : 'HIGH',
                selectedLabels: selected.map(r => r.label)
            };

            // Persist
            if (window.StorageHelpers) window.StorageHelpers.save('agileCompliance', this.result);
        },

        _buildSprintTemplate(selectedRegs, db) {
            let t = '=== EMBEDDED COMPLIANCE SPRINT TEMPLATE ===\n';
            t += `Regulations: ${selectedRegs.map(r => r.label).join(', ')}\n\n`;
            t += '--- PLANNING CHECKPOINTS ---\n';
            t += '[ ] Tag stories with regulation IDs\n[ ] Include compliance acceptance criteria\n[ ] Invite compliance SME\n\n';
            t += '--- DoD COMPLIANCE ADDENDUM ---\n';
            selectedRegs.forEach(reg => {
                const entry = db[reg.id];
                if (!entry) return;
                t += `[${entry.label}]\n`;
                entry.requirements.forEach(req => { t += `  [ ] ${req.name} verified\n`; });
            });
            t += '\n--- REVIEW CHECKPOINTS ---\n';
            t += '[ ] Demo compliance features to stakeholders\n[ ] Present automated test coverage\n[ ] Update traceability matrix\n';
            t += '\n--- RETRO COMPLIANCE FOCUS ---\n';
            t += '[ ] Compliance items that slowed us?\n[ ] Manual checks to automate?\n';
            return t;
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const gapDetails = r.regResults.flatMap(reg =>
                reg.gaps.map(g => `- [${reg.label}] ${g.requirement} / ${g.artifact}: ${g.action}`)
            ).join('\n');

            const history = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('agileCompliance') : [];
            const trend = history.length > 1 ? `Previous coverage: ${history[history.length - 2].overallCoverage}% -> Current: ${r.overallCoverage}%` : 'First assessment';

            return `You are a regulatory compliance and agile transformation specialist.

REGULATIONS: ${r.selectedLabels.join(', ')}
OVERALL COVERAGE: ${r.overallCoverage}% (${r.totalMapped}/${r.totalAll} mappings)
GAP RISK SCORE: ${r.totalGapRisk} (weighted by severity)
OVERALL RISK: ${r.overallRisk}
TREND: ${trend}

SPECIFIC GAPS WITH REMEDIATION:
${gapDetails || 'No gaps - full coverage'}

PER-REGULATION BREAKDOWN:
${r.regResults.map(rr => `${rr.label}: ${rr.coverage}% coverage, gap_risk=${rr.gapRisk}, severity=${rr.severity}`).join('\n')}

Provide:
1. Prioritized remediation plan mapping each gap to a concrete sprint action
2. Compliance-as-Code initiative structure with CI/CD integration
3. Automated compliance checks per regulation
4. Training plan for embedding compliance into agile ceremonies
5. Quarterly review cadence and metrics dashboard design`;
        }
    }));
});
