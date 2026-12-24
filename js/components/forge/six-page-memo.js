document.addEventListener('alpine:init', () => {
    Alpine.data('sixPageMemoComponent', () => ({
        // Six-Page Memo Enforcer (book lines 5176-5200, Ch.8 — Amazon's "Six-Page Memo" rule)
        // Adopted by JPMC and Capital One. The rule: no PowerPoint. 6-page narrative memo required for decisions.
        // Effect: cannot hide behind acronyms in full sentences; exposes "Black Box" thinking.
        //
        // This tool grades a memo on:
        //   1. Bullet density        — too many bullets = PowerPoint smuggled in
        //   2. Narrative paragraphs  — minimum 8 full paragraphs across the memo
        //   3. Sentence completeness — bullets without verbs hide thinking
        //   4. Acronym density       — > 1 unexpanded acronym per 100 words = jargon
        //   5. Length                — must fit in ~6 pages (≈ 1800-2700 words)
        //   6. Decision clarity      — must contain at least one "I recommend", "We should", "Decision:" anchor

        memoText: '',
        loading: false,
        calculationTimer: null,
        result: null,

        // Common known acronyms that ARE allowed without expansion (industry baseline)
        knownAcronyms: ['CEO', 'CFO', 'CIO', 'CRO', 'CTO', 'CDO', 'KPI', 'NPS', 'API', 'AI', 'ML', 'PII', 'ROI', 'OKR', 'EBITDA', 'P&L', 'B2B', 'B2C', 'EU', 'US', 'UK', 'Q1', 'Q2', 'Q3', 'Q4', 'YoY', 'MoM', 'GDP', 'GDPR', 'SLA', 'SLO', 'SLI', 'IT', 'HR', 'OT', 'OS', 'PR', 'FAQ', 'TBD', 'TLDR', 'FYI', 'A/B', 'POC', 'MVP'],

        sampleMemo: `# Q1 Decision Memo: Sunset of the Excel-based Liquidity Reporting Process

## Background

For the last seven years, the bank's daily liquidity exposure report has been produced by a team of twelve analysts in Treasury Operations. The process begins at 6:00 AM each morning when the analysts pull a CSV extract from the Core Banking System. They then spend the next four to six hours stitching that extract together with feeds from the Treasury Management System and the CRM, using a workbook that originally was built in 2017 by an analyst who has since left the bank.

The output of this process is the report we present to the Asset and Liability Committee at 2:00 PM. That report drives roughly $2 billion of daily funding decisions. The process has worked, but it has worked in spite of itself. Last quarter we had two near-miss errors where a single cell paste would have changed the funding number by more than 8%.

## The Recommendation

I recommend we sunset the Excel-based process by end of Q3 and migrate the calculation onto the cloud data platform that the Data Office stood up last year. The total estimated cost is $1.4M across vendor licensing, three FTE for two quarters, and a parallel-run period that continues to publish the Excel report alongside the new platform until ALCO is comfortable with the migration.

## What This Costs Us If We Do Not Act

If we do not act, the most likely failure mode is not a sudden catastrophic outage. It is a slow erosion: more analysts leave, the workbook becomes harder to support, and we eventually face a single-day reporting failure that triggers a regulator inquiry. The JP Morgan London Whale precedent (a single-cell error that masked a $6 billion loss) is the historical analogue.

## What We Gain

Three things. First, we cut the analyst headcount required for this report from twelve to four — and the four who remain do analysis, not data assembly. Second, we shrink the report cycle from six hours to forty minutes, freeing ALCO to make funding decisions earlier in the trading day. Third, we eliminate a class of operational risk that has been increasing each year as the workbook ages.

## What Could Go Wrong

The largest risk is migration risk. We have to run the Excel process and the new platform in parallel for at least one quarter. If we do not, we will discover edge cases in production where ALCO disagrees with the new number and we have no fallback. The mitigation is the parallel-run period plus a named accountable executive — I propose the Head of Treasury Operations — who has authority to halt the migration if discrepancies exceed a threshold we agree in advance.

## The Decision Required Today

I am asking the committee to approve the $1.4M budget, name the accountable executive, and set the migration freeze date. I am not asking the committee to design the technical solution — that is the Data Office's job under the existing data product canvas. I am asking for the executive sponsorship and the parallel-run governance.`,

        init() { },

        loadSample() {
            window.ForgeRuns?.cancel(this);
            this.memoText = this.sampleMemo;
            this.result = null;
        },

        clear() {
            window.ForgeRuns?.cancel(this);
            this.memoText = '';
            this.result = null;
        },

        calculate() {
            try {
                Alpine.store('gamification')?.trackToolUse('memo', 'forge');
                Alpine.store('gamification')?.trackCalculation('Six-Page Memo Enforcer');
            } catch (_) {}

            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runAnalysis(), 400);
        },

        runAnalysis() {
            const text = (this.memoText || '').trim();
            if (text.length < 100) {
                this.result = { error: 'Paste a memo of at least a few paragraphs to analyse.' };
                this.loading = false;
                return;
            }

            // Word count
            const words = text.split(/\s+/).filter(w => w.length > 0);
            const wordCount = words.length;

            // Page estimate (250 words/page average for a banking memo)
            const pageEstimate = Math.round((wordCount / 250) * 10) / 10;

            // Bullet count: lines starting with -, *, •, or digit. + period
            const lines = text.split(/\r?\n/);
            const bullets = lines.filter(l => /^\s*([\-\*\•]|\d+\.|·)\s/.test(l)).length;

            // Narrative paragraph count: blocks of text with at least one full sentence.
            // Word and Google Docs paste one line per paragraph; other text has blank lines between them.
            const onePerLine = !/\n\s*\n/.test(text) || lines.some(l => l.length > 200);
            const blocks = onePerLine ? lines : text.replace(/^(#+\s.*)$/gm, '$1\n').split(/\n\s*\n/);
            const paragraphs = blocks.map(p => p.trim()).filter(p => p.length > 0);
            const narrativeParagraphs = paragraphs.filter(p => {
                // Not just a header, not just a list
                if (/^#+\s/.test(p)) return false;
                if (/^\s*([\-\*\•]|\d+\.|·)\s/.test(p)) return false;
                // Must have at least one period (full sentence)
                return /[.!?]/.test(p) && p.split(/[.!?]+\s/).filter(s => s.trim().length > 20).length >= 1;
            });

            // Acronym detection: 2-5 char all-caps tokens that aren't known, clock times (6:00 AM) or written out in the memo
            const acronymRegex = /\b[A-Z]{2,5}\b/g;
            const allAcronyms = (text.replace(/\d\s*[AP]M\b/g, '').match(acronymRegex) || []);
            const writtenOut = a => text.includes(`(${a})`) || text.includes(`${a} (${a[0]}`);
            const unknownAcronyms = [...new Set(allAcronyms.filter(a => !this.knownAcronyms.includes(a) && !this.knownAcronyms.includes(a.replace(/&/g, '')) && !writtenOut(a)))];
            const acronymDensity = wordCount > 0 ? (allAcronyms.length / wordCount * 100).toFixed(1) : 0;

            // Decision-anchor check
            const decisionAnchors = [
                /\b(I |we )?recommend\b/i,
                /\bwe should\b/i,
                /\bdecision required\b/i,
                /\bthe decision\b/i,
                /\bI propose\b/i,
                /\bI am asking\b/i
            ];
            const decisionAnchorsFound = decisionAnchors.filter(rx => rx.test(text)).length;

            // Score components (each 0-100)
            const lengthScore         = pageEstimate >= 4 && pageEstimate <= 7 ? 100 : (pageEstimate < 4 ? Math.max(0, pageEstimate * 25) : Math.max(0, 100 - (pageEstimate - 7) * 15));
            const narrativeScore      = Math.min(100, narrativeParagraphs.length * 12);
            const bulletPenalty       = Math.max(0, 100 - bullets * 8);
            const acronymPenalty      = Math.max(0, 100 - unknownAcronyms.length * 10);
            const decisionScore       = Math.min(100, decisionAnchorsFound * 35);

            // Final clarity grade
            const clarity = Math.round((lengthScore + narrativeScore + bulletPenalty + acronymPenalty + decisionScore) / 5);

            // What a memo with a high total can still get wrong: one part may have scored nothing
            const gaps = [
                lengthScore < 100 && `about ${pageEstimate} pages is ${pageEstimate < 4 ? 'shorter' : 'longer'} than the 6-page band`,
                narrativeScore < 50 && 'it has few full paragraphs',
                bullets > 5 && `it has ${bullets} bullets`,
                acronymPenalty < 50 && `${unknownAcronyms.length} acronyms are not written out`,
                decisionAnchorsFound === 0 && 'it does not clearly ask for a decision'
            ].filter(Boolean);

            // Verdict
            let verdict, verdictColor, verdictBg, verdictTitle, verdictDesc, action;
            if (clarity >= 80) {
                verdict = 'AMAZON-GRADE';
                verdictTitle = 'Amazon-Grade Memo — clear thinking on the page.';
                verdictDesc  = gaps.length ? `A strong memo, but ${gaps.join(' and ')}.`
                    : 'Length within the 6-page band, dense in narrative paragraphs, light on bullets, decision anchored. This would pass the JPMC / Capital One bar.';
                action       = (gaps.length ? 'Fix that first. Then read' : 'Read') + ' it aloud to a peer. If they can summarise the decision in one sentence after one read, ship it.';
                verdictColor = 'text-green-400';
                verdictBg    = 'bg-green-500/15 border-green-500/40';
            } else if (clarity >= 55) {
                verdict = 'NEEDS WORK';
                verdictTitle = 'Needs Work — partial narrative, partial deck-thinking.';
                verdictDesc  = 'You have some real prose but you are smuggling in bullets / unexpanded jargon / weak decision anchors.';
                action       = 'Rewrite the bullets as full sentences with verbs. Find the 3 most important paragraphs and make them stand alone.';
                verdictColor = 'text-amber-400';
                verdictBg    = 'bg-amber-500/15 border-amber-500/40';
            } else {
                verdict = 'POWERPOINT IN DISGUISE';
                verdictTitle = 'PowerPoint in Disguise — bullets and acronyms hiding the thinking.';
                verdictDesc  = 'The book is explicit: full sentences expose Black Box thinking. Your memo is failing that exposure test.';
                action       = 'Delete every bullet. Convert each one into a full sentence with a subject and a verb. Add a decision-anchor paragraph at the end.';
                verdictColor = 'text-red-400';
                verdictBg    = 'bg-red-500/15 border-red-500/40';
            }

            this.result = {
                wordCount, pageEstimate,
                bullets, narrativeParagraphs: narrativeParagraphs.length, paragraphTotal: paragraphs.length,
                acronymDensity, unknownAcronyms,
                decisionAnchorsFound,
                lengthScore: Math.round(lengthScore), narrativeScore, bulletPenalty, acronymPenalty, decisionScore,
                clarity,
                verdict, verdictTitle, verdictDesc, action, verdictColor, verdictBg
            };

            try {
                window.StorageHelpers?.save('memo', {
                    wordCount, pageEstimate, clarity, verdict,
                    timestamp: Date.now()
                }, 5);
            } catch (_) {}
        },

        generatePrompt() {
            if (!this.result || this.result.error) return '';
            const r = this.result;
            const acronyms = r.unknownAcronyms.length ? r.unknownAcronyms.slice(0, 8).join(', ') : '(none)';

            return `ACT AS: A senior editor at Amazon's S-Team review process applying the Six-Page Memo standard (book Ch.8) to a banking decision memo.

## DATA (SIX-PAGE MEMO ANALYSIS)
- **Length**: ${r.wordCount} words (~${r.pageEstimate} pages)
- **Bullet count**: ${r.bullets} (high bullets = PowerPoint smuggled in)
- **Narrative paragraphs**: ${r.narrativeParagraphs} of ${r.paragraphTotal} blocks
- **Unknown / unexpanded acronyms**: ${acronyms}
- **Decision-anchor phrases found**: ${r.decisionAnchorsFound}
- **Clarity grade**: ${r.clarity}/100 — ${r.verdict}

## YOUR MISSION
1. **Honest verdict** (2 sentences): Would you let this memo go to the S-Team? Yes or no, and why.
2. **The 3 strongest paragraphs**: Identify the 3 most load-bearing paragraphs in the memo and explain what makes them work.
3. **The 3 worst sentences**: Identify the 3 sentences that should be deleted or rewritten — with the rewrite.
4. **The decision anchor**: Is the decision being asked for unambiguous? If not, write the missing decision-anchor paragraph.
5. **The PowerPoint test**: ${r.bullets > 5 ? 'There are ' + r.bullets + ' bullets. Convert the top 3 into full sentences with subject + verb.' : 'Bullet density is acceptable.'}
6. **Anti-pattern watch**: Name the failure mode where a memo passes this analyser but still fails the meeting (e.g. it reads well but never names the accountable executive).

TONE: Editorial, ruthless about clarity, honest about strengths. End with: "Here is the one paragraph that, if you removed it, would not be missed."`;
        },

        copyPrompt() {
            navigator.clipboard.writeText(this.generatePrompt()).then(() => {
                try { Alpine.store('gamification')?.trackPromptGenerated('forge'); } catch (_) {}
                if (typeof _toast === 'function') _toast('Memo prompt copied.', 'success');
            });
        }
    }));
});
