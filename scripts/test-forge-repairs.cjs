'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function tool(component, overrides = {}) {
    const jobs = new Map();
    let sequence = 0, factory;
    const Alpine = {
        data(name, create) { factory = create; },
        store: () => ({ trackToolUse() {}, trackCalculation() {}, trackPromptGenerated() {} }),
        directive() {}
    };
    const window = { Alpine, matchMedia: () => ({ matches: false }), ...overrides };
    const env = {
        window, Alpine, document: { addEventListener: (_, fn) => fn() }, _toast() {},
        setTimeout(fn) { jobs.set(++sequence, fn); return sequence; },
        clearTimeout(id) { jobs.delete(id); }
    };
    for (const name of ['mobile-workbench', component]) {
        const file = path.join(__dirname, '..', 'js', 'components', 'forge', name + '.js');
        vm.runInNewContext(fs.readFileSync(file, 'utf8'), env, { filename: file });
    }
    const m = factory();
    m.$nextTick = () => {};
    m.flush = () => {
        const requests = [...jobs.values()];
        jobs.clear();
        requests.forEach(job => job());
    };
    return m;
}

test('Capital, headcount and program duration must be positive before scoring', () => {
    for (const [name, group, field] of [
        ['sandbox-shields', 'volume', 'bankCapital'],
        ['digital-eagles', 'program', 'totalBranchStaff'],
        ['reskilling-planner', 'program', 'programDurationMo']
    ]) {
        const m = tool(name);
        for (const n of [null, '', 0, -1]) {
            m[group][field] = n;
            m.runMath();
            assert.equal(m.result, null, name);
        }
    }
});

test('Market share starts at the measured value and remains steady at zero growth', () => {
    const m = tool('unbundling-calc');
    assert.equal(m.sCurve(0, 100, 10, 20), 0.2);
    assert(m.sCurve(1, 100, 10, 20) > 0.2);
    assert.equal(m.sCurve(4, 100, 0, 20), 0.2);
    assert.equal(m.sCurve(4, 0, 20, 30), 0.3);
    assert.equal(m.sCurve(4, 50, 20, 0), 0);
    m.inputs.projectionYears = '';
    m.runMath();
    assert.equal(m.result, null);
});

test('Unbundling refuses impossible ceilings and lists all joint leaders', () => {
    const m = tool('unbundling-calc',{RunReview:{isPreview:()=>true}});
    m.inputs.products[0].fintechPenetration = 95;
    m.runMath();
    assert.equal(m.result, null);
    m.inputs.products[0].ceiling = 95;
    m.runMath();
    const {leaders,totals} = m.result;
    assert.ok(leaders.includes('Payments') && leaders.includes('Lending'));
    assert.equal(totals.additionalAtRisk, totals.endErosion - totals.currentAtRisk);
    assert.ok(totals.additionalAtRisk >= 0);
    assert.ok(m.generatePrompt().includes(leaders.join(', ')));
});

test('Mystery Shop displays and exports the same ratio without rounding the calculation', () => {
    const m = tool('mystery-shop');
    Object.assign(m.own,{clicks:18,screens:5,fields:4,timeMin:15});
    Object.assign(m.rival,{clicks:5,screens:2,fields:3,timeMin:4});
    assert.equal(m.formatRatio(m.compare().ratio),'2.98');
    m.own.clicks=8;
    m.result=m.compare();
    assert.equal(m.result.ratio,54 / 21.5);
    assert.equal(m.formatRatio(m.result.ratio),'2.51');
    assert.match(m.result.verdictTitle,/11 extra minutes/);
    assert.match(m.generatePrompt(),/2\.51×/);
});

test('Three-Phase Roadmap keeps both the bet count and each submitted goal for review', () => {
    const m = tool('three-phase-roadmap');
    m.runAnalysis();
    const before = m.generatePrompt();
    assert.equal(m.result.phaseStats[0].bets,m.phases[0].bets.length);
    assert.ok(before.includes(m.phases[0].bets[0].goal));
    m.org='A new organization';
    m.phases[0].bets=[];
    assert.equal(m.generatePrompt(),before);
    m.runAnalysis();
    assert.match(m.generatePrompt(),/No bets defined/);
});

