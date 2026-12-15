document.addEventListener('alpine:init', () => {
    Alpine.data('lineageBuilderComponent', () => ({
        inputs: {
            nodes: [
                { id: 1, name: 'Customer DB', type: 'Source', owner: 'Data Engineering', refreshFreq: 'Daily', qualityScore: 4 },
                { id: 2, name: 'ETL Pipeline', type: 'Transform', owner: 'Data Engineering', refreshFreq: 'Daily', qualityScore: 3 },
                { id: 3, name: 'Data Warehouse', type: 'Storage', owner: 'Data Platform', refreshFreq: 'Daily', qualityScore: 4 },
                { id: 4, name: 'Analytics Dashboard', type: 'Consumer', owner: 'BI Team', refreshFreq: 'Real-time', qualityScore: 3 }
            ],
            edges: [
                { from: 1, to: 2 },
                { from: 2, to: 3 },
                { from: 3, to: 4 }
            ],
            newNode: { name: '', type: 'Source', owner: '', refreshFreq: 'Daily', qualityScore: 3 },
            newEdge: { from: '', to: '' }
        },
        nextNodeId: 5,
        _chart: null,
        result: null,
        loading: false,
        calculationTimer: null,
        history: [],
        nodeTypes: ['Source', 'Transform', 'Storage', 'Consumer'],
        refreshOptions: ['Real-time', 'Hourly', 'Daily', 'Weekly', 'Monthly', 'On-demand'],

        init() {
            this.history = window.StorageHelpers.load('lineage').at(-1)?.data?.history || [];
        },

        addNode() {
            if (!this.inputs.newNode.name) return;
            this.inputs.nodes.push({
                id: this.nextNodeId++,
                name: this.inputs.newNode.name,
                type: this.inputs.newNode.type,
                owner: this.inputs.newNode.owner,
                refreshFreq: this.inputs.newNode.refreshFreq,
                qualityScore: Number(this.inputs.newNode.qualityScore)
            });
            this.inputs.newNode = { name: '', type: 'Source', owner: '', refreshFreq: 'Daily', qualityScore: 3 };
        },

        removeNode(id) {
            this.inputs.nodes = this.inputs.nodes.filter(n => n.id !== id);
            this.inputs.edges = this.inputs.edges.filter(e => e.from !== id && e.to !== id);
        },

        addEdge() {
            const from = Number(this.inputs.newEdge.from);
            const to = Number(this.inputs.newEdge.to);
            if (!from || !to || from === to) return;
            if (this.inputs.edges.some(e => e.from === from && e.to === to)) return;
            this.inputs.edges.push({ from, to });
            this.inputs.newEdge = { from: '', to: '' };
        },

        removeEdge(index) { this.inputs.edges.splice(index, 1); },

        getNodeName(id) {
            const node = this.inputs.nodes.find(n => n.id === id);
            return node ? node.name : 'Unknown';
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('lineage', 'forge');
            Alpine.store('gamification').trackCalculation('Lineage Builder');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        // --- BFS longest path from any root ---
        _longestPath(adjacency, roots, nodeIds) {
            let maxLen = 0;
            roots.forEach(rootId => {
                const visited = new Set();
                const queue = [{ id: rootId, depth: 0 }];
                while (queue.length > 0) {
                    const { id, depth } = queue.shift();
                    if (visited.has(id)) continue;
                    visited.add(id);
                    maxLen = Math.max(maxLen, depth);
                    (adjacency[id] || []).forEach(next => {
                        if (!visited.has(next)) queue.push({ id: next, depth: depth + 1 });
                    });
                }
            });
            return maxLen;
        },

        // --- Count downstream nodes from a given node ---
        _downstreamCount(adjacency, startId) {
            const visited = new Set();
            const queue = [startId];
            while (queue.length > 0) {
                const id = queue.shift();
                (adjacency[id] || []).forEach(next => {
                    if (!visited.has(next)) { visited.add(next); queue.push(next); }
                });
            }
            return visited.size;
        },

        runMath() {
            const nodes = this.inputs.nodes;
            const edges = this.inputs.edges;

            // --- IN-DEGREE / OUT-DEGREE ---
            const inDegree = {}, outDegree = {}, adjacency = {};
            nodes.forEach(n => { inDegree[n.id] = 0; outDegree[n.id] = 0; adjacency[n.id] = []; });
            edges.forEach(e => {
                if (inDegree.hasOwnProperty(e.to)) inDegree[e.to]++;
                if (outDegree.hasOwnProperty(e.from)) outDegree[e.from]++;
                if (adjacency[e.from]) adjacency[e.from].push(e.to);
            });

            // --- SPOF DETECTION: in_degree<=1 AND downstream_count>2 AND quality<3 ---
            const spofNodes = nodes.filter(n => {
                const downstream = this._downstreamCount(adjacency, n.id);
                return inDegree[n.id] <= 1 && downstream > 2 && n.qualityScore < 3;
            });

            // --- BUS FACTOR: unique owners on critical path ---
            const rootSources = nodes.filter(n => inDegree[n.id] === 0 && outDegree[n.id] > 0);
            const leafConsumers = nodes.filter(n => outDegree[n.id] === 0 && inDegree[n.id] > 0);
            const criticalPathOwners = new Set();
            // Trace all paths from roots to leaves
            const traceOwners = (nodeId, visited) => {
                if (visited.has(nodeId)) return;
                visited.add(nodeId);
                const node = nodes.find(n => n.id === nodeId);
                if (node && node.owner) criticalPathOwners.add(node.owner);
                (adjacency[nodeId] || []).forEach(next => traceOwners(next, visited));
            };
            rootSources.forEach(r => traceOwners(r.id, new Set()));
            const bus_factor = criticalPathOwners.size;

            // --- LINEAGE COMPLETENESS ---
            const requiredFields = ['name', 'type', 'owner', 'refreshFreq', 'qualityScore'];
            const nodesWithAllFields = nodes.filter(n =>
                requiredFields.every(f => n[f] !== undefined && n[f] !== '' && n[f] !== null)
            );
            const lineage_completeness = nodes.length > 0
                ? Math.round((nodesWithAllFields.length / nodes.length) * 100) : 0;

            // --- DEPENDENCY CHAIN LENGTH (longest path) ---
            const dependency_chain_length = this._longestPath(adjacency, rootSources.map(r => r.id), nodes.map(n => n.id));

            // --- ORPHAN NODES ---
            const orphanNodes = nodes.filter(n => inDegree[n.id] === 0 && outDegree[n.id] === 0);

            // --- AVERAGE QUALITY ---
            const avgQuality = nodes.length > 0
                ? (nodes.reduce((s, n) => s + n.qualityScore, 0) / nodes.length).toFixed(1) : 0;

            // --- UNIQUE OWNERS ---
            const uniqueOwners = [...new Set(nodes.map(n => n.owner).filter(o => o))];
            const noOwner = nodes.filter(n => !n.owner || n.owner.trim() === '');

            // --- NODE DETAILS ---
            const nodeDetails = nodes.map(n => ({
                ...n,
                inDegree: inDegree[n.id],
                outDegree: outDegree[n.id],
                downstreamCount: this._downstreamCount(adjacency, n.id),
                isSPOF: spofNodes.some(s => s.id === n.id),
                isOrphan: orphanNodes.some(o => o.id === n.id),
                isRoot: rootSources.some(r => r.id === n.id),
                isLeaf: leafConsumers.some(l => l.id === n.id)
            }));

            // --- HEALTH SCORE ---
            const healthScore = Math.round(
                (lineage_completeness * 0.25) +
                (Math.max(0, 100 - (spofNodes.length * 25)) * 0.25) +
                ((Number(avgQuality) / 5) * 100 * 0.2) +
                (Math.max(0, 100 - (noOwner.length * 15)) * 0.15) +
                (Math.min(bus_factor, 5) / 5 * 100 * 0.15)
            );

            this.result = {
                nodeCount: nodes.length,
                edgeCount: edges.length,
                lineage_completeness,
                spofNodes: spofNodes.map(n => ({
                    name: n.name, type: n.type, qualityScore: n.qualityScore,
                    owner: n.owner, downstream: this._downstreamCount(adjacency, n.id),
                    risk: n.qualityScore <= 1 ? 'CRITICAL' : 'HIGH'
                })),
                spofCount: spofNodes.length,
                bus_factor,
                dependency_chain_length,
                orphanNodes: orphanNodes.map(n => n.name),
                rootSources: rootSources.map(n => n.name),
                leafConsumers: leafConsumers.map(n => n.name),
                avgQuality,
                uniqueOwners,
                unownedNodes: noOwner.map(n => n.name),
                nodeDetails,
                edges: edges.map(e => ({ from: this.getNodeName(e.from), to: this.getNodeName(e.to) })),
                healthScore
            };

            // --- CHART: bar chart of node metrics ---
            this.$nextTick(() => {
                const labels = nodeDetails.map(n => n.name);
                this._chart = window.ChartHelpers.renderBarChart(
                    'lineageChart', labels,
                    [
                        { label: 'Quality', data: nodeDetails.map(n => n.qualityScore), backgroundColor: '#3B82F6' },
                        { label: 'Out-Degree', data: nodeDetails.map(n => n.outDegree), backgroundColor: '#F59E0B' },
                        { label: 'Downstream', data: nodeDetails.map(n => n.downstreamCount), backgroundColor: '#10B981' }
                    ],
                    this._chart,
                    { scales: { y: { title: { display: true, text: 'Count / Score' } } } }
                );
            });

            // --- STORAGE ---
            if (window.RunReview?.isPreview('lineage')) return;
            this.history = window.StorageHelpers.load('lineage').at(-1)?.data?.history || [];
            this.history.push({ date: new Date().toISOString(), healthScore, spofCount: spofNodes.length, bus_factor });
            if (this.history.length > 20) this.history.shift();
            window.StorageHelpers.save('lineage', { history: this.history });
        },

        get healthTrend() {
            return window.StorageHelpers.getTrend(this.history, 'healthScore', 'lineage');
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const nodeList = r.nodeDetails.map(n =>
                `- ${n.name} [${n.type}] Owner:${n.owner || 'UNOWNED'} Quality:${n.qualityScore}/5 In:${n.inDegree} Out:${n.outDegree} Downstream:${n.downstreamCount}${n.isSPOF ? ' **SPOF**' : ''}${n.isOrphan ? ' **ORPHAN**' : ''}`
            ).join('\n');
            const edgeList = r.edges.map(e => `- ${e.from} --> ${e.to}`).join('\n');
            const spofList = r.spofNodes.map(s => `- ${s.name} (${s.type}, Quality:${s.qualityScore}/5, Downstream:${s.downstream}, Risk:${s.risk})`).join('\n');

            return `You are a data governance and lineage specialist. Analyze this data lineage graph.

NODES (${r.nodeCount}):
${nodeList}

EDGES (${r.edgeCount}):
${edgeList}

CRITICAL PATH ANALYSIS:
- Dependency Chain Length (longest path): ${r.dependency_chain_length}
- Bus Factor (unique owners on critical path): ${r.bus_factor}
- SPOFs (in_degree<=1 AND downstream>2 AND quality<3): ${r.spofCount}
${spofList ? 'SPOF DETAILS:\n' + spofList : ''}
- Lineage Completeness (all fields filled): ${r.lineage_completeness}%
- Health Score: ${r.healthScore}/100
- Average Quality: ${r.avgQuality}/5
- Orphans: ${r.orphanNodes.length > 0 ? r.orphanNodes.join(', ') : 'None'}
- Unowned: ${r.unownedNodes.length > 0 ? r.unownedNodes.join(', ') : 'None'}

Please provide:
1. Critical path analysis with specific vulnerability points
2. Remediation actions for each SPOF
3. Recommended redundancy patterns to improve bus factor from ${r.bus_factor}
4. Data quality improvement roadmap
5. Ownership assignment recommendations
6. Monitoring and alerting strategy
7. Additional nodes/edges to improve resilience`;
        }
    }));
});
