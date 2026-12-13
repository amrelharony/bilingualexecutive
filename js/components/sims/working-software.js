document.addEventListener('alpine:init', () => {
    Alpine.data('workingSoftwareSimComponent', () => ({
        // Working Software vs Documentation Sim (book Ch.3 lines 1497-1538, Hertz vs Accenture $32M failure)
        // Hertz hired Accenture under a Waterfall contract: strict milestones, defined deliverables,
        // heavy management oversight. On paper, project moving. In reality, product was broken.
        // Hertz paid $32M over 2 years for code that didn't work on tablets. They sued.
        //
        // Player IS the steering committee chair. Each quarter, you review project health using
        // either DOCUMENTS (status reports, milestones, contracts) or WORKING SOFTWARE (live demos).
        // Game shows how easy it is to be fooled by documents vs how brutal but honest software demos are.

        active: false,
        gameOver: false,
        quarter: 0,
        maxQuarters: 8,   // 2-year project (8 quarters)
        history: [],
        escalations: [],
        outcome: null,
        currentReview: null,

        // Hidden state — only revealed by working-software demos.
        state: {
            spent:           0,    // $M cumulative
            visiblePct:      85,   // What docs say is "complete" (always optimistic)
            actualPct:       15,   // What works in production
            qualityScore:    50,   // 0..100, real software quality
            scopeStability:  80,   // 0..100, lower = more change requests
            vendorTrust:     70,   // 0..100
            executiveCalls:  0,    // # times you escalated to vendor CEO
            lawyerOnCall:    false // engaged outside counsel?
        },

        // Each quarter offers 3 review approaches with very different signal quality.
        reviewApproaches: [
            { id: 'docs',  label: 'Read status reports + milestones',  cost: 0,
              effect: { visiblePct: 5, actualPct: -1, qualityScore: -2, vendorTrust: 2 },
              reveals: 'visible',  desc: 'Glossy report says "85% complete on plan." Comforting. Useless as a signal.' },
            { id: 'demo',  label: 'Demand a 30-min live working-software demo',  cost: 0,
              effect: { visiblePct: 0, actualPct: 3, qualityScore: 5, vendorTrust: -3, scopeStability: -3 },
              reveals: 'truth',     desc: 'Brutal but honest. The demo will show you what actually works (and what doesn\'t).' },
            { id: 'qbr',   label: 'Sit through a vendor QBR (slides only)',     cost: 0,
              effect: { visiblePct: 3, actualPct: 0, qualityScore: 0, vendorTrust: 1 },
              reveals: 'visible',  desc: 'Watermelon Effect at industrial scale.' }
        ],

        // Quarterly events that test whether the player\'s review approach surfaces reality.
        events: [
            { quarter: 1, hidden: 'API design diverged from the spec but nobody flagged it.',  surfaceableBy: ['demo'] },
            { quarter: 2, hidden: 'Mobile testing has not been done at all.',                   surfaceableBy: ['demo'] },
            { quarter: 3, hidden: 'Vendor staffed 30% juniors instead of contracted seniors.', surfaceableBy: ['demo','docs'] },
            { quarter: 4, hidden: 'Tablet rendering is broken on iPad and Surface — silent.',  surfaceableBy: ['demo'] },
            { quarter: 5, hidden: 'Test coverage is 12% (contract said 80%).',                  surfaceableBy: ['demo'] },
            { quarter: 6, hidden: 'Performance is 4× slower than spec under load.',             surfaceableBy: ['demo'] },
            { quarter: 7, hidden: 'Vendor invoiced $4M for "discovery" not in original SOW.',  surfaceableBy: ['docs','demo'] },
            { quarter: 8, hidden: 'A customer test found a missing payment confirmation.',         surfaceableBy: ['demo'] }
        ],

        init() {},

        start() {
            try { Alpine.store('gamification')?.trackToolUse('working-software', 'sims'); } catch (_) {}
            this.active = true;
            this.gameOver = false;
            this.quarter = 0;
            this.history = [];
            this.escalations = [];
            this.outcome = null;
            this.state = { spent: 0, visiblePct: 85, actualPct: 15, qualityScore: 50, scopeStability: 80, vendorTrust: 70, executiveCalls: 0, lawyerOnCall: false };
            this.advance();
        },

        advance() {
            if (this.quarter >= this.maxQuarters) { this.endGame(); return; }
            this.quarter += 1;
            this.state.spent = Math.round((this.quarter * 4) * 10) / 10; // ~$4M/quarter = $32M target
            this.currentReview = null;
        },

        applyApproach(approachId) {
            const a = this.reviewApproaches.find(x => x.id === approachId);
            const evt = this.events.find(e => e.quarter === this.quarter);

            // Apply effects
            for (const k of Object.keys(a.effect)) {
                this.state[k] = Math.max(0, Math.min(100, this.state[k] + a.effect[k]));
            }

            // Did this approach surface the hidden problem?
            const surfaced = evt && evt.surfaceableBy.includes(approachId);
            const reveal = surfaced
                ? { type: 'surfaced', text: evt.hidden }
                : { type: 'hidden', text: 'This review missed an issue. ' + evt.hidden };

            // A demonstrated issue can be corrected in this quarter. The
            // base three completion points plus five for a correction make
            // the 70% goal attainable with seven or eight successful demos.
            if (surfaced && approachId === 'demo') {
                this.state.qualityScore = Math.min(100,this.state.qualityScore + 4);
                this.state.actualPct = Math.min(100,this.state.actualPct + 5);
                reveal.text += ' The team verified a fix during the demo, adding five completion points.';
            }

            this.history.push({
                quarter: this.quarter, approach: a.label, approachId,
                cost: this.state.spent, visiblePct: this.state.visiblePct, actualPct: this.state.actualPct,
                qualityScore: this.state.qualityScore, surfaced, hiddenIssue: evt?.hidden, reveal
            });

            this.currentReview = { approach: a, surfaced, reveal };

            // Auto-advance after the player reads the result (player clicks "Next quarter").
        },

        nextQuarter() {
            if (this.quarter >= this.maxQuarters) { this.endGame(); return; }
            this.advance();
        },

        callVendorCEO() {
            this.escalations.push([this.quarter, 0]);
            this.state.executiveCalls += 1;
            this.state.vendorTrust = Math.max(0, this.state.vendorTrust - 5);
            this.state.qualityScore = Math.min(100,this.state.qualityScore + 3);
            if (typeof _toast === 'function') _toast('You called the vendor CEO. Brief surge in attention.', 'info');
        },

        engageLawyers() {
            if (this.state.lawyerOnCall) return;
            this.escalations.push([this.quarter, 1]);
            this.state.lawyerOnCall = true;
            this.state.vendorTrust = Math.max(0,this.state.vendorTrust - 15);
            if (typeof _toast === 'function') _toast('Outside counsel engaged. Litigation posture activated.', 'warn');
        },

        endGame() {
            this.gameOver = true;

            const truthGap = this.state.visiblePct - this.state.actualPct;
            const surfacedCount = this.history.filter(h => h.surfaced).length;
            const demoCount = this.history.filter(h => h.approachId === 'demo').length;
            const reviews = demoCount+' live demo'+(demoCount===1?'':'s')+' in '+this.history.length+' quarters';
            const findings = 'You uncovered '+surfacedCount+' of '+this.events.length+' hidden issues across all reviews.';

            let verdictKey, title, desc, lesson, color, bg;
            if (this.state.actualPct >= 70 && this.state.qualityScore >= 65) {
                verdictKey = 'WORKING_PRODUCT';
                title = `Working Product — ${this.state.actualPct}% real completion at $${this.state.spent}M.`;
                desc = findings+' Working software reached the 70% goal with quality at '+this.state.qualityScore+'/100.';
                lesson = reviews+' gave you time to correct problems. Keep testing the remaining features against customer needs before release.';
                color = 'text-green-400'; bg = 'bg-green-500/15 border-green-500/40';
            } else if (truthGap >= 40) {
                verdictKey = 'WATERMELON';
                title = `Watermelon — reports said ${this.state.visiblePct}% green, reality is ${this.state.actualPct}%.`;
                desc = 'Reported progress exceeded working software by '+truthGap+' percentage points. '+findings;
                lesson = reviews+'. '+(demoCount ?
                    'Replace a report-only review with a live test of a customer journey. Ask the team to demonstrate the fix at the next review.' :
                    'Ask the team to demonstrate one complete customer journey before accepting the next progress report.');
                color = 'text-red-400'; bg = 'bg-red-500/15 border-red-500/40';
            } else {
                verdictKey = 'PARTIAL';
                title = `Partial — ${this.state.actualPct}% real, but expensive.`;
                desc = 'Quality reached '+this.state.qualityScore+'/100. '+findings;
                lesson = reviews+'. Test the next unfinished feature in a live review. Aim for 70% working software and at least 65/100 quality.';
                color = 'text-amber-400'; bg = 'bg-amber-500/15 border-amber-500/40';
            }

            this.outcome = {
                verdictKey, title, desc, lesson, color, bg,
                spent: this.state.spent, actualPct: this.state.actualPct, visiblePct: this.state.visiblePct,
                qualityScore: this.state.qualityScore, truthGap, surfacedCount, demoCount,
                hertzBenchmark: { spent: 32, outcome: 'sued vendor', codeUsable: 'no' }
            };

            try { Alpine.store('gamification')?.trackGameComplete?.('working-software', this.state.actualPct); } catch (_) {}
            try {
                window.StorageHelpers?.save('working-software', {
                    actualPct: this.state.actualPct, demoCount, surfacedCount, verdict: verdictKey,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        replay() { this.start(); }
    }));
});
