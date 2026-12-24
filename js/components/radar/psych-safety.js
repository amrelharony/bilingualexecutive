// Ch.4 — Psychological Safety (Edmondson stages)
document.addEventListener('alpine:init', () => {
    Alpine.data('psychSafetyComponent', () => ({
        result: null,
        loading: false,
        _chartInst: null,
        questions: [
            { id: 'trust',            label: 'Trust',                desc: 'Team members trust each other to act in good faith', value: 3 },
            { id: 'speakingUp',       label: 'Speaking Up',          desc: 'Team members feel comfortable voicing concerns or dissenting opinions', value: 3 },
            { id: 'riskTaking',       label: 'Risk-Taking',          desc: 'People try new approaches without fear of punishment', value: 3 },
            { id: 'askingHelp',       label: 'Asking for Help',      desc: 'It is safe to ask for help without being seen as incompetent', value: 3 },
            { id: 'admittingError',   label: 'Admitting Errors',     desc: 'Mistakes can be acknowledged openly without blame', value: 3 },
            { id: 'challengingStatus',label: 'Challenging Status Quo',desc: 'People can question existing processes or decisions', value: 3 },
            { id: 'failureTolerance', label: 'Failure Tolerance',    desc: 'Failed experiments are treated as learning opportunities', value: 3 }
        ],

        // Interdependency matrix: low Trust (< 2.5) dampens these dims
        interdependencyMatrix: {
            trust: { speakingUp: 0.7, riskTaking: 0.7, admittingError: 0.8, challengingStatus: 0.75 }
        },

        // Edmondson 4-stage benchmarks
        benchmarks: {
            stage1: [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
            stage2: [2.5, 2.2, 2.0, 2.3, 2.0, 2.0, 2.2],
            stage3: [3.5, 3.3, 3.5, 3.2, 3.0, 3.2, 3.3],
            stage4: [4.5, 4.2, 4.8, 4.0, 4.3, 4.5, 4.1]
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('psysafety', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const raw = {};
            this.questions.forEach(q => { raw[q.id] = q.value; });

            // Apply interdependency multipliers
            const adjusted = { ...raw };
            Object.entries(this.interdependencyMatrix).forEach(([srcId, targets]) => {
                if (raw[srcId] < 2.5) {
                    Object.entries(targets).forEach(([tgtId, mult]) => {
                        adjusted[tgtId] = Math.round(raw[tgtId] * mult * 100) / 100;
                    });
                }
            });

            const dimIds = this.questions.map(q => q.id);
            const adjValues = dimIds.map(id => adjusted[id]);
            const rawValues = dimIds.map(id => raw[id]);

            // Safety veto: if any adjusted dim < 2, apply 0.6 multiplier
            const hasVeto = adjValues.some(v => v < 2);
            const rawComposite = adjValues.reduce((a, b) => a + b, 0) / (this.questions.length * 5) * 100;
            const safetyMultiplier = hasVeto ? 0.6 : 1.0;
            const composite = Math.round(rawComposite * safetyMultiplier);

            // Team readiness = harmonic mean of all adjusted dims
            const harmonicMean = adjValues.length / adjValues.reduce((s, v) => s + (1 / Math.max(v, 0.01)), 0);
            const teamReadiness = Math.round(harmonicMean * 100) / 100;

            // Determine Edmondson stage
            const avgAdj = adjValues.reduce((a, b) => a + b, 0) / adjValues.length;
            let edmonsonStage;
            if (avgAdj < 1.8) edmonsonStage = { num: 1, label: 'Inclusion Safety' };
            else if (avgAdj < 2.8) edmonsonStage = { num: 2, label: 'Learner Safety' };
            else if (avgAdj < 3.8) edmonsonStage = { num: 3, label: 'Contributor Safety' };
            else edmonsonStage = { num: 4, label: 'Challenger Safety' };

            // Zone classification
            let zone, zoneColor, zoneDesc;
            if (composite < 30) {
                zone = 'Fear'; zoneColor = 'text-risk';
                zoneDesc = 'Team is in survival mode. Innovation impossible. Urgent intervention required.';
            } else if (composite < 60) {
                zone = 'Caution'; zoneColor = 'text-warn';
                zoneDesc = 'People self-censor. Only "safe" ideas surface. Hidden friction accumulates.';
            } else if (composite < 80) {
                zone = 'Safety'; zoneColor = 'text-primary';
                zoneDesc = 'Healthy baseline. Most speak up, but edge cases still feel risky.';
            } else {
                zone = 'Innovation'; zoneColor = 'text-green-400';
                zoneDesc = 'High trust environment. Radical candor is the norm. Experimentation thrives.';
            }

            const sorted = this.questions.map((q, i) => ({ ...q, adjusted: adjValues[i] })).sort((a, b) => a.adjusted - b.adjusted);
            const weakest = sorted.slice(0, 2);
            const strongest = sorted.slice(-2).reverse();

            const interdependencyEffects = [];
            if (raw.trust < 2.5) {
                Object.entries(this.interdependencyMatrix.trust).forEach(([tgt, mult]) => {
                    const q = this.questions.find(qq => qq.id === tgt);
                    interdependencyEffects.push({
                        source: 'Trust', target: q.label, multiplier: mult,
                        rawVal: raw[tgt], adjustedVal: adjusted[tgt],
                        impact: Math.round((1 - mult) * 100)
                    });
                });
            }

            const breakdown = this.questions.map((q, i) => ({
                label: q.label, raw: rawValues[i], adjusted: adjValues[i],
                pct: Math.round((adjValues[i] / 5) * 100)
            }));

            this.result = {
                composite, rawComposite: Math.round(rawComposite), safetyMultiplier, hasVeto,
                teamReadiness, edmonsonStage, zone, zoneColor, zoneDesc,
                weakest, strongest, breakdown, interdependencyEffects,
                labels: this.questions.map(q => q.label),
                values: adjValues,
                rawValues,
                benchmarkStage4: this.benchmarks.stage4
            };

            // Render radar chart
            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chartInst = window.ChartHelpers.renderRadarChart(
                        'psych-safety-radar',
                        this.result.labels,
                        this.result.values,
                        this.result.benchmarkStage4,
                        this._chartInst,
                        { title: 'Psychological Safety vs Stage 4 Benchmark', benchmarkLabel: 'Stage 4 benchmark' }
                    );
                }
            });

            // Persist
            if (window.StorageHelpers) {
                window.StorageHelpers.save('psych-safety', {
                    composite, teamReadiness, zone, edmonsonStage: edmonsonStage.num,
                    dims: Object.fromEntries(dimIds.map((id, i) => [id, adjValues[i]])),
                    ts: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const allScores = r.breakdown.map(b => `- ${b.label}: raw ${b.raw}/5 -> adjusted ${b.adjusted.toFixed(2)}/5 (${b.pct}%)`).join('\n');
            const weakList = r.weakest.map(w => `${w.label} (adj ${w.adjusted.toFixed(2)}/5)`).join(', ');
            const strongList = r.strongest.map(s => `${s.label} (adj ${s.adjusted.toFixed(2)}/5)`).join(', ');
            const interEffects = r.interdependencyEffects.length > 0
                ? r.interdependencyEffects.map(e => `- Low ${e.source} applied ${e.multiplier}x on ${e.target}: ${e.rawVal}/5 -> ${e.adjustedVal.toFixed(2)}/5 (${e.impact}% penalty)`).join('\n')
                : '- No interdependency penalties active (Trust >= 2.5)';

            const prev = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('psych-safety') : null;
            const trendLine = prev && prev.length > 1
                ? `Trend (last ${prev.length} runs): ${prev.map(p => p.composite).join(' -> ')}`
                : 'No prior data for trend analysis.';

            return `ACT AS: Organizational Psychologist specializing in Edmondson's Psychological Safety and High-Performance Teams.

## DATA (PSYCHOLOGICAL SAFETY DIAGNOSTIC)
Composite Safety Score: ${r.composite}/100 ${r.hasVeto ? '(SAFETY VETO ACTIVE: x0.6 applied because a dimension fell below 2.0)' : ''}
Raw Composite (before veto): ${r.rawComposite}/100
Safety Multiplier: ${r.safetyMultiplier}
Team Readiness (Harmonic Mean): ${r.teamReadiness}/5
Edmondson Stage: ${r.edmonsonStage.num} - ${r.edmonsonStage.label}
Zone: ${r.zone} -- ${r.zoneDesc}
${trendLine}

### Dimension Scores (with interdependency adjustments):
${allScores}

### Interdependency Effects:
${interEffects}

### Weakest: ${weakList}
### Strongest: ${strongList}

### Edmondson Stage 4 Benchmark: ${r.benchmarkStage4.map((v, i) => `${r.labels[i]}=${v}`).join(', ')}

## MISSION
1. **Interdependency Analysis:** Trust scored ${r.rawValues[0]}/5. Analyze how this cascades into Speaking Up, Risk-Taking, and other dependent dimensions via the multiplier matrix. Which feedback loop is most dangerous?
2. **Edmondson Stage Gap:** Team is at Stage ${r.edmonsonStage.num} (${r.edmonsonStage.label}). Map the specific behaviors needed to reach Stage 4 (Challenger Safety). Reference Edmondson's 4-stage progression.
3. **Safety Veto Analysis:** ${r.hasVeto ? 'A dimension fell below 2.0 triggering a 0.6 veto on the composite. Explain why this single weak link can collapse overall safety.' : 'No veto was triggered. Explain what would happen if any dimension dropped below 2.0.'}
4. **Intervention Design:** For the weakest dimensions (${weakList}), propose one behavioral change per dimension the team leader can start this week.
5. **Harmonic Mean Insight:** Team readiness is ${r.teamReadiness}/5 (harmonic mean penalizes outlier lows). Explain why harmonic mean is more appropriate than arithmetic mean for safety measurement.
6. **Re-measurement Plan:** How should the team re-assess in 2 weeks? What leading indicators should they watch daily?

TONE: Evidence-based, empathetic, immediately actionable. Reference Westrum culture model, Google Project Aristotle, and Edmondson's research.`;
        }
    }));
});
