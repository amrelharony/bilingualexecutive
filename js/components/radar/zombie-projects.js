document.addEventListener('alpine:init', () => {
    Alpine.data('zombieProjectsComponent', () => ({
        result: null,
        loading: false,
        chartInstance: null,
        projects: [
            { name: 'Project Alpha', monthsSinceValue: 6, budgetConsumed: 70, budgetTotal: 500, ftCount: 4, timeRemaining: 6, businessCaseValid: 'no', sponsorEngaged: 'no', morale: 2 },
            { name: 'Project Beta', monthsSinceValue: 2, budgetConsumed: 40, budgetTotal: 300, ftCount: 3, timeRemaining: 9, businessCaseValid: 'yes', sponsorEngaged: 'yes', morale: 4 }
        ],
        marketRatePerFTE: 15000,

        addProject() {
            if (this.projects.length >= 5) return;
            this.projects.push({ name: window.RadarRows.next(this.projects, 'Project'), monthsSinceValue: 3, budgetConsumed: 50, budgetTotal: 400, ftCount: 3, timeRemaining: 6, businessCaseValid: 'yes', sponsorEngaged: 'yes', morale: 3 });
        },

        removeProject(index) {
            if (this.projects.length <= 1) return;
            this.projects.splice(index, 1);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('zombieproj', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const analyzed = (window.RadarRows?.labeled(this.projects) ?? this.projects).map(p => {
                const months = Math.max(0, parseInt(p.monthsSinceValue) || 0);
                const inputBudget = parseInt(p.budgetConsumed);
                const budget = Math.max(0, Math.min(100, Number.isFinite(inputBudget) ? inputBudget : 50));
                const budgetTotal = Math.max(1, parseInt(p.budgetTotal) || 400);
                const ftCount = Math.max(1, parseInt(p.ftCount) || 3);
                const inputMonths = parseInt(p.timeRemaining);
                const timeRemaining = Math.max(0, Number.isFinite(inputMonths) ? inputMonths : 6);
                const bizValid = p.businessCaseValid === 'yes' ? 1 : 0;
                const sponsorActive = p.sponsorEngaged === 'yes' ? 1 : 0;
                const morale = Math.max(1, Math.min(5, parseInt(p.morale) || 3));

                // Normalized months stale: 0-12+ mapped to 0-1
                const monthsNorm = Math.min(1, months / 12);
                // Budget consumed: 0-100 mapped to 0-1
                const budgetNorm = budget / 100;

                // zombie_score formula per spec
                const score = Math.min(100, Math.max(0, Math.round(
                    (monthsNorm * 0.25 +
                     budgetNorm * 0.25 +
                     (1 - bizValid) * 0.20 +
                     (1 - sponsorActive) * 0.15 +
                     ((6 - morale) / 5) * 0.15
                    ) * 100
                )));

                let recommendation, recColor, recIcon;
                if (score > 70) { recommendation = 'KILL'; recColor = 'text-red-400'; recIcon = 'fa-skull-crossbones'; }
                else if (score >= 40) { recommendation = 'PIVOT'; recColor = 'text-yellow-400'; recIcon = 'fa-arrows-rotate'; }
                else { recommendation = 'REVIVE'; recColor = 'text-green-400'; recIcon = 'fa-heart-pulse'; }

                // Financial analysis
                const budgetAtRisk = Math.round(budgetTotal * (budget / 100));
                const sunkCost = budgetAtRisk; // Budget already consumed, independent of time remaining.
                const opportunityCost = ftCount * this.marketRatePerFTE * timeRemaining;

                return {
                    name: p.name, months, budget, budgetTotal, ftCount, timeRemaining,
                    bizValid: !!bizValid, sponsorActive: !!sponsorActive, morale, score,
                    recommendation, recColor, recIcon,
                    budgetAtRisk, sunkCost, opportunityCost
                };
            });

            const ranked = [...analyzed].sort((a, b) => b.score - a.score);
            const avgScore = Math.round(analyzed.reduce((s, p) => s + p.score, 0) / analyzed.length);

            // Total zombie budget = sum(project_budget * zombie_score / 100)
            const totalZombieBudget = analyzed.reduce((s, p) => s + Math.round(p.budgetTotal * p.score / 100), 0);
            const totalSunkCost = analyzed.reduce((s, p) => s + p.sunkCost, 0);
            const totalOpportunityCost = analyzed.reduce((s, p) => s + p.opportunityCost, 0);

            let portfolioHealth, healthColor;
            if (avgScore < 30) { portfolioHealth = 'Healthy'; healthColor = 'text-green-400'; }
            else if (avgScore < 50) { portfolioHealth = 'At Risk'; healthColor = 'text-yellow-400'; }
            else if (avgScore < 70) { portfolioHealth = 'Infected'; healthColor = 'text-orange-400'; }
            else { portfolioHealth = 'Zombie Apocalypse'; healthColor = 'text-red-400'; }

            // Bar chart data
            const barLabels = analyzed.map(p => p.name);
            const barDatasets = [
                { label: 'Zombie Score', data: analyzed.map(p => p.score), backgroundColor: '#ef4444' },
                { label: 'Budget Consumed %', data: analyzed.map(p => p.budget), backgroundColor: '#f59e0b' }
            ];

            this.result = {
                projects: analyzed, ranked, avgScore,
                totalZombieBudget, totalSunkCost, totalOpportunityCost,
                portfolioHealth, healthColor,
                killList: analyzed.filter(p => p.recommendation === 'KILL'),
                pivotList: analyzed.filter(p => p.recommendation === 'PIVOT'),
                barLabels, barDatasets
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderBarChart(
                        'zombieBarChart', barLabels, barDatasets, this.chartInstance,
                        { title: 'Zombie Score & Budget Consumption' }
                    );
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('zombieproj', {
                    avgScore, portfolioHealth, totalZombieBudget, timestamp: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const projectDetail = r.ranked.map(p =>
                `- ${p.name}: Zombie ${p.score}/100 (${p.recommendation}) | Months stale: ${p.months} | Budget: ${p.budget}% of $${p.budgetTotal}k consumed | FTEs: ${p.ftCount} | Morale: ${p.morale}/5 | Biz case valid: ${p.bizValid ? 'Yes' : 'No'} | Sponsor: ${p.sponsorActive ? 'Yes' : 'No'} | Sunk cost exposure: $${p.sunkCost}k | Opportunity cost: $${p.opportunityCost / 1000}k`
            ).join('\n');

            return `ACT AS: A Portfolio Rationalization Consultant and "Project Undertaker" for enterprise IT.

## THE DATA (ZOMBIE PROJECT DIAGNOSTIC)
Portfolio Health: ${r.portfolioHealth} | Avg Zombie Score: ${r.avgScore}/100
Total Zombie Budget Exposure: $${r.totalZombieBudget}k
Total Sunk Cost Projection: $${r.totalSunkCost}k
Total Opportunity Cost (FTEs x market rate x remaining months): $${Math.round(r.totalOpportunityCost / 1000)}k

### Project Rankings (worst first):
${projectDetail}

### Kill List: ${r.killList.map(p => p.name).join(', ') || 'None'}
### Pivot Candidates: ${r.pivotList.map(p => p.name).join(', ') || 'None'}

## YOUR MISSION
1. **Individual Autopsy:** For EACH project, diagnose the specific organizational dysfunction keeping it alive (sunk cost fallacy, political sponsorship, fear of failure, zombie inertia).
2. **Kill Protocol:** For each KILL project, write a step-by-step graceful shutdown plan that protects team morale, preserves learnings, and manages stakeholder communication.
3. **Pivot Strategy:** For each PIVOT candidate, propose scope reduction or reframing to extract value from existing investment.
4. **Budget Liberation:** $${r.totalZombieBudget}k in zombie budget could fund what? Propose 2 high-value initiatives with projected ROI.
5. **Prevention Framework:** Propose 3 governance rules to prevent future zombies (e.g., "No project survives 6 months without measured customer value").

TONE: Brutally honest, pragmatic, empathetic to the human cost of killing projects.`;
        }
    }));
});
