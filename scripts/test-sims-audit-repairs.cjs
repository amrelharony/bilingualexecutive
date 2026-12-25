const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const checkpoints = require('../js/mascot/amr-sim-checkpoints.js');

// Loads one simulation. `random` replaces Math.random, `games` records what the
// profile is told about each finished game, `tick` runs the last interval once.
function load(file, extra = {}) {
    let create, tick;
    const games = [];
    const saved = new Map();
    const gamification = {
        trackToolUse() {}, trackCalculation() {}, trackEscapeScore() {}, recordSimulation() {},
        trackGameComplete(won) { games.push(won); }
    };
    const Alpine = {
        data(_name, factory) { create = factory; },
        store: name => name === 'gamification' ? gamification : extra.stores?.[name]
    };
    const chance = { value: .5 };
    vm.runInNewContext(fs.readFileSync(require.resolve('../js/components/sims/' + file + '.js'), 'utf8'), {
        window: {}, Alpine, _toast() {}, console,
        document: { addEventListener(name, run) { if (name === 'alpine:init') run(); } },
        localStorage: { getItem: k => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: k => saved.delete(k) },
        Math: Object.assign(Object.create(Math), { random: () => chance.value }),
        setTimeout(run) { run(); }, clearTimeout() {},
        setInterval(run) { tick = run; return 1; }, clearInterval() {}
    });
    const make = () => Object.assign(create(), { $nextTick() {} });
    return { game: make(), make, games, chance, saved, tick: () => tick() };
}

test('Instant Loan: a balanced plan always wins, one-sided plans never do, and all five endings exist', () => {
    const { game, games } = load('instant-loan-mvp');
    const play = (plan, luck) => {
        game.start();
        // Each of the five random events is switched on or off by one bit of luck.
        game.randomEvents = game.randomEvents.map((e, i) => ({ ...e, test: () => Boolean(luck >> i & 1) }));
        for (let i = 0; i < plan.length && !game.gameOver; i++) game.chooseAction(plan[i]);
        return game.outcome.endingKey;
    };
    const plan = 'sme ship tighten ship ship ship uat ship ship ship ship tighten'.split(' ');
    const all = id => Array(12).fill(id);
    for (let luck = 0; luck < 32; luck++) {
        assert.equal(play(plan, luck), 'tikkie');
        assert.equal(games.at(-1), true);
        assert.equal(play(all('ship'), luck), 'mixed');
        assert.equal(play(all('loosen'), luck), 'halted');
        assert.equal(play(all('uat'), luck), 'stalled');
        assert.equal(play([...Array(8).fill('ship'), ...Array(4).fill('loosen')], luck), 'bankruptcy');
        assert.equal(games.at(-1), false);
    }
});

test('Instant Loan: careless play does not win', () => {
    const { game, chance } = load('instant-loan-mvp');
    let seed = 7, wins = 0;
    const next = () => (seed = seed * 48271 % 2147483647) / 2147483647;
    for (let n = 0; n < 5000; n++) {
        game.start();
        while (!game.gameOver) {
            chance.value = next();
            game.chooseAction(game.actions[Math.floor(next() * 6)].id);
        }
        if (game.outcome.endingKey === 'tikkie') wins++;
    }
    assert.ok(wins <= 5, wins + ' of 5000 random plays won');
});

test('Future Bank: automation lowers the cost ratio, the fortress raises it, and ABORT stops the run', () => {
    const { game, tick } = load('future-bank');
    const run = id => {
        game.selectScenario(id);
        while (game.isPlaying) {
            if (game.activeEvent) game.resolveEvent(game.activeEvent.choices.at(-1).effect === 'efficiency'
                ? game.activeEvent.choices[2] : game.activeEvent.choices[0]);
            else tick();
        }
        return Math.round(game.metrics.efficiency);
    };
    assert.equal(run('ai_first'), 40);
    assert.equal(run('partnership'), 52);
    assert.equal(run('fortress'), 64);

    game.selectScenario('ai_first');
    game.abort();
    assert.equal(game.activeScenario, null);
    assert.equal(game.isPlaying, false);
    game.selectScenario('ai_first');
    while (!game.activeEvent) tick();
    game.abort();
    assert.equal(game.activeEvent, null);
    assert.equal(game.isPlaying, false);
    game.selectScenario('fortress');
    assert.equal(game.year, 2026);
});

