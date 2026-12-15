document.addEventListener('alpine:init', () => {
    Alpine.data('guardrailsBuilderComponent', () => ({
        gates: [
            { id: 1, name: 'Security Review', currentWaitDays: 5, frequency: 'per-release', whatItChecks: 'Vulnerability scanning, dependency audit, OWASP compliance', teamSize: 8, teamHourly: 95 },
            { id: 2, name: 'Architecture Board', currentWaitDays: 10, frequency: 'monthly', whatItChecks: 'Design patterns, scalability review, tech stack approval', teamSize: 6, teamHourly: 110 },
            { id: 3, name: 'Change Advisory Board', currentWaitDays: 7, frequency: 'weekly', whatItChecks: 'Production change risk assessment, rollback plans', teamSize: 10, teamHourly: 90 },
            { id: 4, name: 'Compliance Sign-off', currentWaitDays: 14, frequency: 'per-release', whatItChecks: 'Regulatory requirements, audit trail, data handling', teamSize: 5, teamHourly: 100 }
        ],
        frequencyOptions: ['weekly', 'monthly', 'per-release'],
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        addGate() {
            if (this.gates.length >= 8) return;
            this.gates.push({ id: Date.now(), name: 'New Gate', currentWaitDays: 3, frequency: 'per-release', whatItChecks: '', teamSize: 5, teamHourly: 85 });
        },
        removeGate(id) {
            if (this.gates.length <= 1) return;
            this.gates = this.gates.filter(g => g.id !== id);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('guardrails', 'forge');
            Alpine.store('gamification').trackCalculation('Guardrails Automation');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        _freqPerYear(freq) {
            if (freq === 'weekly') return 52;
            if (freq === 'monthly') return 12;
            return 24; // per-release ~ biweekly
        },

        _suggestAutomation(gate) {
            const checks = (gate.whatItChecks || '').toLowerCase();
            const name = (gate.name || '').toLowerCase();
            if (checks.includes('vulnerab') || checks.includes('security') || checks.includes('owasp') || name.includes('security'))
                return { type: 'Automated Scan', tool: 'Snyk/SonarQube/Trivy CI pipeline', reduction: 0.85 };
            if (checks.includes('architect') || checks.includes('design') || checks.includes('scalab') || name.includes('architect'))
                return { type: 'ADR + Peer Review', tool: 'Architecture Decision Records + async review', reduction: 0.60 };
            if (checks.includes('change') || checks.includes('production') || checks.includes('rollback') || name.includes('cab') || name.includes('change'))
                return { type: 'Policy-as-Code', tool: 'OPA/Gatekeeper + canary deployments', reduction: 0.75 };
            if (checks.includes('compliance') || checks.includes('regulat') || checks.includes('audit') || name.includes('compliance'))
                return { type: 'Compliance-as-Code', tool: 'Chef InSpec / HashiCorp Sentinel', reduction: 0.50 };
            if (checks.includes('test') || checks.includes('qa') || name.includes('test'))
                return { type: 'Automated QA', tool: 'CI test suites + quality gates', reduction: 0.80 };
            return { type: 'Self-Service Checklist', tool: 'Self-certify + random audit', reduction: 0.50 };
        },

        runMath() {
            const gateResults = this.gates.map(g => {
                const waitDays = parseFloat(g.currentWaitDays) || 0;
                const freqPerYear = this._freqPerYear(g.frequency);
                const teamSize = parseInt(g.teamSize) || 5;
                const teamHourly = Number(g.teamHourly);

                // annual_wait = days x freq_per_year
                const annualWait = waitDays * freqPerYear;

                // automation suggestion
                const automation = this._suggestAutomation(g);
                const reducedWait = Math.round(waitDays * (1 - automation.reduction) * 10) / 10;
                const annualSavedDays = Math.round((waitDays - reducedWait) * freqPerYear * 10) / 10;

                // cost_of_waiting = wait_days x 8hrs x team_hourly x team_size
                const costOfWaiting = annualWait * 8 * teamHourly * teamSize;
                const savings = annualSavedDays * 8 * teamHourly * teamSize;

                // velocity_recovery = saved / current
                const velocityRecovery = annualWait > 0 ? Math.round((annualSavedDays / annualWait) * 100) : 0;

                // ROI for sorting
                const roi = savings;

                return {
                    name: g.name, currentWaitDays: waitDays, frequency: g.frequency,
                    freqPerYear, annualWait, automation, reducedWait,
                    annualSavedDays, costOfWaiting: Math.round(costOfWaiting),
                    savings: Math.round(savings), velocityRecovery, roi, teamSize, teamHourly
                };
            });

            const totalCurrentWait = gateResults.reduce((a, g) => a + g.annualWait, 0);
            const totalSaved = gateResults.reduce((a, g) => a + g.annualSavedDays, 0);
            const totalCostOfWaiting = gateResults.reduce((a, g) => a + g.costOfWaiting, 0);
            const totalSavings = gateResults.reduce((a, g) => a + g.savings, 0);
            const overallReduction = totalCurrentWait > 0 ? Math.round((totalSaved / totalCurrentWait) * 100) : 0;

            // Phased roadmap sorted by ROI (quick wins first)
            const sortedByROI = [...gateResults].sort((a, b) => b.roi - a.roi);
            const roadmap = sortedByROI.map((g, i) => {
                let phase, weeks;
                if (i === 0) { phase = 'Phase 1: Quick Win'; weeks = '1-4'; }
                else if (i <= 2) { phase = 'Phase 2: Core Automation'; weeks = '5-12'; }
                else { phase = 'Phase 3: Full Pipeline'; weeks = '13-20'; }
                return { ...g, phase, weeks };
            });

            // Horizontal bar chart
            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    const labels = gateResults.map(g => g.name);
                    const datasets = [
                        { label: 'Current Wait (days/yr)', data: gateResults.map(g => g.annualWait), backgroundColor: 'rgba(239,68,68,0.7)' },
                        { label: 'After Automation (days/yr)', data: gateResults.map(g => g.annualWait - g.annualSavedDays), backgroundColor: 'rgba(34,197,94,0.7)' }
                    ];
                    this.chartInstance = window.ChartHelpers.renderBarChart(
                        'guardrailsChart', labels, datasets, this.chartInstance,
                        { horizontal: true, title: 'Annual Wait Days: Current vs Automated' }
                    );
                }
            });

            this.result = {
                gateResults, totalCurrentWait: Math.round(totalCurrentWait),
                totalSaved: Math.round(totalSaved), totalAfter: Math.round(totalCurrentWait - totalSaved),
                overallReduction, totalCostOfWaiting, totalSavings, roadmap
            };

            if (window.StorageHelpers) window.StorageHelpers.save('guardrailsBuilder', this.result);
        },

        formatCurrency(v) {
            const a = Math.abs(v);
            if (a >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
            if (a >= 1e3) return '$' + (v / 1e3).toFixed(0) + 'K';
            return '$' + v;
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const gateData = r.gateResults.map(g =>
                `${g.name}: ${g.currentWaitDays}d wait x ${g.freqPerYear}/yr = ${g.annualWait}d/yr | Cost: ${this.formatCurrency(g.costOfWaiting)} | Automation: ${g.automation.type} -> saves ${g.annualSavedDays}d (${this.formatCurrency(g.savings)}) | Velocity +${g.velocityRecovery}%`
            ).join('\n');

            const roadmapText = r.roadmap.map(g => `${g.phase} (Wk ${g.weeks}): "${g.name}" via ${g.automation.type} [ROI: ${this.formatCurrency(g.savings)}/yr]`).join('\n');

            const history = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('guardrailsBuilder') : [];
            const trend = history.length > 1 ? `Previous wait: ${history[history.length - 2].totalCurrentWait}d -> Now: ${r.totalCurrentWait}d` : 'First assessment';

            return `Guardrails Automation Analysis with ROI:

Gates:
${gateData}

Summary:
- Total Annual Wait: ${r.totalCurrentWait} days -> ${r.totalAfter} days (${r.overallReduction}% reduction)
- Total Cost of Waiting: ${this.formatCurrency(r.totalCostOfWaiting)}/yr
- Total Projected Savings: ${this.formatCurrency(r.totalSavings)}/yr
- Trend: ${trend}

Phased Automation Roadmap (by ROI):
${roadmapText}

Generate a phased automation plan with:
1. Detailed implementation steps per gate with tool selection criteria
2. Risk assessment: which gates need human judgment vs full automation
3. Change management strategy for stakeholder buy-in
4. Metrics to prove automated gates outperform manual ones
5. Fallback and escalation procedures for ambiguous results`;
        }
    }));
});
