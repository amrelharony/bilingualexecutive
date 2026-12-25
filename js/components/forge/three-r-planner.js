document.addEventListener('alpine:init', () => {
    Alpine.data('threeRPlannerComponent', () => ({
        // The 3 R's Workforce Transition Planner (book lines 6155-6168, Ch.10)
        //   1. RETRAIN  — Best Operations staff (high empathy + institutional knowledge) → Customer Success Managers
        //   2. REDEPLOY — "Shadow Developers" in Finance/Risk (Excel macro builders) → Low-Code Engineers / Data Stewards
        //   3. RELEASE  — Roles that simply cease to exist (manual data entry) → generous transition programs
        //
        // Companion case study: Nordea's "Nora" Robo-Advisor — humans moved UP the value chain to complex life-event planning.

        roles: [],
        loading: false,
        calculationTimer: null,
        result: null,
        nextId: 1,

        // Cost knobs (per FTE per year, in thousands).
        retrainCost:  15,    // typical retrain program: $15K per FTE
        redeployCost: 25,    // low-code training + tooling: $25K per FTE
        releaseCost:  60,    // severance + outplacement: $60K per FTE (12 weeks at avg $50K + benefits)

        roleArchetypes: [
            { name: 'Branch Teller',          empathy: 4, institutional: 4, technical: 1, automatability: 0.85 },
            { name: 'Excel Macro Builder',    empathy: 2, institutional: 5, technical: 4, automatability: 0.80 },
            { name: 'Manual Data Entry Clerk',empathy: 2, institutional: 2, technical: 1, automatability: 0.95 },
            { name: 'Senior Operations Lead', empathy: 5, institutional: 5, technical: 2, automatability: 0.40 },
            { name: 'Risk Analyst (junior)',  empathy: 3, institutional: 3, technical: 4, automatability: 0.65 },
            { name: 'Call Center L1',         empathy: 4, institutional: 2, technical: 2, automatability: 0.80 },
            { name: 'Custom...',              empathy: 3, institutional: 3, technical: 3, automatability: 0.50 }
        ],

        init() {
            try {
                const saved = window.StorageHelpers?.loadLatest('three-r');
                if (saved?.roles?.length) {
                    this.roles = saved.roles.map(r => ({ ...r, id: this.nextId++ }));
                    return;
                }
            } catch (_) {}
            // Seed example
            this.roles = [
                { id: this.nextId++, label: 'Branch Tellers',           archetype: 'Branch Teller',          headcount: 200, empathy: 4, institutional: 4, technical: 1, automatability: 0.85 },
                { id: this.nextId++, label: 'Finance Excel Builders',   archetype: 'Excel Macro Builder',    headcount: 30,  empathy: 2, institutional: 5, technical: 4, automatability: 0.80 },
                { id: this.nextId++, label: 'Manual Data Entry',        archetype: 'Manual Data Entry Clerk',headcount: 50,  empathy: 2, institutional: 2, technical: 1, automatability: 0.95 }
            ];
        },

        addRole() {
            const a = this.roleArchetypes[0];
            this.roles.push({
                id: this.nextId++,
                label: 'New role',
                archetype: a.name,
                headcount: 10,
                empathy: a.empathy,
                institutional: a.institutional,
                technical: a.technical,
                automatability: a.automatability
            });
        },

        removeRole(id) {
            this.roles = this.roles.filter(r => r.id !== id);
        },

        applyArchetype(role) {
            const a = this.roleArchetypes.find(x => x.name === role.archetype);
            if (!a) return;
            role.empathy = a.empathy;
            role.institutional = a.institutional;
            role.technical = a.technical;
            role.automatability = a.automatability;
        },

        // Decision rule per role:
        //   High automatability (>=0.7) AND high empathy+institutional → RETRAIN to Customer Success
        //   Moderate automatability (>=0.6) AND high technical → REDEPLOY to Low-Code / Data Steward
        //   High automatability AND low empathy AND low technical → RELEASE
        //   Low automatability (<0.6) → KEEP (no action needed)
        classifyRole(r) {
            const a  = parseFloat(r.automatability) || 0;
            const e  = parseInt(r.empathy) || 0;
            const i  = parseInt(r.institutional) || 0;
            const t  = parseInt(r.technical) || 0;

            if (a < 0.6) {
                return { decision: 'KEEP', color: 'text-slate-400', bg: 'bg-slate-500/10', desc: 'Role survives the AI shift — humans irreplaceable here.', costPerFte: 0 };
            }
            // High automatability — must reroute.
            if (e >= 4 && i >= 3) {
                return { decision: 'RETRAIN', color: 'text-blue-400', bg: 'bg-blue-500/10', desc: 'High empathy + institutional knowledge → Customer Success Manager (Nordea pattern).', costPerFte: this.retrainCost };
            }
            if (t >= 4) {
                return { decision: 'REDEPLOY', color: 'text-purple-400', bg: 'bg-purple-500/10', desc: '"Shadow Developer" — already builds the macros. Train as Low-Code Engineer / Data Steward.', costPerFte: this.redeployCost };
            }
            return { decision: 'RELEASE', color: 'text-red-400', bg: 'bg-red-500/10', desc: 'Role ceases to exist. Offer a generous transition program — denying this reality serves no one.', costPerFte: this.releaseCost };
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('threer', 'forge');
                Alpine.store('gamification')?.trackCalculation('3 Rs Workforce Planner');
            } catch (_) {}

            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 400);
        },

        runMath() {
            if (this.roles.length === 0) {
                this.result = { error: 'Add at least one role.' };
                this.loading = false;
                return;
            }

            const breakdown = this.roles.map(r => {
                const c = this.classifyRole(r);
                return {
                    label: r.label,
                    archetype: r.archetype,
                    headcount: parseInt(r.headcount) || 0,
                    automatability: r.automatability,
                    decision: c.decision,
                    color: c.color,
                    bg: c.bg,
                    desc: c.desc,
                    costPerFte: c.costPerFte,
                    totalCost: (parseInt(r.headcount) || 0) * c.costPerFte
                };
            });

            const buckets = { RETRAIN: 0, REDEPLOY: 0, RELEASE: 0, KEEP: 0 };
            const costs   = { RETRAIN: 0, REDEPLOY: 0, RELEASE: 0, KEEP: 0 };
            breakdown.forEach(b => {
                buckets[b.decision] += b.headcount;
                costs[b.decision]   += b.totalCost;
            });

            const totalHeadcount = breakdown.reduce((s, b) => s + b.headcount, 0);
            const totalCost      = Object.values(costs).reduce((s, v) => s + v, 0);

            // Honesty test: if RELEASE = 0 across the whole org, the plan is probably dishonest.
            // Real AI shift will eliminate SOME roles. Pretending otherwise is the "Innovation Theater" of HR.
            const releasePct = totalHeadcount > 0 ? Math.round((buckets.RELEASE / totalHeadcount) * 100) : 0;
            const retrainPct = totalHeadcount > 0 ? Math.round((buckets.RETRAIN / totalHeadcount) * 100) : 0;

            // Verdict based on the balance.
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (totalHeadcount === 0) {
                verdict = 'EMPTY'; verdictColor = 'text-slate-400'; verdictBg = 'bg-slate-500/10';
                verdictTitle = 'Add roles to plan'; verdictDesc = ''; action = '';
            } else if (buckets.KEEP === totalHeadcount) {
                verdict = 'NO TRANSITION NEEDED'; verdictColor = 'text-slate-400'; verdictBg = 'bg-slate-500/10 border-slate-500/30';
                verdictTitle = 'No role needs to move.';
                verdictDesc = 'Every role is below 60% automatability, so everyone keeps their job in this plan.';
                action = 'Check the automatability ratings with the people doing the work. Run the plan again when the AI tools change.';
            } else if (releasePct === 0 && totalHeadcount > 50) {
                verdict = 'DISHONEST PLAN'; verdictColor = 'text-amber-400'; verdictBg = 'bg-amber-500/15 border-amber-500/40';
                verdictTitle = 'Dishonest plan — no Releases.';
                verdictDesc = 'For an AI shift of this scale, zero Releases is statistically unlikely. The book is explicit: denying this reality serves no one.';
                action = 'Audit each role marked Retrain or Redeploy — at least 5-10% of high-automatability roles will not have an upskilling path. Be honest about that now.';
            } else if (retrainPct >= 60) {
                verdict = 'BIONIC PIVOT';
                verdictColor = 'text-green-400'; verdictBg = 'bg-green-500/15 border-green-500/40';
                verdictTitle = 'Bionic Pivot — humans moving up the value chain.';
                verdictDesc = `${retrainPct}% of affected staff become Customer Success Managers. This is the Nordea / Nora pattern — automate the commodity work to free humans for the premium work.`;
                action = 'Stand up the Customer Success academy now. The 6-month lead time on retraining means you have to start before the AI deployment, not after.';
            } else if (buckets.RETRAIN + buckets.REDEPLOY === 0) {
                verdict = 'RELEASE ONLY';
                verdictColor = 'text-red-400'; verdictBg = 'bg-red-500/15 border-red-500/40';
                verdictTitle = 'Release only: nobody is retrained or redeployed.';
                verdictDesc = `${buckets.RELEASE} of ${totalHeadcount} people leave and the plan has no upskilling route.`;
                action = 'Look again for people with empathy, bank knowledge or technical skills who could move to a new role before you publish this plan.';
            } else {
                verdict = 'BALANCED 3-R';
                verdictColor = 'text-blue-400'; verdictBg = 'bg-blue-500/15 border-blue-500/40';
                verdictTitle = `Balanced 3-R plan — ${retrainPct}% Retrain, ${releasePct}% Release.`;
                verdictDesc = 'You have a credible mix of upskilling and honest exits. The bank shrinks but stays loved by the staff who stay.';
                action = 'Publish the timeline transparently to the affected staff. The most damaging thing is rumour — name the dates and budget now.';
            }

            this.result = {
                breakdown, buckets, costs,
                totalHeadcount, totalCost,
                releasePct, retrainPct,
                verdict, verdictTitle, verdictDesc, action, verdictColor, verdictBg
            };

            try {
                window.StorageHelpers?.save('three-r', {
                    roles: this.roles.map(r => ({ label: r.label, archetype: r.archetype, headcount: r.headcount, empathy: r.empathy, institutional: r.institutional, technical: r.technical, automatability: r.automatability })),
                    buckets, costs, totalHeadcount, totalCost,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result || this.result.error) return '';
            const r = this.result;
            const breakdown = r.breakdown.map(b => `- ${b.label} (${b.headcount} FTE, ${Math.round(b.automatability * 100)}% automatability) → ${b.decision} (${(b.totalCost/1000).toFixed(0)}M)`).join('\n');

            return `ACT AS: A Chief People Officer presenting the bank's 3 R's Workforce Transition plan (book Ch.10) to the executive committee.

## DATA (3 R's WORKFORCE PLAN)
- **Total affected headcount**: ${r.totalHeadcount}
- **Bucket split**: Retrain ${r.buckets.RETRAIN} · Redeploy ${r.buckets.REDEPLOY} · Release ${r.buckets.RELEASE} · Keep ${r.buckets.KEEP}
- **Total transition cost**: $${(r.totalCost/1000).toFixed(1)}M
- **Verdict**: ${r.verdictTitle}

### Per-role breakdown
${breakdown}

## YOUR MISSION
1. **Honest framing** (3 sentences): How do we communicate this plan to staff WITHOUT triggering a mass exit of the people we want to retain?
2. **The Retrain academy**: For the Retrain bucket, what is the curriculum? Reference the Nordea Nora pattern (humans moved up to life-event planning).
3. **The Redeploy bridge**: For the Redeploy bucket (the "Shadow Developers"), what tools (Power Apps, Mendix, dbt) do they need by month 1?
4. **The Release dignity**: For the Release bucket, propose a transition package that is generous enough to PROTECT the bank's brand among the staff who stay.
5. **Anti-pattern watch**: ${r.verdict === 'DISHONEST PLAN' ? 'The plan currently has zero Releases — the book says this is dishonest. Where are we hiding the bad news?' : 'Name the failure mode where Q1 plan execution drifts back to "everyone keeps their job."'}

TONE: Honest, dignified, business-grade. End with: "If we mishandle this, here is who quits FIRST and tells the story to the press."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('3 R plan prompt copied.', 'success');
            });
        }
    }));
});
