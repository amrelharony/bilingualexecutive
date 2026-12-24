document.addEventListener('alpine:init', () => {
    Alpine.data('lighthouseGateComponent', () => ({
        // Tool C — The Lighthouse Selection Checklist (book lines 6617-6677)
        // 10-point Goldilocks-Zone filter in 3 parts:
        //   Part 1 The Value Test (Q1-3) — Does it matter?
        //   Part 2 The Feasibility Test (Q4-6) — Can we build it?
        //   Part 3 The Ecosystem Test (Q7-10) — Can we protect it?
        // Verdict: 10/10 GREEN LIGHT, 8-9 AMBER LIGHT, <8 RED LIGHT.

        candidate: '',
        checks: {
            q1: false, q2: false, q3: false, q4: false, q5: false,
            q6: false, q7: false, q8: false, q9: false, q10: false
        },
        loading: false,
        calculationTimer: null,
        result: null,
        history: [],

        questions: [
            // Part 1 — The Value Test (does it matter?)
            { id: 'q1',  part: 1, code: 'Customer-Facing',
              text: 'Is it customer-facing?',
              rule: 'It must touch a real customer and move real money. Internal tools (HR / Intranet) do not generate the political capital needed to scale.' },
            { id: 'q2',  part: 1, code: 'Burning Pain',
              text: 'Does it solve a "Burning Pain"?',
              rule: 'Is this a problem customers are currently complaining about (e.g. "It takes 3 weeks to get a loan")? You need emotional buy-in from the business.' },
            { id: 'q3',  part: 1, code: 'Unarguable Metric',
              text: 'Is the success metric unarguable?',
              rule: 'Can you define success in hard numbers (e.g. "Time to Cash < 10 minutes")? Avoid vague goals like "Improve engagement."' },

            // Part 2 — The Feasibility Test (can we build it?)
            { id: 'q4',  part: 2, code: 'Decoupled',
              text: 'Is it "Decoupled" from the Core?',
              rule: 'Can we build this without waiting for a change to the Mainframe? (Read data via existing API or extract — don\'t need to rewrite ledger logic.)' },
            { id: 'q5',  part: 2, code: 'Anti-Scope',
              text: 'Is the "Anti-Scope" defined?',
              rule: 'Have we explicitly listed what we are NOT building (e.g. "No mobile app, Web only," or "Existing customers only")?' },
            { id: 'q6',  part: 2, code: '90-Day MVP',
              text: 'Can it be MVP in 90 days?',
              rule: 'If you look at the backlog and think "Maybe 4 months," stop. It must be small enough to ship in one quarter.' },

            // Part 3 — The Ecosystem Test (can we protect it?)
            { id: 'q7',  part: 3, code: 'Two-Pizza Team',
              text: 'Is the "Two-Pizza" team ready?',
              rule: 'Do we have 100% dedicated access to a Product Owner, Tech Lead, and Developers? (No shared resources who are "50% on another project".)' },
            { id: 'q8',  part: 3, code: 'Sandbox Waiver',
              text: 'Do we have a "Sandbox Waiver"?',
              rule: 'Has Risk / Compliance agreed to a specific exemption (e.g. Volume Cap or Manual Fallback) to allow rapid deployment?' },
            { id: 'q9',  part: 3, code: 'Zero Dependencies',
              text: 'Are there ZERO external dependencies?',
              rule: 'If this project relies on Vendor X delivering a patch in Month 2, kill it. The Lighthouse must control its own destiny.' },
            { id: 'q10', part: 3, code: 'Air Cover',
              text: 'Do we have "Air Cover"?',
              rule: 'Is there a C-Level Executive willing to tell the rest of the bank to "back off" and leave the team alone?' }
        ],

        partTitle: {
            1: 'Part 1 — The Value Test',
            2: 'Part 2 — The Feasibility Test',
            3: 'Part 3 — The Ecosystem Test'
        },
        partSubtitle: {
            1: 'Does it matter?',
            2: 'Can we build it?',
            3: 'Can we protect it?'
        },

        init() {
            try { this.history = window.StorageHelpers ? window.StorageHelpers.load('lighthouse-gate') : []; } catch (_) {}
        },

        questionsForPart(part) {
            return this.questions.filter(q => q.part === part);
        },

        get checkedCount() {
            return Object.values(this.checks).filter(Boolean).length;
        },

        partCount(part) {
            return this.questionsForPart(part).filter(q => this.checks[q.id]).length;
        },

        partTotal(part) {
            return this.questionsForPart(part).length;
        },

        resetChecks() {
            window.ForgeRuns?.cancel(this);
            Object.keys(this.checks).forEach(k => { this.checks[k] = false; });
            this.result = null;
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('goldilocks', 'forge');
                Alpine.store('gamification')?.trackCalculation('Lighthouse Gate (Tool C)');
            } catch (_) {}

            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 400);
        },

        runMath() {
            const score = this.checkedCount;
            const failed = this.questions.filter(q => !this.checks[q.id]);

            // Verdict per book lines 6672-6677.
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (score === 10) {
                verdict = 'GREEN LIGHT';
                verdictColor = 'text-green-400';
                verdictBg = 'bg-green-500/15 border-green-500/40';
                verdictTitle = 'GREEN LIGHT — Launch immediately.';
                verdictDesc = 'All 10 Goldilocks checks pass. This candidate sits in the Goldilocks Zone — small enough to ship, big enough to matter, decoupled enough to deliver, and protected enough to survive.';
                action = 'Move directly to charter (Tool: Charter Builder) and bubble setup (Tool: Bubble Kit). Target Demo Day at week 12.';
            } else if (score >= 8) {
                verdict = 'AMBER LIGHT';
                verdictColor = 'text-amber-400';
                verdictBg = 'bg-amber-500/15 border-amber-500/40';
                verdictTitle = 'AMBER LIGHT — Proceed only if missing checks resolve in Week 1.';
                verdictDesc = `${10 - score} check(s) failed. The candidate is close to ready, but the gaps must close in the first sprint or the project becomes a Red Light retroactively.`;
                action = 'Assign owner + due-date to each failed check. Hold a Week-1 gate review. If unresolved, descope or pick a different candidate.';
            } else {
                verdict = 'RED LIGHT';
                verdictColor = 'text-red-400';
                verdictBg = 'bg-red-500/15 border-red-500/40';
                verdictTitle = 'RED LIGHT — This is a trap. The project will fail or be delayed.';
                verdictDesc = `${10 - score} check(s) failed. Pick a smaller or more independent scope. The book is explicit: "If you cannot check all 10 boxes, choose a different project."`;
                action = 'Do not launch. Either (a) redefine scope to pass 10/10, or (b) shelve and pick a different candidate. Common rescue: split into 2 smaller candidates.';
            }

            // Highlight which Part is dragging the score down.
            const parts = [1, 2, 3].map(p => ({
                part: p,
                title: this.partTitle[p],
                pass: this.partCount(p),
                total: this.partTotal(p),
                pct: Math.round((this.partCount(p) / this.partTotal(p)) * 100)
            }));

            // Goldilocks Zone 2×2 placement (book Ch.7 Table 7.1).
            // X-axis = "Mattering" (Value Test pass-rate)
            // Y-axis = "Buildability" (Feasibility + Ecosystem Tests pass-rate)
            // Zones:
            //   Low matter / Low build  = TOO SMALL ("Lunch Menu App" — succeeds but Board won't care)
            //   Low matter / High build = INTERNAL TOOL (works but doesn't generate political capital)
            //   High matter / Low build = TOO DANGEROUS (Core Banking — complexity crushes the new team)
            //   High matter / High build = GOLDILOCKS (the sweet spot)
            const valuePct       = Math.round((this.partCount(1) / this.partTotal(1)) * 100);
            const buildPct       = Math.round(((this.partCount(2) + this.partCount(3)) / (this.partTotal(2) + this.partTotal(3))) * 100);
            let zoneLabel, zoneColor, zoneIcon, zoneDesc;
            if (valuePct >= 67 && buildPct >= 67) {
                zoneLabel = 'GOLDILOCKS';     zoneColor = 'text-green-400';  zoneIcon = 'fa-bullseye';
                zoneDesc  = 'Customer-facing, high-pain, decoupled, protectable. Ship it.';
            } else if (valuePct >= 67 && buildPct < 67) {
                zoneLabel = 'TOO DANGEROUS';  zoneColor = 'text-red-400';    zoneIcon = 'fa-fire';
                zoneDesc  = 'Matters to customers, but you cannot build / protect it cleanly. Complexity will crush the new team. Pick a smaller adjacent scope.';
            } else if (valuePct < 67 && buildPct >= 67) {
                zoneLabel = 'TOO SAFE';       zoneColor = 'text-amber-400';  zoneIcon = 'fa-shield';
                zoneDesc  = 'You can build it easily, but the Board won\'t care. "Internal HR Portal" outcome — succeeds without generating political capital to scale.';
            } else {
                zoneLabel = 'TOO SMALL';      zoneColor = 'text-slate-400';  zoneIcon = 'fa-magnifying-glass-minus';
                zoneDesc  = 'Neither matters enough nor is buildable enough. The book\'s "Lunch Menu App" trap. Pick a different candidate.';
            }
            const goldilocks = { zoneLabel, zoneColor, zoneIcon, zoneDesc, valuePct: Math.round(valuePct), buildPct: Math.round(buildPct) };

            this.result = {
                candidate: this.candidate || '(unnamed candidate)',
                score, failed, parts, goldilocks,
                verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action,
                timestamp: Date.now()
            };

            try {
                window.StorageHelpers?.save('lighthouse-gate', {
                    candidate: this.candidate, score, verdict,
                    failedIds: failed.map(f => f.id),
                    timestamp: Date.now()
                }, 10);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const failedList = r.failed.length
                ? r.failed.map(f => `- ${f.code} (Part ${f.part}): ${f.text}\n  Rule: ${f.rule}`).join('\n')
                : 'No failed checks — full Green Light.';
            const partList = r.parts.map(p => `- ${p.title}: ${p.pass}/${p.total} (${p.pct}%)`).join('\n');

            return `ACT AS: A Transformation Lead reviewing a Lighthouse candidate against Tool C (the Lighthouse Selection Checklist) from "The Bilingual Executive."

## CANDIDATE
${r.candidate}

## SCORE
${r.score}/10 — ${r.verdict}

### Per-part breakdown
${partList}

### Failed checks
${failedList}

## YOUR MISSION
1. **Honest verdict** (2 sentences): Is this candidate worth pursuing as the Lighthouse, or should we kill it now?
2. **Risk-of-each-failed-check** (1 sentence each): For every failed check, name the specific failure mode it predicts (e.g. "no Air Cover → corporate antibodies will block the launch in Month 2").
3. **The Single Most Important Fix**: Of the failed checks, which is the LOAD-BEARING one — the one that, if fixed, unblocks the rest?
4. **Decision**: ${r.action}
5. **Anti-Pattern Watch**: Name the failure mode where this Lighthouse looks fine on paper but turns into a Zombie Project by Month 6.

TONE: Honest, specific, unsentimental. End with: "If we launch with these gaps unresolved, here is what breaks first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Lighthouse-gate prompt copied.', 'success');
            });
        }
    }));
});
