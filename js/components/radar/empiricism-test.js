document.addEventListener('alpine:init', () => {
    Alpine.data('empiricismTestComponent', () => ({
        // Phase 2.3 — Empiricism vs Prediction Diagnostic (Ch.4)
        // Detects whether planning is genuine "build / inspect / adapt" or
        // Waterfall-disguised-as-Agile (predict 18-month roadmap).
        loading: false,
        result: null,

        questions: [
            { id: 'q1', text: 'How often is the rolling 12-month roadmap revised on real customer signal?',         scale: ['Never', 'Annually', 'Quarterly', 'Monthly', 'Continuously'] },
            { id: 'q2', text: 'What % of stories shipped this quarter were NOT in the quarterly roadmap?',           scale: ['<5%', '5-15%', '15-30%', '30-50%', '>50%'] },
            { id: 'q3', text: 'How often are full sprint reviews open to outside stakeholders who can change scope?', scale: ['Never', 'Annually', 'Quarterly', 'Monthly', 'Every sprint'] },
            { id: 'q4', text: 'What % of features were KILLED post-launch when value didn\'t materialise?',           scale: ['<2%', '2-10%', '10-20%', '20-35%', '>35%'] },
            { id: 'q5', text: 'Are retrospective actions tracked, owned, and executed before the next retro?',        scale: ['Never', 'Sometimes', 'Half the time', 'Most of the time', 'Always'] },
            { id: 'q6', text: 'For each story shipped, is there a measurable HYPOTHESIS that was tested?',            scale: ['Never', '<25%', '25-50%', '50-75%', '>75%'] },
            { id: 'q7', text: 'How many days from customer signal → backlog change?',                                 scale: ['>60d', '30-60d', '14-30d', '7-14d', '<7d'] },
            { id: 'q8', text: 'Does the team kill sprints that lose business case, mid-sprint?',                       scale: ['Never', 'Once a year', 'Once a quarter', 'Once a month', 'Whenever needed'] }
        ],

        answers: { q1: 0, q2: 0, q3: 0, q4: 0, q5: 0, q6: 0, q7: 0, q8: 0 },

        get score() {
            const vals = Object.values(this.answers).map(v => parseInt(v) || 0);
            const sum = vals.reduce((s, v) => s + v, 0);     // 0..32
            return Math.round((sum / 32) * 100);
        },

        calculate() {
            try { Alpine.store('gamification')?.trackToolUse('empiricism', 'radar'); Alpine.store('gamification')?.trackCalculation('Empiricism Test'); } catch (_) {}
            this.loading = true; this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 400);
        },

        runAnalysis() {
            const score = this.score;
            let persona, color, desc, fixes;
            if (score >= 75) {
                persona = 'EMPIRICAL';
                color = 'text-green-400';
                desc = 'Genuinely empirical — the team learns from reality and adapts. Maintain this. Watch for backsliding when a new exec joins.';
                fixes = [
                    'Document the decision-making rituals so they survive turnover.',
                    'Publish 2-3 sample hypothesis-tests as case studies for other squads.'
                ];
            } else if (score >= 55) {
                persona = 'EMERGENT';
                color = 'text-cyan-400';
                desc = 'Mostly empirical, but quarterly cadence and roadmap rituals still leak Waterfall thinking. Tighten the inspection loop.';
                fixes = [
                    'Move sprint review from quarterly to bi-weekly with stakeholder attendance.',
                    'Add a "what surprised us this sprint?" slot to retros.',
                    'Track hypothesis-tested-vs-output ratio as a squad KPI.'
                ];
            } else if (score >= 30) {
                persona = 'HYBRID';
                color = 'text-amber-400';
                desc = 'Hybrid — some sprints are empirical, some are pre-planned task delivery. The team is not allowed to truly inspect and adapt.';
                fixes = [
                    'Eliminate the 12-month roadmap; replace with a 6-week rolling commit + "intent" beyond.',
                    'Reduce the "must ship this" backlog to <40% of sprint capacity.',
                    'Train POs to write hypotheses, not requirements.',
                    'Make retros mandatory with action follow-through tracked publicly.'
                ];
            } else {
                persona = 'PREDICTIVE';
                color = 'text-red-400';
                desc = 'Waterfall disguised as Agile. Sprints are task delivery; planning is the strategic activity. The team has no agency to change scope.';
                fixes = [
                    'Stop annual planning. Replace with quarterly intent + 2-sprint commit.',
                    'Run a Brilliant-Failures session to surface stories that should have been killed.',
                    'Move PO accountability from "story-points delivered" to "outcomes shifted".',
                    'Train the executive layer on empiricism — the squad cannot fix this alone.'
                ];
            }

            this.result = {
                score, persona, color, desc, fixes,
                radarLabels: this.questions.map(q => 'Q' + q.id.slice(1)),
                radarValues: this.questions.map(q => parseInt(this.answers[q.id]) || 0)
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chart = window.ChartHelpers.renderRadarChart(
                        'empiricismTestChart',
                        this.result.radarLabels,
                        this.result.radarValues,
                        [3, 3, 3, 3, 3, 3, 3, 3],
                        this._chart,
                        { max: 4, label: 'Empiricism', benchmarkLabel: 'Healthy threshold' }
                    );
                }
            });

            try { window.StorageHelpers?.save('empiricism', { score, persona, timestamp: Date.now() }, 10); } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const detail = this.questions.map(q => `- ${q.text} → ${q.scale[parseInt(this.answers[q.id]) || 0]}`).join('\n');
            return `ACT AS: An Agile coach diagnosing planning maturity.

## DATA (EMPIRICISM vs PREDICTION)
Score: ${r.score}/100
Persona: ${r.persona} — ${r.desc}

### Survey
${detail}

### Prescribed fixes
${r.fixes.map(f => '- ' + f).join('\n')}

## YOUR MISSION
1. Identify the SINGLE most damaging Waterfall ritual still in place.
2. Propose a 30-day swap: remove that ritual; replace with the empirical equivalent.
3. Write 3 questions the head of engineering should ask each squad lead this Friday to test whether the swap is real or theatrical.
4. Predict what the team will say it has lost in 60 days. How to address each.
5. Draft the 4-line note to the COO explaining why predictability is the wrong KPI for an Agile org.

TONE: Senior coach. End with: "Stop planning. Start hypothesising."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Coach prompt copied.', 'success');
            });
        }
    }));
});
