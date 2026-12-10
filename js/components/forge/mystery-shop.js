document.addEventListener('alpine:init', () => {
    Alpine.data('mysteryShopComponent', () => ({
        journeyName: 'Open a current account',
        own: { name: 'Our Bank', clicks: 0, screens: 0, fields: 0, timeMin: 0, friction: [], dropOff: [] },
        rival: { name: 'Rival app', clicks: 0, screens: 0, fields: 0, timeMin: 0, friction: [], dropOff: [] },
        sides: [{ key: 'own', label: 'Our bank' }, { key: 'rival', label: 'Rival app' }],
        metrics: [
            { key: 'clicks', label: 'Clicks', weight: 1 },
            { key: 'screens', label: 'Screens', weight: 2 },
            { key: 'fields', label: 'Form fields', weight: 1.5 },
            { key: 'timeMin', label: 'Minutes', weight: 2 }
        ],
        commonFrictionTags: [
            'Manual ID upload', 'Photocopier required', 'Branch visit needed', 'Paper signature',
            'Phone-call verification', 'Form re-entry', 'Email back-and-forth', 'Wet ink',
            '5+ business days wait', 'Hidden fees disclosed late', 'No biometric auth'
        ],
        errorMessage: '',
        copyStatus: '',
        result: null,

        init() {
            const history = window.StorageHelpers?.load('mystery-shop') || [];
            // StorageHelpers appends timestamped {data} entries; older snapshots can be unwrapped.
            const saved = history.slice().reverse().map(entry => entry?.data || entry)
                .find(entry => entry?.own && entry.rival);
            if (!saved) return;
            this.journeyName = saved.journeyName || this.journeyName;
            for (const { key } of this.sides) {
                const side = this[key];
                const source = saved[key];
                side.name = source.name || side.name;
                for (const metric of this.metrics) side[metric.key] = source[metric.key] ?? 0;
                if (Array.isArray(source.friction)) side.friction = [...new Set(source.friction.filter(tag => typeof tag === 'string'))];
                if (Array.isArray(source.dropOff)) side.dropOff = source.dropOff;
            }
            if (!this.validateInputs()) this.result = this.compare();
        },

        clearComparison() {
            this.result = null;
            this.errorMessage = '';
            this.copyStatus = '';
        },

        toggleFriction(side, tag) {
            const tags = this[side].friction;
            const index = tags.indexOf(tag);
            if (index === -1) tags.push(tag);
            else tags.splice(index, 1);
            this.clearComparison();
        },

        validateInputs() {
            if (!String(this.journeyName || '').trim()) return 'Enter the customer task you measured.';
            for (const { key, label } of this.sides) {
                const side = this[key];
                if (!String(side.name || '').trim()) return 'Enter an app name for ' + label.toLowerCase() + '.';
                for (const metric of this.metrics) {
                    const value = side[metric.key];
                    const n = Number(value);
                    if (value === null || value === '' || !Number.isFinite(n) || n < 0 ||
                        (metric.key !== 'timeMin' && !Number.isInteger(n))) {
                        return 'Check ' + metric.label.toLowerCase() + ' for ' + side.name + '.';
                    }
                }
                const total = this.score(side);
                if (total === 0) return 'Record a measurement or select a friction tag for ' + side.name + '.';
                if (!Number.isFinite(total)) return 'Use smaller measurements for ' + side.name + '.';
            }
            return '';
        },

        score(side) {
            return this.metrics.reduce((sum, metric) => sum + Number(side[metric.key]) * metric.weight, side.friction.length * 5);
        },

        formatScore(value) {
            return Number(value).toLocaleString(undefined, { maximumSignificantDigits: 6 });
        },

        compare() {
            const ownScore = this.score(this.own);
            const rivalScore = this.score(this.rival);
            const ratio = ownScore / rivalScore;
            const delta = ownScore - rivalScore;
            let verdict, action;
            if (ratio >= 3) {
                verdict = 'Burning platform';
                action = 'Pilot a shorter version of the step that contributes the most friction, then repeat the same task.';
            } else if (ratio >= 1.5) {
                verdict = 'Competitive gap';
                action = 'Prioritize the biggest source of extra friction and measure the same journey after the change.';
            } else if (ratio <= 1) {
                verdict = 'Fintech parity';
                action = 'Keep this comparison as a baseline and repeat the task after either app changes.';
            } else {
                verdict = 'Close';
                action = 'Look for one extra step you can remove, then compare the journey again.';
            }
            const differences = this.metrics.map(metric => ({
                label: metric.label,
                difference: (this.own[metric.key] - this.rival[metric.key]) * metric.weight
            }));
            differences.push({ label: 'Friction tags', difference: (this.own.friction.length - this.rival.friction.length) * 5 });
            const largest = differences.reduce((best, row) => Math.abs(row.difference) > Math.abs(best.difference) ? row : best);
            const driver = largest.difference === 0 ? '' : largest.label + ' add ' + this.formatScore(Math.abs(largest.difference)) +
                ' more points for ' + (largest.difference > 0 ? this.own.name : this.rival.name) + '.';
            const verdictTitle = delta === 0 ? 'Both apps have the same weighted friction score.' :
                this.own.name + ' scored ' + this.formatScore(Math.abs(delta)) + (delta > 0 ? ' points higher than ' : ' points lower than ') + this.rival.name + '.';
            return { ownScore, rivalScore, delta, ratio, verdict, verdictTitle, driver, action,
                ownExtraFriction: this.own.friction.filter(tag => !this.rival.friction.includes(tag)) };
        },

        calculate() {
            this.clearComparison();
            this.errorMessage = this.validateInputs();
            if (this.errorMessage) return;
            this.result = this.compare();
            const { ownScore, rivalScore, ratio } = this.result;
            window.StorageHelpers?.save('mystery-shop', {
                journeyName: this.journeyName, own: this.own, rival: this.rival,
                ownScore, rivalScore, ratio, timestamp: Date.now()
            }, 5);
            const rewards = Alpine.store('gamification');
            rewards?.trackToolUse('mysteryshop', 'forge');
            rewards?.trackCalculation('Mystery-Shop Test');
            this.$nextTick(() => {
                const heading = this.$refs.comparisonHeading;
                heading.focus();
                if (window.matchMedia('(max-width: 859px)').matches) heading.scrollIntoView({ block: 'start' });
            });
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const extras = r.ownExtraFriction.length ? r.ownExtraFriction.join(', ') : 'None';

            return `ACT AS: A CX strategist applying the Mystery-Shop Test (book Ch.1 "Your First Call Monday") to a customer onboarding journey.

## DATA
- **Journey**: ${this.journeyName}
- **Our bank score (${this.own.name})**: ${r.ownScore} (${this.own.clicks} clicks, ${this.own.screens} screens, ${this.own.fields} fields, ${this.own.timeMin} min)
- **Rival score (${this.rival.name})**:    ${r.rivalScore} (${this.rival.clicks} clicks, ${this.rival.screens} screens, ${this.rival.fields} fields, ${this.rival.timeMin} min)
- **Friction ratio**: ${this.formatScore(r.ratio)}× (1.0 = parity)
- **Friction tags WE have that the rival does NOT**: ${extras}
- **Verdict**: ${r.verdict}. ${r.verdictTitle}

## YOUR MISSION
1. **Honest verdict** (3 sentences): Translate the friction ratio into customer-acquisition-cost language for the CFO.
2. **The Burning Platform paragraph**: Write the 80-word paragraph that the CEO should read at the next Board meeting.
3. **The 3-Bug Backlog**: Rank the 3 most damaging friction tags from above. For each, propose ONE specific 30-day fix.
4. **The Rocket Mortgage parallel**: Briefly explain how Rocket Mortgage went from 45-60 days to 8 days by integrating with data sources rather than digitising the form. Apply the same logic to the worst friction tag here.
5. **Anti-pattern watch**: Name the failure mode where the bank "fixes" the friction by making the form prettier without actually removing a step.

TONE: Sharp, customer-centric, executive-ready. End with: "If we don't close this gap in 90 days, here is the cohort of customers we lose first."`;
        },

        async copyPrompt() {
            const prompt = this.generatePrompt();
            if (!prompt) return;
            try {
                await navigator.clipboard.writeText(prompt);
                Alpine.store('gamification')?.trackPromptGenerated('forge');
                this.copyStatus = 'Prompt copied.';
            } catch (_) {
                this.copyStatus = 'Copy the selected prompt using your device’s copy command.';
                this.$refs.promptText.focus();
                this.$refs.promptText.select();
            }
        }
    }));
});
