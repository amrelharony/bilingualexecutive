document.addEventListener('alpine:init', () => {
    Alpine.data('clapForRedComponent', () => ({
        // Clap-for-Red Board Ritual Sim (book Ch.3 lines 1721-1746, Ford / Alan Mulally turnaround)
        // Mulally took over Ford while it was losing $17B/yr. First Business Plan Review, every VP
        // showed Green slides. Mulally stopped the meeting: "We are losing billions of dollars. Is there
        // really not one thing going wrong?"
        // Mark Fields bravely put up a Red slide about a suspension defect. The room froze. Mulally
        // started clapping. "Who can help Mark with this?"
        //
        // Player IS Mulally (or successor). Each "BPR" you sit through, multiple VPs present statuses.
        // You choose how to react. Wrong reactions cement the Watermelon culture. Right reactions
        // (clap-for-red, ask "who can help?") flip the culture.

        active: false,
        gameOver: false,
        round: 0,
        maxRounds: 5,    // 5 BPRs over a year
        outcome: null,
        history: [],
        currentMeeting: null,

        culture: {
            psychSafety:    20,    // 0..100. Below 30 = engineers hide bad news. Above 70 = Mulally-grade.
            redLightCount:  0,     // # of honest Red statuses surfaced this game
            greenLightLies: 5,     // # of Watermelon Greens flagged by you
            executiveTrust: 30,
            stockPrice:     1.01   // Mulally took over at ~$1.01; a year later was ~$17
        },

        // Each BPR has 3-4 VPs presenting. Each VP has a hidden TRUE status.
        // Player can react to each VP\'s slide.
        meetings: [
            {
                round: 1, title: 'BPR #1 — All Slides Green',
                briefing: 'Every VP presents a Green status. The bank lost $17B last year, but somehow nothing is going wrong.',
                vps: [
                    { name: 'VP, Mortgages',    apparent: 'Green', truth: 'Red',    issue: 'Origination time-to-cash is 45 days; competitor is 8.' },
                    { name: 'VP, Operations',   apparent: 'Green', truth: 'Amber',  issue: 'Backlog of unprocessed paper is 14 days deep.' },
                    { name: 'VP, Risk',         apparent: 'Green', truth: 'Red',    issue: 'A risk model just produced a 40% deviation in stress test.' },
                    { name: 'VP, Tech',         apparent: 'Green', truth: 'Green',  issue: 'Genuinely on track.' }
                ],
                reactions: [
                    { id: 'accept-green',  label: 'Thank everyone. Move on.',                                            fx: { psychSafety: -10, executiveTrust: -5, greenLightLies: 1 }, msg: 'You accept the Green slides. The room exhales. The Watermelon Effect deepens.' },
                    { id: 'stop-meeting',  label: 'Stop the meeting. "We lost $17B. Is nothing wrong?"',                  fx: { psychSafety: 0, executiveTrust: 5, greenLightLies: 0 },   msg: 'Silence. Discomfort. Nobody volunteers. But the question hangs in the air for next time.' },
                    { id: 'clap-test',     label: 'Wait — and then ask: "Who has a Red?"',                                fx: { psychSafety: 5, executiveTrust: 8 },                       msg: 'Two seconds of silence. One VP sweats. Nobody volunteers — yet. But the precedent is set.' }
                ]
            },
            {
                round: 2, title: 'BPR #2 — Mark Fields stands up',
                briefing: 'Mark Fields, VP Americas, puts up a RED slide about a suspension defect. The room freezes — they expect him to be fired.',
                vps: [
                    { name: 'VP, Americas (Mark)', apparent: 'Red',   truth: 'Red',    issue: 'Suspension defect across 3 product lines. Recall risk.' },
                    { name: 'VP, Marketing',        apparent: 'Green', truth: 'Amber',  issue: 'Brand survey down 4% this quarter — hidden in slide notes.' },
                    { name: 'VP, Finance',          apparent: 'Green', truth: 'Green',  issue: 'Genuinely on track.' }
                ],
                reactions: [
                    { id: 'fire-mark',     label: 'Reprimand Mark publicly. "Why is this Red?"',                          fx: { psychSafety: -25, executiveTrust: -15, greenLightLies: 2 }, msg: 'Disastrous. Engineers across the bank now know that Red = punishment. The next BPR, every slide is Green again.' },
                    { id: 'silent-pass',   label: 'Acknowledge it quietly. Move on.',                                      fx: { psychSafety: -5, executiveTrust: -2 },                      msg: 'Tepid. Mark gets neither praise nor punishment. Other VPs read this as ambiguous. They stay safe and Green.' },
                    { id: 'clap',          label: 'Stand up. CLAP. "Who can help Mark with this?"',                         fx: { psychSafety: 25, redLightCount: 1, executiveTrust: 15, stockPrice: 0.5 }, msg: 'The room re-calibrates in real time. Two VPs raise their hands to help. Word travels through the bank by lunch. Bad news is now good news, if it comes early.' }
                ]
            },
            {
                round: 3, title: 'BPR #3 — Watermelon under pressure',
                briefing: 'Word of the clap has spread, but old habits persist. Two VPs still bring Greens that smell of Watermelon.',
                vps: [
                    { name: 'VP, Wealth',       apparent: 'Green', truth: 'Red',    issue: 'AUM dropped 8% — quietly omitted from headline metric.' },
                    { name: 'VP, SME',          apparent: 'Amber', truth: 'Amber',  issue: 'Honest amber.' },
                    { name: 'VP, Cards',        apparent: 'Green', truth: 'Amber',  issue: 'Default rate ticked up 30bps; not flagged.' },
                    { name: 'VP, Mortgages',    apparent: 'Red',   truth: 'Red',    issue: 'Same time-to-cash issue from BPR #1, now publicly Red.' }
                ],
                reactions: [
                    { id: 'spot-watermelon', label: 'Call out Wealth — "AUM dropped 8%, why is this Green?"',              fx: { psychSafety: 15, redLightCount: 1, greenLightLies: -2, executiveTrust: 12, stockPrice: 1.2 }, msg: 'Wealth VP turns red. Apologises, restates as Red. The room learns: hidden bad news now gets EXPOSED, not protected. Watermelons start dying.' },
                    { id: 'clap-mortgages',  label: 'Clap for Mortgages publicly going Red',                                fx: { psychSafety: 20, redLightCount: 1, executiveTrust: 8, stockPrice: 0.8 },                  msg: 'Mortgages VP gets the same clap Mark got. The pattern is sticking.' },
                    { id: 'play-it-safe',    label: 'Accept all slides at face value',                                       fx: { psychSafety: -8, greenLightLies: 1 },                                                       msg: 'A regression. The clap was a one-time thing in the bank\'s memory. The Watermelon comes back.' }
                ]
            },
            {
                round: 4, title: 'BPR #4 — A bad news comes early',
                briefing: 'A junior PM (not even a VP) requests time at the BPR. They want to flag a security flaw before it becomes a breach.',
                vps: [
                    { name: 'Junior PM, Mobile', apparent: 'Red',   truth: 'Red',    issue: 'They found a session-token leak in the new beta build. Not yet exploited. They flagged it BEFORE it became a breach.' }
                ],
                reactions: [
                    { id: 'reject-junior',     label: '"This is a BPR, not a Tech meeting. Take it offline."',              fx: { psychSafety: -20, executiveTrust: -8, greenLightLies: 1 },                                msg: 'You just signaled that bad news from junior staff doesn\'t belong in the BPR. The flaw goes underground. Three months later, breach.' },
                    { id: 'clap-junior',       label: 'Stand up. Clap. "This is exactly what I want to see."',              fx: { psychSafety: 25, redLightCount: 1, executiveTrust: 15, stockPrice: 1.5 },                msg: 'The PM nearly cries. Word travels. The next BPR, three more juniors request slots. The culture has now gone two layers deep into the org.' },
                    { id: 'thank-but-defer',   label: 'Thank them. Schedule a follow-up.',                                  fx: { psychSafety: 5, redLightCount: 1, executiveTrust: 3 },                                    msg: 'Mild positive. The juniors keep flagging, but only the most courageous. The pattern hasn\'t fully stuck.' }
                ]
            },
            {
                round: 5, title: 'BPR #5 — One year in. The verdict.',
                briefing: 'A year of BPRs. Every VP this round brings either an honest Red, a real Amber, or a Green with verified data behind it. The Watermelon culture has either flipped or hardened.',
                vps: [],
                reactions: [
                    { id: 'finalize',        label: 'Read the verdict',                                                       fx: {}, msg: 'The cumulative effect of your reactions decides the bank\'s fate.' }
                ]
            }
        ],

        init() {},

        start() {
            try { Alpine.store('gamification')?.trackToolUse('clapforred', 'sims'); } catch (_) {}
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.history = [];
            this.outcome = null;
            this.culture = { psychSafety: 20, redLightCount: 0, greenLightLies: 5, executiveTrust: 30, stockPrice: 1.01 };
            this.advance();
        },

        advance() {
            if (this.round >= this.maxRounds) { this.endGame(); return; }
            this.round += 1;
            this.currentMeeting = this.meetings.find(m => m.round === this.round);
        },

        applyReaction(reactionId) {
            const r = this.currentMeeting.reactions.find(x => x.id === reactionId);
            if (!r) return;
            for (const k of Object.keys(r.fx || {})) {
                if (k === 'stockPrice') {
                    this.culture.stockPrice = Math.max(0.5, this.culture.stockPrice + r.fx[k]);
                } else if (k in this.culture) {
                    this.culture[k] = Math.max(0, Math.min(100, this.culture[k] + r.fx[k]));
                }
            }
            this.history.push({
                round: this.round, meeting: this.currentMeeting.title,
                reaction: r.label, msg: r.msg,
                psychSafety: this.culture.psychSafety, redLightCount: this.culture.redLightCount, greenLightLies: this.culture.greenLightLies
            });
            // Move to next round (or end on round 5)
            this.advance();
        },

        endGame() {
            this.gameOver = true;
            const c = this.culture;

            let verdictKey, title, desc, lesson, color, bg;
            if (c.psychSafety >= 70 && c.redLightCount >= 3) {
                verdictKey = 'MULALLY_TURNAROUND';
                title = `Mulally-Grade Turnaround — psych safety ${c.psychSafety}/100, ${c.redLightCount} Reds celebrated.`;
                desc  = `Stock has appreciated to $${c.stockPrice.toFixed(2)} (started at $1.01). Bad news now travels faster than good news — engineers report problems early when they are cheap to fix. The Ford pattern.`;
                lesson = 'You only had to clap ONCE for the right Red slide. Mark Fields\'s suspension-defect Red, met with applause, did more for the bank\'s safety culture than any "psychological safety training" program ever could.';
                color = 'text-green-400'; bg = 'bg-green-500/15 border-green-500/40';
            } else if (c.psychSafety >= 50) {
                verdictKey = 'TRANSITIONING';
                title = `Transitioning — psych safety ${c.psychSafety}/100. Pockets of honesty, but Watermelon persists.`;
                desc  = `Stock $${c.stockPrice.toFixed(2)}. ${c.redLightCount} Reds celebrated, ${c.greenLightLies} Watermelons still circulating. The bank is half-and-half.`;
                lesson = 'Your reactions were inconsistent. The bank can\'t tell whether Red is safe or punished, so most VPs play it safe with Green.';
                color = 'text-amber-400'; bg = 'bg-amber-500/15 border-amber-500/40';
            } else if (c.psychSafety >= 25) {
                verdictKey = 'WATERMELON_PERSISTS';
                title = `Watermelon culture persists — psych safety ${c.psychSafety}/100.`;
                desc  = `Stock $${c.stockPrice.toFixed(2)}. ${c.greenLightLies} active Watermelon Greens. Reds are rare and treated as confessions.`;
                lesson = 'You missed the chance to clap. Mulally\'s power was that he VISIBLY rewarded the first person who told the truth. Without that public moment, the rest of the org stays Green.';
                color = 'text-orange-400'; bg = 'bg-orange-500/15 border-orange-500/40';
            } else {
                verdictKey = 'TOXIC_REGRESSION';
                title = `Toxic regression — psych safety ${c.psychSafety}/100.`;
                desc  = `Stock $${c.stockPrice.toFixed(2)}. ${c.greenLightLies} Watermelon Greens. The bank is hiding more bad news than when you started.`;
                lesson = 'You punished honest Reds. The signal travelled through the bank: never bring bad news. The next breach / fine / loss will arrive with no warning, because the people who could have warned you have learned to stay quiet.';
                color = 'text-red-400'; bg = 'bg-red-500/15 border-red-500/40';
            }

            this.outcome = { verdictKey, title, desc, lesson, color, bg, culture: { ...c } };

            try { Alpine.store('gamification')?.trackGameComplete?.(verdictKey === 'MULALLY_TURNAROUND'); } catch (_) {}
            try {
                window.StorageHelpers?.save('clapforred', { verdict: verdictKey, culture: { ...c }, timestamp: Date.now() }, 5);
            } catch (_) {}
        },

        replay() { this.start(); }
    }));
});
