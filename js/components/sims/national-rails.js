document.addEventListener('alpine:init', () => {
    Alpine.data('nationalRailsComponent', () => ({
        // National Rails Leapfrog Sim (book Ch.2 lines 1063-1112; Brazil Pix + Egypt InstaPay)
        // Emerging-market regulators have built centralised national instant-payment networks
        // (Pix in Brazil, InstaPay in Egypt, UPI in India). For Western banks, this looks like a threat.
        // The book argues: align with the national rails to inherit their scale for free, instead of
        // building proprietary P2P that nobody adopts.
        //
        // Player IS the bank's CEO. The central bank just announced a national instant-payment
        // network goes live in 12 months. Each quarter you choose how to position. Outcomes range
        // from "Default Distribution Channel" (best) to "Disconnected from National Infrastructure"
        // (worst, Egyptian Post Office model).

        active: false,
        gameOver: false,
        quarter: 0,
        maxQuarters: 4,    // 12 months until launch
        history: [],
        outcome: null,
        currentDecision: null,

        state: {
            apiReadiness:        20,   // 0..100. Are our APIs national-rail-ready?
            regulatorTrust:      40,
            customerAdoption:    0,    // % of customers using NEW national rail through OUR app
            feeRevenue:          100,  // $M baseline annual P2P/transfer fees
            defaultChannelClaim: 0,    // 0-100 chance we become the customer\'s default-rail interface
            partnerCount:        0
        },

        decisions: [
            {
                quarter: 1, title: 'Q1: National Bank announces launch in 12 months',
                briefing: 'The Central Bank announces an instant-payment system mandated for all Tier-1 banks. Your fee revenue from traditional transfers (~$100M/yr) will likely evaporate.',
                choices: [
                    { id: 'lobby',         label: 'Lobby against it. Preserve fee revenue.',                  fx: { regulatorTrust: -25, apiReadiness: -5, feeRevenue: 0 }, msg: 'You spend Q1 lobbying. The launch happens anyway. The regulator now sees you as obstructionist.' },
                    { id: 'wait-and-see',  label: 'Wait and see. Let competitors build first.',                fx: { apiReadiness: 0, regulatorTrust: -5 }, msg: 'You do nothing. Competitors begin investing in API readiness.' },
                    { id: 'embrace',       label: 'Announce: "We will be first to integrate, and best."',     fx: { apiReadiness: 15, regulatorTrust: 20, partnerCount: 1, defaultChannelClaim: 10 }, msg: 'Your CEO publicly commits to being the reference integration. Regulator pleased. Press follows.' },
                    { id: 'partner',       label: 'Quietly fund a fintech that will integrate for you',        fx: { apiReadiness: 5, regulatorTrust: 0, partnerCount: 1 }, msg: 'Sensible hedge. But you cede the customer-relationship moment to the fintech.' }
                ]
            },
            {
                quarter: 2, title: 'Q2: Other banks announce their plans',
                briefing: 'Two competitor banks announce their national-rail launch plans. One of them is months ahead. Your team is asking: do we accelerate, copy, or differentiate?',
                choices: [
                    { id: 'accelerate',     label: 'Throw 4 squads at API readiness. Hire vendors.',          fx: { apiReadiness: 30, feeRevenue: -5, regulatorTrust: 5, defaultChannelClaim: 15 }, msg: 'You burn cash to catch up. Real progress on API readiness.' },
                    { id: 'differentiate',   label: 'Don\'t race on the rail itself — build value-added services on top (budgeting, savings, fraud)', fx: { apiReadiness: 10, partnerCount: 2, defaultChannelClaim: 25 }, msg: 'You position the rail as a commodity but make YOUR app the most useful place to USE the rail. Smart.' },
                    { id: 'undercut-fees',   label: 'Cut traditional transfer fees to 0 to keep customers',    fx: { feeRevenue: -40, customerAdoption: 5 }, msg: 'You burn fee revenue defensively. Customers appreciate it briefly, but the rail is still the future.' },
                    { id: 'do-nothing-q2',   label: 'Hold steady. Adoption is unproven.',                       fx: { apiReadiness: 0, defaultChannelClaim: -5 }, msg: 'Risky. The market signals you\'re not committed.' }
                ]
            },
            {
                quarter: 3, title: 'Q3: Launch in 90 days. Customer behaviour signals are visible.',
                briefing: 'Pilot data from emerging-market peer banks shows: in the first 6 months post-launch, 30% of P2P moves to the new rail. By month 24, it\'s the default. The rail does not pay fees — but the bank that owns the customer interface keeps the relationship.',
                choices: [
                    { id: 'open-api',        label: 'Open our APIs for partner fintechs to integrate.',          fx: { apiReadiness: 10, partnerCount: 4, defaultChannelClaim: 20, feeRevenue: 5 }, msg: 'You become a platform. Fintech partners use your rails to reach customers. New revenue stream from API calls.' },
                    { id: 'lock-down',        label: 'Lock down — customers must use OUR app to access rail',     fx: { apiReadiness: 5, defaultChannelClaim: -15, regulatorTrust: -10 }, msg: 'Regulator may force you to open up anyway. Customers will simply install a fintech that does it nicer.' },
                    { id: 'super-app',        label: 'Bundle the rail with savings, FX, lending — Super-App play', fx: { apiReadiness: 8, customerAdoption: 15, defaultChannelClaim: 25, feeRevenue: -3 }, msg: 'Aggressive. Some customers love it (high stickiness); others see it as bloat.' },
                    { id: 'minimum-comply',   label: 'Comply minimally. Don\'t differentiate.',                    fx: { apiReadiness: 5, defaultChannelClaim: -10 }, msg: 'You become the Egyptian Post Office of the rail era — present but irrelevant.' }
                ]
            },
            {
                quarter: 4, title: 'Q4: Launch day',
                briefing: 'The national rail goes live. Your final move sets your position for the next decade.',
                choices: [
                    { id: 'free-overlay',    label: 'Make instant transfers FREE in your app from day one',      fx: { customerAdoption: 25, feeRevenue: -25, defaultChannelClaim: 20 }, msg: 'Customers move to your app for the rail. You eat the fee revenue but win the interface. Brazil Bradesco / Itaú pattern.' },
                    { id: 'tier-fees',        label: 'Charge for premium features (delayed transfers, batch, FX)', fx: { feeRevenue: 8, defaultChannelClaim: 5, customerAdoption: 8 }, msg: 'Smart segmentation. The basic rail is free; sophisticated users pay for premium.' },
                    { id: 'hold-fees',        label: 'Charge per-transfer fees (traditional model)',               fx: { customerAdoption: -10, feeRevenue: 3, defaultChannelClaim: -25 }, msg: 'You will lose customers within 12 months. They\'ll route around you via fintech apps.' },
                    { id: 'co-brand',         label: 'Co-brand with the regulator: "Powered by Central Bank Pix"',  fx: { regulatorTrust: 15, customerAdoption: 18, defaultChannelClaim: 15 }, msg: 'Subtle but powerful. You become the trusted face of the national infrastructure.' }
                ]
            }
        ],

        init() {},

        start() {
            try { Alpine.store('gamification')?.trackToolUse('national-rails', 'sims'); } catch (_) {}
            this.active = true;
            this.gameOver = false;
            this.quarter = 0;
            this.history = [];
            this.outcome = null;
            this.state = { apiReadiness: 20, regulatorTrust: 40, customerAdoption: 0, feeRevenue: 100, defaultChannelClaim: 0, partnerCount: 0 };
            this.advance();
        },

        advance() {
            if (this.quarter >= this.maxQuarters) { this.endGame(); return; }
            this.quarter += 1;
            this.currentDecision = this.decisions.find(d => d.quarter === this.quarter);
        },

        applyChoice(choiceId) {
            const c = this.currentDecision.choices.find(x => x.id === choiceId);
            if (!c) return;
            for (const k of Object.keys(c.fx || {})) {
                if (k === 'feeRevenue') {
                    this.state.feeRevenue = Math.max(0, this.state.feeRevenue + c.fx[k]);
                } else if (k in this.state) {
                    this.state[k] = Math.max(0, Math.min(100, this.state[k] + c.fx[k]));
                }
            }
            this.history.push({
                quarter: this.quarter, title: this.currentDecision.title,
                choice: c.label, msg: c.msg,
                state: { ...this.state }
            });
            this.advance();
        },

        endGame() {
            this.gameOver = true;
            const s = this.state;

            let verdictKey, title, desc, lesson, color, bg;
            if (s.defaultChannelClaim >= 60 && s.customerAdoption >= 25) {
                verdictKey = 'DEFAULT_CHANNEL';
                title = `Default Distribution Channel — Bradesco/Itaú pattern.`;
                desc  = `Customer adoption ${s.customerAdoption}%, default-channel claim ${s.defaultChannelClaim}/100. Fee revenue ended at $${s.feeRevenue}M against a $100M starting point.`;
                lesson = 'You cleared both thresholds. Compare fee revenue with the cost of keeping customers on your app.';
                color = 'text-green-400'; bg = 'bg-green-500/15 border-green-500/40';
            } else if (s.defaultChannelClaim >= 30) {
                verdictKey = 'COMPETITIVE';
                title = `Competitive Position — relevant but not dominant.`;
                desc  = `Customer adoption ${s.customerAdoption}%, default-channel claim ${s.defaultChannelClaim}/100. You\'re in the game but a fintech or competitor will likely overtake you within 18 months.`;
                lesson = s.defaultChannelClaim < 60 && s.customerAdoption < 25 ?
                    'Try a distribution partnership and a simpler payment flow. Check both the 60/100 channel target and 25% adoption target.' :
                    s.defaultChannelClaim < 60 ? 'Adoption cleared 25%. Test a distribution partnership to bring the default-channel claim to 60/100.' :
                    'Your channel claim cleared 60/100. Test a simpler payment flow to reach 25% adoption.';
                color = 'text-amber-400'; bg = 'bg-amber-500/15 border-amber-500/40';
            } else if (s.regulatorTrust < 25) {
                verdictKey = 'REGULATOR_BURNED';
                title = `Regulator-Burned — you fought the rail, the rail won.`;
                desc  = `Regulator trust ${s.regulatorTrust}/100. Customer adoption ${s.customerAdoption}%. Your lobby effort created friction with the central bank that will hurt you in the next license review.`;
                lesson = 'Regulator trust fell below 25/100. Try an earlier integration decision and compare trust before optimizing for adoption.';
                color = 'text-red-400'; bg = 'bg-red-500/15 border-red-500/40';
            } else {
                verdictKey = 'POST_OFFICE';
                title = `Post Office of the Rail Era — present but irrelevant.`;
                desc  = `Default-channel claim ${s.defaultChannelClaim}/100. You complied minimally. Customers now use a fintech app to access the rail — and increasingly use that fintech for everything else too.`;
                lesson = 'Your default-channel claim is below 30/100. Try a different distribution choice and check how many customers use the rail through your app.';
                color = 'text-orange-400'; bg = 'bg-orange-500/15 border-orange-500/40';
            }

            this.outcome = {
                verdictKey, title, desc, lesson, color, bg,
                state: { ...s }
            };

            try { Alpine.store('gamification')?.trackGameComplete?.('national-rails', s.defaultChannelClaim); } catch (_) {}
            try {
                window.StorageHelpers?.save('national-rails', { verdict: verdictKey, state: { ...s }, timestamp: Date.now() }, 5);
            } catch (_) {}
        },

        replay() { this.start(); }
    }));
});
