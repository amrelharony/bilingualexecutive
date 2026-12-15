document.addEventListener('alpine:init', () => {
    Alpine.data('cfoReportComponent', () => ({
        inputs: {
            projectName: 'Cloud Migration Phase 1',
            initialCost: 500000, 
            monthlyCost: 20000,  
            monthlyHardSavings: 45000, 
            teamSize: 10,
            efficiencyGain: 15, 
            avgSalary: 120000, 
            confidence: 80 
        },
        results: null,
        loading: false, // Ensure this defaults to false

        calculate() {
            this.runFinancialModel();
        },

        runFinancialModel() {
            // Alpine and restored drafts can supply numeric strings.
            const i = { ...this.inputs };
            for (const key of ['initialCost','monthlyCost','monthlyHardSavings','teamSize','efficiencyGain','avgSalary','confidence']) {
                const value = i[key];
                const number = Number(value);
                if (value == null || String(value).trim() === '' || !Number.isFinite(number) || number < 0 ||
                    (['confidence','efficiencyGain'].includes(key) && number > 100)) {
                    this.results = null;
                    return;
                }
                i[key] = number;
            }
            
            // 1. Calculate Soft Benefits Value
            const monthlySalaryLoad = (i.teamSize * i.avgSalary) / 12;
            const rawSoftSavings = monthlySalaryLoad * (i.efficiencyGain / 100);
            const adjustedSoftSavings = rawSoftSavings * (i.confidence / 100);

            // 2. Build the Timeline (24 Months)
            let balance = -i.initialCost;
            let month = 0;
            let paybackMonth = null;
            let dataPoints = [];
            let minPoint = -i.initialCost || 0;

            for (month = 1; month <= 24; month++) {
                const monthlyNet = (i.monthlyHardSavings + adjustedSoftSavings) - i.monthlyCost;
                balance += monthlyNet;
                dataPoints.push(Math.round(balance));
                
                if (balance >= 0 && paybackMonth === null) {
                    paybackMonth = month;
                }
                if (balance < minPoint) minPoint = balance;
            }

            // 3. Final Metrics
            const totalValue = balance;
            const roi = i.initialCost === 0 ? null : (balance / i.initialCost) * 100;
            const hardOnlyMonthly = i.monthlyHardSavings - i.monthlyCost;
            const isHardPositive = hardOnlyMonthly > 0;

            // 4. Strategic Verdict
            let verdict = "";
            let color = "";
            
            if (i.initialCost === 0 && totalValue === 0) {
                verdict = "BREAK-EVEN";
                color = "text-slate-400";
            } else if (paybackMonth === null) {
                verdict = "MONEY PIT";
                color = "text-red-500";
            } else if (paybackMonth <= 12) {
                verdict = "SLAM DUNK";
                color = "text-green-400";
            } else if (!isHardPositive) {
                verdict = "STRATEGIC BET";
                color = "text-yellow-400";
            } else {
                verdict = "SOLID INVESTMENT";
                color = "text-blue-400";
            }

            this.results = {
                payback: i.initialCost === 0 ? "No upfront investment" : paybackMonth ? paybackMonth + (paybackMonth === 1 ? " Month" : " Months") : "> 2 Years",
                inputs: i,
                roi24: roi === null ? null : Math.round(roi),
                endingBalance: Math.round(balance),
                softContribution: Math.round((adjustedSoftSavings * 24)),
                hardContribution: Math.round(((i.monthlyHardSavings - i.monthlyCost) * 24) - i.initialCost),
                verdict,
                color,
                chartData: dataPoints,
                minPoint 
            };
        },

        // Advanced Prompt
        generateCFOReport() {
            if (!this.results) return "Run calculation first.";
            Alpine.store('gamification').trackToolUse('dt_tracker', 'radar');
            Alpine.store('gamification').trackPromptGenerated('radar');
            const r = this.results;
            const i = r.inputs;

            const hardStatus = r.hardContribution > 0 ? "Hard savings alone cover the outlay and running costs"
                : r.hardContribution === 0 ? "Hard savings and total costs balance over 24 months"
                : r.endingBalance >= 0 ? "Break-even depends on estimated efficiency gains"
                : "The project does not recover its costs within 24 months";

            return `ACT AS: A Chief Financial Officer (CFO).

## THE INVESTMENT CASE: "${i.projectName}"
I have modeled the P&L for this initiative over a 24-month horizon.
- **Initial Outlay:** $${i.initialCost.toLocaleString()}
- **Break-Even Point:** ${r.payback}
- **2-Year ROI:** ${r.roi24 === null ? "Not defined with zero upfront cost" : r.roi24 + "%"} (Net Value: $${r.endingBalance.toLocaleString()})
- **Financial Profile:** ${hardStatus}.

## VALUE COMPOSITION
- **Hard P&L Impact:** $${r.hardContribution.toLocaleString()} (Cost Reductions - Running Costs - Initial Outlay)
- **Strategic Value:** $${r.softContribution.toLocaleString()} (Efficiency Gains @ ${i.confidence}% Confidence)

## YOUR MISSION
Write a **Board Investment Memo** evaluating this spend and flag any case with no net gain.
1. **Cash flow:** ${r.minPoint < 0 ? "Assess the funding needed at the low point of $" + r.minPoint.toLocaleString() + " and whether the return justifies it." : "There is no projected cash deficit. Identify assumptions that could change this."}
2. **Efficiency:** ${r.softContribution ? "Explain how to verify the estimated efficiency gains in practice." : "No efficiency gains are included. Do not assume unmeasured savings."}
3. **The Risk Mitigation:** Propose a "Stage-Gate" funding model.

TONE: Fiscally responsible, forward-looking, rigorous.`;
        }
    }));
});
