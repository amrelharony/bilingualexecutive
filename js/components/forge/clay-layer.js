document.addEventListener('alpine:init', () => {
    Alpine.data('clayLayerComponent', () => ({
        inputs: {
            layerName: '',
            influence: 5,
            resists: { change: false, technology: false, process: false, communication: false, leadership: false },
            primaryObjection: ''
        },
        layers: [],
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        resistLabels: {
            change: 'Change Initiatives', technology: 'New Technology', process: 'Process Reform',
            communication: 'Cross-team Communication', leadership: 'Leadership Directives'
        },

        // Keyword classification DB
        _classDB() {
            return {
                fear: {
                    label: 'Fear', icon: 'fa-shield-halved',
                    keywords: ['lose', 'job', 'replace', 'fail', 'risk', 'dangerous', 'unsafe', 'worried', 'scared', 'threaten', 'fired', 'redundant', 'outsource'],
                    strategy: 'Empathy-led: town halls, 1:1s, visible safety nets, upskilling programs, career path demos'
                },
                control: {
                    label: 'Control', icon: 'fa-crown',
                    keywords: ['authority', 'power', 'decide', 'approve', 'my team', 'ownership', 'territory', 'budget', 'headcount', 'empire', 'sign-off', 'veto'],
                    strategy: 'Incentive realignment: shared KPIs, co-ownership of new process, reward collaboration'
                },
                ignorance: {
                    label: 'Ignorance', icon: 'fa-graduation-cap',
                    keywords: ['understand', 'what is', 'confused', 'complex', 'technical', 'jargon', 'why', 'explain', 'unclear', "don't know", 'never heard', 'how does'],
                    strategy: 'Education-first: reverse mentoring, hands-on workshops, jargon-free explainers, lunch-and-learn'
                },
                inertia: {
                    label: 'Inertia', icon: 'fa-anchor',
                    keywords: ['always', 'never', 'worked before', 'fine', 'busy', 'priority', 'later', 'next quarter', 'no time', 'stable', 'why change', 'if it ain\'t broke'],
                    strategy: 'Bypass: parallel fast-track, ring-fence innovation team, two-speed architecture'
                }
            };
        },

        classifyObjection(text) {
            const lower = text.toLowerCase();
            const db = this._classDB();
            let bestKey = 'inertia', bestScore = 0;
            Object.entries(db).forEach(([key, cfg]) => {
                const score = cfg.keywords.filter(kw => lower.includes(kw)).length;
                if (score > bestScore) { bestScore = score; bestKey = key; }
            });
            return { key: bestKey, ...db[bestKey] };
        },

        addLayer() {
            if (!this.inputs.layerName) return _toast('Name this clay layer.', 'warning');
            if (!this.inputs.primaryObjection) return _toast('Describe the primary objection.', 'warning');
            const resistsList = Object.entries(this.inputs.resists).filter(([, v]) => v).map(([k]) => this.resistLabels[k]);
            const cls = this.classifyObjection(this.inputs.primaryObjection);
            this.layers.push({
                id: Date.now(), name: this.inputs.layerName, influence: parseInt(this.inputs.influence) || 5,
                resists: resistsList, primaryObjection: this.inputs.primaryObjection,
                classification: cls.label, strategy: cls.strategy, icon: cls.icon
            });
            this.inputs = { layerName: '', influence: 5, resists: { change: false, technology: false, process: false, communication: false, leadership: false }, primaryObjection: '' };
            _toast('Clay layer added!', 'success');
        },

        removeLayer(id) { this.layers = this.layers.filter(l => l.id !== id); },

        calculate() {
            Alpine.store('gamification').trackToolUse('claylayer', 'forge');
            Alpine.store('gamification').trackCalculation('Clay Layer Analysis');
            if (this.layers.length === 0) return _toast('Add at least one clay layer.', 'warning');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            if (!this.layers.length) { this.result = null; return; }
            const db = this._classDB();
            const counts = { Fear: 0, Control: 0, Ignorance: 0, Inertia: 0 };
            this.layers.forEach(l => { counts[l.classification] = (counts[l.classification] || 0) + 1; });

            const dominantType = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];

            // resistance_score = sum(layer_resistance_count * influence) / total_influence
            const totalInfluence = this.layers.reduce((s, l) => s + l.influence, 0);
            const weightedResistance = this.layers.reduce((s, l) => s + l.resists.length * l.influence, 0);
            const resistanceScore = totalInfluence > 0 ? Math.round((weightedResistance / totalInfluence) * 20) : 0;
            const clampedScore = Math.min(100, resistanceScore);

            // Breakthrough probability per layer
            const breakthroughByLayer = this.layers.map(l => {
                const resistCount = l.resists.length;
                // Higher influence + more resistances = lower breakthrough probability
                const prob = Math.max(5, Math.round(100 - (resistCount * 12 + l.influence * 4)));
                return { name: l.name, probability: prob, classification: l.classification };
            });

            let verdict = 'Manageable', color = 'text-green-400';
            if (clampedScore > 80) { verdict = 'Entrenched Bureaucracy'; color = 'text-red-500'; }
            else if (clampedScore > 60) { verdict = 'Significant Resistance'; color = 'text-yellow-500'; }
            else if (clampedScore > 40) { verdict = 'Moderate Friction'; color = 'text-blue-400'; }

            // Chart
            this.$nextTick(() => {
                if (window.ChartHelpers) {
                    const labels = this.layers.map(l => l.name);
                    const datasets = [{ label: 'Breakthrough %', data: breakthroughByLayer.map(b => b.probability), backgroundColor: 'rgba(59,130,246,0.7)' }];
                    this.chartInstance = window.ChartHelpers.renderBarChart(
                        'clayLayerChart', labels, datasets, this.chartInstance,
                        { title: 'Breakthrough Probability per Layer' }
                    );
                }
            });

            this.result = {
                totalLayers: this.layers.length, counts, dominantType,
                resistanceScore: clampedScore, verdict, color,
                breakthroughByLayer, totalInfluence,
                primaryStrategy: db[dominantType.toLowerCase()]?.strategy || db.inertia.strategy
            };

            if (window.StorageHelpers) window.StorageHelpers.save('clayLayer', this.result);
        },

        generatePrompt() {
            if (!this.result) return 'Analyze layers first.';
            const r = this.result;
            const layerText = this.layers.map((l, i) =>
                `Layer ${i + 1}: "${l.name}" | Influence: ${l.influence}/10 | Type: ${l.classification}\n  Objection: "${l.primaryObjection}"\n  Resists: ${l.resists.join(', ') || 'None'}\n  Breakthrough: ${r.breakthroughByLayer[i]?.probability}%\n  Strategy: ${l.strategy}`
            ).join('\n\n');

            const history = window.StorageHelpers ? window.StorageHelpers.historyForPrompt('clayLayer') : [];
            const trend = history.length > 1 ? `Previous resistance: ${history[history.length - 2].resistanceScore} -> Now: ${r.resistanceScore}` : 'First analysis';

            return `ACT AS: Organizational Change Management Expert and Political Strategist.

CLAY LAYER ANALYSIS
- Total Layers: ${r.totalLayers} | Resistance Score: ${r.resistanceScore}/100 (${r.verdict})
- Dominant Type: ${r.dominantType} | Total Influence: ${r.totalInfluence}
- Trend: ${trend}

DISTRIBUTION: Fear: ${r.counts.Fear} | Control: ${r.counts.Control} | Ignorance: ${r.counts.Ignorance} | Inertia: ${r.counts.Inertia}

LAYER DETAILS:
${layerText}

PRIMARY STRATEGY: ${r.primaryStrategy}

Generate a per-layer engagement plan:
1. Layer sequencing - which to tackle first for maximum cascading effect
2. Coalition building - potential allies in each layer
3. Trojan Horse initiative that dissolves the dominant resistance type
4. Escalation triggers for board-level mandate
5. Month-by-month timeline to soften all ${r.totalLayers} layers`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
        },

        reset() {
            window.ForgeRuns?.cancel(this);
            this.inputs = { layerName: '', influence: 5, resists: { change: false, technology: false, process: false, communication: false, leadership: false }, primaryObjection: '' };
            this.layers = [];
            this.result = null;
        }
    }));
});