test('Cognitive Load follows its published weights and never wastes more than the working day', () => {
    const { game } = load('cognitive-load');
    const measure = values => { Object.assign(game.inputs, values); game.runMath(); return game.result; };
    assert.equal(measure({}).score, 47);
    assert.equal(measure({ interruptions: 10 }).score, 42);
    assert.equal(measure({ interruptions: 5 }).score, 36);
    assert.equal(measure({ interruptions: 25, ambiguity: 7 }).zone, 'FRAGMENTED');
    assert.equal(measure({ interruptions: 50, meetings: 40, tools: 20, ambiguity: 10 }).score, 100);
    assert.equal(game.result.zone, 'BURNOUT ZONE');
    assert.equal(game.result.annualTax, 6 * 40 * 50 * 80, 'the whole payroll is the ceiling');
    assert.equal(measure({ interruptions: 4, meetings: 5, tools: 4 }).annualTax, Math.round(1.4 * 5 * 50 * 80 * 6));
});

test('Zombie Room rewards the perfect run most', () => {
    const { game, tick } = load('zombie-room');
    const play = wrong => {
        game.start();
        for (let i = 0; i < 5; i++) {
            const room = game.currentRoom;
            game.submitDiagnosis(room.diagnoses.find(d => d.correct).id);
            game.submitFix(room.fixes.find(f => f.correct === (i !== wrong)).id);
            game.nextRoom();
        }
        return [game.metrics.totalScore, game.metrics.comboBonuses];
    };
    const perfect = play(-1);
    assert.deepEqual(perfect, [31, 2]);
    for (let wrong = 0; wrong < 5; wrong++) assert.ok(play(wrong)[0] < perfect[0]);
    assert.deepEqual(play(1), [26, 1], 'Retro has no combo when Daily was not fixed');

    game.start();
    game.timer = 4;
    game.useHint();
    tick();
    assert.equal(game.gameOver, true);
    assert.match(game.generatePrompt(), /Time Remaining:\*\* 0s/);
});

test('Losing Working Software, Clap for Red or National Rails is not a win, and winning is', () => {
    const software = load('working-software');
    const runSoftware = id => {
        software.game.start();
        while (!software.game.gameOver) { software.game.applyApproach(id); software.game.nextQuarter(); }
        return [software.game.outcome.verdictKey, software.games.at(-1)];
    };
    assert.deepEqual(runSoftware('docs'), ['WATERMELON', false]);
    assert.deepEqual(runSoftware('demo'), ['WORKING_PRODUCT', true]);

    for (const [file, options, apply, winning] of [
        ['clap-for-red', g => g.currentMeeting.reactions, 'applyReaction', 'MULALLY_TURNAROUND'],
        ['national-rails', g => g.currentDecision.choices, 'applyChoice', 'DEFAULT_CHANNEL']
    ]) {
        const { game, games } = load(file);
        const seen = {};
        let seed = 11;
        for (let n = 0; n < 4000; n++) {
            game.start();
            while (!game.gameOver) {
                const list = options(game);
                game[apply](list[(seed = seed * 48271 % 2147483647) % list.length].id);
            }
            const key = game.outcome.verdictKey;
            seen[key] = true;
            assert.equal(games.at(-1), key === winning, key);
        }
        assert.ok(seen[winning] && Object.keys(seen).length > 1);
    }
});

