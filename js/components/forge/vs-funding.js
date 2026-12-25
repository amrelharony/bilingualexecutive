document.addEventListener('alpine:init', () => {
    Alpine.data('vsFundingComponent', () => ({
        // Phase 2.4 — Value Stream Funding Converter (Ch.6)
        // Models the P&L impact of moving project-funded portfolio to persistent
        // value-stream budgets. Multi-year projection + sensitivity slider.
        loading: false,
        calculationTimer: null,
        result: null,
        chartInstance: null,

        inputs: {
            // Current state — project-based
            annualBudget:        50000000,    // $ total tech investment
            avgProjectMonths:    14,          // typical project duration
            projectsPerYear:     22,
            startupCostPct:      18,          // % of budget burned on start-up (re-staffing, kickoff, ramp)
            shutdownCostPct:     12,          // % burned on hand-off / closing
            knowledgeLoss:       40,          // % of project knowledge lost at closure
            avgRework:           22,          // % of dev redone in year+1 due to lost context

            // Conversion target — value-stream funded
            persistentSquads:    8,
            squadCostPerYear:    2400000,     // 8-12 people, fully loaded
            yieldUpliftPct:      18,          // realistic Spotify/ING uplift

            // Time horizon + sensitivity
            years:               3,
            confidenceFactor:    100          // % confidence multiplier on uplift
        },

        addSquad() { this.inputs.persistentSquads += 1; },
        removeSquad() { this.inputs.persistentSquads = Math.max(1, this.inputs.persistentSquads - 1); },

        calculate() {
            try { Alpine.store('gamification')?.trackToolUse('vsfunding', 'forge'); Alpine.store('gamification')?.trackCalculation('Value Stream Funding'); } catch (_) {}
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runAnalysis(), 400);
        },

        runAnalysis() {
            const i = this.inputs;
            const confidence = parseFloat(i.confidenceFactor); // 0% is a valid answer
            const conf = Math.max(0, Math.min(150, Number.isFinite(confidence) ? confidence : 100)) / 100;
            const years = Math.max(1, Math.min(7, parseInt(i.years) || 3));

            // PROJECT MODE waste
            const startupWaste  = (parseFloat(i.startupCostPct) || 0) / 100 * (parseFloat(i.annualBudget) || 0);
            const shutdownWaste = (parseFloat(i.shutdownCostPct) || 0) / 100 * (parseFloat(i.annualBudget) || 0);
            const reworkWaste   = (parseFloat(i.avgRework)       || 0) / 100 * (parseFloat(i.annualBudget) || 0);
            const annualWaste   = startupWaste + shutdownWaste + reworkWaste;

            // VS MODE cost
            const vsAnnualCost = (parseInt(i.persistentSquads) || 0) * (parseFloat(i.squadCostPerYear) || 0);
            // Yield uplift = % of remaining (post-waste) productive budget reinvested into outcomes
            const budget = parseFloat(i.annualBudget) || 0;
            const productiveProject = Math.max(0, budget - annualWaste);
            const upliftPerYear = productiveProject * (parseFloat(i.yieldUpliftPct) || 0) / 100 * conf;

            // Both plans spend the same annual budget. Only the part that moves to squads
            // stops paying for project overhead and earns the uplift.
            const movedShare = budget > 0 ? Math.min(1, vsAnnualCost / budget) : 0;
            const overBudget = Math.max(0, vsAnnualCost - budget);

            // Multi-year projection
            const projection = [];
            for (let y = 1; y <= years; y++) {
                // VS yields compounding outcomes: year-on-year improvement (15% compounding)
                const compoundedUplift = upliftPerYear * Math.pow(1.15, y - 1);
                const gain = movedShare * (budget - productiveProject + compoundedUplift);
                projection.push({
                    year: y,
                    projectCost: budget,
                    projectValue: productiveProject,
                    projectWaste: annualWaste,
                    vsCost: vsAnnualCost,
                    vsValue: Math.round(productiveProject + gain),
                    netDelta: Math.round(gain)
                });
            }

            // Final delta = sum of net advantages of VS vs Project across years
            const totalDelta = projection.reduce((s, p) => s + p.netDelta, 0);

            // Payback period (in years) — when cumulative VS uplift covers the migration cost
            // Migration cost approx 1 quarter of squad spend
            const migrationCost = vsAnnualCost * 0.25;
            let cumulative = 0;
            let paybackYears = null;
            for (let y = 1; y <= years; y++) {
                cumulative += projection[y - 1].netDelta;
                if (movedShare > 0 && cumulative >= migrationCost && paybackYears === null) paybackYears = y;
            }

            // Verdict
            let verdict, color, desc;
            if (paybackYears !== null && totalDelta >= budget * 0.5) {
                verdict = 'CONVERT NOW';
                color = 'text-green-400';
                desc = `Persistent value-stream funding generates ~$${totalDelta.toLocaleString()} more value over ${years} years. The waste in the current project model is real and recurring.`;
            } else if (paybackYears !== null) {
                verdict = 'CONVERT GRADUALLY';
                color = 'text-yellow-400';
                desc = 'Net positive but modest. Convert top-3 value streams first; keep marginal ones on project funding until proven.';
            } else {
                verdict = 'STAY PROJECT-FUNDED';
                color = 'text-red-400';
                desc = movedShare > 0
                    ? 'Value-stream funding does not pay back the cost of the move at current confidence/yield assumptions. Either tighten the assumptions or invest in flow first.'
                    : budget > 0
                        ? 'No budget moves to persistent squads in this plan, so nothing changes. Add a squad and its yearly cost to compare the two.'
                        : 'There is no annual budget to compare. Enter one above zero.';
            }
            if (budget > 0 && overBudget > 0) desc += ` The squads cost $${Math.round(overBudget).toLocaleString()} a year more than the annual budget. Only the budgeted part is counted.`;

            this.result = {
                annualWaste: Math.round(annualWaste),
                upliftPerYear: Math.round(upliftPerYear),
                vsAnnualCost,
                movedPct: Math.round(movedShare * 100),
                projection,
                totalDelta,
                paybackYears,
                verdict, color, desc,
                migrationCost: Math.round(migrationCost)
            };

            // Render bar chart of value per year (Project vs VS)
            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    const labels = projection.map(p => 'Y' + p.year);
                    const datasets = [
                        { label: 'Project funding (productive value)', data: projection.map(p => p.projectValue) },
                        { label: 'Value-stream funding (value)',       data: projection.map(p => p.vsValue) }
                    ];
                    this.chartInstance = window.ChartHelpers.renderBarChart(
                        'vsFundingChart',
                        labels,
                        datasets,
                        this.chartInstance,
                        { yLabel: '$ value created' }
                    );
                }
            });

            try { window.StorageHelpers?.save('vsfunding', { totalDelta, verdict, paybackYears, timestamp: Date.now() }, 10); } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const i = this.inputs;
            const proj = r.projection.map(p => `Year ${p.year}: project $${p.projectValue.toLocaleString()} value vs VS $${p.vsValue.toLocaleString()} | net delta $${p.netDelta.toLocaleString()}`).join('\n');
            return `ACT AS: A bank CFO defending a Value-Stream funding model to the board.

## DATA (FUNDING MODEL CONVERSION)
Annual tech budget: $${(parseFloat(i.annualBudget) || 0).toLocaleString()}
Project-mode waste/yr: $${r.annualWaste.toLocaleString()} (start-up + shutdown + rework)
Persistent squads (target): ${i.persistentSquads} × $${(parseFloat(i.squadCostPerYear) || 0).toLocaleString()}/yr = $${r.vsAnnualCost.toLocaleString()}
Share of the annual budget that moves to squads: ${r.movedPct}% (the rest stays project-funded, so both plans spend the same)
Yield uplift if the whole budget moved (confidence-adjusted): $${r.upliftPerYear.toLocaleString()}/yr

### Multi-year projection
${proj}

### Decision
Verdict: ${r.verdict} — ${r.desc}
Payback: ${r.paybackYears ? r.paybackYears + ' years' : 'beyond horizon'}
Migration cost (one-time): $${r.migrationCost.toLocaleString()}

## YOUR MISSION
1. Write the 1-paragraph board memo opening: state the change in funding model, the financial delta over ${i.years} years, and the date the bank starts.
2. Identify the 2 most likely sources of *measurement gaming* once squads are persistently funded; pre-write the audit control that catches each.
3. Pick 3 value streams to convert first (e.g., onboarding, lending, payments) and explain the selection criteria — risk, signal-to-noise, stakeholder weight.
4. Define the metric the board sees QUARTERLY to confirm the conversion is delivering. One leading metric, one lagging — name them.
5. Address the inevitable HR/finance objection: "We can't budget headcount we haven't approved against a project." Pre-write the 80-word answer.

TONE: Senior CFO. Realist, not evangelist. End with: "We are buying outcomes, not output."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('CFO funding-model prompt copied.', 'success');
            });
        }
    }));
});
