'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = name => fs.readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8');

function tool(component, overrides = {}, globals = {}) {
    const jobs = [];
    let factory;
    const Alpine = {
        data(name, create) { factory = create; },
        raw: value => value,
        store: () => ({ trackToolUse() {}, trackCalculation() {}, trackPromptGenerated() {} }),
        directive() {}
    };
    const window = { Alpine, matchMedia: () => ({ matches: false }), ...overrides };
    const env = {
        window, Alpine, document: { addEventListener: (_, fn) => fn(), getElementById: () => ({}) }, _toast() {},
        setTimeout(fn) { jobs.push(fn); return jobs.length; }, clearTimeout() {},
        ...globals
    };
    for (const name of ['mobile-workbench', component]) {
        vm.runInNewContext(source('components/forge/' + name), env, { filename: name });
    }
    const m = factory();
    m.$nextTick = fn => fn();
    m.$refs = {};
    m.flush = () => { while (jobs.length) jobs.shift()(); };
    return m;
}

// Newest row last, as js/components/shared/storage-helpers.js returns them.
const storage = rows => ({ load: () => rows.map(data => ({ timestamp: 1, date: 'today', data })), loadLatest: () => rows.at(-1) ?? null, save() {} });
const plain = value => JSON.parse(JSON.stringify(value));

function policy(text, count = 20) {
    const m = tool('policy-encoder');
    if (text) m.input.text = text;
    m.input.testCount = count;
    m.runCompile();
    return { m, tests: m.result.tests, rules: m.result.dmn.rules.map(r => [r.section, r.field, r.op, r.value].join(' ')) };
}

test('Storyboard and the 3 R plan reopen the latest saved work', () => {
    const boards = tool('storyboard-audit', { StorageHelpers: storage([
        { journeyName: 'Old', frames: [{ name: 'a', dashboardStatus: 'green', customerEmotion: 5 }] },
        { journeyName: 'Mine', frames: [{ name: 'b', dashboardStatus: 'red', customerEmotion: 1 }] }
    ]) });
    boards.init();
    assert.equal(boards.journeyName, 'Mine');
    assert.deepEqual(plain(boards.frames.map(f => [f.id, f.name])), [[1, 'b']]);

    const plan = tool('three-r-planner', { StorageHelpers: storage([{ roles: [{ label: 'Old', headcount: 1 }] }, { roles: [{ label: 'Mine', headcount: 7 }] }]) });
    plan.init();
    assert.deepEqual(plain(plan.roles.map(r => [r.label, r.headcount])), [['Mine', 7]]);

    // A row without the inputs, and no row at all, still give the example.
    for (const rows of [[], [{ total: 7 }]]) {
        const fresh = tool('three-r-planner', { StorageHelpers: storage(rows) });
        fresh.init();
        assert.equal(fresh.roles.length, 3);
    }
});

test('An honest dashboard over an unhappy journey is not called a lie', () => {
    const m = tool('storyboard-audit');
    m.init();
    const run = (status, emotion) => {
        m.frames.forEach(f => { f.dashboardStatus = status; f.customerEmotion = emotion; });
        m.runAnalysis();
        return m.result;
    };
    const honest = run('amber', 2);
    assert.equal(honest.broken.length, 0);
    assert.equal(honest.verdict, 'HONEST DASHBOARD');
    assert.match(m.generatePrompt(), /No frame is broken/);
    assert.notEqual(run('green', 1).verdict, 'HONEST DASHBOARD');

    // Unhappy customers where nothing is measured are a blind spot, not sound reporting.
    const blind = run('na', 1);
    assert.equal(blind.verdict, 'BLIND DASHBOARD');
    assert.match(m.generatePrompt(), /no data for \d+ frame\(s\)/);
    assert.doesNotMatch(m.generatePrompt(), /no broken frames|well done/);
    assert.equal(run('na', 5).verdict, 'AUTHENTIC');

    // The frame to fix is the broken one, not an equally sad step that is already reported red.
    m.frames.forEach((f, i) => { f.dashboardStatus = i ? 'red' : 'amber'; f.customerEmotion = 1; });
    Object.assign(m.frames[2], { dashboardStatus: 'green', customerEmotion: 2 });
    m.runAnalysis();
    assert.equal(m.result.worstFrame.name, m.frames[2].name);
});

