document.addEventListener('alpine:init', () => {
    Alpine.data('excelFragilityComponent', () => ({
        // Phase 3.1 — Excel Fragility Score (Ch.2)
        // Per-spreadsheet 0-100 fragility scorer (volume × regulatory criticality
        // × key-person risk). Complements excel-factory-cost (cost-only) with a
        // failure-probability + blast-radius view inspired by JPM London Whale.
        loading: false,
        result: null,
        _chartInst: null,

        sheets: [
            { name: 'CCAR / DFAST stress test workbook', vol: 5, regCrit: 5, keyPerson: 5, age: 5, version: 'No', testCoverage: 'No', macros: 5, externalLinks: 5 },
            { name: 'Daily VAR consolidator',            vol: 4, regCrit: 5, keyPerson: 4, age: 4, version: 'No', testCoverage: 'Partial', macros: 3, externalLinks: 4 },
            { name: 'IFRS 9 ECL adjustment file',        vol: 3, regCrit: 5, keyPerson: 3, age: 3, version: 'Yes', testCoverage: 'Partial', macros: 4, externalLinks: 5 },
            { name: 'Financial planning model',          vol: 3, regCrit: 4, keyPerson: 4, age: 4, version: 'No', testCoverage: 'No', macros: 2, externalLinks: 3 },
            { name: 'Treasury liquidity tracker',        vol: 4, regCrit: 4, keyPerson: 3, age: 3, version: 'Yes', testCoverage: 'No', macros: 3, externalLinks: 4 }
        ],

        addSheet() {
            this.sheets.push({ name: window.RadarRows.next(this.sheets, 'New spreadsheet'), vol: 1, regCrit: 1, keyPerson: 1, age: 1, version: 'Yes', testCoverage: 'Yes', macros: 1, externalLinks: 1 });
        },
        removeSheet(i) { this.sheets.splice(i, 1); },

        calculate() {
            try { Alpine.store('gamification')?.trackToolUse('excelfragility', 'radar'); Alpine.store('gamification')?.trackCalculation('Excel Fragility'); } catch (_) {}
            this.loading = true; this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            // Per-sheet fragility = weighted sum of risk dims, normalised 0..100
            // Dimensions all scored 1..5; version & testCoverage are categorical mitigators
            const evaluated = (window.RadarRows?.labeled(this.sheets) ?? this.sheets).map(s => {
                const vol = Math.max(1, Math.min(5, parseInt(s.vol) || 1));
                const regCrit = Math.max(1, Math.min(5, parseInt(s.regCrit) || 1));
                const keyPerson = Math.max(1, Math.min(5, parseInt(s.keyPerson) || 1));
                const age = Math.max(1, Math.min(5, parseInt(s.age) || 1));
                const macros = Math.max(1, Math.min(5, parseInt(s.macros) || 1));
                const links = Math.max(1, Math.min(5, parseInt(s.externalLinks) || 1));

                // Mitigator multipliers
                const versionMult = s.version === 'Yes' ? 0.85 : (s.version === 'Partial' ? 0.93 : 1.0);
                const testMult    = s.testCoverage === 'Yes' ? 0.80 : (s.testCoverage === 'Partial' ? 0.92 : 1.0);

                // Weighted risk (1..5 -> 0..100)
                const weights = { vol: 0.10, regCrit: 0.30, keyPerson: 0.20, age: 0.10, macros: 0.15, links: 0.15 };
                const raw =
                    (vol - 1) / 4       * weights.vol +
                    (regCrit - 1) / 4   * weights.regCrit +
                    (keyPerson - 1) / 4 * weights.keyPerson +
                    (age - 1) / 4       * weights.age +
                    (macros - 1) / 4    * weights.macros +
                    (links - 1) / 4     * weights.links;
                const fragility = Math.round(raw * versionMult * testMult * 100);

                let tier, color, action;
                if (fragility >= 75) {
                    tier = 'WHALE-CLASS'; color = 'text-red-500';
                    action = 'STOP. Migrate to engineered system this quarter.';
                } else if (fragility >= 55) {
                    tier = 'HIGH FRAGILITY'; color = 'text-red-400';
                    action = 'Add tests + version control NOW; plan migration this half.';
                } else if (fragility >= 30) {
                    tier = 'BRITTLE'; color = 'text-orange-400';
                    action = 'Document + harden; target migration year+1.';
                } else {
                    tier = 'ACCEPTABLE'; color = 'text-yellow-400';
                    action = 'Maintain controls; review quarterly.';
                }

                return { ...s, vol, regCrit, keyPerson, age, macros, externalLinks: links, fragility, tier, color, action };
            });

            // Aggregate
            const portfolioFragility = evaluated.length === 0 ? 0 : Math.round(evaluated.reduce((s, e) => s + e.fragility, 0) / evaluated.length);
            const whaleClass = evaluated.filter(e => e.fragility >= 75).length;
            const highFrag = evaluated.filter(e => e.fragility >= 55).length;
            const ranked = [...evaluated].sort((a, b) => b.fragility - a.fragility);

            // Estimated whale-loss exposure (rough): regCrit 5 + fragility 75+ = $10M+, scaling
            const whaleLoss = evaluated.reduce((s, e) => {
                if (e.fragility >= 75 && e.regCrit === 5) return s + 50_000_000;
                if (e.fragility >= 75) return s + 10_000_000;
                if (e.fragility >= 55 && e.regCrit >= 4) return s + 5_000_000;
                if (e.fragility >= 55) return s + 1_000_000;
                if (e.fragility >= 30) return s + 250_000;
                return s + 25_000;
            }, 0);

            // Verdict
            let portfolio, color, desc;
            if (whaleClass >= 1) {
                portfolio = 'JPM-WHALE EXPOSURE';
                color = 'text-red-500';
                desc = `${whaleClass} spreadsheet${whaleClass > 1 ? 's' : ''} could cause a regulator-grade incident. Treat as P0.`;
            } else if (highFrag >= 1) {
                portfolio = 'HIGH FRAGILITY';
                color = 'text-red-400';
                desc = 'No whale-class file, but several high-fragility sheets are one personnel change from a control breakdown.';
            } else if (portfolioFragility >= 30) {
                portfolio = 'BRITTLE PORTFOLIO';
                color = 'text-orange-400';
                desc = 'Mixed posture. Hardening over the next 12 months will materially reduce blast radius.';
            } else {
                portfolio = 'ACCEPTABLE';
                color = 'text-green-400';
                desc = 'Most sheets are documented + version-controlled. Maintain via quarterly reviews.';
            }

            this.result = {
                evaluated, ranked, portfolioFragility,
                whaleClass, highFrag, whaleLoss,
                portfolio, color, desc,
                barLabels: ranked.map(r => r.name.length > 22 ? r.name.slice(0, 20) + '…' : r.name),
                barValues: ranked.map(r => r.fragility)
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chartInst = window.ChartHelpers.renderBarChart(
                        'excelFragilityChart',
                        this.result.barLabels,
                        [{ label: 'Fragility 0..100', data: this.result.barValues }],
                        this._chartInst,
                        { yLabel: 'Fragility score', yMax: 100 }
                    );
                }
            });

            try { window.StorageHelpers?.save('excelfragility', { portfolioFragility, whaleClass, portfolio, timestamp: Date.now() }, 10); } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const lines = r.ranked.map(s => `- ${s.name}: ${s.fragility}/100 (${s.tier}) | reg ${s.regCrit}/5, key-person ${s.keyPerson}/5, version ${s.version}, tests ${s.testCoverage}`).join('\n');
            return `ACT AS: A Chief Risk Officer briefing the board on End-User Computing (EUC) fragility, post-JPM-London-Whale.

## DATA (EXCEL FRAGILITY AUDIT)
Portfolio fragility: ${r.portfolioFragility}/100
Verdict: ${r.portfolio} — ${r.desc}
Whale-class spreadsheets: ${r.whaleClass}
High-fragility spreadsheets: ${r.highFrag}
Estimated worst-case loss exposure: $${r.whaleLoss.toLocaleString()}

### Per-sheet fragility (sorted)
${lines}

## YOUR MISSION
1. Pick the SINGLE highest-priority sheet to migrate. Justify with regulatory criticality + key-person risk + worst-case loss.
2. For that sheet, name (a) the engineered replacement (data warehouse / Python service / vendor product), (b) the parallel-run period, (c) the kill-criterion that proves the new system is correct.
3. Pre-empt the 2 likely objections from the business owner ("Excel is faster", "we trust the model") and rebut each in one paragraph.
4. Define the "EUC inventory KPI" the board sees quarterly. One leading metric, one lagging.
5. Draft the 80-word note to the audit committee acknowledging the current EUC inventory cannot survive a regulator review and committing a 12-month remediation plan.

TONE: CRO addressing a sceptical audit committee. End with: "We will not be the next London Whale."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('CRO board prompt copied.', 'success');
            });
        }
    }));
});
