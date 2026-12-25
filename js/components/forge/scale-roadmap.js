document.addEventListener('alpine:init', () => {
    Alpine.data('scaleRoadmapComponent', () => ({
        // Phase 3.3 — Lighthouse → Colony → Tribe → Enterprise (Ch.7)
        // Phased Gantt-style scaling plan.
        loading: false,
        calculationTimer: null,
        result: null,

        inputs: {
            org: 'Bank of Tomorrow',
            currentStage: 'Lighthouse',
            squadCount: 1,
            domain: 'Customer onboarding',
            horizon: 24,         // months
            riskAppetite: 'Balanced'   // Conservative / Balanced / Aggressive
        },

        stageDefs: [
            {
                stage: 'Lighthouse',
                seq: 1,
                durationMonths: { Conservative: 9, Balanced: 6, Aggressive: 4 },
                squadStart: 1, squadEnd: 1,
                purpose: 'Prove a single bubble pilot can deliver outcomes faster than the legacy operating model.',
                gateLabel: 'Lighthouse Gate',
                gateCriteria: [
                    'Outcome metric moved by ≥30%',
                    'Leadership signs the colony charter',
                    'Squad publishes a "what we wish we knew" doc'
                ],
                risks: ['Antibodies absorb the pilot before outcomes materialise', 'Sponsor turnover', 'Pilot brand contaminated by corp brand'],
                deliverables: ['Validated outcome metric', 'Customer NPS lift', 'Compounding cost reduction case', 'Replication playbook v1']
            },
            {
                stage: 'Colony',
                seq: 2,
                durationMonths: { Conservative: 9, Balanced: 7, Aggressive: 5 },
                squadStart: 2, squadEnd: 4,
                purpose: 'Replicate the operating model into 2-4 sibling squads in adjacent value streams.',
                gateLabel: 'Colony Gate',
                gateCriteria: [
                    'All colony squads hit the playbook leading metric',
                    'Cross-squad shared platform reaches MVP',
                    'Coaches drawn from Lighthouse squad embedded in each colony'
                ],
                risks: ['Lighthouse-to-Colony cargo-cult — copying rituals without context', 'Platform capacity becomes the new bottleneck', 'Funding model still project-based'],
                deliverables: ['4 squads on same operating model', 'Shared platform v1 (data, design, infra)', 'Persistent funding model proposal']
            },
            {
                stage: 'Tribe',
                seq: 3,
                durationMonths: { Conservative: 12, Balanced: 9, Aggressive: 7 },
                squadStart: 5, squadEnd: 12,
                purpose: 'Form a tribe of 5-12 squads with shared platform, design system, and persistent funding.',
                gateLabel: 'Tribe Gate',
                gateCriteria: [
                    'Funding moved to value-stream model (not project)',
                    'Platform team reduces squad onboarding time to <2 weeks',
                    'Tribe-wide outcome KPI tree published'
                ],
                risks: ['Coordination tax kills speed', 'Platform team becomes a service desk', 'Loss of empirical culture as headcount scales'],
                deliverables: ['Persistent value-stream funding live', 'Tribe-wide platform v2', 'Talent rotation programme', 'Quarterly business review running on outcome KPIs']
            },
            {
                stage: 'Enterprise',
                seq: 4,
                durationMonths: { Conservative: 18, Balanced: 12, Aggressive: 9 },
                squadStart: 13, squadEnd: 60,
                purpose: 'Generalise the operating model bank-wide. Operating model is the strategy — squads are the delivery.',
                gateLabel: 'Enterprise Gate',
                gateCriteria: [
                    '60%+ of bank tech delivery on persistent squads',
                    'Outcome KPIs are the only metric the board reviews',
                    'Annual planning replaced by quarterly intent'
                ],
                risks: ['Reversion to project budgeting under cost pressure', 'Mid-management forms anti-bodies', 'Board demands predictability and crushes empiricism'],
                deliverables: ['Bank-wide operating model migration', 'Compensation model rewards outcomes', 'Board pack rebuilt around outcome KPIs', 'M&A diligence updated to evaluate operating model maturity']
            }
        ],

        addSquads(n) { this.inputs.squadCount = Math.max(1, this.inputs.squadCount + n); },

        calculate() {
            try { Alpine.store('gamification')?.trackToolUse('scaleroadmap', 'forge'); Alpine.store('gamification')?.trackCalculation('Scale Roadmap'); } catch (_) {}
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runAnalysis(), 400);
        },

        runAnalysis() {
            const i = this.inputs;
            const appetite = i.riskAppetite in this.stageDefs[0].durationMonths ? i.riskAppetite : 'Balanced';
            const horizon = Math.max(6, Math.min(48, parseInt(i.horizon) || 24));

            // Determine which stage we start from
            const startSeq = this.stageDefs.find(s => s.stage === i.currentStage)?.seq || 1;

            // Build timeline
            let cursor = 0;
            const stages = [];
            for (const def of this.stageDefs) {
                if (def.seq < startSeq) continue;
                const dur = def.durationMonths[appetite];
                const start = cursor;
                const end = cursor + dur;
                if (start >= horizon) break;
                const visEnd = Math.min(end, horizon);
                const truncated = end > horizon;
                stages.push({
                    ...def,
                    durationMonths: dur,
                    start, end, visEnd, truncated,
                    squadRange: `${def.squadStart}–${def.squadEnd}`
                });
                cursor = end;
            }

            // Headcount projection per stage end
            const headcountAt = stages.map(s => ({ stage: s.stage, month: s.visEnd, squads: s.squadEnd, headcount: s.squadEnd * 8 }));

            // Total horizon used
            const horizonUsed = Math.min(horizon, cursor);
            const reachedEnterprise = stages.some(s => s.stage === 'Enterprise' && !s.truncated);

            // Verdict
            let verdict, color, desc;
            if (reachedEnterprise) {
                verdict = 'PLAN COVERS FULL JOURNEY';
                color = 'text-green-400';
                desc = `${horizonUsed} months scales to enterprise-wide adoption. Maintain by re-baselining every 6 months.`;
            } else if (stages.some(s => s.stage === 'Tribe')) {
                verdict = 'TRIBE-LEVEL HORIZON';
                color = 'text-yellow-400';
                desc = `${horizon} months reaches Tribe. Enterprise rollout will need a separate plan after Tribe gate is passed.`;
            } else if (stages.some(s => s.stage === 'Colony')) {
                verdict = 'COLONY HORIZON';
                color = 'text-amber-400';
                desc = `${horizon} months allows ${startSeq === 1 ? 'pilot + colony' : 'colony'} only. Increase horizon${appetite === 'Aggressive' ? '' : ' or raise risk appetite'} to reach Tribe.`;
            } else if (startSeq === 4) {
                verdict = 'ENTERPRISE ROLLOUT CUT SHORT';
                color = 'text-yellow-400';
                desc = `The Enterprise rollout takes ${stages[0].durationMonths} months at this risk appetite. ${horizon} months covers only part of it.`;
            } else {
                verdict = 'PILOT-ONLY HORIZON';
                color = 'text-red-400';
                desc = `${horizon} months covers Lighthouse only. This is a pilot plan, not a scale plan.`;
            }

            this.result = {
                stages, headcountAt, horizonUsed, horizon,
                verdict, color, desc,
                appetite,
                gateMonths: stages.map(s => ({ gate: s.gateLabel, month: s.visEnd, criteria: s.gateCriteria }))
            };

            try { window.StorageHelpers?.save('scaleroadmap', { verdict, horizonUsed, finalStage: stages[stages.length - 1]?.stage, timestamp: Date.now() }, 10); } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const i = this.inputs;
            const stageLines = r.stages.map(s =>
                `### ${s.stage} (M${s.start}–M${s.visEnd}${s.truncated ? '+' : ''}, ${s.durationMonths}mo)
Purpose: ${s.purpose}
Squads: ${s.squadRange}
Deliverables: ${s.deliverables.map(d => '• ' + d).join('  ')}
Gate (${s.gateLabel}): ${s.gateCriteria.map(c => '• ' + c).join('  ')}
Risks: ${s.risks.map(rk => '• ' + rk).join('  ')}`
            ).join('\n\n');

            return `ACT AS: A senior transformation lead designing a multi-year operating-model scale-out plan.

## DATA (SCALE ROADMAP)
Org: ${i.org}
Domain: ${i.domain}
Starting stage: ${i.currentStage}
Horizon: ${i.horizon} months
Risk appetite: ${r.appetite}
Verdict: ${r.verdict} — ${r.desc}

## STAGE PLAN
${stageLines}

## YOUR MISSION
1. Identify the single biggest cross-stage risk (the one that compounds if not addressed at Lighthouse).
2. For the FIRST gate, write a single-page board paper template the sponsor will use to defend continuation.
3. Sequence 3 platform investments needed BEFORE the Tribe gate (without these, Tribe collapses on coordination tax).
4. Define the cultural metric the board sees QUARTERLY to confirm the operating-model change is real (not just structural).
5. Pre-empt the 2 most likely C-suite objections at the Tribe → Enterprise transition (cost, predictability) and rebut each in 80 words.

TONE: Senior, multi-year, realist. End with: "The operating model IS the strategy."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Scale-out prompt copied.', 'success');
            });
        }
    }));
});
