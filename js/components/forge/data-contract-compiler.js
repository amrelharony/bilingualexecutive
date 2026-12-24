document.addEventListener('alpine:init', () => {
    Alpine.data('dataContractCompilerComponent', () => ({
        // Tier A #4 — Data Contract Compiler
        // Anchored to: Ch.5 Data as Product + Ch.9 Maya's Data Contracts (Meridian)
        // Mechanic: emits executable artifacts — JSON-Schema, dbt yml, Great Expectations, monitor alerts
        loading: false,
        calculationTimer: null,
        result: null,
        activeArtifact: 'jsonschema',
        history: [],

        contract: {
            productName: 'sme_loan_applications',
            domainOwner: 'sme.lending@bank.com',
            description: 'Loan applications from SME customers including business income and risk score',
            consumers: 'risk-engine, compliance-reporting, marketing-personalization',
            sloFreshness: 5,        // minutes
            sloCompleteness: 99.5,  // %
            sloAccuracy: 99.9,      // %
            escalation: 'pagerduty:sme-data-oncall'
        },

        types: ['string', 'integer', 'float', 'boolean', 'date', 'datetime', 'uuid'],

        fields: [
            { name: 'application_id', type: 'uuid', nullable: false, regex: '', min: '', max: '', isPK: true,  isPII: false, owner: 'sme.lending', notes: 'Primary key, generated server-side' },
            { name: 'business_income', type: 'float', nullable: false, regex: '', min: '0', max: '100000000', isPK: false, isPII: false, owner: 'sme.lending', notes: 'Annual revenue, must be >= 0' },
            { name: 'tax_id', type: 'string', nullable: false, regex: '^[0-9]{9,15}$', min: '', max: '', isPK: false, isPII: true, owner: 'sme.lending', notes: 'Encrypted at rest, masked in logs' },
            { name: 'submitted_at', type: 'datetime', nullable: false, regex: '', min: '', max: '', isPK: false, isPII: false, owner: 'sme.lending', notes: 'UTC, system-generated' }
        ],

        init() {
            this.history = window.StorageHelpers ? window.StorageHelpers.load('datacontract') : [];
        },

        addField() {
            if (this.fields.length >= 12) { _toast('Max 12 fields. Split into multiple contracts.', 'warning'); return; }
            this.fields.push({ name: 'new_field', type: 'string', nullable: true, regex: '', min: '', max: '', isPK: false, isPII: false, owner: '', notes: '' });
        },
        removeField(i) {
            if (this.fields.length <= 1) return;
            this.fields.splice(i, 1);
        },

        // JSON quoting is valid in YAML, also for quotes and backslashes.
        yamlName(name) {
            return /^(?!(?:true|false|null|yes|no|on|off|y|n)$)[a-z_][\w.-]*$/i.test(name) ? name : JSON.stringify(name);
        },

        // Ship-readiness gate
        get readiness() {
            const issues = [];
            if (!this.contract.productName.trim()) issues.push('Product name required');
            if (!this.contract.domainOwner.trim()) issues.push('Domain owner email required');
            if (!this.contract.consumers.trim()) issues.push('Consumers list required');
            if (!this.fields.some(f => f.isPK)) issues.push('At least one Primary Key required');
            this.fields.forEach((f, i) => {
                if (!f.name.trim()) issues.push(`Field #${i + 1}: name missing`);
                else if (this.fields.findIndex(o => o.name.trim() === f.name.trim()) < i) issues.push(`Field #${i + 1}: name "${f.name}" is already used`);
                if ([f.min, f.max].some(v => !Number.isFinite(Number(v)))) issues.push(`Field "${f.name}": minimum and maximum must be plain numbers`);
                if (!f.owner.trim()) issues.push(`Field "${f.name}": owner missing`);
                if (f.isPII && f.nullable) issues.push(`PII field "${f.name}" cannot be nullable`);
            });
            const sum = (parseFloat(this.contract.sloFreshness) || 0)
                + (parseFloat(this.contract.sloCompleteness) || 0)
                + (parseFloat(this.contract.sloAccuracy) || 0);
            if (sum === 0) issues.push('At least one SLO must be set');
            return { ready: issues.length === 0, issues };
        },

        compile() {
            const r = this.readiness;
            if (!r.ready) {
                _toast('Cannot compile — fix ' + r.issues.length + ' issue(s) first.', 'warning');
                return;
            }
            Alpine.store('gamification').trackToolUse('datacontract', 'forge');
            Alpine.store('gamification').trackCalculation('Data Contract Compiler');
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => {
                this.result = {
                    jsonschema: this.buildJsonSchema(),
                    dbt: this.buildDbtTests(),
                    greatExpectations: this.buildGreatExpectations(),
                    alerts: this.buildAlertConfig(),
                    summary: this.buildSummary()
                };
                this.activeArtifact = 'jsonschema';
                if (window.StorageHelpers) {
                    window.StorageHelpers.save('datacontract', { productName: this.contract.productName, fieldCount: this.fields.length }, 10);
                    this.history = window.StorageHelpers.load('datacontract');
                }
            }, 600);
        },

        // -- Artifact builders --------------------------------------------------
        buildJsonSchema() {
            const props = {};
            const required = [];
            this.fields.forEach(f => {
                const t = f.type === 'float' ? 'number'
                       : (f.type === 'date' || f.type === 'datetime' || f.type === 'uuid') ? 'string'
                       : f.type;
                const prop = { type: f.nullable ? [t, 'null'] : t };
                if (f.regex) prop.pattern = f.regex;
                if (f.min !== '') prop.minimum = parseFloat(f.min);
                if (f.max !== '') prop.maximum = parseFloat(f.max);
                if (f.type === 'uuid') prop.format = 'uuid';
                if (f.type === 'datetime') prop.format = 'date-time';
                if (f.type === 'date') prop.format = 'date';
                if (f.notes) prop.description = f.notes;
                props[f.name] = prop;
                if (!f.nullable) required.push(f.name);
            });
            return JSON.stringify({
                $schema: 'https://json-schema.org/draft/2020-12/schema',
                $id: `https://bank.example.com/schemas/${this.contract.productName}.schema.json`,
                title: this.contract.productName,
                description: this.contract.description,
                'x-owner': this.contract.domainOwner,
                'x-consumers': this.contract.consumers.split(',').map(c => c.trim()),
                'x-slo': {
                    freshness_minutes: this.contract.sloFreshness,
                    completeness_pct: this.contract.sloCompleteness,
                    accuracy_pct: this.contract.sloAccuracy
                },
                type: 'object',
                properties: props,
                required: required,
                additionalProperties: false
            }, null, 2);
        },

        buildDbtTests() {
            const lines = [];
            lines.push(`# dbt schema test for: ${this.contract.productName}`);
            lines.push(`# Owner: ${this.contract.domainOwner}`);
            lines.push(`# Generated by Data Contract Compiler (Ch.9 Maya's pattern)`);
            lines.push('version: 2');
            lines.push('');
            lines.push('models:');
            lines.push(`  - name: ${this.yamlName(this.contract.productName)}`);
            lines.push(`    description: ${JSON.stringify(this.contract.description)}`);
            lines.push(`    meta:`);
            lines.push(`      owner: ${JSON.stringify(this.contract.domainOwner)}`);
            lines.push(`      slo_freshness_minutes: ${this.contract.sloFreshness}`);
            lines.push(`      slo_completeness_pct: ${this.contract.sloCompleteness}`);
            lines.push(`      slo_accuracy_pct: ${this.contract.sloAccuracy}`);
            lines.push('    columns:');
            this.fields.forEach(f => {
                const tests = [];
                lines.push(`      - name: ${this.yamlName(f.name)}`);
                if (f.notes) lines.push(`        description: ${JSON.stringify(f.notes)}`);
                if (f.isPII) lines.push('        meta:\n          contains_pii: true');
                if (!f.nullable) tests.push('          - not_null');
                if (f.isPK)      tests.push('          - unique');
                // dbt_utils puts the column name in front of the expression.
                if (f.regex)     tests.push(`          - dbt_utils.expression_is_true:\n              expression: ${JSON.stringify(`~ '${f.regex.replace(/'/g, "''")}'`)}`);
                if (f.min !== '' || f.max !== '') {
                    tests.push('          - dbt_utils.accepted_range:' +
                        (f.min !== '' ? `\n              min_value: ${f.min}` : '') + (f.max !== '' ? `\n              max_value: ${f.max}` : ''));
                }
                if (tests.length) lines.push('        tests:', ...tests);
            });
            return lines.join('\n');
        },

        buildGreatExpectations() {
            const expectations = [];
            const completeness = Number(this.contract.sloCompleteness) / 100;
            this.fields.forEach(f => {
                if (!f.nullable) expectations.push({ expectation_type: 'expect_column_values_to_not_be_null', kwargs: { column: f.name, mostly: completeness } });
                if (f.isPK)      expectations.push({ expectation_type: 'expect_column_values_to_be_unique', kwargs: { column: f.name } });
                if (f.regex)     expectations.push({ expectation_type: 'expect_column_values_to_match_regex', kwargs: { column: f.name, regex: f.regex } });
                if (f.min !== '' || f.max !== '') {
                    expectations.push({ expectation_type: 'expect_column_values_to_be_between', kwargs: { column: f.name,
                        ...(f.min !== '' && { min_value: parseFloat(f.min) }), ...(f.max !== '' && { max_value: parseFloat(f.max) }) } });
                }
            });
            return JSON.stringify({
                expectation_suite_name: `${this.contract.productName}.contract`,
                meta: {
                    owner: this.contract.domainOwner,
                    slo: {
                        freshness_minutes: this.contract.sloFreshness,
                        completeness_pct: this.contract.sloCompleteness,
                        accuracy_pct: this.contract.sloAccuracy
                    }
                },
                expectations: expectations
            }, null, 2);
        },

        buildAlertConfig() {
            const timeField = (this.fields.find(f => f.type === 'datetime') || this.fields.find(f => f.type === 'date'))?.name || '<timestamp_column>';
            const required = this.fields.filter(f => !f.nullable || f.isPK).map(f => `${f.name} IS NULL`).join(' OR ');
            const share = pct => Number((pct / 100).toFixed(6));
            return JSON.stringify({
                alert_name: `${this.contract.productName}_contract_violation`,
                description: `Triggers when ${this.contract.productName} data contract is violated`,
                owner: this.contract.domainOwner,
                escalation: this.contract.escalation,
                rules: [
                    {
                        name: 'freshness',
                        query: `MAX(${timeField}) < NOW() - INTERVAL ${this.contract.sloFreshness} MINUTE`,
                        severity: 'P2',
                        runbook: `Pipeline stalled — investigate upstream producer (${this.contract.domainOwner})`
                    },
                    {
                        name: 'completeness',
                        query: `(COUNT(*) - COUNT_IF(${required})) / COUNT(*) < ${share(this.contract.sloCompleteness)}`,
                        severity: 'P1',
                        runbook: `Bad data shipping — block downstream consumers, page producer`
                    },
                    {
                        name: 'accuracy',
                        query: `regex_pass_rate < ${share(this.contract.sloAccuracy)}`,
                        severity: 'P1',
                        runbook: `Schema drift detected — check producer release notes`
                    }
                ],
                downstream_consumers: this.contract.consumers.split(',').map(c => c.trim())
            }, null, 2);
        },

        buildSummary() {
            const piiCount = this.fields.filter(f => f.isPII).length;
            const pkCount = this.fields.filter(f => f.isPK).length;
            const nullableCount = this.fields.filter(f => f.nullable).length;
            return {
                productName: this.contract.productName,
                fieldCount: this.fields.length,
                piiCount, pkCount, nullableCount,
                consumerCount: this.contract.consumers.split(',').filter(c => c.trim()).length,
                slo: {
                    freshness: this.contract.sloFreshness + ' min',
                    completeness: this.contract.sloCompleteness + '%',
                    accuracy: this.contract.sloAccuracy + '%'
                }
            };
        },

        currentArtifactText() {
            if (!this.result) return '';
            return this.result[this.activeArtifact] || '';
        },

        downloadArtifact() {
            if (!this.result) return;
            const text = this.currentArtifactText();
            const ext = { jsonschema: 'json', dbt: 'yml', greatExpectations: 'json', alerts: 'json' }[this.activeArtifact] || 'txt';
            const filename = `${this.contract.productName}.contract.${this.activeArtifact}.${ext}`;
            const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = filename;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            URL.revokeObjectURL(url);
            _toast('Downloaded ' + filename, 'success');
        },

        copyArtifact() {
            const text = this.currentArtifactText();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Artifact copied. Paste into your repo.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
        },

        generatePrompt() {
            if (!this.result) return 'Compile the contract first.';
            const s = this.result.summary;
            return `ACT AS: A Senior Data Architect at a Tier-1 bank, fluent in dbt, Great Expectations, and AWS DataZone (Maya from Ch.9 Meridian Trust).

## DATA CONTRACT COMPILED
- **Product:** ${s.productName}
- **Owner:** ${this.contract.domainOwner}
- **Fields:** ${s.fieldCount} (${s.pkCount} PK, ${s.piiCount} PII, ${s.nullableCount} nullable)
- **Consumers:** ${s.consumerCount}
- **SLOs:** Freshness ${s.slo.freshness}, Completeness ${s.slo.completeness}, Accuracy ${s.slo.accuracy}

## ARTIFACTS GENERATED
- JSON-Schema (draft 2020-12) with x-owner, x-consumers, x-slo extensions
- dbt schema.yml with not_null/unique/regex/range tests
- Great Expectations expectation suite with completeness checks
- Alert config (P1/P2 with PagerDuty escalation)

## YOUR MISSION
1. Audit the contract above. Identify any missing test that would have caught the **JP Morgan London Whale** Excel-error class of bug (Ch.2).
2. Suggest 3 lineage relationships this contract should declare upstream and downstream (per Ch.2 Single View principle).
3. Recommend the **Midas Certification Tier** (Bronze/Silver/Gold/Platinum from Ch.5) this contract qualifies for, and what would be needed to reach the next tier.
4. Identify which field is the highest **PII risk** under GDPR / CCPA, and propose tokenization vs encryption strategy.
5. Draft the one-line announcement Maya should make to the Squad: "From today, ${s.productName} ships only if these tests pass."
6. Generate the **Definition of Done** clause this contract enforces (per Ch.4 DoD pattern).
7. End with the **Bilingual Move** from Ch.5: "Treat data as a product, not exhaust." Apply specifically — what does this contract change about how the producing team treats their daily work?

TONE: Practical, code-grounded. Provide specific config snippets where useful.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Contract Brief copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
            Alpine.store('gamification').trackPromptGenerated('forge');
        },

        // ─── UPGRADE: Schema Diff with Levenshtein Rename Detection (Round 9 #1) ─
        // Compare CURRENT contract version against PROPOSED next version.
        // Classifies each change as: BREAKING_REMOVE, BREAKING_TYPE_CHANGE,
        // BREAKING_NULLABLE_FLIP, ADDITIVE, RENAMED (via Levenshtein).
        // Computes Schema Compatibility Index (0-100) — Maya's pattern from
        // Ch.9: contracts must evolve without breaking downstream consumers.
        showDiff: false,
        proposedFields: [
            // Default proposal: rename one field, change a type, add new
            { name: 'application_id',      type: 'uuid',     nullable: false, regex: '', min: '', max: '', isPK: true,  isPII: false, owner: 'sme.lending', notes: '' },
            { name: 'business_revenue',    type: 'float',    nullable: false, regex: '', min: '0', max: '100000000', isPK: false, isPII: false, owner: 'sme.lending', notes: 'Renamed from business_income' },
            { name: 'tax_id',              type: 'string',   nullable: true,  regex: '^[0-9]{9,15}$', min: '', max: '', isPK: false, isPII: true,  owner: 'sme.lending', notes: 'Now nullable for partial applications' },
            { name: 'submitted_at',        type: 'datetime', nullable: false, regex: '', min: '', max: '', isPK: false, isPII: false, owner: 'sme.lending', notes: '' },
            { name: 'risk_score',          type: 'integer',  nullable: true,  regex: '', min: '0', max: '999', isPK: false, isPII: false, owner: 'risk-team',   notes: 'New: model output' }
        ],
        diffResult: null,

        // Levenshtein edit distance — for rename detection
        _levenshtein(a, b) {
            if (a === b) return 0;
            if (a.length === 0) return b.length;
            if (b.length === 0) return a.length;
            const matrix = Array(b.length + 1).fill(null).map(() => Array(a.length + 1).fill(0));
            for (let i = 0; i <= a.length; i++) matrix[0][i] = i;
            for (let j = 0; j <= b.length; j++) matrix[j][0] = j;
            for (let j = 1; j <= b.length; j++) {
                for (let i = 1; i <= a.length; i++) {
                    const cost = a[i - 1] === b[j - 1] ? 0 : 1;
                    matrix[j][i] = Math.min(
                        matrix[j][i - 1] + 1,         // insertion
                        matrix[j - 1][i] + 1,         // deletion
                        matrix[j - 1][i - 1] + cost   // substitution
                    );
                }
            }
            return matrix[b.length][a.length];
        },

        // Levenshtein normalized similarity (0-1, higher = more similar)
        _stringSimilarity(a, b) {
            const dist = this._levenshtein(a.toLowerCase(), b.toLowerCase());
            const maxLen = Math.max(a.length, b.length);
            return maxLen === 0 ? 1 : 1 - (dist / maxLen);
        },

        addProposedField() {
            if (this.proposedFields.length >= 14) return _toast('Max 14 fields.', 'warning');
            this.proposedFields.push({ name: 'new_field', type: 'string', nullable: true, regex: '', min: '', max: '', isPK: false, isPII: false, owner: '', notes: '' });
        },
        removeProposedField(i) {
            if (this.proposedFields.length <= 1) return;
            this.proposedFields.splice(i, 1);
        },
        // Sync proposed = current (start from clean slate)
        seedProposalFromCurrent() {
            this.proposedFields = JSON.parse(JSON.stringify(this.fields));
            _toast('Proposal seeded from current. Edit to evolve.', 'success');
        },

        runDiff() {
            const cur = this.fields;
            const prop = this.proposedFields;

            // Match each field — first by exact name, then by Levenshtein similarity
            const SIMILARITY_THRESHOLD = 0.6; // 60% similar → likely rename
            const matched = []; // pairs of (current, proposed)
            const remainingCurrent = [...cur];
            const remainingProposed = [...prop];

            // Pass 1: exact name matches
            for (let i = remainingCurrent.length - 1; i >= 0; i--) {
                const c = remainingCurrent[i];
                const j = remainingProposed.findIndex(p => p.name === c.name);
                if (j !== -1) {
                    matched.push({ current: c, proposed: remainingProposed[j], type: 'EXACT_MATCH' });
                    remainingCurrent.splice(i, 1);
                    remainingProposed.splice(j, 1);
                }
            }

            // Pass 2: rename detection via Levenshtein
            for (let i = remainingCurrent.length - 1; i >= 0; i--) {
                const c = remainingCurrent[i];
                let bestJ = -1, bestSim = 0;
                for (let j = 0; j < remainingProposed.length; j++) {
                    const sim = this._stringSimilarity(c.name, remainingProposed[j].name);
                    if (sim > bestSim && sim >= SIMILARITY_THRESHOLD) {
                        bestSim = sim;
                        bestJ = j;
                    }
                }
                if (bestJ !== -1) {
                    matched.push({
                        current: c, proposed: remainingProposed[bestJ],
                        type: 'RENAMED', similarity: Math.round(bestSim * 100)
                    });
                    remainingCurrent.splice(i, 1);
                    remainingProposed.splice(bestJ, 1);
                }
            }

            // Build the change set
            const changes = [];
            // Match analysis
            matched.forEach(m => {
                const c = m.current, p = m.proposed;
                if (m.type === 'RENAMED') {
                    changes.push({ severity: 'breaking', kind: 'BREAKING_RENAME',
                        msg: `${c.name} → ${p.name} (${m.similarity}% similarity)`,
                        impact: 'Downstream consumers querying old name will fail.',
                        fix: 'Use a view/alias for transition period (3 sprints). Notify consumers via deprecation header.' });
                }
                if (c.type !== p.type) {
                    changes.push({ severity: 'breaking', kind: 'BREAKING_TYPE_CHANGE',
                        msg: `${p.name}: ${c.type} → ${p.type}`,
                        impact: 'Schema-strict consumers will reject data on first encounter.',
                        fix: 'Run shadow validation for 1 sprint. Bump major version.' });
                }
                if (!c.nullable && p.nullable) {
                    changes.push({ severity: 'breaking', kind: 'NULLABLE_FLIP',
                        msg: `${p.name}: NOT NULL → NULL allowed`,
                        impact: 'Downstream code assuming non-null may NPE.',
                        fix: 'Provide default value or backfill NULL → sentinel.' });
                } else if (c.nullable && !p.nullable) {
                    changes.push({ severity: 'breaking', kind: 'NOT_NULL_TIGHTENED',
                        msg: `${p.name}: NULL allowed → NOT NULL`,
                        impact: 'Existing NULL records become invalid.',
                        fix: 'Backfill historical NULLs before deploying.' });
                }
                if (c.regex !== p.regex && p.regex !== '') {
                    changes.push({ severity: 'medium', kind: 'CONSTRAINT_TIGHTENED',
                        msg: `${p.name}: regex changed`,
                        impact: 'Records matching old pattern but not new will fail validation.',
                        fix: 'Audit existing data against new pattern before deploy.' });
                }
                if (!c.isPII && p.isPII) {
                    changes.push({ severity: 'medium', kind: 'PII_CLASSIFICATION',
                        msg: `${p.name}: now classified PII`,
                        impact: 'GDPR/DLP rules now apply. Encrypt at rest, mask in logs.',
                        fix: 'Notify compliance, update DPIA, rotate access logs.' });
                }
            });

            // Removed fields (still in current but not matched)
            remainingCurrent.forEach(c => {
                changes.push({ severity: 'breaking', kind: 'BREAKING_REMOVE',
                    msg: `Removed: ${c.name}`,
                    impact: c.isPK ? 'PRIMARY KEY removal — entire contract void.' : 'Consumers querying this column will fail.',
                    fix: 'Deprecation period of 2 sprints minimum. Notify consumers in advance.' });
            });

            // Added fields (in proposed but not matched)
            remainingProposed.forEach(p => {
                changes.push({ severity: p.nullable ? 'additive' : 'medium', kind: 'ADDITIVE',
                    msg: `Added: ${p.name} (${p.type}, ${p.nullable ? 'nullable' : 'NOT NULL'})`,
                    impact: p.nullable ? 'Backward compatible — consumers can ignore.' : 'NOT-NULL addition requires backfill of historical rows.',
                    fix: p.nullable ? 'Deploy freely; consumers opt-in to read.' : 'Backfill historical rows before enforcing NOT NULL.' });
            });

            // Schema Compatibility Index
            const breaking = changes.filter(c => c.severity === 'breaking').length;
            const medium = changes.filter(c => c.severity === 'medium').length;
            const additive = changes.filter(c => c.severity === 'additive').length;
            const totalFields = Math.max(cur.length, prop.length);
            const sci = Math.max(0, 100 - (breaking * 25) - (medium * 8) - (additive * 1));

            // Verdict
            let verdict, verdictColor, semverBump;
            if (breaking > 0) {
                verdict = `MAJOR VERSION BUMP REQUIRED — ${breaking} breaking change(s). Coordinate with all consumers.`;
                verdictColor = 'text-red-400';
                semverBump = 'MAJOR (e.g., 2.0.0)';
            } else if (medium > 0) {
                verdict = `MINOR BUMP — ${medium} change(s) need attention but don't break the contract.`;
                verdictColor = 'text-orange-400';
                semverBump = 'MINOR (e.g., 1.3.0)';
            } else if (additive > 0) {
                verdict = `PATCH — ${additive} additive change(s). Safe to deploy.`;
                verdictColor = 'text-green-400';
                semverBump = 'PATCH (e.g., 1.2.1)';
            } else {
                verdict = 'NO CHANGES — proposed contract identical to current.';
                verdictColor = 'text-slate-400';
                semverBump = 'NO BUMP';
            }

            this.diffResult = {
                changes, breaking, medium, additive, sci,
                verdict, verdictColor, semverBump,
                matchedCount: matched.length,
                renamedCount: matched.filter(m => m.type === 'RENAMED').length
            };
            _toast(`Schema diff: SCI ${sci}/100 · ${breaking} breaking, ${medium} medium, ${additive} additive.`,
                   breaking === 0 ? 'success' : 'warning');
        },

        copyDiff() {
            if (!this.diffResult) return;
            const r = this.diffResult;
            const lines = [];
            lines.push('# Data Contract Schema Diff Report');
            lines.push(`Verdict: ${r.verdict}`);
            lines.push(`Schema Compatibility Index (SCI): **${r.sci}/100** · SemVer bump: ${r.semverBump}`);
            lines.push('');
            lines.push(`Detected ${r.matchedCount} matched fields (${r.renamedCount} via Levenshtein rename heuristic).`);
            lines.push('');
            lines.push('## Change Set');
            lines.push('| # | Severity | Kind | Change |');
            lines.push('|---|---|---|---|');
            r.changes.forEach((c, i) => {
                const icon = c.severity === 'breaking' ? '🔴' : c.severity === 'medium' ? '🟡' : '🟢';
                lines.push(`| ${i+1} | ${icon} ${c.severity.toUpperCase()} | ${c.kind} | ${c.msg} |`);
            });
            lines.push('');
            lines.push('## Per-Change Detail');
            r.changes.forEach((c, i) => {
                lines.push(`### ${i+1}. [${c.kind}] ${c.msg}`);
                lines.push(`- Impact: ${c.impact}`);
                lines.push(`- Fix: ${c.fix}`);
                lines.push('');
            });
            lines.push('**Maya\'s rule (Ch.9):** the contract is the API. Changes get versioned, communicated, and shadow-validated. Breaking changes without a major bump = trust collapse.');
            const text = lines.join('\n');
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Schema diff copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
        }
    }));
});
