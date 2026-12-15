// Ch.8 — T-shaped vs I-shaped skill profiles
document.addEventListener('alpine:init', () => {
    Alpine.data('tShapeScanComponent', () => ({
        result: null,
        loading: false,
        chartInstance: null,
        members: [
            { name: 'Member 1', depth: 7, breadth: { business: 3, tech: 2, data: 2, leadership: 3 } },
            { name: 'Member 2', depth: 6, breadth: { business: 2, tech: 4, data: 3, leadership: 2 } }
        ],
        domains: ['business', 'tech', 'data', 'leadership'],
        domainLabels: { business: 'Business', tech: 'Tech', data: 'Data', leadership: 'Leadership' },

        addMember() {
            if (this.members.length >= 6) return;
            const n = this.members.length + 1;
            this.members.push({ name: 'Member ' + n, depth: 5, breadth: { business: 3, tech: 3, data: 3, leadership: 3 } });
        },

        removeMember(index) {
            if (this.members.length <= 1) return;
            this.members.splice(index, 1);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('tshape', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        stdDev(arr) {
            const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
            return Math.sqrt(arr.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / arr.length);
        },

        runAnalysis() {
            const analyzed = this.members.map(m => {
                const depth = Math.max(1, Math.min(10, parseInt(m.depth) || 5));
                const breadthScores = this.domains.map(d => Math.max(1, Math.min(5, parseInt(m.breadth[d]) || 3)));
                const breadthAvg = breadthScores.reduce((s, v) => s + v, 0) / breadthScores.length;
                const tRatio = Math.round((breadthAvg / depth) * 100) / 100;

                let profile, profileColor;
                // Depth has ten points, each breadth domain has five.
                if (depth >= 7 && breadthAvg >= 3.5) { profile = 'T-Shaped'; profileColor = 'text-green-400'; }
                else if (depth < 7 && breadthAvg >= 3.5) { profile = 'Dash-Shaped'; profileColor = 'text-yellow-400'; }
                else if (breadthAvg >= 2.5) { profile = 'Emerging T'; profileColor = 'text-cyan-400'; }
                else { profile = 'I-Shaped'; profileColor = 'text-blue-400'; }

                return { name: m.name, depth, breadthScores, breadthAvg: Math.round(breadthAvg * 10) / 10, tRatio, profile, profileColor };
            });

            // Team diversity = std_dev of breadth averages across members
            const breadthAvgs = analyzed.map(m => m.breadthAvg);
            const teamDiversity = Math.round(this.stdDev(breadthAvgs) * 100) / 100;

            // Collaboration readiness = min breadth value across entire team
            const allBreadthValues = analyzed.flatMap(m => m.breadthScores);
            const collaborationReadiness = Math.min(...allBreadthValues);

            // Coverage map: domains covered by at least one member with breadth >= 3
            const coverageMap = {};
            this.domains.forEach((d, i) => {
                const coveringMembers = analyzed.filter(m => m.breadthScores[i] >= 3);
                coverageMap[this.domainLabels[d]] = { covered: coveringMembers.length > 0, count: coveringMembers.length, names: coveringMembers.map(m => m.name) };
            });

            // Vulnerability: domains where max breadth < 2
            const vulnerability = [];
            this.domains.forEach((d, i) => {
                const maxBreadth = Math.max(...analyzed.map(m => m.breadthScores[i]));
                if (maxBreadth < 2) {
                    vulnerability.push({ domain: this.domainLabels[d], maxScore: maxBreadth });
                }
            });

            // Team averages
            const teamDepthAvg = Math.round((analyzed.reduce((s, m) => s + m.depth, 0) / analyzed.length) * 10) / 10;
            const teamBreadthAvg = Math.round((breadthAvgs.reduce((s, v) => s + v, 0) / breadthAvgs.length) * 10) / 10;
            const teamTRatio = Math.round((teamBreadthAvg / teamDepthAvg) * 100) / 100;

            // Domain coverage averages for chart
            const domainCoverage = this.domains.map((d, i) => ({
                domain: this.domainLabels[d],
                avg: Math.round((analyzed.reduce((s, m) => s + m.breadthScores[i], 0) / analyzed.length) * 10) / 10
            }));

            // Chart: grouped bar (one dataset per member)
            const barLabels = this.domains.map(d => this.domainLabels[d]);
            const barDatasets = analyzed.map((m, idx) => ({
                label: m.name,
                data: m.breadthScores,
                backgroundColor: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'][idx] || '#6b7280'
            }));

            this.result = {
                members: analyzed, teamDepthAvg, teamBreadthAvg, teamTRatio,
                teamDiversity, collaborationReadiness, coverageMap, vulnerability,
                domainCoverage, barLabels, barDatasets,
                profileDistribution: analyzed.reduce((acc, m) => { acc[m.profile] = (acc[m.profile] || 0) + 1; return acc; }, {})
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderBarChart(
                        'tShapeBarChart', barLabels, barDatasets, this.chartInstance,
                        { title: 'Team Breadth by Domain (Grouped)' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('tshape', {
                    teamTRatio, teamDiversity, collaborationReadiness, vulnerability, timestamp: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const memberDetail = r.members.map(m =>
                `- ${m.name}: Depth ${m.depth}/10, Breadth ${m.breadthAvg}/5, T-Ratio ${m.tRatio} (${m.profile})`
            ).join('\n');
            const coverageDetail = Object.entries(r.coverageMap).map(([d, v]) =>
                `- ${d}: ${v.covered ? 'COVERED' : 'UNCOVERED'} (${v.count} members: ${v.names.join(', ') || 'none'})`
            ).join('\n');
            const vulnDetail = r.vulnerability.length > 0
                ? r.vulnerability.map(v => `- ${v.domain}: max breadth only ${v.maxScore}/5 -- CRITICAL VULNERABILITY`).join('\n')
                : 'No vulnerable domains.';

            return `ACT AS: A Talent Strategist and Team Design Consultant for agile product organizations.

## THE DATA (T-SHAPE TEAM SCAN)
Team Size: ${r.members.length} | Avg Depth: ${r.teamDepthAvg}/10 | Avg Breadth: ${r.teamBreadthAvg}/5
Team T-Ratio: ${r.teamTRatio} | Diversity Index: ${r.teamDiversity} (higher = more diverse)
Collaboration Readiness: ${r.collaborationReadiness}/5 (weakest breadth across all members)

### Individual Profiles:
${memberDetail}

### Domain Coverage Map (breadth >= 3):
${coverageDetail}

### Vulnerability Assessment (max breadth < 2):
${vulnDetail}

## YOUR MISSION
1. **Collaboration Gap Analysis:** With collaboration readiness at ${r.collaborationReadiness}/5, identify which domain gaps will cause handoff bottlenecks and blocked decisions.
2. **Vulnerability Triage:** For each vulnerable domain, propose whether to HIRE externally or TRAIN internally, with cost-benefit rationale.
3. **Pairing Strategy:** Design specific pairing assignments: who mentors whom, on what domain, for how long. Use the T-ratio data to match I-shaped specialists with Dash-shaped generalists.
4. **Team Diversity Leverage:** Diversity index is ${r.teamDiversity}. Explain whether this is too homogeneous (groupthink risk) or healthy, and what structural changes would optimize it.
5. **90-Day Skill Sprint:** For each member, prescribe one specific skill to develop and one stretch assignment.

TONE: Practical, data-driven, oriented toward agile product team design.`;
        }
    }));
});
