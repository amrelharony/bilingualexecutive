document.addEventListener('alpine:init', () => {
    Alpine.data('dumbPipeCostComponent', () => ({
        inputs: {
            annualFeeIncome: 50000000,
            interchangeIncome: 30000000,
            advisoryIncome: 20000000,
            customerBase: 500000,
            annualInfraCosts: 60000000,
            erosionRate: 8
        },
        moneyScale: 1,
        displayAmount(dollars) {
            return dollars === '' ? '' : Number((dollars / this.moneyScale).toFixed(12));
        },
        // Writes only a different amount, so "12." and the caret survive typing.
        showAmount(field, dollars) {
            const amount = this.displayAmount(dollars);
            if ((field.value === '') !== (amount === '') || Number(field.value) !== Number(amount)) field.value = amount;
        },
        readAmount(entry) {
            return entry === '' ? '' : Number((Number(entry) * this.moneyScale).toFixed(6));
        },
        _chart: null,
        result: null,
        loading: false,
        calculationTimer: null,
        history: [],

        init() {
            this.history = window.StorageHelpers.load('dumbpipecost').at(-1)?.data?.history || [];
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('dumbpipecost', 'forge');
            Alpine.store('gamification').trackCalculation('Dumb Pipe Cost');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const feeIncome = Number(this.inputs.annualFeeIncome);
            const interchangeIncome = Number(this.inputs.interchangeIncome);
            const advisoryIncome = Number(this.inputs.advisoryIncome);
            const customerBase = Number(this.inputs.customerBase);
            const infraCosts = Number(this.inputs.annualInfraCosts);
            const erosionRate = Number(this.inputs.erosionRate) / 100;

            // --- REVENUE RETENTION RATES by type ---
            const retention_rates = { fee: 0.15, interchange: 0.30, advisory: 0.10 };

            // --- PIPE REVENUE (terminal state) ---
            const pipe_fee = feeIncome * retention_rates.fee;
            const pipe_interchange = interchangeIncome * retention_rates.interchange;
            const pipe_advisory = advisoryIncome * retention_rates.advisory;
            const pipe_revenue = pipe_fee + pipe_interchange + pipe_advisory;

            // --- CURRENT STATE ---
            const totalCurrentRevenue = feeIncome + interchangeIncome + advisoryIncome;
            const currentMargin = totalCurrentRevenue - infraCosts;
            const currentMarginPct = totalCurrentRevenue > 0 ? (currentMargin / totalCurrentRevenue) * 100 : 0;

            // --- PIPE MARGIN ---
            const dumbPipeInfraCosts = infraCosts * 0.85;
            const pipe_margin = pipe_revenue - dumbPipeInfraCosts;
            const pipeMarginPct = pipe_revenue > 0 ? (pipe_margin / pipe_revenue) * 100 : -100;

            // --- MONTHS TO NEGATIVE MARGIN ---
            // Month-by-month erosion simulation using erosion_rate
            let months_to_negative = null;
            if (currentMargin > 0) {
                let monthlyRev = totalCurrentRevenue / 12;
                const monthlyInfra = infraCosts / 12;
                const monthlyPipeRev = pipe_revenue / 12;
                // Twelve of these make exactly one year of erosion, as in the yearly table below
                const monthlyErosion = 1 - Math.pow(1 - erosionRate, 1 / 12);
                for (let m = 1; m <= 120; m++) {
                    // Revenue erodes exponentially toward pipe floor
                    monthlyRev = monthlyPipeRev + (monthlyRev - monthlyPipeRev) * (1 - monthlyErosion);
                    if (monthlyRev <= monthlyInfra) { months_to_negative = m; break; }
                }
            } else {
                months_to_negative = 0;
            }

            // --- 5-YEAR PROJECTION MODEL ---
            const projection = [];
            let runningRev = totalCurrentRevenue;
            const annualPipeRev = pipe_revenue;
            for (let y = 0; y <= 5; y++) {
                if (y > 0) {
                    runningRev = annualPipeRev + (runningRev - annualPipeRev) * (1 - erosionRate);
                }
                const yearCosts = infraCosts; // flat, as in the months countdown above
                const yearMargin = runningRev - yearCosts;
                projection.push({
                    year: y,
                    revenue: Math.round(runningRev),
                    costs: Math.round(yearCosts),
                    margin: Math.round(yearMargin),
                    marginPct: runningRev > 0 ? ((yearMargin / runningRev) * 100).toFixed(1) : '-100'
                });
            }

            // --- REVENUE LOSS ---
            const revenueLoss = totalCurrentRevenue - pipe_revenue;
            const revenueLossPct = totalCurrentRevenue > 0 ? (revenueLoss / totalCurrentRevenue) * 100 : 0;

            // --- PER CUSTOMER METRICS ---
            const revenuePerCustomer = customerBase > 0 ? totalCurrentRevenue / customerBase : 0;
            const pipeRevenuePerCustomer = customerBase > 0 ? pipe_revenue / customerBase : 0;

            // --- WATERFALL DATA ---
            const waterfallData = [
                { label: 'Current Revenue', value: totalCurrentRevenue, type: 'total' },
                { label: 'Fee Income Lost', value: -(feeIncome - pipe_fee), type: 'loss' },
                { label: 'Interchange Lost', value: -(interchangeIncome - pipe_interchange), type: 'loss' },
                { label: 'Advisory Lost', value: -(advisoryIncome - pipe_advisory), type: 'loss' },
                { label: 'Pipe Revenue', value: pipe_revenue, type: 'subtotal' },
                { label: 'Infra Costs', value: -dumbPipeInfraCosts, type: 'cost' },
                { label: 'Net Margin', value: pipe_margin, type: 'result' }
            ];

            this.result = {
                currentState: {
                    totalRevenue: totalCurrentRevenue,
                    infraCosts,
                    margin: currentMargin,
                    marginPct: currentMarginPct.toFixed(1),
                    revenuePerCustomer: revenuePerCustomer.toFixed(2)
                },
                dumbPipeState: {
                    totalRevenue: pipe_revenue,
                    infraCosts: dumbPipeInfraCosts,
                    margin: pipe_margin,
                    marginPct: pipeMarginPct.toFixed(1),
                    revenuePerCustomer: pipeRevenuePerCustomer.toFixed(2)
                },
                retentionRates: retention_rates,
                revenueLoss,
                revenueLossPct: revenueLossPct.toFixed(1),
                months_to_negative,
                yearsToNegative: months_to_negative !== null ? (months_to_negative / 12).toFixed(1) : null,
                waterfallData,
                projection,
                severity: pipe_margin < 0 ? 'CRITICAL' : pipeMarginPct < 10 ? 'WARNING' : 'MODERATE',
                fiveYearCumulativeLoss: projection.reduce((s, p) => s + (projection[0].revenue - p.revenue), 0)
            };

            // --- CHART: 5-year revenue vs cost line chart ---
            this.$nextTick(() => {
                this._chart = window.ChartHelpers.renderLineChart(
                    'dumbPipeChart',
                    projection.map(p => `Year ${p.year}`),
                    [
                        { label: 'Revenue', data: projection.map(p => p.revenue), borderColor: '#3B82F6', backgroundColor: 'rgba(59,130,246,0.1)', fill: true },
                        { label: 'Infra Costs', data: projection.map(p => p.costs), borderColor: '#EF4444', borderDash: [5, 5], fill: false }
                    ],
                    this._chart,
                    { scales: { y: { title: { display: true, text: 'Annual ($)' } } } }
                );
            });

            // --- STORAGE ---
            if (window.RunReview?.isPreview('dumbpipecost')) return;
            this.history = window.StorageHelpers.load('dumbpipecost').at(-1)?.data?.history || [];
            this.history.push({
                date: new Date().toISOString(),
                severity: this.result.severity,
                months_to_negative: months_to_negative,
                revenueLossPct: revenueLossPct.toFixed(1)
            });
            if (this.history.length > 20) this.history.shift();
            window.StorageHelpers.save('dumbpipecost', { result: this.result, history: this.history });
        },

        get severityTrend() {
            return window.StorageHelpers.getTrend(this.history, 'revenueLossPct', 'dumbpipecost');
        },

        formatCurrency(value) {
            if (Math.abs(value) >= 1e9) return '$' + (value / 1e9).toFixed(1) + 'B';
            if (Math.abs(value) >= 1e6) return '$' + (value / 1e6).toFixed(1) + 'M';
            if (Math.abs(value) >= 1e3) return '$' + (value / 1e3).toFixed(0) + 'K';
            return '$' + value.toFixed(0);
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const projLines = r.projection.map(p =>
                `  Year ${p.year}: Revenue=${this.formatCurrency(p.revenue)}, Costs=${this.formatCurrency(p.costs)}, Margin=${p.marginPct}%`
            ).join('\n');

            return `You are a banking strategy consultant analyzing "Dumb Pipe" risk for a financial institution.

CURRENT STATE:
- Total Annual Revenue: ${this.formatCurrency(r.currentState.totalRevenue)}
- Fee Income: ${this.formatCurrency(Number(this.inputs.annualFeeIncome))} (retention rate: ${(r.retentionRates.fee * 100)}%)
- Interchange Income: ${this.formatCurrency(Number(this.inputs.interchangeIncome))} (retention rate: ${(r.retentionRates.interchange * 100)}%)
- Advisory Income: ${this.formatCurrency(Number(this.inputs.advisoryIncome))} (retention rate: ${(r.retentionRates.advisory * 100)}%)
- Infrastructure Costs: ${this.formatCurrency(r.currentState.infraCosts)}
- Current Margin: ${r.currentState.marginPct}%

DUMB PIPE SCENARIO:
- Pipe Revenue (terminal): ${this.formatCurrency(r.dumbPipeState.totalRevenue)}
- Revenue Loss: ${r.revenueLossPct}% (${this.formatCurrency(r.revenueLoss)})
- Pipe Margin: ${r.dumbPipeState.marginPct}%
- Months to Negative Margin: ${r.months_to_negative !== null ? r.months_to_negative + ' months (' + r.yearsToNegative + ' years)' : 'Beyond the 120-month projection'}
- Severity: ${r.severity}
- Erosion Rate: ${this.inputs.erosionRate}% annually

5-YEAR PROJECTION:
${projLines}

Cumulative Revenue Loss Over 5 Years: ${this.formatCurrency(r.fiveYearCumulativeLoss)}

Please provide:
1. Executive risk assessment of the dumb-pipe scenario with the ${r.months_to_negative !== null ? r.months_to_negative + '-month' : 'extended'} deadline
2. Top 3 revenue lines most vulnerable to fintech disruption
3. Strategic options to avoid commoditization
4. Investment priorities ranked by impact and feasibility
5. 12-month defensive strategy roadmap
6. Early warning indicators to monitor`;
        }
    }));
});