test('A double click is one decision, while single, keyboard and other clicks pass', () => {
    const listeners = [];
    vm.runInNewContext(fs.readFileSync(require.resolve('../js/components/sims/sim-stage.js'), 'utf8'), {
        Alpine: { directive() {} },
        document: { addEventListener(name, run, capture) { if (name === 'alpine:init') run(); else listeners.push([name, run, capture]); } }
    });
    const [[name, guard, capture]] = listeners;
    assert.equal(name, 'click');
    assert.equal(capture, true, 'runs before the decision history records the click');
    let now = 1000;
    const click = (after, { detail = 1, choice = true, stage = true, x = 100, y = 100 } = {}) => {
        let stopped = 0, prevented = 0;
        now += after;
        const button = {
            closest: s => stage && s.includes('[x-sim-stage]') && s.includes('.omar-sim') ? {} : null,
            matches: s => choice && s.includes('[data-sim-advance]')
        };
        guard({ detail, timeStamp: now, clientX: x, clientY: y, target: { closest: s => s === 'button' ? button : null },
            stopImmediatePropagation() { stopped++; }, preventDefault() { prevented++; } });
        return stopped + prevented;
    };
    assert.equal(click(0), 0);
    assert.equal(click(120, { detail: 2 }), 2, 'the second half of a double click');
    // Quick single presses on one spot also reach the page with a detail above 1.
    for (const detail of [3, 1, 2, 3]) assert.equal(click(350, { detail }), 0);
    assert.equal(click(20, { detail: 0 }), 0, 'Enter, Space and button.click()');
    assert.equal(click(20, { stage: false }), 0);
    // The last decision puts "Play Again" under the finger. The result must stay on the screen.
    assert.equal(click(400), 0);
    assert.equal(click(150, { choice: false }), 2);
    assert.equal(click(350, { choice: false }), 0);
    assert.equal(click(150, { choice: false }), 0, 'two presses that decide nothing');
    // A second thumb on another button is a decision of its own.
    assert.equal(click(400), 0);
    assert.equal(click(150, { x: 300 }), 0);
});

test('Hire/Fire: the verdict, the table and the stored result agree on every path', () => {
    const { game, games } = load('hire-fire-sim');
    let ahead = 0;
    for (let n = 0; n < 81; n++) {
        game.start();
        game.rollRandomEvent = () => null;
        for (let i = 0, k = n; i < 4; i++, k = Math.floor(k / 3)) {
            game.makeProjectChoice(game.getProjectActions().actions[k % 3].id);
            game.nextQuarter();
        }
        const { projectSummary, productSummary, verdict, verdictColor } = game.outcome;
        if (projectSummary.efficiency > productSummary.efficiency) {
            ahead++;
            assert.match(verdict, /^Your project team delivered more per dollar/);
        } else assert.match(verdict, /favors products|Product model/);
        assert.equal(games.at(-1), verdictColor === 'green');
    }
    assert.equal(ahead, 22);
});

