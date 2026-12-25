// Ch.8 — Stakeholder resistance archetypes
document.addEventListener('alpine:init', () => {
    Alpine.data('resistanceRadarComponent', () => ({
        result: null,
        loading: false,
        chartInstance: null,
        stakeholders: [
            { name: 'Stakeholder 1', q1: 3, q2: 3, q3: 3, q4: 3, influence: 3 },
            { name: 'Stakeholder 2', q1: 3, q2: 3, q3: 3, q4: 3, influence: 3 }
        ],
        behaviorQuestions: [
            { id: 'q1', label: 'Change Response', desc: 'How does this person react when new processes are introduced?', scale: { 1: 'Actively blocks', 2: 'Passively resists', 3: 'Waits and sees', 4: 'Cautiously supports', 5: 'Champions' } },
            { id: 'q2', label: 'Information Sharing', desc: 'How does this person handle information access?', scale: { 1: 'Hoards', 2: 'Shares selectively', 3: 'Shares when asked', 4: 'Proactively shares', 5: 'Builds open channels' } },
            { id: 'q3', label: 'Past Experience', desc: 'How have previous transformations affected this person?', scale: { 1: 'Badly burned', 2: 'Disappointed', 3: 'Neutral', 4: 'Some wins', 5: 'Strong positive' } },
            { id: 'q4', label: 'Influence Pattern', desc: 'How does this person use organizational influence?', scale: { 1: 'Undermines privately', 2: 'Silent saboteur', 3: 'Neutral presence', 4: 'Vocal supporter', 5: 'Actively mobilizes' } }
        ],
        archetypes: {
            'Defender': { icon: 'fa-shield-halved', color: 'text-red-400', desc: 'Protects the status quo. Sees change as threat to power.', strategy: 'Make them guardian of the new process. Find what they protect and co-opt it.' },
            'Burned Veteran': { icon: 'fa-fire', color: 'text-orange-400', desc: 'Past failures made them cynical but not hostile.', strategy: 'Acknowledge past failures explicitly. Show evidence of what is different this time.' },
            'Gatekeeper': { icon: 'fa-lock', color: 'text-yellow-400', desc: 'Controls information or access. Resists through bureaucracy.', strategy: 'Create transparency that bypasses hoarding. Invite into inner circle.' },
            'Ally': { icon: 'fa-handshake', color: 'text-green-400', desc: 'Supports change. Leverage to influence others.', strategy: 'Amplify their voice. Give visible roles in the transformation narrative.' },
            'Neutral': { icon: 'fa-circle-question', color: 'text-gray-400', desc: 'Waiting to see who wins. Follows dominant coalition.', strategy: 'Show early wins fast. Neutrals follow momentum.' }
        },
        engagementStrategies: {
            'Defender': ['Invite to co-design the new process guardrails', 'Assign them quality assurance role in transformation', 'Private 1:1 to understand root fears'],
            'Burned Veteran': ['Acknowledge specific past failures by name', 'Show measurable differences from last attempt', 'Assign as "lessons learned" advisor'],
            'Gatekeeper': ['Implement transparent dashboards that bypass them', 'Give early access to information as reward', 'Create open standup forums'],
            'Ally': ['Give keynote speaking slot at transformation kickoff', 'Pair with Neutrals for cross-pollination', 'Make them change champion with budget'],
            'Neutral': ['Invite to pilot programs with low commitment', 'Share success metrics weekly', 'Create opt-in engagement opportunities']
        },

        addStakeholder() {
            if (this.stakeholders.length >= 5) return;
            this.stakeholders.push({ name: window.RadarRows.next(this.stakeholders, 'Stakeholder'), q1: 3, q2: 3, q3: 3, q4: 3, influence: 3 });
        },

        removeStakeholder(index) {
            if (this.stakeholders.length <= 1) return;
            this.stakeholders.splice(index, 1);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('resisttype', 'radar');
            this.runAnalysis();
        },

        classifyArchetype(q1, q2, q3, q4) {
            const avg = (q1 + q2 + q3 + q4) / 4;
            if (q1 < 2.5 && q2 > 3) return 'Defender';
            if (q3 < 2 && q1 < 3) return 'Burned Veteran';
            // Blocking, hoarding or undermining is resistance, however the other answers average out.
            if (q2 < 2) return 'Gatekeeper';
            if (q1 < 2.5 || q4 < 2.5) return 'Defender';
            if (avg > 3.5) return 'Ally';
            return 'Neutral';
        },

        runAnalysis() {
            const analyzed = (window.RadarRows?.labeled(this.stakeholders) ?? this.stakeholders).map(s => {
                const q1 = Math.max(1, Math.min(5, parseInt(s.q1) || 3));
                const q2 = Math.max(1, Math.min(5, parseInt(s.q2) || 3));
                const q3 = Math.max(1, Math.min(5, parseInt(s.q3) || 3));
                const q4 = Math.max(1, Math.min(5, parseInt(s.q4) || 3));
                const influence = Math.max(1, Math.min(5, parseInt(s.influence) || 3));
                const avg = Math.round(((q1 + q2 + q3 + q4) / 4) * 10) / 10;

                const archetype = this.classifyArchetype(q1, q2, q3, q4);
                const resistanceLevel = Math.round((1 - (avg - 1) / 4) * 100);

                return {
                    name: s.name,
                    scores: { q1, q2, q3, q4 }, avg, influence,
                    archetype, archetypeInfo: this.archetypes[archetype],
                    resistanceLevel,
                    engagementPlan: this.engagementStrategies[archetype] || []
                };
            });

            // Coalition strength = sum(ally_influence) / sum(all_influence)
            const allyInfluence = analyzed.filter(a => a.archetype === 'Ally').reduce((s, a) => s + a.influence, 0);
            const totalInfluence = analyzed.reduce((s, a) => s + a.influence, 0);
            const coalitionStrength = totalInfluence > 0 ? Math.round((allyInfluence / totalInfluence) * 100) : 0;

            // Archetype counts
            const archetypeCounts = {};
            Object.keys(this.archetypes).forEach(a => archetypeCounts[a] = 0);
            analyzed.forEach(s => archetypeCounts[s.archetype]++);

            const avgResistance = Math.round(analyzed.reduce((s, a) => s + a.resistanceLevel, 0) / analyzed.length);

            let riskLevel, riskColor;
            if (avgResistance >= 70) { riskLevel = 'Critical'; riskColor = 'text-red-400'; }
            else if (avgResistance >= 50) { riskLevel = 'High'; riskColor = 'text-orange-400'; }
            else if (avgResistance >= 30) { riskLevel = 'Moderate'; riskColor = 'text-yellow-400'; }
            else { riskLevel = 'Low'; riskColor = 'text-green-400'; }

            // Bar chart: resistance level per stakeholder
            const barLabels = analyzed.map(a => a.name);
            const barDatasets = [
                { label: 'Resistance %', data: analyzed.map(a => a.resistanceLevel), backgroundColor: '#ef4444' },
                { label: 'Influence', data: analyzed.map(a => a.influence * 20), backgroundColor: '#3b82f6' }
            ];

            this.result = {
                stakeholders: analyzed, archetypeCounts,
                coalitionStrength, avgResistance, riskLevel, riskColor,
                allies: analyzed.filter(a => a.archetype === 'Ally').length,
                resistors: analyzed.filter(a => ['Defender', 'Burned Veteran', 'Gatekeeper'].includes(a.archetype)).length,
                barLabels, barDatasets
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderBarChart(
                        'resistanceBarChart', barLabels, barDatasets, this.chartInstance,
                        { title: 'Resistance Level & Influence Weight' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('resisttype', {
                    coalitionStrength, avgResistance, riskLevel, timestamp: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const stakeholderDetail = r.stakeholders.map(s =>
                `- ${s.name}: ${s.archetype} (Influence: ${s.influence}/5, Resistance: ${s.resistanceLevel}%)
  Scores: Change=${s.scores.q1}, Info=${s.scores.q2}, Past=${s.scores.q3}, Influence=${s.scores.q4}
  Engagement Plan: ${s.engagementPlan.join(' | ')}`
            ).join('\n');

            return `ACT AS: An Organizational Change Management Expert (Kotter, ADKAR, Bridges Transition Model).

## THE DATA (RESISTANCE RADAR)
Overall Resistance: ${r.avgResistance}% | Risk Level: ${r.riskLevel}
Coalition Strength: ${r.coalitionStrength}% (ally influence / total influence)
Balance: ${r.allies} allies vs ${r.resistors} resistors

### Archetype Distribution: ${Object.entries(r.archetypeCounts).filter(([,v]) => v > 0).map(([k,v]) => `${k}: ${v}`).join(', ')}

### Per-Person Profiles & Engagement Plans:
${stakeholderDetail}

## YOUR MISSION
1. **Power Map Analysis:** With coalition strength at ${r.coalitionStrength}%, is the change coalition viable? Identify the most dangerous resistance pattern.
2. **Personalized Engagement Scripts:** For each Defender and Burned Veteran, write a 3-step engagement script (opening move, the ask, the commitment).
3. **Coalition Amplification:** How should Allies (influence-weighted) be deployed to convert Neutrals? Design a social proof strategy.
4. **Gatekeeper Neutralization:** Propose structural changes that make information hoarding impossible.
5. **Leading Indicators:** List 3 behavioral signals that resistance is shifting, so the change team can adapt in real-time.

TONE: Politically savvy, empathetic to fear of change, relentlessly focused on building the winning coalition.`;
        }
    }));
});
