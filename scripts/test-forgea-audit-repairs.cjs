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
        clearTimeout(id) { jobs.delete(id); }, ...(overrides.Date && { Date: overrides.Date })
    };
    for (const name of ['mobile-workbench', component]) {
        const file = path.join(__dirname, '..', 'js', 'components', 'forge', name + '.js');
        vm.runInNewContext(fs.readFileSync(file, 'utf8'), env, { filename: file });
    }
    const m = factory();
    m.ticks = [];
    m.$nextTick = fn => { m.ticks.push(fn); };
    m.flush = () => {
        const requests = [...jobs.values()];
        jobs.clear();
        requests.forEach(job => job());
    };
    return m;
}
const plain = value => JSON.parse(JSON.stringify(value));
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
// Evaluates an Alpine expression from the page with the given names in scope
const evaluate = (expression, scope) => vm.runInNewContext(expression, { ...scope });
const run = m => { m.calculate(); m.flush(); return m.result; };

test('A select built from a list shows the stored choice', () => {
    const models = ['f.dashboardStatus', 'r.archetype', 'inputs.newNode.refreshFreq', 'gate.frequency', 'item.type',
        'vendor.contractType', 'inputs.complexityLevel', 'r.when', 'r.action', 'r.target', 'f.type', 'l.voltage'];
    for (const model of models) {
        const select = html.match(new RegExp(`<select\\b[^>]*x-model="${model.replaceAll('.', '\\.')}"[\\s\\S]*?</select>`))[0];
        const item = select.match(/x-for="(\w+) in /)[1];
        const [, value] = select.match(/:value="([^"]+)"/);
        const [, selected] = select.match(/:selected="([^"]+)"/) || assert.fail(model + ' does not mark its option');
        const options = ['first', 'stored', 'last'].map(name => value === item ? name : { [value.split('.')[1]]: name });
        const stored = model.split('.').reduceRight((inner, key) => ({ [key]: inner }), 'stored');
        assert.deepEqual(options.map(option => evaluate(selected, { ...stored, [item]: option })), [false, true, false], model);
    }
});

test('An unanswered list shows a dash instead of its first answer', () => {
    const empty = [...html.matchAll(/x-model="([^"]+)"[^>]*>\s*<option :value="null"([^>]*)>/g)];
    assert(empty.length >= 3);
    for (const [, model, rest] of empty) assert(rest.includes(`:selected="${model} === null"`), model);
});

test('Result lists stay complete when two rows have the same name', () => {
    const lists = ['datasetResults', 'gateResults', 'roadmap', 'domainMetrics', 'understaffedDomains', 'classifiedItems',
        'vendorResults', 'mismatches', 'breakdown', 'breakthroughByLayer', 'spofNodes', 'energyLeakage', 'readiness.issues'];
    for (const list of lists) {
        const loops = [...html.matchAll(/<template x-for="\((\w+), (\w+)\) in ([^"]+)" :key="([^"]+)"/g)]
            .filter(([, , , source]) => new RegExp(`(?:result\\??\\.|^)${list.replace('.', '\\.')}\\b`).test(source));
        assert(loops.length, list + ' is not listed by position');
        const row = { name: 'Same', item: 'Same', layer: 'Same', fromName: 'Same', toName: 'Same' };
        for (const [, item, index, , key] of loops) {
            const keys = [0, 1].map(i => evaluate(key, { [item]: row, [index]: i }));
            assert.notEqual(keys[0], keys[1], list);
        }
    }
});

test('A percentage SLO spends its budget on every failure and an exhausted budget shows zero', () => {
    const m = tool('data-slo');
    m.runMath();
    const [transactions, catalog] = m.result.datasetResults;
    assert.equal(catalog.breachRisk, 'MEDIUM');
    assert.deepEqual(['completeness', 'accuracy', 'availability'].map(k => catalog.slos[k].budgetRemainingPct), [30, 20, 20]);
    assert.equal(transactions.breachRisk, 'BREACHED');
    assert.equal(transactions.slos.freshness.budgetRemainingPct, 0);

    // The actual is a rate, so a met target has no date on which its budget runs out.
    for (const day of [1, 15, 30]) {
        m.daysElapsed = day;
        m.runMath();
        const { accuracy } = m.result.datasetResults[1].slos;
        assert.deepEqual([accuracy.timeToBreachDays, accuracy.projection], [null, 'Within budget at this rate']);
        assert.equal(m.result.datasetResults[1].breachRisk, 'MEDIUM');
    }

    // 5% of the 0.1 point budget is left halfway through the window
    m.datasets = [{ ...m.datasets[1], targetAvailability: 99.9, actualAvailability: 99.905 }];
    m.daysElapsed = 15;
    m.runMath();
    const { availability } = m.result.datasetResults[0].slos;
    assert.equal(availability.budgetRemainingPct, 5);
    assert.equal(m.result.datasetResults[0].breachRisk, 'HIGH');

    // Perfect data burns nothing
    Object.assign(m.datasets[0], { actualCompleteness: 100, actualAccuracy: 100, actualAvailability: 100 });
    m.runMath();
    assert.equal(m.result.datasetResults[0].breachRisk, 'LOW');
});