test('The policy encoder keeps the meaning of limits, negations and time windows', () => {
    assert.deepEqual(plain(policy().rules), [
        'APPROVE dti < 40', 'APPROVE employmentMonths >= 6', 'APPROVE creditScore >= 650', 'APPROVE loanAmount between [1000, 50000]',
        'APPROVE age >= 18', 'REJECT bankruptcyHistory within 5 years', 'REJECT activeApplications > 3',
        'REVIEW loanAmount > 25000', 'REVIEW selfEmployedMonths < 24'
    ]);
    for (const [line, rule] of [
        ['No more than 3 active loan applications', 'activeApplications <= 3'],
        ['Loan amount cannot exceed $50,000', 'loanAmount <= 50000'],
        ['Credit score is not less than 650', 'creditScore >= 650'],
        ['Income must not be below $30,000', 'income >= 30000'],
        ['Debt-to-income ratio is at most 40%', 'dti <= 40'],
        ['Loan amount is up to $50,000', 'loanAmount <= 50000'],
        ['Fewer than 3 active loan applications', 'activeApplications < 3'],
        ['Credit score is 650 or higher', 'creditScore >= 650'],
        ['Debt-to-income ratio is 40% or less', 'dti <= 40'],
        ['Employed for at least 2 years', 'employmentMonths >= 24'],
        ['Employed for at least 6 months', 'employmentMonths >= 6'],
        ['Mortgage amount is between $50,000 and $500,000', 'loanAmount between [50000, 500000]'],
        ['Self-employed between 2 and 5 years', 'selfEmployedMonths between [24, 60]'],
        ['No bankruptcy within the last 1 year', 'bankruptcyHistory not within 1 year'],
        ['The applicant is at least 18 years old', 'age >= 18'],
        ['Applicant must not have more than 3 active loan applications', 'activeApplications <= 3'],
        ['Applicant does not have more than 3 active loan applications', 'activeApplications <= 3'],
        ['Debt-to-income ratio must not be higher than 40%', 'dti <= 40'],
        ['Credit score is not lower than 650', 'creditScore >= 650'],
        ['No missed payments in the last 12 months', 'missed_payments not within 12 months'],
        ['Account opened within the last 5 years', 'account_opened within 5 years'],
        ['Customer missed a payment in the last 12 months', 'customer_missed_a_payment within 12 months'],
        ['No change of employment in the last 12 months', 'change_of_employment not within 12 months'],
        ['DTI must not be 40% or higher', 'dti < 40'],
        ['Credit score must not be 650 or lower', 'creditScore > 650'],
        ['DTI is not to exceed 40%', 'dti <= 40']
    ]) assert.deepEqual(plain(policy('Approve if:\n- ' + line).rules), ['APPROVE ' + rule], line);
});

test('Policy tests cover every section first and agree with the compiled rules', () => {
    const short = policy(null, 3).tests;
    assert.deepEqual(plain(short.map(t => t.expected)), ['APPROVE', 'REJECT', 'REVIEW']);
    const all = policy(null, 20).tests;
    assert.equal(all.length, 14);
    const expected = label => all.find(t => t.label === label).expected;
    assert.equal(expected('Loan at maximum'), 'REVIEW');
    assert.equal(expected('Loan at minimum'), 'APPROVE');
    assert.equal(expected('Loan over maximum'), 'REJECT');
    assert.equal(expected('DTI exactly at cap'), 'REJECT');

    // A stricter policy moves the baseline applicant, and "at most" accepts the cap itself.
    const strict = policy('Approve if:\n- Credit score is at least 750\n- Debt-to-income ratio is at most 40%\n- Loan amount is between $50,000 and $90,000').tests;
    assert.deepEqual([strict[0].label, strict[0].expected, strict[0].input.creditScore, strict[0].input.loanAmount], ['Baseline approve', 'APPROVE', 750, 50000]);
    assert.equal(strict.find(t => t.label === 'DTI exactly at cap').expected, 'APPROVE');
    // The test applicants say nothing about missed payments, so that rule does not reject them.
    const window = policy('Approve if:\n- No missed payments in the last 12 months\n- Credit score is at least 650').tests;
    assert.deepEqual(plain(window.slice(0, 3).map(t => t.expected)), ['APPROVE', 'APPROVE', 'REJECT']);
    // No reject or review rule, so no test pretends that there is one.
    assert(strict.every(t => !/branch|review/i.test(t.label)));
});

