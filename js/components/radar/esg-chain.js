document.addEventListener('alpine:init', () => {
    Alpine.data('esgChainComponent', () => ({
        // Phase 2.1 — ESG Evidence Chain Audit (Ch.2)
        // Scores each ESG KPI on data lineage, source-system maturity, third-party
        // assurance, automated capture, and recompute-on-restate. Output: per-KPI
        // 0-100 evidence score; "auditable / partial / claim-only" verdict.
        loading: false,
        result: null,

        kpis: [
            { name: 'Scope 1 GHG (own emissions)',     sourceMaturity: 3, lineage: 3, assurance: 2, automation: 2, recompute: 2 },
            { name: 'Scope 2 GHG (purchased energy)',  sourceMaturity: 3, lineage: 3, assurance: 2, automation: 3, recompute: 2 },
            { name: 'Scope 3 — Financed emissions',    sourceMaturity: 1, lineage: 1, assurance: 1, automation: 1, recompute: 0 },
            { name: 'Diversity, equity & inclusion',   sourceMaturity: 3, lineage: 2, assurance: 1, automation: 2, recompute: 2 },
            { name: 'Sustainable lending exposure',    sourceMaturity: 2, lineage: 2, assurance: 1, automation: 1, recompute: 1 },
            { name: 'Modern slavery / supply chain',   sourceMaturity: 1, lineage: 1, assurance: 0, automation: 0, recompute: 0 },
            { name: 'Climate stress test outcomes',    sourceMaturity: 2, lineage: 2, assurance: 2, automation: 1, recompute: 1 },
            { name: 'Green bond proceeds tracking',    sourceMaturity: 3, lineage: 3, assurance: 3, automation: 2, recompute: 2 }
        ],

        addKpi() {
            this.kpis.push({ name: window.RadarRows.next(this.kpis, 'New KPI'), sourceMaturity: 1, lineage: 1, assurance: 0, automation: 0, recompute: 0 });
        },
        removeKpi(i) { this.kpis.splice(i, 1); },

        calculate() {
            try { Alpine.store('gamification')?.trackToolUse('esgchain', 'radar'); Alpine.store('gamification')?.trackCalculation('ESG Evidence Chain'); } catch (_) {}
            this.loading = true; this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            // Each dimension scored 0..3, weighted, summed to 0..100 per KPI
            const weights = { sourceMaturity: 0.20, lineage: 0.25, assurance: 0.25, automation: 0.15, recompute: 0.15 };
            const evaluated = (window.RadarRows?.labeled(this.kpis) ?? this.kpis).map(k => {
                const dims = ['sourceMaturity', 'lineage', 'assurance', 'automation', 'recompute'];
                const raw = dims.reduce((s, dim) => s + (Math.max(0, Math.min(3, parseInt(k[dim]) || 0)) / 3) * weights[dim], 0);
                const score = Math.round(raw * 100);
                let verdict, color;
                if (score >= 75)      { verdict = 'AUDITABLE';  color = 'text-green-400';  }
                else if (score >= 45) { verdict = 'PARTIAL';    color = 'text-yellow-400'; }
                else                  { verdict = 'CLAIM-ONLY'; color = 'text-red-400';    }
                return { ...k, score, verdict, color };
            });

            // Portfolio total = avg of KPI scores
            const avg = evaluated.length === 0 ? 0 : Math.round(evaluated.reduce((s, k) => s + k.score, 0) / evaluated.length);

            // Greenwashing risk: % of KPIs in CLAIM-ONLY tier
            const claimOnly = evaluated.filter(k => k.verdict === 'CLAIM-ONLY').length;
            const greenwashRisk = evaluated.length === 0 ? 0 : Math.round((claimOnly / evaluated.length) * 100);

            // Top fragile KPIs to fix first
            const weakest = [...evaluated].sort((a, b) => a.score - b.score).slice(0, 3);

            // Verdict
            let portfolio, color, desc;
            if (avg >= 75) {
                portfolio = 'REGULATOR-DEFENSIBLE';
                color = 'text-green-400';
                desc = 'Most KPIs survive third-party assurance. Maintain via continuous lineage tests.';
            } else if (avg >= 50) {
                portfolio = 'PARTIAL EVIDENCE';
                color = 'text-yellow-400';
                desc = claimOnly ? 'Review the claim-only metrics first.' : 'Some evidence is incomplete. Check the weakest metrics before relying on this report.';
            } else if (avg >= 25) {
                portfolio = 'GREENWASH RISK';
                color = 'text-orange-400';
                desc = 'Disclosures are mostly self-attested. A regulator-led audit (FCA, SEC climate rule) would surface gaps quickly.';
            } else {
                portfolio = 'EVIDENCE-FREE';
                color = 'text-red-400';
                desc = 'Almost no auditable lineage. Treat current ESG report as marketing only; do not stake legal positions on these numbers.';
            }

            // Radar chart values: each KPI as a single axis
            const radarLabels = evaluated.map(k => k.name.length > 18 ? k.name.slice(0, 16) + '…' : k.name);
            const radarValues = evaluated.map(k => k.score / 25);     // 0..4 scale, unrounded so PARTIAL stays below the threshold

            if (claimOnly) {
                    portfolio = 'EVIDENCE GAPS';
                    color = 'text-orange-400';
                    desc = 'Claim-only metrics include ' + evaluated.filter(k => k.verdict === 'CLAIM-ONLY').map(k => k.name).join(', ') + '. Request supporting records first.';
                }
                this.result = {
                evaluated, weakest, avg, claimOnly, greenwashRisk,
                portfolio, color, desc, radarLabels, radarValues
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chart = window.ChartHelpers.renderRadarChart(
                        'esgChainChart',
                        this.result.radarLabels,
                        this.result.radarValues,
                        new Array(this.result.radarLabels.length).fill(3),
                        this._chart,
                        { max: 4, label: 'Evidence score', benchmarkLabel: 'Audit-ready threshold' }
                    );
                }
            });

            try { window.StorageHelpers?.save('esgchain', { avg, greenwashRisk, portfolio, timestamp: Date.now() }, 10); } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const lines = r.evaluated.map(k => `- ${k.name}: ${k.score}/100 (${k.verdict}) | source ${k.sourceMaturity}/3, lineage ${k.lineage}/3, assurance ${k.assurance}/3, auto ${k.automation}/3, recompute ${k.recompute}/3`).join('\n');
            const weakLines = r.weakest.map(k => `- ${k.name} (${k.score}/100)`).join('\n');
            return `ACT AS: A Chief Sustainability Officer drafting the audit-readiness plan for next year's TCFD / CSRD report.

## DATA (ESG EVIDENCE CHAIN)
Portfolio score: ${r.avg}/100
Verdict: ${r.portfolio} — ${r.desc}
Greenwashing risk: ${r.greenwashRisk}% of KPIs are CLAIM-ONLY

### Per-KPI evidence
${lines}

### Weakest 3 KPIs
${weakLines}

## YOUR MISSION
1. Pick the SINGLE KPI to fix first this year. Not the worst — the one with the best ROI on assurance investment.
2. For that KPI, name the data source-system change required, the third-party assurer to engage, and the lineage tooling needed.
3. Write the 5-line note the CEO sends to the audit committee acknowledging current ESG numbers cannot survive a regulator audit.
4. Pre-empt the 2 most likely board objections to spending on ESG data lineage and rebut each in one paragraph.
5. Define the KPI for the ESG data programme itself (one number, leading-indicator) — not the underlying ESG metrics, the meta-metric.

TONE: Senior CSO writing to a sceptical audit committee. End with: "We cannot defend in court what we cannot trace in data."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('CSO audit prompt copied.', 'success');
            });
        }
    }));
});
