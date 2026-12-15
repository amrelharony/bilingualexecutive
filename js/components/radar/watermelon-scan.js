document.addEventListener('alpine:init', () => {
    Alpine.data('watermelonScanComponent', () => ({
        projects: [
            { name: 'Core Banking Migration', reportedStatus: 'Green', scheduleSlip: 12, budgetVariance: 8, teamMorale: 3, defectRate: 3, budget: 5000 },
            { name: 'Mobile App Relaunch', reportedStatus: 'Green', scheduleSlip: 5, budgetVariance: 3, teamMorale: 4, defectRate: 2, budget: 2000 },
            { name: 'Regulatory Compliance', reportedStatus: 'Amber', scheduleSlip: 20, budgetVariance: 15, teamMorale: 2, defectRate: 4, budget: 3000 },
            { name: 'Data Warehouse Upgrade', reportedStatus: 'Green', scheduleSlip: 0, budgetVariance: 2, teamMorale: 4, defectRate: 1, budget: 1500 },
            { name: 'Payment Gateway', reportedStatus: 'Red', scheduleSlip: 30, budgetVariance: 25, teamMorale: 2, defectRate: 5, budget: 4000 }
        ],
        result: null,
        loading: false,
        chartInstance: null,
        history: [],

        init() {
            this.history = window.StorageHelpers.load('watermelonscan');
        },

        get historyTrend() {
            const trend = window.StorageHelpers.getTrend(this.history, 'honestyScore', 'watermelonscan');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('watermelonscan', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const analyzed = this.projects.map(p => {
                const slip = Math.max(0, parseInt(p.scheduleSlip) || 0);
                const budgetVar = Math.max(0, parseFloat(p.budgetVariance) || 0);
                const morale = Math.max(1, Math.min(5, parseInt(p.teamMorale) || 3));
                const defects = Math.max(1, Math.min(5, parseInt(p.defectRate) || 2));
                const inputBudget = parseFloat(p.budget);
                const budget = Math.max(0, Number.isFinite(inputBudget) ? inputBudget : 1000);

                // Reality sub-scores (0-100 each)
                const scheduleScore = Math.max(0, 100 - (slip * 3.33));
                const budgetScore = Math.max(0, 100 - (budgetVar * 3.33));
                const moraleScore = (morale - 1) * 25;
                const defectScore = (5 - defects) * 25;
                const realityScore = Math.round((scheduleScore + budgetScore + moraleScore + defectScore) / 4);

                // Status to numeric: Green=3, Amber=2, Red=1
                const statusNum = p.reportedStatus === 'Green' ? 3 : p.reportedStatus === 'Amber' ? 2 : 1;
                const reportedScore = p.reportedStatus === 'Green' ? 90 : p.reportedStatus === 'Amber' ? 50 : 20;

                // Mismatch severity: incorporates project budget
                const rawMismatch = reportedScore - realityScore;
                const mismatchSeverity = Math.round(Math.max(0, Math.abs(rawMismatch) - 25) * (budget / 1000) * 10) / 10;

                // Detection confidence: more reality-check mismatches = higher confidence it's a watermelon
                const realityChecks = [
                    slip > 10 && p.reportedStatus === 'Green',
                    budgetVar > 10 && p.reportedStatus === 'Green',
                    morale <= 2 && p.reportedStatus !== 'Red',
                    defects >= 4 && p.reportedStatus !== 'Red'
                ];
                const mismatchCount = realityChecks.filter(Boolean).length;
                const detectionConfidence = Math.round((mismatchCount / 4) * 100);

                const isWatermelon = rawMismatch > 25;
                const isOverCautious = rawMismatch < -25;
                let classification, classColor;
                if (isWatermelon) { classification = 'WATERMELON'; classColor = 'text-red-400'; }
                else if (isOverCautious) { classification = 'OVER-CAUTIOUS'; classColor = 'text-blue-400'; }
                else { classification = 'HONEST'; classColor = 'text-green-400'; }

                return {
                    name: p.name, reportedStatus: p.reportedStatus, budget,
                    scheduleSlip: slip, budgetVariance: budgetVar, teamMorale: morale, defectRate: defects,
                    reportedScore, realityScore, rawMismatch, mismatchSeverity,
                    detectionConfidence, mismatchCount,
                    classification, classColor, isWatermelon,
                    details: { scheduleScore: Math.round(scheduleScore), budgetScore: Math.round(budgetScore), moraleScore: Math.round(moraleScore), defectScore: Math.round(defectScore) }
                };
            });

            const watermelonCount = analyzed.filter(p => p.isWatermelon).length;
            const honestCount = analyzed.filter(p => p.classification === 'HONEST').length;
            const totalProjects = analyzed.length;

            // Org honesty score
            const honestyScore = totalProjects > 0 ? Math.round(honestCount / totalProjects * 100) : 0;

            // Financial risk exposure: sum of all mismatched project budgets
            const financialRiskExposure = analyzed.filter(p => p.isWatermelon).reduce((s, p) => s + p.budget, 0);

            // Total mismatch severity
            const totalMismatchSeverity = Math.round(analyzed.reduce((s, p) => s + p.mismatchSeverity, 0) * 10) / 10;

            let verdict, verdictColor, verdictDescription;
            const overCautious = totalProjects - honestCount - watermelonCount;
            if (!watermelonCount && overCautious) {
                verdict = 'OVER-CAUTIOUS REPORTING'; verdictColor = 'text-yellow-400';
                verdictDescription = overCautious + ' projects report worse health than the evidence suggests.';
            } else if (watermelonCount === 0) {
                verdict = 'TRANSPARENT'; verdictColor = 'text-green-400';
                verdictDescription = 'Status reporting is honest. Leadership sees reality.';
            } else if (watermelonCount <= 2) {
                verdict = 'POCKETS OF DECEPTION'; verdictColor = 'text-yellow-400';
                verdictDescription = 'Some projects are masking problems. The culture may punish bad news.';
            } else {
                verdict = 'WATERMELON FARM'; verdictColor = 'text-red-400';
                verdictDescription = 'Systemic dishonesty in reporting. Leadership is flying blind.';
            }

            if (watermelonCount && overCautious) verdictDescription += ' Another ' + overCautious + ' assessments are over-cautious.';
            const worstOffender = [...analyzed].sort((a, b) => b.mismatchSeverity - a.mismatchSeverity)[0];

            this.result = {
                analyzed, watermelonCount, honestCount, honestyScore, totalProjects,
                financialRiskExposure, totalMismatchSeverity,
                verdict, verdictColor, verdictDescription, worstOffender
            };

            // Render bar chart: reported vs actual health
            const labels = analyzed.map(p => p.name);
            const datasets = [
                { label: 'Reported Health', data: analyzed.map(p => p.reportedScore), color: 'rgba(74, 222, 128, 0.7)' },
                { label: 'Actual Health', data: analyzed.map(p => p.realityScore), color: 'rgba(239, 68, 68, 0.7)' }
            ];
            this.$nextTick(() => {
                this.chartInstance = window.ChartHelpers.renderBarChart(
                    'watermelonChart', labels, datasets, this.chartInstance,
                    { horizontal: false, yMax: 100 }
                );
            });

            window.StorageHelpers.save('watermelonscan', this.result, 10);
            this.history = window.StorageHelpers.load('watermelonscan');
        },

        generatePrompt() {
            if (!this.result) return 'Run the analysis first.';
            const r = this.result;
            const projectLines = r.analyzed.map(p =>
                `- ${p.name}: Reported=${p.reportedStatus} (${p.reportedScore}) | Reality=${p.realityScore}/100 | Mismatch Severity=${p.mismatchSeverity} | Detection Confidence=${p.detectionConfidence}% (${p.mismatchCount}/4 checks) | Budget=$${p.budget}K | ${p.classification}`
            ).join('\n');
            const wo = r.worstOffender;

            return `ACT AS: A PMO transformation consultant specializing in project governance.

## WATERMELON PROJECT SCAN
- **Watermelon Count:** ${r.watermelonCount}/${r.totalProjects} projects
- **Org Honesty Score:** ${r.honestyScore}% (= accurately reported projects / total x 100)
- **Financial Risk Exposure:** $${r.financialRiskExposure}K in misreported project budgets
- **Total Mismatch Severity:** ${r.totalMismatchSeverity}
- **Verdict:** ${r.verdict}
- **Assessment:** ${r.verdictDescription}
${this.historyTrend.label !== 'insufficient' ? `- **Trend:** ${this.historyTrend.arrow} Honesty Score ${this.historyTrend.label}` : ''}

## PROJECT ANALYSIS
${projectLines}

## WORST OFFENDER
**${wo.name}** (Reported: ${wo.reportedStatus}, Reality: ${wo.realityScore}/100, Severity: ${wo.mismatchSeverity}, Budget: $${wo.budget}K, Detection Confidence: ${wo.detectionConfidence}%)
This project was classified as ${wo.classification}. Check the evidence behind any mismatch before attributing a cause.

## MISSION
1. $${r.financialRiskExposure}K is hidden behind green/amber statuses. For each watermelon project, identify the likely root cause (fear culture? incentive misalignment? lack of automated metrics?).
2. **${wo.name}** has a mismatch severity of ${wo.mismatchSeverity} on a $${wo.budget}K budget. Calculate the cost of discovering this problem at month 12 vs month 3.
3. Design a "Truth Dashboard" using automated metrics (CI/CD velocity, burn rate, defect trends) that makes watermelons structurally impossible.
4. Propose 3 cultural interventions that make it safe to report bad news early.

TONE: Direct, governance-focused, culturally aware.`;
        }
    }));
});
