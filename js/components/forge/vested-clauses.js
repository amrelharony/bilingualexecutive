document.addEventListener('alpine:init', () => {
    Alpine.data('vestedClausesComponent', () => ({
        // Vested Outsourcing — Bonus/Malus Calculator (book Ch.6, lines 3412-3502)
        // Microsoft & Accenture pattern: rewrite contract from Level 2 (T&M / headcount-based)
        // to Level 3 (outcome-based). Vendor keeps margin from automation.
        // Result: Microsoft saved 30% on operating costs; accuracy improved to 99.5%.
        //
        // Three canonical clauses from book lines 3412-3462:
        //   Clause 1 — "Agile Capacity"     (fixed FTE, dynamic scope via backlog)
        //   Clause 2 — "Upside Bonus"        (Performance Bonus Pool 15% of contract value, contingent on KPIs)
        //   Clause 3 — "Stability Malus"     (Service Credit penalty: 5% monthly fee per hour of Sev-1 outage, capped 50%)

        contract: {
            vendorName:        'Acme Consulting',
            annualValueM:      8.0,    // $M annual contract
            durationYears:     3,
            ftePeak:           20,
            currentModel:      'tnm',  // 'tnm' | 'fixed' | 'outcome'
        },

        // KPI definitions for the Bonus Pool. Each KPI has a target + weight.
        kpis: [
            { id: 'adoption',  label: 'Digital Adoption Rate',     unit: '%',     target: 20, weight: 30, current: 12 },
            { id: 'csat',      label: 'CSAT (1-5)',                 unit: '/5',    target: 4.5, weight: 30, current: 3.8 },
            { id: 'ttm',       label: 'Time-to-Market (days)',      unit: 'days',  target: 14,  weight: 25, current: 28, lowerIsBetter: true },
            { id: 'defect',    label: 'Defect Escape Rate',          unit: '/sprint', target: 2,  weight: 15, current: 5,  lowerIsBetter: true }
        ],

        // Bonus / Malus parameters
        params: {
            bonusPoolPct:      15,     // book default: 15%
            severityPenaltyPct:5,      // % of monthly fee per hour of Sev-1 outage
            penaltyCapPct:     50,     // capped at 50% of monthly fee
            sev1HoursPerYear:  6,      // assumed Sev-1 outage hours over a year
            automationSavingsPct: 25   // vendor automates: keep 50% of saving as their profit (Vested principle)
        },

        loading: false,
        calculationTimer: null,
        result: null,

        init() {},

        toggleKpi(k) { /* placeholder for future filter */ },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('vested', 'forge');
                Alpine.store('gamification')?.trackCalculation('Vested Clauses');
            } catch (_) {}

            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 400);
        },

        runMath() {
            const c = this.contract;
            const p = this.params;

            // ── KPI scoring: per-KPI achievement % toward target ──
            const kpiResults = this.kpis.map(k => {
                const cur = parseFloat(k.current) || 0;
                const tgt = Number(k.target);
                let pct;
                if (tgt === 0) {
                    pct = k.lowerIsBetter && cur !== 0 ? 0 : 100;
                } else if (k.lowerIsBetter) {
                    // Lower = better. Achievement = how far below target you are.
                    // Hit at target = 100%, half target = 200% (capped).
                    pct = Math.max(0, Math.min(150, Math.round((tgt / Math.max(cur, 0.01)) * 100)));
                } else {
                    pct = Math.max(0, Math.min(150, Math.round((cur / tgt) * 100)));
                }
                return { ...k, achievement: pct, weighted: (pct * k.weight) / 100 };
            });

            // Weighted average achievement (0-150)
            const weightedAchievement = kpiResults.reduce((s, k) => s + k.weighted, 0);
            // Bonus pool unlocked = weighted achievement × max bonus pool size (caps at 100% if achievement >= 100%)
            const bonusEligibility   = Math.min(100, weightedAchievement);
            const annualValue        = c.annualValueM;
            const maxBonusPoolM      = (annualValue * p.bonusPoolPct) / 100;
            const bonusPaidM         = Math.round((maxBonusPoolM * (bonusEligibility / 100)) * 100) / 100;

            // ── Stability Malus: Sev-1 outage penalty ──
            const monthlyFeeM        = annualValue / 12;
            const malusPerHrM        = monthlyFeeM * (p.severityPenaltyPct / 100);
            const monthlyCapM        = monthlyFeeM * (p.penaltyCapPct / 100);
            // Calculate annual malus: hours × malus/hr, capped per month then summed
            // Simplified: assume hours spread evenly across year; if total > 12 × cap, cap it.
            const annualMalusUncapped = p.sev1HoursPerYear * malusPerHrM;
            const annualMalusM        = Math.min(annualMalusUncapped, monthlyCapM * 12);

            // ── Vested Automation Savings ──
            // Vendor automates work, total contract delivery cost drops by automationSavingsPct.
            // Under Vested, the saving is split 50/50 (vendor keeps half as profit, bank keeps half).
            const savingsM           = annualValue * (p.automationSavingsPct / 100);
            const vendorKeepsM       = savingsM * 0.5;
            const bankKeepsM         = savingsM * 0.5;

            // Net financial flow under each contract model (annualised)
            const tnmCost            = annualValue;
            const fixedCost          = annualValue * 0.95;       // 5% discount for fixed-price commitment, no upside
            const outcomeCost        = annualValue + bonusPaidM - annualMalusM - bankKeepsM;
            // Net vendor margin (vendor's perspective) under outcome:
            const vendorMargin       = bonusPaidM + vendorKeepsM - annualMalusM;

            // Cost-saving vs current model
            const currentCost        = c.currentModel === 'tnm' ? tnmCost : (c.currentModel === 'fixed' ? fixedCost : outcomeCost);
            const switchSavingM      = c.currentModel === 'outcome' ? 0 : Math.round((currentCost - outcomeCost) * 100) / 100;

            // Months of the penalty cap that the outages have used. No malus is never a crisis, even with a cap of 0.
            const usesCap            = months => annualMalusM > 0 && annualMalusM >= monthlyCapM * months;
            const malusCapUsedPct    = annualMalusM > 0 ? Math.round((annualMalusM / (monthlyCapM * 12)) * 100) : 0;

            // Verdict
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (bonusEligibility >= 100 && !usesCap(1)) {
                verdict = 'WIN-WIN';
                verdictTitle = 'Win-Win — vendor earns the full Bonus Pool, bank gets the savings.';
                verdictDesc  = `KPI achievement ${weightedAchievement.toFixed(0)}%. Bonus paid $${bonusPaidM}M. Malus $${annualMalusM.toFixed(2)}M. Bank keeps $${bankKeepsM.toFixed(2)}M of automation savings.`;
                action       = 'Lock in this contract structure for the next renewal. This is the Microsoft / Accenture Vested template (30% saved, 99.5% accuracy).';
                verdictColor = 'text-green-400'; verdictBg = 'bg-green-500/15 border-green-500/40';
            } else if (bonusEligibility >= 60 && !usesCap(6)) {
                verdict = 'CONTRACT WORKING';
                verdictTitle = 'Contract working — vendor partially earning bonus, malus tolerable.';
                verdictDesc  = `KPI achievement ${weightedAchievement.toFixed(0)}%. Bonus paid $${bonusPaidM}M of $${maxBonusPoolM.toFixed(2)}M max. Malus $${annualMalusM.toFixed(2)}M.`;
                action       = 'Identify the lowest-scoring KPI. Hold a vendor QBR specifically about that metric. Adjust the weight only at next contract renewal.';
                verdictColor = 'text-blue-400'; verdictBg = 'bg-blue-500/15 border-blue-500/40';
            } else if (usesCap(6)) {
                verdict = 'STABILITY CRISIS';
                verdictTitle = `Stability Crisis: outages have used ${malusCapUsedPct}% of the malus cap.`;
                verdictDesc  = `Annual malus $${annualMalusM.toFixed(2)}M, against a yearly cap of $${(monthlyCapM * 12).toFixed(2)}M. The contract is bleeding.`;
                action       = 'Trigger the contract\'s remediation clause. If the vendor cannot bring Sev-1 hours below 4/year, switch to a different vendor at next break clause.';
                verdictColor = 'text-red-400'; verdictBg = 'bg-red-500/15 border-red-500/40';
            } else {
                verdict = 'BONUS NOT EARNED';
                verdictTitle = 'Bonus not earned — vendor falling short on KPIs.';
                verdictDesc  = `KPI achievement only ${weightedAchievement.toFixed(0)}%. Vendor earning $${bonusPaidM}M of $${maxBonusPoolM.toFixed(2)}M max bonus.`;
                action       = 'Run the Vested check: does the vendor have authority to fix the KPIs, or is the bank itself blocking them? If the bank is the blocker, no bonus structure will help.';
                verdictColor = 'text-amber-400'; verdictBg = 'bg-amber-500/15 border-amber-500/40';
            }

            this.result = {
                kpiResults, weightedAchievement, bonusEligibility,
                annualValue, maxBonusPoolM, bonusPaidM,
                monthlyFeeM, malusPerHrM, monthlyCapM, annualMalusM, malusCapUsedPct,
                savingsM, vendorKeepsM, bankKeepsM,
                tnmCost, fixedCost, outcomeCost, vendorMargin, switchSavingM,
                verdict, verdictTitle, verdictDesc, action, verdictColor, verdictBg
            };

            try {
                window.StorageHelpers?.save('vested', {
                    vendor: c.vendorName, value: c.annualValueM,
                    weightedAchievement, bonusPaidM, annualMalusM, switchSavingM,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const kpiList = r.kpiResults.map(k => `- ${k.label}: ${k.current}${k.unit} vs target ${k.target}${k.unit} (achievement ${k.achievement}%, weight ${k.weight}%)`).join('\n');

            return `ACT AS: A Vendor Management Office director negotiating the renewal of a strategic supplier on Vested Outsourcing principles (book Ch.6, MS+Accenture pattern).

## DATA
- **Vendor**: ${this.contract.vendorName}
- **Annual contract value**: $${r.annualValue}M (${this.contract.durationYears}-year)
- **Current model**: ${this.contract.currentModel === 'tnm' ? 'Time & Materials' : (this.contract.currentModel === 'fixed' ? 'Fixed Price' : 'Outcome-based')}

### KPI Performance
${kpiList}
- **Weighted achievement**: ${r.weightedAchievement.toFixed(0)}%

### Bonus Pool
- Max pool: $${r.maxBonusPoolM.toFixed(2)}M (${this.params.bonusPoolPct}% of contract)
- Earned this year: $${r.bonusPaidM}M

### Stability Malus
- Per-hour penalty: $${r.malusPerHrM.toFixed(3)}M
- Monthly cap: $${r.monthlyCapM.toFixed(2)}M
- Annual malus this year: $${r.annualMalusM.toFixed(2)}M (${this.params.sev1HoursPerYear} Sev-1 hours)

### Vested Automation Split
- Total automation savings: $${r.savingsM.toFixed(2)}M
- Vendor keeps: $${r.vendorKeepsM.toFixed(2)}M
- Bank keeps: $${r.bankKeepsM.toFixed(2)}M

### Verdict
${r.verdictTitle}

## YOUR MISSION
1. **Renewal stance** (3 sentences): Renew, renegotiate, or replace? Justify based on the bonus/malus performance.
2. **The MS+Accenture parallel**: Briefly explain how Microsoft achieved 30% savings and 99.5% accuracy by letting Accenture KEEP the automation margin. What is the equivalent move here?
3. **The KPI rebalance**: Identify the worst-performing KPI. Should you adjust the weight, or is the vendor unable to influence it? If the bank is the blocker, name the internal accountability.
4. **The malus negotiation**: ${r.verdict === 'STABILITY CRISIS' ? 'Outages have used ' + r.malusCapUsedPct + '% of the malus cap. Either tighten the SLA or switch vendors at the break.' : 'Malus is tolerable; do not waste negotiation capital tightening it further.'}
5. **Anti-pattern watch**: Name the failure mode where the bonus pool is "earned" because the bank quietly lowered the targets at last QBR.
6. **Board ask**: Specify the one decision the board needs to make to unlock the Vested upside.

TONE: Vendor-management direct, contract-literate, business-grade. End with: "If we don't restructure by next renewal, here is who eats our margin first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Vested-Clauses prompt copied.', 'success');
            });
        }
    }));
});
