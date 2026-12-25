'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

function tool(file, overrides = {}) {
    const jobs = [];
    let factory;
    const Alpine = {
        data(name, create) { factory = create; },
        raw: value => value,
        store: () => ({ trackToolUse() {}, trackCalculation() {}, trackPromptGenerated() {}, trackGameComplete() {} }),
        directive() {}
    };
    const window = { Alpine, matchMedia: () => ({ matches: false }), ...overrides };
    const env = {
        window, Alpine, document: { addEventListener: (_, fn) => fn(), getElementById: () => ({}) }, _toast() {},
        setTimeout(fn) { jobs.push(fn); return jobs.length; }, clearTimeout() {}
    };
    vm.runInNewContext(read('js/components/' + file + '.js'), env, { filename: file });
    const m = factory();
    m.$nextTick = fn => fn();
    m.$refs = {};
    m.flush = () => { while (jobs.length) jobs.shift()(); };
    return m;
}

const funding = (inputs = {}) => {
    const m = tool('forge/vs-funding');
    Object.assign(m.inputs, inputs);
    m.runAnalysis();
    return m;
};

test('Value Stream Funding: more squads bring more value, and no squads bring none', () => {
    const total = squads => funding({ persistentSquads: squads }).result.totalDelta;
    // 38.4% of the budget moves: three years of $26M overhead avoided, plus $4.32M uplift that grows 15% a year
    assert.equal(total(8), Math.round(0.384 * (3 * 26e6 + 4.32e6 * (1 + 1.15 + 1.15 ** 2))));
    assert.ok(total(1) < total(8) && total(8) < total(20));
    assert.equal(funding().result.verdict, 'CONVERT NOW');
    assert.equal(funding().result.movedPct, 38);
    assert.equal(funding({ persistentSquads: 1 }).result.verdict, 'CONVERT GRADUALLY');

    const none = funding({ persistentSquads: 0 }).result;
    assert.equal(none.verdict, 'STAY PROJECT-FUNDED');
    assert.equal(none.totalDelta, 0);
    assert.equal(none.paybackYears, null);
    assert.match(none.desc, /nothing changes/);
    assert.equal(funding({ annualBudget: 0 }).result.verdict, 'STAY PROJECT-FUNDED');
});

test('Value Stream Funding: the table adds up, and squads above the budget earn nothing extra', () => {
    for (const squads of [1, 8, 20, 40]) {
        const { result } = funding({ persistentSquads: squads });
        for (const p of result.projection) assert.ok(Math.abs(p.vsValue - p.projectValue - p.netDelta) <= 1);
        assert.equal(result.totalDelta, result.projection.reduce((s, p) => s + p.netDelta, 0));
    }
    const over = funding({ persistentSquads: 40 }).result;
    assert.equal(over.movedPct, 100);
    assert.equal(over.totalDelta, funding({ persistentSquads: 60 }).result.totalDelta);
    assert.match(over.desc, /\$46,000,000 a year more than the annual budget/);
});

test('Value Stream Funding: a plan that never repays the move is not called a gradual win', () => {
    const { result } = funding({ startupCostPct: 1, shutdownCostPct: 1, avgRework: 1, yieldUpliftPct: 1, years: 1 });
    assert.equal(result.paybackYears, null);
    assert.equal(result.verdict, 'STAY PROJECT-FUNDED');
});

test('Dumb Pipe Cost: the countdown and the yearly table agree on when the margin turns negative', () => {
    for (const erosionRate of [0, 3, 8, 10, 15, 25, 40, 70, 100]) {
        const m = tool('forge/dumb-pipe-cost', { RunReview: { isPreview: () => true }, ChartHelpers: { renderLineChart() {} } });
        m.inputs.erosionRate = erosionRate;
        m.runMath();
        const { months_to_negative: months, projection } = m.result;
        for (const p of projection.slice(1)) {
            assert.equal(p.margin <= 0, months !== null && months <= p.year * 12, erosionRate + '% in year ' + p.year);
        }
    }
});

test('Three-Level AI: the first step always starts in the first half year', () => {
    const plan = readiness => {
        const m = tool('forge/three-level-ai');
        Object.assign(m.readiness, readiness);
        m.runMath();
        return JSON.parse(JSON.stringify(m.result.phasing.map(p => [p.phase, p.level])));
    };
    const at = n => ({ dataMaturity: n, governanceMaturity: n, engineeringMaturity: n, cultureRisk: n });
    assert.deepEqual(plan(at(1)), [['Q1-Q2', 0], ['Q3-Q4', 1], ['Year 2', 2], ['Year 3', 3]]);
    assert.deepEqual(plan(at(5)), [['Q1-Q2', 1], ['Q3-Q4', 2], ['Year 2', 3]]);
    assert.deepEqual(plan(at(7)), [['Q1-Q2', 2], ['Q3-Q4', 3]]);
    assert.deepEqual(plan(at(10)), [['Q1-Q2', 3]]);
});

test('Phygital Branch: no zones means no redesign, no saving and no payback', () => {
    const m = tool('forge/phygital-branch');
    m.selectedZones = [];
    m.calculate();
    m.flush();
    assert.equal(m.result.tellerSavingsAnnual, 0);
    assert.equal(m.result.paybackMonths, null);
    assert.match(m.result.verdict, /choose at least one zone/);
});

test('Policy Encoder reads percentage ranges', () => {
    const m = tool('forge/policy-encoder');
    m.input.text = 'Approve if:\n- Debt-to-income ratio is between 10% and 40%.\n- Loan amount is between $1,000 and $50,000.';
    m.runCompile();
    const rules = m.result.dmn.rules.map(r => [r.field, r.op, r.value].join(' '));
    assert.deepEqual([...rules], ['dti between [10%, 40%]', 'loanAmount between [1000, 50000]']);
});