test('The meeting ticker counts real time when the browser slows its timer', () => {
    let now = 1000, tick;
    const m = tool('meeting-ticker', {}, { Date: { now: () => now }, setInterval: fn => { tick = fn; return 1; }, clearInterval() {} });
    m.start();
    now += 1000; tick();
    assert.equal(m.formatTime(), '0:01');
    now += 59500; tick();
    assert.equal(m.formatTime(), '1:00');
    assert(Math.abs(m.currentCost - m.burnRatePerMinute * 60.5 / 60) < 1e-9);
});

test('Time spent on approvals lowers the middle manager score', () => {
    const m = tool('middle-manager-reinvention');
    const total = timeApproving => {
        Object.assign(m.snapshot, { timeApproving, rulesAuthored: 4, blockersRemoved: 4, translation: 4, redKilled: 4 });
        m.runMath();
        return m.result.total;
    };
    assert.deepEqual([1, 3, 5].map(total), [21, 19, 17]);
});

test('Value that falls as velocity rises is not value driven', () => {
    const m = tool('velocity-value');
    const run = revenues => {
        m.sprints = revenues.map((revenueImpact, i) => ({ sprintNum: 'S' + i, velocity: 30 + i * 5, revenueImpact, custSatDelta: revenueImpact / 1e5, costSaved: revenueImpact / 10 }));
        m.runMath();
        return m.result;
    };
    const falling = run([400000, 300000, 200000, 100000]);
    assert.equal(falling.correlation, -1);
    assert.equal(falling.classification, 'Velocity Theater');
    assert.match(falling.classDescription, /less business value/);
    const rising = run([100000, 400000]);
    assert.equal(rising.classification, 'Value-Driven');
    assert.equal(rising.valChange, 100); // from a value of exactly 0
    assert.equal(rising.valTrend, 'Increasing');
});

test('No confidence in the uplift gives no uplift', () => {
    const m = tool('vs-funding');
    const uplift = confidenceFactor => { m.inputs.confidenceFactor = confidenceFactor; m.runAnalysis(); return m.result.upliftPerYear; };
    assert.equal(uplift(0), 0);
    assert(uplift(0) < uplift(5) && uplift(5) < uplift(100));
    assert.equal(uplift(''), uplift(100));
    // Without a budget the missing number is the budget, not another squad.
    m.inputs.annualBudget = 0;
    m.runAnalysis();
    assert.match(m.result.desc, /Enter one above zero\.$/);
    assert.doesNotMatch(m.result.desc, /Add a squad/);
});

test('A phygital branch only counts advisory income that it does not earn already', () => {
    const m = tool('phygital-branch');
    const run = () => { m.calculate(); m.flush(); return m.result; };
    const shipped = run();
    assert.equal(shipped.advisoryAnnualRevenue, 337200);
    assert.equal(shipped.paybackMonths, 6);
    assert.match(shipped.verdict, /STRONG/);
    m.selectedZones = [];
    m.current.tellers = 0;
    const same = run();
    assert.equal(same.totalAnnualBenefit, 0);
    assert.equal(same.paybackMonths, null);
    m.current.tellers = 4;
    const { retrain, redeploy, release } = run();
    assert.deepEqual([retrain, redeploy, release], [0, 0, 0], 'no redesign moves nobody');
    assert.match(m.generatePrompt(), /Payback:\*\* none/);
});

test('The 3 R plan has a verdict for no change and for releases only', () => {
    const m = tool('three-r-planner');
    m.init();
    m.runMath();
    assert.equal(m.result.verdict, 'BIONIC PIVOT');
    m.roles.forEach(r => { r.automatability = .1; });
    m.runMath();
    assert.equal(m.result.verdict, 'NO TRANSITION NEEDED');
    m.roles.forEach(r => Object.assign(r, { automatability: .95, empathy: 1, institutional: 1, technical: 1 }));
    m.runMath();
    assert.equal(m.result.buckets.RELEASE, 280);
    assert.equal(m.result.verdict, 'RELEASE ONLY');
});

test('The scale roadmap describes the stages that the horizon really covers', () => {
    const run = (currentStage, riskAppetite, horizon) => {
        const m = tool('scale-roadmap');
        Object.assign(m.inputs, { currentStage, riskAppetite, horizon });
        m.runAnalysis();
        return m.result;
    };
    assert.equal(run('Enterprise', 'Balanced', 9).verdict, 'ENTERPRISE ROLLOUT CUT SHORT');
    assert.notEqual(run('Enterprise', 'Balanced', 12).verdict, 'ENTERPRISE ROLLOUT CUT SHORT');
    assert.equal(run('Lighthouse', 'Conservative', 9).verdict, 'PILOT-ONLY HORIZON');
    assert.match(run('Lighthouse', 'Conservative', 16).desc, /pilot \+ colony only.*raise risk appetite/);
    assert.doesNotMatch(run('Colony', 'Aggressive', 8).desc, /pilot|risk appetite/);
});

