document.addEventListener('alpine:init', () => {
    Alpine.data('gembaWalkComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        metrics: { insight: 0, trust: 50, compoundInsight: 0 },
        history: [],
        outcome: null,
        currentDept: null,
        selectedQuestion: null,
        questionRevealed: false,
        bonusQuestion: null,
        bonusAvailable: false,
        visitOrder: [],

        departments: [
            {
                id: 'dev', name: 'Dev Team',
                scene: 'You enter the open-plan engineering floor. Screens glow with Jira boards and terminal windows. Priya, the team lead, greets you warmly but her eyes dart to a Slack notification. Two developers are in a heated whisper near the whiteboard. A deployment countdown reads "14:32:07".',
                hidden: 'The team is shipping code without proper testing because the QA environment has been broken for 3 weeks. Nobody escalated because the last person who did was branded "not a team player."',
                compoundUnlock: 'branch',
                questions: [
                    {
                        text: '"Walk me through what happens from the moment a developer finishes code to when a customer sees it."',
                        quality: 'good',
                        baseInsight: 20, baseTrust: 5,
                        response: 'Priya hesitates. "Well... in theory we have a staging environment. But honestly? We\'ve been deploying straight to production for about three weeks now. Our QA environment went down and..." She glances at her team. "Nobody wanted to be the one to say we need to slow down."',
                        highTrustBonus: 'Priya continues: "And there\'s more. The reason nobody escalated? Last time someone flagged a problem to management, they got put on a PIP. The culture punishes honesty."',
                    },
                    {
                        text: '"Are you hitting your sprint commitments?"',
                        quality: 'mediocre',
                        baseInsight: 5, baseTrust: 0,
                        response: 'Priya brightens. "Absolutely! 95% of story points last three sprints." She gestures at a velocity chart trending upward. A developer behind her subtly shakes his head but quickly looks away.',
                        highTrustBonus: null
                    },
                    {
                        text: '"I need a status report on all active projects by end of day."',
                        quality: 'bad',
                        baseInsight: 0, baseTrust: -10,
                        response: 'Priya\'s face becomes a professional mask. "Of course. I\'ll have the team pull together a deck." The energy shifts. Keyboards click louder. Nobody makes eye contact. You are now another manager who wants reports instead of understanding.',
                        highTrustBonus: null
                    }
                ]
            },
            {
                id: 'risk', name: 'Risk & Compliance Office',
                scene: 'The Risk floor is quieter, more formal. Marcus, the CRO, meets you in a conference room with a printed agenda. Binders of policy documents sit on a shelf. A framed "Zero Tolerance for Non-Compliance" poster hangs prominently.',
                hidden: 'The risk team has been rubber-stamping approvals for AI models because they lack the ML expertise to assess them. They are terrified of admitting this gap.',
                compoundUnlock: 'data',
                questions: [
                    {
                        text: '"Show me the last three risk assessments that were rejected or sent back for revision."',
                        quality: 'good',
                        baseInsight: 20, baseTrust: 5,
                        response: 'Marcus shifts. "Rejected? Well, we have a very collaborative process..." He opens a folder -- every assessment in the past quarter is marked "Approved." "The truth is, our team doesn\'t have the ML expertise to challenge the data science models. We\'re approving things we don\'t understand."',
                        highTrustBonus: 'Marcus adds quietly: "I have three team members who are actively looking for other jobs because they feel ethically compromised. If one of these AI models causes harm, it\'s on us."'
                    },
                    {
                        text: '"How is the team adapting to new regulatory requirements?"',
                        quality: 'mediocre',
                        baseInsight: 5, baseTrust: 0,
                        response: '"We\'re well-positioned," Marcus says, pulling out a compliance matrix. All boxes green. It looks too perfect. He walks you through three regulatory changes. It sounds rehearsed, the kind of answer that satisfies auditors but reveals nothing.',
                        highTrustBonus: null
                    },
                    {
                        text: '"I want to see your approval rates improve. We need to move faster on launches."',
                        quality: 'bad',
                        baseInsight: 0, baseTrust: -10,
                        response: 'Marcus\'s jaw tightens. "We take our governance responsibilities seriously. If you want faster approvals, I\'ll need that in writing." You have pushed the risk team further into rubber-stamping. They will approve everything and document that you told them to.',
                        highTrustBonus: null
                    }
                ]
            },
            {
                id: 'branch', name: 'Branch Operations',
                scene: 'You visit the Westside branch during peak hours. Janet, branch manager for 18 years, is helping an elderly customer. Three customers wait in line. A digital kiosk has an "Out of Order" sign. Staff toggle between two different systems. Hand-written cheat sheets are taped below every monitor.',
                hidden: 'Branch staff built an elaborate Excel workaround system because official tools are nearly unusable. They process 40% of transactions through a backdoor workflow nobody at HQ knows about.',
                compoundUnlock: null,
                questions: [
                    {
                        text: '"Can you walk me through exactly how you handle a new account opening? Show me on the screen."',
                        quality: 'good',
                        baseInsight: 20, baseTrust: 5,
                        response: 'Janet sits you at a terminal. "So officially we use the new digital platform..." She clicks through three screens. An error pops up. "This happens 30% of the time. So what we actually do is..." She opens a hidden Excel spreadsheet with macros. "Maria from downtown made it. It processes 200 accounts a month."',
                        highTrustBonus: 'Janet adds: "You know what the worst part is? We sent this workaround to the digital team eight months ago. They said they would fix the real system. We are still waiting. So we just keep using Excel. At least it works."'
                    },
                    {
                        text: '"How are customers responding to the new digital services?"',
                        quality: 'mediocre',
                        baseInsight: 5, baseTrust: 0,
                        response: '"The customers love having options," Janet says diplomatically, gesturing at the broken kiosk. She shares stable NPS scores. Everything sounds fine, rehearsed. She has been through enough management visits to know what they want to hear.',
                        highTrustBonus: null
                    },
                    {
                        text: '"Your branch\'s digital adoption metrics are below target. What\'s the plan to improve?"',
                        quality: 'bad',
                        baseInsight: 0, baseTrust: -10,
                        response: 'Janet\'s expression hardens. "With all due respect, have you tried using these tools? The kiosk has been broken for two months and my IT ticket is still in queue." She is now defensive and closed off. You will not learn anything else here today.',
                        highTrustBonus: null
                    }
                ]
            },
            {
                id: 'data', name: 'Data & Analytics Team',
                scene: 'The data team works in a converted meeting room that is too small. Monitors display dashboards, Python notebooks, and a production ML monitoring screen. Kai, hired six months ago from big tech, looks exhausted. Empty energy drinks line his desk. A whiteboard reads "Data Mesh or Data Mess?" with tally marks under both.',
                hidden: 'The team has been reporting model accuracy from training data. Production performance has been degrading for months, but dashboards show the good numbers. Kai knows but feels he cannot admit it six months in.',
                compoundUnlock: null,
                questions: [
                    {
                        text: '"Show me how a model performs in production versus what was promised in the business case."',
                        quality: 'good',
                        baseInsight: 20, baseTrust: 5,
                        response: 'Kai takes a deep breath. "I\'ve been wanting someone to ask that." Two dashboards side by side. "This is what we show stakeholders -- 94% accuracy on test data." He switches. "Production reality: 71% and falling. The training data doesn\'t represent our actual customers."',
                        highTrustBonus: 'Kai adds: "And the Risk team is approving models based on our test data numbers. If they knew production accuracy was 71%, they would pull the plug. But nobody is connecting these dots across departments."'
                    },
                    {
                        text: '"Tell me about your data strategy and roadmap."',
                        quality: 'mediocre',
                        baseInsight: 5, baseTrust: 0,
                        response: 'Kai launches into a rehearsed pitch about data mesh and ML platforms. Beautiful roadmap slide. The vision is compelling but generic -- it could be any company. He avoids specifics about current state, focusing on aspirational future.',
                        highTrustBonus: null
                    },
                    {
                        text: '"I need your team to deliver the executive dashboard by Friday. CEO\'s top priority."',
                        quality: 'bad',
                        baseInsight: 0, baseTrust: -10,
                        response: 'Kai\'s eye twitches. "Sure. We\'ll make it happen." His team deflates. A data engineer mouths "here we go again." The dashboard will be built with whatever data is available, not accurate. Kai will work 80 hours this week and start updating his LinkedIn.',
                        highTrustBonus: null
                    }
                ]
            }
        ],

        start() {
            Alpine.store('gamification').trackToolUse('gemba', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.metrics = { insight: 0, trust: 50, compoundInsight: 0 };
            this.history = [];
            this.outcome = null;
            this.selectedQuestion = null;
            this.questionRevealed = false;
            this.bonusQuestion = null;
            this.bonusAvailable = false;
            this.visitOrder = [];
            this.loadRound();
        },

        loadRound() {
            if (this.round >= this.departments.length) {
                this.endGame();
                return;
            }
            this.currentDept = this.departments[this.round];
            this.selectedQuestion = null;
            this.questionRevealed = false;
            this.bonusAvailable = false;
            this.bonusQuestion = null;

            // Check if compound insight unlocks a bonus question
            const unlockedBy = this.history.find(h => {
                const dept = this.departments.find(d => d.name === h.dept);
                return dept && dept.compoundUnlock === this.currentDept.id && h.quality === 'good';
            });
            if (unlockedBy) {
                this.bonusAvailable = true;
                this.bonusQuestion = {
                    text: `"I discovered something interesting in ${unlockedBy.dept}. Can you help me understand how it connects to what happens here?"`,
                    quality: 'bonus',
                    baseInsight: 15, baseTrust: 8,
                    response: `Your cross-departmental insight creates a breakthrough moment. The team opens up in ways they never would have if you had not connected the dots. They reveal systemic issues that span both departments -- problems that no single team could see on their own.`
                };
            }
        },

        askQuestion(idx) {
            if (this.questionRevealed) return;
            const q = this.currentDept.questions[idx];
            this.processQuestion(q);
        },

        askBonusQuestion() {
            if (this.questionRevealed || !this.bonusAvailable) return;
            this.processQuestion(this.bonusQuestion);
        },

        processQuestion(q) {
            this.selectedQuestion = q;
            this.questionRevealed = true;

            let insightGain = q.baseInsight;
            let trustChange = q.baseTrust;

            // Trust > 60: good questions reveal more (high trust bonus)
            if (this.metrics.trust > 60 && q.quality === 'good' && q.highTrustBonus) {
                insightGain += 10;
                trustChange += 3;
            }

            // Compound insight: each good answer makes next dept slightly easier
            if (q.quality === 'good' || q.quality === 'bonus') {
                this.metrics.compoundInsight += 5;
            }
            insightGain += this.metrics.compoundInsight;

            // Bad questions cause trust decay
            if (q.quality === 'bad') {
                trustChange -= 5; // Extra penalty beyond base
            }

            this.metrics.insight += insightGain;
            this.metrics.trust = Math.max(0, Math.min(100, this.metrics.trust + trustChange));

            this.visitOrder.push(this.currentDept.id);

            this.history.push({
                dept: this.currentDept.name,
                question: q.text,
                quality: q.quality,
                insight: insightGain,
                trustChange: trustChange,
                revealedHidden: q.quality === 'good',
                hiddenIssue: q.quality === 'good' ? this.currentDept.hidden : null,
                wasBonus: q.quality === 'bonus',
                highTrustBonus: (this.metrics.trust > 60 && q.quality === 'good' && q.highTrustBonus) ? true : false,
                compoundInsight: this.metrics.compoundInsight,
                message: `${this.currentDept.name}: "${q.text.substring(0, 60)}..." (${q.quality}) -- Insight +${insightGain}, Trust ${trustChange >= 0 ? '+' : ''}${trustChange}`
            });
        },

        nextDepartment() {
            this.round++;
            this.loadRound();
        },

        endGame() {
            const goodQ = this.history.filter(h => h.quality === 'good').length;
            const badQ = this.history.filter(h => h.quality === 'bad').length;
            const bonusQ = this.history.filter(h => h.wasBonus).length;
            const issuesFound = this.history.filter(h => h.revealedHidden).length;
            const highTrustReveals = this.history.filter(h => h.highTrustBonus).length;

            // Determine ending based on insight + trust
            let ending, endingDescription;
            if (this.metrics.insight >= 80 && this.metrics.trust >= 60) {
                ending = 'Gemba Master';
                endingDescription = 'You asked the right questions with genuine curiosity and built enough trust for people to tell you the truth. You uncovered systemic issues that span departments and can now see the organization as it really is -- not as the dashboards show it. You are ready to lead real change.';
            } else if (this.metrics.insight >= 50 && this.metrics.trust >= 40) {
                ending = 'Developing Leader';
                endingDescription = 'You found some real issues but missed others. Your questioning technique is improving, but you need to build more trust before people will share the deepest truths. The organization revealed some of its secrets, but the biggest ones remain hidden.';
            } else if (badQ >= 2) {
                ending = 'Intimidator';
                endingDescription = 'Your directive questioning style shut people down. Teams prepared polished answers for your next visit. The real problems are now more hidden than before. You left each department knowing less than when you arrived, and the teams are less likely to speak up to anyone.';
            } else {
                ending = 'Tourist';
                endingDescription = 'You walked through the organization without seeing it. The mediocre questions generated mediocre answers. Everyone was polite, nobody was honest, and the status quo remains undisturbed. The Gemba walk became a management theater exercise.';
            }

            const won = ending === 'Gemba Master' || ending === 'Developing Leader';
            Alpine.store('gamification').trackGameComplete(won);
            this.gameOver = true;

            this.outcome = {
                won, ending, endingDescription,
                insight: this.metrics.insight,
                trust: this.metrics.trust,
                issuesFound,
                goodQuestions: goodQ,
                badQuestions: badQ,
                bonusQuestions: bonusQ,
                highTrustReveals,
                compoundInsight: this.metrics.compoundInsight,
                visitOrder: this.visitOrder,
                summary: `${ending}: Insight ${this.metrics.insight}, Trust ${this.metrics.trust}. Uncovered ${issuesFound}/4 hidden issues. ${bonusQ} bonus discoveries. ${highTrustReveals} high-trust reveals. Visit order: ${this.visitOrder.join(' -> ')}.`
            };

            window.StorageHelpers?.save('gemba', {
                ending, won,
                insight: this.metrics.insight,
                trust: this.metrics.trust,
                issuesFound, goodQuestions: goodQ,
                visitOrder: this.visitOrder,
                bonusQuestions: bonusQ,
                highTrustReveals,
                questionPath: this.history.map(h => ({ dept: h.dept, quality: h.quality }))
            });
        },

        restart() {
            this.active = false;
            this.gameOver = false;
            this.outcome = null;
        },

        generatePrompt() {
            const deptResults = this.history.map(h => {
                let entry = `- ${h.dept}: ${h.quality} question (Insight +${h.insight}, Trust ${h.trustChange >= 0 ? '+' : ''}${h.trustChange})`;
                if (h.hiddenIssue) entry += `\n  HIDDEN ISSUE UNCOVERED: ${h.hiddenIssue}`;
                if (h.wasBonus) entry += `\n  BONUS: Cross-departmental insight discovery`;
                if (h.highTrustBonus) entry += `\n  HIGH TRUST REVEAL: Extra depth unlocked because trust was above 60%`;
                return entry;
            }).join('\n');

            return `ACT AS: A Lean Leadership Coach specializing in Gemba Walk methodology.

## SIMULATION REPORT: Gemba Walk
- Ending: ${this.outcome?.ending}
- Insight: ${this.metrics.insight} | Trust: ${this.metrics.trust}
- Issues Uncovered: ${this.outcome?.issuesFound}/4
- Good Questions: ${this.outcome?.goodQuestions} | Bad: ${this.outcome?.badQuestions} | Bonus: ${this.outcome?.bonusQuestions}
- High-Trust Reveals: ${this.outcome?.highTrustReveals} (triggered when trust > 60%)
- Compound Insight Bonus: ${this.metrics.compoundInsight} (accumulated from good questions)
- Visit Order: ${this.visitOrder.join(' -> ')}

## DEPARTMENT VISITS:
${deptResults}

## ENDING: ${this.outcome?.endingDescription}

## YOUR COACHING:
1. Analyze my question choices across departments. Which questions revealed the most and why?
2. The compound insight mechanic shows how discovering issues in one department unlocks insights in another. How does this work in real Gemba practice?
3. Trust above 60% unlocked deeper reveals. What specific techniques build psychological safety during a Gemba walk?
4. Give me a script for my next real Gemba walk: the first 3 questions I should ask in any department to maximize trust and insight.`;
        }
    }));
});
