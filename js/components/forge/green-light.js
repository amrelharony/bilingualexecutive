document.addEventListener('alpine:init', () => {
    Alpine.data('greenLightComponent', () => ({
        inputs: {
            escalationTrigger: 'production_incident',
            responseSLA: 4,
            noBlameGuarantee: 'We commit to treating every escalation as a learning opportunity. No individual will face disciplinary action for raising concerns, reporting failures, or making good-faith decisions that led to unintended outcomes. This guarantee is backed by leadership and applies without exception.',
            feedbackLoop: 'weekly_retro',
            recognitionMethod: 'public_praise',
            teamName: '',
            approverName: '',
            effectiveDate: new Date().toLocaleDateString('en-CA'), // local day as YYYY-MM-DD
            teamSize: 10
        },
        escalationTriggers: [
            { value: 'production_incident', label: 'Production Incident (P1/P2)' },
            { value: 'security_concern', label: 'Security Concern Raised' },
            { value: 'compliance_risk', label: 'Compliance/Regulatory Risk Identified' },
            { value: 'customer_impact', label: 'Customer Impact Detected' },
            { value: 'ethical_concern', label: 'Ethical Concern Raised' },
            { value: 'process_failure', label: 'Process Failure / Near Miss' },
            { value: 'capacity_breach', label: 'Capacity / Performance Breach' },
            { value: 'dependency_blocker', label: 'Critical Dependency Blocker' }
        ],
        feedbackLoops: [
            { value: 'weekly_retro', label: 'Weekly Retrospective' },
            { value: 'biweekly_review', label: 'Bi-Weekly Review' },
            { value: 'monthly_forum', label: 'Monthly Open Forum' },
            { value: 'continuous_async', label: 'Continuous Async (Slack/Teams channel)' },
            { value: 'after_action', label: 'After-Action Review (per incident)' }
        ],
        recognitionMethods: [
            { value: 'public_praise', label: 'Public Praise in Team Meeting' },
            { value: 'leadership_shoutout', label: 'Leadership Shout-Out (skip-level)' },
            { value: 'peer_nomination', label: 'Peer Nomination System' },
            { value: 'learning_showcase', label: 'Learning Showcase / Demo Day' },
            { value: 'token_reward', label: 'Token Reward (gift card, extra PTO)' }
        ],
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        calculate() {
            Alpine.store('gamification').trackToolUse('greenlight', 'forge');
            Alpine.store('gamification').trackCalculation('Green Light Protocol');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const trigger = this.escalationTriggers.find(t => t.value === this.inputs.escalationTrigger);
            const feedback = this.feedbackLoops.find(f => f.value === this.inputs.feedbackLoop);
            const recognition = this.recognitionMethods.find(r => r.value === this.inputs.recognitionMethod);
            const slaHours = Number(this.inputs.responseSLA);
            const teamSize = parseInt(this.inputs.teamSize) || 10;

            // Protocol maturity: 5 sections scored 0-20 each
            const triggerScore = this.inputs.escalationTrigger ? 20 : 0;
            // Full points up to the "Standard" 4 hours below. A slower promise earns less.
            const slaScore = slaHours > 0 ? Math.round(20 * Math.min(1, 4 / slaHours)) : 0;
            const guaranteeScore = Math.min(20, Math.round((this.inputs.noBlameGuarantee.trim().length / 200) * 20));
            const feedbackScore = this.inputs.feedbackLoop ? 20 : 0;
            const recognitionScore = this.inputs.recognitionMethod ? 20 : 0;
            const sectionScores = { trigger: triggerScore, SLA: slaScore, guarantee: guaranteeScore, feedback: feedbackScore, recognition: recognitionScore };
            const protocolMaturity = triggerScore + slaScore + guaranteeScore + feedbackScore + recognitionScore;

            // Team size factor: sweet spot 5-15, diminishing returns beyond
            const teamSizeFactor = teamSize <= 5 ? 0.8 : teamSize <= 15 ? 1.0 : teamSize <= 30 ? 0.85 : 0.7;
            const adoptionReadiness = Math.round(protocolMaturity * teamSizeFactor);

            // Ford RAG stage mapping
            let fordRagStage, ragColor;
            if (protocolMaturity >= 80) { fordRagStage = 'GREEN'; ragColor = 'text-green-400'; }
            else if (protocolMaturity >= 50) { fordRagStage = 'AMBER'; ragColor = 'text-yellow-400'; }
            else { fordRagStage = 'RED'; ragColor = 'text-red-500'; }

            // Time to embed estimate (weeks)
            const baseWeeks = teamSize <= 10 ? 4 : teamSize <= 25 ? 6 : 10;
            const maturityMultiplier = protocolMaturity >= 80 ? 0.8 : protocolMaturity >= 50 ? 1.0 : 1.4;
            const timeToEmbed = Math.round(baseWeeks * maturityMultiplier);

            // Culture shift index: 0-100 composite
            const cultureShiftIndex = Math.round(
                (protocolMaturity * 0.4) + (adoptionReadiness * 0.3) + ((100 - timeToEmbed * 5) * 0.3)
            );

            // SLA assessment
            let slaAssessment = '';
            if (slaHours <= 1) slaAssessment = 'Aggressive - ensure on-call coverage supports this';
            else if (slaHours <= 4) slaAssessment = 'Standard - appropriate for most production concerns';
            else if (slaHours <= 8) slaAssessment = 'Relaxed - acceptable for non-critical escalations';
            else slaAssessment = 'Extended - may signal lack of urgency; review if appropriate';

            // Completeness check
            const fields = {
                escalationTrigger: !!this.inputs.escalationTrigger,
                responseSLA: slaHours > 0,
                noBlameGuarantee: this.inputs.noBlameGuarantee.trim().length >= 50,
                feedbackLoop: !!this.inputs.feedbackLoop,
                recognitionMethod: !!this.inputs.recognitionMethod,
                teamName: !!this.inputs.teamName.trim(),
                approverName: !!this.inputs.approverName.trim(),
                effectiveDate: !!this.inputs.effectiveDate
            };
            const completeness = Math.round((Object.values(fields).filter(Boolean).length / Object.keys(fields).length) * 100);

            const protocol = this.buildProtocol(trigger, feedback, recognition, slaHours);

            this.result = {
                protocol, completeness, fieldStatus: fields, slaAssessment,
                triggerLabel: trigger ? trigger.label : '',
                feedbackLabel: feedback ? feedback.label : '',
                recognitionLabel: recognition ? recognition.label : '',
                slaHours, protocolMaturity, sectionScores, adoptionReadiness,
                teamSizeFactor, fordRagStage, ragColor, timeToEmbed,
                cultureShiftIndex, teamSize,
                readiness: completeness === 100 ? 'READY TO LAUNCH' : completeness >= 75 ? 'NEARLY READY' : 'INCOMPLETE'
            };

            this.renderChart();
            this.saveState();
        },

        renderChart() {
            if (!this.result || typeof window.ChartHelpers === 'undefined') return;
            const s = this.result.sectionScores;
            this.$nextTick(() => {
                const el = this.$refs.greenLightChart;
                if (!el) return;
                if (!el.id) el.id = 'greenlight-radar-chart';
                this.chartInstance = window.ChartHelpers.renderRadarChart(
                    el.id,
                    ['Trigger', 'SLA', 'Guarantee', 'Feedback', 'Recognition'],
                    [s.trigger, s.SLA, s.guarantee, s.feedback, s.recognition],
                    null,
                    this.chartInstance,
                    { max: 20, label: 'Section Maturity' }
                );
            });
        },

        saveState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            window.StorageHelpers.save('forge_greenlight', { inputs: this.inputs, result: this.result, ts: Date.now() });
        },

        loadState() {
            if (typeof window.StorageHelpers === 'undefined') return;
            const saved = window.StorageHelpers.loadLatest('forge_greenlight');
            if (saved && saved.inputs) {
                this.inputs = { ...this.inputs, ...saved.inputs };
                this.result = saved.result;
                if (this.result) this.renderChart();
                _toast('Previous protocol restored.', 'success');
            }
        },

        buildProtocol(trigger, feedback, recognition, slaHours) {
            const team = this.inputs.teamName || '[TEAM NAME]';
            const approver = this.inputs.approverName || '[APPROVER NAME]';
            const date = this.inputs.effectiveDate || '[DATE]';
            let doc = '';
            doc += `=============================================\n`;
            doc += `       GREEN LIGHT PROTOCOL\n`;
            doc += `       ${team}\n`;
            doc += `=============================================\n\n`;
            doc += `Effective Date: ${date}\nApproved By:    ${approver}\nStatus:         ACTIVE\n\n`;
            doc += `---------------------------------------------\n1. ESCALATION TRIGGER\n---------------------------------------------\n`;
            doc += `Primary Trigger: ${trigger ? trigger.label : '[NOT SET]'}\n`;
            doc += `Any team member may initiate by posting in the designated channel.\nNo approval needed to escalate.\n\n`;
            doc += `---------------------------------------------\n2. RESPONSE SLA\n---------------------------------------------\n`;
            doc += `Acknowledgment: ${slaHours}h | Initial Response: ${slaHours * 2}h | Resolution Plan: ${slaHours * 4}h\n`;
            doc += `Auto-escalate on breach.\n\n`;
            doc += `---------------------------------------------\n3. NO-BLAME GUARANTEE\n---------------------------------------------\n`;
            doc += `${this.inputs.noBlameGuarantee}\n\n`;
            doc += `---------------------------------------------\n4. FEEDBACK LOOP\n---------------------------------------------\n`;
            doc += `Mechanism: ${feedback ? feedback.label : '[NOT SET]'}\n`;
            doc += `Tracked: Time to ack, time to resolution, systemic fixes, repeat rate.\n\n`;
            doc += `---------------------------------------------\n5. RECOGNITION\n---------------------------------------------\n`;
            doc += `Method: ${recognition ? recognition.label : '[NOT SET]'}\nSpeaking up is celebrated.\n\n`;
            doc += `=============================================\n       END OF GREEN LIGHT PROTOCOL\n=============================================\n`;
            return doc;
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            return `ACT AS: An organizational psychologist specializing in psychological safety and culture transformation.

## GREEN LIGHT PROTOCOL ANALYSIS
- **Team:** ${this.inputs.teamName || 'Not specified'} (${r.teamSize} members)
- **Protocol Maturity:** ${r.protocolMaturity}/100
- **Section Scores:** Trigger=${r.sectionScores.trigger}/20, SLA=${r.sectionScores.SLA}/20, Guarantee=${r.sectionScores.guarantee}/20, Feedback=${r.sectionScores.feedback}/20, Recognition=${r.sectionScores.recognition}/20
- **Adoption Readiness:** ${r.adoptionReadiness}/100 (team factor: ${r.teamSizeFactor})
- **Ford RAG Stage:** ${r.fordRagStage}
- **Estimated Time to Embed:** ${r.timeToEmbed} weeks
- **Culture Shift Index:** ${r.cultureShiftIndex}/100
- **Completeness:** ${r.completeness}% (${r.readiness})

## CONFIGURATION
- Trigger: ${r.triggerLabel}
- SLA: ${r.slaHours}h (${r.slaAssessment})
- Feedback: ${r.feedbackLabel}
- Recognition: ${r.recognitionLabel}

## NO-BLAME GUARANTEE TEXT
"${this.inputs.noBlameGuarantee}"

## CULTURE TRANSFORMATION MEMO
Write a comprehensive culture transformation memo for leadership that includes:
1. **Executive Summary** - Why this protocol matters, current maturity state (${r.protocolMaturity}/100), and what changes
2. **30-60-90 Day Rollout Plan** - Phased adoption for a team of ${r.teamSize} with time-to-embed estimate of ${r.timeToEmbed} weeks
3. **RAG Status Justification** - Why we are ${r.fordRagStage} and what moves us to GREEN
4. **Resistance Playbook** - Common objections from managers and how to counter each
5. **Measurement Dashboard** - 5 KPIs to track culture shift, linked to the Culture Shift Index (currently ${r.cultureShiftIndex}/100)
6. **First Escalation Scenario** - Script for handling the very first real escalation to build trust
7. **Quarterly Review Template** - Governance cadence for ongoing protocol health

TONE: Authoritative but empathetic. Think McKinsey culture report meets team coach.`;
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
                escalationTrigger: 'production_incident', responseSLA: 4,
                noBlameGuarantee: 'We commit to treating every escalation as a learning opportunity. No individual will face disciplinary action for raising concerns, reporting failures, or making good-faith decisions that led to unintended outcomes. This guarantee is backed by leadership and applies without exception.',
                feedbackLoop: 'weekly_retro', recognitionMethod: 'public_praise',
                teamName: '', approverName: '', effectiveDate: new Date().toLocaleDateString('en-CA'), teamSize: 10
            };
            this.result = null;
            if (this.chartInstance) { this.chartInstance.destroy(); this.chartInstance = null; }
        }
    }));
});
