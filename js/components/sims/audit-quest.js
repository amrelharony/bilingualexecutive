// Ch.5 — Audit-vs-velocity trade-off under regulator pressure
document.addEventListener('alpine:init', () => {
    Alpine.data('auditQuestComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        metrics: { budget: 100, auditScore: 50, velocity: 50 },
        history: [],
        outcome: null,
        currentScenario: null,
        lastAction: null,
        automationInvestments: [], // Tracks which turns invested in automation
        auditorPersonality: null,
        surpriseTriggered: false,

        auditorPersonalities: [
            { id: 'strict', label: 'Strict Auditor', threshold: 70, desc: 'Demands comprehensive evidence for every control. No shortcuts accepted. Needs audit score above 70.' },
            { id: 'reasonable', label: 'Reasonable Auditor', threshold: 50, desc: 'Pragmatic and fair. Accepts good-faith efforts with evidence. Needs audit score above 50.' },
            { id: 'lenient', label: 'Lenient Auditor', threshold: 30, desc: 'Focuses on intent and direction. Accepts partial documentation if trajectory is positive. Needs audit score above 30.' }
        ],

        scenarios: [
            {
                turn: 1, title: 'Week 1: The Audit Notice Arrives',
                situation: 'Formal letter: external auditors arrive in 8 weeks. Zero formal documentation. 47-item backlog. CEO expects Q3 deliveries on track.',
                actions: [
                    { id: 'docs', label: 'Write Docs', icon: 'fa-file-lines', description: 'Document change management procedures. Create templates for change requests, approvals, rollback.',
                      effects: { audit: 15, velocity: -10, budget: 0 }, feedback: 'Week spent writing change management docs. Tedious but necessary. Two devs grumble about "bureaucracy" but templates save time later.' },
                    { id: 'ship', label: 'Ship Feature', icon: 'fa-rocket', description: 'Ignore the audit. Ship the payment processing feature the CEO has asked about for 3 weeks.',
                      effects: { audit: -5, velocity: 15, budget: -5 }, feedback: 'Payment feature ships. CEO is happy. But every undocumented deployment is another finding. You are building audit debt.' },
                    { id: 'automate', label: 'Automate Evidence', icon: 'fa-robot', description: 'Invest in CI/CD pipeline that auto-generates deployment logs, approval trails, and change records.',
                      effects: { audit: 10, velocity: 5, budget: -20 }, feedback: 'Pipeline automation built. Costs budget now but generates audit evidence automatically with every future deployment.' }
                ]
            },
            {
                turn: 2, title: 'Week 2: The Risk Register Gap',
                situation: 'No risk register exists. Auditors will demand one. Meanwhile, a competitor just launched a feature you have been planning.',
                actions: [
                    { id: 'docs', label: 'Build Risk Register', icon: 'fa-file-lines', description: 'Create risk register from scratch. Identify and document 20+ risks with mitigation plans.',
                      effects: { audit: 15, velocity: -10, budget: 0 }, feedback: 'Risk register surfaces three risks nobody tracked, including a critical vendor dependency. Painful but valuable.' },
                    { id: 'ship', label: 'Ship Competitor Response', icon: 'fa-rocket', description: 'Rush competitive feature to market. Risk register can wait.',
                      effects: { audit: -5, velocity: 15, budget: -5 }, feedback: 'Feature ships fast. Marketing ecstatic. But rushed deployment skipped review and has no rollback plan. Auditor will find this.' },
                    { id: 'automate', label: 'Risk Dashboard Tool', icon: 'fa-robot', description: 'Purchase GRC tool that auto-populates risk data from your systems.',
                      effects: { audit: 10, velocity: 5, budget: -20 }, feedback: 'GRC tool pulls incident data, vulnerability scans, uptime metrics automatically into risk framework. Living risk register.' }
                ]
            },
            {
                turn: 3, title: 'Week 3: Access Control Chaos',
                situation: '14 people have admin access including 3 who left months ago. Auditor checks access controls day one.',
                actions: [
                    { id: 'docs', label: 'Access Review & Policy', icon: 'fa-file-lines', description: 'Full access review, revoke stale accounts, write access control policy.',
                      effects: { audit: 15, velocity: -10, budget: 0 }, feedback: 'Revoked 6 unnecessary admin accounts. Discovered one ex-employee account accessed last month. Better to find it first.' },
                    { id: 'ship', label: 'Ship Mobile Update', icon: 'fa-rocket', description: 'Critical mobile update ready. Access control is an IT problem.',
                      effects: { audit: -5, velocity: 15, budget: -5 }, feedback: 'Mobile update ships. Downloads up 12%. Ghost accounts still active in production. Auditor will classify as critical finding.' },
                    { id: 'automate', label: 'SSO + Auto-Provisioning', icon: 'fa-robot', description: 'Implement SSO with automatic provisioning/deprovisioning tied to HR system.',
                      effects: { audit: 10, velocity: 5, budget: -20 }, feedback: 'Accounts auto-created on hire, disabled on termination. Gold standard control the auditor wants to see.' }
                ]
            },
            {
                turn: 4, title: 'Week 4: SURPRISE SCOPE CHANGE',
                situation: 'The auditor calls with bad news: regulatory changes have expanded scope. They now need evidence of data governance, privacy controls, AND the original items. Effective immediately, you need +20 more audit score.',
                isSurprise: true,
                actions: [
                    { id: 'docs', label: 'Emergency Documentation', icon: 'fa-file-lines', description: 'All hands on data governance and privacy documentation. Create data classification policy, privacy impact assessments.',
                      effects: { audit: 20, velocity: -15, budget: 0 }, feedback: 'Emergency docs cover the expanded scope. Team is burning out but the privacy policy is comprehensive. Auditor will note the recent creation date.' },
                    { id: 'ship', label: 'Ignore Scope Change', icon: 'fa-rocket', description: 'The scope change is unfair. Focus on features and deal with expanded scope later.',
                      effects: { audit: -10, velocity: 15, budget: -5 }, feedback: 'Features ship but you now have a 20-point audit deficit from scope expansion PLUS the missed requirements. The auditor is not impressed by your velocity.' },
                    { id: 'automate', label: 'Data Classification Scanner', icon: 'fa-robot', description: 'Deploy automated data classification and PII scanning across all databases.',
                      effects: { audit: 15, velocity: 5, budget: -20 }, feedback: 'Scanner identifies PII in 14 databases, auto-classifies 90% of data elements. Generates privacy reports auditor can verify independently.' }
                ]
            },
            {
                turn: 5, title: 'Week 5: Incident Response Void',
                situation: 'Auditor will ask to see your incident response plan and walk through last three incidents. No formal plan exists.',
                actions: [
                    { id: 'docs', label: 'Write IR Playbook', icon: 'fa-file-lines', description: 'Create formal incident response playbook with severity classification, escalation, communication templates.',
                      effects: { audit: 15, velocity: -10, budget: 0 }, feedback: 'IR playbook is solid. Retroactively documented last three incidents. Not ideal but shows the auditor you have a process now.' },
                    { id: 'ship', label: 'Ship Analytics Dashboard', icon: 'fa-rocket', description: 'Executive team wants a real-time dashboard for the board meeting.',
                      effects: { audit: -5, velocity: 15, budget: -5 }, feedback: 'Dashboard looks beautiful. CEO uses it in board presentation. But next incident during audit, team scrambles without a playbook.' },
                    { id: 'automate', label: 'PagerDuty + Auto-Runbooks', icon: 'fa-robot', description: 'Implement PagerDuty with automated on-call, escalation, and runbook automation.',
                      effects: { audit: 10, velocity: 5, budget: -20 }, feedback: 'PagerDuty live with automated escalation. Next incident handled in 12 minutes with documented timeline. Auditor nods approvingly.' }
                ]
            },
            {
                turn: 6, title: 'Week 6: Vendor Management Gap',
                situation: '8 third-party SaaS vendors, zero assessments, no contracts review, no business continuity plans.',
                actions: [
                    { id: 'docs', label: 'Vendor Assessment Pack', icon: 'fa-file-lines', description: 'Create vendor inventory, risk assessments, and business continuity plans.',
                      effects: { audit: 15, velocity: -10, budget: 0 }, feedback: 'Assessment reveals 2 vendors with no SLA and 1 storing data in non-compliant region. Better to find now than during audit.' },
                    { id: 'ship', label: 'Ship Integration', icon: 'fa-rocket', description: 'Key enterprise client needs API integration by month end. $400K ARR deal.',
                      effects: { audit: -5, velocity: 15, budget: -5 }, feedback: 'Integration ships, $400K deal closes. But adds a 9th unassessed vendor. Auditor will notice.' },
                    { id: 'automate', label: 'Vendor Management Platform', icon: 'fa-robot', description: 'Vendor management platform with continuous security posture monitoring.',
                      effects: { audit: 10, velocity: 5, budget: -20 }, feedback: 'Platform auto-populates vendor risk scores, monitors for breaches, generates audit-ready reports with one click.' }
                ]
            },
            {
                turn: 7, title: 'Week 7: The Board Pressure',
                situation: 'One week before audit. Board wants strong audit result AND proof velocity did not drop. Team is exhausted.',
                actions: [
                    { id: 'docs', label: 'Final Documentation Sprint', icon: 'fa-file-lines', description: 'All hands on docs. Fill every gap. Create master evidence package.',
                      effects: { audit: 15, velocity: -10, budget: 0 }, feedback: 'Evidence package has 40+ documents by control area. But team shipped nothing this week and velocity chart shows it.' },
                    { id: 'ship', label: 'Feature Sprint', icon: 'fa-rocket', description: 'Ship as many features as possible to prove velocity.',
                      effects: { audit: -5, velocity: 15, budget: -5 }, feedback: 'Four features ship. But last-minute deployments have the least documentation. Auditor focuses on most recent changes.' },
                    { id: 'automate', label: 'Audit Report Generator', icon: 'fa-robot', description: 'Build script aggregating all automated evidence into formatted audit package.',
                      effects: { audit: 10, velocity: 5, budget: -20 }, feedback: 'Automated report pulls deployment logs, test results, access reviews, incident reports into single package.' }
                ]
            },
            {
                turn: 8, title: 'Week 8: Audit Day',
                situation: 'Auditors are in the building. They ask for a walkthrough of your development lifecycle. Last chance.',
                actions: [
                    { id: 'docs', label: 'Polish & Present', icon: 'fa-file-lines', description: 'Organize and polish all documentation. Present a confident narrative.',
                      effects: { audit: 15, velocity: -10, budget: 0 }, feedback: 'Presentation is professional. Documentation organized by control domain. Auditors note some policies are recent, but content is solid.' },
                    { id: 'ship', label: 'Business As Usual', icon: 'fa-rocket', description: 'Show auditors a team that ships. Deploy in front of them.',
                      effects: { audit: -5, velocity: 15, budget: -5 }, feedback: 'Live deployment impresses initially, until they ask for change request documentation and you fumble through Slack messages.' },
                    { id: 'automate', label: 'Live Demo of Controls', icon: 'fa-robot', description: 'Walk auditors through automated controls: CI/CD, tests, access management, monitoring.',
                      effects: { audit: 10, velocity: 5, budget: -20 }, feedback: 'Auditors genuinely impressed. Automated evidence is harder to fabricate and easier to verify. If automation was consistent, this is a masterclass.' }
                ]
            }
        ],

        getCompoundVelocityBoost() {
            // Each automation investment from turn N gives +5 velocity on later turns that ship or document
            let boost = 0;
            for (const investTurn of this.automationInvestments) {
                boost += 5; // Each past investment compounds
            }
            return boost;
        },

        start() {
            Alpine.store('gamification').trackToolUse('auditgame', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.metrics = { auditScore: 0, velocity: 0, budget: 100 };
            this.history = [];
            this.outcome = null;
            this.lastAction = null;
            this.automationInvestments = [];
            this.surpriseTriggered = false;

            // Randomly assign auditor personality
            this.auditorPersonality = this.auditorPersonalities[Math.floor(Math.random() * 3)];
            this.loadRound();
        },

        loadRound() {
            if (this.round >= this.scenarios.length) { this.endGame(); return; }
            this.currentScenario = this.scenarios[this.round];
            this.lastAction = null;
            // The scope change raises the bar for the rest of the game
            if (this.currentScenario.isSurprise && !this.surpriseTriggered) {
                this.surpriseTriggered = true;
                this.auditorPersonality = { ...this.auditorPersonality, threshold: this.auditorPersonality.threshold + 20 };
            }
        },

        canAfford(action) {
            return this.metrics.budget + action.effects.budget >= 0;
        },

        makeChoice(actionId) {
            const scenario = this.currentScenario;
            const action = scenario.actions.find(a => a.id === actionId);
            if (!this.canAfford(action)) return;

            // Compound velocity boost from past automation investments
            const compoundBoost = (actionId !== 'automate') ? this.getCompoundVelocityBoost() : 0;
            const velocityEffect = action.effects.velocity + compoundBoost;

            // Track automation investments for compounding
            if (actionId === 'automate') {
                this.automationInvestments.push(this.round + 1);
            }

            this.metrics.auditScore = Math.max(0, Math.min(100, this.metrics.auditScore + action.effects.audit));
            this.metrics.velocity = Math.max(0, Math.min(100, this.metrics.velocity + velocityEffect));
            this.metrics.budget = Math.max(0, Math.min(100, this.metrics.budget + action.effects.budget));

            this.lastAction = {
                label: action.label, feedback: action.feedback,
                effects: { audit: action.effects.audit, velocity: velocityEffect, budget: action.effects.budget },
                compoundBoost, isSurprise: scenario.isSurprise || false
            };

            this.history.push({
                turn: this.round + 1, title: scenario.title, action: action.label,
                auditDelta: action.effects.audit, velocityDelta: velocityEffect,
                budgetDelta: action.effects.budget, compoundBoost,
                surprise: scenario.isSurprise || false
            });

            this.round++;
        },

        nextTurn() { this.loadRound(); },

        endGame() {
            const { auditScore, velocity, budget } = this.metrics;
            const composite = Math.round((auditScore * velocity) / 100);
            const threshold = this.auditorPersonality.threshold;
            const passedAudit = auditScore >= threshold;

            let won = false;
            const autoCount = this.automationInvestments.length;
            const totalCompound = this.history.reduce((sum, h) => sum + h.compoundBoost, 0);

            if (passedAudit && composite >= 50) {
                this.outcome = {
                    archetype: 'Balanced', summary: 'Audit-ready AND still shipping. The golden path.',
                    detail: `Composite: ${composite}. Audit: ${auditScore} (threshold: ${threshold} for ${this.auditorPersonality.label}). Velocity: ${velocity}. Budget: ${budget}. Automation investments: ${autoCount} (compound value: +${totalCompound} total velocity). Governance and delivery proven compatible.`,
                    color: 'green'
                };
                won = true;
            } else if (passedAudit && velocity < 40) {
                this.outcome = {
                    archetype: 'Bureaucrat', summary: 'Audit-perfect, delivery-zero. Documented everything, shipped nothing.',
                    detail: `Composite: ${composite}. Audit: ${auditScore} vs threshold ${threshold}. Velocity: ${velocity}. Documentation without delivery is expensive paperwork.`,
                    color: 'yellow'
                };
            } else if (!passedAudit && velocity >= 70) {
                this.outcome = {
                    archetype: 'Velocity Junkie', summary: `Shipped fast, failed the ${this.auditorPersonality.label}. Twelve critical findings.`,
                    detail: `Composite: ${composite}. Audit: ${auditScore} (needed ${threshold} for ${this.auditorPersonality.label}). Velocity: ${velocity}. Speed without controls is well-documented recklessness.`,
                    color: 'red'
                };
            } else if (autoCount >= 4) {
                this.outcome = {
                    archetype: 'Automation Hero', summary: 'You automated your way to governance. Smart investment.',
                    detail: `Composite: ${composite}. ${autoCount} automation investments generating +${totalCompound} compound velocity. ${passedAudit ? 'Passed' : 'Failed'} the ${this.auditorPersonality.label} (${auditScore} vs ${threshold}). Automation is the only strategy that improves both audit AND velocity.`,
                    color: passedAudit ? 'green' : 'yellow'
                };
                won = passedAudit;
            } else {
                this.outcome = {
                    archetype: 'Mixed Bag', summary: 'Neither fully compliant nor fully productive.',
                    detail: `Composite: ${composite}. Audit: ${auditScore} vs threshold ${threshold}. Velocity: ${velocity}. Budget: ${budget}. A scattered approach that optimized neither dimension.`,
                    color: 'yellow'
                };
            }

            this.gameOver = true;
            if (window.StorageHelpers) {
                const previous = window.StorageHelpers.loadLatest('audit_quest_stats');
                const stats = { gamesPlayed: 0, wins: 0, archetypes: {}, bestComposite: 0, auditorsFaced: {} };
                if (previous && typeof previous === 'object' && !Array.isArray(previous)) Object.assign(stats, previous);
                stats.gamesPlayed++;
                if (won) stats.wins++;
                stats.archetypes[this.outcome.archetype] = (stats.archetypes[this.outcome.archetype] || 0) + 1;
                stats.bestComposite = Math.max(stats.bestComposite, composite);
                stats.auditorsFaced[this.auditorPersonality.id] = (stats.auditorsFaced[this.auditorPersonality.id] || 0) + 1;
                window.StorageHelpers.save('audit_quest_stats', stats);
            }
            Alpine.store('gamification').trackGameComplete(won);
        },

        restart() { this.active = false; this.gameOver = false; this.outcome = null; },

        generatePrompt() {
            const historyText = this.history.map(h => {
                let line = `Turn ${h.turn} (${h.title}): "${h.action}" | Audit ${h.auditDelta >= 0 ? '+' : ''}${h.auditDelta}, Velocity ${h.velocityDelta >= 0 ? '+' : ''}${h.velocityDelta} (compound: +${h.compoundBoost}), Budget ${h.budgetDelta >= 0 ? '+' : ''}${h.budgetDelta}`;
                if (h.surprise) line += ' [SURPRISE SCOPE CHANGE]';
                return line;
            }).join('\n');

            const totalCompound = this.history.reduce((sum, h) => sum + h.compoundBoost, 0);

            return `ACT AS: A Technology Governance and Audit Preparation Consultant.

## AUDIT QUEST SIMULATION RESULTS
- **Archetype:** ${this.outcome?.archetype} - "${this.outcome?.summary}"
- **Auditor Personality:** ${this.auditorPersonality.label} (threshold: ${this.auditorPersonality.threshold})
- **Composite Score:** ${Math.round((this.metrics.auditScore * this.metrics.velocity) / 100)}
- **Audit: ${this.metrics.auditScore}/100 | Velocity: ${this.metrics.velocity}/100 | Budget: ${this.metrics.budget}/100**
- **Automation Investments:** Turns ${this.automationInvestments.join(', ') || 'none'} (compound value: +${totalCompound} velocity)

## TURN-BY-TURN
${historyText}

## COMPOUNDING ANALYSIS
Each automation investment gave +5 velocity to every later turn that was not another automation. Total compound benefit: +${totalCompound}.

## YOUR MISSION
1. **Auditor Strategy:** I faced a ${this.auditorPersonality.label}. How should strategy differ for strict vs lenient auditors?
2. **Compound Math:** My automation investments compounded ${totalCompound} velocity. When is the optimal turn to invest?
3. **Surprise Response:** Turn 4 was a scope change (+20 needed). How should I prepare for scope changes in real audits?
4. **Budget Allocation:** Budget tracked separately (automation costs -20). Was my spending pattern optimal?
5. **Real-World Playbook:** Design an 8-week audit preparation plan based on my mistakes.

TONE: Practical, governance-focused. Think Big 4 audit partner mentoring a startup CTO.`;
        }
    }));
});
