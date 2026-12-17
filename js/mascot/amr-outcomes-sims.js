/* Read only the structured outcomes already produced by the simulations and Academy.
   A move with trade-offs reports its measured effects, and only an ending gets a verdict. */
(() => {
    'use strict';
    const readers = window.AmrOutcomeReaders ||= {};
    const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
    const neutral = caption => ({ tone: 'neutral', caption });
    const receipt = (tone, caption) => caption ? { tone, caption } : null;
    const count = (n, noun) => Number.isInteger(n) && n >= 0 ? format.format(n) + ' ' + noun + (n === 1 ? '' : 's') : '';
    const model = panel => window.Alpine.$data(panel);
    function sourceNode(origin) {
        return origin?.source || origin?.target || origin;
    }
    function opened(origin, selector) {
        const details = sourceNode(origin)?.closest?.(selector);
        return details?.open ? details : null;
    }
    function entry(panel, origin) {
        const s = model(panel);
        if (s.translatorView === 'reporting') {
            const item = opened(origin, 'details.study-evidence');
            const hit = item && model(item).item;
            if (hit && s.filteredBoard.includes(hit)) return neutral(hit.tech + ' · ' + hit.metric);
            const n = s.filteredBoard?.length;
            if (n === 0 && s.filteredDictionary?.length) return neutral('No matching board pairings. I found ' + count(s.filteredDictionary.length, 'translation') + '.');
            return receipt('neutral', Number.isInteger(n) && (n ? count(n, 'board pairing') : 'No matching board pairings.'));
        }
        const n = s.filteredDictionary?.length;
        if (!Number.isInteger(n)) return null;
        if (n === 1) {
            const row = s.filteredDictionary[0];
            return neutral(row.banker + ' · ' + row.tech);
        }
        if (!n && s.filteredBoard?.length) return neutral('No matching translations. I found ' + count(s.filteredBoard.length, 'board example') + '.');
        return neutral(n ? count(n, 'matching translation') : 'No matching translations.');
    }
    Object.assign(readers, {
        translator: entry,
        glossary(panel, origin) {
            const s = model(panel), matches = s.filteredGlossary;
            if (!Array.isArray(matches)) return null;
            const item = opened(origin, 'details.study-entry');
            const term = item ? model(item).term : matches.length === 1 ? matches[0] : null;
            if (term && matches.includes(term)) return neutral([term.term, term.ref].filter(Boolean).join(' · '));
            return neutral(matches.length ? count(matches.length, 'matching term') : 'No matching terms.');
        },
        board(panel, origin) {
            const s = model(panel);
            const item = opened(origin, 'details.board-risk');
            const risk = item && model(item).risk;
            if (risk && s.boardRisks?.includes(risk)) return neutral(risk.title.replace(/^\d+\.\s*/, ''));
            return Array.isArray(s.agenda) ? neutral(count(s.agenda.length, 'question') + ' on your agenda.') : null;
        },
        feed(panel) {
            const s = model(panel);
            if (s.quizState !== 'correct' && s.quizState !== 'wrong') return null;
            const correct = s.quizState === 'correct';
            const change = Number.isFinite(s.scoreChange) ? ' · ' + (s.scoreChange > 0 ? '+' : '') + s.scoreChange + ' XP' : '';
            return receipt(correct ? 'positive' : 'caution', (correct ? 'Correct answer' : 'Try this question again') + change);
        },
        library(panel, origin) {
            const s = model(panel);
            if (sourceNode(origin)?.closest?.('.study-progress,.study-mark')) {
                return Number.isFinite(s.literacyScore) ? neutral('Your library progress is ' + s.literacyScore + '%.') : null;
            }
            if (!Number.isInteger(s.visibleCount)) return null;
            return neutral(count(s.visibleCount, s.view === 'books' ? 'book' : 'technology resource') + ' on this shelf.');
        }
    });

    // Use the tool's own win flag or verdict styling. Yellow and blue indicate
    // qualified or comparative outcomes in these simulations.
    function toneOf(o) {
        if (typeof o.won === 'boolean') return o.won ? 'positive' : 'caution';
        const color = o.color || o.verdictColor || o.archetypeColor || '';
        if (/(?:^|-)green(?:-|$)/.test(color)) return 'positive';
        if (/(?:^|-)(?:red|orange)(?:-|$)/.test(color)) return 'caution';
        return 'neutral';
    }
    function ending(o, key, value, unit) {
        if (!o || typeof o[key] !== 'string' || !o[key]) return null;
        const metric = Number.isFinite(value) ? ' · ' + format.format(value) + unit : '';
        return receipt(toneOf(o), o[key] + metric);
    }
    const finals = {
        omar2015: o => o && receipt(o.verdictKey === 'BEAT_THE_BANK' ? 'positive' : 'caution', o.verdictTitle),
        fintechattack: o => ending(o, 'archetype', o?.marketShare, '% share'),
        conway: () => null, // This sandbox has no ending. Only committed moves have receipts.
        escaperoom: o => o && ['FIRED','PROMOTED'].includes(o.status)
            ? receipt(o.status === 'PROMOTED' ? 'positive' : 'caution', o.status + ' · ' + format.format(o.finalScore) + ' points') : null,
        silobreaker: o => ending(o, 'archetype', o?.score, '% efficiency'),
        strangler: o => ending(o, 'archetype', o?.migratedCount, '/6 migrated'),
        swampescape: o => ending(o, 'ending'),
        'national-rails': o => {
            if (!o?.title) return null;
            const {customerAdoption,defaultChannelClaim}=o.state || {};
            const parts=[o.title.split(' — ')[0]];
            if (Number.isFinite(customerAdoption)) parts.push(customerAdoption+'% adoption');
            if (Number.isFinite(defaultChannelClaim)) parts.push('channel claim '+defaultChannelClaim+'/100');
            return receipt(toneOf(o),parts.join(' · '));
        },
        andoncord: o => ending(o, 'archetype'),
        workingsoftware: o => o?.title && Number.isFinite(o.demoCount)
            ? receipt(toneOf(o),o.title.split(' — ')[0]+' · '+o.demoCount+' demo'+(o.demoCount===1?'':'s')+' · '+o.truthGap+' pt gap')
            : ending(o, 'title', o?.truthGap, ' pt gap'),
        clapforred: o => ending(o, 'title'),
        redscreen: o => ending(o, 'archetype'),
        bingo: () => null,
        zombieroom: o => ending(o, 'archetype'),
        auditgame: o => ending(o, 'archetype'),
        regsim(_o, s) {
            const a = s.analysis;
            return a && Number.isFinite(a.cost) && Number.isFinite(a.timeline)
                ? neutral('$' + (a.cost / 1e6).toFixed(1) + 'M estimated cost · ' + count(a.timeline, 'month')) : null;
        },
        risksim: o => o?.status ? receipt(o.status === 'APPROVED' ? 'positive'
            : o.status === 'CONDITIONAL APPROVAL' ? 'neutral' : 'caution', o.status) : null,
        govtightrope: o => ending(o, 'archetype', o?.score, ' points'),
        hirefire: o => ending(o, 'verdict'),
        bubblesim: o => ending(o, 'archetype', o?.hp, '/100 pilot health'),
        lighthousescale: o => ending(o, 'archetype', o?.totalTeams, ' teams'),
        lighthouseconsole: o => ending(o, 'verdict', o?.finalScore, '/100'),
        gemba: o => ending(o, 'ending', o?.issuesFound, '/4 issues found'),
        hipposim: o => ending(o, 'archetype'),
        resistneg: o => ending(o, 'archetype', o?.roundsWon, '/3 rounds won'),
        bilingual90day: o => ending(o, 'verdict', o?.totalScore, '/100'),
        roleplay: (_o, s) => s.gameOver ? receipt(s.result === 'win' ? 'positive' : 'caution',
            s.result === 'win' ? 'Deal closed.' : 'Walked away.') : null,
        whatif: (_o, s) => s.gameOver && ['victory','bankruptcy','regulatory_shutdown','stagnation'].includes(s.result)
            ? receipt(s.result === 'victory' ? 'positive' : 'caution', s.result.replace('_', ' ')) : null,
        meridianday1: o => ending(o, 'ending', o?.score, ' points'),
        instantloanmvp: o => o?.ending?.label ? receipt(o.endingKey === 'tikkie' ? 'positive' : o.endingKey === 'mixed' ? 'neutral' : 'caution',
            o.ending.label + ' · ' + o.overall + '/100') : null,
        simulator: (_o, s) => s.gameOver && Number.isFinite(s.metrics?.politicalCapital)
            ? receipt(s.metrics.politicalCapital > 0 ? 'positive' : 'caution',
                (s.metrics.politicalCapital > 0 ? 'Mission complete' : 'Terminated') + ' · political capital ' + s.metrics.politicalCapital) : null,
        future: (_o, s) => s.year === 2030 && !s.isPlaying && Number.isFinite(s.metrics?.profit)
            ? neutral('2030 profit · $' + format.format(s.metrics.profit) + 'M') : null,
        aria: o => ending(o, 'verdict', o?.agencyScore, '/100 agency'),
        selfdrive: o => ending(o, 'archetype', o?.health, ' financial health'),
        bionicbank: o => ending(o, 'archetype', o?.bionicScore, '/100'),
        superbuilder: o => ending(o, 'archetype', o?.servicesCount, ' services')
    };
    for (const [id, final] of Object.entries(finals)) {
        readers[id] = panel => {
            const finalShowing = [...panel.querySelectorAll('.sim-outcome,.omar-benchmark')].some(el => el.getClientRects().length);
            if (finalShowing) {
                const state = model(panel);
                return final(state.outcome, state);
            }
            const change = window.BookSimDecision?.latestFor(panel);
            return change ? neutral(change) : null;
        };
    }
})();
