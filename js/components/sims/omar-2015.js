document.addEventListener('alpine:init', () => {
    Alpine.data('omar2015Component', () => ({
        // Omar 2015 Friction Sim (book Prologue, lines 30-51)
        // Counterpart to the Aria 2030 sim. Player IS Omar — small business owner trying to get a
        // bridge loan before the supplier's 20% discount expires on Friday (5 days away).
        // Each turn the player picks an action; the bank's friction grinds the timeline.
        // Win = funds in account before discount expires. Lose = 23-day "Wet Ink" outcome.

        active: false,
        gameOver: false,
        day: 0,           // 0 = Tuesday afternoon, sitting in traffic; 5 = Friday EOD (discount expires)
        maxDays: 25,      // hard stop
        history: [],
        currentEvent: null,
        outcome: null,
        feedback: null,

        get remainingDiscount() {
            return Math.round(20 * this.state.discountIntactPct / 100);
        },

        // Hidden state — visible to player but each action moves multiple dimensions.
        state: {
            applicationStage: 'NotStarted',   // NotStarted | Submitted | ScanningQueue | RiskQueued | Queried | Approved | Funded
            stress: 30,                        // 0..100, higher = customer rage
            discountIntactPct: 100,            // 100 at start, drops as days pass past Friday
            documentsReady: false,             // brought stamped tax return?
            paperBacklog: 0,                    // # forms still in the bank's "scanning queue"
            riskAnalystAvailable: false,        // false until Day 4 (returning from vacation)
            attemptsLeft: 6                     // # actions allowed before we force a verdict
        },

        // Each event is a scenario the player navigates. Each has 2-3 choices with effects.
        events: [
            {
                id: 'arrive', title: 'Tuesday 2:15 PM — You arrive at the branch',
                desc: 'You took ticket #142. The customer area is crowded. You forgot the stamped tax return from two years ago — it\'s at home, 25 minutes away.',
                choices: [
                    { id: 'wait',  label: 'Wait the 40 minutes anyway',                            fx: { stress: 15, paperBacklog: 1, day: 0, applicationStage: 'NotStarted' }, msg: 'You wait. The relationship manager finally calls you. He sighs: "Mr Omar, I see your application, but you need the stamped tax return. Also the photocopier is jammed. Come back tomorrow."' },
                    { id: 'home',  label: 'Drive home for the tax return, return tomorrow',       fx: { stress: 8,  day: 1, documentsReady: true, applicationStage: 'NotStarted' }, msg: 'You drive home, grab the tax return, and come back the next day. Day 1 lost.' },
                    { id: 'email', label: 'Plead — "Can\'t I email it to you?"',                  fx: { stress: 25, day: 0, applicationStage: 'NotStarted' }, msg: '"No," the manager says. "Policy. Physical copies only." You leave defeated.' }
                ]
            },
            {
                id: 'submit', title: 'Submit the application',
                desc: 'You\'re back with the stamped tax return. The manager begins typing.',
                choices: [
                    { id: 'submit-paper', label: 'Submit paper application (the only option)',     fx: { stress: 5,  day: 1, applicationStage: 'Submitted', paperBacklog: 1 }, msg: 'Application submitted. The manager tells you it goes to the Scanning Queue first. "5 to 7 business days, usually."' },
                    { id: 'ask-manager',  label: 'Ask the branch manager to fast-track it',         fx: { stress: 10, day: 1, applicationStage: 'Submitted', paperBacklog: 1 }, msg: 'The branch manager is friendly but says: "I have no authority to skip the central queue, sir." Application submitted normally.' }
                ]
            },
            {
                id: 'queue', title: 'Your application enters the scanning queue',
                desc: 'You call the branch. The manager says it\'s waiting to be scanned into the central system.',
                choices: [
                    { id: 'wait3',     label: 'Wait patiently',                                    fx: { stress: 8,  day: 1, applicationStage: 'ScanningQueue' }, msg: 'You wait. The discount window is closing.' },
                    { id: 'escalate3', label: 'Drive to the branch and ask in person',            fx: { stress: 15, day: 1, applicationStage: 'ScanningQueue', paperBacklog: -1 }, msg: 'Your physical presence prompts a junior to walk your file to the scanning team. Backlog reduced for you.' },
                    { id: 'rage3',     label: 'Threaten to take your business elsewhere',           fx: { stress: 25, day: 1, applicationStage: 'ScanningQueue' }, msg: 'The manager apologises. The application does not move faster.' }
                ]
            },
            {
                id: 'risk-vacation', title: 'The risk analyst is on leave',
                desc: 'The application reached the Credit Risk Analyst desk. The analyst is on annual leave for one more week.',
                choices: [
                    { id: 'wait-back',   label: 'Wait for the analyst to return',                  fx: { stress: 12, day: 7, riskAnalystAvailable: true, applicationStage: 'RiskQueued' }, msg: 'You wait 7 more days for the analyst to return.' },
                    { id: 'reroute',     label: 'Demand reroute to another analyst',                fx: { stress: 20, day: 3, applicationStage: 'RiskQueued' }, msg: 'After protests, a junior analyst picks it up. Faster, but the junior is less senior — a query is more likely.' },
                    { id: 'manager-call',label: 'Ask the branch manager to call the regional credit head', fx: { stress: 18, day: 4, applicationStage: 'RiskQueued' }, msg: 'The branch manager places one phone call. The application moves to a back-up analyst.' }
                ]
            },
            {
                id: 'query', title: 'The analyst asks for clarification',
                desc: 'The analyst flags a transaction from March that doesn\'t match the tax return. They want clarification — by post.',
                choices: [
                    { id: 'reply-post',  label: 'Reply by post (only option)',                      fx: { stress: 18, day: 7, applicationStage: 'Queried' }, msg: '7 days lost in the post and re-queue.' },
                    { id: 'visit-again', label: 'Drive to the branch and clarify in person',         fx: { stress: 14, day: 3, applicationStage: 'Queried' }, msg: 'You explain the March transaction face-to-face. The branch manager faxes the explanation. 3 days lost.' }
                ]
            },
            {
                id: 'approval', title: 'Your loan is approved',
                desc: 'The loan is approved. Now it must move from approval to funded.',
                choices: [
                    { id: 'wait-fund',   label: 'Wait for funding (2–3 business days)',             fx: { stress: 10, day: 2, applicationStage: 'Funded' }, msg: 'The funds reach your account two days later.' },
                    { id: 'cash-cheque', label: 'Ask for a cashier\'s cheque so you can take it directly to the supplier', fx: { stress: 15, day: 1, applicationStage: 'Funded' }, msg: 'Branch manager prepares a cheque you can hand over today.' }
                ]
            }
        ],

        checkpoint: null,
        restoring: false,
        saveFailed: false,
        init() {
            // Only persist the authored choice IDs. Recompute every effect using the current model.
            try {
                const saved = JSON.parse(localStorage.getItem('book.omar2015.v1'));
                if (!Array.isArray(saved?.choices) || !saved.choices.length || saved.choices.length > this.events.length ||
                    !saved.choices.every((id,i)=>this.events[i].choices.some(c=>c.id===id))) return;
                this.checkpoint = saved;
                if (saved.done) this.resumeVisit();
            } catch { /* An unreadable snapshot must never block starting over. */ }
        },
        saveVisit() {
            if (this.restoring) return;
            const data={choices:this.history.map(r=>r.choiceId),done:this.gameOver,review:Boolean(this.feedback)};
            try {
                if(data.choices.length) localStorage.setItem('book.omar2015.v1',JSON.stringify(data));
                else localStorage.removeItem('book.omar2015.v1');
                this.saveFailed=false;
            } catch { this.saveFailed=true; }
        },
        resumeVisit() {
            const saved=this.checkpoint;
            if(!saved)return;
            this.restoring=true;
            try {
                this.start();
                for (const [index,id] of saved.choices.entries()) {
                    const choice=this.currentEvent.choices.find(c=>c.id===id);
                    if(!choice||this.gameOver)break;
                    this.applyChoice(choice);
                    if (!saved.review || index+1<saved.choices.length) this.nextDecision();
                }
            } finally {this.restoring=false;}
            if(!this.gameOver)this.focusStep();
        },
        focusStep() {
            if(this.restoring)return;
            this.$nextTick(() => {
                const heading = document.querySelector('.omar-sim .omar-step-title');
                if (heading?.getClientRects().length) heading.focus();
            });
        },

        start() {
            this.checkpoint=null;
            if(!this.restoring)try { Alpine.store('gamification')?.trackToolUse('omar2015', 'sims'); } catch (_) {}
            this.active = true;
            this.gameOver = false;
            this.day = 0;
            this.history = [];
            this.outcome = null;
            this.feedback = null;
            this.state = {
                applicationStage: 'NotStarted', stress: 30, discountIntactPct: 100,
                documentsReady: false, paperBacklog: 0, riskAnalystAvailable: false, attemptsLeft: 6
            };
            this.currentEvent = this.events[0];
            this.saveVisit();
            this.focusStep();
        },

        applyChoice(c) {
            if (!this.active || this.gameOver || this.feedback || !this.currentEvent.choices.some(choice => choice.id === c.id)) return;
            const previousStress = this.state.stress;
            const fx = c.fx || {};
            for (const k of Object.keys(fx)) {
                if (k === 'applicationStage') {
                    this.state.applicationStage = fx[k];
                } else if (k === 'day') {
                    this.day += fx[k];
                } else if (typeof this.state[k] === 'number') {
                    this.state[k] = Math.max(0, Math.min(100, this.state[k] + fx[k]));
                } else if (typeof this.state[k] === 'boolean') {
                    this.state[k] = fx[k];
                }
            }
            // Discount erodes after Friday (Day 5)
            if (this.day > 5) {
                const daysLate = this.day - 5;
                this.state.discountIntactPct = Math.max(0, 100 - (daysLate * 10));
            }
            this.state.attemptsLeft -= 1;

            this.history.push({
                day: this.day, eventId: this.currentEvent.id, choiceId:c.id,
                choiceLabel: c.label, msg: c.msg,
                elapsed: fx.day || 0, stressChange: this.state.stress - previousStress,
                stress: this.state.stress, stage: this.state.applicationStage
            });

            // Advance to next event in sequence (or end)
            if (this.state.applicationStage === 'Funded' || this.history.length >= this.events.length || this.day >= this.maxDays || this.state.attemptsLeft <= 0) {
                this.endGame();
            } else {
                this.feedback = this.history[this.history.length - 1];
            }
            this.saveVisit();
            this.focusStep();
        },

        nextDecision() {
            if (!this.feedback || this.gameOver) return;
            this.currentEvent = this.events[this.history.length];
            this.feedback = null;
            this.saveVisit();
            this.focusStep();
        },

        endGame() {
            this.gameOver = true;

            // Outcome verdict
            let verdictKey, verdictTitle, verdictDesc, lesson, color, bg;
            if (this.state.applicationStage === 'Funded' && this.day <= 5) {
                verdictKey = 'BEAT_THE_BANK';
                verdictTitle = 'Outlier Win — funds before Friday.';
                verdictDesc = `You got funded by Day ${this.day}, before the supplier discount expired. This is the rare case the book describes — extraordinary effort by you and the branch manager. Required ${6 - this.state.attemptsLeft} branch visits, stress level ${this.state.stress}/100. Most customers don\'t have the time, language, or relationships to navigate this gauntlet.`;
                lesson = 'The system rewards outlier effort, not normal customers. The book\'s point: "It served Omar, but it failed him" — even the win exposes how broken the design is.';
                color = 'text-amber-400'; bg = 'bg-amber-500/15 border-amber-500/40';
            } else if (this.state.applicationStage === 'Funded' && this.day <= 14) {
                verdictKey = 'TYPICAL_OUTCOME';
                verdictTitle = 'Typical Outcome — late but funded.';
                verdictDesc = `Day ${this.day}. The supplier\'s discount has eroded to ${this.state.discountIntactPct}% intact. You got the cash, but Omar\'s 20% discount has compressed to ${Math.max(0, 20 * (this.state.discountIntactPct / 100)).toFixed(1)}%. The bank "served" you but failed you.`;
                lesson = 'The bank approved the loan. Each day spent in its queues reduced the value of that approval to Omar.';
                color = 'text-orange-400'; bg = 'bg-orange-500/15 border-orange-500/40';
            } else if (this.state.applicationStage === 'Funded') {
                verdictKey = 'OMAR_OUTCOME';
                verdictTitle = 'Funded on day ' + this.day + ' · discount expired';
                verdictDesc = `Day ${this.day}. The supplier\'s 20% discount is gone (${this.state.discountIntactPct}% intact). You pay full price. This is verbatim the book\'s prologue.`;
                lesson = 'A fintech with API-driven instant credit could have funded this in 4 minutes. The bank\'s legacy process — paper, scanning queue, vacation-coupled risk analyst, postal queries — costs Omar 20% of his order regardless of his creditworthiness.';
                color = 'text-red-400'; bg = 'bg-red-500/15 border-red-500/40';
            } else {
                verdictKey = 'NEVER_FUNDED';
                verdictTitle = 'Never Funded — out of attempts.';
                verdictDesc = `Day ${this.day}. The application is still stuck in stage "${this.state.applicationStage}". You ran out of patience or branch visits.`;
                lesson = 'In the worst case, the customer abandons the application entirely. The bank doesn\'t even know it lost a loyal customer.';
                color = 'text-red-500'; bg = 'bg-red-600/20 border-red-600/50';
            }

            // Compare to fintech alternative
            const fintechMinutes  = 4;
            const omarMinutesLost = this.day * 24 * 60;
            const speedMultiplier = Math.round(omarMinutesLost / fintechMinutes);

            this.outcome = {
                verdictKey, verdictTitle, verdictDesc, lesson, color, bg,
                day: this.day, stress: this.state.stress, discountIntactPct: this.state.discountIntactPct,
                fintechMinutes, omarMinutesLost, speedMultiplier
            };

            if(this.restoring)return;
            try {
                const profile = Alpine.store('gamification');
                profile?.trackGameComplete?.(verdictKey === 'BEAT_THE_BANK');
                profile?.recordSimulation?.('omar2015');
            } catch (_) {}
            try {
                window.StorageHelpers?.save('omar2015', {
                    day: this.day, verdict: verdictKey, stress: this.state.stress,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        replay() {
            this.start();
        }
    }));
});
