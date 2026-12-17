document.addEventListener('alpine:init', () => {
    Alpine.data('unbundlingCalcComponent', () => ({
        inputs: {
            products: [
                { name: 'Payments', revenue: 40000000, fintechPenetration: 35, growthRate: 18, ceiling: 75 },
                { name: 'Lending', revenue: 60000000, fintechPenetration: 20, growthRate: 15, ceiling: 65 },
                { name: 'Wealth Management', revenue: 25000000, fintechPenetration: 15, growthRate: 20, ceiling: 70 },
                { name: 'Insurance', revenue: 15000000, fintechPenetration: 10, growthRate: 12, ceiling: 55 },
                { name: 'FX / Treasury', revenue: 20000000, fintechPenetration: 12, growthRate: 10, ceiling: 50 },
                { name: 'Deposits', revenue: 30000000, fintechPenetration: 8, growthRate: 8, ceiling: 40 }
            ],
            projectionYears: 5
        },
        _chart: null,
        result: null,
        loading: false,
        calculationTimer: null,
        history: [],

        init() {
            this.history = window.StorageHelpers.load('unbundle').at(-1)?.data?.history || [];
        },

        addProduct() {
            this.inputs.products.push({ name: '', revenue: 0, fintechPenetration: 0, growthRate: 15, ceiling: 65 });
        },

        removeProduct(index) {
            if (this.inputs.products.length > 1) this.inputs.products.splice(index, 1);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('unbundle', 'forge');
            Alpine.store('gamification').trackCalculation('Unbundling Calculator');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        // Logistic growth anchored at the observed share. A lower ceiling cannot erase today's share.
        sCurve(t, ceiling, growthRate, currentPen) {
            const start = currentPen / 100;
            if (start === 0 || currentPen >= ceiling || !growthRate || !t) return start;
            return (ceiling / 100) / (1 + (ceiling / currentPen - 1) * Math.exp(-growthRate * t / 100));
        },

        runMath() {
            const years = Number(this.inputs.projectionYears);
            if (!Number.isInteger(years) || years < 1 || years > 20 || this.inputs.products.some(p =>
                [p.revenue, p.fintechPenetration, p.growthRate, p.ceiling].some(x => x == null || x === '' || !Number.isFinite(Number(x))) ||
                p.revenue < 0 || p.fintechPenetration < 0 || p.fintechPenetration > 100 ||
                p.growthRate < 0 || p.ceiling < 0 || p.ceiling > 100 || Number(p.ceiling) < Number(p.fintechPenetration))) {
                this.result = null;
                return;
            }

            const productAnalysis = this.inputs.products
                .filter(p => p.name && Number(p.revenue) > 0)
                .map(p => {
                    const revenue = Number(p.revenue);
                    const currentPen = Number(p.fintechPenetration);
                    const growthRate = Number(p.growthRate);
                    const ceiling = Number(p.ceiling);

                    // --- PER-PRODUCT 5-YEAR S-CURVE PROJECTION ---
                    const yearlyProjections = [];
                    let critical_year = null;
                    for (let y = 0; y <= years; y++) {
                        const pen = this.sCurve(y, ceiling, growthRate, currentPen) * 100;
                        const atRisk = revenue * (pen / 100);
                        const retained = revenue - atRisk;
                        yearlyProjections.push({
                            year: y,
                            penetration: pen.toFixed(1),
                            atRisk: Math.round(atRisk),
                            retained: Math.round(retained)
                        });
                        if (pen > 50 && critical_year === null) critical_year = y;
                    }

                    const endPen = parseFloat(yearlyProjections[years].penetration);
                    const totalErosion = yearlyProjections[years].atRisk;

                    // --- VULNERABILITY SCORE ---
                    // vulnerability = (ceiling * growth_rate * current_revenue) / 100
                    const vulnerability = Math.min(100, Math.round((ceiling * growthRate * (revenue / 1e6)) / 100));

                    return {
                        name: p.name,
                        revenue,
                        currentPenetration: currentPen.toFixed(1),
                        growthRate,
                        ceiling,
                        endPenetration: endPen.toFixed(1),
                        totalErosion,
                        erosionPct: ((totalErosion / revenue) * 100).toFixed(1),
                        yearlyProjections,
                        vulnerability,
                        critical_year: critical_year !== null ? critical_year : '>' + years
                    };
                });

            productAnalysis.sort((a, b) => b.vulnerability - a.vulnerability);
            const mostVulnerable = productAnalysis[0] || null;
            const leaders = productAnalysis.filter(p => p.vulnerability === mostVulnerable.vulnerability).map(p => p.name);

            // --- AGGREGATE TOTALS ---
            const totalCurrentRevenue = productAnalysis.reduce((s, p) => s + p.revenue, 0);
            const totalCurrentAtRisk = productAnalysis.reduce((s, p) => s + p.yearlyProjections[0].atRisk, 0);
            const totalEndErosion = productAnalysis.reduce((s, p) => s + p.totalErosion, 0);

            // --- AGGREGATE EROSION CURVE ---
            const erosionCurve = [];
            for (let y = 0; y <= years; y++) {
                let yearTotal = 0, yearRetained = 0;
                productAnalysis.forEach(p => {
                    yearTotal += p.yearlyProjections[y].atRisk;
                    yearRetained += p.yearlyProjections[y].retained;
                });
                erosionCurve.push({
                    year: y,
                    totalAtRisk: yearTotal,
                    totalRetained: yearRetained,
                    erosionPct: totalCurrentRevenue > 0 ? ((yearTotal / totalCurrentRevenue) * 100).toFixed(1) : '0'
                });
            }

            this.result = {
                products: productAnalysis,
                mostVulnerable, leaders,
                totals: {
                    currentRevenue: totalCurrentRevenue,
                    currentAtRisk: totalCurrentAtRisk,
                    currentAtRiskPct: totalCurrentRevenue > 0 ? ((totalCurrentAtRisk / totalCurrentRevenue) * 100).toFixed(1) : '0',
                    endErosion: totalEndErosion,
                    additionalAtRisk: totalEndErosion - totalCurrentAtRisk,
                    endErosionPct: totalCurrentRevenue > 0 ? ((totalEndErosion / totalCurrentRevenue) * 100).toFixed(1) : '0'
                },
                erosionCurve,
                projectionYears: years
            };

            // --- CHART: Multi-product S-curve line chart ---
            this.$nextTick(() => {
                const labels = Array.from({ length: years + 1 }, (_, i) => `Year ${i}`);
                const colors = ['#EF4444', '#3B82F6', '#F59E0B', '#10B981', '#8B5CF6', '#EC4899'];
                const datasets = productAnalysis.map((p, i) => ({
                    label: p.name,
                    data: p.yearlyProjections.map(yp => parseFloat(yp.penetration)),
                    borderColor: colors[i % colors.length],
                    fill: false,
                    tension: 0.4
                }));
                this._chart = window.ChartHelpers.renderLineChart('unbundlingChart', labels, datasets, this._chart, {
                    yMax: 100
                });
            });

            // --- STORAGE ---
            if (window.RunReview?.isPreview('unbundle')) return;
            this.history = window.StorageHelpers.load('unbundle').at(-1)?.data?.history || [];
            this.history.push({
                date: new Date().toISOString(),
                totalErosionPct: this.result.totals.endErosionPct,
                mostVulnerable: leaders.join(', ') || 'N/A'
            });
            if (this.history.length > 20) this.history.shift();
            window.StorageHelpers.save('unbundle', { result: this.result, history: this.history });
        },

        get erosionTrend() {
            return window.StorageHelpers.getTrend(this.history, 'totalErosionPct', 'unbundle');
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
            const productLines = r.products.map(p => {
                const yearData = p.yearlyProjections.map(yp => `Y${yp.year}:${yp.penetration}%`).join(', ');
                return `- ${p.name}: ${this.formatCurrency(p.revenue)} revenue, current pen=${p.currentPenetration}%, ceiling=${p.ceiling}%, growth=${p.growthRate}%/yr
    S-curve projection: [${yearData}]
    Vulnerability: ${p.vulnerability}/100, Critical year (>50%): ${p.critical_year}`;
            }).join('\n');

            return `You are a banking unbundling strategist. Analyze fintech disruption using S-curve projections.

The S-curve starts at each current share and approaches the ceiling at the stated growth rate. The vulnerability score is capped at 100. Treat equal scores as ties.

PRODUCT LINE ANALYSIS:
${productLines}

AGGREGATE METRICS:
- Total Revenue: ${this.formatCurrency(r.totals.currentRevenue)}
- Current At Risk: ${this.formatCurrency(r.totals.currentAtRisk)} (${r.totals.currentAtRiskPct}%)
- ${r.projectionYears}-Year Projected Erosion: ${this.formatCurrency(r.totals.endErosion)} (${r.totals.endErosionPct}%)
- Additional exposure vs today: ${this.formatCurrency(r.totals.additionalAtRisk)}
- Highest vulnerability: ${r.mostVulnerable ? r.leaders.join(", ") + ' (score: ' + r.mostVulnerable.vulnerability + '/100)' : 'N/A'}

Please provide:
1. Risk assessment for each product with specific year-by-year projections
2. Which products to defend vs. concede vs. partner on
3. Re-bundling strategies for defensible value propositions
4. Platform play opportunities
5. Prioritized investment thesis for the next 3 years
6. Case studies of banks that navigated unbundling`;
        }
    }));
});
