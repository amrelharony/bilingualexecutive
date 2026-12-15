document.addEventListener('alpine:init', () => {
    Alpine.data('agileTalentRadarComponent', () => ({
        // Agile Talent Radar (book lines 4585-4602, Ch.8)
        // 5-axis spider chart with the canonical axes:
        //   1. Tech Fluency      — Can they speak to developers?
        //   2. Business Acumen   — Do they understand how we make money?
        //   3. Data Literacy     — Can they query or interpret data?
        //   4. Empathy / EQ      — Can they navigate political friction?
        //   5. Change Tolerance  — Can they handle ambiguity?
        //
        // The Rule of Spikes: don't hire 3/5 generalists. Hire Spiky Profiles
        // that complement the existing squad shape.

        loading: false,
        result: null,
        chartInstance: null,

        candidate: { name: '', role: 'Product Owner' },
        roles: ['Product Owner', 'Tech Lead', 'Data Steward', 'Scrum Master', 'CDO / Bilingual Exec', 'Risk SME', 'Other'],
        scores: { tech: 3, business: 3, data: 3, eq: 3, change: 3 },

        // Canonical squad target shapes — what makes a "spiky" profile complementary?
        squadTargets: {
            'Product Owner':         { tech: 3, business: 5, data: 4, eq: 5, change: 4 },
            'Tech Lead':             { tech: 5, business: 3, data: 4, eq: 4, change: 4 },
            'Data Steward':          { tech: 4, business: 3, data: 5, eq: 3, change: 4 },
            'Scrum Master':          { tech: 3, business: 3, data: 3, eq: 5, change: 5 },
            'CDO / Bilingual Exec':  { tech: 4, business: 5, data: 4, eq: 5, change: 5 },
            'Risk SME':              { tech: 3, business: 5, data: 4, eq: 3, change: 3 },
            'Other':                 { tech: 4, business: 4, data: 4, eq: 4, change: 4 }
        },

        axes: [
            { id: 'tech',     label: 'Tech Fluency',     desc: 'Can they speak to developers?',                  color: 'text-blue-300' },
            { id: 'business', label: 'Business Acumen',  desc: 'Do they understand how we make money?',          color: 'text-amber-300' },
            { id: 'data',     label: 'Data Literacy',    desc: 'Can they query or interpret data?',              color: 'text-cyan-300' },
            { id: 'eq',       label: 'Empathy / EQ',     desc: 'Can they navigate political friction?',          color: 'text-rose-300' },
            { id: 'change',   label: 'Change Tolerance', desc: 'Can they handle ambiguity?',                     color: 'text-fuchsia-300' }
        ],

        init() {
            try { } catch (_) {}
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('talentradar', 'radar');
                Alpine.store('gamification')?.trackCalculation('Agile Talent Radar');
            } catch (_) {}

            this.loading = true;
            this.result = null;
            try { this.runMath(); } finally { this.loading = false; }
        },

        runMath() {
            const s = this.scores;
            const target = this.squadTargets[this.candidate.role] || this.squadTargets['Other'];

            const values = this.axes.map(a => parseInt(s[a.id]) || 0);
            const targetVals = this.axes.map(a => target[a.id]);
            const avg = values.reduce((x, y) => x + y, 0) / values.length;
            const max = Math.max(...values);
            const min = Math.min(...values);
            const stdDev = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / values.length);

            // Spike score: 100 = single-spike profile (high stddev), 0 = flat 3/5 generalist.
            const spikeScore = Math.min(100, Math.round(stdDev * 50));

            // Identify spikes (>=4) and gaps (<=2).
            const spikes = this.axes.filter(a => s[a.id] >= 4).map(a => a.label);
            const gaps   = this.axes.filter(a => s[a.id] <= 2).map(a => a.label);

            // Match to role target: how well does this candidate fill the role's expected shape?
            // Per axis: deficit = max(0, target - actual). Sum deficits → role-fit penalty.
            const deficits = this.axes.map(a => ({
                axis: a.label,
                actual: s[a.id],
                target: target[a.id],
                gap: Math.max(0, target[a.id] - s[a.id])
            }));
            const totalDeficit = deficits.reduce((sum, d) => sum + d.gap, 0);
            const roleFit = Math.max(0, Math.round(100 - totalDeficit * 12));
            // A rating can be above the generic low-score cutoff and still
            // fall short of this role's target. Use the same deficits as roleFit.
            const missing = deficits.filter(d => d.gap > 0).sort((a, b) => b.gap - a.gap);
            const targetNote = missing.length
                ? missing.map(d => d.axis + ' is ' + d.actual + '/5 against a target of ' + d.target + '/5.').join(' ')
                : 'All five role targets are met.';

            // Verdict
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (roleFit >= 75 && (spikeScore < 25 || min >= 4 || roleFit === 100)) {
                verdict = 'STRONG ROLE FIT';
                verdictColor = 'text-green-400';
                verdictBg = 'bg-green-500/15 border-green-500/40';
                verdictTitle = 'Strong fit for ' + this.candidate.role;
                verdictDesc = 'Role fit ' + roleFit + '/100. ' + (min === max
                    ? 'All five skills scored ' + min + '/5.'
                    : 'Ratings range from ' + min + ' to ' + max + ' out of 5.');
                action = missing.length ? 'Check examples of applied skills against the remaining role requirements.'
                    : 'Ask for work samples that demonstrate these skills in practice.';
            } else if (spikeScore < 25) {
                verdict = 'EVEN PROFILE';
                verdictColor = 'text-amber-400';
                verdictBg = 'bg-amber-500/15 border-amber-500/40';
                verdictTitle = 'Similar ratings across the assessed skills';
                verdictDesc = 'Average rating ' + avg.toFixed(1) + '/5. Role fit ' + roleFit + '/100.';
                action = 'Request examples against the largest gaps in the target role.';
            } else if (roleFit >= 75) {
                verdict = 'STRONG SPIKY MATCH';
                verdictColor = 'text-green-400';
                verdictBg = 'bg-green-500/15 border-green-500/40';
                verdictTitle = `Strong Spiky Match for ${this.candidate.role}.`;
                verdictDesc = `Spike score ${spikeScore}/100 with role fit ${roleFit}/100. Strengths include ${spikes.join(', ')}.`;
                action = 'Ask for a work sample that demonstrates ' + missing[0].axis + '.';
            } else if (roleFit >= 50) {
                verdict = 'WORKABLE BUT BACKFILL NEEDED';
                verdictColor = 'text-amber-400';
                verdictBg = 'bg-amber-500/15 border-amber-500/40';
                verdictTitle = `Workable Spiky Profile for ${this.candidate.role} — but backfill required.`;
                verdictDesc = `Spike score ${spikeScore}/100 with role fit ${roleFit}/100.`;
                action = 'Explore team support for ' + missing[0].axis + '.';
            } else {
                verdict = 'WRONG SHAPE FOR ROLE';
                verdictColor = 'text-red-400';
                verdictBg = 'bg-red-500/15 border-red-500/40';
                verdictTitle = `Wrong shape for ${this.candidate.role}.`;
                verdictDesc  = `Spike score ${spikeScore}/100 with role fit only ${roleFit}/100. Their spikes don't match the role's needs.`;
                action = 'Review the unmet role targets and ask for evidence before drawing a conclusion.';
            }

            this.result = {
                values, targetVals, avg: Math.round(avg * 10) / 10, max, min,
                spikeScore, spikes, gaps,
                deficits, roleFit, targetNote, targetRole: this.candidate.role,
                verdict, verdictColor, verdictBg, verdictTitle, verdictDesc: verdictDesc + ' ' + targetNote, action,
                radarLabels: this.axes.map(a => a.label)
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'agileTalentRadarChart',
                        this.result.radarLabels,
                        values, targetVals,
                        this.chartInstance,
                        { max: 5, label: this.candidate.name || 'Candidate', benchmarkLabel: `${this.candidate.role} target shape`, title: 'Agile Talent Radar' }
                    );
                }
            });

            try {
                window.StorageHelpers?.save('agile-talent-radar', {
                    name: this.candidate.name, role: this.candidate.role,
                    scores: { ...s }, spikeScore, roleFit, verdict,
                    timestamp: Date.now()
                }, 10);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const scoreList = r.deficits.map(d => `- ${d.axis}: ${d.actual}/5 (target for ${r.targetRole}: ${d.target}/5)`).join('\n');
            const roleCheck = r.deficits.some(d => d.gap > 0)
                ? 'Identify the largest shortfall against the target and suggest a work sample to assess it.'
                : 'All targets are met. Suggest a work sample to verify the strongest ratings.';

            return `ACT AS: An Agile Hiring Manager applying the canonical Agile Talent Radar (book Ch.8) to a candidate evaluation.

## DATA
- **Candidate**: ${this.candidate.name || '(unnamed)'}
- **Target role**: ${r.targetRole}
- **5-axis spike profile**:
${scoreList}
- **Spike score**: ${r.spikeScore}/100 (100 = single-spike, 0 = flat generalist)
- **Role fit**: ${r.roleFit}/100
- **Verdict**: ${r.verdict}

## YOUR MISSION
1. **Honest read** (2 sentences): Should this candidate be hired for this role? Don't soften the answer.
2. **The Spike**: Identify the candidate's strongest axis. Which squad-position would maximise that spike's value?
3. **Role requirements**: ${r.targetNote} ${roleCheck}
4. **Anti-pattern watch**: The book warns against the "Mediocre Generalist." If this candidate is 3/5 on everything, name the failure mode you'd expect at month 6.
5. **Reference-check question**: Give me ONE specific question I can ask their previous manager that will validate or destroy their highest-scored axis.

TONE: Hiring-manager direct, no HR-jargon, optimised for hiring decisions made in under 30 minutes.`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Talent-Radar prompt copied.', 'success');
            });
        }
    }));
});
