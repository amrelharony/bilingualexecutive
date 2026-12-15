document.addEventListener('alpine:init', () => {
    Alpine.data('digitalEaglesComponent', () => ({
        // Digital Eagles Ambassador Program Designer (book Ch.8 lines 4835-4859, Barclays 2013)
        // Barclays canonical pattern:
        //   - Branch staff resisted pushing the app (saw it as a job killer)
        //   - Leadership reframed: don\'t sell the app — TEACH customers (esp. elderly) to use it
        //   - 18,000+ staff became voluntary "Digital Eagles"
        //   - Employee engagement soared, digital adoption rose, resistance evaporated
        //
        // This tool plans an equivalent program: pick the staff segment, set the volunteer target,
        // pick teaching skills, project digital-adoption lift + employee-engagement delta.

        program: {
            programName: 'Digital Eagles 2026',
            totalBranchStaff: 8000,
            volunteerTargetPct: 60,    // Barclays achieved >60% volunteer rate
            customerTeachingHrsPerYr: 4,
            elderlyCustomerPct: 35,
            digitalAdoptionBaseline: 42 // % of customer base currently active in app
        },

        // Skills the Digital Eagles will TEACH (not sell). The book is explicit:
        // teaching internet basics, Skype with grandkids, online banking — not pushing the app.
        teachingSkills: [
            { id: 'mobile-basics',  label: 'Mobile / app basics',                desc: 'Help elderly customers set up the app, use FaceID, manage notifications.', engagementLift: 15, default: true  },
            { id: 'video-call',     label: 'Skype / WhatsApp with family',       desc: 'Teach customers to video-call grandkids — life-changing for retirees.',     engagementLift: 25, default: true  },
            { id: 'fraud-spotting', label: 'Spotting scams + phishing',          desc: 'Teach customers to recognise fraud calls and text-message scams.',         engagementLift: 18, default: true  },
            { id: 'budgeting',      label: 'In-app budgeting tools',              desc: 'Walk customers through spending categories, savings goals.',                engagementLift: 12, default: true  },
            { id: 'gov-services',   label: 'Government services online',          desc: 'Help customers use government portals — benefits, tax returns, ID renewal.', engagementLift: 22, default: false },
            { id: 'community-gigs', label: 'Free community classes (libraries, churches)', desc: 'Eagles run weekly drop-in sessions in local community spaces.',     engagementLift: 30, default: false },
            { id: 'small-business', label: 'Small-business digital basics',       desc: 'Help SME owners use accounting + invoicing tools.',                          engagementLift: 14, default: false }
        ],

        // Reframing axes (Barclays\'s key insight)
        reframe: {
            jobKillerNarrative:  4,  // 1=narrative defeated, 5=staff still believe app = redundancy
            voluntaryVsMandatory:5,  // 1=voluntary (Barclays), 5=mandatory KPI (kills the program)
            celebrateStories:    3,  // 1=zero recognition, 5=public stories celebrated weekly
            kpiAlignment:        3   // 1=tied to sales KPIs (kills it), 5=tied to teaching outcomes only
        },

        loading: false,
        calculationTimer: null,
        result: null,

        init() {
            this.teachingSkills.forEach(s => { s.selected = !!s.default; });
        },

        toggleSkill(s) { s.selected = !s.selected; },
        get selectedSkills() { return this.teachingSkills.filter(s => s.selected); },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('eagles', 'forge');
                Alpine.store('gamification')?.trackCalculation('Digital Eagles');
            } catch (_) {}

            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 400);
        },

        runMath() {
            const p = this.program;
            if (!(p.totalBranchStaff > 0)) { this.result = null; return; }
            const targetVolunteers = Math.round(p.totalBranchStaff * (p.volunteerTargetPct / 100));
            const customerHours    = targetVolunteers * p.customerTeachingHrsPerYr;
            const customersTaught  = Math.round(customerHours / 0.75); // ~45 min per customer interaction

            // Reframe quality determines whether you HIT your volunteer target or not.
            // Voluntary, story-celebrated, non-sales-aligned, anti-job-killer = real volunteers.
            // Otherwise: staff comply but don\'t engage, and the volunteer "rate" is mandatory.
            const reframeScore = (
                (6 - this.reframe.jobKillerNarrative) +     // lower is better
                (6 - this.reframe.voluntaryVsMandatory) +   // lower is better
                this.reframe.celebrateStories +              // higher is better
                this.reframe.kpiAlignment                    // higher is better
            ) / 4 * 20; // max 100

            const realVolunteerRate = Math.round(p.volunteerTargetPct * (reframeScore / 100));
            const realVolunteers    = Math.round(p.totalBranchStaff * (realVolunteerRate / 100));

            // Employee engagement lift = sum of selected-skill engagement lifts × reframe quality
            const skillLift  = this.selectedSkills.reduce((s, k) => s + k.engagementLift, 0);
            const engagementLiftPct = Math.round((skillLift * (reframeScore / 100)) / 8);

            // Digital adoption lift among taught customers
            // Each Eagle teaches ~customersTaught/realVolunteers customers; assume 50% adoption lift in taught cohort
            const adoptionLiftAbsolute = Math.round((customersTaught * 0.5) / 1000);  // K customers gaining digital fluency
            const lift = Math.round((customersTaught * 0.5) / (p.totalBranchStaff * 30) * 100);
            const newDigitalAdoptionPct = p.digitalAdoptionBaseline + Math.min(lift, Math.max(0, 95 - p.digitalAdoptionBaseline));

            // Verdict
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (this.selectedSkills.length === 0) {
                verdict = 'NO SKILLS';
                verdictColor = 'text-slate-400'; verdictBg = 'bg-slate-500/10';
                verdictTitle = 'Pick at least one teaching skill.'; verdictDesc = ''; action = '';
            } else if (this.reframe.kpiAlignment <= 2 || this.reframe.voluntaryVsMandatory >= 4) {
                verdict = 'COMPLIANCE FAILURE';
                verdictTitle = 'Compliance Failure — this is selling, not teaching.';
                verdictDesc = `KPI-aligned (${this.reframe.kpiAlignment}/5) and/or mandatory (${this.reframe.voluntaryVsMandatory}/5). Staff will go through the motions but the customer will detect they\'re being sold to. Barclays\'s magic was that they REALLY taught — no app KPI attached.`;
                action = 'Strip every sales target from the program. Tie Eagles to teaching outcomes only (e.g. # community sessions, # customers helped). The book is explicit: "Their job wasn\'t to sell the app."';
                verdictColor = 'text-red-400'; verdictBg = 'bg-red-500/15 border-red-500/40';
            } else if (reframeScore < 50) {
                verdict = 'WEAK REFRAME';
                verdictTitle = `Weak reframe (${Math.round(reframeScore)}/100) — staff will not volunteer at scale.`;
                verdictDesc = `Real volunteer rate likely ${realVolunteerRate}% (target ${p.volunteerTargetPct}%). The job-killer narrative is still alive in the bank.`;
                action = 'Run a series of CEO-led town halls explicitly addressing the redundancy fear. The Barclays trick: position digital fluency as a CAREER GROWTH skill for branch staff, not as the thing replacing them.';
                verdictColor = 'text-amber-400'; verdictBg = 'bg-amber-500/15 border-amber-500/40';
            } else {
                verdict = 'BARCLAYS-GRADE';
                verdictTitle = `Barclays-Grade — projected ${realVolunteers} volunteers teaching ${customersTaught.toLocaleString()} customers/year.`;
                verdictDesc = `Reframe score ${Math.round(reframeScore)}/100. Employee engagement lift +${engagementLiftPct} pp. Projected digital adoption is ${newDigitalAdoptionPct}%.`;
                action = 'Launch with a high-visibility moment: 100 inaugural Eagles named publicly. Run weekly "Eagle of the Week" stories. Track teaching hours as a celebrated metric, never a target.';
                verdictColor = 'text-green-400'; verdictBg = 'bg-green-500/15 border-green-500/40';
            }

            this.result = {
                targetVolunteers, realVolunteerRate, realVolunteers,
                customerHours, customersTaught,
                reframeScore: Math.round(reframeScore),
                engagementLiftPct, adoptionLiftAbsolute,
                newDigitalAdoptionPct, baselineAdoption: p.digitalAdoptionBaseline,
                skillCount: this.selectedSkills.length,
                barclaysBenchmark: { volunteers: 18000, country: 'UK', launched: 2013 },
                verdict, verdictTitle, verdictDesc, action, verdictColor, verdictBg
            };

            try {
                window.StorageHelpers?.save('eagles', {
                    program: { ...p },
                    skills: this.selectedSkills.map(s => s.id),
                    realVolunteers, customersTaught, verdict,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const skillList = this.selectedSkills.map(s => `- ${s.label}: ${s.desc}`).join('\n');
            return `ACT AS: A Head of Branch Operations launching a Digital Eagles ambassador program along the Barclays 2013 pattern (book Ch.8, 18,000+ voluntary Eagles).

## DATA
- **Program**: ${this.program.programName}
- **Total branch staff**: ${this.program.totalBranchStaff}
- **Volunteer target**: ${this.program.volunteerTargetPct}% (${r.targetVolunteers}); realistic rate at current reframe: ${r.realVolunteerRate}% (${r.realVolunteers})
- **Customers taught/year**: ${r.customersTaught.toLocaleString()}
- **Employee engagement lift**: +${r.engagementLiftPct} pp
- **Digital adoption**: ${r.baselineAdoption}% → ${r.newDigitalAdoptionPct}%
- **Reframe score**: ${r.reframeScore}/100
- **Selected teaching skills**:
${skillList}
- **Verdict**: ${r.verdictTitle}

## YOUR MISSION
1. **Honest read** (3 sentences): Will branch staff actually volunteer at this rate, or will HR have to "voluntell" them?
2. **The Barclays reframe**: Briefly explain how Barclays defused the "job killer" narrative by making Eagles into TEACHERS not SELLERS. What ONE behavioural change at HQ proves you mean it?
3. **The KPI temptation**: At month 6, the Sales VP will ask to add a "products sold" metric to Eagle activity. How do you say no? Draft the talking point.
4. **The launch moment**: Design a 90-day launch with a high-visibility inaugural cohort. Who picks the first 100? How are they recognised?
5. **Anti-pattern watch**: Name the failure mode where 6 months in, "Eagle" becomes synonymous with "extra work nobody wants" and volunteer rates collapse.
6. **Customer-impact story**: Draft a 60-word internal newsletter story about ONE customer whose life was changed by an Eagle teaching them video-call. (Use a believable composite, not a real name.)

TONE: People-first, narrative-rich, executive-ready. End with: "If we tie any sales KPI to this program in 2026, here is who quits first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Eagles prompt copied.', 'success');
            });
        }
    }));
});
