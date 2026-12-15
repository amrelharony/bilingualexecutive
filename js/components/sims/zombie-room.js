// Ch.4 — Zombie Scrum ceremony debugger
document.addEventListener('alpine:init', () => {
    Alpine.data('zombieRoomComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        metrics: { roomsEscaped: 0, totalScore: 0, perfectRooms: 0, comboBonuses: 0 },
        history: [],
        outcome: null,
        currentRoom: null,
        timer: 180,
        timerInterval: null,
        phase: 'diagnose',
        selectedDiagnosis: null,
        diagnosesTried: [],
        diagnosisResult: null,
        selectedFix: null,
        fixResult: null,
        attempts: 0,
        hintsUsed: 0,
        showHint: false,
        fixedRooms: [],

        // Room dependencies: key depends on value (must fix value first)
        dependencies: {
            'Review': 'Planning',     // Cannot fix Review until Planning is fixed
            'Retro': 'Daily'          // Cannot fix Retro until Daily is fixed
        },

        rooms: [
            {
                id: 1, ceremony: 'Sprint Planning', key: 'Planning',
                title: 'The Planning Tomb',
                description: 'A team of twelve stares at a massive Jira board. The Product Owner reads user stories verbatim from a document while developers scroll their phones. Nobody asks questions. The "estimates" are whatever the PO pre-filled. The sprint backlog is copy-paste of the last three sprints. A developer mutters "we never finish these anyway."',
                hint: 'Look at WHO is doing the talking. Is this a conversation or a broadcast? The anti-pattern is about participation, not content.',
                diagnoses: [
                    { id: 'a', text: 'The team is lazy and disengaged.', correct: false, feedback: 'Labeling the team as lazy misses the systemic dysfunction. Engagement is a symptom, not a cause.' },
                    { id: 'b', text: 'No shared understanding of goals. Planning is a one-way broadcast, not collaborative design.', correct: true, feedback: 'Correct. Planning has degenerated into status-reading instead of collaborative commitment to a Sprint Goal.' },
                    { id: 'c', text: 'The estimates are wrong. They need better estimation techniques.', correct: false, feedback: 'Better estimation does not fix a ceremony where nobody understands what they are building.' }
                ],
                fixes: [
                    { id: 'x', text: 'Introduce Planning Poker for better estimates.', correct: false, feedback: 'Planning Poker is a tool, not a fix. If people do not understand the work, they just play random cards.' },
                    { id: 'y', text: 'Start with a clear Sprint Goal. Team breaks down stories together. PO explains "why," developers design "how."', correct: true, feedback: 'This transforms planning from passive broadcast into active collaboration. Developers who design the solution own the commitment.' },
                    { id: 'z', text: 'Reduce sprint length to 1 week so there is less to plan.', correct: false, feedback: 'Shorter sprints with broken planning just means more frequent zombie ceremonies.' }
                ]
            },
            {
                id: 2, ceremony: 'Daily Standup', key: 'Daily',
                title: 'The Status Report Crypt',
                description: 'Fifteen people stand in a circle. Each delivers a monotone status report to the Scrum Master who types notes. "Yesterday I worked on JIRA-4521. Today I will work on JIRA-4521. No blockers." Times fifteen. It takes 38 minutes. Nobody listens. The SM asks "any blockers?" and everyone says no, even though three people are clearly stuck.',
                hint: 'Who is the audience? If updates go TO the Scrum Master instead of TO each other, the ceremony has lost its purpose.',
                diagnoses: [
                    { id: 'a', text: 'Too many people. Split into smaller groups.', correct: false, feedback: 'Splitting creates two zombie standups. The core dysfunction is the format, not the headcount.' },
                    { id: 'b', text: 'No psychological safety to admit blockers.', correct: false, feedback: 'Safety matters, but the format itself kills collaboration. Reporting TO a SM instead of WITH each other is the problem.' },
                    { id: 'c', text: 'Standup is a status report to the SM instead of team synchronization. Format rewards individual reporting over collaboration.', correct: true, feedback: 'Correct. The three questions format has degenerated into individual status reporting. Nobody syncs on the Sprint Goal.' }
                ],
                fixes: [
                    { id: 'x', text: 'Enforce strict 15-minute timebox and penalize overtime.', correct: false, feedback: 'Time-boxing a broken format just makes it a faster zombie ceremony.' },
                    { id: 'y', text: 'Walk the board. Focus on work, not people. "What needs to happen to move these items to Done?"', correct: true, feedback: 'Walking the board shifts focus from individual status to collective flow. Naturally surfaces blockers and encourages swarming.' },
                    { id: 'z', text: 'Replace with async Slack update by 9 AM.', correct: false, feedback: 'Async updates eliminate the synchronization benefit. You replaced a zombie meeting with a zombie Slack channel.' }
                ]
            },
            {
                id: 3, ceremony: 'Sprint Review', key: 'Review',
                title: 'The Demo Dungeon',
                description: 'The team presents completed work via a 45-slide PowerPoint. No working software shown. The PO narrates what "would" happen. Stakeholders nod politely and check email. Someone asks "when will it be done?" and the PO says "next sprint" for the third sprint in a row. No feedback collected.',
                hint: 'What is being inspected? If the answer is "slides about software" instead of "working software," you found the anti-pattern.',
                diagnoses: [
                    { id: 'a', text: 'Stakeholders do not care and need more engagement.', correct: false, feedback: 'Stakeholders check out because there is nothing to engage WITH. Slides about work are not the actual work.' },
                    { id: 'b', text: 'Team is not finishing work, so they cannot demo real software.', correct: false, feedback: 'Unfinished work is a factor, but the bigger issue is the ceremony is designed as a presentation, not an inspection.' },
                    { id: 'c', text: 'Review has become a presentation instead of inspection. No working software, no feedback loop, no adaptation.', correct: true, feedback: 'Correct. The Sprint Review exists to inspect the increment and adapt the backlog. Slides replace inspection with narrative.' }
                ],
                fixes: [
                    { id: 'x', text: 'Demo working software live. Let stakeholders interact. Collect specific feedback for next sprint.', correct: true, feedback: 'Live demos with stakeholder interaction create real feedback. "Let me try that" is worth more than 45 slides.' },
                    { id: 'y', text: 'Send a recording beforehand so stakeholders can watch at 2x speed.', correct: false, feedback: 'A recording eliminates the interactive feedback that makes the review valuable.' },
                    { id: 'z', text: 'Create better slides with screenshots and mockups.', correct: false, feedback: 'Better slides are still slides. The Sprint Review is a feedback ceremony, not a presentation ceremony.' }
                ]
            },
            {
                id: 4, ceremony: 'Retrospective', key: 'Retro',
                title: 'The Retro Wasteland',
                description: 'The team fills sticky notes for "What went well / What to improve / Action items." The same three actions appear every sprint: "Better communication," "More testing," "Less meetings." Nobody owns the actions. Last sprint\'s actions were never revisited. Two developers say "this is a waste of time." Retro ends 20 minutes early.',
                hint: 'What happened to LAST sprint\'s action items? If nobody can answer that question, you found the root cause.',
                diagnoses: [
                    { id: 'a', text: 'Retro fatigue. They need a new format like sailboat or 4Ls.', correct: false, feedback: 'A new format on a broken foundation gives zombie stickies in a different shape. The format is not the problem.' },
                    { id: 'b', text: 'No teeth. Actions are vague, unowned, never followed up. The ceremony has proven useless through repeated failure to create change.', correct: true, feedback: 'Correct. A retrospective that produces no change is worse than no retrospective. It teaches the team that improvement is performative.' },
                    { id: 'c', text: 'Management needs to attend to ensure action items get priority.', correct: false, feedback: 'Management presence kills psychological safety. The issue is accountability, not authority.' }
                ],
                fixes: [
                    { id: 'x', text: 'Start by reviewing last sprint\'s actions. One specific, owned, measurable action. Check progress next sprint. No new actions until old ones complete.', correct: true, feedback: 'Follow-through is the cure. One real improvement per sprint, owned by a named person, verified next retro. This rebuilds trust.' },
                    { id: 'y', text: 'Make retros optional. If the team finds no value, do not force it.', correct: false, feedback: 'Canceling eliminates the only structured improvement mechanism. Fix the retro, do not abandon it.' },
                    { id: 'z', text: 'Bring in an external facilitator for more engaging exercises.', correct: false, feedback: 'External facilitation is temporary. The team must own their improvement process.' }
                ]
            },
            {
                id: 5, ceremony: 'Backlog Refinement', key: 'Refinement',
                title: 'The Refinement Graveyard',
                description: 'The PO presents a 340-item backlog sorted by MoSCoW. Stories are one-liners: "As a user, I want to login." No acceptance criteria. No technical discussion. Team asked to estimate unseen stories in 2-minute windows. PO gets frustrated when devs ask questions: "Just estimate it, we\'ll figure out details during the sprint." Half the backlog untouched for 6 months.',
                hint: 'What is the PURPOSE of refinement? If it is "getting numbers on stories," you are treating the symptom. If it is "creating shared understanding," you found the cure.',
                diagnoses: [
                    { id: 'a', text: 'Backlog too large. Needs aggressive pruning.', correct: false, feedback: 'Pruning helps but even a small backlog of vague one-liners produces garbage estimates and sprint chaos.' },
                    { id: 'b', text: 'Refinement treated as estimation instead of shared understanding. Stories lack detail, making estimation meaningless.', correct: true, feedback: 'Correct. Refinement creates shared understanding. Estimating a one-liner is like pricing a house from a Post-it note.' },
                    { id: 'c', text: 'Team needs better estimation skills and story point training.', correct: false, feedback: 'No estimation technique compensates for undefined work. Story points on undefined stories are random numbers with extra steps.' }
                ],
                fixes: [
                    { id: 'x', text: 'Switch to #NoEstimates. Just pick items and start.', correct: false, feedback: '#NoEstimates with one-liners means discovering unknowns mid-sprint. That is worse.' },
                    { id: 'y', text: 'Focus on top 10 items only. Add acceptance criteria collaboratively. Discuss technical approach. Split stories to 2-day size. Archive anything untouched 3 months.', correct: true, feedback: 'This transforms refinement from mass-estimation into focused understanding. Small, well-understood stories are the foundation of predictable delivery.' },
                    { id: 'z', text: 'Have PO write detailed specs before refinement so team just reviews and estimates.', correct: false, feedback: 'Detailed specs from one person recreate waterfall inside agile. Refinement is valuable because devs and PO create understanding TOGETHER.' }
                ]
            }
        ],

        isDependencyMet(roomKey) {
            const dep = this.dependencies[roomKey];
            if (!dep) return true;
            return this.fixedRooms.includes(dep);
        },

        start() {
            Alpine.store('gamification').trackToolUse('zombieroom', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.timer = 180;
            this.metrics = { roomsEscaped: 0, totalScore: 0, perfectRooms: 0, comboBonuses: 0 };
            this.history = [];
            this.outcome = null;
            this.fixedRooms = [];
            this.hintsUsed = 0;
            this.loadRound();
            this.startTimer();
        },

        startTimer() {
            if (this.timerInterval) clearInterval(this.timerInterval);
            this.timerInterval = setInterval(() => {
                this.timer--;
                if (this.timer <= 0) { this.stopTimer(); this.endGame(); }
            }, 1000);
        },

        stopTimer() {
            if (this.timerInterval) { clearInterval(this.timerInterval); this.timerInterval = null; }
        },

        loadRound() {
            if (this.round >= this.rooms.length || this.timer <= 0) { this.endGame(); return; }
            this.currentRoom = this.rooms[this.round];
            this.phase = 'diagnose';
            this.selectedDiagnosis = null;
            this.diagnosesTried = [];
            this.diagnosisResult = null;
            this.selectedFix = null;
            this.fixResult = null;
            this.attempts = 0;
            this.showHint = false;
        },

        useHint() {
            this.showHint = true;
            this.hintsUsed++;
            this.timer = Math.max(0, this.timer - 10); // Hints cost 10 seconds
        },

        submitDiagnosis(diagnosisId) {
            const diagnosis = this.currentRoom.diagnoses.find(d => d.id === diagnosisId);
            this.selectedDiagnosis = diagnosisId;
            this.diagnosesTried.push(diagnosisId);
            this.diagnosisResult = { correct: diagnosis.correct, feedback: diagnosis.feedback };

            if (diagnosis.correct) {
                this.metrics.totalScore += 3;
                this.phase = 'fix';
            } else {
                this.attempts++;
                if (this.attempts >= 2) {
                    const correct = this.currentRoom.diagnoses.find(d => d.correct);
                    this.diagnosisResult.feedback += ` The correct diagnosis: "${correct.text}"`;
                    this.phase = 'fix';
                }
            }
        },

        submitFix(fixId) {
            const fix = this.currentRoom.fixes.find(f => f.id === fixId);
            this.selectedFix = fixId;
            this.fixResult = { correct: fix.correct, feedback: fix.feedback };

            if (fix.correct) {
                this.metrics.totalScore += 2;
                this.metrics.roomsEscaped++;
                this.fixedRooms.push(this.currentRoom.key);

                if (this.attempts === 0 && this.diagnosisResult?.correct) {
                    this.metrics.perfectRooms++;
                }

                // Combo bonus: fixing a dependent room right after its dependency = +3 pts
                const dep = this.dependencies[this.currentRoom.key];
                if (dep && this.fixedRooms.includes(dep)) {
                    const depIdx = this.fixedRooms.indexOf(dep);
                    if (depIdx === this.fixedRooms.length - 2) { // Fixed right before this one
                        this.metrics.totalScore += 3;
                        this.metrics.comboBonuses++;
                    }
                }
            }

            // Check dependency status for narrative
            let depNote = '';
            if (!this.isDependencyMet(this.currentRoom.key) && fix.correct) {
                depNote = ' (Note: This room\'s dependency was not met, but your fix is still valid knowledge.)';
            }

            this.history.push({
                room: this.round + 1, ceremony: this.currentRoom.ceremony,
                diagnoses: this.diagnosesTried.slice(), fixId,
                diagnosisCorrect: this.diagnosisResult?.correct || false,
                fixCorrect: fix.correct, attempts: this.attempts,
                points: (this.diagnosisResult?.correct ? 3 : 0) + (fix.correct ? 2 : 0),
                hintUsed: this.showHint, depNote
            });

            this.phase = 'result';
        },

        nextRoom() { this.round++; this.loadRound(); },

        endGame() {
            this.stopTimer();
            const timeBonus = Math.max(0, Math.floor(this.timer / 10));
            const finalScore = this.metrics.totalScore + timeBonus;

            let won = false;
            if (finalScore >= 25) {
                this.outcome = {
                    archetype: 'Agile Hero', summary: 'You diagnosed the dysfunction and prescribed the cure. The zombies are cured.',
                    detail: `Score: ${finalScore} (base ${this.metrics.totalScore} + time ${timeBonus}). Rooms: ${this.metrics.roomsEscaped}/5. Perfect: ${this.metrics.perfectRooms}. Combos: ${this.metrics.comboBonuses}. Hints: ${this.hintsUsed}. You understand that ceremonies solve specific problems.`,
                    score: finalScore, color: 'green'
                };
                won = true;
            } else if (finalScore >= 15) {
                this.outcome = {
                    archetype: 'Ceremony Fixer', summary: 'Some rooms escaped, but zombies remain in the building.',
                    detail: `Score: ${finalScore}. Rooms: ${this.metrics.roomsEscaped}/5. The ceremonies you missed are likely the ones your own team struggles with.`,
                    score: finalScore, color: 'yellow'
                };
            } else {
                this.outcome = {
                    archetype: 'Still Zombie', summary: 'The ceremonies consumed you. You are now part of the horde.',
                    detail: `Score: ${finalScore}. Only ${this.metrics.roomsEscaped}/5 rooms escaped. Each ceremony exists to answer a specific question. If you cannot name that question, the ceremony is already dead.`,
                    score: finalScore, color: 'red'
                };
            }

            this.gameOver = true;
            if (window.StorageHelpers) {
                const previous = window.StorageHelpers.loadLatest('zombie_room_stats');
                const stats = { gamesPlayed: 0, wins: 0, bestScore: 0, totalHints: 0, verdicts: {} };
                if (previous && typeof previous === 'object' && !Array.isArray(previous)) Object.assign(stats, previous);
                stats.gamesPlayed++;
                if (won) stats.wins++;
                stats.bestScore = Math.max(stats.bestScore, finalScore);
                stats.totalHints += this.hintsUsed;
                const v = this.outcome.archetype;
                stats.verdicts[v] = (stats.verdicts[v] || 0) + 1;
                window.StorageHelpers.save('zombie_room_stats', stats);
            }
            Alpine.store('gamification').trackGameComplete(won);
        },

        restart() { this.stopTimer(); this.active = false; this.gameOver = false; this.outcome = null; },
        formatTime(seconds) { const m = Math.floor(seconds / 60); const s = seconds % 60; return `${m}:${s.toString().padStart(2, '0')}`; },

        generatePrompt() {
            const historyText = this.history.map(h =>
                `Room ${h.room} (${h.ceremony}): Diagnosis ${h.diagnosisCorrect ? 'CORRECT' : 'WRONG'}, Fix ${h.fixCorrect ? 'CORRECT' : 'WRONG'}. Points: ${h.points}/5. Hint: ${h.hintUsed ? 'Yes' : 'No'}${h.depNote}`
            ).join('\n');
            return `ACT AS: An Agile Transformation Coach specializing in ceremony rehabilitation.

## ZOMBIE ROOM SIMULATION RESULTS
- **Verdict:** ${this.outcome?.archetype} (Score: ${this.outcome?.score})
- **Rooms Escaped:** ${this.metrics.roomsEscaped}/5 | **Perfect Rooms:** ${this.metrics.perfectRooms}
- **Dependencies:** Review depends on Planning, Retro depends on Daily
- **Combo Bonuses:** ${this.metrics.comboBonuses} | **Hints Used:** ${this.hintsUsed}
- **Time Remaining:** ${this.timer}s of 180s

## ROOM-BY-ROOM
${historyText}

## YOUR MISSION
1. **Dependency Analysis:** Review and Retro depend on Planning and Daily. Did I fix them in the right order?
2. **Pattern Recognition:** Which ceremony dysfunctions appear in my own team? What are the early warning signs?
3. **Root Cause:** For each room I got wrong, what is the ONE question that ceremony should answer?
4. **Recovery Plan:** Give me a 4-week ceremony rehabilitation program for a real team.
5. **Measurement:** How do I measure whether a ceremony is alive or zombified? What metrics matter?

TONE: Practical, coaching-focused. Think of a patient Scrum Master mentoring a new team lead.`;
        }
    }));
});
