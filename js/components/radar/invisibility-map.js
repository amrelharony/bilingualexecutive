document.addEventListener('alpine:init', () => {
    Alpine.data('invisibilityMapComponent', () => ({
        // Tier B #8 — The Selective Invisibility Map
        // Anchored to: Ch.10 Selective Invisibility paradox; Tesla Insurance; Apple Card
        // Mechanic: 2x2 service-type × channel-type with Trust Premium gauge
        loading: false,
        result: null,
        history: [],
        chartInstance: null,

        // Each product: serviceType ('transaction' | 'advisory'), currentVisibility ('visible' | 'invisible'), trustImpact 1-10
        products: [
            { name: 'Bill Pay',          serviceType: 'transaction', currentVisibility: 'visible',   trustImpact: 3, embeddedRisk: 7 },
            { name: 'P2P Transfer',      serviceType: 'transaction', currentVisibility: 'visible',   trustImpact: 4, embeddedRisk: 8 },
            { name: 'Mortgage Advice',   serviceType: 'advisory',    currentVisibility: 'invisible', trustImpact: 9, embeddedRisk: 4 },
            { name: 'Wealth Management', serviceType: 'advisory',    currentVisibility: 'visible',   trustImpact: 9, embeddedRisk: 3 },
            { name: 'Auto Insurance',    serviceType: 'transaction', currentVisibility: 'visible',   trustImpact: 5, embeddedRisk: 9 },
            { name: 'Card Rewards',      serviceType: 'transaction', currentVisibility: 'visible',   trustImpact: 4, embeddedRisk: 7 }
        ],

        // Ideal placements per Ch.10 Selective Invisibility doctrine:
        // transaction → invisible (utility), advisory → visible (value)
        idealPlacement(serviceType) {
            return serviceType === 'transaction' ? 'invisible' : 'visible';
        },

        init() {
            this.history = window.StorageHelpers ? window.StorageHelpers.load('invismap') : [];
        },

        addProduct() {
            if (this.products.length >= 10) { _toast('Max 10 products.', 'warning'); return; }
            this.products.push({ name: window.RadarRows.next(this.products, 'New Product'), serviceType: 'transaction', currentVisibility: 'visible', trustImpact: 5, embeddedRisk: 5 });
        },
        removeProduct(i) {
            if (this.products.length <= 1) return;
            this.products.splice(i, 1);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('invismap', 'radar');
            this.loading = true;
            this.result = null;
            try {
                const mapped = (window.RadarRows?.labeled(this.products) ?? this.products).map(p => {
                    const ideal = this.idealPlacement(p.serviceType);
                    const aligned = p.currentVisibility === ideal;
                    let leakRisk = 0;
                    let action;
                    if (!aligned) {
                        if (p.serviceType === 'transaction' && p.currentVisibility === 'visible') {
                            leakRisk = (p.embeddedRisk * 8) + (10 - p.trustImpact) * 2;
                            action = `EMBED — losing utility battle. Move into Tesla/Amazon/wallet contexts.`;
                        } else {
                            leakRisk = (10 - p.trustImpact) * 5 + p.embeddedRisk * 4;
                            action = `RESURFACE — bring advisory moments back into the bank app and branch.`;
                        }
                    } else {
                        leakRisk = 5;
                        action = aligned ? 'HOLD — already correctly placed.' : 'HOLD';
                    }
                    return { ...p, ideal, aligned, leakRisk, action };
                });

                const totalLeak = Math.round(mapped.reduce((s, p) => s + p.leakRisk, 0) / mapped.length);
                const trustPremium = Math.max(0, Math.min(100, Math.round(
                    mapped.reduce((s, p) => s + (p.aligned ? p.trustImpact * 5 : -p.trustImpact * 2), 0) / mapped.length + 50
                )));

                // Quadrant counts
                const quadrants = {
                    'Visible-Transaction':  mapped.filter(p => p.serviceType === 'transaction' && p.currentVisibility === 'visible').length,
                    'Invisible-Transaction':mapped.filter(p => p.serviceType === 'transaction' && p.currentVisibility === 'invisible').length,
                    'Visible-Advisory':     mapped.filter(p => p.serviceType === 'advisory' && p.currentVisibility === 'visible').length,
                    'Invisible-Advisory':   mapped.filter(p => p.serviceType === 'advisory' && p.currentVisibility === 'invisible').length
                };

                let verdict, verdictColor;
                if (trustPremium >= 75) { verdict = 'TRUSTED GUARDIAN'; verdictColor = 'text-green-400'; }
                else if (trustPremium >= 50) { verdict = 'BALANCED'; verdictColor = 'text-yellow-400'; }
                else if (trustPremium >= 25) { verdict = 'COMMODITY DRIFT'; verdictColor = 'text-orange-400'; }
                else { verdict = 'INTERFACE LOST'; verdictColor = 'text-red-400'; }

                // Benchmarks (qualitative)
                const benchmarks = {
                    'Apple':   90,
                    'Wise':    78,
                    'Revolut': 65,
                    'Tesla':   72,
                    'BofA':    55
                };

                this.result = { mapped, totalLeak, trustPremium, quadrants, verdict, verdictColor, benchmarks };

                this.$nextTick(() => {
                    if (window.ChartHelpers) {
                        const labels = mapped.map(p => p.name);
                        const values = mapped.map(p => p.trustImpact * 10);
                        const target = mapped.map(p => p.aligned ? 80 : 30);
                        this.chartInstance = window.ChartHelpers.renderRadarChart(
                            'invisRadar', labels, values, target, this.chartInstance,
                            { max: 100, label: 'Trust Impact', benchmarkLabel: 'Alignment Target' }
                        );
                    }
                });

                if (window.StorageHelpers) {
                    window.StorageHelpers.save('invismap', { trustPremium, verdict }, 10);
                    this.history = window.StorageHelpers.load('invismap');
                }
            } finally { this.loading = false; }
        },

        generatePrompt() {
            if (!this.result) return 'Run the map first.';
            const r = this.result;
            const lines = r.mapped.map(p =>
                `- **${p.name}** (${p.serviceType} / currently ${p.currentVisibility}) | Trust impact: ${p.trustImpact}/10 | Embedded risk: ${p.embeddedRisk}/10 | Aligned: ${p.aligned ? 'YES' : 'NO'} | Action: ${p.action}`
            ).join('\n');

            return `ACT AS: A Chief Strategy Officer applying the Ch.10 Selective Invisibility doctrine to our product portfolio.

## TRUST PREMIUM AUDIT
- **Verdict:** ${r.verdict}
- **Trust Premium Index:** ${r.trustPremium}/100
- **Avg Leak Risk:** ${r.totalLeak}/100
- Benchmarks: Apple ${r.benchmarks.Apple}, Wise ${r.benchmarks.Wise}, Tesla ${r.benchmarks.Tesla}, Revolut ${r.benchmarks.Revolut}, BofA ${r.benchmarks.BofA}

## QUADRANT DISTRIBUTION
- Visible-Transaction (suboptimal): ${r.quadrants['Visible-Transaction']}
- Invisible-Transaction (target): ${r.quadrants['Invisible-Transaction']}
- Visible-Advisory (target): ${r.quadrants['Visible-Advisory']}
- Invisible-Advisory (suboptimal): ${r.quadrants['Invisible-Advisory']}

## PRODUCT PLACEMENT MAP
${lines}

## YOUR MISSION
1. For each product flagged **EMBED**, propose a specific 3rd-party context where we should disappear into (Tesla telematics, Amazon checkout, employer payroll, etc).
2. For each product flagged **RESURFACE**, design a "high-touch moment of truth" that brings the bank visibly back to the customer.
3. Calibrate against the **Tesla Insurance** lesson: if a non-bank player has richer real-time data on the underlying behavior, we lose the interface war. Identify which one product is most at risk.
4. Quantify the **Trust Premium**: in an Agentic-AI era where bots negotiate with our APIs, how much per-customer brand premium do we still command vs Apple/Wise?
5. Draft a one-paragraph board memo titled "Why we are voluntarily hiding [Product X] inside [Partner Y]" framed as offensive strategy, not retreat.
6. End with Ch.10 Bilingual Move: "Be invisible in the transaction; visible in the advice."

TONE: Strategic, brand-aware, calibrated for a CMO+CSO+CEO three-way alignment.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Invisibility Map copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
            Alpine.store('gamification').trackPromptGenerated('radar');
        }
    }));
});