test('Lighthouse Console: blank answers earn nothing, real ones can win, and a timeout keeps the typed text', () => {
    const { make, games, tick } = load('lighthouse-console');
    const pilot = () => {
        const game = make();
        game.$refs = { demoAnswer: { value: '' } };
        game.start();
        // Trusted, rehearsed pilot without spending shields.
        for (const id of ['start_anyway', 'redirect', 'happy_path', 'expense', 'cut', 'patch_now', 'lock_in', 'reframe', 'launch', 'fix_critical', 'rehearse', 'live'])
            game.choose(game.currentEvent.options.find(o => o.id === id));
        return game;
    };
    const real = ['An automated KYC screen blocks sanctions hits', 'Unit cost against margin', 'We reuse the pattern as a franchise'];
    let game = pilot();
    ['', '  ', ''].forEach(text => game.submitDemoAnswer(text));
    assert.deepEqual([game.outcome.demoBonus, game.outcome.timeBonus], [0, 0]);
    assert.notEqual(game.outcome.verdict, 'TIKKIE MOMENT');
    assert.match(game.outcome.verdictDetail, /did not get a real answer/);
    assert.equal(games.at(-1), false);

    game = pilot();
    [real[0], '', real[2]].forEach(text => game.submitDemoAnswer(text));
    assert.notEqual(game.outcome.verdict, 'TIKKIE MOMENT');

    game = pilot();
    real.forEach(text => game.submitDemoAnswer(text));
    assert.equal(game.outcome.verdict, 'TIKKIE MOMENT');
    assert.equal(games.at(-1), true);

    game = pilot();
    const before = games.length;
    game.$refs.demoAnswer.value = real[0];
    game.demoTimer = 1;
    tick();
    assert.equal(game.gameOver, true);
    assert.equal(JSON.stringify(game.outcome.demoAnswers.map(a => a.answer)), JSON.stringify([real[0]]));
    assert.equal(game.$refs.demoAnswer.value, '', 'the next pilot starts with an empty box');

    game = pilot();
    game.submitDemoAnswer(real[0]);
    game.submitDemoAnswer(real[1]);
    game.$refs.demoAnswer.value = real[2];
    game.demoTimer = 1;
    tick();
    assert.equal(game.outcome.demoAnswers.length, 3);
    assert.equal(games.length, before + 2, 'a timed-out finale is scored once');
});

test('Bilingual 90 Days: doing nothing is Olympus, listening is audit mode, and the full plan wins', () => {
    const { game, games } = load('bilingual-90day');
    const play = keys => {
        game.start();
        for (let phase = 1; phase <= 3; phase++) {
            game.phaseDefs[phase].actions.filter(a => keys === 'all' || keys.includes(a.key)).forEach(a => game.takeAction(a));
            game.advancePhase();
        }
        return game.outcome.verdict;
    };
    assert.match(play([]), /^PROJECT OLYMPUS/);
    assert.equal(games.at(-1), false);
    assert.match(play(['gembaService', 'gembaDeveloper', 'gembaExcel']), /^STUCK IN AUDIT/);
    assert.doesNotMatch(play(['bubbleNegotiated']), /^PROJECT OLYMPUS/, 'that text says there was no bubble');
    assert.match(play('all'), /^BILINGUAL EXECUTIVE/);
    assert.equal(games.at(-1), true);
});

test('Aria Builder reports one finished game per run', () => {
    const { game, games } = load('aria-builder');
    game.simulate();
    assert.equal(games.length, 1);
    assert.equal(games[0], /^TRUE AUTOPILOT/.test(game.outcome.verdict));
});

test('Resistance Negotiation: the best strategy converts at once and the top title needs a win', () => {
    const { game } = load('resistance-negotiate');
    const keys = ['empathize', 'evidence', 'incentivize', 'involve'];
    const titles = new Set();
    let wins = 0;
    for (let n = 0; n < 4096; n++) {
        game.start();
        for (let round = 0, k = n; round < 3; round++, k >>= 4) {
            const [first, second] = [keys[k & 3], keys[k >> 2 & 3]];
            game.chooseStrategy(first);
            assert.equal(game.selectedStrategy.won, first === game.currentArchetype.bestStrategy);
            if (game.canSecondAttempt()) game.chooseStrategy(second);
            game.nextRound();
        }
        const { archetype, won } = game.outcome;
        titles.add(archetype);
        if (won) wins++;
        if (archetype === 'Change Whisperer') assert.equal(won, true);
    }
    assert.equal(titles.size, 5, 'every title can be reached');
    assert.ok(wins < 4096 / 3, 'guessing usually loses');
    for (const [archetype, person] of [[game.archetypes[0], 'Sarah'], [game.archetypes[2], 'David']]) {
        assert.match(archetype.title, new RegExp('^' + person));
        const replies = Object.values(archetype.strategies).map(s => s.response).join(' ');
        assert.ok(replies.includes(person));
        assert.doesNotMatch(replies, /Margaret|Robert/);
    }
});

