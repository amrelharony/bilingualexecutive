document.addEventListener('alpine:init', () => {
    Alpine.data('nextBestConvoComponent', () => ({
        // Next-Best-Conversation AI Augmentation Planner (book Ch.8 lines 4720-4760, CommBank CEE)
        // CommBank's Customer Engagement Engine (CEE):
        //   - Analyses 157 BILLION data points in real-time
        //   - Makes 35M decisions / day
        //   - Suggests "Next Best Conversation" — not "Next Best Sale"
        //   - Reframes AI as employee augmentation, not replacement
        //   - Saved hundreds of millions in churn prevention
        //
        // This tool plans an equivalent program: pick conversation triggers, map signals →
        // recommended employee action, calculate expected churn-prevention value.

        program: {
            programName: 'Next-Best-Conversation 2026',
            customerBaseM: 5,        // M customers
            churnRate: 6,             // % annual baseline
            avgRevPerCustomer: 850,   // $ per customer per year
            cciAlertsPerDay: 50000,   // # CEE alerts / day operationally feasible
            avgConfidence: 0.55       // baseline AI confidence threshold
        },

        // Canonical CEE conversation types (from book + extensions)
        triggers: [
            { id: 'fee-shock',       label: 'Fee shock anomaly',         signal: 'Customer just hit $50+ in monthly fees, well above their 12-month avg.', action: 'Proactive call: explain the spike, offer a fee-cap product.', revLiftPctChurn: 12, default: true },
            { id: 'life-event',      label: 'Life-event signal',         signal: 'Salary deposit drops 30%+ for 2 months (job loss?) OR sudden +200% spike (bonus, sale).', action: 'Wealth advisor reaches out. Tax/refinance/savings conversation.', revLiftPctChurn: 18, default: true },
            { id: 'pre-attrition',   label: 'Pre-attrition signal',      signal: 'Customer logs into their account 3× per week reading the app — like they\'re studying it before leaving.', action: 'Retention specialist calls within 48 hrs with a tailored offer.', revLiftPctChurn: 22, default: true },
            { id: 'cash-runway',     label: 'Cash runway warning',       signal: 'SME current account will go negative in 14 days based on recurring outflow.', action: 'SME advisor offers a pre-approved working-capital line BEFORE the customer notices.', revLiftPctChurn: 20, default: true },
            { id: 'mortgage-ready',  label: 'Mortgage-ready signal',     signal: 'Salary growth + 15%+ savings rate + age 28-40 = mortgage candidate.', action: 'Mortgage advisor sends a calculator + invite to chat.', revLiftPctChurn: 8, default: false },
            { id: 'fraud-victim',    label: 'Fraud-victim follow-up',     signal: 'Customer just had a card frozen for fraud — emotional moment.', action: 'Human (NOT bot) follows up next business day to apologise + walk through prevention.', revLiftPctChurn: 25, default: true },
            { id: 'death-of-spouse', label: 'Bereavement signal',         signal: 'Joint-account holder marked deceased; surviving holder pattern changes.', action: 'Bereavement specialist reaches out with sensitive process guide.', revLiftPctChurn: 30, default: false },
            { id: 'travel-anomaly',  label: 'Travel pattern anomaly',     signal: 'Card use suddenly in 3 countries in 1 week — could be fraud, could be holiday.', action: 'Bot pings customer first; if confirmed travel, no further action; if fraud, escalate.', revLiftPctChurn: 5,  default: false }
        ],

        // Risk axes — be honest about what could go wrong
        risks: {
            employeeBacklash:  3,   // 1=low, 5=high — staff feel surveilled
            customerCreepiness:3,    // customer feels watched
            falsePositiveRate: 12,   // % of alerts that turn out wrong
            biasRisk:          3     // model bias against protected groups
        },

        loading: false,
        calculationTimer: null,
        result: null,

        init() {
            this.triggers.forEach(t => { t.selected = !!t.default; });
        },

        toggleTrigger(t) { t.selected = !t.selected; },
        get selectedTriggers() { return this.triggers.filter(t => t.selected); },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('nbc', 'forge');
                Alpine.store('gamification')?.trackCalculation('Next-Best-Conversation');
            } catch (_) {}

            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 400);
        },

        runMath() {
            const p = this.program;
            const customers = p.customerBaseM * 1_000_000;
            const baselineChurn = customers * (p.churnRate / 100);
            const baselineLossM = (baselineChurn * p.avgRevPerCustomer) / 1_000_000;

            // Sum revLiftPctChurn across selected triggers, with diminishing returns
            // (each additional trigger covers less unique churn; max 50% reduction realistic).
            // The strongest trigger counts in full, so adding one never lowers the total.
            let cumulativeReduction = 0;
            [...this.selectedTriggers].sort((a, b) => b.revLiftPctChurn - a.revLiftPctChurn).forEach((t, i) => {
                cumulativeReduction += t.revLiftPctChurn * Math.pow(0.7, i); // each subsequent trigger discounted
            });
            const annualAlerts = this.selectedTriggers.length * customers * 0.04;
            const dailyAlerts = Math.round(annualAlerts / 365);
            const viable = baselineChurn > 0 && dailyAlerts > 0 && p.cciAlertsPerDay > 0;
            const totalChurnReductionPct = viable ? Math.min(50, Math.round(cumulativeReduction)) : 0;
            const churnPrevented = baselineChurn * (totalChurnReductionPct / 100);
            const revenueSavedM = (churnPrevented * p.avgRevPerCustomer) / 1_000_000;

            // Operational feasibility: how many alerts/day will fire?
            const feasible = dailyAlerts <= p.cciAlertsPerDay;
            const overflow = Math.max(0, dailyAlerts - p.cciAlertsPerDay);

            // Risk adjustments
            const totalRisk = this.risks.employeeBacklash + this.risks.customerCreepiness + this.risks.biasRisk + (this.risks.falsePositiveRate / 4);
            const riskGrade = totalRisk < 8 ? 'LOW' : (totalRisk < 13 ? 'MODERATE' : 'HIGH');

            // CommBank benchmark
            const commBankBenchmark = { dataPoints: '157B', decisionsPerDay: '35M', churnReductionPct: 'hundreds of $M saved' };

            // Verdict
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (this.selectedTriggers.length === 0) {
                verdict = 'NO TRIGGERS';
                verdictColor = 'text-slate-400'; verdictBg = 'bg-slate-500/10';
                verdictTitle = 'Pick at least one conversation trigger.'; verdictDesc = ''; action = '';
            } else if (!viable) {
                verdict = 'NO BASELINE';
                verdictColor = 'text-amber-400'; verdictBg = 'bg-amber-500/10';
                verdictTitle = 'No measurable churn reduction.';
                verdictDesc = 'The model needs customers at risk, daily alerts and staff who can act on them.';
                action = 'Check the customer base, baseline churn and daily alert capacity before planning a pilot.';
            } else if (!feasible) {
                verdict = 'OVERLOADED';
                verdictTitle = `Overloaded — ${dailyAlerts} alerts/day exceeds your ${p.cciAlertsPerDay} capacity.`;
                verdictDesc = `Your selected triggers will produce ${overflow} alerts/day more than your call/relationship-manager team can act on. Most will be ignored, training the bot that they don\'t matter.`;
                action = 'Either raise the AI confidence threshold (currently ' + p.avgConfidence + ', try 0.7-0.8), reduce trigger count, or hire more relationship managers.';
                verdictColor = 'text-red-400'; verdictBg = 'bg-red-500/15 border-red-500/40';
            } else if (riskGrade === 'HIGH') {
                verdict = 'RISK-HEAVY';
                verdictTitle = 'High risk — feasible but ethically/operationally fragile.';
                verdictDesc = `${totalChurnReductionPct}% churn reduction projected ($${revenueSavedM.toFixed(1)}M/yr saved), but the risk profile is heavy: employee backlash + customer creepiness + bias.`;
                action = 'Run a Customer Advisory Board on the 2 most invasive triggers before launch. The CommBank lesson: customers feel "understood" not "sold to" only if humans deliver the conversation.';
                verdictColor = 'text-amber-400'; verdictBg = 'bg-amber-500/15 border-amber-500/40';
            } else {
                verdict = 'COMMBANK-GRADE';
                verdictTitle = `CommBank-Grade — projected $${revenueSavedM.toFixed(1)}M/yr churn prevention.`;
                verdictDesc = `${totalChurnReductionPct}% churn reduction across ${this.selectedTriggers.length} triggers, ${dailyAlerts} alerts/day (within capacity), risk profile ${riskGrade}.`;
                action = 'Pilot with the top 2 triggers (highest revLiftPctChurn). Measure churn delta over 90 days. Only scale to the rest after the pilot proves the customer-feels-understood signal.';
                verdictColor = 'text-green-400'; verdictBg = 'bg-green-500/15 border-green-500/40';
            }

            this.result = {
                customers, baselineChurn: Math.round(baselineChurn), baselineLossM: Math.round(baselineLossM * 10) / 10,
                totalChurnReductionPct, churnPrevented: Math.round(churnPrevented), revenueSavedM: Math.round(revenueSavedM * 10) / 10,
                annualAlerts: Math.round(annualAlerts), dailyAlerts, feasible, overflow,
                totalRisk: Math.round(totalRisk * 10) / 10, riskGrade,
                triggerCount: this.selectedTriggers.length,
                commBankBenchmark,
                verdict, verdictTitle, verdictDesc, action, verdictColor, verdictBg
            };

            try {
                window.StorageHelpers?.save('nbc', {
                    program: { ...p },
                    triggers: this.selectedTriggers.map(t => t.id),
                    revenueSavedM, totalChurnReductionPct, dailyAlerts,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const triggerList = this.selectedTriggers.map(t => `- ${t.label}: signal=${t.signal} → action=${t.action} (lift ${t.revLiftPctChurn}%)`).join('\n');

            return `ACT AS: A Chief Customer Officer launching a Next-Best-Conversation program along the CommBank CEE pattern (book Ch.8, 157B data points, 35M decisions/day, hundreds-of-millions churn-prevention).

## DATA
- **Program**: ${this.program.programName}
- **Customer base**: ${(r.customers/1_000_000).toFixed(1)}M
- **Baseline churn**: ${r.baselineChurn} customers/year ($${r.baselineLossM}M loss)
- **Selected triggers**: ${r.triggerCount}
${triggerList}
- **Projected churn reduction**: ${r.totalChurnReductionPct}% ($${r.revenueSavedM}M/yr saved)
- **Daily alert load**: ${r.dailyAlerts} (capacity ${this.program.cciAlertsPerDay})
- **Risk grade**: ${r.riskGrade}
- **Verdict**: ${r.verdictTitle}

## YOUR MISSION
1. **Honest read** (3 sentences): Will customers feel "understood" or "stalked" by these triggers? What ONE trigger crosses the line?
2. **The Augment-not-Replace lesson**: The book is explicit — CommBank built CEE to AUGMENT relationship managers, not replace them. How do you ensure the AI suggestions empower (not micro-manage) the human caller?
3. **The pilot trigger**: Which ONE trigger above would you pilot first? Why?
4. **Operational guardrails**: ${r.feasible ? `Capacity OK (${r.dailyAlerts}/day), but if churn-prevention proves the model right, you\'ll get pressure to add more triggers. Where do you draw the alerts/day line?` : `OVERLOADED at ${r.dailyAlerts}/day — drop or raise threshold.`}
5. **Anti-pattern watch**: Name the failure mode where the AI suggestions become a sales-target tool ("Next Best SALE" not "Next Best CONVERSATION") and customers feel sold-to.
6. **Customer-Advisory-Board test**: Draft 3 questions you\'d ask a customer panel BEFORE launching to validate the "understood not sold to" framing.

TONE: Customer-first, ethically rigorous, executive-ready. End with: "If we cross the creepiness line, here is the cohort we lose first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('NBC prompt copied.', 'success');
            });
        }
    }));
});
