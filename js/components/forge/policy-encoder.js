document.addEventListener('alpine:init', () => {
    Alpine.data('policyEncoderComponent', () => ({
        // Phase 1.5 — Policy-as-Code Encoder (Ch.9 Meridian case study)
        // Translates plain-English risk policy into structured JSON-DMN rules
        // with auto-generated test cases (passing + edge + failing).
        loading: false,
        calculationTimer: null,
        result: null,

        input: {
            policyName: 'SME Instant Loan',
            policyClass: 'credit',
            text: `Approve the loan if ALL of the following are true:
- Debt-to-income ratio is below 40%.
- Borrower has been employed at the current employer for at least 6 months.
- Credit score is at least 650.
- Loan amount is between $1,000 and $50,000.
- The applicant is at least 18 years old.

Reject the loan if any of the following:
- Bankruptcy filed in the last 5 years.
- More than 3 active loan applications.

Manual review required if:
- Loan amount exceeds $25,000.
- Self-employed less than 2 years.`,
            precision: 'strict',
            testCount: 10
        },

        policyClassOpts: [
            { id: 'credit',  label: 'Credit / Lending'  },
            { id: 'kyc',     label: 'KYC / Identity'    },
            { id: 'aml',     label: 'AML / Sanctions'   },
            { id: 'pricing', label: 'Pricing / Fee'     },
            { id: 'eligibility', label: 'Eligibility / Onboarding' }
        ],

        precisionOpts: [
            { id: 'strict',   label: 'Strict (no fuzzy match)' },
            { id: 'moderate', label: 'Moderate (allow ranges)' },
            { id: 'lenient',  label: 'Lenient (best-effort)'   }
        ],

        // ===== Compiler =====
        // Heuristic parser: extracts comparison clauses from natural-language policy.
        _parseClauses(text) {
            const clauses = [];
            const lines = text.split(/\n/).map(l => l.trim()).filter(Boolean);
            // Detect section headers: "approve if", "reject if", "manual review", "decline"
            let currentSection = 'approve';
            const sectionRegex = /^(approve|reject|decline|deny|refer|manual)\b/i;

            for (const raw of lines) {
                const sec = sectionRegex.exec(raw);
                if (sec) {
                    const w = sec[1].toLowerCase();
                    if (w === 'reject' || w === 'decline' || w === 'deny') currentSection = 'reject';
                    else if (w === 'refer' || w === 'manual') currentSection = 'review';
                    else currentSection = 'approve';
                    // Continue to also try to parse this same line if it contains a clause
                }

                // Strip leading bullets / numbering
                const line = raw.replace(/^[-*•·]\s*/, '').replace(/^\d+[.)]\s*/, '').trim();
                if (!line) continue;

                const parsed = this._parseSingleClause(line);
                if (parsed) clauses.push({ section: currentSection, ...parsed, raw: line });
            }
            return clauses;
        },

        _parseSingleClause(s) {
            const text = s.toLowerCase();

            // Range: "between X and Y" — units optional
            const range = /(?:^|\s)(?:is\s+)?between\s+([\$\d,.]+%?)\s+and\s+([\$\d,.]+%?)(?:\s+(year))?/.exec(text);
            if (range) {
                const field = this._guessField(text);
                return { op: 'between', field, lo: this._amount(field, range[1], range[3]), hi: this._amount(field, range[2], range[3]), ...(range[2].includes('%') ? { unit: '%' } : {}) };
            }

            // Less than / below / under / at most. "Not less than" is the opposite: at least.
            const lt = /(?:^|\s)((?:no|not|never|cannot)\s+(?:(?:be|have|to)\s+)?)?(less\s+than|fewer\s+than|below|under|at\s+most|up\s+to|maximum\s+of|<\s*=?\s*|smaller\s+than|lower\s+than)\s+([\$\d,.]+%?)(?:\s+(year))?/.exec(text);
            if (lt) {
                const op = /most|up|maximum|=/.test(lt[2]) ? '<=' : '<';
                return this._comparison(text, lt[1] ? { '<': '>=', '<=': '>' }[op] : op, lt[3], lt[4]);
            }

            // Greater than / above / at least / minimum. "No more than" is the opposite: at most.
            const gt = /(?:^|\s)((?:no|not|never|cannot)\s+(?:(?:be|have|to)\s+)?)?(greater\s+than|above|over|at\s+least|minimum\s+of|>\s*=?\s*|exceeds?|larger\s+than|higher\s+than|more\s+than)\s+([\$\d,.]+%?)(?:\s+(year))?/.exec(text);
            if (gt) {
                const op = /least|minimum|=/.test(gt[2]) ? '>=' : '>';
                return this._comparison(text, gt[1] ? { '>': '<=', '>=': '<' }[op] : op, gt[3], gt[4]);
            }

            // The limit comes first: "650 or higher", "40% or less"
            const orMore = /((?:not|never|cannot)\s+(?:(?:be|have)\s+)?)?([\$\d,.]+%?)\s+(?:(year)s?\s+|months?\s+)?or\s+(?:(more|higher|above|over|older|greater)|less|fewer|lower|below|under)\b/.exec(text);
            if (orMore) {
                // "Not 40% or higher" is the opposite: below 40%.
                const op = orMore[4] ? '>=' : '<=';
                return this._comparison(text, orMore[1] ? { '>=': '<', '<=': '>' }[op] : op, orMore[2], orMore[3]);
            }

            // Time window: "in the last X years/months"
            const window = /\b(?:with)?in\s+the\s+last\s+(\d+)\s+(year|month|day)s?/.exec(text);
            if (window) {
                const op = /\b(?:no|not|never|without)\b/.test(text) ? 'not within' : 'within';
                // An event keeps its own name: "no missed payments" is missed_payments. Bankruptcy is
                // the only known field that is an event. "Customer missed a payment" is not about identity.
                const known = this._guessField(text);
                const event = known !== 'bankruptcyHistory' && (/\b(?:no|not|never|without)\s+([\w\s-]+?)\s+(?:with)?in\s+the\s+last/.exec(text)
                    || /^(.+?)\s+(?:with)?in\s+the\s+last/.exec(text));
                return { op, field: event ? this._normaliseField(event[1].trim()) : known, window: { value: parseInt(window[1]), unit: window[2] } };
            }

            // Boolean negative: "not employed", "no bankruptcy", "without"
            const negBool = /(?:^|\s)(?:no|not|without|never|none)\s+([\w\s-]+?)(?:\s+in|\s+for|\s+within|\.|$)/.exec(text);
            if (negBool) {
                return { op: 'not', field: this._normaliseField(negBool[1].trim()), value: true };
            }

            // Equality: "is X" or "equals X"
            const eq = /(?:^|\s)(?:is|equals?)\s+([\w-]+)\b/.exec(text);
            if (eq && !text.includes('between')) {
                return { op: '==', field: this._guessField(text), value: eq[1] };
            }

            return null;
        },

        _comparison(text, op, raw, inYears) {
            const field = this._guessField(text);
            return { op, field, value: this._amount(field, raw, inYears), unit: raw.includes('%') ? '%' : '' };
        },

        // Fields counted in months take a policy written in years times 12.
        _amount(field, raw, inYears) {
            return this._num(raw) * (inYears && field.endsWith('Months') ? 12 : 1);
        },

        _guessField(t) {
            const low = t.toLowerCase();
            if (/dti|debt[\-\s]?to[\-\s]?income/i.test(low)) return 'dti';
            if (/credit\s+score|fico/i.test(low)) return 'creditScore';
            if (/self[\s-]?employ/i.test(low)) return 'selfEmployedMonths';
            if (/employ(?:ed|ment)/i.test(low)) return 'employmentMonths';
            if (/\bage[ds]?\b|years?\s+old|18\+/i.test(low)) return 'age';
            if (/loan\s+amount|amount/i.test(low)) return 'loanAmount';
            if (/bankrupt(?:cy)?/i.test(low)) return 'bankruptcyHistory';
            if (/active\s+loan|application/i.test(low)) return 'activeApplications';
            if (/income|salary|earnings/i.test(low)) return 'income';
            if (/customer|kyc|identity/i.test(low)) return 'kycVerified';
            return 'condition';
        },

        _normaliseField(s) {
            return s.replace(/\s+/g, '_').toLowerCase().replace(/[^a-z0-9_]/g, '');
        },

        _num(s) {
            return parseFloat(String(s).replace(/[\$,%\s]/g, '')) || 0;
        },

        // ===== Test case generator =====
        // The value that just meets a rule, for example one more than "more than 3".
        _meets(r) {
            if (r.op === '<') return r.value - (r.unit === '%' ? 0.5 : 1);
            if (r.op === '>') return r.value + 1;
            if (r.op === 'between') return r.lo;
            if (r.op === 'within') return true;
            if (r.op === 'not within') return false;
            return r.value;
        },

        // What the compiled rules decide for one applicant.
        _decide(rules, input) {
            const met = r => {
                const v = input[r.field];
                if (v === undefined) return null; // Not something these test applicants describe
                if (r.op === 'within') return v === true;
                if (r.op === 'not within') return v === false;
                if (typeof v !== 'number') return null;
                if (r.op === '<') return v < r.value;
                if (r.op === '<=') return v <= r.value;
                if (r.op === '>') return v > r.value;
                if (r.op === '>=') return v >= r.value;
                if (r.op === 'between') return v >= r.lo && v <= r.hi;
                return null;
            };
            if (rules.some(r => (r.section === 'reject' && met(r)) || (r.section === 'approve' && met(r) === false))) return 'REJECT';
            return rules.some(r => r.section === 'review' && met(r)) ? 'REVIEW' : 'APPROVE';
        },

        _generateTestCases(rules, count) {
            const cases = [];
            const baselinePass = { dti: 30, creditScore: 720, employmentMonths: 12, age: 28, loanAmount: 10000, bankruptcyHistory: false, activeApplications: 1, selfEmployedMonths: 36, income: 60000, kycVerified: true };
            // Move the baseline applicant inside any approval rule it would miss.
            for (const r of rules) {
                if (r.section === 'approve' && r.field in baselinePass && this._decide([r], baselinePass) === 'REJECT') baselinePass[r.field] = this._meets(r);
            }
            const add = (kind, label, change = {}) => {
                const input = { ...baselinePass, ...change };
                cases.push({ kind, label, expected: this._decide(rules, input), input });
            };
            // The first rule in a section that decides the case on its own.
            const trigger = (section, decision) => rules
                .filter(r => r.section === section && r.field in baselinePass)
                .map(r => ({ [r.field]: this._meets(r) }))
                .find(change => this._decide(rules, { ...baselinePass, ...change }) === decision);

            add('pass', `Baseline ${this._decide(rules, baselinePass).toLowerCase()}`);

            // Reject and manual-review branches come first, so a short list still covers them
            const reject = trigger('reject', 'REJECT');
            if (reject) add('fail', 'Reject branch active', reject);
            const review = trigger('review', 'REVIEW');
            if (review) add('edge', 'Manual review required', review);

            // Edge cases (just on the boundary)
            for (const r of rules) {
                if (r.section !== 'approve') continue;
                if (['<', '<='].includes(r.op) && r.field === 'dti') {
                    add('edge', 'DTI just under cap', { dti: r.value - 0.5 });
                    add('edge', 'DTI exactly at cap', { dti: r.value });
                    add('fail', 'DTI 5% over cap', { dti: r.value + 5 });
                }
                if (['>', '>='].includes(r.op) && r.field === 'creditScore') {
                    add('edge', 'Credit score at floor', { creditScore: r.value });
                    add('edge', 'Credit score 1 below', { creditScore: r.value - 1 });
                    add('fail', 'Credit score 100 below', { creditScore: r.value - 100 });
                }
                if (['>', '>='].includes(r.op) && r.field === 'employmentMonths') {
                    add('edge', 'Employment exactly at floor', { employmentMonths: r.value });
                    add('fail', 'Employment 1 month under', { employmentMonths: r.value - 1 });
                }
                if (r.op === 'between' && r.field === 'loanAmount') {
                    add('edge', 'Loan at minimum', { loanAmount: r.lo });
                    add('edge', 'Loan at maximum', { loanAmount: r.hi });
                    add('fail', 'Loan over maximum', { loanAmount: r.hi + 1 });
                }
            }

            // Trim to requested count
            return cases.slice(0, count);
        },

        // ===== DMN-style structured output =====
        _toDmnRules(parsed) {
            // Group by section
            const byClass = { approve: [], reject: [], review: [] };
            for (const r of parsed) {
                if (byClass[r.section]) byClass[r.section].push(r);
            }
            return {
                rules: parsed.map((r, i) => ({
                    id: `R${(i + 1).toString().padStart(3, '0')}`,
                    section: r.section.toUpperCase(),
                    field: r.field,
                    op: r.op,
                    value: r.op === 'between' ? `[${r.lo}${r.unit || ''}, ${r.hi}${r.unit || ''}]` : r.window ? `${r.window.value} ${r.window.unit}${r.window.value === 1 ? '' : 's'}` : (r.value !== undefined ? r.value : ''),
                    raw: r.raw
                })),
                meta: {
                    sections: { approve: byClass.approve.length, reject: byClass.reject.length, review: byClass.review.length },
                    fieldsReferenced: [...new Set(parsed.map(r => r.field))],
                    totalRules: parsed.length
                }
            };
        },

        // ===== Drift-detection clause =====
        _driftClause(name) {
            return `// DRIFT MONITORING CLAUSE for ${name}
// Recompute monthly: portfolio approval-rate, default-rate-by-cohort, FPR, fairness delta.
// Auto-flag if any metric moves > 2σ from 90-day baseline.
// Auto-suspend if approval-rate or default-rate moves > 3σ — convene Model Risk Committee within 24h.`;
        },

        // ===== Regulator-friendly natural language =====
        _naturalGloss(parsed, name) {
            const grouped = { approve: [], reject: [], review: [] };
            for (const r of parsed) (grouped[r.section] || []).push(r);
            const fmt = r => {
                const f = r.field;
                if (r.op === 'between') return `${f} in [${r.lo}${r.unit || ''}, ${r.hi}${r.unit || ''}]`;
                if (r.op === 'within') return `${f} occurred within last ${r.window.value} ${r.window.unit}(s)`;
                if (r.op === 'not within') return `no ${f} within last ${r.window.value} ${r.window.unit}(s)`;
                if (r.op === 'not') return `no ${f}`;
                return `${f} ${r.op} ${r.value}${r.unit || ''}`;
            };
            const sections = [];
            sections.push(`# ${name} — Natural-language summary (auditor-friendly)`);
            sections.push('');
            sections.push('## Approval requires ALL:');
            grouped.approve.forEach(r => sections.push('  • ' + fmt(r)));
            if (grouped.reject.length) {
                sections.push('');
                sections.push('## Reject if ANY:');
                grouped.reject.forEach(r => sections.push('  • ' + fmt(r)));
            }
            if (grouped.review.length) {
                sections.push('');
                sections.push('## Manual review if ANY:');
                grouped.review.forEach(r => sections.push('  • ' + fmt(r)));
            }
            return sections.join('\n');
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('policyencoder', 'forge');
                Alpine.store('gamification')?.trackCalculation('Policy Encoder');
            } catch (_) {}
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runCompile(), 600);
        },

        runCompile() {
            const inp = this.input;
            const parsed = this._parseClauses(inp.text);
            const dmn = this._toDmnRules(parsed);
            const tests = this._generateTestCases(parsed, parseInt(inp.testCount) || 10);
            const drift = this._driftClause(inp.policyName);
            const gloss = this._naturalGloss(parsed, inp.policyName);

            // JSON spec for code-generation
            const jsonSpec = {
                name: inp.policyName,
                class: inp.policyClass,
                precision: inp.precision,
                version: '1.0.0',
                rules: dmn.rules
            };

            this.result = {
                parsedCount: parsed.length,
                dmn, tests, drift, gloss, jsonSpec,
                coverage: {
                    parsedFields: dmn.meta.fieldsReferenced,
                    sections: dmn.meta.sections,
                    testCount: tests.length
                }
            };

            try {
                window.StorageHelpers?.save('policyencoder', {
                    policyName: inp.policyName,
                    parsedCount: parsed.length,
                    timestamp: Date.now()
                }, 10);
            } catch (_) {}
        },

        copyJson() {
            if (!this.result) return;
            navigator.clipboard.writeText(JSON.stringify(this.result.jsonSpec, null, 2)).then(() => {
                if (typeof _toast === 'function') _toast('JSON spec copied.', 'success');
            });
        },

        copyTests() {
            if (!this.result) return;
            const text = this.result.tests.map(t =>
                `[${t.kind.toUpperCase()}] ${t.label}\n  Input: ${JSON.stringify(t.input)}\n  Expected: ${t.expected}`
            ).join('\n\n');
            navigator.clipboard.writeText(text).then(() => {
                if (typeof _toast === 'function') _toast('Test cases copied.', 'success');
            });
        },

        copyGloss() {
            if (!this.result) return;
            navigator.clipboard.writeText(this.result.gloss + '\n\n' + this.result.drift).then(() => {
                if (typeof _toast === 'function') _toast('Auditor gloss copied.', 'success');
            });
        },

        generatePrompt() {
            if (!this.result) return '';
            const r = this.result;
            return `ACT AS: A Bank Counsel reviewing a policy-as-code translation before regulator submission.

## DATA (POLICY-AS-CODE COMPILER)
Policy: ${this.input.policyName} (${this.input.policyClass})
Rules parsed: ${r.parsedCount}
Sections: approve=${r.dmn.meta.sections.approve}, reject=${r.dmn.meta.sections.reject}, review=${r.dmn.meta.sections.review}
Fields referenced: ${r.dmn.meta.fieldsReferenced.join(', ')}

### Original Policy (English)
${this.input.text}

### Compiled Rules (JSON-DMN)
\`\`\`json
${JSON.stringify(r.jsonSpec, null, 2)}
\`\`\`

### Auditor Natural-Language Gloss
${r.gloss}

## YOUR MISSION
1. **Faithfulness Check.** For each compiled rule, verify it preserves the INTENT of the original English clause. Flag any silently-narrowed or silently-broadened conditions.
2. **Missing Rules.** What ambiguities or scenarios in the English text are NOT captured by the compiler? (e.g., "Loan to existing customers" — is "existing" defined?)
3. **Discriminatory Risk.** Are any field combinations a proxy for protected attributes (e.g. employment + ZIP)? Recommend mitigations.
4. **Test Coverage Gaps.** Suggest 5 additional adversarial test cases the compiler did not generate (e.g. age=17, recently-discharged-bankruptcy, cross-border applicant).
5. **Regulator Sign-Off.** Draft a 1-paragraph cover letter to the supervisor declaring this is the deployed policy with provenance and version.
6. **Drift Window.** Is the proposed monitoring window (90-day baseline, 2σ alert) tight enough for ${this.input.policyClass} decisions?

TONE: Senior in-house counsel reviewing an outside vendor's work product. Specific. End with "What I will not sign off on as-is."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Counsel prompt copied.', 'success');
            });
        }
    }));
});