test('Andon Cord: silence names the Watermelon Carrier and speaking up never does', () => {
    const { game, games } = load('andon-cord');
    const play = path => {
        game.start();
        for (const step of path) game.choose(game.currentScenario.options.find(o => o.id === { P: 'pull', h: 'hint', s: 'silent' }[step]));
        return game.outcome.archetype;
    };
    assert.match(play('ssssss'), /^WATERMELON/);
    assert.match(play('PPPPss'), /^MARIA/);
    assert.match(play('PPPPPP'), /^MARIA|^STARLING/);
    const seen = new Set();
    for (let n = 0; n < 729; n++) {
        const path = [...n.toString(3).padStart(6, '0')].map(d => 'Phs'[d]).join('');
        const name = play(path);
        seen.add(name);
        assert.equal(games.at(-1), name.startsWith('MARK FIELDS'));
        if (name.startsWith('WATERMELON')) assert.ok(path.split('s').length - 1 >= 4 && game.metrics.bankRisk > 50, path);
    }
    assert.equal(seen.size, 5);
});

test('Audit Quest: the surprise raises the bar once, money runs out, and every auditor can be passed', () => {
    const { game, chance } = load('audit-quest');
    const start = auditor => { chance.value = auditor / 3 + .1; game.start(); };
    const play = (auditor, path) => {
        start(auditor);
        for (const step of path) { game.makeChoice({ d: 'docs', s: 'ship', a: 'automate' }[step]); game.nextTurn(); }
        return game.outcome;
    };
    start(0);
    for (let i = 0; i < 3; i++) { assert.equal(game.auditorPersonality.threshold, 70); game.makeChoice('docs'); game.nextTurn(); }
    assert.equal(game.auditorPersonality.threshold, 90);
    game.makeChoice('docs'); game.nextTurn();
    assert.equal(game.auditorPersonality.threshold, 90);
    assert.equal(game.auditorPersonalities[0].threshold, 70, 'the next game starts from the original bar');

    start(1);
    for (let i = 0; i < 5; i++) { game.makeChoice('automate'); game.nextTurn(); }
    assert.equal(game.metrics.budget, 0);
    const actions = game.currentScenario.actions;
    assert.deepEqual(['docs', 'ship', 'automate'].map(id => game.canAfford(actions.find(a => a.id === id))), [true, false, false]);
    game.makeChoice('automate');
    assert.equal(game.round, 5, 'an unaffordable action changes nothing');
    assert.equal(game.lastAction, null);

    for (const auditor of [0, 1, 2]) {
        assert.equal(play(auditor, 'aasadddd').color, 'green');
        assert.notEqual(play(auditor, 'ssssssss').color, 'green');
    }
    const boosts = () => game.history.reduce((sum, h) => sum + h.compoundBoost, 0);
    play(1, 'aaaaaddd');
    assert.equal(boosts(), 75);
    assert.match(game.generatePrompt(), /compound value: \+75 velocity/);
    play(1, 'dddaaaaa');
    assert.equal(boosts(), 0);
    assert.match(game.generatePrompt(), /compound value: \+0 velocity/);
});

test('Regulatory Simulator reports the multiplier and inputs of the run on screen', () => {
    const { game } = load('reg-simulator');
    game.selectedReg = game.regulations[0];
    game.runImpactMath();
    assert.equal(game.analysis.multiplier.toFixed(1), '2.4');
    Object.assign(game.inputs, { legacyScore: 0, dataGovernance: 100 });
    game.runImpactMath();
    assert.equal(game.analysis.multiplier, 1);
    assert.equal(game.analysis.cost, game.selectedReg.baseCost);
    game.inputs.legacyScore = 90;
    const prompt = game.generateCompliancePrompt();
    assert.match(prompt, /Due to 0% Legacy Debt/);
    assert.match(prompt, /100% Data Governance, 0% Legacy Debt/);
});

