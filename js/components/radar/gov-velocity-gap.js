// Ch.4 — Approval-gate drag on velocity
document.addEventListener('alpine:init', () => {
    Alpine.data('govVelocityGapComponent', () => ({
        result: null,
        loading: false,
        _chartInst: null,
        inputs: {
            rawVelocity: 40,
            sprintDurationDays: 14,
            teamCount: 3,
            sprintCost: 50000,
            approvalSteps: [
                { name: 'Architecture Review', waitDays: 2 },
                { name: 'Security Sign-off', waitDays: 3 },
                { name: 'Compliance Check', waitDays: 2 },
                { name: 'Release Approval', waitDays: 1 }
            ]
        },

        addStep() {
            if (this.inputs.approvalSteps.length >= 8) return;
            this.inputs.approvalSteps.push({ name: 'New Step', waitDays: 1 });
        },

        removeStep(i) {
            if (this.inputs.approvalSteps.length <= 1) return;
            this.inputs.approvalSteps.splice(i, 1);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('govgap', 'radar');
            this.runAnalysis();
        },

        runAnalysis() {
            const v = this.inputs;
            const rawVelocity = Math.max(1, Number(v.rawVelocity));
            const sprintDays = Math.max(1, Number(v.sprintDurationDays));
            const teamCount = Math.max(1, Number(v.teamCount));
            const sprintCost = Math.max(0, Number(v.sprintCost));

            // Total approval wait
            const steps = v.approvalSteps.map(s => ({
                name: s.name, waitDays: Math.max(0, Number(s.waitDays) || 0)
            }));
            const totalApprovalWait = steps.reduce((s, step) => s + step.waitDays, 0);

            // Governance drag
            const governanceDrag = totalApprovalWait / sprintDays;
            const dragCoefficient = Math.min(governanceDrag, 0.95);

            // Effective velocity
            const effectiveVelocity = Math.round(rawVelocity * (1 - dragCoefficient) * 10) / 10;

            // Velocity waste percentage, from the drag itself so a small team's loss is not rounded away
            const velocityWastePct = Math.round(dragCoefficient * 100);

            const sprintsPerYear = 364 / sprintDays; // 52 weeks of calendar days
            const annualWasteCost = Math.round(dragCoefficient * teamCount * sprintCost * sprintsPerYear);

            // Bottleneck ranking
            const bottleneckRanking = steps.filter(step => step.waitDays > 0).sort((a, b) => b.waitDays - a.waitDays);

            // Gap score
            const gapScore = Math.min(100, Math.round(dragCoefficient * 100));

            let severity, severityColor, severityDesc;
            if (gapScore < 20) {
                severity = 'Streamlined'; severityColor = 'text-green-400';
                severityDesc = 'Governance is lightweight and integrated. Minimal drag.';
            } else if (gapScore < 40) {
                severity = 'Manageable'; severityColor = 'text-primary';
                severityDesc = 'Some overhead but teams absorb it. Watch for creep.';
            } else if (gapScore < 65) {
                severity = 'Significant Drag'; severityColor = 'text-warn';
                severityDesc = 'Governance is a bottleneck. Teams wait more than they should.';
            } else {
                severity = 'Governance Wall'; severityColor = 'text-risk';
                severityDesc = 'Governance is a wall, not a gate. Agility is an illusion.';
            }

            this.result = {
                gapScore, governanceDrag: Math.round(governanceDrag * 100) / 100,
                dragCoefficient: Math.round(dragCoefficient * 100) / 100,
                rawVelocity, effectiveVelocity, velocityWastePct,
                totalApprovalWait, annualWasteCost, sprintsPerYear, teamCount, sprintCost,
                severity, severityColor, severityDesc,
                bottleneckRanking, steps,
                barLabels: steps.map(s => s.name),
                barValues: steps.map(s => s.waitDays)
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chartInst = window.ChartHelpers.renderBarChart(
                        'gov-velocity-bar',
                        this.result.barLabels,
                        [{ label: 'Wait Days', values: this.result.barValues, color: '#f59e0b' }],
                        this._chartInst,
                        { title: 'Approval Step Wait Times (days)' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('gov-velocity-gap', {
                    gapScore, velocityWastePct, annualWasteCost, effectiveVelocity, ts: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            if (r.totalApprovalWait === 0) {
                return 'There are no reported approval waits. Estimated waiting cost is $0. Review the controls that keep this process moving and how to monitor for future delays.';
            }
            const bottleneckList = r.bottleneckRanking.map((b, i) =>
                `${i + 1}. ${b.name}: ${b.waitDays} days (${Math.round((b.waitDays / r.totalApprovalWait) * 100)}% of total wait)`
            ).join('\n');

            const hist = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('gov-velocity-gap') : null;
            const trend = hist && hist.length > 1 ? `Trend: ${hist.map(h => h.gapScore).join(' -> ')}` : 'No prior data.';

            return `ACT AS: DevOps and Governance Transformation Consultant for regulated industries.

## DATA (GOVERNANCE VELOCITY GAP)
Gap Score: ${r.gapScore}/100
Severity: ${r.severity} -- ${r.severityDesc}
Governance Drag: ${r.governanceDrag} (total wait / sprint duration)
Total Approval Wait: ${r.totalApprovalWait} days per sprint (of ${this.inputs.sprintDurationDays} day sprint)
Raw Velocity: ${r.rawVelocity} pts -> Effective: ${r.effectiveVelocity} pts
Velocity Waste: ${r.velocityWastePct}%
Annual Waste Cost: $${r.annualWasteCost.toLocaleString()} (waste share before rounding x ${r.teamCount} teams x $${r.sprintCost.toLocaleString()}/sprint x ${Number(r.sprintsPerYear.toFixed(2))} sprints/yr over 52 weeks)
${trend}

### Bottleneck Ranking (by wait time):
${bottleneckList}

### Primary Bottleneck: ${r.bottleneckRanking[0]?.name || 'N/A'} (${r.bottleneckRanking[0]?.waitDays || 0} days)

## MISSION
1. **Dollar Value of Waste:** $${r.annualWasteCost.toLocaleString()}/year is lost to governance drag. Break this down per team and per sprint. What ROI would a 50% drag reduction deliver?
2. **Bottleneck Surgery:** The #1 bottleneck "${r.bottleneckRanking[0]?.name}" takes ${r.bottleneckRanking[0]?.waitDays} days. Design an intervention to halve it within 30 days.
3. **Governance-as-Code:** For each approval step, recommend whether it can be automated, parallelized, or eliminated.
4. **Shift-Left Compliance:** Design an approach where governance checks happen during development, not after.
5. **Executive Brief:** Write a 3-sentence summary for leadership explaining why $${r.annualWasteCost.toLocaleString()}/year in governance waste demands action.

TONE: Data-driven, pragmatic, regulatory-aware. Reference DORA metrics and shift-left compliance.`;
        }
    }));
});
