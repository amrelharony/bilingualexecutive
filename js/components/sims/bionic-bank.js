// Ch.10 — Bionic Banking (AI engine + Human pilot)
document.addEventListener('alpine:init', () => {
    Alpine.data('bionicBankComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        metrics: { bionicScore: 0, tier: 'Manual', avgEfficiency: 0, avgCx: 0, avgRisk: 0, avgCompliance: 0, warnings: [] },
        history: [],
        outcome: null,

        processes: [
            {
                id: 'onboarding', name: 'Customer Onboarding', aiPercent: 50, maxAi: 95, regulatoryCap: 95,
                description: 'Account opening, identity verification, and initial product setup.',
                humanStrength: 'Warm welcome, empathy for complex situations, relationship anchoring',
                aiStrength: 'Instant ID verification, document processing, pre-fill from records',
                baseEfficiency: 30, efficiencyGainRate: 0.65,
                cxBaseline: 55, cxPeak: 70, cxDecayAfter: 70,
                baseRisk: 5, riskAmplifier: 0.02,
                correlations: { underwriting: 0.1 }
            },
            {
                id: 'underwriting', name: 'Underwriting', aiPercent: 30, maxAi: 90, regulatoryCap: 90,
                description: 'Credit decisioning, risk assessment, and loan approval.',
                humanStrength: 'Contextual understanding, character assessment, exception handling',
                aiStrength: 'Pattern recognition, consistent criteria, speed at scale',
                baseEfficiency: 20, efficiencyGainRate: 0.75,
                cxBaseline: 45, cxPeak: 60, cxDecayAfter: 60,
                baseRisk: 10, riskAmplifier: 0.03,
                correlations: { compliance: 0.15 }
            },
            {
                id: 'fraud', name: 'Fraud Detection', aiPercent: 70, maxAi: 98, regulatoryCap: 98,
                description: 'Real-time transaction monitoring and suspicious activity flagging.',
                humanStrength: 'Complex investigation, social engineering detection, customer communication',
                aiStrength: 'Real-time pattern matching, anomaly detection, cross-channel correlation',
                baseEfficiency: 25, efficiencyGainRate: 0.80,
                cxBaseline: 40, cxPeak: 85, cxDecayAfter: 85,
                baseRisk: 8, riskAmplifier: 0.01,
                correlations: {}
            },
            {
                id: 'service', name: 'Customer Service', aiPercent: 40, maxAi: 85, regulatoryCap: 85,
                description: 'Inquiry handling, complaint resolution, and proactive outreach.',
                humanStrength: 'Emotional intelligence, de-escalation, complex problem solving',
                aiStrength: 'Instant response, 24/7 availability, consistent answers, multilingual',
                baseEfficiency: 25, efficiencyGainRate: 0.55,
                cxBaseline: 60, cxPeak: 50, cxDecayAfter: 50,
                baseRisk: 3, riskAmplifier: 0.02,
                correlations: { advisory: -0.1 }
            },
            {
                id: 'compliance', name: 'Compliance & Regulatory', aiPercent: 25, maxAi: 70, regulatoryCap: 70,
                description: 'Regulatory reporting, policy enforcement, and audit preparation.',
                humanStrength: 'Regulatory judgment, relationship with regulators, interpreting new rules',
                aiStrength: 'Consistent rule application, audit trails, real-time monitoring',
                baseEfficiency: 20, efficiencyGainRate: 0.50,
                cxBaseline: 50, cxPeak: 55, cxDecayAfter: 55,
                baseRisk: 10, riskAmplifier: 0.05,
                correlations: {}
            },
            {
                id: 'trading', name: 'Trading & Markets', aiPercent: 60, maxAi: 95, regulatoryCap: 95,
                description: 'Trade execution, portfolio rebalancing, and market analysis.',
                humanStrength: 'Market intuition, black swan recognition, ethical judgment',
                aiStrength: 'Microsecond execution, pattern detection, portfolio optimization',
                baseEfficiency: 30, efficiencyGainRate: 0.70,
                cxBaseline: 45, cxPeak: 75, cxDecayAfter: 75,
                baseRisk: 10, riskAmplifier: 0.04,
                correlations: {}
            },
            {
                id: 'advisory', name: 'Wealth Advisory', aiPercent: 20, maxAi: 60, regulatoryCap: 60,
                description: 'Financial planning, investment advice, and life event guidance.',
                humanStrength: 'Life context understanding, emotional support, trust building',
                aiStrength: 'Portfolio analytics, scenario modeling, tax optimization',
                baseEfficiency: 15, efficiencyGainRate: 0.40,
                cxBaseline: 65, cxPeak: 40, cxDecayAfter: 40,
                baseRisk: 5, riskAmplifier: 0.04,
                correlations: { service: -0.05 }
            },
            {
                id: 'operations', name: 'Back-Office Operations', aiPercent: 45, maxAi: 95, regulatoryCap: 95,
                description: 'Transaction processing, reconciliation, settlement, exception handling.',
                humanStrength: 'Exception handling, vendor negotiation, process improvement',
                aiStrength: 'Straight-through processing, reconciliation at scale, 24/7 operation',
                baseEfficiency: 25, efficiencyGainRate: 0.80,
                cxBaseline: 50, cxPeak: 80, cxDecayAfter: 80,
                baseRisk: 5, riskAmplifier: 0.02,
                correlations: {}
            }
        ],

        start() {
            Alpine.store('gamification').trackToolUse('bionicbank', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.history = [];
            this.outcome = null;
            this.processes.forEach(p => {
                const defaults = { fraud: 70, trading: 60, onboarding: 50, operations: 45, service: 40, underwriting: 30, compliance: 25, advisory: 20 };
                p.aiPercent = defaults[p.id] || 30;
            });
            this.calculateMetrics();
        },

        setAiPercent(processId, value) {
            const process = this.processes.find(p => p.id === processId);
            if (!process) return;
            process.aiPercent = Math.max(0, Math.min(process.maxAi, parseInt(value) || 0));
            this.calculateMetrics();
        },

        getProcessMetrics(process) {
            const ai = process.aiPercent;

            // Efficiency = baseline + (AI% x gain_rate)
            const efficiency = Math.min(100, Math.round(process.baseEfficiency + (ai * process.efficiencyGainRate)));

            // CX: improves up to a peak AI%, then degrades (trust erosion)
            let cx;
            if (ai <= process.cxDecayAfter) {
                cx = Math.round(process.cxBaseline + (ai / process.cxDecayAfter) * (process.cxPeak - process.cxBaseline + 25));
            } else {
                cx = Math.round(process.cxPeak + 25 - (ai - process.cxDecayAfter) * 1.2);
            }
            cx = Math.max(10, Math.min(100, cx));

            // Risk = base_risk x (1 + AI% x risk_amplifier) + correlation effects
            let risk = Math.round(process.baseRisk * (1 + ai * process.riskAmplifier));

            // Process correlation effects
            if (process.correlations) {
                Object.entries(process.correlations).forEach(([targetId, factor]) => {
                    const target = this.processes.find(p => p.id === targetId);
                    if (target) {
                        risk += Math.round(target.aiPercent * factor);
                    }
                });
            }
            risk = Math.max(0, Math.min(100, risk));

            // Compliance: degrades above regulatory cap threshold
            let compliance;
            const capThreshold = process.regulatoryCap * 0.7;
            if (ai <= capThreshold) {
                compliance = Math.min(100, Math.round(80 + ai * 0.15));
            } else {
                const overThreshold = ai - capThreshold;
                compliance = Math.max(10, Math.round(90 - overThreshold * 2));
            }

            return { efficiency, cx, risk, compliance };
        },

        calculateMetrics() {
            let totalEfficiency = 0, totalCx = 0, totalRisk = 0, totalCompliance = 0;
            const details = [];
            const warnings = [];

            this.processes.forEach(p => {
                const m = this.getProcessMetrics(p);
                totalEfficiency += m.efficiency;
                totalCx += m.cx;
                totalRisk += m.risk;
                totalCompliance += m.compliance;
                details.push({ name: p.name, id: p.id, aiPercent: p.aiPercent, maxAi: p.maxAi, regulatoryCap: p.regulatoryCap, ...m });

                // Regulatory warnings
                if (p.aiPercent > p.regulatoryCap) {
                    warnings.push(`${p.name}: AI % (${p.aiPercent}%) exceeds regulatory cap (${p.regulatoryCap}%)`);
                }
                if (m.compliance < 50) {
                    warnings.push(`${p.name}: Compliance critically low (${m.compliance}%)`);
                }
                if (m.risk > 50) {
                    warnings.push(`${p.name}: Risk dangerously high (${m.risk}%)`);
                }
            });

            const n = this.processes.length;
            const avgEfficiency = Math.round(totalEfficiency / n);
            const avgCx = Math.round(totalCx / n);
            const avgRisk = Math.round(totalRisk / n);
            const avgCompliance = Math.round(totalCompliance / n);

            // Bionic Score = weighted average
            const bionicScore = Math.round(
                (avgEfficiency * 0.30) + (avgCx * 0.30) + ((100 - avgRisk) * 0.20) + (avgCompliance * 0.20)
            );

            let tier;
            if (bionicScore >= 80) tier = 'Autonomous Bank';
            else if (bionicScore >= 65) tier = 'Bionic Bank';
            else if (bionicScore >= 45) tier = 'AI-Assisted Bank';
            else tier = 'Manual Bank';

            this.metrics = { bionicScore, tier, avgEfficiency, avgCx, avgRisk, avgCompliance, details, warnings };
        },

        finalize() {
            this.calculateMetrics();
            const critical = this.metrics.details.some(p => p.compliance < 50 || p.aiPercent > p.regulatoryCap);
            const won = !critical && this.metrics.bionicScore >= 65 && this.metrics.avgCompliance >= 60 && this.metrics.avgRisk < 40;
            Alpine.store('gamification').trackGameComplete(won);
            this.gameOver = true;

            // Determine optimization quality
            let archetype;
            if (critical || this.metrics.avgCompliance < 60) archetype = 'Compliance Recovery';
            else if (this.metrics.bionicScore >= 80 && this.metrics.warnings.length === 0) archetype = 'Bionic Visionary';
            else if (this.metrics.bionicScore >= 70 && this.metrics.avgCx >= 70) archetype = 'Customer Champion';
            else if (this.metrics.bionicScore >= 65 && this.metrics.avgRisk < 20) archetype = 'Risk-Aware Optimizer';
            else if (this.metrics.avgEfficiency >= 70 && this.metrics.avgCx < 50) archetype = 'Efficiency Addict';
            else if (this.metrics.avgRisk > 40) archetype = 'Reckless Automator';
            else if (this.processes.every(p => p.aiPercent < p.maxAi / 2)) archetype = 'Cautious Modernizer';
            else archetype = 'Mixed Allocation';

            const endingDescriptions = {
                'Compliance Recovery': 'Review flagged processes before expanding automation. Lower AI allocation where compliance fell short and restore human oversight. Compare the new compliance and risk scores before scaling.',
                'Mixed Allocation': 'Inspect each process for trade-offs between efficiency, customer experience and risk. Change one allocation at a time and compare scores.',
                'Bionic Visionary': 'You found the optimal human-AI balance across all processes. The bank operates at peak efficiency with high customer satisfaction, manageable risk, and full compliance. This is the future of banking.',
                'Customer Champion': 'You prioritized customer experience alongside efficiency. Some processes could be more automated, but your customers love the balance of speed and human touch.',
                'Risk-Aware Optimizer': 'You took a conservative approach that minimizes risk while still achieving bionic status. Regulators approve. Growth may be slower but it is sustainable.',
                'Efficiency Addict': 'You maximized automation at the expense of customer experience. The bank is fast and efficient, but customers feel like they are interacting with a machine. NPS scores are falling.',
                'Reckless Automator': 'You pushed AI too far in high-risk areas. Regulatory warnings are flashing. One AI failure away from a catastrophic incident and potential enforcement action.',
                'Cautious Modernizer': 'You underutilized AI across the board. The bank is safe but slow. Competitors are eating your lunch with faster, more automated offerings.'
            };

            this.outcome = {
                won, archetype,
                bionicScore: this.metrics.bionicScore,
                tier: this.metrics.tier,
                endingDescription: endingDescriptions[archetype],
                summary: `${archetype}: Bionic Score ${this.metrics.bionicScore}/100. Tier: ${this.metrics.tier}. Efficiency: ${this.metrics.avgEfficiency}%, CX: ${this.metrics.avgCx}%, Risk: ${this.metrics.avgRisk}%, Compliance: ${this.metrics.avgCompliance}%. Warnings: ${this.metrics.warnings.length}.`
            };

            this.history = this.processes.map(p => ({
                process: p.name, id: p.id, aiPercent: p.aiPercent, maxAi: p.maxAi,
                regulatoryCap: p.regulatoryCap, ...this.getProcessMetrics(p)
            }));

            window.StorageHelpers?.save('bionicbank', {
                won, archetype,
                bionicScore: this.metrics.bionicScore,
                tier: this.metrics.tier,
                processSettings: this.processes.map(p => ({ id: p.id, aiPercent: p.aiPercent })),
                avgEfficiency: this.metrics.avgEfficiency,
                avgCx: this.metrics.avgCx,
                avgRisk: this.metrics.avgRisk,
                avgCompliance: this.metrics.avgCompliance,
                warnings: this.metrics.warnings.length
            });
        },

        restart() {
            this.active = false;
            this.gameOver = false;
            this.outcome = null;
        },

        generatePrompt() {
            const processDetails = this.history.map(h =>
                `- ${h.process}: ${h.aiPercent}% AI (cap: ${h.regulatoryCap}%) | Eff: ${h.efficiency}% | CX: ${h.cx}% | Risk: ${h.risk}% | Compliance: ${h.compliance}%`
            ).join('\n');

            const correlationNote = 'Correlation effects: High AI in Underwriting affects Compliance risk. High AI in Service affects Advisory trust (negatively). High AI in Advisory affects Service.';

            return `ACT AS: A Banking Technology Strategist advising on the Human-AI balance.

## SIMULATION REPORT: Bionic Bank Optimization
- Archetype: ${this.outcome?.archetype}
- Bionic Score: ${this.metrics.bionicScore}/100 (formula: Efficiency x0.3 + CX x0.3 + (100-Risk) x0.2 + Compliance x0.2)
- Tier: ${this.metrics.tier}
- Averages: Efficiency ${this.metrics.avgEfficiency}%, CX ${this.metrics.avgCx}%, Risk ${this.metrics.avgRisk}%, Compliance ${this.metrics.avgCompliance}%

## PROCESS-LEVEL CONFIGURATION:
${processDetails}

## CORRELATION EFFECTS:
${correlationNote}

${this.metrics.warnings.length > 0 ? '## REGULATORY WARNINGS:\n' + this.metrics.warnings.join('\n') : '## No regulatory warnings.'}

## ENDING: ${this.outcome?.endingDescription}

## YOUR COACHING:
1. Analyze my AI% allocation across processes. Where did I over-automate and where was I too conservative?
2. The CX curve peaks at a different AI% for each process. Why does customer service CX degrade faster than fraud detection CX with more AI?
3. Process correlations (high AI in Compliance affecting Underwriting risk) reflect real regulatory dynamics. How should banks manage these cross-process effects?
4. Give me a specific AI adoption roadmap: which processes should go to 80%+ AI first, and which should stay at 40% or below?`;
        }
    }));
});