test('The fintech window follows the threat share and its growth', () => {
    const m = tool('fintech-planner', { StorageHelpers: { save() {}, load: () => [] } });
    const months = (share, urgency) => {
        m.inputs.marketShareThreat = share;
        m.inputs.urgency = urgency;
        m.runMath();
        return m.result.advantage_window;
    };
    assert.equal(months(15, 5), 9);
    assert(months(5, 5) > months(15, 5) && months(15, 5) > months(25, 5));
    assert(months(15, 1) > months(15, 10));
    assert.equal(months(0, 10), 60);
    assert.equal(months(30, 5), 0);
    assert.match(m.generatePrompt(), /start now, because the window has closed/);
    assert.doesNotMatch(m.generatePrompt(), /0-month window|formula: threat/);
});

test('The mesh radar gets one number per domain for coupling and for autonomy', () => {
    let radar;
    const m = tool('data-mesh-builder', { ChartHelpers: { renderRadarChart: (...args) => { radar = args; } } });
    m.autoDetectDependencies();
    m.runMath();
    m.ticks.forEach(fn => fn());
    const [canvas, labels, coupling, autonomy, , options] = plain(radar);
    assert.equal(canvas, 'dataMeshChart');
    assert.deepEqual(labels, ['Customer', 'Lending', 'Finance', 'Regulatory']);
    assert.deepEqual(coupling, [33, 67, 50, 50]);
    assert.deepEqual(autonomy, [67, 33, 50, 50]);
    assert.equal(options.max, 100);
});

test('Mesh links ignore empty names and follow a renamed domain', () => {
    const m = tool('data-mesh-builder');
    m.addDomain();
    m.domains[0].consumers += ', ';
    m.autoDetectDependencies();
    assert.equal(m.dependencies.length, 6);
    assert(!m.dependencies.some(d => d.from === 'New Domain' || d.to === 'New Domain'));
    m.domains[4].name = '';
    m.autoDetectDependencies();
    assert.equal(m.dependencies.length, 6);

    m.domains[0].name = 'Clients';
    m.renameDomain('Customer', 'Clients');
    m.runMath();
    const clients = m.result.domainMetrics[0];
    assert.equal(clients.totalDeps, 2);
    assert.equal(m.result.domainMetrics.reduce((sum, d) => sum + d.totalDeps, 0), 2 * m.result.totalDependencies);

    // Another domain still owns the old name, so its links stay
    m.domains[4].name = 'Archive';
    m.renameDomain('Clients', 'Archive');
    assert(m.dependencies.some(d => d.from === 'Clients'));

    // A name that another domain has would merge their links, so a correction finds them unchanged.
    const twin = tool('data-mesh-builder');
    twin.autoDetectDependencies();
    const links = plain(twin.dependencies), [, first, second] = twin.domains, name = first.name;
    first.name = second.name;
    twin.renameDomain(name, second.name);
    first.name = name;
    twin.renameDomain(second.name, name);
    assert.deepEqual(plain(twin.dependencies), links);
});

test('A money field keeps what the visitor is typing and still follows the unit', () => {
    const m = tool('dumb-pipe-cost', { StorageHelpers: { load: () => [] } });
    let writes = 0, text = '';
    const field = { get value() { return text; }, set value(v) { writes++; text = String(v); } };
    m.showAmount(field, 50000000);
    assert.equal(text, '50000000');
    m.moneyScale = 1000000;
    m.showAmount(field, 50000000);
    assert.equal(text, '50');
    writes = 0;
    for (const typed of ['12.', '12.7', '0', '0.0', '0.05', '']) {
        text = typed;
        m.showAmount(field, m.readAmount(typed));
    }
    assert.equal(writes, 0);
    m.showAmount(field, 0);
    assert.equal(text, '0');
    m.showAmount(field, '');
    assert.equal(text, '');
});

