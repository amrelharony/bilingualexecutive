// Ch.2 — Cross-silo information routing
document.addEventListener('alpine:init', () => {
    Alpine.data('siloBreakerComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        metrics: { totalRouted: 0, totalRequired: 0, capitalSpent: 0, comboBonus: 0 },
        history: [],
        outcome: null,
        timer: 0,
        timerInterval: null,
        timePerRound: 60,
        politicalCapital: 10,
        departments: {},
        completedRoutes: [],
        routingSteps: [],
        requiredRoutes: [],
        blockedRoutes: [],
        selectedTile: null,
        selectedDept: null,
        roundActive: false,
        roundResults: [],

        // Route cost matrix: cost in PC to open blocked routes between dept pairs
        routeCostMatrix: {
            'IT-Risk': 1, 'Risk-IT': 1,
            'IT-Business': 2, 'Business-IT': 2,
            'IT-Ops': 1, 'Ops-IT': 1,
            'Risk-Business': 2, 'Business-Risk': 2,
            'Risk-Ops': 2, 'Ops-Risk': 2,
            'Business-Ops': 3, 'Ops-Business': 3
        },

        deptData: {
            IT: {
                name: 'IT / Technology', color: '#3b82f6',
                tiles: [
                    { id: 'it-1', label: 'System Uptime Report', description: '99.2% uptime last quarter but 3 critical incidents during peak trading hours.', dept: 'IT', routed: false },
                    { id: 'it-2', label: 'API Latency Dashboard', description: 'Average response time 340ms. Payment gateway timeout threshold is 500ms.', dept: 'IT', routed: false },
                    { id: 'it-3', label: 'Tech Debt Inventory', description: '47 known vulnerabilities in legacy systems. 12 rated critical by security team.', dept: 'IT', routed: false }
                ]
            },
            Risk: {
                name: 'Risk & Compliance', color: '#ef4444',
                tiles: [
                    { id: 'risk-1', label: 'Regulatory Finding', description: 'Auditor flagged insufficient controls on data access. 90-day remediation window.', dept: 'Risk', routed: false },
                    { id: 'risk-2', label: 'Fraud Pattern Alert', description: 'New account fraud up 23% in mobile channel. Pattern matches synthetic identity attacks.', dept: 'Risk', routed: false },
                    { id: 'risk-3', label: 'Vendor Risk Assessment', description: 'Cloud provider had 2 breaches this year. Contract renewal in 60 days.', dept: 'Risk', routed: false }
                ]
            },
            Business: {
                name: 'Business / Product', color: '#22c55e',
                tiles: [
                    { id: 'biz-1', label: 'Customer Churn Data', description: '18% churn rate in digital-only segment. Exit surveys cite "poor app experience."', dept: 'Business', routed: false },
                    { id: 'biz-2', label: 'Revenue Forecast', description: 'Q3 projection shows $2.1M gap if mobile onboarding conversion stays below 12%.', dept: 'Business', routed: false },
                    { id: 'biz-3', label: 'Competitive Intel', description: 'Rival launched instant account opening. Our process takes 3 days.', dept: 'Business', routed: false }
                ]
            },
            Ops: {
                name: 'Operations', color: '#f59e0b',
                tiles: [
                    { id: 'ops-1', label: 'Manual Process Map', description: '340 hours/month on manual reconciliation. Error rate 4.2% per batch.', dept: 'Ops', routed: false },
                    { id: 'ops-2', label: 'Staffing Capacity', description: 'Operations team at 92% utilization. Any new initiative requires overtime.', dept: 'Ops', routed: false },
                    { id: 'ops-3', label: 'Incident Log', description: '14 incidents last month traced to handoff failures between departments.', dept: 'Ops', routed: false }
                ]
            }
        },

        roundConfigs: [
            {
                title: 'Round 1: The Customer Crisis', difficulty: 'Standard',
                brief: 'Mobile app crashes are causing customer complaints. Route information to build a complete picture.',
                required: [
                    { from: 'it-1', to: 'Business', reason: 'Business needs uptime data to quantify customer impact' },
                    { from: 'biz-1', to: 'IT', reason: 'IT needs churn data to prioritize fixes' },
                    { from: 'ops-3', to: 'Risk', reason: 'Risk needs incident patterns for regulatory reporting' },
                    { from: 'risk-2', to: 'IT', reason: 'IT needs fraud alerts to patch mobile vulnerabilities' }
                ],
                blocked: [
                    { from: 'IT', to: 'Business', reason: 'IT and Business use different reporting tools.' },
                    { from: 'Ops', to: 'Risk', reason: 'Operations reports go to management, not Risk.' }
                ]
            },
            {
                title: 'Round 2: The Vendor Decision', difficulty: 'Hard',
                brief: 'Cloud vendor contract renewal approaches. Each department has critical information the others need.',
                required: [
                    { from: 'risk-3', to: 'IT', reason: 'IT needs vendor risk data before recommending renewal' },
                    { from: 'it-2', to: 'Ops', reason: 'Ops needs latency data to assess operational impact' },
                    { from: 'ops-1', to: 'Business', reason: 'Business needs process cost data for vendor ROI' },
                    { from: 'biz-2', to: 'Risk', reason: 'Risk needs revenue forecasts for business continuity' },
                    { from: 'it-3', to: 'Risk', reason: 'Risk needs tech debt data for vendor risk assessment' }
                ],
                blocked: [
                    { from: 'Risk', to: 'IT', reason: 'Risk findings are classified. Sharing requires governance approval.' },
                    { from: 'IT', to: 'Ops', reason: 'IT uses Jira. Ops uses ServiceNow. No integration.' },
                    { from: 'Ops', to: 'Business', reason: 'Ops data is raw. Business wants executive summaries.' }
                ]
            },
            {
                title: 'Round 3: The Regulatory Sprint', difficulty: 'Expert',
                brief: 'Regulator demands evidence of cross-departmental coordination within 30 days. Everything must flow.',
                required: [
                    { from: 'it-1', to: 'Risk', reason: 'Regulator wants IT controls evidence in Risk framework' },
                    { from: 'risk-1', to: 'Ops', reason: 'Ops must implement remediation for audit findings' },
                    { from: 'ops-2', to: 'Business', reason: 'Business must approve staffing for compliance work' },
                    { from: 'biz-3', to: 'IT', reason: 'IT must assess competitive gap for tech response' },
                    { from: 'risk-2', to: 'Business', reason: 'Business needs fraud data to adjust acquisition strategy' },
                    { from: 'it-3', to: 'Ops', reason: 'Ops must plan remediation for critical vulnerabilities' }
                ],
                blocked: [
                    { from: 'IT', to: 'Risk', reason: 'IT reports in technical language. Risk needs business context.' },
                    { from: 'Risk', to: 'Ops', reason: 'Risk sends PDFs. Ops needs actionable tickets.' },
                    { from: 'Business', to: 'IT', reason: 'Business requests go through a 4-week intake process.' },
                    { from: 'Risk', to: 'Business', reason: 'Risk data requires legal review before business sharing.' }
                ]
            }
        ],

        getRouteCost(fromDept, toDept) {
            const key = `${fromDept}-${toDept}`;
            return this.routeCostMatrix[key] || 2;
        },

        start() {
            Alpine.store('gamification').trackToolUse('silobreaker', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.politicalCapital = 10;
            this.metrics = { totalRouted: 0, totalRequired: 0, capitalSpent: 0, comboBonus: 0 };
            this.history = [];
            this.outcome = null;
            this.roundResults = [];
            this.loadRound();
        },

        loadRound() {
            if (this.round >= this.roundConfigs.length) { this.endGame(); return; }
            const config = this.roundConfigs[this.round];
            this.requiredRoutes = config.required.map(r => ({ ...r, completed: false }));
            this.blockedRoutes = config.blocked.map(b => ({ ...b, cost: this.getRouteCost(b.from, b.to), opened: false }));
            this.completedRoutes = [];
            this.routingSteps = [];
            this.selectedTile = null;
            this.selectedDept = null;
            this.timer = this.timePerRound;
            this.roundActive = true;

            Object.values(this.deptData).forEach(dept => {
                dept.tiles.forEach(t => { t.routed = false; });
            });
            this.startTimer();
        },

        startTimer() {
            if (this.timerInterval) clearInterval(this.timerInterval);
            this.timerInterval = setInterval(() => {
                this.timer--;
                if (this.timer <= 0) this.endRound();
            }, 1000);
        },

        stopTimer() {
            if (this.timerInterval) { clearInterval(this.timerInterval); this.timerInterval = null; }
        },

        selectTile(tileId, dept) {
            if (!this.roundActive) return;
            this.selectedTile = tileId;
            this.selectedDept = dept;
        },

        routeTo(targetDept) {
            if (!this.roundActive || !this.selectedTile) return;
            const sourceDept = this.selectedDept;
            if (sourceDept === targetDept) return;

            // Check blocked
            const block = this.blockedRoutes.find(b => b.from === sourceDept && b.to === targetDept && !b.opened);
            if (block) return;

            const required = this.requiredRoutes.find(r => r.from === this.selectedTile && r.to === targetDept && !r.completed);
            if (required) {
                required.completed = true;
                this.routingSteps.push(this.requiredRoutes.indexOf(required));
                const tile = this.findTile(this.selectedTile);
                if (tile) tile.routed = true;
                this.completedRoutes.push({ from: this.selectedTile, to: targetDept, fromDept: sourceDept });
                this.metrics.totalRouted++;

                // Each round contains at least three distinct required routes.
                if (this.completedRoutes.length === 3) {
                    this.politicalCapital += 3;
                    this.metrics.comboBonus += 3;
                }

                if (this.requiredRoutes.every(r => r.completed)) this.endRound();
            }
            this.selectedTile = null;
            this.selectedDept = null;
        },

        openBlockedRoute(index) {
            if (!this.roundActive) return;
            const block = this.blockedRoutes[index];
            if (block.opened) return;
            if (this.politicalCapital < block.cost) return;
            this.politicalCapital -= block.cost;
            this.metrics.capitalSpent += block.cost;
            block.opened = true;
            this.routingSteps.push(-1 - index);
        },

        findTile(tileId) {
            for (const dept of Object.values(this.deptData)) {
                const tile = dept.tiles.find(t => t.id === tileId);
                if (tile) return tile;
            }
            return null;
        },

        isRouteBlocked(fromDept, toDept) {
            return this.blockedRoutes.some(b => b.from === fromDept && b.to === toDept && !b.opened);
        },

        get outOfMoves() {
            return this.roundActive && !this.requiredRoutes.some(route => {
                if (route.completed) return false;
                const source = this.findTile(route.from)?.dept;
                const lock = this.blockedRoutes.find(b => b.from === source && b.to === route.to && !b.opened);
                return !lock || lock.cost <= this.politicalCapital;
            });
        },

        endRound() {
            if (!this.roundActive) return;
            this.stopTimer();
            this.roundActive = false;
            const routed = this.requiredRoutes.filter(r => r.completed).length;
            const total = this.requiredRoutes.length;
            this.metrics.totalRequired += total;

            this.roundResults.push({
                round: this.round + 1, title: this.roundConfigs[this.round].title,
                difficulty: this.roundConfigs[this.round].difficulty,
                routed, total, timeLeft: this.timer, capitalRemaining: this.politicalCapital,
                steps: this.routingSteps.slice()
            });

            this.history.push({ round: this.round + 1, routed, total, percentage: Math.round((routed / total) * 100) });

            // Fail state: PC < 0 and tiles still unrouted
            if (this.politicalCapital < 0 && routed < total) {
                this.endGame();
                return;
            }
            this.round++;
            if (this.round >= this.roundConfigs.length) this.endGame();
        },

        nextRound() { this.loadRound(); },

        endGame() {
            this.stopTimer();
            const efficiency = this.metrics.totalRequired > 0
                ? Math.round((this.metrics.totalRouted / this.metrics.totalRequired) * 100) : 0;

            let won = false;
            if (efficiency >= 80) {
                this.outcome = {
                    archetype: 'Silo Smashed', summary: 'You broke through the organizational walls. Information flows freely.',
                    detail: `Efficiency: ${efficiency}%. Routed ${this.metrics.totalRouted}/${this.metrics.totalRequired}. Capital spent: ${this.metrics.capitalSpent}, Combo bonuses: ${this.metrics.comboBonus}. In real organizations, this information flow separates high performers from siloed bureaucracies.`,
                    score: efficiency, color: 'green'
                };
                won = true;
            } else if (efficiency >= 50) {
                this.outcome = {
                    archetype: 'Partial Flow', summary: 'Some walls cracked, but information still gets stuck.',
                    detail: `Efficiency: ${efficiency}%. Critical gaps remain. Departments make decisions with incomplete pictures. This is how organizations make expensive mistakes.`,
                    score: efficiency, color: 'yellow'
                };
            } else {
                this.outcome = {
                    archetype: 'Still Stuck', summary: 'The silos won. Departments remain isolated islands.',
                    detail: `Efficiency: ${efficiency}%. Each department is making decisions in isolation. IT does not know business priorities. Risk cannot see operational reality. This is the default state.`,
                    score: efficiency, color: 'red'
                };
            }

            this.gameOver = true;
            if (window.StorageHelpers) {
                const previous = window.StorageHelpers.loadLatest('silo_breaker_stats');
                const stats = { gamesPlayed: 0, wins: 0, bestEfficiency: 0, totalCapitalSpent: 0 };
                if (previous && typeof previous === 'object' && !Array.isArray(previous)) Object.assign(stats, previous);
                stats.gamesPlayed++;
                if (won) stats.wins++;
                stats.bestEfficiency = Math.max(stats.bestEfficiency, efficiency);
                stats.totalCapitalSpent += this.metrics.capitalSpent;
                window.StorageHelpers.save('silo_breaker_stats', stats);
            }
            Alpine.store('gamification').trackGameComplete(won);
        },

        restart() { this.stopTimer(); this.active = false; this.gameOver = false; },

        generatePrompt() {
            const historyText = this.roundResults.map(h =>
                `Round ${h.round} (${h.title} [${h.difficulty}]): Routed ${h.routed}/${h.total} | Time left: ${h.timeLeft}s | PC remaining: ${h.capitalRemaining}`
            ).join('\n');
            return `ACT AS: An Organizational Design and Information Flow Consultant.

## SILO BREAKER SIMULATION RESULTS
- **Verdict:** ${this.outcome?.archetype} (${this.outcome?.score}% efficiency)
- **Route Cost Matrix:** IT-Risk=1 PC, IT-Business=2, Business-Ops=3 (varies by dept pair)
- **Political Capital:** Started 10, Spent ${this.metrics.capitalSpent}, Combo Bonuses: +${this.metrics.comboBonus}, Remaining: ${this.politicalCapital}

## ROUND-BY-ROUND (Escalating Difficulty)
${historyText}

## YOUR MISSION
1. **Route Cost Analysis:** Which blocked routes were worth the political capital? Which should I have skipped?
2. **Combo Strategy:** I earned ${this.metrics.comboBonus} PC from combos. How do I maximize combo bonuses in real orgs?
3. **Escalating Difficulty:** Round 3 had 6 required routes and 4 blocks. How do you build sustainable information flow before crises?
4. **Real-World Translation:** What organizational structures create natural information flow without requiring political capital?
5. **Sustainability:** How do I make information sharing the default, not the exception?

TONE: Strategic, organizational design focused.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text);
            }
        }
    }));
});
