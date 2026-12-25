document.addEventListener('alpine:init', () => {
    Alpine.data('flowCalcComponent', () => ({
        processName: 'Commercial Loan Approval',
        unit: 'hours', // minutes, hours, days
        steps: [
            { id: 1, name: 'Customer Application', work: 1, wait: 0, type: 'Input' },
            { id: 2, name: 'Credit Risk Review', work: 2, wait: 48, type: 'Bottleneck' }, // 2 days waiting
            { id: 3, name: 'Legal Sanctions Check', work: 0.5, wait: 4, type: 'Process' },
            { id: 4, name: 'Final Sign-off', work: 0.2, wait: 24, type: 'Approval' }
        ],
        metrics: null,
        loading: false,
        calculationTimer: null,

        addStep() {
            this.steps.push({ 
                id: Date.now(), 
                name: 'New Step', 
                work: 1, 
                wait: 0, 
                type: 'Process' 
            });
            this.calculate();
        },

        removeStep(id) {
            this.steps = this.steps.filter(s => s.id !== id);
            this.calculate();
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('flow', 'forge'); Alpine.store('gamification').trackCalculation('Flow Efficiency');
            this.metrics = null;

            // Simulate "Process Mapping"
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const tidy = n => Number(n.toFixed(6)); // 0.1 + 0.2 shows as 0.3
            const totalWork = tidy(this.steps.reduce((acc, s) => acc + parseFloat(s.work), 0));
            const totalWait = tidy(this.steps.reduce((acc, s) => acc + parseFloat(s.wait), 0));
            const totalLeadTime = tidy(totalWork + totalWait);

            // 1. Flow Efficiency Ratio
            // Formula: (Value Add Time / Total Lead Time) * 100
            if (!Number.isFinite(totalLeadTime) || totalLeadTime <= 0) {
                this.metrics = null;
                _toast("Enter work or wait time for at least one step.", "warning");
                return;
            }
            const efficiency = Math.round((totalWork / totalLeadTime) * 100);

            // 2. Bottleneck Identification
            // Find the step with the highest Wait Time
            if (this.steps.length === 0) return;
            const bottleneckStep = totalWait > 0 ? this.steps.reduce((prev, current) => Number(prev.wait) > Number(current.wait) ? prev : current) : null;

            // 3. Diagnosis
            let verdict = "";
            let color = "";
            let analysis = "";

            if (efficiency < 15) {
                verdict = "RESOURCE EFFICIENCY TRAP";
                color = "text-red-500";
                analysis = "Your process is 85%+ waste. You are optimizing for 'keeping people busy' instead of 'moving work'.";
            } else if (efficiency < 40) {
                verdict = "TYPICAL CORPORATE";
                color = "text-yellow-400";
                analysis = "Standard friction. Handoffs and approvals are eating your speed.";
            } else {
                verdict = "LEAN MACHINE";
                color = "text-green-400";
                analysis = "Excellent flow. You have removed most wait states.";
            }

            this.metrics = {
                totalWork,
                totalWait,
                totalLeadTime,
                efficiency,
                bottleneck: bottleneckStep,
                verdict,
                color,
                analysis
            }
        
        },

        generateLeanPrompt() {
            if (!this.metrics) return "Calculate flow first.";
            const m = this.metrics;
            return `ACT AS: Lean Six Sigma Master.
## PROCESS AUDIT: "${this.processName}"
- **Flow Efficiency:** ${m.efficiency}% (Industry Goal: >25%)
- **Total Lead Time:** ${m.totalLeadTime} ${this.unit}
- **Value Added Time:** ${m.totalWork} ${this.unit}
- **Waste (Wait Time):** ${m.totalWait} ${this.unit}

## BOTTLENECK
${m.bottleneck ? `Step: "${m.bottleneck.name}" (Wait Time: ${m.bottleneck.wait} ${this.unit})` : "No waiting time recorded."}

## MISSION
1. ${m.bottleneck ? "Identify what causes the longest delay." : "Check that no delays were overlooked and explain how to sustain this flow."}
2. Propose a way to run steps in parallel instead of sequence.
3. ${m.efficiency < 50 ? "Estimate savings at 50% efficiency." : "Identify the quality risks of further changes."}`;
        }
    }));
});