test('The dbt file escapes text, tests one-sided ranges and leaves the column name to dbt_utils', () => {
    const m = tool('data-contract-compiler');
    m.contract.description = 'The "gold" set';
    m.fields[2].regex = "^\\d{9}'x$";
    m.fields[1].max = '';
    m.fields.push({ name: 'note', type: 'string', nullable: true, regex: '', min: '', max: '', isPK: false, isPII: false, owner: 'x', notes: '' });
    const lines = m.buildDbtTests().split('\n');
    const quoted = key => JSON.parse(lines.find(line => line.trim().startsWith(key + ':')).split(key + ': ')[1]);
    assert.equal(quoted('description'), 'The "gold" set');
    assert.equal(quoted('expression'), "~ '^\\d{9}''x$'");
    assert(lines.includes('              min_value: 0'));
    assert(!lines.some(line => line.includes('max_value')));
    assert.equal(lines.at(-1), '      - name: note');

    const range = JSON.parse(m.buildGreatExpectations()).expectations.find(e => /between/.test(e.expectation_type));
    assert.deepEqual(range.kwargs, { column: 'business_income', min_value: 0 });
});

test('Contract artifacts use the declared fields and types', () => {
    const m = tool('data-contract-compiler');
    m.contract.sloAccuracy = 99.999;
    m.fields[1].type = 'integer';
    m.fields[3] = { ...m.fields[3], name: 'created_on', type: 'date' };
    assert.equal(JSON.parse(m.buildJsonSchema()).properties.business_income.type, 'integer');
    const alerts = Object.fromEntries(JSON.parse(m.buildAlertConfig()).rules.map(r => [r.name, r.query]));
    assert.match(alerts.freshness, /MAX\(created_on\)/);
    assert.match(alerts.completeness, /application_id IS NULL OR business_income IS NULL/);
    assert.match(alerts.completeness, /< 0\.995$/);
    assert.match(alerts.accuracy, /< 0\.99999$/);
    assert.equal(m.readiness.ready, true);
    m.fields[3].name = 'tax_id';
    assert.match(m.readiness.issues.join(), /tax_id.*already used/);
    m.fields[3].name = 'created_on';
    m.fields[1].min = '1,000';
    assert.match(m.readiness.issues.join(), /plain numbers/);
});

test('Digital Eagles counts the customers that real volunteers can teach', () => {
    const m = tool('digital-eagles');
    m.init();
    m.reframe = { ...m.reframe, jobKillerNarrative: 1, voluntaryVsMandatory: 1, celebrateStories: 5, kpiAlignment: 5 };
    m.runMath();
    assert.equal(m.result.customersTaught, 25600);
    Object.assign(m.reframe, { jobKillerNarrative: 4, voluntaryVsMandatory: 3, celebrateStories: 2, kpiAlignment: 3 });
    m.runMath();
    assert.equal(m.result.realVolunteers, 2400);
    assert.equal(m.result.customersTaught, 12800);
});

test('A slower escalation promise never raises protocol maturity', () => {
    const m = tool('green-light');
    const scores = [0.5, 1, 4, 8, 24, 72].map(hours => {
        m.inputs.responseSLA = hours;
        m.runMath();
        return m.result.protocolMaturity;
    });
    assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
    assert.equal(scores[0], scores[2]);
    assert(scores[2] > scores[3] && scores[3] > scores[5]);
    m.inputs.responseSLA = '';
    m.runMath();
    assert(m.result.protocolMaturity < scores[5]);
});

test('Default dates are the local day', () => {
    class LateNight extends Date {
        toISOString() { return '2026-12-23T22:30:00.000Z'; }
        toLocaleDateString(locale) { return locale === 'en-CA' ? '2026-12-24' : 'unexpected'; }
    }
    const m = tool('green-light', { Date: LateNight });
    assert.equal(m.inputs.effectiveDate, '2026-12-24');
    m.reset();
    assert.equal(m.inputs.effectiveDate, '2026-12-24');
    const canvas = tool('data-product-canvas', { Date: LateNight });
    canvas.runMath();
    assert.match(canvas.result.contractText, /Date: 2026-12-24/);
});

test('Two of three value checks reach the 67 percent zone line', () => {
    const m = tool('lighthouse-gate');
    m.questions.forEach(q => { m.checks[q.id] = true; });
    const [first, second] = m.questionsForPart(1);
    m.checks[first.id] = false;
    m.runMath();
    assert.equal(m.result.goldilocks.zoneLabel, 'GOLDILOCKS');
    m.checks[second.id] = false;
    m.runMath();
    assert.equal(m.result.goldilocks.zoneLabel, 'TOO SAFE');
});

