document.addEventListener('alpine:init', () => {
    Alpine.data('agileReadinessComponent', () => ({
        // Tool A — The Agile Data Readiness Assessment (book lines 6395-6558)
        // Pierces "Transformation Theater" with 15 weighted Qs across 3 parts:
        //   Part 1 Data Velocity & Governance (30%) | Part 2 Agile Delivery & Flow (30%) | Part 3 Leadership & Culture (40%)
        // Plus two non-linear modifiers:
        //   Manual Drag — Q9=1 multiplies Delivery score by 0.8 (manual compliance is a friction coefficient)
        //   Safety Veto — Q12 in {1,2} caps the final score at 40 (no Agile Bank without psychological safety)

        loading: false,
        result: null,
        chartInstance: null,
        history: [],

        // Question definitions — wording verbatim from book.
        // Each question: id, part (1-3), text, options[{score, label}].
        questions: [
            // Part 1 — Data Velocity & Governance (Weight 30%)
            { id: 'q1',  part: 1, code: 'Access',      text: 'If a developer needs access to a production-like dataset to test a new feature, how long does it take?', options: [
                { score: 1, label: 'Weeks/Months (Ticket-based).' },
                { score: 3, label: 'Days (Manager approval required).' },
                { score: 5, label: 'Minutes (Self-service via API/Cloud).' }
            ]},
            { id: 'q2',  part: 1, code: 'Quality',     text: 'Who fixes data quality errors (e.g., missing customer emails)?', options: [
                { score: 1, label: 'A central team fixes it downstream (the "Janitor" model).' },
                { score: 3, label: 'We fix it when a report breaks.' },
                { score: 5, label: 'The creating system blocks the error at the source (the "Guardrail" model).' }
            ]},
            { id: 'q3',  part: 1, code: 'Ownership',   text: 'Is "Data Quality" a specific KPI for your Business Product Owners?', options: [
                { score: 1, label: "No, it's IT's problem." },
                { score: 3, label: 'Sort of, but revenue comes first.' },
                { score: 5, label: 'Yes, it directly impacts their bonus / performance review.' }
            ]},
            { id: 'q4',  part: 1, code: 'Architecture',text: 'How do your new digital apps connect to the Core Banking System?', options: [
                { score: 1, label: 'Direct point-to-point connections (Spaghetti).' },
                { score: 3, label: 'Through a heavy middleware bus (ESB).' },
                { score: 5, label: 'Via a managed, reusable API Layer (Lego Blocks).' }
            ]},
            { id: 'q5',  part: 1, code: 'Trust',       text: 'When a report is presented in a Board meeting, how much time is spent debating if the numbers are correct?', options: [
                { score: 1, label: 'Most of the meeting.' },
                { score: 3, label: 'We usually have to "double-check" and email later.' },
                { score: 5, label: 'Zero. We trust the source implicitly (the "Midas" Standard).' }
            ]},

            // Part 2 — Agile Delivery & Flow (Weight 30%)
            { id: 'q6',  part: 2, code: 'Funding',     text: 'How are your software teams funded?', options: [
                { score: 1, label: 'Annual Project Budgets with start/end dates.' },
                { score: 3, label: 'Project budgets with some flexibility.' },
                { score: 5, label: 'Persistent Value Stream funding (Funding the Team, not the Project).' }
            ]},
            { id: 'q7',  part: 2, code: 'Releases',    text: 'How often do you deploy code to production for your core customer channels?', options: [
                { score: 1, label: 'Quarterly (Big Bang releases).' },
                { score: 3, label: 'Monthly.' },
                { score: 5, label: 'Daily / On-Demand.' }
            ]},
            { id: 'q8',  part: 2, code: 'Stop Button', text: 'If a team discovers that a feature isn\'t adding value, can they cancel it immediately without a steering committee meeting?', options: [
                { score: 1, label: 'No, scope is locked in the contract.' },
                { score: 3, label: 'They can, but it requires significant paperwork.' },
                { score: 5, label: 'Yes, the Product Owner decides instantly.' }
            ]},
            // Q9 carries the Manual Drag flag.
            { id: 'q9',  part: 2, code: 'Compliance',  text: 'When does the Compliance / Risk team review the code? (Manual Drag trigger)', options: [
                { score: 1, label: 'The week before go-live (Manual Review). [Drag Penalty applies]' },
                { score: 3, label: 'At the end of every sprint.' },
                { score: 5, label: 'Continuously via automated checks in the pipeline.' }
            ]},
            { id: 'q10', part: 2, code: 'Vendors',     text: 'How are your strategic software partners paid?', options: [
                { score: 1, label: 'Fixed Price / Time & Materials (Mercenaries).' },
                { score: 3, label: 'Retainer based.' },
                { score: 5, label: 'Risk/Reward sharing based on outcomes (Missionaries).' }
            ]},

            // Part 3 — Leadership & Culture (Weight 40%)
            { id: 'q11', part: 3, code: 'Literacy',    text: 'Can your CEO and key Business Heads explain the difference between an API and a Batch File?', options: [
                { score: 1, label: 'No clue.' },
                { score: 3, label: 'They know the buzzwords but not the logic.' },
                { score: 5, label: 'Yes, they understand the architectural implication on the business.' }
            ]},
            // Q12 carries the Safety Veto flag.
            { id: 'q12', part: 3, code: 'Safety',      text: 'What happens when a deployment fails and causes a minor outage? (Safety Veto trigger)', options: [
                { score: 1, label: 'We look for who to blame / Someone gets fired. [Safety Veto applies]' },
                { score: 3, label: 'We fix it, but management is angry.' },
                { score: 5, label: 'We hold a blameless retrospective to fix the process, not the person.' }
            ]},
            { id: 'q13', part: 3, code: 'Decisions',   text: 'How are product roadmap decisions made?', options: [
                { score: 1, label: 'The HIPPO (Highest Paid Person\'s Opinion) decides.' },
                { score: 3, label: 'We use data to support the HIPPO\'s opinion.' },
                { score: 5, label: 'The Data wins. Rank is irrelevant to facts.' }
            ]},
            { id: 'q14', part: 3, code: 'Silos',       text: 'Do "Business" and "IT" sit on different floors (or in different buildings / Zoom calls)?', options: [
                { score: 1, label: 'Yes, distinct cultures ("Them vs. Us").' },
                { score: 3, label: 'We have liaisons who go between groups.' },
                { score: 5, label: 'No, they sit in the same integrated squads (the "Two-Pizza" Rule).' }
            ]},
            { id: 'q15', part: 3, code: 'Talent',      text: 'Does HR hire for "T-Shaped" skills (e.g., a Marketer who knows SQL)?', options: [
                { score: 1, label: 'No, strict functional job descriptions.' },
                { score: 3, label: 'We try, but it\'s hard to find them.' },
                { score: 5, label: 'Yes, we value hybridity over specialization.' }
            ]}
        ],

        // User answers — keyed by question id, value is the selected score (null until answered).
        answers: {
            q1: null, q2: null, q3: null, q4: null, q5: null,
            q6: null, q7: null, q8: null, q9: null, q10: null,
            q11: null, q12: null, q13: null, q14: null, q15: null
        },

        partTitle: {
            1: 'Part 1 — Data Velocity & Governance (Weight 30%)',
            2: 'Part 2 — Agile Delivery & Flow (Weight 30%)',
            3: 'Part 3 — Leadership & Culture (Weight 40%)'
        },
        partSubtitle: {
            1: 'Does your data allow you to move fast, or is it a millstone?',
            2: 'Are you funding "Outputs" (Code) or "Outcomes" (Value)?',
            3: 'Culture eats strategy for breakfast. Do you have Bilingual Executives?'
        },

        init() {
            try { this.history = window.StorageHelpers ? window.StorageHelpers.load('readiness') : []; } catch (_) {}
        },

        questionsForPart(part) {
            return this.questions.filter(q => q.part === part);
        },

        get answeredCount() {
            return Object.values(this.answers).filter(v => v !== null).length;
        },

        get allAnswered() {
            return this.answeredCount === this.questions.length;
        },

        // Subtotal for each Part = sum of the 5 raw scores in that part (max 25).
        partSubtotal(part) {
            return this.questions.filter(q => q.part === part)
                .reduce((sum, q) => sum + (this.answers[q.id] || 0), 0);
        },

        resetAnswers() {
            clearTimeout(this.scoreTimer);
            this.loading = false;
            Object.keys(this.answers).forEach(k => { this.answers[k] = null; });
            this.result = null;
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('readiness', 'radar');
                Alpine.store('gamification')?.trackCalculation('Agile Readiness (Tool A)');
            } catch (_) {}

            if (!this.allAnswered) {
                if (typeof _toast === 'function') _toast(`Answer all 15 questions (${this.answeredCount}/15 done).`, 'warn');
                return;
            }

            clearTimeout(this.scoreTimer);
            const submitted = JSON.stringify(this.answers);
            this.loading = true;
            this.scoreTimer = setTimeout(() => {
                this.loading = false;
                if (submitted === JSON.stringify(this.answers) && this.allAnswered) this.runMath();
            }, 500);
        },

        runMath() {
            const subA = this.partSubtotal(1); // 5..25
            const subB = this.partSubtotal(2); // 5..25
            const subC = this.partSubtotal(3); // 5..25

            // Step 1 — weighted category scores (each lands on 0..30 / 0..30 / 0..40)
            const dataScore     = (subA / 25) * 30;
            const deliveryRaw   = (subB / 25) * 30;
            const cultureScore  = (subC / 25) * 40;

            // Step 2 — Manual Drag: Q9 = 1 → multiply Delivery by 0.8
            const dragApplied   = this.answers.q9 === 1;
            const deliveryScore = dragApplied ? deliveryRaw * 0.8 : deliveryRaw;

            // Step 3 — preliminary total
            const preliminary = dataScore + deliveryScore + cultureScore;

            // Step 4 — Safety Veto: Q12 in {1,2} → cap at 40
            const vetoApplied = this.answers.q12 === 1 || this.answers.q12 === 2;
            const finalScore  = Math.round(vetoApplied ? Math.min(40, preliminary) : preliminary);

            // Verdict bands per book:
            //   0-40   Toxic Zone (Data Swamp)        → Ch.3 Culture + Ch.5 Governance
            //   41-70  Bureaucratic Fortress           → Ch.6 Project to Product + Ch.8 Leadership
            //   71-100 Agile Bank (Market Leader)      → Ch.10 Future Bank
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, nextChapter;
            if (finalScore <= 40) {
                verdictTitle = 'The Toxic Zone (Data Swamp)';
                verdictDesc  = 'You are a traditional bank wrapped in digital clothing. Your "Agile" is likely just "Waterfall with Stand-ups." You are highly vulnerable to disruption because your cost of change is too high and your culture prevents the truth from moving up the chain.';
                nextChapter  = 'Stop buying AI tools. Focus on Chapter 3 (Culture) and Chapter 5 (Governance). You must fix the safety issue before you write another line of code.';
                verdict = 'TOXIC';
                verdictColor = 'text-red-400';
                verdictBg = 'bg-red-500/15 border-red-500/40';
            } else if (finalScore <= 70) {
                verdictTitle = 'The Bureaucratic Fortress (Transitioning)';
                verdictDesc  = 'You have successful pilots (Lighthouses), but the "Clay Layer" of middle management is fighting back. You have the tools, but not the flow. You are stuck in the "Two-Speed Bank" trap.';
                nextChapter  = 'Focus on Chapter 6 (Project to Product) and Chapter 8 (Leadership). You need to break the political gridlock and move from "doing projects" to "funding value streams."';
                verdict = 'TRANSITIONING';
                verdictColor = 'text-amber-400';
                verdictBg = 'bg-amber-500/15 border-amber-500/40';
            } else {
                verdictTitle = 'The Agile Bank (Market Leader)';
                verdictDesc  = 'You have achieved the "Bilingual" state. You treat data as a product and use automation to ensure safety. You are ready to deploy Autonomous Finance and Agentic AI.';
                nextChapter  = 'Focus on Chapter 10 (The Future Bank). Your challenge is no longer internal; it is about dominating the external ecosystem.';
                verdict = 'AGILE BANK';
                verdictColor = 'text-green-400';
                verdictBg = 'bg-green-500/15 border-green-500/40';
            }

            // Lowest-scoring questions → focused remediation list.
            const focus = [...this.questions]
                .map(q => ({ code: q.code, part: q.part, score: this.answers[q.id], text: q.text }))
                .filter(q => q.score <= 2)
                .sort((a, b) => a.score - b.score)
                .slice(0, 5);

            this.result = {
                subA, subB, subC,
                dataScore: Math.round(dataScore * 10) / 10,
                deliveryRaw: Math.round(deliveryRaw * 10) / 10,
                deliveryScore: Math.round(deliveryScore * 10) / 10,
                cultureScore: Math.round(cultureScore * 10) / 10,
                preliminary: Math.round(preliminary * 10) / 10,
                finalScore,
                dragApplied, vetoApplied,
                verdict, verdictTitle, verdictDesc, verdictColor, verdictBg, nextChapter,
                focus,
                radarLabels: ['Data', 'Delivery', 'Culture'],
                radarValues: [
                    Math.round((subA / 25) * 5),
                    Math.round((subB / 25) * 5),
                    Math.round((subC / 25) * 5)
                ],
                radarBenchmark: [4, 4, 4]
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'readinessRadarChart',
                        this.result.radarLabels,
                        this.result.radarValues,
                        this.result.radarBenchmark,
                        this.chartInstance,
                        { max: 5, label: 'Your Readiness', benchmarkLabel: 'Agile Bank Threshold' }
                    );
                }
            });

            try {
                window.StorageHelpers?.save('readiness', {
                    finalScore, verdict,
                    subA, subB, subC,
                    dragApplied, vetoApplied,
                    timestamp: Date.now()
                }, 10);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const focusList = r.focus.length
                ? r.focus.map(f => `- ${f.code} (Part ${f.part}, scored ${f.score}/5): ${f.text}`).join('\n')
                : 'No questions scored ≤ 2 — strong baseline across all dimensions.';

            return `ACT AS: A Bilingual Executive coach reviewing the Agile Data Readiness Assessment (Tool A from "The Bilingual Executive").

## DATA (READINESS DIAGNOSTIC)
- **Final Score**: ${r.finalScore}/100 — ${r.verdictTitle}
- **Subtotals**: Data ${r.subA}/25 (weighted ${r.dataScore}/30) | Delivery ${r.subB}/25 (weighted ${r.deliveryScore}/30${r.dragApplied ? ' — MANUAL DRAG applied 0.8×' : ''}) | Culture ${r.subC}/25 (weighted ${r.cultureScore}/40)
- **Preliminary Total**: ${r.preliminary}/100
- **Modifiers**: ${r.dragApplied ? 'Manual Drag fired (Q9=1, manual compliance review).' : 'No Manual Drag.'} ${r.vetoApplied ? 'SAFETY VETO fired (Q12 ≤ 2, blame culture caps score at 40).' : 'No Safety Veto.'}
- **Verdict**: ${r.verdictTitle}

### Lowest-scoring areas (top 5)
${focusList}

## YOUR MISSION
1. **Honest Read** (3 sentences): Translate this score into business-risk language for the CEO. Don't soften the verdict.
2. **The Veto / Drag Diagnosis**: ${r.vetoApplied ? 'Explain why no agile transformation can succeed without psychological safety, and the single behaviour change required this quarter.' : (r.dragApplied ? 'Explain how the manual-compliance friction coefficient compounds — every 1× velocity gain costs 0.2× drag.' : 'No structural blockers fired — focus on dimension lift.')}
3. **The Highest-ROI Move**: Pick exactly ONE of the focus areas above. Specify the 30-day intervention, the named accountable executive, and the one leading indicator that would prove progress.
4. **Chapter Pointer**: ${r.nextChapter}
5. **Anti-Pattern Watch**: Name the failure mode where this score gets worse over the next 6 months despite "doing the right things."

TONE: Honest, specific, executive-ready. End with: "If we ignore this score for 12 months, here is what gets dismantled first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Readiness prompt copied.', 'success');
            });
        }
    }));
});
