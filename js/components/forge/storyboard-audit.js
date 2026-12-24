document.addEventListener('alpine:init', () => {
    Alpine.data('storyboardAuditComponent', () => ({
        // Storyboard Audit (book lines 4998-5030, Ch.8 — Airbnb's "Project Snow White")
        // Brian Chesky hired a Pixar animator (not a data analyst) to storyboard the entire emotional
        // journey of a guest, frame-by-frame. They found that the dashboard said "Green" (Booking
        // Confirmed) while the customer reality was "Red" (anxiety picking up the key).
        //
        // This tool builds the same audit for a banking customer journey: per-frame emotion + dashboard
        // status + customer reality, and surfaces the "broken frames" where the two diverge.

        journeyName: 'SME Loan Application',
        frames: [],
        loading: false,
        calculationTimer: null,
        result: null,
        nextId: 1,

        emotionScale: [
            { value: 1, label: 'Despair',  emoji: '😢', color: 'text-red-500',    bg: 'bg-red-500/10' },
            { value: 2, label: 'Frustrated', emoji: '😟', color: 'text-orange-400', bg: 'bg-orange-500/10' },
            { value: 3, label: 'Neutral',  emoji: '😐', color: 'text-slate-400',  bg: 'bg-slate-500/10' },
            { value: 4, label: 'Pleased', emoji: '🙂', color: 'text-blue-400',    bg: 'bg-blue-500/10' },
            { value: 5, label: 'Delight', emoji: '🤩', color: 'text-green-400',  bg: 'bg-green-500/10' }
        ],

        statusScale: [
            { value: 'green', label: 'Green',   color: 'text-green-400', bg: 'bg-green-500/10' },
            { value: 'amber', label: 'Amber',   color: 'text-amber-400', bg: 'bg-amber-500/10' },
            { value: 'red',   label: 'Red',     color: 'text-red-400',   bg: 'bg-red-500/10' },
            { value: 'na',    label: 'No data', color: 'text-slate-500', bg: 'bg-slate-500/10' }
        ],

        starterFrames: [
            // Sample for SME Loan Application — user can edit/delete/replace.
            { name: 'Discover product on website',         dashboardStatus: 'green', customerEmotion: 4, customerReality: 'Found rate calculator easily.' },
            { name: 'Click "Apply Now"',                    dashboardStatus: 'green', customerEmotion: 4, customerReality: 'Form starts. Excitement.' },
            { name: 'Upload bank statements',               dashboardStatus: 'green', customerEmotion: 2, customerReality: 'Site rejects PDF format. No clear error message. 15 mins lost.' },
            { name: 'Application submitted',                dashboardStatus: 'green', customerEmotion: 3, customerReality: 'Confirmation email arrives. Says "5 business days".' },
            { name: 'Day 3: no update',                     dashboardStatus: 'green', customerEmotion: 2, customerReality: 'Customer calls support. Hold time 18 mins.' },
            { name: 'Day 7: missing-document email',        dashboardStatus: 'amber', customerEmotion: 1, customerReality: 'Customer sees competitor offer is now expired.' },
            { name: 'Day 14: approval issued',              dashboardStatus: 'green', customerEmotion: 2, customerReality: 'Customer has already signed with neobank rival.' }
        ],

        init() {
            try {
                const saved = window.StorageHelpers?.loadLatest('storyboard');
                if (saved?.frames?.length) {
                    this.journeyName = saved.journeyName || this.journeyName;
                    this.frames = saved.frames.map((f, i) => ({ ...f, id: i + 1 }));
                    this.nextId = this.frames.length + 1;
                    return;
                }
            } catch (_) {}
            // Seed with starter frames for first-time users.
            this.frames = this.starterFrames.map((f, i) => ({ ...f, id: i + 1 }));
            this.nextId = this.frames.length + 1;
        },

        addFrame() {
            this.frames.push({
                id: this.nextId++,
                name: 'New frame',
                dashboardStatus: 'green',
                customerEmotion: 3,
                customerReality: ''
            });
        },

        removeFrame(id) {
            this.frames = this.frames.filter(f => f.id !== id);
        },

        emotionMeta(value) {
            return this.emotionScale.find(e => e.value === value) || this.emotionScale[2];
        },

        statusMeta(value) {
            return this.statusScale.find(s => s.value === value) || this.statusScale[3];
        },

        // A "broken frame" is one where the dashboard says GREEN but customer emotion is ≤ 2.
        // (The exact pattern Airbnb's Snow White exposed.)
        isBrokenFrame(f) {
            return f.dashboardStatus === 'green' && f.customerEmotion <= 2;
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('storyboard', 'forge');
                Alpine.store('gamification')?.trackCalculation('Storyboard Audit');
            } catch (_) {}

            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runAnalysis(), 400);
        },

        runAnalysis() {
            const total = this.frames.length;
            if (total === 0) {
                this.result = { error: 'Add at least one frame.' };
                this.loading = false;
                return;
            }

            const broken = this.frames.filter(f => this.isBrokenFrame(f));
            const unseen = this.frames.filter(f => f.dashboardStatus === 'na' && f.customerEmotion <= 2);
            const avgEmotion = this.frames.reduce((s, f) => s + (parseInt(f.customerEmotion) || 0), 0) / total;
            const reportedGreen = this.frames.filter(f => f.dashboardStatus === 'green').length;
            const reportedRedAmber = this.frames.filter(f => f.dashboardStatus === 'red' || f.dashboardStatus === 'amber').length;
            const lowEmotion = this.frames.filter(f => f.customerEmotion <= 2).length;

            // The "Green-Light Lie" gap: % of frames the dashboard says are fine but customer suffers.
            const lieGap = total > 0 ? Math.round((broken.length / total) * 100) : 0;

            // Storyboard Authenticity Score: 100 = perfectly aligned dashboard ↔ reality, 0 = fully lying.
            const authenticity = Math.max(0, 100 - (lieGap * 3));

            // Worst-frame identification: a broken frame if there is one, then an unmeasured one, otherwise the least happy step.
            const worstFrame = (broken.length ? broken : unseen.length ? unseen : this.frames).reduce((a, b) => (a.customerEmotion <= b.customerEmotion ? a : b));

            // Verdict
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (broken.length === 0 && unseen.length) {
                verdict = 'BLIND DASHBOARD';
                verdictTitle = 'Blind dashboard: customers suffer where nothing is measured.';
                verdictDesc = `${unseen.length} of ${total} frame(s) have no data although the customer is frustrated or worse. The authenticity score counts only false Greens.`;
                action = `Measure "${worstFrame.name}" first. Then run the audit again.`;
                verdictColor = 'text-amber-400';
                verdictBg = 'bg-amber-500/15 border-amber-500/40';
            } else if (broken.length === 0 && avgEmotion >= 3.5) {
                verdict = 'AUTHENTIC';
                verdictTitle = 'Authentic storyboard — dashboard matches reality.';
                verdictDesc = 'Your reported metrics align with the customer\'s lived experience. Continue running this audit quarterly.';
                action = 'Make this storyboard a recurring artifact in QBRs. Add a "Pixar review" cadence — refresh frames every 90 days.';
                verdictColor = 'text-green-400';
                verdictBg = 'bg-green-500/15 border-green-500/40';
            } else if (broken.length === 0) {
                verdict = 'HONEST DASHBOARD';
                verdictTitle = 'Honest dashboard, but the journey needs work.';
                verdictDesc = `No frame reports Green while the customer suffers. The average emotion is only ${avgEmotion.toFixed(1)} out of 5.`;
                action = `The reporting is sound, so fix the journey. Start with "${worstFrame.name}".`;
                verdictColor = 'text-amber-400';
                verdictBg = 'bg-amber-500/15 border-amber-500/40';
            } else if (broken.length <= 2) {
                verdict = 'PARTIAL LIE';
                verdictTitle = 'Partial Green-Light Lie — small but real divergence.';
                verdictDesc = `${broken.length} frame(s) report Green but the customer feels ≤ Frustrated. Even a small lie compounds — Airbnb\'s "lockbox anxiety" was a single broken frame that capped growth.`;
                action = `Fix the worst broken frame this sprint: "${worstFrame.name}". Then re-run the storyboard audit.`;
                verdictColor = 'text-amber-400';
                verdictBg = 'bg-amber-500/15 border-amber-500/40';
            } else {
                verdict = 'GREEN-LIGHT LIE';
                verdictTitle = 'Systemic Green-Light Lie — dashboards mislead leadership.';
                verdictDesc = `${broken.length} frame(s) (${lieGap}%) report Green while the customer suffers. Your operations dashboard is materially misleading the executive committee.`;
                action = 'Take this storyboard to the next operations review. Insist on changing the dashboard\'s definition of "Green" until it includes customer emotion as a leading indicator.';
                verdictColor = 'text-red-400';
                verdictBg = 'bg-red-500/15 border-red-500/40';
            }

            this.result = {
                total, broken, unseen: unseen.length, avgEmotion: Math.round(avgEmotion * 10) / 10,
                reportedGreen, reportedRedAmber, lowEmotion, lieGap, authenticity,
                worstFrame,
                verdict, verdictTitle, verdictDesc, action, verdictColor, verdictBg
            };

            try {
                window.StorageHelpers?.save('storyboard', {
                    journeyName: this.journeyName,
                    frames: this.frames.map(f => ({ name: f.name, dashboardStatus: f.dashboardStatus, customerEmotion: f.customerEmotion, customerReality: f.customerReality })),
                    lieGap, authenticity, verdict,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        loadStarter() {
            window.ForgeRuns?.cancel(this);
            this.frames = this.starterFrames.map((f, i) => ({ ...f, id: i + 1 }));
            this.nextId = this.frames.length + 1;
            this.result = null;
        },

        clearAll() {
            window.ForgeRuns?.cancel(this);
            this.frames = [];
            this.nextId = 1;
            this.result = null;
        },

        generatePrompt() {
            if (!this.result || this.result.error) return '';
            const r = this.result;
            const brokenList = r.broken.length
                ? r.broken.map(f => `- "${f.name}": dashboard ${f.dashboardStatus.toUpperCase()}, customer ${this.emotionMeta(f.customerEmotion).label} — ${f.customerReality || '(no notes)'}`).join('\n')
                : r.unseen ? `(none show a false Green, but ${r.unseen} have no data while the customer suffers)` : '(no broken frames)';

            return `ACT AS: A Customer Experience Lead applying the Snow White / Storyboard-Audit pattern (book Ch.8) to a banking journey.

## DATA (STORYBOARD AUDIT)
- **Journey**: ${this.journeyName}
- **Frames audited**: ${r.total}
- **Average customer emotion**: ${r.avgEmotion}/5
- **Frames reporting Green**: ${r.reportedGreen}/${r.total}
- **Broken frames** (Green dashboard / suffering customer): ${r.broken.length}
- **Green-Light Lie gap**: ${r.lieGap}%
- **Storyboard Authenticity score**: ${r.authenticity}/100
- **Worst frame**: "${r.worstFrame.name}" (emotion ${this.emotionMeta(r.worstFrame.customerEmotion).label})

### Broken frames
${brokenList}

## YOUR MISSION
1. **The Pixar reframe** (3 sentences): Translate the worst frame into a 3-sentence emotional vignette as if it were a children's book. Force leadership to FEEL the broken moment.
2. **The Dashboard Fix**: ${r.broken.length ? 'Propose ONE specific change to the operations dashboard so this broken frame stops showing Green. The change should be measurable in 30 days.' : r.unseen ? 'The dashboard has no data for ' + r.unseen + ' frame(s) where the customer suffers. Propose ONE metric that would show the worst one within 30 days.' : 'No frame is broken. Propose ONE specific check that keeps the dashboard this honest.'}
3. **The Sprint Action**: ${r.action}
4. **Anti-pattern watch**: Name the failure mode where leadership sees this storyboard, agrees, then ignores it because the dashboard "still looks good."
5. **The Airbnb Parallel**: Briefly explain the Snow White pattern (Brian Chesky hired a Pixar animator) and how the SAME pattern applies to the broken frame above.

TONE: Story-first, emotional, executive-ready. End with: "If we don't fix this frame in 90 days, here is who switches to a competitor first."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Storyboard prompt copied.', 'success');
            });
        }
    }));
});
