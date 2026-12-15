document.addEventListener('alpine:init', () => {
    Alpine.data('selfDriveMoneyComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        maxRounds: 6,
        metrics: { health: 100, satisfaction: 50, trust: 50 },
        history: [],
        outcome: null,
        currentEvent: null,
        aiConfidence: 50,
        aiBoldness: 50,

        events: [
            {
                id: 'paycheck', title: 'Paycheck Arrives',
                narrative: 'Your monthly salary of $6,200 hits at 12:01 AM. Your AI agent has been watching spending patterns for three months and proposes an allocation plan.',
                aiProposal: 'Auto-allocate: $1,800 rent, $400 emergency fund (72% of 6-month target), $350 index fund DCA, $200 vacation fund, $150 insurance reserve. $3,300 stays liquid. Confidence: 94%.',
                aiReasoning: 'Based on 3-month spending average, optimized for stated goals with comfortable buffer. Emergency contribution is higher because car insurance renewal is in 8 weeks.',
                responses: {
                    ai: {
                        health: 15, satisfaction: -5, trust: 10,
                        feedback: 'The AI allocates perfectly. Emergency fund grows, investments compound, bills handled before you wake up. But checking your account, you feel unease -- when did you stop knowing where your money goes? The $350 index fund happened without you considering whether this month you might want to invest differently.',
                        aiLearn: 5
                    },
                    override: {
                        health: -5, satisfaction: 15, trust: -5,
                        feedback: 'You redirect the $400 emergency contribution to a weekend trip with friends. It feels great. Your emergency fund stays at 72% instead of 78%. The AI recalculates: at this rate, your 6-month target arrives 4 months later.',
                        aiLearn: -3
                    },
                    rule: {
                        health: 10, satisfaction: 5, trust: 15,
                        feedback: 'You set a rule: "Allocate to emergency fund first, cap at $300/month, let me approve anything above." Takes 20 minutes to configure. Now you have a system that is both automated and aligned with your comfort. The AI confirms: "Rule saved. I will flag when the cap might delay your goal."',
                        aiLearn: 8
                    }
                }
            },
            {
                id: 'bill', title: 'Unexpected Bill',
                narrative: 'Car brake repair: $847. Urgent safety issue. Your AI scans your accounts and proposes a payment strategy.',
                aiProposal: 'Pay from emergency fund ($847). Increase next 2 months contributions by $200 each to rebuild. Your credit card has 0% promo ending in 5 months. Recommendation: cash from emergency fund. Confidence: 87%.',
                aiReasoning: 'Cash payment avoids interest risk and keeps credit utilization low. Emergency fund exists for exactly this.',
                responses: {
                    ai: {
                        health: 12, satisfaction: -8, trust: 8,
                        feedback: 'Handled cleanly. Emergency fund debited, replenishment plan activated, budget adjusted. Efficient, but $847 gone without you consciously deciding. What if there was a cheaper repair option the AI did not consider?',
                        aiLearn: 4
                    },
                    override: {
                        health: -8, satisfaction: 10, trust: -5,
                        feedback: 'You put it on the credit card, planning 3-month payoff. But you forget the promo period ends in month 2 -- 22.9% APR on the remaining $282. The AI tried to warn you, but you had already swiped.',
                        aiLearn: -5
                    },
                    rule: {
                        health: 8, satisfaction: 8, trust: 12,
                        feedback: 'New rule: "For emergencies over $500, pull from emergency fund but notify me first with 3 options ranked by total cost." Next time, it will present options before acting. The AI notes: "Smart rule. Covers 89% of historical emergency patterns."',
                        aiLearn: 6
                    }
                }
            },
            {
                id: 'investment', title: 'Investment Opportunity',
                narrative: 'Markets dipped 8% this week. Your AI detects the third-largest pullback this year and flags an opportunity based on your risk profile.',
                aiProposal: 'Purchase $500 additional S&P 500 index fund. Historical: buying during 8%+ dips yields 12% average return within 12 months (30-year data). Emergency fund healthy. Confidence: 76%.',
                aiReasoning: 'DCA during dips is statistically advantageous. Risk tolerance supports this. Sourced from discretionary buffer. Past performance does not guarantee future results.',
                responses: {
                    ai: {
                        health: 15, satisfaction: -10, trust: 5,
                        feedback: 'The AI executes at market open. Three weeks later: market recovers 5%. Smart move statistically. But you spent those weeks anxiously checking your portfolio. The return is real, but so is the anxiety of money moving during volatility without your active consent.',
                        aiLearn: 3
                    },
                    override: {
                        health: -5, satisfaction: 10, trust: 0,
                        feedback: 'You hold cash. The market recovers 5%. AI shows: "Override cost approximately $25 in potential gains." Small amount, but the notification feels judgmental. You wonder if the AI respects feelings or just optimizes numbers.',
                        aiLearn: -2
                    },
                    rule: {
                        health: 10, satisfaction: 10, trust: 15,
                        feedback: 'Rule: "During 7%+ dips, auto-invest up to $300 from discretionary. Above $300, present the case and wait." The AI adapts to your comfort zone. Next dip: $300 auto-invested, case presented for additional $200. Informed and in control.',
                        aiLearn: 7
                    }
                }
            },
            {
                id: 'emergency', title: 'Emergency Expense',
                narrative: 'Your dog needs emergency surgery: $2,400. Vet needs a deposit now. It is 10 PM. Bank customer service is closed. Your AI agent springs into action.',
                aiProposal: 'Transfer $2,400 from emergency fund (brings it to 41%). Negotiate $1,200 deposit now, $1,200 in 30 days. File pet insurance claim (estimated $1,600 reimbursement, 3-6 weeks). Adjust budget: -$200/month discretionary for 4 months. Confidence: 91%.',
                aiReasoning: 'This is exactly what the emergency fund is for. Split payment reduces immediate impact. Insurance rebuilds most of the fund.',
                responses: {
                    ai: {
                        health: 18, satisfaction: 5, trust: 15,
                        feedback: 'At 10 PM, while you are in the waiting room, the AI handles everything. Deposit transferred, insurance claim filed, budget adjusted. Notification: "Everything handled. Focus on your dog." In this crisis moment, having an AI that just ACTS is genuinely wonderful.',
                        aiLearn: 10
                    },
                    override: {
                        health: -10, satisfaction: -5, trust: -10,
                        feedback: 'You try to handle it yourself at 10 PM. Bank app crashes. No customer service. You put the full $2,400 on a credit card at 22.9% APR. You forget to file insurance for two weeks, missing priority processing. Stress compounds poor decisions.',
                        aiLearn: -8
                    },
                    rule: {
                        health: 12, satisfaction: 8, trust: 10,
                        feedback: 'You realize rules should include emergency protocols. New rule: "For medical emergencies, auto-approve emergency fund up to $3,000 and file all insurance claims immediately. Notify with summary, not request." Prepared for the next crisis.',
                        aiLearn: 6
                    }
                }
            },
            {
                id: 'tax', title: 'Tax Season',
                narrative: 'April. Your AI has tracked deductible expenses all year. Estimated refund: $1,847. But the AI sees an optimization opportunity.',
                aiProposal: '$2,000 catch-up 401(k) contribution reduces tax bill by $440, increases refund to $2,287. Source: vacation fund ($3,200 to $1,200). Net benefit: $440 savings + $2,000 retirement. Confidence: 92%.',
                aiReasoning: 'Tax arbitrage is clear. However, this impacts your vacation fund. The AI weights financial optimization over lifestyle unless instructed otherwise.',
                responses: {
                    ai: {
                        health: 15, satisfaction: -15, trust: -5,
                        feedback: 'Mathematically perfect: $440 in tax savings, $2,000 to retirement. But your vacation fund drops to $1,200. The beach trip becomes a budget motel. The AI optimized finances but ignored emotional wealth. You resent the tradeoff you did not consciously make.',
                        aiLearn: -2
                    },
                    override: {
                        health: -5, satisfaction: 15, trust: 5,
                        feedback: 'You keep the vacation fund. "The beach trip matters more than $440." The AI adjusts without judgment. You take the trip, reconnect with friends, come back refreshed. Sometimes the "suboptimal" financial choice is the optimal life choice.',
                        aiLearn: 2
                    },
                    rule: {
                        health: 10, satisfaction: 10, trust: 15,
                        feedback: 'Rule: "Never auto-redirect from earmarked sinking funds. For tax optimizations, present options ranked by net benefit." The AI presents three strategies. You choose a compromise: $1,000 catch-up, keeping $2,200 vacation. Best of both worlds.',
                        aiLearn: 8
                    }
                }
            },
            {
                id: 'purchase', title: 'Large Purchase Decision',
                narrative: 'You have been eyeing a $1,200 ergonomic desk for months. Your AI has tracked the price (you visited the page 14 times). It detects a 20% off sale ending tonight.',
                aiProposal: 'Desk is now $960 (save $240). Discretionary buffer: $2,100. After purchase: $1,140, above $800 comfort minimum. Price is 6-month low. Next predicted sale: Black Friday (7 months). Confidence: 83%.',
                aiReasoning: 'Ergonomic investment has health ROI (you mentioned back pain 3 times in health app). Budget can absorb it. However, wanting and needing are different.',
                responses: {
                    ai: {
                        health: 5, satisfaction: -10, trust: -10,
                        feedback: 'You wake up to: "Desk purchased for $960. Saved $240." The desk helps your back. But the purchase feels hollow -- like it happened TO you, not BY you. Worse: the AI is making purchasing decisions based on browsing history. That feels invasive.',
                        aiLearn: -6
                    },
                    override: {
                        health: 0, satisfaction: 10, trust: 10,
                        feedback: 'You wait. Two weeks later you find a refurbished model for $700 at a local store. You sit in it, adjust it, buy it yourself. Even better because you CHOSE it. The AI missed the analog option entirely. Sometimes the best financial decision means leaving the digital ecosystem.',
                        aiLearn: 3
                    },
                    rule: {
                        health: 5, satisfaction: 10, trust: 15,
                        feedback: 'Rule: "Never auto-purchase anything. For tracked items with >15% discount, send alert with analysis and deadline." The AI becomes a shopping assistant, not agent. It sends a clean notification. You make the call. The purchase feels YOURS. This is the bionic sweet spot.',
                        aiLearn: 9
                    }
                }
            }
        ],

        start() {
            Alpine.store('gamification').trackToolUse('selfdrive', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.metrics = { health: 50, satisfaction: 50, trust: 50 };
            this.aiConfidence = 50;
            this.aiBoldness = 50;
            this.history = [];
            this.outcome = null;
            this.loadRound();
        },

        loadRound() {
            if (this.round >= this.maxRounds) {
                this.endGame();
                return;
            }
            this.currentEvent = this.events[this.round];
        },

        makeChoice(action) {
            const event = this.currentEvent;
            const result = event.responses[action];

            // AI learning mechanic: good outcomes with "Let AI Act" improve future confidence
            this.aiConfidence = Math.max(10, Math.min(100, this.aiConfidence + result.aiLearn));

            // AI boldness calibration
            if (action === 'ai') {
                this.aiBoldness = Math.min(100, this.aiBoldness + 5); // AI becomes bolder
            } else if (action === 'override') {
                this.aiBoldness = Math.max(10, this.aiBoldness - 8); // AI becomes conservative
            } else {
                this.aiBoldness = Math.max(20, Math.min(80, this.aiBoldness - 2)); // Rules moderate boldness
            }

            // Apply boldness modifier to health effects
            let healthMod = 0;
            if (this.aiBoldness > 75 && action === 'ai') {
                healthMod = -5; // Over-bold AI makes riskier moves
            } else if (this.aiBoldness < 25 && action === 'ai') {
                healthMod = 3; // Conservative AI plays it safe
            }

            // Delayed consequence: choice 1 (paycheck) affects event 4 (emergency) outcome
            let delayedMod = 0;
            if (this.round === 3) { // Emergency event
                const paycheckChoice = this.history.find(h => h.eventId === 'paycheck');
                if (paycheckChoice?.action === 'Override') {
                    delayedMod = -8; // Emergency fund was raided earlier
                } else if (paycheckChoice?.action === 'Set New Rule') {
                    delayedMod = 5; // Better emergency protocols in place
                }
            }

            this.metrics.health = Math.max(0, Math.min(100, this.metrics.health + result.health + healthMod + delayedMod));
            this.metrics.satisfaction = Math.max(0, Math.min(100, this.metrics.satisfaction + result.satisfaction));
            this.metrics.trust = Math.max(0, Math.min(100, this.metrics.trust + result.trust));

            const actionLabels = { ai: 'Let AI Act', override: 'Override', rule: 'Set New Rule' };

            this.history.push({
                eventId: event.id,
                event: event.title,
                action: actionLabels[action],
                actionKey: action,
                effects: { health: result.health + healthMod + delayedMod, satisfaction: result.satisfaction, trust: result.trust },
                feedback: result.feedback + (delayedMod !== 0 ? ` [Delayed consequence from paycheck decision: health ${delayedMod >= 0 ? '+' : ''}${delayedMod}]` : '') + (healthMod !== 0 ? ` [AI boldness modifier: health ${healthMod >= 0 ? '+' : ''}${healthMod}]` : ''),
                metricsAfter: { ...this.metrics },
                aiConfidence: this.aiConfidence,
                aiBoldness: this.aiBoldness,
                message: `${event.title}: ${actionLabels[action]}. Health: ${this.metrics.health}, Satisfaction: ${this.metrics.satisfaction}, Trust: ${this.metrics.trust}. AI Confidence: ${this.aiConfidence}, Boldness: ${this.aiBoldness}.`
            });

            this.round++;
            this.loadRound();
        },

        endGame() {
            const h = this.metrics.health;
            const s = this.metrics.satisfaction;
            const t = this.metrics.trust;
            const avg = Math.round((h + s + t) / 3);

            const aiChoices = this.history.filter(x => x.actionKey === 'ai').length;
            const overrideChoices = this.history.filter(x => x.actionKey === 'override').length;
            const ruleChoices = this.history.filter(x => x.actionKey === 'rule').length;

            let archetype;
            if (aiChoices >= 4) archetype = 'The Delegator';
            else if (overrideChoices >= 4) archetype = 'The Controller';
            else if (ruleChoices >= 4) archetype = 'The Optimizer';
            else if (s < 40 && h > 60) archetype = 'The Anxious';
            else archetype = 'The Balanced';

            const archetypeDescriptions = {
                'The Delegator': 'You trust AI fully. Financial health is strong, but you traded agency for optimization. When the AI makes a decision you disagree with, you feel powerless because you never built the muscle of financial decision-making. The AI became bolder over time (boldness: ' + this.aiBoldness + ').',
                'The Controller': 'You maintain full control over every decision. Satisfaction is high, but you may be leaving money on the table. The AI became overly conservative (boldness: ' + this.aiBoldness + '), barely making suggestions anymore.',
                'The Optimizer': 'You built a sophisticated rule system with you at the controls. The most sustainable approach. Your AI learned your preferences (confidence: ' + this.aiConfidence + ') and operates within clear boundaries.',
                'The Anxious': 'You oscillate between trusting and distrusting. Finances are okay but the relationship with your AI is strained. Clearer boundaries would help both you and the AI calibrate.',
                'The Balanced': 'You adapt based on context -- delegating routine tasks, overriding when emotions matter, setting rules for patterns. This flexibility serves you well. AI confidence settled at ' + this.aiConfidence + '.'
            };

            const won = avg >= 50;
            Alpine.store('gamification').trackGameComplete(won);
            this.gameOver = true;

            this.outcome = {
                won, archetype,
                archetypeDescription: archetypeDescriptions[archetype],
                score: avg,
                health: h, satisfaction: s, trust: t,
                aiChoices, overrideChoices, ruleChoices,
                aiConfidence: this.aiConfidence,
                aiBoldness: this.aiBoldness,
                summary: `${archetype}: Health ${h}, Satisfaction ${s}, Trust ${t}. AI Confidence: ${this.aiConfidence}, Boldness: ${this.aiBoldness}. Choices: ${aiChoices} delegated, ${overrideChoices} overridden, ${ruleChoices} rules.`
            };

            window.StorageHelpers?.save('selfdrive', {
                archetype, won, score: avg,
                health: h, satisfaction: s, trust: t,
                aiConfidence: this.aiConfidence,
                aiBoldness: this.aiBoldness,
                choicePath: this.history.map(x => ({ event: x.eventId, action: x.actionKey }))
            });
        },

        restart() {
            this.active = false;
            this.gameOver = false;
            this.outcome = null;
        },

        generatePrompt() {
            const decisionPath = this.history.map(h => h.message).join('\n');

            return `ACT AS: A Behavioral Finance Coach specializing in Human-AI financial relationships.

## SIMULATION REPORT: Self-Driving Money
- Archetype: ${this.outcome?.archetype}
- Health: ${this.metrics.health} | Satisfaction: ${this.metrics.satisfaction} | Trust: ${this.metrics.trust}
- AI Confidence: ${this.aiConfidence} (grows with good delegated outcomes, shrinks with bad ones)
- AI Boldness: ${this.aiBoldness} (grows when you delegate, shrinks when you override)
- Choices: ${this.outcome?.aiChoices} delegated, ${this.outcome?.overrideChoices} overridden, ${this.outcome?.ruleChoices} rules set

## DECISION PATH:
${decisionPath}

## ARCHETYPE ANALYSIS: ${this.outcome?.archetypeDescription}

## KEY MECHANICS:
- AI Learning: Each "Let AI Act" with good outcome improves future AI confidence (+aiLearn)
- Trust Calibration: Override too much = AI becomes conservative; Trust too much = AI becomes bold
- Delayed Consequences: Paycheck decision affected Emergency event outcome
- Boldness Modifier: Over-bold AI adds health risk; conservative AI adds safety margin

## YOUR COACHING:
1. Analyze my delegation pattern. Which events were best suited for AI autonomy and which required human judgment?
2. The AI boldness calibration mirrors real algorithmic behavior. How should users actively manage their AI's confidence level?
3. The "Set Rule" option consistently scores highest on trust. Why is rule-setting the key to sustainable human-AI financial partnerships?
4. Give me a framework for deciding when to delegate, when to override, and when to invest time building rules for my own AI financial agent.`;
        }
    }));
});
