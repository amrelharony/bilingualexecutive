document.addEventListener('alpine:init', () => {
    Alpine.data('embedThreatComponent', () => ({
        // Tier D #18 — Embed-or-Be-Embedded Threat Mapper
        // Anchored to: Ch.10 Tesla Insurance + Apple Card + Embedded Finance "Invisible Bank" paradox
        loading: false, result: null, history: [], chartInstance: null,

        touchpoints: [
            { name: 'Vehicle / Telematics',  bankSignal: 2, competitor: 'Tesla Insurance',   compSignal: 9, productAtRisk: 'Auto Insurance' },
            { name: 'Wearable / Health',     bankSignal: 1, competitor: 'Apple Health',     compSignal: 9, productAtRisk: 'Health-linked Insurance' },
            { name: 'Retail Wallet',         bankSignal: 4, competitor: 'Amazon / Walmart', compSignal: 9, productAtRisk: 'BNPL / Card Issuance' },
            { name: 'Employer Payroll',      bankSignal: 6, competitor: 'Gusto / Rippling', compSignal: 8, productAtRisk: 'Salary Advance' },
            { name: 'Telco / Mobile',        bankSignal: 3, competitor: 'Verizon / T-Mobile', compSignal: 7, productAtRisk: 'Mobile Banking' },
            { name: 'Social / Messaging',    bankSignal: 1, competitor: 'WhatsApp / WeChat', compSignal: 9, productAtRisk: 'P2P Payments' }
        ],

        addTouchpoint() {
            if (this.touchpoints.length >= 10) return;
            this.touchpoints.push({ name: window.RadarRows.next(this.touchpoints, 'New Touchpoint'), bankSignal: 5, competitor: 'TBD', compSignal: 5, productAtRisk: 'TBD' });
        },
        removeTouchpoint(i) { if (this.touchpoints.length <= 1) return; this.touchpoints.splice(i, 1); },

        init() { this.history = window.StorageHelpers ? window.StorageHelpers.load('embedthreat') : []; },

        calculate() {
            Alpine.store('gamification').trackToolUse('embedthreat', 'radar');
            this.loading = true; this.result = null;
            try {
                const mapped = (window.RadarRows?.labeled(this.touchpoints) ?? this.touchpoints).map(t => {
                    const asymmetry = Math.max(0, t.compSignal - t.bankSignal);
                    let action, color, urgency;
                    if (asymmetry >= 6) { action = 'EMBED — partner before they replace you'; color = 'text-red-400'; urgency = 'CRITICAL'; }
                    else if (asymmetry >= 3) { action = 'PARTNER OR ENRICH — close signal gap'; color = 'text-orange-400'; urgency = 'HIGH'; }
                    else if (asymmetry >= 1) { action = 'MONITOR — modest gap'; color = 'text-yellow-400'; urgency = 'MEDIUM'; }
                    else { action = 'HOLD — your signal is rich'; color = 'text-green-400'; urgency = 'LOW'; }
                    return { ...t, asymmetry, action, color, urgency };
                });

                const totalAsymmetry = Math.round(mapped.reduce((s, t) => s + t.asymmetry, 0) / mapped.length);
                const criticalCount = mapped.filter(m => m.urgency === 'CRITICAL').length;

                let verdict, verdictColor;
                if (criticalCount >= 3 || totalAsymmetry >= 5) { verdict = 'EMBED OR DIE — losing data war'; verdictColor = 'text-red-400'; }
                else if (criticalCount >= 1 || totalAsymmetry >= 3) { verdict = 'EMBED CHESS GAME UNDERWAY'; verdictColor = 'text-orange-400'; }
                else { verdict = 'DATA-MOAT INTACT'; verdictColor = 'text-green-400'; }

                this.result = { mapped, totalAsymmetry, criticalCount, verdict, verdictColor };

                this.$nextTick(() => {
                    if (window.ChartHelpers) {
                        const labels = mapped.map(t => t.name);
                        const yourSig = mapped.map(t => t.bankSignal);
                        const compSig = mapped.map(t => t.compSignal);
                        this.chartInstance = window.ChartHelpers.renderRadarChart(
                            'embedRadar', labels, yourSig, compSig, this.chartInstance,
                            { max: 10, label: 'Your Signal Richness', benchmarkLabel: 'Competitor Signal Richness' }
                        );
                    }
                });

                if (window.StorageHelpers) { window.StorageHelpers.save('embedthreat', { totalAsymmetry, verdict }, 10); this.history = window.StorageHelpers.load('embedthreat'); }
            } finally { this.loading = false; }
        },

        generatePrompt() {
            if (!this.result) return 'Run map first.';
            const r = this.result;
            const lines = r.mapped.map(t =>
                `- **${t.name}** | Your signal ${t.bankSignal}/10 vs ${t.competitor} ${t.compSignal}/10 (asymmetry +${t.asymmetry}) | ${t.urgency} — ${t.action} | Product at risk: ${t.productAtRisk}`
            ).join('\n');
            return `ACT AS: A Chief Strategy Officer mapping Embedded Finance threats per Ch.10 Tesla Insurance pattern.

## EMBED-OR-BE-EMBEDDED MAP
- **Verdict:** ${r.verdict}
- **Avg Asymmetry:** ${r.totalAsymmetry}/10
- **Critical Touchpoints:** ${r.criticalCount}

## TOUCHPOINT-BY-TOUCHPOINT
${lines}

## YOUR MISSION
1. Reference **Tesla Insurance** (Ch.10): they price insurance on real-time telematics, not demographics. For each CRITICAL touchpoint, propose the data-rich partner we should embed under (or kill).
2. Apply the **Selective Invisibility doctrine** (Ch.10): which 2 of these embed plays should make our brand invisible (utility) and which 2 should keep it visible (advice)?
3. Identify the **single biggest data-asymmetry exposure** we have. Quantify the 5-year revenue loss if we do nothing.
4. Recommend a **counter-data acquisition strategy** — could we acquire a fintech with the missing signal? Reference Ch.1 Immune Response Matrix.
5. Map this to **Trust Premium** (Ch.10): when a non-bank player has richer data, our only moat is trust. How does our regulatory standing become a moat?
6. End with the Ch.10 Bilingual Move: "Embed your product where data is richest, even if you lose the interface." Apply to one specific 90-day pilot.

TONE: Strategic, ecosystem-aware, calibrated for CSO+CMO+CDO joint review.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Embed map copied.', 'success'));
            Alpine.store('gamification').trackPromptGenerated('radar');
        }
    }));
});
