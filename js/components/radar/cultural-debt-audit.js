document.addEventListener('alpine:init', () => {
    Alpine.data('culturalDebtAuditComponent', () => ({
        // Cultural Debt Audit (book lines 1674-1720, Ch.3)
        // 5 questions, 1/3/5 scoring (1 = perfectly true / High Debt, 5 = not true at all / Agile Culture).
        // Verdict bands: Toxic Debt (5-15), Transitioning (16-20), Agile Bank (21-25).

        loading: false,
        result: null,
        history: [],

        questions: [
            { id: 'q1', code: 'HIPPO Test',
              text: 'In a strategy meeting, if a Junior Data Analyst presents data that contradicts the SVP\'s gut feeling, who wins?',
              options: [
                  { score: 1, label: 'The SVP wins immediately; the data is ignored.' },
                  { score: 3, label: 'We debate it, but usually defer to rank.' },
                  { score: 5, label: 'The Data wins. Rank is irrelevant to facts.' }
              ]},
            { id: 'q2', code: 'Green Light Test',
              text: 'Think of the last major project that was delayed. When did the status report turn from "Green" (On Track) to "Red" (Crisis)?',
              options: [
                  { score: 1, label: 'The week before the deadline (the Watermelon Effect).' },
                  { score: 3, label: 'A month before.' },
                  { score: 5, label: 'The moment the delay happened (months in advance).' }
              ]},
            { id: 'q3', code: 'Bad News Test',
              text: 'What happens to a messenger who brings bad news (e.g., "We found a security flaw in the new app")?',
              options: [
                  { score: 1, label: 'They are labeled "negative" or "blockers" and sidelined.' },
                  { score: 3, label: 'They are tolerated, but the mood in the room sours.' },
                  { score: 5, label: 'They are thanked. We view finding bugs as a victory, not a failure.' }
              ]},
            { id: 'q4', code: 'Silo Test',
              text: 'If a developer needs a clarification on a compliance rule, what is the process?',
              options: [
                  { score: 1, label: 'File a ticket and wait 2 weeks for a formal response.' },
                  { score: 3, label: 'Schedule a meeting for next week.' },
                  { score: 5, label: 'Walk over to the Compliance Officer sitting in their squad and ask.' }
              ]},
            { id: 'q5', code: 'Innovation Test',
              text: 'How many "failed" experiments did you celebrate last year?',
              options: [
                  { score: 1, label: 'Zero. Failure is not an option here.' },
                  { score: 3, label: 'A few, but we tried to keep them quiet.' },
                  { score: 5, label: 'Many. We actively share "Failure Logs" to learn what didn\'t work.' }
              ]}
        ],

        answers: { q1: null, q2: null, q3: null, q4: null, q5: null },

        init() {
            try { this.history = window.StorageHelpers ? window.StorageHelpers.load('cultural-debt') : []; } catch (_) {}
        },

        get answeredCount() { return Object.values(this.answers).filter(v => v !== null).length; },
        get allAnswered()   { return this.answeredCount === this.questions.length; },

        resetAnswers() {
            clearTimeout(this.scoreTimer);
            this.loading = false;
            Object.keys(this.answers).forEach(k => { this.answers[k] = null; });
            this.result = null;
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('cultural-debt', 'radar');
                Alpine.store('gamification')?.trackCalculation('Cultural Debt Audit');
            } catch (_) {}

            if (!this.allAnswered) {
                if (typeof _toast === 'function') _toast(`Answer all 5 questions (${this.answeredCount}/5 done).`, 'warn');
                return;
            }

            clearTimeout(this.scoreTimer);
            const submitted = JSON.stringify(this.answers);
            this.loading = true;
            this.scoreTimer = setTimeout(() => {
                this.loading = false;
                if (submitted === JSON.stringify(this.answers) && this.allAnswered) this.runMath();
            }, 400);
        },

        runMath() {
            const total = this.questions.reduce((sum, q) => sum + (this.answers[q.id] || 0), 0);

            // Verdict bands per book lines 1710-1717.
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action, refChapter;
            if (total <= 15) {
                verdict = 'TOXIC DEBT';
                verdictTitle = 'Toxic Debt — Culture is the bottleneck.';
                verdictDesc  = 'No amount of technology will save you. You will burn out your best talent within 18 months.';
                action       = 'You need a "Psychological Safety" intervention immediately. Read Ch.4 (Beyond Sprints — Empiricism + Safety) before doing anything else.';
                refChapter   = 'Chapter 4';
                verdictColor = 'text-red-400';
                verdictBg    = 'bg-red-500/15 border-red-500/40';
            } else if (total <= 20) {
                verdict = 'TRANSITIONING';
                verdictTitle = 'Transitioning — pockets of agility, but the Clay Layer is fighting back.';
                verdictDesc  = 'You have islands of safety and data-driven decision making, but middle management is incentivised to protect the old way.';
                action       = 'You need to change the incentives for middle management. Read Ch.8 (The New Leader — Bilingual Compass + Middle-Manager Reinvention).';
                refChapter   = 'Chapter 8';
                verdictColor = 'text-amber-400';
                verdictBg    = 'bg-amber-500/15 border-amber-500/40';
            } else {
                verdict = 'AGILE CULTURE';
                verdictTitle = 'Agile Culture — you have a learning culture. You are ready to scale.';
                verdictDesc  = 'Bad news travels faster than good news. Data wins over rank. Failure is celebrated as learning.';
                action       = 'Scale this culture out via Centres of Excellence and the Franchise Model (Ch.7). Then turn outward to ecosystem dominance (Ch.10).';
                refChapter   = 'Chapter 7';
                verdictColor = 'text-green-400';
                verdictBg    = 'bg-green-500/15 border-green-500/40';
            }

            // Per-question heatmap (which dimensions are toxic vs healthy).
            const breakdown = this.questions.map(q => ({
                code: q.code,
                score: this.answers[q.id],
                color: this.answers[q.id] === 1 ? 'text-red-400' : (this.answers[q.id] === 3 ? 'text-amber-400' : 'text-green-400'),
                bg:    this.answers[q.id] === 1 ? 'bg-red-500/10'  : (this.answers[q.id] === 3 ? 'bg-amber-500/10'  : 'bg-green-500/10')
            }));

            // Worst-scoring dimensions for the focus list.
            const focus = this.questions
                .map(q => ({ code: q.code, score: this.answers[q.id], text: q.text }))
                .filter(q => q.score === 1)
                .map(q => q.code);

            this.result = {
                total, verdict, verdictTitle, verdictDesc, action, refChapter, verdictColor, verdictBg,
                breakdown, focus
            };

            try {
                window.StorageHelpers?.save('cultural-debt', {
                    total, verdict,
                    answers: { ...this.answers },
                    timestamp: Date.now()
                }, 10);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const breakdown = r.breakdown.map(b => `- ${b.code}: ${b.score}/5`).join('\n');
            const focusList = r.focus.length
                ? r.focus.join(', ')
                : '(none — no dimension scored 1)';

            return `ACT AS: An Organisational Psychologist coaching the executive committee of a regulated bank.

## DATA (CULTURAL DEBT AUDIT, book Ch.3)
- **Total**: ${r.total}/25 — ${r.verdict}
- **Per-dimension breakdown**:
${breakdown}
- **Toxic dimensions (scored 1)**: ${focusList}

## YOUR MISSION
1. **Honest mirror** (3 sentences): Translate this audit into the lived experience of a junior employee at this bank — what does their Tuesday morning feel like?
2. **The load-bearing fix**: Of the toxic dimensions above, which ONE — if fixed in the next 90 days — would most quickly unlock the others? Name the specific behavioural change required from the executive committee.
3. **Anti-pattern watch**: Name the failure mode where this score gets WORSE despite well-intentioned interventions (e.g. mandatory "psychological safety training" performed without behaviour change at the top).
4. **Chapter pointer**: ${r.action}

TONE: Honest, specific, executive-ready. No platitudes. End with: "If we don't fix this in 90 days, here is who quits first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Cultural-Debt prompt copied.', 'success');
            });
        }
    }));
});
