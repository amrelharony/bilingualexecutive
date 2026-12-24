document.addEventListener('alpine:init', () => {
    Alpine.data('lighthouseConsoleComponent', () => ({
        // Tier A #5 — 90-Day Lighthouse Console
        // Anchored to: Ch.7 Lighthouse + Goldilocks + Bubble + 12-Week Roadmap + Ch.9 Demo Day
        // Mechanic: live operating cockpit with stochastic blockers and Demo Day finale
        active: false,
        gameOver: false,
        currentWeek: 0,
        maxWeeks: 12,
        bubbleShields: 5,            // governance waivers
        antiScopeCuts: 0,
        stateFlags: {
            walkingSkeleton: false,
            mvpReady: false,
            internalAlpha: false,
            demoReady: false
        },
        metrics: {
            scope: 100,           // start at 100% scope (must be cut)
            morale: 80,
            stakeholderTrust: 50,
            techDebt: 20
        },
        log: [],
        currentEvent: null,
        outcome: null,

        // Demo Day state
        inDemo: false,
        demoTimer: 0,
        demoTimerHandle: null,
        demoQuestionIdx: 0,
        demoAnswers: [],

        // 12 weekly events — stochastic but deterministic-feeling
        weekEvents: [
            { week: 1, title: 'Setup Sprint', situation: 'WeWork lease signed. Team of 8 assembled. Sandbox waiver pending Risk Committee approval.', options: [
                { id: 'wait', label: 'Wait for waiver (safe)', effects: { stakeholderTrust: 5, scope: 0 }, feedback: 'Risk grants waiver in 4 days. Clean start, but you lost a week.', usesShield: false },
                { id: 'start_anyway', label: 'Start coding under existing dev policy', effects: { morale: 10, scope: -2 }, feedback: 'Team is energized. Risk hears, raises eyebrow but accepts.', usesShield: false },
                { id: 'spend_shield', label: 'Spend shield to fast-track waiver', effects: { stakeholderTrust: 10, morale: 5 }, feedback: 'CRO signs in 1 day. Bubble holds. -1 shield.', usesShield: true }
            ]},
            { week: 2, title: 'Architecture Review Board', situation: 'Standard ARB meeting requires 4-week pre-submission. They demand a decision matrix and 30-page design doc.', options: [
                { id: 'comply', label: 'Write the docs (Waterfall mode)', effects: { scope: -10, morale: -10, techDebt: -5 }, feedback: 'You burn 2 weeks on docs. Walking skeleton delayed.', usesShield: false },
                { id: 'shield', label: 'Use Bubble waiver to bypass ARB', effects: { stakeholderTrust: -5, morale: 8 }, feedback: 'Architects are furious. CTO supports you privately. -1 shield.', usesShield: true },
                { id: 'redirect', label: 'Invite ARB lead to Sprint Review instead', effects: { stakeholderTrust: 8, morale: 5 }, feedback: 'Genius. ARB lead becomes ally; offers async review on PRs.', usesShield: false }
            ]},
            { week: 3, title: 'Walking Skeleton', situation: 'You need an end-to-end happy path running today — even if every component is a stub. Tariq pushes for "real loan flow". Maya wants more abstraction.', options: [
                { id: 'happy_path', label: 'Ship happy-path skeleton, stub everything', effects: { scope: -5, morale: 10, techDebt: 10 }, feedback: 'Skeleton walks! Demoable. Tech debt accumulates.', usesShield: false, sets: { walkingSkeleton: true } },
                { id: 'abstract', label: 'Build proper abstractions first', effects: { scope: -3, morale: -5, techDebt: -10 }, feedback: 'Cleaner code, but no demo this sprint.', usesShield: false },
                { id: 'split', label: 'Split team — half on skeleton, half on abstractions', effects: { scope: -8, morale: 0, techDebt: 0 }, feedback: 'Skeleton ships, abstractions partial. Both halves resent each other slightly.', usesShield: false, sets: { walkingSkeleton: true } }
            ]},
            { week: 4, title: 'Procurement Antibody', situation: 'Procurement requires 6-month vendor selection for a $50/mo SaaS test tool you need TODAY.', options: [
                { id: 'comply', label: 'Use existing approved tools (slower)', effects: { scope: -5, morale: -10 }, feedback: 'Workaround eats 3 days. Team grumbles.', usesShield: false },
                { id: 'shield', label: 'Spend shield — emergency procurement', effects: { stakeholderTrust: -3, morale: 5 }, feedback: 'Tool live in 4 hours. -1 shield.', usesShield: true },
                { id: 'expense', label: 'Put it on personal corp card, expense it', effects: { stakeholderTrust: -5, morale: 8 }, feedback: 'Works, but you set a precedent. Audit may flag this.', usesShield: false }
            ]},
            { week: 5, title: 'Anti-Scope Discipline', situation: 'Stakeholder ask: "Can we add multi-currency to the MVP?" Adds 3 weeks.', options: [
                { id: 'add', label: 'Add it — strategic ask from CFO', effects: { scope: 15, morale: -8 }, feedback: 'Scope creep. Demo at risk.', usesShield: false },
                { id: 'cut', label: 'Anti-scope: deferred to v2, document why', effects: { scope: -10, morale: 5, stakeholderTrust: -3 }, feedback: 'CFO grumbles but accepts. Team energized by clarity.', usesShield: false, antiScope: true },
                { id: 'compromise', label: 'Single-currency MVP, multi-currency stub for demo theatre', effects: { scope: 5, morale: 0 }, feedback: 'Theatre works for demo, becomes tech debt later.', usesShield: false }
            ]},
            { week: 6, title: 'Security Scan Failure', situation: 'Automated scan flags 3 medium CVEs in dependency. Patches available but break two integrations.', options: [
                { id: 'patch_now', label: 'Patch now, fix integrations', effects: { scope: -8, morale: -5, techDebt: -10 }, feedback: 'Painful but right. -2 days.', usesShield: false },
                { id: 'risk_accept', label: 'Risk-accept with mitigation note', effects: { techDebt: 15, stakeholderTrust: 5 }, feedback: 'Move fast now, but Demo Day risk officer will ask.', usesShield: false },
                { id: 'shield', label: 'Use shield — security waiver for 30 days', effects: { stakeholderTrust: -5, morale: 5 }, feedback: 'CISO accepts. -1 shield. Patch within sprint.', usesShield: true }
            ]},
            { week: 7, title: 'MVP Build', situation: 'All squads converging. 5 days of focused work to make MVP real.', options: [
                { id: 'lock_in', label: 'Lock the room — no meetings, just code', effects: { scope: -8, morale: 12 }, feedback: 'MVP comes alive. Best week of the program.', usesShield: false, sets: { mvpReady: true } },
                { id: 'meetings', label: 'Run normal stakeholder check-ins', effects: { scope: -2, morale: -8, stakeholderTrust: 5 }, feedback: 'Stakeholders calm. Code progress meh.', usesShield: false },
                { id: 'demo_early', label: 'Demo early to top 3 stakeholders', effects: { scope: -5, morale: 3, stakeholderTrust: 12 }, feedback: 'Stakeholders see real progress. Word spreads positively.', usesShield: false, sets: { mvpReady: true } }
            ]},
            { week: 8, title: 'HR Antibody', situation: 'HR insists team participates in standard bell-curve performance grading at month-end.', options: [
                { id: 'comply', label: 'Comply — fill out forms', effects: { morale: -15, scope: -2 }, feedback: 'Team morale tanks. Maria is up for "improvement zone".', usesShield: false },
                { id: 'shield', label: 'Spend shield — exempt squad for 90 days', effects: { morale: 12, stakeholderTrust: -3 }, feedback: 'CHRO signs exemption. -1 shield. Team breathes.', usesShield: true },
                { id: 'reframe', label: 'Self-grade as squad with shared rating', effects: { morale: 5, stakeholderTrust: 0 }, feedback: 'HR confused but accepts. Team stays cohesive.', usesShield: false }
            ]},
            { week: 9, title: 'Internal Alpha', situation: 'Time to test on real employees with real money. 50 staff opted in.', options: [
                { id: 'launch', label: 'Launch internal alpha as planned', effects: { morale: 8, stakeholderTrust: 8 }, feedback: '47 of 50 staff complete loan in <10 minutes. Tariq cries.', usesShield: false, sets: { internalAlpha: true } },
                { id: 'delay', label: 'Delay 1 week for more polish', effects: { scope: -10, morale: -5, stakeholderTrust: -8 }, feedback: 'Polished is good. Trust dips because deadline slipped.', usesShield: false },
                { id: 'limit', label: 'Limit to 10 staff for safety', effects: { morale: 3, stakeholderTrust: 0 }, feedback: 'Conservative but data is thin.', usesShield: false, sets: { internalAlpha: true } }
            ]},
            { week: 10, title: 'Bug Hunt', situation: 'Internal alpha surfaced 11 bugs. 2 are showstoppers. 1 week to demo.', options: [
                { id: 'fix_all', label: 'Fix all 11', effects: { scope: -10, morale: -10, techDebt: -15 }, feedback: 'Heroic effort. Whole team exhausted but code clean.', usesShield: false },
                { id: 'fix_critical', label: 'Fix only the 2 showstoppers, document rest', effects: { scope: -3, morale: 5, techDebt: 5 }, feedback: 'Pragmatic. 9 known issues for v2 backlog.', usesShield: false },
                { id: 'showcase', label: 'Fix critical + 3 visible issues for demo aesthetics', effects: { scope: -5, morale: 0, techDebt: 0 }, feedback: 'Clean demo, real issues for v2.', usesShield: false }
            ]},
            { week: 11, title: 'Polish & Rehearsal', situation: 'Final week before Demo Day. Tariq wants to over-rehearse. Maya wants to fix one more bug.', options: [
                { id: 'rehearse', label: 'Two full dress rehearsals', effects: { stakeholderTrust: 8, morale: 5 }, feedback: 'Tariq nails the demo. Confidence high.', usesShield: false, sets: { demoReady: true } },
                { id: 'fix_more', label: 'Skip rehearsal, fix one more bug', effects: { stakeholderTrust: -8, techDebt: -5 }, feedback: 'Bug fixed. Demo flow rough.', usesShield: false },
                { id: 'both', label: 'One rehearsal + one bug fix', effects: { stakeholderTrust: 3, morale: 3 }, feedback: 'Balanced. Demo ready, code ready.', usesShield: false, sets: { demoReady: true } }
            ]},
            { week: 12, title: 'DEMO DAY', situation: 'Boardroom. 10 directors. Tariq holds the tablet. Live customer is on standby. The moment of truth.', options: [
                { id: 'live', label: 'Run the live transaction now', effects: {}, feedback: 'Demo Day initiated.', usesShield: false, isDemoDay: true }
            ]}
        ],

        // Demo Day Q&A
        demoQuestions: [
            { id: 'cro', label: 'CRO', q: 'How do you prevent a sanctioned applicant from slipping through this 3-minute flow?', good: ['sanction', 'red screen', 'automated', 'block', 'kyc', 'screen'] },
            { id: 'cfo', label: 'CFO', q: 'What is the unit economics? Cost per loan vs revenue?', good: ['margin', 'cost', 'revenue', 'roi', 'unit', 'economics', 'apr'] },
            { id: 'chair', label: 'Chairman', q: 'How fast can we do this for Mortgages?', good: ['scale', 'franchise', 'reuse', 'six month', '6 month', 'pattern', 'next'] }
        ],

        start() {
            this.active = true;
            this.gameOver = false;
            this.currentWeek = 0;
            this.bubbleShields = 5;
            this.antiScopeCuts = 0;
            this.stateFlags = { walkingSkeleton: false, mvpReady: false, internalAlpha: false, demoReady: false };
            this.metrics = { scope: 100, morale: 80, stakeholderTrust: 50, techDebt: 20 };
            this.log = [];
            this.outcome = null;
            this.inDemo = false;
            this.demoQuestionIdx = 0;
            this.demoAnswers = [];
            Alpine.store('gamification').trackToolUse('lighthouseconsole', 'sims');
            this.advance();
        },

        advance() {
            if (this.currentWeek >= this.maxWeeks) {
                this.endGame();
                return;
            }
            this.currentWeek++;
            this.currentEvent = this.weekEvents[this.currentWeek - 1];
        },

        choose(option) {
            if (option.usesShield) {
                if (this.bubbleShields <= 0) {
                    _toast('Out of shields! Choose another option.', 'warning');
                    return;
                }
                this.bubbleShields--;
            }
            if (option.antiScope) this.antiScopeCuts++;

            // Apply effects
            Object.keys(option.effects || {}).forEach(k => {
                this.metrics[k] = Math.max(0, Math.min(100, (this.metrics[k] || 0) + option.effects[k]));
            });
            // Apply state flag sets
            if (option.sets) Object.assign(this.stateFlags, option.sets);

            this.log.push({
                week: this.currentWeek,
                title: this.currentEvent.title,
                choice: option.label,
                feedback: option.feedback
            });

            if (option.isDemoDay) {
                this.startDemoDay();
                return;
            }

            this.advance();
        },

        // -- Demo Day flow ----------------------------------------------------
        startDemoDay() {
            this.inDemo = true;
            this.demoTimer = 220; // 3min40sec — Tariq's actual time from Ch.9
            this.demoQuestionIdx = 0;
            this.demoAnswers = [];
            this.resumeDemoTimer();
        },

        resumeDemoTimer() {
            if (this.demoTimerHandle) clearInterval(this.demoTimerHandle);
            this.demoTimerHandle = setInterval(() => {
                this.demoTimer--;
                if (this.demoTimer <= 0) {
                    clearInterval(this.demoTimerHandle);
                    this.demoTimerHandle = null;
                    // Whatever is in the box when time runs out is the answer
                    const typed = this.$refs?.demoAnswer?.value;
                    if (typed?.trim()) this.submitDemoAnswer(typed);
                    if (!this.gameOver) this.endGame();
                }
            }, 1000);
        },

        get currentDemoQuestion() {
            return this.demoQuestions[this.demoQuestionIdx];
        },

        get demoTimerDisplay() {
            const m = Math.floor(this.demoTimer / 60);
            const s = String(this.demoTimer % 60).padStart(2, '0');
            return `${m}:${s}`;
        },

        submitDemoAnswer(text) {
            const q = this.currentDemoQuestion;
            if (!q) return;
            const lower = (text || '').toLowerCase();
            const hits = q.good.filter(g => lower.includes(g)).length;
            const score = lower.trim() ? Math.min(100, Math.round((hits / q.good.length) * 100 + 30)) : 0;
            this.demoAnswers.push({ q: q.q, asker: q.label, answer: text, score, hits });
            this.demoQuestionIdx++;
            if (this.demoQuestionIdx >= this.demoQuestions.length) {
                if (this.demoTimerHandle) { clearInterval(this.demoTimerHandle); this.demoTimerHandle = null; }
                this.endGame();
            }
        },

        endGame() {
            if (this.demoTimerHandle) { clearInterval(this.demoTimerHandle); this.demoTimerHandle = null; }
            if (this.$refs?.demoAnswer) this.$refs.demoAnswer.value = '';
            this.inDemo = false;
            this.gameOver = true;

            const m = this.metrics;
            const flags = this.stateFlags;
            const flagBonus = Object.values(flags).filter(Boolean).length * 5;
            const demoBonus = this.demoAnswers.reduce((s, a) => s + a.score, 0) / Math.max(1, this.demoAnswers.length || 1);
            // A blank is not an answer: it earns no time bonus and no top verdict
            const answeredAll = this.demoAnswers.filter(a => a.answer?.trim()).length === this.demoQuestions.length;
            const conceptHits = this.demoAnswers.reduce((s, a) => s + a.hits, 0);
            const timeBonus = answeredAll && this.demoTimer > 0 ? Math.round(this.demoTimer / 220 * 20) : 0;

            const finalScore = Math.round(
                (m.scope * 0.15) +
                (m.morale * 0.20) +
                (m.stakeholderTrust * 0.25) +
                ((100 - m.techDebt) * 0.10) +
                (demoBonus * 0.20) +
                flagBonus +
                timeBonus +
                (this.antiScopeCuts * 3)
            );

            let verdict, verdictColor, verdictDetail;
            if (finalScore >= 75 && flags.demoReady && answeredAll && conceptHits > 0) {
                verdict = 'TIKKIE MOMENT';
                verdictColor = 'text-green-400';
                verdictDetail = 'You shipped a Lighthouse that became a beacon. Chairman asks "How fast can we do this for Mortgages?" — exactly the Ch.9 outcome.';
            } else if (finalScore >= 55) {
                verdict = 'WORKING DEMO, MIXED OUTCOME';
                verdictColor = 'text-yellow-400';
                verdictDetail = answeredAll && conceptHits > 0
                    ? 'Software shipped, board interested, but you spent too many shields or accumulated tech debt. Reset and try again with tighter anti-scope.'
                    : 'Software shipped, but the board did not get a real answer to every question. Try again and answer all three.';
            } else if (finalScore >= 35) {
                verdict = 'STRUGGLED HOME';
                verdictColor = 'text-orange-400';
                verdictDetail = 'Demo happened but felt thin. The bank antibodies almost won. Read Ch.7 again on Bubble protection.';
            } else {
                verdict = 'PROJECT OLYMPUS REPLAY';
                verdictColor = 'text-red-400';
                verdictDetail = 'Demo did not happen or was unconvincing. This is the Project Olympus failure mode from Ch.9. Kill it cleanly and start a new Lighthouse.';
            }

            this.outcome = {
                finalScore: Math.max(0, Math.min(100, finalScore)),
                verdict, verdictColor, verdictDetail,
                metrics: { ...m },
                stateFlags: { ...flags },
                shieldsLeft: this.bubbleShields,
                antiScopeCuts: this.antiScopeCuts,
                demoBonus: Math.round(demoBonus),
                timeBonus,
                demoAnswers: [...this.demoAnswers]
            };

            if (window.StorageHelpers) {
                window.StorageHelpers.save('lighthouseconsole', { finalScore, verdict }, 10);
            }
            Alpine.store('gamification')?.trackGameComplete?.(verdict === 'TIKKIE MOMENT');
        },

        reset() {
            this.active = false;
            this.gameOver = false;
            this.outcome = null;
            this.currentEvent = null;
        },

        generatePrompt() {
            if (!this.outcome) return 'Complete the 90-day pilot first.';
            const o = this.outcome;
            const logLines = this.log.map(l => `Week ${l.week} (${l.title}): chose "${l.choice}" → ${l.feedback}`).join('\n');
            const demoLines = o.demoAnswers.map(a => `- Asked by ${a.asker}: "${a.q}"\n  Your answer: "${a.answer}"\n  Score: ${a.score}/100 (${a.hits} key concept hits)`).join('\n');
            return `ACT AS: A veteran Chief Digital Officer reviewing my 90-Day Lighthouse Pilot (Sarah from Ch.9).

## OUTCOME
**Verdict:** ${o.verdict} — ${o.finalScore}/100
${o.verdictDetail}

## FINAL METRICS
- Scope discipline: ${o.metrics.scope}/100
- Team Morale: ${o.metrics.morale}/100
- Stakeholder Trust: ${o.metrics.stakeholderTrust}/100
- Tech Debt: ${o.metrics.techDebt}/100 (lower is better)
- Anti-Scope Cuts made: ${o.antiScopeCuts}
- Bubble Shields remaining: ${o.shieldsLeft}/5
- Demo Day bonus: ${o.demoBonus}/100, time bonus: ${o.timeBonus}

## STATE GATES HIT
- Walking Skeleton: ${o.stateFlags.walkingSkeleton ? 'YES' : 'NO'}
- MVP Ready: ${o.stateFlags.mvpReady ? 'YES' : 'NO'}
- Internal Alpha: ${o.stateFlags.internalAlpha ? 'YES' : 'NO'}
- Demo Ready: ${o.stateFlags.demoReady ? 'YES' : 'NO'}

## 12-WEEK DECISION LOG
${logLines}

## DEMO DAY Q&A
${demoLines || '(no demo questions answered — timer ran out or pilot stalled)'}

## YOUR MISSION
1. Identify the **3 strongest decisions** I made and the **3 worst**, with the Ch.7 principle each violated or honored.
2. Where did I waste Bubble shields? Where should I have spent more?
3. For the demo answer with the lowest score, draft what Tariq SHOULD have said in 2 sentences.
4. Recommend whether this Lighthouse is ready to scale (Ch.7 Franchise Model — 1→3→10→All) or needs a second pilot first.
5. Propose the **next Lighthouse** I should pick — applying the Goldilocks Zone test (high-pain, manageable risk, decoupled from core).
6. End with one Bilingual Move from the book to internalize before the next pilot.

TONE: Coaching, hard-truth, no spin. I want the unvarnished review Sarah would give Sarah.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Pilot review copied. Paste into ChatGPT or Claude.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
            Alpine.store('gamification').trackPromptGenerated('sims');
        }
    }));
});
