document.addEventListener('alpine:init', () => {
    Alpine.data('complianceDefenseComponent', () => ({
        // Tier C #14 — Compliance Defense Detector
        // Anchored to: Ch.1 Compliance Defense; Ch.5 Gatekeepers vs Guardrails
        loading: false, result: null, history: [], chartInstance: null,

        excuses: [
            { text: 'Compliance won\'t approve cloud storage for customer data', category: 'cloud', age: 1995 },
            { text: 'Policy 402 requires wet-ink signatures', category: 'process', age: 1995 },
            { text: 'GDPR forbids us from sharing data with vendors', category: 'data', age: 2018 },
            { text: 'KYC requires manual document review', category: 'kyc', age: 2010 }
        ],

        categories: ['cloud', 'data', 'kyc', 'aml', 'process', 'audit', 'reporting'],

        // Real reg vs 1995 policy classifier rules
        realRegulations: {
            cloud: { name: 'Cloud regulation', reality: 'PSD2/Schrems II — data residency rules, NOT cloud bans. AWS/Azure govt-tier are compliant in most jurisdictions.', stillReal: 'partial' },
            data:  { name: 'GDPR / data sharing', reality: 'GDPR allows vendor processing under DPAs. The "no sharing" excuse is a Compliance Defense.', stillReal: 'no' },
            kyc:   { name: 'KYC / customer due diligence', reality: 'KYC requires identity verification, NOT manual document review. Digital ID + behavioral biometrics are explicitly allowed.', stillReal: 'partial' },
            aml:   { name: 'AML / Anti-Money Laundering', reality: 'AML requires SAR filing and transaction monitoring, NOT a specific tech stack. RegTech automation is encouraged by FATF.', stillReal: 'partial' },
            process: { name: 'Internal process', reality: 'Check the current policy and its owner. The process category alone cannot establish a legal requirement.', stillReal: 'no' },
            audit: { name: 'Audit requirement', reality: 'Audit needs evidence trails, NOT specific tools. Continuous Auditing (Ch.4) is faster AND more rigorous.', stillReal: 'partial' },
            reporting: { name: 'Regulatory reporting', reality: 'Most reporting is format-specified, not method-specified. Excel Factory is a self-imposed constraint.', stillReal: 'no' }
        },

        addExcuse() { if (this.excuses.length >= 10) return; this.excuses.push({ text: window.RadarRows.next(this.excuses, 'New excuse', 'text'), category: 'process', age: 2000 }); },
        removeExcuse(i) { if (this.excuses.length <= 1) return; this.excuses.splice(i, 1); },

        init() { this.history = window.StorageHelpers ? window.StorageHelpers.load('compdef') : []; },

        calculate() {
            Alpine.store('gamification').trackToolUse('compdef', 'radar');
            this.loading = true; this.result = null;
            try {
                const classified = (window.RadarRows?.labeled(this.excuses, 'text') ?? this.excuses).map(e => {
                    const reg = this.realRegulations[e.category] || { name: 'Unknown', reality: 'No specific regulation matches this excuse', stillReal: 'no' };
                    let classification, color, score;
                    if (e.category === 'process') {
                        classification = 'VERIFY INTERNAL POLICY';
                        color = 'text-yellow-400';
                        score = e.age < 2010 ? 65 : 40;
                    } else if (reg.stillReal === 'no') { classification = 'COMPLIANCE DEFENSE — pure inertia'; color = 'text-red-400'; score = 90; }
                    else if (reg.stillReal === 'partial') {
                        if (e.age < 2010) { classification = 'STALE — real reg exists but excuse is outdated'; color = 'text-orange-400'; score = 65; }
                        else { classification = 'PARTIAL — real constraint, but workaround exists'; color = 'text-yellow-400'; score = 40; }
                    } else { classification = 'REAL — genuine regulatory constraint'; color = 'text-green-400'; score = 10; }
                    return { ...e, ...reg, reality: reg.name + ' (' + e.age + '). ' + reg.reality, classification, color, defenseScore: score };
                });

                const avgDefense = Math.round(classified.reduce((s, c) => s + c.defenseScore, 0) / classified.length);
                const distribution = {
                    pure: classified.filter(c => c.defenseScore >= 80).length,
                    stale: classified.filter(c => c.defenseScore >= 50 && c.defenseScore < 80).length,
                    partial: classified.filter(c => c.defenseScore >= 30 && c.defenseScore < 50).length,
                    real: classified.filter(c => c.defenseScore < 30).length
                };

                let verdict, verdictColor;
                if (avgDefense >= 70) { verdict = 'REVIEW POLICY EVIDENCE'; verdictColor = 'text-red-400'; }
                else if (avgDefense >= 50) { verdict = 'MIXED — real constraints + inertia'; verdictColor = 'text-orange-400'; }
                else if (avgDefense >= 30) { verdict = 'MOSTLY GENUINE'; verdictColor = 'text-yellow-400'; }
                else { verdict = 'REGULATOR-DRIVEN'; verdictColor = 'text-green-400'; }

                this.result = { classified, avgDefense, distribution, verdict, verdictColor };

                this.$nextTick(() => {
                    if (window.ChartHelpers) {
                        const labels = classified.map(c => c.text.slice(0, 30) + '…');
                        const values = classified.map(c => c.defenseScore);
                        const benchmarks = classified.map(() => 30);
                        this.chartInstance = window.ChartHelpers.renderRadarChart(
                            'compDefRadar', labels, values, benchmarks, this.chartInstance,
                            { max: 100, label: 'Defense Score', benchmarkLabel: 'Real Constraint Threshold' }
                        );
                    }
                });

                if (window.StorageHelpers) { window.StorageHelpers.save('compdef', { avgDefense, verdict }, 10); this.history = window.StorageHelpers.load('compdef'); }
            } finally { this.loading = false; }
        },

        generatePrompt() {
            if (!this.result) return 'Run analysis first.';
            const r = this.result;
            const lines = r.classified.map(c =>
                `- "${c.text}" → ${c.classification}\n  Reality: ${c.reality}\n  Score: ${c.defenseScore}/100`
            ).join('\n\n');
            return `ACT AS: A Bilingual Executive helping a CRO + Head of Compliance separate **real constraints** from **Compliance Defense** (Ch.1).

## EXCUSE PORTFOLIO AUDIT
- **Verdict:** ${r.verdict}
- **Avg Defense Score:** ${r.avgDefense}/100
- Pure Compliance Defenses: ${r.distribution.pure}
- Stale (real reg, outdated excuse): ${r.distribution.stale}
- Partial (real but workaround exists): ${r.distribution.partial}
- Genuine: ${r.distribution.real}

## EXCUSES CLASSIFIED
${lines}

## YOUR MISSION
1. For each **PURE COMPLIANCE DEFENSE**, draft the 3-sentence counter-script the Bilingual Executive should use in the next steering committee. Cite actual regulator language where possible (PSD2 Article X, GDPR Article Y, FATF Recommendation Z).
2. For each **STALE** excuse, identify the modern equivalent that satisfies the regulator (e.g., manual KYC → Digital ID + behavioral biometrics).
3. Reference the **DBS Gandalf 47-rule Pipeline** (Ch.4): how would automating each "Compliance Defense" turn it into a Guardrail rather than a Gate?
4. Identify which excuse, if killed, would unlock the most velocity. Quantify the speedup.
5. Draft a short memo to the CRO listing the evidence needed to confirm the cited policies.
6. End with the Ch.5 Bilingual Move: "Move from manual sign-offs (which slow us down) to automated code checks (which keep us safe)."

TONE: Hard-edged, regulator-grounded. Not anti-compliance — pro-genuine-compliance.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Defense audit copied.', 'success'));
            Alpine.store('gamification').trackPromptGenerated('radar');
        }
    }));
});
