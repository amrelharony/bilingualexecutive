const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const noop = () => {};
const inert = new Proxy({}, {get: () => noop});
const copy = value => JSON.parse(JSON.stringify(value));

function load(name, sandbox) {
    const file = path.resolve(__dirname, '../js', name + '.js');
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, {filename: file});
}
// One Radar tool with its chart calls recorded.
function component(name, extra = {}) {
    const charts = [];
    const window = {ChartHelpers: {
        renderRadarChart(id, labels, values, reference, _, options) { charts.push({values, reference, options}); },
        renderBarChart(id, labels, datasets, _, options) { charts.push({options}); }
    }, ...extra};
    let factory;
    const sandbox = {
        window, setTimeout: fn => fn(), Date,
        document: {addEventListener: (_, fn) => fn(), getElementById: id => ({id})},
        Alpine: {data: (_, fn) => { factory = fn; }, store: () => inert}
    };
    load('components/radar/mobile-workflow', {...sandbox, Alpine: {directive: noop}});
    load('components/radar/' + name, sandbox);
    return Object.assign(factory(), {$nextTick: fn => fn(), charts});
}
// The app's own state, with only the browser parts these paths touch.
function toolkit(saved = new Map(), window = {}) {
    let factory;
    const localStorage = {getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value)};
    const toasts = [];
    load('app', {
        window: Object.assign(window, {addEventListener: noop}), localStorage, console: {warn: noop, log: noop, error: noop},
        document: {addEventListener: (event, fn) => { if (event === 'alpine:init') fn(); }, querySelector: () => null},
        navigator: {}, location: {}, setTimeout, Date,
        Alpine: {data: (name, fn) => { if (name === 'toolkit') factory = fn; }, store: () => inert, directive: noop, magic: noop},
        _toast: (message, type) => toasts.push([message, type])
    });
    window._toast = (message, type) => toasts.push([message, type]);
    return Object.assign(factory(), {toasts, saved});
}
function readers() {
    const window = {Alpine: {$data: panel => panel.model}};
    load('mascot/amr-outcomes-radar', {window, document: {}});
    return window.AmrOutcomeReaders;
}

test('Shadow IT keeps the saved inventory after a reload and adds to it', () => {
    const saved = new Map();
    const add = (audit, name, dataLevel, integration = 'silo') => {
        Object.assign(audit.form, {name, dataLevel, integration, users: 50, costPerUser: 20});
        audit.addTool();
    };
    add(toolkit(saved).shadowAudit, 'Trello', 'restricted');

    const {shadowAudit} = toolkit(saved);
    shadowAudit.init();
    assert.equal(shadowAudit.summary.totalCost, 18000);
    add(shadowAudit, 'Notion', 'internal');
    assert.deepEqual(JSON.parse(saved.get('bilingual_shadow_inventory')).map(tool => tool.name), ['Trello', 'Notion']);

    // Lists from the earlier version could hold a risk of 12. Broken ones must not stop the tool.
    saved.set('bilingual_shadow_inventory', '[{"id":1,"name":"Old","trueCost":10,"hiddenTax":1,"risk":12,"dataLevel":"restricted"}]');
    const older = toolkit(saved).shadowAudit;
    older.init();
    assert.equal(older.inventory[0].risk, 10);
    for (const broken of ['{oops', '{"a":1}', 'null']) {
        saved.set('bilingual_shadow_inventory', broken);
        const audit = toolkit(saved).shadowAudit;
        audit.init();
        assert.equal(audit.inventory.length, 0, broken);
    }
});

test('Shadow IT risk stays on its ten-point scale and the alert names the chosen data level', () => {
    const app = toolkit();
    const {shadowAudit} = app;
    const checkpoints = {};
    load('mascot/amr-tool-checkpoints', {window: checkpoints});
    for (const [levels, expected, words] of [
        [['restricted'], [10], /tools handling restricted data/],
        [['confidential'], [9], /tools handling confidential data/],
        [['confidential', 'restricted'], [9, 10], /tools handling confidential and restricted data/]
    ]) {
        shadowAudit.inventory = [];
        for (const dataLevel of levels) {
            Object.assign(shadowAudit.form, {name: dataLevel, dataLevel, integration: 'silo'});
            shadowAudit.addTool();
        }
        assert.deepEqual(copy(shadowAudit.inventory.map(tool => tool.risk)), expected);
        assert.match(shadowAudit.generateGovernancePrompt(), words);

        // A task that Amr brings back recalculates each row by the same rule.
        const {data} = checkpoints.AmrToolCheckpoints.snapshot('shadow', app);
        const other = toolkit();
        checkpoints.AmrToolCheckpoints.preview('shadow', other, data).afterApply();
        assert.deepEqual(copy(other.shadowAudit.inventory.map(tool => tool.risk)), expected);
    }
});

