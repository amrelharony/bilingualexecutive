document.addEventListener('alpine:init', () => {
    Alpine.data('hippoBattleComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        metrics: { dataInfluence: 50, politicalCapital: 100 },
        history: [],
        outcome: null,
        currentScenario: null,
        selectedStrategy: null,
        lastResult: null,
        strategyUsageCount: {},

        // 4 HiPPO personalities with specific effectiveness matrix
        scenarios: [
            {
                id: 1, title: 'The Pricing Overhaul',
                situation: 'Your analytics show a 23% conversion lift from a freemium tier. A/B tests across 14,000 users confirm statistical significance (p < 0.01). The data is clear: freemium drives growth.',
                hippoName: 'CFO Margaret Chen', hippoPersonality: 'risk-averse',
                hippoPosition: '"Free anything devalues the brand. I built this company on premium pricing. We are NOT giving our product away."',
                context: 'Margaret has vetoed three pricing experiments in the last year. She trusts spreadsheets she built herself but distrusts models she cannot audit.',
                strategyMatrix: {
                    data:      { influence: 25, political: -5,  response: 'Margaret pulls out her calculator and starts verifying your numbers. "Your methodology is sound, but what about long-term margin erosion?" She is skeptical but engaged.' },
                    risk:      { influence: 15, political: -15, response: 'Margaret bristles. "Do NOT try to scare me into a bad financial decision. I have been managing risk since before you graduated." Your credibility takes a hit.' },
                    precedent: { influence: 15, political: 5,   response: 'Margaret nods slowly. "Slack and Zoom had venture capital burning. We do not. But... the conversion funnel logic is interesting." She is listening.' },
                    coalition: { influence: 20, political: -10, response: '"So you went behind my back to build support? I appreciate the thoroughness but not the approach." She respects the work but resents the politics.' }
                }
            },
            {
                id: 2, title: 'The Tech Stack Migration',
                situation: 'Performance benchmarks show the legacy monolith adds 340ms latency per request. Your POC microservices migration cuts response time by 60% and reduces infra costs by 35%.',
                hippoName: 'VP of Engineering Dave Torres', hippoPersonality: 'ego-driven',
                hippoPosition: '"I personally architected this system eight years ago. It handles 50 million requests a day. You want to throw all that away for the flavor-of-the-month architecture?"',
                context: 'Dave built the original system and his identity is tied to it. He promotes engineers who maintain his design and sidelines those who question it.',
                strategyMatrix: {
                    data:      { influence: 15, political: -10, response: 'Dave waves away the benchmarks. "Benchmarks are easy to cherry-pick. Show me a system that handles our load in production, not a proof-of-concept." He is deflecting.' },
                    risk:      { influence: 10, political: -20, response: '"Three outages? Those were operational failures, not architectural ones. You are blaming my design for human error." Dave is now your enemy.' },
                    precedent: { influence: 30, political: 0,   response: '"Netflix kept their monolith running during migration too... that is actually smart. A parallel run means my system proves itself." Dave sees a way to save face.' },
                    coalition: { influence: 20, political: -5,  response: 'Dave notices the senior engineers nodding. "Fine. But I lead the architecture review." He is co-opting the effort, which is actually a win.' }
                }
            },
            {
                id: 3, title: 'The Feature Priority War',
                situation: 'Customer interviews (n=200) and support ticket analysis rank "API integrations" as the #1 requested feature. NPS data shows integration-capable competitors score 30 points higher.',
                hippoName: 'CEO Richard Park', hippoPersonality: 'visionary',
                hippoPosition: '"APIs are plumbing. Nobody gets excited about plumbing. I want us building AI features. That\'s what gets us on stage at conferences."',
                context: 'Round 3 escalation: the CEO is the ultimate HiPPO. Stakes are higher because disagreeing publicly with the CEO risks your entire career. The board is watching.',
                strategyMatrix: {
                    data:      { influence: 20, political: -15, response: '"I have seen these reports. The data says what the data says. But vision is not data-driven, it is data-informed. I see further than the data." Richard is politely dismissive.' },
                    risk:      { influence: 25, political: -10, response: '"Missing Q3 targets by 40%... that would be my problem at the board meeting." Richard pauses. The board angle got his attention. He is calculating.' },
                    precedent: { influence: 30, political: -5,  response: '"Twilio and Stripe... they DID build platforms first. And the AI features came later." Richard is reconsidering. The narrative matters to a visionary.' },
                    coalition: { influence: 15, political: -20, response: '"You organized a coalition before talking to me?" Richard is offended. Visionaries want to lead, not be lobbied. This was the wrong move for a CEO.' }
                }
            },
            {
                id: 4, title: 'The Risk Model Override',
                situation: 'Your ML model, validated on 2 years of data with 94% accuracy, flags a major client portfolio as high-risk. Back-testing shows it would have prevented $12M in losses.',
                hippoName: 'CRO Sandra Williams', hippoPersonality: 'relationship-focused',
                hippoPosition: '"That client has been with us for 15 years. I play golf with their CEO. Models don\'t understand relationships. Override the flag."',
                context: 'Sandra built the relationship book that generates 30% of firm revenue. Her relationships ARE the business moat. Challenging her means challenging the firm\'s core asset.',
                strategyMatrix: {
                    data:      { influence: 25, political: -15, response: '"Your model is a black box. My relationship is a 15-year track record." Sandra dismisses the model but the financial ratios worry her privately.' },
                    risk:      { influence: 30, political: -10, response: '"Regulators scrutinizing overrides... that is new information." Sandra blanches. Regulatory risk is the one thing that overrides relationships in her mind.' },
                    precedent: { influence: 20, political: -5,  response: '"The 2008 crisis comparison is dramatic but... not entirely wrong." Sandra softens. Historical precedent carries weight with someone who values long-term relationships.' },
                    coalition: { influence: 15, political: -8,  response: '"The compliance team agrees? Well, they would, wouldn\'t they?" Sandra is dismissive but the institutional backing makes it harder to override alone.' }
                }
            }
        ],

        strategies: [
            { id: 'data', name: 'Show the Data', icon: 'fa-chart-bar', description: 'Present hard numbers, benchmarks, and statistical evidence.' },
            { id: 'risk', name: 'Appeal to Risk', icon: 'fa-triangle-exclamation', description: 'Highlight what the company stands to lose by ignoring data.' },
            { id: 'precedent', name: 'Cite Precedent', icon: 'fa-book', description: 'Reference industry examples where data-driven decisions won.' },
            { id: 'coalition', name: 'Build Coalition', icon: 'fa-people-group', description: 'Rally allies and present a united front of supporters.' }
        ],

        start() {
            Alpine.store('gamification').trackToolUse('hipposim', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.metrics = { dataInfluence: 0, politicalCapital: 50 };
            this.history = [];
            this.outcome = null;
            this.selectedStrategy = null;
            this.lastResult = null;
            this.strategyUsageCount = {};
            this.loadRound();
        },

        loadRound() {
            if (this.round >= this.scenarios.length) { this.endGame(); return; }
            this.currentScenario = this.scenarios[this.round];
            this.selectedStrategy = null;
            this.lastResult = null;
        },

        makeChoice(strategyId, draw = Math.random) {
            this.selectedStrategy = strategyId;
            const scenario = this.currentScenario;
            const matrix = scenario.strategyMatrix[strategyId];

            // Diminishing returns: same strategy used twice = 50% effectiveness
            this.strategyUsageCount[strategyId] = (this.strategyUsageCount[strategyId] || 0) + 1;
            const usageMultiplier = this.strategyUsageCount[strategyId] > 1 ? 0.5 : 1.0;

            const dice = [Math.floor(draw() * 10), Math.floor(draw() * 6)];
            const influenceGain = Math.round((matrix.influence + dice[0] - 3) * usageMultiplier);
            const politicalCost = Math.round((matrix.political + dice[1] - 3) * usageMultiplier);

            // Round 3+ has higher stakes: political costs are amplified
            const roundMultiplier = this.round >= 2 ? 1.5 : 1.0;
            const adjustedPoliticalCost = Math.round(politicalCost * roundMultiplier);

            this.metrics.dataInfluence = Math.min(100, Math.max(0, this.metrics.dataInfluence + influenceGain));
            this.metrics.politicalCapital = Math.min(100, Math.max(0, this.metrics.politicalCapital + adjustedPoliticalCost));

            let response = matrix.response;
            if (usageMultiplier < 1) {
                response += ` (Diminishing returns: you used this strategy before. ${scenario.hippoName} recognizes the pattern.)`;
            }

            this.lastResult = {
                strategy: this.strategies.find(s => s.id === strategyId).name,
                influenceGain, politicalCost: adjustedPoliticalCost, reaction: response,
                personality: scenario.hippoPersonality,
                diminished: usageMultiplier < 1
            };

            this.history.push({
                round: this.round + 1, scenario: scenario.title, strategy: this.lastResult.strategy,
                influenceGain, politicalCost: adjustedPoliticalCost, dice,
                hippo: scenario.hippoName, personality: scenario.hippoPersonality,
                diminished: usageMultiplier < 1
            });

            // Fail state: PC <= 0 = fired
            if (this.metrics.politicalCapital <= 0) {
                this.outcome = {
                    archetype: 'Career Suicide', summary: 'You burned every bridge in the building. Security is escorting you out.',
                    detail: `Your data was right, but your approach was catastrophic. Being correct means nothing if nobody will listen to you. Political capital is not optional.`,
                    color: 'red'
                };
                this.gameOver = true;
                this._saveStats(false);
                Alpine.store('gamification').trackGameComplete(false);
                return;
            }

            this.round++; // nextRound() ends the game, so the last reaction is shown too
        },

        nextRound() { this.loadRound(); },

        endGame() {
            const di = this.metrics.dataInfluence;
            const pc = this.metrics.politicalCapital;
            let won = false;

            if (di > 70 && pc > 30) {
                this.outcome = { archetype: 'Data Champion', summary: 'You changed minds AND kept your allies. The rarest outcome in corporate life.', detail: `Data Influence: ${di}, Political Capital: ${pc}. You proved that data literacy is about knowing when to push, when to frame as risk, and when to let precedent speak.`, color: 'green' };
                won = true;
            } else if (di >= 40 && di <= 70 && pc > 30) {
                this.outcome = { archetype: 'Political Navigator', summary: 'Everyone likes you, but the data did not fully win.', detail: `Data Influence: ${di}, Political Capital: ${pc}. You played it safe. The HiPPOs still run the show. Sometimes you have to risk comfort for truth.`, color: 'yellow' };
            } else if (di > 70 && pc <= 30) {
                this.outcome = { archetype: 'Pyrrhic Victor', summary: 'The data won, but at what cost? Your influence is spent.', detail: `Data Influence: ${di}, Political Capital: ${pc}. You won these battles but may not survive the next one. Sustainable advocacy requires building coalitions.`, color: 'yellow' };
            } else if (di >= 40) {
                this.outcome = { archetype: 'Pyrrhic Victor', summary: 'The data gained ground, but it used up your political capital.', detail: `Data Influence: ${di}, Political Capital: ${pc}. Some minds moved, but few allies are left for the next round. Sustainable advocacy requires building coalitions.`, color: 'yellow' };
            } else {
                this.outcome = { archetype: 'The Wallflower', summary: 'Neither data nor politics moved. You were present but not impactful.', detail: `Data Influence: ${di}, Political Capital: ${pc}. The HiPPOs barely noticed you. Impact requires both courage and strategy.`, color: 'red' };
            }

            this.gameOver = true;
            this._saveStats(won);
            Alpine.store('gamification').trackGameComplete(won);
        },

        _saveStats(won) {
            if (window.StorageHelpers) {
                const previous = window.StorageHelpers.loadLatest('hippo_battle_stats');
                const stats = { gamesPlayed: 0, wins: 0, archetypes: {}, strategyUse: {} };
                if (previous && typeof previous === 'object' && !Array.isArray(previous)) Object.assign(stats, previous);
                stats.gamesPlayed++;
                if (won) stats.wins++;
                const arch = this.outcome?.archetype || 'Unknown';
                stats.archetypes[arch] = (stats.archetypes[arch] || 0) + 1;
                for (const [k, v] of Object.entries(this.strategyUsageCount)) {
                    stats.strategyUse[k] = (stats.strategyUse[k] || 0) + v;
                }
                window.StorageHelpers.save('hippo_battle_stats', stats);
            }
        },

        restart() { this.active = false; this.gameOver = false; },

        generatePrompt() {
            const historyText = this.history.map(h =>
                `Round ${h.round} (${h.scenario}): Used "${h.strategy}" against ${h.hippo} [${h.personality}]. Influence +${h.influenceGain}, PC ${h.politicalCost >= 0 ? '+' : ''}${h.politicalCost}${h.diminished ? ' (DIMINISHED)' : ''}.`
            ).join('\n');
            return `ACT AS: An Executive Coach for Data Leaders in HiPPO-dominated organizations.

## HIPPO BATTLE SIMULATION RESULTS
- **Archetype:** ${this.outcome?.archetype} - "${this.outcome?.summary}"
- **Data Influence:** ${this.metrics.dataInfluence}/100 | **Political Capital:** ${this.metrics.politicalCapital}/100
- **Strategy Usage:** ${JSON.stringify(this.strategyUsageCount)}

## ROUND-BY-ROUND (4 HiPPO Personalities)
${historyText}

## PERSONALITY ANALYSIS
Each HiPPO had a specific personality: CFO (risk-averse), VP Eng (ego-driven), CEO (visionary), CRO (relationship-focused).

## YOUR MISSION
1. **Strategy-Personality Fit:** Which strategy was best for each personality type? Where did I mismatch?
2. **Diminishing Returns:** I reused strategies. How do I maintain a diverse toolkit in real confrontations?
3. **Round 3 Escalation:** The CEO round had amplified political costs. How should I adapt when stakes increase?
4. **Coalition Building:** When is the coalition strategy effective vs. backfiring? What signals should I read?
5. **Sustainable Advocacy:** How do I build data influence without depleting political capital over a 12-month horizon?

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
