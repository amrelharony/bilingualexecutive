document.addEventListener('alpine:init', () => {
    Alpine.data('hireFireSimComponent', () => ({
        active: false,
        gameOver: false,
        quarter: 0,
        totalQuarters: 4,
        metrics: {},
        history: [],
        outcome: null,
        currentQuarterChoices: null,
        projectDecisionMade: false,
        productDecisionMade: false,
        randomEvent: null,
        projectMode: { totalCost: 0, hireCost: 0, salaryCost: 0, rampWaste: 0, knowledge: 0, delivery: 0, cumulativeOutput: 0, headcount: 0, knowledgeLossCost: 0, quarterData: [] },
        productMode: { totalCost: 0, knowledge: 0, delivery: 0, cumulativeOutput: 0, compoundBonus: 0, quarterData: [] },

        // --- PROJECT MODE ACTIONS (context-sensitive) ---
        getProjectActions() {
            const proj = this.projectMode;
            const priorChoices = proj.quarterData.map(q => q.actionId);

            const actions = [
                {
                    quarter: 1,
                    title: 'Q1: New Mobile App Project',
                    situation: 'The business wants a mobile banking app built. Estimated effort: 4 quarters. You need to staff a team.',
                    actions: [
                        {
                            id: 'hire-full', label: 'Hire Full Team (6 devs)', icon: '👥',
                            description: 'Hire 6 contractors at $20K each. They will spend Q1 ramping up (25% productivity).',
                            effects: { hireCost: 120, salary: 0, rampWaste: 90, knowledge: 10, delivery: 5, headcount: 6 },
                            feedback: 'Six new faces join. They spend Q1 learning the payment processing domain, reading documentation, and asking the same questions repeatedly. At 25% productivity, the ramp quarter burns $90K in effective waste. Budget spent: $120K hiring.'
                        },
                        {
                            id: 'hire-small', label: 'Hire Small Team (3 devs)', icon: '👤',
                            description: 'Start lean with 3 contractors at $20K each. Ramp penalty applies but smaller team shares context faster.',
                            effects: { hireCost: 60, salary: 0, rampWaste: 45, knowledge: 20, delivery: 10, headcount: 3 },
                            feedback: 'Three developers join. Smaller team means faster context sharing. They start producing small deliverables by end of quarter, but still at 25% productivity during ramp. Ramp waste: $45K.'
                        },
                        {
                            id: 'outsource', label: 'Outsource Entirely', icon: '🏢',
                            description: 'Contract an agency at $80K/quarter. No ramp penalty but zero knowledge retained internally.',
                            effects: { hireCost: 0, salary: 80, rampWaste: 0, knowledge: 0, delivery: 15, headcount: 0 },
                            feedback: 'The agency starts coding on day one. Deliverables arrive fast, but your internal team has zero understanding of the codebase. Knowledge stays with the vendor. You are building on sand.'
                        }
                    ]
                },
                {
                    quarter: 2,
                    title: 'Q2: Midstream Adjustments',
                    situation: 'Requirements shifted -- the business wants real-time payments. ' +
                        (priorChoices.includes('outsource')
                            ? 'Your vendor says it will cost $40K extra. You have no internal expertise to challenge their estimate.'
                            : priorChoices.includes('hire-full')
                                ? 'Your large team has finally ramped. They can absorb the new scope, but morale is shaky from the chaotic Q1.'
                                : 'Your lean team is productive but stretched thin. Adding scope without adding people is risky.'),
                    actions: [
                        {
                            id: 'add-specialists', label: 'Hire 2 Payment Specialists', icon: '🎯',
                            description: 'Domain experts at $25K each. Partial ramp-up required.',
                            effects: { hireCost: 50, salary: 0, rampWaste: 25, knowledge: 10, delivery: 15, headcount: 2 },
                            feedback: 'The specialists arrive with domain knowledge but no codebase context. Their expertise accelerates payment development once ramped. Ramp waste: $25K.'
                        },
                        {
                            id: 'overtime', label: 'Push Existing Team Harder', icon: '⏰',
                            description: 'No new hires. Overtime at 1.5x rates. Risk: burnout compounds in later quarters.',
                            effects: { hireCost: 0, salary: 30, rampWaste: 0, knowledge: 25, delivery: 20, headcount: 0 },
                            feedback: 'The team pulls long hours. Delivery accelerates with zero ramp-up overhead. But fatigue sets in. Two developers start making more mistakes. Technical debt accumulates. This choice will haunt Q3.'
                        },
                        {
                            id: 'descope', label: 'Negotiate Scope Reduction', icon: '✂️',
                            description: 'Push back on real-time payments. Deliver batch processing now, real-time later.',
                            effects: { hireCost: 0, salary: 0, rampWaste: 0, knowledge: 30, delivery: 15, headcount: 0 },
                            feedback: 'The business is disappointed but accepts the phased approach. Your team delivers a solid batch system with clean architecture. Knowledge deepens significantly with no disruption.'
                        }
                    ]
                },
                {
                    quarter: 3,
                    title: 'Q3: Crunch Time',
                    situation: 'The CEO promised the board a Q4 launch. Team estimates 60% complete. ' +
                        (priorChoices.includes('overtime')
                            ? 'Warning: Your team is burned out from Q2 overtime. Two devs have updated their LinkedIn profiles. Attrition risk is HIGH.'
                            : priorChoices.includes('outsource')
                                ? 'The vendor is behind schedule and blaming your requirements. You have no internal knowledge to verify their claims.'
                                : 'Pressure is mounting but the team is holding together.'),
                    actions: [
                        {
                            id: 'surge-hire', label: 'Surge Hire (4 more devs)', icon: '🚨',
                            description: 'Throw bodies at the problem. Four new contractors at $20K each.',
                            effects: { hireCost: 80, salary: 0, rampWaste: 60, knowledge: -10, delivery: 8, headcount: 4 },
                            feedback: 'Brooks\'s Law in action. The new hires slow down the existing team who must onboard and context-switch constantly. Net delivery barely improves. Ramp waste: $60K. The mythical man-month strikes again.'
                        },
                        {
                            id: 'focus', label: 'Focus & Prioritize', icon: '🎯',
                            description: 'No new hires. Ruthlessly prioritize the MVP feature set.',
                            effects: { hireCost: 0, salary: 0, rampWaste: 0, knowledge: 30, delivery: 25, headcount: 0 },
                            feedback: 'The team cuts 30% of features and focuses on core banking workflows. Delivery accelerates because the team is not context-switching. The MVP is polished and well-tested.'
                        },
                        {
                            id: 'extend', label: 'Request Extension to Q1 Next Year', icon: '📅',
                            description: 'Tell the CEO Q4 launch is unrealistic. Request one more quarter.',
                            effects: { hireCost: 0, salary: 20, rampWaste: 0, knowledge: 35, delivery: 15, headcount: 0 },
                            feedback: 'The CEO is unhappy but accepts reality. The extra quarter allows proper testing, security review, and performance optimization. The product will be more stable at launch.'
                        }
                    ]
                },
                {
                    quarter: 4,
                    title: 'Q4: Launch & Disband',
                    situation: 'The app is launching. Time to decide what happens to the team. ' +
                        'Cumulative knowledge: ' + proj.knowledge + ' points. ' +
                        (proj.knowledge >= 60
                            ? 'This team has deep institutional knowledge. Disbanding means losing 30% of it permanently.'
                            : proj.knowledge >= 30
                                ? 'The team has moderate knowledge. Some of it can be documented, but most is in people\'s heads.'
                                : 'Knowledge is thin. The outsourced/churned team never built deep understanding.'),
                    actions: [
                        {
                            id: 'disband', label: 'Disband Team', icon: '👋',
                            description: 'Release all contractors. Knowledge loss = cumulative knowledge x 0.3.',
                            effects: { hireCost: 0, salary: 0, rampWaste: 0, knowledge: -Math.round(proj.knowledge * 0.3), delivery: 0, headcount: 0 },
                            feedback: `The contractors leave. They take ${Math.round(proj.knowledge * 0.3)} knowledge points with them -- domain expertise, architectural decisions, undocumented tribal knowledge. When the first critical bug appears, nobody remembers why the payment retry logic works the way it does.`
                        },
                        {
                            id: 'transition', label: 'Knowledge Transfer Sprint', icon: '📚',
                            description: 'Keep team one extra month ($40K) for documentation. Reduces knowledge loss to 15%.',
                            effects: { hireCost: 0, salary: 40, rampWaste: 0, knowledge: -Math.round(proj.knowledge * 0.15), delivery: 0, headcount: 0 },
                            feedback: `The team documents key decisions and creates runbooks. Knowledge loss reduced to ${Math.round(proj.knowledge * 0.15)} points instead of ${Math.round(proj.knowledge * 0.3)}. Useful but incomplete -- you cannot transfer 4 quarters of context in 4 weeks.`
                        },
                        {
                            id: 'convert', label: 'Convert to Product Team', icon: '🔄',
                            description: 'Convert best 3 contractors to permanent ($30K bonus each). Zero knowledge loss.',
                            effects: { hireCost: 90, salary: 0, rampWaste: 0, knowledge: 10, delivery: 20, headcount: 3 },
                            feedback: 'Three developers who built the app now own it permanently. Knowledge is retained and grows. They continue improving the product with deep context. High upfront cost but the knowledge continuity is invaluable.'
                        }
                    ]
                }
            ];
            return actions[this.quarter];
        },

        // --- PRODUCT MODE (auto-simulated with compounding) ---
        productQuarters: [
            { quarter: 1, title: 'Q1: Product Team Formation', cost: 100, knowledgeGain: 15, delivery: 10, narrative: 'The team spends Q1 building foundational domain knowledge. Delivery is modest -- they are learning payment processing, regulatory requirements, and the existing architecture. But every lesson stays permanently.' },
            { quarter: 2, title: 'Q2: Acceleration Phase', cost: 100, knowledgeGain: 17, delivery: 25, narrative: 'Delivery jumps as the team stops asking "why does this work this way?" and starts saying "I know exactly how to build this." Requirements change about real-time payments? The team adapts in a week. No new hires needed.' },
            { quarter: 3, title: 'Q3: Compounding Returns', cost: 100, knowledgeGain: 20, delivery: 35, narrative: 'The team catches a regulatory compliance issue BEFORE the auditors do. They refactor payment retry logic proactively, preventing a $500K outage. Cumulative knowledge is now a competitive advantage. +15% compound boost.' },
            { quarter: 4, title: 'Q4: Sustained Excellence', cost: 100, knowledgeGain: 23, delivery: 45, narrative: 'The app launches with fewer bugs than any previous project. The team knows every edge case. Maintenance is effortless because the maintainers ARE the builders. Knowledge compounds +15% every quarter with zero ramp waste.' }
        ],

        // --- RANDOM EVENTS ---
        randomEvents: [
            { id: 'key-person-leaves', name: 'Key Person Departure', description: 'Your lead architect gets poached by a fintech startup offering 40% more salary.', projectImpact: { knowledge: -0.40, label: 'Project loses 40% knowledge' }, productImpact: { knowledge: -0.15, label: 'Product team loses only 15% (knowledge is distributed)' }, quarter: 2 },
            { id: 'attrition-wave', name: 'Attrition Wave', description: 'Market heats up. Two contractors get better offers simultaneously.', projectImpact: { knowledge: -0.25, delivery: -10, label: 'Two contractors leave mid-sprint. Delivery collapses.' }, productImpact: { knowledge: -0.05, delivery: -5, label: 'Permanent team stays. Minor disruption from backfill.' }, quarter: 3 },
            { id: 'reorg', name: 'Organizational Restructure', description: 'New CTO arrives and questions all project staffing.', projectImpact: { knowledge: -0.15, delivery: -5, label: 'Contractors put on hold during review.' }, productImpact: { knowledge: 0, delivery: -3, label: 'Product team is protected by long-term mandate.' }, quarter: 3 }
        ],

        start() {
            Alpine.store('gamification').trackToolUse('hirefire', 'sims');
            this.active = true;
            this.gameOver = false;
            this.quarter = 0;
            this.history = [];
            this.outcome = null;
            this.randomEvent = null;

            this.projectMode = {
                totalCost: 0, hireCost: 0, salaryCost: 0, rampWaste: 0,
                knowledge: 0, delivery: 0, cumulativeOutput: 0,
                headcount: 0, knowledgeLossCost: 0, quarterData: []
            };

            this.productMode = {
                totalCost: 0, knowledge: 0, delivery: 0, cumulativeOutput: 0,
                compoundBonus: 0, quarterData: []
            };

            this.currentQuarterChoices = null;
            this.projectDecisionMade = false;
            this.productDecisionMade = false;
            this.loadQuarter();
        },

        loadQuarter() {
            if (this.quarter >= this.totalQuarters) {
                this.endGame();
                return;
            }
            this.currentQuarterChoices = null;
            this.projectDecisionMade = false;
            this.productDecisionMade = false;
            this.randomEvent = null;
        },

        rollRandomEvent() {
            const eligible = this.randomEvents.filter(e => e.quarter === this.quarter + 1);
            if (eligible.length > 0 && Math.random() < 0.40) {
                return eligible[Math.floor(Math.random() * eligible.length)];
            }
            return null;
        },

        makeProjectChoice(actionId) {
            const quarterConfig = this.getProjectActions();
            const action = quarterConfig.actions.find(a => a.id === actionId);
            const proj = this.projectMode;

            proj.hireCost += action.effects.hireCost;
            proj.salaryCost += action.effects.salary;
            proj.rampWaste += action.effects.rampWaste;
            proj.totalCost += action.effects.hireCost + action.effects.salary + action.effects.rampWaste;
            proj.knowledge = Math.max(0, Math.min(100, proj.knowledge + action.effects.knowledge));
            proj.delivery += action.effects.delivery;
            proj.cumulativeOutput += action.effects.delivery;
            proj.headcount += action.effects.headcount;

            // Knowledge loss has a dollar cost estimate
            if (action.effects.knowledge < 0) {
                proj.knowledgeLossCost += Math.abs(action.effects.knowledge) * 3; // $3K per knowledge point lost
            }

            // Check for random event
            const event = this.rollRandomEvent();
            let eventMsg = '';
            if (event) {
                this.randomEvent = event;
                const knowledgeLoss = Math.round(proj.knowledge * Math.abs(event.projectImpact.knowledge));
                proj.knowledge = Math.max(0, proj.knowledge - knowledgeLoss);
                if (event.projectImpact.delivery) proj.delivery = Math.max(0, proj.delivery + event.projectImpact.delivery);
                eventMsg = ` RANDOM EVENT: ${event.name} -- ${event.projectImpact.label}. Knowledge dropped to ${proj.knowledge}.`;
            }

            proj.quarterData.push({
                quarter: this.quarter + 1,
                actionId: action.id,
                action: action.label,
                hireCost: action.effects.hireCost,
                salary: action.effects.salary,
                rampWaste: action.effects.rampWaste,
                knowledge: proj.knowledge,
                delivery: action.effects.delivery,
                cumulativeOutput: proj.cumulativeOutput,
                feedback: action.feedback + eventMsg
            });

            this.currentQuarterChoices = { projectAction: action, projectFeedback: action.feedback + eventMsg };
            this.projectDecisionMade = true;
            this.processProductQuarter(event);
        },

        processProductQuarter(event) {
            const pq = this.productQuarters[this.quarter];
            const prod = this.productMode;

            // Compound bonus: +15% knowledge per quarter
            prod.compoundBonus = Math.round(prod.knowledge * 0.15);
            const effectiveKnowledgeGain = pq.knowledgeGain + prod.compoundBonus;

            prod.totalCost += pq.cost;
            prod.knowledge = Math.min(100, prod.knowledge + effectiveKnowledgeGain);
            prod.delivery += pq.delivery;
            prod.cumulativeOutput += pq.delivery;

            let eventMsg = '';
            if (event) {
                const knowledgeLoss = Math.round(prod.knowledge * Math.abs(event.productImpact.knowledge));
                prod.knowledge = Math.max(0, prod.knowledge - knowledgeLoss);
                if (event.productImpact.delivery) prod.delivery = Math.max(0, prod.delivery + event.productImpact.delivery);
                eventMsg = ` EVENT IMPACT: ${event.productImpact.label}.`;
            }

            prod.quarterData.push({
                quarter: this.quarter + 1,
                cost: pq.cost,
                knowledge: prod.knowledge,
                delivery: pq.delivery,
                compoundBonus: prod.compoundBonus,
                cumulativeOutput: prod.cumulativeOutput,
                narrative: pq.narrative + eventMsg
            });

            if (this.currentQuarterChoices) {
                this.currentQuarterChoices.productNarrative = pq.narrative + eventMsg;
                this.currentQuarterChoices.productDelivery = pq.delivery;
            }

            this.productDecisionMade = true;
            this.history.push({
                quarter: this.quarter + 1,
                projectCost: this.projectMode.totalCost,
                projectKnowledge: this.projectMode.knowledge,
                projectDelivery: this.projectMode.cumulativeOutput,
                productCost: this.productMode.totalCost,
                productKnowledge: this.productMode.knowledge,
                productDelivery: this.productMode.cumulativeOutput,
                event: event ? event.name : null
            });
        },

        nextQuarter() {
            this.quarter++;
            this.loadQuarter();
        },

        endGame() {
            const proj = this.projectMode;
            const prod = this.productMode;

            const projectEfficiency = proj.cumulativeOutput > 0 ? Math.round((proj.cumulativeOutput / proj.totalCost) * 1000) / 10 : 0;
            const productEfficiency = prod.cumulativeOutput > 0 ? Math.round((prod.cumulativeOutput / prod.totalCost) * 1000) / 10 : 0;

            const costBreakdown = {
                project: { hiring: proj.hireCost, salary: proj.salaryCost, rampWaste: proj.rampWaste, knowledgeLoss: proj.knowledgeLossCost, total: proj.totalCost + proj.knowledgeLossCost },
                product: { steady: prod.totalCost, total: prod.totalCost }
            };

            // Verdict
            const outputRatioProject = proj.totalCost > 0 ? proj.cumulativeOutput / proj.totalCost : 0;
            const outputRatioProduct = prod.totalCost > 0 ? prod.cumulativeOutput / prod.totalCost : 0;

            let verdict, verdictColor;
            if (outputRatioProject >= outputRatioProduct) {
                verdict = 'Your project team delivered more per dollar than the product team. Compare the Knowledge row to see what each side can carry into next year.';
                verdictColor = 'green';
            } else if (outputRatioProduct > outputRatioProject * 1.5) {
                verdict = 'Product model crushes project model. The compounding knowledge advantage is overwhelming.';
                verdictColor = 'red';
            } else if (outputRatioProduct > outputRatioProject * 1.2) {
                verdict = 'Product model wins clearly. Stable teams compound knowledge; project teams reset every quarter.';
                verdictColor = 'yellow';
            } else {
                verdict = 'Closer than expected. Your project choices minimized the usual penalties, but the structural advantage still favors products.';
                verdictColor = 'green';
            }

            this.outcome = {
                projectSummary: { totalCost: proj.totalCost, finalKnowledge: proj.knowledge, totalDelivery: proj.cumulativeOutput, efficiency: projectEfficiency, costBreakdown: costBreakdown.project },
                productSummary: { totalCost: prod.totalCost, finalKnowledge: prod.knowledge, totalDelivery: prod.cumulativeOutput, efficiency: productEfficiency, costBreakdown: costBreakdown.product },
                comparison: {
                    costDifference: costBreakdown.project.total - costBreakdown.product.total,
                    knowledgeAdvantage: prod.knowledge - proj.knowledge,
                    deliveryDifference: prod.cumulativeOutput - proj.cumulativeOutput,
                    winner: productEfficiency > projectEfficiency ? 'product' : 'project',
                    outputRatioProject: Math.round(outputRatioProject * 100) / 100,
                    outputRatioProduct: Math.round(outputRatioProduct * 100) / 100
                },
                verdict, verdictColor
            };

            this.gameOver = true;
            Alpine.store('gamification').trackGameComplete(verdictColor === 'green');

            window.StorageHelpers?.save('hirefire', {
                projectChoices: proj.quarterData.map(q => q.actionId),
                projectEfficiency, productEfficiency,
                costBreakdown, verdict,
                events: this.history.filter(h => h.event).map(h => h.event)
            });
        },

        restart() {
            this.active = false;
            this.gameOver = false;
            this.outcome = null;
        },

        generatePrompt() {
            const projChoices = this.projectMode.quarterData.map(q =>
                `Q${q.quarter}: ${q.action} (Hire: $${q.hireCost}K, Salary: $${q.salary}K, Ramp Waste: $${q.rampWaste}K, Knowledge: ${q.knowledge}, Delivery: ${q.delivery})`
            ).join('\n');

            const events = this.history.filter(h => h.event).map(h => `Q${h.quarter}: ${h.event}`).join('\n');
            const proj = this.projectMode;
            const prod = this.productMode;
            const o = this.outcome;

            return `ACT AS: A Product Operating Model Coach for enterprise transformation leaders.

## SIMULATION REPORT: Hire/Fire vs Product Team
I ran a dual simulation comparing project-based staffing vs stable product teams over 4 quarters.

## PROJECT MODE (my choices):
${projChoices}
Cost Breakdown -- Hiring: $${proj.hireCost}K, Salaries: $${proj.salaryCost}K, Ramp Waste: $${proj.rampWaste}K, Knowledge Loss Cost: $${proj.knowledgeLossCost}K
Total Effective Cost: $${o?.comparison?.costDifference > 0 ? proj.totalCost + proj.knowledgeLossCost : proj.totalCost}K
Output/Cost Ratio: ${o?.comparison?.outputRatioProject}

## PRODUCT MODE (stable team with +15% compound knowledge):
Total Cost: $${prod.totalCost}K | Final Knowledge: ${prod.knowledge} | Cumulative Delivery: ${prod.cumulativeOutput}
Output/Cost Ratio: ${o?.comparison?.outputRatioProduct}

${events ? '## RANDOM EVENTS:\n' + events : ''}

## VERDICT: ${o?.verdict}

## YOUR COACHING:
1. Analyze my specific project staffing decisions -- where did I waste the most on ramp-up and knowledge loss?
2. Calculate the "hidden tax" of project mode: ramp waste + knowledge loss as a percentage of total spend.
3. Give me a specific framework to present the financial case for #ProjectToProduct to my CFO.
4. Address the "but we need flexibility" argument that project advocates always use.`;
        }
    }));
});
