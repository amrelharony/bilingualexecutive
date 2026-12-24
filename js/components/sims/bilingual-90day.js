document.addEventListener('alpine:init', () => {
    Alpine.data('bilingual90DayComponent', () => ({
        // Tier C #12 — Bilingual Executive 90-Day Console
        // Anchored to: Ch.8 Bilingual Executive's First 90 Days (Audit → Alignment → Execution)
        active: false, gameOver: false, phase: 0, // 0=intro, 1=audit, 2=alignment, 3=execution
        outcome: null,

        rituals: {
            // Phase 1 - Days 1-30 - Audit
            gembaWalkCount: 0,
            reverseMentorFound: false,
            greenLightAuditDone: false,
            clayLayerMapped: false,
            // Phase 2 - Days 31-60 - Alignment
            lighthouseSelected: false,
            bubbleNegotiated: false,
            zombieKilled: false,
            twoInBoxAppointed: false,
            // Phase 3 - Days 61-90 - Execution
            demoDayHeld: false,
            flowMetricsRolled: false,
            clayUltimatum: false
        },

        metrics: { credibility: 50, executionVelocity: 30, politicalCapital: 60, signalQuality: 40 },
        log: [],

        phaseDefs: [
            null,
            { num: 1, title: 'Days 1–30: AUDIT (Listen & Diagnose)', desc: 'Map the territory before you draw lines.',
              actions: [
                { key: 'gembaWalkCount', label: 'Gemba Walk #1 (sit with Customer Service)', effects: { credibility: 5, signalQuality: 8 }, increment: true },
                { key: 'gembaWalkCount', label: 'Gemba Walk #2 (sit with Developer)', effects: { credibility: 5, signalQuality: 8 }, increment: true },
                { key: 'gembaWalkCount', label: 'Gemba Walk #3 (visit Excel Factory)', effects: { credibility: 5, signalQuality: 12 }, increment: true },
                { key: 'reverseMentorFound', label: 'Find Reverse Mentor (junior data scientist)', effects: { signalQuality: 12, politicalCapital: -3 } },
                { key: 'greenLightAuditDone', label: 'Green Light Audit — pull 3 status reports, call the Tech Lead', effects: { credibility: 10, signalQuality: 15 } },
                { key: 'clayLayerMapped', label: 'Map the Clay Layer (Gatekeepers vs Enablers)', effects: { politicalCapital: 8, signalQuality: 10 } }
              ]},
            { num: 2, title: 'Days 31–60: ALIGNMENT (Select & Protect)', desc: 'Pick your fights. Build the Bubble.',
              actions: [
                { key: 'lighthouseSelected', label: 'Select the Lighthouse (one high-pain customer-facing problem)', effects: { credibility: 8, executionVelocity: 12 } },
                { key: 'bubbleNegotiated', label: 'Establish the Sandbox — negotiate Volume Cap + Compliance Waiver', effects: { politicalCapital: -8, executionVelocity: 18 } },
                { key: 'zombieKilled', label: 'Kill One Zombie — cancel a "Green on paper" project', effects: { credibility: 15, politicalCapital: -10, executionVelocity: 10 } },
                { key: 'twoInBoxAppointed', label: 'Appoint Two-in-a-Box (Business + Tech, shared bonus)', effects: { credibility: 8, executionVelocity: 8 } }
              ]},
            { num: 3, title: 'Days 61–90: EXECUTION (Show & Scale)', desc: 'Working software in the boardroom.',
              actions: [
                { key: 'demoDayHeld', label: 'Demo Day — live software, real transaction, board attended', effects: { credibility: 25, executionVelocity: 15, politicalCapital: 10 } },
                { key: 'flowMetricsRolled', label: 'Publish Flow Metrics — replace Traffic Light with Time-to-Value', effects: { signalQuality: 20, politicalCapital: -3 } },
                { key: 'clayUltimatum', label: 'Confront Clay Layer — Golden Bridge or exit package', effects: { politicalCapital: -15, executionVelocity: 12, credibility: 8 } }
              ]}
        ],

        init() {},

        start() {
            this.active = true; this.gameOver = false; this.phase = 1;
            this.rituals = { gembaWalkCount: 0, reverseMentorFound: false, greenLightAuditDone: false, clayLayerMapped: false, lighthouseSelected: false, bubbleNegotiated: false, zombieKilled: false, twoInBoxAppointed: false, demoDayHeld: false, flowMetricsRolled: false, clayUltimatum: false };
            this.metrics = { credibility: 50, executionVelocity: 30, politicalCapital: 60, signalQuality: 40 };
            this.log = []; this.outcome = null;
            Alpine.store('gamification').trackToolUse('bilingual90day', 'sims');
        },

        get currentPhaseDef() { return this.phaseDefs[this.phase]; },

        canTakeAction(action) {
            if (action.increment) return this.rituals[action.key] < 3;
            return !this.rituals[action.key];
        },

        takeAction(action) {
            if (!this.canTakeAction(action)) return;
            if (action.increment) this.rituals[action.key]++;
            else this.rituals[action.key] = true;
            Object.keys(action.effects || {}).forEach(k => {
                this.metrics[k] = Math.max(0, Math.min(100, this.metrics[k] + action.effects[k]));
            });
            this.log.push({ phase: this.phase, action: action.label, effects: action.effects });
        },

        advancePhase() {
            if (this.phase >= 3) { this.endGame(); return; }
            this.phase++;
        },

        endGame() {
            this.gameOver = true;
            const m = this.metrics;
            const r = this.rituals;
            const ritualsHit = [r.reverseMentorFound, r.greenLightAuditDone, r.clayLayerMapped, r.lighthouseSelected, r.bubbleNegotiated, r.zombieKilled, r.twoInBoxAppointed, r.demoDayHeld, r.flowMetricsRolled, r.clayUltimatum].filter(Boolean).length + r.gembaWalkCount;
            const totalScore = Math.round((m.credibility * 0.30) + (m.executionVelocity * 0.30) + (m.politicalCapital * 0.20) + (m.signalQuality * 0.20));

            let verdict, verdictColor, verdictDetail;
            if (totalScore >= 75 && r.demoDayHeld) {
                verdict = 'BILINGUAL EXECUTIVE — BOARD-READY';
                verdictColor = 'text-green-400';
                verdictDetail = 'You did the rituals. Demo Day landed. Like Sarah at Meridian, the conversation shifted from "Can we?" to "How fast can we do this for Mortgages?"';
            } else if (totalScore >= 55) {
                verdict = 'CREDIBLE — STILL BUILDING';
                verdictColor = 'text-yellow-400';
                verdictDetail = 'Solid first 90 days, but you skipped a ritual. Read Ch.8 again on which step you under-invested in.';
            } else if (r.gembaWalkCount || r.reverseMentorFound || r.greenLightAuditDone || r.clayLayerMapped ||
                r.demoDayHeld || r.zombieKilled || r.bubbleNegotiated) {
                verdict = 'STUCK IN AUDIT MODE';
                verdictColor = 'text-orange-400';
                verdictDetail = 'You over-listened and under-shipped. The "State of the Nation" memo is not enough — the org needs working software by Day 90.';
            } else {
                verdict = 'PROJECT OLYMPUS REPLAY';
                verdictColor = 'text-red-400';
                verdictDetail = 'No demo, no zombie kill, no bubble. You spent 90 days writing slides. The Clay Layer won.';
            }

            this.outcome = { metrics: { ...m }, rituals: { ...r }, totalScore, ritualsHit, verdict, verdictColor, verdictDetail };
            if (window.StorageHelpers) window.StorageHelpers.save('bilingual90day', { totalScore, verdict }, 10);
            Alpine.store('gamification')?.trackGameComplete?.(verdictColor === 'text-green-400');
        },

        reset() { this.active = false; this.gameOver = false; this.outcome = null; this.phase = 0; },

        generatePrompt() {
            if (!this.outcome) return 'Complete the 90 days first.';
            const o = this.outcome;
            const r = o.rituals;
            const ritualLines = [
                `- Gemba walks: ${r.gembaWalkCount}/3`,
                `- Reverse mentor: ${r.reverseMentorFound ? '✓' : '✗'}`,
                `- Green Light Audit: ${r.greenLightAuditDone ? '✓' : '✗'}`,
                `- Clay Layer mapped: ${r.clayLayerMapped ? '✓' : '✗'}`,
                `- Lighthouse selected: ${r.lighthouseSelected ? '✓' : '✗'}`,
                `- Bubble negotiated: ${r.bubbleNegotiated ? '✓' : '✗'}`,
                `- Zombie killed: ${r.zombieKilled ? '✓' : '✗'}`,
                `- Two-in-a-Box: ${r.twoInBoxAppointed ? '✓' : '✗'}`,
                `- Demo Day: ${r.demoDayHeld ? '✓' : '✗'}`,
                `- Flow Metrics: ${r.flowMetricsRolled ? '✓' : '✗'}`,
                `- Clay Ultimatum: ${r.clayUltimatum ? '✓' : '✗'}`
            ].join('\n');

            return `ACT AS: A retiring CDO debriefing my first 90 days as Bilingual Executive (Ch.8).

## VERDICT: ${o.verdict} — Score ${o.totalScore}/100
${o.verdictDetail}

## METRICS
- Credibility: ${o.metrics.credibility}/100
- Execution Velocity: ${o.metrics.executionVelocity}/100
- Political Capital: ${o.metrics.politicalCapital}/100
- Signal Quality: ${o.metrics.signalQuality}/100

## RITUALS HIT (${o.ritualsHit}/13)
${ritualLines}

## YOUR MISSION
1. Identify the **single most damaging skip** from my checklist. Anchor to a Ch.8 case study (Anne Boden, Ralph Hamers, Satya Nadella, BNY Mellon Reverse Mentoring).
2. Draft my **State of the Nation memo** (max 2 pages) reflecting what I actually learned vs what I should have learned.
3. Recommend a **Day 91-180 plan** to recover from the gaps — what 3 rituals do I do first?
4. If I scored low on Political Capital, propose a "Golden Bridge" play to convert one Clay Layer holdout into an ally.
5. If I scored high on Signal Quality but low on Execution Velocity, identify the **Execution Theater trap** and how to escape it.
6. End with the Bilingual Move from Ch.8: "Tech Literacy is the new Financial Literacy" — pick one technical concept I should personally master next quarter.

TONE: Honest, hard-edged, calibrated for board-level reflection.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('90-Day Review copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
            Alpine.store('gamification').trackPromptGenerated('sims');
        }
    }));
});