test('the benchmark ranks from the top and never ranks a handful of audits or a missing database', async () => {
    async function benchmark(score, others, fail) {
        const app = toolkit();
        const rows = others.map(value => ({score: value}));
        const query = found => Object.assign(Promise.resolve({count: fail ? null : found.length}),
            {gt: (_, value) => query(found.filter(row => row.score > value))});
        app.supabase = {from: () => ({insert: async row => { rows.push(row); return {}; }, select: () => query(rows)})};
        app.assessmentData.forEach(section => section.questions.forEach(question => { question.score = score / 15; }));
        Object.assign(app, {assessmentSubmitted: true, selectedIndustry: 'Neobank', selectedTitle: 'CTO'});
        await app.submitAndBenchmark();
        assert.equal(app.benchmarkLoading, false);
        return app;
    }
    for (const others of [[], [75, 75], Array(8).fill(45)]) {
        const {percentileResult} = await benchmark(75, others);
        assert.equal(percentileResult.ranked, undefined);
        assert.doesNotMatch(percentileResult.rank + percentileResult.msg, /Top|leading|lagging/);
        assert.match(percentileResult.msg, new RegExp('so far: ' + (others.length + 1)));
    }
    for (const [score, others, rank, words] of [
        [75, Array(19).fill(75), 'Top 5%', /leading/],
        [75, Array(9).fill(45), 'Top 10%', /leading/],
        [60, [...Array(5).fill(75), ...Array(14).fill(45)], 'Top 30%', /in the pack/],
        [15, Array(99).fill(60), 'Top 100%', /lagging/]
    ]) {
        const {percentileResult} = await benchmark(score, others);
        assert.equal(percentileResult.ranked, true);
        assert.equal(percentileResult.rank, rank);
        assert.match(percentileResult.msg, words);
    }
    const offline = await benchmark(75, [], true);
    assert.ok(!offline.percentileResult);
    assert.equal(offline.toasts[0][1], 'error');
});

function playbook() {
    const printed = [];
    const doc = {
        size: 0, setFontSize(size) { this.size = size; }, getTextWidth(text) { return text.length * this.size * .24; },
        splitTextToSize(text, width) {
            const lines = [''];
            for (const word of text.split(' ')) {
                if (this.getTextWidth(lines.at(-1) + word) > width) lines.push('');
                lines[lines.length - 1] = (lines.at(-1) + ' ' + word).trim();
            }
            return lines;
        },
        text(line, x, y) { printed.push({line: String(line), y, width: this.getTextWidth(String(line))}); }
    };
    const pdf = new Proxy(doc, {get: (target, key) => target[key] ?? noop, set: (target, key, value) => { target[key] = value; return true; }});
    const drawn = [];
    const window = {PdfText: {
        needsShaping: text => /[^\x20-\x7e]/.test(text),
        shapedText: size => ({width: text => text.length * size * .24, wrap: text => [text], draw: (_, line) => drawn.push(line)})
    }};
    const app = toolkit(new Map(), window);
    window.requirePdfExport = async () => ({jsPDF: function () { return pdf; }});
    return {app, printed, drawn, async run(answers) {
        if (answers) app.assessmentData.forEach((section, i) => section.questions.forEach((question, k) => { question.score = answers[i][k]; }));
        printed.length = drawn.length = 0;
        await app.generateRoadmap();
        return printed[printed.findIndex(item => /PRIMARY BOTTLENECK/.test(item.line)) + 1].line;
    }};
}

