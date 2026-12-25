document.addEventListener('alpine:init', () => {
    Alpine.data('geologyScannerComponent', () => ({
        // Tier A #3 — The Architectural Geology Scanner
        // Anchored to: Ch.2 Spaghetti Architecture, Power Plant analogy, Anti-Corruption Layer, Legacy Modernization Ladder
        loading: false,
        calculationTimer: null,
        result: null,
        history: [],
        chartInstance: null,

        // Pre-set sample stack (typical Tier-1 bank)
        layers: [
            { name: 'Mainframe Core (COBOL)', voltage: 'Batch', decade: 1980, criticality: 10 },
            { name: 'ESB Middleware (SOAP)',   voltage: 'Batch', decade: 2000, criticality: 8 },
            { name: 'Wrapper APIs (REST)',     voltage: 'Hybrid', decade: 2010, criticality: 7 },
            { name: 'Mobile Backend',          voltage: 'Realtime', decade: 2018, criticality: 9 },
            { name: 'Mobile App (UI)',         voltage: 'Realtime', decade: 2022, criticality: 9 }
        ],

        voltageOptions: ['Batch', 'Hybrid', 'Realtime'],

        // Voltage compatibility matrix — penalty when adjacent layers mismatch
        voltagePenalty: {
            'Batch:Realtime': 800,    // worst — coal plant talking to Tesla supercharger
            'Realtime:Batch': 800,
            'Batch:Hybrid':   200,
            'Hybrid:Batch':   200,
            'Hybrid:Realtime':150,
            'Realtime:Hybrid':150,
            'Batch:Batch':    50,
            'Hybrid:Hybrid':  30,
            'Realtime:Realtime': 10
        },

        rungs: {
            1: { name: 'ENCAPSULATE', desc: 'Wrap with modern API layer; freeze direct integration' },
            2: { name: 'DIFFERENTIATE', desc: 'Audit unique vs generic; SaaS-eligible parts → off the shelf' },
            3: { name: 'STRANGLE', desc: 'Build new alongside; route shadow traffic' },
            4: { name: 'MIGRATE', desc: 'Turn the valve — 1% → 5% → 50% live traffic' },
            5: { name: 'DECOMMISSION', desc: 'Open the champagne; turn off the mainframe' }
        },

        init() {
            this.history = window.StorageHelpers ? window.StorageHelpers.load('geology') : [];
        },

        get historyTrend() {
            if (!window.StorageHelpers || !this.history || this.history.length < 2) return { arrow: '', color: '', label: 'insufficient' };
            const trend = window.StorageHelpers.getTrend(this.history, 'totalLatency', 'geology');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        addLayer() {
            if (this.layers.length >= 8) { _toast('Max 8 layers.', 'warning'); return; }
            this.layers.push({ name: 'New Layer', voltage: 'Hybrid', decade: 2020, criticality: 5 });
        },
        removeLayer(i) {
            if (this.layers.length <= 2) return;
            this.layers.splice(i, 1);
        },
        moveUp(i) {
            if (i === 0) return;
            const tmp = this.layers[i];
            this.layers[i] = this.layers[i - 1];
            this.layers[i - 1] = tmp;
        },
        moveDown(i) {
            if (i === this.layers.length - 1) return;
            const tmp = this.layers[i];
            this.layers[i] = this.layers[i + 1];
            this.layers[i + 1] = tmp;
        },

        ageOfLayer(decade) {
            const currentYear = new Date().getFullYear();
            return Math.max(0, currentYear - decade);
        },

        // Recommend modernization ladder rung based on layer age + voltage
        rungFor(layer) {
            const age = this.ageOfLayer(layer.decade);
            if (age >= 35 && layer.voltage === 'Batch') return 1; // ENCAPSULATE — drill through bedrock
            if (age >= 25) return 2;                              // DIFFERENTIATE — audit unique
            if (age >= 15 && layer.voltage !== 'Realtime') return 3; // STRANGLE
            if (age >= 5) return 4;                               // MIGRATE
            return 5;                                              // DECOMMISSION-ready (or already modern)
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('geology', 'forge');
            Alpine.store('gamification').trackCalculation('Geology Scanner');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const stack = this.layers.map((l, idx) => ({
                ...l,
                age: this.ageOfLayer(l.decade),
                rung: this.rungFor(l),
                index: idx
            }));

            // Compute hop penalties between adjacent layers
            const hops = [];
            for (let i = 0; i < stack.length - 1; i++) {
                const from = stack[i];
                const to = stack[i + 1];
                const key = `${from.voltage}:${to.voltage}`;
                const penalty = this.voltagePenalty[key] || 100;
                const ageGap = Math.abs(from.age - to.age);
                const ageHeat = ageGap * 5;
                const totalMs = penalty + ageHeat;
                hops.push({ from: from.name, to: to.name, voltageKey: key, penalty, ageHeat, totalMs });
            }

            const totalLatency = hops.reduce((s, h) => s + h.totalMs, 0);
            const worstHop = [...hops].sort((a, b) => b.totalMs - a.totalMs)[0];

            // ACL placement: between worst-hop layers
            let aclPlacement = null;
            if (worstHop) {
                aclPlacement = `Anti-Corruption Layer between "${worstHop.from}" and "${worstHop.to}" — quarantine voltage mismatch (${worstHop.voltageKey}, ${worstHop.totalMs}ms)`;
            }

            // 5-rung roadmap by layer
            const roadmap = stack.map(l => ({
                layer: l.name,
                age: l.age,
                voltage: l.voltage,
                rung: l.rung,
                rungName: this.rungs[l.rung].name,
                action: this.rungs[l.rung].desc
            }));

            // Geology Health
            const avgAge = stack.reduce((s, l) => s + l.age, 0) / stack.length;
            const avgRung = roadmap.reduce((s, r) => s + r.rung, 0) / roadmap.length;

            let verdict, verdictColor;
            if (totalLatency >= 2000) { verdict = 'TESLA ON COAL — High-voltage mismatch'; verdictColor = 'text-red-400'; }
            else if (totalLatency >= 1000) { verdict = 'SPAGHETTI — Geology Drag'; verdictColor = 'text-orange-400'; }
            else if (totalLatency >= 400) { verdict = 'LASAGNA — Layered but stable'; verdictColor = 'text-yellow-400'; }
            else { verdict = 'CLOUD-NATIVE — Light bedrock'; verdictColor = 'text-green-400'; }

            this.result = {
                stack,
                hops,
                roadmap,
                totalLatency,
                avgAge: Math.round(avgAge),
                avgRung: avgRung.toFixed(1),
                worstHop,
                aclPlacement,
                verdict, verdictColor
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    const labels = hops.map(h => h.from.split(' ')[0] + ' → ' + h.to.split(' ')[0]);
                    const values = hops.map(h => h.totalMs);
                    const benchmarks = hops.map(() => 100); // 100ms target
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'geologyRadar', labels, values, benchmarks, this.chartInstance,
                        { max: Math.max(1000, ...values), label: 'Latency (ms)', benchmarkLabel: 'Cloud-Native Target' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('geology', { totalLatency, verdict, avgAge: this.result.avgAge }, 10);
                this.history = window.StorageHelpers.load('geology');
            }
        },

        generatePrompt() {
            if (!this.result) return 'Run the scan first.';
            const r = this.result;

            const stackLines = r.roadmap.map((l, idx) =>
                `${idx + 1}. **${l.layer}** | Age: ${l.age}yr | Voltage: ${l.voltage} | Criticality: ${r.stack[idx].criticality}/10 | Rung ${l.rung} (${l.rungName}): ${l.action}`
            ).join('\n');

            const hopLines = r.hops.map(h =>
                `- ${h.from} → ${h.to}: ${h.totalMs}ms (voltage ${h.voltageKey}, age-gap heat ${h.ageHeat}ms)`
            ).join('\n');

            return `ACT AS: A Chief Enterprise Architect at a Tier-1 bank, fluent in both COBOL and Cloud (Ch.2 archetype).

## ARCHITECTURAL GEOLOGY SCAN
- **Verdict:** ${r.verdict}
- **Total Request Latency:** ${r.totalLatency}ms across ${r.hops.length} hops
- **Avg Layer Age:** ${r.avgAge} years
- **Avg Modernization Rung:** ${r.avgRung}/5
${this.historyTrend.label !== 'insufficient' ? `- **Trend:** ${this.historyTrend.arrow} ${this.historyTrend.label} vs last scan` : ''}

## STACK CROSS-SECTION (top → bottom)
${stackLines}

## HOP-BY-HOP LATENCY
${hopLines}

## WORST HOP
${r.worstHop.from} → ${r.worstHop.to} at ${r.worstHop.totalMs}ms — ${r.worstHop.voltageKey} voltage mismatch.

## RECOMMENDED ANTI-CORRUPTION LAYER
${r.aclPlacement}

## YOUR MISSION
1. Apply the **Legacy Modernization Ladder** (Ch.2): for each layer above, name the specific 90-day next move on its assigned rung.
2. Design the **Anti-Corruption Layer** for the worst hop — what API contract, what data model translation, what rollback plan?
3. Identify which two layers are best candidates for the **STRANGLE** pattern over the next 12 months.
4. Quantify the **Translation Gap cost**: estimate engineering hours wasted per quarter on the voltage mismatch (each ms of round-trip latency × release velocity drag).
5. Recommend whether this bank should follow **Capital One's "Burn the Boats"** strategy (close all data centers) or **CBA's "Buy commodity, build differentiator"** strategy — and why.
6. End with the **Bilingual Move** from Ch.2: "Stop copying the Western roadmap. They are trying to fix the past; you are free to build the future. Don't modernize the legacy; isolate it and build cloud-native now." Apply specifically to my worst-hop layer.
7. Close with a one-paragraph board memo explaining why we cannot run a Tesla economy on a Coal infrastructure.

TONE: Strategic, architecturally grounded, calibrated for a CIO + CTO + CRO three-way alignment meeting.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Geology Scan copied. Paste into ChatGPT or Claude.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            } else {
                _toast('Clipboard unavailable.', 'warning');
            }
            Alpine.store('gamification').trackPromptGenerated('forge');
        },

        // ─── UPGRADE: Min-Cut Network Reliability (Round 8 #5) ───────────────
        // Models the architecture stack as a graph from Mainframe → UI.
        // Each layer has a per-month uptime probability; chain reliability =
        // product of all layers (any single failure → outage).
        // Min-Cut analysis: the WEAKEST EDGE (lowest-uptime layer or
        // highest-penalty hop) is the SPOF. Tool finds it + simulates the
        // upgrade with the biggest reliability gain.
        showMinCut: false,
        layerReliability: {
            // Default per-layer monthly availability (% uptime — e.g., 99.9% = 0.999)
            // The Mainframe is super-stable; modern layers are more brittle due to deploys
            availability: {
                'Mainframe Core (COBOL)':  0.99995,
                'ESB Middleware (SOAP)':   0.9990,
                'Wrapper APIs (REST)':      0.9970,
                'Mobile Backend':           0.9950,
                'Mobile App (UI)':          0.9990
            }
        },
        minCutResult: null,

        // Build a linear chain graph from the layers array
        _buildGraph() {
            const layers = [...this.layers];
            const nodes = layers.map((l, i) => ({
                id: i, name: l.name, voltage: l.voltage,
                criticality: parseInt(l.criticality) || 5,
                availability: this.layerReliability.availability[l.name] !== undefined
                    ? this.layerReliability.availability[l.name]
                    : 0.998 // default
            }));
            const edges = [];
            for (let i = 0; i < layers.length - 1; i++) {
                const from = layers[i], to = layers[i + 1];
                const key = from.voltage + ':' + to.voltage;
                const voltPenalty = this.voltagePenalty[key] || 100;
                const ageGap = Math.abs(from.decade - to.decade);
                const ageWeight = ageGap * 30; // 30ms per decade gap
                edges.push({
                    from: i, to: i + 1,
                    label: from.name + ' → ' + to.name,
                    voltagePenalty: voltPenalty,
                    ageGap, ageWeight,
                    totalLatency: voltPenalty + ageWeight,
                    voltageMismatch: from.voltage !== to.voltage
                });
            }
            return { nodes, edges };
        },

        runMinCut() {
            const { nodes, edges } = this._buildGraph();
            if (nodes.length < 2) { _toast('Need at least 2 layers.', 'warning'); return; }

            // Chain reliability = ∏ availability (single failure breaks chain)
            const chainReliability = nodes.reduce((p, n) => p * n.availability, 1);

            // Min-cut on a linear chain: find the layer with LOWEST availability
            // (this is the "narrowest" edge in min-cut sense — its removal disconnects the most)
            const sortedByAvail = [...nodes].sort((a, b) => a.availability - b.availability);
            const minCutNode = sortedByAvail[0];

            // Edge min-cut: highest-latency hop
            const sortedByLatency = [...edges].sort((a, b) => b.totalLatency - a.totalLatency);
            const minCutEdge = sortedByLatency[0];

            // Total latency
            const totalLatency = edges.reduce((s, e) => s + e.totalLatency, 0);

            // Voltage mismatches (each is a "fault domain")
            const mismatches = edges.filter(e => e.voltageMismatch);

            // Simulate fixing the weakest layer: bump availability to 0.9999
            const fixedNodes = nodes.map(n => n.id === minCutNode.id ? { ...n, availability: 0.9999 } : n);
            const fixedReliability = fixedNodes.reduce((p, n) => p * n.availability, 1);
            const reliabilityGain = fixedReliability - chainReliability;

            // Outage minutes per month: (1 - reliability) × 30 days × 24 hours × 60 min
            const minutesPerMonth = 30 * 24 * 60;
            const currentDowntimeMin = (1 - chainReliability) * minutesPerMonth;
            const fixedDowntimeMin = (1 - fixedReliability) * minutesPerMonth;
            const downtimeSavedMin = currentDowntimeMin - fixedDowntimeMin;

            // Per-layer downtime contribution
            const downtimeBreakdown = nodes.map(n => {
                const layerDowntimeMin = (1 - n.availability) * minutesPerMonth;
                return {
                    name: n.name,
                    availability: n.availability,
                    availabilityPct: Math.round(n.availability * 100000) / 1000,
                    downtimeMin: Math.round(layerDowntimeMin * 100) / 100,
                    pctOfTotal: currentDowntimeMin > 0
                        ? Math.round((layerDowntimeMin / currentDowntimeMin) * 100)
                        : 0
                };
            }).sort((a, b) => b.downtimeMin - a.downtimeMin);

            // Max-flow proxy: smallest-availability layer caps the whole chain (Liebig's barrel)
            const effectiveCapacity = minCutNode.availability;

            // Verdict
            let verdict, verdictColor;
            const niner = (rel) => -Math.log10(1 - rel); // # of "9s"
            const ninersCount = niner(chainReliability);
            if (ninersCount >= 3.5) {
                verdict = `RESILIENT — ${(chainReliability * 100).toFixed(3)}% (${ninersCount.toFixed(1)} nines). Healthy chain.`;
                verdictColor = 'text-green-400';
            } else if (ninersCount >= 2.5) {
                verdict = `MID-TIER — ${(chainReliability * 100).toFixed(2)}% (${ninersCount.toFixed(1)} nines). Bottleneck: ${minCutNode.name}.`;
                verdictColor = 'text-yellow-400';
            } else {
                verdict = `BRITTLE — ${(chainReliability * 100).toFixed(2)}% (${ninersCount.toFixed(1)} nines). ${minCutNode.name} dominates outages.`;
                verdictColor = 'text-red-400';
            }

            this.minCutResult = {
                nodes, edges,
                chainReliability,
                ninersCount: Math.round(ninersCount * 10) / 10,
                minCutNode, minCutEdge,
                totalLatency, mismatches,
                fixedReliability,
                reliabilityGain: Math.round(reliabilityGain * 1000000) / 10000, // pp
                currentDowntimeMin: Math.round(currentDowntimeMin),
                fixedDowntimeMin: Math.round(fixedDowntimeMin),
                downtimeSavedMin: Math.round(downtimeSavedMin),
                downtimeBreakdown,
                effectiveCapacity: Math.round(effectiveCapacity * 100000) / 1000,
                verdict, verdictColor
            };
            _toast(`Min-cut found: ${minCutNode.name} (${(minCutNode.availability * 100).toFixed(2)}%). Fix saves ${this.minCutResult.downtimeSavedMin}min/month.`, 'success');
        },

        copyMinCut() {
            if (!this.minCutResult) return;
            const r = this.minCutResult;
            const lines = [];
            lines.push('# Architecture Min-Cut & Reliability Analysis');
            lines.push(`Verdict: ${r.verdict}`);
            lines.push('');
            lines.push('## Chain Reliability');
            lines.push(`- Total chain reliability: **${(r.chainReliability * 100).toFixed(4)}% (${r.ninersCount} nines)**`);
            lines.push(`- Effective capacity (weakest link): ${r.effectiveCapacity}%`);
            lines.push(`- Current monthly downtime: **${r.currentDowntimeMin} minutes**`);
            lines.push('');
            lines.push('## Min-Cut Bottleneck');
            lines.push(`- **Layer SPOF:** ${r.minCutNode.name} (${(r.minCutNode.availability * 100).toFixed(3)}%)`);
            lines.push(`- **Edge SPOF:** ${r.minCutEdge.label} — ${r.minCutEdge.totalLatency}ms latency penalty`);
            lines.push('');
            lines.push('## If we fix the bottleneck (raise to 99.99%)');
            lines.push(`- New chain reliability: ${(r.fixedReliability * 100).toFixed(4)}%`);
            lines.push(`- Downtime: ${r.currentDowntimeMin}min → **${r.fixedDowntimeMin}min** (saves ${r.downtimeSavedMin}min/month)`);
            lines.push(`- Annualized savings: ${(r.downtimeSavedMin * 12)} minutes of outage`);
            lines.push('');
            lines.push('## Per-Layer Downtime Contribution');
            r.downtimeBreakdown.forEach(d => {
                lines.push(`- ${d.name}: ${d.availabilityPct}% — contributes ${d.downtimeMin}min (${d.pctOfTotal}% of total)`);
            });
            lines.push('');
            if (r.mismatches.length > 0) {
                lines.push('## Voltage Mismatches (latency penalty)');
                r.mismatches.forEach(m => lines.push(`- ${m.label}: +${m.voltagePenalty}ms`));
                lines.push('');
            }
            lines.push('**Min-cut insight:** the chain is only as reliable as the weakest layer. Fix the SPOF first — every other improvement is a rounding error until that one is fixed.');
            const text = lines.join('\n');
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Min-cut analysis copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
        }
    }));
});
