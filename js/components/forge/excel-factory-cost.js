document.addEventListener('alpine:init', () => {
    Alpine.data('excelFactoryCostComponent', () => ({
        inputs: {
            numCriticalSpreadsheets: 25,
            avgHoursPerWeek: 8,
            hourlyCost: 85,
            errorsPerQuarter: 4,
            avgCostPerError: 15000,
            auditPrepHoursPerQuarter: 40,
            fteCount: 3,
            marketRate: 120,
            automationCost: 200000,
            discountRate: 8
        },
        result: null,
        loading: false,
        calculationTimer: null,
        chartBar: null,
        chartLine: null,

        calculate() {
            Alpine.store('gamification').trackToolUse('excelfactory', 'forge');
            Alpine.store('gamification').trackCalculation('Excel Factory Cost');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const sheets = Number(this.inputs.numCriticalSpreadsheets) || 1;
            const hoursWeek = Number(this.inputs.avgHoursPerWeek) || 0;
            const hourlyRate = Number(this.inputs.hourlyCost) || 0;
            const errorsQtr = Number(this.inputs.errorsPerQuarter) || 0;
            const costPerError = Number(this.inputs.avgCostPerError) || 0;
            const auditHoursQtr = Number(this.inputs.auditPrepHoursPerQuarter) || 0;
            const fteCount = Number(this.inputs.fteCount) || 1;
            const marketRate = Number(this.inputs.marketRate) || 0;
            const automationCost = Number(this.inputs.automationCost) || 0;
            const discountRate = Number(this.inputs.discountRate) / 100;

            // --- Annual maintenance = sheets x hours x 52 x cost ---
            const maintenanceHours = sheets * hoursWeek * 52;
            const annualMaintenance = maintenanceHours * hourlyRate;

            // --- Annual errors = errors x 4 x cost_per_error ---
            const annualErrors = errorsQtr * 4;
            const annualErrorCost = annualErrors * costPerError;

            // --- Audit cost ---
            const annualAuditCost = auditHoursQtr * 4 * hourlyRate;

            // --- Opportunity cost = FTEs x (market_rate - hourly) x 2080 ---
            const opportunityCost = Math.max(0, fteCount * (marketRate - hourlyRate) * 2080);

            // --- Total Excel Tax ---
            const totalExcelTax = annualMaintenance + annualErrorCost + annualAuditCost + opportunityCost;

            // --- Break-even months = automation_cost / monthly_savings ---
            // Months 1 to 12 save 80% of the tax, and later years save more, as in the projection below.
            const [y1, y2, y3] = [0.8, 1.1 - 0.15, 1.21 - 0.12].map(share => totalExcelTax * share / 12);
            const monthlySavings = y1;
            const breakEvenMonths = !(y1 > 0) ? null : Math.ceil(
                automationCost <= 12 * y1 ? automationCost / y1 :
                automationCost <= 12 * (y1 + y2) ? 12 + (automationCost - 12 * y1) / y2 :
                24 + (automationCost - 12 * (y1 + y2)) / y3);

            // --- NPV 3-year: Excel vs Automated at discount rate ---
            const npvExcel = this._npv(discountRate, [totalExcelTax, totalExcelTax * 1.1, totalExcelTax * 1.21]);
            const automatedYear1 = automationCost + totalExcelTax * 0.2;
            const automatedYear2 = totalExcelTax * 0.15;
            const automatedYear3 = totalExcelTax * 0.12;
            const npvAutomated = this._npv(discountRate, [automatedYear1, automatedYear2, automatedYear3]);
            const npvSavings = npvExcel - npvAutomated;

            // FTE equivalents
            const totalHoursWasted = maintenanceHours + (auditHoursQtr * 4);
            const fteEquivalents = (totalHoursWasted / 2080).toFixed(1);

            // Risk score
            const riskScore = Math.min(100, Math.round(
                (Math.min(sheets, 50) / 50 * 30) + (Math.min(annualErrors, 20) / 20 * 35) +
                (Math.min(hoursWeek, 40) / 40 * 20) + (15 * (1 - Math.min(auditHoursQtr, 80) / 80))
            ));

            // Cost breakdown
            const costBreakdown = [
                { label: 'Maintenance', value: annualMaintenance },
                { label: 'Error Remediation', value: annualErrorCost },
                { label: 'Audit Prep', value: annualAuditCost },
                { label: 'Opportunity Cost', value: opportunityCost }
            ];

            // 3-year projection
            const projection = [];
            for (let yr = 1; yr <= 3; yr++) {
                const growthFactor = Math.pow(1.10, yr - 1);
                const withExcel = Math.round(totalExcelTax * growthFactor);
                const withAuto = yr === 1 ? automatedYear1 : yr === 2 ? automatedYear2 : automatedYear3;
                projection.push({ year: yr, withExcel, withAutomation: Math.round(withAuto), savings: Math.round(withExcel - withAuto) });
            }

            // Charts
            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    // Stacked bar: cost breakdown
                    const colors = ['rgba(59,130,246,0.7)', 'rgba(239,68,68,0.7)', 'rgba(245,158,11,0.7)', 'rgba(168,85,247,0.7)'];
                    this.chartBar = window.ChartHelpers.renderBarChart(
                        'excelCostBarChart', ['Annual Excel Tax'],
                        costBreakdown.map((c, i) => ({ label: c.label, data: [c.value], backgroundColor: colors[i] })),
                        this.chartBar, { stacked: true, title: 'Annual Cost Breakdown' }
                    );
                    // Line: 3-year projection
                    this.chartLine = window.ChartHelpers.renderLineChart(
                        'excelCostLineChart', ['Year 1', 'Year 2', 'Year 3'],
                        [
                            { label: 'With Excel', data: projection.map(p => p.withExcel), borderColor: '#EF4444' },
                            { label: 'With Automation', data: projection.map(p => p.withAutomation), borderColor: '#22C55E' }
                        ],
                        this.chartLine, { title: '3-Year Cost Projection' }
                    );
                }
            });

            this.result = {
                annualMaintenance, annualErrorCost, annualAuditCost, opportunityCost,
                totalExcelTax, breakEvenMonths, monthlySavings: Math.round(monthlySavings),
                npvExcel: Math.round(npvExcel), npvAutomated: Math.round(npvAutomated), npvSavings: Math.round(npvSavings),
                fteEquivalents, annualErrors, riskScore,
                riskLevel: riskScore >= 70 ? 'CRITICAL' : riskScore >= 40 ? 'ELEVATED' : 'MODERATE',
                costBreakdown, projection,
                threeYearExcel: projection.reduce((s, p) => s + p.withExcel, 0),
                threeYearAutomation: projection.reduce((s, p) => s + p.withAutomation, 0)
            };

            if (window.StorageHelpers) window.StorageHelpers.save('excelFactoryCost', this.result);
        },

        _npv(rate, cashflows) {
            return cashflows.reduce((sum, cf, i) => sum + cf / Math.pow(1 + rate, i + 1), 0);
        },

        formatCurrency(value) {
            const v = Math.abs(value);
            if (v >= 1e6) return '$' + (value / 1e6).toFixed(1) + 'M';
            if (v >= 1e3) return '$' + (value / 1e3).toFixed(0) + 'K';
            return '$' + value.toFixed(0);
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const history = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('excelFactoryCost') : [];
            const trend = history.length > 1 ? `Previous tax: ${this.formatCurrency(history[history.length - 2].totalExcelTax)} -> Now: ${this.formatCurrency(r.totalExcelTax)}` : 'First assessment';

            return `You are an operational efficiency consultant. Analyze this Excel Factory cost with NPV analysis.

EXCEL FACTORY PROFILE:
- Spreadsheets: ${this.inputs.numCriticalSpreadsheets} | Weekly Hours: ${this.inputs.avgHoursPerWeek} | Rate: $${this.inputs.hourlyCost}/hr
- Errors/Qtr: ${this.inputs.errorsPerQuarter} at ${this.formatCurrency(Number(this.inputs.avgCostPerError))} each
- FTEs tied up: ${this.inputs.fteCount} | Market rate gap: $${this.inputs.marketRate - this.inputs.hourlyCost}/hr

ANNUAL COSTS:
- Maintenance: ${this.formatCurrency(r.annualMaintenance)}
- Errors: ${this.formatCurrency(r.annualErrorCost)} (${r.annualErrors}/year)
- Audit: ${this.formatCurrency(r.annualAuditCost)}
- Opportunity: ${this.formatCurrency(r.opportunityCost)}
- TOTAL EXCEL TAX: ${this.formatCurrency(r.totalExcelTax)}

NPV ANALYSIS (${this.inputs.discountRate}% discount, 3 years):
- NPV Excel path: ${this.formatCurrency(r.npvExcel)}
- NPV Automation path: ${this.formatCurrency(r.npvAutomated)}
- NPV SAVINGS: ${this.formatCurrency(r.npvSavings)}
- Break-even: ${r.breakEvenMonths ? r.breakEvenMonths + ' months' : 'N/A'}
- Risk Score: ${r.riskScore}/100 (${r.riskLevel})
TREND: ${trend}

Provide:
1. Executive summary with NPV-backed financial case for automation
2. Prioritized automation roadmap (which spreadsheets first)
3. Technology recommendations (low-code, databases, BI tools)
4. Change management plan for transitioning teams
5. Quick wins achievable in 30 days
6. 3-year ROI narrative for board presentation`;
        }
    }));
});
