document.addEventListener('alpine:init', () => {
    Alpine.data('fintechPlannerComponent', () => ({
        inputs: {
            competitorName: '',
            valueProp: '',
            urgency: 5,
            strategicImportance: 5,
            internalCapability: 5,
            marketShareThreat: 15,
            currentRevenue: 100
        },
        _chart: null,
        result: null,
        loading: false,
        calculationTimer: null,
        history: [],

        init() {
            this.history = window.StorageHelpers.load('fintechplan').at(-1)?.data?.history || [];
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('fintechplan', 'forge');
            Alpine.store('gamification').trackCalculation('Fintech Planner');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const { competitorName, valueProp } = this.inputs;
            const u = Number(this.inputs.urgency);
            const si = Number(this.inputs.strategicImportance);
            const ic = Number(this.inputs.internalCapability);
            const mst = Number(this.inputs.marketShareThreat) / 100;
            const rev = Number(this.inputs.currentRevenue);

            // --- RESPONSE URGENCY (multi-factor formula) ---
            // Higher threat + lower capability + higher strategic importance = more urgent
            const response_urgency = u * (1 - ic / 10) * (si / 10);
            const urgency_normalized = Math.min(10, Math.max(0, response_urgency * 2));

            // --- TIME-TO-MARKET (capability-adjusted) ---
            const base_timelines = { BUILD: 12, BUY: 3, PARTNER: 6, IGNORE: 0 };
            const time_to_market_build = base_timelines.BUILD * (1 + (10 - ic) / 5);
            const time_to_market_buy = base_timelines.BUY * (1 + (10 - ic) / 8);
            const time_to_market_partner = base_timelines.PARTNER * (1 + (10 - ic) / 6);

            // --- COST RANGES by response type (in $M) ---
            const cost_ranges = {
                BUILD: { low: 2.0, mid: 3.5, high: 5.0 },
                BUY:   { low: 0.5, mid: 1.2, high: 2.0 },
                PARTNER: { low: 0.2, mid: 0.6, high: 1.0 },
                IGNORE: { low: 0, mid: 0, high: 0 }
            };

            // --- COMPETITIVE ADVANTAGE WINDOW ---
            // Months before threat captures >30% market at current growth trajectory
            // Uses logistic growth: penetration(t) = 1 / (1 + odds * exp(-rate*t)), capped at 60 months
            const current_pen = mst;
            const growth_rate = 0.05 + (u / 100);
            const odds = (1 - current_pen) / current_pen;
            let advantage_window = 60;
            for (let m = 0; m <= 60; m++) {
                const pen_at_m = 1 / (1 + odds * Math.exp(-growth_rate * m));
                if (pen_at_m >= 0.30) { advantage_window = m; break; }
            }

            // --- DECISION MATRIX (enhanced) ---
            let recommendation, rationale, timeline, costs;
            const urgency_score = response_urgency;

            if (urgency_score >= 3.5 && ic <= 4) {
                recommendation = 'BUY';
                rationale = `Critical urgency (${urgency_normalized.toFixed(1)}/10) with low capability (${ic}/10). Acquisition minimizes time-to-market risk. Window: ${advantage_window} months.`;
                timeline = `${time_to_market_buy.toFixed(0)} months`;
                costs = cost_ranges.BUY;
            } else if (si >= 7 && ic >= 7) {
                recommendation = 'BUILD';
                rationale = `High strategic importance (${si}/10) with strong capability (${ic}/10). Build for IP ownership and long-term differentiation.`;
                timeline = `${time_to_market_build.toFixed(0)} months`;
                costs = cost_ranges.BUILD;
            } else if (si <= 3) {
                recommendation = 'IGNORE';
                rationale = `Low strategic importance (${si}/10). The expected revenue at risk ($${(rev * mst).toFixed(0)}M) doesn't justify investment. Monitor only.`;
                timeline = 'N/A';
                costs = cost_ranges.IGNORE;
            } else {
                recommendation = 'PARTNER';
                rationale = `Balanced profile (urgency ${urgency_normalized.toFixed(1)}, capability ${ic}/10). Partnership bridges the gap while preserving optionality.`;
                timeline = `${time_to_market_partner.toFixed(0)} months`;
                costs = cost_ranges.PARTNER;
            }

            // --- RANKING DATA for multiple competitors (chart) ---
            const competitors = [
                { name: competitorName || 'This Competitor', urgency: urgency_normalized },
                { name: 'Avg. Fintech', urgency: 4.5 },
                { name: 'Big Tech Entry', urgency: 7.2 },
                { name: 'Neobank', urgency: 6.0 }
            ];

            this.result = {
                competitorName: competitorName || 'Unnamed Competitor',
                valueProp: valueProp || 'Not specified',
                recommendation,
                rationale,
                timeline,
                costs,
                scores: { urgency: u, strategicImportance: si, internalCapability: ic },
                response_urgency: urgency_normalized.toFixed(1),
                time_to_market: { build: time_to_market_build.toFixed(0), buy: time_to_market_buy.toFixed(0), partner: time_to_market_partner.toFixed(0) },
                advantage_window,
                revenue_at_risk: (rev * mst).toFixed(1),
                competitors
            };

            // --- CHART ---
            this.$nextTick(() => {
                this._chart = window.ChartHelpers.renderBarChart(
                    'fintechChart',
                    competitors.map(c => c.name),
                    [{
                        label: 'Response Urgency',
                        data: competitors.map(c => c.urgency),
                        color: '#EF4444'
                    }],
                    this._chart,
                    { horizontal: true, xMax: 10 }
                );
            });

            // --- STORAGE ---
            if (window.RunReview?.isPreview('fintechplan')) return;
            this.history = window.StorageHelpers.load('fintechplan').at(-1)?.data?.history || [];
            this.history.push({ date: new Date().toISOString(), recommendation, urgency: urgency_normalized.toFixed(1), competitor: this.result.competitorName });
            if (this.history.length > 20) this.history.shift();
            window.StorageHelpers.save('fintechplan', { result: this.result, history: this.history });
        },

        get urgencyTrend() {
            return window.StorageHelpers.getTrend(this.history, 'urgency', 'fintechplan');
        },

        formatCurrency(val) {
            if (Math.abs(val) >= 1e3) return '$' + (val / 1e3).toFixed(1) + 'B';
            return '$' + val.toFixed(1) + 'M';
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            return `You are a fintech strategy advisor. A bank is evaluating its response to a fintech competitor.

COMPETITOR: ${r.competitorName}
VALUE PROPOSITION: ${r.valueProp}

ASSESSMENT SCORES (1-10):
- Urgency: ${r.scores.urgency}
- Strategic Importance: ${r.scores.strategicImportance}
- Internal Capability: ${r.scores.internalCapability}

COMPUTED METRICS:
- Response Urgency Score: ${r.response_urgency}/10 (formula: 2 * urgency * (1 - capability/10) * strategic_importance/10, capped at 10)
- Competitive Advantage Window: ${r.advantage_window} months before >30% market capture
- Revenue at Risk: $${r.revenue_at_risk}M
- Time-to-Market: Build=${r.time_to_market.build}mo, Buy=${r.time_to_market.buy}mo, Partner=${r.time_to_market.partner}mo

RECOMMENDATION: ${r.recommendation}
- Estimated Cost Range: $${r.costs.low}M - $${r.costs.high}M (midpoint: $${r.costs.mid}M)
- Timeline: ${r.timeline}

Please generate a detailed business case:
1. Executive summary of the competitive threat and urgency drivers
2. Detailed rationale for ${r.recommendation} with cost/timeline justification
3. Implementation roadmap with milestones ${r.advantage_window ? 'within the ' + r.advantage_window + '-month window' : 'that start now, because the window has closed'}
4. Resource requirements and budget estimate ($${r.costs.low}M-$${r.costs.high}M range)
5. Risk factors and mitigation strategies
6. Success metrics and KPIs
7. 90-day action plan`;
        }
    }));
});
