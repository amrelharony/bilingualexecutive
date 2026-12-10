document.addEventListener('alpine:init', () => {
    const benchmarkByName = new Map([
        ['stripe / adyen', 8], ['revolut / neobank', 7], ['buy now pay later', 3],
        ['embedded finance', 9], ['defi / crypto rails', 4]
    ]);
    Alpine.data('fintechImmuneComponent', () => ({
        competitors: [
            { name: 'Stripe / Adyen', threatLevel: 7, capability: 3, revenueAtRisk: 15 },
            { name: 'Revolut / Neobank', threatLevel: 8, capability: 4, revenueAtRisk: 25 },
            { name: 'Buy Now Pay Later', threatLevel: 6, capability: 2, revenueAtRisk: 12 },
            { name: 'Embedded Finance', threatLevel: 5, capability: 5, revenueAtRisk: 20 },
            { name: 'DeFi / Crypto Rails', threatLevel: 4, capability: 2, revenueAtRisk: 8 }
        ],
        result: null,
        showingResults: false,
        editingId: null,
        nextId: 1,
        history: [],

        init() {
            this.history = window.StorageHelpers.load('fintechimmune');
            this.competitors.forEach(c => { c.id = this.nextId++; });
        },

        get historyTrend() {
            const trend = window.StorageHelpers.getTrend(this.history, 'immunityScore');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        addCompetitor() {
            if (this.competitors.length >= 8) return;
            const id = this.nextId++;
            this.competitors.push({ id, name: '', threatLevel: 5, capability: 5, revenueAtRisk: 10 });
            this.editingId = id;
            this.$nextTick(() => document.getElementById('immune-name-' + id)?.focus());
        },

        removeCompetitor(index) {
            if (this.competitors.length <= 1) return;
            this.competitors.splice(index, 1);
            this.editingId = null;
            const next = this.competitors[Math.min(index, this.competitors.length - 1)];
            this.$nextTick(() => document.getElementById('immune-toggle-' + next.id)?.focus());
        },

        calculate() {
            for (const c of this.competitors) {
                const name = document.getElementById('immune-name-' + c.id);
                const exposure = document.getElementById('immune-exposure-' + c.id);
                name.setCustomValidity(c.name.trim() ? '' : 'Enter a competitor name.');
                const invalid = [name, exposure].find(input => !input.validity.valid);
                if (invalid) {
                    this.editingId = c.id;
                    this.$nextTick(() => { invalid.focus(); invalid.reportValidity(); });
                    return;
                }
            }
            this.runAnalysis();
            this.showingResults = true;
            Alpine.store('gamification')?.trackToolUse('fintechimmune', 'radar');
            this.$nextTick(() => this.$refs.resultTitle.focus());
        },

        editAssessment() {
            this.$refs.radarDetails.open = false;
            this.showingResults = false;
            this.$nextTick(() => this.$refs.inputTitle.focus());
        },

        drawRadar() {
            if (!this.$refs.radarDetails.open || !this.result || !window.Chart) return;
            const rows = this.result.mapped;
            const benchmarks = rows.map(row => row.benchmark);
            window.ChartHelpers.renderRadarChart('fintechImmuneRadar', rows.map(row => row.name),
                rows.map(row => row.capability), benchmarks.some(value => value !== null) ? benchmarks : null,
                window.Chart.getChart('fintechImmuneRadar'),
                { max: 10, label: 'Your capability', benchmarkLabel: 'Reference capability' });
        },

        restoreInputs(entry) {
            const saved = entry?.data?.mapped;
            if (!Array.isArray(saved) || !saved.length) return;
            this.competitors = saved.slice(0, 8).map(c => ({
                id: this.nextId++, name: String(c.name ?? ''),
                threatLevel: c.threatLevel, capability: c.capability, revenueAtRisk: c.revenueAtRisk
            }));
            this.editingId = null;
            this.editAssessment();
        },

        getQuadrant(threat, capability) {
            const highThreat = threat >= 6;
            const highCapability = capability >= 6;
            if (highThreat && !highCapability) return { label: 'BUY / PARTNER', color: 'text-red-400', strategy: 'Acquire capability fast through partnerships or M&A' };
            if (highThreat && highCapability) return { label: 'BUILD', color: 'text-green-400', strategy: 'Invest aggressively in internal capability' };
            if (!highThreat && highCapability) return { label: 'MONITOR', color: 'text-blue-400', strategy: 'Maintain capability, watch for threat escalation' };
            return { label: 'IGNORE', color: 'text-gray-400', strategy: 'Deprioritize - low threat and low capability overlap' };
        },

        runAnalysis() {
            const mapped = this.competitors.map(c => {
                const threat = Math.max(1, Math.min(10, parseInt(c.threatLevel) || 5));
                const cap = Math.max(1, Math.min(10, parseInt(c.capability) || 5));
                const revRisk = Number(c.revenueAtRisk);
                const quadrant = this.getQuadrant(threat, cap);

                // Multi-factor severity: threat intensity weighted by financial exposure
                const severity = threat * (revRisk / 100);
                // Urgency incorporates capability gap: bigger gap + higher severity = more urgent
                const urgency = severity * (10 - cap);
                // Revenue weight for weighted immunity calculation
                const revenueWeight = revRisk / 100;

                return { name: c.name.trim(), threatLevel: threat, capability: cap, revenueAtRisk: revRisk,
                    benchmark: benchmarkByName.get(c.name.trim().toLowerCase()) ?? null, quadrant,
                    severity: Math.round(severity * 100) / 100, urgency: Math.round(urgency * 100) / 100, revenueWeight };
            });

            // Weighted immunity: sum(capability * revenue_weight) / sum(revenue_weight)
            const totalRevWeight = mapped.reduce((s, c) => s + c.revenueWeight, 0);
            const weightedImmunity = totalRevWeight > 0
                ? mapped.reduce((s, c) => s + (c.capability * c.revenueWeight), 0) / totalRevWeight
                : mapped.reduce((s, c) => s + c.capability, 0) / mapped.length;

            // Quadrant distribution
            const quadrants = { 'BUY / PARTNER': [], 'BUILD': [], 'MONITOR': [], 'IGNORE': [] };
            mapped.forEach(c => quadrants[c.quadrant.label].push(c.name));

            // Strategic bias
            const avgThreat = mapped.reduce((s, c) => s + c.threatLevel, 0) / mapped.length;
            const avgCap = mapped.reduce((s, c) => s + c.capability, 0) / mapped.length;
            let bias, biasColor;
            if (avgThreat >= 6 && avgCap < 5) { bias = 'DEFENSIVE - High threat exposure, low internal readiness'; biasColor = 'text-red-400'; }
            else if (avgThreat >= 6 && avgCap >= 5) { bias = 'COMPETITIVE - Threats are real but you have muscle'; biasColor = 'text-yellow-400'; }
            else if (avgThreat < 6 && avgCap >= 5) { bias = 'FORTIFIED - Low threat, strong capabilities'; biasColor = 'text-green-400'; }
            else { bias = 'COMPLACENT - Low threat today, but no capability buffer'; biasColor = 'text-orange-400'; }

            // Immunity Score: weighted by financial exposure
            const immunityScore = Math.round(((weightedImmunity / 10) * 60) + (((10 - avgThreat) / 10) * 40));

            // Priority ranking by urgency (severity x capability gap)
            const priorityRanked = [...mapped].sort((a, b) => b.urgency - a.urgency);

            // Existential threat detection: highest severity competitor
            const existentialThreat = [...mapped].sort((a, b) => b.severity - a.severity)[0];

            // Total revenue at risk across all competitors
            const totalRevenueAtRisk = Number(mapped.reduce((s, c) => s + c.revenueAtRisk, 0).toFixed(2));

            this.result = {
                mapped,
                quadrants,
                avgThreat: avgThreat.toFixed(1),
                avgCap: avgCap.toFixed(1),
                weightedImmunity: weightedImmunity.toFixed(1),
                bias,
                biasColor,
                immunityScore,
                priorityRanked,
                existentialThreat,
                totalRevenueAtRisk,
                verdict: immunityScore >= 70 ? 'IMMUNE' : immunityScore >= 40 ? 'EXPOSED' : 'VULNERABLE',
                verdictColor: immunityScore >= 70 ? 'text-green-400' : immunityScore >= 40 ? 'text-yellow-400' : 'text-red-400'
            };

            // Persist to localStorage
            window.StorageHelpers.save('fintechimmune', this.result, 10);
            this.history = window.StorageHelpers.load('fintechimmune');
        },

        generatePrompt() {
            if (!this.result) return 'Run the analysis first.';
            const r = this.result;
            const competitorLines = r.priorityRanked.map(c =>
                `- ${c.name}: Threat=${c.threatLevel}/10, Capability=${c.capability}/10, Revenue@Risk=${c.revenueAtRisk}%, Severity=${c.severity}, Urgency=${c.urgency} => ${c.quadrant.label}`
            ).join('\n');
            const et = r.existentialThreat;

            return `ACT AS: A fintech strategy consultant advising a bank CEO.

## FINTECH IMMUNITY ASSESSMENT
- **Immunity Score:** ${r.immunityScore}/100 (${r.verdict})
- **Weighted Immunity (by revenue exposure):** ${r.weightedImmunity}/10
- **Avg Threat Level:** ${r.avgThreat}/10
- **Avg Internal Capability:** ${r.avgCap}/10
- **Sum of exposure estimates:** ${r.totalRevenueAtRisk}% (the same revenue may be exposed to multiple competitors).
- **Strategic Bias:** ${r.bias}
${this.historyTrend.label !== 'insufficient' ? `- **Trend:** ${this.historyTrend.arrow} ${this.historyTrend.label} vs last assessment` : ''}

## COMPETITOR MATRIX (ranked by urgency)
${competitorLines}

## HIGHEST ESTIMATED SEVERITY
${et.severity > 0 ? `**${et.name}** scores ${et.severity} for severity, combining a threat level of ${et.threatLevel}/10 with ${et.revenueAtRisk}% revenue at risk. Internal capability is ${et.capability}/10.` : 'All competitors have zero estimated revenue exposure.'}

## QUADRANT DISTRIBUTION
- BUY/PARTNER: ${r.quadrants['BUY / PARTNER'].join(', ') || 'None'}
- BUILD: ${r.quadrants['BUILD'].join(', ') || 'None'}
- MONITOR: ${r.quadrants['MONITOR'].join(', ') || 'None'}
- IGNORE: ${r.quadrants['IGNORE'].join(', ') || 'None'}

## MISSION
1. ${et.severity > 0 ? `Review the exposure estimate for **${et.name}** and identify evidence that would confirm or change the priority.` : 'Identify evidence to check the zero revenue exposure estimates before allocating resources.'}
2. For each BUY/PARTNER threat, recommend a specific partnership or acquisition target with estimated deal size.
3. For each BUILD area, outline a 90-day sprint to close the capability gap with specific team composition and budget.
4. Given the weighted immunity of ${r.weightedImmunity}/10, propose a "Fintech Immunity Roadmap" with quarterly milestones to reach 8.0+.
5. Rank the ${r.mapped.length} threats by urgency and propose resource allocation percentages.

TONE: Strategic, urgent, backed by competitive intelligence and financial data.`;
        }
    }));
});
