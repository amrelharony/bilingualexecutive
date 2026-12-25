document.addEventListener('alpine:init', () => {
    Alpine.data('ariaBuilderComponent', () => ({
        // Tier D #16 — Aria Day-in-Life Builder
        // Anchored to: Ch.10 Layla / Aria scenario; user defines rules; runs 30-day simulation
        active: false, gameOver: false, simulating: false, outcome: null,

        rules: [
            { id: 1, when: 'salary_lands', action: 'sweep', amount: 20, target: 'tax_vault', note: 'Auto-set 20% aside for taxes' },
            { id: 2, when: 'surplus_above', threshold: 500, action: 'invest_dca', amount: 100, target: 'high_yield_etf', note: 'DCA $100 into ETF when surplus > $500' }
        ],
        availableTriggers: ['salary_lands', 'invoice_paid', 'surplus_above', 'bill_due', 'savings_below'],
        availableActions: ['sweep', 'invest_dca', 'pay_bill', 'pay_off_credit', 'alert_only'],
        availableTargets: ['tax_vault', 'emergency_fund', 'high_yield_etf', 'savings', 'mortgage_extra'],

        startingBalance: 5000,

        init() {},

        addRule() {
            if (this.rules.length >= 8) return;
            const id = Math.max(0, ...this.rules.map(r => r.id)) + 1;
            this.rules.push({ id, when: 'salary_lands', action: 'sweep', amount: 10, threshold: 0, target: 'tax_vault', note: 'New rule' });
        },
        removeRule(id) { if (this.rules.length <= 1) return; this.rules = this.rules.filter(r => r.id !== id); },

        simulate() {
            if (!this.rules.length) { _toast('Add at least one rule.', 'warning'); return; }
            Alpine.store('gamification').trackToolUse('aria', 'sims');
            this.simulating = true;
            setTimeout(() => {
                this.runSim();
                this.simulating = false;
                this.gameOver = true;
                Alpine.store('gamification')?.trackGameComplete?.(this.outcome.verdictColor === 'text-green-400');
            }, 800);
        },

        runSim() {
            // Stochastic 30-day simulation
            let balance = this.startingBalance;
            const vaults = { tax_vault: 0, emergency_fund: 0, high_yield_etf: 0, savings: 0, mortgage_extra: 0 };
            const events = [];
            let rulesFired = 0;
            let userAlerts = 0;

            // Daily events generator
            for (let day = 1; day <= 30; day++) {
                const today = [];
                if (day === 1 || day === 15) {
                    const salary = 4500 + Math.round(Math.random() * 200);
                    balance += salary;
                    today.push({ day, type: 'income', desc: 'Salary +$' + salary, balance });
                    balance = this.fireRules('salary_lands', salary, balance, vaults, today, day);
                }
                if (Math.random() < 0.15) {
                    const invoice = 800 + Math.round(Math.random() * 1500);
                    balance += invoice;
                    today.push({ day, type: 'income', desc: 'Invoice +$' + invoice, balance });
                    balance = this.fireRules('invoice_paid', invoice, balance, vaults, today, day);
                }
                if (Math.random() < 0.08) {
                    const bill = 100 + Math.round(Math.random() * 600);
                    balance -= bill;
                    today.push({ day, type: 'expense', desc: 'Bill -$' + bill, balance });
                    balance = this.fireRules('bill_due', bill, balance, vaults, today, day);
                }
                // Each rule supplies its own threshold against the available balance.
                balance = this.fireRules('surplus_above', balance, balance, vaults, today, day);
                balance = this.fireRules('savings_below', balance, balance, vaults, today, day);

                events.push(...today);
                rulesFired += today.filter(e => e.firedRule).length;
                userAlerts += today.filter(e => e.alertedUser).length;
            }

            const totalVaulted = Object.values(vaults).reduce((s, v) => s + v, 0);
            const finalNetWorth = balance + totalVaulted;
            const startingNetWorth = this.startingBalance;
            const growth = finalNetWorth - startingNetWorth;
            const growthPct = startingNetWorth > 0 ? Math.round((growth / startingNetWorth) * 100) : 0;

            // RBC NOMI baseline: ~$2B saved across customers in similar period; we simulate $300-800 saved per user
            const nomiBaseline = Math.round(this.startingBalance * 0.08);

            // Agency Score: how much of money movement was automated vs requiring intervention
            const agencyScore = rulesFired > 0 ? Math.min(100, Math.round((rulesFired / (rulesFired + userAlerts + 1)) * 100)) : 0;

            let verdict, verdictColor;
            if (agencyScore >= 70 && totalVaulted > 1500) {
                verdict = 'TRUE AUTOPILOT — Aria-class';
                verdictColor = 'text-green-400';
            } else if (agencyScore >= 50 && totalVaulted > 700) {
                verdict = 'COPILOT — Like RBC NOMI';
                verdictColor = 'text-blue-400';
            } else if (agencyScore >= 30) {
                verdict = 'ASSISTED — Suggestions only';
                verdictColor = 'text-yellow-400';
            } else {
                verdict = 'PASSIVE — Just a budgeting app';
                verdictColor = 'text-orange-400';
            }

            this.outcome = {
                events: events.slice(-12), // last 12 events
                vaults,
                finalBalance: balance,
                totalVaulted,
                finalNetWorth,
                growth, growthPct,
                rulesFired, userAlerts,
                agencyScore,
                nomiBaseline,
                verdict, verdictColor,
                ruleConfig: [...this.rules]
            };

            if (window.StorageHelpers) window.StorageHelpers.save('aria', { agencyScore, verdict }, 10);
        },

        fireRules(triggerType, amount, balance, vaults, todayEvents, day) {
            this.rules.forEach(rule => {
                let fires = false;
                if (rule.when === triggerType) {
                    if (rule.when === 'surplus_above' && balance <= (rule.threshold ?? 0)) return;
                    if (rule.when === 'savings_below' && balance >= (rule.threshold ?? 0)) return;
                    fires = true;
                }
                if (!fires) return;

                if (rule.action === 'alert_only') {
                    todayEvents.push({ day, type: 'alert', desc: 'Alert fired: ' + rule.note, alertedUser: true });
                    return;
                }

                let moveAmount = 0;
                if (rule.action === 'sweep') {
                    moveAmount = Math.round((amount * rule.amount) / 100);
                } else {
                    moveAmount = rule.amount;
                }
                if (moveAmount <= 0 || moveAmount > balance || !Object.hasOwn(vaults, rule.target)) return;
                balance -= moveAmount;
                vaults[rule.target] += moveAmount;
                todayEvents.push({ day, type: 'auto', desc: `Auto-moved $${moveAmount} to ${rule.target}`, firedRule: true });
            });
            return balance;
        },

        reset() { this.gameOver = false; this.outcome = null; this.simulating = false; },

        generatePrompt() {
            if (!this.outcome) return 'Run simulation first.';
            const o = this.outcome;
            const vaultLines = Object.entries(o.vaults).filter(([k, v]) => v > 0).map(([k, v]) => `- ${k}: $${v}`).join('\n');
            const ruleLines = o.ruleConfig.map(r => {
                const operator = { savings_below: '<', surplus_above: '>' }[r.when];
                const trigger = r.when + (operator ? ' (' + operator + '$' + (r.threshold ?? 0) + ')' : '');
                const action = r.action === 'alert_only' ? 'alert_only' :
                    r.action + ' ' + (r.action === 'sweep' ? r.amount + '%' : '$' + r.amount) + ' → ' + r.target;
                return '- When ' + trigger + ': ' + action;
            }).join('\n');
            return `ACT AS: A Bilingual Executive AI product strategist analyzing my custom Aria-style autonomous money agent (Ch.10 Layla scenario).

## SIMULATION RESULT
- **Verdict:** ${o.verdict}
- **Agency Score:** ${o.agencyScore}/100
- **30-day net worth growth:** $${o.growth} (${o.growthPct}%)
- **Total vaulted:** $${o.totalVaulted}
- **Rules fired:** ${o.rulesFired} • **User alerts:** ${o.userAlerts}
- **RBC NOMI baseline savings:** ~$${o.nomiBaseline}

## VAULTS FILLED
${vaultLines || '(none)'}

## MY RULE CONFIG
${ruleLines}

## YOUR MISSION
1. Reference **RBC NOMI** (Ch.10): they proved customers trust the bank to move money autonomously. Did my agent reach NOMI-class autopilot, or did I keep too much human-in-the-loop?
2. Identify the **one missing rule** that would have prevented major drawdowns. Suggest specific trigger + threshold.
3. Apply the **FACTS Trust Shield** (Ch.10) to this agent: which letter (Fairness / Accountability / Confidentiality / Transparency / Safety) is weakest in my rule set?
4. Translate my rules into **bank-side product requirements**: real-time event streaming, identity verification on each move, kill-switch, audit trail.
5. If this were a customer-facing product, what **Ch.10 Bilingual Move** would I lean on: "Build safer transaction rails, not smarter chatbots." Apply specifically.
6. Recommend my next 3 rules, prioritized by Agency Score lift.

TONE: Product-focused, customer-experience grounded, calibrated for a Head of Digital Banking review.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Aria sim copied.', 'success'));
            Alpine.store('gamification').trackPromptGenerated('sims');
        }
    }));
});