test('The legacy scanner counts repeated flaws and whole business words', () => {
    const m = tool('legacy-scanner');
    const scan = code => { m.input = code; m.runHeuristics(); return m.analysis; };
    const sample = scan(m.input);
    assert.deepEqual([sample.riskScore, sample.bizScore, sample.archetype], [20, 60, 'CORE LOGIC (Golden Rule)']);
    const worst = scan('MOVE A TO B.\nPERFORM X.\n' + 'GO TO P1.\n'.repeat(150) + "* HARD-CODED\nMOVE TAX-RATE TO CREDIT-LIMIT.\nADD INT-AMT TO DEBIT-FEES.");
    assert.equal(worst.archetype, 'THE BLACK BOX (Critical & Dangerous)');
    const code = scan('int point = 1;\nprint(interface);\nint operate(int global) { return generate(syntax); }');
    assert.equal(code.bizScore, 0);
    assert.equal(code.archetype, 'Utility Script');
    assert.equal(scan('UPDATE x SET creditLimit = ACCR_INT').bizScore, 30);
    assert.equal(scan('MOVE A TO B.\nPERFORM CATEGORY TO-DO.\nMOVE UPDATE TO C.').riskScore, 0);
});

test('One unprotected group makes the bubble porous', () => {
    const m = tool('bubble-kit');
    m.setAll('yes');
    m.runAnalysis();
    assert.equal(m.result.bubble, 'BUBBLE INTACT');
    m.protections.find(g => g.group === 'Squad protection').items.forEach(i => { i.value = 'no'; });
    m.runAnalysis();
    assert.equal(m.result.overall, 83);
    assert.equal(m.result.bubble, 'POROUS BUBBLE');
});

test('A data product with missing contract fields stays a draft', () => {
    const m = tool('data-product-canvas');
    Object.assign(m.inputs, {
        productName: 'Payments', domainOwner: 'Ops', consumers: 'Risk, Finance',
        schema: Array.from({ length: 8 }, (_, i) => 'field_' + i).join('\n'), qualityChecks: 'a\nb\nc\nd'
    });
    m.runMath();
    assert.equal(m.result.readinessLabel, 'READY TO PUBLISH');
    Object.assign(m.inputs, { productName: '', domainOwner: '', consumers: '' });
    m.runMath();
    assert(m.result.readiness >= 80);
    assert.equal(m.result.readinessLabel, 'DRAFT');
});

test('The flywheel names the gear with the lowest average', () => {
    const m = tool('adaptation-flywheel');
    const set = (gear, values) => Object.keys(m.gears[gear]).forEach((k, i) => { m.gears[gear][k] = values[i]; });
    set('sense', [5, 5, 5, 6]); set('decide', [5, 5, 5, 4]); set('execute', [8, 8, 8, 8]);
    assert.equal(run(m).bottleneck, 'decide');
    assert.equal(m.result.bottleneckScore, 4.75);
    for (const gear of ['sense', 'decide', 'execute']) set(gear, [7, 8, 7, 8]);
    assert.equal(run(m).rotationSpeed, 75);
    assert.equal(m.result.verdict, 'GOOD ROTATION');
});

test('Ticket terms match whole words, their endings and common compounds', () => {
    const m = tool('finops-auditor');
    const types = text => { m.input = text; m.analyze(); return plain(m.analysis.map(t => t.type)); };
    assert.deepEqual(types(m.input), ['CapEx', 'OpEx', 'OpEx', 'OpEx', 'CapEx']);
    assert.deepEqual(types('Renew SSL certificates\nSend monthly newsletter\nCheck the news feed\nDispatch cards'), Array(4).fill('Review'));
    assert.deepEqual(types('Building new modules\ncreateUser endpoint\nRebuild the ledger\nImplementation of payments'), Array(4).fill('CapEx'));
    assert.deepEqual(types('Bugfix for new login\nDebugging the feed\nHotfix\nPatched servers\nBUG_12'), Array(5).fill('OpEx'));
    assert.deepEqual(types('Debugged the payment feed\nQuickfix login page\nbuggy screen\nHotpatch gateway\nUnsupported browser message\nRetraining branch staff'), Array(6).fill('OpEx'));
    assert.deepEqual(types('Upscale database\nAutoscale the cluster\nPrelaunch checklist'), Array(3).fill('CapEx'));
    assert.deepEqual(types('Prefix the fields\nRetraining tellers on the new core platform'), Array(2).fill('Review'));
});

