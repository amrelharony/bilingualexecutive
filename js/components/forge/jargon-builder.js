document.addEventListener('alpine:init', () => {
    Alpine.data('jargonBuilderComponent', () => ({
        inputs: {
            techTerm: '',
            businessTranslation: '',
            context: '',
            example: '',
            miscommunicationRisk: 3
        },
        terms: [],
        searchQuery: '',
        filterRisk: 0,
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        presets: [
            { techTerm: 'API', businessTranslation: 'A digital handshake between two systems', context: 'When discussing integrations with partners', example: 'Our payment API lets the mobile app talk to the bank.', miscommunicationRisk: 4 },
            { techTerm: 'Technical Debt', businessTranslation: 'Shortcuts we took that now slow us down', context: 'Sprint planning and budget discussions', example: 'We have 6 months of tech debt in the checkout flow.', miscommunicationRisk: 5 },
            { techTerm: 'Microservices', businessTranslation: 'Breaking one big system into small independent pieces', context: 'Architecture reviews with business stakeholders', example: 'Each feature runs as its own microservice.', miscommunicationRisk: 4 },
            { techTerm: 'CI/CD', businessTranslation: 'Automated quality checks before every release', context: 'When explaining why releases are faster/safer', example: 'CI/CD catches bugs before they reach customers.', miscommunicationRisk: 3 },
            { techTerm: 'Sprint', businessTranslation: 'A 2-week focused work cycle with defined deliverables', context: 'Status meetings with non-tech executives', example: 'This sprint delivers the login redesign.', miscommunicationRisk: 2 },
            { techTerm: 'Containerization', businessTranslation: 'Packaging software so it runs the same everywhere', context: 'Cloud migration discussions', example: 'Containers mean no more "works on my machine" problems.', miscommunicationRisk: 5 }
        ],

        addTerm() {
            if (!this.inputs.techTerm) return _toast('Enter a tech term.', 'warning');
            if (!this.inputs.businessTranslation) return _toast('Provide a business translation.', 'warning');
            this.terms.push({
                id: Date.now(),
                techTerm: this.inputs.techTerm,
                businessTranslation: this.inputs.businessTranslation,
                context: this.inputs.context || 'General',
                example: this.inputs.example || '',
                miscommunicationRisk: parseInt(this.inputs.miscommunicationRisk, 10)
            });
            this.inputs = { techTerm: '', businessTranslation: '', context: '', example: '', miscommunicationRisk: 3 };
            _toast('Term added!', 'success');
        },

        loadPreset(preset) {
            this.terms.push({ id: Date.now() + Math.random(), ...preset });
            _toast(`Added "${preset.techTerm}"`, 'success');
        },

        loadAllPresets() {
            this.presets.forEach(p => { this.terms.push({ id: Date.now() + Math.random(), ...p }); });
            _toast(`Loaded ${this.presets.length} preset terms.`, 'success');
        },

        removeTerm(id) { this.terms = this.terms.filter(t => t.id !== id); },

        get filteredTerms() {
            let list = this.terms;
            if (this.searchQuery) {
                const q = this.searchQuery.toLowerCase();
                list = list.filter(t =>
                    t.techTerm.toLowerCase().includes(q) ||
                    t.businessTranslation.toLowerCase().includes(q) ||
                    t.context.toLowerCase().includes(q)
                );
            }
            if (this.filterRisk > 0) {
                list = list.filter(t => t.miscommunicationRisk >= this.filterRisk);
            }
            return list;
        },

        get dangerousJargon() {
            return [...this.terms].sort((a, b) => b.miscommunicationRisk - a.miscommunicationRisk).slice(0, 10);
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('jargonbuilder', 'forge');
            Alpine.store('gamification').trackCalculation('Jargon Builder');
            if (this.terms.length === 0) return _toast('Add at least one term.', 'warning');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            if (!this.terms.length) { this.result = null; return; }
            const total = this.terms.length;
            const avgRisk = this.terms.reduce((sum, t) => sum + t.miscommunicationRisk, 0) / total;

            // communication_health = 100 - (avg_risk/5 * 100)
            const communicationHealth = Math.max(0, Math.min(100, Math.round(100 - (avgRisk / 5 * 100))));

            // Dangerous top 10
            const dangerousTop10 = this.dangerousJargon;

            // translation_coverage = terms with translation / total
            const termsWithTranslation = this.terms.filter(t => t.businessTranslation && t.businessTranslation.trim().length > 0).length;
            const translationCoverage = Math.round((termsWithTranslation / total) * 100);

            // context_richness = terms with example / total
            const termsWithExample = this.terms.filter(t => t.example && t.example.trim().length > 0).length;
            const contextRichness = Math.round((termsWithExample / total) * 100);

            // Risk distribution for chart
            const riskDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
            this.terms.forEach(t => { riskDistribution[t.miscommunicationRisk]++; });

            const highRiskCount = this.terms.filter(t => t.miscommunicationRisk >= 4).length;

            let verdict = 'Healthy', color = 'text-green-400';
            if (communicationHealth < 30) { verdict = 'Communication Crisis'; color = 'text-red-500'; }
            else if (communicationHealth < 50) { verdict = 'Translation Needed'; color = 'text-yellow-500'; }
            else if (communicationHealth < 70) { verdict = 'Mostly Aligned'; color = 'text-blue-400'; }

            this.result = {
                totalTerms: total, avgRisk: avgRisk.toFixed(1),
                communicationHealth, highRiskCount,
                translationCoverage, contextRichness,
                riskDistribution, dangerousTop10,
                verdict, color
            };

            this.renderChart();
            this.saveState();
        },

        renderChart() {
            if (!this.result || typeof window.ChartHelpers === 'undefined') return;
            this.$nextTick(() => {
                const el = this.$refs.jargonChart;
                if (!el) return;
                if (this.chartInstance) this.chartInstance.destroy();
                const dist = this.result.riskDistribution;
                this.chartInstance = window.ChartHelpers.bar(el, {
                    labels: ['Risk 1 (Low)', 'Risk 2', 'Risk 3', 'Risk 4', 'Risk 5 (Critical)'],
                    datasets: [{
                        label: 'Terms by Risk Level',
                        data: [dist[1], dist[2], dist[3], dist[4], dist[5]],
                        backgroundColor: ['rgba(34,197,94,0.7)', 'rgba(132,204,22,0.7)', 'rgba(234,179,8,0.7)', 'rgba(249,115,22,0.7)', 'rgba(239,68,68,0.7)']
                    }]
                });
            });
        },

        saveState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            window.StorageHelpers.save('forge_jargon', { terms: this.terms, result: this.result, ts: Date.now() });
        },

        loadState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            const saved = window.StorageHelpers.loadLatest('forge_jargon');
            if (saved && saved.terms) {
                this.terms = saved.terms;
                this.result = saved.result;
                if (this.result) this.renderChart();
                _toast('Previous jargon glossary restored.', 'success');
            }
        },

        generatePrompt() {
            if (!this.result) return 'Build glossary first.';
            const r = this.result;
            const glossaryText = this.terms.map(t =>
                `"${t.techTerm}" -> "${t.businessTranslation}" (Context: ${t.context}, Risk: ${t.miscommunicationRisk}/5${t.example ? ', Example: ' + t.example : ''})`
            ).join('\n');
            const dangerText = r.dangerousTop10.map((t, i) =>
                `#${i + 1} "${t.techTerm}" (Risk: ${t.miscommunicationRisk}/5) - ${t.context}`
            ).join('\n');

            return `ACT AS: A Chief Communications Officer writing a "No Jargon" team memo.

## JARGON DICTIONARY AUDIT
- **Total Terms:** ${r.totalTerms}
- **Communication Health:** ${r.communicationHealth}/100 (${r.verdict})
- **Average Risk:** ${r.avgRisk}/5
- **High-Risk Terms (4-5):** ${r.highRiskCount}
- **Translation Coverage:** ${r.translationCoverage}%
- **Context Richness (terms with examples):** ${r.contextRichness}%
- **Risk Distribution:** Level1=${r.riskDistribution[1]}, Level2=${r.riskDistribution[2]}, Level3=${r.riskDistribution[3]}, Level4=${r.riskDistribution[4]}, Level5=${r.riskDistribution[5]}

## FULL GLOSSARY
${glossaryText}

## TOP 10 MOST DANGEROUS JARGON
${dangerText}

## "NO JARGON" TEAM MEMO
Write a complete "No Jargon" team memo that includes:
1. **Opening Statement** - Why we are adopting a no-jargon policy (tie to communication health score of ${r.communicationHealth}/100)
2. **The Worst Offenders** - Top 5 terms that cause the most damage, with before/after examples
3. **Translation Quality Review** - Are any of my ${r.totalTerms} translations still too technical? Rewrite the worst 3.
4. **Missing Terms** - 5 critical jargon terms missing from this glossary for a fintech/banking context
5. **Context Guidelines** - For each high-risk term, a 1-sentence board-member-friendly version
6. **Anti-Patterns** - Terms that derail meetings most often, with replacement phrases
7. **Onboarding Kit** - "Day 1 Survival Dictionary" formatted for new hires
8. **Enforcement Rules** - A lightweight process to keep jargon out of cross-functional meetings

TONE: Clear, empathetic, zero condescension. Think bilingual diplomat who bridges engineering and the boardroom.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
            }
        },

        reset() {
            window.ForgeRuns?.cancel(this);
            window.StorageHelpers?.clear('forge_jargon');
            this.inputs = { techTerm: '', businessTranslation: '', context: '', example: '', miscommunicationRisk: 3 };
            this.terms = [];
            this.searchQuery = '';
            this.filterRisk = 0;
            this.result = null;
            if (this.chartInstance) { this.chartInstance.destroy(); this.chartInstance = null; }
        }
    }));
});
