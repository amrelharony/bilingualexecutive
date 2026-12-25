document.addEventListener('alpine:init', () => {
    Alpine.data('middleManagerReinventionComponent', () => ({
        // Middle-Manager Reinvention Wizard (book lines 4861-4942, Ch.8 "Special Dispatch")
        // Three canonical shifts:
        //   1. Approver       → Designer        (your value moves from sign-off to writing the rules the bots use)
        //   2. Controller     → Blocker-Buster  (your value moves from telling people what to do to clearing rocks)
        //   3. Hoarder        → Connector       (your value moves from protecting your silo to translating between tribes)
        //
        // Companion case study: DBS Bank's RED Program (Rules, E-forms, Disjointed processes)
        // — middle managers are rewarded for KILLING stupid rules, not enforcing them.

        // Self-assessment, 1-5 each. A high timeApproving is the Old Way.
        // A high number on the other four is the New Way.
        snapshot: {
            timeApproving:   3, // % of week spent signing off other people's work
            rulesAuthored:   3, // # of automated rules / playbooks I personally authored last quarter
            blockersRemoved: 3, // # of squad blockers I removed for them last sprint
            translation:     3, // how often I translate Tech ↔ Business in a given week
            redKilled:       3  // # of "stupid rules" I personally got killed last quarter (DBS RED test)
        },

        loading: false,
        calculationTimer: null,
        result: null,

        shifts: [
            {
                id: 'designer',
                title: 'Shift 1 — From "Approver" to "Designer"',
                oldWay: 'Your value came from signing off on things. You checked the spreadsheet for errors. You approved the deployment.',
                newWay: 'Automation will handle the checking. Your value now comes from designing the rules. Who writes the logic for the automated compliance bot? You do.',
                move:   'Stop checking work. Start building the checklists that the robots will use.',
                snapshotKey: 'rulesAuthored',
                snapshotPrompt: 'How many automated rules / runbooks / policy-as-code artifacts did YOU personally author last quarter? (1 = zero, 5 = several per quarter)',
                weekOneAction: 'Pick ONE recurring approval you do every week. Write it as an if-this-then-that rule. Hand the rule to a developer to encode.',
                color: 'text-amber-300'
            },
            {
                id: 'blocker-buster',
                title: 'Shift 2 — From "Controller" to "Blocker-Buster"',
                oldWay: 'You managed people by telling them what to do and ensuring they hit deadlines.',
                newWay: 'The Product Owner tells them what to do. The Team manages the deadline. You remove the rocks in their path. You use your network to get the firewall opened. You use your political capital to get the budget approved.',
                move:   'Ask your team every morning: "What is slowing you down, and how can I kill it?"',
                snapshotKey: 'blockersRemoved',
                snapshotPrompt: 'How many squad blockers did YOU personally remove last sprint? (1 = zero, 5 = several per week)',
                weekOneAction: 'Add a 5-minute "Blocker Round" to your weekly 1:1s. Write down each blocker. By next week, kill at least one of them publicly so the squad sees you did it.',
                color: 'text-cyan-300'
            },
            {
                id: 'connector',
                title: 'Shift 3 — From "Hoarder" to "Connector"',
                oldWay: 'Knowledge was power. You protected your silo.',
                newWay: 'Flow is power. The most valuable managers are the "Bilingual" ones who connect the Tech Squad with the Risk Team.',
                move:   'Stop being the filter; start being the translator.',
                snapshotKey: 'translation',
                snapshotPrompt: 'How often do you actively translate between Tech and Business in a given week? (1 = never, 5 = several times per day)',
                weekOneAction: 'Identify the most-frequently-asked question your team gets from another silo. Write a 1-page Bilingual translation of it. Share it openly.',
                color: 'text-fuchsia-300'
            }
        ],

        init() { },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('mmr', 'forge');
                Alpine.store('gamification')?.trackCalculation('Middle-Manager Reinvention');
            } catch (_) {}

            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 400);
        },

        runMath() {
            const s = this.snapshot;

            // Aggregate New-Way score: each axis 1-5 → total 5-25.
            // We weight DBS-style "rules killed" the same as the three canonical shifts because the book
            // is explicit that incentivising rule-destruction is the load-bearing move.
            // Time spent approving is an Old Way habit, so it counts in reverse.
            const total = (6 - s.timeApproving) + s.rulesAuthored + s.blockersRemoved + s.translation + s.redKilled;

            // Per-shift readiness based on the relevant snapshot axes.
            const designerScore        = Math.round(((6 - s.timeApproving) + s.rulesAuthored) / 2 * 20); // 20-100
            const blockerBusterScore   = s.blockersRemoved * 20;
            const connectorScore       = s.translation * 20;
            const dbsRedScore          = s.redKilled * 20;

            // Verdict bands.
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (total <= 12) {
                verdict = 'GATEKEEPER';
                verdictTitle = 'Gatekeeper — high redundancy risk.';
                verdictDesc  = 'You are running the Old Way playbook. The book is explicit: if you try to protect your job by hoarding information and blocking change, the dam will break.';
                action       = 'Pick the lowest of the three shifts and commit to its Week-One action this week. Do not try all three at once.';
                verdictColor = 'text-red-400';
                verdictBg = 'bg-red-500/15 border-red-500/40';
            } else if (total <= 18) {
                verdict = 'TRANSITIONING';
                verdictTitle = 'Transitioning — partial reinvention in progress.';
                verdictDesc  = 'You are doing some of the new-way moves but the old habits still consume most of your week.';
                action       = 'Run all three Week-One actions in parallel for the next sprint. Track progress in your weekly 1:1.';
                verdictColor = 'text-amber-400';
                verdictBg = 'bg-amber-500/15 border-amber-500/40';
            } else {
                verdict = 'VALUE ENABLER';
                verdictTitle = 'Value Enabler — the canonical reinvented middle manager.';
                verdictDesc  = 'You are the role-model the book describes: rules-author, blocker-buster, translator. The bank needs more of you.';
                action       = 'Mentor a peer through the same audit. Submit your "rules killed" and "blockers removed" numbers as a quarterly KPI.';
                verdictColor = 'text-green-400';
                verdictBg = 'bg-green-500/15 border-green-500/40';
            }

            // Identify weakest shift = where to focus this week.
            const shiftScores = [
                { shift: this.shifts[0], score: designerScore },
                { shift: this.shifts[1], score: blockerBusterScore },
                { shift: this.shifts[2], score: connectorScore }
            ];
            const weakest = shiftScores.reduce((a, b) => a.score <= b.score ? a : b);

            this.result = {
                total, verdict, verdictTitle, verdictDesc, action, verdictColor, verdictBg,
                designerScore, blockerBusterScore, connectorScore, dbsRedScore,
                weakestShift: weakest.shift,
                allShiftScores: shiftScores
            };

            try {
                window.StorageHelpers?.save('mmr', {
                    total, verdict,
                    snapshot: { ...s },
                    timestamp: Date.now()
                }, 10);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const scoreList = r.allShiftScores.map(s => `- ${s.shift.title}: readiness ${s.score}/100`).join('\n');

            return `ACT AS: An executive coach helping a middle manager reinvent themselves per the book's "Special Dispatch to the Frozen Middle" (Ch.8).

## DATA
- **Aggregate New-Way score**: ${r.total}/25 — ${r.verdict}
- **Per-shift readiness**:
${scoreList}
- **DBS RED score** (rules personally killed): ${r.dbsRedScore}/100
- **Weakest shift**: ${r.weakestShift.title}

## YOUR MISSION
1. **Honest mirror** (3 sentences): Reflect this manager's week back to them. What does Monday morning look like in their calendar?
2. **The one-shift focus**: ${r.action}
3. **Week-One action**: Their weakest shift is ${r.weakestShift.title}. The book recommends: ${r.weakestShift.weekOneAction}
4. **The DBS RED parallel**: Briefly explain how DBS Bank flipped middle-manager incentives by rewarding rule-destruction (260M customer hours saved). What ONE rule could this manager kill this quarter?
5. **The career bet**: Make the case that automating themselves out of their current job is the safest career move they can make.

TONE: Mentor-style, direct, behavioural. End with: "If you spend Q1 doing the Old Way, here is who replaces you in Q4."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('MMR prompt copied.', 'success');
            });
        }
    }));
});
