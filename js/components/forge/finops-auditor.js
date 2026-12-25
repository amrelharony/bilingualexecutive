document.addEventListener('alpine:init', () => {
    const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    Alpine.data('finOpsAuditorComponent', () => ({
        input: "FEAT-101: Build new Mobile Login module\nBUG-202: Fix crash on payment screen\nCHORE: Update server dependencies\nSPIKE: Research Blockchain feasibility\nFEAT-105: Refactor database for 10x scale",
        sensitivity: 50,
        unitCost: 1000,
        showAllTickets: false,
        analysis: null,
        stats: { ratio: 0, totalValue: 0, capexValue: 0, opexValue: 0, reviewValue: 0 },

        rules: {
            capex: ['new', 'build', 'create', 'launch', 'feature', 'scale', 'module', 'architecture', 'implement'],
            opex: ['fix', 'bug', 'repair', 'maintain', 'support', 'patch', 'update', 'training', 'research', 'spike', 'meeting']
        },

        get stance() {
            return this.sensitivity > 50 ? 'Aggressive' : this.sensitivity < 50 ? 'Conservative' : 'Balanced';
        },

        formatAmount(value) {
            return money.format(value);
        },

        analyze() {
            if (!this.input.trim()) return _toast('Please paste a ticket list.', 'warning');
            const unitCost = Number(this.unitCost);
            if (!Number.isSafeInteger(unitCost) || unitCost < 1) return _toast('Enter a positive whole-dollar cost per ticket.', 'warning');
            const stance = this.stance;
            const counts = { CapEx: 0, OpEx: 0, Review: 0 };
            const lines = this.input.split('\n').filter(line => line.trim().length);
            const processed = lines.map(ticket => {
                // Compounds such as createUser, bugfix and rebuild read as two words
                const lower = ticket.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
                    .replace(/\b(bug|hot|quick|pre(?!fix)|re|de|up|auto|micro|un)(?=fix|bug|patch|build|creat|launch|implement|train|scal|support|feature)/g, '$1 ');
                // Whole words with their endings, so "renew" and "newsletter" are not "new"
                const has = word => new RegExp('(^|[^a-z])' + word + (word === 'new' ? '' : '(s|es|d|ed|e?rs?|ing|ged|gers?|gy|ging|ations?)?') + '(?![a-z])').test(lower);
                const assets = this.rules.capex.filter(has);
                const expenses = this.rules.opex.filter(has);
                const balance = assets.length - expenses.length;
                let type = 'Review';
                let reason = 'No matching terms. Check the purpose of the work.';
                if (balance !== 0) {
                    type = balance > 0 ? 'CapEx' : 'OpEx';
                    reason = 'Matched ' + (balance > 0 ? 'development' : 'maintenance') + ' terms · ' +
                        (balance > 0 ? assets : expenses).join(', ');
                } else if (assets.length) {
                    type = stance === 'Aggressive' ? 'CapEx' : stance === 'Conservative' ? 'OpEx' : 'Review';
                    reason = 'Equal matches. ' + stance + ' stance ' +
                        (type === 'Review' ? 'leaves this for review.' : 'favors ' + type + '.');
                }
                counts[type]++;
                return { ticket, type, reason };
            });
            // Snapshot assumptions so editing a later run cannot change this export.
            this.stats = {
                stance, unitCost, count: lines.length,
                totalValue: lines.length * unitCost,
                capexValue: counts.CapEx * unitCost,
                opexValue: counts.OpEx * unitCost,
                reviewValue: counts.Review * unitCost,
                ratio: Math.round(counts.CapEx / lines.length * 100)
            };
            this.showAllTickets = false;
            this.analysis = processed;
            Alpine.store('gamification').trackToolUse('capex', 'forge');
            Alpine.store('gamification').trackCalculation('FinOps Audit');
        },

        generateAuditorPrompt() {
            if (!this.analysis) return '';
            const s = this.stats;
            const sample = this.analysis.slice(0, 5).map(i => '- ' + i.ticket + ' → ' + i.type + ' (' + i.reason + ')');
            return [
                'FinOps Audit · Review these provisional keyword classifications with the accounting owner.',
                'Accounting stance: ' + s.stance,
                'Illustrative estimate: ' + s.count + (s.count === 1 ? ' ticket × ' : ' tickets × ') + money.format(s.unitCost) + ' per ticket = ' + money.format(s.totalValue),
                'CapEx: ' + money.format(s.capexValue) + ' (' + s.ratio + '% of total) · OpEx: ' + money.format(s.opexValue) + ' · Needs review: ' + money.format(s.reviewValue),
                '', 'Ticket sample (' + sample.length + ' of ' + s.count + ')', ...sample, '',
                'Identify ambiguous classifications and the evidence needed to assess them. Separate estimates from verified costs. Do not infer eligibility from a ticket title alone.'
            ].join('\n');
        }
    }));
});
