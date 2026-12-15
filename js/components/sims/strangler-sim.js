// Ch.2 — Strangler Fig legacy migration
document.addEventListener('alpine:init', () => {
    Alpine.data('stranglerSimComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        maxRounds: 8,
        startingBudget: 280,
        metrics: { budget: 280, migratedCount: 0, riskEventsHit: 0, totalRiskCost: 0, totalSpent: 0, vendorCostPaid: 0 },
        history: [],
        outcome: null,
        migrated: [],
        inProgress: [],
        parallelThisTurn: 0,
        vendorCostBase: 60,

        capabilities: [
            { id: 'payments', name: 'Payments', cost: 25, risk: 4, quarters: 2, deps: [], description: 'Core payment processing -- real-time transactions, settlements, reconciliation. High complexity, high value.' },
            { id: 'lending', name: 'Lending', cost: 30, risk: 5, quarters: 3, deps: [], description: 'Loan origination, decisioning, servicing. Complex regulatory requirements and deep legacy integration.' },
            { id: 'kyc', name: 'KYC/AML', cost: 20, risk: 3, quarters: 2, deps: [], description: 'Identity verification and ongoing monitoring. Must migrate before Risk Engine.' },
            { id: 'reporting', name: 'Reporting', cost: 15, risk: 2, quarters: 1, deps: ['crm'], description: 'Regulatory and management reporting. Depends on CRM data feeds for customer-level reports.' },
            { id: 'crm', name: 'CRM', cost: 10, risk: 1, quarters: 1, deps: [], description: 'Customer relationship management. Low risk, fast migration. Unblocks Reporting.' },
            { id: 'riskengine', name: 'Risk Engine', cost: 28, risk: 5, quarters: 3, deps: ['kyc'], description: 'Real-time risk scoring and credit decisioning. Depends on KYC data feeds. Highest complexity.' }
        ],

        riskEvents: [
            { id: 'delay', name: 'Integration Delay', effect: 'quarters', value: 1, description: 'Unexpected legacy API incompatibility adds +1 quarter to migration.' },
            { id: 'cost-overrun', name: 'Cost Overrun', effect: 'cost', value: 10, description: 'Hidden data migration complexity adds $10M to the budget.' },
            { id: 'vendor-lock', name: 'Vendor Pushback', effect: 'vendorCost', value: 5, description: 'Vendor raises maintenance fees by $5M/quarter as you migrate away.' },
            { id: 'team-loss', name: 'Key Engineer Leaves', effect: 'quarters', value: 1, description: 'Lead migration engineer joins a competitor. Knowledge loss adds +1 quarter.' }
        ],

        start() {
            Alpine.store('gamification').trackToolUse('strangler', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 1;
            this.vendorCostBase = 60;
            this.migrated = [];
            this.inProgress = [];
            this.history = [];
            this.outcome = null;
            this.parallelThisTurn = 0;
            this.metrics = {
                budget: this.startingBudget,
                totalSpent: 0,
                vendorCostPaid: 0,
                migratedCount: 0,
                riskEventsHit: 0,
                totalRiskCost: 0
            };
        },

        getAvailable() {
            return this.capabilities.filter(cap => {
                if (this.migrated.includes(cap.id)) return false;
                if (this.inProgress.some(ip => ip.id === cap.id)) return false;
                return cap.deps.every(dep => this.migrated.includes(dep));
            });
        },

        getBlocked() {
            return this.capabilities.filter(cap => {
                if (this.migrated.includes(cap.id)) return false;
                if (this.inProgress.some(ip => ip.id === cap.id)) return false;
                return !cap.deps.every(dep => this.migrated.includes(dep));
            });
        },

        getStatus(capId) {
            if (this.migrated.includes(capId)) return 'migrated';
            const ip = this.inProgress.find(i => i.id === capId);
            if (ip) return `in-progress (${ip.turnsLeft}Q left)`;
            const cap = this.capabilities.find(c => c.id === capId);
            if (!cap.deps.every(dep => this.migrated.includes(dep))) {
                const missing = cap.deps.filter(d => !this.migrated.includes(d)).map(d => this.capabilities.find(c => c.id === d)?.name).join(', ');
                return `blocked (needs: ${missing})`;
            }
            return 'available';
        },

        startMigration(capId, draw = Math.random) {
            if (!this.active || this.gameOver) return;
            const cap = this.capabilities.find(c => c.id === capId);
            if (!cap) return;
            if (this.migrated.includes(capId)) return;
            if (this.inProgress.some(ip => ip.id === capId)) return;
            if (!cap.deps.every(dep => this.migrated.includes(dep))) return;

            if (this.metrics.budget < cap.cost) {
                this.history.push({ round: this.round, type: 'error', capId, eventIndex: -1, message: `Insufficient budget for ${cap.name}. Need $${cap.cost}M, have $${this.metrics.budget}M.` });
                return;
            }

            // Parallel migration risk multiplier
            const activeParallel = this.inProgress.length;
            const parallelRiskMultiplier = activeParallel >= 1 ? 1.5 : 1.0;

            // Risk event check: 15% base chance per migration, increased by parallel multiplier
            let riskEventMsg = '';
            const riskChance = 0.15 * parallelRiskMultiplier;
            let extraCost = 0;
            let extraQuarters = 0;

            let eventIndex = -1;
            if (draw() < riskChance) {
                eventIndex = Math.floor(draw() * this.riskEvents.length);
                const event = this.riskEvents[eventIndex];
                this.metrics.riskEventsHit++;

                if (event.effect === 'quarters') {
                    extraQuarters = event.value;
                    riskEventMsg = ` RISK EVENT: ${event.name} -- ${event.description}`;
                } else if (event.effect === 'cost') {
                    extraCost = event.value;
                    this.metrics.totalRiskCost += event.value;
                    riskEventMsg = ` RISK EVENT: ${event.name} -- ${event.description}`;
                } else if (event.effect === 'vendorCost') {
                    this.vendorCostBase += event.value;
                    riskEventMsg = ` RISK EVENT: ${event.name} -- ${event.description}`;
                }
            }

            const totalCost = cap.cost + extraCost;
            this.metrics.budget -= totalCost;
            this.metrics.totalSpent += totalCost;

            this.inProgress.push({
                id: cap.id,
                name: cap.name,
                turnsLeft: cap.quarters + extraQuarters,
                originalQuarters: cap.quarters
            });

            this.history.push({
                round: this.round,
                type: riskEventMsg ? 'warning' : 'action', capId, eventIndex,
                message: `Started ${cap.name} ($${totalCost}M, ${cap.quarters + extraQuarters}Q).${riskEventMsg}${activeParallel > 0 ? ` [Parallel: ${activeParallel + 1} active, risk x${parallelRiskMultiplier}]` : ''}`
            });
        },

        endTurn() {
            if (!this.active || this.gameOver) return;
            this.round++;
            this.parallelThisTurn = 0;

            // Advance in-progress items
            const newlyComplete = [];
            this.inProgress = this.inProgress.filter(item => {
                item.turnsLeft--;
                if (item.turnsLeft <= 0) {
                    this.migrated.push(item.id);
                    this.metrics.migratedCount++;
                    newlyComplete.push(item.name);
                    return false;
                }
                return true;
            });

            // Vendor cost decreases as capabilities migrate
            const vendorReduction = this.migrated.length * 10;
            const vendorCost = this.migrated.length === this.capabilities.length ? 0 : Math.max(0, this.vendorCostBase - vendorReduction);
            this.metrics.budget -= vendorCost;
            this.metrics.vendorCostPaid += vendorCost;

            if (newlyComplete.length > 0) {
                this.history.push({ round: this.round, type: 'completion', message: `Migration complete: ${newlyComplete.join(', ')}. Vendor cost: $${vendorCost}M. Budget: $${this.metrics.budget}M.` });
            } else {
                this.history.push({ round: this.round, type: 'vendor', message: `Q${this.round}: Vendor cost $${vendorCost}M. Budget: $${this.metrics.budget}M. In-progress: ${this.inProgress.map(i => `${i.name}(${i.turnsLeft}Q)`).join(', ') || 'none'}.` });
            }

            // Check end conditions
            if (this.migrated.length === this.capabilities.length && this.metrics.budget >= 0) {
                this.endGame(true, 'all-migrated');
            } else if (this.metrics.budget <= 0) {
                this.endGame(false, 'budget-exhausted');
            } else if (this.round > this.maxRounds) {
                this.endGame(false, 'contract-expired');
            }
        },

        endGame(won, reason) {
            Alpine.store('gamification').trackGameComplete(won);
            this.gameOver = true;
            const speed = Math.max(0, this.maxRounds - this.round + 1);
            const score = Math.max(0, this.metrics.budget) + (speed * 10) + (this.migrated.length * 15) + (won ? 50 : 0) - (this.metrics.riskEventsHit * 5);

            let archetype;
            if (won && this.metrics.riskEventsHit === 0 && this.metrics.budget > 20) archetype = 'Master Strangler';
            else if (won && speed >= 2) archetype = 'Speed Migrator';
            else if (won) archetype = 'Steady Hand';
            else if (reason === 'budget-exhausted') archetype = 'Over-Ambitious';
            else archetype = 'Slow Mover';

            const summaries = {
                'all-migrated': `All 6 capabilities migrated with $${this.metrics.budget}M remaining. Vendor fully decommissioned.`,
                'budget-exhausted': `Budget exhausted with ${this.migrated.length}/6 migrated. Vendor lock-in continues. Remaining capabilities stuck on legacy.`,
                'contract-expired': `Vendor contract expired (turn ${this.maxRounds}) with ${this.migrated.length}/6 migrated. Board lost patience.`
            };

            this.outcome = {
                won, score, archetype, reason,
                migratedCount: this.migrated.length,
                migratedList: this.migrated.map(id => this.capabilities.find(c => c.id === id)?.name),
                budgetRemaining: this.metrics.budget,
                totalSpent: this.metrics.totalSpent,
                vendorCostPaid: this.metrics.vendorCostPaid,
                riskEventsHit: this.metrics.riskEventsHit,
                totalRiskCost: this.metrics.totalRiskCost,
                summary: `${summaries[reason]} Archetype: ${archetype}. Score: ${score}.`
            };

            window.StorageHelpers?.save('strangler', {
                won, archetype, score,
                migrationOrder: this.migrated,
                riskEventsHit: this.metrics.riskEventsHit,
                budgetRemaining: this.metrics.budget,
                vendorCostPaid: this.metrics.vendorCostPaid,
                roundsUsed: this.round
            });
        },

        restart() {
            this.active = false;
            this.gameOver = false;
            this.outcome = null;
        },

        generatePrompt() {
            const timeline = this.history.map(h => `[Q${h.round}] ${h.message}`).join('\n');
            const depGraph = 'Dependency Graph: Risk Engine needs KYC first. Reporting needs CRM first. Others independent.';

            return `ACT AS: A Legacy Modernization Strategist advising a bank CTO.

## SIMULATION REPORT: Strangler Fig Migration
${depGraph}

## RESULT:
- Outcome: ${this.outcome?.won ? 'SUCCESS' : 'FAILURE'} (${this.outcome?.reason})
- Archetype: ${this.outcome?.archetype}
- Migrated: ${this.outcome?.migratedCount}/6 (${this.outcome?.migratedList?.join(', ') || 'none'})
- Budget: Started $${this.startingBudget}M | Spent $${this.metrics.totalSpent}M migration | $${this.metrics.vendorCostPaid}M vendor fees | $${this.metrics.budget}M remaining
- Risk Events: ${this.metrics.riskEventsHit} hit, $${this.metrics.totalRiskCost}M additional cost
- Rounds Used: ${this.round}/${this.maxRounds}

## MIGRATION TIMELINE:
${timeline}

## YOUR COACHING:
1. Analyze my migration sequencing -- did I respect dependencies optimally? Should I have started CRM earlier to unblock Reporting?
2. How should I have balanced parallel migrations (faster but riskier) vs sequential (safer but slower)?
3. The vendor cost bleed of $${this.metrics.vendorCostPaid}M -- how does this create urgency in real strangler fig migrations?
4. Give me a decision framework for prioritizing capability migration order in a real legacy decommission.`;
        }
    }));
});
