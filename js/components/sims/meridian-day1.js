document.addEventListener('alpine:init', () => {
    Alpine.data('meridianDay1Component', () => ({
        active: false,
        gameOver: false,
        round: 0,
        maxRounds: 8,
        metrics: { political: 50, tech: 50, morale: 50 },
        history: [],
        outcome: null,
        currentDecision: null,
        delayedEffects: [],

        getDecisions() {
            const h = this.history;
            const m = this.metrics;
            const chose = (id, label) => h.find(x => x.decisionId === id && x.choice === label);

            return [
                {
                    id: 'first_meeting', title: 'Day 1: First Meeting',
                    narrative: 'It\'s 8:47 AM on your first Monday as CDO of Meridian Trust, a $40B regional bank. Three options for your first internal meeting. Your choice signals your priorities to the entire organization.',
                    choices: [
                        {
                            label: 'Meet with CEO Richard Hayes',
                            description: 'Start at the top. Understand the board mandate, Richard\'s vision, and where the political landmines are.',
                            effects: { political: 20, tech: -5, morale: 0 },
                            feedback: 'Richard is delighted. He shares real concerns: the board is pressuring him on digital revenue, the CTO has been "blocking progress." You have insider intelligence, but the tech team hears you went straight to the CEO and wonders whose side you are on.',
                            delayed: { round: 4, metric: 'political', amount: -10, reason: 'Clay Layer sees you as "CEO\'s person" -- Greg is harder to win over' }
                        },
                        {
                            label: 'Meet with CTO Patricia Wong',
                            description: 'Align with the technology leader. Understand the technical landscape and what is actually possible.',
                            effects: { political: -5, tech: 20, morale: 5 },
                            feedback: 'Patricia is guarded but impressed. She reveals the real state of the tech stack: 15-year-old core banking, no API layer, and a "digital platform" that is really just a website. She becomes a cautious ally.',
                            delayed: null
                        },
                        {
                            label: 'Visit frontline branch staff',
                            description: 'Skip the executives. Go directly to where customer interactions happen.',
                            effects: { political: -10, tech: 5, morale: 20 },
                            feedback: 'Branch staff are shocked a C-suite executive showed up on day one. Janet shows you the three systems she toggles between. Word spreads: "The new CDO actually talked to us." But both CEO and CTO feel snubbed.',
                            delayed: null
                        }
                    ]
                },
                {
                    id: 'quick_win', title: 'Week 2: Choose Your Quick Win',
                    narrative: 'You need an early victory. Three potential quick wins, each sending a different signal.' +
                        (m.political > 60 ? ' Your strong political capital gives you room to take risks.' : m.political < 30 ? ' Your weak political position means you need a crowd-pleaser.' : ''),
                    choices: [
                        {
                            label: 'Fix the Excel reporting nightmare',
                            description: 'Replace 47 manual Excel reports consuming 200 person-hours monthly. Visible and measurable.',
                            effects: { political: 5, tech: 10, morale: 15 },
                            feedback: 'Operations is ecstatic. Saving 200 hours/month is undeniable. But the board expected something customer-facing. "We hired a CDO and the first thing they did was fix spreadsheets?"'
                        },
                        {
                            label: 'Build a mobile account opening flow',
                            description: 'A sleek mobile onboarding. High visibility, customer-facing, demonstrates digital capability.',
                            effects: { political: 15, tech: 5, morale: -5 },
                            feedback: 'The board is impressed by the demo. But building it in 6 weeks required cutting corners: simplest account types only, duct-tape backend, 70-hour weeks. The team is already tired.'
                        },
                        {
                            label: 'Audit the data landscape',
                            description: 'Comprehensive data quality assessment. Not flashy, but creates the foundation for everything.',
                            effects: { political: -10, tech: 15, morale: 0 },
                            feedback: 'The audit reveals 23% of customer records have quality issues, 4 conflicting sources of truth, and uncaught regulatory reporting errors. Valuable, but the board sees a CDO with nothing to show but problems.',
                            delayed: { round: 6, metric: 'tech', amount: 15, reason: 'Audit findings become the secret weapon for your pilot scope' }
                        }
                    ]
                },
                {
                    id: 'team_build', title: 'Month 2: Building Your Team',
                    narrative: 'Budget for 5 key hires. The talent decision will define your transformation capability for the next two years.',
                    choices: [
                        {
                            label: 'Hire all external talent',
                            description: 'Fintech veterans, big tech engineers, digital strategists. Fresh perspectives, modern skills.',
                            effects: { political: -15, tech: 20, morale: -10 },
                            feedback: 'Your new team is brilliant but tone-deaf. They dismiss existing systems as "legacy garbage" and accidentally insult a 30-year veteran. Internal staff feel passed over.',
                            delayed: { round: 6, metric: 'morale', amount: -10, reason: 'External team continues to alienate internal staff -- two key contributors resign' }
                        },
                        {
                            label: 'Promote from within',
                            description: 'Elevate the best internal candidates. They know the bank, culture, customers, and politics.',
                            effects: { political: 15, tech: -10, morale: 20 },
                            feedback: 'Genuine goodwill. They know every system and workaround. But they carry old assumptions. When you suggest microservices, they default to thinking about the mainframe.'
                        },
                        {
                            label: 'Balanced mix (3 internal, 2 external)',
                            description: 'Pair institutional knowledge with external expertise. Each hire is paired with a mentor.',
                            effects: { political: 5, tech: 10, morale: 10 },
                            feedback: 'The paired model creates healthy tension. External hires learn "why" while pushing "why must it stay." Slower but more sustainable than pure external.'
                        }
                    ]
                },
                {
                    id: 'clay_layer', title: 'Month 3: The Clay Layer',
                    narrative: 'Greg, VP of Program Management, controls project prioritization and the PMO. Nothing moves without his approval. He has outlasted 3 CDOs.' +
                        (chose('first_meeting', 'Meet with CEO Richard Hayes') ? ' COMPLICATION: Greg sees you as "the CEO\'s puppet." His passive resistance has escalated to active sabotage.' : ''),
                    choices: [
                        {
                            label: 'Confront directly',
                            description: 'Lay out the new operating model. Make it clear digital projects have executive priority.',
                            effects: { political: -15, tech: 10, morale: -5 },
                            feedback: 'Greg listens politely, nods, says "of course." Nothing changes. Requests still sit in queue. His passive resistance is art honed over 15 years. Now he is also actively working against you.'
                        },
                        {
                            label: 'Bypass with a separate track',
                            description: 'Create a parallel fast-track with its own governance, budget, and decisions.',
                            effects: { political: -20, tech: 15, morale: 5 },
                            feedback: 'Your team moves faster immediately. But Greg frames it as "shadow IT" to the board. Other departments resent the special treatment. Greg starts cc-ing the Chief Risk Officer on everything you do.'
                        },
                        {
                            label: 'Co-opt through education',
                            description: 'Send Greg and his team to visit a successfully transformed bank. Invest in their development.',
                            effects: { political: 10, tech: 0, morale: 10 },
                            feedback: 'Three of Greg\'s five directs come back energized. Greg proposes a "hybrid governance" model. Slower than you want but has buy-in. The Clay Layer softens but does not disappear.'
                        }
                    ]
                },
                {
                    id: 'budget', title: 'Month 4: The Budget Battle',
                    narrative: 'Helen "the Hawk," CFO, is known for ruthless cost discipline. IT budget is $80M mostly keeping lights on. You need $25M over three years.',
                    choices: [
                        {
                            label: 'Ask big: $25M transformation fund',
                            description: 'Full business case. Show ambition, demonstrate comprehensive ROI.',
                            effects: { political: -10, tech: 15, morale: 5 },
                            feedback: 'Helen dismantles your case in 20 minutes. The board approves $8M -- a third of what you asked. You look like you lack financial discipline. But $8M is still more than any previous digital initiative.'
                        },
                        {
                            label: 'Start small: $5M pilot fund',
                            description: 'Modest request with clear milestones. Prove value first, scale later.',
                            effects: { political: 10, tech: -5, morale: 0 },
                            feedback: 'Helen approves immediately. The board respects your discipline. But $5M barely covers two initiatives. Timeline stretches from 3 to 5 years. Your team is frustrated you did not fight for more.'
                        },
                        {
                            label: 'Borrow from existing IT budget',
                            description: 'Reallocate $15M from maintenance by decommissioning legacy systems.',
                            effects: { political: -5, tech: 10, morale: -10 },
                            feedback: 'Helen likes self-funding. Patricia the CTO does not. The IT ops team sees you as a threat. Budget approved but you have created enemies waiting for you to fail.'
                        }
                    ]
                },
                {
                    id: 'pilot_scope', title: 'Month 5: Pilot Scope',
                    narrative: 'Your first major digital initiative. Scope defines credibility.' +
                        (chose('quick_win', 'Audit the data landscape') ? ' BONUS: Your data audit gives you a clear picture of where the real opportunities are. Tech credibility bonus applies.' : ''),
                    choices: [
                        {
                            label: 'Ambitious: Full digital lending platform',
                            description: 'End-to-end digital lending. Application to approval in under 5 minutes.',
                            effects: { political: 10, tech: -10, morale: -5 },
                            feedback: 'The vision excites everyone. Reality is brutal. Lending touches 7 legacy systems, needs regulatory approval and credit model validation. Six months later: beautiful front-end, Rube Goldberg backend. Works for 60% of cases.'
                        },
                        {
                            label: 'Focused: Digital account opening only',
                            description: 'One product, one channel, one segment. Three-minute mobile savings account.',
                            effects: { political: 5, tech: 15, morale: 10 },
                            feedback: 'Delivered in 4 months. 4.8-star rating. 12,000 new accounts in Q1. Not revolutionary, but real. The board wants more. "That\'s nice," says the CEO, "but when do we get to lending?"'
                        },
                        {
                            label: 'Conservative: Internal process digitization',
                            description: 'Digitize loan officer workflow. Not customer-facing but 60% time reduction.',
                            effects: { political: -10, tech: 10, morale: 15 },
                            feedback: 'Loan officers love it. Processing drops from 3 days to 4 hours. But the board hired a CDO for customer-facing transformation. "We could have had IT do this," says one board member.'
                        }
                    ]
                },
                {
                    id: 'first_failure', title: 'Month 7: The First Failure',
                    narrative: 'Production deployment goes wrong. Mobile app down 6 hours during peak. 4,200 customers affected. Social media lights up. This moment defines your leadership.',
                    choices: [
                        {
                            label: 'Own it completely',
                            description: 'Company-wide email taking full responsibility. Transparent post-mortem. No finger-pointing.',
                            effects: { political: 10, tech: 5, morale: 20 },
                            feedback: 'Your transparency is shocking in a blame culture. The board respects it. Your team is fiercely loyal. Patricia says, "In 20 years, I have never seen a leader do that." The incident becomes a trust-building moment.'
                        },
                        {
                            label: 'Blame the team execution',
                            description: 'Identify individuals responsible. Make it clear this was execution failure, not strategy.',
                            effects: { political: 5, tech: -10, morale: -20 },
                            feedback: 'You protect your reputation short-term. But the team knows. Two engineers update LinkedIn that evening. Word spreads: "She throws people under the bus." Best people start having coffee with recruiters.',
                            delayed: { round: 8, metric: 'morale', amount: -15, reason: 'Top engineer resigns publicly citing "toxic leadership culture"' }
                        },
                        {
                            label: 'Minimize and move on',
                            description: 'Downplay the incident. Brief the board with reassurances and pivot to positive metrics.',
                            effects: { political: -5, tech: -5, morale: -10 },
                            feedback: 'The board sees through the spin. The press runs a follow-up when they discover the incident was worse than disclosed. Now you have a cover-up narrative on top of the outage.'
                        }
                    ]
                },
                {
                    id: 'first_win', title: 'Month 9: The First Win',
                    narrative: 'The pilot succeeds. Acquisition up 25%, processing time down 60%, NPS jumped 18 points. How you handle success shapes everything that follows.',
                    choices: [
                        {
                            label: 'Celebrate the team publicly',
                            description: 'Company-wide showcase. Let the team present their own work. Share credit generously.',
                            effects: { political: 10, tech: 5, morale: 20 },
                            feedback: 'The showcase becomes defining. Branch manager and developer present together -- transformation as team sport. Three departments approach asking "how do we get a team like that?" Celebration creates FOMO, the most powerful driver of change.'
                        },
                        {
                            label: 'Move on to the next initiative',
                            description: 'Success is expected. Start planning the next phase immediately.',
                            effects: { political: 0, tech: 10, morale: -15 },
                            feedback: 'Your team deflates. Nine months of work and the response is "what\'s next?" Two leads resign within a month. The rest learn: success is not recognized, only expected. Velocity spikes then crashes.'
                        },
                        {
                            label: 'Scale immediately',
                            description: 'Strike while the iron is hot. Launch three more initiatives simultaneously.',
                            effects: { political: 5, tech: -10, morale: -10 },
                            feedback: 'Rapid scaling overwhelms infrastructure. The original team is spread across three projects as "advisors." Quality drops. The second initiative ships with critical bugs. A success story becomes a cautionary tale about scaling too fast.'
                        }
                    ]
                }
            ];
        },

        start() {
            Alpine.store('gamification').trackToolUse('meridianday1', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.metrics = { political: 50, tech: 50, morale: 50 };
            this.history = [];
            this.delayedEffects = [];
            this.outcome = null;
            this.loadRound();
        },

        loadRound() {
            if (this.round >= this.maxRounds) {
                this.endGame();
                return;
            }

            // Apply any delayed effects for this round
            const pendingEffects = this.delayedEffects.filter(d => d.round === this.round + 1);
            pendingEffects.forEach(eff => {
                this.metrics[eff.metric] = Math.max(0, Math.min(100, this.metrics[eff.metric] + eff.amount));
                this.history.push({
                    decisionId: 'delayed',
                    decision: 'Delayed Consequence',
                    choice: eff.reason,
                    effects: { [eff.metric]: eff.amount },
                    feedback: `DELAYED EFFECT: ${eff.reason} (${eff.metric} ${eff.amount >= 0 ? '+' : ''}${eff.amount})`,
                    metricsAfter: { ...this.metrics },
                    isDelayed: true,
                    message: `DELAYED: ${eff.reason}. ${eff.metric}: ${this.metrics[eff.metric]}.`
                });
            });

            // Check fail states
            if (this.metrics.political <= 0) { this.endGame('political'); return; }
            if (this.metrics.morale <= 0) { this.endGame('morale'); return; }
            if (this.metrics.tech <= 0) { this.endGame('tech'); return; }

            const decisions = this.getDecisions();
            this.currentDecision = decisions[this.round];
        },

        makeChoice(idx) {
            const decision = this.currentDecision;
            const choice = decision.choices[idx];

            this.metrics.political = Math.max(0, Math.min(100, this.metrics.political + choice.effects.political));
            this.metrics.tech = Math.max(0, Math.min(100, this.metrics.tech + choice.effects.tech));
            this.metrics.morale = Math.max(0, Math.min(100, this.metrics.morale + choice.effects.morale));

            // Register delayed effects
            if (choice.delayed) {
                this.delayedEffects.push(choice.delayed);
            }

            this.history.push({
                decisionId: decision.id,
                decision: decision.title,
                choice: choice.label,
                effects: choice.effects,
                feedback: choice.feedback,
                metricsAfter: { ...this.metrics },
                hasDelayed: !!choice.delayed,
                message: `${decision.title}: "${choice.label}". Political: ${this.metrics.political}, Tech: ${this.metrics.tech}, Morale: ${this.metrics.morale}.${choice.delayed ? ' [Delayed effect registered]' : ''}`
            });

            if (this.metrics.political <= 0) { this.endGame('political'); return; }
            if (this.metrics.morale <= 0) { this.endGame('morale'); return; }
            if (this.metrics.tech <= 0) { this.endGame('tech'); return; }

            this.round++;
            this.loadRound();
        },

        endGame(earlyEnd) {
            const p = this.metrics.political;
            const t = this.metrics.tech;
            const m = this.metrics.morale;
            const avg = Math.round((p + t + m) / 3);

            let ending;
            if (earlyEnd === 'political') ending = 'Political Casualty';
            else if (earlyEnd === 'morale') ending = 'Quick Exit';
            else if (earlyEnd === 'tech') ending = 'Technical Collapse';
            else if (p >= 60 && t >= 60 && m >= 60) ending = 'Transformation Hero';
            else if (t < 30) ending = 'Technical Collapse';
            else if (p >= 50 && t < 40) ending = 'Slow Burn';
            else if (p < 30) ending = 'Political Casualty';
            else if (m < 30) ending = 'Quick Exit';
            else ending = 'Slow Burn';

            const endingDescriptions = {
                'Transformation Hero': 'Sarah becomes a case study in digital transformation leadership. By balancing political capital, technical credibility, and team morale, she builds a sustainable transformation engine. Two years later, Meridian Trust is featured in industry publications as a model.',
                'Political Casualty': 'Sarah is "reorganized out" after 14 months. Her technical vision was sound but she failed to navigate politics. Her successor inherits her roadmap and gets credit for the strategy she created.',
                'Slow Burn': 'Sarah survives but the transformation stalls. Three years later, some processes are digitized but nothing has fundamentally changed. The board brings in McKinsey. Sarah implements someone else\'s recommendations.',
                'Quick Exit': 'Sarah\'s team collapses from burnout. Key talent leaves within a year. Without a strong team, even good strategy cannot execute. She resigns after 18 months. The next CDO job posting sits unfilled for 6 months.',
                'Technical Collapse': 'Sarah accumulated political capital but ignored technical foundations. A catastrophic system failure during a product launch destroys credibility. The digital platform is shelved. Sarah is reassigned to "strategic advisory" -- a role with no authority.'
            };

            const won = ending === 'Transformation Hero';
            Alpine.store('gamification').trackGameComplete(won);
            this.gameOver = true;

            const delayedCount = this.history.filter(h => h.isDelayed).length;

            this.outcome = {
                won, ending, score: avg,
                political: p, tech: t, morale: m,
                delayedEffects: delayedCount,
                endingDescription: endingDescriptions[ending],
                summary: `${ending}: Political ${p}, Tech ${t}, Morale ${m}. Score: ${avg}. Delayed effects triggered: ${delayedCount}.`
            };

            window.StorageHelpers?.save('meridianday1', {
                ending, won, score: avg,
                political: p, tech: t, morale: m,
                choicePath: this.history.filter(h => !h.isDelayed).map(h => ({ decision: h.decisionId, choice: h.choice })),
                delayedEffects: delayedCount
            });
        },

        restart() {
            this.active = false;
            this.gameOver = false;
            this.outcome = null;
        },

        generatePrompt() {
            const decisionPath = this.history.map(h => h.message).join('\n');
            const delayed = this.history.filter(h => h.isDelayed).map(h => h.message).join('\n');

            return `ACT AS: An Executive Coach for incoming Chief Digital Officers at traditional banks.

## SIMULATION REPORT: Sarah's First 9 Months at Meridian Trust
- Ending: ${this.outcome?.ending}
- Final Metrics: Political ${this.metrics.political}, Tech ${this.metrics.tech}, Morale ${this.metrics.morale}
- Score: ${this.outcome?.score}/100
- Delayed Consequences Triggered: ${this.outcome?.delayedEffects}

## DECISION PATH:
${decisionPath}

${delayed ? '## DELAYED CONSEQUENCES:\n' + delayed : ''}

## ENDING: ${this.outcome?.endingDescription}

## YOUR COACHING:
1. Analyze my decision path through the lens of "political capital management." Where did I overspend or under-invest?
2. The delayed consequences mechanic reflects real organizational dynamics. Which of my early decisions had the most damaging downstream effects?
3. The three-metric balancing act (Political/Tech/Morale) mirrors the real CDO challenge. How should a new CDO prioritize in months 1-3 vs months 6-9?
4. Give me a specific "first 100 days" playbook for a new CDO entering a traditional bank.`;
        }
    }));
});