test('Excel Escape loads the leaderboard after a loss and saves a score only after a win', () => {
    const { game, games } = load('excel-escape');
    const calls = [];
    game.saveScore = () => calls.push('save');
    game.fetchLeaderboard = () => calls.push('load');
    game.endGame('FIRED', '');
    assert.deepEqual([calls.splice(0), games.at(-1)], [['load'], false]);
    game.endGame('PROMOTED', '');
    assert.deepEqual([calls, games.at(-1)], [['save'], true]);
});

test('Risk Dojo: being fired has an archetype, stays on the result and keeps both meters in range', () => {
    const { game } = load('risk-sim');
    const play = cards => { game.start(); for (const id of cards) if (!game.outcome) game.playCard(id); return game.outcome; };
    assert.equal(play(['speed', 'speed', 'speed']).status, 'FIRED');
    assert.equal(game.active, true, 'the opening screen stays closed');
    assert.ok(game.outcome.archetype);
    assert.doesNotMatch(game.generateCoachingPrompt(), /undefined/);
    const ids = game.cards.map(c => c.id);
    for (let n = 0; n < 64; n++) {
        play([ids[n & 3], ids[n >> 2 & 3], ids[n >> 4]]);
        for (const { stats } of game.history)
            for (const value of [stats.trust, stats.velocity]) assert.ok(value >= 0 && value <= 100);
    }
});

test('HiPPO Battle shows the last reaction before the result and can reach the Political Navigator', () => {
    const { game, games } = load('hippo-battle');
    game.start();
    for (let i = 1; i <= 4; i++) {
        game.makeChoice('precedent', () => .5);
        assert.ok(game.lastResult.reaction);
        assert.equal(game.gameOver, false);
        assert.equal(games.length, 0);
        game.nextRound();
    }
    assert.equal(game.gameOver, true);
    assert.equal(game.outcome.archetype, 'Political Navigator');
    assert.deepEqual(games, [false]);

    // "Neither data nor politics moved" is only for games in which the data did not move.
    for (const [dataInfluence, politicalCapital, archetype] of [
        [80, 50, 'Data Champion'], [80, 20, 'Pyrrhic Victor'], [56, 22, 'Pyrrhic Victor'], [40, 0, 'Pyrrhic Victor'], [30, 20, 'The Wallflower'], [30, 60, 'The Wallflower']
    ]) {
        Object.assign(game.metrics, { dataInfluence, politicalCapital });
        game.endGame();
        assert.equal(game.outcome.archetype, archetype, dataInfluence + '/' + politicalCapital);
    }
});

test('Red Screen: the hotfix restores service fastest and pays in resilience', () => {
    const { game } = load('red-screen');
    const fix = id => {
        game.start();
        for (let i = 0; i < 3; i++) game.makeChoice(game.currentScenario.options[1].id);
        const before = { ...game.metrics };
        game.makeChoice(id);
        return [game.metrics.recoveryTime - before.recoveryTime, game.metrics.futureResilience - before.futureResilience, game.choiceFlags.techDebt];
    };
    const [hack, proper, rollback] = ['hack', 'proper', 'rollback'].map(fix);
    assert.ok(hack[0] <= rollback[0] && hack[0] < proper[0]);
    assert.ok(hack[1] < rollback[1] && hack[1] < proper[1]);
    assert.equal(hack[2], 48);
    const endings = new Set();
    for (let n = 0; n < 243; n++) {
        game.start();
        for (const d of n.toString(3).padStart(5, '0')) game.makeChoice(game.currentScenario.options[d].id);
        endings.add(game.outcome.archetype);
    }
    assert.equal(endings.size, 3);
});