test('Investment balance falls as money moves away from 70/20/10', () => {
    const score = (...mix) => {
        const m = tool('three-phase-roadmap');
        m.phases.forEach((p, i) => { p.investmentPct = mix[i]; });
        m.runAnalysis();
        return m.result.coherence;
    };
    assert(score(70, 20, 10) > score(60, 30, 10));
    assert(score(60, 30, 10) > score(10, 20, 70));
    assert(score(10, 20, 70) > score(0, 0, 100));
    assert(score(70, 20, 10) > score(70, 20, 0));
    assert(score(500, 0, 0) >= 0);
});

test('The 12-week roadmap reads keywords as words and keeps part hours', () => {
    const run = goal => {
        const m = tool('roadmap-12week');
        Object.assign(m.inputs, { goal, teamSize: 5, hoursPerWeek: 37.5 });
        m.runMath();
        return JSON.stringify(m.result);
    };
    for (const goal of ['Reduce retail loan approval time', 'Maintain email response times', 'Move to a new operating model']) {
        assert.doesNotMatch(run(goal), /Model requirements|UX wireframes|API contract/, goal);
    }
    assert.match(run('Launch an AI assistant'), /Model requirements/);
    assert.match(run('Build credit risk models'), /Model requirements/);
    assert.match(run('Ship a mobile app'), /UX wireframes/);
    assert.match(run('Publish partner APIs'), /API contract/);
    assert.match(run('Launch an AI assistant'), /"capacity":750,/);
});

test('Value stream savings stay below the handoff bill, also in older saves', () => {
    const rows = [];
    const StorageHelpers = { save: (_, data) => rows.push(plain(data)), loadLatest: () => rows.at(-1) };
    const m = tool('value-stream-mapper', { StorageHelpers });
    m.runMath();
    const { hoursSaved, totalHandoffCost, dollarSavedPerCycle } = m.result;
    assert.deepEqual([hoursSaved, totalHandoffCost, dollarSavedPerCycle], [103, 1950, 913]);
    m.steps.forEach(s => { s.waitTime = 0; });
    m.runMath();
    assert.equal(m.result.dollarSavedPerCycle, 0);

    rows.length = 1;
    rows[0].result.dollarSavedPerCycle = 15450;
    m.loadState();
    assert.equal(m.result.dollarSavedPerCycle, 913);
});

test('Adding a conversation trigger never lowers the churn reduction', () => {
    const m = tool('next-best-convo');
    const reduction = (...ids) => {
        m.triggers.forEach(t => { t.selected = ids.includes(t.id); });
        m.runMath();
        return m.result.totalChurnReductionPct;
    };
    assert.equal(reduction('fraud-victim', 'death-of-spouse'), 48);
    assert.equal(reduction('fee-shock', 'fraud-victim', 'death-of-spouse'), 50);
    const all = m.triggers.map(t => t.id);
    for (let i = 1; i < all.length; i++) assert(reduction(...all.slice(0, i + 1)) >= reduction(...all.slice(0, i)));
});

