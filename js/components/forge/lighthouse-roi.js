document.addEventListener('alpine:init', () => {
    Alpine.data('lighthouseRoiComponent', () => ({
        inputs: {
            name: '',
            duration_weeks: 12,
            squad_cost_per_week: 15000,
            software_cost: 25000, // One-time Lic/Setup
            revenue_generated: 0, // Annual
            cost_avoided: 150000, // Annual
            old_cycle_time: 20,   // Weeks
            new_cycle_time: 2     // Weeks
        },
        results: null,

        formatWeeks(value) {
            return value.toLocaleString('en-US', { maximumFractionDigits: 3 }) + (value === 1 ? ' week' : ' weeks');
        },

        formatMoney(value) {
            // Fractional staffing costs can leave a real sub-cent shortfall.
            const amount = Number(value);
            const precision = amount && Math.abs(amount) < .01 ?
                { maximumSignificantDigits: 3 } : { minimumFractionDigits: 0, maximumFractionDigits: 2 };
            return amount.toLocaleString('en-US', { style: 'currency', currency: 'USD', ...precision });
        },

        calculate() {
            const projectName = this.inputs.name?.trim();
            if (!projectName) {
                this.results = null;
                return _toast("Please name the project.", 'warning');
            }
            Alpine.store('gamification').trackToolUse('roi', 'forge');
            Alpine.store('gamification').trackCalculation('Pilot ROI');
            
            const i = this.inputs;
            
            // 1. COSTS (Investment)
            const laborCost = i.duration_weeks * i.squad_cost_per_week;
            const totalInvestment = laborCost + Number(i.software_cost);
            
            // 2. RETURNS (Annualized Value)
            const annualValue = Number(i.revenue_generated) + Number(i.cost_avoided);
            // Only remove binary arithmetic noise at parity (e.g. 0.1 + 0.2).
            // A real loss must survive even when the displayed ROI is tiny.
            const difference = annualValue - totalInvestment;
            const netProfit1Year = Math.abs(difference) <= Number.EPSILON * Math.max(annualValue,totalInvestment) ? 0 : difference;
            
            // 3. ROI %
            const roiPercent = totalInvestment === 0 ? null : (netProfit1Year / totalInvestment) * 100;
            const roiText = roiPercent === null ? '' : roiPercent.toLocaleString('en-US',
                Math.abs(roiPercent) < .001 ? {maximumSignificantDigits:3} : {maximumFractionDigits:3}) + '%';

            // 4. Payback Period (Months)
            // (Investment / Monthly Value)
            const monthlyValue = annualValue / 12;
            const paybackMonths = !totalInvestment ? 0 : monthlyValue <= 0 ? 'Never' : Number((totalInvestment / monthlyValue).toFixed(1));

            // 5. Cost of Delay (CoD)
            // Value per week lost if we delay launch
            const weeklyValue = Math.round(annualValue / 52);

            // 6. Speed Multiplier
            const speedFactor = i.new_cycle_time > 0 ? parseFloat((i.old_cycle_time / i.new_cycle_time).toFixed(1)) : 0;

            // 7. Verdict Logic
            let verdict = "BREAK-EVEN";
            let color = "text-yellow-500";
            
            if (roiPercent === null) {
                verdict = "NO UP-FRONT INVESTMENT";
            } else if (netProfit1Year > 0) {
                verdict = "POSITIVE FIRST-YEAR RETURN";
                color = "text-green-400";
            } else if (netProfit1Year < 0) {
                verdict = "FIRST-YEAR SHORTFALL";
                color = "text-red-500";
            }

            const duration = paybackMonths === 0 ? 'under 0.1' :
                paybackMonths === 12 && netProfit1Year ? (netProfit1Year < 0 ? 'just over 12' : 'just under 12') :
                String(paybackMonths);
            const payback = !totalInvestment ? 'No upfront cost to recover.' :
                !annualValue ? 'No payback with zero annual benefit.' :
                'Estimated payback in ' + duration + (paybackMonths === 1 ? ' month.' : ' months.');
            const compactPayback = !totalInvestment ? payback : !annualValue ? 'no payback' : duration+' mo payback';
            const nextStep = !totalInvestment ? 'Check for missing setup or staffing costs before using this estimate.' :
                netProfit1Year < 0 ? 'To break even in year one, reduce costs or raise benefits by ' + this.formatMoney(-netProfit1Year) + '.' :
                netProfit1Year === 0 ? 'You break even in year one. Test what happens if costs rise or benefits arrive late.' :
                'Check whether your projected savings and revenue will last the full year.';
            const oldWeeks = Number(i.old_cycle_time);
            const newWeeks = Number(i.new_cycle_time);
            const cycleChange = oldWeeks === newWeeks ? 'No change' :
                this.formatWeeks(Math.abs(oldWeeks - newWeeks)) + (newWeeks < oldWeeks ? ' faster' : ' slower');
            this.results = {
                projectName, oldWeeks, newWeeks, cycleChange, nextStep, payback, compactPayback, roiText,
                totalInvestment,
                annualValue,
                netProfit1Year,
                roiPercent,
                paybackMonths,
                weeklyValue, // Cost of Delay
                speedFactor,
                verdict,
                color
            };
        },

        // --- ADVANCED PROMPT GENERATOR ---
        generateROIPrompt() {
            if (!this.results) return "Calculate metrics first.";
            const r = this.results;
            return [
                'Pilot ROI · Review the projected first year after launch for ' + r.projectName + '.',
                'Upfront investment: ' + this.formatMoney(r.totalInvestment),
                'Annual revenue and savings: ' + this.formatMoney(r.annualValue),
                'First-year ROI: ' + (r.roiText || 'Undefined with zero investment'),
                r.payback + ' This assumes benefits accrue evenly after launch.',
                'Cycle time: ' + this.formatWeeks(r.oldWeeks) + ' → ' + this.formatWeeks(r.newWeeks) + '.',
                'Estimated weekly benefit: ' + this.formatMoney(r.weeklyValue),
                'Explain the result, show what must hold for the pilot to break even and identify the assumptions to verify before a funding decision.'
            ].join('\n');
        }
    }));
});
