// Ch.8 — Empathy Engineering (Risk Wall / Territorial / Burned Veteran)
document.addEventListener('alpine:init', () => {
    Alpine.data('resistanceNegotiateComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        maxRounds: 3,
        metrics: { roundsWon: 0, totalReduced: 0, overallScore: 0 },
        history: [],
        outcome: null,
        currentArchetype: null,
        selectedStrategy: null,
        strategyRevealed: false,
        roundAttempts: 0,
        cumulativeTrust: 0,

        // Canonical book scenarios (Ch.8, lines 4763-4819) wired to the game's three archetypes:
        //   gatekeeper → "Risk Wall" (CRO David)
        //   defender   → "Territorial Defense" (Ops Head Sarah)
        //   veteran    → "Burned Veteran"
        archetypes: [
            {
                id: 'defender', name: 'The Defender (Territorial Defense)',
                title: 'Sarah Chen, Head of Operations (22 years at the bank)',
                portrait: 'A meticulous woman in her 50s with reading glasses. Her office wall displays every operational excellence award the bank has won.',
                fear: 'Loss of control over her team and her processes',
                argument: '"You want to take MY team and embed them in some "Squad"? They report to me. I have spent two decades building these processes. My team processes 50,000 transactions daily at 99.97% accuracy. Show me your agile framework that can match that."',
                bookScenario: 'Scenario 2 — "The Territorial Defense"',
                bookScript: '"Sarah, I\'m not trying to steal your headcount. I\'m trying to steal your headaches. Right now, your team spends 60% of their time fixing data errors from IT. If we embed them in the Squad, they can fix the code BEFORE it breaks. They still report to you for their career growth, but we give them a chance to stop the fire rather than just fight it. Let\'s try it for 90 days. If it hurts your operation, we revert."',
                bookShift: 'Acknowledge their ownership, then reframe the change as "pain relief" rather than "loss of control."',
                resistanceMeter: 80,
                effectivenessMatrix: { empathize: 25, evidence: 35, incentivize: 5, involve: 30 },
                strategies: {
                    empathize: { label: 'Empathize', response: 'Margaret pauses. Her shoulders drop. "You actually understand what\'s at stake? Most transformation people just want to move fast and break things." She uncrosses her arms for the first time.' },
                    evidence: { label: 'Show Evidence', response: 'Margaret examines the data carefully. "These numbers... you ran this against our actual transaction patterns?" She pulls out her own spreadsheets. "Let me cross-reference with our exception rates." For the first time, she is engaging rather than defending.' },
                    incentivize: { label: 'Incentivize', response: '"Are you trying to buy my support?" Margaret\'s eyes narrow. "I\'m not motivated by a bigger title. I\'m motivated by not watching everything I built get torn down by people who think banking is an app." You\'ve offended her.' },
                    involve: { label: 'Involve', response: 'Margaret leans forward. "You want me to help DESIGN the new process? Not just rubber-stamp it?" Something shifts. "If I could ensure the edge cases are handled, if my team\'s knowledge is captured, not discarded..." She looks interested.' }
                },
                bestStrategy: 'evidence', worstStrategy: 'incentivize',
                coaching: 'The Defender fears losing what they built. Evidence works because it respects their analytical rigor. Involvement works because it preserves their agency. Incentivizing backfires because their resistance is about meaning, not money.'
            },
            {
                id: 'veteran', name: 'The Burned Veteran',
                title: 'Dave Kowalski, Senior Technology Manager (survived 4 transformation programs)',
                portrait: 'A tired-looking man with a dry sense of humor. His desk has a graveyard of branded mugs: "Project Phoenix," "Digital First," "Transformation 2020," and "OneBank."',
                fear: 'Wasted effort on yet another doomed initiative',
                argument: '"Oh, another transformation. Let me guess -- this one\'s different? We tried this in 2015. It failed. We tried again in 2018. It failed. Come back when you\'re still here in a year."',
                bookScenario: 'Scenario 3 — "The Burned Veteran"',
                bookScript: '"You are right. It DID fail in 2015. And it failed in 2018. I\'ve read the post-mortems. The reason it failed then was that we tried a \'Big Bang\' without changing the governance. That\'s why this time, we are starting with just one Lighthouse team, and we aren\'t scaling it until we prove it works. I need your institutional memory to tell me: what was the SPECIFIC landmine that killed the 2015 project, so I don\'t step on it today?"',
                bookShift: 'Validate their experience. Convert their cynicism into "Strategic Foresight" by asking them to name the landmine.',
                resistanceMeter: 80,
                effectivenessMatrix: { empathize: 40, evidence: 10, incentivize: 15, involve: 15 },
                strategies: {
                    empathize: { label: 'Empathize', response: 'Dave looks surprised. "You actually looked at what happened before? Most new leaders pretend history started when they arrived." He pulls out a drawer. "I keep notes on every failed initiative. Nobody\'s ever asked to see them before." His cynicism cracks.' },
                    evidence: { label: 'Show Evidence', response: '"Data? Sure." Dave shrugs. "Project Phoenix had great data too. Beautiful dashboards. Right up until the plug was pulled." He is not anti-data -- he has seen data weaponized to justify things that never materialize.' },
                    incentivize: { label: 'Incentivize', response: '"I\'ve seen three people get promoted into transformation roles only to be restructured out eighteen months later." Dave is calculating risk. "What happens to me when THIS initiative gets cancelled?"' },
                    involve: { label: 'Involve', response: '"Sure, involve me. I was \'involved\' in the last four too. Usually that means extra work on top of my day job and then blame when it doesn\'t work out." He air-quotes "involved." He has been burned by fake inclusion.' }
                },
                bestStrategy: 'empathize', worstStrategy: 'evidence',
                coaching: 'The Burned Veteran carries organizational scar tissue. Data fails because they have seen data weaponized before. Empathy works because it acknowledges the history and shows you understand WHY past efforts failed. Only then will they believe this time is different.'
            },
            {
                id: 'gatekeeper', name: 'The Risk Wall',
                title: 'David Thornton, Chief Risk Officer (58, survived 3 recessions and the 2008 crash)',
                portrait: 'A 58-year-old CRO who has kept this bank out of the newspaper for 20 years. His office wall has framed regulatory decision letters going back to 2003.',
                fear: 'Becoming the person who let a breach happen on his watch',
                argument: '"You want to deploy on the public cloud? It\'s not secure. Mainframes have been running for 40 years without a major incident. Submit a security assessment. Current wait: eight weeks."',
                bookScenario: 'Scenario 1 — "The Risk Wall"',
                bookScript: '"David, I know your job is to keep us out of the newspaper, and you\'ve done that successfully for 20 years. I am not asking you to lower the standards. I am asking you to help me MODERNIZE the shield. If we stay on the mainframe, we can\'t patch security flaws fast enough. If we move to the cloud, we can patch automatically. I need YOUR expertise to define the security rules for that environment. Will you help me build the guardrails?"',
                bookShift: 'Move them from "Blocker" to "Co-Designer." You are not asking them to lower standards — you are asking them to design the new shield.',
                resistanceMeter: 80,
                effectivenessMatrix: { empathize: 10, evidence: 20, incentivize: 40, involve: 20 },
                strategies: {
                    empathize: { label: 'Empathize', response: '"I appreciate the understanding, but this isn\'t about feelings. It\'s about governance." Robert deflects emotional approaches by retreating into process. Empathy does not register because he sees his behavior as purely rational.' },
                    evidence: { label: 'Show Evidence', response: 'Robert examines your data. "The eight-week bottleneck is real. But your proposed solution doesn\'t address..." He launches into a technical critique. At least he is engaging with substance, but data alone will not make him relinquish control.' },
                    incentivize: { label: 'Incentivize', response: 'Robert\'s expression changes. "A Chief Data Officer role reporting to the CEO? With a seat on the steering committee? And the data team budget separate from IT?" He puts down his phone. You found his currency.' },
                    involve: { label: 'Involve', response: '"An advisory role? Advisory roles have no teeth." Robert is cautious. "I\'ve seen advisory boards become suggestion boxes nobody reads." He wants guaranteed influence, not just a seat.' }
                },
                bestStrategy: 'incentivize', worstStrategy: 'empathize',
                coaching: 'The Gatekeeper\'s resistance is about power, not process. Empathy bounces off because they frame everything as rational governance. Incentivizing works because it offers a bigger role in the new world. Their cooperation is transactional -- find the right currency.'
            }
        ],

        start() {
            Alpine.store('gamification').trackToolUse('resistneg', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.metrics = { totalReduced: 0, roundsWon: 0, overallScore: 0 };
            this.history = [];
            this.outcome = null;
            this.cumulativeTrust = 0;
            this.loadRound();
        },

        loadRound() {
            if (this.round >= this.maxRounds) {
                this.endGame();
                return;
            }
            this.currentArchetype = JSON.parse(JSON.stringify(this.archetypes[this.round]));

            // Cumulative trust: winning prior rounds gives starting trust bonus
            if (this.cumulativeTrust > 0) {
                this.currentArchetype.resistanceMeter = Math.max(30, this.currentArchetype.resistanceMeter - this.cumulativeTrust);
            }

            this.selectedStrategy = null;
            this.strategyRevealed = false;
            this.roundAttempts = 0;
        },

        chooseStrategy(strategyKey) {
            if (this.strategyRevealed && this.roundAttempts >= 2) return;

            const archetype = this.currentArchetype;
            const strategy = archetype.strategies[strategyKey];
            let effectiveness = archetype.effectivenessMatrix[strategyKey];

            // Diminishing returns: same strategy category used on same archetype twice = 50% effect
            const priorUsesOnThis = this.history.filter(h =>
                h.archetypeId === archetype.id &&
                h.strategyKey === strategyKey
            ).length;
            if (priorUsesOnThis > 0) {
                effectiveness = Math.round(effectiveness * 0.5);
            }

            // Second attempt on same archetype = natural diminishing returns
            if (this.roundAttempts > 0) {
                effectiveness = Math.round(effectiveness * 0.6);
            }

            archetype.resistanceMeter = Math.max(0, archetype.resistanceMeter - effectiveness);
            const won = archetype.resistanceMeter < 30;

            if (won && this.roundAttempts === 0) {
                this.metrics.roundsWon++;
                this.cumulativeTrust += 10;
            } else if (won && this.roundAttempts > 0) {
                this.metrics.roundsWon++;
                this.cumulativeTrust += 5;
            }

            this.metrics.totalReduced += effectiveness;

            const result = {
                archetypeId: archetype.id,
                archetype: archetype.name,
                strategyKey,
                strategy: strategy.label + (this.roundAttempts > 0 ? ' (2nd attempt)' : ''),
                effectiveness,
                resistanceAfter: archetype.resistanceMeter,
                won,
                wasBest: strategyKey === archetype.bestStrategy,
                wasWorst: strategyKey === archetype.worstStrategy,
                diminished: priorUsesOnThis > 0 || this.roundAttempts > 0,
                coaching: this.roundAttempts === 0 ? archetype.coaching : null,
                response: strategy.response,
                message: `${archetype.name}: "${strategy.label}" -${effectiveness}${priorUsesOnThis > 0 ? ' (diminished)' : ''}. Resistance: ${archetype.resistanceMeter}/80. ${won ? 'CONVERTED!' : 'Still resistant.'}`
            };

            this.history.push(result);
            this.selectedStrategy = { key: strategyKey, ...strategy, effectiveness, won };
            this.strategyRevealed = true;
            this.roundAttempts++;
        },

        canSecondAttempt() {
            return this.strategyRevealed && this.roundAttempts < 2 && this.currentArchetype?.resistanceMeter >= 30;
        },

        nextRound() {
            this.round++;
            this.loadRound();
        },

        endGame() {
            const won = this.metrics.roundsWon >= 2;
            Alpine.store('gamification').trackGameComplete(won);
            this.gameOver = true;

            this.metrics.overallScore = this.metrics.totalReduced + (this.metrics.roundsWon * 30) + (this.cumulativeTrust * 2);
            const bestChoices = this.history.filter(h => h.wasBest).length;
            const worstChoices = this.history.filter(h => h.wasWorst).length;

            let archetype;
            if (bestChoices >= 3) archetype = 'Change Whisperer';
            else if (this.metrics.roundsWon === 3) archetype = 'Persistent Negotiator';
            else if (won) archetype = 'Adaptive Strategist';
            else if (worstChoices >= 2) archetype = 'Tone Deaf';
            else archetype = 'Learning Negotiator';

            const endingDescriptions = {
                'Change Whisperer': 'You instinctively matched the right strategy to each resistance archetype. This is rare. You understand that resistance is not one thing -- it is fear, history, and power dynamics wearing a business suit.',
                'Persistent Negotiator': 'You converted all three resistors through persistence and adaptation. Even when your first approach did not work, you adjusted. In real transformation, this adaptability is worth more than getting it right the first time.',
                'Adaptive Strategist': 'You converted enough resistors to move the transformation forward. Your ability to read the room and adjust strategy mid-conversation is the mark of a mature change leader.',
                'Tone Deaf': 'You repeatedly used strategies that backfired against the specific archetype. Empathy on the Gatekeeper, incentives on the Defender -- each approach actively strengthened their resistance rather than reducing it.',
                'Learning Negotiator': 'The transformation stalls against entrenched opposition. But you learned something valuable: each archetype needs a fundamentally different approach. One-size-fits-all change management is why 70% of transformations fail.'
            };

            this.outcome = {
                won, archetype,
                score: this.metrics.overallScore,
                roundsWon: this.metrics.roundsWon,
                bestChoices, worstChoices,
                cumulativeTrust: this.cumulativeTrust,
                endingDescription: endingDescriptions[archetype],
                summary: `${archetype}: Converted ${this.metrics.roundsWon}/3. Optimal picks: ${bestChoices}. Cumulative trust: ${this.cumulativeTrust}. Score: ${this.metrics.overallScore}.`
            };

            window.StorageHelpers?.save('resistneg', {
                won, archetype,
                score: this.metrics.overallScore,
                roundsWon: this.metrics.roundsWon,
                bestChoices, worstChoices,
                strategyPath: this.history.map(h => ({ archetype: h.archetypeId, strategy: h.strategyKey, effectiveness: h.effectiveness, won: h.won }))
            });
        },

        restart() {
            this.active = false;
            this.gameOver = false;
            this.outcome = null;
        },

        generatePrompt() {
            const roundDetails = this.history.map(h => h.message).join('\n');
            const coachingInsights = this.archetypes.map(a =>
                `${a.name}: Best="${a.strategies[a.bestStrategy].label}" because ${a.coaching}`
            ).join('\n\n');

            return `ACT AS: An Organizational Change Psychologist coaching transformation leaders.

## SIMULATION REPORT: Resistance Negotiation
- Archetype: ${this.outcome?.archetype}
- Converted: ${this.metrics.roundsWon}/3
- Optimal Strategy Picks: ${this.outcome?.bestChoices}
- Worst Strategy Picks: ${this.outcome?.worstChoices}
- Cumulative Trust Bonus: ${this.cumulativeTrust} (carries from won rounds)
- Score: ${this.metrics.overallScore}

## NEGOTIATION LOG:
${roundDetails}

## EFFECTIVENESS MATRIX:
Defender: Empathize(25), Evidence(35), Incentivize(5), Involve(30)
Veteran: Empathize(40), Evidence(10), Incentivize(15), Involve(15)
Gatekeeper: Empathize(10), Evidence(20), Incentivize(40), Involve(20)

## COACHING INSIGHTS:
${coachingInsights}

## ENDING: ${this.outcome?.endingDescription}

## YOUR COACHING:
1. Analyze my strategy selections against the effectiveness matrix. Where did I mismatch approach to archetype?
2. The diminishing returns mechanic reflects reality -- using the same approach twice on the same person is less effective. Why?
3. Cumulative trust (winning round 1 makes round 2 easier) models organizational momentum. How do I build this in practice?
4. Give me a diagnostic framework to quickly identify which archetype I am facing in a real stakeholder meeting.`;
        }
    }));
});
