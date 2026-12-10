document.addEventListener('alpine:init', () => {
    const lessons = [
        {
            term: 'Idempotency', pronounce: 'eye-dem-po-ten-see',
            definition: 'Repeating a request has the same effect as making it once.',
            analogy: 'Pressing the lift button five times still calls one lift.',
            impact: 'A customer can retry a payment after a timeout without being charged twice.',
            quiz: { q: 'The app retries the same payment with the same idempotency key. How many charges should settle?', options: ['One charge', 'One per retry', 'Zero charges'], correct: 0,
                why: 'The payments service recognises the key and returns the existing payment outcome.' }
        }, {
            term: 'Lead time', pronounce: 'leed time',
            definition: 'The elapsed time between a request and delivery of the finished work.',
            analogy: 'For a customer ordering a debit card, the clock includes time spent waiting for approvals.',
            impact: 'A fast team can still keep customers waiting when work spends days in queues.',
            quiz: { q: 'A request waits four days, then takes one day to deliver. What is its lead time?', options: ['One day', 'Four days', 'Five days'], correct: 2,
                why: 'Lead time includes both the four days of waiting and the day spent doing the work.' }
        }, {
            term: 'Data lineage', pronounce: 'day-ta lin-ee-ij',
            definition: 'A record of where data came from and how it changed on the way to a report.',
            analogy: 'A receipt trail lets you follow a final balance back to the original transactions.',
            impact: 'Finance can investigate a surprising figure by checking its source and transformations.',
            quiz: { q: 'Which would help you explain a change in a liquidity report?', options: ['The report’s file size', 'Its sources and calculation steps', 'Its number of readers'], correct: 1,
                why: 'Lineage identifies the source records and transformations behind the reported figure.' }
        }, {
            term: 'Service-level objective', pronounce: 'ess-el-oh',
            definition: 'A measurable target for the service a user should receive over a defined period.',
            analogy: 'A branch might aim to serve 95 out of every 100 visitors within ten minutes.',
            impact: 'A team can compare actual customer experience with a target and decide when reliability needs attention.',
            quiz: { q: 'Which target can a mobile banking team measure?', options: ['Make logins feel fast', 'Be the best app', 'Complete 99% of logins within two seconds this month'], correct: 2,
                why: 'The target identifies the event, the required performance, a threshold and the measurement period.' }
        }, {
            term: 'Work in progress', pronounce: 'work in prog-ress',
            definition: 'Items a team has started and has yet to finish.',
            analogy: 'Loan files under review occupy desks even while reviewers wait for documents.',
            impact: 'Limiting open work can reveal bottlenecks and help a team finish existing requests.',
            quiz: { q: 'Which item counts as work in progress?', options: ['An idea in the backlog', 'An application awaiting approval after review began', 'A closed application'], correct: 1,
                why: 'The application has entered the process and is still unfinished, even while it waits.' }
        }, {
            term: 'Reconciliation', pronounce: 'rek-on-sil-ee-ay-shun',
            definition: 'Comparing records from separate sources and investigating the differences.',
            analogy: 'Matching a receipt to a bank statement helps explain where the money went.',
            impact: 'A payments team can find missing or duplicated postings before they distort balances.',
            quiz: { q: 'A processor reports 100 settlements and the ledger shows 99. What comes next?', options: ['Trace the unmatched settlement', 'Change the total to 100', 'Ignore the difference'], correct: 0,
                why: 'Matching individual records identifies the exception so its cause can be checked.' }
        }, {
            term: 'Feature flag', pronounce: 'fee-cher flag',
            definition: 'A switch that controls who can use a feature that has already been deployed.',
            analogy: 'A branch can install a new kiosk before opening it to a small pilot group.',
            impact: 'Teams can trial a change with a limited audience and switch it off if problems emerge.',
            quiz: { q: 'A new onboarding screen is live for a pilot group. What can its feature flag control?', options: ['The pilot’s feedback', 'Which users see the screen', 'The network speed'], correct: 1,
                why: 'The flag controls exposure to the deployed screen, so the pilot audience can be changed independently.' }
        }
    ];
    const storageKey = 'bilingual_feed_v3';
    function readSaved() {
        try { return JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { return {}; }
    }

    Alpine.data('dailyFeedComponent', () => ({
        currentLesson: lessons[new Date().getDay()],
        day: '', streak: 0, fluencyScore: 0, history: [], lastCompletedDate: null,
        lastDecayDate: null, quizState: 'pending', lastChoice: null,
        scoreChange: null, notificationPermission: 'unsupported', notificationMessage: '',

        init() {
            this.loadToday();
            this.$watch('currentTab', (tab) => { if (tab === 'feed') this.loadToday(); });
            this.notificationPermission = window.Notification?.permission || 'unsupported';
            if (this.notificationPermission === 'granted' && new Date().getHours() >= 9 &&
                this.lastCompletedDate !== this.day && localStorage.getItem('last_notify_date') !== this.day) {
                try {
                    new Notification('Daily Insight', { body: this.currentLesson.term, tag: 'daily-insight' });
                    localStorage.setItem('last_notify_date', this.day);
                } catch { /* Some mobile browsers only support service-worker notifications. */ }
            }
        },

        loadToday() {
            const now = new Date();
            const saved = readSaved();
            this.day = now.toDateString();
            this.currentLesson = lessons[now.getDay()];
            this.history = Array.isArray(saved.history) ? saved.history : [];
            this.fluencyScore = Number(saved.fluencyScore) || 0;
            this.streak = Number(saved.streak) || 0;
            this.lastCompletedDate = saved.lastCompletedDate;
            this.lastDecayDate = saved.lastDecayDate;
            const today = this.history.filter(entry => new Date(entry.date).toDateString() === this.day);
            // Show the original term when resuming an attempt from the previous edition.
            if (today.length) this.currentLesson = lessons.find(lesson => lesson.term === today[0].term) || this.currentLesson;
            const last = today[today.length - 1];
            this.quizState = this.lastCompletedDate === this.day ? 'correct' : last?.result === 'loss' ? 'wrong' : 'pending';
            this.lastChoice = last?.choice ?? null;
            this.scoreChange = last?.delta ?? null;

            const yesterday = new Date(now);
            yesterday.setDate(now.getDate() - 1);
            if (this.lastCompletedDate && this.lastCompletedDate !== this.day && this.lastCompletedDate !== yesterday.toDateString() && this.lastDecayDate !== this.day) {
                this.streak = 0;
                this.fluencyScore = Math.floor(this.fluencyScore * 0.95);
                this.lastDecayDate = this.day;
                this.saveState();
            }
        },

        submitAnswer(index) {
            if (new Date().toDateString() !== this.day) { this.loadToday(); return; }
            if (this.quizState !== 'pending') return;
            this.loadToday();
            if (this.quizState === 'correct') return;
            const alreadyTried = this.quizState === 'wrong';
            const correct = index === this.currentLesson.quiz.correct;
            this.quizState = correct ? 'correct' : 'wrong';
            this.lastChoice = index;
            const previous = this.fluencyScore;
            if (correct) {
                this.fluencyScore += 10 + Math.round(Math.log(this.streak + 1) * 5);
                this.streak++;
                this.lastCompletedDate = this.day;
            } else if (!alreadyTried) {
                this.fluencyScore = Math.max(0, this.fluencyScore - 15);
            }
            this.scoreChange = this.fluencyScore - previous;
            const attempt = { date: new Date().toISOString(), term: this.currentLesson.term, result: correct ? 'win' : 'loss', choice: index, delta: this.scoreChange };
            if (correct || !alreadyTried) {
                this.history.push(attempt);
                Alpine.store('gamification')?.trackQuizComplete(Math.round(this.fluencyScore / 10));
                if (this.fluencyScore >= 300) Alpine.store('gamification')?.trackFluencyReached();
            } else {
                this.history[this.history.length - 1] = attempt;
            }
            this.saveState();
            this.$nextTick(() => this.$refs.answerFeedback?.focus());
        },

        retry() {
            this.quizState = 'pending';
            this.$nextTick(() => this.$refs.choices?.querySelector('button')?.focus());
        },

        get fluencyLevel() {
            const score = this.fluencyScore;
            return score < 100 ? 'Novice' : score < 300 ? 'Apprentice' : score < 600 ? 'Fluent' : 'Native Speaker';
        },

        async requestNotify() {
            try {
                this.notificationPermission = await Notification.requestPermission();
                this.notificationMessage = this.notificationPermission === 'granted' ? 'Reminders are enabled when this page is open.' : 'You can return here for a new lesson each day.';
            } catch { this.notificationMessage = 'This browser cannot display reminders.'; }
        },

        saveState() {
            localStorage.setItem(storageKey, JSON.stringify({ ...readSaved(), streak: this.streak, lastCompletedDate: this.lastCompletedDate,
                lastDecayDate: this.lastDecayDate, history: this.history, fluencyScore: this.fluencyScore }));
        },

        generateDeepDivePrompt() {
            return 'Explain ' + this.currentLesson.term + ' to a banking executive. Use a customer example, suggest one metric and give me a question to ask my team.';
        }
    }));
});
