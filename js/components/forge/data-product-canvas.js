document.addEventListener('alpine:init', () => {
    Alpine.data('dataProductCanvasComponent', () => ({
        inputs: {
            productName: '',
            domainOwner: '',
            consumers: '',
            consumerCount: 3,
            criticality: 7,
            sloAvailability: 99.5,
            sloCompleteness: 99,
            sloAccuracy: 99.5,
            accessMethod: 'API',
            schema: '',
            qualityChecks: ''
        },
        accessMethods: ['API', 'SQL', 'File', 'Streaming', 'GraphQL'],
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        calculate() {
            Alpine.store('gamification').trackToolUse('dpcanvas', 'forge');
            Alpine.store('gamification').trackCalculation('Data Product Canvas');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        _sloTier(val) {
            const v = parseFloat(val) || 0;
            if (v >= 99.9) return { tier: 'Platinum', rank: 4 };
            if (v >= 99) return { tier: 'Gold', rank: 3 };
            if (v >= 95) return { tier: 'Silver', rank: 2 };
            return { tier: 'Bronze', rank: 1 };
        },

        runMath() {
            const inp = this.inputs;

            // --- SLO tiers ---
            const availTier = this._sloTier(inp.sloAvailability);
            const compTier = this._sloTier(inp.sloCompleteness);
            const accTier = this._sloTier(inp.sloAccuracy);
            const overallRank = Math.min(availTier.rank, compTier.rank, accTier.rank);
            const tierNames = { 1: 'Bronze', 2: 'Silver', 3: 'Gold', 4: 'Platinum' };
            const overallTier = tierNames[overallRank];

            // --- Contract completeness (weighted) ---
            const fieldWeights = {
                productName: 0.15, domainOwner: 0.15, consumers: 0.10,
                sloAvailability: 0.15, sloCompleteness: 0.10, sloAccuracy: 0.10,
                accessMethod: 0.05, schema: 0.10, qualityChecks: 0.10
            };
            const fieldFilled = {
                productName: !!inp.productName.trim(), domainOwner: !!inp.domainOwner.trim(),
                consumers: !!inp.consumers.trim(), sloAvailability: parseFloat(inp.sloAvailability) > 0,
                sloCompleteness: parseFloat(inp.sloCompleteness) > 0, sloAccuracy: parseFloat(inp.sloAccuracy) > 0,
                accessMethod: !!inp.accessMethod, schema: !!inp.schema.trim(), qualityChecks: !!inp.qualityChecks.trim()
            };
            const contractCompleteness = Math.round(
                Object.keys(fieldWeights).reduce((s, k) => s + (fieldFilled[k] ? fieldWeights[k] : 0), 0) * 100
            );

            // --- Maturity assessment ---
            const consumerList = inp.consumers.split(/[,\n;]+/).map(c => c.trim()).filter(c => c.length > 0);
            const qualityCheckList = inp.qualityChecks.split(/[\n;]+/).map(c => c.trim()).filter(c => c.length > 0);
            const schemaLines = inp.schema.split('\n').map(l => l.trim()).filter(l => l.length > 0);

            let maturity = 'Embryonic';
            if (contractCompleteness >= 90 && qualityCheckList.length >= 3) maturity = 'Managed';
            else if (contractCompleteness >= 70) maturity = 'Defined';
            else if (contractCompleteness >= 40) maturity = 'Developing';

            // --- Data product readiness score ---
            const hasSLA = parseFloat(inp.sloAvailability) > 0 && parseFloat(inp.sloCompleteness) > 0 && parseFloat(inp.sloAccuracy) > 0;
            const readiness = Math.round(
                contractCompleteness * 0.4 +
                (hasSLA ? 25 : 0) +
                Math.min(qualityCheckList.length * 5, 20) +
                Math.min(schemaLines.length * 2, 15)
            );

            // --- Consumer value = slo_tier_rank * consumers * criticality ---
            const consumers = Number(inp.consumerCount);
            const criticality = parseInt(inp.criticality) || 5;
            const consumerValue = overallRank * consumers * criticality;

            // Gaps
            const gaps = [];
            if (!fieldFilled.productName) gaps.push('Missing product name');
            if (!fieldFilled.domainOwner) gaps.push('No domain owner');
            if (!fieldFilled.consumers) gaps.push('No consumers listed');
            if (!fieldFilled.schema) gaps.push('Schema not defined');
            if (!fieldFilled.qualityChecks) gaps.push('No quality checks');
            if (qualityCheckList.length < 3 && fieldFilled.qualityChecks) gaps.push('Fewer than 3 quality checks');

            // Radar chart: 5 dimensions
            const radarLabels = ['Availability SLO', 'Completeness SLO', 'Accuracy SLO', 'Schema Depth', 'Quality Checks'];
            const radarValues = [
                Math.min(parseFloat(inp.sloAvailability) || 0, 100),
                Math.min(parseFloat(inp.sloCompleteness) || 0, 100),
                Math.min(parseFloat(inp.sloAccuracy) || 0, 100),
                Math.min(schemaLines.length * 10, 100),
                Math.min(qualityCheckList.length * 15, 100)
            ];

            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'dataProductChart', radarLabels,
                        radarValues, null,
                        this.chartInstance, { max: 100, label: 'Product Maturity' }
                    );
                }
            });

            // Contract document
            const contractText = this._buildContract(inp, overallTier, consumerList, schemaLines, qualityCheckList);

            this.result = {
                contractCompleteness, fieldFilled, overallTier,
                sloTiers: { availability: availTier.tier, completeness: compTier.tier, accuracy: accTier.tier, overall: overallTier },
                maturity, readiness, consumerValue, consumers, criticality,
                consumerList, qualityCheckList, schemaFieldCount: schemaLines.length,
                contractText, gaps,
                readinessLabel: readiness >= 80 && contractCompleteness === 100 ? 'READY TO PUBLISH' : readiness >= 50 ? 'DRAFT' : 'INCOMPLETE'
            };

            if (window.StorageHelpers) window.StorageHelpers.save('dataProductCanvas', this.result);
        },

        _buildContract(inp, tier, consumers, schema, checks) {
            let c = '=== DATA PRODUCT CONTRACT ===\n';
            c += `Product: ${inp.productName || '[TBD]'} | Owner: ${inp.domainOwner || '[TBD]'}\n`;
            c += `SLO Tier: ${tier} | Access: ${inp.accessMethod} | Date: ${new Date().toLocaleDateString('en-CA')}\n\n`;
            c += `--- SLOs ---\nAvailability: ${inp.sloAvailability}% | Completeness: ${inp.sloCompleteness}% | Accuracy: ${inp.sloAccuracy}%\n\n`;
            c += `--- Consumers (${inp.consumerCount}) • ${consumers.length} named ---\n${consumers.map((v, i) => `${i + 1}. ${v}`).join('\n') || '(None)'}\n\n`;
            c += `--- Schema (${schema.length} fields) ---\n${schema.map(s => `  ${s}`).join('\n') || '(Not defined)'}\n\n`;
            c += `--- Quality Checks (${checks.length}) ---\n${checks.map((v, i) => `${i + 1}. ${v}`).join('\n') || '(None)'}\n`;
            return c;
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const history = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('dataProductCanvas') : [];
            const trend = history.length > 1 ? `Previous readiness: ${history[history.length - 2].readiness}% -> Now: ${r.readiness}%` : 'First assessment';

            return `You are a data mesh and data product specialist. Generate a formal data product contract document.

PRODUCT: ${this.inputs.productName || 'Unnamed'} | OWNER: ${this.inputs.domainOwner || 'Unassigned'}
ACCESS: ${this.inputs.accessMethod} | SLO TIER: ${r.overallTier}
SLOs: Availability=${this.inputs.sloAvailability}%(${r.sloTiers.availability}), Completeness=${this.inputs.sloCompleteness}%(${r.sloTiers.completeness}), Accuracy=${this.inputs.sloAccuracy}%(${r.sloTiers.accuracy})

CONTRACT COMPLETENESS: ${r.contractCompleteness}% | MATURITY: ${r.maturity} | READINESS: ${r.readiness}% (${r.readinessLabel})
CONSUMER VALUE SCORE: ${r.consumerValue} (tier ${r.sloTiers.overall} x ${r.consumers} consumers x ${r.criticality} criticality)
TREND: ${trend}
GAPS: ${r.gaps.join('; ') || 'None'}

Generate:
1. Formal data product contract document with SLA terms, escalation procedures, and breach remediation
2. Recommended quality checks for ${r.overallTier} tier
3. Consumer onboarding runbook
4. Monitoring and alerting strategy for SLO enforcement
5. Data product lifecycle stages and review cadence`;
        }
    }));
});
