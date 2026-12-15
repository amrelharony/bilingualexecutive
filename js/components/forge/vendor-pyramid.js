document.addEventListener('alpine:init', () => {
    Alpine.data('vendorPyramidComponent', () => ({
        vendors: [
            { id: 1, name: 'CloudScale Inc.', strategicAlign: 5, riskScore: 4, innovationScore: 5, contractType: 'Outcome', annualSpend: 2400000 },
            { id: 2, name: 'DevTools Corp', strategicAlign: 3, riskScore: 2, innovationScore: 4, contractType: 'T&M', annualSpend: 800000 },
            { id: 3, name: 'InfraCo Services', strategicAlign: 2, riskScore: 1, innovationScore: 1, contractType: 'Fixed', annualSpend: 500000 },
            { id: 4, name: 'DataPipe Ltd', strategicAlign: 4, riskScore: 3, innovationScore: 2, contractType: 'T&M', annualSpend: 1200000 },
            { id: 5, name: 'QA Offshore Team', strategicAlign: 1, riskScore: 1, innovationScore: 1, contractType: 'T&M', annualSpend: 350000 }
        ],
        contractOptions: ['T&M', 'Fixed', 'Outcome'],
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        addVendor() {
            if (this.vendors.length >= 8) return _toast('Maximum 8 vendors.', 'warning');
            this.vendors.push({
                id: Date.now(), name: 'New Vendor',
                strategicAlign: 1, riskScore: 1, innovationScore: 1,
                contractType: 'T&M', annualSpend: 0
            });
        },

        removeVendor(id) {
            if (this.vendors.length <= 1) return;
            this.vendors = this.vendors.filter(v => v.id !== id);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('vendorpyramid', 'forge');
            Alpine.store('gamification').trackCalculation('Vendor Pyramid');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        _scoreVendor(vendor) {
            const align = Number(vendor.strategicAlign) || 1;
            const risk = Number(vendor.riskScore) || 1;
            const innovation = Number(vendor.innovationScore) || 1;
            const contract = vendor.contractType;

            // Contract score: Outcome=5, Fixed=3, T&M=1
            const contractScore = contract === 'Outcome' ? 5 : contract === 'Fixed' ? 3 : 1;

            // Composite scoring: align*2 + risk*1.5 + innovation*1.5 + contract_score
            const compositeScore = (align * 2) + (risk * 1.5) + (innovation * 1.5) + contractScore;
            // Max possible: 5*2 + 5*1.5 + 5*1.5 + 5 = 10 + 7.5 + 7.5 + 5 = 30

            // Level classification
            let level, levelNum, levelColor, description;
            if (compositeScore >= 22) {
                level = 'Co-Creator'; levelNum = 4; levelColor = 'text-purple-400';
                description = 'Strategic partner with deep alignment, shared risk, co-innovation. Joint roadmap and outcome-based relationship.';
            } else if (compositeScore >= 16) {
                level = 'Strategic'; levelNum = 3; levelColor = 'text-blue-400';
                description = 'Strategically important with some partnership elements. Candidate for deeper collaboration.';
            } else if (compositeScore >= 10) {
                level = 'Preferred'; levelNum = 2; levelColor = 'text-yellow-400';
                description = 'Reliable vendor with acceptable alignment. Standard vendor management processes.';
            } else {
                level = 'Commodity'; levelNum = 1; levelColor = 'text-gray-400';
                description = 'Transactional relationship. Easily replaceable. Manage on cost and SLA compliance only.';
            }

            // Contract transformation recommendation
            let contractRec;
            if (levelNum === 4 && contract !== 'Outcome') {
                contractRec = `URGENT: Transform to Outcome-based. Current ${contract} model limits co-creation value. Propose gain-sharing structure within 30 days.`;
            } else if (levelNum === 3 && contract === 'T&M') {
                contractRec = `Evolve to Fixed + Performance Bonus. Replace open-ended T&M with fixed scope plus outcome-linked bonuses.`;
            } else if (levelNum === 3 && contract === 'Fixed') {
                contractRec = `Add Outcome Layer. Keep fixed base but add performance tier. Test shared risk with a pilot engagement.`;
            } else if (levelNum === 2 && contract === 'T&M') {
                contractRec = `Migrate to Fixed Price. T&M creates cost exposure. Move to fixed-price with clear SLAs.`;
            } else if (levelNum <= 1) {
                contractRec = `Competitive Bid. Commodity vendor should be on fixed-price via competitive bidding. Consider consolidation or replacement.`;
            } else {
                contractRec = `Current contract model appropriate. Review annually for optimization opportunities.`;
            }

            // Annual value at risk = annual spend * (1 - align/5) * 0.3
            const annualSpend = parseFloat(vendor.annualSpend) || 0;
            const annualValueAtRisk = Math.round(annualSpend * (1 - align / 5) * 0.3);

            return {
                name: vendor.name, strategicAlign: align,
                riskScore: risk, innovationScore: innovation,
                contractType: contract, contractScore,
                annualSpend, compositeScore: Math.round(compositeScore * 10) / 10,
                level, levelNum, levelColor, description,
                contractRec, annualValueAtRisk
            };
        },

        runMath() {
            const vendorResults = this.vendors.map(v => this._scoreVendor(v));
            const totalSpend = vendorResults.reduce((a, v) => a + v.annualSpend, 0);

            // Portfolio health = weighted average of composite scores (weighted by spend)
            const portfolioHealth = totalSpend > 0
                ? Math.round(vendorResults.reduce((a, v) => a + v.compositeScore * v.annualSpend, 0) / totalSpend * 10) / 10
                : 0;

            // Concentration risk = max spend / total
            const maxSpend = Math.max(...vendorResults.map(v => v.annualSpend));
            const concentrationRisk = totalSpend > 0 ? Math.round((maxSpend / totalSpend) * 100) : 0;
            const concentrationVendor = vendorResults.find(v => v.annualSpend === maxSpend);

            // Total value at risk
            const totalValueAtRisk = vendorResults.reduce((a, v) => a + v.annualValueAtRisk, 0);

            // Pyramid distribution
            const pyramid = {
                4: { label: 'Co-Creator', vendors: [], spend: 0, idealPct: '30-40%' },
                3: { label: 'Strategic', vendors: [], spend: 0, idealPct: '25-35%' },
                2: { label: 'Preferred', vendors: [], spend: 0, idealPct: '15-25%' },
                1: { label: 'Commodity', vendors: [], spend: 0, idealPct: '5-15%' }
            };
            vendorResults.forEach(v => {
                pyramid[v.levelNum].vendors.push(v.name);
                pyramid[v.levelNum].spend += v.annualSpend;
            });
            Object.keys(pyramid).forEach(key => {
                pyramid[key].spendPct = totalSpend > 0 ? Math.round((pyramid[key].spend / totalSpend) * 100) : 0;
            });

            // Health verdict
            let healthVerdict, healthColor, healthDesc;
            if (portfolioHealth >= 18) {
                healthVerdict = 'STRATEGIC'; healthColor = 'text-green-400';
                healthDesc = 'Strong vendor portfolio with high strategic value. Well-balanced partnerships.';
            } else if (portfolioHealth >= 12) {
                healthVerdict = 'TRANSITIONAL'; healthColor = 'text-yellow-400';
                healthDesc = 'Mixed portfolio. Opportunity to elevate key vendors and consolidate commodity tier.';
            } else {
                healthVerdict = 'COST-FOCUSED'; healthColor = 'text-red-500';
                healthDesc = 'Portfolio dominated by low-value relationships. Invest in upgrading strategic partnerships.';
            }

            // Contract mismatches
            const mismatches = vendorResults.filter(v =>
                (v.levelNum >= 3 && v.contractType === 'T&M') ||
                (v.levelNum === 4 && v.contractType !== 'Outcome') ||
                (v.levelNum === 1 && v.contractType !== 'Fixed')
            );

            this.result = {
                vendorResults: vendorResults.sort((a, b) => b.compositeScore - a.compositeScore),
                totalSpend, portfolioHealth, concentrationRisk, concentrationVendor,
                totalValueAtRisk, pyramid,
                healthVerdict, healthColor, healthDesc,
                mismatches, totalVendors: vendorResults.length
            };

            this.renderChart();
            this.saveState();
        },

        renderChart() {
            if (!this.result || typeof window.ChartHelpers === 'undefined') return;
            this.$nextTick(() => {
                const el = this.$refs.vendorChart;
                if (!el) return;
                if (this.chartInstance) this.chartInstance.destroy();
                const vr = this.result.vendorResults;
                this.chartInstance = window.ChartHelpers.bar(el, {
                    labels: vr.map(v => v.name.length > 14 ? v.name.substring(0, 14) + '..' : v.name),
                    datasets: [
                        { label: 'Composite Score', data: vr.map(v => v.compositeScore), backgroundColor: vr.map(v => v.levelNum === 4 ? 'rgba(168,85,247,0.7)' : v.levelNum === 3 ? 'rgba(59,130,246,0.7)' : v.levelNum === 2 ? 'rgba(234,179,8,0.7)' : 'rgba(156,163,175,0.7)') }
                    ]
                });
            });
        },

        saveState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            window.StorageHelpers.save('forge_vendor', { vendors: this.vendors, result: this.result, ts: Date.now() });
        },

        loadState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            const saved = window.StorageHelpers.loadLatest('forge_vendor');
            if (saved && saved.vendors) {
                this.vendors = saved.vendors;
                this.result = saved.result;
                if (this.result) this.renderChart();
                _toast('Previous vendor data restored.', 'success');
            }
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const vendorData = r.vendorResults.map(v =>
                `${v.name}:
  Level: ${v.level} (Score: ${v.compositeScore}/30) | Align=${v.strategicAlign}/5, Risk=${v.riskScore}/5, Innovation=${v.innovationScore}/5, Contract=${v.contractType} (${v.contractScore}/5)
  Spend: $${v.annualSpend.toLocaleString()} | Value at Risk: $${v.annualValueAtRisk.toLocaleString()}
  Contract Recommendation: ${v.contractRec}`
            ).join('\n\n');

            const pyramidData = [4, 3, 2, 1].map(level => {
                const p = r.pyramid[level];
                return `${p.label}: ${p.vendors.length > 0 ? p.vendors.join(', ') : 'None'} | $${p.spend.toLocaleString()} (${p.spendPct}%, ideal: ${p.idealPct})`;
            }).join('\n');

            return `ACT AS: A Chief Procurement Officer and Vendor Strategy Consultant.

## VENDOR PYRAMID ANALYSIS
- **Total Vendors:** ${r.totalVendors} | **Total Spend:** $${r.totalSpend.toLocaleString()}
- **Portfolio Health (weighted avg):** ${r.portfolioHealth}/30 (${r.healthVerdict})
- **Concentration Risk:** ${r.concentrationRisk}% (${r.concentrationVendor ? r.concentrationVendor.name : 'N/A'})
- **Total Value at Risk:** $${r.totalValueAtRisk.toLocaleString()}
- **Contract Mismatches:** ${r.mismatches.length}

## VENDOR SCORECARDS
${vendorData}

## PYRAMID DISTRIBUTION
${pyramidData}

## VENDOR TRANSFORMATION PLAN
Create a comprehensive vendor transformation plan that includes:
1. **Vendor-by-Vendor Roadmap:** For each of the ${r.totalVendors} vendors, a 90-day action plan aligned to their level
2. **Contract Transformation Sequence:** Prioritized order for renegotiating the ${r.mismatches.length} mismatched contracts
3. **Concentration Risk Mitigation:** Strategy to reduce ${r.concentrationRisk}% concentration on ${r.concentrationVendor ? r.concentrationVendor.name : 'top vendor'}
4. **Co-Creator Development:** Plan to develop at least one more Co-Creator from the Strategic tier
5. **Commodity Consolidation:** Which vendors to replace, merge, or competitively rebid
6. **Value at Risk Reduction:** Specific actions to reduce the $${r.totalValueAtRisk.toLocaleString()} annual value at risk
7. **Governance Model:** Review cadence by pyramid level (quarterly for Co-Creators, annually for Commodity)
8. **Negotiation Playbook:** Key leverage points and BATNA for each vendor renegotiation

TONE: Strategic procurement, data-driven, focused on value creation not cost cutting.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
            }
        },

        reset() {
            window.ForgeRuns?.cancel(this);
            this.vendors = [
                { id: 1, name: 'CloudScale Inc.', strategicAlign: 5, riskScore: 4, innovationScore: 5, contractType: 'Outcome', annualSpend: 2400000 },
                { id: 2, name: 'DevTools Corp', strategicAlign: 3, riskScore: 2, innovationScore: 4, contractType: 'T&M', annualSpend: 800000 },
                { id: 3, name: 'InfraCo Services', strategicAlign: 2, riskScore: 1, innovationScore: 1, contractType: 'Fixed', annualSpend: 500000 },
                { id: 4, name: 'DataPipe Ltd', strategicAlign: 4, riskScore: 3, innovationScore: 2, contractType: 'T&M', annualSpend: 1200000 },
                { id: 5, name: 'QA Offshore Team', strategicAlign: 1, riskScore: 1, innovationScore: 1, contractType: 'T&M', annualSpend: 350000 }
            ];
            this.result = null;
            if (this.chartInstance) { this.chartInstance.destroy(); this.chartInstance = null; }
        }
    }));
});
