document.addEventListener('alpine:init', () => {
    Alpine.data('safetyPlaybookComponent', () => ({
        painPoints: [
            { id: 'fear_speaking', label: 'Fear of Speaking Up', description: 'Team members withhold ideas due to fear of judgment.', selected: false, impact: 5, effort: 3 },
            { id: 'blame_incidents', label: 'Blame After Incidents', description: 'Post-incident reviews focus on blame, not root causes.', selected: false, impact: 5, effort: 4 },
            { id: 'no_experimentation', label: 'No Experimentation', description: 'Teams avoid new approaches because failure is not tolerated.', selected: false, impact: 4, effort: 3 },
            { id: 'hippo_dominance', label: 'HIPPO Dominance', description: 'Highest Paid Person\'s Opinion suppresses data-driven discourse.', selected: false, impact: 4, effort: 5 },
            { id: 'meeting_silence', label: 'Meeting Silence', description: 'Meetings dominated by a few voices while most stay silent.', selected: false, impact: 3, effort: 2 },
            { id: 'retro_theater', label: 'Retro Theater', description: 'Retros produce action items that are never implemented.', selected: false, impact: 3, effort: 1 },
            { id: 'risk_avoidance', label: 'Risk Avoidance', description: 'Teams over-engineer to prevent any possibility of failure.', selected: false, impact: 4, effort: 4 },
            { id: 'knowledge_hoarding', label: 'Knowledge Hoarding', description: 'Information is siloed; sharing feels risky or unrewarded.', selected: false, impact: 4, effort: 3 }
        ],
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        get selectedCount() {
            return this.painPoints.filter(p => p.selected).length;
        },

        // Intervention map with 4-week phases
        _interventionDB() {
            return {
                fear_speaking: {
                    intervention: 'Anonymous Channels + Round-Robins',
                    costPerWeek: 500,
                    phases: [
                        { weeks: '1-4', action: 'Deploy anonymous tool (Slido/Forms), introduce round-robin meetings', owner: 'Scrum Master' },
                        { weeks: '5-8', action: 'Leader models vulnerability by sharing own mistakes publicly', owner: 'Eng Manager' },
                        { weeks: '9-12', action: 'Track anonymous vs attributed ratio; publish themes and actions', owner: 'Team Lead' }
                    ]
                },
                blame_incidents: {
                    intervention: 'Blameless Post-Mortems',
                    costPerWeek: 800,
                    phases: [
                        { weeks: '1-4', action: 'Adopt blameless template, train facilitators on blameless language', owner: 'Agile Coach' },
                        { weeks: '5-8', action: 'Conduct first blameless post-mortem with leadership observing', owner: 'Incident Commander' },
                        { weeks: '9-12', action: 'Publish Learning Reviews org-wide, track repeat incident rate', owner: 'Eng Manager' }
                    ]
                },
                no_experimentation: {
                    intervention: 'Innovation Budget + Failure Celebration',
                    costPerWeek: 600,
                    phases: [
                        { weeks: '1-4', action: 'Allocate 10% sprint capacity as protected Innovation Time', owner: 'Product Owner' },
                        { weeks: '5-8', action: 'Run first experiment, present results regardless of outcome', owner: 'Team' },
                        { weeks: '9-12', action: 'Launch monthly Brilliant Failures showcase', owner: 'Eng Manager' }
                    ]
                },
                hippo_dominance: {
                    intervention: 'Data-First Framework + Leader-Speaks-Last',
                    costPerWeek: 400,
                    phases: [
                        { weeks: '1-4', action: 'Establish Leader-Speaks-Last rule, require evidence packages', owner: 'VP/Director' },
                        { weeks: '5-8', action: 'Introduce written decision proposals before meetings', owner: 'Scrum Master' },
                        { weeks: '9-12', action: 'Audit last 10 decisions for data-driven vs opinion-driven', owner: 'Eng Manager' }
                    ]
                },
                meeting_silence: {
                    intervention: 'Structured Participation + Async Input',
                    costPerWeek: 300,
                    phases: [
                        { weeks: '1-4', action: 'Require pre-meeting async input, implement 1-2-4-All pattern', owner: 'Scrum Master' },
                        { weeks: '5-8', action: 'Rotate meeting facilitation across all team members', owner: 'Team Lead' },
                        { weeks: '9-12', action: 'Measure participation distribution (Gini coefficient for talk time)', owner: 'Agile Coach' }
                    ]
                },
                retro_theater: {
                    intervention: 'Action Tracking + Accountability Loop',
                    costPerWeek: 200,
                    phases: [
                        { weeks: '1-4', action: 'Audit last 3 retros completion rate, limit to 3 actions with owners', owner: 'Scrum Master' },
                        { weeks: '5-8', action: 'Start each retro reviewing previous actions FIRST', owner: 'Scrum Master' },
                        { weeks: '9-12', action: 'Rotate retro formats, track completion rate over time', owner: 'Agile Coach' }
                    ]
                },
                risk_avoidance: {
                    intervention: 'Risk Appetite Framework + Pre-Mortems',
                    costPerWeek: 500,
                    phases: [
                        { weeks: '1-4', action: 'Define explicit team risk appetite, introduce pre-mortems', owner: 'Eng Manager' },
                        { weeks: '5-8', action: 'Create Reversible vs Irreversible decision guide', owner: 'Team Lead' },
                        { weeks: '9-12', action: 'Celebrate calculated risks, measure decision cycle time', owner: 'VP/Director' }
                    ]
                },
                knowledge_hoarding: {
                    intervention: 'Knowledge Sharing Rituals + Bus Factor',
                    costPerWeek: 400,
                    phases: [
                        { weeks: '1-4', action: 'Map bus factor per system, launch weekly Tech Talk sessions', owner: 'Team Lead' },
                        { weeks: '5-8', action: 'Pair/mob programming on critical systems to spread knowledge', owner: 'Scrum Master' },
                        { weeks: '9-12', action: 'Re-measure bus factor, recognize top knowledge sharers', owner: 'Eng Manager' }
                    ]
                }
            };
        },

        calculate() {
            if (this.selectedCount === 0) return;
            Alpine.store('gamification').trackToolUse('safetyplan', 'forge');
            Alpine.store('gamification').trackCalculation('Safety Playbook');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const selected = this.painPoints.filter(p => p.selected);
            const db = this._interventionDB();

            // priority = impact x (6 - effort)
            const prioritized = selected.map(p => {
                const impact = parseInt(p.impact) || 3;
                const effort = parseInt(p.effort) || 3;
                const priority = impact * (6 - effort);
                const plan = db[p.id];
                return {
                    id: p.id, label: p.label, description: p.description,
                    impact, effort, priority,
                    intervention: plan.intervention, phases: plan.phases, costPerWeek: plan.costPerWeek
                };
            }).sort((a, b) => b.priority - a.priority);

            // Total duration: 12 weeks (90 days) for all
            const totalDuration = 12;

            // Estimated cost = sum of selected costPerWeek * 12
            const estimatedCost = prioritized.reduce((s, p) => s + p.costPerWeek * totalDuration, 0);

            // Safety score: starts at 100, deduct per pain point based on impact
            const safetyScore = Math.max(0, 100 - selected.reduce((s, p) => s + (parseInt(p.impact) || 3) * 8, 0));

            // Progress tracking via localStorage
            const progressKey = window.StorageHelpers.progressKey?.() || 'safetyPlaybookProgress';
            let progress = {};
            try { progress = JSON.parse(localStorage.getItem(progressKey) || '{}'); } catch (e) { /* ignore */ }

            prioritized.forEach(p => {
                if (!progress[p.id]) progress[p.id] = { started: false, phase1: false, phase2: false, phase3: false };
            });
            if (!window.RunReview?.isPreview('safetyplan')) window.safeStorage?.setJSON(progressKey,progress);

            // Chart: priority bar
            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    const labels = prioritized.map(p => p.label);
                    const datasets = [{
                        label: 'Priority Score (impact x ease)',
                        data: prioritized.map(p => p.priority),
                        backgroundColor: prioritized.map(p =>
                            p.priority >= 15 ? 'rgba(239,68,68,0.7)' : p.priority >= 10 ? 'rgba(245,158,11,0.7)' : 'rgba(59,130,246,0.7)'
                        )
                    }];
                    this.chartInstance = window.ChartHelpers.renderBarChart(
                        'safetyPlaybookChart', labels, datasets, this.chartInstance,
                        { title: 'Intervention Priority (Impact x Ease)' }
                    );
                }
            });

            this.result = {
                prioritized, totalDuration, estimatedCost, safetyScore,
                safetyLevel: safetyScore >= 70 ? 'HEALTHY' : safetyScore >= 40 ? 'AT RISK' : 'CRITICAL',
                progress, selectedCount: selected.length,
                quickWins: prioritized.filter(p => p.effort <= 2),
                hardProblems: prioritized.filter(p => p.effort >= 4)
            };

            if (window.StorageHelpers) window.StorageHelpers.save('safetyPlaybook', this.result);
        },

        toggleProgress(painId, phase) {
            if (window.RunReview?.isPreview('safetyplan')) {
                const item = this.result?.progress?.[painId];
                if (item) item[phase]=!item[phase];
                return;
            }
            const progressKey = window.StorageHelpers.progressKey?.() || 'safetyPlaybookProgress';
            try {
                const progress = JSON.parse(localStorage.getItem(progressKey) || '{}');
                if (progress[painId]) {
                    progress[painId][phase] = !progress[painId][phase];
                    localStorage.setItem(progressKey, JSON.stringify(progress));
                    if (this.result) this.result.progress = progress;
                }
            } catch (e) { /* ignore */ }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const issueList = r.prioritized.map(p =>
                `- ${p.label} (Impact:${p.impact}, Effort:${p.effort}, Priority:${p.priority}): ${p.intervention}`
            ).join('\n');

            const phaseDetails = r.prioritized.map(p =>
                `${p.label} [Priority ${p.priority}]:\n${p.phases.map(ph => `  Weeks ${ph.weeks}: ${ph.action} (${ph.owner})`).join('\n')}`
            ).join('\n\n');

            const history = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('safetyPlaybook') : [];
            const trend = history.length > 1 ? `Previous safety: ${history[history.length - 2].safetyScore} -> Now: ${r.safetyScore}` : 'First assessment';

            return `You are a psychological safety expert. Generate a 90-day phased playbook.

PAIN POINTS (${r.selectedCount}), sorted by priority = impact x (6 - effort):
${issueList}

SAFETY SCORE: ${r.safetyScore}/100 (${r.safetyLevel})
ESTIMATED COST: $${r.estimatedCost.toLocaleString()} over ${r.totalDuration} weeks
QUICK WINS: ${r.quickWins.map(p => p.label).join(', ') || 'None'}
HARD PROBLEMS: ${r.hardProblems.map(p => p.label).join(', ') || 'None'}
TREND: ${trend}

PHASED INTERVENTIONS (4-week blocks):
${phaseDetails}

Generate a complete 90-day phased playbook:
1. Week-by-week implementation timeline with dependencies
2. Leadership behavior changes required per intervention
3. Quantitative measurement approach for safety improvement
4. Warning signs that an intervention is failing and pivot strategies
5. Communication plan to introduce changes without creating more fear
6. Long-term sustainability plan beyond 90 days`;
        }
    }));
});
