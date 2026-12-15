// Ch.5 — Batch-to-realtime data-flow modernisation
document.addEventListener('alpine:init', () => {
    Alpine.data('batchGaugeComponent', () => ({
        dataFlows: [
            { name: 'Regulatory Reporting', currentMode: 'Batch', criticality: 4, batchIntervalHours: 24, slaTargetHours: 12, migrationEffort: 8, annualCost: 200 },
            { name: 'Fraud Detection', currentMode: 'Batch', criticality: 5, batchIntervalHours: 6, slaTargetHours: 0.1, migrationEffort: 9, annualCost: 350 },
            { name: 'Pricing Engine', currentMode: 'Near-Real-Time', criticality: 4, batchIntervalHours: 0.25, slaTargetHours: 0.05, migrationEffort: 6, annualCost: 150 },
            { name: 'Risk Calculations', currentMode: 'Batch', criticality: 5, batchIntervalHours: 12, slaTargetHours: 1, migrationEffort: 10, annualCost: 500 },
            { name: 'CRM Updates', currentMode: 'Batch', criticality: 2, batchIntervalHours: 24, slaTargetHours: 24, migrationEffort: 4, annualCost: 50 },
            { name: 'Settlements', currentMode: 'Batch', criticality: 4, batchIntervalHours: 24, slaTargetHours: 4, migrationEffort: 7, annualCost: 300 },
            { name: 'Marketing Campaigns', currentMode: 'Batch', criticality: 1, batchIntervalHours: 48, slaTargetHours: 48, migrationEffort: 3, annualCost: 30 },
            { name: 'AML Monitoring', currentMode: 'Near-Real-Time', criticality: 5, batchIntervalHours: 0.25, slaTargetHours: 0.1, migrationEffort: 8, annualCost: 400 }
        ],
        result: null,
        loading: false,
        chartInstance: null,
        history: [],

        modeOptions: ['Batch', 'Near-Real-Time', 'Real-Time'],

        init() {
            this.history = window.StorageHelpers.load('batchgauge');
        },

        get historyTrend() {
            const trend = window.StorageHelpers.getTrend(this.history, 'readinessScore', 'batchgauge');
            return { arrow: window.StorageHelpers.trendArrow(trend), color: window.StorageHelpers.trendColor(trend), label: trend };
        },

        modeToScore(mode) {
            if (mode === 'Real-Time') return 3;
            if (mode === 'Near-Real-Time') return 2;
            return 1;
        },

        modeToLatency(mode) {
            if (mode === 'Real-Time') return '< 1 second';
            if (mode === 'Near-Real-Time') return '1-15 minutes';
            return 'Hours to overnight';
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('batchgauge', 'radar');
            this.loading = true;
            this.result = null;
            try { this.runAnalysis(); } finally { this.loading = false; }
        },

        runAnalysis() {
            const analyzed = this.dataFlows.map(df => {
                const criticality = Math.max(1, Math.min(5, parseInt(df.criticality) || 3));
                const modeScore = this.modeToScore(df.currentMode);
                const latency = this.modeToLatency(df.currentMode);
                const batchInterval = Math.max(0.01, parseFloat(df.batchIntervalHours) || 24);
                const slaTarget = Math.max(0.01, parseFloat(df.slaTargetHours) || 12);
                const migrationEffort = Math.max(1, Math.min(10, parseInt(df.migrationEffort) || 5));
                const inputCost = parseFloat(df.annualCost);
                const annualCost = Math.max(0, Number.isFinite(inputCost) ? inputCost : 100);

                // Latency risk: criticality x (batch_interval / sla_target)
                const latencyRisk = Math.min(10, Math.round(criticality * (batchInterval / slaTarget) * 10) / 10);

                // Modernization priority: latency_risk x inverse of migration effort (easier = higher priority)
                const migrationEffortInverse = (11 - migrationEffort) / 10;
                const modernizationPriority = Math.round(latencyRisk * migrationEffortInverse * 100) / 100;

                // SLA breach probability: how far batch interval exceeds SLA
                const slaBreachRatio = batchInterval / slaTarget;
                const slaBreachProbability = Math.min(100, Math.round(Math.max(0, (slaBreachRatio - 1) / slaBreachRatio) * 100));

                let riskLevel, riskColor;
                if (latencyRisk >= 8) { riskLevel = 'CRITICAL'; riskColor = 'text-red-400'; }
                else if (latencyRisk >= 5) { riskLevel = 'HIGH'; riskColor = 'text-orange-400'; }
                else if (latencyRisk >= 3) { riskLevel = 'MEDIUM'; riskColor = 'text-yellow-400'; }
                else { riskLevel = 'LOW'; riskColor = 'text-green-400'; }

                // Recommended target
                let recommendedMode;
                if (criticality >= 4 && slaTarget < 1) recommendedMode = 'Real-Time';
                else if (criticality >= 3) recommendedMode = 'Near-Real-Time';
                else recommendedMode = 'Batch';

                const needsUpgrade = this.modeToScore(recommendedMode) > modeScore;

                // Migration cost estimate (annualCost * effort multiplier)
                const migrationCostEstimate = Math.round(annualCost * migrationEffort * 0.5);

                return {
                    name: df.name, currentMode: df.currentMode, criticality, modeScore, latency,
                    batchInterval, slaTarget, migrationEffort, annualCost,
                    latencyRisk, modernizationPriority, slaBreachProbability,
                    riskLevel, riskColor, recommendedMode, needsUpgrade, migrationCostEstimate,
                    readinessContribution: modeScore / 3
                };
            });

            // Real-Time Readiness Score (weighted by criticality)
            const totalCriticality = analyzed.reduce((s, df) => s + df.criticality, 0);
            const weightedRTFlows = analyzed.filter(df => df.currentMode === 'Real-Time').reduce((s, df) => s + df.criticality, 0);
            const readinessScore = totalCriticality > 0 ? Math.round((weightedRTFlows + analyzed.filter(df => df.currentMode === 'Near-Real-Time').reduce((s, df) => s + df.criticality * 0.5, 0)) / totalCriticality * 100) : 0;

            // Mode distribution
            const batchCount = analyzed.filter(df => df.currentMode === 'Batch').length;
            const nrtCount = analyzed.filter(df => df.currentMode === 'Near-Real-Time').length;
            const rtCount = analyzed.filter(df => df.currentMode === 'Real-Time').length;

            // Priority list sorted by modernization priority
            const priorityList = [...analyzed].sort((a, b) => b.modernizationPriority - a.modernizationPriority);

            // Total migration cost estimate
            const totalMigrationCost = analyzed.filter(df => df.needsUpgrade).reduce((s, df) => s + df.migrationCostEstimate, 0);

            // Critical flows still in batch
            const criticalBatch = analyzed.filter(df => df.currentMode === 'Batch' && df.criticality >= 4);

            let verdict, verdictColor, verdictDescription;
            const breaches = analyzed.filter(flow => flow.slaBreachProbability > 0).length;
            const upgradeCount = analyzed.filter(flow => flow.needsUpgrade).length;
            if (criticalBatch.length) {
                verdict = 'CRITICAL BATCH FLOWS'; verdictColor = 'text-red-400';
                verdictDescription = criticalBatch.length + ' critical flows run in batch. Check their deadlines first.';
            } else if (breaches || upgradeCount) {
                verdict = 'MODERNIZING'; verdictColor = 'text-yellow-400';
                verdictDescription = breaches + ' flows exceed the target interval. ' + upgradeCount + ' need a faster mode.';
            } else {
                verdict = 'TARGETS MET'; verdictColor = 'text-green-400';
                verdictDescription = 'The assessed flows meet the selected timing targets. Monitor them as demand changes.';
            }

            this.result = {
                analyzed, readinessScore, batchCount, nrtCount, rtCount,
                upgradeCount: analyzed.filter(df => df.needsUpgrade).length,
                criticalBatchCount: criticalBatch.length,
                priorityList, totalMigrationCost, verdict, verdictColor, verdictDescription
            };

            // Render horizontal bar chart: modernization priority
            const labels = priorityList.map(df => df.name);
            const datasets = [
                { label: 'Latency Risk', data: priorityList.map(df => df.latencyRisk), color: 'rgba(239, 68, 68, 0.7)' },
                { label: 'Modernization Priority', data: priorityList.map(df => df.modernizationPriority), color: 'rgba(74, 222, 128, 0.7)' }
            ];
            this.$nextTick(() => {
                this.chartInstance = window.ChartHelpers.renderBarChart(
                    'batchGaugeChart', labels, datasets, this.chartInstance,
                    { horizontal: true, yMax: 10 }
                );
            });

            window.StorageHelpers.save('batchgauge', this.result, 10);
            this.history = window.StorageHelpers.load('batchgauge');
        },

        generatePrompt() {
            if (!this.result) return 'Run the analysis first.';
            const r = this.result;
            const flowLines = r.priorityList.map(df =>
                `- ${df.name}: ${df.currentMode} | Criticality ${df.criticality}/5 | Batch Interval: ${df.batchInterval}h vs SLA: ${df.slaTarget}h | Latency Risk: ${df.latencyRisk}/10 (${df.riskLevel}) | Mod. Priority: ${df.modernizationPriority} | SLA Breach: ${df.slaBreachProbability}% | Migration Cost: $${df.migrationCostEstimate}K${df.needsUpgrade ? ' | UPGRADE -> ' + df.recommendedMode : ''}`
            ).join('\n');
            const top3 = r.priorityList.slice(0, 3);

            return `ACT AS: A data engineering architect advising on real-time transformation for a bank.

## BATCH vs REAL-TIME READINESS
- **Real-Time Readiness Score:** ${r.readinessScore}/100
- **Verdict:** ${r.verdict}
- **Assessment:** ${r.verdictDescription}
- **Distribution:** Batch: ${r.batchCount} | Near-Real-Time: ${r.nrtCount} | Real-Time: ${r.rtCount}
- **Critical Flows Still in Batch:** ${r.criticalBatchCount}
- **Flows Needing Upgrade:** ${r.upgradeCount}
- **Total Migration Cost Estimate:** $${r.totalMigrationCost}K
${this.historyTrend.label !== 'insufficient' ? `- **Trend:** ${this.historyTrend.arrow} Readiness ${this.historyTrend.label}` : ''}

## DATA FLOW PRIORITY LIST (by modernization priority = latency_risk x ease_of_migration)
${flowLines}

## TOP 3 PRIORITIES
${top3.map((df, i) => `${i + 1}. **${df.name}** - Latency risk ${df.latencyRisk}/10, batch interval ${df.batchInterval}h vs SLA ${df.slaTarget}h (${df.slaBreachProbability}% breach probability). Migration cost: $${df.migrationCostEstimate}K.`).join('\n')}

## MISSION
1. **${top3[0].name}** has the highest modernization priority (${top3[0].modernizationPriority}). Recommend a specific technology pattern (CDC, event streaming, micro-batching) with trade-offs for this exact use case.
2. The total migration cost is $${r.totalMigrationCost}K. Build a phased business case showing which flow, if moved to real-time first, delivers the highest ROI.
3. ${r.criticalBatchCount} critical flows (criticality 4-5) still run in batch. Flag any regulatory requirements mandating real-time (e.g., instant payments, fraud detection SLAs).
4. Propose a 6/12/18 month migration plan ordered by modernization priority that minimizes operational risk.

TONE: Technical but business-aware, pragmatic about cost vs. speed trade-offs.`;
        }
    }));
});
