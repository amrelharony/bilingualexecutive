document.addEventListener('alpine:init', () => {
    Alpine.data('hiddenSpreadComponent', () => ({
        // Tier A #2 — The Hidden Spread Hunter
        // Anchored to: Ch.1 Wise/TransferWise — info asymmetry as endangered margin
        // Mechanic: inverts unbundling — finds YOUR bank's "Wise moments" before someone else does
        loading: false,
        calculationTimer: null,
        result: null,
        history: [],
        chartInstance: null,

        products: [
            { name: 'FX Cross-Border', revenue: 80, marginSource: 'Hidden in exchange rate', opacity: 5, frustration: 8 },
            { name: 'Wire Transfer Fees', revenue: 35, marginSource: 'Tiered fees w/ unclear bands', opacity: 4, frustration: 6 },
            { name: 'Overdraft / NSF', revenue: 60, marginSource: 'Compounding charges', opacity: 5, frustration: 9 },
            { name: 'Card Interchange', revenue: 120, marginSource: 'Network fees passed-thru', opacity: 3, frustration: 4 },
            { name: 'Brokerage Commissions', revenue: 45, marginSource: 'Per-trade + spread', opacity: 4, frustration: 7 }
        ],

        // Known attacker patterns from book — pre-seeded ETAs
        attackers: {
            FX:        { name: 'Wise / Revolut',     monthsToAttack: 18, evidence: 'Wise saved customers £1.5B in hidden bank fees in 2023 alone' },
            WIRE:      { name: 'Wise / instant rails',monthsToAttack: 24, evidence: 'Brazil Pix wiped out wire fee revenue inside 2 years' },
            OVERDRAFT: { name: 'Chime / Neobank',     monthsToAttack: 12, evidence: 'Chime "SpotMe" abolished overdraft fees, gained 14M users' },
            INTERCHANGE:{name: 'Stripe / Square',     monthsToAttack: 36, evidence: 'Stripe took payment processing volume by being transparent' },
            BROKERAGE: { name: 'Robinhood / eToro',   monthsToAttack: 24, evidence: 'Robinhood gamified trading; commissions evaporated industry-wide' },
            DEFAULT:   { name: 'Fintech Specialist',  monthsToAttack: 30, evidence: 'See Ch.1 Unbundling: high-margin, low-transparency = first target' }
        },

        init() {
            this.history = window.StorageHelpers ? window.StorageHelpers.load('hiddenspread') : [];
        },

        get historyTrend() {
            if (!window.StorageHelpers || !this.history || this.history.length < 2) return { arrow: '', color: '', label: 'insufficient' };
            const trend = window.StorageHelpers.getTrend(this.history, 'totalAsymmetry', 'hiddenspread');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        addProduct() {
            if (this.products.length >= 8) { _toast('Max 8 products.', 'warning'); return; }
            this.products.push({ name: 'New Product', revenue: 30, marginSource: 'Margin source', opacity: 3, frustration: 5 });
        },
        removeProduct(i) {
            if (this.products.length <= 1) return;
            this.products.splice(i, 1);
        },

        // Match product to known attacker pattern
        attackerFor(product) {
            const n = product.name.toUpperCase();
            if (n.includes('FX') || n.includes('CROSS') || n.includes('REMIT')) return this.attackers.FX;
            if (n.includes('WIRE') || n.includes('TRANSFER') || n.includes('SWIFT')) return this.attackers.WIRE;
            if (n.includes('OVERDRAFT') || n.includes('NSF')) return this.attackers.OVERDRAFT;
            if (n.includes('CARD') || n.includes('INTERCHANGE') || n.includes('MERCHANT')) return this.attackers.INTERCHANGE;
            if (n.includes('BROKERAGE') || n.includes('TRADING') || n.includes('COMMISSION')) return this.attackers.BROKERAGE;
            return this.attackers.DEFAULT;
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('hiddenspread', 'forge');
            Alpine.store('gamification').trackCalculation('Hidden Spread Hunter');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const mapped = this.products.map(p => {
                const revenue = Math.max(0, parseFloat(p.revenue) || 0);
                const opacity = Math.max(1, Math.min(5, parseInt(p.opacity) || 3));
                const frustration = Math.max(1, Math.min(10, parseInt(p.frustration) || 5));

                // Asymmetry Index: opacity (1=disclosed/safe, 5=hidden) × frustration normalized
                // High opacity + high frustration + high revenue = ripe for attack
                const opacityNorm = opacity / 5;          // 0-1
                const frustrationNorm = frustration / 10; // 0-1
                const asymmetryIndex = Math.round(opacityNorm * frustrationNorm * 100); // 0-100

                // Revenue at Risk: weighted by asymmetry
                const revenueAtRisk = Math.round(revenue * (asymmetryIndex / 100));

                const attacker = this.attackerFor(p);
                // ETA adjusted: more asymmetry → faster attack
                const etaMonths = Math.max(6, Math.round(attacker.monthsToAttack * (1 - opacityNorm * 0.3)));

                let ripeness, ripenessColor;
                if (asymmetryIndex >= 60) { ripeness = 'CRITICAL — Self-cannibalize NOW'; ripenessColor = 'text-red-400'; }
                else if (asymmetryIndex >= 35) { ripeness = 'HIGH — Disclose & rebuild moat'; ripenessColor = 'text-orange-400'; }
                else if (asymmetryIndex >= 15) { ripeness = 'MODERATE — Watch & monitor'; ripenessColor = 'text-yellow-400'; }
                else { ripeness = 'SAFE — Transparency is your moat'; ripenessColor = 'text-green-400'; }

                return { ...p, revenue, opacity, frustration, asymmetryIndex, revenueAtRisk, attacker, etaMonths, ripeness, ripenessColor };
            });

            const totalRevenue = mapped.reduce((s, p) => s + p.revenue, 0);
            const totalAtRisk = mapped.reduce((s, p) => s + p.revenueAtRisk, 0);
            const totalAsymmetry = Math.round(mapped.reduce((s, p) => s + p.asymmetryIndex, 0) / mapped.length);
            const ranked = [...mapped].sort((a, b) => b.asymmetryIndex - a.asymmetryIndex);
            const mostExposed = ranked[0];

            let verdict, verdictColor;
            if (totalAsymmetry >= 50) { verdict = 'WISE-PRONE'; verdictColor = 'text-red-400'; }
            else if (totalAsymmetry >= 30) { verdict = 'EXPOSED FLANK'; verdictColor = 'text-orange-400'; }
            else if (totalAsymmetry >= 15) { verdict = 'PARTIALLY GLAZED'; verdictColor = 'text-yellow-400'; }
            else { verdict = 'TRANSPARENT MOAT'; verdictColor = 'text-green-400'; }

            const pctAtRisk = totalRevenue > 0 ? Math.round((totalAtRisk / totalRevenue) * 100) : 0;

            this.result = { mapped, ranked, totalRevenue, totalAtRisk, pctAtRisk, totalAsymmetry, mostExposed, verdict, verdictColor };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    const labels = ranked.map(p => p.name);
                    const values = ranked.map(p => p.asymmetryIndex);
                    const benchmarks = ranked.map(() => 30); // 30 = "transparency threshold"
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'hiddenSpreadRadar', labels, values, benchmarks, this.chartInstance,
                        { max: 100, label: 'Asymmetry Index', benchmarkLabel: 'Transparency Threshold' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('hiddenspread', { totalAsymmetry, totalAtRisk, verdict }, 10);
                this.history = window.StorageHelpers.load('hiddenspread');
            }
        },

        generatePrompt() {
            if (!this.result) return 'Run the analysis first.';
            const r = this.result;
            const lines = r.ranked.map(p =>
                `- **${p.name}** | Revenue: $${p.revenue}M | Asymmetry: ${p.asymmetryIndex}/100 | At Risk: $${p.revenueAtRisk}M | ETA attack: ~${p.etaMonths}mo by ${p.attacker.name} | ${p.ripeness}`
            ).join('\n');

            const m = r.mostExposed;
            return `ACT AS: A Bilingual Executive consultant inverting Ch.1 of "The Bilingual Executive" — finding our own bank's "Wise moments" before someone else does.

## HIDDEN-SPREAD AUDIT
- **Verdict:** ${r.verdict}
- **Total Asymmetry Index:** ${r.totalAsymmetry}/100
- **Revenue at Risk:** $${r.totalAtRisk}M of $${r.totalRevenue}M (${r.pctAtRisk}%)
${this.historyTrend.label !== 'insufficient' ? `- **Trend:** ${this.historyTrend.arrow} ${this.historyTrend.label} vs last audit` : ''}

## PRODUCT RIPENESS RANKING (most exposed first)
${lines}

## EXISTENTIAL EXPOSURE
**${m.name}** has the highest asymmetry score (${m.asymmetryIndex}/100). Likely attacker: ${m.attacker.name}. Estimated time to attack: ${m.etaMonths} months.
Real-world evidence: ${m.attacker.evidence}.

## YOUR MISSION
1. For **${m.name}**, propose a "self-cannibalize" product redesign that removes the information asymmetry voluntarily — kill our own hidden margin before a Wise/Stripe/Robinhood-style attacker does. Quote the exact disclosure language we should add.
2. Quantify the 12-month P&L hit if we self-cannibalize vs the 36-month hit if we don't (use Wise's £1.5B saved-from-banks number as a calibration).
3. Identify which **two** products on this list are still "safe-to-charge" because their margin is genuinely earned (not hidden), and explain how to defend that moat.
4. Draft a one-paragraph board memo titled "Why we are voluntarily reducing fees on ${m.name}" that frames it as offensive strategy, not concession.
5. Suggest the Bilingual Move from Ch.1: "stop protecting margins that rely on customer ignorance" — pick one specific behavior we should change next quarter.

TONE: Strategic, urgent, calibrated for a Tier-1 bank Strategy Committee. Treat hidden margins as time bombs, not assets.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Hidden Spread audit copied. Paste into ChatGPT or Claude.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            } else {
                _toast('Clipboard unavailable.', 'warning');
            }
            Alpine.store('gamification').trackPromptGenerated('forge');
        },

        // ─── UPGRADE: Real Options / Black-Scholes Pricing (Round 8 #2) ──────
        // Self-cannibalization is an OPTION: cut your hidden margin now to keep
        // the customer, OR wait and risk losing them entirely. Black-Scholes
        // values this option. Inputs:
        //   S = current revenue at risk
        //   K = strike price = revenue level after voluntary fee cut
        //   T = time horizon (years until competitor erodes you anyway)
        //   r = risk-free rate
        //   σ = volatility of revenue (uncertainty)
        // Tool computes call option value (value of waiting) vs immediate cut.
        // The standard answer to "should we cut margin defensively now?"
        showOption: false,
        option: {
            currentMargin: 250,        // $M annual margin from this product line
            voluntaryCutPct: 30,       // % cut if you self-cannibalize NOW
            attackerErosionPct: 60,    // % loss if you DO NOTHING, eventual eroded margin
            timeHorizonYears: 3,       // T — years until competitor reaches full erosion
            volatility: 0.35,          // σ — annual std dev of margin (uncertainty)
            riskFreeRate: 0.04         // r — risk-free rate
        },
        optionResult: null,

        // Standard normal CDF approximation (Abramowitz & Stegun)
        _normCdf(x) {
            const sign = x >= 0 ? 1 : -1;
            x = Math.abs(x) / Math.sqrt(2);
            const t = 1 / (1 + 0.3275911 * x);
            const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x*x);
            return 0.5 * (1 + sign * y);
        },

        runOption() {
            const o = this.option;
            const S = parseFloat(o.currentMargin) || 0;                          // spot
            const K = S * (1 - parseFloat(o.voluntaryCutPct) / 100);             // strike (margin you'd accept)
            const T = parseFloat(o.timeHorizonYears) || 1;
            const sigma = parseFloat(o.volatility) || 0.3;
            const r = parseFloat(o.riskFreeRate) || 0.04;
            const erodedMargin = S * (1 - parseFloat(o.attackerErosionPct) / 100);

            // Black-Scholes call option formula:
            // d1 = (ln(S/K) + (r + σ²/2)T) / (σ√T)
            // d2 = d1 - σ√T
            // C = S·N(d1) - K·e^(-rT)·N(d2)
            const d1 = (Math.log(S / Math.max(0.01, K)) + (r + sigma * sigma / 2) * T) / (sigma * Math.sqrt(T));
            const d2 = d1 - sigma * Math.sqrt(T);
            const callValue = S * this._normCdf(d1) - K * Math.exp(-r * T) * this._normCdf(d2);

            // Put option (the "downside protection" of cutting now)
            // P = K·e^(-rT)·N(-d2) - S·N(-d1)
            const putValue = K * Math.exp(-r * T) * this._normCdf(-d2) - S * this._normCdf(-d1);

            // Three scenarios — discounted PV
            const npv = (cf, t) => cf / Math.pow(1 + r, t);

            // Scenario A: WAIT — keep current margin S for now, lose to attacker over T
            // Annual margin: S in year 1, decaying linearly to erodedMargin at year T
            let waitPv = 0;
            for (let y = 1; y <= T; y++) {
                const yearMargin = S - (S - erodedMargin) * (y / T);
                waitPv += npv(yearMargin, y);
            }

            // Scenario B: CUT NOW — voluntarily cut to K, keep K for T years (defended by transparency)
            let cutPv = 0;
            for (let y = 1; y <= T; y++) cutPv += npv(K, y);

            // Scenario C: optimal — wait until year t* then cut. Approximate via Black-Scholes hint:
            // If callValue > 0, the option to wait has value. Optimal exercise time approximately when S falls below K.
            // Heuristic: if attacker erosion exceeds voluntary cut quickly, cut now; else wait.
            const annualErosion = (S - erodedMargin) / T;
            const yearsUntilBelow_K = annualErosion > 0 ? Math.max(0, (S - K) / annualErosion) : T;

            let strategy, strategyColor, recommendation;
            if (cutPv > waitPv && cutPv > callValue) {
                strategy = 'CUT NOW';
                strategyColor = 'text-orange-400';
                recommendation = `Voluntary cut to $${K.toFixed(0)}M is worth more than waiting. NPV gain: $${(cutPv - waitPv).toFixed(0)}M.`;
            } else if (callValue > S * 0.05) {
                strategy = 'WAIT (option has value)';
                strategyColor = 'text-cyan-400';
                recommendation = `Black-Scholes call value: $${callValue.toFixed(0)}M. The option to wait is worth more than the certainty of cutting now.`;
            } else if (waitPv > cutPv) {
                strategy = 'WAIT — attacker won\'t reach you';
                strategyColor = 'text-green-400';
                recommendation = `Wait NPV $${waitPv.toFixed(0)}M beats cut NPV $${cutPv.toFixed(0)}M. Erosion risk doesn't justify giving up margin.`;
            } else {
                strategy = 'BORDERLINE';
                strategyColor = 'text-yellow-400';
                recommendation = `Cut and wait NPVs are within 10% of each other. Run sensitivity on volatility — small change tips decision.`;
            }

            // Sensitivity: if σ doubles, what's the call option worth?
            const sigma2 = sigma * 1.5;
            const d1_v2 = (Math.log(S/Math.max(0.01,K)) + (r + sigma2*sigma2/2) * T) / (sigma2 * Math.sqrt(T));
            const d2_v2 = d1_v2 - sigma2 * Math.sqrt(T);
            const callValue_higherVol = S * this._normCdf(d1_v2) - K * Math.exp(-r*T) * this._normCdf(d2_v2);

            this.optionResult = {
                S, K: Math.round(K), T, sigma, r,
                callValue: Math.round(callValue * 10) / 10,
                putValue: Math.round(putValue * 10) / 10,
                d1: Math.round(d1 * 100) / 100,
                d2: Math.round(d2 * 100) / 100,
                waitPv: Math.round(waitPv),
                cutPv: Math.round(cutPv),
                erodedMargin: Math.round(erodedMargin),
                yearsUntilBelow_K: Math.round(yearsUntilBelow_K * 10) / 10,
                strategy, strategyColor, recommendation,
                callValue_higherVol: Math.round(callValue_higherVol * 10) / 10,
                annualErosion: Math.round(annualErosion)
            };
            _toast(`Real option: ${strategy}. Call value $${this.optionResult.callValue}M.`, 'success');
        },

        copyOption() {
            if (!this.optionResult) return;
            const r = this.optionResult;
            const lines = [];
            lines.push('# Self-Cannibalization Real Option (Black-Scholes)');
            lines.push(`Strategy recommendation: **${r.strategy}**`);
            lines.push(`Recommendation: ${r.recommendation}`);
            lines.push('');
            lines.push('## Inputs');
            lines.push(`- Current margin (S): $${r.S}M/yr`);
            lines.push(`- Strike (cut to K): $${r.K}M/yr (${this.option.voluntaryCutPct}% voluntary cut)`);
            lines.push(`- Eroded margin if you wait: $${r.erodedMargin}M/yr`);
            lines.push(`- Horizon T: ${r.T} years`);
            lines.push(`- Volatility σ: ${(r.sigma*100).toFixed(0)}%`);
            lines.push(`- Risk-free rate r: ${(r.r*100).toFixed(0)}%`);
            lines.push('');
            lines.push('## Black-Scholes Output');
            lines.push(`- d₁ = ${r.d1}, d₂ = ${r.d2}`);
            lines.push(`- **Call option value (value of waiting): $${r.callValue}M**`);
            lines.push(`- Put option value (defensive cut hedge): $${r.putValue}M`);
            lines.push('');
            lines.push('## Scenario NPV');
            lines.push(`- WAIT (let attacker erode): NPV $${r.waitPv}M over ${r.T}y`);
            lines.push(`- CUT NOW (voluntary): NPV $${r.cutPv}M over ${r.T}y`);
            lines.push(`- Years until attacker erodes you below K: **${r.yearsUntilBelow_K} years**`);
            lines.push('');
            lines.push('## Volatility Sensitivity');
            lines.push(`- If σ rises by 50%, call value → $${r.callValue_higherVol}M (higher volatility = more option value)`);
            lines.push('');
            lines.push('**Real-options insight (Wise pattern):** when volatility is high, the OPTION to wait is valuable. The decision isn\'t binary "cut or don\'t" — it\'s "what triggers the cut?" Set a tripwire metric (e.g., NPS drops below 30, or competitor share crosses 15%).');
            const text = lines.join('\n');
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Real-options brief copied — show CFO + product strategy.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
        }
    }));
});
