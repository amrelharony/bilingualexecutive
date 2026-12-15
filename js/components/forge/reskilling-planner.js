document.addEventListener('alpine:init', () => {
    Alpine.data('reskillingPlannerComponent', () => ({
        // OCBC-style Reskilling Program Planner (book lines 4465-4495, Ch.8)
        // OCBC's "Future Smart" benchmark:
        //   - $20M investment
        //   - 29,000 staff retrained
        //   - 1,300+ redeployed (teller → Digital Ambassador / CX Manager)
        //   - Curriculum: Data Storytelling, Human-Centered Design, Cyber Risk Awareness
        //
        // This tool plans a program of similar shape: input current vs target skills mix, output
        // budget + timeline + curriculum + projected redeployment count.

        program: {
            programName:       'Future Smart 2026',
            totalHeadcount:    10000,
            atRiskPct:         30,    // % of staff in roles facing automation
            programDurationMo: 12,
            costPerSeatK:      0.7,   // OCBC: $20M / 29K ≈ $0.7K per head (massive economies of scale; can rise to $5K for deep retrain)
            redeploymentTarget:5     // % of total headcount we COMMIT to redeploying (OCBC = 4.5%)
        },

        // Curriculum — pick which OCBC-style modules to include.
        modules: [
            { id: 'data',      label: 'Data Storytelling',           desc: 'Read/build dashboards, basic SQL, frame data for non-tech.', costMult: 1.0, default: true  },
            { id: 'design',    label: 'Human-Centered Design',       desc: 'Customer journey mapping, design thinking, prototyping.',     costMult: 1.2, default: true  },
            { id: 'cyber',     label: 'Cyber Risk Awareness',        desc: 'Phishing, Zero Trust mindset, regulatory exposure.',           costMult: 0.6, default: true  },
            { id: 'ai',        label: 'AI Literacy (Three-Level)',    desc: 'Predictive vs Generative vs Agentic AI; FACTS framework.',      costMult: 1.4, default: false },
            { id: 'agile',     label: 'Agile Mechanics',              desc: 'Sprints, DoD, retrospectives, value-stream basics.',           costMult: 0.8, default: false },
            { id: 'lowcode',   label: 'Low-Code Engineering',         desc: 'Power Apps / Mendix / Airtable for "Shadow Developers".',      costMult: 1.6, default: false },
            { id: 'finops',    label: 'FinOps Fundamentals',          desc: 'Cloud cost ownership; budget guardrails; cost-aware coding.', costMult: 0.9, default: false },
            { id: 'cx',        label: 'CX Manager Bootcamp',          desc: 'Empathy training, complex problem ownership, escalation.',     costMult: 1.5, default: true  }
        ],

        loading: false,
        calculationTimer: null,
        result: null,

        init() {
            // Default selections from `default: true` modules above.
            this.modules.forEach(m => { m.selected = !!m.default; });
        },

        toggleModule(m) { m.selected = !m.selected; },

        get selectedModules() {
            return this.modules.filter(m => m.selected);
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('reskill', 'forge');
                Alpine.store('gamification')?.trackCalculation('Reskilling Planner');
            } catch (_) {}

            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 400);
        },

        runMath() {
            const p = this.program;
            if (!(p.programDurationMo > 0)) { this.result = null; return; }
            const atRiskHeadcount   = Math.round(p.totalHeadcount * (p.atRiskPct / 100));
            const redeploymentGoal  = Math.round(p.totalHeadcount * (p.redeploymentTarget / 100));
            const seatGap = Math.max(0, redeploymentGoal - atRiskHeadcount);

            // Budget = headcount × $/seat × sum(module cost multipliers)
            const moduleMult = this.selectedModules.reduce((s, m) => s + m.costMult, 0);
            const seatCost   = p.costPerSeatK * Math.max(1, moduleMult / 3); // normalised so 3 modules ≈ baseline
            const totalCostK = Math.round(atRiskHeadcount * seatCost);
            const totalCostM = totalCostK / 1000;

            // Per-OCBC benchmark
            const ocbcBenchmark = { staff: 29000, costM: 20, redeployed: 1300 };
            const costPerHead   = atRiskHeadcount > 0 ? Math.round((totalCostK / atRiskHeadcount) * 100) / 100 : 0;
            const ocbcCostPerHead = (ocbcBenchmark.costM * 1000) / ocbcBenchmark.staff;
            const costRatio     = ocbcCostPerHead > 0 ? Math.round((costPerHead / ocbcCostPerHead) * 10) / 10 : 0;

            // Curriculum hours estimate (each module ≈ 40h baseline × mult)
            const totalHrsPerLearner = this.selectedModules.reduce((s, m) => s + 40 * m.costMult, 0);
            const hrsPerWeek         = Math.round(totalHrsPerLearner / (p.programDurationMo * 4));

            // Verdict
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (this.selectedModules.length === 0) {
                verdict = 'NO MODULES'; verdictColor = 'text-slate-400'; verdictBg = 'bg-slate-500/10';
                verdictTitle = 'Pick at least one curriculum module.'; verdictDesc = ''; action = '';
            } else if (seatGap || !atRiskHeadcount) {
                verdict = 'CHECK TRAINING CAPACITY';
                verdictTitle = seatGap ? seatGap.toLocaleString() + ' more training seats needed.' : 'No learners are funded.';
                verdictDesc = 'The target is ' + redeploymentGoal.toLocaleString() + ' people across the whole workforce. The program funds ' + atRiskHeadcount.toLocaleString() + ' learners.';
                action = 'Review the number of funded seats and the workforce target before making a commitment.';
                verdictColor = 'text-amber-400'; verdictBg = 'bg-amber-500/15 border-amber-500/40';
            } else if (hrsPerWeek > 8) {
                verdict = 'OVERLOADED CURRICULUM';
                verdictTitle = `Overloaded — ${hrsPerWeek} hrs/wk per learner is unsustainable alongside their day job.`;
                verdictDesc  = 'OCBC ran Future Smart at < 4 hrs/wk per learner. Anything above 8 hrs/wk forces drop-out.';
                action       = 'Either extend duration (OCBC = 24 months not 12) or reduce module count.';
                verdictColor = 'text-red-400'; verdictBg = 'bg-red-500/15 border-red-500/40';
            } else if (costRatio > 3) {
                verdict = 'EXPENSIVE';
                verdictTitle = `Costly — ${costRatio}× OCBC's per-head spend.`;
                verdictDesc  = `You are spending $${costPerHead}K per learner versus OCBC's $${ocbcCostPerHead.toFixed(2)}K. Justify with deeper outcomes (e.g. CX Bootcamp + Low-Code).`;
                action       = 'Either negotiate vendor pricing, build modules in-house, or cut the most expensive module.';
                verdictColor = 'text-amber-400'; verdictBg = 'bg-amber-500/15 border-amber-500/40';
            } else {
                verdict = 'OCBC-GRADE';
                verdictTitle = `OCBC-grade reskilling plan — $${totalCostM.toFixed(1)}M for ${atRiskHeadcount} learners.`;
                verdictDesc  = `Per-head cost ($${costPerHead}K) is ${costRatio}× OCBC benchmark. Curriculum load (${hrsPerWeek} hrs/wk) is sustainable.`;
                action       = `Commit to redeploying ${redeploymentGoal} learners into new roles by end of program. Make this the explicit success metric.`;
                verdictColor = 'text-green-400'; verdictBg = 'bg-green-500/15 border-green-500/40';
            }

            this.result = {
                atRiskHeadcount, redeploymentGoal, seatGap, totalCostK, totalCostM,
                costPerHead, costRatio,
                moduleCount: this.selectedModules.length,
                totalHrsPerLearner: Math.round(totalHrsPerLearner), hrsPerWeek,
                ocbcBenchmark,
                verdict, verdictTitle, verdictDesc, action, verdictColor, verdictBg
            };

            try {
                window.StorageHelpers?.save('reskill', {
                    program: { ...p },
                    modules: this.selectedModules.map(m => m.id),
                    totalCostM, atRiskHeadcount, redeploymentGoal,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const moduleList = this.selectedModules.map(m => `- ${m.label}: ${m.desc}`).join('\n');

            return `ACT AS: A Chief People Officer designing a bank-wide reskilling program along the OCBC "Future Smart" pattern (book Ch.8).

## DATA (RESKILLING PROGRAM)
- **Program**: ${this.program.programName}
- **Total headcount**: ${this.program.totalHeadcount}
- **At-risk staff** (in roles facing automation): ${r.atRiskHeadcount} (${this.program.atRiskPct}%)
- **Redeployment target**: ${r.redeploymentGoal} people (${this.program.redeploymentTarget}% of all staff). Additional seats needed: ${r.seatGap}.
- **Duration**: ${this.program.programDurationMo} months
- **Total budget**: $${r.totalCostM.toFixed(1)}M ($${r.costPerHead}K/learner — ${r.costRatio}× OCBC's $${(r.ocbcBenchmark.costM * 1000 / r.ocbcBenchmark.staff).toFixed(2)}K)
- **Curriculum load**: ${r.totalHrsPerLearner} hrs total per learner (${r.hrsPerWeek} hrs/wk)
- **Modules**:
${moduleList}
- **Verdict**: ${r.verdictTitle}

## YOUR MISSION
1. **Honest read** (3 sentences): Will the at-risk staff actually take this program seriously, or will it become "compliance training nobody completes"?
2. **The OCBC parallel**: Briefly explain how OCBC achieved $20M / 29K-staff / 1,300-redeployed. What ONE element from their playbook is your plan missing?
3. **The redeployment commitment**: Compare the workforce target with funded seats and address any shortfall before committing.
4. **The curriculum sequence**: Order the selected modules into a 4-quarter sequence. Which module MUST come first to unlock the others?
5. **Anti-pattern watch**: Name the failure mode where the program "succeeds" (high completion rate) but at month 18 the at-risk staff are still in their old roles.
6. **Comms paragraph**: Draft 80 words for the all-staff announcement that explains the program WITHOUT triggering panic among the staff who weren't selected.

TONE: People-officer realistic, business-grade, dignified about the human cost. End with: "If we cut this budget at mid-year review, here is who quits first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Reskilling prompt copied.', 'success');
            });
        }
    }));
});
