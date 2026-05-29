// Ch.10 — Agentic AI readiness (Three-Level AI / FACTS framework)
document.addEventListener('alpine:init', () => {
    Alpine.data('agenticReadyComponent', () => ({
        result: null,
        loading: false,
        chartInstance: null,
        questions: [
            { id: 'dr1', dim: 'Data', label: 'Data is structured, labeled, and accessible via APIs', value: 3 },
            { id: 'dr2', dim: 'Data', label: 'Real-time data pipelines exist for key business processes', value: 3 },
            { id: 'pm1', dim: 'Process', label: 'Core workflows are documented and standardized', value: 3 },
            { id: 'pm2', dim: 'Process', label: 'Processes have clear decision rules that could be automated', value: 3 },
            { id: 'gv1', dim: 'Governance', label: 'AI/automation policies exist with clear boundaries and escalation', value: 3 },
            { id: 'gv2', dim: 'Governance', label: 'Model monitoring and drift detection are in place', value: 3 },
            { id: 'ho1', dim: 'Human Override', label: 'Kill switches and human-in-the-loop checkpoints exist', value: 3 },
            { id: 'ho2', dim: 'Human Override', label: 'Staff trained to supervise, validate, and override AI outputs', value: 3 }
        ],
        pillars: ['Data', 'Process', 'Governance', 'Human Override'],
        tiers: {
            'Manual':     { min: 0,  max: 30,  color: 'text-red-400',    icon: 'fa-hand',     desc: 'Humans do everything. No automation foundation.' },
            'Assisted':   { min: 31, max: 55,  color: 'text-yellow-400', icon: 'fa-robot',    desc: 'AI assists humans with recommendations. Humans decide.' },
            'Augmented':  { min: 56, max: 80,  color: 'text-blue-400',   icon: 'fa-brain',    desc: 'AI acts with human supervision within guardrails.' },
            'Autonomous': { min: 81, max: 100, color: 'text-green-400',  icon: 'fa-microchip', desc: 'AI operates independently. Humans govern outcomes.' }
        },
        riskDescriptions: {
            'Data': 'Agents will hallucinate or produce garbage without clean, accessible data. Foundation layer.',
            'Process': 'Undocumented processes cannot be automated. Agents need clear rules, not tribal knowledge.',
            'Governance': 'Without governance, agentic AI becomes a compliance liability. Regulators will intervene.',
            'Human Override': 'Without kill switches, an agentic failure becomes an organizational crisis.'
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('agenticready', 'radar');
            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 600);
        },

        runAnalysis() {
            // Pillar scores: avg of 2 questions each
            const pillarScores = {};
            this.pillars.forEach(pillar => {
                const qs = this.questions.filter(q => q.dim === pillar);
                pillarScores[pillar] = Math.round((qs.reduce((s, q) => s + Math.max(1, Math.min(5, parseInt(q.value) || 3)), 0) / qs.length) * 10) / 10;
            });

            const pillarVals = Object.values(pillarScores);
            const minPillar = Math.min(...pillarVals);

            // Readiness = min(pillar_scores) * 20
            const readiness = Math.min(100, Math.max(0, Math.round(minPillar * 20)));

            // Prerequisite chain enforcement
            const allAbove4 = pillarVals.every(v => v >= 4);
            const allAbove3 = pillarVals.every(v => v >= 3);
            let eligibleTier;
            if (allAbove4 && readiness >= 81) eligibleTier = 'Autonomous';
            else if (allAbove3 && readiness >= 56) eligibleTier = 'Augmented';
            else if (readiness >= 31) eligibleTier = 'Assisted';
            else eligibleTier = 'Manual';

            // Actual tier (may be lower due to prerequisites)
            let currentTier = 'Manual';
            Object.entries(this.tiers).forEach(([tier, config]) => {
                if (readiness >= config.min && readiness <= config.max) currentTier = tier;
            });
            // Enforce prerequisite: can't exceed eligible tier
            const tierOrder = ['Manual', 'Assisted', 'Augmented', 'Autonomous'];
            if (tierOrder.indexOf(currentTier) > tierOrder.indexOf(eligibleTier)) {
                currentTier = eligibleTier;
            }
            const tierInfo = this.tiers[currentTier];

            // Bottleneck = weakest pillar
            const bottleneckPillar = this.pillars.reduce((a, b) => pillarScores[a] <= pillarScores[b] ? a : b);

            // Risk areas: pillars below 3
            const riskAreas = this.pillars
                .filter(p => pillarScores[p] < 3)
                .map(p => ({ pillar: p, score: pillarScores[p], desc: this.riskDescriptions[p] }));

            // Next tier gap analysis
            const currentIdx = tierOrder.indexOf(currentTier);
            let nextTier = null, nextTierGap = null, prerequisitesNeeded = [];
            if (currentIdx < tierOrder.length - 1) {
                nextTier = tierOrder[currentIdx + 1];
                const nextMin = this.tiers[nextTier].min;
                nextTierGap = Math.max(0, nextMin - readiness);

                if (nextTier === 'Augmented') {
                    this.pillars.forEach(p => {
                        if (pillarScores[p] < 3) prerequisitesNeeded.push(`${p} must reach 3.0 (currently ${pillarScores[p]})`);
                    });
                } else if (nextTier === 'Autonomous') {
                    this.pillars.forEach(p => {
                        if (pillarScores[p] < 4) prerequisitesNeeded.push(`${p} must reach 4.0 (currently ${pillarScores[p]})`);
                    });
                }
            }

            const radarLabels = this.pillars;
            const radarValues = this.pillars.map(p => pillarScores[p]);

            this.result = {
                readiness, currentTier, tierInfo, pillarScores,
                radarLabels, radarValues,
                bottleneckPillar, riskAreas,
                nextTier, nextTierGap, prerequisitesNeeded,
                eligibleTier, allAbove3, allAbove4,
                minPillar
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'agenticRadarChart', radarLabels, radarValues, [4, 4, 4, 4], this.chartInstance,
                        { title: 'Agentic Readiness by Pillar (target: 4.0)' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('agenticready', {
                    readiness, currentTier, bottleneckPillar, pillarScores, timestamp: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const pillarDetail = r.radarLabels.map((l, i) =>
                `- ${l}: ${r.radarValues[i]}/5${r.radarValues[i] < 3 ? ' -- RISK AREA: ' + (this.riskDescriptions[l] || '') : ''}`
            ).join('\n');
            const riskDetail = r.riskAreas.length > 0
                ? r.riskAreas.map(ra => `- ${ra.pillar} (${ra.score}/5): ${ra.desc}`).join('\n')
                : 'No critical risk areas.';
            const prereqDetail = r.prerequisitesNeeded.length > 0
                ? r.prerequisitesNeeded.map(p => `- ${p}`).join('\n')
                : 'All prerequisites met for next tier.';
            const nextTierInfo = r.nextTier
                ? `Next tier "${r.nextTier}" requires ${r.nextTierGap} more readiness points.`
                : 'Already at maximum tier (Autonomous).';

            return `ACT AS: An AI Strategy Consultant specializing in Agentic AI readiness for regulated enterprise.

## THE DATA (AGENTIC READINESS)
Readiness: ${r.readiness}/100 (driven by min pillar: ${r.bottleneckPillar} at ${r.pillarScores[r.bottleneckPillar]}/5)
Current Tier: ${r.currentTier} -- ${r.tierInfo.desc}
Eligible Tier: ${r.eligibleTier} (prerequisite-enforced)
${nextTierInfo}

### Pillar Scores:
${pillarDetail}

### Bottleneck: ${r.bottleneckPillar} (${r.pillarScores[r.bottleneckPillar]}/5)

### Risk Areas:
${riskDetail}

### Prerequisites for Next Tier:
${prereqDetail}

## YOUR MISSION
1. **Prerequisite Analysis:** The system enforces that Autonomous requires ALL pillars >= 4, Augmented requires ALL >= 3. Current state: ${r.allAbove4 ? 'all above 4' : r.allAbove3 ? 'all above 3 but not all above 4' : 'some pillars below 3'}. Explain why this prerequisite chain exists and what happens when organizations skip levels.
2. **Bottleneck Resolution:** ${r.bottleneckPillar} at ${r.pillarScores[r.bottleneckPillar]}/5 caps entire readiness. Provide 3 specific investments to raise this pillar by 1 point within 60 days.
3. **Safe Use Cases:** For the "${r.currentTier}" tier, recommend 3 specific agentic AI use cases that are safe and high-value to deploy NOW in banking.
4. **Upgrade Roadmap:** Phased 90-day plan to advance from "${r.currentTier}" to "${r.nextTier || 'Autonomous'}". Include pillar-specific milestones.
5. **Red Lines:** List 3 use cases where agentic AI must NEVER operate without human-in-the-loop, regardless of readiness score.
6. **Governance Blueprint:** Agent registry, permission tiers, monitoring metrics, and human escalation triggers.

TONE: Forward-looking, safety-conscious, practical for regulated industries.`;
        }
    }));
});
