document.addEventListener('alpine:init', () => {
    Alpine.data('featureFactoryComponent', () => ({
        // Phase 3.5 — Feature Factory Anti-Pattern (Ch.4)
        // Tests if sprint output is decoupled from business outcomes.
        // Books: Cagan / Perri / Cutler. Detects velocity-as-vanity.
        loading: false,
        result: null,
        _chartInst: null,

        // 12 yes/no signals across 4 axes
        axes: [
            { name: 'Outcome wiring', weight: 1.3, questions: [
                { id: 'q1', label: 'Each shipped feature has a hypothesis + business metric attached BEFORE build', value: null },
                { id: 'q2', label: 'Squads can name the outcome metric they own (NPS, conversion, retention…)', value: null },
                { id: 'q3', label: 'A feature is killed/rolled-back if its outcome metric does not move', value: null }
            ]},
            { name: 'Discovery vs delivery', weight: 1.0, questions: [
                { id: 'q4', label: 'PMs interview real customers ≥ 4×/month (not just stakeholders)', value: null },
                { id: 'q5', label: 'Validated learnings are written up before specs are finalised', value: null },
                { id: 'q6', label: 'Continuous discovery time is protected, not eaten by delivery firefights', value: null }
            ]},
            { name: 'Output vs outcome accountability', weight: 1.2, questions: [
                { id: 'q7', label: 'Performance reviews reward outcome shifts, not story-points/velocity', value: null },
                { id: 'q8', label: 'Roadmap is a list of OUTCOMES, not a list of FEATURES', value: null },
                { id: 'q9', label: 'Stakeholders can challenge a roadmap item with "what outcome?"', value: null }
            ]},
            { name: 'Kill mechanisms', weight: 1.0, questions: [
                { id: 'q10', label: 'Squads can say NO to a stakeholder request and survive', value: null },
                { id: 'q11', label: 'There is a defined "feature kill criteria" reviewed each quarter', value: null },
                { id: 'q12', label: 'Engineers receive feedback on whether their work moved the metric', value: null }
            ]}
        ],

        get canCalculate() {
            return this.axes.every(a => a.questions.every(q => q.value !== null));
        },

        // Quick fill helpers
        setAll(val) {
            this.axes.forEach(a => a.questions.forEach(q => q.value = val));
        },

        calculate() {
            if (!this.canCalculate) {
                if (typeof _toast === 'function') _toast('Answer all 12 questions first.', 'warning');
                return;
            }
            try { Alpine.store('gamification')?.trackToolUse('featurefactory', 'radar'); Alpine.store('gamification')?.trackCalculation('Feature Factory'); } catch (_) {}
            this.loading = true; this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 400);
        },

        runAnalysis() {
            // Per-axis score 0..5
            const axisScores = this.axes.map(a => {
                const yesCount = a.questions.filter(q => q.value === 'yes').length;
                const score = (yesCount / a.questions.length) * 5;
                return { name: a.name, weight: a.weight, score, isLow: score < 2.5 };
            });
            const totalWeight = axisScores.reduce((s, a) => s + a.weight, 0);
            const weighted = axisScores.reduce((s, a) => s + a.score * a.weight, 0);
            // Factory index: 0 = pure outcome, 100 = pure factory
            const factoryIndex = Math.round(100 - (weighted / (totalWeight * 5)) * 100);

            let zone, zoneColor, zoneDesc;
            if (factoryIndex >= 70) {
                zone = 'PURE FEATURE FACTORY';
                zoneColor = 'text-red-400';
                zoneDesc = 'Velocity is the only thing measured. Outputs ship, outcomes don\'t move. Customers feel the noise but rarely the value.';
            } else if (factoryIndex >= 45) {
                zone = 'OUTPUT-LEANING';
                zoneColor = 'text-orange-400';
                zoneDesc = 'Some outcome wiring exists but discovery time and kill mechanisms are weak. The factory wins under deadline pressure.';
            } else if (factoryIndex >= 25) {
                zone = 'TRANSITIONING';
                zoneColor = 'text-yellow-400';
                zoneDesc = 'Outcome thinking is alive on the strongest squads. Scale the practices to the rest.';
            } else {
                zone = 'OUTCOME-ORIENTED';
                zoneColor = 'text-green-400';
                zoneDesc = 'Genuine outcome culture. Maintain via discovery-time protection and quarterly kill reviews.';
            }

            // 4 named anti-patterns triggered when 2+ axes are low together
            const lowAxes = axisScores.filter(a => a.isLow).map(a => a.name);
            const antiPatterns = [];
            if (lowAxes.includes('Outcome wiring') && lowAxes.includes('Kill mechanisms')) {
                antiPatterns.push({ label: 'Zero-Kill Factory', desc: 'Features ship without metrics AND nothing is ever killed. Every roadmap item lives forever.' });
            }
            if (lowAxes.includes('Discovery vs delivery') && lowAxes.includes('Output vs outcome accountability')) {
                antiPatterns.push({ label: 'Stakeholder-Driven Death March', desc: 'No discovery + reviews reward output = squads execute whatever the loudest stakeholder wants.' });
            }
            if (lowAxes.includes('Outcome wiring') && lowAxes.includes('Output vs outcome accountability')) {
                antiPatterns.push({ label: 'Velocity Theater', desc: 'No outcome metric + reward output = squads optimise for story-points the org agrees mean nothing.' });
            }
            if (lowAxes.includes('Kill mechanisms') && lowAxes.includes('Discovery vs delivery')) {
                antiPatterns.push({ label: 'Feature Cemetery', desc: 'No discovery + no kills = the backlog is a graveyard of unvalidated ideas you can never let go.' });
            }

            const fixes = [];
            if (axisScores[0].isLow) fixes.push('Mandate: every feature has a hypothesis + measurable metric BEFORE engineering starts.');
            if (axisScores[1].isLow) fixes.push('Protect 20% of PM time for customer interviews. Track interview count as a leading metric.');
            if (axisScores[2].isLow) fixes.push('Convert next quarterly review: present 1 outcome metric per squad, not stories shipped.');
            if (axisScores[3].isLow) fixes.push('Run a "Brilliant Failures" session: surface 3 features that should have been killed and weren\'t.');
            if (fixes.length === 0) fixes.push('Maintain. Run a discovery-vs-delivery time-allocation audit quarterly.');

            this.result = {
                factoryIndex, zone, zoneColor, zoneDesc,
                axisScores, antiPatterns, fixes,
                radarLabels: axisScores.map(a => a.name),
                radarValues: axisScores.map(a => Math.round(a.score * 10) / 10)
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chartInst = window.ChartHelpers.renderRadarChart(
                        'featureFactoryChart',
                        this.result.radarLabels,
                        this.result.radarValues,
                        [4, 4, 4, 4],
                        this._chartInst,
                        { max: 5, label: 'Outcome maturity', benchmarkLabel: 'Healthy threshold (4)' }
                    );
                }
            });

            try { window.StorageHelpers?.save('featurefactory', { factoryIndex, zone, antiPatterns: antiPatterns.length, timestamp: Date.now() }, 10); } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const axes = r.axisScores.map(a => `- ${a.name}: ${a.score.toFixed(1)}/5 (weight ${a.weight}) ${a.isLow ? '[BROKEN]' : '[OK]'}`).join('\n');
            const antis = r.antiPatterns.length === 0 ? '- None active' : r.antiPatterns.map(a => `- ${a.label}: ${a.desc}`).join('\n');
            return `ACT AS: A senior product coach diagnosing Feature Factory anti-patterns (Cagan, Perri, Cutler).

## DATA (FEATURE FACTORY)
Factory index: ${r.factoryIndex}/100 (0 = outcome, 100 = pure factory)
Zone: ${r.zone} — ${r.zoneDesc}

### Axis scores
${axes}

### Anti-pattern combos active
${antis}

### Prescribed fixes
${r.fixes.map(f => '- ' + f).join('\n')}

## YOUR MISSION
1. Pick the SINGLE most damaging axis to fix first. Justify with leverage (which fix unlocks the others).
2. Design a 30-day experiment to prove the fix is real, not theatrical. Include the success metric and the kill criterion.
3. Identify the ONE executive ritual that most reinforces the factory pattern. Propose a replacement ritual that pivots the same group to outcomes.
4. Pre-write 3 questions a non-exec board member should ask the CPO this quarter to test if outcome talk is real.
5. Draft the 100-word memo to the CPO arguing why velocity dashboards should be deleted from the next QBR.

TONE: Senior product coach. End with: "Velocity without outcome is just expensive motion."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Product coach prompt copied.', 'success');
            });
        }
    }));
});
