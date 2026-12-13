const {test} = require('node:test');
const assert = require('node:assert/strict');
const {runInNewContext} = require('node:vm');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

function fixture(file) {
    const events = [], window = {};
    let tool;
    const Alpine = {
        data: (_, make) => { tool = make(); },
        store: () => ({
            trackCalculation: name => events.push(name),
            trackToolUse() {},
        })
    };
    const context = { Alpine, window, _toast() {}, document:{addEventListener: (_, callback) => callback()} };
    for (const source of ['components/' + file, 'mascot/amr-tool-choreography']) {
        runInNewContext(readFileSync(join(__dirname, '../js', source + '.js'),'utf8'), context, {filename: source});
    }
    return {tool, events, motion:window.AmrToolChoreography};
}

test('Pilot ROI requires a visible task name and shows a nonzero shortfall even below a cent', () => {
    const {tool, events} = fixture('forge/lighthouse-roi');
    tool.inputs.name = '   ';
    tool.calculate();
    assert.equal(tool.results, null);
    assert.equal(events.length, 0);
    Object.assign(tool.inputs, {name:'  Onboarding  ', cost_avoided:204999.999});
    tool.calculate();
    assert.equal(tool.results.projectName, 'Onboarding');
    assert.match(tool.results.nextStep, /\$0\.001\./);
    assert.equal(tool.formatMoney(tool.results.netProfit1Year), '-$0.001');
    assert.equal(events.length, 1);
});

test('Pilot ROI props agree with the verdict at parity and around a 12-month payback', () => {
    const {tool, motion} = fixture('forge/lighthouse-roi');
    tool.inputs.name = 'Pilot';
    function props() {
        tool.calculate();
        const stage = motion.details('roi', tool);
        return Object.fromEntries(stage.scene.map(({beat})=>[beat.icon, beat.side]));
    }
    tool.inputs.cost_avoided = 204500;
    assert.equal(props().clock, 'right');
    assert.equal(tool.results.paybackMonths, 12);
    assert.match(tool.results.payback, /just over 12/);
    tool.inputs.cost_avoided = 205500;
    assert.equal(props().clock, 'center');
    assert.match(tool.results.payback, /just under 12/);
    Object.assign(tool.inputs, {duration_weeks:1, squad_cost_per_week:0.1, software_cost:0.2, cost_avoided:0.3});
    assert.equal(props().scale, 'center');
    assert.equal(tool.results.netProfit1Year, 0);
    const {annualValue,totalInvestment,paybackMonths} = tool.results;
    const preview = motion.details('roi',{results:{annualValue,totalInvestment,paybackMonths}});
    assert.equal(preview.scene.find(s=>s.beat.icon==='scale').beat.side, 'center');
});

test('What-if preserves the sign and change when a one-dollar adjustment reaches break-even', () => {
    const {format, movement} = require('../js/mascot/amr-scenarios.js');
    const loss = -100 / 205000;
    assert.equal(format(loss,'%'), '-0.000488%');
    assert.equal(format(-loss,'%'), '0.000488%');
    assert.equal(format(-.0001,'$'), '−$0.0001');
    assert.equal(format(0,'%'), '0%');
    assert.equal(format(null,'%'), 'N/A');
    assert.equal(movement(loss,0,'%'), '+0.000488 pts');
    assert.equal(movement(0,loss,'%'), '−0.000488 pts');
    assert.equal(movement(0,-loss,'%'), '+0.000488 pts');
    assert.equal(movement(0,null,'%'), '');
    assert.equal(movement(3,3,'/100'), 'No change');
    assert.equal(movement(3,4,'/100'), '+1');
    assert.equal(movement(7.5,5,'$M'), '−$2.5M');
});

test('Working Software explains a final-quarter fix without contradicting the winning result', () => {
    const {tool} = fixture('sims/working-software');
    tool.start();
    for (let i=0; i<8; i++) {
        tool.applyApproach('demo');
        assert.equal(tool.currentReview.surfaced, true);
        assert.doesNotMatch(tool.currentReview.reveal.text, /unusable/i);
        assert.match(tool.currentReview.reveal.text, /\bfix(ed)?\b/i);
        tool.nextQuarter();
    }
    assert.equal(tool.outcome.verdictKey, 'WORKING_PRODUCT');
    tool.replay();
    tool.applyApproach('docs');
    assert.doesNotMatch(tool.currentReview.reveal.text, /\bfix(ed)?\b/i);
});

test('National Rails describes the measured result even if the player never chose minimal compliance', () => {
    const {tool} = fixture('sims/national-rails');
    tool.start();
    for (const id of ['embrace', 'differentiate', 'lock-down', 'hold-fees']) tool.applyChoice(id);
    assert.equal(tool.outcome.verdictKey,'POST_OFFICE');
    assert.doesNotMatch(tool.outcome.desc,/complied minimally/i);
    assert.match(tool.outcome.desc,/adoption 0%/i);
    assert.match(tool.outcome.desc,/claim 0\/100/i);
});