test('the playbook names the weakest section, and a veto or penalty is never general optimization', async () => {
    const {app, run} = playbook();
    const all = value => Array(5).fill(value);
    for (const [answers, bottleneck] of [
        [[all(2), all(2), all(2)], 'TOXIC CULTURE'],
        [[all(4), all(4), [2,1,2,2,2]], 'TOXIC CULTURE'],
        [[[1,2,2,2,2], all(4), all(4)], 'DATA SWAMP'],
        [[all(4), [2,2,3,3,3], all(4)], 'WATERFALL PROCESS'],
        [[all(1), all(4), [4,2,4,4,4]], 'DATA SWAMP'],
        [[all(5), all(5), [5,2,5,5,5]], 'TOXIC CULTURE'],
        [[all(4), [5,5,5,2,5], all(4)], 'WATERFALL PROCESS'],
        [[all(3), all(3), all(3)], 'GENERAL OPTIMIZATION'],
        [[all(5), all(5), all(5)], 'GENERAL OPTIMIZATION']
    ]) assert.equal(await run(answers), bottleneck, JSON.stringify(answers));

    // Every organisation in the danger zone gets one of the three real bottlenecks.
    let seed = 7;
    const roll = () => (seed = seed * 16807 % 2147483647) % 5 + 1;
    for (let i = 0; i < 400; i++) {
        const answers = [0, 1, 2].map(() => Array.from({length: 5}, roll));
        const named = await run(answers);
        if (app.calculateScore.total <= 40) assert.notEqual(named, 'GENERAL OPTIMIZATION', JSON.stringify(answers));
    }
});

test('a team name fits the playbook header, and one the PDF fonts cannot print is drawn', async () => {
    const {app, printed, drawn, run} = playbook();
    const title = () => printed.filter(item => item.y < 30);
    await run();
    assert.equal(title()[0].line, 'TRANSFORMATION PLAYBOOK');
    app.teamManager = {activeTeam: {name: 'Board'}, alignmentScore: 80};
    await run();
    assert.equal(title()[0].line, 'TEAM PLAYBOOK: BOARD');
    for (const words of [12, 80]) {
        app.teamManager.activeTeam.name = 'Office '.repeat(words).trim();
        await run();
        assert.ok(title().length <= 2);
        for (const item of title()) assert.ok(item.width < 190, item.line);
    }
    app.teamManager.activeTeam.name = 'فريق التحول';
    await run();
    assert.equal(title().length, 0);
    assert.deepEqual(drawn, ['TEAM PLAYBOOK: فريق التحول']);
});

test('the DoD audit clears a release only when no critical item is open', () => {
    const tone = readers().dodaudit;
    const c = component('dod-audit');
    const items = c.categories.flatMap(category => category.items.map(item => ({item, category: category.name})));
    for (const {item} of items) item.checked = true;
    c.runAnalysis();
    assert.match(c.result.tierDesc, /Full DoD coverage/);
    assert.equal(tone({model: c}).tone, 'positive');
    for (const {item, category} of items) {
        item.checked = false;
        c.runAnalysis();
        const critical = ['Security', 'Compliance'].includes(category);
        assert.equal(c.result.criticalGaps.length, critical ? 1 : 0);
        assert.equal(/Ship with confidence/.test(c.result.tierDesc), !critical, item.label);
        assert.doesNotMatch(c.result.tierDesc, /Full DoD coverage/);
        assert.equal(tone({model: c}).tone, critical ? 'caution' : 'positive');
        item.checked = true;
    }
});

test('Strategy Compass names the largest share and draws it on a percentage scale', () => {
    const c = component('strategy-compass');
    for (const [growth, cost, innovation, compliance, posture] of [
        [30, 25, 25, 20, 'Balanced Explorer'], [45, 50, 5, 0, 'Efficiency Machine'], [50, 45, 5, 0, 'Growth Aggressor'],
        [45, 0, 55, 0, 'Innovation Lab'], [0, 0, 45, 55, 'Fortress'], [100, 0, 0, 0, 'Growth Aggressor'], [40, 40, 10, 10, 'Tilted Strategy']
    ]) {
        c.allocations = {growth, cost, innovation, compliance};
        c.calculate();
        assert.equal(c.result.posture, posture);
        const {values, reference, options} = c.charts.at(-1);
        assert.ok(options.max >= Math.max(...values, ...reference));
        assert.match(options.benchmarkLabel, /25%/);
    }
});