test('An ADR cannot select invalid scores or break a tie by moving columns', () => {
    const m = tool('adr-builder');
    m.loadDemo();
    const before = m.options.map(o => o.name);
    for (const n of [0, 2.5, 6, '', null]) {
        m.options[1].scores[1] = n;
        m.calculate();
        assert.equal(m.winner, null);
        assert.doesNotMatch(m.generateADRPrompt(), /SELECTED/);
    }
    m.options.forEach(o => m.criteria.forEach(c => { o.scores[c.id] = 3; }));
    m.calculate();
    assert.equal(m.winner, null);
    assert.match(m.matrixIssue, /tie/i);
    m.options[1].scores[1] = 4;
    m.calculate();
    assert.equal(m.winner.name, before[1]);
    assert.equal(m.winningMargin, 5);
    assert.deepEqual(m.options.map(o => o.name), before);
});

test('Zero budget, costs, handoffs, hourly rates and consumer counts stay zero', () => {
    const turn = tool('turnaround-planner');
    Object.assign(turn.inputs, { budget: 0, painPoint: 'Delay' });
    turn.runMath();
    assert.equal(turn.result.budget, 0);
    assert(turn.result.phases.every(p => p.budget === 0));
    const franchise = tool('franchise-scaler');
    Object.assign(franchise.inputs, { weeklyValuePerTeam: 0, teamCostPerWeek: 0, infraReplicationCost: 0 });
    franchise.runMath();
    assert.equal(franchise.result.totalCost, 0);
    assert.equal(franchise.result.breakEvenQuarter, 'No return');
    const guard = tool('guardrails-builder');
    guard.gates.forEach(g => { g.teamHourly = 0; });
    guard.runMath();
    assert.equal(guard.result.totalSavings, 0);
    const vsm = tool('value-stream-mapper');
    vsm.avgHandoffCost = 0;
    vsm.runMath();
    assert.equal(vsm.result.totalHandoffCost, 0);
    const mentor = tool('reverse-mentor');
    mentor.inputs.opportunityCostPerHour = 0;
    mentor.inputs.topics[Object.keys(mentor.inputs.topics)[0]] = true;
    mentor.runMath();
    assert.equal(mentor.result.programCost, 0);
    const canvas = tool('data-product-canvas');
    canvas.inputs.consumerCount = 0;
    canvas.runMath();
    assert.equal(canvas.result.consumerValue, 0);
    assert.equal(canvas.result.consumers, 0);
});

test('Excel maintenance, FTEs and NPV share inputs and costs have a single currency sign', () => {
    const m = tool('excel-factory-cost');
    Object.assign(m.inputs, { numCriticalSpreadsheets: 100, avgHoursPerWeek: 20,
        auditPrepHoursPerQuarter: 0, discountRate: 0, hourlyCost: 75 });
    m.runMath();
    assert.equal(m.result.annualMaintenance, 100 * 20 * 52 * 75);
    assert.equal(Number(m.result.fteEquivalents), 50);
    assert.equal(m.result.npvExcel, Math.round(m.result.totalExcelTax * 3.31));
    assert.doesNotMatch(m.generatePrompt(), /\$\$/);
});

test('No payback is distinct from no tool cost', () => {
    const m = tool('ai-velocity');
    m.phases.forEach(p => { p.aiAssistedHours = p.currentHours; });
    m.runMath();
    assert.equal(m.result.paybackText, 'No payback');
    m.phases[0].aiAssistedHours += 5;
    m.runMath();
    assert.equal(m.result.roiPaybackMonths, null);
    m.annualToolCost = 0;
    m.runMath();
    assert.equal(m.result.paybackText, 'No cost to recover');
});

test('An overfull branch cannot win, and staff allocations always reconcile', () => {
    const m = tool('phygital-branch');
    m.current.sqFt = 100;
    for (let n = 0; n <= 12; n++) {
        m.current.tellers = n;
        m.calculate(); m.flush();
        const r = m.result;
        assert(r.utilizationPct > 100);
        assert.match(r.verdict, /insufficient space/i);
        assert.equal(r.retrain + r.redeploy + r.release, n);
        assert(r.release >= 0);
    }
});

