document.addEventListener('alpine:init', () => {
    Alpine.data('sandboxShieldsComponent', () => ({
        // Regulatory Sandbox Shields (book lines 3763-3835, Ch.7)
        // Three named shields a Lighthouse pilot can deploy to negotiate regulatory waiver:
        //
        //   1. VOLUME CAP    — Cap total exposure to a trivial number ($50K per loan, 500 customers).
        //                      Goal: even if EVERY loan defaults, balance-sheet impact = zero.
        //   2. MANUAL FALLBACK — Customer gets fast experience, but a human reviews each transaction
        //                        behind the scenes until the bot is proven safer than the human.
        //   3. PARALLEL RUN  — Read-only copy of mainframe data in cloud. New code processes the
        //                      copy. Cannot corrupt the source-of-truth ledger.
        //
        // Companion: FCA Regulatory Sandbox (5K-customer cap) — the canonical regulator-side framework.

        product: 'Instant SME Loan',

        // Volume Cap inputs
        volume: {
            customerCap:    500,    // # customers in sandbox
            valuePerTxn:    50,     // $K per transaction
            assumedDefault: 100,    // % default rate for worst-case stress
            bankCapital:    1500    // $M of bank capital (for comparison)
        },

        // Manual Fallback inputs
        fallback: {
            txnsPerDay:        100,
            humanReviewMins:   8,    // mins per review
            reviewerCostHr:    60,   // $ per hour fully loaded
            durationWeeks:     12,   // weeks of parallel running before lifting fallback
            confidenceTarget:  95    // % bot agreement with human required to lift fallback
        },

        // Parallel Run inputs
        parallel: {
            srcSystemCost:     100,  // $K monthly cost to maintain mainframe feed
            cloudCopyCost:     30,   // $K monthly cost of cloud read-only mirror
            durationMonths:    6,    // months of parallel run
            corruptionRisk:    0.05  // baseline % chance of corrupting prod if no parallel run
        },

        loading: false,
        calculationTimer: null,
        result: null,

        init() {},

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('shields', 'forge');
                Alpine.store('gamification')?.trackCalculation('Sandbox Shields');
            } catch (_) {}

            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 400);
        },

        runMath() {
            // ── 1. Volume Cap ────────────────────────────────────────────
            const v = this.volume;
            const totalSandboxExposure = v.customerCap * v.valuePerTxn;             // $K
            const stressLossUSD        = totalSandboxExposure * (v.assumedDefault / 100); // $K
            const stressLossM          = stressLossUSD / 1000;                       // $M
            if (!Number.isFinite(Number(v.bankCapital)) || !(v.bankCapital > 0)) {
                this.result = null;
                return;
            }
            const capitalImpactPct = (stressLossM / v.bankCapital) * 100;
            const fiduciaryShieldOK    = capitalImpactPct < 0.05; // < 0.05% of capital = trivial

            // ── 2. Manual Fallback ───────────────────────────────────────
            const f = this.fallback;
            const reviewMinsPerDay     = f.txnsPerDay * f.humanReviewMins;
            const reviewersFTE         = reviewMinsPerDay / (8 * 60); // 8h day
            const reviewerCostPerWk    = reviewersFTE * f.reviewerCostHr * 40;       // 40h/week
            const fallbackTotalCost    = Math.round(reviewerCostPerWk * f.durationWeeks);
            // Cost per "training sample" (each txn improves the bot by being reviewed)
            const samplesPerWk         = f.txnsPerDay * 5;
            const totalSamples         = samplesPerWk * f.durationWeeks;
            const costPerSample        = totalSamples > 0 ? Math.round(fallbackTotalCost / totalSamples * 100) / 100 : 0;

            // ── 3. Parallel Run ──────────────────────────────────────────
            const p = this.parallel;
            const parallelMonthlyCost  = p.srcSystemCost + p.cloudCopyCost;          // $K/mo
            const parallelTotalCost    = parallelMonthlyCost * p.durationMonths;     // $K total
            // What you AVOID: corruption risk × catastrophic remediation cost
            // Rule of thumb: production-data corruption in a regulated bank = $50M remediation
            const corruptionAvoidedM   = p.corruptionRisk * 50;                      // $M expected loss avoided
            const parallelROI          = (parallelTotalCost / 1000) > 0
                ? Math.round((corruptionAvoidedM / (parallelTotalCost / 1000)) * 10) / 10
                : 0;

            // ── Aggregate verdict ────────────────────────────────────────
            const totalShieldCost = (fallbackTotalCost / 1000) + (parallelTotalCost / 1000); // $M (volume-cap is "free")
            const verdictParts = [];
            if (fiduciaryShieldOK)              verdictParts.push('✓ Volume Cap is fiduciary-sound');
            else                                verdictParts.push('✗ Volume Cap exposure too large');
            if (f.confidenceTarget >= 90)       verdictParts.push('✓ Fallback confidence target ≥ 90%');
            else                                verdictParts.push('⚠ Fallback confidence target < 90%');
            if (parallelROI >= 1)               verdictParts.push(`✓ Parallel-Run ROI ${parallelROI}×`);
            else                                verdictParts.push(`⚠ Parallel-Run ROI ${parallelROI}× — justify or skip`);

            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (fiduciaryShieldOK && parallelROI >= 1) {
                verdict = 'SHIELDS HOLD';
                verdictTitle = 'Sandbox Shields Hold — pilot is regulator-defensible.';
                verdictDesc  = `All three shields configured. Total shield cost $${totalShieldCost.toFixed(2)}M (versus catastrophic-loss avoided of $${corruptionAvoidedM.toFixed(1)}M).`;
                action       = 'Take this 1-pager to the CRO and the regulator. The Volume Cap math gives you fiduciary cover; the Fallback gives you compliance cover; the Parallel Run gives you operational cover.';
                verdictColor = 'text-green-400'; verdictBg = 'bg-green-500/15 border-green-500/40';
            } else if (!fiduciaryShieldOK) {
                verdict = 'CAP TOO LARGE';
                verdictTitle = 'Volume Cap fails the fiduciary test.';
                verdictDesc  = `Stress-loss = $${stressLossM.toFixed(1)}M = ${capitalImpactPct.toFixed(2)}% of capital. The book benchmark is < 0.05%.`;
                action       = `Either reduce customer cap (currently ${v.customerCap}) or reduce $/txn (currently $${v.valuePerTxn}K). Goal: stress-loss < $${(v.bankCapital * 0.0005).toFixed(2)}M.`;
                verdictColor = 'text-red-400'; verdictBg = 'bg-red-500/15 border-red-500/40';
            } else {
                verdict = 'WEAK SHIELDS';
                verdictTitle = 'Shields configured but ROI is borderline.';
                verdictDesc  = 'The Volume Cap holds, but the cost/value ratio of Fallback or Parallel-Run needs tuning.';
                action       = 'Stretch the Fallback duration, or shorten Parallel-Run by automating the diff-comparison.';
                verdictColor = 'text-amber-400'; verdictBg = 'bg-amber-500/15 border-amber-500/40';
            }

            this.result = {
                volumeCap:    { totalSandboxExposure, stressLossM: Math.round(stressLossM * 10) / 10, capitalImpactPct: Math.round(capitalImpactPct * 100) / 100, fiduciaryShieldOK },
                fallback:     { reviewersFTE: Math.round(reviewersFTE * 10) / 10, reviewerCostPerWk: Math.round(reviewerCostPerWk), fallbackTotalCost, totalSamples, costPerSample },
                parallel:     { parallelMonthlyCost, parallelTotalCost, corruptionAvoidedM, parallelROI },
                totalShieldCost: Math.round(totalShieldCost * 100) / 100,
                verdictParts,
                verdict, verdictTitle, verdictDesc, action, verdictColor, verdictBg
            };

            try {
                window.StorageHelpers?.save('shields', {
                    product: this.product,
                    volume: { ...this.volume }, fallback: { ...this.fallback }, parallel: { ...this.parallel },
                    verdict, totalShieldCost,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            return `ACT AS: A Risk Officer reviewing a Lighthouse pilot's three Regulatory Sandbox Shields (book Ch.7) before it goes to the FCA-equivalent regulator.

## DATA (SANDBOX SHIELDS)
- **Product**: ${this.product}
- **Volume Cap**: ${this.volume.customerCap} customers × $${this.volume.valuePerTxn}K = $${(r.volumeCap.totalSandboxExposure/1000).toFixed(1)}M sandbox exposure. Worst-case stress loss = $${r.volumeCap.stressLossM}M = ${r.volumeCap.capitalImpactPct}% of capital. Fiduciary shield: ${r.volumeCap.fiduciaryShieldOK ? 'OK' : 'FAILS'}.
- **Manual Fallback**: ${r.fallback.reviewersFTE} reviewers FTE, ${this.fallback.durationWeeks} weeks, ${r.fallback.totalSamples} review samples, total cost $${(r.fallback.fallbackTotalCost/1000).toFixed(2)}M. Confidence target ${this.fallback.confidenceTarget}%.
- **Parallel Run**: $${r.parallel.parallelMonthlyCost}K/mo × ${this.parallel.durationMonths}mo = $${(r.parallel.parallelTotalCost/1000).toFixed(2)}M, avoiding $${r.parallel.corruptionAvoidedM.toFixed(1)}M of corruption risk. ROI ${r.parallel.parallelROI}×.
- **Verdict**: ${r.verdictTitle}

## YOUR MISSION
1. **Honest read** (3 sentences): Are these three shields enough to convince our CRO to sign the waiver? Yes or no.
2. **The Regulator pitch**: Write the 100-word paragraph the bank's lawyer takes to the regulator that argues "Volume-Capped Experiment" rather than "we are launching unregulated."
3. **The Volume Cap stress test**: ${r.volumeCap.fiduciaryShieldOK ? 'OK now — but if we ramp the cap to 5,000 customers (FCA Sandbox limit), does the math still hold?' : 'CURRENT CAP TOO LARGE — recalculate with what figures?'}
4. **The Fallback exit criteria**: When does the Manual Fallback get LIFTED? Specify the bot-vs-human agreement threshold and the volume of decisions that must clear it before lift.
5. **Anti-pattern watch**: Name the failure mode where each shield works individually but the THREE together create a false sense of safety (e.g. team starts cutting corners because "the shields will catch it").

TONE: Risk-officer direct, regulator-aware, business-pragmatic. End with: "If we lift the shields too early, here is what breaks first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Sandbox-Shields prompt copied.', 'success');
            });
        }
    }));
});
