// Ch.3 — Blameless postmortem culture (Cultural Debt)
document.addEventListener('alpine:init', () => {
    Alpine.data('blameIndexComponent', () => ({
        result: null,
        loading: false,
        _chartInst: null,
        hourlyRate: 200,
        avgResolutionHours: 16,
        incidents: [
            { label: 'Incident 1', answers: {} },
            { label: 'Incident 2', answers: {} },
            { label: 'Incident 3', answers: {} }
        ],
        questionDefs: [
            { key: 'individualsNamed',   label: 'Were specific individuals named as the cause?',        goodAnswer: 'no',  weight: 3.0 },
            { key: 'blamelessPostmortem',label: 'Was a blameless postmortem conducted?',                goodAnswer: 'yes', weight: 2.5 },
            { key: 'recurred',           label: 'Did a similar incident recur later?',                  goodAnswer: 'no',  weight: 2.0 },
            { key: 'rootCause',          label: 'Was a systemic root cause identified?',                goodAnswer: 'yes', weight: 1.5 },
            { key: 'learningShared',     label: 'Were learnings shared across the organization?',       goodAnswer: 'yes', weight: 1.0 },
            { key: 'processChanged',     label: 'Was a process or system changed as a result?',         goodAnswer: 'yes', weight: 1.0 }
        ],

        init() {
            this.incidents.forEach(inc => {
                this.questionDefs.forEach(q => { if (inc.answers[q.key] === undefined) inc.answers[q.key] = null; });
            });
        },

        get canCalculate() {
            return this.incidents.every(inc => this.questionDefs.every(q => inc.answers[q.key] !== null));
        },

        calculate() {
            if (!this.canCalculate) return;
            Alpine.store('gamification').trackToolUse('blameidx', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const totalWeight = this.questionDefs.reduce((s, q) => s + q.weight, 0);
            const incidentResults = [];
            let sumBlame = 0;
            let improvementsMade = 0;
            let incidentsAnalyzed = this.incidents.length;

            this.incidents.forEach(inc => {
                let blameWeight = 0;
                const details = [];
                this.questionDefs.forEach(q => {
                    const answer = inc.answers[q.key];
                    const isBlame = answer !== q.goodAnswer;
                    if (isBlame) blameWeight += q.weight;
                    if (q.key === 'processChanged' && answer === 'yes') improvementsMade++;
                    details.push({ label: q.label, answer, isBlame, weight: q.weight });
                });
                const blameScore = Math.round((blameWeight / totalWeight) * 100);
                sumBlame += blameScore;
                incidentResults.push({ label: inc.label, blameScore, details });
            });

            const blameIndex = Math.round(sumBlame / incidentsAnalyzed);
            const learningScore = 100 - blameIndex;
            const blameFactor = blameIndex / 100;

            // Ford RAG stage
            let fordRAG, fordColor, fordDesc;
            if (learningScore > 60) {
                fordRAG = 'Green'; fordColor = 'text-green-400';
                fordDesc = 'Learning culture. Comparable to Toyota Andon Cord philosophy and high-reliability organizations.';
            } else if (learningScore >= 30) {
                fordRAG = 'Amber'; fordColor = 'text-warn';
                fordDesc = 'Mixed culture. Pockets of learning exist but blame reflexes persist under pressure.';
            } else {
                fordRAG = 'Red'; fordColor = 'text-risk';
                fordDesc = 'Blame culture. Matches pre-transformation cultures described in Dekker\'s Just Culture.';
            }

            // Learning velocity
            const learningVelocity = incidentsAnalyzed > 0 ? Math.round((improvementsMade / incidentsAnalyzed) * 100) : 0;

            // Blame cost: only the resolution time that blame adds
            const blameCost = Math.round(this.avgResolutionHours * blameFactor * this.hourlyRate * incidentsAnalyzed);

            // Per-question aggregates for radar
            const questionAgg = this.questionDefs.map(q => {
                const failCount = this.incidents.filter(inc => inc.answers[q.key] !== q.goodAnswer).length;
                return { label: q.label, key: q.key, failCount, total: incidentsAnalyzed, pct: Math.round((failCount / incidentsAnalyzed) * 100), weight: q.weight };
            });
            questionAgg.sort((a, b) => b.pct - a.pct);

            // Radar: learning score per question (inverse of fail rate, 0-5 scale)
            const radarLabels = this.questionDefs.map(q => q.label.substring(0, 20));
            const radarValues = this.questionDefs.map(q => {
                const failRate = this.incidents.filter(inc => inc.answers[q.key] !== q.goodAnswer).length / incidentsAnalyzed;
                return Math.round((1 - failRate) * 5 * 10) / 10;
            });
            const radarBenchmarks = this.questionDefs.map(() => 4.0); // Target: 4/5 across all

            this.result = {
                blameIndex, learningScore, fordRAG, fordColor, fordDesc,
                learningVelocity, improvementsMade, blameCost, blameFactor,
                incidentResults, questionAgg, radarLabels, radarValues, radarBenchmarks
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chartInst = window.ChartHelpers.renderRadarChart(
                        'blame-index-radar', this.result.radarLabels, this.result.radarValues,
                        this.result.radarBenchmarks, this._chartInst,
                        { title: 'Learning Culture Scores vs Target' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('blame-index', {
                    blameIndex, learningScore, fordRAG, learningVelocity, blameCost, ts: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const incDetails = r.incidentResults.map(inc => {
                const flags = inc.details.filter(d => d.isBlame).map(d => `  - BLAME (w${d.weight}): ${d.label} = ${d.answer}`).join('\n');
                return `### ${inc.label} (Blame: ${inc.blameScore}/100)\n${flags || '  - No blame signals'}`;
            }).join('\n\n');
            const patterns = r.questionAgg.map(p => `- ${p.label}: failed ${p.failCount}/${p.total} (${p.pct}%) [weight: ${p.weight}]`).join('\n');

            const hist = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('blame-index') : null;
            const trend = hist && hist.length > 1 ? `Trend: ${hist.map(h => h.blameIndex).join(' -> ')}` : 'No prior data.';

            return `ACT AS: Human Factors and Safety Culture Expert, specializing in Just Culture and HROs.

## DATA (BLAME INDEX DIAGNOSTIC)
Blame Index: ${r.blameIndex}/100 (0=pure learning, 100=punitive)
Learning Score: ${r.learningScore}/100
Ford RAG Stage: ${r.fordRAG} -- ${r.fordDesc}
Learning Velocity: ${r.learningVelocity}% (${r.improvementsMade} process changes / ${this.incidents.length} incidents)
Blame Cost: $${r.blameCost.toLocaleString()} (${this.avgResolutionHours}hr avg resolution x ${r.blameFactor.toFixed(2)} blame factor x $${this.hourlyRate}/hr x ${this.incidents.length} incidents)
${trend}

### Incident Analysis:
${incDetails}

### Systemic Blame Patterns (weighted):
${patterns}

## MISSION
1. **Ford Culture Comparison:** Blame index is ${r.blameIndex}. Compare to Ford's pre/post quality transformation. At RAG=${r.fordRAG}, what specific organizational behaviors are likely present?
2. **Blame Cost Quantification:** $${r.blameCost.toLocaleString()} is the estimated blame tax. Break down how blame increases MTTR and propose a target blame cost after 90 days of intervention.
3. **Learning Velocity:** Only ${r.learningVelocity}% of incidents led to process changes. What systemic barriers prevent learning from incidents?
4. **Just Culture Decision Tree:** Design a decision tree to separate system failures from individual negligence after the next incident.
5. **Blameless Postmortem Template:** Provide a ready-to-use template referencing Etsy/Google SRE practices.
6. **Leader Commitment:** Write a 3-sentence "Blame Amnesty" declaration.

TONE: Firm but empathetic. Reference Dekker's Just Culture, Toyota Production System, and DORA metrics.`;
        }
    }));
});