test('Gemba Walk counts a high-trust reveal only when its bonus was paid', () => {
    const { game } = load('gemba-walk');
    game.start();
    const flags = [];
    while (!game.gameOver) {
        const trust = game.metrics.trust;
        game.askQuestion(game.currentDept.questions.findIndex(q => q.quality === 'good'));
        flags.push(game.history.at(-1).highTrustBonus);
        assert.equal(flags.at(-1), trust > 60);
        game.nextDepartment();
    }
    assert.deepEqual(flags, [false, false, false, true]);
    assert.equal(game.outcome.highTrustReveals, 1);
});

test('Meridian Day 1 can end in each of its five written endings', () => {
    const { game } = load('meridian-day1');
    const endings = {};
    for (let n = 0; n < 3 ** 8; n++) {
        game.start();
        for (let i = 0, k = n; i < 8 && !game.gameOver; i++, k = Math.floor(k / 3)) game.makeChoice(k % 3);
        endings[game.outcome.ending] = true;
        if (game.outcome.ending === 'Technical Collapse') assert.ok(game.outcome.tech < 30 && game.outcome.political >= 50);
    }
    assert.equal(Object.keys(endings).length, 5);
});

test('Omar 2015: refusing to wait at the bank beats Friday, and any long wait does not', () => {
    const { make, games, saved } = load('omar-2015');
    const verdicts = {};
    const walk = path => {
        const game = make();
        game.start();
        for (const i of path) { game.applyChoice(game.currentEvent.choices[i]); game.nextDecision(); }
        if (!game.gameOver) { game.currentEvent.choices.forEach((_, i) => walk([...path, i])); return; }
        const key = game.outcome.verdictKey;
        verdicts[key] = (verdicts[key] || 0) + 1;
        assert.equal(games.at(-1), key === 'BEAT_THE_BANK');
        const ids = game.history.map(h => h.choiceId);
        const refused = ['reroute', 'visit-again', 'cash-cheque'].every(id => ids.includes(id));
        assert.equal(key === 'BEAT_THE_BANK', refused);
        if (refused) assert.ok(game.day <= 5 && game.remainingDiscount === 20);
    };
    walk([]);
    assert.deepEqual(verdicts, { TYPICAL_OUTCOME: 144, BEAT_THE_BANK: 18, OMAR_OUTCOME: 54 });

    // A visit saved by the earlier version still opens, and is not scored again.
    const count = games.length;
    saved.set('book.omar2015.v1', JSON.stringify({ choices: ['home', 'submit-paper', 'escalate3', 'reroute'], done: false, review: true }));
    const game = make();
    game.init();
    game.resumeVisit();
    assert.equal(game.history.length, 4);
    assert.ok(game.feedback);
    assert.equal(games.length, count);
});

test('Drafts made before these repairs still open on another device', () => {
    const open = (tool, file, data) => {
        const { game } = load(file);
        assert.equal(checkpoints.valid(tool, data), true);
        const next = checkpoints.preview(tool, game, data);
        assert.ok(next, tool);
        return next.patch;
    };
    // Seven automations cost 140 of 100, which the old Audit Quest allowed.
    const audit = open('auditgame', 'audit-quest', { auditor: 0, choices: Array(7).fill(2), pending: false });
    assert.equal(audit.round, 7);
    assert.equal(audit.auditorPersonality.threshold, 90);
    assert.equal(Object.hasOwn(audit, 'canAfford'), false);
    // The old Resistance Negotiation always needed a second try, even after the best one.
    const talk = open('resistneg', 'resistance-negotiate', { round: 1, choices: [[1, 3], [2, 0]] });
    assert.equal(talk.round, 1);
    assert.equal(talk.metrics.roundsWon, 2);
    // The fourth HiPPO reaction is now a screen of its own.
    const hippo = open('hipposim', 'hippo-battle', { choices: Array(4).fill([2, 5, 3]), pending: true });
    assert.equal(hippo.round, 4);
    assert.ok(hippo.lastResult);
});
