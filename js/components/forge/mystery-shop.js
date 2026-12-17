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

        formatRatio(value) {
            return Number(value).toLocaleString('en', {maximumFractionDigits: 2});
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
                label: metric.label.toLowerCase(),
                gap: this.own[metric.key] - this.rival[metric.key],
                weight: metric.weight
            }));
            differences.push({ label: 'friction tags', gap: this.own.friction.length - this.rival.friction.length, weight: 5 });
            const direction = Math.sign(delta) || 1;
            const largest = differences.reduce((best, row) =>
                direction * row.gap * row.weight > direction * best.gap * best.weight ? row : best);
            const count = Math.abs(largest.gap);
            const units = count === 1 ? largest.label.slice(0, -1) : largest.label;
            const driver = delta === 0 ? '' : this.formatScore(count) + (delta > 0 ? ' extra ' : ' fewer ') + units;
            const verdictTitle = delta === 0 ? 'Both apps have the same friction score.' :
                'Your flow ' + (largest.label === 'minutes' ? 'takes ' : 'has ') + driver + '.';
            if (delta > 0) {
                action = ({
                    clicks: 'Try removing one step, then repeat the task.',
                    screens: 'Try combining two screens, then repeat the task.',
                    'form fields': 'Try removing one unnecessary field, then repeat the task.',
                    minutes: 'Time each step and shorten the longest wait.',
                    'friction tags': 'Address one source of friction and test the same journey again.'
                })[largest.label];
            }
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
                heading.focus({ preventScroll: true });
                heading.scrollIntoView({ block: window.matchMedia('(max-width: 859px)').matches ? 'start' : 'nearest', behavior:'instant' });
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
- **Friction ratio**: ${this.formatRatio(r.ratio)}× (1.0 = parity)
- **Friction tags WE have that the rival does NOT**: ${extras}
- **Main difference**: ${r.verdictTitle} Lower scores mean less friction.

## YOUR MISSION
Explain the difference in plain language. Recommend one change tied to the measurements, then describe how to retest it. If the scores are equal, explain what to compare next. Avoid inferring financial losses from friction scores alone.`;
        }
    }));
});