test('Super App lock-in rises with switching costs and the network effect reaches its own target', () => {
    const c = component('super-app-risk', {StorageHelpers: {save: noop, load: () => [], getTrend: () => 'insufficient', trendArrow: noop, trendColor: noop}});
    const run = scores => {
        for (const [name, score] of Object.entries(scores)) c.dimensions.find(d => d.name === name).score = score;
        c.runAnalysis();
        return c.result;
    };
    for (const portability of [1, 2, 3, 4]) {
        let lockIn = -1, risk = Infinity;
        for (const switching of [1, 2, 3, 4, 5]) {
            const r = run({'Data Portability': portability, 'Switching Costs': switching, 'Regulatory Moat': 2});
            assert.ok(r.platformLockIn > lockIn && r.displacementRisk < risk, portability + '/' + switching);
            assert.ok(r.platformLockIn <= 100 && r.displacementRisk >= 0);
            ({platformLockIn: lockIn, displacementRisk: risk} = r);
        }
    }
    assert.equal(run({'Data Portability': 1, 'Switching Costs': 5}).platformLockIn, 80);
    assert.equal(run({'API Openness': 5, 'Ecosystem Partners': 5}).networkEffectScore, 5);
    assert.equal(run({'API Openness': 1, 'Ecosystem Partners': 1}).networkEffectScore, .2);
    assert.match(c.generatePrompt(), /Partners\) \/ 5 = 0\.2/);
    // A score above the target is defended, not raised to the target.
    assert.match(c.generatePrompt(), /increase this to 3\.5\+/);
    run({'API Openness': 5, 'Ecosystem Partners': 5});
    assert.match(c.generatePrompt(), /score is 5\/5\. It already meets the 3\.5 target/);
    assert.doesNotMatch(c.generatePrompt(), /increase this to 3\.5\+|only 80%/);
});

test('people who block, hoard or undermine count as resistors, whatever their average', () => {
    const c = component('resistance-radar');
    for (let q1 = 1; q1 <= 5; q1++) for (let q2 = 1; q2 <= 5; q2++) for (let q3 = 1; q3 <= 5; q3++) for (let q4 = 1; q4 <= 5; q4++) {
        const type = c.classifyArchetype(q1, q2, q3, q4);
        const resists = q1 <= 2 || q2 === 1 || q4 <= 2;
        assert.equal(['Defender', 'Gatekeeper', 'Burned Veteran'].includes(type), resists, [q1, q2, q3, q4] + ' ' + type);
    }
    for (const [answers, type] of [[[1,3,3,1],'Defender'], [[1,1,3,3],'Gatekeeper'], [[2,2,1,2],'Burned Veteran'],
        [[3,3,3,3],'Neutral'], [[4,4,4,4],'Ally'], [[2,4,3,3],'Defender']]) {
        assert.equal(c.classifyArchetype(...answers), type);
    }
    Object.assign(c.stakeholders[0], {q1: 1, q2: 2, q3: 2, q4: 1});
    c.runAnalysis();
    assert.equal(c.result.resistors, 1);
});

test('Board Triage is strong only while no single risk is active', () => {
    const c = component('board-triage');
    for (let a = 1; a <= 5; a++) for (let b = 1; b <= 5; b++) for (let d = 1; d <= 5; d++) {
        [c.risks.dumbPipe.score, c.risks.dataSwamp.score, c.risks.missingBench.score] = [a, b, d];
        c.runAnalysis();
        const active = c.result.summary.some(s => /CRITICAL|AT RISK/.test(s.verdict.label));
        assert.equal(c.result.tier.label === 'STRONG', !active, [a, b, d].join());
        assert.equal(/Specific board actions/.test(c.result.boardScript), active);
    }
});

test('the Repair Kit does not average away one acute pattern', () => {
    const c = component('repair-kit');
    const tier = answers => {
        c.patternKeys.forEach((key, i) => { c.answers[key] = answers[i] || [0, 0, 0]; });
        c.runAnalysis();
        return c.result.tier.label;
    };
    assert.equal(tier([]), 'HEALTHY');
    assert.equal(tier([[1,1,0]]), 'HEALTHY');
    assert.equal(tier([[2,2,1]]), 'WATCHFUL');
    assert.equal(tier([[3,3,3]]), 'COURSE-CORRECT-NOW');
    assert.equal(tier([[3,2,2]]), 'COURSE-CORRECT-NOW');
    assert.equal(tier([[2,2,1], [2,2,1]]), 'COURSE-CORRECT-NOW');
    assert.equal(tier(Array(5).fill([3,3,3])), 'TRANSFORMATION-AT-RISK');
});

