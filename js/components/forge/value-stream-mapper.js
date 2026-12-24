document.addEventListener('alpine:init', () => {
    Alpine.data('valueStreamMapperComponent', () => ({
        steps: [
            { id: 1, name: 'Feature Request', workTime: 2, waitTime: 24, handoffs: 1, automated: false },
            { id: 2, name: 'Requirements Refinement', workTime: 4, waitTime: 48, handoffs: 2, automated: false },
            { id: 3, name: 'Design & Planning', workTime: 8, waitTime: 16, handoffs: 1, automated: false },
            { id: 4, name: 'Development', workTime: 40, waitTime: 8, handoffs: 0, automated: false },
            { id: 5, name: 'Code Review', workTime: 3, waitTime: 24, handoffs: 2, automated: false },
            { id: 6, name: 'QA Testing', workTime: 12, waitTime: 16, handoffs: 2, automated: false },
            { id: 7, name: 'Staging Deploy', workTime: 1, waitTime: 4, handoffs: 1, automated: true },
            { id: 8, name: 'UAT Sign-off', workTime: 4, waitTime: 72, handoffs: 3, automated: false },
            { id: 9, name: 'Production Deploy', workTime: 2, waitTime: 8, handoffs: 1, automated: true },
            { id: 10, name: 'Post-Deploy Monitoring', workTime: 2, waitTime: 0, handoffs: 0, automated: true }
        ],
        avgHandoffCost: 150,
        targetEfficiency: 40,
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        addStep() {
            if (this.steps.length >= 15) return _toast('Maximum 15 steps.', 'warning');
            this.steps.push({ id: Date.now(), name: 'New Step', workTime: 1, waitTime: 0, handoffs: 0, automated: false });
        },

        removeStep(id) {
            if (this.steps.length <= 2) return;
            this.steps = this.steps.filter(s => s.id !== id);
        },

        moveStep(idx, direction) {
            const newIdx = idx + direction;
            if (newIdx < 0 || newIdx >= this.steps.length) return;
            const temp = this.steps[idx];
            this.steps[idx] = this.steps[newIdx];
            this.steps[newIdx] = temp;
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('vsm', 'forge');
            Alpine.store('gamification').trackCalculation('Value Stream Map');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            if (this.steps.length === 0) return;
            const handoffCost = Number(this.avgHandoffCost);
            const target = parseFloat(this.targetEfficiency) || 40;

            const stepResults = this.steps.map((s, i) => {
                const work = parseFloat(s.workTime) || 0;
                const wait = parseFloat(s.waitTime) || 0;
                const total = work + wait;
                const handoffs = parseInt(s.handoffs) || 0;
                const stepEfficiency = total > 0 ? Math.round((work / total) * 100) : 100;
                return {
                    order: i + 1, name: s.name,
                    workTime: work, waitTime: wait, totalTime: total,
                    handoffs, automated: s.automated, stepEfficiency
                };
            });

            // Core metrics
            const totalWorkTime = stepResults.reduce((a, s) => a + s.workTime, 0);
            const totalWaitTime = stepResults.reduce((a, s) => a + s.waitTime, 0);
            const leadTime = totalWorkTime + totalWaitTime;
            if (!(leadTime > 0)) { this.result = null; return; }
            const efficiency = Math.round((totalWorkTime / leadTime) * 1000) / 10;

            // Bottleneck: max wait time
            const bottleneck = totalWaitTime > 0 ? [...stepResults].sort((a, b) => b.waitTime - a.waitTime)[0] : null;

            // Handoff cost
            const totalHandoffs = stepResults.reduce((a, s) => a + s.handoffs, 0);
            const totalHandoffCost = totalHandoffs * handoffCost;

            // Automation potential: manual steps * 0.6 reduction
            const manualSteps = stepResults.filter(s => !s.automated);
            const manualWait = manualSteps.reduce((a, s) => a + s.waitTime, 0);
            const automationPotential = Math.round(manualWait * 0.6);

            // Lean classification
            let leanClass, leanColor, leanDesc;
            if (efficiency < 15) {
                leanClass = 'Resource Trap'; leanColor = 'text-red-500';
                leanDesc = 'Process is dominated by wait states. More than 85% of lead time is waste. Urgent transformation needed.';
            } else if (efficiency < 40) {
                leanClass = 'Corporate Standard'; leanColor = 'text-yellow-400';
                leanDesc = 'Typical corporate flow with significant waste. Reduction opportunities exist across wait times and handoffs.';
            } else {
                leanClass = 'Lean'; leanColor = 'text-green-400';
                leanDesc = 'Excellent flow efficiency. Focus on incremental improvements and sustaining gains.';
            }

            // Improvement priorities ranked by wait_time descending
            const improvements = [...stepResults]
                .filter(s => s.waitTime > 0)
                .sort((a, b) => b.waitTime - a.waitTime)
                .map((s, rank) => ({
                    rank: rank + 1, step: s.name,
                    waitTime: s.waitTime, handoffs: s.handoffs,
                    waitPct: Math.round((s.waitTime / totalWaitTime) * 100),
                    suggestion: s.handoffs > 1
                        ? 'Reduce handoffs to eliminate approval queues'
                        : s.automated ? 'Tune automation or parallelize' : 'Automate or add SLA enforcement'
                }));

            // Dollar savings at target efficiency
            const currentWaste = totalWaitTime;
            const targetWait = leadTime * (1 - target / 100) - 0; // work stays the same
            const targetLeadTime = totalWorkTime / (target / 100);
            const hoursSaved = Math.max(0, leadTime - targetLeadTime);

            const leadTimeDays = Math.round((leadTime / 24) * 10) / 10;
            const workTimeDays = Math.round((totalWorkTime / 24) * 10) / 10;
            const waitTimeDays = Math.round((totalWaitTime / 24) * 10) / 10;

            this.result = {
                stepResults, totalWorkTime, totalWaitTime, leadTime,
                leadTimeDays, workTimeDays, waitTimeDays,
                efficiency, totalHandoffs, totalHandoffCost,
                automationPotential,
                automatedSteps: stepResults.filter(s => s.automated).length,
                automationRate: Math.round((stepResults.filter(s => s.automated).length / stepResults.length) * 100),
                bottleneck, leanClass, leanColor, leanDesc,
                improvements: improvements.slice(0, 7),
                targetEfficiency: target, hoursSaved: Math.round(hoursSaved),
                totalSteps: stepResults.length
            };
            this.result.dollarSavedPerCycle = this.savedPerCycle(this.result);

            this.renderChart();
            this.saveState();
        },

        // The only price here is per handoff, so the saving is the share of the
        // handoff bill that goes away with the waiting. It cannot exceed that bill.
        savedPerCycle(r) {
            return r.totalWaitTime > 0 ? Math.round(r.totalHandoffCost * r.hoursSaved / r.totalWaitTime) : 0;
        },

        renderChart() {
            if (!this.result || typeof window.ChartHelpers === 'undefined') return;
            this.$nextTick(() => {
                const el = this.$refs.vsmChart;
                if (!el) return;
                if (this.chartInstance) this.chartInstance.destroy();
                const steps = this.result.stepResults;
                this.chartInstance = window.ChartHelpers.bar(el, {
                    labels: steps.map(s => s.name.length > 12 ? s.name.substring(0, 12) + '..' : s.name),
                    datasets: [
                        { label: 'Work Time (h)', data: steps.map(s => s.workTime), backgroundColor: 'rgba(34,197,94,0.7)' },
                        { label: 'Wait Time (h)', data: steps.map(s => s.waitTime), backgroundColor: 'rgba(239,68,68,0.5)' }
                    ],
                    options: { scales: { x: { stacked: true }, y: { stacked: true, title: { display: true, text: 'Hours' } } } }
                });
            });
        },

        saveState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            window.StorageHelpers.save('forge_vsm', { steps: this.steps, avgHandoffCost: this.avgHandoffCost, targetEfficiency: this.targetEfficiency, result: this.result, ts: Date.now() });
        },

        loadState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            const saved = window.StorageHelpers.loadLatest('forge_vsm');
            if (saved && saved.steps) {
                this.steps = saved.steps;
                this.avgHandoffCost = saved.avgHandoffCost ?? 150;
                this.targetEfficiency = saved.targetEfficiency || 40;
                this.result = saved.result;
                if (this.result) {
                    // Older saves hold hours times the price of a handoff
                    this.result.dollarSavedPerCycle = this.savedPerCycle(this.result);
                    this.renderChart();
                }
                _toast('Previous value stream map restored.', 'success');
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const stepData = r.stepResults.map(s =>
                `${s.order}. ${s.name}: Work=${s.workTime}h, Wait=${s.waitTime}h, Handoffs=${s.handoffs}, Auto=${s.automated ? 'Yes' : 'No'}, Eff=${s.stepEfficiency}%`
            ).join('\n');
            const impData = r.improvements.map(imp =>
                `${imp.rank}. ${imp.step}: ${imp.waitTime}h wait (${imp.waitPct}% of total) - ${imp.suggestion}`
            ).join('\n');

            return `ACT AS: A Lean/Six Sigma Black Belt and Value Stream Architect.

## VALUE STREAM MAP ANALYSIS
- **Total Steps:** ${r.totalSteps} | **Automated:** ${r.automatedSteps} (${r.automationRate}%)
- **Lead Time:** ${r.leadTime}h (${r.leadTimeDays} days)
- **Work Time:** ${r.totalWorkTime}h (${r.workTimeDays} days)
- **Wait Time:** ${r.totalWaitTime}h (${r.waitTimeDays} days)
- **Process Efficiency:** ${r.efficiency}%
- **Lean Classification:** ${r.leanClass} - ${r.leanDesc}
- **Bottleneck:** ${r.bottleneck ? `${r.bottleneck.name} (${r.bottleneck.waitTime}h wait)` : "No waiting time recorded"}
- **Total Handoffs:** ${r.totalHandoffs} | **Handoff Cost:** $${r.totalHandoffCost.toLocaleString()}
- **Automation Potential:** ${r.automationPotential}h wait reduction (60% of manual wait)

## STEPS
${stepData}

## IMPROVEMENT PRIORITIES (by wait time)
${impData}

## DOLLAR SAVINGS CALCULATION
At target efficiency of ${r.targetEfficiency}%:
- Hours saved per cycle: ${r.hoursSaved}h
- Dollar saved per cycle: $${r.dollarSavedPerCycle.toLocaleString()}
- Annual savings (26 cycles): $${(r.dollarSavedPerCycle * 26).toLocaleString()}

## YOUR MISSION
1. **Future-State Map:** Redesign to cut lead time by 50%+ with specific actions per step.
2. **Automation Roadmap:** For each manual step, recommend specific tools or process changes.
3. **Handoff Elimination Plan:** Team topology changes to reduce ${r.totalHandoffs} handoffs by at least 40%.
4. **Quick Wins (2 weeks):** 3 changes that require zero budget but reduce wait by 20%+.
5. **Investment Case:** Build ROI model for the $${r.dollarSavedPerCycle.toLocaleString()}/cycle savings opportunity.

TONE: Data-driven, lean-obsessed, Toyota Production System mindset.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
            }
        },

        reset() {
            window.ForgeRuns?.cancel(this);
            this.steps = [
                { id: 1, name: 'Feature Request', workTime: 2, waitTime: 24, handoffs: 1, automated: false },
                { id: 2, name: 'Requirements Refinement', workTime: 4, waitTime: 48, handoffs: 2, automated: false },
                { id: 3, name: 'Design & Planning', workTime: 8, waitTime: 16, handoffs: 1, automated: false },
                { id: 4, name: 'Development', workTime: 40, waitTime: 8, handoffs: 0, automated: false },
                { id: 5, name: 'Code Review', workTime: 3, waitTime: 24, handoffs: 2, automated: false },
                { id: 6, name: 'QA Testing', workTime: 12, waitTime: 16, handoffs: 2, automated: false },
                { id: 7, name: 'Staging Deploy', workTime: 1, waitTime: 4, handoffs: 1, automated: true },
                { id: 8, name: 'UAT Sign-off', workTime: 4, waitTime: 72, handoffs: 3, automated: false },
                { id: 9, name: 'Production Deploy', workTime: 2, waitTime: 8, handoffs: 1, automated: true },
                { id: 10, name: 'Post-Deploy Monitoring', workTime: 2, waitTime: 0, handoffs: 0, automated: true }
            ];
            this.avgHandoffCost = 150;
            this.targetEfficiency = 40;
            this.result = null;
            if (this.chartInstance) { this.chartInstance.destroy(); this.chartInstance = null; }
        }
    }));
});
