// Ch.1 — Fintech disruption tactics (attacker's playbook)
document.addEventListener('alpine:init', () => {
    Alpine.data('fintechAttackComponent', () => ({
        active: false,
        gameOver: false,
        phase: 0,
        round: 0,
        maxRounds: 3,

        attackVector: null,
        metrics: { customers: 0, revenue: 0, brandTrust: 50, regulatoryRisk: 10, marketShare: 0 },
        history: [],
        outcome: null,
        cardsPlayed: [],
        finesReceived: 0,
        bankDefenseLog: [],

        vectors: [
            { id: 'payments', label: 'Payments', desc: 'Attack the payments space: faster transfers, lower fees.', startBonus: { customers: 5000, revenue: 50000, brandTrust: 40, regulatoryRisk: 20 } },
            { id: 'lending', label: 'Lending', desc: 'Disrupt lending: instant approvals, AI underwriting.', startBonus: { customers: 2000, revenue: 100000, brandTrust: 30, regulatoryRisk: 40 } },
            { id: 'savings', label: 'Savings', desc: 'Reimagine savings: high yield, gamified experience.', startBonus: { customers: 3000, revenue: 30000, brandTrust: 60, regulatoryRisk: 15 } }
        ],

        cards: [
            { id: 'lowfees', label: 'Low Fees', desc: 'Undercut incumbents on price.', icon: 'fa-tag', math: { customers: 8000, revenue: -20000, brandTrust: 10, regulatoryRisk: 5 } },
            { id: 'betterux', label: 'Better UX', desc: 'Slick app, 3-tap onboarding.', icon: 'fa-mobile-screen', math: { customers: 6000, revenue: 15000, brandTrust: 15, regulatoryRisk: 0 } },
            { id: 'instant', label: 'Instant Approval', desc: 'AI-powered instant decisions.', icon: 'fa-bolt', math: { customers: 10000, revenue: 40000, brandTrust: -5, regulatoryRisk: 25 } },
            { id: 'apifirst', label: 'API First', desc: 'Open platform, embed everywhere.', icon: 'fa-plug', math: { customers: 12000, revenue: 60000, brandTrust: 5, regulatoryRisk: 10 } },
            { id: 'social', label: 'Social Marketing', desc: 'Viral referrals, influencer push.', icon: 'fa-hashtag', math: { customers: 15000, revenue: -10000, brandTrust: -10, regulatoryRisk: 5 } },
            { id: 'niche', label: 'Niche Focus', desc: 'Own one underserved segment.', icon: 'fa-crosshairs', math: { customers: 4000, revenue: 25000, brandTrust: 20, regulatoryRisk: -5 } }
        ],

        // Bank AI counter-responses escalate each round
        bankCounterResponses: {
            1: { label: 'Mild Response', customerDrain: 1000, revenueDrain: 5000, narrative: 'The incumbent bank notices you and launches a minor marketing campaign. Minimal impact on your growth.' },
            2: { label: 'Moderate Response', customerDrain: 3000, revenueDrain: 15000, narrative: 'The bank copies your best feature and offers it fee-free for 6 months. Your growth slows as customers hesitate.' },
            3: { label: 'Aggressive Response', customerDrain: 6000, revenueDrain: 30000, narrative: 'The bank launches a full fintech subsidiary, poaches two of your engineers, and lobbies the regulator to tighten licensing requirements.' }
        },

        // Card synergy combos: [card1, card2] on specific vector = bonus
        synergies: {
            'payments:lowfees+apifirst': { customers: 10000, revenue: 20000, label: 'Embedded Payments Combo: Low fees through API distribution creates unstoppable distribution.' },
            'payments:lowfees+betterux': { customers: 5000, revenue: 10000, label: 'Consumer Fintech Combo: Cheap AND easy beats banks every time.' },
            'lending:instant+apifirst': { customers: 8000, revenue: 30000, label: 'Embedded Lending Combo: Instant credit at point of sale. The holy grail.' },
            'lending:instant+niche': { customers: 4000, revenue: 20000, label: 'Underbanked Lending Combo: AI approvals for segments banks ignore.' },
            'savings:betterux+social': { customers: 12000, revenue: 5000, label: 'Viral Savings Combo: Gamified savings goes viral on social media.' },
            'savings:betterux+niche': { customers: 3000, revenue: 15000, label: 'Community Savings Combo: Beautiful UX for an underserved community.' }
        },

        totalMarketCustomers: 100000,

        get availableCards() {
            return this.cards.filter(c => !this.cardsPlayed.includes(c.id));
        },

        get marketSharePct() {
            return Math.round((this.metrics.customers / this.totalMarketCustomers) * 100);
        },

        start() {
            Alpine.store('gamification').trackToolUse('fintechattack', 'sims');
            this.active = true;
            this.gameOver = false;
            this.phase = 1;
            this.round = 0;
            this.attackVector = null;
            this.metrics = { customers: 0, revenue: 0, brandTrust: 50, regulatoryRisk: 10, marketShare: 0 };
            this.history = [];
            this.outcome = null;
            this.cardsPlayed = [];
            this.finesReceived = 0;
            this.bankDefenseLog = [];
        },

        pickVector(vectorId) {
            const vector = this.vectors.find(v => v.id === vectorId);
            this.attackVector = vector;
            this.metrics.customers += vector.startBonus.customers;
            this.metrics.revenue += vector.startBonus.revenue;
            this.metrics.brandTrust = vector.startBonus.brandTrust;
            this.metrics.regulatoryRisk = vector.startBonus.regulatoryRisk;
            this.phase = 2;
            this.round = 1;
        },

        playCard(cardId, draw = Math.random) {
            const card = this.cards.find(c => c.id === cardId);
            if (!card) return;

            // Apply card math
            this.metrics.customers += card.math.customers;
            this.metrics.revenue += card.math.revenue;
            this.metrics.brandTrust = Math.max(0, Math.min(100, this.metrics.brandTrust + card.math.brandTrust));
            this.metrics.regulatoryRisk = Math.max(0, Math.min(100, this.metrics.regulatoryRisk + card.math.regulatoryRisk));

            // Check for card synergies with previously played cards
            let synergyTriggered = null;
            for (const prevCard of this.cardsPlayed) {
                const key1 = `${this.attackVector.id}:${prevCard}+${cardId}`;
                const key2 = `${this.attackVector.id}:${cardId}+${prevCard}`;
                const syn = this.synergies[key1] || this.synergies[key2];
                if (syn) {
                    this.metrics.customers += syn.customers;
                    this.metrics.revenue += syn.revenue;
                    synergyTriggered = syn.label;
                    break;
                }
            }

            this.cardsPlayed.push(cardId);

            // Bank counter-response
            const bankResponse = this.bankCounterResponses[this.round];
            this.metrics.customers = Math.max(0, this.metrics.customers - bankResponse.customerDrain);
            this.metrics.revenue -= bankResponse.revenueDrain;
            this.bankDefenseLog.push(bankResponse.narrative);

            // Regulatory event: 20% chance per round
            let regulatoryEvent = null;
            if (draw() < 0.20) {
                this.metrics.revenue -= 50000;
                this.finesReceived++;
                regulatoryEvent = `REGULATORY EVENT: The regulator fines you $50K for ${this.metrics.regulatoryRisk > 50 ? 'insufficient KYC controls' : 'misleading marketing claims'}. Revenue hit hard.`;
            }

            // Update market share
            this.metrics.marketShare = this.marketSharePct;
            this.metrics.customers = Math.max(0, this.metrics.customers);

            this.history.push({
                round: this.round,
                card: card.label,
                bankResponse: bankResponse.label,
                synergy: synergyTriggered,
                regulatoryEvent: regulatoryEvent,
                snapshot: { ...this.metrics }
            });

            // Fail state: bankrupt
            if (this.metrics.revenue < 0) {
                this.phase = 3;
                this.endGame();
                return;
            }

            if (this.round >= this.maxRounds) {
                this.phase = 3;
                this.endGame();
            } else {
                this.round++;
            }
        },

        endGame() {
            const m = this.metrics;
            const share = this.marketSharePct;

            let archetype, archetypeDesc, won;

            if (m.revenue < 0) {
                archetype = 'Bankrupt';
                archetypeDesc = 'You burned through cash faster than you acquired customers. The fintech graveyard claims another victim. Investors are writing you off.';
                won = false;
            } else if (this.finesReceived >= 2) {
                archetype = 'Compliance Wrecker';
                archetypeDesc = `Fined ${this.finesReceived} times. Regulators have you on a watchlist. Your compliance costs now exceed your revenue growth. The bank lobby is using you as an example of why fintech needs regulation.`;
                won = false;
            } else if (share > 30) {
                archetype = 'Disruptor';
                archetypeDesc = `${share}% market share captured. You are the fintech unicorn the VCs dream about. The incumbent bank is writing emergency board memos about you. Series C incoming.`;
                won = true;
            } else if (share >= 10) {
                archetype = 'Nibbler';
                archetypeDesc = `${share}% market share. You chipped away at the edges without landing a decisive blow. The bank noticed you but is not worried yet. You need a second act.`;
                won = false;
            } else {
                archetype = 'Rounding Error';
                archetypeDesc = `${share}% market share. The incumbent bank CEO does not know your name. You are a feature request on their product roadmap, not a competitor.`;
                won = false;
            }

            this.gameOver = true;
            this.outcome = { archetype, archetypeDesc, customers: m.customers, revenue: m.revenue, brandTrust: m.brandTrust, regulatoryRisk: m.regulatoryRisk, marketShare: share, won };

            // StorageHelpers: save game stats
            if (window.StorageHelpers) {
                const previous = window.StorageHelpers.loadLatest('fintech_attack_stats');
                const stats = { gamesPlayed: 0, wins: 0, archetypes: {}, bestShare: 0 };
                if (previous && typeof previous === 'object' && !Array.isArray(previous)) Object.assign(stats, previous);
                stats.gamesPlayed++;
                if (won) stats.wins++;
                stats.archetypes[archetype] = (stats.archetypes[archetype] || 0) + 1;
                stats.bestShare = Math.max(stats.bestShare, share);
                window.StorageHelpers.save('fintech_attack_stats', stats);
            }
            Alpine.store('gamification').trackGameComplete(won);
        },

        restart() { this.active = false; this.gameOver = false; this.phase = 0; },

        generatePrompt() {
            if (!this.outcome) return 'Complete the simulation first.';
            const o = this.outcome;
            const playPath = this.history.map(h => {
                let line = `Round ${h.round}: Played "${h.card}" | Bank: ${h.bankResponse} | Customers: ${h.snapshot.customers.toLocaleString()}, Revenue: $${h.snapshot.revenue.toLocaleString()}, Share: ${h.snapshot.marketShare}%`;
                if (h.synergy) line += `\n  SYNERGY: ${h.synergy}`;
                if (h.regulatoryEvent) line += `\n  ${h.regulatoryEvent}`;
                return line;
            }).join('\n');

            return `ACT AS: A Fintech VC Partner and Regulatory Strategy Advisor.

## FINTECH ATTACK SIMULATION RESULTS
- **Attack Vector:** ${this.attackVector.label}
- **Archetype:** ${o.archetype} - "${o.archetypeDesc}"
- **Market Share:** ${o.marketShare}% of ${this.totalMarketCustomers.toLocaleString()} market
- **Fines Received:** ${this.finesReceived}
- **Final Metrics:** Customers: ${o.customers.toLocaleString()}, Revenue: $${o.revenue.toLocaleString()}, Trust: ${o.brandTrust}/100, Reg Risk: ${o.regulatoryRisk}/100

## PLAY-BY-PLAY (with Bank Counter-Responses)
${playPath}

## BANK DEFENSE ESCALATION
${this.bankDefenseLog.map((b, i) => `Round ${i + 1}: ${b}`).join('\n')}

## YOUR MISSION
1. **Strategy Critique:** Was my card sequence optimal for "${this.attackVector.label}"? What synergies did I miss?
2. **Bank Counter-Strategy:** How should I have adapted to the escalating bank response?
3. **Regulatory Shield:** With risk at ${o.regulatoryRisk}/100 and ${this.finesReceived} fines, what compliance investments should I make NOW?
4. **Moat Analysis:** Based on my plays, do I have a defensible moat or am I vulnerable?
5. **Series B Pitch:** Write a 3-sentence pitch to VCs based on these metrics.

TONE: Sharp, VC-style due diligence. Think a16z partner review.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
        }
    }));
});