test('a chart point reaches its threshold only when the score does', () => {
    const esg = component('esg-chain');
    esg.runAnalysis();
    const kit = component('repair-kit');
    kit.patternKeys.forEach((key, i) => { kit.answers[key] = [[0,0,0],[1,0,0],[1,1,0],[3,0,0],[3,3,3]][i]; });
    kit.runAnalysis();
    for (const [chart, passed] of [
        [esg.charts[0], esg.result.evaluated.map(k => k.verdict === 'AUDITABLE')],
        [kit.charts[0], kit.result.summary.map(s => s.severityLabel === 'CLEAN')]
    ]) assert.deepEqual(copy(chart.values.map((value, i) => value >= chart.reference[i])), copy(passed));

    const audit = component('agile-readiness');
    audit.questions.forEach((question, i) => { audit.answers[question.id] = i % 5 < 3 ? 4 : 3; });
    audit.runMath();
    assert.deepEqual(copy(audit.result.radarValues), [3.6, 3.6, 3.6]);
});

test('small approval waits still show their share of velocity and their cost', () => {
    const c = component('gov-velocity-gap');
    Object.assign(c.inputs, {rawVelocity: 5, approvalSteps: [{name: 'Review', waitDays: 1}]});
    c.calculate();
    assert.equal(c.result.velocityWastePct, 7);
    assert.equal(c.result.annualWasteCost, Math.round(1 / 14 * 3 * 50000 * 26));
    assert.equal(c.result.effectiveVelocity, 4.6);
    for (const rawVelocity of [1, 5, 40, 200]) {
        c.inputs.rawVelocity = rawVelocity;
        c.calculate();
        // The loss is a share of time, so the size of the backlog cannot change it.
        assert.equal(c.result.velocityWastePct, c.result.gapScore);
        assert.equal(c.result.annualWasteCost, 278571);
    }
});

test('the Debt Monitor draws a saved trend when it opens, and nothing without one', () => {
    for (const history of [[], [{date: '1/1', score: 0}, {date: '8/1', score: 40}]]) {
        const drawn = [];
        const c = component('cultural-monitor', {
            StorageHelpers: {load: () => history}, ChartHelpers: {mount: (_, config) => { drawn.push(config.data.datasets[0].data); return {destroy: noop}; }}
        });
        c.init();
        assert.deepEqual(copy(drawn), history.length ? [[0, 40]] : []);
    }
});

test('Experience Gap counts every touchpoint it labels as a critical or severe gap', () => {
    const c = component('experience-gap', {StorageHelpers: {save: noop, load: () => []}});
    for (let score = 1; score <= 10; score++) {
        c.touchpoints.forEach(point => { point.score = score; });
        c.runAnalysis();
        assert.equal(c.result.criticalCount, c.result.analyzed.filter(t => /Critical|Severe/.test(t.label)).length);
    }
});

test('a blame-free team has no blame cost, and the cost grows with the index', () => {
    const c = component('blame-index');
    c.init();
    let previous = -1;
    for (let wrong = 0; wrong <= c.questionDefs.length; wrong++) {
        for (const incident of c.incidents) c.questionDefs.forEach((q, i) => {
            incident.answers[q.key] = i < wrong ? (q.goodAnswer === 'yes' ? 'no' : 'yes') : q.goodAnswer;
        });
        c.calculate();
        if (!wrong) assert.equal(c.result.blameCost, 0);
        assert.ok(c.result.blameCost > previous);
        previous = c.result.blameCost;
    }
    assert.equal(previous, 16 * 200 * 3);
});

test('Agentic Readiness shows one target in the heading, the chart and the prerequisites', () => {
    const c = component('agentic-ready');
    for (const value of [1, 2, 3, 4, 5]) {
        c.questions.forEach(question => { question.value = value; });
        c.runAnalysis();
        const {chartTarget, prerequisitesNeeded} = c.result;
        const chart = c.charts.at(-1);
        assert.ok(chart.reference.every(point => point === chartTarget));
        assert.match(chart.options.benchmarkLabel, new RegExp(chartTarget.toFixed(1)));
        for (const line of prerequisitesNeeded) assert.match(line, new RegExp('must reach ' + chartTarget.toFixed(1)));
    }
});

test('a T-Shape member added after a removal gets a name nobody has', () => {
    const c = component('t-shape-scan');
    c.removeMember(0);
    for (let i = 0; i < 4; i++) c.addMember();
    assert.equal(new Set(c.members.map(member => member.name)).size, 5);
});

test('the Batch Gauge limits the score axis and not the list of flows', () => {
    const c = component('batch-gauge', {StorageHelpers: {save: noop, load: () => []}});
    c.runAnalysis();
    const {options} = c.charts.at(-1);
    assert.equal(options.horizontal, true);
    assert.equal(options.xMax, 10);
    assert.equal(options.yMax, undefined);
});
