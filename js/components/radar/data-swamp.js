// Ch.2 — Data Swamp diagnostic (lineage / metadata / governance)
document.addEventListener('alpine:init', () => {
    Alpine.data('dataSwampComponent', () => ({
        dimensions: [
            { name: 'Accuracy', score: 3, weight: 20, description: 'How accurate is your data? Are errors caught before downstream use?' },
            { name: 'Completeness', score: 2, weight: 18, description: 'Are there significant gaps, nulls, or missing records in key datasets?' },
            { name: 'Timeliness', score: 3, weight: 15, description: 'Is data available when needed, or are there significant lags?' },
            { name: 'Consistency', score: 2, weight: 17, description: 'Do the same metrics match across different systems and reports?' },
            { name: 'Accessibility', score: 4, weight: 15, description: 'Can analysts find and use data without extensive tribal knowledge?' },
            { name: 'Lineage', score: 2, weight: 15, description: 'Can you trace data from source to report with full audit trail?' }
        ],
        teamSize: 25,
        hoursWasted: 8,
        hourlyRate: 75,
        result: null,
        loading: false,
        chartInstance: null,
        history: [],

        init() {
            this.history = window.StorageHelpers.load('dataswamp');
        },

        get historyTrend() {
            const trend = window.StorageHelpers.getTrend(this.history, 'swampIndex', 'dataswamp');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('dataswamp', 'radar');
            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runAnalysis(); this.loading = false; }, 600);
        },

        runAnalysis() {
            const teamSize = Math.max(1, parseInt(this.teamSize) || 25);
            const inputHours = parseFloat(this.hoursWasted);
            const hoursWasted = Math.max(0, Number.isFinite(inputHours) ? inputHours : 8);
            const hourlyRate = Math.max(10, parseFloat(this.hourlyRate) || 75);

            // Score and apply cross-penalty: if Lineage < 3, all other dimensions get 0.8 multiplier
            const lineageDim = this.dimensions.find(d => d.name === 'Lineage');
            const lineageScore = Math.max(1, Math.min(5, parseInt(lineageDim.score) || 2));
            const crossPenalty = lineageScore < 3 ? 0.8 : 1.0;

            const analyzed = this.dimensions.map(d => {
                const rawScore = Math.max(1, Math.min(5, parseInt(d.score) || 3));
                const weight = Math.max(5, Math.min(30, parseInt(d.weight) || 15));
                // Apply cross-penalty to non-lineage dimensions when lineage is poor
                const effectiveScore = d.name === 'Lineage' ? rawScore : Math.round(rawScore * crossPenalty * 100) / 100;
                let level, levelColor;
                if (effectiveScore >= 4) { level = 'Healthy'; levelColor = 'text-green-400'; }
                else if (effectiveScore >= 3) { level = 'Adequate'; levelColor = 'text-yellow-400'; }
                else if (effectiveScore >= 2) { level = 'Degraded'; levelColor = 'text-orange-400'; }
                else { level = 'Critical'; levelColor = 'text-red-400'; }
                return { name: d.name, rawScore, effectiveScore, weight, level, levelColor, description: d.description };
            });

            // Swamp Index: weighted harmonic mean (penalizes low outliers more than arithmetic mean)
            const totalWeight = analyzed.reduce((s, d) => s + d.weight, 0);
            const harmonicDenom = analyzed.reduce((s, d) => s + (d.weight / d.effectiveScore), 0);
            const swampIndex = harmonicDenom > 0 ? Math.round((totalWeight / harmonicDenom) * 100) / 100 : 1;

            // Data Tax estimate: team_size x hours_wasted x hourly_rate (weekly), annualized
            const weeklyDataTax = teamSize * hoursWasted * hourlyRate;
            const annualDataTax = Math.round(weeklyDataTax * 52);

            // Classification tiers
            let classification, classColor, classDescription;
            if (swampIndex >= 4.0) {
                classification = 'CRYSTAL LAKE'; classColor = 'text-green-400';
                classDescription = 'Your data estate is clean, governed, and trustworthy. Analytics teams can self-serve with confidence.';
            } else if (swampIndex >= 3.0) {
                classification = 'MURKY POND'; classColor = 'text-yellow-400';
                classDescription = 'Some governance exists but gaps are real. Analysts often waste time verifying data before using it.';
            } else if (swampIndex >= 2.0) {
                classification = 'DATA SWAMP'; classColor = 'text-orange-400';
                classDescription = 'Serious data quality issues. Teams work around problems rather than fixing them. Trust is eroding.';
            } else {
                classification = 'TOXIC DUMP'; classColor = 'text-red-400';
                classDescription = 'Data chaos. Nobody trusts the data, everyone has their own spreadsheet, and "data-driven" is fiction.';
            }

            // Identify weakest and strongest dimensions
            const sorted = [...analyzed].sort((a, b) => a.effectiveScore - b.effectiveScore);
            const weakest = sorted.slice(0, 2);
            const strongest = sorted.slice(-2).reverse();

            // Trust deficit: how far from Crystal Lake (4.0)
            const trustDeficit = Math.max(0, Math.round((4.0 - swampIndex) * 100) / 100);

            this.result = {
                analyzed, swampIndex, classification, classColor, classDescription,
                weeklyDataTax, annualDataTax, teamSize, hoursWasted, hourlyRate,
                crossPenaltyApplied: crossPenalty < 1, lineageScore,
                weakest, strongest, trustDeficit,
                overallPct: Math.round((swampIndex / 5) * 100)
            };

            // Render hexagon radar chart
            const labels = analyzed.map(d => d.name);
            const values = analyzed.map(d => d.effectiveScore);
            const idealBench = analyzed.map(() => 4); // Crystal Lake threshold
            this.$nextTick(() => {
                this.chartInstance = window.ChartHelpers.renderRadarChart(
                    'dataSwampRadar', labels, values, idealBench, this.chartInstance,
                    { max: 5, label: 'Your Score', benchmarkLabel: 'Crystal Lake Target' }
                );
            });

            window.StorageHelpers.save('dataswamp', this.result, 10);
            this.history = window.StorageHelpers.load('dataswamp');
        },

        generatePrompt() {
            if (!this.result) return 'Run the analysis first.';
            const r = this.result;
            const dimLines = r.analyzed.map(d =>
                `- ${d.name}: Raw ${d.rawScore}/5, Effective ${d.effectiveScore}/5 (${d.level}) [Weight: ${d.weight}%]`
            ).join('\n');
            const weakNames = r.weakest.map(d => d.name).join(' and ');

            return `ACT AS: A Chief Data Officer conducting a data governance audit for a bank.

## DATA LAKE HEALTH ASSESSMENT (6-Dimension Hexagon)
- **Swamp Index (Weighted Harmonic Mean):** ${r.swampIndex}/5.0
- **Classification:** ${r.classification}
- **Assessment:** ${r.classDescription}
- **Trust Deficit:** ${r.trustDeficit} points below Crystal Lake threshold
- **Cross-Penalty Applied:** ${r.crossPenaltyApplied ? 'YES - Lineage score (' + r.lineageScore + '/5) below 3 triggers 0.8x penalty on all other dimensions' : 'No - Lineage adequate'}
${this.historyTrend.label !== 'insufficient' ? `- **Trend:** ${this.historyTrend.arrow} Swamp Index ${this.historyTrend.label}` : ''}

## DATA TAX ESTIMATE
- **Team Size:** ${r.teamSize} analysts
- **Hours Wasted/Week per Person:** ${r.hoursWasted}hrs
- **Hourly Rate:** $${r.hourlyRate}
- **Weekly Data Tax:** $${r.weeklyDataTax.toLocaleString()}
- **Annual Data Tax:** $${r.annualDataTax.toLocaleString()}

## DIMENSION SCORES
${dimLines}

## WEAKEST DIMENSIONS: ${weakNames}
${r.weakest.map(d => `- ${d.name} (${d.effectiveScore}/5): ${d.description}`).join('\n')}

## WHY HARMONIC MEAN MATTERS
Unlike a simple average, the weighted harmonic mean (${r.swampIndex}) heavily penalizes low outliers. A single dimension at 1/5 drags the entire index down disproportionately, reflecting the reality that one broken data dimension undermines all others.

## MISSION
1. The annual Data Tax of $${r.annualDataTax.toLocaleString()} represents pure waste. Propose a remediation plan for ${weakNames} that would cut this by 50% within 6 months.
2. ${r.crossPenaltyApplied ? `Lineage at ${r.lineageScore}/5 is penalizing all dimensions by 20%. What specific lineage tooling (e.g., Apache Atlas, dbt, Marquez) would fix this fastest?` : 'Lineage is adequate but what would it take to reach 5/5?'}
3. Provide a "Quick Wins vs Heavy Lifts" matrix for improving each dimension by 1 point.
4. Propose a 6-month "Swamp Drainage" roadmap with monthly milestones and estimated cost per phase.

TONE: Pragmatic CDO, focused on ROI and organizational change management.`;
        }
    }));
});
