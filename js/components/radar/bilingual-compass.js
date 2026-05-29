document.addEventListener('alpine:init', () => {
    Alpine.data('bilingualCompassComponent', () => ({
        // The Bilingual Executive's Compass (book lines 4525-4583, Ch.8)
        //   N = Value Creation        (revenue, customer experience, growth)
        //   S = Operational Excellence (efficiency, cost cutting, stability)
        //   E = Innovation Velocity    (speed, experimentation, "The New")
        //   W = Risk Intelligence      (compliance, security, governance)
        //
        // Two named anti-patterns:
        //   Stuck SW = "Trap of the Traditional Banker" (90% Cost + Compliance — safe but stagnant)
        //   Stuck NE = "Trap of the Reckless Fintech"   (90% Growth + Speed — fast then crash)
        //
        // Bilingual Ideal: be the Needle. Oscillate across all four every week.

        loading: false,
        result: null,
        chartInstance: null,

        // User input: how was your time this week split? (each 0-100, sum to 100)
        time: { value: 25, ops: 25, innovation: 25, risk: 25 },
        weeks: 4,            // how many weeks of self-tracking has the user mentally averaged
        oneQuadrantStreak: 0,// how many consecutive weeks did time get stuck in one direction?

        directions: [
            { id: 'value',      label: 'Value Creation',         compass: 'N', desc: 'Revenue, customer experience, growth.',                                  color: 'text-emerald-300' },
            { id: 'ops',        label: 'Operational Excellence', compass: 'S', desc: 'Efficiency, cost cutting, stability.',                                   color: 'text-amber-300' },
            { id: 'innovation', label: 'Innovation Velocity',    compass: 'E', desc: 'Speed, experimentation, "The New."',                                     color: 'text-fuchsia-300' },
            { id: 'risk',       label: 'Risk Intelligence',      compass: 'W', desc: 'Compliance, security, governance.',                                      color: 'text-blue-300' }
        ],

        init() {
            try {
                const saved = window.StorageHelpers?.load('bilingual-compass');
                if (Array.isArray(saved) && saved.length) {
                    // most recent
                    const last = saved[0];
                    if (last && last.time) Object.assign(this.time, last.time);
                }
            } catch (_) {}
        },

        get totalAllocation() {
            return Object.values(this.time).reduce((s, v) => s + (parseInt(v) || 0), 0);
        },
        get isValidTotal() { return this.totalAllocation === 100; },

        normalize() {
            // Re-balance to 100 by scaling proportionally.
            const total = this.totalAllocation || 1;
            ['value', 'ops', 'innovation', 'risk'].forEach(k => {
                this.time[k] = Math.round((this.time[k] / total) * 100);
            });
            // fix off-by-one rounding by adjusting the largest bucket
            const adj = 100 - this.totalAllocation;
            if (adj !== 0) {
                const biggest = ['value', 'ops', 'innovation', 'risk'].reduce((a, b) => this.time[a] >= this.time[b] ? a : b);
                this.time[biggest] += adj;
            }
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('compass', 'radar');
                Alpine.store('gamification')?.trackCalculation('Bilingual Compass');
            } catch (_) {}

            if (!this.isValidTotal) {
                if (typeof _toast === 'function') _toast(`Time must sum to 100% (currently ${this.totalAllocation}%). Click Auto-balance.`, 'warn');
                return;
            }

            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runMath(); this.loading = false; }, 400);
        },

        runMath() {
            const t = { ...this.time };
            const sw = t.ops + t.risk;          // South + West (Traditional Banker trap)
            const ne = t.value + t.innovation;  // North + East (Reckless Fintech trap)

            // Needle deviation = how far the time split is from balanced 25/25/25/25
            const balanced = 25;
            const stdDev = Math.sqrt(['value', 'ops', 'innovation', 'risk']
                .reduce((sum, k) => sum + Math.pow(t[k] - balanced, 2), 0) / 4);
            // Needle score: 100 = perfectly balanced, 0 = completely lopsided.
            const needleScore = Math.max(0, Math.round(100 - stdDev * 2));

            // Trap detection. Book: "stuck in one quadrant for a whole month, drifting off course."
            const stuckThreshold = 60; // SW or NE combined > 60% triggers the named trap
            let trap = null, trapColor = 'text-green-400', trapBg = 'bg-green-500/15 border-green-500/40';
            let trapTitle, trapDesc, prescription;

            if (sw >= stuckThreshold) {
                trap = 'TRAP_SW';
                trapTitle = 'Trap of the Traditional Banker (Stuck South-West)';
                trapDesc  = `${sw}% of your time is on Operational Excellence + Risk Intelligence. You are safe but stagnant. The Fintech Tsunami is eating your margins while you cut costs and write policies.`;
                prescription = 'Force a Needle swing East-North for the next 2 weeks. Sit in on a customer-acquisition standup. Approve a high-risk pilot. Do a Gemba walk to the digital squad.';
                trapColor = 'text-amber-400';
                trapBg = 'bg-amber-500/15 border-amber-500/40';
            } else if (ne >= stuckThreshold) {
                trap = 'TRAP_NE';
                trapTitle = 'Trap of the Reckless Fintech (Stuck North-East)';
                trapDesc  = `${ne}% of your time is on Value Creation + Innovation Velocity. You are fast and growing, but the controls are absent. You will grow then crash (Revolut/B4 trajectory).`;
                prescription = 'Force a Needle swing South-West for the next 2 weeks. Sit with the CRO. Audit the data lineage. Stress-test one critical risk model. Build a guardrail before the next launch.';
                trapColor = 'text-amber-400';
                trapBg = 'bg-amber-500/15 border-amber-500/40';
            } else if (needleScore >= 70) {
                trapTitle = 'The Needle — Bilingual Ideal';
                trapDesc  = `Your time split is well-balanced (${needleScore}/100 needle score). You are oscillating across all four cardinals. This is the Anne Boden / Starling-Bank pattern.`;
                prescription = 'Maintain weekly self-audit. The trap to watch: drifting South-West as the bank scales (the gravity of every legacy institution).';
                trapColor = 'text-emerald-400';
                trapBg = 'bg-emerald-500/15 border-emerald-500/40';
            } else {
                trapTitle = 'Needle Drift — uncentred but no named trap';
                trapDesc  = `Your time is leaning but not fully trapped. Needle score ${needleScore}/100.`;
                prescription = 'Identify the smallest cardinal and force a swing this week. Even a 30-min meeting in the neglected direction starts the Needle moving.';
                trapColor = 'text-cyan-400';
                trapBg = 'bg-cyan-500/15 border-cyan-500/40';
            }

            // Identify the most-neglected cardinal for a specific First-Move recommendation.
            const neglectedKey = ['value', 'ops', 'innovation', 'risk'].reduce((a, b) => t[a] <= t[b] ? a : b);
            const neglected = this.directions.find(d => d.id === neglectedKey);

            const radarLabels = this.directions.map(d => `${d.compass} · ${d.label}`);
            const radarValues = this.directions.map(d => t[d.id]);

            this.result = {
                time: t, sw, ne, needleScore, stdDev: Math.round(stdDev * 10) / 10,
                trap, trapTitle, trapDesc, prescription, trapColor, trapBg,
                neglected, radarLabels, radarValues
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'bilingualCompassChart', radarLabels, radarValues, [25, 25, 25, 25], this.chartInstance,
                        { max: 100, label: 'Your Time', benchmarkLabel: 'Needle Ideal (25/25/25/25)', title: 'Bilingual Executive Compass' }
                    );
                }
            });

            try {
                window.StorageHelpers?.save('bilingual-compass', {
                    time: t, needleScore, trap, timestamp: Date.now()
                }, 10);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const timeDetail = this.directions.map(d => `- ${d.compass} (${d.label}): ${r.time[d.id]}%`).join('\n');

            return `ACT AS: A executive coach who has worked with both Tier-1 bank CEOs and neobank founders.

## DATA (BILINGUAL EXECUTIVE'S COMPASS — book Ch.8)
- **Time split** (this week / month):
${timeDetail}
- **Needle score**: ${r.needleScore}/100 (100 = perfectly balanced)
- **Trap status**: ${r.trapTitle}
- **Most neglected cardinal**: ${r.neglected.compass} — ${r.neglected.label} (${r.time[r.neglected.id]}%)

## YOUR MISSION
1. **Honest mirror** (3 sentences): Translate this compass into the executive's lived week. Where is their attention going, and where is it absent?
2. **The Trap diagnosis**: ${r.trapDesc}
3. **The Needle move**: ${r.prescription}
4. **Concrete first move**: Suggest ONE specific 30-minute action this executive can take this week to swing the Needle toward the most-neglected cardinal (${r.neglected.label}).
5. **The Anne Boden parallel**: Briefly contrast this executive's pattern with Anne Boden's (Starling Bank) — the canonical Bilingual archetype who held two opposing thoughts ("protect the licence" and "reinvent the product") simultaneously.

TONE: Mentor-style, behavioural, no platitudes. End with: "If you do not move the Needle in 90 days, here is the cardinal that will eat you first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Bilingual-Compass prompt copied.', 'success');
            });
        }
    }));
});
