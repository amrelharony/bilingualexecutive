// Ch.10 — Super-App platform builder (network effects)
document.addEventListener('alpine:init', () => {
    Alpine.data('superAppSimComponent', () => ({
        active: false,
        gameOver: false,
        turn: 0,
        maxTurns: 6,

        platformPoints: 100,
        metrics: { users: 10000, retention: 50, lockIn: 20, revenuePerUser: 5 },
        services: [],
        history: [],
        outcome: null,
        lastEvent: null,
        costEscalation: 0,

        // Adjacency bonus matrix: [serviceA][serviceB] = retention bonus
        adjacencyMatrix: {
            banking:     { payments: 15, shopping: 5,  travel: 5,  insurance: 10, investments: 15, crypto: 5 },
            payments:    { banking: 15, shopping: 20, travel: 10, insurance: 5,  investments: 5,  crypto: 10 },
            shopping:    { banking: 5,  payments: 20, travel: 10, insurance: 5,  investments: 0,  crypto: 0 },
            travel:      { banking: 5,  payments: 10, shopping: 10, insurance: 15, investments: 0, crypto: 0 },
            insurance:   { banking: 10, payments: 5,  shopping: 5,  travel: 15,  investments: 10, crypto: 0 },
            investments: { banking: 15, payments: 5,  shopping: 0,  travel: 0,   insurance: 10,  crypto: 15 },
            crypto:      { banking: 5,  payments: 10, shopping: 0,  travel: 0,   insurance: 0,   investments: 15 }
        },

        availableServices: [
            { id: 'payments', label: 'Payments', baseCost: 15, base: { users: 5000, retention: 8, lockIn: 10, revenuePerUser: 2 } },
            { id: 'shopping', label: 'Shopping', baseCost: 20, base: { users: 8000, retention: 10, lockIn: 12, revenuePerUser: 4 } },
            { id: 'travel', label: 'Travel', baseCost: 18, base: { users: 3000, retention: 5, lockIn: 8, revenuePerUser: 6 } },
            { id: 'insurance', label: 'Insurance', baseCost: 15, base: { users: 2000, retention: 12, lockIn: 15, revenuePerUser: 3 } },
            { id: 'investments', label: 'Investments', baseCost: 22, base: { users: 4000, retention: 8, lockIn: 18, revenuePerUser: 7 } },
            { id: 'crypto', label: 'Crypto', baseCost: 12, base: { users: 6000, retention: -3, lockIn: 5, revenuePerUser: 3 } }
        ],

        randomEvents: [
            { id: 'reg_crackdown', label: 'Regulatory Crackdown', effect: { retention: -15, lockIn: 0 }, narrative: 'Regulators launch an investigation into super-app data sharing practices. Users question whether one company should hold so much data. Retention takes a hit.' },
            { id: 'competitor', label: 'Competitor Launch', effect: { retention: -10, lockIn: -5 }, narrative: 'A well-funded competitor launches a rival super-app with aggressive pricing. Some users defect to try the new platform.' },
            { id: 'viral_moment', label: 'Viral Moment', effect: { retention: 10, lockIn: 5 }, narrative: 'A celebrity endorsement sends your app viral. Millions of organic downloads. Retention and engagement spike.' },
            { id: 'data_breach', label: 'Data Breach Scare', effect: { retention: -12, lockIn: -8 }, narrative: 'A competitor suffers a massive data breach. Users become wary of all super-apps. Trust across the ecosystem drops.' },
            { id: 'economic_downturn', label: 'Economic Downturn', effect: { retention: 5, lockIn: 10 }, narrative: 'Economic slowdown makes users consolidate spending into fewer apps. Your all-in-one value proposition strengthens.' }
        ],

        totalServices: 7, // including banking

        get remainingServices() {
            const addedIds = this.services.map(s => s.id);
            return this.availableServices.filter(s => !addedIds.includes(s.id));
        },

        get networkEffect() {
            return this.services.length * this.services.length * 2;
        },

        get lockInScore() {
            return Math.round((this.services.length / this.totalServices) * 100);
        },

        getServiceCost(service) {
            return service.baseCost + (this.costEscalation * 5);
        },

        start() {
            Alpine.store('gamification').trackToolUse('superbuilder', 'sims');
            this.active = true;
            this.gameOver = false;
            this.turn = 1;
            this.platformPoints = 100;
            this.metrics = { users: 10000, retention: 50, lockIn: 20, revenuePerUser: 5 };
            this.services = [{ id: 'banking', label: 'Banking' }];
            this.history = [];
            this.outcome = null;
            this.lastEvent = null;
            this.costEscalation = 0;
        },

        addService(serviceId, draw = Math.random) {
            const service = this.availableServices.find(s => s.id === serviceId);
            if (!service) return;
            const cost = this.getServiceCost(service);

            if (this.platformPoints < cost) {
                return _toast(`Not enough Platform Points! Need ${cost}, have ${this.platformPoints}.`, 'warning');
            }

            this.platformPoints -= cost;
            this.costEscalation++;

            // Apply base stats
            this.metrics.users += service.base.users;
            this.metrics.retention += service.base.retention;
            this.metrics.lockIn += service.base.lockIn;
            this.metrics.revenuePerUser += service.base.revenuePerUser;

            // Calculate adjacency bonuses from matrix
            let totalAdjBonus = 0;
            const existingIds = this.services.map(s => s.id);
            for (const existingId of existingIds) {
                const bonus = (this.adjacencyMatrix[service.id] && this.adjacencyMatrix[service.id][existingId]) || 0;
                totalAdjBonus += bonus;
            }
            this.metrics.retention += Math.round(totalAdjBonus * 0.4);
            this.metrics.lockIn += Math.round(totalAdjBonus * 0.3);
            this.metrics.users += Math.round(totalAdjBonus * 50);

            // Network effect: services^2 * 2 added to users
            this.services.push({ id: service.id, label: service.label });
            this.metrics.users += this.networkEffect;

            // Retention compounds each turn (+2% per existing service)
            this.metrics.retention += (this.services.length - 1) * 2;

            // Random event: 40% chance per turn
            let event = null;
            if (draw() < 0.40) {
                event = this.randomEvents[Math.floor(draw() * this.randomEvents.length)];
                this.metrics.retention += event.effect.retention;
                this.metrics.lockIn += event.effect.lockIn;
                this.lastEvent = event;
            } else {
                this.lastEvent = null;
            }

            // Clamp values
            this.metrics.retention = Math.min(100, Math.max(0, this.metrics.retention));
            this.metrics.lockIn = Math.min(100, Math.max(0, this.metrics.lockIn));
            this.metrics.revenuePerUser = Math.max(0, this.metrics.revenuePerUser);

            this.history.push({
                turn: this.turn,
                added: service.label,
                cost: cost,
                adjacencyBonus: totalAdjBonus,
                networkEffect: this.networkEffect,
                event: event ? event.label : null,
                pointsRemaining: this.platformPoints,
                snapshot: { ...this.metrics }
            });

            // Fail state: retention below 20
            if (this.metrics.retention < 20) {
                this.endGame();
                return;
            }

            if (this.turn >= this.maxTurns || this.remainingServices.length === 0) {
                this.endGame();
            } else {
                this.turn++;
            }
        },

        skipTurn() {
            this.metrics.retention -= 5;
            this.metrics.retention = Math.max(0, this.metrics.retention);

            this.history.push({
                turn: this.turn,
                added: 'SKIPPED',
                cost: 0, adjacencyBonus: 0, networkEffect: 0, event: null,
                pointsRemaining: this.platformPoints,
                snapshot: { ...this.metrics }
            });

            if (this.metrics.retention < 20) { this.endGame(); return; }
            if (this.turn >= this.maxTurns) { this.endGame(); } else { this.turn++; }
        },

        endGame() {
            this.gameOver = true;
            const m = this.metrics;
            const lockInEco = this.lockInScore;

            let archetype, archetypeDesc, won;

            if (m.retention < 20) {
                archetype = 'Abandoned Platform';
                archetypeDesc = 'Retention collapsed. Users tried your app once and never came back. You built a feature graveyard, not a super-app. The network effect went negative.';
                won = false;
            } else if (m.retention > 80 && lockInEco > 60) {
                archetype = 'Super App';
                archetypeDesc = `Retention ${m.retention}% with ${lockInEco}% ecosystem lock-in. Users live inside your platform. You are the WeChat of your market. Competitors cannot unbundle you because every service reinforces every other service.`;
                won = true;
            } else if (m.retention > 70 && lockInEco > 40) {
                archetype = 'Strong Platform';
                archetypeDesc = 'Good platform with room to grow. Close to super-app status. One more high-adjacency service could tip you over the edge.';
                won = false;
            } else if (lockInEco > 60 && m.retention <= 70) {
                archetype = 'Golden Cage';
                archetypeDesc = 'Users are locked in but not happy. High switching costs mask low satisfaction. When a competitor offers a migration tool, expect an exodus.';
                won = false;
            } else if (m.users > 50000) {
                archetype = 'Volume Play';
                archetypeDesc = 'Lots of users, weak retention. Growth without stickiness. You are buying users faster than you are keeping them.';
                won = false;
            } else {
                archetype = 'Fragmented App';
                archetypeDesc = 'Too many services, not enough glue. Users come for one thing and leave. No network effect materialized.';
                won = false;
            }

            const totalRevenue = m.users * m.revenuePerUser;

            this.outcome = { archetype, archetypeDesc, won, totalRevenue, servicesCount: this.services.length, pointsSpent: 100 - this.platformPoints, pointsRemaining: this.platformPoints, lockInEco };

            if (window.StorageHelpers) {
                const previous = window.StorageHelpers.loadLatest('super_app_stats');
                const stats = { gamesPlayed: 0, wins: 0, archetypes: {}, bestRetention: 0 };
                if (previous && typeof previous === 'object' && !Array.isArray(previous)) Object.assign(stats, previous);
                stats.gamesPlayed++;
                if (won) stats.wins++;
                stats.archetypes[archetype] = (stats.archetypes[archetype] || 0) + 1;
                stats.bestRetention = Math.max(stats.bestRetention, m.retention);
                window.StorageHelpers.save('super_app_stats', stats);
            }
            Alpine.store('gamification').trackGameComplete(won);
        },

        restart() { this.active = false; this.gameOver = false; this.turn = 0; },

        generatePrompt() {
            if (!this.outcome) return 'Complete the simulation first.';
            const o = this.outcome;
            const m = this.metrics;

            const buildPath = this.history.map(h => {
                let line = `Turn ${h.turn}: Added "${h.added}" (Cost: ${h.cost} PP, Adjacency: +${h.adjacencyBonus}, Network: +${h.networkEffect}) -> Users: ${h.snapshot.users.toLocaleString()}, Retention: ${h.snapshot.retention}%, Lock-in: ${h.snapshot.lockIn}%`;
                if (h.event) line += ` | EVENT: ${h.event}`;
                return line;
            }).join('\n');

            const serviceList = this.services.map(s => s.label).join(', ');

            return `ACT AS: A Super-App Strategy Consultant (WeChat / Grab / Gojek expertise).

## SUPER APP SIMULATION RESULTS
- **Archetype:** ${o.archetype} - "${o.archetypeDesc}"
- **Services Built:** ${serviceList} (${o.servicesCount} total)
- **Ecosystem Lock-in:** ${o.lockInEco}%
- **Platform Points:** ${o.pointsSpent} spent, ${o.pointsRemaining} remaining

## FINAL METRICS
- Users: ${m.users.toLocaleString()} | Retention: ${m.retention}% | Lock-in: ${m.lockIn}%
- Revenue per User: $${m.revenuePerUser} | Total Revenue: $${o.totalRevenue.toLocaleString()}

## BUILD SEQUENCE
${buildPath}

## YOUR MISSION
1. **Sequence Optimization:** Was my build order correct? Which adjacency bonuses did I miss?
2. **Network Effect Analysis:** With ${o.servicesCount} services, my network effect is ${this.networkEffect}. How do I maximize this?
3. **Cost Escalation:** Each service cost 5 more PP than the previous. Was my budget allocation optimal?
4. **Competitive Moat:** Which service is easiest to unbundle? How do I defend it?
5. **Regulatory Risk:** As a super app with ${o.servicesCount} services, what regulatory challenges await?

TONE: Strategic, platform-economics focused. Think Ben Thompson / Stratechery analysis.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
        }
    }));
});
