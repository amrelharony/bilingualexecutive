document.addEventListener('alpine:init', () => {
    Alpine.data('roadmap12WeekComponent', () => ({
        inputs: {
            goal: '',
            teamSize: 5,
            hoursPerWeek: 40,
            constraints: '',
            complexityLevel: 'medium'
        },
        result: null,
        loading: false,
        chartInstance: null,
        calculationTimer: null,

        complexityOptions: [
            { value: 'low', label: 'Low -- clear requirements, known tech', riskBase: 1.0 },
            { value: 'medium', label: 'Medium -- some unknowns, mixed tech', riskBase: 1.15 },
            { value: 'high', label: 'High -- ambiguous scope, new tech stack', riskBase: 1.35 },
            { value: 'extreme', label: 'Extreme -- greenfield, regulatory, multi-team', riskBase: 1.55 }
        ],

        phaseTemplates: {
            foundation: {
                label: 'Foundation',
                weekRange: 'Weeks 1-4',
                gateLabel: 'Scope Lock Gate',
                deliverables: [
                    'Stakeholder alignment & kickoff completed',
                    'Requirements gathered, prioritised via MoSCoW',
                    'Architecture Decision Records (ADRs) documented',
                    'Dev environment & CI/CD pipeline operational',
                    'Sprint 0 backlog groomed with acceptance criteria',
                    'Risk register v1 published'
                ],
                risks: [
                    'Scope creep from unclear requirements',
                    'Key stakeholder unavailability',
                    'Technology choice paralysis',
                    'Under-estimated dependencies'
                ],
                successCriteria: [
                    'All stakeholders signed off on scope document',
                    'Backlog contains >= 4 sprints of refined stories',
                    'Working CI/CD with automated test gate',
                    'Risk register reviewed by sponsor'
                ]
            },
            build: {
                label: 'Build',
                weekRange: 'Weeks 5-8',
                gateLabel: 'Feature Complete Gate',
                deliverables: [
                    'Core MVP features developed & unit tested',
                    'Integration with upstream/downstream systems verified',
                    'UAT environment provisioned with test data',
                    'Performance baseline established (p50/p95/p99)',
                    'Security review & penetration test completed',
                    'API documentation published'
                ],
                risks: [
                    'Integration failures with legacy systems',
                    'Team velocity lower than planned capacity',
                    'Third-party dependency delays',
                    'Performance bottlenecks in critical path'
                ],
                successCriteria: [
                    'MVP feature-complete in staging environment',
                    'All P1 bugs resolved, P2 count under 5',
                    '80%+ code coverage on critical paths',
                    'Load test meets SLA targets'
                ]
            },
            scale: {
                label: 'Scale',
                weekRange: 'Weeks 9-12',
                gateLabel: 'Go-Live Gate',
                deliverables: [
                    'Production deployment with blue/green strategy',
                    'Monitoring, alerting & dashboards configured',
                    'Runbook & incident response playbook written',
                    'Training sessions delivered to support & ops',
                    'Retrospective & lessons learned documented',
                    'Handover acceptance signed by BAU team'
                ],
                risks: [
                    'Production incidents during phased rollout',
                    'User adoption lower than target',
                    'Knowledge transfer gaps to support team',
                    'Rollback plan untested'
                ],
                successCriteria: [
                    'Zero P1 incidents in first 14 days',
                    'User adoption rate >= 60% of target cohort',
                    'Support team passed readiness assessment',
                    'All monitoring dashboards green for 48h'
                ]
            }
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('roadmap12', 'forge');
            Alpine.store('gamification').trackCalculation('12-Week Roadmap');

            if (!this.inputs.goal) return _toast('Please define your goal.', 'warning');

            this.clearReport();
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const i = this.inputs;
            const teamSize = parseInt(i.teamSize, 10) || 5;
            const hoursPerWeek = parseFloat(i.hoursPerWeek) || 40;
            const complexityOpt = this.complexityOptions.find(c => c.value === i.complexityLevel) || this.complexityOptions[1];

            // --- Phase Capacity ---
            const capacityPerPhase = {
                foundation: Math.round(teamSize * hoursPerWeek * 4),
                build: Math.round(teamSize * hoursPerWeek * 4),
                scale: Math.round(teamSize * hoursPerWeek * 4)
            };
            const totalCapacity = capacityPerPhase.foundation + capacityPerPhase.build + capacityPerPhase.scale;

            // --- Risk Multiplier from constraints complexity ---
            const constraintWords = (i.constraints || '').split(/\s+/).filter(Boolean).length;
            const constraintFactor = constraintWords > 50 ? 1.2 : constraintWords > 20 ? 1.1 : 1.0;
            const riskMultiplier = Math.round(complexityOpt.riskBase * constraintFactor * 100) / 100;
            const adjustedWeeks = Math.ceil(12 * riskMultiplier);

            // --- Milestone Dependencies ---
            const milestones = [
                { id: 'scope_lock', phase: 'Foundation', week: 4, gate: 'Scope Lock Gate', blocksPhase: 'Build', description: 'All requirements baselined, architecture approved, backlog groomed' },
                { id: 'feature_complete', phase: 'Build', week: 8, gate: 'Feature Complete Gate', blocksPhase: 'Scale', description: 'MVP feature-complete, integration tested, security reviewed' },
                { id: 'go_live', phase: 'Scale', week: 12, gate: 'Go-Live Gate', blocksPhase: null, description: 'Production deployed, monitoring green, team trained' }
            ];

            // --- Auto-generated deliverables per phase based on goal keywords ---
            const goalLower = (i.goal || '').toLowerCase();
            // Short keywords must be whole words: "retail" is not AI, "approval" is not an app,
            // and an operating model is not an AI model.
            const aiWords = goalLower.replace(/\b(operating|business|funding) models?\b/g, '');
            const goalDeliverables = {
                foundation: [],
                build: [],
                scale: []
            };
            if (goalLower.includes('migrat')) {
                goalDeliverables.foundation.push('Legacy system inventory & dependency map');
                goalDeliverables.build.push('Data migration scripts with rollback capability');
                goalDeliverables.scale.push('Parallel run validation for 2 weeks');
            }
            if (/\b(apis?|platforms?)\b/.test(goalLower)) {
                goalDeliverables.foundation.push('API contract design & versioning strategy');
                goalDeliverables.build.push('API gateway configuration & rate limiting');
                goalDeliverables.scale.push('Developer portal & API documentation published');
            }
            if (/\b(mobile|apps?)\b/.test(goalLower)) {
                goalDeliverables.foundation.push('UX wireframes & user journey mapping');
                goalDeliverables.build.push('App store submission preparation');
                goalDeliverables.scale.push('App store launch & user feedback loop');
            }
            if (/\b(ai|genai|ml|models?)\b/.test(aiWords)) {
                goalDeliverables.foundation.push('Model requirements & training data audit');
                goalDeliverables.build.push('Model training, validation & bias testing');
                goalDeliverables.scale.push('Model monitoring & drift detection pipeline');
            }

            // --- Critical Path Identification ---
            const criticalPathItems = [];
            if (riskMultiplier > 1.3) criticalPathItems.push('Architecture decisions (Week 2-3) -- delays cascade to all Build work');
            if (teamSize <= 3) criticalPathItems.push('Small team means single points of failure on every deliverable');
            if (goalLower.includes('integrat')) criticalPathItems.push('Integration testing (Week 6-7) -- external system availability is gating');
            criticalPathItems.push('UAT sign-off (Week 8) -- blocks production deployment');
            criticalPathItems.push('Go-live readiness (Week 11) -- requires all gates passed');
            if (constraintWords > 30) criticalPathItems.push('Constraint resolution (ongoing) -- complex constraints require active management');

            // --- Build phases ---
            const phases = [
                {
                    ...this.phaseTemplates.foundation,
                    capacity: capacityPerPhase.foundation,
                    adjustedCapacity: Math.round(capacityPerPhase.foundation / riskMultiplier),
                    autoDeliverables: goalDeliverables.foundation,
                    milestone: milestones[0]
                },
                {
                    ...this.phaseTemplates.build,
                    capacity: capacityPerPhase.build,
                    adjustedCapacity: Math.round(capacityPerPhase.build / riskMultiplier),
                    autoDeliverables: goalDeliverables.build,
                    milestone: milestones[1],
                    blockedBy: 'Scope Lock Gate (Phase 1 must pass)'
                },
                {
                    ...this.phaseTemplates.scale,
                    capacity: capacityPerPhase.scale,
                    adjustedCapacity: Math.round(capacityPerPhase.scale / riskMultiplier),
                    autoDeliverables: goalDeliverables.scale,
                    milestone: milestones[2],
                    blockedBy: 'Feature Complete Gate (Phase 2 must pass)'
                }
            ];

            this.result = {
                goal: i.goal,
                teamSize,
                hoursPerWeek,
                totalCapacity,
                adjustedWeeks,
                riskMultiplier,
                complexityLevel: complexityOpt.label,
                constraintsSummary: i.constraints || 'None specified',
                phases,
                milestones,
                criticalPath: criticalPathItems
            };

            // --- Charts ---
            this.renderCharts();

            // --- Storage ---
            if (window.StorageHelpers) {
                window.StorageHelpers.save('roadmap12week', {
                    inputs: { ...this.inputs },
                    result: {
                        totalCapacity: this.result.totalCapacity,
                        riskMultiplier: this.result.riskMultiplier,
                        adjustedWeeks: this.result.adjustedWeeks,
                        criticalPathCount: criticalPathItems.length
                    },
                    timestamp: Date.now()
                });
            }
        },

        renderCharts() {
            if (!window.ChartHelpers) return;

            // Timeline bar chart -- capacity per phase (raw vs risk-adjusted)
            const timelineData = {
                labels: ['Foundation (Wk 1-4)', 'Build (Wk 5-8)', 'Scale (Wk 9-12)'],
                datasets: [
                    {
                        label: 'Raw Capacity (hours)',
                        data: this.result.phases.map(p => p.capacity),
                        backgroundColor: 'rgba(59, 130, 246, 0.7)'
                    },
                    {
                        label: 'Risk-Adjusted Capacity (hours)',
                        data: this.result.phases.map(p => p.adjustedCapacity),
                        backgroundColor: 'rgba(239, 68, 68, 0.7)'
                    }
                ]
            };

            this.$nextTick(() => {
                const canvas = document.getElementById('roadmap12-chart');
                if (canvas && this.result) {
                    Alpine.raw(this.chartInstance)?.destroy();
                    this.chartInstance = window.ChartHelpers.bar(canvas, timelineData, 'Phase Capacity: Raw vs Risk-Adjusted');
                }
            });
        },

        generatePrompt() {
            if (!this.result) return 'Generate roadmap first.';
            const r = this.result;

            const phaseText = r.phases.map(p => {
                const allDeliverables = [...p.deliverables, ...p.autoDeliverables];
                return `### ${p.label} (${p.weekRange}) | Capacity: ${p.capacity}h (adjusted: ${p.adjustedCapacity}h)
Gate: ${p.gateLabel}${p.blockedBy ? ' | BLOCKED BY: ' + p.blockedBy : ''}
Deliverables: ${allDeliverables.join('; ')}
Risks: ${p.risks.join('; ')}
Success Criteria: ${p.successCriteria.join('; ')}`;
            }).join('\n\n');

            const milestoneText = r.milestones.map(m =>
                `Week ${m.week}: ${m.gate} -- ${m.description}${m.blocksPhase ? ' [BLOCKS: ' + m.blocksPhase + ' phase]' : ''}`
            ).join('\n');

            return `ACT AS: A seasoned Program Manager, Agile Coach, and Stakeholder Communication Specialist.

## 12-WEEK ROADMAP CONTEXT
- **Goal:** "${r.goal}"
- **Team Size:** ${r.teamSize} people x ${r.hoursPerWeek}h/week
- **Total Capacity:** ${r.totalCapacity} hours across 12 weeks
- **Complexity:** ${r.complexityLevel}
- **Risk Multiplier:** ${r.riskMultiplier}x (adjusted timeline: ${r.adjustedWeeks} weeks)
- **Constraints:** ${r.constraintsSummary}

## PHASED PLAN
${phaseText}

## MILESTONE DEPENDENCIES (Phase 2 blocked until Phase 1 gate passed)
${milestoneText}

## CRITICAL PATH
${r.criticalPath.map((c, i) => `${i + 1}. ${c}`).join('\n')}

## STAKEHOLDER UPDATE TEMPLATE
Generate a **weekly stakeholder update email template** that includes:
- RAG status for each phase (Red/Amber/Green)
- Key accomplishments this week
- Risks & blockers requiring exec action
- Upcoming milestones in next 2 weeks
- Budget burn vs plan

## YOUR MISSION
1. **Validate Phase Allocation:** Is the equal 4-week split correct, or should I rebalance given the ${r.riskMultiplier}x risk?
2. **Gate Criteria Audit:** Are my gate criteria sufficient to prevent phase leakage?
3. **Critical Path Mitigation:** For each critical path item, provide ONE specific mitigation.
4. **Buffer Placement:** Where should I place a 1-week contingency buffer and why?
5. **Stakeholder Cadence:** Design the exact communication rhythm (who/what/when).

TONE: Tactical, realistic, zero fluff. Think McKinsey execution plan meets military mission brief.`;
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
            this.inputs = { goal: '', teamSize: 5, hoursPerWeek: 40, constraints: '', complexityLevel: 'medium' };
        }
    }));
});
