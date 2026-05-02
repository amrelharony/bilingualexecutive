document.addEventListener('alpine:init', () => {
    Alpine.data('labAuditComponent', () => ({
        // Tier C #15 — Innovator's Dilemma Lab Audit
        // Anchored to: Ch.3 "Organ Rejection" / Innovation Lab archetype
        loading: false, result: null, history: [], chartInstance: null,

        lab: {
            reportingLine: 'strategy',     // strategy | marketing | operations | technology
            primaryKpi: 'prototypes',       // prototypes | code_to_prod | revenue | adoption
            integrationRatePct: 8,           // % of prototypes reaching core (1 = "just one mortgage calculator")
            avgTimeToProdMonths: 12,         // months from lab build → core deploy
            sharedTeamWithCore: false,
            corePoApproved: false,
            governanceWaiverActive: true,
            yearsRunning: 3,
            prototypesShipped: 36,
            prototypesInCore: 1
        },

        rl_options: [
            { id: 'strategy',   label: 'Strategy / CEO Office' },
            { id: 'marketing',  label: 'Marketing' },
            { id: 'operations', label: 'Operations' },
            { id: 'technology', label: 'Technology / CTO' }
        ],
        kpi_options: [
            { id: 'prototypes',  label: '# Prototypes built' },
            { id: 'code_to_prod', label: 'Code Deployed to Core' },
            { id: 'revenue',     label: 'Revenue from Lab Code' },
            { id: 'adoption',    label: 'Customer Adoption' }
        ],

        init() { this.history = window.StorageHelpers ? window.StorageHelpers.load('labaudit') : []; },

        calculate() {
            Alpine.store('gamification').trackToolUse('labaudit', 'radar');
            this.loading = true; this.result = null;
            setTimeout(() => {
                const l = this.lab;
                let organRejectionProb = 50;
                const issues = [];
                if (l.reportingLine === 'strategy' || l.reportingLine === 'marketing') { organRejectionProb += 25; issues.push('Reports to non-technical function — Ch.3 anti-pattern'); }
                else if (l.reportingLine === 'operations' || l.reportingLine === 'technology') organRejectionProb -= 20;

                if (l.primaryKpi === 'prototypes') { organRejectionProb += 25; issues.push('KPI is "Number of Prototypes" — book diagnoses this as theatre'); }
                else if (l.primaryKpi === 'code_to_prod') organRejectionProb -= 25;

                if (l.integrationRatePct < 20) { organRejectionProb += 15; issues.push(`Integration rate ${l.integrationRatePct}% confirms Organ Rejection`); }
                if (l.avgTimeToProdMonths > 9) { organRejectionProb += 10; issues.push('Time-to-prod > 9 months means "by the time you ship, the market changed"'); }
                if (!l.sharedTeamWithCore) { organRejectionProb += 8; issues.push('No shared team with core — antibodies will attack on handover'); }
                if (!l.corePoApproved) { organRejectionProb += 8; issues.push('No Core Product Owner approval before lab work — predictable rejection'); }
                if (!l.governanceWaiverActive) { organRejectionProb += 6; issues.push('No governance waiver — lab speed ≠ core speed'); }

                organRejectionProb = Math.max(5, Math.min(95, organRejectionProb));

                let verdict, verdictColor;
                if (organRejectionProb >= 70) { verdict = 'TRANSFORMATION THEATER'; verdictColor = 'text-red-400'; }
                else if (organRejectionProb >= 50) { verdict = 'PARTIAL — Improve Integration'; verdictColor = 'text-orange-400'; }
                else if (organRejectionProb >= 30) { verdict = 'BUILDING TIKKIE'; verdictColor = 'text-yellow-400'; }
                else { verdict = 'TIKKIE-CLASS LAB'; verdictColor = 'text-green-400'; }

                // Reorg recommendation
                const reorg = {
                    newReportingLine: l.reportingLine === 'strategy' || l.reportingLine === 'marketing' ? 'Operations or Technology' : 'Keep current',
                    newKpi: l.primaryKpi === 'prototypes' ? 'Code Deployed to Production (core)' : 'Keep + add Code-Deployed metric',
                    targetIntegrationRate: '60%+ of pilots in core within 6 months',
                    requiredAction: 'Co-locate lab engineers with core product squads for last 30% of any pilot'
                };

                // Tikkie / QuickBiz benchmark
                const benchmarks = {
                    'ABN AMRO Tikkie': '8M users, became Dutch verb',
                    'NAB QuickBiz':    '90-day pilot, $50k loans in minutes',
                    'Goldman Marcus':  '$100B deposits in 5 years',
                    'Your Lab':        l.prototypesInCore + ' core prototypes after ' + l.yearsRunning + 'yrs'
                };

                this.result = { organRejectionProb, verdict, verdictColor, issues, reorg, benchmarks };

                this.$nextTick(() => {
                    if (window.ChartHelpers) {
                        const labels = ['Reports to Tech/Ops', 'KPI = Code-to-Prod', 'Integration Rate', 'Time-to-Prod', 'Shared Team', 'Core PO Approved'];
                        const values = [
                            (l.reportingLine === 'operations' || l.reportingLine === 'technology') ? 9 : 3,
                            l.primaryKpi === 'code_to_prod' ? 9 : (l.primaryKpi === 'adoption' || l.primaryKpi === 'revenue') ? 6 : 2,
                            Math.min(10, l.integrationRatePct / 10),
                            Math.max(0, 10 - (l.avgTimeToProdMonths / 1.5)),
                            l.sharedTeamWithCore ? 9 : 2,
                            l.corePoApproved ? 9 : 2
                        ];
                        const target = [9, 9, 8, 8, 8, 8];
                        this.chartInstance = window.ChartHelpers.renderRadarChart(
                            'labAuditRadar', labels, values, target, this.chartInstance,
                            { max: 10, label: 'Current Lab', benchmarkLabel: 'Tikkie-Grade Lab' }
                        );
                    }
                });

                if (window.StorageHelpers) { window.StorageHelpers.save('labaudit', { organRejectionProb, verdict }, 10); this.history = window.StorageHelpers.load('labaudit'); }
                this.loading = false;
            }, 600);
        },

        generatePrompt() {
            if (!this.result) return 'Run audit first.';
            const r = this.result;
            return `ACT AS: A retired Innovation Lab director (Ch.3 "Organ Rejection" archetype) reviewing my lab.

## DIAGNOSIS
- **Verdict:** ${r.verdict}
- **Organ Rejection Probability:** ${r.organRejectionProb}%
- Lab has run ${this.lab.yearsRunning} years, shipped ${this.lab.prototypesShipped} prototypes, only ${this.lab.prototypesInCore} reached core

## ISSUES IDENTIFIED
${r.issues.map(i => '- ' + i).join('\n') || '- (none — strong lab design)'}

## REORG RECOMMENDATION
- Reporting line: ${r.reorg.newReportingLine}
- Primary KPI: ${r.reorg.newKpi}
- Target integration rate: ${r.reorg.targetIntegrationRate}
- Required action: ${r.reorg.requiredAction}

## BENCHMARKS
${Object.entries(r.benchmarks).map(([k, v]) => `- ${k}: ${v}`).join('\n')}

## YOUR MISSION
1. Reference **ABN AMRO Tikkie** (Ch.7): they built one viral payment app in months and changed bank culture. What single 90-day Lighthouse should this lab attempt to replicate that pattern?
2. Identify **the 3 corporate antibodies** most likely to reject the next prototype (Procurement / Security / Architecture Board / HR / Audit). Draft pre-emptive negotiation strategy.
3. If reporting line is "Strategy" or "Marketing", make the case to the CEO for **moving to Operations** — what changes in budget, KPI, and authority?
4. Translate "Organ Rejection" probability of ${r.organRejectionProb}% into board-ready risk language: what is the 5-year financial impact of continuing the current model?
5. Recommend the **Innovation Lab → Bionic Squad** transition: how to dissolve the Lab over 12 months and embed engineers into core product squads (Ch.6 Insourcing pattern).
6. End with the Bilingual Move from Ch.3: "Innovation is not about ideas; it is about integration." Apply to the next prototype.

TONE: Hard-edged, ex-practitioner, calibrated for CEO + CTO + Innovation Head review.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Lab audit copied.', 'success'));
            Alpine.store('gamification').trackPromptGenerated('radar');
        }
    }));
});