test('AI Kill-Switch says when nobody is authorized', () => {
    const m = tool('forge/ai-killswitch');
    m.config.manualKillRoles = [];
    m.runBuild();
    const text = m.generatePrompt() + m.result.controlPlane.join('\n');
    assert.doesNotMatch(text, /Page ;|only by {2}via|manual kill: \n/);
    assert.match(text, /no kill role chosen yet/);
});

test('90 days: each Gemba walk happens once', () => {
    const m = tool('sims/bilingual-90day');
    m.start();
    const walks = m.phaseDefs[1].actions.filter(a => a.increment);
    assert.equal(walks.length, 3);
    m.takeAction(walks[2]);
    m.takeAction(walks[2]);
    assert.equal(m.rituals.gembaWalkCount, 1);
    assert.equal(m.metrics.signalQuality, 52);
    assert.equal(m.canTakeAction(walks[0]), true);
    m.takeAction(walks[0]);
    m.takeAction(walks[1]);
    assert.equal(m.rituals.gembaWalkCount, 3);
});

test('Hire/Fire: the total effective cost always includes the knowledge lost', () => {
    assert.match(read('js/components/sims/hire-fire-sim.js'), /Total Effective Cost: \$\$\{proj\.totalCost \+ proj\.knowledgeLossCost\}K/);
});

test('Turnaround Planner: Reset also forgets the saved plan', () => {
    const cleared = [];
    const m = tool('forge/turnaround-planner', { StorageHelpers: { clear: name => cleared.push(name) } });
    m.reset();
    assert.deepEqual(cleared, ['forge_turnaround']);
});

test('Charts name their own reference line, keep stacked bars and every bar name', () => {
    const drawn = [];
    const canvas = { id: 'c', isConnected: true, style: {}, getClientRects: () => [1], parentElement: null };
    const Chart = function (_, config) { drawn.push(config); this.destroy = () => {}; };
    Chart.getChart = () => null;
    const window = { Chart, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
    const env = {
        window, Chart, document: { getElementById: () => canvas, addEventListener() {}, documentElement: {}, querySelectorAll: () => [] },
        getComputedStyle: () => ({ getPropertyValue: () => '' }),
        ResizeObserver: class { observe() {} disconnect() {} },
        MutationObserver: class { observe() {} disconnect() {} },
        setTimeout, clearTimeout, console
    };
    vm.runInNewContext(read('js/components/shared/chart-helpers.js'), env, { filename: 'chart-helpers' });
    const charts = window.ChartHelpers;
    charts.renderRadarChart('c', ['a'], [1], [4], null, {});
    charts.bar(canvas, { labels: ['a'], datasets: [{ label: 'x', data: [1] }], options: { scales: { x: { stacked: true }, y: { stacked: true } } } });
    charts.renderBarChart('c', ['a', 'b'], [{ label: 'x', data: [1, 2] }], null, { horizontal: true });
    return new Promise(done => setTimeout(done, 20)).then(() => {
        assert.equal(drawn.length, 3);
        assert.equal(drawn[0].data.datasets[1].label, 'Target');
        assert.equal(drawn[1].options.scales.y.stacked, true);
        assert.equal(drawn[2].options.scales.y.ticks.autoSkip, false);
    });
});

test('Controls above a Forge form also mark its report as out of date', () => {
    const page = read('index.html');
    assert.match(page, /<div data-forge-inputs[^>]*>\s*<label for="forge-storyboard-journeyname"/);
    assert.match(page, /<div data-forge-inputs[^>]*>\s*<label for="forge-shields-product"/);
});

test('The activity calendar gets darker with every step in the light theme', () => {
    const css = read('styles.css');
    const shade = name => {
        const rules = [...css.matchAll(/\[data-theme="light"\] ([^{,]+)[^{]*\{ background-color: rgba\(5,150,105,([\d.]+)\)/g)]
            .filter(([, selector]) => selector.trim().includes(name));
        return Number(rules.at(-1)?.[2]);
    };
    assert.deepEqual(['bg-emerald-900', 'bg-emerald-700', '.bg-emerald-500\\/80'].map(shade), [0.2, 0.4, 0.6]);
    assert.ok(css.indexOf('.bg-emerald-500\\/80') > css.indexOf('[class*=" bg-emerald-500/"]'), 'the later rule wins');
});

test('A page behind an open panel keeps its screen size on paper', () => {
    const print = read('assets/experience.css').match(/@media print \{([\s\S]*)\}/)[1].replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...print.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(rule => /height|display:none/.test(rule[2]));
    assert.equal(rules.length, 3);
    for (const [, selector] of rules) assert.match(selector.trim(), /^html:not\(:has\(dialog\[open\]\)\)/);
});

test('Dark theme prints in the light colors and comes back afterwards', () => {
    const on = {};
    const root = { dataset: {}, classList: { toggle() {} } };
    const env = {
        document: { documentElement: root, cookie: 'amr_theme=dark', getElementById: () => null, querySelector: () => null },
        matchMedia: () => ({ matches: true, addEventListener() {} }), location: { pathname: '/' }, localStorage: { getItem: () => null, setItem() {} },
        CustomEvent: class {}, addEventListener: (name, fn) => { on[name] = fn; }
    };
    env.window = { addEventListener() {}, dispatchEvent() {} };
    vm.runInNewContext(read('js/series-theme.js'), env, { filename: 'series-theme' });
    assert.equal(root.dataset.theme, 'dark');
    on.beforeprint();
    assert.equal(root.dataset.theme, 'light');
    on.afterprint();
    assert.equal(root.dataset.theme, 'dark');
});
