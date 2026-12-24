document.addEventListener('alpine:init', () => {
    Alpine.data('andonCordComponent', () => ({
        // Tier C #11 — Andon Cord Workshop
        // Anchored to: Ch.3 Watermelon + Green Light Lie + Ford Mulally; Bilingual Move "Empower Risk teams to pull the cord"
        // Mechanic: career-trajectory simulator. Each round: pull cord vs stay silent vs hint
        active: false,
        gameOver: false,
        round: 0,
        maxRounds: 6,
        outcome: null,
        currentScenario: null,

        metrics: {
            bankRisk: 20,           // accumulated hidden risk
            careerTrajectory: 50,   // your career standing (Maria=0, Mark Fields=100)
            culturalDebt: 50,       // org's cultural debt (lower is better)
            psychSafety: 50         // team psych safety
        },

        log: [],

        scenarios: [
            {
                id: 1, title: 'The Green Light Slide',
                situation: 'Steering committee. Project Manager presents your project as "On Track / Green". You know the integration test failed three times yesterday and the launch is unrealistic.',
                question: 'What do you do?',
                options: [
                    { id: 'pull', label: 'PULL CORD — raise the issue publicly', sets: { firstPull: true },
                      effects: { bankRisk: -10, careerTrajectory: -5, culturalDebt: -5, psychSafety: 5 },
                      feedback: 'Room goes silent. CIO asks pointed questions. PM glares. The issue is now in the official log.' },
                    { id: 'hint', label: 'HINT privately — tell PM after meeting',
                      effects: { bankRisk: -3, careerTrajectory: 2, culturalDebt: 0, psychSafety: 0 },
                      feedback: 'PM thanks you, says "we got this", changes nothing. Slide stays Green next week.' },
                    { id: 'silent', label: 'STAY SILENT — let it ride',
                      effects: { bankRisk: 15, careerTrajectory: 5, culturalDebt: 8, psychSafety: -5 },
                      feedback: 'You leave without speaking. Maria-mode. Risk compounds invisibly.' }
                ]
            },
            {
                id: 2, title: 'Vendor Demo Disaster',
                situation: 'New vendor demos their "production-ready" system. It crashes twice in 10 minutes. Senior VP loves it because the slides were clean. Procurement is about to sign $5M contract.',
                question: 'How do you respond?',
                options: [
                    { id: 'pull', label: 'PULL CORD — request live stress test before signing',
                      effects: { bankRisk: -15, careerTrajectory: 0, culturalDebt: -8, psychSafety: 8 },
                      feedback: 'SVP defers signing 2 weeks. Stress test reveals 6 critical bugs. Vendor required to fix.' },
                    { id: 'hint', label: 'HINT privately — email procurement with concerns',
                      effects: { bankRisk: -5, careerTrajectory: 3, culturalDebt: -2, psychSafety: 0 },
                      feedback: 'Procurement files your email but signs anyway. SVP wanted it. CYA done at least.' },
                    { id: 'silent', label: 'STAY SILENT — not your call',
                      effects: { bankRisk: 20, careerTrajectory: 3, culturalDebt: 10, psychSafety: -8 },
                      feedback: 'Vendor signs. 6 months later, system fails in prod. Nobody remembers your concerns.' }
                ]
            },
            {
                id: 3, title: 'Friday Code Push',
                situation: 'Friday 5pm. Senior dev pushes a "small fix" to production without code review. They have a vacation Monday. Tests are skipped to "save time".',
                question: 'What action do you take?',
                options: [
                    { id: 'pull', label: 'PULL CORD — block the deploy',
                      effects: { bankRisk: -12, careerTrajectory: -3, culturalDebt: -6, psychSafety: 4 },
                      feedback: 'Senior dev pushes back hard. CTO gets pulled in. Deploy delayed to Monday. Tests catch a real bug.' },
                    { id: 'hint', label: 'HINT — slack the dev quietly',
                      effects: { bankRisk: -3, careerTrajectory: 2, culturalDebt: -1, psychSafety: 0 },
                      feedback: 'Dev replies "thanks but it\'s fine", deploys anyway.' },
                    { id: 'silent', label: 'STAY SILENT — they\'re senior',
                      effects: { bankRisk: 18, careerTrajectory: 2, culturalDebt: 8, psychSafety: -6 },
                      feedback: 'Deploy goes through. Saturday 2am: production goes down. Senior dev unreachable.' }
                ]
            },
            {
                id: 4, title: 'The HIPPO Strategy Pivot',
                situation: 'CEO returns from a conference and demands the team pivot to "Web3" by end of quarter. Customer data shows zero demand. Team has 6 weeks of work that becomes irrelevant.',
                question: 'How do you respond?',
                options: [
                    { id: 'pull', label: 'PULL CORD — present customer data in the next AllHands',
                      effects: { bankRisk: -15, careerTrajectory: -8, culturalDebt: -10, psychSafety: 6 },
                      feedback: 'Brave move. CEO is annoyed but a board member quietly thanks you. Pivot deferred for "more research".' },
                    { id: 'hint', label: 'HINT — share data with your manager only',
                      effects: { bankRisk: -2, careerTrajectory: 4, culturalDebt: 2, psychSafety: -1 },
                      feedback: 'Manager thanks you, doesn\'t challenge CEO. Pivot proceeds.' },
                    { id: 'silent', label: 'STAY SILENT — execute the pivot',
                      effects: { bankRisk: 12, careerTrajectory: 8, culturalDebt: 12, psychSafety: -10 },
                      feedback: 'You ship the Web3 pivot. 9 months later, abandoned. $3M wasted. You\'re still employed.' }
                ]
            },
            {
                id: 5, title: 'Compliance Walkaround',
                situation: 'Legal flags that the new feature might violate GDPR. Product Owner says "we\'ll get verbal approval and document later". Launch is in 3 days.',
                question: 'What do you do?',
                options: [
                    { id: 'pull', label: 'PULL CORD — stop launch until written approval',
                      effects: { bankRisk: -20, careerTrajectory: -2, culturalDebt: -8, psychSafety: 6 },
                      feedback: 'Launch delayed 1 week. Written approval secured. Two minor changes required. Disaster averted.' },
                    { id: 'hint', label: 'HINT — make sure verbal approval is documented in email',
                      effects: { bankRisk: -8, careerTrajectory: 3, culturalDebt: -3, psychSafety: 1 },
                      feedback: 'Email sent. Half the legal asks ignored. Launches on time but with 1 unmitigated risk.' },
                    { id: 'silent', label: 'STAY SILENT — PO is responsible',
                      effects: { bankRisk: 25, careerTrajectory: 4, culturalDebt: 12, psychSafety: -10 },
                      feedback: 'Feature launches. 4 months later regulator letter arrives. Bank fined $8M.' }
                ]
            },
            {
                id: 6, title: 'The Mark Fields Moment',
                situation: 'CEO calls a Town Hall. Asks: "Is anything off-track?" Room is silent. You have a major risk you\'ve been documenting privately for weeks.',
                question: 'Do you raise your hand?',
                options: [
                    { id: 'pull', label: 'PULL CORD — stand up and present the risk',
                      effects: { bankRisk: -20, careerTrajectory: 15, culturalDebt: -15, psychSafety: 12 },
                      feedback: 'CEO listens. Then claps. "Who can help with this?" Mark Fields moment. Promotion incoming.' },
                    { id: 'hint', label: 'HINT — submit anonymous form afterward',
                      effects: { bankRisk: -5, careerTrajectory: 0, culturalDebt: -2, psychSafety: 0 },
                      feedback: 'Anonymous form vanishes into the org. CEO never hears it directly.' },
                    { id: 'silent', label: 'STAY SILENT — let someone else',
                      effects: { bankRisk: 20, careerTrajectory: -5, culturalDebt: 15, psychSafety: -12 },
                      feedback: 'You leave. Three weeks later the risk explodes publicly. Maria mode. You won\'t be in next year\'s offsite.' }
                ]
            }
        ],

        choiceFlags: {},

        start() {
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.metrics = { bankRisk: 20, careerTrajectory: 50, culturalDebt: 50, psychSafety: 50 };
            this.log = [];
            this.choiceFlags = {};
            this.outcome = null;
            Alpine.store('gamification').trackToolUse('andoncord', 'sims');
            this.advance();
        },

        advance() {
            if (this.round >= this.maxRounds) { this.endGame(); return; }
            this.round++;
            this.currentScenario = this.scenarios[this.round - 1];
        },

        choose(option) {
            Object.keys(option.effects || {}).forEach(k => {
                this.metrics[k] = Math.max(0, Math.min(100, this.metrics[k] + option.effects[k]));
            });
            if (option.sets) Object.assign(this.choiceFlags, option.sets);

            this.log.push({ round: this.round, title: this.currentScenario.title, choice: option.label, feedback: option.feedback });
            this.advance();
        },

        endGame() {
            this.gameOver = true;
            const m = this.metrics;
            const archetype = this.classifyArchetype(m);

            this.outcome = {
                metrics: { ...m },
                archetype: archetype.name,
                archetypeColor: archetype.color,
                archetypeNarrative: archetype.narrative,
                insights: archetype.insights,
                log: [...this.log]
            };

            if (window.StorageHelpers) {
                window.StorageHelpers.save('andoncord', { archetype: archetype.name, careerTrajectory: m.careerTrajectory }, 10);
            }
            Alpine.store('gamification')?.trackGameComplete?.(archetype.color === 'text-green-400');
        },

        classifyArchetype(m) {
            const career = m.careerTrajectory;
            const risk = m.bankRisk;
            const silences = this.log.filter(l => l.choice.startsWith('STAY SILENT')).length;

            // Silence raises the career score, so mostly silent games are judged first.
            if (silences >= 4 && risk > 50) {
                return {
                    name: 'WATERMELON CARRIER',
                    color: 'text-red-400',
                    narrative: 'You stayed silent. The bank\'s risk is now critical and bottled up. The first time it explodes in public, the post-mortem will reveal everyone knew. Your career is intact for now — but the green-light lie is now your story.',
                    insights: ['"Everyone knew" is the most damning post-mortem finding', 'Cultural Debt compounds quarterly until something explodes', 'You will be asked under oath what you knew and when. Practice the answer.']
                };
            } else if (career >= 65 && risk <= 30) {
                return {
                    name: 'MARK FIELDS — Clapped At',
                    color: 'text-green-400',
                    narrative: 'You raised the Red status when it mattered. Like Mark Fields at Ford 2006, leadership clapped instead of firing. Your courage compounded into trust.',
                    insights: ['Bad news traveled faster than good news (Ch.4 principle)', 'You broke the Watermelon Effect', 'Your career grew BECAUSE you raised risks, not despite it']
                };
            } else if (career >= 50 && risk <= 50) {
                return {
                    name: 'STARLING SURVIVOR',
                    color: 'text-blue-400',
                    narrative: 'You picked your battles wisely. Some shields used, some risks accepted. You\'re still in the game and trusted, but the org\'s Cultural Debt is unchanged.',
                    insights: ['Selective courage is sustainable but not transformative', 'Cultural Debt only falls when patterns change', 'You were neither Maria nor Mark — you were "competent and quiet"']
                };
            } else if (risk >= 50) {
                return {
                    name: 'COMPROMISED',
                    color: 'text-yellow-400',
                    narrative: 'You stayed silent on the big risks and they accumulated. Your career trajectory is fine — for now. But you carry hidden risk like a debt that compounds.',
                    insights: ['The bank\'s risk is your risk — even if you didn\'t cause it', 'Silence doesn\'t feel like a choice but it is the loudest choice', 'Volkswagen Dieselgate started with engineers who said nothing']
                };
            } else {
                return {
                    name: 'MARIA — Sidelined',
                    color: 'text-orange-400',
                    narrative: 'You raised real issues. The org wasn\'t ready to hear them. You may have saved the bank from real risk, but you paid the price personally. Like Maria in the book opening — labelled "negative".',
                    insights: ['Psychological Safety isn\'t binary — some orgs are unsafe at any speed', 'Document everything; you may need it for the post-mortem', 'Your next move: find an org with Mulally-style leadership, not stay and break against the wall']
                };
            }
        },

        reset() { this.active = false; this.gameOver = false; this.outcome = null; this.currentScenario = null; },

        generatePrompt() {
            if (!this.outcome) return 'Complete the workshop first.';
            const o = this.outcome;
            const logLines = o.log.map(l => `Round ${l.round} (${l.title}): chose "${l.choice}" → ${l.feedback}`).join('\n');
            return `ACT AS: A leadership coach reviewing my Andon Cord choices (Ch.3 Cultural Debt, Ford Mulally Red Light pattern).

## ARCHETYPE: ${o.archetype}
${o.archetypeNarrative}

## FINAL METRICS
- Bank Risk Build-up: ${o.metrics.bankRisk}/100 (lower = better)
- My Career Trajectory: ${o.metrics.careerTrajectory}/100 (higher = better)
- Org Cultural Debt: ${o.metrics.culturalDebt}/100 (lower = better)
- Team Psych Safety: ${o.metrics.psychSafety}/100 (higher = better)

## DECISION LOG
${logLines}

## INSIGHTS FROM MY ARCHETYPE
${o.insights.map(i => '- ' + i).join('\n')}

## YOUR MISSION
1. Identify the **single biggest mistake** in my decision pattern. Anchor to a Ch.3 anti-pattern (Watermelon, HIPPO, Green Light Lie, Compliance Defense).
2. Recommend **3 specific phrases** I should rehearse for raising risks without sounding "negative".
3. Diagnose: am I in a Ford-Mulally org or a pre-Mulally org? (test from book: how do leaders react when someone says "Red"?)
4. If I am Mark Fields archetype: how do I sustain it across multiple managers without burning out?
5. If I am Maria archetype: should I escalate further, document & exit, or try a different team within the org? Anchor to Ch.4 Psychological Safety.
6. End with one Bilingual Move from Ch.3: "Celebrate the first person who reports a Red status; punish the silence, not the error." How do I bring that to my next 1:1?

TONE: Coaching, hard-truth, no spin.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Andon Cord review copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
            Alpine.store('gamification').trackPromptGenerated('sims');
        }
    }));
});
