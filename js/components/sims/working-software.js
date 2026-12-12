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
            { quarter: 8, hidden: 'The product is, frankly, unusable.',                          surfaceableBy: ['demo'] }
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
                ? { type: 'surfaced',  text: `🚨 SURFACED: ${evt.hidden}` }
                : { type: 'hidden',    text: `(Hidden: ${evt.hidden})` };

            // If surfaced via demo, the player can adjust course; quality recovers slightly.
            if (surfaced && approachId === 'demo') {
                this.state.qualityScore += 4;
                this.state.actualPct += 2;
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
            this.state.qualityScore += 3; // brief recovery
            if (typeof _toast === 'function') _toast('You called the vendor CEO. Brief surge in attention.', 'info');
        },

        engageLawyers() {
            if (this.state.lawyerOnCall) return;
            this.escalations.push([this.quarter, 1]);
            this.state.lawyerOnCall = true;
            this.state.vendorTrust -= 15;
            if (typeof _toast === 'function') _toast('Outside counsel engaged. Litigation posture activated.', 'warn');
        },

        endGame() {
            this.gameOver = true;

            const truthGap = this.state.visiblePct - this.state.actualPct;
            const surfacedCount = this.history.filter(h => h.surfaced).length;
            const demoCount = this.history.filter(h => h.approachId === 'demo').length;

            let verdictKey, title, desc, lesson, color, bg;
            if (this.state.actualPct >= 70 && this.state.qualityScore >= 65) {
                verdictKey = 'WORKING_PRODUCT';
                title = `Working Product — ${this.state.actualPct}% real completion at $${this.state.spent}M.`;
                desc = `You demanded ${demoCount} live demos in 8 quarters and surfaced ${surfacedCount} hidden issues early enough to course-correct. The contract delivered.`;
                lesson = 'You replaced the "illusion of certainty" (status reports) with the "reality of visible progress" (working software). This is the Agile reframe the book argues for.';
                color = 'text-green-400'; bg = 'bg-green-500/15 border-green-500/40';
            } else if (truthGap >= 40) {
                verdictKey = 'WATERMELON';
                title = `Watermelon — reports said ${this.state.visiblePct}% green, reality is ${this.state.actualPct}%.`;
                desc = `Truth gap ${truthGap} points. Of 8 quarters, you took only ${demoCount} live demos. You surfaced ${surfacedCount}/8 hidden issues — too late.`;
                lesson = 'This is verbatim the Hertz/Accenture pattern: you governed the project to death (contracts, milestones, specs) but never demanded working software. You spent $' + this.state.spent + 'M for code that doesn\'t work on tablets.';
                color = 'text-red-400'; bg = 'bg-red-500/15 border-red-500/40';
            } else {
                verdictKey = 'PARTIAL';
                title = `Partial — ${this.state.actualPct}% real, but expensive.`;
                desc = `Quality ${this.state.qualityScore}/100. ${demoCount} demos surfaced ${surfacedCount} issues but not in time to fully recover.`;
                lesson = 'You got mixed signal because you mixed approaches. The lesson: working software demos every sprint, status reports for compliance only.';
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
