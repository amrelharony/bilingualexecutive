document.addEventListener('alpine:init', () => {
    Alpine.data('ias38ClassifierComponent', () => ({
        items: [
            { id: 1, name: 'Customer Portal Redesign', type: 'New Feature', hours: 120 },
            { id: 2, name: 'Payment Gateway Integration', type: 'New Feature', hours: 200 },
            { id: 3, name: 'Login Timeout Bug', type: 'Bug Fix', hours: 16 },
            { id: 4, name: 'Performance Optimization', type: 'Enhancement', hours: 60 },
            { id: 5, name: 'Database Migration Scripts', type: 'Maintenance', hours: 40 },
            { id: 6, name: 'AI Chatbot Feasibility Study', type: 'Research', hours: 80 },
            { id: 7, name: 'Dashboard Analytics Upgrade', type: 'Enhancement', hours: 90 }
        ],
        typeOptions: ['New Feature', 'Enhancement', 'Bug Fix', 'Maintenance', 'Research'],
        hourlyRate: 125,
        result: null,
        loading: false,
        pieChart: null,
        barChart: null,

        addItem() {
            if (this.items.length >= 15) return _toast('Maximum 15 items.', 'warning');
            this.items.push({ id: Date.now(), name: 'New Item', type: 'New Feature', hours: 0 });
        },

        removeItem(id) {
            if (this.items.length <= 1) return;
            this.items = this.items.filter(i => i.id !== id);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('ias38', 'forge');
            Alpine.store('gamification').trackCalculation('IAS 38 Classification');
            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runMath(); this.loading = false; }, 600);
        },

        _classifyItem(item) {
            const type = item.type;
            const hours = parseFloat(item.hours) || 0;
            const rate = parseFloat(this.hourlyRate) || 0;
            const cost = hours * rate;

            // IAS 38 Decision Tree per item type
            let classification, capexPct, rationale, ambiguous, decisionPath;

            switch (type) {
                case 'New Feature':
                    // CapEx if identifiable + probable future benefit + measurable cost
                    classification = 'CapEx';
                    capexPct = 100;
                    decisionPath = 'New Feature -> Identifiable? YES -> Probable future benefit? YES -> Cost measurable? YES -> CapEx 100%';
                    rationale = 'Development phase: identifiable asset with probable future economic benefit and reliably measurable cost. Capitalize in full per IAS 38.57.';
                    ambiguous = false;
                    break;
                case 'Enhancement':
                    // 60/40 split: new capability (CapEx) vs maintaining existing (OpEx)
                    classification = 'Split (60/40)';
                    capexPct = 60;
                    decisionPath = 'Enhancement -> New capability component? PARTIAL -> Apply 60% CapEx / 40% OpEx standard split';
                    rationale = 'Enhancement contains both new capability (capitalizable, 60%) and maintenance of existing functionality (expense, 40%). Review scope for precise allocation.';
                    ambiguous = true;
                    break;
                case 'Bug Fix':
                    // Restoring intended functionality = OpEx
                    classification = 'OpEx';
                    capexPct = 0;
                    decisionPath = 'Bug Fix -> Creates new future benefit? NO -> Restores existing functionality -> OpEx 100%';
                    rationale = 'Bug fixes restore intended state. No new economic benefit created. Expense in period incurred per IAS 38.';
                    ambiguous = false;
                    break;
                case 'Maintenance':
                    classification = 'OpEx';
                    capexPct = 0;
                    decisionPath = 'Maintenance -> Sustains existing performance? YES -> No new benefit -> OpEx 100%';
                    rationale = 'Maintenance sustains existing asset performance without new economic benefits. Expense as incurred.';
                    ambiguous = false;
                    break;
                case 'Research':
                    // IAS 38.54: research phase always expensed, but conditional if moving to development
                    classification = 'OpEx (Conditional)';
                    capexPct = 0;
                    decisionPath = 'Research -> IAS 38.54 -> Research phase? YES -> Expense unless transitioning to development phase';
                    rationale = 'Research phase per IAS 38.54: cannot capitalize. If feasibility is proven and project moves to development, future costs may qualify for CapEx.';
                    ambiguous = true;
                    break;
                default:
                    classification = 'Review Required';
                    capexPct = 0;
                    decisionPath = 'Unknown type -> Manual review required';
                    rationale = 'Unable to classify. Manual review required.';
                    ambiguous = true;
            }

            const capexAmount = Math.round(cost * (capexPct / 100));
            const opexAmount = cost - capexAmount;

            return {
                name: item.name, type, hours, cost, classification,
                capexPct, opexPct: 100 - capexPct,
                capexAmount, opexAmount,
                rationale, ambiguous, decisionPath
            };
        },

        runMath() {
            const rate = parseFloat(this.hourlyRate) || 0;
            const classifiedItems = this.items.map(item => this._classifyItem(item));

            const totalHours = classifiedItems.reduce((a, i) => a + i.hours, 0);
            const totalCost = classifiedItems.reduce((a, i) => a + i.cost, 0);
            const totalCapex = classifiedItems.reduce((a, i) => a + i.capexAmount, 0);
            const totalOpex = classifiedItems.reduce((a, i) => a + i.opexAmount, 0);
            const capitalizationRate = totalCost > 0 ? Math.round((totalCapex / totalCost) * 1000) / 10 : 0;

            // Audit risk = grey zone items / total
            const greyZoneItems = classifiedItems.filter(i => i.ambiguous);
            const auditRisk = classifiedItems.length > 0 ? Math.round((greyZoneItems.length / classifiedItems.length) * 100) : 0;

            let riskLevel, riskColor, riskDescription;
            if (auditRisk > 50) {
                riskLevel = 'HIGH'; riskColor = 'text-red-500';
                riskDescription = `${auditRisk}% of items are in grey zone. Auditors will scrutinize. Document each ambiguous item thoroughly.`;
            } else if (auditRisk > 25) {
                riskLevel = 'MODERATE'; riskColor = 'text-yellow-400';
                riskDescription = `${auditRisk}% grey zone items. Typical for mixed sprints. Ensure enhancement splits are well-documented.`;
            } else {
                riskLevel = 'LOW'; riskColor = 'text-green-400';
                riskDescription = `${auditRisk}% grey zone. Clean classification. Maintain documentation for audit trail.`;
            }

            // Quarterly projection (multiply by 6 sprints per quarter)
            const quarterlyProjection = {
                totalCost: totalCost * 6,
                capex: totalCapex * 6,
                opex: totalOpex * 6,
                capitalizationRate
            };

            // Category breakdown
            const byType = {};
            classifiedItems.forEach(i => {
                if (!byType[i.type]) byType[i.type] = { hours: 0, cost: 0, capex: 0, opex: 0, count: 0 };
                byType[i.type].hours += i.hours;
                byType[i.type].cost += i.cost;
                byType[i.type].capex += i.capexAmount;
                byType[i.type].opex += i.opexAmount;
                byType[i.type].count++;
            });

            this.result = {
                classifiedItems, totalHours, totalCost, totalCapex, totalOpex,
                capitalizationRate, greyZoneItems, auditRisk, riskLevel, riskColor, riskDescription,
                byType, hourlyRate: rate, quarterlyProjection,
                capexItemCount: classifiedItems.filter(i => i.capexPct > 0).length,
                opexItemCount: classifiedItems.filter(i => i.capexPct === 0).length
            };

            this.renderCharts();
            this.saveState();
        },

        renderCharts() {
            if (!this.result || typeof window.ChartHelpers === 'undefined') return;
            this.$nextTick(() => {
                // Pie chart: CapEx vs OpEx
                const pieEl = this.$refs.ias38Pie;
                if (pieEl) {
                    if (this.pieChart) this.pieChart.destroy();
                    this.pieChart = window.ChartHelpers.pie(pieEl, {
                        labels: ['CapEx', 'OpEx'],
                        datasets: [{ data: [this.result.totalCapex, this.result.totalOpex], backgroundColor: ['rgba(99,102,241,0.8)', 'rgba(239,68,68,0.8)'] }]
                    });
                }
                // Bar chart: by type
                const barEl = this.$refs.ias38Bar;
                if (barEl) {
                    if (this.barChart) this.barChart.destroy();
                    const types = Object.keys(this.result.byType);
                    this.barChart = window.ChartHelpers.bar(barEl, {
                        labels: types,
                        datasets: [
                            { label: 'CapEx ($)', data: types.map(t => this.result.byType[t].capex), backgroundColor: 'rgba(99,102,241,0.7)' },
                            { label: 'OpEx ($)', data: types.map(t => this.result.byType[t].opex), backgroundColor: 'rgba(239,68,68,0.7)' }
                        ]
                    });
                }
            });
        },

        saveState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            window.StorageHelpers.save('forge_ias38', { items: this.items, hourlyRate: this.hourlyRate, result: this.result, ts: Date.now() });
        },

        loadState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            const saved = window.StorageHelpers.load('forge_ias38');
            if (saved && saved.items) {
                this.items = saved.items;
                this.hourlyRate = saved.hourlyRate || 125;
                this.result = saved.result;
                if (this.result) this.renderCharts();
                _toast('Previous IAS 38 data restored.', 'success');
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const itemData = r.classifiedItems.map(i =>
                `${i.name} [${i.type}]: ${i.hours}h @ $${r.hourlyRate}/h = $${i.cost.toLocaleString()}
  Decision: ${i.decisionPath}
  Classification: ${i.classification} (CapEx ${i.capexPct}% = $${i.capexAmount.toLocaleString()} / OpEx ${i.opexPct}% = $${i.opexAmount.toLocaleString()})
  ${i.ambiguous ? 'GREY ZONE - ' : ''}${i.rationale}`
            ).join('\n\n');

            return `ACT AS: A Senior Financial Controller specializing in IAS 38 Intangible Assets and software capitalization.

## IAS 38 CLASSIFICATION ANALYSIS
- **Total Hours:** ${r.totalHours}h | **Hourly Rate:** $${r.hourlyRate}
- **Total Cost:** $${r.totalCost.toLocaleString()}
- **CapEx Total:** $${r.totalCapex.toLocaleString()} (${r.capexItemCount} items)
- **OpEx Total:** $${r.totalOpex.toLocaleString()} (${r.opexItemCount} items)
- **Capitalization Rate:** ${r.capitalizationRate}%
- **Audit Risk:** ${r.riskLevel} (${r.auditRisk}% grey zone items) - ${r.riskDescription}

## QUARTERLY PROJECTION (6 sprints)
- **Projected Cost:** $${r.quarterlyProjection.totalCost.toLocaleString()}
- **Projected CapEx:** $${r.quarterlyProjection.capex.toLocaleString()}
- **Projected OpEx:** $${r.quarterlyProjection.opex.toLocaleString()}

## ITEM-BY-ITEM CLASSIFICATION
${itemData}

## YOUR MISSION
1. **Per-Item IAS 38 Review:** For each item, confirm or challenge the classification. Cite specific IAS 38 paragraphs.
2. **Grey Zone Resolution:** For each ambiguous item, list 3 specific questions to ask the development team to resolve the split.
3. **Audit Defense Pack:** Create a documentation template that would satisfy a Big 4 auditor for the CapEx items.
4. **Enhancement Split Methodology:** Propose a defensible methodology for the 60/40 enhancement split that auditors would accept.
5. **Quarterly Forecast:** At ${r.capitalizationRate}% cap rate, project the annual balance sheet impact and depreciation schedule.

TONE: Precise, audit-ready, with specific IAS 38 paragraph references. Think Big 4 technical memo.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
            }
        },

        reset() {
            this.items = [
                { id: 1, name: 'Customer Portal Redesign', type: 'New Feature', hours: 120 },
                { id: 2, name: 'Payment Gateway Integration', type: 'New Feature', hours: 200 },
                { id: 3, name: 'Login Timeout Bug', type: 'Bug Fix', hours: 16 },
                { id: 4, name: 'Performance Optimization', type: 'Enhancement', hours: 60 },
                { id: 5, name: 'Database Migration Scripts', type: 'Maintenance', hours: 40 },
                { id: 6, name: 'AI Chatbot Feasibility Study', type: 'Research', hours: 80 },
                { id: 7, name: 'Dashboard Analytics Upgrade', type: 'Enhancement', hours: 90 }
            ];
            this.hourlyRate = 125;
            this.result = null;
            if (this.pieChart) { this.pieChart.destroy(); this.pieChart = null; }
            if (this.barChart) { this.barChart.destroy(); this.barChart = null; }
        }
    }));
});
