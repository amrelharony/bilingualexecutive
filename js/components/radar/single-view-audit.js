document.addEventListener('alpine:init', () => {
    Alpine.data('singleViewAuditComponent', () => ({
        // Tier D #20 — Single-View Customer Audit (Life-Event Edition)
        // Anchored to: Ch.2 Single View; Santander Deceased Customer £32.8M FCA fine; Wells Fargo silos
        loading: false, result: null, history: [], chartInstance: null,

        // Each life event × silo: hours to propagate (0 = real-time, 168+ = days)
        lifeEvents: ['death', 'divorce', 'birth', 'fraud_victim', 'address_change', 'name_change', 'insolvency'],
        silos: ['mortgage', 'cards', 'savings', 'collections', 'marketing', 'wealth', 'compliance'],

        propagationHours: {
            death:          { mortgage: 168, cards: 168, savings: 24,  collections: 720, marketing: 168, wealth: 168, compliance: 168 },
            divorce:        { mortgage: 720, cards: 720, savings: 168, collections: 720, marketing: 720, wealth: 168, compliance: 720 },
            birth:          { mortgage: 720, cards: 720, savings: 168, collections: 720, marketing: 24,  wealth: 720, compliance: 168 },
            fraud_victim:   { mortgage: 24,  cards: 1,   savings: 1,   collections: 24,  marketing: 168, wealth: 24,  compliance: 1 },
            address_change: { mortgage: 168, cards: 24,  savings: 24,  collections: 168, marketing: 24,  wealth: 168, compliance: 168 },
            name_change:    { mortgage: 720, cards: 168, savings: 168, collections: 720, marketing: 168, wealth: 720, compliance: 168 },
            insolvency:     { mortgage: 168, cards: 168, savings: 168, collections: 24,  marketing: 24,  wealth: 168, compliance: 24 }
        },

        eventSeverity: {
            death:          { lvl: 'CRITICAL', empathyWeight: 5, fineRisk: 'Santander £32.8M FCA fine, 2018' },
            divorce:        { lvl: 'HIGH', empathyWeight: 4, fineRisk: 'Customer harm; reputation' },
            birth:          { lvl: 'MEDIUM', empathyWeight: 3, fineRisk: 'CX miss; loyalty leak' },
            fraud_victim:   { lvl: 'CRITICAL', empathyWeight: 5, fineRisk: 'Reg duty + fraud loss' },
            address_change: { lvl: 'MEDIUM', empathyWeight: 2, fineRisk: 'AML reporting risk' },
            name_change:    { lvl: 'MEDIUM', empathyWeight: 3, fineRisk: 'KYC reopen' },
            insolvency:     { lvl: 'HIGH', empathyWeight: 4, fineRisk: 'TCF (Treating Customers Fairly) duty' }
        },

        init() { this.history = window.StorageHelpers ? window.StorageHelpers.load('singleview') : []; },

        get measured() {
            return this.lifeEvents.reduce((sum, e) => sum + this.silos.filter(s => Number.isFinite(this.propagationHours[e][s])).length, 0);
        },
        setHours(event, silo, value) {
            this.propagationHours[event][silo] = value === "" ? null : Number(value);
        },

        // Quick presets
        applyPreset(preset) {
            if (preset === 'realtime') {
                this.lifeEvents.forEach(e => { this.silos.forEach(s => { this.propagationHours[e][s] = 0; }); });
            } else if (preset === 'broken') {
                this.lifeEvents.forEach(e => { this.silos.forEach(s => { this.propagationHours[e][s] = 720; }); });
            }
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('singleview', 'radar');
            if (this.measured !== this.lifeEvents.length * this.silos.length) { this.result = null; return; }
            // Empathy Score per event = % of silos that get truth within 24h
            const eventScores = this.lifeEvents.map(e => {
                const propagated24 = this.silos.filter(s => this.propagationHours[e][s] <= 24).length;
                const pct24h = Math.round((propagated24 / this.silos.length) * 100);
                const avgHrs = this.silos.reduce((s, x) => s + this.propagationHours[e][x], 0) / this.silos.length;
                const sev = this.eventSeverity[e];
                return { event: e, sev: sev.lvl, fineRisk: sev.fineRisk, pct24h, avgHrs, empathyWeight: sev.empathyWeight };
            });

            // Weighted average so perfect propagation reaches 100, not 74
            const weightSum = eventScores.reduce((s, e) => s + e.empathyWeight, 0);
            const empathyScore = weightSum > 0
                ? Math.round(eventScores.reduce((s, e) => s + e.pct24h * e.empathyWeight, 0) / weightSum)
                : 0;
            const worstEvent = [...eventScores].sort((a, b) => a.pct24h - b.pct24h)[0];
            const broken = eventScores.filter(e => e.pct24h < 30);

            let verdict, verdictColor;
            if (broken.some(e => e.sev === 'CRITICAL')) { verdict = 'CRITICAL HANDOFFS MISSED'; verdictColor = 'text-red-400'; }
            else if (empathyScore >= 75) { verdict = 'SINGLE-VIEW INTACT'; verdictColor = 'text-green-400'; }
            else if (empathyScore >= 50) { verdict = 'PARTIAL — Some events leak'; verdictColor = 'text-yellow-400'; }
            else if (empathyScore >= 25) { verdict = 'FRAGMENTED'; verdictColor = 'text-orange-400'; }
            else { verdict = 'BROKEN — Santander-class FCA risk'; verdictColor = 'text-red-400'; }

            // Per-silo lag heatmap
            const siloAvgLag = {};
            this.silos.forEach(s => {
                siloAvgLag[s] = this.lifeEvents.reduce((sum, e) => sum + this.propagationHours[e][s], 0) / this.lifeEvents.length;
            });

            this.result = { eventScores, empathyScore, worstEvent, broken, siloAvgLag, verdict, verdictColor, hours: JSON.parse(JSON.stringify(this.propagationHours)) };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    const labels = eventScores.map(e => e.event);
                    const values = eventScores.map(e => e.pct24h);
                    const target = eventScores.map(() => 80);
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'singleViewRadar', labels, values, target, this.chartInstance,
                        { max: 100, label: '% Silos Updated within 24h', benchmarkLabel: 'Empathy Threshold (80%)' }
                    );
                }
            });

            if (window.StorageHelpers) { window.StorageHelpers.save('singleview', { empathyScore, verdict }, 10); this.history = window.StorageHelpers.load('singleview'); }
        },

        formatHours(h) {
            if (h === 0) return '0h (instant)';
            if (h < 1) return '<1h';
            if (h <= 24) return Math.round(h * 10) / 10 + 'h';
            if (h <= 168) return Math.round(h / 24) + 'd';
            return Math.round(h / 168) + 'w';
        },

        generatePrompt() {
            if (!this.result) return 'Run audit first.';
            const r = this.result;
            const eventLines = r.eventScores.map(e =>
                `- **${e.event}** (${e.sev}) | ${e.pct24h}% silos within 24h | Avg lag ${this.formatHours(e.avgHrs)} | Risk: ${e.fineRisk}`
            ).join('\n');
            const siloLines = Object.entries(r.siloAvgLag).map(([s, h]) => `- ${s}: avg ${this.formatHours(h)}`).join('\n');
            return `ACT AS: A retail bank Chief Customer Officer auditing the Ch.2 Single View through life events.

## EMPATHY AUDIT
- **Verdict:** ${r.verdict}
- **Empathy Score:** ${r.empathyScore}/100
- **Worst Life Event:** ${r.worstEvent.event} (${r.worstEvent.pct24h}% of silos updated in 24h)
- **Broken events** (<30% silo update): ${r.broken.length}

## LIFE-EVENT PROPAGATION
${eventLines}

## SILO LAG (avg across all life events)
${siloLines}

## YOUR MISSION
1. Reference **Santander UK FCA fine £32.8M** (2018) — the deceased customer probate failure. Of the events above, which one carries equivalent regulator-blast-radius today?
2. For the worst silo lag, design the **Master-Data Event Backlog**: what 3 events MUST propagate in <60 minutes regardless of org structure?
3. Apply **Conway's Law** (Ch.2): does our silo structure cause this lag? Propose a **Reverse Conway Maneuver** — what org change makes the data flow naturally?
4. Identify the **single biggest empathy moment** we are missing. Draft the customer letter we should never have sent (e.g., "Happy Birthday" to a deceased customer).
5. Recommend **3 specific events** (data flags) that should fire to **all silos** simultaneously via event streaming.
6. End with the Bilingual Move from Ch.2: "Audit your Life Event processes. If a customer has to notify two different departments of a death or divorce, your data architecture is broken."

TONE: Customer-empathy-grounded, regulator-aware. Calibrated for CCO + CDO + CRO joint review.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Empathy audit copied.', 'success'));
            Alpine.store('gamification').trackPromptGenerated('radar');
        }
    }));
});
