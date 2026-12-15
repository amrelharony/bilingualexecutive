document.addEventListener('alpine:init', () => {
    Alpine.data('charterBuilderComponent', () => ({
        charter: {
            pilotName: 'AI-Powered Customer Onboarding',
            problemStatement: 'Current customer onboarding takes 14 days on average with a 23% abandonment rate. Manual identity verification and document processing create bottlenecks that frustrate customers and burden operations teams.',
            successMetrics: [
                { id: 1, metric: 'Onboarding Completion Time', target: 'Reduce from 14 days to 3 days' },
                { id: 2, metric: 'Abandonment Rate', target: 'Reduce from 23% to under 10%' },
                { id: 3, metric: 'Customer Satisfaction (NPS)', target: 'Increase from 32 to 50+' }
            ],
            teamComposition: ['Product Owner', 'Tech Lead', 'Full-Stack Developer', 'Data Engineer', 'UX Designer'],
            timeline: 12,
            budget: 250000,
            governanceModel: 'Lightweight Agile',
            scalingCriteria: 'Pilot succeeds if all three success metrics are met within the 12-week window. Scale to all customer segments upon hitting targets.',
            killCriteria: 'Kill the pilot if: (1) Onboarding time does not improve by at least 30% by Week 6, (2) Customer complaints increase by more than 15%.'
        },
        roleOptions: [
            'Executive Sponsor', 'Product Owner', 'Tech Lead', 'Full-Stack Developer',
            'Backend Developer', 'Frontend Developer', 'Data Engineer', 'Data Scientist',
            'UX Designer', 'QA Engineer', 'DevOps Engineer', 'Scrum Master',
            'Business Analyst', 'Change Manager', 'Security Specialist'
        ],
        governanceOptions: ['Lightweight Agile', 'Steering Committee', 'Dual-Track (Discovery + Delivery)', 'OKR-Governed', 'Stage-Gate'],
        selectedRole: '',
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        addMetric() {
            if (this.charter.successMetrics.length >= 6) return;
            this.charter.successMetrics.push({ id: Date.now(), metric: '', target: '' });
        },
        removeMetric(id) {
            if (this.charter.successMetrics.length <= 1) return;
            this.charter.successMetrics = this.charter.successMetrics.filter(m => m.id !== id);
        },
        addRole() {
            if (!this.selectedRole || this.charter.teamComposition.includes(this.selectedRole)) return;
            this.charter.teamComposition.push(this.selectedRole);
            this.selectedRole = '';
        },
        removeRole(role) {
            this.charter.teamComposition = this.charter.teamComposition.filter(r => r !== role);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('charter', 'forge');
            Alpine.store('gamification').trackCalculation('Lighthouse Charter');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const c = this.charter;
            const timeline = Number(c.timeline);
            const budget = parseFloat(c.budget) || 0;
            const team = c.teamComposition;

            // --- Weighted completeness ---
            const weights = { problem: 0.20, metrics: 0.20, team: 0.15, timeline: 0.10, budget: 0.10, governance: 0.10, scaling: 0.10, kill: 0.05 };
            const scores = {
                problem: c.problemStatement.trim().length > 20 ? 1 : 0,
                metrics: (c.successMetrics.length >= 2 && c.successMetrics.every(m => m.metric && m.target)) ? 1 : c.successMetrics.filter(m => m.metric && m.target).length / Math.max(c.successMetrics.length, 1),
                team: Math.min(team.length / 4, 1),
                timeline: timeline > 0 ? 1 : 0,
                budget: budget > 0 ? 1 : 0,
                governance: c.governanceModel ? 1 : 0,
                scaling: c.scalingCriteria.trim().length > 10 ? 1 : 0,
                kill: c.killCriteria.trim().length > 10 ? 1 : 0
            };
            const completeness = Math.round(Object.keys(weights).reduce((s, k) => s + scores[k] * weights[k], 0) * 100);

            // --- Team adequacy (0-1) ---
            const essentialRoles = ['Product Owner', 'Tech Lead', 'Executive Sponsor'];
            const missingEssential = essentialRoles.filter(r => !team.includes(r));
            const hasDesign = team.some(r => r.includes('UX') || r.includes('Design'));
            const hasQA = team.some(r => r.includes('QA') || r.includes('Test'));
            const teamAdequacy = Math.max(0, 1 - (missingEssential.length * 0.2) - (!hasDesign ? 0.1 : 0) - (!hasQA ? 0.1 : 0));

            const teamWarnings = [];
            if (missingEssential.length > 0) teamWarnings.push(`Missing: ${missingEssential.join(', ')}`);
            if (!hasDesign) teamWarnings.push('No UX/Design role');
            if (!hasQA) teamWarnings.push('No QA role');
            if (team.length < 3) teamWarnings.push('Team too small (min 3-4)');
            if (team.length > 8) teamWarnings.push('Team too large for a pilot');

            // --- Cost per week ---
            const costPerWeek = budget > 0 && timeline > 0 ? Math.round(budget / timeline) : 0;

            // --- Timeline factor (0-1) ---
            const timelineFactor = timeline >= 6 && timeline <= 16 ? 1 : timeline < 6 ? 0.7 : 0.6;

            // --- Readiness score ---
            const readinessScore = Math.round(completeness * teamAdequacy * timelineFactor);

            // --- Auto-generate milestones per 4-week phase ---
            const milestones = [];
            const phaseNames = ['Discovery & Setup', 'Build MVP', 'Pilot Launch', 'Scale Decision'];
            const numPhases = Math.max(1, Math.ceil(timeline / 4));
            for (let i = 0; i < numPhases && i < phaseNames.length; i++) {
                milestones.push({ week: Math.min((i + 1) * 4, timeline), name: phaseNames[i] });
            }
            if (milestones[milestones.length - 1].week < timeline) {
                milestones.push({ week: timeline, name: 'Final Review' });
            }

            // --- Chart: section scores bar ---
            const sectionLabels = ['Problem', 'Metrics', 'Team', 'Timeline', 'Budget', 'Governance', 'Scaling', 'Kill'];
            const sectionValues = Object.keys(weights).map(k => Math.round(scores[k] * 100));
            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderBarChart(
                        'charterChart', sectionLabels,
                        [{ label: 'Section Score %', data: sectionValues, backgroundColor: 'rgba(59,130,246,0.7)' }],
                        this.chartInstance, { title: 'Charter Section Completeness' }
                    );
                }
            });

            this.result = {
                pilotName: c.pilotName, completeness, teamAdequacy: Math.round(teamAdequacy * 100),
                timelineFactor: Math.round(timelineFactor * 100), readinessScore,
                readinessLabel: readinessScore >= 70 ? 'READY FOR REVIEW' : readinessScore >= 40 ? 'DRAFT' : 'INCOMPLETE',
                readinessColor: readinessScore >= 70 ? 'text-green-400' : readinessScore >= 40 ? 'text-yellow-400' : 'text-red-500',
                costPerWeek, milestones, teamWarnings,
                timeline, budget, governanceModel: c.governanceModel,
                team, teamSize: team.length,
                metrics: c.successMetrics, scalingCriteria: c.scalingCriteria, killCriteria: c.killCriteria,
                sectionScores: Object.fromEntries(sectionLabels.map((l, i) => [l, sectionValues[i]]))
            };

            if (window.StorageHelpers) window.StorageHelpers.save('charterBuilder', this.result);
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const metricsStr = r.metrics.filter(m => m.metric && m.target).map(m => `- ${m.metric}: ${m.target}`).join('\n');
            const history = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('charterBuilder') : [];
            const trend = history.length > 1 ? `Previous readiness: ${history[history.length - 2].readinessScore}% -> Current: ${r.readinessScore}%` : 'First assessment';

            return `Lighthouse Pilot Charter - Executive Pitch Request:

Pilot: ${r.pilotName}
Problem: ${this.charter.problemStatement}

Success Metrics:
${metricsStr}

Team: ${r.team.join(', ')} (${r.teamSize} people)
Timeline: ${r.timeline} weeks | Cost/week: $${r.costPerWeek.toLocaleString()}
Budget: $${r.budget.toLocaleString()}
Governance: ${r.governanceModel}

READINESS SCORE: ${r.readinessScore}% (${r.readinessLabel})
  Completeness: ${r.completeness}% | Team Adequacy: ${r.teamAdequacy}% | Timeline Factor: ${r.timelineFactor}%
TREND: ${trend}

Milestones: ${r.milestones.map(m => `Week ${m.week}: ${m.name}`).join(' | ')}
${r.teamWarnings.length > 0 ? 'Warnings: ' + r.teamWarnings.join('; ') : ''}

Generate:
1. A 2-minute executive pitch script for senior leadership
2. One-page executive summary for a steering committee deck
3. Top 5 risk register with likelihood, impact, and mitigation
4. Stakeholder communication plan
5. Recommended Phase 2 scope if pilot succeeds`;
        }
    }));
});
