document.addEventListener('alpine:init', () => {
    Alpine.data('dataMeshBuilderComponent', () => ({
        domains: [
            { id: 1, name: 'Customer', dataProducts: 'Customer 360, KYC Profile, Segmentation', consumers: 'Lending, Marketing, Risk', sloTarget: 99.5, teamSize: 5, complexity: 7 },
            { id: 2, name: 'Lending', dataProducts: 'Loan Applications, Approval Decisions, Portfolio Risk', consumers: 'Finance, Customer, Regulatory', sloTarget: 99.9, teamSize: 8, complexity: 9 },
            { id: 3, name: 'Finance', dataProducts: 'GL Entries, Revenue Reports, Cost Allocations', consumers: 'Regulatory, Executive', sloTarget: 99.0, teamSize: 4, complexity: 6 },
            { id: 4, name: 'Regulatory', dataProducts: 'Compliance Reports, Audit Trails, Risk Disclosures', consumers: 'External Regulators, Finance', sloTarget: 99.99, teamSize: 3, complexity: 8 }
        ],
        dependencies: [],
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        addDomain() {
            if (this.domains.length >= 8) return;
            this.domains.push({ id: Date.now(), name: 'New Domain', dataProducts: '', consumers: '', sloTarget: 99.0, teamSize: 3, complexity: 5 });
        },
        removeDomain(id) {
            if (this.domains.length <= 2) return;
            this.domains = this.domains.filter(d => d.id !== id);
            this.dependencies = this.dependencies.filter(dep =>
                this.domains.some(d => d.name === dep.from) && this.domains.some(d => d.name === dep.to)
            );
        },
        addDependency(from, to) {
            if (!from || !to || from === to) return;
            if (!this.dependencies.some(d => d.from === from && d.to === to)) {
                this.dependencies.push({ from, to });
            }
        },
        removeDependency(idx) { this.dependencies.splice(idx, 1); },

        // Links hold domain names, so they follow a rename. A name in use twice would merge two domains' links.
        renameDomain(old, now) {
            if (old === now || this.domains.some(d => d.name === old) || this.domains.filter(d => d.name === now).length > 1) return;
            this.dependencies.forEach(dep => {
                if (dep.from === old) dep.from = now;
                if (dep.to === old) dep.to = now;
            });
        },

        autoDetectDependencies() {
            this.dependencies = [];
            this.domains.forEach(domain => {
                const consumers = (domain.consumers || '').split(',').map(c => c.trim().toLowerCase()).filter(Boolean);
                this.domains.forEach(other => {
                    if (domain.id === other.id || !other.name.trim()) return;
                    if (consumers.some(c => other.name.toLowerCase().includes(c) || c.includes(other.name.toLowerCase()))) {
                        this.addDependency(other.name, domain.name);
                    }
                });
            });
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('datamesh', 'forge');
            Alpine.store('gamification').trackCalculation('Data Mesh Topology');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        // DFS-based circular dependency detection
        _detectCycles(names, deps) {
            const adj = {};
            names.forEach(n => { adj[n] = []; });
            deps.forEach(d => { if (adj[d.from]) adj[d.from].push(d.to); });

            const cycles = [];
            const visited = new Set(), recStack = new Set(), path = [];

            const dfs = (node) => {
                visited.add(node); recStack.add(node); path.push(node);
                for (const nb of (adj[node] || [])) {
                    if (!visited.has(nb)) { dfs(nb); }
                    else if (recStack.has(nb)) {
                        const cycleStart = path.indexOf(nb);
                        const cycle = path.slice(cycleStart).join(' -> ') + ' -> ' + nb;
                        cycles.push(cycle);
                    }
                }
                path.pop(); recStack.delete(node);
            };
            names.forEach(n => { if (!visited.has(n)) dfs(n); });
            return [...new Set(cycles)];
        },

        runMath() {
            const names = this.domains.map(d => d.name);
            const n = names.length;
            const maxPossible = (n - 1) * 2;

            // Build adjacency matrix
            const matrix = {};
            names.forEach(from => { matrix[from] = {}; names.forEach(to => { matrix[from][to] = false; }); });
            this.dependencies.forEach(dep => { if (matrix[dep.from]) matrix[dep.from][dep.to] = true; });

            // Per-domain metrics
            const domainMetrics = this.domains.map(d => {
                const inbound = this.dependencies.filter(dep => dep.to === d.name).length;
                const outbound = this.dependencies.filter(dep => dep.from === d.name).length;
                const totalDeps = inbound + outbound;
                const products = (d.dataProducts || '').split(',').filter(p => p.trim()).length;
                const consumers = (d.consumers || '').split(',').filter(c => c.trim()).length;
                const complexity = parseInt(d.complexity) || 5;
                const teamSize = parseInt(d.teamSize) || 1;

                // coupling_score = dependencies / max_possible
                const couplingScore = maxPossible > 0 ? Math.round((totalDeps / maxPossible) * 100) : 0;

                // domain_autonomy = 1 - coupling
                const autonomy = Math.max(0, 100 - couplingScore);

                // team_sizing: recommended = ceil(sqrt(complexity) * products)
                const recommendedSize = Math.max(2, Math.ceil(Math.sqrt(complexity) * Math.max(products, 1)));
                const teamAdequate = teamSize >= recommendedSize;

                let couplingRisk = 'LOW', couplingColor = 'text-green-400';
                if (couplingScore > 60) { couplingRisk = 'HIGH'; couplingColor = 'text-red-500'; }
                else if (couplingScore > 30) { couplingRisk = 'MEDIUM'; couplingColor = 'text-yellow-400'; }

                return {
                    name: d.name, dataProducts: d.dataProducts, consumerList: d.consumers,
                    productCount: products, consumerCount: consumers, sloTarget: parseFloat(d.sloTarget) || 99,
                    complexity, teamSize, recommendedSize, teamAdequate,
                    inboundDeps: inbound, outboundDeps: outbound, totalDeps,
                    couplingScore, autonomy, couplingRisk, couplingColor
                };
            });

            // Circular dependency detection via DFS
            const circularDeps = this._detectCycles(names, this.dependencies);

            // Overall mesh health
            const avgCoupling = domainMetrics.length > 0 ? Math.round(domainMetrics.reduce((a, d) => a + d.couplingScore, 0) / domainMetrics.length) : 0;
            const understaffed = domainMetrics.filter(d => !d.teamAdequate);
            const highCoupling = domainMetrics.filter(d => d.couplingRisk === 'HIGH');
            const avgAutonomy = Math.round(domainMetrics.reduce((s, d) => s + d.autonomy, 0) / Math.max(domainMetrics.length, 1));

            let meshHealth = 'HEALTHY', meshColor = 'text-green-400';
            if (highCoupling.length > n / 2 || circularDeps.length > 2) { meshHealth = 'MONOLITH IN DISGUISE'; meshColor = 'text-red-500'; }
            else if (highCoupling.length > 0 || understaffed.length > 0 || circularDeps.length > 0) { meshHealth = 'NEEDS ATTENTION'; meshColor = 'text-yellow-400'; }

            // Radar chart: coupling and autonomy per domain
            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    this.chartInstance = window.ChartHelpers.renderRadarChart(
                        'dataMeshChart', domainMetrics.map(d => d.name),
                        domainMetrics.map(d => d.couplingScore), domainMetrics.map(d => d.autonomy),
                        this.chartInstance, { max: 100, label: 'Coupling %', benchmarkLabel: 'Autonomy %' }
                    );
                }
            });

            this.result = {
                domainMetrics, matrix, domainNames: names,
                dependencies: [...this.dependencies], circularDeps,
                avgCoupling, avgAutonomy, understaffedDomains: understaffed,
                highCouplingDomains: highCoupling, meshHealth, meshColor,
                totalDomains: n, totalDependencies: this.dependencies.length
            };

            if (window.StorageHelpers) window.StorageHelpers.save('dataMeshBuilder', this.result);
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const domainData = r.domainMetrics.map(d =>
                `${d.name}: coupling=${d.couplingScore}%, autonomy=${d.autonomy}%, team=${d.teamSize}(rec:${d.recommendedSize}), complexity=${d.complexity}, products=${d.productCount}`
            ).join('\n');

            const history = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('dataMeshBuilder') : [];
            const trend = history.length > 1 ? `Previous avg coupling: ${history[history.length - 2].avgCoupling}% -> Now: ${r.avgCoupling}%` : 'First assessment';

            return `Data Mesh Topology Analysis:

Domains:
${domainData}

Dependencies: ${r.dependencies.map(d => d.from + ' -> ' + d.to).join(', ')}
Circular Dependencies: ${r.circularDeps.length > 0 ? r.circularDeps.join('; ') : 'None'}

Mesh Health: ${r.meshHealth} | Avg Coupling: ${r.avgCoupling}% | Avg Autonomy: ${r.avgAutonomy}%
Understaffed: ${r.understaffedDomains.map(d => d.name + '(has ' + d.teamSize + ', need ' + d.recommendedSize + ')').join(', ') || 'None'}
High-Coupling: ${r.highCouplingDomains.map(d => d.name).join(', ') || 'None'}
Trend: ${trend}

Team sizing uses sqrt(complexity) * product_count formula.

Provide:
1. Coupling reduction recommendations with specific refactoring steps
2. Data contract suggestions between dependent domains
3. Team sizing recommendations for understaffed domains (show the math)
4. Circular dependency resolution plan
5. Federated governance model for this topology`;
        }
    }));
});
