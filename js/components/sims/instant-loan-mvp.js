document.addEventListener('alpine:init', () => {
    Alpine.data('instantLoanMvpComponent', () => ({
        // Phase 1.1 — Instant Loan MVP Simulator (Ch.9 Meridian case study)
        // 12-turn (1 turn = 1 week of a 90-day Lighthouse) build of an instant
        // SME loan product. Each week the player picks ONE action. Hidden state
        // accumulates and one of 4 endings fires at week 12.
        active: false,
        gameOver: false,
        week: 0,
        maxWeeks: 12,
        outcome: null,
        history: [],
        currentEvent: null,

        // Hidden state — visible to player but not all dimensions are obvious.
        state: {
            buildProgress: 5,        // 0..100  — how complete the MVP is
            policyTightness: 50,     // 0..100  — 0 = loose, 100 = tight
            customerSat: 30,         // 0..100  — NPS-like
            regulatorScrutiny: 30,   // 0..100  — higher = bad
            modelDefaultRate: 6.5,   // %       — lower = better
            politicalCapital: 50,    // 0..100  — exec sponsor support
            engineerHeadcount: 4,    // raw count
            uatPassRate: 60,         // 0..100
            approvalsToDate: 0,      // running count of loans approved
            defaultsToDate: 0        // running count of defaults
        },

        actions: [
            {
                id: 'ship', label: 'Ship a feature',
                desc: 'Push code to staging. Increases build progress and customer satisfaction. Costs UAT pass-rate if you skip tests.',
                icon: 'fa-rocket', color: 'text-green-400',
                fx: s => ({ buildProgress: 8, customerSat: 4, uatPassRate: -6, regulatorScrutiny: 2 })
            },
            {
                id: 'tighten', label: 'Tighten policy',
                desc: 'Raise credit-score floor / DTI cap. Lower default rate but fewer customers approved.',
                icon: 'fa-shield', color: 'text-cyan-400',
                fx: s => ({ policyTightness: 10, modelDefaultRate: -0.8, customerSat: -3, regulatorScrutiny: -3 })
            },
            {
                id: 'loosen', label: 'Loosen policy',
                desc: 'Lower thresholds to grow approvals. Higher default rate; more customer love.',
                icon: 'fa-door-open', color: 'text-amber-400',
                fx: s => ({ policyTightness: -10, modelDefaultRate: 1.0, customerSat: 5, regulatorScrutiny: 4 })
            },
            {
                id: 'uat', label: 'Run UAT cycle',
                desc: 'Block one week of feature work for testing. Big improvement in pass-rate and regulator confidence.',
                icon: 'fa-clipboard-check', color: 'text-blue-400',
                fx: s => ({ uatPassRate: 15, regulatorScrutiny: -6, buildProgress: -1, customerSat: -1 })
            },
            {
                id: 'sme', label: 'Borrow an SME',
                desc: 'Pull a Risk / Compliance / Data SME into the squad for a week. Quality up, political capital down.',
                icon: 'fa-user-plus', color: 'text-violet-400',
                fx: s => ({ engineerHeadcount: 1, uatPassRate: 6, modelDefaultRate: -0.4, politicalCapital: -4 })
            },
            {
                id: 'regulator', label: 'Brief the regulator',
                desc: 'Spend a half-day with your supervisor walking through controls. Costs political capital but lowers scrutiny.',
                icon: 'fa-balance-scale', color: 'text-fuchsia-400',
                fx: s => ({ regulatorScrutiny: -12, politicalCapital: -8, buildProgress: -1 })
            }
        ],

        // Random events — fire at certain weeks
        randomEvents: [
            { week: 3,  test: () => Math.random() < 0.6, label: 'A real default appears in the test cohort.', fx: { modelDefaultRate: 0.5, regulatorScrutiny: 4 } },
            { week: 5,  test: () => Math.random() < 0.5, label: 'Press leak: "Meridian launching instant lending."', fx: { customerSat: 6, regulatorScrutiny: 6, politicalCapital: -3 } },
            { week: 7,  test: () => Math.random() < 0.7, label: 'CEO wants a demo NEXT week.', fx: { politicalCapital: 5, buildProgress: -3, customerSat: -2 } },
            { week: 9,  test: () => Math.random() < 0.6, label: 'Regulator publishes new fairness guidance.', fx: { regulatorScrutiny: 8, modelDefaultRate: -0.2 } },
            { week: 11, test: () => Math.random() < 0.8, label: 'Final UAT week — production team escalates a privacy bug.', fx: { uatPassRate: -10, buildProgress: -2, regulatorScrutiny: 3 } }
        ],

        start() {
            this.active = true;
            this.gameOver = false;
            this.week = 1;
            this.outcome = null;
            this.history = [];
            this.currentEvent = null;
            this.state = {
                buildProgress: 5, policyTightness: 50, customerSat: 30,
                regulatorScrutiny: 30, modelDefaultRate: 6.5, politicalCapital: 50,
                engineerHeadcount: 4, uatPassRate: 60, approvalsToDate: 0, defaultsToDate: 0
            };
            try { Alpine.store('gamification')?.trackToolUse('instantloanmvp', 'sims'); } catch (_) {}
        },

        chooseAction(actionId) {
            if (this.gameOver) return;
            const action = this.actions.find(a => a.id === actionId);
            if (!action) return;

            const fx = action.fx(this.state);
            // Apply the action's effect deltas
            for (const k of Object.keys(fx)) {
                this.state[k] = (this.state[k] || 0) + fx[k];
                this._clamp(k);
            }

            // Roll random event for THIS week
            const ev = this.randomEvents.find(e => e.week === this.week && e.test());
            if (ev) {
                for (const k of Object.keys(ev.fx)) {
                    this.state[k] = (this.state[k] || 0) + ev.fx[k];
                    this._clamp(k);
                }
                this.currentEvent = ev;
            } else {
                this.currentEvent = null;
            }

            // Approvals & defaults accumulate from week 4 onward (live in pilot)
            if (this.week >= 4 && this.state.buildProgress >= 40) {
                const weeklyVolume = Math.round((100 - this.state.policyTightness) * 1.5 + 30); // 30..180 / week
                const weeklyDefaults = Math.round(weeklyVolume * (this.state.modelDefaultRate / 100));
                this.state.approvalsToDate += weeklyVolume;
                this.state.defaultsToDate += weeklyDefaults;
            }

            this.history.push({
                week: this.week, action: action.label, actionId,
                event: ev?.label || null,
                state: { ...this.state }
            });

            this.week++;

            // Hard stop: regulator pulls the plug at scrutiny 100
            if (this.state.regulatorScrutiny >= 100) {
                this._end('REGULATOR_HALTED');
                return;
            }
            // Hard stop: capital depleted
            if (this.state.politicalCapital <= 0) {
                this._end('CAPITAL_DEPLETED');
                return;
            }

            if (this.week > this.maxWeeks) this._end();
        },

        _clamp(k) {
            const v = this.state[k];
            if (k === 'modelDefaultRate') {
                this.state[k] = Math.max(0, Math.min(20, v));
            } else if (k === 'engineerHeadcount' || k === 'approvalsToDate' || k === 'defaultsToDate') {
                this.state[k] = Math.max(0, v);
            } else {
                this.state[k] = Math.max(0, Math.min(100, v));
            }
        },

        _end(forcedReason) {
            this.gameOver = true;
            const s = this.state;
            const buildScore     = s.buildProgress;
            const npsScore       = s.customerSat;
            const safetyScore    = 100 - s.regulatorScrutiny;
            const qualityScore   = s.uatPassRate;
            const defaultScore   = Math.max(0, 100 - (s.modelDefaultRate * 8));
            const overall = Math.round((buildScore + npsScore + safetyScore + qualityScore + defaultScore) / 5);

            let endingKey, ending;
            if (forcedReason === 'REGULATOR_HALTED') {
                endingKey = 'halted';
                ending = {
                    label: 'REGULATOR HALTED',
                    color: 'text-red-400',
                    desc: 'The supervisor has issued a Section 166 review. The MVP is on hold pending external assurance. The board is briefing counsel.',
                    archetype: 'Regulator-Halted'
                };
            } else if (forcedReason === 'CAPITAL_DEPLETED') {
                endingKey = 'stalled';
                ending = {
                    label: 'POLITICAL CAPITAL DEPLETED',
                    color: 'text-amber-400',
                    desc: 'You ran out of executive support. The Lighthouse is mothballed; you are reassigned. The next CDO inherits the wreckage.',
                    archetype: 'Stalled'
                };
            } else if (s.buildProgress < 60) {
                endingKey = 'stalled';
                ending = {
                    label: 'STALLED — DID NOT SHIP',
                    color: 'text-amber-400',
                    desc: 'The MVP never reached production. The board is asking why a 90-day Lighthouse needed 6 months. Patience is gone.',
                    archetype: 'Stalled'
                };
            } else if (s.modelDefaultRate >= 8 && s.defaultsToDate >= 50) {
                endingKey = 'bankruptcy';
                ending = {
                    label: 'PORTFOLIO LOSSES — RISK INCIDENT',
                    color: 'text-red-400',
                    desc: 'Defaults piled up. The losses are above the risk-appetite. The CRO has revoked the policy and the press has the story.',
                    archetype: 'Bankruptcy'
                };
            } else if (overall >= 70 && s.modelDefaultRate <= 5 && s.regulatorScrutiny < 60 && s.customerSat >= 60) {
                endingKey = 'tikkie';
                ending = {
                    label: 'TIKKIE-CLASS WIN',
                    color: 'text-green-400',
                    desc: 'You shipped on time, defaults are inside the box, NPS is north of expectation, and the regulator is calmly impressed. Scaling discussion starts Monday.',
                    archetype: 'Tikkie-class'
                };
            } else {
                endingKey = 'mixed';
                ending = {
                    label: 'MIXED OUTCOME — IN-MARKET BUT WOUNDED',
                    color: 'text-yellow-400',
                    desc: 'You shipped — but with technical debt, an irritated supervisor, or unhappy customers. Survives but does not scale.',
                    archetype: 'Mixed'
                };
            }

            this.outcome = {
                endingKey, ending, overall,
                scorecard: {
                    buildProgress: s.buildProgress,
                    customerSat:   s.customerSat,
                    regulatorScrutiny: s.regulatorScrutiny,
                    modelDefaultRate:  s.modelDefaultRate,
                    politicalCapital:  s.politicalCapital,
                    uatPassRate:       s.uatPassRate,
                    approvalsToDate:   s.approvalsToDate,
                    defaultsToDate:    s.defaultsToDate
                }
            };

            try {
                Alpine.store('gamification')?.trackGameComplete(endingKey === 'tikkie');
                window.StorageHelpers?.save('instantloanmvp', {
                    archetype: ending.archetype, overall, timestamp: Date.now()
                }, 10);
            } catch (_) {}
        },

        replay() { this.start(); },

        generatePrompt() {
            if (!this.outcome) return '';
            const o = this.outcome;
            const sc = o.scorecard;
            const log = this.history.map(h =>
                `Week ${h.week}: ${h.action}` + (h.event ? ` — RANDOM EVENT: ${h.event}` : '')
            ).join('\n');

            return `ACT AS: A bilingual CDO running a post-mortem on a 90-day Lighthouse pilot.

## DATA (INSTANT-LOAN MVP — 90-DAY LIGHTHOUSE)
Final ending: ${o.ending.label} (${o.ending.archetype})
Overall score: ${o.overall}/100

### Final scorecard
- Build progress:        ${sc.buildProgress}%
- Customer satisfaction: ${sc.customerSat}/100
- Regulator scrutiny:    ${sc.regulatorScrutiny}/100 (lower is better)
- Default rate:          ${sc.modelDefaultRate.toFixed(1)}%
- Political capital:     ${sc.politicalCapital}/100
- UAT pass rate:         ${sc.uatPassRate}%
- Loans approved:        ${sc.approvalsToDate}
- Defaults realised:     ${sc.defaultsToDate}

### Week-by-week log
${log}

## YOUR MISSION
1. **Three-Sentence Diagnosis.** What killed (or saved) this Lighthouse?
2. **The Inflection Week.** Identify the single week where the trajectory was decided. What signal was visible at that point that the player missed or used?
3. **Counterfactual.** Pick ONE different action at that inflection week and walk through how the next 5 weeks likely play out.
4. **Scaling Decision.** If this had been a Tikkie-class win, what is the 30-60-90 plan to scale from 1 squad to 3? Name the org barriers.
5. **Regulator Letter.** Draft the 4-line preliminary note to the supervisor explaining ${o.ending.archetype === 'Regulator-Halted' ? 'the suspension' : 'the launch'}.
6. **What I Tell the CEO.** Write the 3-sentence Monday-morning briefing for the CEO.

TONE: Measured, operator-grade. No theatre. End with: "What we will do differently in the next Lighthouse."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('sims'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Post-mortem prompt copied.', 'success');
            });
        }
    }));
});
