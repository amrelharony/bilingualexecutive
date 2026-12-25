document.addEventListener('alpine:init', () => {
    Alpine.data('factsAuditComponent', () => ({
        result: null,
        loading: false,
        chartInstances: {},
        useCases: [
            { name: 'AI Use Case 1', scores: { fairness: 3, accountability: 3, completeness: 3, transparency: 3, security: 3 } },
            { name: 'AI Use Case 2', scores: { fairness: 3, accountability: 3, completeness: 3, transparency: 3, security: 3 } }
        ],
        dimensions: ['fairness', 'accountability', 'completeness', 'transparency', 'security'],
        dimensionLabels: { fairness: 'Fairness', accountability: 'Accountability', completeness: 'Completeness', transparency: 'Transparency', security: 'Security' },
        dimensionDescs: {
            fairness: 'Bias detection, equitable outcomes across demographics',
            accountability: 'Clear ownership, audit trails, human oversight',
            completeness: 'Data quality, coverage, edge case handling',
            transparency: 'Explainability, documentation, stakeholder comms',
            security: 'Data protection, adversarial robustness, access controls'
        },
        regulatoryMap: {
            fairness: 'EU AI Act Art.10 (data governance), ECOA, Fair Lending',
            accountability: 'EU AI Act Art.14 (human oversight), SR 11-7',
            completeness: 'EU AI Act Art.10 (training data), BCBS 239',
            transparency: 'EU AI Act Art.13 (transparency), GDPR Art.22',
            security: 'EU AI Act Art.15 (robustness), DORA, NIST CSF'
        },

        addUseCase() {
            if (this.useCases.length >= 3) return;
            this.useCases.push({ name: window.RadarRows.next(this.useCases, 'AI Use Case'), scores: { fairness: 3, accountability: 3, completeness: 3, transparency: 3, security: 3 } });
        },

        removeUseCase(index) {
            if (this.useCases.length <= 1) return;
            this.useCases.splice(index, 1);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('factsaudit', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const analyzed = (window.RadarRows?.labeled(this.useCases) ?? this.useCases).map(uc => {
                const scores = {};
                this.dimensions.forEach(d => {
                    scores[d] = Math.max(1, Math.min(5, parseInt(uc.scores[d]) || 3));
                });
                const values = Object.values(scores);
                const avg = values.reduce((s, v) => s + v, 0) / values.length;
                const riskLevel = Math.round((5 - avg) * 10) / 10;
                const weakest = this.dimensions.reduce((a, b) => scores[a] <= scores[b] ? a : b);

                // EU AI Act risk classification
                let euRiskClass;
                if (riskLevel > 3.5) euRiskClass = 'Unacceptable';
                else if (riskLevel > 2) euRiskClass = 'High-Risk';
                else if (riskLevel > 1) euRiskClass = 'Limited';
                else euRiskClass = 'Minimal';

                return {
                    name: uc.name, scores, avg: Math.round(avg * 10) / 10,
                    riskLevel, weakest, euRiskClass,
                    riskColor: riskLevel > 3 ? 'text-red-400' : riskLevel > 2 ? 'text-orange-400' : riskLevel > 1 ? 'text-yellow-400' : 'text-green-400'
                };
            });

            // Aggregate scores
            const aggregateScores = {};
            this.dimensions.forEach(d => {
                aggregateScores[d] = Math.round((analyzed.reduce((s, uc) => s + uc.scores[d], 0) / analyzed.length) * 10) / 10;
            });
            const aggValues = Object.values(aggregateScores);
            const overallAvg = Math.round((aggValues.reduce((s, v) => s + v, 0) / aggValues.length) * 10) / 10;

            // Weakest dimension overall = argmin
            const weakestDim = this.dimensions.reduce((a, b) => aggregateScores[a] <= aggregateScores[b] ? a : b);

            // Regulatory grade
            let grade, gradeColor;
            if (overallAvg >= 4.5) { grade = 'A'; gradeColor = 'text-green-400'; }
            else if (overallAvg >= 3.5) { grade = 'B'; gradeColor = 'text-blue-400'; }
            else if (overallAvg >= 2.5) { grade = 'C'; gradeColor = 'text-yellow-400'; }
            else if (overallAvg >= 1.5) { grade = 'D'; gradeColor = 'text-orange-400'; }
            else { grade = 'F'; gradeColor = 'text-red-400'; }

            const gradeDescs = {
                'A': 'Audit-Ready. Strong governance across all AI use cases.',
                'B': 'Mostly Compliant. Minor gaps before regulator review.',
                'C': 'Work Needed. Gaps that could attract regulatory scrutiny.',
                'D': 'At Risk. Major deficiencies. Regulatory action likely.',
                'F': 'Non-Compliant. Immediate remediation required.'
            };

            // Critical findings: any dimension scored 1
            const criticalFindings = [];
            analyzed.forEach(uc => {
                this.dimensions.forEach(d => {
                    if (uc.scores[d] === 1) {
                        criticalFindings.push({ useCase: uc.name, dimension: this.dimensionLabels[d], score: 1, regulation: this.regulatoryMap[d] });
                    }
                });
            });

            // EU AI Act readiness
            const highRiskCount = analyzed.filter(uc => uc.euRiskClass === 'High-Risk' || uc.euRiskClass === 'Unacceptable').length;
            const needsReview = criticalFindings.length > 0 || highRiskCount > 0;
            if (needsReview) {
                gradeColor = 'text-red-400';
                gradeDescs[grade] = 'Review required. ' + criticalFindings.length + ' critical findings and ' + highRiskCount +
                    ' high-risk or unacceptable cases. The grade reflects the average only.';
            }
            const euReadiness = needsReview ? 'Review flagged cases before proceeding' : 'No high-risk cases flagged by this assessment.';

            // Radar data: aggregate
            const radarLabels = this.dimensions.map(d => this.dimensionLabels[d]);
            const radarValues = this.dimensions.map(d => aggregateScores[d]);

            this.result = {
                useCases: analyzed, aggregateScores, radarLabels, radarValues,
                overallAvg, weakestDim: this.dimensionLabels[weakestDim],
                weakestDimScore: aggregateScores[weakestDim],
                grade, reviewStatus: needsReview ? 'Review required' : grade, gradeColor, gradeDesc: gradeDescs[grade],
                criticalFindings, euReadiness, highRiskCount
            };

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstances.aggregate = window.ChartHelpers.renderRadarChart(
                        'factsAggRadarChart', radarLabels, radarValues, [4.5, 4.5, 4.5, 4.5, 4.5],
                        this.chartInstances.aggregate, { title: 'Aggregate FACTS vs Target (4.5)', benchmarkLabel: 'Target 4.5' }
                    );
                    analyzed.forEach((uc, i) => {
                        const canvasId = 'factsUC' + i + 'RadarChart';
                        const ucValues = this.dimensions.map(d => uc.scores[d]);
                        this.chartInstances['uc' + i] = window.ChartHelpers.renderRadarChart(
                            canvasId, radarLabels, ucValues, radarValues,
                            this.chartInstances['uc' + i], { title: uc.name, benchmarkLabel: 'Average of your use cases' }
                        );
                    });
                }
            });

            if (window.StorageHelpers) {
                window.StorageHelpers.save('factsaudit', {
                    grade, overallAvg, weakestDim: this.dimensionLabels[weakestDim], euReadiness, timestamp: Date.now()
                });
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const ucDetail = r.useCases.map(uc => {
                const scores = this.dimensions.map(d => `${this.dimensionLabels[d]}: ${uc.scores[d]}/5`).join(', ');
                return `- ${uc.name}: Avg ${uc.avg}/5 (Risk ${uc.riskLevel}) | EU AI Act: ${uc.euRiskClass} | ${scores} | Weakest: ${this.dimensionLabels[uc.weakest]}`;
            }).join('\n');
            const aggDetail = this.dimensions.map(d =>
                `- ${this.dimensionLabels[d]}: ${r.aggregateScores[d]}/5 | Regulation: ${this.regulatoryMap[d]}`
            ).join('\n');
            const criticalDetail = r.criticalFindings.length > 0
                ? r.criticalFindings.map(f => `- CRITICAL: ${f.useCase}/${f.dimension} scored ${f.score} -- triggers ${f.regulation}`).join('\n')
                : 'None identified.';

            return `ACT AS: An AI Ethics and Governance Auditor (FACTS framework) for regulated financial services.

## THE DATA (FACTS AUDIT)
Overall Score: ${r.overallAvg}/5 | Grade: ${r.grade} -- ${r.gradeDesc}
Weakest Dimension: ${r.weakestDim} (${r.weakestDimScore}/5)
EU AI Act Readiness: ${r.euReadiness}

### Per Use Case:
${ucDetail}

### Aggregate FACTS with Regulatory Mapping:
${aggDetail}

### Critical Findings (score = 1):
${criticalDetail}

## YOUR MISSION
1. **Regulatory Mapping:** For each use case, map specific EU AI Act articles, NIST AI RMF functions, and banking regulations at risk. Prioritize by enforcement likelihood.
2. **Weakest Dimension Deep Dive:** ${r.weakestDim} at ${r.weakestDimScore}/5. Explain business and legal consequences, then provide 3 concrete remediation steps.
3. **Use Case Risk Ranking:** Rank use cases by regulatory risk. For the highest-risk, outline a 30-day remediation sprint with deliverables.
4. **EU AI Act Classification:** ${r.highRiskCount} use case(s) classified as High-Risk or Unacceptable. Detail compliance obligations and timeline.
5. **Board-Ready Summary:** Write a 4-sentence Risk Committee summary that honestly communicates FACTS posture without causing panic.

TONE: Regulatory-aware, precise, actionable. Reference FACTS, NIST AI RMF, EU AI Act specifically.`;
        }
    }));
});
