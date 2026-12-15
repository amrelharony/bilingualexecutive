document.addEventListener('alpine:init', () => {
    Alpine.data('twoInBoxComponent', () => ({
        // Tier C #13 — Two-in-a-Box Pairing Lab
        // Anchored to: Ch.6 DBS Two-in-a-Box; Ch.9 Tariq+Maya pairing
        loading: false,
        calculationTimer: null, result: null, history: [], chartInstance: null,

        productLine: 'Consumer Lending',
        bizCandidate:  { name: 'Tariq', tenure: 10, p_l_ownership: 8, customerEmpathy: 9, techLiteracy: 5, riskAppetite: 6 },
        techCandidate: { name: 'Maya',  tenure: 8,  p_l_ownership: 3, customerEmpathy: 5, techLiteracy: 9, riskAppetite: 5 },

        init() { this.history = window.StorageHelpers ? window.StorageHelpers.load('twoinbox') : []; },

        calculate() {
            Alpine.store('gamification').trackToolUse('twoinbox', 'forge');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => {
                const b = this.bizCandidate, t = this.techCandidate;
                const complementary = {
                    bizSpike: b.customerEmpathy + b.p_l_ownership - b.techLiteracy,
                    techSpike: t.techLiteracy - t.p_l_ownership,
                    overlap: Math.abs(b.riskAppetite - t.riskAppetite)
                };
                // Specialization and the ability to own the other role's KPI
                // can move in opposite directions. Keep both on their scales.
                const pairStrength = Math.max(0,Math.min(100,Math.round(((complementary.bizSpike + complementary.techSpike) * 4) - (complementary.overlap * 3) + 50)));
                const swapKpiStrength = Math.max(0,Math.min(100, Math.round((b.techLiteracy + t.p_l_ownership) * 5)));

                let verdict, verdictColor;
                if (pairStrength >= 70) { verdict = 'STRONG PAIR'; verdictColor = 'text-green-400'; }
                else if (pairStrength >= 50) { verdict = 'WORKABLE'; verdictColor = 'text-yellow-400'; }
                else { verdict = 'AT RISK — Train or replace'; verdictColor = 'text-orange-400'; }

                const inversionContract = {
                    businessLeadKPI: 'System uptime / DORA metrics (deploy frequency, MTTR, change-fail rate)',
                    techLeadKPI: 'Revenue uplift, NPS, conversion rate on the product line',
                    cadence: 'Daily 15-min standup at 9am; weekly Two-in-a-Box review with shared dashboard',
                    decisionRule: 'On product backlog: Tech lead has veto on architecture/risk; Biz lead has veto on scope/timing. All other decisions = consensus.',
                    escalation: 'Disagreements escalate to next-level pair, NOT to functional managers'
                };

                this.result = { complementary, pairStrength, swapKpiStrength, verdict, verdictColor, inversionContract };

                this.$nextTick(() => {
                    if (window.ChartHelpers) {
                        const labels = ['Tenure', 'P&L Ownership', 'Customer Empathy', 'Tech Literacy', 'Risk Appetite'];
                        const bizValues = [b.tenure, b.p_l_ownership, b.customerEmpathy, b.techLiteracy, b.riskAppetite];
                        const techValues = [t.tenure, t.p_l_ownership, t.customerEmpathy, t.techLiteracy, t.riskAppetite];
                        this.chartInstance = window.ChartHelpers.renderRadarChart(
                            'twoInBoxRadar', labels, bizValues, techValues, this.chartInstance,
                            { max: 10, label: b.name + ' (Biz)', benchmarkLabel: t.name + ' (Tech)' }
                        );
                    }
                });
                if (window.StorageHelpers) { window.StorageHelpers.save('twoinbox', { pairStrength, verdict }, 10); this.history = window.StorageHelpers.load('twoinbox'); }
            }, 600);
        },

        generatePrompt() {
            if (!this.result) return 'Run pairing first.';
            const r = this.result;
            return `ACT AS: A bank Chief People Officer reviewing a Ch.6 Two-in-a-Box leadership pair.

## PAIR PROPOSAL — ${this.productLine}
- **${this.bizCandidate.name}** (Business Lead) | KPI inversion target: ${r.inversionContract.businessLeadKPI}
- **${this.techCandidate.name}** (Tech Lead) | KPI inversion target: ${r.inversionContract.techLeadKPI}
- **Pair Strength:** ${r.pairStrength}/100 — ${r.verdict}
- **KPI-Swap Readiness:** ${r.swapKpiStrength}/100

## INVERSION CONTRACT (DBS pattern)
- Cadence: ${r.inversionContract.cadence}
- Decision rule: ${r.inversionContract.decisionRule}
- Escalation: ${r.inversionContract.escalation}

## YOUR MISSION
1. Reference the **DBS Two-in-a-Box** result (Ch.6): tech lead measured on revenue, biz lead on uptime. Score whether this pair will hit DBS's outcome of cost-to-income ratio 43%.
2. Identify the **single biggest pair risk** (skill overlap, risk-appetite mismatch, tenure imbalance) and propose mitigation.
3. Draft the **first 30-day plan** for this pair: which 3 decisions do they make together to bond?
4. Recommend the **shared bonus formula** that prevents the Wells Fargo silo failure: business volume gets weighted by safety metric.
5. Identify what kind of **Product College** training (Ch.6 Capital One pattern) each candidate needs to close their weakest dimension.
6. End with the Bilingual Move: "Own the brain; rent the hands." Apply to which decisions stay in-house.

TONE: Practical, calibrated for HR Business Partner + Hiring Committee.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Pair brief copied.', 'success'));
            Alpine.store('gamification').trackPromptGenerated('forge');
        },

        // ─── UPGRADE: Pair Trust Half-Life Decay Model (Round 7 #1) ──────────
        // Trust between Two-in-a-Box leads grows with consistent collaboration
        // and DECAYS exponentially without it. Models 24-week trajectory using
        // exponential decay: T(t+1) = T(t) × decay_factor + interaction_boost.
        // Half-life = time for trust to halve in absence of interactions.
        // Detects "trust below floor" moment when pair starts dysfunctional.
        showHalfLife: false,
        decay: {
            initialTrust: 65,        // 0-100, baseline
            cadencePerWeek: 5,       // meetings per week (daily=5, weekly=1)
            adherencePct: 70,        // % of scheduled meetings actually held
            meetingBoost: 4,         // trust gain per held meeting
            naturalDecayPerWeek: 8,  // % decay per week of inactivity
            conflictEvents: [
                { week: 6, severity: 15, label: 'Public disagreement in board meeting' },
                { week: 14, severity: 25, label: 'KPI swap blocked by HR' }
            ],
            collaborationFloor: 40,  // below this → pair is dysfunctional
            horizonWeeks: 24
        },
        decayResult: null,

        addConflictEvent() {
            if (this.decay.conflictEvents.length >= 6) return _toast('Max 6 events.', 'warning');
            this.decay.conflictEvents.push({ week: 12, severity: 10, label: 'New event' });
        },
        removeConflictEvent(idx) {
            this.decay.conflictEvents.splice(idx, 1);
        },

        runHalfLife() {
            const d = this.decay;
            const horizon = parseInt(d.horizonWeeks) || 24;
            const initial = parseFloat(d.initialTrust) || 50;
            const meetingBoost = parseFloat(d.meetingBoost) || 4;
            const decayPct = parseFloat(d.naturalDecayPerWeek) || 8;
            const adherence = (parseFloat(d.adherencePct) || 70) / 100;
            const cadence = parseFloat(d.cadencePerWeek) || 5;
            const floor = parseFloat(d.collaborationFloor) || 40;

            // Exponential decay factor per week without ANY interaction
            // T(t+1) = T(t) × (1 - decayPct/100)
            const decayFactor = 1 - (decayPct / 100);
            // Half-life formula: ln(0.5) / ln(decayFactor)
            const halfLifeWeeks = Math.log(0.5) / Math.log(decayFactor);

            let trust = initial;
            const trajectory = [];
            let firstFloorBreach = null;
            let recoveryWeek = null;
            const eventLog = [];

            for (let w = 0; w <= horizon; w++) {
                // 1. Apply natural decay over the week
                trust = trust * decayFactor;

                // 2. Apply meeting boosts (cadence × adherence) — diminishing returns above 80
                const heldMeetings = cadence * adherence;
                const boost = heldMeetings * meetingBoost * (1 - trust / 200); // taper
                trust = Math.min(100, trust + boost);

                // 3. Apply conflict events
                const event = d.conflictEvents.find(e => e.week === w);
                if (event) {
                    trust = Math.max(0, trust - parseFloat(event.severity));
                    eventLog.push({ week: w, label: event.label, drop: event.severity, trustAfter: Math.round(trust) });
                }

                trajectory.push({ week: w, trust: Math.round(trust * 10) / 10 });
                if (firstFloorBreach === null && trust < floor && w > 0) {
                    firstFloorBreach = w;
                }
                if (firstFloorBreach !== null && recoveryWeek === null && trust >= floor && w > firstFloorBreach) {
                    recoveryWeek = w;
                }
            }

            const finalTrust = trajectory[trajectory.length - 1].trust;
            const minTrust = Math.min(...trajectory.map(t => t.trust));
            const minTrustWeek = trajectory.find(t => t.trust === minTrust).week;

            // Steady-state (without conflicts): equilibrium where decay = boost
            // T_eq × decayPct = heldMeetings × meetingBoost (at low trust)
            // Approximation: equilibrium ≈ (cadence × adherence × meetingBoost) / (decayPct/100)
            const steadyState = Math.min(100, Math.round((cadence * adherence * meetingBoost) / (decayPct / 100)));

            // Verdict
            let verdict, verdictColor;
            if (firstFloorBreach !== null && recoveryWeek === null) {
                verdict = `PAIR DYSFUNCTION — trust fell below floor at week ${firstFloorBreach}, never recovered.`;
                verdictColor = 'text-red-400';
            } else if (firstFloorBreach !== null) {
                verdict = `RECOVERED — week ${firstFloorBreach} crisis, healed by week ${recoveryWeek}.`;
                verdictColor = 'text-yellow-400';
            } else if (finalTrust >= 80) {
                verdict = 'DBS-CLASS PAIR — sustained high trust through full horizon.';
                verdictColor = 'text-green-400';
            } else if (finalTrust >= 60) {
                verdict = 'STABLE — trust held above floor, room to grow cadence.';
                verdictColor = 'text-green-400';
            } else {
                verdict = 'BORDERLINE — trust eroded slowly. Increase cadence or fix adherence.';
                verdictColor = 'text-orange-400';
            }

            // Recommendations
            const recs = [];
            if (adherence < 0.7) recs.push(`Adherence ${(adherence*100).toFixed(0)}% — meetings happen too rarely. Target >85%. Half-life math: every missed week halves trust in ${halfLifeWeeks.toFixed(1)} weeks.`);
            if (steadyState < floor) recs.push(`Steady-state trust ${steadyState} is below floor ${floor}. Increase cadence to ${Math.ceil(cadence * floor / Math.max(1, steadyState))} meetings/week.`);
            if (eventLog.length > 0 && minTrust < floor) recs.push(`Conflicts caused trust drops. After each event, hold a structured "after-action" within 48h to prevent permanent damage (Ch.3 Cultural Debt).`);
            if (recs.length === 0) recs.push('Pair is on healthy trajectory. Maintain cadence; document the inversion contract publicly to lock in.');

            this.decayResult = {
                trajectory, eventLog,
                finalTrust, minTrust, minTrustWeek, firstFloorBreach, recoveryWeek,
                halfLifeWeeks: Math.round(halfLifeWeeks * 10) / 10,
                steadyState,
                verdict, verdictColor,
                recs, horizon
            };
            _toast(`Trust trajectory simulated — final ${finalTrust}/100. Half-life ${halfLifeWeeks.toFixed(1)} weeks.`, 'success');
        },

        copyHalfLife() {
            if (!this.decayResult) return;
            const r = this.decayResult;
            const lines = [];
            lines.push('# Pair Trust Half-Life Analysis');
            lines.push(`Verdict: ${r.verdict}`);
            lines.push(`Half-life of trust without interaction: **${r.halfLifeWeeks} weeks**`);
            lines.push(`Steady-state trust at current cadence: ${r.steadyState}/100`);
            lines.push('');
            lines.push('## Trajectory Highlights');
            lines.push(`- Initial: ${this.decay.initialTrust}/100 → Final: ${r.finalTrust}/100`);
            lines.push(`- Lowest point: ${r.minTrust}/100 at week ${r.minTrustWeek}`);
            if (r.firstFloorBreach !== null) lines.push(`- First fell below collaboration floor (${this.decay.collaborationFloor}) at week ${r.firstFloorBreach}`);
            if (r.recoveryWeek !== null) lines.push(`- Recovered at week ${r.recoveryWeek}`);
            lines.push('');
            if (r.eventLog.length > 0) {
                lines.push('## Conflict Events');
                r.eventLog.forEach(e => lines.push(`- Week ${e.week}: ${e.label} (-${e.drop} trust → ${e.trustAfter})`));
                lines.push('');
            }
            lines.push('## Recommendations');
            r.recs.forEach(rec => lines.push(`- ${rec}`));
            lines.push('');
            lines.push('**Math note:** trust decays exponentially. Without interaction, T(t) = T₀ × (1/2)^(t/half_life). Recovery requires sustained cadence above the equilibrium rate.');
            const text = lines.join('\n');
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Pair trust analysis copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
        }
    }));
});
