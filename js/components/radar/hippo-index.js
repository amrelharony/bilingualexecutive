document.addEventListener('alpine:init', () => {
    Alpine.data('hippoIndexComponent', () => ({
        scenarios: [
            {
                title: 'Product Feature Prioritization',
                description: 'How was the last major product feature decided?',
                basis: 'data',
                avgProjectValue: 500,
                outcome: 'success',
                subQuestions: [
                    { text: 'Was customer usage data presented before the decision?', answer: true },
                    { text: 'Did the most senior person in the room override the data?', answer: false },
                    { text: 'Was there an A/B test or prototype to validate the idea?', answer: true }
                ]
            },
            {
                title: 'Budget Allocation',
                description: 'How was the last budget reallocation decided?',
                basis: 'senior',
                avgProjectValue: 2000,
                outcome: 'failure',
                subQuestions: [
                    { text: 'Was an ROI analysis presented for each option?', answer: false },
                    { text: 'Did the decision follow the person with the biggest title?', answer: true },
                    { text: 'Were alternative scenarios modeled with data?', answer: false }
                ]
            },
            {
                title: 'Vendor / Technology Selection',
                description: 'How was the last vendor or technology decision made?',
                basis: 'data',
                avgProjectValue: 800,
                outcome: 'success',
                subQuestions: [
                    { text: 'Was a structured evaluation scorecard used?', answer: true },
                    { text: 'Did a senior leader push for a specific vendor despite the scoring?', answer: false },
                    { text: 'Were reference checks and proof-of-concept results documented?', answer: true }
                ]
            },
            {
                title: 'Hiring Decision',
                description: 'How was the last key hire decided?',
                basis: 'senior',
                avgProjectValue: 300,
                outcome: 'failure',
                subQuestions: [
                    { text: 'Were structured interview scorecards used by all panelists?', answer: false },
                    { text: 'Did a senior person override the panel consensus?', answer: true },
                    { text: 'Were skills assessments or work samples evaluated?', answer: false }
                ]
            },
            {
                title: 'Strategic Pivot / Market Entry',
                description: 'How was the last strategic direction change decided?',
                basis: 'data',
                avgProjectValue: 5000,
                outcome: 'success',
                subQuestions: [
                    { text: 'Was market research or competitive analysis presented?', answer: true },
                    { text: 'Did the CEO/founder decide based on gut feeling?', answer: false },
                    { text: 'Were financial projections stress-tested with multiple scenarios?', answer: false }
                ]
            }
        ],
        result: null,
        loading: false,
        chartInstance: null,
        history: [],

        init() {
            this.history = window.StorageHelpers.load('hippo');
        },

        get historyTrend() {
            const trend = window.StorageHelpers.getTrend(this.history, 'hippoScore', 'hippo');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('hippo', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            let totalHippoPoints = 0;
            let totalPossiblePoints = 0;
            let dataDecisions = 0;
            let hippoDecisions = 0;
            let hippoFailures = 0;
            let hippoSuccesses = 0;
            let dataFailures = 0;
            let dataSuccesses = 0;

            const analyzed = this.scenarios.map(s => {
                let scenarioHippoPoints = 0;
                let scenarioMaxPoints = 0;
                const inputValue = parseFloat(s.avgProjectValue);
                const projectValue = Math.max(0, Number.isFinite(inputValue) ? inputValue : 500);

                // Main question: basis of decision (10 points)
                const basisIsHippo = s.basis === 'senior';
                scenarioHippoPoints += basisIsHippo ? 10 : 0;
                scenarioMaxPoints += 10;

                if (basisIsHippo) { hippoDecisions++; }
                else { dataDecisions++; }

                // Track outcomes by decision type
                if (basisIsHippo && s.outcome === 'failure') hippoFailures++;
                if (basisIsHippo && s.outcome === 'success') hippoSuccesses++;
                if (!basisIsHippo && s.outcome === 'failure') dataFailures++;
                if (!basisIsHippo && s.outcome === 'success') dataSuccesses++;

                // Sub-questions (5 points each)
                s.subQuestions.forEach((sq, idx) => {
                    const isHippoQuestion = idx === 1;
                    if (isHippoQuestion) { scenarioHippoPoints += sq.answer ? 5 : 0; }
                    else { scenarioHippoPoints += sq.answer ? 0 : 5; }
                    scenarioMaxPoints += 5;
                });

                const scenarioScore = Math.round((scenarioHippoPoints / scenarioMaxPoints) * 100);
                totalHippoPoints += scenarioHippoPoints;
                totalPossiblePoints += scenarioMaxPoints;

                let label, color;
                if (scenarioScore >= 60) { label = 'HIPPO-Driven'; color = 'text-red-400'; }
                else if (scenarioScore >= 30) { label = 'Mixed'; color = 'text-yellow-400'; }
                else { label = 'Data-Driven'; color = 'text-green-400'; }

                return { title: s.title, score: scenarioScore, hippoPoints: scenarioHippoPoints, maxPoints: scenarioMaxPoints, label, color, projectValue, outcome: s.outcome, basisIsHippo };
            });

            const totalDecisions = this.scenarios.length;
            const hippoScore = totalPossiblePoints > 0 ? Math.round((totalHippoPoints / totalPossiblePoints) * 100) : 0;
            const decisionQualityRatio = totalDecisions > 0 ? Math.round((dataDecisions / totalDecisions) * 100) : 0;

            // HIPPO override cost: avg project value x override failure rate x override count
            const overrideFailureRate = hippoDecisions > 0 ? hippoFailures / hippoDecisions : 0;
            const avgHippoProjectValue = analyzed.filter(a => a.basisIsHippo).reduce((s, a) => s + a.projectValue, 0) / Math.max(1, hippoDecisions);
            const hippoOverrideCost = Math.round(avgHippoProjectValue * overrideFailureRate * hippoDecisions);

            // Correlation analysis
            const hippoSuccessRate = hippoDecisions > 0 ? Math.round((hippoSuccesses / hippoDecisions) * 100) : 0;
            const dataSuccessRate = dataDecisions > 0 ? Math.round((dataSuccesses / dataDecisions) * 100) : 0;
            const correlationDelta = dataDecisions && hippoDecisions ? dataSuccessRate - hippoSuccessRate : null;
            const comparison = correlationDelta === null ? 'Both groups need recorded decisions' :
                correlationDelta === 0 ? 'Equal success rates' : correlationDelta > 0 ? 'Data-led decisions ahead' : 'Overrides ahead';
            const deltaLabel = correlationDelta === null ? 'N/A' : Math.abs(correlationDelta) + ' pp';

            let verdict, verdictColor, verdictDescription;
            if (hippoScore >= 70) {
                verdict = 'HIPPO KINGDOM'; verdictColor = 'text-red-500';
                verdictDescription = 'Decisions are dominated by the Highest Paid Person\'s Opinion. Data teams exist for decoration.';
            } else if (hippoScore >= 40) {
                verdict = 'HIPPO-INFLUENCED'; verdictColor = 'text-yellow-400';
                verdictDescription = 'Data is collected but frequently overridden. The culture says "data-driven" but acts on hierarchy.';
            } else {
                verdict = 'DATA-LED'; verdictColor = 'text-green-400';
                verdictDescription = 'Decisions are primarily driven by evidence. Senior leaders champion data over opinion.';
            }

            const worstArea = [...analyzed].sort((a, b) => b.score - a.score)[0];

            this.result = {
                analyzed, hippoScore, decisionQualityRatio, verdict, verdictColor, verdictDescription,
                hippoCount: hippoDecisions, dataCount: dataDecisions,
                hippoOverrideCost, overrideFailureRate: Math.round(overrideFailureRate * 100),
                hippoSuccessRate, dataSuccessRate, correlationDelta, comparison, deltaLabel, hippoDecisions, dataDecisions, worstArea
            };

            // Render bar chart: scenario scores
            const labels = analyzed.map(a => a.title);
            const datasets = [
                { label: 'HIPPO Score %', data: analyzed.map(a => a.score), color: 'rgba(239, 68, 68, 0.7)' },
                { label: 'Data Quality %', data: analyzed.map(a => 100 - a.score), color: 'rgba(74, 222, 128, 0.7)' }
            ];
            this.$nextTick(() => {
                this.chartInstance = window.ChartHelpers.renderBarChart(
                    'hippoIndexChart', labels, datasets, this.chartInstance,
                    { stacked: true, yMax: 100 }
                );
            });

            window.StorageHelpers.save('hippo', this.result, 10);
            this.history = window.StorageHelpers.load('hippo');
        },

        generatePrompt() {
            if (!this.result) return 'Run the analysis first.';
            const r = this.result;
            const scenarioLines = r.analyzed.map(a =>
                `- ${a.title}: HIPPO Score ${a.score}% (${a.label}) | Project Value: $${a.projectValue}K | Outcome: ${a.outcome.toUpperCase()} | Basis: ${a.basisIsHippo ? 'SENIOR OVERRIDE' : 'DATA-DRIVEN'}`
            ).join('\n');

            return `ACT AS: An organizational psychologist specializing in decision-making quality at banks.

## HIPPO INDEX ASSESSMENT
- **HIPPO Score:** ${r.hippoScore}/100 (higher = more opinion-driven)
- **Decision Quality Ratio:** ${r.decisionQualityRatio}% data-driven (${r.dataCount}/${r.analyzed.length} decisions)
- **Verdict:** ${r.verdict}
- **Assessment:** ${r.verdictDescription}
${this.historyTrend.label !== 'insufficient' ? `- **Trend:** ${this.historyTrend.arrow} HIPPO Score ${this.historyTrend.label}` : ''}

## HIPPO OVERRIDE COST ANALYSIS
- **HIPPO Decisions:** ${r.hippoCount} | **Data Decisions:** ${r.dataCount}
- **HIPPO Override Failure Rate:** ${r.overrideFailureRate}%
- **Estimated HIPPO Override Cost:** $${r.hippoOverrideCost}K (avg project value x failure rate x override count)
- **Override success rate:** ${r.hippoDecisions ? r.hippoSuccessRate + "%" : "N/A"} (n=${r.hippoDecisions}) vs **Data-led success rate:** ${r.dataDecisions ? r.dataSuccessRate + "%" : "N/A"} (n=${r.dataDecisions})
- **Correlation Delta:** ${r.comparison} (${r.deltaLabel})

## SCENARIO BREAKDOWN
${scenarioLines}

## WORST AREA
**${r.worstArea.title}** (HIPPO Score: ${r.worstArea.score}%, Project Value: $${r.worstArea.projectValue}K)

## MISSION
1. **${r.worstArea.title}** is the most HIPPO-driven area with $${r.worstArea.projectValue}K at stake. Design a decision-making framework that structurally prevents opinion-override in this specific domain.
2. The data shows HIPPO decisions fail ${r.overrideFailureRate}% of the time, costing ~$${r.hippoOverrideCost}K. Present this as a board-ready business case for investing in data-driven decision infrastructure.
3. Propose 3 "Nudge Interventions" that shift culture from HIPPO to data without threatening senior leaders' authority.
4. ${r.comparison} (${r.deltaLabel}). Design a "Decision Log" template that makes this correlation visible to the entire organization.

TONE: Diplomatic but unflinching, behaviorally informed, practical.`;
        }
    }));
});
