document.addEventListener('alpine:init', () => {
    Alpine.data('redScreenComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        metrics: { recoveryTime: 0, teamTrust: 100, morale: 100, futureResilience: 50 },
        history: [],
        outcome: null,
        currentScenario: null,
        timeElapsed: 0,
        timerInterval: null,
        choiceFlags: {},
        staffQuit: false,

        get cultureScore() {
            const m = this.metrics;
            return Math.round(m.teamTrust * 0.4 + m.morale * 0.3 + m.futureResilience * 0.3);
        },

        scenarios: [
            {
                id: 1, title: 'ALERT: System Down',
                situation: 'It is 2:47 AM. Your phone explodes with alerts. The core payment processing system is returning 500 errors. Revenue loss is $8,000 per minute.',
                question: 'Who do you notify first?',
                options: [
                    { id: 'ceo', label: 'CEO', description: 'Wake the CEO immediately. Leadership needs to know NOW.',
                      effects: { recoveryTime: 15, teamTrust: -10, morale: -5, futureResilience: -5 },
                      feedback: 'The CEO panics, starts texting board members, and calls an all-hands at 3 AM. Engineers are now in a meeting explaining the problem instead of solving it.',
                      sets: { escalation: 'political' }
                    },
                    { id: 'cto', label: 'CTO + On-Call Engineer', description: 'Alert the CTO and on-call. Keep it technical. Hands on keyboards.',
                      effects: { recoveryTime: -20, teamTrust: 10, morale: 5, futureResilience: 10 },
                      feedback: 'The CTO joins the war room, shields the team from executive noise. Recovery begins within 8 minutes.',
                      sets: { escalation: 'technical' }
                    },
                    { id: 'team', label: 'Entire Engineering Team', description: 'Blast the all-engineering Slack. All hands on deck.',
                      effects: { recoveryTime: 5, teamTrust: -15, morale: -10, futureResilience: 0 },
                      feedback: 'Twenty engineers wake up confused. Three people start making changes simultaneously, causing a secondary incident.',
                      sets: { escalation: 'chaos' }
                    }
                ]
            },
            {
                id: 2, title: 'The Status Update',
                getContext(flags) {
                    if (flags.escalation === 'political') return 'The CEO is demanding updates every 5 minutes. The team is defensive and guarded after being woken for a meeting instead of work.';
                    if (flags.escalation === 'chaos') return 'The Slack channel is a mess. Three conflicting theories about root cause. The team is confused and nobody is coordinating.';
                    return 'Fifteen minutes in. The CTO is asking for a status update to send to stakeholders.';
                },
                situation: 'Customers are tweeting. The support team is overwhelmed. You need to communicate what happened.',
                question: 'What communication style do you use?',
                options: [
                    { id: 'blame', label: 'Name the Cause', description: '"The deployment by the payments team introduced a breaking change."',
                      effects: { recoveryTime: 0, teamTrust: -20, morale: -15, futureResilience: -15 },
                      feedback: 'The payments team goes defensive. They stop helping and start writing CYA emails. The person who deployed is considering quitting.',
                      sets: { communication: 'blame' }
                    },
                    { id: 'blameless', label: 'Blameless Facts', description: '"A configuration change interacted unexpectedly with the transaction pipeline. RCA will follow."',
                      effects: { recoveryTime: -10, teamTrust: 15, morale: 10, futureResilience: 20 },
                      feedback: 'Everyone focuses on fixing. The payments team shares critical context that accelerates the fix.',
                      sets: { communication: 'blameless' }
                    },
                    { id: 'hide', label: 'Minimize It', description: '"Intermittent latency issues. No significant impact expected."',
                      effects: { recoveryTime: 10, teamTrust: -5, morale: 0, futureResilience: -20 },
                      feedback: 'Stakeholders relax temporarily, but customers post error screenshots. When truth comes out, credibility is destroyed.',
                      sets: { communication: 'hide' }
                    }
                ]
            },
            {
                id: 3, title: 'The Escalation Decision',
                getContext(flags) {
                    if (flags.communication === 'blame') return 'The team is defensive. The engineer you blamed is refusing to share access credentials. Trust has cratered.';
                    return 'Thirty minutes in. The on-call engineer identified root cause but lacks production DB permissions. The DBA is unreachable.';
                },
                situation: 'The fix is identified but access is blocked. Every minute costs $8,000.',
                question: 'How do you escalate?',
                options: [
                    { id: 'skip', label: 'Skip Levels', description: 'Go directly to VP of Infrastructure. Get emergency access.',
                      effects: { recoveryTime: -25, teamTrust: -5, morale: 0, futureResilience: 5 },
                      feedback: 'VP grants emergency access in 3 minutes. Fix applied. Access control team is unhappy about bypassed procedures.' },
                    { id: 'chain', label: 'Follow the Chain', description: 'Try the DBA. Try backup DBA. Follow documented escalation path.',
                      effects: { recoveryTime: 20, teamTrust: 5, morale: -5, futureResilience: -10 },
                      feedback: 'Forty-five minutes following the chain. Backup DBA was on vacation. Revenue loss hits $360K before access is granted.' },
                    { id: 'crowd', label: 'Crowd-Source', description: 'Post in Slack asking if anyone has production DB access.',
                      effects: { recoveryTime: -5, teamTrust: -15, morale: -5, futureResilience: -25 },
                      feedback: 'A junior engineer volunteers and runs the fix. It works, but ad-hoc production access is how the NEXT outage starts.' }
                ]
            },
            {
                id: 4, title: 'The Fix',
                situation: 'Root cause: a database migration ran against production instead of staging. 40,000 transaction records have corrupted foreign key references.',
                question: 'What fix approach do you take?',
                options: [
                    { id: 'hack', label: 'Quick Hotfix', description: 'Patch corrupted references in-place. Transactions flow in 10 minutes.',
                      effects: { recoveryTime: -30, teamTrust: 0, morale: 5, futureResilience: -15 },
                      feedback: 'Transactions resume fast. But the hotfix had an edge case that silently duplicated 200 transactions. You will discover this in 3 days. +48hrs tech debt added.',
                      techDebt: 48
                    },
                    { id: 'proper', label: 'Proper Fix', description: 'Comprehensive repair with validation. Run against staging first. 90 minutes.',
                      effects: { recoveryTime: 15, teamTrust: 10, morale: 5, futureResilience: 20 },
                      feedback: 'Staging test catches two edge cases. Production fix is clean. Zero integrity issues. Extra time costs $720K but saves millions in reconciliation.',
                      techDebt: 0
                    },
                    { id: 'rollback', label: 'Full Rollback', description: 'Restore from backup (2 hours ago). Lose 2 hours of transactions.',
                      effects: { recoveryTime: -10, teamTrust: 5, morale: -5, futureResilience: 10 },
                      feedback: '3,400 customers need manual reconciliation. Support queue explodes for a week. But data integrity is guaranteed.',
                      techDebt: 0
                    }
                ]
            },
            {
                id: 5, title: 'The Aftermath',
                getContext(flags) {
                    if (flags.communication === 'blame') return 'The team is shell-shocked. Two engineers have already asked about transfer options. The person blamed has hired a lawyer.';
                    if (flags.communication === 'blameless') return 'Despite the exhaustion, there is a sense of shared accomplishment. The blameless approach built solidarity.';
                    return 'The team is exhausted. The person whose deployment triggered the incident looks like they have not slept in a week.';
                },
                situation: 'System is back online. CEO wants a post-incident report by end of day.',
                question: 'How do you handle the post-incident process?',
                options: [
                    { id: 'names', label: 'Name Names', description: 'Identify who deployed what, recommend disciplinary review.',
                      effects: { recoveryTime: 0, teamTrust: -25, morale: -20, futureResilience: -30 },
                      feedback: 'The engineer is put on a PIP. Word spreads. Deployments slow because nobody wants to be next. Three seniors update their LinkedIn.' },
                    { id: 'blameless', label: 'Blameless Post-Mortem', description: 'Structured retrospective. Focus on system failures, not individuals.',
                      effects: { recoveryTime: 0, teamTrust: 20, morale: 15, futureResilience: 30 },
                      feedback: 'The retro reveals 6 systemic improvements. Environment isolation implemented. Deployment guardrails added. Incident rate drops 40% next quarter.' },
                    { id: 'ignore', label: 'Move On Quietly', description: '"Let us not dwell on this. We have features to ship."',
                      effects: { recoveryTime: 0, teamTrust: -10, morale: -5, futureResilience: -25 },
                      feedback: 'Same configuration issue causes another incident 6 weeks later. The team calls it "Groundhog Day." Nothing was learned.' }
                ]
            }
        ],

        start() {
            Alpine.store('gamification').trackToolUse('redscreen', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.metrics = { recoveryTime: 60, teamTrust: 50, morale: 50, futureResilience: 50 };
            this.history = [];
            this.outcome = null;
            this.timeElapsed = 0;
            this.choiceFlags = {};
            this.staffQuit = false;
            this.loadRound();
            this.startTimer();
        },

        startTimer() {
            if (this.timerInterval) clearInterval(this.timerInterval);
            this.timerInterval = setInterval(() => { this.timeElapsed++; }, 1000);
        },

        stopTimer() {
            if (this.timerInterval) { clearInterval(this.timerInterval); this.timerInterval = null; }
        },

        loadRound() {
            if (this.round >= this.scenarios.length) { this.endGame(); return; }
            this.currentScenario = this.scenarios[this.round];
        },

        getContextNarrative() {
            const scenario = this.currentScenario;
            if (scenario.getContext) return scenario.getContext(this.choiceFlags);
            return '';
        },

        makeChoice(optionId) {
            const scenario = this.currentScenario;
            const option = scenario.options.find(o => o.id === optionId);

            this.metrics.recoveryTime = Math.max(0, Math.min(120, this.metrics.recoveryTime + option.effects.recoveryTime));
            this.metrics.teamTrust = Math.max(0, Math.min(100, this.metrics.teamTrust + option.effects.teamTrust));
            this.metrics.morale = Math.max(0, Math.min(100, this.metrics.morale + option.effects.morale));
            this.metrics.futureResilience = Math.max(0, Math.min(100, this.metrics.futureResilience + option.effects.futureResilience));

            // Tech debt is counted in hours of later work, not outage minutes: it costs resilience
            if (option.techDebt) {
                this.metrics.futureResilience = Math.max(0, this.metrics.futureResilience - 10);
                this.choiceFlags.techDebt = option.techDebt;
            }

            // Store flags for cascading context
            if (option.sets) Object.assign(this.choiceFlags, option.sets);

            // If morale drops below 10, key staff quit permanently
            if (this.metrics.morale < 10 && !this.staffQuit) {
                this.staffQuit = true;
                this.metrics.futureResilience = Math.max(0, this.metrics.futureResilience - 20);
            }

            this.history.push({
                round: this.round + 1, scenario: scenario.title,
                choice: option.label, feedback: option.feedback,
                effects: { ...option.effects }, cultureScore: this.cultureScore,
                staffQuit: this.staffQuit
            });

            this.round++;
            this.loadRound();
        },

        endGame() {
            this.stopTimer();
            const cs = this.cultureScore;
            const m = this.metrics;
            let won = false;

            if (cs >= 60 && m.recoveryTime <= 40) {
                this.outcome = {
                    archetype: 'Learning Organization', culture: 'Learning Organization',
                    summary: 'You built a culture that turns incidents into improvement.',
                    detail: `Culture Score: ${cs} (Trust: ${m.teamTrust}, Morale: ${m.morale}, Resilience: ${m.futureResilience}). Recovery: ${m.recoveryTime} min. ${this.staffQuit ? 'WARNING: Key staff quit due to low morale, but you recovered.' : 'No staff lost.'} Your organization treats outages as learning opportunities.`,
                    color: 'green'
                };
                won = true;
            } else if (cs >= 40) {
                this.outcome = {
                    archetype: 'Reactive but Functional', culture: 'Reactive',
                    summary: 'You put out fires effectively but did not fix the sprinkler system.',
                    detail: `Culture Score: ${cs}. Recovery: ${m.recoveryTime} min. ${this.staffQuit ? 'Key staff quit. Resilience permanently damaged.' : ''} Root causes are unaddressed. You will fight this fire again.`,
                    color: 'yellow'
                };
            } else {
                this.outcome = {
                    archetype: 'Fear-Driven Organization', culture: 'Fear-Driven',
                    summary: 'The system is up, but the culture is in ruins.',
                    detail: `Culture Score: ${cs}. Recovery: ${m.recoveryTime} min. ${this.staffQuit ? 'Key staff have already left.' : 'Staff are updating their resumes.'} Engineers are afraid to deploy, escalate, or report. The next incident will be worse because people will hide problems.`,
                    color: 'red'
                };
            }

            this.gameOver = true;
            if (window.StorageHelpers) {
                const previous = window.StorageHelpers.loadLatest('red_screen_stats');
                const stats = { gamesPlayed: 0, wins: 0, cultures: {}, bestCulture: 0 };
                if (previous && typeof previous === 'object' && !Array.isArray(previous)) Object.assign(stats, previous);
                stats.gamesPlayed++;
                if (won) stats.wins++;
                stats.cultures[this.outcome.culture] = (stats.cultures[this.outcome.culture] || 0) + 1;
                stats.bestCulture = Math.max(stats.bestCulture, cs);
                window.StorageHelpers.save('red_screen_stats', stats);
            }
            Alpine.store('gamification').trackGameComplete(won);
        },

        restart() { this.stopTimer(); this.active = false; this.gameOver = false; },

        generatePrompt() {
            const historyText = this.history.map(h =>
                `Decision ${h.round} (${h.scenario}): Chose "${h.choice}" | Culture Score: ${h.cultureScore}${h.staffQuit ? ' | STAFF QUIT' : ''}\nResult: ${h.feedback}`
            ).join('\n\n');
            return `ACT AS: An Incident Response and Engineering Culture Coach.

## RED SCREEN SIMULATION RESULTS
- **Culture:** ${this.outcome?.archetype} (Score: ${this.cultureScore}/100)
- **Metrics:** Trust: ${this.metrics.teamTrust}, Morale: ${this.metrics.morale}, Resilience: ${this.metrics.futureResilience}
- **Recovery Time:** ${this.metrics.recoveryTime} min | **Staff Quit:** ${this.staffQuit ? 'YES' : 'No'}
- **Tech Debt from Hack Fix:** ${this.choiceFlags.techDebt || 0} hours
- **Decision Cascade:** Escalation=${this.choiceFlags.escalation || 'n/a'}, Communication=${this.choiceFlags.communication || 'n/a'}

## CASCADING DECISIONS
${historyText}

## YOUR MISSION
1. **Cascade Analysis:** How did my choice in Decision 1 affect the context of Decisions 2-5?
2. **Culture Score Breakdown:** My culture score formula is Trust*0.4 + Morale*0.3 + Resilience*0.3. Which metric did I neglect most?
3. **Tech Debt Impact:** ${this.choiceFlags.techDebt ? 'I chose the hack fix. What are the real-world costs of 48hrs tech debt?' : 'I avoided the hack fix. Was this always the right call?'}
4. **Staff Retention:** ${this.staffQuit ? 'Key staff quit. How do I recover institutional knowledge?' : 'I kept the team. What specifically preserved morale?'}
5. **Playbook Design:** Design a one-page incident response runbook based on my mistakes.

TONE: Constructive, psychological, tactical.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text);
            }
        }
    }));
});
