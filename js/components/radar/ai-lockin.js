document.addEventListener('alpine:init', () => {
    Alpine.data('aiLockinComponent', () => ({
        // Phase 2.6 — AI Vendor Lock-In Risk (Ch.10)
        // Scores exposure to a single AI vendor (OpenAI/Anthropic/Google)
        // and prescribes abstraction-layer urgency.
        loading: false,
        result: null,

        primaryVendor: 'OpenAI',
        spend: { monthlyAI: 80000, totalLLMCalls: 5000000 },

        // Risk dimensions (1=protected, 5=highly exposed)
        dims: [
            { id: 'vendorPct',     name: 'Single-vendor share of LLM spend', score: 4, weight: 20, scale: ['<25%', '25-50%', '50-75%', '75-95%', '>95%'] },
            { id: 'abstraction',   name: 'Abstraction layer maturity',       score: 2, weight: 15, scale: ['Production layer (LangChain/Vellum/in-house)', 'Internal SDK, all calls routed', 'Wrappers in some apps', 'Direct SDK + a few wrappers', 'Direct vendor SDK everywhere'] },
            { id: 'evals',         name: 'Eval suite portability',           score: 3, weight: 15, scale: ['Vendor-agnostic, runs on 3+ models', 'Runs on 2 models', 'Manual swap possible', 'Tied to one model family', 'No evals at all'] },
            { id: 'promptDrift',   name: 'Prompt portability',               score: 4, weight: 10, scale: ['Templated + tested cross-vendor', 'Templated, single-vendor', 'Mixed templates + raw', 'Raw prompts, vendor-specific', 'Heavy use of vendor-only features (function-calling syntax, system msg quirks)'] },
            { id: 'data',          name: 'Vendor data co-mingling',          score: 3, weight: 10, scale: ['Zero vendor retention, on-prem option', 'Zero retention, no on-prem', 'Default retention, opt-out signed', 'Default retention, no negotiation', 'Training opt-in (data feeds vendor models)'] },
            { id: 'priceLock',     name: 'Pricing exposure',                 score: 3, weight: 10, scale: ['Multi-year fixed', 'Annual fixed', 'Quarterly review', 'Spot pricing, monthly variance', 'Spot pricing + surprise model deprecations'] },
            { id: 'finetune',      name: 'Custom fine-tunes locked in',      score: 2, weight: 10, scale: ['No vendor-locked fine-tune', 'One small fine-tune', '2-3 fine-tunes, replaceable', 'Critical fine-tune, retraining cost <$100k', 'Critical fine-tune, retraining cost >$500k'] },
            { id: 'team',          name: 'Engineer skill diversification',   score: 3, weight: 10, scale: ['Team fluent in 3+ providers', 'Team fluent in 2', 'Half the team knows alternatives', 'Only senior eng knows alternatives', 'Team only knows current vendor'] }
        ],

        get exitCost() {
            // Estimated cost to migrate off the current vendor in $
            const monthly = parseFloat(this.spend.monthlyAI) || 0;
            const fineTune = parseInt(this.dims.find(d => d.id === 'finetune')?.score) || 1;
            const promptDrift = parseInt(this.dims.find(d => d.id === 'promptDrift')?.score) || 1;
            const abstraction = parseInt(this.dims.find(d => d.id === 'abstraction')?.score) || 1;
            // Base: 2x monthly spend in eng-time, scaled by lock-in factors
            const factor = 0.4 + (fineTune + promptDrift + abstraction) / 15;
            return Math.round(monthly * 2 * factor);
        },

        calculate() {
            try { Alpine.store('gamification')?.trackToolUse('ailockin', 'radar'); Alpine.store('gamification')?.trackCalculation('AI Lock-In'); } catch (_) {}
            this.loading = true; this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const totalWeight = this.dims.reduce((s, d) => s + (parseInt(d.weight) || 0), 0);
            const lockInIndex = Math.round(this.dims.reduce((s, d) => {
                const score = Math.max(1, Math.min(5, parseInt(d.score) || 3));
                const weight = (parseInt(d.weight) || 10) / Math.max(1, totalWeight);
                return s + (score - 1) / 4 * 100 * weight;
            }, 0));

            // Abstraction tier
            const abstraction = parseInt(this.dims.find(d => d.id === 'abstraction')?.score) || 3;
            const abstractionTiers = ['Tier 0 — Production gateway', 'Tier 1 — Internal SDK', 'Tier 2 — App-level wrappers', 'Tier 3 — Direct + wrappers', 'Tier 4 — Direct SDK only'];
            const abstractionTier = abstractionTiers[abstraction - 1] || 'Tier 4 — Direct SDK only';

            // Verdict
            let verdict, color, desc, urgency;
            if (lockInIndex >= 75) {
                verdict = 'CRITICAL LOCK-IN';
                color = 'text-red-400';
                desc = 'A single vendor outage or pricing change is an existential event. Build an abstraction layer THIS QUARTER.';
                urgency = 'Q+0';
            } else if (lockInIndex >= 50) {
                verdict = 'HIGH EXPOSURE';
                color = 'text-orange-400';
                desc = 'Migration cost is significant; build the abstraction this half.';
                urgency = 'Q+1';
            } else if (lockInIndex >= 30) {
                verdict = 'MODERATE';
                color = 'text-yellow-400';
                desc = 'Manageable, but evals and team-skill drift are worth shoring up.';
                urgency = 'H+1';
            } else {
                verdict = 'PORTABLE';
                color = 'text-green-400';
                desc = 'Healthy multi-vendor posture. Maintain via quarterly drift checks.';
                urgency = 'Maintain';
            }

            if (abstraction <= 2 && lockInIndex >= 50) {
                    desc = 'Verify that the existing ' + (abstraction === 1 ? 'production gateway' : 'internal SDK') +
                        ' covers each critical workload. Prioritize the remaining exposure scores below.';
                }
                // Top exposures
            const exposures = [...this.dims]
                .map(d => ({ ...d, score: Math.max(1, Math.min(5, parseInt(d.score) || 3)) }))
                .filter(d => d.score >= 4)
                .sort((a, b) => b.score - a.score || b.weight - a.weight);

            // Recommendations
            const recs = [];
            if (abstraction >= 3) recs.push('Stand up an internal LLM gateway (LiteLLM / in-house) — every call goes through it.');
            if ((parseInt(this.dims.find(d => d.id === 'evals')?.score) || 3) >= 3) recs.push('Build a vendor-agnostic eval suite; run nightly against 2 alternative models.');
            if ((parseInt(this.dims.find(d => d.id === 'finetune')?.score) || 1) >= 4) recs.push('Re-architect the locked fine-tune as a RAG + base-model pattern to remove vendor coupling.');
            if ((parseInt(this.dims.find(d => d.id === 'team')?.score) || 3) >= 3) recs.push('Run a "swap-the-model" hackathon; require every team to ship one feature on a 2nd vendor.');
            if ((parseInt(this.dims.find(d => d.id === 'priceLock')?.score) || 3) >= 4) recs.push('Negotiate annual commit pricing in exchange for steady volume. Vendors prefer it; you remove the spot-price tail risk.');
            if (recs.length === 0) recs.push('Maintain current posture; review quarterly for drift.');

            this.result = {
                lockInIndex, verdict, color, desc, urgency,
                exitCost: this.exitCost,
                abstractionTier, abstraction, exposures, recs,
                // Keep the brief aligned with the report if the form changes before copying.
                vendor: this.primaryVendor,
                monthlySpend: Number(this.spend.monthlyAI) || 0,
                dimensionScores: this.dims.map(d => {
                    const score = Math.max(1, Math.min(5, parseInt(d.score) || 3));
                    return { name: d.name, score, label: d.scale[score - 1] };
                }),
                radarLabels: this.dims.map(d => d.name.length > 18 ? d.name.slice(0, 16) + '…' : d.name),
                radarValues: this.dims.map(d => Math.max(1, Math.min(5, parseInt(d.score) || 3)))
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chart = window.ChartHelpers.renderRadarChart(
                        'aiLockinChart',
                        this.result.radarLabels,
                        this.result.radarValues,
                        [2, 2, 2, 2, 2, 2, 2, 2],
                        this._chart,
                        { max: 5, label: 'Exposure (1=safe, 5=locked)', benchmarkLabel: 'Healthy ceiling' }
                    );
                }
            });

            try { window.StorageHelpers?.save('ailockin', { lockInIndex, verdict, urgency, timestamp: Date.now() }, 10); } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const dimLines = r.dimensionScores.map(d =>
                `- ${d.name}: ${d.score}/5 — ${d.label}`
            ).join('\n');
            const layer = r.abstraction === 1 ? 'production gateway' : 'internal SDK';
            const plan = r.abstraction <= 2
                ? `1. Review the existing ${layer}. Identify any critical workloads outside its coverage and verify routing and fallback policies.
2. Pick one representative production workflow for a controlled provider-switch test. State its success criteria and rollback steps.
3. Draft a short note for AI Engineering on maintaining the existing layer and handling exceptions.`
                : `1. Compare managed and in-house gateways against the current architecture and recommend an approach.
2. Choose the first workload to migrate and explain how the team would verify it and roll it back.
3. Draft a short note for AI Engineering describing when new code should use the shared gateway.`;
            return `ACT AS: A platform engineering director designing an LLM portability strategy.

## DATA (AI VENDOR LOCK-IN)
Primary vendor: ${r.vendor}
Monthly AI spend: $${r.monthlySpend.toLocaleString()}
Lock-in index: ${r.lockInIndex}/100
Verdict: ${r.verdict} — ${r.desc}
Abstraction tier today: ${r.abstractionTier}
Estimated exit cost: $${r.exitCost.toLocaleString()}
Migration urgency: ${r.urgency}

### Dimension scores
${dimLines}

### Recommended levers
${r.recs.map(x => '- ' + x).join('\n')}

## YOUR MISSION
${plan}
4. Pre-empt 3 objections (latency, dev velocity, vendor-specific features) — give the technical counter for each.
5. Define the KPI the board sees quarterly to confirm portability is improving (one number, defensible).

TONE: Senior staff engineer. End with: "Optionality is the only insurance you can buy ahead of time."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Lock-in strategy prompt copied.', 'success');
            });
        }
    }));
});
