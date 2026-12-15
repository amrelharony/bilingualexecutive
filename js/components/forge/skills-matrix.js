document.addEventListener('alpine:init', () => {
    Alpine.data('skillsMatrixComponent', () => ({
        inputs: {
            bizSkills: {
                pnl: 3, risk: 3, regulation: 3, strategy: 3, customer: 3,
                marketing: 3, operations: 3, hr: 3, compliance: 3, governance: 3
            },
            techSkills: {
                cloud: 3, api: 3, data: 3, aiml: 3, devops: 3,
                security: 3, architecture: 3, ux: 3, agile: 3, analytics: 3
            }
        },
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        bizLabels: {
            pnl: 'P&L Management', risk: 'Risk Management', regulation: 'Regulation',
            strategy: 'Strategy', customer: 'Customer Experience', marketing: 'Marketing',
            operations: 'Operations', hr: 'HR / Talent', compliance: 'Compliance', governance: 'Governance'
        },

        techLabels: {
            cloud: 'Cloud', api: 'API Design', data: 'Data Engineering',
            aiml: 'AI / ML', devops: 'DevOps', security: 'Security',
            architecture: 'Architecture', ux: 'UX Design', agile: 'Agile', analytics: 'Analytics'
        },

        // Importance weights for learning gap prioritization
        importanceWeights: {
            pnl: 5, risk: 4, regulation: 3, strategy: 5, customer: 4,
            marketing: 3, operations: 3, hr: 2, compliance: 3, governance: 3,
            cloud: 5, api: 5, data: 5, aiml: 4, devops: 4,
            security: 4, architecture: 5, ux: 3, agile: 3, analytics: 4
        },

        learningResources: {
            pnl: 'Finance for Non-Finance Managers (Coursera) + CFO shadowing',
            risk: 'FRM certification prep + Risk committee observation',
            regulation: 'RegTech bootcamp + Compliance team pairing',
            strategy: 'Strategy Safari (book) + Board paper writing exercise',
            customer: 'CX Design Sprint + NPS deep-dive workshop',
            marketing: 'Growth Marketing Nanodegree + Campaign A/B testing',
            operations: 'Lean Six Sigma Green Belt + Process mining workshop',
            hr: 'People Analytics course + HR business partner pairing',
            compliance: 'Compliance officer shadowing + Policy writing exercise',
            governance: 'Corporate governance course + Board simulation',
            cloud: 'AWS Solutions Architect Associate + Cloud migration project',
            api: 'API Design Patterns (book) + Build a public API',
            data: 'dbt fundamentals + Data pipeline project',
            aiml: 'fast.ai practical course + ML model deployment project',
            devops: 'Docker/K8s hands-on lab + CI/CD pipeline build',
            security: 'OWASP Top 10 workshop + Threat modeling exercise',
            architecture: 'System Design Interview prep + Architecture kata',
            ux: 'Don Norman Design of Everyday Things + Figma project',
            agile: 'PSM-I certification + Sprint facilitation practice',
            analytics: 'Mode Analytics tutorial + Dashboard building project'
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('skillmatrix', 'forge');
            Alpine.store('gamification').trackCalculation('Skills Matrix');

            this.result = null;

            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const biz = this.inputs.bizSkills;
            const tech = this.inputs.techSkills;

            const bizValues = Object.values(biz).map(Number);
            const techValues = Object.values(tech).map(Number);

            const bizAvg = bizValues.reduce((a, b) => a + b, 0) / bizValues.length;
            const techAvg = techValues.reduce((a, b) => a + b, 0) / techValues.length;

            // --- Bilingual Score = sqrt(biz_avg x tech_avg) x 20 ---
            const bilingualScore = Math.round(Math.sqrt(bizAvg * techAvg) * 20);

            // --- Competency Balance = 1 - |biz_avg - tech_avg| / 5 ---
            const competencyBalance = Math.round((1 - Math.abs(bizAvg - techAvg) / 5) * 100);

            // --- T-Shape Classification based on ratio ---
            const ratio = bizAvg / (techAvg || 0.01);
            let tShape = 'Generalist';
            if (ratio > 1.5) tShape = 'Business-Heavy T';
            else if (ratio < 0.67) tShape = 'Tech-Heavy T';
            else if (bizAvg >= 3.5 && techAvg >= 3.5) tShape = 'Balanced Bilingual';
            else if (bizAvg < 2.5 && techAvg < 2.5) tShape = 'Early Career';

            // Check for deep specialization
            const allScores = [...bizValues, ...techValues];
            const hasDeepSkill = allScores.some(s => s >= 5);
            const hasMultipleDeep = allScores.filter(s => s >= 5).length >= 3;
            if (hasMultipleDeep && bizAvg >= 3 && techAvg >= 3) tShape = 'Polymath';
            else if (hasDeepSkill && (ratio > 1.5 || ratio < 0.67)) tShape = 'Deep Specialist';

            const bizEntries = Object.entries(biz).map(([k, v]) => ({ key: k, label: this.bizLabels[k], score: Number(v) }));
            const techEntries = Object.entries(tech).map(([k, v]) => ({ key: k, label: this.techLabels[k], score: Number(v) }));

            // --- Learning gaps = skills below 3, sorted by importance_weight ---
            const allSkills = [
                ...Object.entries(biz).map(([k, v]) => ({ key: k, label: this.bizLabels[k], score: Number(v), domain: 'Business', weight: this.importanceWeights[k] })),
                ...Object.entries(tech).map(([k, v]) => ({ key: k, label: this.techLabels[k], score: Number(v), domain: 'Tech', weight: this.importanceWeights[k] }))
            ];

            const learningGaps = allSkills
                .filter(s => s.score < 3)
                .sort((a, b) => (b.weight - a.weight) || (a.score - b.score));

            // --- 90-day plan: top 5 gaps with recommended resources ---
            const ninetyDayPlan = learningGaps.slice(0, 5).map((g, idx) => ({
                priority: idx + 1,
                skill: g.label,
                domain: g.domain,
                currentLevel: g.score,
                targetLevel: Math.min(g.score + 2, 5),
                importanceWeight: g.weight,
                resource: this.learningResources[g.key] || 'Self-directed learning project',
                timeline: g.score <= 1 ? 'Weeks 1-6: Foundation building' : 'Weeks 1-4: Accelerated upskill'
            }));

            // If fewer than 5 gaps below 3, fill with lowest-scoring remaining
            if (ninetyDayPlan.length < 5) {
                const remaining = allSkills
                    .filter(s => s.score >= 3)
                    .sort((a, b) => (a.score - b.score) || (b.weight - a.weight));
                remaining.slice(0, 5 - ninetyDayPlan.length).forEach((g, idx) => {
                    ninetyDayPlan.push({
                        priority: ninetyDayPlan.length + 1,
                        skill: g.label,
                        domain: g.domain,
                        currentLevel: g.score,
                        targetLevel: Math.min(g.score + 1, 5),
                        importanceWeight: g.weight,
                        resource: this.learningResources[g.key] || 'Peer learning + project exposure',
                        timeline: 'Weeks 4-12: Stretch assignment'
                    });
                });
            }

            // --- Verdict ---
            let verdict = 'Developing';
            let color = 'text-yellow-500';
            if (bilingualScore >= 90) { verdict = 'Elite Bilingual'; color = 'text-green-400'; }
            else if (bilingualScore >= 70) { verdict = 'Strong Bridge-Builder'; color = 'text-blue-400'; }
            else if (bilingualScore >= 50) { verdict = 'Emerging Translator'; color = 'text-yellow-400'; }
            else { verdict = 'Needs Investment'; color = 'text-red-400'; }

            this.result = {
                bizAvg: bizAvg.toFixed(1),
                techAvg: techAvg.toFixed(1),
                bilingualScore,
                competencyBalance,
                tShape,
                verdict,
                color,
                bizEntries,
                techEntries,
                learningGaps,
                ninetyDayPlan
            };

            this.renderCharts();

            if (window.StorageHelpers) {
                window.StorageHelpers.save('skillsMatrix', {
                    inputs: { bizSkills: { ...this.inputs.bizSkills }, techSkills: { ...this.inputs.techSkills } },
                    result: { bilingualScore, competencyBalance, tShape, verdict, gapCount: learningGaps.length },
                    timestamp: Date.now()
                });
            }
        },

        renderCharts() {
            if (!window.ChartHelpers) return;

            const radarData = {
                labels: [...Object.values(this.bizLabels), ...Object.values(this.techLabels)],
                datasets: [
                    {
                        label: 'Business Skills',
                        data: [...Object.values(this.inputs.bizSkills).map(Number), ...Array(10).fill(null)],
                        borderColor: 'rgba(59, 130, 246, 1)',
                        backgroundColor: 'rgba(59, 130, 246, 0.15)'
                    },
                    {
                        label: 'Tech Skills',
                        data: [...Array(10).fill(null), ...Object.values(this.inputs.techSkills).map(Number)],
                        borderColor: 'rgba(16, 185, 129, 1)',
                        backgroundColor: 'rgba(16, 185, 129, 0.15)'
                    }
                ]
            };

            this.$nextTick(() => {
                const canvas = document.getElementById('skills-chart');
                if (canvas) {
                    if (this.chartInstance) this.chartInstance.destroy();
                    this.chartInstance = window.ChartHelpers.radar(canvas, radarData, 'Business vs Tech Skills Radar');
                }
            });
        },

        generatePrompt() {
            if (!this.result) return 'Calculate first.';
            const r = this.result;

            const bizDetail = r.bizEntries.map(e => `${e.label}: ${e.score}/5`).join(', ');
            const techDetail = r.techEntries.map(e => `${e.label}: ${e.score}/5`).join(', ');
            const gapText = r.ninetyDayPlan.map(g =>
                `#${g.priority} ${g.skill} (${g.domain}, weight:${g.importanceWeight}) | ${g.currentLevel}/5 -> ${g.targetLevel}/5 | ${g.resource} | ${g.timeline}`
            ).join('\n');

            return `ACT AS: A Chief Learning Officer and T-Shaped Talent Coach.

## SKILLS MATRIX ASSESSMENT
- **Bilingual Score:** ${r.bilingualScore}/100 (sqrt(bizAvg x techAvg) x 20)
- **Competency Balance:** ${r.competencyBalance}% (1 - |bizAvg - techAvg|/5)
- **T-Shape Profile:** ${r.tShape}
- **Verdict:** ${r.verdict}
- **Business Average:** ${r.bizAvg}/5
- **Tech Average:** ${r.techAvg}/5

## DETAILED SCORES
**Business:** ${bizDetail}
**Tech:** ${techDetail}

## LEARNING GAPS (skills below 3, sorted by importance weight)
${r.learningGaps.length > 0 ? r.learningGaps.map(g => `${g.label} (${g.domain}): ${g.score}/5, importance: ${g.weight}`).join('\n') : 'No critical gaps (all skills >= 3)'}

## 90-DAY LEARNING PLAN (top 5 gaps with resources)
${gapText}

## YOUR MISSION
1. **T-Shape Analysis:** Given my ${r.tShape} profile, what 2 skills would most improve my bridge-builder capability?
2. **90-Day Sprint Critique:** Review my learning plan. Are the resources appropriate for each gap? Suggest alternatives.
3. **Career Positioning:** Based on bilingual score ${r.bilingualScore} and balance ${r.competencyBalance}%, which C-suite roles am I best suited for?
4. **Dangerous Gaps:** Which of my low scores could be career-limiting in the next 3 years given AI/fintech trends?
5. **Mentor Match:** What specific mentor profile should I seek based on my ${r.learningGaps.length} identified gaps?

TONE: Developmental, data-driven, career-strategic. Think executive coaching meets talent analytics.`;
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
                bizSkills: { pnl: 3, risk: 3, regulation: 3, strategy: 3, customer: 3, marketing: 3, operations: 3, hr: 3, compliance: 3, governance: 3 },
                techSkills: { cloud: 3, api: 3, data: 3, aiml: 3, devops: 3, security: 3, architecture: 3, ux: 3, agile: 3, analytics: 3 }
            };
            this.result = null;
            if (this.chartInstance) { this.chartInstance.destroy(); this.chartInstance = null; }
        }
    }));
});
