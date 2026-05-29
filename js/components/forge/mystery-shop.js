document.addEventListener('alpine:init', () => {
    Alpine.data('mysteryShopComponent', () => ({
        // Mystery-Shop Test (book lines 597-604, Ch.1 "Your First Call Monday")
        // The exercise: download a leading fintech app (Revolut, Wise, or local competitor),
        // open an account with your own money. Count the clicks. Then try to open an account
        // on your own bank's app. The difference in friction is your "Burning Platform."
        //
        // This tool turns that exercise into a structured side-by-side comparison.

        journeyName: 'Open a current account',
        own:        { name: 'Our Bank',     clicks: 0, screens: 0, fields: 0, timeMin: 0, friction: [], dropOff: [] },
        rival:      { name: 'Revolut / Wise / Nubank', clicks: 0, screens: 0, fields: 0, timeMin: 0, friction: [], dropOff: [] },
        loading: false,
        result: null,

        commonFrictionTags: [
            'Manual ID upload', 'Photocopier required', 'Branch visit needed', 'Paper signature',
            'Phone-call verification', 'Form re-entry', 'Email back-and-forth', 'Wet ink',
            '5+ business days wait', 'Hidden fees disclosed late', 'No biometric auth'
        ],

        init() {
            try {
                const saved = window.StorageHelpers?.load('mystery-shop');
                if (Array.isArray(saved) && saved.length && saved[0].own) {
                    Object.assign(this.own,   saved[0].own);
                    Object.assign(this.rival, saved[0].rival);
                    this.journeyName = saved[0].journeyName || this.journeyName;
                }
            } catch (_) {}
        },

        toggleFriction(side, tag) {
            const list = this[side].friction;
            const i = list.indexOf(tag);
            if (i >= 0) list.splice(i, 1);
            else list.push(tag);
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('mysteryshop', 'forge');
                Alpine.store('gamification')?.trackCalculation('Mystery-Shop Test');
            } catch (_) {}

            this.loading = true;
            this.result = null;
            setTimeout(() => { this.runMath(); this.loading = false; }, 400);
        },

        runMath() {
            const o = this.own;
            const r = this.rival;

            // Friction Score per side: simple weighted aggregate.
            // Each click = 1 point, each screen = 2, each field = 1.5, each minute = 2, each friction tag = 5.
            const score = side => {
                const c = parseInt(side.clicks)   || 0;
                const s = parseInt(side.screens)  || 0;
                const f = parseInt(side.fields)   || 0;
                const t = parseInt(side.timeMin)  || 0;
                return Math.round(c * 1 + s * 2 + f * 1.5 + t * 2 + side.friction.length * 5);
            };

            const ownScore   = score(o);
            const rivalScore = score(r);
            const ratio      = rivalScore > 0 ? Math.round((ownScore / rivalScore) * 10) / 10 : 0;
            const delta      = ownScore - rivalScore;

            // Burning Platform classification.
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (rivalScore === 0 || ownScore === 0) {
                verdict = 'INCOMPLETE'; verdictColor = 'text-slate-400'; verdictBg = 'bg-slate-500/10';
                verdictTitle = 'Both apps need real measurements.'; verdictDesc = ''; action = '';
            } else if (ratio >= 3) {
                verdict = 'BURNING PLATFORM';
                verdictTitle = `Burning Platform — your bank is ${ratio}× the friction of the rival.`;
                verdictDesc  = `For the same outcome, your customer endures ${o.clicks} clicks vs ${r.clicks}, ${o.screens} screens vs ${r.screens}, and ${o.timeMin} minutes vs ${r.timeMin}. The book is explicit: "the difference in friction is your Burning Platform."`;
                action       = 'Take this storyboard to the next ExCo. Demand a Lighthouse pilot to fix the worst 3 friction points within 90 days.';
                verdictColor = 'text-red-400';
                verdictBg    = 'bg-red-500/15 border-red-500/40';
            } else if (ratio >= 1.5) {
                verdict = 'COMPETITIVE GAP';
                verdictTitle = `Competitive Gap — you are ${ratio}× the friction of the rival.`;
                verdictDesc  = 'Your bank is materially worse but not catastrophic. You will lose net-new customer acquisition over the next 12 months.';
                action       = 'Identify the top 3 friction tags below and put them on the Q1 backlog. Re-shop in 90 days.';
                verdictColor = 'text-amber-400';
                verdictBg    = 'bg-amber-500/15 border-amber-500/40';
            } else if (ratio < 1) {
                verdict = 'FINTECH-PARITY';
                verdictTitle = 'You are at or beyond fintech parity.';
                verdictDesc  = 'Your friction is lower than the rival. This is the Anne-Boden / Starling pattern: a regulated bank that out-competes the fintechs on speed.';
                action       = 'Defend this position. Run the Mystery-Shop quarterly to detect drift.';
                verdictColor = 'text-green-400';
                verdictBg    = 'bg-green-500/15 border-green-500/40';
            } else {
                verdict = 'CLOSE';
                verdictTitle = `Close — ${ratio}× friction. Watching distance.`;
                verdictDesc  = 'You are competitive but not winning. Small wins by the rival compound over 12 months.';
                action       = 'Pick the 1 friction tag the rival doesn\'t have and eliminate it this sprint.';
                verdictColor = 'text-amber-400';
                verdictBg    = 'bg-amber-500/15 border-amber-500/40';
            }

            // Friction-tag delta: tags YOU have that rival does not.
            const ownExtraFriction = o.friction.filter(t => !r.friction.includes(t));

            this.result = {
                ownScore, rivalScore, ratio, delta,
                ownExtraFriction,
                verdict, verdictTitle, verdictDesc, action, verdictColor, verdictBg
            };

            try {
                window.StorageHelpers?.save('mystery-shop', {
                    journeyName: this.journeyName,
                    own: { ...this.own, friction: [...this.own.friction] },
                    rival: { ...this.rival, friction: [...this.rival.friction] },
                    ownScore, rivalScore, ratio,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const extras = r.ownExtraFriction.length ? r.ownExtraFriction.join(', ') : '(none — friction tags identical)';

            return `ACT AS: A CX strategist applying the Mystery-Shop Test (book Ch.1 "Your First Call Monday") to a customer onboarding journey.

## DATA
- **Journey**: ${this.journeyName}
- **Our bank score**: ${r.ownScore} (${this.own.clicks} clicks, ${this.own.screens} screens, ${this.own.fields} fields, ${this.own.timeMin} min)
- **Rival score**:    ${r.rivalScore} (${this.rival.clicks} clicks, ${this.rival.screens} screens, ${this.rival.fields} fields, ${this.rival.timeMin} min)
- **Friction ratio**: ${r.ratio}× (1.0 = parity)
- **Friction tags WE have that the rival does NOT**: ${extras}
- **Verdict**: ${r.verdictTitle}

## YOUR MISSION
1. **Honest verdict** (3 sentences): Translate the friction ratio into customer-acquisition-cost language for the CFO.
2. **The Burning Platform paragraph**: Write the 80-word paragraph that the CEO should read at the next Board meeting.
3. **The 3-Bug Backlog**: Rank the 3 most damaging friction tags from above. For each, propose ONE specific 30-day fix.
4. **The Rocket Mortgage parallel**: Briefly explain how Rocket Mortgage went from 45-60 days to 8 days by integrating with data sources rather than digitising the form. Apply the same logic to the worst friction tag here.
5. **Anti-pattern watch**: Name the failure mode where the bank "fixes" the friction by making the form prettier without actually removing a step.

TONE: Sharp, customer-centric, executive-ready. End with: "If we don't close this gap in 90 days, here is the cohort of customers we lose first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Mystery-Shop prompt copied.', 'success');
            });
        }
    }));
});
