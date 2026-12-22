document.addEventListener('alpine:init', () => {
    Alpine.data('waterScrumFallComponent', () => ({
        // Phase 2.2 — Water-Scrum-Fall Detector (Ch.4)
        // Measures sprint speed wasted in upstream/downstream waterfall chains.
        loading: false,
        result: null,

        sprint: { weeks: 2, teamSize: 6, hourlyRate: 100 },

        upstream: [
            { name: 'Product Brief / PRD signoff', days: 10, embedded: false },
            { name: 'Legal / Privacy review',       days: 14, embedded: false },
            { name: 'Risk / Compliance review',     days: 10, embedded: false },
            { name: 'Architecture / EARB review',   days: 7,  embedded: false }
        ],

        downstream: [
            { name: 'UAT / Business sign-off',      days: 10, embedded: false },
            { name: 'Marketing / Comms approval',   days: 7,  embedded: false },
            { name: 'Change Advisory Board',        days: 5,  embedded: false },
            { name: 'Audit / Compliance close-out', days: 10, embedded: false }
        ],

        addUpstream()   { this.upstream.push({   name: window.RadarRows.next([...this.upstream, ...this.downstream], 'New gate'), days: 5, embedded: false }); },
        removeUpstream(i){ this.upstream.splice(i, 1); },
        addDownstream() { this.downstream.push({ name: window.RadarRows.next([...this.upstream, ...this.downstream], 'New gate'), days: 5, embedded: false }); },
        removeDownstream(i){ this.downstream.splice(i, 1); },

        calculate() {
            try { Alpine.store('gamification')?.trackToolUse('waterscrumfall', 'radar'); Alpine.store('gamification')?.trackCalculation('Water-Scrum-Fall'); } catch (_) {}
            this.loading = true; this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            // Embedded SMEs effectively halve the gate's days
            const eff = gate => Math.max(0, Number(gate.days)) / (gate.embedded ? 2 : 1);
            const upstreamDays   = this.upstream.reduce((s, g) => s + eff(g), 0);
            const downstreamDays = this.downstream.reduce((s, g) => s + eff(g), 0);
            const sprintDays = (parseInt(this.sprint.weeks) || 2) * 5;
            const totalDays = upstreamDays + sprintDays + downstreamDays;
            const flowEfficiency = sprintDays / Math.max(1, totalDays); // 0..1
            const speedLossPct = Math.round((1 - flowEfficiency) * 100);

            // Bottleneck: longest single non-embedded gate
            const all = [...this.upstream.map(g => ({...g, side:'up'})), ...this.downstream.map(g => ({...g, side:'down'}))];
            const gates = window.RadarRows?.labeled(all) ?? all;
            const bottlenecks = gates.map(g => ({ ...g, days: eff(g) }))
                    .filter(g => g.days > 0).sort((a, b) => b.days - a.days).slice(0, 3);

            // Cost of the wait time (team idle)
            const teamSize = parseInt(this.sprint.teamSize) || 6;
            const hourlyRate = parseInt(this.sprint.hourlyRate) || 100;
            const waitCost = (upstreamDays + downstreamDays) * 8 * teamSize * hourlyRate;

            // Verdict
            let verdict;
            if (flowEfficiency <= 0.2)      verdict = { label: 'WATER-SCRUM-FALL CONFIRMED',  color: 'text-red-400',    desc: '20% or less of cycle time is actual sprint work. Embed SMEs in the squad immediately.' };
            else if (speedLossPct >= 60) verdict = { label: 'AGILE FACADE',                color: 'text-amber-400',  desc: 'Sprint exists but is buried inside waterfall gates. The squad can\'t move faster than the slowest gate.' };
            else if (speedLossPct >= 40) verdict = { label: 'GATE DRAG',                   color: 'text-yellow-400', desc: 'Some gates are hurting flow. Pick the top 2 to embed first.' };
            else                          verdict = { label: 'HEALTHY FLOW',                color: 'text-green-400',  desc: 'Most cycle time is actual work. Keep going.' };

            // Recommendations: which gates to embed
            const recs = gates.filter(g => !g.embedded && g.days > 0).sort((a, b) => b.days - a.days).slice(0, 3)
                .map(g => `Embed ${g.name} into the squad (current ${g.days} days → halved or eliminated).`);

            this.result = { upstreamDays, downstreamDays, sprintDays, totalDays, flowEfficiency, speedLossPct, bottlenecks, waitCost, verdict, recs, up: this.upstream.map(g => ({ ...g })), down: this.downstream.map(g => ({ ...g })) };

            try { window.StorageHelpers?.save('waterscrumfall', { speedLossPct, verdict: verdict.label, timestamp: Date.now() }, 10); } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const upList = this.upstream.map(g => `- ${g.name}: ${g.days}d` + (g.embedded ? ' (embedded)' : '')).join('\n');
            const dnList = this.downstream.map(g => `- ${g.name}: ${g.days}d` + (g.embedded ? ' (embedded)' : '')).join('\n');
            return `ACT AS: A COO designing a Water-Scrum-Fall remediation plan.

## DATA
Sprint length: ${this.sprint.weeks} weeks (${r.sprintDays} working days)
Total cycle time: ${r.totalDays} days
Flow efficiency: ${(r.flowEfficiency * 100).toFixed(0)}%
Speed loss vs sprint-only: ${r.speedLossPct}%
Wait cost per cycle: $${Math.round(r.waitCost).toLocaleString()}
Verdict: ${r.verdict.label} — ${r.verdict.desc}

### Upstream gates
${upList}

### Downstream gates
${dnList}

### ${r.bottlenecks.length ? 'Longest effective delays' : 'No reported gate delays'}
${r.bottlenecks.map(b => '- ' + b.name + ' (' + b.days + 'd, ' + b.side + 'stream)').join('\n')}

## YOUR MISSION
1. Pick the top 2 gates to EMBED in the squad first. Justify with risk/cost.
2. For each, name (a) the SME role, (b) the one ceremony they should attend, (c) the SLA/escalation path when they say no.
3. Identify which gates can be REMOVED entirely (vs just embedded). Why.
4. Draft a 1-paragraph memo to the heads of Legal / Risk / Marketing explaining why their teams need to send people INTO the squad rather than reviewing artefacts after-the-fact.
5. Define the metric the COO will watch monthly to confirm flow is improving.

TONE: Operational, executive-ready. End with: "We will measure success by..."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Memo prompt copied.', 'success');
            });
        }
    }));
});
