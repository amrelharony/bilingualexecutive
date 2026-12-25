document.addEventListener('alpine:init', () => {
    Alpine.data('turnaroundPlannerComponent', () => ({
        inputs: {
            painPoint: '',
            budget: 500000,
            teamSize: 10,
            execSupport: 3
        },
        result: null,
        loading: false,
        chartInstance: null,
        calculationTimer: null,

        calculate() {
            Alpine.store('gamification').trackToolUse('turnaround', 'forge');
            Alpine.store('gamification').trackCalculation('Turnaround Planner');
            if (!this.inputs.painPoint) return _toast('Describe the pain point.', 'warning');
            this.clearReport();
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const i = this.inputs;
            const budget = Number(i.budget);
            if (i.budget == null || i.budget === '' || !Number.isFinite(budget) || budget < 0) {
                this.result = null;
                return;
            }
            const teamSize = parseInt(i.teamSize, 10) || 10;
            const execSupport = parseInt(i.execSupport, 10) || 3;

            // 3 phases with 20/30/50 budget split
            const diagnoseBudget = Math.round(budget * 0.20);
            const pilotBudget = Math.round(budget * 0.30);
            const scaleBudget = Math.round(budget * 0.50);

            // Risk factor = (6 - exec_support) / 5
            const riskFactor = (6 - execSupport) / 5;

            // Team factor: larger teams have more inertia but more capacity
            const teamFactor = teamSize >= 8 ? 1.0 : teamSize >= 5 ? 0.85 : 0.7;

            // success_probability = 0.7 * (1 - risk_factor) * team_factor
            const successProbability = Math.round(0.7 * (1 - riskFactor) * teamFactor * 100);

            // Quick wins from pain keywords
            const painLower = i.painPoint.toLowerCase();
            const quickWins = [];
            if (painLower.includes('slow') || painLower.includes('speed') || painLower.includes('velocity')) {
                quickWins.push('Eliminate top 3 approval bottlenecks in the first week');
                quickWins.push('Introduce daily 15-min standups with blockers-only agenda');
            }
            if (painLower.includes('quality') || painLower.includes('bug') || painLower.includes('defect')) {
                quickWins.push('Implement mandatory code review for all production changes');
                quickWins.push('Set up automated regression test suite for critical paths');
            }
            if (painLower.includes('cost') || painLower.includes('budget') || painLower.includes('expensive')) {
                quickWins.push('Audit top 5 cost centers and cut discretionary spend by 15%');
                quickWins.push('Renegotiate top 3 vendor contracts with 90-day ultimatum');
            }
            if (painLower.includes('team') || painLower.includes('morale') || painLower.includes('culture')) {
                quickWins.push('Launch anonymous pulse survey within 48 hours');
                quickWins.push('Schedule 1:1 skip-level meetings with every team member');
            }
            if (painLower.includes('customer') || painLower.includes('churn') || painLower.includes('satisfaction')) {
                quickWins.push('Call top 10 at-risk customers personally this week');
                quickWins.push('Create a customer war room with daily NPS tracking');
            }
            if (quickWins.length === 0) {
                quickWins.push('Map all stakeholders and identify top 3 blockers by day 3');
                quickWins.push('Deliver a visible improvement within 5 business days to build credibility');
                quickWins.push('Set up a daily metrics dashboard visible to all team members');
            }

            // Auto-generated phases with deliverables, milestones, risks
            const phases = [
                {
                    name: 'Phase 1: Diagnose (Days 1-30)',
                    budget: diagnoseBudget,
                    team: Math.max(2, Math.round(teamSize * 0.3)),
                    deliverables: [
                        'Stakeholder interview report (min 10 interviews)',
                        'Current-state process map with pain points highlighted',
                        'Root cause analysis document (5 Whys + Fishbone)',
                        'Quick wins execution tracker',
                        'Competitive benchmark summary'
                    ],
                    milestones: [
                        'Day 7: Stakeholder map complete',
                        'Day 14: Root cause analysis delivered',
                        'Day 21: Quick wins executed (min 3)',
                        'Day 30: Diagnosis report to exec sponsor'
                    ],
                    risks: [
                        'Stakeholder unavailability -> Pre-schedule all interviews in week 1',
                        'Data gaps -> Identify proxy metrics by day 10',
                        'Scope creep -> Lock diagnosis boundary document on day 3'
                    ]
                },
                {
                    name: 'Phase 2: Pilot (Days 31-60)',
                    budget: pilotBudget,
                    team: Math.round(teamSize * 0.5),
                    deliverables: [
                        'Pilot design document with success/failure criteria',
                        'MVP solution implementation',
                        'Pilot results report with statistical significance',
                        'Go/No-Go recommendation with supporting data',
                        'Lessons learned document'
                    ],
                    milestones: [
                        'Day 35: Pilot design approved by sponsor',
                        'Day 42: Pilot launched with selected cohort',
                        'Day 50: Mid-pilot review and adjustments',
                        'Day 60: Final pilot results + Go/No-Go decision'
                    ],
                    risks: [
                        'Pilot too small to prove value -> Min 20% of affected population',
                        'Resistance from pilot group -> Co-design solution with them',
                        'Exec loses interest -> Weekly 5-min standup with sponsor'
                    ]
                },
                {
                    name: 'Phase 3: Scale (Days 61-90)',
                    budget: scaleBudget,
                    team: teamSize,
                    deliverables: [
                        'Refined solution based on pilot learnings',
                        'Training materials and change management toolkit',
                        'Phased rollout plan (3 waves)',
                        'Metrics dashboard for ongoing monitoring',
                        'BAU handover runbook with escalation procedures'
                    ],
                    milestones: [
                        'Day 65: Refined solution signed off',
                        'Day 72: Wave 1 rollout complete',
                        'Day 80: Wave 2 rollout complete',
                        'Day 90: Full rollout + retrospective + BAU handover'
                    ],
                    risks: [
                        'Pilot results don\'t replicate at scale -> Build feedback loops per wave',
                        'Training bottleneck -> Use train-the-trainer model',
                        'Budget overrun -> Hold 10% contingency in scale phase'
                    ]
                }
            ];

            let riskLabel = 'MODERATE', riskColor = 'text-yellow-400';
            if (riskFactor >= 0.7) { riskLabel = 'CRITICAL'; riskColor = 'text-red-500'; }
            else if (riskFactor >= 0.5) { riskLabel = 'HIGH'; riskColor = 'text-orange-400'; }
            else if (riskFactor < 0.3) { riskLabel = 'LOW'; riskColor = 'text-green-400'; }

            this.result = {
                painPoint: i.painPoint, budget, teamSize, execSupport,
                riskFactor: riskFactor.toFixed(2), riskLabel, riskColor,
                teamFactor, successProbability,
                phases, quickWins,
                dailyBurn: Math.round(budget / 90),
                weeklyBurn: Math.round(budget / 13)
            };

            this.renderChart();
            this.saveState();
        },

        renderChart() {
            if (!this.result || typeof window.ChartHelpers === 'undefined') return;
            this.$nextTick(() => {
                const el = this.$refs.turnaroundChart;
                if (!el || !this.result) return;
                Alpine.raw(this.chartInstance)?.destroy();
                const phases = this.result.phases;
                this.chartInstance = window.ChartHelpers.bar(el, {
                    labels: phases.map(p => p.name.split(':')[0].replace('Phase ', 'P')),
                    datasets: [
                        { label: 'Budget ($)', data: phases.map(p => p.budget), backgroundColor: 'rgba(99,102,241,0.7)' },
                        { label: 'Team Size', data: phases.map(p => p.team), backgroundColor: 'rgba(34,197,94,0.7)', yAxisID: 'y1' }
                    ],
                    options: {
                        scales: {
                            y: { position: 'left', title: { display: true, text: 'Budget ($)' } },
                            y1: { position: 'right', title: { display: true, text: 'Team' }, grid: { drawOnChartArea: false } }
                        }
                    }
                });
            });
        },

        saveState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            window.StorageHelpers.save('forge_turnaround', { inputs: this.inputs, result: this.result, ts: Date.now() });
        },

        loadState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            const saved = window.StorageHelpers.loadLatest('forge_turnaround');
            if (saved && saved.inputs) {
                this.inputs = { ...this.inputs, ...saved.inputs };
                this.result = saved.result;
                if (this.result) this.renderChart();
                _toast('Previous turnaround plan restored.', 'success');
            }
        },

        generatePrompt() {
            if (!this.result) return 'Generate plan first.';
            const r = this.result;
            const phaseText = r.phases.map(p =>
                `### ${p.name} (Budget: $${p.budget.toLocaleString()}, Team: ${p.team})
Deliverables: ${p.deliverables.join('; ')}
Milestones: ${p.milestones.join('; ')}
Risks: ${p.risks.join('; ')}`
            ).join('\n\n');

            return `ACT AS: A Turnaround Specialist writing a weekly stakeholder update.

## 90-DAY TURNAROUND PLAN
- **Pain Point:** "${r.painPoint}"
- **Total Budget:** $${r.budget.toLocaleString()} ($${r.dailyBurn.toLocaleString()}/day, $${r.weeklyBurn.toLocaleString()}/week)
- **Team Size:** ${r.teamSize} | **Team Factor:** ${r.teamFactor}
- **Executive Support:** ${r.execSupport}/5
- **Risk Factor:** ${r.riskFactor} (${r.riskLabel})
- **Success Probability:** ${r.successProbability}%

## QUICK WINS (Week 1)
${r.quickWins.map((w, i) => `${i + 1}. ${w}`).join('\n')}

## PHASED PLAN
${phaseText}

## WEEKLY STAKEHOLDER UPDATE
Write a comprehensive weekly stakeholder update email that includes:
1. **Executive Summary** - 3 bullet points max, red/amber/green status
2. **Progress vs Plan** - What was planned this week vs what was delivered
3. **Quick Wins Delivered** - Tangible improvements stakeholders can see
4. **Risks & Mitigations** - Current risk level (${r.riskLabel}) and what is being done
5. **Budget Burn Rate** - $${r.weeklyBurn.toLocaleString()}/week, any variance from plan
6. **Next Week Preview** - What stakeholders should expect
7. **Ask of Leadership** - One specific thing you need from exec sponsor (support level: ${r.execSupport}/5)
8. **Success Metric Spotlight** - One KPI that proves momentum (current probability: ${r.successProbability}%)

TONE: Urgent but methodical. Think military mission briefing meets management consulting.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
            }
        },

        clearReport() {
            clearTimeout(this.calculationTimer);
            this.calculationTimer = null;
            this.loading = false;
            // Chart.js keys its animation queue by the original instance.
            Alpine.raw(this.chartInstance)?.destroy();
            this.chartInstance = null;
            this.result = null;
        },

        reset() {
            this.clearReport();
            window.StorageHelpers?.clear('forge_turnaround');
            this.inputs = { painPoint: '', budget: 500000, teamSize: 10, execSupport: 3 };
        }
    }));
});
