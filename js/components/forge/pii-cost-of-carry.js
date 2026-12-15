document.addEventListener('alpine:init', () => {
    Alpine.data('piiCostOfCarryComponent', () => ({
        // PII Cost-of-Carry Calculator (book lines 691-707, Ch.2 — Equifax 2017)
        // The book metaphor: ungoverned PII is uranium, not oil. Stored properly = powers the city;
        // left in the basement = radioactive.
        //
        // This tool quantifies the *expected annual loss* of holding PII, given:
        //   - PII volume (millions of records)
        //   - Retention years (longer = more breach surface)
        //   - Encryption / governance level (reduces breach probability)
        //   - Per-breach fine baseline (Equifax: $700M for 147M records ≈ $4.76/record)
        // Output: annual carry cost + ROI of a deletion policy.

        portfolio: {
            scenario:        'Customer KYC archive',
            piiRecordsM:     50,    // millions
            retentionYears:  10,
            encryptedPct:    60,    // % of records that are properly encrypted at rest
            governedPct:     40,    // % with documented lineage / owner
            finePerRecord:   4.76,  // $ per record (Equifax baseline)
            classActionMult: 1.6,   // multiplier for class-action damages
            deletePolicyPct: 0      // % of records the proposed policy would delete
        },

        // Equifax benchmark: $700M settlement for 147M records over ~5-7 years of carry.
        equifaxBenchmark: { records: 147, settlementM: 700, ratePerRecord: 4.76 },

        loading: false,
        calculationTimer: null,
        result: null,

        init() {},

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('piicarry', 'forge');
                Alpine.store('gamification')?.trackCalculation('PII Cost-of-Carry');
            } catch (_) {}

            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 400);
        },

        runMath() {
            const p = this.portfolio;
            const recordsM      = parseFloat(p.piiRecordsM)   || 0;
            const recordsRaw    = recordsM * 1_000_000;
            const years         = parseInt(p.retentionYears)   || 0;
            const encryptedPct  = parseInt(p.encryptedPct)     || 0;
            const governedPct   = parseInt(p.governedPct)      || 0;
            const finePerRec    = parseFloat(p.finePerRecord)  || 0;
            const classMult     = parseFloat(p.classActionMult)|| 1;
            const deletePct     = Number(p.deletePolicyPct)  || 0;

            // ── Annual breach probability ────────────────────────────────
            // Industry baseline: 0.4% chance of a major data breach in a given year for a Tier-1 bank.
            // Reduced by encryption + governance.
            const baseBreachProb  = 0.004;
            const reduction       = ((encryptedPct / 100) * 0.6) + ((governedPct / 100) * 0.3);
            const adjustedProb    = baseBreachProb * (1 - reduction);

            // Cumulative breach probability over the retention window
            const cumulativeProb  = 1 - Math.pow(1 - adjustedProb, years);

            // ── Worst-case fine on the full portfolio ────────────────────
            const fullFineM       = (recordsRaw * finePerRec * classMult) / 1_000_000;

            // Expected annual loss = annualised breach probability × fine
            const annualLossM     = Math.round(fullFineM * adjustedProb * 100) / 100;
            const cumulativeLossM = Math.round(fullFineM * cumulativeProb * 100) / 100;

            // ── Toxicity score 0-100 (higher = more toxic) ───────────────
            const volumeFactor    = Math.min(1, recordsM / 100);            // 100M records = full
            const retentionFactor = Math.min(1, years / 15);                 // 15 years = full
            const govGapFactor    = 1 - reduction;                           // 0 = fully governed
            const toxicity        = Math.round(((volumeFactor * 30) + (retentionFactor * 30) + (govGapFactor * 40)));

            // ── Deletion ROI ─────────────────────────────────────────────
            // Cost to actually run the deletion: assume $50K per million records purged.
            const deletedRecordsM   = recordsM * (deletePct / 100);
            const deletionCostM     = (deletedRecordsM * 50_000) / 1_000_000; // $M
            // Expected fine reduction = the deleted % of fullFineM × cumulative breach prob
            const expectedFineReductionM = (fullFineM * (deletePct / 100)) * cumulativeProb;
            const deleteROI         = deletionCostM > 0 ? Math.round((expectedFineReductionM / deletionCostM) * 10) / 10 : null;

            // ── Verdict ──────────────────────────────────────────────────
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (toxicity >= 70) {
                verdict = 'RADIOACTIVE';
                verdictTitle = 'Radioactive Carry — Equifax-class exposure.';
                verdictDesc  = `${recordsM}M records × ${years}-year retention × ${(govGapFactor * 100).toFixed(0)}% governance gap. Cumulative breach probability ${(cumulativeProb * 100).toFixed(1)}% over the window. Worst-case settlement $${fullFineM.toFixed(0)}M.`;
                action       = 'STOP collecting new PII into this dataset until governance hits 80%+. Run an immediate deletion sweep on records past their retention obligation.';
                verdictColor = 'text-red-400'; verdictBg = 'bg-red-500/15 border-red-500/40';
            } else if (toxicity >= 40) {
                verdict = 'TOXIC';
                verdictTitle = 'Toxic Carry — manageable but compounding.';
                verdictDesc  = `Annual expected loss $${annualLossM}M. Without intervention this compounds to $${cumulativeLossM}M cumulative across the retention window.`;
                action = deleteROI == null
                    ? 'Enter a Proposed deletion-policy % above zero for eligible records to compare cleanup costs with the expected reduction in fines.'
                    : 'At ' + deletePct + '% deletion, the expected reduction in fines is ' + deleteROI + '× the cleanup cost. Check retention obligations before deleting any records.';
                verdictColor = 'text-amber-400'; verdictBg = 'bg-amber-500/15 border-amber-500/40';
            } else {
                verdict = 'MANAGED';
                verdictTitle = 'Managed Carry — within tolerance.';
                verdictDesc  = `Toxicity score ${toxicity}/100. Annual expected loss $${annualLossM}M.`;
                action       = 'Maintain quarterly retention-policy audits. Watch for governance drift as new datasets are onboarded.';
                verdictColor = 'text-green-400'; verdictBg = 'bg-green-500/15 border-green-500/40';
            }

            // Equifax comparison
            const equifaxRatio = recordsM > 0 ? Math.round((recordsM / this.equifaxBenchmark.records) * 100) / 100 : 0;

            this.result = {
                recordsM, years, encryptedPct, governedPct,
                adjustedProb: Math.round(adjustedProb * 10000) / 10000,
                cumulativeProb: Math.round(cumulativeProb * 1000) / 1000,
                fullFineM: Math.round(fullFineM * 10) / 10,
                annualLossM, cumulativeLossM,
                toxicity,
                deletedRecordsM, deletionCostM: Math.round(deletionCostM * 100) / 100,
                expectedFineReductionM: Math.round(expectedFineReductionM * 100) / 100,
                deleteROI,
                equifaxRatio,
                verdict, verdictTitle, verdictDesc, action, verdictColor, verdictBg
            };

            try {
                window.StorageHelpers?.save('piicarry', {
                    scenario: p.scenario,
                    recordsM, years, toxicity, annualLossM, cumulativeLossM, verdict,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            return `ACT AS: A Chief Privacy Officer briefing the audit committee on PII Cost-of-Carry (book Ch.2, Equifax pattern).

## DATA (PII COST-OF-CARRY)
- **Dataset**: ${this.portfolio.scenario}
- **Volume**: ${r.recordsM}M PII records (${r.equifaxRatio}× Equifax 147M)
- **Retention window**: ${r.years} years
- **Encryption coverage**: ${r.encryptedPct}%, Governance coverage: ${r.governedPct}%
- **Annualised breach probability**: ${(r.adjustedProb * 100).toFixed(2)}% (industry baseline 0.4%, reduced by governance)
- **Cumulative breach prob over window**: ${(r.cumulativeProb * 100).toFixed(1)}%
- **Worst-case settlement**: $${r.fullFineM.toFixed(0)}M (at $${this.portfolio.finePerRecord}/record × ${this.portfolio.classActionMult}× class-action multiplier)
- **Annual expected loss**: $${r.annualLossM}M
- **Cumulative expected loss**: $${r.cumulativeLossM}M
- **Toxicity score**: ${r.toxicity}/100
- **Deletion ROI** at ${this.portfolio.deletePolicyPct}% policy: ${r.deleteROI == null ? "not modeled" : r.deleteROI + "×"} (cost $${r.deletionCostM}M, fine reduction $${r.expectedFineReductionM}M)
- **Verdict**: ${r.verdictTitle}

## YOUR MISSION
1. **Honest read** (3 sentences): Translate the toxicity score into Board-language. What is the "Equifax moment" risk we are carrying right now?
2. **The Uranium parallel**: Briefly explain the book's metaphor — PII is uranium, not oil. Apply it to THIS dataset specifically.
3. **The deletion policy**: ${r.deleteROI == null ? "Compare deletion scenarios for legally eligible records." : r.deleteROI > 1 ? `Deletion ROI is ${r.deleteROI}× — make the case for a 90-day cleanup sprint with named accountable executive.` : `Deletion ROI is below 1×. Either the dataset is too small to matter, or the deletion cost assumption is wrong. Diagnose.`}
4. **Quick wins**: Name 3 specific records / fields / table-columns we could delete this week with no business impact.
5. **Anti-pattern watch**: Name the failure mode where the audit committee approves the deletion policy but Marketing / Legal / Sales each invoke a "we still need this" exception that defeats the purpose.
6. **Regulator pre-empt**: Draft the 60-word talking point the CEO uses if the DPA / regulator calls tomorrow asking why we still hold ${r.recordsM}M records.

TONE: Privacy-officer direct, business-grade, regulator-aware. End with: "If we don't act this quarter, here is the headline that prints first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('PII Cost-of-Carry prompt copied.', 'success');
            });
        }
    }));
});