test('The bionic multiplier applies in full at its 80 percent adoption target', () => {
    const m = tool('bionic-economics');
    const r = run(m);
    assert.equal(r.equivalentCapacity, '9.0');
    assert.equal(r.productivityValueK, 540);
    assert.equal(r.verdict, 'STRONG BIONIC CASE');
    assert.equal(r.smallerSquadSize, 4);
    m.squad.engineers = 1;
    assert.equal(run(m).savingsIfShrinkK, 0);
});

test('Break-even uses the savings that remain after residual spreadsheet cost', () => {
    const m = tool('excel-factory-cost');
    m.runMath();
    assert.equal(m.result.breakEvenMonths, 3);
    m.inputs.automationCost = 1200000;
    m.runMath();
    assert.equal(m.result.breakEvenMonths, 14);
    assert(m.result.projection[0].savings < 0);
    // Later years save more than the first, so the month follows the three-year table.
    for (const [cost, month] of [[2000000, 21], [3000000, 30], [3400000, 33]]) {
        m.inputs.automationCost = cost;
        m.runMath();
        assert.equal(m.result.breakEvenMonths, month);
    }
});

test('Franchise weeks accept decimals and the cost line ends at the total investment', () => {
    const m = tool('franchise-scaler', { ChartHelpers: null });
    for (const [weeks, ramp, value] of [[4, 6, 25000], [1.9, 6, 25000], [4, 20, 3000], [8.8, 10, 27000], [2.1, 16.9, 34000]]) {
        Object.assign(m.inputs, { trainingTimePerTeam: weeks, productivityRamp: ramp, weeklyValuePerTeam: value });
        m.runMath();
        const { quarterData, totalCost, breakEvenQuarter, waves } = m.result;
        assert.equal(waves[0].trainingCost, Math.round(3 * weeks * 16000));
        assert(Math.abs(quarterData.at(-1).cost - totalCost) < 20, `${quarterData.at(-1).cost} vs ${totalCost}`);
        assert.equal(breakEvenQuarter, quarterData.findIndex(q => q.value >= q.cost) + 1);
        assert(waves.every(w => String(w.fullProductivityWeek).length < 7));
    }
});

test('Flow totals have no floating point tail', () => {
    const m = tool('flow-calc');
    m.steps = [{ id: 1, name: 'A', work: 0.1, wait: 0.1 }, { id: 2, name: 'B', work: 0.2, wait: 0.2 }];
    m.runMath();
    assert.deepEqual([m.metrics.totalWork, m.metrics.totalWait, m.metrics.totalLeadTime], [0.3, 0.3, 0.6]);
});

test('The AI roadmap targets the phase with the lowest multiplier', () => {
    const m = tool('ai-velocity');
    m.runMath();
    const slowest = [...m.result.phaseResults].sort((a, b) => a.multiplier - b.multiplier)[0];
    assert(m.generatePrompt().includes(`targeting ${slowest.name} (lowest multiplier: ${slowest.multiplier}x)`));
    m.phases.forEach(p => { p.aiAssistedHours = 0; });
    m.runMath();
    assert.doesNotThrow(() => m.generatePrompt());
});

test('Reset also clears the state that a reload would restore', () => {
    for (const [name, key] of [['jargon-builder', 'forge_jargon'], ['flywheel-builder', 'forge_flywheel']]) {
        const cleared = [];
        tool(name, { StorageHelpers: { clear: k => cleared.push(k) }, ChartHelpers: { unmount() {}, destroy() {} } }).reset();
        assert.deepEqual(cleared, [key]);
    }
});

test('A finished runbook keeps its kill roles and a hard stop serves no decisions', () => {
    const m = tool('ai-killswitch');
    m.runBuild();
    m.toggleKillRole('CEO');
    assert.deepEqual(plain(m.result.config.manualKillRoles), ['CRO', 'Head of Model Risk']);
    m.config.fallbackType = 'hard-stop';
    m.runBuild();
    const text = JSON.stringify([m.result.triggers, m.result.steps, m.result.controlPlane, m.result.regulatorTemplate]);
    assert.doesNotMatch(text, /served by hard-stop|serving 100%|fallback|auto-rollback/i);
    assert.match(text, /New decisions are refused/);
    assert(m.result.steps[3].d.includes('CEO'));
});

test('The geology prompt passes on each criticality rating', () => {
    const m = tool('geology-scanner');
    m.layers.forEach((l, i) => { l.criticality = i + 1; });
    m.runMath();
    const ratings = [...m.generatePrompt().matchAll(/Criticality: (\d+)\/10/g)].map(match => Number(match[1]));
    assert.deepEqual(ratings, plain(m.layers.map(l => l.criticality)));
});
