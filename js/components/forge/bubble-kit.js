document.addEventListener('alpine:init', () => {
    Alpine.data('bubbleKitComponent', () => ({
        // Phase 3.2 — Bubble Protection Kit (Ch.7)
        // Protective measures around a Lighthouse pilot. Ensures the pilot is
        // shielded from corporate antibodies (process, finance, governance).
        loading: false,
        calculationTimer: null,
        result: null,

        kit: {
            pilotName: 'Lighthouse pilot',
            sponsorName: '',
            sponsorLevel: 'C-suite',
            squadName: '',
            squadSize: 8,
            durationWeeks: 12,
            colocated: true,
            charterSigned: 'No',
            startDate: ''
        },

        // 24 yes/no protections, grouped
        protections: [
            { group: 'Charter / Governance', items: [
                { id: 'charter', label: 'Signed pilot charter exists with explicit scope, success criteria, and kill criteria', value: null },
                { id: 'sponsor', label: 'Named C-level sponsor accountable for political air-cover', value: null },
                { id: 'governance', label: 'Pilot is exempted from standard project governance (PMO/SteerCo)', value: null },
                { id: 'reviewCadence', label: 'Light-touch monthly review (not weekly status report)', value: null },
                { id: 'killClause', label: 'Kill criteria are pre-agreed and binding', value: null },
                { id: 'scopeBoundary', label: 'Scope boundary documented — what is OUT of scope is named', value: null }
            ]},
            { group: 'Funding & finance', items: [
                { id: 'persistentBudget', label: 'Funding is persistent (squad-quarter), not project-milestone', value: null },
                { id: 'preApprovedSpend', label: 'Pre-approved discretionary spend (e.g., $100k) without re-approval', value: null },
                { id: 'noCapex', label: 'Pilot bypasses CapEx/OpEx classification reviews', value: null },
                { id: 'noTimesheet', label: 'Squad members are NOT timesheeted against the pilot', value: null }
            ]},
            { group: 'Process exemptions', items: [
                { id: 'archExempt', label: 'Pilot exempt from architecture review boards (ARB/EARB)', value: null },
                { id: 'changeExempt', label: 'Pilot exempt from change-advisory-board approval gates', value: null },
                { id: 'cabFastlane', label: 'Fast-lane production deployment route documented', value: null },
                { id: 'procureFast', label: 'Procurement fast-lane (≤2 weeks for SaaS / cloud)', value: null }
            ]},
            { group: 'Squad protection', items: [
                { id: 'colocated', label: 'Squad is co-located (or fully remote with daily sync)', value: null },
                { id: 'fullTime', label: 'Squad members are 100% allocated, no other projects', value: null },
                { id: 'noChange', label: 'No squad churn during pilot — same people start and finish', value: null },
                { id: 'embeddedSME', label: 'Legal / Risk / Compliance SMEs are embedded in the squad', value: null }
            ]},
            { group: 'Safety / brand', items: [
                { id: 'separateBrand', label: 'Pilot launches under a separate brand or sub-brand (not corp brand)', value: null },
                { id: 'errorBudget', label: 'Defined error budget — pilot allowed to fail certain SLAs', value: null },
                { id: 'pressGuide', label: 'PR / Comms response pre-drafted in case of public failure', value: null },
                { id: 'incidentLane', label: 'Separate incident-response channel; not corp ops', value: null }
            ]},
            { group: 'Learning capture', items: [
                { id: 'weeklyDemo', label: 'Weekly demo open to anyone in the org', value: null },
                { id: 'killReady', label: 'Post-mortem template ready BEFORE pilot starts', value: null }
            ]}
        ],

        get totalItems() { return this.protections.reduce((s, g) => s + g.items.length, 0); },
        get answeredItems() { return this.protections.reduce((s, g) => s + g.items.filter(i => i.value !== null).length, 0); },

        setAll(val) {
            this.protections.forEach(g => g.items.forEach(i => i.value = val));
        },

        calculate() {
            try { Alpine.store('gamification')?.trackToolUse('bubblekit', 'forge'); Alpine.store('gamification')?.trackCalculation('Bubble Kit'); } catch (_) {}
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runAnalysis(), 400);
        },

        runAnalysis() {
            // Per-group score
            const groupScores = this.protections.map(g => {
                const total = g.items.length;
                const yes = g.items.filter(i => i.value === 'yes').length;
                const noVal = g.items.filter(i => i.value === 'no').length;
                const score = total === 0 ? 0 : Math.round((yes / total) * 100);
                return { name: g.group, total, yes, no: noVal, score, weak: score < 60 };
            });
            // Whole-kit score: weighted equal across groups
            const overall = Math.round(groupScores.reduce((s, g) => s + g.score, 0) / Math.max(1, groupScores.length));

            // Verdict
            let bubble, color, desc;
            if (overall >= 80 && !groupScores.some(g => g.weak)) {
                bubble = 'BUBBLE INTACT';
                color = 'text-green-400';
                desc = 'Strong protection on every axis. Pilot is genuinely shielded from corporate antibodies.';
            } else if (overall >= 60) {
                bubble = 'POROUS BUBBLE';
                color = 'text-yellow-400';
                desc = 'Most protections in place but one or two leaks. Identify and patch the weak axes before kickoff.';
            } else if (overall >= 35) {
                bubble = 'EXPOSED PILOT';
                color = 'text-orange-400';
                desc = 'Pilot lacks half the protections it needs. The first organisational headwind will absorb it.';
            } else {
                bubble = 'NO BUBBLE';
                color = 'text-red-400';
                desc = 'This is not a Lighthouse pilot — it is a normal project running in a normal environment. Stop and rebuild the bubble.';
            }

            // Missing items, sorted by group importance
            const missing = [];
            this.protections.forEach(g => g.items.forEach(i => {
                if (i.value !== 'yes') missing.push({ group: g.group, label: i.label, status: i.value || 'unanswered' });
            }));

            // Charter scaffolding text — auto-generated 1-page bubble charter
            const k = this.kit;
            const charterText = `LIGHTHOUSE BUBBLE CHARTER — ${k.pilotName}

Sponsor: ${k.sponsorName || '[name]'} (${k.sponsorLevel})
Squad: ${k.squadName || '[squad]'} — ${k.squadSize} people, ${k.colocated ? 'co-located' : 'distributed'}
Duration: ${k.durationWeeks} weeks${k.startDate ? ', starting ' + k.startDate : ''}

WHAT THIS PILOT IS PROTECTED FROM
• Standard project-governance approval gates
• Architecture / Change-Advisory-Board sign-off cycles > 2 weeks
• Timesheet allocation against this pilot
• Re-approval for spend < $100k inside agreed budget
• Procurement cycles > 2 weeks for SaaS / cloud
• Corporate brand restrictions for marketing tests

WHAT THIS PILOT COMMITS TO
• Monthly progress review (single page, no PowerPoint)
• Public weekly demo (open to anyone in the org)
• Pre-defined kill criteria reviewed at week ${Math.round(k.durationWeeks / 2)} and week ${k.durationWeeks}
• Embedded Legal / Risk / Compliance from week 1
• Post-mortem published whether pilot wins or dies

KILL CRITERIA (binding)
• Outcome metric does not move by ${Math.round(k.durationWeeks * 0.5)} weeks → kill
• Sponsor exits / no replacement → 2-week wind-down
• Major regulator or compliance objection → escalate within 5 working days

SIGNED
___________________________   ___________________________
${k.sponsorName || '[Sponsor]'}            Squad Lead

Date: ${k.startDate || '____________'}
`;

            this.result = {
                overall, bubble, color, desc,
                groupScores, missing,
                charterText,
                strongestGroup: [...groupScores].sort((a, b) => b.score - a.score)[0]?.name || '',
                weakestGroup: [...groupScores].sort((a, b) => a.score - b.score)[0]?.name || ''
            };

            try { window.StorageHelpers?.save('bubblekit', { overall, bubble, missing: missing.length, timestamp: Date.now() }, 10); } catch (_) {}
        },

        copyCharter() {
            if (!this.result) return;
            navigator.clipboard.writeText(this.result.charterText).then(() => {
                if (typeof _toast === 'function') _toast('Charter copied — paste into Word / Notion to format.', 'success');
            });
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            const k = this.kit;
            const groups = r.groupScores.map(g => `- ${g.name}: ${g.score}% (${g.yes}/${g.total} protected)${g.weak ? ' [WEAK]' : ''}`).join('\n');
            const top = r.missing.slice(0, 8).map(m => `- [${m.group}] ${m.label} (${m.status})`).join('\n');
            return `ACT AS: A senior transformation coach reviewing the protective bubble around a Lighthouse pilot.

## DATA (BUBBLE KIT)
Pilot: ${k.pilotName}
Sponsor: ${k.sponsorName || '[unnamed]'} (${k.sponsorLevel})
Squad: ${k.squadName || '[unnamed]'}, ${k.squadSize} people, ${k.colocated ? 'co-located' : 'distributed'}
Duration: ${k.durationWeeks} weeks
Bubble integrity: ${r.overall}/100 — ${r.bubble}
${r.desc}

### Group scores
${groups}

### Top missing protections (most damaging first)
${top}

## YOUR MISSION
1. Pick the SINGLE most damaging missing protection. Justify why it will sink the pilot first.
2. For the top 3 missing items, give the literal one-sentence ask to the sponsor and the political risk if denied.
3. Write the 80-word note from the squad lead to the sponsor requesting the missing protections.
4. Pre-empt 2 likely objections from the PMO / Finance and rebut each in one paragraph.
5. Define the early-warning signal — one observable behaviour that means the bubble is being eroded.

TONE: Direct, sponsor-facing, no jargon. End with: "Protect the pilot or kill it — but do not run it half-protected."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Bubble-kit prompt copied.', 'success');
            });
        }
    }));
});
