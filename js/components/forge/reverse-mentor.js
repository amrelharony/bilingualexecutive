document.addEventListener('alpine:init', () => {
    Alpine.data('reverseMentorComponent', () => ({
        inputs: {
            numSeniors: 5,
            numJuniors: 5,
            seniorityGap: 3,
            topics: {
                cloud: false, ai: false, agile: false, data: false,
                ux: false, apis: false, devops: false, security: false
            },
            duration: 3,
            opportunityCostPerHour: 150
        },
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        topicLabels: {
            cloud: 'Cloud & Infrastructure',
            ai: 'AI & Machine Learning',
            agile: 'Agile & Modern Delivery',
            data: 'Data & Analytics',
            ux: 'UX & Design Thinking',
            apis: 'APIs & Integration',
            devops: 'DevOps & CI/CD',
            security: 'Cybersecurity'
        },

        // Prerequisites: topic A requires topic B first
        prerequisites: {
            devops: 'cloud',
            ai: 'data',
            apis: 'cloud',
            security: 'cloud'
        },

        topicSequences: {
            cloud: [
                { title: 'Cloud Fundamentals & Shared Responsibility', week: 1 },
                { title: 'Serverless & Containers', week: 2 },
                { title: 'Cost Optimization & FinOps', week: 3 },
                { title: 'Multi-cloud Strategy', week: 4 }
            ],
            ai: [
                { title: 'AI/ML Basics & Use Cases', week: 1 },
                { title: 'Prompt Engineering & GenAI', week: 2 },
                { title: 'Responsible AI & Bias', week: 3 },
                { title: 'AI Product Strategy', week: 4 }
            ],
            agile: [
                { title: 'Agile Mindset vs. Ceremonies', week: 1 },
                { title: 'Sprint Mechanics & Estimation', week: 2 },
                { title: 'Continuous Delivery', week: 3 },
                { title: 'Scaling Agile (SAFe/LeSS)', week: 4 }
            ],
            data: [
                { title: 'Data Literacy & SQL Basics', week: 1 },
                { title: 'Data Pipelines & ETL', week: 2 },
                { title: 'Data Governance & Quality', week: 3 },
                { title: 'Self-Service Analytics', week: 4 }
            ],
            ux: [
                { title: 'User Research Methods', week: 1 },
                { title: 'Prototyping & Wireframing', week: 2 },
                { title: 'Accessibility & Inclusive Design', week: 3 },
                { title: 'Design Systems', week: 4 }
            ],
            apis: [
                { title: 'REST & API-First Thinking', week: 1 },
                { title: 'API Security & OAuth', week: 2 },
                { title: 'Event-Driven Architecture', week: 3 },
                { title: 'API Monetization', week: 4 }
            ],
            devops: [
                { title: 'Git & Version Control', week: 1 },
                { title: 'CI/CD Pipelines', week: 2 },
                { title: 'Infrastructure as Code', week: 3 },
                { title: 'Observability & Monitoring', week: 4 }
            ],
            security: [
                { title: 'Zero Trust Principles', week: 1 },
                { title: 'Threat Modeling', week: 2 },
                { title: 'Security in SDLC', week: 3 },
                { title: 'Incident Response', week: 4 }
            ]
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('reversementor', 'forge');
            Alpine.store('gamification').trackCalculation('Reverse Mentor');

            const selectedTopics = Object.entries(this.inputs.topics).filter(([, v]) => v).map(([k]) => k);
            if (selectedTopics.length === 0) return _toast('Select at least one topic.', 'warning');
            if (this.inputs.numSeniors < 1 || this.inputs.numJuniors < 1) return _toast('Need at least 1 senior and 1 junior.', 'warning');

            this.result = null;

            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const i = this.inputs;
            const seniors = parseInt(i.numSeniors, 10);
            const juniors = parseInt(i.numJuniors, 10);
            const months = parseInt(i.duration, 10);
            const seniorityGap = parseInt(i.seniorityGap, 10) || 3;
            const costPerHour = Number(i.opportunityCostPerHour);
            const selectedTopics = Object.entries(i.topics).filter(([, v]) => v).map(([k]) => k);

            // --- Topic sequencing by prerequisite ---
            const orderedTopics = [];
            const added = new Set();
            const addTopic = (t) => {
                if (added.has(t)) return;
                if (this.prerequisites[t] && selectedTopics.includes(this.prerequisites[t]) && !added.has(this.prerequisites[t])) {
                    addTopic(this.prerequisites[t]);
                }
                orderedTopics.push(t);
                added.add(t);
            };
            selectedTopics.forEach(t => addTopic(t));

            // --- Matching Score = topic_overlap x seniority_gap x availability ---
            const availability = Math.min(seniors, juniors) / Math.max(seniors, juniors);
            const topicOverlap = selectedTopics.length / 8;
            const matchingScore = Math.round(topicOverlap * (seniorityGap / 5) * availability * 100);

            // --- Pairs ---
            const pairs = [];
            for (let s = 0; s < seniors; s++) {
                const juniorIdx = s % juniors;
                const assignedTopic = orderedTopics[s % orderedTopics.length];
                pairs.push({
                    senior: `Senior ${s + 1}`,
                    junior: `Junior ${juniorIdx + 1}`,
                    primaryTopic: this.topicLabels[assignedTopic],
                    topicKey: assignedTopic
                });
            }

            // --- Session structure: 45 min ---
            const sessionStructure = [
                { time: '0-10 min', activity: 'Context Setting', desc: 'Senior shares a current business challenge; Junior maps it to the tech topic' },
                { time: '10-30 min', activity: 'Deep Dive', desc: 'Junior teaches the concept with live demo or hands-on exercise' },
                { time: '30-45 min', activity: 'Application Workshop', desc: 'Together, apply the concept to the Senior\'s real business problem. Define one action item.' }
            ];

            const totalWeeks = months * 4;
            const totalSessions = totalWeeks;
            const sessionHours = 0.75;

            // --- Progress metrics per pair ---
            const progressMetrics = [
                { metric: 'Knowledge Transfer Score', method: 'Senior self-rates understanding 1-5 after each session', target: '4+ by month 2' },
                { metric: 'Application Count', method: 'Track times senior applied new knowledge in meetings/decisions', target: '3+ per month' },
                { metric: 'Confidence Level', method: 'Junior rates presentation comfort 1-5', target: '4+ by month 2' },
                { metric: 'Business Impact Story', method: 'Document one concrete business outcome per pair', target: '1+ per pair by program end' },
                { metric: 'Pair NPS', method: 'Monthly NPS survey: would you recommend to a colleague?', target: 'NPS > 50' }
            ];

            // --- Topic plan with prerequisite ordering ---
            const topicPlan = orderedTopics.map((t, idx) => ({
                topic: this.topicLabels[t],
                sequence: this.topicSequences[t].slice(0, months),
                prerequisite: this.prerequisites[t] ? this.topicLabels[this.prerequisites[t]] : 'None',
                order: idx + 1
            }));

            // --- Cost Model ---
            const totalHours = seniors * totalSessions * sessionHours;
            const programCost = Math.round(totalHours * costPerHour);

            // --- Expected ROI ---
            const capabilityUplift = Math.round(seniorityGap * selectedTopics.length * 0.15 * 100);
            const decisionQualityImprovement = Math.round(matchingScore * 0.3);
            const expectedROI = capabilityUplift + decisionQualityImprovement;

            this.result = {
                pairs,
                sessionStructure,
                topicPlan,
                progressMetrics,
                matchingScore,
                orderedTopics: orderedTopics.map(t => this.topicLabels[t]),
                totalSessions,
                totalWeeks,
                totalHours: totalHours.toFixed(0),
                programCost,
                capabilityUplift,
                decisionQualityImprovement,
                expectedROI
            };

            this.renderCharts();

            if (window.StorageHelpers) {
                window.StorageHelpers.save('reverseMentor', {
                    inputs: { numSeniors: seniors, numJuniors: juniors, duration: months, topics: selectedTopics },
                    result: { matchingScore, programCost, expectedROI, pairsCount: pairs.length },
                    timestamp: Date.now()
                });
            }
        },

        renderCharts() {
            if (!window.ChartHelpers) return;

            const barData = {
                labels: this.result.pairs.map(p => `${p.senior}`),
                datasets: [{
                    label: 'Topic Focus',
                    data: this.result.pairs.map(() => this.result.totalSessions / this.result.pairs.length),
                    backgroundColor: this.result.pairs.map((_, i) => {
                        const colors = ['rgba(59,130,246,0.7)', 'rgba(16,185,129,0.7)', 'rgba(245,158,11,0.7)', 'rgba(239,68,68,0.7)', 'rgba(139,92,246,0.7)'];
                        return colors[i % colors.length];
                    })
                }]
            };

            this.$nextTick(() => {
                const canvas = document.getElementById('mentor-chart');
                if (canvas) {
                    if (this.chartInstance) this.chartInstance.destroy();
                    this.chartInstance = window.ChartHelpers.bar(canvas, barData, 'Sessions per Pair');
                }
            });
        },

        generatePrompt() {
            if (!this.result) return 'Generate program first.';
            const r = this.result;
            const i = this.inputs;

            const pairText = r.pairs.map(p => `${p.senior} <-> ${p.junior} | Focus: ${p.primaryTopic}`).join('\n');
            const topicText = r.topicPlan.map(t => `${t.order}. ${t.topic} (prerequisite: ${t.prerequisite}): ${t.sequence.map(s => s.title).join(' -> ')}`).join('\n');

            return `ACT AS: A Chief People Officer and Reverse Mentoring Program Architect.

## REVERSE MENTORING PROGRAM
- **Seniors:** ${i.numSeniors} | **Juniors:** ${i.numJuniors} | **Seniority Gap:** ${i.seniorityGap}/5
- **Duration:** ${i.duration} months (${r.totalWeeks} weeks, ${r.totalSessions} sessions/pair)
- **Matching Score:** ${r.matchingScore}/100 (topic_overlap x seniority_gap x availability)
- **Investment:** ~${r.totalHours} hours (~$${r.programCost.toLocaleString()} at $${i.opportunityCostPerHour}/hr)

## EXPECTED ROI
- Capability Uplift: ${r.capabilityUplift}%
- Decision Quality Improvement: ${r.decisionQualityImprovement}%
- Combined Expected ROI: ${r.expectedROI}%

## PAIRINGS
${pairText}

## SESSION STRUCTURE (45 minutes)
${r.sessionStructure.map(s => `${s.time}: ${s.activity} -- ${s.desc}`).join('\n')}

## TOPIC SEQUENCES (prerequisite-ordered: Cloud before DevOps, Data before AI)
${topicText}

## PROGRESS METRICS PER PAIR
${r.progressMetrics.map(m => `${m.metric}: ${m.method} (Target: ${m.target})`).join('\n')}

## YOUR MISSION
1. **Matching Optimization:** Given a matching score of ${r.matchingScore}, how should I improve pair assignments for maximum learning asymmetry?
2. **Session Design Critique:** Is the 10/20/15 split optimal? Propose an alternative structure for technical vs. strategic topics.
3. **Executive Pitch:** Write a 3-sentence pitch for why the CEO should mandate this program across the organization.
4. **Failure Modes:** Top 3 reasons reverse mentoring programs fail, with specific prevention for each.
5. **Scale Plan:** How do I turn the ${r.pairs.length} successful pairs into internal evangelists for a company-wide rollout?

TONE: People-first, evidence-based, organizationally savvy. Think Google's g2g program meets executive development.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
            }
        },

        reset() {
            window.ForgeRuns?.cancel(this);
            this.inputs = {
                numSeniors: 5, numJuniors: 5, seniorityGap: 3,
                topics: { cloud: false, ai: false, agile: false, data: false, ux: false, apis: false, devops: false, security: false },
                duration: 3, opportunityCostPerHour: 150
            };
            this.result = null;
            if (this.chartInstance) { this.chartInstance.destroy(); this.chartInstance = null; }
        }
    }));
});