test('Data contracts measure completeness separately from key uniqueness', () => {
    const m = tool('data-contract-compiler');
    for (const value of [0, 85, 99.5]) {
        m.contract.sloCompleteness = value;
        const { expectations } = JSON.parse(m.buildGreatExpectations());
        const required = expectations.filter(e => e.expectation_type.endsWith('_not_be_null'));
        assert(required.length);
        assert(required.every(e => e.kwargs.mostly === value / 100));
        assert.equal(expectations.filter(e => /unique/.test(e.expectation_type)).length, m.fields.filter(f => f.isPK).length);
    }
});

test('A zero-day SLO window has no burn estimate and elapsed time cannot exceed the budget window', () => {
    const m = tool('data-slo');
    m.daysElapsed = 0;
    m.runMath();
    assert.equal(m.result.daysElapsed, 0);
    assert.equal(m.result.datasetResults[0].slos.freshness.burnRate, null);
    assert.doesNotMatch(m.generatePrompt(), /Infinity|NaN|-\d+ days/);
    m.daysElapsed = 90;
    m.runMath();
    assert.equal(m.result, null);
});

test('Zero waits have no delay bottleneck and zero duration cannot receive a verdict', () => {
    const m = tool('flow-calc');
    m.steps.forEach(s => { s.wait = 0; });
    m.runMath();
    assert.equal(m.metrics.bottleneck, null);
    assert.match(m.generateLeanPrompt(), /no waiting time/i);
    m.steps.forEach(s => { s.work = 0; });
    m.runMath();
    assert.equal(m.metrics, null);
});

test('Predictions respect the customer population, adoption ceiling and funded training seats', () => {
    const nbc = tool('next-best-convo');
    nbc.program.customerBaseM = 0;
    nbc.runMath();
    assert.equal(nbc.result.totalChurnReductionPct, 0);
    assert.notEqual(nbc.result.verdict, 'COMMBANK-GRADE');
    const eagle = tool('digital-eagles');
    eagle.program.digitalAdoptionBaseline = 100;
    eagle.runMath();
    assert.equal(eagle.result.newDigitalAdoptionPct, 100);
    const plan = tool('reskilling-planner');
    Object.assign(plan.program, { totalHeadcount: 10000, atRiskPct: 5, redeploymentTarget: 80 });
    plan.runMath();
    assert.equal(plan.result.seatGap, 7500);
    assert.notEqual(plan.result.verdict, 'OCBC-GRADE');
    assert.match(plan.generatePrompt(), /7500/);
});

test('Fractional allocations, timelines and ratings are preserved', () => {
    const phases = tool('three-phase-roadmap');
    phases.phases.forEach((p, i) => { p.investmentPct = [60.5, 29.5, 10][i]; });
    phases.runAnalysis();
    assert.equal(phases.result.warn, false);
    assert.equal(phases.result.totalPct, 100);
    const charter = tool('charter-builder');
    charter.charter.timeline = 12.5;
    charter.runMath();
    assert.equal(charter.result.costPerWeek, 20000);
    const vendors = tool('vendor-pyramid');
    assert.equal(vendors._scoreVendor({ ...vendors.vendors[0], strategicAlign: 4.9 }).strategicAlign, 4.9);
});

test('Only zero actual defects can hit a zero-defect target', () => {
    const m = tool('vested-clauses');
    const kpi = m.kpis.find(k => k.id === 'defect');
    kpi.target = 0;
    for (const n of [0, 1, 5]) {
        kpi.current = n;
        m.runMath();
        assert.equal(m.result.kpiResults.find(k => k.id === 'defect').achievement, n ? 0 : 100);
    }
});

test('Reset or clear invalidates pending work and exceptions release loading', () => {
    const memo = tool('six-page-memo');
    memo.loadSample(); memo.calculate(); memo.clear(); memo.flush();
    assert.equal(memo.result, null);
    assert.equal(memo.loading, false);
    const glossary = tool('jargon-builder');
    glossary.terms = [{ techTerm: 'Pilot' }];
    glossary.calculate(); glossary.reset(); glossary.flush();
    assert.equal(glossary.result, null);
    assert.equal(glossary.loading, false);
    const m = tool('digital-eagles');
    m.runMath = () => { throw new Error('sample failure'); };
    m.calculate();
    assert.throws(() => m.flush(), /sample failure/);
    assert.equal(m.loading, false);
});
