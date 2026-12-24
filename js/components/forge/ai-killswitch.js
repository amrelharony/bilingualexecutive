document.addEventListener('alpine:init', () => {
    Alpine.data('aiKillswitchComponent', () => ({
        // Phase 1.4 — AI Model Kill-Switch Protocol Generator
        // Anchored to: Ch.10 FACTS framework. Generates a 1-page runbook with
        // auto-triggers, manual triggers, rollback steps, and regulator notice.
        loading: false,
        calculationTimer: null,
        result: null,

        config: {
            modelName: 'CreditDecisioningV3',
            decisionClass: 'credit',
            criticality: 'high',
            driftMetric: 'PSI',
            driftThreshold: 0.25,
            latencyThresholdMs: 500,
            falsePositiveCeilingPct: 5,
            fairnessDeltaCeiling: 0.10,
            fallbackType: 'rule-based',
            manualKillRoles: ['CRO', 'Head of Model Risk'],
            regulatorNotify: true,
            jurisdiction: 'EU + UK FCA',
            modelCommittee: 'Model Risk Committee',
            slaMinutes: 15
        },

        decisionClassOpts: [
            { id: 'credit',    label: 'Credit / Lending',         desc: 'Approval, pricing, limit decisions' },
            { id: 'fraud',     label: 'Fraud / AML',              desc: 'Real-time transaction blocking' },
            { id: 'pricing',   label: 'Pricing / Personalization',desc: 'Rate, fee, offer decisions' },
            { id: 'chatbot',   label: 'Chatbot / GenAI',           desc: 'Customer-facing conversational AI' },
            { id: 'underwriting', label: 'Insurance Underwriting', desc: 'Policy / quote decisions' }
        ],

        criticalityOpts: [
            { id: 'high',   label: 'High',   desc: 'Customer-facing, regulated, monetary impact' },
            { id: 'medium', label: 'Medium', desc: 'Internal-facing, advisory only' },
            { id: 'low',    label: 'Low',    desc: 'Backoffice, reversible' }
        ],

        driftMetricOpts: ['PSI', 'KS-statistic', 'KL-divergence', 'Hellinger', 'JS-divergence'],

        fallbackOpts: [
            { id: 'rule-based',     label: 'Rule-based engine',        desc: 'Deterministic policy table — no ML in the loop.' },
            { id: 'human-in-loop',  label: 'Human-in-the-loop queue',  desc: 'Every decision goes to a human reviewer.' },
            { id: 'hard-stop',      label: 'Hard stop (refuse)',       desc: 'Reject new decisions entirely until investigation.' },
            { id: 'last-good',      label: 'Roll back to last-good model', desc: 'Promote the previous validated model.' }
        ],

        availableKillRoles: ['CEO', 'CRO', 'CTO', 'CDO', 'CDAO', 'Head of Model Risk', 'Head of Compliance', 'Head of Customer Service', 'Regulator-on-call', 'Product Owner'],

        toggleKillRole(role) {
            const i = this.config.manualKillRoles.indexOf(role);
            if (i >= 0) this.config.manualKillRoles.splice(i, 1);
            else this.config.manualKillRoles.push(role);
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('aikillswitch', 'forge');
                Alpine.store('gamification')?.trackCalculation('AI Killswitch');
            } catch (_) {}
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runBuild(), 500);
        },

        runBuild() {
            const c = this.config;
            const hardStop = c.fallbackType === 'hard-stop'; // nothing serves decisions
            const roles = this._roles(c);

            // Auto-trigger thresholds
            const triggers = [
                { id: 'drift',     label: 'Distribution Drift',  cond: `${c.driftMetric} > ${c.driftThreshold}`, action: (hardStop ? 'Stop the model automatically within ' : 'Auto-rollback to fallback within ') + c.slaMinutes + ' min', severity: 'CRITICAL' },
                { id: 'latency',   label: 'Latency Breach',      cond: `p95 latency > ${c.latencyThresholdMs} ms for 5 min`, action: hardStop ? 'Page on-call; refuse new decisions' : 'Page on-call; degrade to fallback', severity: 'HIGH' },
                { id: 'fpr',       label: 'False-positive ceiling', cond: `FPR > ${c.falsePositiveCeilingPct}%`, action: (hardStop ? 'Stop the model automatically' : 'Auto-rollback') + ' + open incident', severity: 'CRITICAL' },
                { id: 'fairness',  label: 'Fairness Delta',      cond: `Demographic-parity delta > ${c.fairnessDeltaCeiling}`, action: 'Hard-stop; notify Compliance + ' + c.modelCommittee, severity: 'CRITICAL' },
                { id: 'volume',    label: 'Anomalous Volume',    cond: 'Inference volume ±3σ from baseline for 10 min', action: 'Page on-call; investigate before rollback', severity: 'MEDIUM' }
            ];

            // Manual triggers
            const manualTriggers = [
                'Customer escalation matching pattern repeated >3 times in 24 h',
                'Regulator inquiry referencing this model',
                'Public incident in the news involving same model architecture',
                'Internal audit finding rated Medium-or-higher',
                'Press / social-media surge connected to model decisions'
            ];

            // Rollback runbook steps
            const steps = [
                { n: 1, t: 'Cut traffic',       d: (hardStop ? 'Stop the model and refuse all new decisions.' : `Route 100% to fallback (${c.fallbackType}).`) + ' Confirm via dashboard within 60 seconds.' },
                { n: 2, t: 'Freeze model',      d: 'Mark model as DISABLED in registry. Block re-deployment by anyone but the kill-roles.' },
                { n: 3, t: 'Snapshot evidence', d: 'Capture last 24 h of inputs/outputs/explanations to immutable storage. Hash + sign.' },
                { n: 4, t: 'Notify',            d: `Page ${roles}; convene ${c.modelCommittee} within 1 h.` + (c.regulatorNotify ? ' File preliminary regulator notice within 24 h (' + c.jurisdiction + ').' : '') },
                { n: 5, t: 'Investigate',       d: 'Compare drift / fairness / FPR diagnostics vs. baseline. Identify scope: model, data, infrastructure.' },
                { n: 6, t: 'Customer comms',    d: 'If decisions impacted customers in last 30 days, draft remediation list and proactive outreach.' },
                { n: 7, t: 'Decision gate',     d: 'Either (a) hot-fix + retest + redeploy with monitoring tighter, or (b) replace with new model, or (c) ' + (hardStop ? 'keep refusing decisions until a replacement is approved.' : 'leave on fallback indefinitely.') },
                { n: 8, t: 'Post-mortem',       d: 'Blameless post-mortem within 14 days. Update this runbook with new triggers learned.' }
            ];

            // Regulator notification template
            const regulatorTemplate = c.regulatorNotify ? this._buildRegulatorTemplate(c) : null;

            // Control plane diagram description
            const controlPlane = [
                hardStop ? 'TRAFFIC SWITCH (feature flag) → sends decisions to the model or refuses them'
                    : 'TRAFFIC SPLITTER (feature flag) → routes 0-100% to model OR fallback',
                'METRICS COLLECTOR → publishes drift, FPR, latency, fairness metrics every 60s',
                'ALERTING RULES → auto-trigger thresholds wired to PagerDuty + Slack #model-' + c.modelName,
                'KILL ENDPOINT (auth-gated) → callable only by ' + roles + ' via signed kill order',
                'EVIDENCE STORE → immutable ledger of all kill events, snapshots, regulator notices',
                hardStop ? 'HARD STOP → the refusal message must be live and load-tested at 110% peak'
                    : 'FALLBACK SERVICE (' + c.fallbackType + ') → must be live and load-tested at 110% peak'
            ];

            this.result = {
                config: { ...c, manualKillRoles: [...c.manualKillRoles] },
                triggers, manualTriggers, steps, regulatorTemplate, controlPlane
            };

            try {
                window.StorageHelpers?.save('aikillswitch', {
                    modelName: c.modelName, decisionClass: c.decisionClass,
                    fallbackType: c.fallbackType, timestamp: Date.now()
                }, 10);
            } catch (_) {}
        },

        _roles(c) {
            return c.manualKillRoles.join(', ') || '[no kill role chosen yet]';
        },

        _buildRegulatorTemplate(c) {
            return `[BANK NAME] — Preliminary Model Incident Notification (Article XX, ${c.jurisdiction})

To: [Lead Supervisor]
From: [CRO / Head of Model Risk]
Date: [DD-MMM-YYYY HH:MM]
Model: ${c.modelName} (${c.decisionClass})

1. WHAT HAPPENED
On [DATE] at [TIME], an automated kill-switch fired on ${c.modelName} based on the following trigger(s): [TRIGGER NAME, THRESHOLD CROSSED]. The model has been taken offline; ${c.fallbackType === 'hard-stop' ? 'new decisions are refused' : 'traffic is being served by ' + c.fallbackType}.

2. CUSTOMER IMPACT
Estimated number of affected customers in the last 30 days: [N].
Decision categories impacted: [APPROVAL / PRICING / OTHER].
We are conducting a customer-by-customer review and will commence outreach within 5 working days.

3. ROOT CAUSE (PRELIMINARY)
[Drift / Data quality / Adversarial input / Other] — full RCA within 14 days.

4. INTERIM CONTROLS
${c.fallbackType === 'hard-stop' ? 'New decisions are refused until the investigation ends.' : c.fallbackType + ' is now serving 100% of decisions.'} ${c.modelCommittee} is convened. No re-deployment without their unanimous approval.

5. NEXT TOUCH-POINT
We will provide a written update within [N] working days, and a complete incident report within 30 days.

[CRO / Head of Model Risk Signature]`;
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const triggerList = r.triggers.map(t => `- [${t.severity}] ${t.label}: ${t.cond} → ${t.action}`).join('\n');
            const stepList = r.steps.map(s => `${s.n}. ${s.t} — ${s.d}`).join('\n');

            return `ACT AS: A Head of Model Risk for a tier-1 bank. You are red-teaming this kill-switch runbook before it goes to ${r.config.modelCommittee} for sign-off.

## DATA (AI MODEL KILL-SWITCH RUNBOOK)
Model: ${r.config.modelName}
Decision class: ${r.config.decisionClass} (criticality: ${r.config.criticality})
Fallback: ${r.config.fallbackType}
Auth roles for manual kill: ${this._roles(r.config)}
Regulator notification required: ${r.config.regulatorNotify ? 'YES (' + r.config.jurisdiction + ')' : 'NO'}

### Auto-Triggers
${triggerList}

### Manual Triggers
${r.manualTriggers.map(m => '- ' + m).join('\n')}

### Rollback Steps (8)
${stepList}

## YOUR MISSION
1. **Red-Team the Triggers.** For EACH auto-trigger, name one realistic scenario where it would fail to fire when it should, AND one where it would fire when it shouldn't. Suggest one mitigation for each false case.
2. **Manual Trigger Gaps.** Are there scenarios in the book or recent industry incidents (Apple Card, Air Canada chatbot, Zillow Offers) where this set of triggers would have missed?
3. **Authorization Stress-Test.** If three of the named kill-roles are unreachable (vacation, conference, sick leave), can the kill-switch still fire? Propose a quorum design.
4. **Regulator Coverage.** For ${r.config.jurisdiction}, is the 24-hour preliminary notification window correct? Are there other regulators (e.g. PRA, ECB, OCC) that would require a parallel filing?
5. **Cost of False Positives.** What is the financial impact of an unjustified kill (e.g. all credit decisions go to manual review for 4 days)? Propose an SLA for restoration.
6. **One-Page Sign-Off.** Draft a 5-bullet committee sign-off statement that the chair can read aloud.

TONE: Senior risk officer. Specific. Cite real incidents where useful. End with: "What I would NOT sign off on as written."`;
        },

        copyRunbook() {
            if (!this.result) return;
            const r = this.result;
            const triggerLines = r.triggers.map(t => `[${t.severity}] ${t.label}: ${t.cond} → ${t.action}`).join('\n');
            const text = `# ${r.config.modelName} — Kill-Switch Runbook

Decision Class: ${r.config.decisionClass} | Criticality: ${r.config.criticality}
Fallback: ${r.config.fallbackType}
Authorized Kill Roles: ${this._roles(r.config)}
Quorum SLA: ${r.config.slaMinutes} min

## Auto-Triggers
${triggerLines}

## Manual Triggers
${r.manualTriggers.map(m => '- ' + m).join('\n')}

## Rollback Steps
${r.steps.map(s => s.n + '. ' + s.t + ' — ' + s.d).join('\n')}

## Control Plane
${r.controlPlane.map(c => '- ' + c).join('\n')}

${r.regulatorTemplate ? '## Regulator Template\n\n' + r.regulatorTemplate : ''}`;
            navigator.clipboard.writeText(text).then(() => {
                if (typeof _toast === 'function') _toast('Runbook copied.', 'success');
            });
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Red-team prompt copied.', 'success');
            });
        }
    }));
});
