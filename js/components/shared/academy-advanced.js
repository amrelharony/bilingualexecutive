document.addEventListener('alpine:init', () => {

    const STORAGE_KEYS = {
        SPACED_REP: 'bilingual_spaced_rep',
        NOTES: 'bilingual_chapter_notes',
        BOOKMARKS: 'bilingual_bookmarks',
        ACTIVITY: 'bilingual_activity_log',
        QUIZ_SCORES: 'bilingual_quiz_scores',
        QUIZ_DRAFT: 'bilingual_quiz_draft_v1_',
        ANALYTICS: 'bilingual_analytics',
    };

    function loadJSON(key, fallback = {}) {
        try { return JSON.parse(localStorage.getItem(key)) || fallback; }
        catch { return fallback; }
    }

    function saveJSON(key, data) {
        try { localStorage.setItem(key, JSON.stringify(data)); return true; }
        catch { return false; }
    }

    function localDateKey(d) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function todayKey() { return localDateKey(new Date()); }

    // Native shaping handles Arabic joining and mixed-direction names where
    // the built-in PDF fonts cannot. Keep standard Latin lines selectable.
    const needsShaping = text => /[^\x20-\x7e]/.test(text);
    function shapedText(size, bold = false) {
        const scale = 10; // pixels per millimetre
        const px = size * 25.4 / 72 * scale;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const font = (bold ? 'bold ' : '') + px + 'px Arial, sans-serif';
        ctx.font = font;
        const width = text => ctx.measureText(text).width / scale;
        function wrap(text, maxWidth) {
            const lines = [];
            let line = '';
            for (const word of text.split(/(\s+)/)) {
                if (line && width(line + word) > maxWidth) {
                    lines.push(line.trimEnd());
                    line = '';
                }
                if (width(word) > maxWidth) {
                    for (const letter of word) {
                        if (width(line + letter) > maxWidth) {
                            lines.push(line);
                            line = '';
                        }
                        line += letter;
                    }
                } else if (line || word.trim()) line += word;
            }
            lines.push(line.trimEnd());
            return lines;
        }
        function draw(doc, text, x, baseline, align, color) {
            if (!text.trim()) return;
            canvas.width = Math.ceil(width(text) * scale + px);
            canvas.height = Math.ceil(px * 2);
            ctx.font = font;
            ctx.direction = /^[^\p{Letter}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(text) ? 'rtl' : 'ltr';
            ctx.textAlign = 'center';
            ctx.fillStyle = color;
            ctx.fillText(text, canvas.width / 2, px * 1.3);
            const w = canvas.width / scale;
            const left = align === 'center' ? x - w / 2 :
                (ctx.direction === 'rtl' ? x - w + px / (2 * scale) : x - px / (2 * scale));
            doc.addImage(canvas, 'PNG', left, baseline - px * 1.3 / scale, w, canvas.height / scale, undefined, 'FAST');
        }
        return { width, wrap, draw };
    }
    // The 90-day playbook in app.js prints team names the same way.
    window.PdfText = Object.freeze({ needsShaping, shapedText });

    // ──────────────────────────────────────────────────────
    //  ALPINE STORE: academy
    // ──────────────────────────────────────────────────────
    Alpine.store('academy', {

        // A reader overlay gets one browser Back entry. Native dialogs provide
        // focus isolation and restore the opener even when dismissed by Escape.
        showDialog(dialog, active) {
            if (active && !dialog.open) {
                if (history.state?.bookOverlay !== dialog.id) {
                    history.pushState({ ...history.state, bookOverlay: dialog.id }, '');
                }
                dialog.showModal();
                dialog.querySelector('.study-body')?.scrollTo(0, 0);
            } else if (!active && dialog.open) {
                dialog.close();
                if (history.state?.bookOverlay === dialog.id) history.back();
            }
        },

        recent: loadJSON('bilingual_academy_recent', { opened: [], next: null }),
        chapterVisit(id, next = id) {
            const opened = [...new Set([id, ...loadJSON('bilingual_academy_recent', this.recent).opened])];
            this.recent = { opened, next };
            saveJSON('bilingual_academy_recent', this.recent);
        },
        recommended(vip) {
            const active = this._allChapters().filter(c => c.status === 'active' && (!c.vip || vip));
            const chapter = active.find(c => c.id === this.recent.next)
                || active.find(c => this.recent.opened.includes(c.id)) || active[0];
            return chapter ? [chapter] : [];
        },
        bookmarksOnly: false,
        // ── Panel toggle (only one open at a time) ─────────
        togglePanel(name) {
            if (name === 'search') { this.toggleSearch(); return; }
            const panels = ['analyticsOpen', 'knowledgeGraphOpen', 'heatmapOpen'];
            const isOpening = !this[name];
            panels.forEach(p => { if (p !== name) this[p] = false; });
            this.search.active = false;
            this[name] = isOpening;
            if (name === 'analyticsOpen' && isOpening) {
                setTimeout(() => { if (this.analyticsOpen) this.renderAnalyticsCharts(); }, 200);
            }
            if (name === 'heatmapOpen' && isOpening) {
                this.activityDay = todayKey();
                Alpine.nextTick(() => requestAnimationFrame(() => {
                    const strip = document.getElementById('academy-weeks');
                    if (strip) strip.scrollLeft = strip.scrollWidth;
                }));
            }
        },

        toggleSearch() {
            const opening = !this.search.active;
            if (opening) {
                this.analyticsOpen = false;
                this.knowledgeGraphOpen = false;
                this.heatmapOpen = false;
            }
            this.search.active = opening;
        },

        get anyPanelOpen() {
            return this.analyticsOpen || this.knowledgeGraphOpen || this.heatmapOpen || this.search.active;
        },

        // ── Feature 1: Analytics Dashboard ──────────────────
        analyticsOpen: false,
        analyticsCharts: {},
        bookmarkWarning: '',
        progressWarning: '',
        gradeWarning: '',
        _chapterClock: null,

        startChapterClock(id) {
            if (this._chapterClock?.id === id) return;
            this.stopChapterClock();
            const now = Date.now();
            this._chapterClock = { id, last: document.hidden ? 0 : now, activeUntil: now + 90000, elapsed: 0,
                interval: setInterval(() => this.flushChapterTime(), 15000) };
        },
        flushChapterTime() {
            const clock = this._chapterClock;
            if (!clock) return;
            const now = Date.now();
            // Listening to a lesson is study time even without pointer activity.
            if (clock.last && !document.hidden && (document.querySelector('#chapter-detail audio')?.paused === false ||
                    Alpine.$data(document.querySelector('.app-shell')).acPlaying)) {
                clock.activeUntil = now + 90000;
            }
            if (clock.last) clock.elapsed += Math.max(0, Math.min(now, clock.activeUntil) - clock.last);
            clock.last = document.hidden ? 0 : now;
            const seconds = Math.floor(clock.elapsed / 1000);
            if (seconds && this.trackTimeSpent(clock.id, seconds)) clock.elapsed -= seconds * 1000;
        },
        stopChapterClock() {
            if (!this._chapterClock) return;
            clearInterval(this._chapterClock.interval);
            this.flushChapterTime();
            this._chapterClock = null;
        },

        get completionRate() {
            const all = this._allChapters();
            if (!all.length) return 0;
            return Math.round(all.filter(c => c.status === 'completed').length / all.length * 100);
        },
        get completedCount() { return this._allChapters().filter(c => c.status === 'completed').length; },
        get totalChapters() { return this._allChapters().length; },

        getTimeSpent() { return loadJSON(STORAGE_KEYS.ANALYTICS, { timePerChapter: {} }).timePerChapter; },
        quizScores: loadJSON(STORAGE_KEYS.QUIZ_SCORES, {}),
        getQuizScores() { return this.quizScores; },

        trackTimeSpent(chapterId, seconds) {
            const data = loadJSON(STORAGE_KEYS.ANALYTICS, { timePerChapter: {} });
            data.timePerChapter[chapterId] = (data.timePerChapter[chapterId] || 0) + seconds;
            return saveJSON(STORAGE_KEYS.ANALYTICS, data);
        },

        renderAnalyticsCharts() {
            if (!this.analyticsOpen) return;
            clearTimeout(this._redraw);
            this._redraw = setTimeout(() => {
                if (!this.analyticsOpen) return;
                const { chartGridColor, chartLabelColor } = window.ChartHelpers;
                // Completion Donut
                const donutEl = document.getElementById('analyticsDonut');
                if (donutEl) {
                    if (this.analyticsCharts.donut) this.analyticsCharts.donut.destroy();
                    const completed = this.completedCount;
                    const remaining = this.totalChapters - completed;
                    this.analyticsCharts.donut = window.ChartHelpers.mount(donutEl, {
                        type: 'doughnut',
                        data: {
                            labels: ['Completed', 'Remaining'],
                            datasets: [{ data: [completed, remaining], backgroundColor: ['#4ade80', '#334155'], borderWidth: 0 }]
                        },
                        options: { responsive: true, plugins: { legend: { labels: { color: chartLabelColor, font: { size: 12 } } } }, cutout: '70%' }
                    });
                }

                // Time Bar Chart
                const barEl = document.getElementById('analyticsTimeBar');
                if (barEl) {
                    if (this.analyticsCharts.bar) this.analyticsCharts.bar.destroy();
                    const time = this.getTimeSpent();
                    const labels = Array.from({ length: 10 }, (_, i) => `Ch ${i + 1}`);
                    const values = labels.map((_, i) => Math.round((time[i + 1] || 0) / 60));
                    this.analyticsCharts.bar = window.ChartHelpers.mount(barEl, {
                        type: 'bar',
                        data: { labels, datasets: [{ label: 'Minutes', data: values, backgroundColor: '#4ade80', borderRadius: 4 }] },
                        options: { responsive: true, scales: { y: { grid: { color: chartGridColor }, ticks: { color: chartLabelColor, precision: 0 } }, x: { grid: { display: false }, ticks: { color: chartLabelColor, font: { size: 11 } } } }, plugins: { legend: { display: false } } }
                    });
                }

            }, 100);
        },

        // ── Feature 2: Spaced Repetition (SM-2) ────────────
        spacedRep: { cards: {} },

        getCardState(chapterId, cardIdx) {
            const cards = loadJSON(STORAGE_KEYS.SPACED_REP, {});
            const key = `${chapterId}_${cardIdx}`;
            return cards[key] || { ease: 2.5, interval: 1, repetitions: 0, nextReview: todayKey(), status: 'new' };
        },

        gradeFlashcard(chapterId, cardIdx, grade) {
            const cards = loadJSON(STORAGE_KEYS.SPACED_REP, {});
            const key = `${chapterId}_${cardIdx}`;
            const card = cards[key] || { ease: 2.5, interval: 1, repetitions: 0, nextReview: todayKey(), status: 'new' };

            if (grade >= 3) {
                if (card.repetitions === 0) card.interval = 1;
                else if (card.repetitions === 1) card.interval = 6;
                else card.interval = Math.round(card.interval * card.ease);
                card.repetitions++;
                card.status = card.repetitions >= 5 ? 'mastered' : 'review';
            } else {
                card.repetitions = 0;
                card.interval = 1;
                card.status = 'learning';
            }

            card.ease = Math.max(1.3, card.ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
            const next = new Date();
            next.setDate(next.getDate() + card.interval);
            card.nextReview = localDateKey(next);
            card.lastGrade = grade;

            cards[key] = card;
            this.gradeWarning = '';
            if (!saveJSON(STORAGE_KEYS.SPACED_REP, cards)) {
                this.gradeWarning = 'Grade not saved. Free up browser storage and choose your grade again.';
                return false;
            }
            this.logActivity('flashcard_review');
            return true;
        },

        dueCards(chapterId, deckLength) {
            const cards = loadJSON(STORAGE_KEYS.SPACED_REP, {});
            const today = todayKey(), due = [];
            for (let i = 0; i < deckLength; i++) {
                const card = cards[chapterId + '_' + i];
                if (!card || card.status === 'learning' || card.nextReview <= today) due.push(i);
            }
            return due;
        },

        getDueCount(chapterId, deckLength) {
            return this.dueCards(chapterId, deckLength).length;
        },

        getRetentionStats(chapterId, deckLength) {
            const cards = loadJSON(STORAGE_KEYS.SPACED_REP, {});
            let mastered = 0, learning = 0, newCount = 0;
            for (let i = 0; i < deckLength; i++) {
                const c = cards[`${chapterId}_${i}`];
                if (!c || c.status === 'new') newCount++;
                else if (c.status === 'mastered') mastered++;
                else learning++;
            }
            return { mastered, learning, new: newCount, total: deckLength };
        },

        // ── Feature 3: Chapter Quizzes ──────────────────────
        quiz: { active: false, chapterId: null, currentQ: 0, answers: [], score: null, passed: null, answered: false, selectedIdx: null },

        quizData: {
            1: [
                { q: "What illustrates the “Fintech Tsunami”?",
                  opts: ["Two banks merge their retail and business operations","One bank standardizes every branch on the same software","Specialists win payments, loans and savings separately","A lender sells more services through its existing branches"],
                  ids: ["e37fcc11db","b6a078a795","6e1b67c7d6","84791ac41a"], correct: 2,
                  explain: "A specialist can win one service at a time. Customers can assemble their own bundle across providers." },
                { q: "A new entrant subsidizes everyday payments. What strategic benefit could justify the cost?",
                  opts: ["Raising the margin on each current payment","Acquiring customers for other services","Reducing the number of active accounts","Increasing the yield of its existing loan book"],
                  ids: ["754d98843b","8962e67e49","c36aa4509a","229b1631bc"], correct: 1,
                  explain: "Lower payment fees can attract frequent use and create an opening to offer other products." },
                { q: "A customer stays because moving salary payments and direct debits is difficult. What explains this retention?",
                  opts: ["Trust built through consistent service","A reward for holding several products","Preference for face-to-face banking","Switching friction, or “lazy loyalty”"],
                  ids: ["37968526aa","a65eb66119","5e5d624267","36a816993c"], correct: 3,
                  explain: "The customer is avoiding the effort of moving. Easier account switching may expose underlying dissatisfaction." },
                { q: "Which model faces the most direct challenge when customers choose a different specialist for each need?",
                  opts: ["A universal bank selling a full bundle","A lender focused on one kind of loan","A platform that compares multiple providers","A payments specialist with low fees"],
                  ids: ["3ecd966001","bc8727cd4a","d066eafb07","00e7941bb2"], correct: 0,
                  explain: "The universal bank depends on keeping several services together in one customer relationship." },
                { q: "A bank settles transactions while another company owns the app and sets the customer experience. What risk does the bank face?",
                  opts: ["Relying too heavily on branch referrals","Making too many direct sales online","Competing with its own premium card","Becoming an interchangeable utility"],
                  ids: ["c3ee341b94","47b0c10458","96da04230d","7fd9b7337a"], correct: 3,
                  explain: "The bank supplies essential infrastructure while the platform controls the relationship. The book calls this the “Dumb Pipe” risk." }
            ],
            2: [
                { q: "A lender needs verified customer data held in another division. Which action reflects the book’s view of data as water?",
                  opts: ["Copy the records into a private spreadsheet","Keep the records within the original team","Provide a governed feed for approved uses","Create a second customer register in lending"],
                  ids: ["9b065e3c92","58abddfec8","de6a32a1d3","7a2a3cab41"], correct: 2,
                  explain: "Value comes from helping data flow safely to the people who can use it." },
                { q: "Which observation best identifies a data swamp?",
                  opts: ["Teams cannot establish a dataset’s origin or quality","Data arrives from several different source systems","Analysts retain raw files for future investigations","Storage has expanded faster than the customer base"],
                  ids: ["f6e857d16f","d9ea7cf691","2a276c4f19","f40ef92553"], correct: 0,
                  explain: "Without ownership, provenance and quality controls, a large data lake becomes difficult to trust." },
                { q: "Which design gives each business domain responsibility for its published data?",
                  opts: ["A shared warehouse run by a reporting team","A data mesh with domain-owned products","A central archive organized by source","A single analytics team handling every request"],
                  ids: ["ce18bab159","4cf2d7c3d2","f61856cdd1","868179fd0f"], correct: 1,
                  explain: "A data mesh gives domains ownership while shared standards make products usable across teams." },
                { q: "Every change to a bank’s warehouse must go through one specialist team. Which risk grows as more teams need changes?",
                  opts: ["Domains release incompatible updates independently","Requests queue behind one shared dependency","Data owners negotiate too many bilateral contracts","Analysts deploy changes without central oversight"],
                  ids: ["f4db8f33a4","669dc23cf0","bca1587651","c3e75fdff5"], correct: 1,
                  explain: "A single team becomes a bottleneck. Its capacity limits the delivery speed of every consumer." },
                { q: "What would a lending team do if it treated its data as a product?",
                  opts: ["Ask consumers to reconcile differences after delivery","Transfer loan files to IT and close the delivery ticket","Provide a one-time extract to each reporting analyst","Publish loan data with a named owner and quality targets"],
                  ids: ["d9849470ca","c439555161","149b7217c9","4a9e803faf"], correct: 3,
                  explain: "Product ownership includes serving users, maintaining quality and resolving issues after publication." }
            ],
            3: [
                { q: "What is an example of cultural debt?",
                  opts: ["An old platform needs a costly version upgrade","A business unit has borrowed against next year’s budget","Teams routinely hide delays because bad news draws blame","A project has postponed a set of integration tests"],
                  ids: ["c234d42e4b","e23911c32b","51a715e612","e057f43f53"], correct: 2,
                  explain: "Repeated behaviors such as hiding problems can accumulate and make future change harder." },
                { q: "Which status update fits a “Watermelon Report”?",
                  opts: ["Red dashboard with a published recovery plan","Amber dashboard awaiting customer validation","Green dashboard after independent acceptance","Green dashboard despite a failed end-to-end test"],
                  ids: ["2846ccd23a","3e5bbdd6a1","cfb5292085","b405409251"], correct: 3,
                  explain: "The outside looks healthy while the underlying work is in trouble. Ask to see a working transaction." },
                { q: "Which response makes it less likely that a team will report the next near miss?",
                  opts: ["Rank the people involved publicly by blame","Review the sequence of events with the team","Offer a confidential route for reporting risks","Assign an owner to improve the failed control"],
                  ids: ["5caf78189a","2371a632f2","c739a51afb","383bcf3fff"], correct: 0,
                  explain: "Punishment makes early disclosure personally risky and can delay the next warning." },
                { q: "What is the HiPPO effect?",
                  opts: ["The group favors the forecast with the largest benefit","Risk approval takes longer than implementation","Teams copy the most successful competitor’s strategy","The highest-paid person’s view overrides the evidence"],
                  ids: ["245e3bb761","a289b454f7","ebf86e2fd5","46a657d8de"], correct: 3,
                  explain: "Seniority can outweigh evidence in a discussion, especially when junior staff feel unsafe challenging it." },
                { q: "Two executives disagree about why customers abandon a form. What is the most useful next step?",
                  opts: ["Adopt the view of the executive who owns the budget","Observe drop-offs and test a specific explanation","Average the two executives’ abandonment forecasts","Ask the steering committee to vote on the cause"],
                  ids: ["a0be2f83a0","8091162263","a8869a5f42","cda97bd35b"], correct: 1,
                  explain: "Observed customer behavior gives the team a way to test competing explanations." }
            ],
            4: [
                { q: "New customer evidence contradicts the delivery plan. How does an empirical team respond?",
                  opts: ["Protect the forecast until the entire release ships","Record the exception for the annual planning cycle","Inspect the evidence and adapt its next experiment","Adjust the status report to reflect planned progress"],
                  ids: ["eb69523397","04b64d0e90","e109083c05","4b393181dc"], correct: 2,
                  explain: "An empirical team uses observed outcomes to decide what to try next." },
                { q: "Which demonstration would have exposed the Sterling Bank team’s problem?",
                  opts: ["A report of accepted user stories","A walkthrough of the approved prototype","A customer transaction running end to end","A graph of sprint velocity over time"],
                  ids: ["030fc1c6bd","0739cda6bd","a0b688a5b1","5c1bc8510d"], correct: 2,
                  explain: "The team had completed sprints while its feature still could not process a real transaction." },
                { q: "Which change improves the Definition of Done for a regulated feature?",
                  opts: ["Ask the owner to book a review after handover","Require evidence of relevant security and compliance checks","Record testing as a separate future backlog item","Set a target number of tests for each development team"],
                  ids: ["dd3c594013","025cb4e731","471b4ca3cd","9e82260871"], correct: 1,
                  explain: "A shared definition lets the team verify the controls before declaring an increment complete." },
                { q: "Which signal points to Zombie Scrum?",
                  opts: ["Customers challenge the team during a review","A team drops a feature after an unsuccessful trial","Developers and compliance officers plan together","The plan stays fixed despite contrary evidence at reviews"],
                  ids: ["c1c299112a","71bfa6b493","ac0fcf81df","5806c9d14a"], correct: 3,
                  explain: "Ceremonies have little value when the team cannot act on what it learns." },
                { q: "A developer spots a risk hours before a demo. What makes early disclosure more likely?",
                  opts: ["A leader who thanks people for flagging risks","An individual ranking based on defect counts","A larger dashboard showing delivery dates","A promise that no milestones will move"],
                  ids: ["dfb91b1894","1664775af5","ac2b26bc96","3f737ccbdc"], correct: 0,
                  explain: "Psychological safety makes it easier to raise a risk while there is still time to respond." }
            ],
            5: [
                { q: "What does governance as code look like in a deployment pipeline?",
                  opts: ["A shared folder stores the latest policy documents","A ticket reminds a manager to review each release","A dashboard records the dates of committee meetings","A test blocks a release that violates an approved rule"],
                  ids: ["4a30734d6f","c4beab4c73","f606199149","f4231ec9c0"], correct: 3,
                  explain: "An executable check applies the policy consistently and produces evidence for each release." },
                { q: "Which part of a release process is acting as a manual gatekeeper?",
                  opts: ["A tool that records the results of automated checks","A service that verifies encryption for each build","A committee that approves each routine deployment","A team that updates the policy when regulations change"],
                  ids: ["d3b3ac243d","a9d5d4fa40","d6ef8856d8","a3d4b8a0f4"], correct: 2,
                  explain: "A queue for routine human approval can delay every deployment, including low-risk changes." },
                { q: "How can a bank replace repetitive approvals without weakening control?",
                  opts: ["Automate standard checks and escalate exceptions","Combine all approvals into one monthly meeting","Increase the number of forms submitted per change","Rotate reviewers between business units each week"],
                  ids: ["8bb275b071","1d91a673a1","2dd3d4be6c","17ce557373"], correct: 0,
                  explain: "Automated guardrails handle routine cases. Exceptions still reach people who can assess them." },
                { q: "What would give an auditor the clearest evidence that a deployment met a specific control?",
                  opts: ["A screenshot of a policy from the intranet","A dated test result tied to that release and rule","An attendance list for compliance training","A copy of the team’s annual risk assessment"],
                  ids: ["8e1dde07b1","ba2c910649","14985e2b11","991c769aec"], correct: 1,
                  explain: "Release-specific evidence links a control to the change it evaluated." },
                { q: "Where should a repeatable software policy check run to catch problems early?",
                  opts: ["In the month-end operating review","In the delivery pipeline on each relevant change","During the annual audit of the portfolio","After customers report production incidents"],
                  ids: ["2f546026dc","049b05aa6c","dc3e1e9014","c15d875c78"], correct: 1,
                  explain: "Testing during delivery catches a violation while the change is still in the team’s hands." }
            ],
            6: [
                { q: "What changes when a bank moves from a project team to a product team?",
                  opts: ["The team stays responsible for outcomes after launch","The team hands over ownership once the budget ends","A new team handles every subsequent release","Delivery ends when the original scope is accepted"],
                  ids: ["d94b30c002","b9b8d6e44f","9e2aaf2090","460ece04db"], correct: 0,
                  explain: "Product teams stay with a customer problem and learn from the results of each release." },
                { q: "What does funding a team mean in practice?",
                  opts: ["Approve a new staffing request for every feature","Disband the team and bid out the next phase","Invest in continuing capacity around a customer outcome","Allocate all funds against a fixed list of deliverables"],
                  ids: ["531d3c9442","393c882e64","c6732870a8","6fcd79b2fe"], correct: 2,
                  explain: "Keeping a team together lets it retain domain knowledge and adapt priorities." },
                { q: "Which modernization plan fits the chapter’s staged approach?",
                  opts: ["Replace all core functions during one cutover","Move one capability at a time with a fallback route","Rewrite each component before any one goes live","Defer customer testing until every system is migrated"],
                  ids: ["bdaf9860c5","048fa988b4","80cdad2b6e","6e90f8c73b"], correct: 1,
                  explain: "Staged migration allows the bank to validate each step and learn before widening the change." },
                { q: "Why can one large cutover be difficult to recover from?",
                  opts: ["Many dependencies change at once, complicating rollback","Small releases expose defects before the full rollout","Different user groups try the change at different times","Teams learn how to operate each service in isolation"],
                  ids: ["5b317cbc20","02fde23e8e","6913f41eea","be7d83c712"], correct: 0,
                  explain: "A single cutover concentrates risk and makes it harder to isolate the source of a problem." },
                { q: "Which description captures a lending value stream?",
                  opts: ["The finance department’s quarterly revenue estimate","The list of servers supporting the application","The time developers spend writing loan software","The steps from a customer’s application to funding"],
                  ids: ["612239b1d1","c40c0d4b2a","3e0a975de8","18c2aeed3b"], correct: 3,
                  explain: "A value stream follows the work through handoffs until a customer receives the benefit." }
            ],
            7: [
                { q: "Which proposal best fits a lighthouse pilot?",
                  opts: ["Replace the whole core before demonstrating any benefit","Improve one visible customer journey with a measurable target","Fund several broad initiatives with one shared deadline","Run a technology showcase disconnected from customer use"],
                  ids: ["1833da9f58","d0c80c3412","8152e58975","61300fa100"], correct: 1,
                  explain: "A focused pilot makes the value of a new way of working visible at a manageable scale." },
                { q: "Why show a successful pilot to other business units?",
                  opts: ["Guarantee that each unit receives an identical budget","Eliminate the need to compare local customer needs","Give peers evidence they can use to adopt the approach","Make the pilot team responsible for all future changes"],
                  ids: ["a4bd1e1965","3f8d2c68d6","10c1a0d781","e32b074729"], correct: 2,
                  explain: "Visible results help potential adopters assess the approach and win support for their own experiments." },
                { q: "A pilot hit its targets, yet no other team uses it. What should leaders investigate?",
                  opts: ["Whether the launch event reached enough journalists","Whether the pilot met its original staffing estimate","Who owns adoption and the path to scaling","How many slides were included in the final review"],
                  ids: ["71983359ab","e780b7116c","3726337adb","f4b943118d"], correct: 2,
                  explain: "A successful trial can stall if nobody owns the next stage or helps other teams adopt it." },
                { q: "Which measure gives the strongest evidence of success for a faster loan pilot?",
                  opts: ["Change in time to funding against a baseline","Number of developers assigned to the pilot","Number of demonstrations given to executives","Percentage of planned screens implemented"],
                  ids: ["f8fd963dec","e3992ac31b","8d501f4a3b","170331d401"], correct: 0,
                  explain: "A baseline and a target tied to customer value let the team judge whether delivery improved the outcome." },
                { q: "Which pilot offers the clearest test within 90 days?",
                  opts: ["Redesign every product across three countries","Migrate the full customer archive and every channel","Agree a ten-year vision for the enterprise architecture","Cut delays in one high-volume loan approval step"],
                  ids: ["b7936d01a1","71b955bcbf","20bdeeac9d","c018b39f9f"], correct: 3,
                  explain: "A bounded problem with visible pain and an observable result makes progress easier to test." }
            ],
            8: [
                { q: "What is the “bilingual” skill in this book?",
                  opts: ["Connecting technical choices to business outcomes","Translating banking documents into two languages","Alternating leadership between finance and technology","Keeping strategy and software decisions separate"],
                  ids: ["6b5ae534f4","faf26c2d7d","3c12a81fc5","a9f6c5b65d"], correct: 0,
                  explain: "A bilingual executive can reason about business goals and the technology needed to achieve them." },
                { q: "Which exchange illustrates the translation gap?",
                  opts: ["Two teams agree to measure completed applications","A director asks for the cost of an outage in customer terms","A product owner ties a platform change to reduced wait time","The team reports uptime while the board asks about lost sales"],
                  ids: ["3b837f448a","676c1f5345","a93c4ca45a","61cb8fe1ca"], correct: 3,
                  explain: "Technical metrics need a connection to the business decision being made." },
                { q: "Which question best reflects the banking perspective in the chapter?",
                  opts: ["How frequently can we release an updated service?","Which components can the team deploy independently?","How does this change affect risk and expected returns?","How quickly can we recreate a test environment?"],
                  ids: ["92d7546a24","00b3ecf673","0424facc33","a190895a20"], correct: 2,
                  explain: "The banking perspective emphasizes stability, compliance and predictable returns." },
                { q: "Which measure best captures the delivery speed a technology leader wants to improve?",
                  opts: ["Time from an approved change to production","Annual revenue per relationship manager","Weighted cost of capital for the bank","Percentage of branches meeting sales targets"],
                  ids: ["29a367832d","0ddf04f8f9","f2f1f35059","49b5487b52"], correct: 0,
                  explain: "Lead time shows how quickly the organization can deliver and learn from a change." },
                { q: "Which statement links code to cash?",
                  opts: ["The team migrated ten services to a new platform","Fewer failed payments recovered $40,000 in monthly sales","The release introduced a new version of the database","Engineers completed 50 deployment tickets this month"],
                  ids: ["494f02875a","4ed4e1fbe9","e60d5691ea","960fb3c03b"], correct: 1,
                  explain: "Connecting an engineering improvement to measured customer or financial impact makes its value visible." },
                { q: "Which behavior best shows commitment to the mission?",
                  opts: ["Maximizing billable hours within the existing contract","Following up after launch to see whether customers benefited","Optimizing personal delivery counts across several teams","Moving to the next assignment as soon as code is accepted"],
                  ids: ["1e85f1b43c","fa1ce98458","84ab7f61a2","e2bb57072e"], correct: 1,
                  explain: "The chapter emphasizes hiring people who feel responsible for the outcome after delivery." },
                { q: "What should a director ask to assess how quickly the bank delivers customer value?",
                  opts: ["How long did the last improvement take to reach customers?","How many people work in the technology organization?","How many software licenses did the bank renew?","What share of the budget went to outside suppliers?"],
                  ids: ["a506b37c57","eb30106fd4","90dce48859","af7708e8eb"], correct: 0,
                  explain: "The time it takes for customers to benefit reveals how quickly the organization can adapt." },
                { q: "Which meeting best demonstrates bilingual leadership?",
                  opts: ["A board delegates every technology decision to procurement","Technology presents a service inventory without customer measures","Finance and engineering use shared evidence to choose a trade-off","A sponsor sets targets without hearing delivery constraints"],
                  ids: ["c6a8114335","51a90d7b45","2b891d3348","db550f3ef0"], correct: 2,
                  explain: "Shared measures let teams choose a course of action and explain the business consequence." }
            ],
            9: [
                { q: "Which initiative shows the clearest sign of a zombie project?",
                  opts: ["A small experiment is awaiting its first scheduled review","A critical service receives a planned maintenance update","A product team adjusts a feature based on customer feedback","Funding continues after evidence has undermined its business case"],
                  ids: ["3cd5c68b0b","5080e13602","962f6bd9e1","6aea45185d"], correct: 3,
                  explain: "A zombie project continues to consume resources despite a lack of credible future value." },
                { q: "What protects a zombie project from scrutiny?",
                  opts: ["A powerful sponsor defending prior investment","A fresh comparison with alternative uses of the budget","Transparent evidence of customer outcomes","Routine decisions to continue, change or stop work"],
                  ids: ["0d36f7dcb1","6d89a47837","abf8d59cb5","364d353668"], correct: 0,
                  explain: "Political sponsorship and sunk costs can make it difficult to reassess an existing commitment." },
                { q: "How should Sarah handle a project that no longer justifies investment?",
                  opts: ["Keep a token budget open to protect the original plan","Delay the decision until the sponsor leaves","Transfer the project to another cost center","Explain the decision, capture lessons and redeploy the team"],
                  ids: ["b697eca2c5","66cac1ebf9","58febd06c1","3ce1adf6f7"], correct: 3,
                  explain: "A clear decision releases people for higher-value work and makes it safer to raise concerns." },
                { q: "Which argument relies on the sunk cost fallacy?",
                  opts: ["The next phase has a positive expected return","We must finish because we have already spent so much","The remaining work protects a critical obligation","The customer evidence supports one more experiment"],
                  ids: ["b424761ee3","b87f52af13","027c9cde3b","ce874deec5"], correct: 1,
                  explain: "Money already spent cannot be recovered by continuing. The decision depends on future costs and benefits." },
                { q: "What question helps Sarah reassess a stalled program?",
                  opts: ["Which executive approved the original investment?","How many pages were in the first business case?","Knowing what we know now, would we start it today?","Which vendor led the initial procurement exercise?"],
                  ids: ["91e56f080f","bf31177d74","7bbf35762e","232fd419e4"], correct: 2,
                  explain: "Starting with today’s evidence makes it easier to challenge the momentum of an old decision." },
                { q: "What is the purpose of the new leader’s first 90 days?",
                  opts: ["Complete the migration of every legacy service","Freeze all decisions until the annual strategy review","Build understanding and demonstrate a focused improvement","Replace the operating model across the whole bank"],
                  ids: ["ddb3190276","0026eb8161","79c4b18f9a","53e7bc6c4b"], correct: 2,
                  explain: "The opening period combines diagnosis, alignment and a visible experiment." },
                { q: "Which action belongs early in Sarah’s first month?",
                  opts: ["Commit to a bank-wide replacement before meeting teams","Observe the work and map the people who influence it","Announce a merger of all delivery departments","Lock in the roadmap before hearing customer feedback"],
                  ids: ["e08104c6c2","b3c418552c","a6f5c1bd38","a3391305e4"], correct: 1,
                  explain: "Listening first reveals incentives, constraints and potential allies." }
            ],
            10: [
                { q: "Which pair of changes shifts where customers make banking decisions in the final chapter?",
                  opts: ["Branch scheduling and revised teller training","Data center consolidation and server procurement","New reporting lines and annual budgeting","AI agents and embedded financial services"],
                  ids: ["ceb7dd9a81","b73b91bd21","26563a16e4","d773853de0"], correct: 3,
                  explain: "Agents can act on a customer’s instructions, and financial services can appear within everyday platforms." },
                { q: "Which customer experience illustrates embedded finance?",
                  opts: ["An online store offers financing inside checkout","A bank moves a loan application to its own website","A branch adds a kiosk for existing account holders","A customer downloads statements from a banking app"],
                  ids: ["ab2e8cae22","b13aab7cf3","6e7f20f2f0","6e4d8cfefa"], correct: 0,
                  explain: "The financial service appears within an activity the customer is already doing on a non-bank platform." },
                { q: "What could happen if a bank leaves the entire customer interface to other platforms?",
                  opts: ["Its own app becomes the main point of customer contact","Its infrastructure becomes interchangeable behind the scenes","It takes over the platform’s customer relationship","It gains exclusive control over product discovery"],
                  ids: ["a93dc14738","749a9a849e","1e3c4c7e1e","b0b06161cb"], correct: 1,
                  explain: "An invisible supplier may lose influence over how customers choose and compare services." },
                { q: "Which arrangement uses an AI agent with clear limits?",
                  opts: ["The agent sets its own authority without oversight","The bank removes all review from disputed transactions","The agent handles routine tasks and escalates exceptions","The team lets the model change every policy it applies"],
                  ids: ["d8d435f5f4","682508b1ca","f6ec520830","a58dba9a95"], correct: 2,
                  explain: "Boundaries and escalation leave complex decisions with people while routine actions can be automated." },
                { q: "What would distinguish a platform bank from a closed product catalog?",
                  opts: ["Partners can build services through governed interfaces","Every external request requires a new custom integration","Only employees can access the bank’s capabilities","All products must be delivered through one bank-owned app"],
                  ids: ["615c5e10df","0267a73376","bc4ba2c126","e9ab2812f3"], correct: 0,
                  explain: "A platform exposes capabilities that partners can combine into services under agreed controls." }
            ]
        },

        get quizCoverage() {
            const list = Object.keys(this.quizData).map(id => ({
                id, score: this.quizScores[id]?.best ?? null
            }));
            const taken = list.filter(row => row.score !== null);
            const mean = taken.length ? Math.round(taken.reduce((n, row) => n + row.score, 0) / taken.length) : null;
            return { list, summary: taken.length + ' of ' + list.length + ' attempted' +
                (mean === null ? '' : ' · ' + mean + '% average best score') };
        },

        // Balance the correct position within each attempt. Keep the authored choice
        // IDs separate from the displayed letters so a resumed review is identical.
        startQuiz(chapterId, restart = false) {
            const bank = this.quizData[chapterId];
            if (!bank) return;
            const key = STORAGE_KEYS.QUIZ_DRAFT + chapterId;
            const draft = restart ? null : loadJSON(key, null);
            const lastId = loadJSON(STORAGE_KEYS.QUIZ_SCORES)[chapterId]?.lastId;
            const valid = draft && draft.id && draft.id !== lastId &&
                Number.isInteger(draft.currentQ) && draft.currentQ >= 0 && draft.currentQ < bank.length &&
                Array.isArray(draft.orders) && draft.orders.length === bank.length &&
                Array.isArray(draft.choices) && draft.choices.length > 0 &&
                [draft.currentQ, draft.currentQ + 1].includes(draft.choices.length) &&
                bank.every((q, i) => {
                    const ids = draft.orders[i];
                    return Array.isArray(ids) && ids.length === q.ids.length && q.ids.every(id => ids.includes(id)) &&
                        (i >= draft.choices.length || ids.includes(draft.choices[i]));
                });
            const shuffle = values => {
                for (let i = values.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [values[i], values[j]] = [values[j], values[i]];
                }
                return values;
            };
            const positions = shuffle([0, 1, 2, 3]);
            const slots = shuffle(bank.map((_, i) => positions[i % positions.length]));
            const orders = valid ? draft.orders : bank.map((q, i) => {
                const ids = shuffle(q.ids.filter((_, n) => n !== q.correct));
                ids.splice(slots[i], 0, q.ids[q.correct]);
                return ids;
            });
            const questions = bank.map((q, i) => ({
                q: q.q, explain: q.explain,
                ids: orders[i],
                opts: orders[i].map(id => q.opts[q.ids.indexOf(id)]),
                correct: orders[i].indexOf(q.ids[q.correct])
            }));
            const currentQ = valid ? draft.currentQ : 0;
            const answers = valid ? draft.choices.map((choice, i) => {
                const { ids, correct } = questions[i], selected = ids.indexOf(choice);
                return { choice, selected, correct, isCorrect: selected === correct };
            }) : [];
            this.quiz = {
                id: valid ? draft.id : Date.now().toString(36) + Math.random().toString(36).slice(2),
                active: true, chapterId, currentQ, questions, answers, score: null, passed: null,
                answered: !!answers[currentQ], selectedIdx: answers[currentQ]?.selected ?? null,
                resumeOffer: !!valid, draftWarning: false
            };
            if (!valid) {
                if (restart) {
                    try { localStorage.removeItem(key); } catch { this.quiz.draftWarning = true; }
                }
                this.logActivity('quiz_start');
            }
        },

        saveQuizDraft() {
            const q = this.quiz;
            q.draftWarning = !saveJSON(STORAGE_KEYS.QUIZ_DRAFT + q.chapterId, {
                id: q.id, currentQ: q.currentQ, orders: q.questions.map(item => item.ids),
                choices: q.answers.map(item => item.choice)
            });
        },

        submitQuizAnswer(optIdx) {
            const q = this.getCurrentQuizQuestion();
            if (!q?.ids[optIdx] || this.quiz.resumeOffer || this.quiz.answered || this.quiz.score !== null) return;
            this.quiz.selectedIdx = optIdx;
            this.quiz.answered = true;
            this.quiz.answers.push({ choice: q.ids[optIdx], selected: optIdx, correct: q.correct, isCorrect: optIdx === q.correct });
            this.saveQuizDraft();
        },

        nextQuizQuestion() {
            if (this.quiz.resumeOffer || !this.quiz.answered || this.quiz.score !== null) return;
            if (this.quiz.currentQ < this.quiz.questions.length - 1) {
                this.quiz.currentQ++;
                this.quiz.answered = false;
                this.quiz.selectedIdx = null;
                this.saveQuizDraft();
            } else {
                this.finishQuiz();
            }
        },

        finishQuiz() {
            const q = this.quiz;
            if (!q.chapterId || q.resumeOffer || (q.score !== null && !q.unsaved)) return;
            const total = this.quizData[q.chapterId].length;
            if (q.active && q.answers.length !== total) return;
            q.score = q.answers.filter(a => a.isCorrect).length;
            q.passed = q.score >= Math.ceil(total * 0.8);
            const scores = loadJSON(STORAGE_KEYS.QUIZ_SCORES, {});
            const prev = scores[q.chapterId];
            if (q.id && prev?.lastId === q.id) {
                q.unsaved = false;
                this.quizScores = scores;
                return;
            }
            const pct = Math.round(q.score / total * 100);
            scores[q.chapterId] = { best: Math.max(prev?.best || 0, pct), last: pct,
                attempts: (prev?.attempts || 0) + 1, lastId: q.id };
            q.unsaved = !saveJSON(STORAGE_KEYS.QUIZ_SCORES, scores);
            if (q.unsaved) return;
            const key = STORAGE_KEYS.QUIZ_DRAFT + q.chapterId;
            if (q.id && loadJSON(key).id === q.id) {
                try { localStorage.removeItem(key); } catch { /* Ignore this completed ID on reopen. */ }
            }
            this.quizScores = scores;
            this.renderAnalyticsCharts();
            this.logActivity('quiz_complete');
            try { Alpine.store('gamification')?.trackQuizComplete?.(pct); } catch {}
        },

        closeQuiz() {
            this.quiz = { active: false, chapterId: null, currentQ: 0, answers: [], questions: [], score: null,
                passed: null, answered: false, selectedIdx: null, resumeOffer: false };
        },

        getCurrentQuizQuestion() {
            return this.quiz.questions?.[this.quiz.currentQ] || null;
        },

        // ── Feature 4: Video Timestamps ─────────────────────
        timestampsOpen: false,

        timestamps: {
            1: [{ t: 0, l: "Introduction" }, { t: 75, l: "The Universal Bank is Dead" }, { t: 210, l: "Neobank Strategies" }, { t: 420, l: "Dumb Pipe Risk Score" }, { t: 600, l: "Key Takeaways" }],
            2: [{ t: 0, l: "Introduction" }, { t: 90, l: "Data Swamp Problem" }, { t: 240, l: "Data Mesh Architecture" }, { t: 450, l: "Domain Ownership" }, { t: 620, l: "Action Items" }],
            3: [{ t: 0, l: "Introduction" }, { t: 80, l: "What is Cultural Debt?" }, { t: 200, l: "Watermelon Reports" }, { t: 380, l: "Psychological Safety" }, { t: 550, l: "Fixing the Culture" }],
            4: [{ t: 0, l: "Introduction" }, { t: 100, l: "Project vs Product" }, { t: 250, l: "Fund Teams Not Projects" }, { t: 400, l: "The Metro Map Strategy" }, { t: 580, l: "Value Streams" }],
            5: [{ t: 0, l: "Introduction" }, { t: 85, l: "The Gatekeeper Problem" }, { t: 220, l: "Guardrails vs Gatekeepers" }, { t: 380, l: "CI/CD Governance" }, { t: 540, l: "Automation Mandate" }],
            6: [{ t: 0, l: "Introduction" }, { t: 95, l: "The Translation Gap" }, { t: 230, l: "Speaking Both Languages" }, { t: 390, l: "Linking Code to Cash" }, { t: 560, l: "Career Playbook" }],
            7: [{ t: 0, l: "Introduction" }, { t: 90, l: "What Makes a Good Pilot" }, { t: 240, l: "Visibility & Political Capital" }, { t: 400, l: "Scaling Beyond the Pilot" }, { t: 570, l: "Success Metrics" }],
            8: [{ t: 0, l: "Introduction" }, { t: 80, l: "Identifying Zombies" }, { t: 210, l: "Sunk Cost Fallacy" }, { t: 360, l: "The Kill Ritual" }, { t: 520, l: "Freeing Capacity" }],
            9: [{ t: 0, l: "Introduction" }, { t: 100, l: "AI Agents in Banking" }, { t: 260, l: "Embedded Finance" }, { t: 420, l: "Platform Banking" }, { t: 580, l: "Future Architecture" }],
            10: [{ t: 0, l: "Introduction" }, { t: 85, l: "First 30 Days" }, { t: 220, l: "Missionaries vs Mercenaries" }, { t: 380, l: "Board-Level Questions" }, { t: 540, l: "The Day 1 Checklist" }]
        },

        getTimestamps(chapterId) { return this.timestamps[chapterId] || []; },

        getCurrentTimestampLabel(chapterId, currentTime) {
            const ts = this.timestamps[chapterId] || [];
            let current = ts[0]?.l || '';
            for (const t of ts) { if (currentTime >= t.t) current = t.l; }
            return current;
        },

        // ── Feature 5: Note-Taking ──────────────────────────
        notes: { active: false },
        savedNotes: loadJSON(STORAGE_KEYS.NOTES),
        _noteTimer: null,

        openNotes(chapterId) {
            this.savedNotes = loadJSON(STORAGE_KEYS.NOTES);
            this.notes = {
                active: true, chapterId, content: this.savedNotes[chapterId] || '',
                preview: false, dirty: false, error: false, status: '', exportStatus: '', exporting: false
            };
        },

        editNote(content) {
            Object.assign(this.notes, { content, dirty: true, error: false, status: 'Saving…', exportStatus: '' });
            clearTimeout(this._noteTimer);
            this._noteTimer = setTimeout(() => this.saveNote(), 350);
        },

        saveNote() {
            clearTimeout(this._noteTimer);
            const draft = this.notes;
            if (!draft.dirty) return true;
            const updated = { ...loadJSON(STORAGE_KEYS.NOTES, this.savedNotes), [draft.chapterId]: draft.content };
            if (!saveJSON(STORAGE_KEYS.NOTES, updated)) {
                draft.error = true;
                draft.status = 'Not saved. Download your draft before leaving, or free up space and retry.';
                return false;
            }
            this.savedNotes = updated;
            Object.assign(draft, { dirty: false, error: false, status: 'Saved on this device' });
            this.logActivity('note_save');
            return true;
        },

        closeNotes(discard = false) {
            if (!discard && !this.saveNote()) return;
            clearTimeout(this._noteTimer);
            this.notes.active = false;
            this.notes.dirty = false;
        },

        hasNotes(chapterId) {
            return !!this.savedNotes[chapterId]?.trim();
        },

        downloadText(text, name) {
            const link = document.createElement('a');
            link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
            link.download = name + '.txt';
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        },

        async exportNotes(format = 'pdf') {
            const draft = this.notes;
            if (draft.exporting) return;
            this.saveNote();
            const allNotes = { ...loadJSON(STORAGE_KEYS.NOTES, this.savedNotes), [draft.chapterId]: draft.content };
            const chapters = this._allChapters().filter(ch => allNotes[ch.id]?.trim());
            if (!chapters.length) {
                draft.exportStatus = 'Write a note first. You have no notes to export.';
                return;
            }
            const text = () => chapters.map(c => 'Chapter ' + c.id + ' — ' + c.title + '\n' + allNotes[c.id]).join('\n\n');
            if (format === 'text') {
                this.downloadText(text(), 'Academy_Notes');
                draft.exportStatus = 'Text download requested.';
                return;
            }
            draft.exporting = true;
            draft.exportStatus = 'Preparing all notes…';
            try {
                const { jsPDF } = window.jspdf?.jsPDF ? window.jspdf : await window.requirePdfExport();
                this.renderNotesPdf(jsPDF, chapters, allNotes);
                draft.exportStatus = 'PDF download requested.';
            } catch {
                this.downloadText(text(), 'Academy_Notes');
                draft.exportStatus = 'PDF unavailable. Downloading a text file instead.';
            } finally { draft.exporting = false; }
        },

        renderNotesPdf(jsPDF, chaptersWithNotes, allNotes) {
            const doc = new jsPDF();
            doc.setFontSize(18);
            doc.text('Academy Notes', 20, 20);
            doc.setFontSize(10);
            doc.text('The Bilingual Executive Toolkit', 20, 28);
            let y = 40;
            chaptersWithNotes.forEach(ch => {
                const note = allNotes[ch.id];
                if (y > 260) { doc.addPage(); y = 20; }
                doc.setFontSize(12);
                doc.setFont('helvetica', 'bold');
                doc.text(`Chapter ${ch.id}: ${ch.title}`, 20, y);
                y += 8;
                doc.setFontSize(10);
                doc.setFont('helvetica', 'normal');
                const shaped = shapedText(10);
                for (const paragraph of note.split(/\r?\n/)) {
                    const complex = needsShaping(paragraph);
                    const lines = complex ? shaped.wrap(paragraph, 170) : doc.splitTextToSize(paragraph, 170);
                    for (const line of lines) {
                        if (y > 275) { doc.addPage(); y = 20; }
                        if (complex) {
                            const rtl = /^[^\p{Letter}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(line);
                            shaped.draw(doc, line, rtl ? 190 : 20, y, 'start', '#111827');
                        } else doc.text(line, 20, y);
                        y += 5.6;
                    }
                }
                y += 10;
            });
            doc.save('Academy_Notes.pdf');
        },

        // ── Feature 6: AI Tutor ─────────────────────────────
        aiTutor: { active: false, chapterId: null, question: '', prompt: '' },

        starterQuestions: {
            1: ["How does the fintech tsunami affect my bank specifically?", "What is my bank's dumb pipe risk score?", "How can I identify our lazy loyalty problem?"],
            2: ["How do I start a Data Mesh in my organization?", "What's the first step to fix our data swamp?", "How do I convince leadership to invest in data quality?"],
            3: ["How do I measure cultural debt in my team?", "What rituals can fix watermelon reporting?", "How do I build psychological safety?"],
            4: ["How should we respond when customer evidence challenges a sprint plan?", "How can a review demonstrate working software?", "Which compliance checks belong in our Definition of Done?"],
            5: ["How do I automate compliance checks?", "What governance guardrails should we implement first?", "How do I remove manual approval bottlenecks?"],
            6: ["How do I transition from project to product funding?", "What does a value stream look like in banking?", "How do I convince the CFO to fund teams not projects?"],
            7: ["What makes a good lighthouse pilot for my bank?", "How do I ensure my pilot scales?", "How do I measure pilot success?"],
            8: ["How do I become a bilingual executive?", "How do I translate tech decisions into business impact?", "What should I learn first — tech or business?"],
            9: ["How do I identify zombie projects in my portfolio?", "How do I build a zombie-killing process?", "What do I do with freed-up capacity?"],
            10: ["How should my bank prepare for AI agents?", "What embedded finance opportunities exist for us?", "How do I build a platform banking strategy?"]
        },

        openAiTutor(chapterId) {
            this.aiTutor = { active: true, chapterId, question: '', prompt: '' };
        },

        generateTutorPrompt() {
            const ch = this._allChapters().find(c => c.id === this.aiTutor.chapterId);
            if (!ch) return;
            this.aiTutor.prompt = `ACT AS: A senior banking transformation coach and expert on "${ch.title}" from "The Bilingual Executive" book.

## CONTEXT
The student is studying Chapter ${ch.id}: "${ch.title}" — ${ch.desc}
This chapter is part of a curriculum that teaches banking leaders to bridge the gap between business strategy and technology execution.

## STUDENT'S QUESTION
"${this.aiTutor.question}"

## YOUR MISSION
1. Answer the question directly using concepts from this chapter.
2. Provide a concrete, actionable example from banking/fintech.
3. Connect it to a real-world scenario the student might face.
4. Suggest one follow-up exercise they can do this week.

TONE: Expert but accessible. Use analogies. Be specific to banking, not generic.`;
            this.logActivity('ai_tutor');
        },

        closeAiTutor() { this.aiTutor.active = false; },

        // ── Feature 7: Search & Bookmarks ───────────────────
        search: { active: false, query: '', results: [] },
        bookmarks: [],

        initBookmarks() { this.bookmarks = loadJSON(STORAGE_KEYS.BOOKMARKS, []); },

        toggleBookmark(chapterId) {
            const current = loadJSON(STORAGE_KEYS.BOOKMARKS, []);
            const next = current.includes(chapterId)
                ? current.filter(id => id !== chapterId) : [...current, chapterId];
            if (!saveJSON(STORAGE_KEYS.BOOKMARKS, next)) {
                this.bookmarkWarning = 'Bookmark change not saved. Free up browser storage and try again.';
                window._toast?.(this.bookmarkWarning, 'error');
                return;
            }
            this.bookmarkWarning = '';
            this.bookmarks = next;
        },

        isBookmarked(chapterId) { return this.bookmarks.includes(chapterId); },

        searchAcademy(query) {
            if (!query?.trim()) { this.search.results = []; return; }
            const q = query.trim().replace(/\s+/g, ' ').toLowerCase();
            const number = q.match(/^chapter\s*0*(\d+)$/);
            const chapters = this._allChapters();
            this.search.results = chapters.filter(ch => {
                if (number) return ch.id === Number(number[1]);
                if (ch.title.toLowerCase().includes(q) || ch.desc.toLowerCase().includes(q) || `chapter ${ch.id}`.includes(q)) return true;
                const quiz = this.quizData[ch.id] || [];
                return quiz.some(item => item.q.toLowerCase().includes(q) || item.opts.some(o => o.toLowerCase().includes(q)));
            });
        },

        // ── Feature 8: Knowledge Graph ──────────────────────
        knowledgeGraphOpen: false,

        graphNodes: [
            { id: 1, x: 15, y: 15, label: "Fintech Tsunami", group: 1 },
            { id: 2, x: 50, y: 15, label: "Data as Engine", group: 1 },
            { id: 3, x: 85, y: 15, label: "Cultural Debt", group: 1 },
            { id: 4, x: 15, y: 50, label: "Agile Strategy", group: 2 },
            { id: 5, x: 40, y: 50, label: "Governance", group: 2 },
            { id: 6, x: 65, y: 50, label: "Project to Product", group: 2 },
            { id: 7, x: 15, y: 85, label: "Lighthouse Pilot", group: 3 },
            { id: 8, x: 40, y: 85, label: "Bilingual Executive", group: 3 },
            { id: 9, x: 65, y: 85, label: "Meridian Trust", group: 3 },
            { id: 10, x: 90, y: 85, label: "Future Bank", group: 3 }
        ],

        graphEdges: [
            { from: 1, to: 2, label: "Data drives response" },
            { from: 1, to: 4, label: "Agility required" },
            { from: 2, to: 5, label: "Needs governance" },
            { from: 3, to: 6, label: "Culture enables" },
            { from: 4, to: 7, label: "Start small" },
            { from: 5, to: 7, label: "Guardrails for pilot" },
            { from: 6, to: 7, label: "Persistent pilot team" },
            { from: 7, to: 9, label: "Pilot in practice" },
            { from: 8, to: 9, label: "Leadership in practice" },
            { from: 9, to: 10, label: "Execute vision" },
            { from: 3, to: 4, label: "Culture before process" },
            { from: 2, to: 10, label: "Data powers AI" }
        ],

        // ── Feature 9: Activity Heatmap ─────────────────────
        heatmapOpen: false,

        activity: loadJSON(STORAGE_KEYS.ACTIVITY, {}),
        activityDay: todayKey(),
        todayKey,
        actionLabel(count) {
            return count === 1 ? '1 action' : (count || 0) + ' actions';
        },
        selectActivityDay(value) {
            if (!value) return;
            this.activityDay = value;
            document.querySelector('#academy-weeks [data-day="' + value + '"]')
                ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        },
        logActivity(type) {
            const log = loadJSON(STORAGE_KEYS.ACTIVITY, {});
            const today = todayKey();
            if (!log[today]) log[today] = { actions: 0, types: [] };
            log[today].actions++;
            if (!log[today].types.includes(type)) log[today].types.push(type);
            const cutoff = new Date();
            cutoff.setDate(cutoff.getDate() - 400);
            const cutoffKey = localDateKey(cutoff);
            for (const k of Object.keys(log)) {
                if (k < cutoffKey) delete log[k];
            }
            if (saveJSON(STORAGE_KEYS.ACTIVITY, log)) this.activity = log;
        },

        getHeatmapData() {
            const log = this.activity;
            const weeks = [];
            const today = new Date();
            const dow = today.getDay();
            const endOfWeek = new Date(today);
            endOfWeek.setDate(today.getDate() + (6 - dow));
            for (let w = 52; w >= 0; w--) {
                const week = [];
                for (let d = 0; d < 7; d++) {
                    const date = new Date(endOfWeek);
                    date.setDate(endOfWeek.getDate() - (w * 7 + (6 - d)));
                    if (date > today) {
                        week.push({ date: '', count: -1 });
                    } else {
                        const key = localDateKey(date);
                        week.push({ date: key, count: log[key]?.actions || 0 });
                    }
                }
                weeks.push(week);
            }
            return weeks;
        },

        getActivityStreak() {
            const log = this.activity;
            let streak = 0;
            const d = new Date();
            const todayStr = todayKey();
            if (log[todayStr]?.actions > 0) {
                streak++;
                d.setDate(d.getDate() - 1);
            } else {
                d.setDate(d.getDate() - 1);
            }
            while (true) {
                const key = localDateKey(d);
                if (log[key]?.actions > 0) { streak++; d.setDate(d.getDate() - 1); }
                else break;
            }
            return streak;
        },

        getTotalActiveDays() {
            const log = this.activity;
            return Object.keys(log).filter(k => log[k]?.actions > 0).length;
        },

        heatmapColor(count) {
            if (count < 0) return 'bg-transparent';
            if (count === 0) return 'bg-white/[0.04]';
            if (count <= 2) return 'bg-emerald-900/60';
            if (count <= 5) return 'bg-emerald-700/70';
            if (count <= 10) return 'bg-emerald-500/80';
            return 'bg-emerald-400';
        },

        // ── Feature 10: Certificate Generator ───────────────
        certificate: { showModal: false, name: '' },

        get isCertificateEligible() { return this.completedCount === this.totalChapters && this.totalChapters > 0; },

        async generateCertificate() {
            this.certificate.status = 'Preparing certificate…';
            let jsPDF;
            try { ({ jsPDF } = window.jspdf?.jsPDF ? window.jspdf : await window.requirePdfExport()); }
            catch { this.certificate.status = 'Could not load the PDF exporter. Check your connection and retry.'; return; }
            this.certificate.status = '';
            const doc = new jsPDF({ orientation: 'landscape' });
            const w = doc.internal.pageSize.getWidth();
            const h = doc.internal.pageSize.getHeight();
            const name = this.certificate.name?.trim() || 'Executive Leader';
            // The words stand on the engraved sheet, right of the picture of the bank.
            const middle = 202;
            const ink = [20, 36, 76], green = [7, 86, 80], quiet = [72, 95, 91];

            doc.setFillColor(252, 248, 236);
            doc.rect(0, 0, w, h, 'F');
            try {
                const sheet = await fetch(new URL('assets/certificate.jpg?v=1', document.baseURI));
                if (!sheet.ok) throw new Error('No certificate sheet');
                doc.addImage(new Uint8Array(await sheet.arrayBuffer()), 'JPEG', 0, 0, w, h);
            } catch {
                // Without the picture the certificate is still complete, with a plain frame.
                doc.setDrawColor(...ink);
                doc.setLineWidth(1.5);
                doc.rect(112, 10, w - 122, h - 20);
            }

            doc.setTextColor(...green);
            doc.setFontSize(12);
            doc.setFont('helvetica', 'bold');
            doc.text('CERTIFICATE OF COMPLETION', middle, 35, { align: 'center' });

            doc.setTextColor(...ink);
            doc.setFont('times', 'normal');
            doc.setFontSize(29);
            doc.text('The Bilingual Executive Academy', middle, 53, { align: 'center' });

            doc.setFontSize(12);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(...quiet);
            doc.text('This certifies that', middle, 75, { align: 'center' });

            doc.setFont('times', 'bold');
            doc.setTextColor(...green);
            const complex = needsShaping(name);
            const maxWidth = 142;
            let size = 32;
            let shaped = shapedText(size, true);
            doc.setFontSize(size);
            while (size > 16 && (complex ? shaped.width(name) : doc.getTextWidth(name)) > maxWidth) {
                doc.setFontSize(--size);
                shaped = shapedText(size, true);
            }
            const lines = complex ? shaped.wrap(name, maxWidth) : doc.splitTextToSize(name, maxWidth);
            if (lines.length > 2) {
                this.certificate.status = 'Please use a shorter display name to fit the certificate.';
                return;
            }
            lines.forEach((line, index) => {
                const y = lines.length === 1 ? 94 : 89 + index * 8;
                if (complex) shaped.draw(doc, line, middle, y, 'center', '#075650');
                else doc.text(line, middle, y, { align: 'center' });
            });

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(12);
            doc.setTextColor(...quiet);
            doc.text('has successfully completed all 10 chapters of', middle, 112, { align: 'center' });
            doc.setFont('times', 'italic');
            doc.setFontSize(17);
            doc.setTextColor(...ink);
            doc.text('The Bilingual Executive: How to Build the Agile Bank', middle, 122, { align: 'center' });

            const quizScores = this.getQuizScores();
            const avgScore = Object.values(quizScores).reduce((sum, s) => sum + (s.best || 0), 0) / Math.max(Object.keys(quizScores).length, 1);
            const count = Object.keys(quizScores).length;
            const scoreLabel = count ? `Mean of best quiz scores ${Math.round(avgScore)}% (${count} of 10 quizzes attempted)` : 'No quizzes attempted';
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(11);
            doc.setTextColor(...quiet);
            doc.text(scoreLabel, middle, 142, { align: 'center' });
            doc.text('10 of 10 chapters complete  |  ' + new Date().toLocaleDateString('en-GB'), middle, 150, { align: 'center' });

            const certId = `BEA-${Date.now().toString(36).toUpperCase()}`;
            doc.setFontSize(8);
            doc.text(`Certificate ID: ${certId}`, 122, 188);

            doc.save(`Bilingual_Executive_Certificate_${name.replace(/\s+/g, '_')}.pdf`);
            this.logActivity('certificate_generated');
        },

        // ── Helpers ─────────────────────────────────────────
        _allChapters() {
            try {
                if (this._metroMapRef) return this._metroMapRef.flatMap(p => p.chapters);
            } catch {}
            return [];
        },

        init() {
            this.initBookmarks();
            this.logActivity('session_start');
            window.addEventListener('storage', ({ key }) => {
                if (key === STORAGE_KEYS.BOOKMARKS) this.initBookmarks();
                if (key === STORAGE_KEYS.ACTIVITY) this.activity = loadJSON(key);
                if (key === STORAGE_KEYS.QUIZ_SCORES) this.quizScores = loadJSON(key);
                if (key === 'bilingual_academy_progress') {
                    Alpine.$data(document.querySelector('.app-shell')).loadAcademyProgress();
                }
                if (['bilingual_academy_progress', STORAGE_KEYS.ANALYTICS, STORAGE_KEYS.QUIZ_SCORES].includes(key)) {
                    this.renderAnalyticsCharts();
                }
            });
            const resume = () => {
                const clock = this._chapterClock;
                if (!clock || document.hidden) return;
                const now = Date.now();
                if (!clock.last || clock.activeUntil < now) clock.last = now;
                clock.activeUntil = now + 90000;
            };
            for (const event of ['pointerdown', 'keydown', 'scroll', 'pageshow']) {
                window.addEventListener(event, resume, { capture: true, passive: true });
            }
            window.addEventListener('pagehide', () => {
                this.flushChapterTime();
                if (this._chapterClock) this._chapterClock.last = 0;
                this.saveNote();
            });
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) {
                    this.flushChapterTime();
                    this.saveNote();
                } else resume();
            });
            if (history.state?.bookOverlay) {
                const { bookOverlay, ...base } = history.state;
                history.replaceState(base, '');
            }
            window.addEventListener('popstate', event => {
                const dialog = document.querySelector('dialog.study-dialog[open], #document-reader[open], #book-preview[open]');
                if (dialog && !event.state?.bookOverlay) {
                    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
                    // Keep a failed note save open, including its Back entry.
                    if (this.notes.active && this.notes.error) {
                        history.pushState({ ...history.state, bookOverlay: dialog.id }, '');
                    }
                    return;
                }
                if (event.state?.bookPracticeReturn) return;
                const overlay = event.state?.bookOverlay;
                // Only the glossary owns a summary in tool history. Forward should
                // restore its reader without consuming unrelated tool entries.
                const glossary = location.hash === '#tool/glossary' && overlay === 'document-reader';
                if (location.hash && !glossary) return;
                const app = Alpine.$data(document.querySelector('.app-shell'));
                if (glossary && (app.currentTab !== 'glossary' || app.viewer.url !== app.bookConfig.pdfPath)) return;
                if (overlay) {
                    if (overlay === 'book-preview' && app.viewMode === 'ebook') {
                        document.querySelector('.book-preview-toggle')?.click();
                    } else if (overlay === 'document-reader' && app.viewer.url) {
                        app.openViewer(app.viewer.url, app.viewer.title, app.viewer.type);
                    } else if (app.viewMode === 'academy' && app.activeChapterId &&
                               event.state.bookChapter === app.activeChapterId) {
                        if (overlay === 'study-quiz') this.startQuiz(app.activeChapterId);
                        if (overlay === 'study-cards') app.launchFlashcards(app.activeChapter);
                        if (overlay === 'study-notes') this.openNotes(app.activeChapterId);
                        if (overlay === 'study-tutor') this.openAiTutor(app.activeChapterId);
                    }
                    return;
                }
                if (app.viewMode !== 'academy' && !(app.viewMode === 'ebook' && event.state?.bookOutline && event.state.bookChapter)) return;
                if (event.state?.bookChapter && event.state.bookChapter !== app.activeChapterId) {
                    app.openChapter(event.state.bookChapter, { restoring: true });
                } else if (!event.state?.bookChapter && app.activeChapterId) app.closeChapter();
            });
        }
    });
});
