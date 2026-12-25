document.addEventListener('alpine:init', () => {
    Alpine.data('aiVelocityComponent', () => ({
        hourlyRate: 125,
        sprintsPerYear: 26,
        annualToolCost: 50000,
        phases: [
            { id: 1, name: 'Requirements', currentHours: 40, aiAssistedHours: 28 },
            { id: 2, name: 'Design', currentHours: 30, aiAssistedHours: 22 },
            { id: 3, name: 'Coding', currentHours: 80, aiAssistedHours: 48 },
            { id: 4, name: 'Testing', currentHours: 35, aiAssistedHours: 18 },
            { id: 5, name: 'Deployment', currentHours: 15, aiAssistedHours: 8 },
            { id: 6, name: 'Monitoring', currentHours: 20, aiAssistedHours: 12 }
        ],
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        calculate() {
            Alpine.store('gamification').trackToolUse('aivelocity', 'forge');
            Alpine.store('gamification').trackCalculation('AI Velocity Multiplier');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const rate = parseFloat(this.hourlyRate) || 0;
            const sprintsYr = parseFloat(this.sprintsPerYear) || 26;
            const toolCost = parseFloat(this.annualToolCost) || 0;

            const phaseResults = this.phases.map(p => {
                const current = parseFloat(p.currentHours) || 0;
                const aiAssisted = parseFloat(p.aiAssistedHours) || 0;
                const savedPerSprint = current - aiAssisted;
                const multiplier = aiAssisted > 0 ? Math.round((current / aiAssisted) * 100) / 100 : 0;
                const reductionPct = current > 0 ? Math.round(((current - aiAssisted) / current) * 100) : 0;
                const annualHoursSaved = savedPerSprint * sprintsYr;
                const annualDollarSaved = annualHoursSaved * rate;

                return {
                    name: p.name, currentHours: current, aiAssistedHours: aiAssisted,
                    savedPerSprint, multiplier, reductionPct, annualHoursSaved, annualDollarSaved
                };
            });

            const totalCurrentPerSprint = phaseResults.reduce((a, p) => a + p.currentHours, 0);
            const totalAiPerSprint = phaseResults.reduce((a, p) => a + p.aiAssistedHours, 0);
            const compositeMultiplier = totalAiPerSprint > 0
                ? Math.round((totalCurrentPerSprint / totalAiPerSprint) * 100) / 100 : 0;

            const totalSavedPerSprint = totalCurrentPerSprint - totalAiPerSprint;
            const annualHoursSaved = totalSavedPerSprint * sprintsYr;
            const dollarSavings = annualHoursSaved * rate;

            // FTE freed (based on 2080 annual working hours)
            const fteFeed = Math.round((annualHoursSaved / 2080) * 100) / 100;

            // AI Maturity Tier based on composite multiplier
            let maturityTier, maturityColor, maturityDesc, nextTierTarget;
            if (compositeMultiplier >= 4) {
                maturityTier = 'AI-Native';
                maturityColor = 'text-green-400';
                maturityDesc = 'Deep AI integration across the entire lifecycle. Focus shifts to quality amplification and novel capabilities.';
                nextTierTarget = null;
            } else if (compositeMultiplier >= 2) {
                maturityTier = 'AI-Augmented';
                maturityColor = 'text-blue-400';
                maturityDesc = 'Substantial AI leverage. Target remaining manual-heavy phases for the next leap.';
                nextTierTarget = { tier: 'AI-Native', multiplier: 4.0 };
            } else if (compositeMultiplier >= 1.2) {
                maturityTier = 'AI-Assisted';
                maturityColor = 'text-yellow-400';
                maturityDesc = 'Early AI wins visible. Expand proven patterns across underserved phases.';
                nextTierTarget = { tier: 'AI-Augmented', multiplier: 2.0 };
            } else {
                maturityTier = 'Pre-AI';
                maturityColor = 'text-red-500';
                maturityDesc = 'Minimal AI impact. Start with highest-volume phases like Coding and Testing.';
                nextTierTarget = { tier: 'AI-Assisted', multiplier: 1.2 };
            }

            // ROI of AI tooling
            const roiPercent = toolCost > 0 ? Math.round(((dollarSavings - toolCost) / toolCost) * 100) : null;
            const roiPaybackMonths = toolCost === 0 ? 0 :
                dollarSavings > 0 ? Math.round((toolCost / (dollarSavings / 12)) * 10) / 10 : null;
            const paybackText = toolCost === 0 ? 'No cost to recover' :
                roiPaybackMonths == null ? 'No payback' : roiPaybackMonths + ' months';
            const netSavings = dollarSavings - toolCost;

            // Highest and lowest impact phases
            const sortedByImpact = [...phaseResults].sort((a, b) => b.annualHoursSaved - a.annualHoursSaved);
            const topPhase = sortedByImpact[0];
            const lowestPhase = sortedByImpact[sortedByImpact.length - 1];

            // Hours needed to reach next tier
            let hoursToNextTier = null;
            if (nextTierTarget) {
                const targetTotalAi = totalCurrentPerSprint / nextTierTarget.multiplier;
                const additionalReduction = totalAiPerSprint - targetTotalAi;
                hoursToNextTier = Math.max(0, Math.round(additionalReduction * 10) / 10);
            }

            this.result = {
                phaseResults, compositeMultiplier, totalCurrentPerSprint, totalAiPerSprint,
                totalSavedPerSprint, annualHoursSaved, dollarSavings, fteFeed,
                maturityTier, maturityColor, maturityDesc, nextTierTarget, hoursToNextTier,
                roiPercent, roiPaybackMonths, paybackText, netSavings, toolCost,
                topPhase, lowestPhase,
                hourlyRate: rate, sprintsPerYear: sprintsYr
            };

            this.$nextTick(() => this.renderChart());
            if (window.StorageHelpers) {
                window.StorageHelpers.save('ai-velocity', {
                    input: { phases: this.phases, hourlyRate: rate, sprintsPerYear: sprintsYr, toolCost },
                    output: this.result, timestamp: Date.now()
                });
            }
        },

        renderChart() {
            if (!window.ChartHelpers || !this.result) return;
            const labels = this.result.phaseResults.map(p => p.name);
            const currentData = this.result.phaseResults.map(p => p.currentHours);
            const aiData = this.result.phaseResults.map(p => p.aiAssistedHours);

            this.chartInstance = window.ChartHelpers.renderBarChart(
                'aivelocity-chart',
                labels,
                [
                    { label: 'Current Hours', data: currentData, color: '#ef4444' },
                    { label: 'AI-Assisted Hours', data: aiData, color: '#22c55e' }
                ],
                Alpine.raw(this.chartInstance),
                {}
            );
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const phaseData = r.phaseResults.map(p =>
                `${p.name}: ${p.currentHours}h -> ${p.aiAssistedHours}h (${p.multiplier}x multiplier, ${p.reductionPct}% reduction, ${p.annualHoursSaved}h/yr saved, $${p.annualDollarSaved.toLocaleString()}/yr)`
            ).join('\n');
            const slowest = r.phaseResults.filter(p => p.aiAssistedHours > 0)
                .reduce((low, p) => !low || p.multiplier < low.multiplier ? p : low, null) || r.lowestPhase;

            return `AI Velocity Multiplier Analysis:

Per-Phase Breakdown (per sprint):
${phaseData}

Composite Results:
- Composite Multiplier: ${r.compositeMultiplier}x
- Hours Saved Per Sprint: ${r.totalSavedPerSprint}h (${r.totalCurrentPerSprint}h -> ${r.totalAiPerSprint}h)
- Annual Hours Saved: ${r.annualHoursSaved.toLocaleString()}h (${r.sprintsPerYear} sprints/yr)
- Annual Dollar Savings: $${r.dollarSavings.toLocaleString()} (at $${r.hourlyRate}/hr)
- FTE Freed: ${r.fteFeed} (based on 2,080 hrs/yr)

AI Maturity: ${r.maturityTier}
- ${r.maturityDesc}
${r.nextTierTarget ? `- To reach ${r.nextTierTarget.tier} (${r.nextTierTarget.multiplier}x): reduce ${r.hoursToNextTier}h more per sprint` : '- Already at highest tier'}

ROI of AI Tooling ($${r.toolCost.toLocaleString()}/yr):
- ROI: ${r.roiPercent == null ? "No tool cost" : r.roiPercent + "%"}
- Net Savings: $${r.netSavings.toLocaleString()}/yr
- Payback Period: ${r.paybackText}

Impact Extremes:
- Highest Impact: ${r.topPhase.name} (${r.topPhase.annualHoursSaved}h/yr, ${r.topPhase.multiplier}x)
- Lowest Impact: ${r.lowestPhase.name} (${r.lowestPhase.annualHoursSaved}h/yr, ${r.lowestPhase.multiplier}x)

Based on this analysis, provide:
1. Prioritized AI tool adoption roadmap targeting ${slowest.name} (lowest multiplier: ${slowest.multiplier}x)
2. Specific AI tool recommendations per phase (Copilot, AI test generators, etc.)
3. Risk assessment: where AI speed gains might reduce quality
4. 90-day plan to move from ${r.maturityTier} to ${r.nextTierTarget ? r.nextTierTarget.tier : 'sustained AI-Native excellence'}
5. How to track AI velocity improvements sprint-over-sprint with leading indicators`;
        }
    }));
});