test('A memo gets the same grade whichever way it was pasted', () => {
    const m = tool('six-page-memo');
    const grade = text => { m.memoText = text; m.runAnalysis(); return m.result; };
    const own = grade(m.sampleMemo);
    assert.equal(own.narrativeParagraphs, 7);
    assert(!own.unknownAcronyms.includes('AM') && !own.unknownAcronyms.includes('PM'));
    assert(own.unknownAcronyms.includes('ALCO'));
    const fromWord = m.sampleMemo.replace(/^#+\s/gm, '').replace(/\n\s*\n/g, '\n');
    const headingAbove = m.sampleMemo.replace(/^(##.*)\n\n/gm, '$1\n');
    const hardWrapped = m.sampleMemo.replace(/(.{60,80}) /g, '$1\n').replace(/^(##.*)\n\n/gm, '$1\n');
    for (const text of [fromWord, headingAbove, hardWrapped]) {
        assert.deepEqual([m.result && grade(text).narrativeParagraphs, m.result.clarity], [7, own.clarity]);
    }
    const writtenOut = grade(m.sampleMemo.replace('Asset and Liability Committee', 'Asset and Liability Committee (ALCO)'));
    assert(!writtenOut.unknownAcronyms.includes('ALCO'));
});

test('The memo verdict says when a strong memo has the wrong length', () => {
    const m = tool('six-page-memo');
    const paragraph = 'We should act on this now because our customers wait far too long for an answer. ' + 'The team has measured the delay and knows the cause of it. '.repeat(4);
    const grade = count => { m.memoText = 'I recommend this plan. I propose a start in May. I am asking for approval.\n\n' + Array(count).fill(paragraph).join('\n\n'); m.runAnalysis(); return m.result; };
    const long = grade(80), short = grade(9), right = grade(20);
    for (const r of [long, short, right]) assert.equal(r.verdict, 'AMAZON-GRADE');
    assert.match(long.verdictDesc, /longer than the 6-page band/);
    assert.match(short.verdictDesc, /shorter than the 6-page band/);
    assert.match(long.action, /Fix that first/);
    assert.match(right.verdictDesc, /^Length within the 6-page band/);
});

function charts() {
    const drawn = [];
    class Chart { constructor(canvas, config) { drawn.push(config); } destroy() {} static getChart() {} }
    const canvas = { id: 'c', isConnected: true, style: {}, parentElement: { style: {}, className: '' }, getClientRects: () => [1] };
    const window = { Chart, addEventListener() {} };
    vm.runInNewContext(source('components/shared/chart-helpers'), {
        window, document: { getElementById: () => canvas, documentElement: { dataset: {} } }, ResizeObserver: class { observe() {} disconnect() {} }
    });
    return { helpers: window.ChartHelpers, canvas, drawn };
}

test('Team size and value have their own scale beside budget and velocity', () => {
    const { helpers, canvas, drawn } = charts();
    const plan = tool('turnaround-planner', { ChartHelpers: helpers });
    plan.$refs.turnaroundChart = canvas;
    plan.inputs.painPoint = 'Slow releases';
    plan.runMath();
    const velocity = tool('velocity-value', { ChartHelpers: helpers });
    velocity.runMath();
    assert.equal(drawn.length, 2);
    for (const { data, options } of drawn) {
        assert.deepEqual(plain(data.datasets.map(d => d.yAxisID ?? 'y')), ['y', 'y1']);
        assert.equal(options.scales.y1.position, 'right');
        assert.equal(options.scales.y1.beginAtZero, true);
        assert(options.scales.y1.title.text);
    }
    // Charts without a second scale are drawn as before.
    helpers.bar(canvas, { labels: ['a'], datasets: [{ label: 'One', data: [1] }] });
    assert.deepEqual(Object.keys(drawn[2].options.scales), ['x', 'y']);
    assert(!('yAxisID' in drawn[2].data.datasets[0]));
});

test('With no AI level ready the plan starts with the Level 1 gaps', () => {
    const m = tool('three-level-ai');
    const phases = (dataMaturity, governanceMaturity, engineeringMaturity) => {
        Object.assign(m.readiness, { dataMaturity, governanceMaturity, engineeringMaturity });
        m.runMath();
        return plain(m.result.phasing.map(p => [p.phase, p.level]));
    };
    assert.deepEqual(phases(2, 3, 1), [['Q1-Q2', 0], ['Q3-Q4', 1], ['Year 2', 2], ['Year 3', 3]]);
    assert.match(m.result.phasing[0].action, /data \+2, engineering \+3/);
    assert.doesNotMatch(m.result.phasing[0].action, /governance/);
    assert.doesNotMatch(m.generatePrompt(), /Level 0|\(the GO level\)/);
    assert.deepEqual(phases(5, 4, 6), [['Q1-Q2', 1], ['Q3-Q4', 2], ['Year 2', 3]]);
    assert.match(m.generatePrompt(), /For Level 1 \(the GO level\)/);
});

test('The lineage chain is the longest path, also around a loop', () => {
    const m = tool('lineage-builder');
    const chain = (edges, roots) => {
        const next = {};
        edges.forEach(([from, to]) => { (next[from] ??= []).push(to); });
        return m._longestPath(next, roots);
    };
    assert.equal(chain([[1, 2], [2, 3], [3, 4]], [1]), 3);
    assert.equal(chain([[1, 3], [1, 2], [2, 3], [3, 4]], [1]), 3);
    assert.equal(chain([[1, 2], [2, 3], [3, 2]], [1]), 2);
    assert.equal(chain([], []), 0);
    // Twenty layers of three nodes have billions of paths and must still finish at once.
    const layers = [];
    for (let i = 0; i < 20; i++) for (const a of [0, 1, 2]) for (const b of [0, 1, 2]) layers.push([i * 3 + a, i * 3 + 3 + b]);
    assert.equal(chain(layers, [0]), 20);
});

test('A lineage node needs a quality from 1 to 5', () => {
    const said = [];
    const m = tool('lineage-builder', {}, { _toast: text => said.push(text) });
    const add = qualityScore => { Object.assign(m.inputs.newNode, { name: 'Feed', qualityScore }); m.addNode(); return m.inputs.nodes.length; };
    for (const bad of [90, 0, -1, 2.5, '', null]) assert.equal(add(bad), 4, String(bad));
    assert.equal(said.length, 6);
    assert.equal(m.inputs.newNode.name, 'Feed');
    assert.equal(add('5'), 5);
    assert.equal(m.inputs.nodes[4].qualityScore, 5);
});

test('The mentor chart shows the sessions that each pair has', () => {
    let data;
    const m = tool('reverse-mentor', { ChartHelpers: { bar: (_, d) => { data = d; } } });
    Object.keys(m.inputs.topics).forEach(k => { m.inputs.topics[k] = true; });
    m.runMath();
    if (!data) m.renderCharts();
    assert(m.result.pairs.length > 1);
    assert(data.datasets[0].data.every(n => n === m.result.totalSessions));
});

test('A penalty cap of zero is no stability crisis, and the text gives the share used', () => {
    const m = tool('vested-clauses');
    const run = params => { Object.assign(m.params, { penaltyCapPct: 50, severityPenaltyPct: 5, ...params }); m.runMath(); return m.result; };
    assert.equal(run({ sev1HoursPerYear: 0, penaltyCapPct: 0 }).verdict, 'CONTRACT WORKING');
    assert.match(m.generatePrompt(), /Malus is tolerable/);
    const half = run({ sev1HoursPerYear: 60 });
    assert.equal(half.verdict, 'STABILITY CRISIS');
    assert.match(half.verdictTitle, /50% of the malus cap/);
    assert.match(m.generatePrompt(), /50% of the malus cap/);
    assert.match(run({ sev1HoursPerYear: 500 }).verdictTitle, /100% of the malus cap/);
    m.kpis.forEach(k => { k.target = k.current = 1; });
    assert.equal(run({ sev1HoursPerYear: 0, penaltyCapPct: 0 }).verdict, 'WIN-WIN');
});

test('Squad alignment does not go below zero', () => {
    const m = tool('squad-builder');
    const role = Object.values(m).flatMap(v => Array.isArray(v) ? v : []).find(r => r?.id && r.id !== 'po' && r.tech > (r.biz ?? 0) * 3);
    assert(role, 'a technical role');
    m.addMember?.(role);
    if (!m.roster.length) m.roster.push({ ...role, uid: 1 });
    assert.equal(m.stats.alignment, 0);
});

test('A model that draws only some of the rows says so', () => {
    const builders = vm.runInNewContext(source('tool-results').replace(/^import .*$/m, '').replace('export async', 'async') + '\nbuilders', { WeakMap });
    const claim = (name, link) => ({ name, score: 50, sourceMaturity: 2, lineage: 2, assurance: 2, automation: 2, recompute: link });
    const claims = count => Array.from({ length: count }, (_, i) => claim('Claim ' + i, i % 3 ? 2 : 0));
    const caption = evaluated => builders.chains({ evaluated, weakest: [] }).caption;
    assert.match(caption(claims(8)), /^8 claims, .* 3 have a missing link/);
    assert.match(caption(claims(10)), /^The first 9 of 10 claims, .* 3 have a missing link/);

    const project = (name, recommendation) => ({ name, recommendation, score: 50 });
    const ranked = [...Array.from({ length: 7 }, (_, i) => project('Keep ' + i, 'KEEP')), project('Turn', 'PIVOT'), project('Stop', 'KILL')];
    const graves = builders.graves({ ranked, killList: ranked.slice(8), pivotList: ranked.slice(7, 8) }).caption;
    assert.match(graves, /^The first 8 of 9 projects .* 0 have a gravestone, 1 stand/);
});
