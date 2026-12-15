document.addEventListener('alpine:init', () => {
    Alpine.data('govTightropeComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        metrics: { innovationSpeed: 50, riskControl: 50 },
        history: [],
        outcome: null,
        currentScenario: null,
        lastChoice: null,
        drift: 0,          // Positive = drifting toward light, negative = drifting toward heavy
        driftDirection: null, // 'light' | 'heavy' | null
        consecutiveSame: 0,
        choiceFlags: {},

        scenarios: [
            {
                id: 1, title: 'Cloud Migration Governance',
                situation: 'Engineering wants to migrate core banking to public cloud. Customer financial data, transaction processing, regulatory reporting. Could cut costs 40% and double deployment speed.',
                options: [
                    { id: 'light', label: 'Light Governance', icon: 'fa-feather',
                      description: 'Teams self-certify cloud readiness. No central approval. Trust engineers. Migration starts next sprint.',
                      baseEffects: { innovation: 15, risk: -20 },
                      feedback: 'Migration starts fast. But a developer exposes a staging database with 50,000 customer records. No pre-migration security review. Breach costs $2M.' },
                    { id: 'medium', label: 'Medium Governance', icon: 'fa-scale-balanced',
                      description: 'Lightweight architecture review + security checklist per service. 48-hour SLA. Automated compliance scanning.',
                      baseEffects: { innovation: 5, risk: 5 },
                      reduceDrift: true,
                      feedback: 'Measured pace. Architecture review catches two misconfigured security groups. Teams grumble about 48-hour wait but checklist is clear. Benefits materialize in month two.' },
                    { id: 'heavy', label: 'Heavy Governance', icon: 'fa-shield-halved',
                      description: 'Full governance board approval per service. 6-week assessment with pen testing, data classification, third-party audit, board sign-off.',
                      baseEffects: { innovation: -15, risk: 20 },
                      feedback: 'After 3 months, one non-critical service migrated. Governance board meets monthly with 12-item checklist per service. Two senior devs leave. Cost savings remain theoretical.' }
                ]
            },
            {
                id: 2, title: 'API Strategy for Third Parties',
                situation: 'Product team wants an API marketplace for fintech partners. Exposing internal data to external developers. Significant revenue potential AND attack surface.',
                options: [
                    { id: 'light', label: 'Light Governance', icon: 'fa-feather',
                      description: 'Open API registration. Instant keys. Rate limiting only. Self-service docs.',
                      baseEffects: { innovation: 15, risk: -20 },
                      feedback: '200 developers sign up week one. But a partner leaks API keys on GitHub. Bad actor exfiltrates customer transaction histories. Legal drafts breach notices at 2 AM.' },
                    { id: 'medium', label: 'Medium Governance', icon: 'fa-scale-balanced',
                      description: 'Tiered access. Sandbox is instant. Production requires identity verification + lightweight security review. Automated anomaly monitoring.',
                      baseEffects: { innovation: 5, risk: 5 },
                      reduceDrift: true,
                      feedback: 'Sandbox attracts 150 developers. 40 apply for production. Verification filters 3 suspicious apps. Monitoring catches a scraping attempt. Revenue flows in month three.' },
                    { id: 'heavy', label: 'Heavy Governance', icon: 'fa-shield-halved',
                      description: 'Full partner vetting: legal review, security audit, board approval per integration, quarterly compliance reviews.',
                      baseEffects: { innovation: -15, risk: 20 },
                      feedback: 'After 6 months, 4 partners approved. 30 abandoned the process. Competitor launched open API and captured the ecosystem. Marketplace is a ghost town.' }
                ]
            },
            {
                id: 3, title: 'AI/ML Model Deployment',
                situation: 'Data science built a credit scoring ML model. 35% better accuracy than rules-based. But ML models are black boxes and regulators require explainability.',
                options: [
                    { id: 'light', label: 'Light Governance', icon: 'fa-feather',
                      description: 'Deploy to production. Data science monitors for bias on own schedule. Tell regulators it "works better."',
                      baseEffects: { innovation: 15, risk: -20 },
                      feedback: 'Model goes live, improves approval rates. But regulator spot-check reveals statistical bias against certain zip codes. No governance framework to explain why. Fair lending investigation initiated.' },
                    { id: 'medium', label: 'Medium Governance', icon: 'fa-scale-balanced',
                      description: 'Require bias testing and explainability docs before deploy. Automated drift and fairness monitoring. Quarterly compliance review.',
                      baseEffects: { innovation: 5, risk: 5 },
                      reduceDrift: true,
                      feedback: 'Bias testing reveals zip code correlation before deployment. Team adjusts features. Explainability docs satisfy regulator on first review. Model deploys with 30% improvement and full audit trail.' },
                    { id: 'heavy', label: 'Heavy Governance', icon: 'fa-shield-halved',
                      description: 'Full model risk management. External validation by third-party. Board approval. Annual recertification. Human override for every decision.',
                      baseEffects: { innovation: -15, risk: 20 },
                      feedback: 'External validation takes 4 months, costs $200K. Training data is stale by approval. Human override makes model advisory-only. Data science team requests transfers.' }
                ]
            },
            {
                id: 4, title: 'DevOps & Deployment Frequency',
                situation: 'Team deploys monthly with 3-day change freeze. Want continuous deployment: multiple releases per day. Would 10x deployment frequency.',
                options: [
                    { id: 'light', label: 'Light Governance', icon: 'fa-feather',
                      description: 'Remove all deployment gates. Tests pass in CI, code goes to production. No human approval. Pure CD.',
                      baseEffects: { innovation: 15, risk: -20 },
                      feedback: 'Deploys jump to 15/day. Then a junior dev merges a config that disables admin auth. Automated tests missed it. Panel exposed 4 hours before anyone notices.' },
                    { id: 'medium', label: 'Medium Governance', icon: 'fa-scale-balanced',
                      description: 'Automated deploy with peer review, canary rollout (5% for 30min), auto-rollback on error spikes, lightweight change logs.',
                      baseEffects: { innovation: 5, risk: 5 },
                      reduceDrift: true,
                      feedback: 'Deploys increase to 5/day. Canary catches a memory leak day three. Peer review adds 2 hours but catches 3 bugs/week. Change log satisfies audit automatically.' },
                    { id: 'heavy', label: 'Heavy Governance', icon: 'fa-shield-halved',
                      description: 'Maintain monthly releases. Add Change Advisory Board for every deployment. Security, compliance, business sign-off. 5-day lead time.',
                      baseEffects: { innovation: -15, risk: 20 },
                      feedback: 'CAB reviews 4 changes per session. Backlog of 23 builds up. Critical security patches wait 3 weeks. A vulnerability sits in the queue while attackers exploit it.' }
                ]
            },
            {
                id: 5, title: 'Data Sharing & Analytics Platform',
                getContext(flags) {
                    if (flags.scenario2 === 'light') return 'After the API key leak in Scenario 2, everyone is nervous about data access. The security team has veto power on any new data initiative.';
                    if (flags.scenario2 === 'heavy') return 'The partner vetting bottleneck from Scenario 2 has made teams wary of governance processes. They want to see speed this time.';
                    return 'Business teams want self-service analytics. Every data request currently goes through a 2-week IT ticket process.';
                },
                situation: 'Business teams want self-service analytics. Current 2-week IT ticket process is killing data-driven decisions.',
                options: [
                    { id: 'light', label: 'Light Governance', icon: 'fa-feather',
                      description: 'Direct read access to production databases for all employees. No approval needed.',
                      baseEffects: { innovation: 15, risk: -20 },
                      feedback: '200 employees query in week one. An analyst accidentally runs a full table scan during peak hours, crashing payments for 20 minutes. Another finds unmasked salary data.' },
                    { id: 'medium', label: 'Medium Governance', icon: 'fa-scale-balanced',
                      description: 'Data warehouse replica with automated classification. PII masked by default. Query limits. Role-based access. Self-service within guardrails.',
                      baseEffects: { innovation: 5, risk: 5 },
                      reduceDrift: true,
                      feedback: 'Business teams get data access within hours. Auto-masking handles SSNs and PII. Query governors prevent runaways. Analytics adoption up 400% with zero incidents.' },
                    { id: 'heavy', label: 'Heavy Governance', icon: 'fa-shield-halved',
                      description: 'Maintain IT ticket process. Data Governance Board reviews every report. Classify every element first. ETA: 18 months.',
                      baseEffects: { innovation: -15, risk: 20 },
                      feedback: 'Board classifies 12 elements per meeting. At 4,000 elements, full classification takes 6 years. Business exports data to spreadsheets. Shadow analytics is harder to control.' }
                ]
            },
            {
                id: 6, title: 'Vendor & Open Source Policy',
                situation: 'Developers want to freely adopt open source and SaaS tools. Current 4-week legal/security review per dependency. Approved list 18 months stale. Known vulnerabilities in approved libraries.',
                options: [
                    { id: 'light', label: 'Light Governance', icon: 'fa-feather',
                      description: 'Remove approved list. Developers use anything. Trust their judgment.',
                      baseEffects: { innovation: 15, risk: -20 },
                      feedback: '40 new libraries in a month. Productivity soars. Then SCA reveals 6 critical CVEs, a copyleft license requiring open-sourcing your code, and a SaaS sending telemetry to a sanctioned country.' },
                    { id: 'medium', label: 'Medium Governance', icon: 'fa-scale-balanced',
                      description: 'Automated dependency scanning in CI/CD. Auto-approve permissive licenses with no CVEs. Flag only risky additions. SaaS needs lightweight checklist.',
                      baseEffects: { innovation: 5, risk: 5 },
                      reduceDrift: true,
                      feedback: 'Instant approval for 80% of dependencies. Scanner catches 3 bad licenses and 5 vulnerable libs. Human review reserved for genuinely risky additions: 3 days instead of 4 weeks.' },
                    { id: 'heavy', label: 'Heavy Governance', icon: 'fa-shield-halved',
                      description: 'Expand review to include minor version updates. Full legal, security, architecture review per change. Quarterly approved list refresh.',
                      baseEffects: { innovation: -15, risk: 20 },
                      feedback: 'Review backlog reaches 89 requests. Cannot update libraries even for critical patches because review takes 4 weeks. A zero-day is exploited while update sits in queue. Maximum governance, minimum security.' }
                ]
            }
        ],

        start() {
            Alpine.store('gamification').trackToolUse('govtightrope', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.metrics = { innovationSpeed: 60, riskControl: 60 };
            this.history = [];
            this.outcome = null;
            this.lastChoice = null;
            this.drift = 0;
            this.driftDirection = null;
            this.consecutiveSame = 0;
            this.choiceFlags = {};
            this.loadRound();
        },

        loadRound() {
            if (this.round >= this.scenarios.length) { this.endGame(); return; }
            this.currentScenario = this.scenarios[this.round];
            this.lastChoice = null;
        },

        getScenarioContext() {
            const s = this.currentScenario;
            if (s.getContext) return s.getContext(this.choiceFlags);
            return '';
        },

        makeChoice(optionId) {
            const scenario = this.currentScenario;
            const option = scenario.options.find(o => o.id === optionId);

            // Track for interconnected scenarios
            this.choiceFlags[`scenario${this.round + 1}`] = optionId;

            // Momentum / drift mechanic
            let driftPenalty = 0;
            if (this.driftDirection === optionId && optionId !== 'medium') {
                this.consecutiveSame++;
                this.drift += (optionId === 'light' ? 1 : -1);
            } else if (optionId !== 'medium') {
                // Choosing opposite direction when drifting costs double
                if (this.consecutiveSame >= 2 && this.driftDirection && this.driftDirection !== optionId) {
                    driftPenalty = 1; // Effects are doubled (opposing the drift is harder)
                }
                this.consecutiveSame = 1;
                this.driftDirection = optionId;
                this.drift = (optionId === 'light' ? 1 : -1);
            }

            // Medium reduces drift
            if (option.reduceDrift) {
                this.drift = Math.round(this.drift * 0.5);
                this.consecutiveSame = Math.max(0, this.consecutiveSame - 1);
            } else {
                this.driftDirection = optionId;
            }

            // Apply effects with drift penalty
            let innEff = option.baseEffects.innovation;
            let riskEff = option.baseEffects.risk;
            if (driftPenalty > 0) {
                // Opposing the drift: effects cost double
                if (innEff > 0) innEff = Math.round(innEff * 0.5);
                if (innEff < 0) innEff = Math.round(innEff * 2);
                if (riskEff > 0) riskEff = Math.round(riskEff * 0.5);
                if (riskEff < 0) riskEff = Math.round(riskEff * 2);
            }

            this.metrics.innovationSpeed = Math.max(0, Math.min(100, this.metrics.innovationSpeed + innEff));
            this.metrics.riskControl = Math.max(0, Math.min(100, this.metrics.riskControl + riskEff));

            this.lastChoice = {
                label: option.label, feedback: option.feedback,
                effects: { innovation: innEff, risk: riskEff },
                driftPenalty: driftPenalty > 0, drift: this.drift
            };

            this.history.push({
                round: this.round + 1, scenario: scenario.title, choice: option.label,
                innovationDelta: innEff, riskDelta: riskEff,
                innovationAfter: this.metrics.innovationSpeed, riskAfter: this.metrics.riskControl,
                drift: this.drift, driftPenalty: driftPenalty > 0
            });

            // Game over: either meter drops below 30
            if (this.metrics.innovationSpeed < 30 || this.metrics.riskControl < 30) {
                this.endGame();
                return;
            }
            this.round++;
        },

        nextScenario() { this.loadRound(); },

        endGame() {
            const { innovationSpeed, riskControl } = this.metrics;
            const survived = this.history.length;
            const avg = Math.round((innovationSpeed + riskControl) / 2);
            const score = survived * avg;
            let won = false;

            if (innovationSpeed < 30) {
                this.outcome = {
                    archetype: 'Control Freak', summary: 'Governance strangled innovation. The organization fossilized.',
                    detail: `Innovation dropped to ${innovationSpeed} after ${survived} scenarios. Heavy governance created a compliance fortress where nothing gets built. Excessive controls CREATE risk by preventing timely patches.`,
                    score, survived, color: 'red'
                };
            } else if (riskControl < 30) {
                this.outcome = {
                    archetype: 'Speed Demon', summary: 'Moved fast and broke everything. Regulators are calling.',
                    detail: `Risk Control dropped to ${riskControl} after ${survived} scenarios. Innovation without guardrails is well-funded chaos. Cleanup costs more than governance would have.`,
                    score, survived, color: 'red'
                };
            } else if (survived >= 6 && avg >= 55) {
                this.outcome = {
                    archetype: 'Balanced Leader', summary: 'You walked the tightrope perfectly. Innovation AND control.',
                    detail: `Survived all ${survived} scenarios. Innovation: ${innovationSpeed}, Risk: ${riskControl} (avg: ${avg}). Score: ${score}. Medium governance with automated guardrails lets organizations innovate safely.`,
                    score, survived, color: 'green'
                };
                won = true;
            } else {
                this.outcome = {
                    archetype: 'Tightrope Walker', summary: 'Survived, but barely. Both meters wobbling.',
                    detail: `Survived ${survived} scenarios. Innovation: ${innovationSpeed}, Risk: ${riskControl} (avg: ${avg}). Score: ${score}. Inconsistent governance confuses teams more than a consistent approach.`,
                    score, survived, color: 'yellow'
                };
                won = survived >= 5;
            }

            this.gameOver = true;
            if (window.StorageHelpers) {
                const previous = window.StorageHelpers.loadLatest('gov_tightrope_stats');
                const stats = { gamesPlayed: 0, wins: 0, verdicts: {}, bestScore: 0, avgSurvived: 0 };
                if (previous && typeof previous === 'object' && !Array.isArray(previous)) Object.assign(stats, previous);
                stats.gamesPlayed++;
                if (won) stats.wins++;
                const v = this.outcome.archetype;
                stats.verdicts[v] = (stats.verdicts[v] || 0) + 1;
                stats.bestScore = Math.max(stats.bestScore, score);
                stats.avgSurvived = Math.round(((stats.avgSurvived * (stats.gamesPlayed - 1)) + survived) / stats.gamesPlayed);
                window.StorageHelpers.save('gov_tightrope_stats', stats);
            }
            Alpine.store('gamification').trackGameComplete(won);
        },

        restart() { this.active = false; this.gameOver = false; this.outcome = null; },

        generatePrompt() {
            const historyText = this.history.map(h => {
                let line = `Scenario ${h.round} (${h.scenario}): ${h.choice} | Innovation ${h.innovationDelta >= 0 ? '+' : ''}${h.innovationDelta} (${h.innovationAfter}), Risk ${h.riskDelta >= 0 ? '+' : ''}${h.riskDelta} (${h.riskAfter}) | Drift: ${h.drift}`;
                if (h.driftPenalty) line += ' [DRIFT PENALTY: opposite choice cost double]';
                return line;
            }).join('\n');

            return `ACT AS: A Governance Strategy Advisor for technology organizations.

## GOVERNANCE TIGHTROPE SIMULATION RESULTS
- **Verdict:** ${this.outcome?.archetype} - "${this.outcome?.summary}"
- **Score:** ${this.outcome?.score} (${this.outcome?.survived}/6 scenarios survived)
- **Innovation: ${this.metrics.innovationSpeed}/100 | Risk Control: ${this.metrics.riskControl}/100**
- **Final Drift:** ${this.drift} (${Math.abs(this.drift) > 2 ? 'SIGNIFICANT' : 'minimal'} organizational momentum)

## SCENARIO-BY-SCENARIO (with Drift Mechanic)
${historyText}

## DRIFT ANALYSIS
Choosing the same direction 2+ times builds organizational drift. Opposing drift costs double. Medium governance reduces drift.

## INTERCONNECTIONS
- Scenario 2 (API) choice affected Scenario 5 (Data) context
- Each scenario builds on organizational patterns from previous choices

## YOUR MISSION
1. **Drift Pattern:** My drift reached ${this.drift}. What does organizational momentum mean for governance in practice?
2. **Scenario-Specific:** For each scenario, was my governance level appropriate for the ACTUAL risk involved?
3. **The Medium Path:** Medium governance reduced drift and gave +5/+5. Is medium always the right answer? When is it not?
4. **Adaptive Framework:** How do I build governance that automatically adjusts weight to actual risk level?
5. **Organization Design:** What team structures and processes make balanced governance the default, not the exception?

TONE: Strategic, nuanced. Think McKinsey governance practice meets startup pragmatism.`;
        }
    }));
});
