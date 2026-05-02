document.addEventListener('alpine:init', () => {
    Alpine.data('zombieScrumComponent', () => ({
        result: null,
        loading: false,
        _chartInst: null,
        ceremonies: [
            {
                name: 'Planning', weight: 1.2,
                questions: [
                    { id: 'plan_data', label: 'Sprint Planning uses data and feedback, not just habit', value: null },
                    { id: 'plan_goal', label: 'Every sprint has a clear Sprint Goal the team can articulate', value: null }
                ]
            },
            {
                name: 'Daily', weight: 0.8,
                questions: [
                    { id: 'daily_sync', label: 'Daily Standup surfaces real impediments, not status updates', value: null },
                    { id: 'daily_short', label: 'Daily stays under 15 min and people listen to each other', value: null }
                ]
            },
            {
                name: 'Review', weight: 1.2,
                questions: [
                    { id: 'review_stakeholders', label: 'Real stakeholders attend and give feedback on working software', value: null },
                    { id: 'review_shippable', label: 'Increment shown is truly shippable, not "dev complete"', value: null }
                ]
            },
            {
                name: 'Retro', weight: 1.0,
                questions: [
                    { id: 'retro_actions', label: 'Retros produce concrete actions that are actually implemented', value: null },
                    { id: 'retro_safe', label: 'People share honest feedback without fear of reprisal', value: null }
                ]
            },
            {
                name: 'Refinement', weight: 0.8,
                questions: [
                    { id: 'refine_collab', label: 'Refinement is collaborative, not a PO monologue', value: null },
                    { id: 'refine_accept', label: 'Acceptance criteria are discussed and agreed before sprint', value: null }
                ]
            }
        ],

        // Anti-pattern combo definitions
        antiPatternCombos: [
            { check: ['Planning', 'Review'], label: 'Scope Drift Factory', desc: 'Weak planning + weak review = no feedback loop. Scope drifts undetected.' },
            { check: ['Retro', 'Daily'], label: 'Communication Blackout', desc: 'No daily transparency + no retro improvement = team runs blind.' },
            { check: ['Planning', 'Refinement'], label: 'Estimation Theater', desc: 'Unrefined stories enter sprints with vague goals. Velocity is fiction.' },
            { check: ['Review', 'Retro'], label: 'Zombie Loop', desc: 'No stakeholder feedback + no internal reflection = repeat failures forever.' }
        ],

        get canCalculate() {
            return this.ceremonies.every(c => c.questions.every(q => q.value !== null));
        },

        calculate() {
            if (!this.canCalculate) return;
            Alpine.store('gamification').trackToolUse('zombiescrum', 'radar');
            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 600);
        },

        runAnalysis() {
            // Per-ceremony scores (0-5 scale, from yes=5, no=0 per question)
            const ceremonyScores = this.ceremonies.map(c => {
                const qScores = c.questions.map(q => q.value === 'yes' ? 5 : 0);
                const avg = qScores.reduce((a, b) => a + b, 0) / qScores.length;
                const isLow = avg < 2.5;
                return { name: c.name, score: avg, weight: c.weight, isLow, questions: c.questions.map(q => ({ label: q.label, value: q.value })) };
            });

            // Detect anti-pattern combos
            const activeAntiPatterns = [];
            this.antiPatternCombos.forEach(ap => {
                const allLow = ap.check.every(cName => {
                    const cs = ceremonyScores.find(c => c.name === cName);
                    return cs && cs.isLow;
                });
                if (allLow) activeAntiPatterns.push(ap);
            });

            // Weighted average zombie index
            const totalWeight = ceremonyScores.reduce((s, c) => s + c.weight, 0);
            const weightedSum = ceremonyScores.reduce((s, c) => s + c.score * c.weight, 0);
            let zombieRaw = 100 - Math.round((weightedSum / (totalWeight * 5)) * 100);

            // Penalty for anti-pattern combos: +10 per combo
            const comboPenalty = activeAntiPatterns.length * 10;
            const zombieIndex = Math.min(100, zombieRaw + comboPenalty);

            let zone, zoneColor, zoneDesc;
            if (zombieIndex <= 25) {
                zone = 'Living Scrum'; zoneColor = 'text-green-400';
                zoneDesc = 'Scrum is alive. Ceremonies have purpose and produce outcomes.';
            } else if (zombieIndex <= 60) {
                zone = 'Sleepwalking'; zoneColor = 'text-warn';
                zoneDesc = 'Going through motions. Ceremonies happen but lack energy or real outcomes.';
            } else {
                zone = 'Full Zombie'; zoneColor = 'text-risk';
                zoneDesc = 'Scrum is dead but nobody buried it. Pure ceremony theater.';
            }

            // Broken ceremonies (sorted worst first)
            const brokenCeremonies = ceremonyScores.filter(c => c.isLow).sort((a, b) => a.score - b.score);

            this.result = {
                zombieIndex, zombieRaw, comboPenalty, zone, zoneColor, zoneDesc,
                ceremonyScores, activeAntiPatterns, brokenCeremonies,
                radarLabels: ceremonyScores.map(c => c.name),
                radarValues: ceremonyScores.map(c => c.score),
                radarBenchmarks: ceremonyScores.map(() => 4.0)
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this._chartInst = window.ChartHelpers.renderRadarChart(
                        'zombie-scrum-radar', this.result.radarLabels, this.result.radarValues,
                        this.result.radarBenchmarks, this._chartInst,
                        { title: 'Ceremony Health (5-spoke Radar)' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('zombie-scrum', {
                    zombieIndex, zone, brokenCount: brokenCeremonies.length,
                    antiPatterns: activeAntiPatterns.map(a => a.label), ts: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const ceremonyList = r.ceremonyScores.map(c => {
                const qDetail = c.questions.map(q => `    - ${q.label}: ${q.value}`).join('\n');
                return `### ${c.name}: ${c.score}/5 (weight ${c.weight}) ${c.isLow ? '[BROKEN]' : '[HEALTHY]'}\n${qDetail}`;
            }).join('\n\n');
            const antiList = r.activeAntiPatterns.length > 0
                ? r.activeAntiPatterns.map(a => `- **${a.label}:** ${a.desc}`).join('\n')
                : '- No anti-pattern combos detected';
            const brokenList = r.brokenCeremonies.map(c => `- ${c.name} (${c.score}/5)`).join('\n') || '- None';

            return `ACT AS: Scrum Master and Agile Coach specializing in diagnosing Zombie Scrum (Verwijs, Schartau, Overeem).

## DATA (ZOMBIE SCRUM DIAGNOSTIC)
Zombie Index: ${r.zombieIndex}/100 (raw: ${r.zombieRaw} + ${r.comboPenalty} combo penalty)
Zone: ${r.zone} -- ${r.zoneDesc}
Broken Ceremonies: ${r.brokenCeremonies.length}/5
Active Anti-Pattern Combos: ${r.activeAntiPatterns.length}

### Per-Ceremony Scores:
${ceremonyList}

### Anti-Pattern Combos Detected:
${antiList}

### Broken Ceremonies (priority order):
${brokenList}

## MISSION
1. **Ceremony Autopsy:** For each broken ceremony, diagnose the root cause. Why did this practice die? Reference the Zombie Scrum Survival Guide.
2. **Anti-Pattern Combo Effects:** ${r.activeAntiPatterns.length > 0 ? `Active combos: ${r.activeAntiPatterns.map(a => a.label).join(', ')}. Explain how these compound each other and create systemic dysfunction.` : 'No combos detected, but explain what "Scope Drift Factory" and "Communication Blackout" combos would mean if triggered.'}
3. **Revival Sprint:** Design a 2-week experiment to revive the most broken ceremony (${r.brokenCeremonies[0]?.name || 'N/A'}). Include success criteria.
4. **Combo Penalty Analysis:** The combo penalty added ${r.comboPenalty} points to the zombie index. Explain why anti-pattern combinations are worse than individual ceremony failures.
5. **Measurement:** Define 3 leading indicators (not velocity) that prove Scrum is coming back to life.

TONE: Direct, energizing, practical. Reference Zombie Scrum Survival Guide and Scrum Guide 2020.`;
        }
    }));
});
