document.addEventListener('alpine:init', () => {
    Alpine.data('repairKitComponent', () => ({
        // Tool F #1 — Transformation Repair Kit (5-pattern diagnostic)
        // Anchored to: book's Tool F appendix (Ch.4 + Ch.7).
        // Funnels users into the 5 named failure-pattern cures.
        loading: false,
        result: null,
        chartInstance: null,

        patterns: {
            featureFactory: {
                label: 'Feature Factory',
                icon: 'fa-conveyor-belt',
                color: 'text-blue-400',
                blurb: 'Shipping features but no business value moves.',
                questions: [
                    { q: 'Is bonus tied to story-points / output (vs. lagging customer KPI)?', dir: 'yes-bad' },
                    { q: 'Are <10% of features killed after launch when value is unclear?',         dir: 'yes-bad' },
                    { q: 'Does fewer than 1-in-3 stories have a measurable hypothesis?',          dir: 'yes-bad' }
                ],
                cure: 'Tie bonuses to lagging metrics (NPS, conversion, churn). Add a kill-rate KPI (target: 25%+ stories killed pre-launch). Require every story to ship with a falsifiable hypothesis.',
                cureRoi: 4
            },
            cloudBillShock: {
                label: 'Cloud Bill Shock',
                icon: 'fa-cloud-bolt',
                color: 'text-orange-400',
                blurb: 'OPEX exploded after lift-and-shift; nobody owns it.',
                questions: [
                    { q: 'Is cloud spend growing >20% MoM unexplained?',                           dir: 'yes-bad' },
                    { q: 'Is <60% of cloud spend properly tagged to a team / cost-centre?',        dir: 'yes-bad' },
                    { q: 'Are dev/test environments NOT auto-shutdown out of hours?',              dir: 'yes-bad' }
                ],
                cure: 'Stand up FinOps practice. Daily Cost Ticker on every team dashboard. Auto-shutdown non-prod at 6 PM (saves 50-60%). Every team gets a monthly cloud budget — overage triggers conversation.',
                cureRoi: 5
            },
            waterScrumFall: {
                label: 'Water-Scrum-Fall',
                icon: 'fa-water-ladder',
                color: 'text-cyan-400',
                blurb: '2-week sprints buried inside 4-month approval chains.',
                questions: [
                    { q: 'Does upstream signoff (PRD/Legal/Risk) take >4 weeks before a sprint can start?', dir: 'yes-bad' },
                    { q: 'Does downstream signoff (UAT/Comms/Audit) take >4 weeks after a sprint?',         dir: 'yes-bad' },
                    { q: 'Are Legal / Risk / Compliance NOT embedded in the squad daily?',                  dir: 'yes-bad' }
                ],
                cure: 'Embed a Lawyer + Risk SME inside the squad (attend daily standups). Expand Definition of Done to include compliance review IN-sprint. Pre-shift review work; eliminate post-sprint gates.',
                cureRoi: 5
            },
            zombieScrum: {
                label: 'Zombie Agile',
                icon: 'fa-skull',
                color: 'text-gray-400',
                blurb: 'Ceremonies are alive but the spirit is dead. Agile has become a synonym for "more meetings."',
                questions: [
                    { q: 'Are retros a check-the-box ritual with no follow-through actions?',       dir: 'yes-bad' },
                    { q: 'Is the Product Owner unable to say "no" to senior stakeholders?',         dir: 'yes-bad' },
                    { q: 'Does the team feel disconnected from the "why" — no clear enemy / mission?', dir: 'yes-bad' }
                ],
                cure: 'Kill the jargon. Refocus on the enemy (named fintech threat). Launch a 90-day Crisis Tiger Team with explicit P&L target. Refresh PO with veto authority signed by exec sponsor.',
                cureRoi: 3
            },
            innovationTheater: {
                label: 'Innovation Theater',
                icon: 'fa-masks-theater',
                color: 'text-purple-400',
                blurb: 'Lab wins design awards; zero code reaches core.',
                questions: [
                    { q: 'Do <10% of Lab prototypes ever hit core production?',                    dir: 'yes-bad' },
                    { q: 'Is the Lab KPI "ideas generated" rather than "code deployed to core"?',  dir: 'yes-bad' },
                    { q: 'Are Lab engineers physically/organisationally separate from product squads?', dir: 'yes-bad' }
                ],
                cure: 'Stop funding research without production paths. Insource Lab engineers into Core Product Squads. Change Lab KPI to "code deployed to core" only. Tie Lab budget to product squad uptake.',
                cureRoi: 4
            }
        },

        patternKeys: ['featureFactory', 'cloudBillShock', 'waterScrumFall', 'zombieScrum', 'innovationTheater'],

        // Each question is answered with a 0-3 severity (0=no/never, 3=yes/always)
        answers: {
            featureFactory:    [0, 0, 0],
            cloudBillShock:    [0, 0, 0],
            waterScrumFall:    [0, 0, 0],
            zombieScrum:       [0, 0, 0],
            innovationTheater: [0, 0, 0]
        },

        severityFor(key) {
            const arr = this.answers[key] || [0, 0, 0];
            const sum = arr.reduce((a, b) => a + (parseInt(b) || 0), 0);   // 0..9
            const pct = Math.round((sum / 9) * 100);
            let label, color, bg;
            if (pct >= 70)      { label = 'ACUTE',     color = 'text-red-400',    bg = 'bg-red-500/15 border-red-500/40'; }
            else if (pct >= 45) { label = 'MODERATE',  color = 'text-amber-400',  bg = 'bg-amber-500/15 border-amber-500/40'; }
            else if (pct >= 20) { label = 'EARLY',     color = 'text-yellow-400', bg = 'bg-yellow-500/15 border-yellow-500/40'; }
            else                { label = 'CLEAN',     color = 'text-green-400',  bg = 'bg-green-500/15 border-green-500/40'; }
            return { score: pct, label, color, bg };
        },

        get overallSeverity() {
            const scores = this.patternKeys.map(k => this.severityFor(k).score);
            return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('repairkit', 'radar');
                Alpine.store('gamification')?.trackCalculation('Repair Kit');
            } catch (_) {}
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const summary = this.patternKeys.map(k => {
                const meta = this.patterns[k];
                const sev = this.severityFor(k);
                return {
                    key: k, label: meta.label, icon: meta.icon, color: meta.color,
                    blurb: meta.blurb, cure: meta.cure, cureRoi: meta.cureRoi,
                    severity: sev.score, severityLabel: sev.label, severityColor: sev.color, severityBg: sev.bg,
                    answers: this.answers[k]
                };
            });

            // Cure prioritisation: severity * cureRoi (higher = address first)
            const cures = [...summary]
                .filter(s => s.severity >= 20)
                .map(s => ({ ...s, cureScore: s.severity * s.cureRoi }))
                .sort((a, b) => b.cureScore - a.cureScore);

            const overall = this.overallSeverity;
            // The average of five hides a single acute pattern, so the worst ones count on their own.
            const acute = summary.filter(s => s.severity >= 70).length;
            const rising = summary.filter(s => s.severity >= 45).length;
            let tier;
            if (overall >= 60)      tier = { label: 'TRANSFORMATION-AT-RISK', color: 'text-red-400',    desc: 'Multiple acute failure patterns. Stop adding scope; run the cures sequentially.' };
            else if (overall >= 35 || acute || rising > 1) tier = { label: 'COURSE-CORRECT-NOW',     color: 'text-amber-400',  desc: 'One or more patterns are gaining momentum. Address the top one this quarter.' };
            else if (overall >= 15 || rising) tier = { label: 'WATCHFUL',                color: 'text-yellow-400', desc: 'Early signals only. Maintain monthly check-ins on these dimensions.' };
            else                    tier = { label: 'HEALTHY',                 color: 'text-green-400',  desc: 'No major failure patterns active. Keep the diagnostic running quarterly.' };

            this.result = {
                summary, cures, overall, tier,
                radarLabels: summary.map(s => s.label),
                // Invert severity so higher = healthier on the radar
                radarValues: summary.map(s => Math.max(1, (100 - s.severity) / 20))
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'repairKitChart',
                        this.result.radarLabels,
                        this.result.radarValues,
                        [4, 4, 4, 4, 4],
                        this.chartInstance,
                        { max: 5, label: 'Pattern health', benchmarkLabel: 'Healthy threshold' }
                    );
                }
            });

            try {
                window.StorageHelpers?.save('repairkit', {
                    overall, tier: tier.label,
                    pattern_severities: Object.fromEntries(summary.map(s => [s.key, s.severity])),
                    timestamp: Date.now()
                }, 10);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const sevList = r.summary.map(s => `- ${s.label}: ${s.severity}/100 (${s.severityLabel})`).join('\n');
            const cureList = r.cures.length
                ? r.cures.map((c, i) => `${i + 1}. ${c.label} (severity ${c.severity}/100, ROI ${c.cureRoi}/5) — Cure: ${c.cure}`).join('\n\n')
                : 'No active failure patterns; maintain quarterly diagnostic.';

            return `ACT AS: A Transformation Office Director writing the quarterly portfolio review for the executive committee.

## DATA (TRANSFORMATION REPAIR KIT — TOOL F)
Overall severity: ${r.overall}/100 (${r.tier.label})
${r.tier.desc}

### Pattern Severities
${sevList}

### Cures Ordered By ROI × Severity
${cureList}

## YOUR MISSION
1. **Executive Summary** (3 sentences): What is the pattern, why does it matter for the bank, what are we doing about it.
2. **Sequenced Plan**: Pick the top TWO cures only. Build a 90-day plan for each (Week 1-4 = stabilise, Week 5-8 = pilot, Week 9-12 = scale). Name the accountable executive.
3. **Anti-Pattern Watch**: For each cure, name the failure mode that could re-introduce the pattern (e.g. embedded lawyers becoming new bottleneck) and the early-warning metric to track it.
4. **Combined Risk**: Are any of these patterns more dangerous together than apart? (e.g. Feature Factory + Innovation Theater = Roadmap Theater).
5. **Board Ask**: Specify the exact decision the board needs to make and the dollar / OPEX cost of NOT making it.
6. **Comms**: Draft a 4-line all-hands message that frames this not as failure but as the cost of moving fast.

TONE: Honest, specific, executive-ready. End with: "If we do nothing for 6 months, here is what breaks first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('radar'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Prompt copied for transformation report.', 'success');
            });
        }
    }));
});
