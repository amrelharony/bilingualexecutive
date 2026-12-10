// Ch.2 / Ch.5 — Data Swamp → Data Mesh escape
document.addEventListener('alpine:init', () => {
    Alpine.data('swampEscapeComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,

        metrics: { dataQuality: 30, teamMorale: 60, budget: 100 },
        history: [],
        outcome: null,
        currentDecision: null,
        consecutiveNegative: 0,
        choiceFlags: {}, // Tracks choices for branching: { round1: 'catalog' | 'shipfast' | 'consultant', ... }

        narratorMood: 'neutral', // Changes based on trajectory

        get narrator() {
            const dq = this.metrics.dataQuality;
            const m = this.metrics.teamMorale;
            if (dq > 60 && m > 50) return { mood: 'hopeful', prefix: 'Progress is visible.' };
            if (dq < 30 && m < 30) return { mood: 'grim', prefix: 'The swamp thickens around you.' };
            if (m < 30) return { mood: 'weary', prefix: 'The team moves in exhausted silence.' };
            if (dq > 50) return { mood: 'cautious', prefix: 'Faint light filters through the murk.' };
            return { mood: 'neutral', prefix: 'The path ahead remains uncertain.' };
        },

        getDecisions() {
            const flags = this.choiceFlags;
            return [
                {
                    round: 1, title: 'The Discovery', cost: 15,
                    narrative: 'Your data lake has become unusable. Reports contradict each other, pipelines break nightly, and the data team is demoralized. The CEO wants answers by quarter-end.',
                    choices: [
                        { id: 'catalog', label: 'Catalog Everything', desc: 'Full data audit: inventory every source, every table, every pipeline.', math: { dataQuality: 15, teamMorale: -10, budget: -20 }, feedback: 'The audit reveals 340 tables, 47 dead pipelines, and 12 duplicate data sources. Painful but illuminating. The team is exhausted but now has a map.' },
                        { id: 'shipfast', label: 'Ship Fast', desc: 'Ignore the mess. Build a new clean pipeline for the CEO report only.', math: { dataQuality: 5, teamMorale: 5, budget: -10 }, feedback: 'The CEO gets a shiny report, but it only covers 30% of the data. The old swamp? Still there, still rotting. You bought time, not a solution.' },
                        { id: 'consultant', label: 'Hire a Consultant', desc: 'Bring in an external data governance firm for a 4-week assessment.', math: { dataQuality: 10, teamMorale: -5, budget: -30 }, feedback: 'The consultants deliver a 200-page report with impressive frameworks. Your team rolls their eyes. Some good insights buried in jargon, but expensive.' }
                    ]
                },
                {
                    round: 2, title: 'The Pipeline Problem', cost: 20,
                    narrative: 'Half your ETL jobs fail silently every night. Data arrives late, duplicated, or not at all. The BI team has stopped trusting any dashboard.',
                    choices: [
                        { id: 'rebuild', label: 'Build New Pipelines', desc: 'Rebuild from scratch using modern orchestration (Airflow/dbt).', math: { dataQuality: 20, teamMorale: 10, budget: -25 }, feedback: 'Two months of hard work, but the new pipelines are observable, tested, and reliable. The team feels ownership and pride.' },
                        { id: 'manual', label: 'Manual Fix', desc: 'Assign 2 engineers to manually monitor and fix failures daily.', math: { dataQuality: 8, teamMorale: -15, budget: -5 }, feedback: 'The fires get put out, but the firefighters are burning out. Turnover risk is rising. You are paying engineers to babysit instead of build.' },
                        { id: 'ignore', label: 'Ignore It', desc: 'The dashboards are "directionally correct." Focus on new features.', math: { dataQuality: -10, teamMorale: -5, budget: 0 }, feedback: 'The swamp grows deeper. Finance discovers a $2M discrepancy caused by duplicate records. Trust in data hits rock bottom.' }
                    ]
                },
                {
                    round: 3, title: 'The Governance Question', cost: 15,
                    narrative: this._governanceNarrative(flags),
                    choices: this._governanceChoices(flags)
                },
                {
                    round: 4, title: 'The Quality Crisis', cost: 15,
                    narrative: 'A major customer-facing report shows wrong numbers. The VP of Sales is furious. The board asks: "Can we trust ANY of our data?"',
                    choices: [
                        { id: 'contracts', label: 'Data Contracts', desc: 'Implement formal data contracts between producer and consumer teams.', math: { dataQuality: 18, teamMorale: 5, budget: -15 }, feedback: 'Contracts force conversations that should have happened years ago. Producers now guarantee schema, freshness, and quality. Trust rebuilds slowly.' },
                        { id: 'testing', label: 'Automated Testing', desc: 'Add Great Expectations / dbt tests to every critical pipeline.', math: { dataQuality: 15, teamMorale: 10, budget: -10 }, feedback: 'Tests catch 23 data quality issues in the first week alone. The team gains confidence. Dashboards show green/red trust indicators.' },
                        { id: 'blame', label: 'Blame Game', desc: 'Launch an investigation to find who broke the report.', math: { dataQuality: -5, teamMorale: -20, budget: -5 }, feedback: 'The investigation finds "systemic issues." Two good engineers quit. The real problems remain, and now you have a fear-based culture.' }
                    ]
                },
                {
                    round: 5, title: 'The Future Architecture', cost: 20,
                    narrative: this._futureNarrative(flags),
                    choices: this._futureChoices(flags)
                }
            ];
        },

        _governanceNarrative(flags) {
            if (flags.round1 === 'consultant') {
                return 'The consultants are back with their framework. They recommend a hybrid model, and your team is skeptical but curious. Their report mapped data ownership gaps that nobody else saw.';
            }
            return 'Nobody knows who is responsible for what data. When something breaks, it is everyone and no one\'s problem.';
        },

        _governanceChoices(flags) {
            const base = [
                { id: 'mesh', label: 'Data Mesh', desc: 'Decentralize: each domain team owns their data as a product.', math: { dataQuality: 15, teamMorale: 5, budget: -15 }, feedback: 'Domain teams initially resist, but after training, they start treating data like a product. Quality improves at the source.' },
                { id: 'central', label: 'Central Data Team', desc: 'Create a dedicated data governance team that owns all standards.', math: { dataQuality: 12, teamMorale: -8, budget: -20 }, feedback: 'The central team becomes a bottleneck within weeks. Quality improves but speed tanks.' },
                { id: 'spreadsheet', label: 'Spreadsheet Tracking', desc: 'Create a shared Google Sheet to track data owners and issues.', math: { dataQuality: 3, teamMorale: 0, budget: -2 }, feedback: 'The spreadsheet is updated enthusiastically for 2 weeks, then abandoned.' }
            ];
            // Branch: if consultant was hired, unlock a better hybrid option
            if (flags.round1 === 'consultant') {
                base[2] = { id: 'hybrid', label: 'Consultant Hybrid Model', desc: 'Implement the consultant framework: federated ownership with central standards and automated quality gates.', math: { dataQuality: 20, teamMorale: 8, budget: -18 }, feedback: 'The consultant framework, adapted by your team, creates the best of both worlds. Central standards with distributed ownership. The expensive report finally pays off.' };
            }
            return base;
        },

        _futureNarrative(flags) {
            if (flags.round1 === 'catalog' && this.metrics.dataQuality > 50) {
                return 'Your early cataloging work pays off. You have a complete map of the data landscape, making migration planning far more precise. The fundamental question: rebuild or iterate?';
            }
            return 'You have made progress, but the fundamental question remains: rebuild the lake from scratch, or iterate on what you have?';
        },

        _futureChoices(flags) {
            const base = [
                { id: 'lakehouse', label: 'Lakehouse Migration', desc: 'Move to a modern lakehouse architecture (Delta/Iceberg). Clean break.', math: { dataQuality: 20, teamMorale: 8, budget: -30 }, feedback: 'Expensive and disruptive, but the team is energized by modern tooling. ACID transactions and schema evolution solve 80% of the swamp problems.' },
                { id: 'incremental', label: 'Incremental Cleanup', desc: 'Keep the current stack. Fix tables one domain at a time.', math: { dataQuality: 12, teamMorale: 3, budget: -10 }, feedback: 'Steady progress without disruption. Each sprint fixes one domain. In 6 months, half the lake is clean.' },
                { id: 'aimagic', label: 'AI Magic', desc: 'Deploy an AI tool that "automatically fixes data quality issues."', math: { dataQuality: 5, teamMorale: -5, budget: -20 }, feedback: 'The AI tool flags thousands of issues but cannot fix root causes. Expensive distraction.' }
            ];
            // Branch: catalog + high DQ = lakehouse is cheaper
            if (flags.round1 === 'catalog' && this.metrics.dataQuality > 50) {
                base[0] = { ...base[0], math: { dataQuality: 25, teamMorale: 12, budget: -20 }, feedback: 'Your earlier cataloging work made the migration plan surgical. You migrated only what mattered, cut costs, and the team executed with confidence. The map you built in round 1 was the best investment.' };
            }
            return base;
        },

        start() {
            Alpine.store('gamification').trackToolUse('swampescape', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.metrics = { dataQuality: 30, teamMorale: 60, budget: 100 };
            this.history = [];
            this.outcome = null;
            this.consecutiveNegative = 0;
            this.choiceFlags = {};
            this.loadRound();
        },

        loadRound() {
            if (this.round >= this.getDecisions().length) { this.endGame(); return; }
            this.currentDecision = this.getDecisions()[this.round];
        },

        makeChoice(idx) {
            const decision = this.currentDecision;
            const choice = decision.choices[idx];

            // Track choice for branching
            this.choiceFlags[`round${this.round + 1}`] = choice.id;

            // Apply math
            this.metrics.dataQuality = Math.max(0, Math.min(100, this.metrics.dataQuality + choice.math.dataQuality));
            this.metrics.teamMorale = Math.max(0, Math.min(100, this.metrics.teamMorale + choice.math.teamMorale));
            this.metrics.budget = Math.max(0, this.metrics.budget + choice.math.budget);

            // Compounding DQ: if DQ > 50, good choices get +5 bonus
            if (this.metrics.dataQuality > 50 && choice.math.dataQuality > 10) {
                this.metrics.dataQuality = Math.min(100, this.metrics.dataQuality + 5);
            }

            // Consecutive negative choices track morale collapse
            if (choice.math.teamMorale < 0) {
                this.consecutiveNegative++;
            } else {
                this.consecutiveNegative = 0;
            }

            // Morale collapse: 3 consecutive negative morale choices
            if (this.consecutiveNegative >= 3) {
                this.metrics.teamMorale = Math.max(0, this.metrics.teamMorale - 15);
            }

            this.history.push({
                round: this.round + 1,
                title: decision.title,
                choice: choice.label,
                feedback: choice.feedback,
                narrator: this.narrator,
                snapshot: { ...this.metrics }
            });

            // Fail: budget exhausted
            if (this.metrics.budget <= 0) {
                this.outcome = { ending: 'Budget Exhausted', desc: 'You ran out of money before fixing the swamp. The project is cancelled and a new vendor is brought in.', won: false, icon: 'fa-money-bill-wave' };
                this.gameOver = true;
                this._saveStats(false);
                Alpine.store('gamification').trackGameComplete(false);
                return;
            }

            // Fail: morale collapse
            if (this.metrics.teamMorale <= 0) {
                this.outcome = { ending: 'Team Exodus', desc: 'Your entire data team has quit. Three consecutive bad decisions broke their spirit. The swamp has claimed another victim.', won: false, icon: 'fa-person-walking-arrow-right' };
                this.gameOver = true;
                this._saveStats(false);
                Alpine.store('gamification').trackGameComplete(false);
                return;
            }

            this.round++;
            this.loadRound();
        },

        endGame() {
            this.gameOver = true;
            const m = this.metrics;
            let ending, desc, won, icon;

            if (m.dataQuality > 70 && m.teamMorale > 50) {
                ending = 'Crystal Lake';
                desc = 'The swamp is transformed. Clean data, motivated team, and a sustainable architecture. You are the hero of the data org. The map you built will guide the next generation.';
                won = true;
                icon = 'fa-gem';
            } else if (m.dataQuality > 40) {
                ending = 'Managed Pond';
                desc = 'Not perfect, but functional. The worst problems are fixed, dashboards are mostly trustworthy, and the team survived. Good enough for now.';
                won = false;
                icon = 'fa-water';
            } else {
                ending = 'Deeper Swamp';
                desc = 'Despite your efforts, the data lake is worse than when you started. Technical debt compounds. Time to update your resume.';
                won = false;
                icon = 'fa-skull-crossbones';
            }

            this.outcome = { ending, desc, won, icon };
            this._saveStats(won);
            Alpine.store('gamification').trackGameComplete(won);
        },

        _saveStats(won) {
            if (window.StorageHelpers) {
                const previous = window.StorageHelpers.loadLatest('swamp_escape_stats');
                const stats = { gamesPlayed: 0, wins: 0, endings: {}, bestDQ: 0 };
                if (previous && typeof previous === 'object' && !Array.isArray(previous)) Object.assign(stats, previous);
                stats.gamesPlayed++;
                if (won) stats.wins++;
                const ending = this.outcome?.ending || 'Unknown';
                stats.endings[ending] = (stats.endings[ending] || 0) + 1;
                stats.bestDQ = Math.max(stats.bestDQ, this.metrics.dataQuality);
                window.StorageHelpers.save('swamp_escape_stats', stats);
            }
        },

        restart() { this.active = false; this.gameOver = false; this.round = 0; },

        generatePrompt() {
            if (!this.outcome) return 'Complete the simulation first.';
            const o = this.outcome;
            const m = this.metrics;
            const pathText = this.history.map(h =>
                `Decision ${h.round} (${h.title}): Chose "${h.choice}" [${h.narrator.mood}] -> DQ: ${h.snapshot.dataQuality}, Morale: ${h.snapshot.teamMorale}, Budget: ${h.snapshot.budget}\nFeedback: ${h.feedback}`
            ).join('\n\n');
            const branchInfo = Object.entries(this.choiceFlags).map(([k, v]) => `${k}: ${v}`).join(', ');

            return `ACT AS: A Chief Data Officer and Data Platform Recovery Specialist.

## DATA SWAMP ESCAPE SIMULATION
- **Ending:** ${o.ending} - "${o.desc}"
- **Final Data Quality:** ${m.dataQuality}/100 | **Morale:** ${m.teamMorale}/100 | **Budget:** ${m.budget}/100
- **Branching Choices:** ${branchInfo}
- **Consecutive Negative Decisions:** ${this.consecutiveNegative}

## MY DECISION PATH
${pathText}

## YOUR MISSION
1. **Decision Audit:** Review each of my 5 choices. Which was the worst and why? Did my branching choices unlock or miss key opportunities?
2. **Optimal Path:** What is the ideal sequence knowing that choices in round 1 affect options in rounds 3 and 5?
3. **Real-World Translation:** For my ending ("${o.ending}"), what are the next 3 actions in a real organization?
4. **Team Recovery:** Morale ended at ${m.teamMorale}/100. Give me a 30-day recovery plan.
5. **Prevention Playbook:** Design a quarterly data lake health check framework.

TONE: Empathetic but technically rigorous. Think Zhamak Dehghani meets Simon Sinek.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
        }
    }));
});
