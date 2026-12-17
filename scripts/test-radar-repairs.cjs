const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function load(name, sandbox) {
    const file = path.resolve(__dirname, '../js/components', name + '.js');
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, {filename: file});
}
function component(name, window = {}) {
    const noop = () => {};
    let factory;
    load(name, {
        window,
        document: {addEventListener: (_,fn) => fn()},
        Alpine: {data: (_,fn) => {factory=fn;}, store: () => new Proxy({}, {get: () => noop})}
    });
    return Object.assign(factory(), {$nextTick: noop});
}

test('retyping monthly savings cannot concatenate currency strings or change the submitted inputs', () => {
    const c=component('shared/cfo-report');
    for (const savings of [45000, '45000']) {
        c.inputs.monthlyHardSavings=savings;
        c.calculate();
        assert.equal(c.results.endingBalance,388000);
        assert.equal(c.results.chartData[0],-463000);
        assert.equal(c.results.roi24,78);
        assert.equal(c.results.inputs.monthlyHardSavings,45000);
    }
    c.inputs.monthlyHardSavings='0';
    assert.equal(c.results.inputs.monthlyHardSavings,45000);
    Object.assign(c.inputs,{initialCost:'1000',monthlyCost:'0',teamSize:'0'});
    c.calculate();
    assert.equal(c.results.endingBalance,-1000);
    c.inputs.initialCost=0;
    c.calculate();
    assert.equal(c.results.verdict,'BREAK-EVEN');
    assert.equal(c.results.roi24,null);
    assert.doesNotMatch(c.generateCFOReport(),/null%|NaN|Infinity|initial dip|dependent on Soft|\$-0/);
    c.inputs.monthlyCost='';
    c.calculate();
    assert.equal(c.results,null);
});

test('sprint points and days must describe an actual sprint before a forecast is published', () => {
    const c=component('sims/sprint-health');
    for(const [field,value] of Object.entries(c.inputs)){
        c.inputs[field]='';
        c.calculate();
        assert.equal(c.analysis,null,field);
        c.inputs[field]=value;
    }
    for(const day of [-10,0,1.2,11,100]) {
        c.inputs.day=day;
        c.calculate();
        assert.equal(c.analysis,null);
    }
    c.inputs.day='10';
    c.calculate();
    assert.ok(c.analysis);
});

test('Sprint Check reports observed delivery before estimating health', () => {
    const c=component('sims/sprint-health');
    Object.assign(c.inputs,{day:10, plannedPts:40, addedPts:40, mood:7, blockers:1});
    for (const completedPts of [79,80,81]) {
        c.inputs.completedPts=completedPts;
        c.calculate();
        assert.equal(c.analysis.complete,completedPts>=80);
        assert.equal(c.analysis.completionRate,completedPts>=80 ? 100 : 99);
        const prompt=c.generateStandupPrompt();
        assert.doesNotMatch(prompt,/success probability/i);
        if (completedPts>=80) {
            assert.match(prompt,/80 of 80 points delivered. Scope doubled/);
            assert.match(prompt,/retrospective/i);
            assert.match(prompt,/sticky/i);
            assert.doesNotMatch(prompt,/carry.?over|cut |descope/i);
        }
        if (completedPts===81) assert.match(prompt,/1 additional point against/);
    }
    Object.assign(c.inputs,{completedPts:0,plannedPts:0,addedPts:0});
    c.calculate();
    assert.equal(c.analysis,null);
});

test('Cloud Bill Shock distinguishes a single edited figure from a reviewed scenario', () => {
    const review={personal:false,confirmed:false,spend:['currentMonthly'],reviewed:[]};
    const c=component('radar/cloud-bill-shock',{RunReview:{snapshot:()=>review}});
    c.spend.currentMonthly=500000;
    c.calculate();
    const prompt=c.generatePrompt();
    assert.equal(c.result.scenario,true);
    assert.equal(c.result.assumptions.length,10);
    assert.equal(c.result.assumedSpend.length,2);
    assert.match(prompt,/^Scenario preview/);
    assert.equal(prompt.match(/\(assumed\)/g).length,12);
    assert.match(prompt,/100\/100/);
    assert.doesNotMatch(prompt,/probability|halt new workloads|freeze new workloads/i);
    review.personal=review.confirmed=true;
    c.calculate();
    assert.equal(c.result.scenario,false);
    assert.doesNotMatch(c.generatePrompt(),/\(assumed\)/);
});

test('AI prompt actions open a review dialog before copying', () => {
    const html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
    assert.doesNotMatch(html,/@click="(?:\$data\.)?copyPrompt\(/);
    const actions=html.match(/<button[^>]*data-review-prompt[^>]*>/g);
    assert.ok(actions.length>=16);
    for (const action of actions) assert.match(action,/reviewAiPrompt\(/);
});

test('all propagation times required, inclusive 24h boundary, critical failures override average', () => {
    const c=component('radar/single-view-audit');
    c.applyPreset('realtime');
    c.setHours('death',c.silos[0],'');
    c.calculate();
    assert.equal(c.result,null);
    c.setHours('death',c.silos[0],'24');
    c.calculate();
    assert.equal(c.result.empathyScore,100);
    for(const silo of c.silos)c.setHours('death',silo,'168');
    c.calculate();
    assert.match(c.result.verdict,/CRITICAL/);
});

test('Realtime has no propagation delay, and a full hour is distinct from a partial hour', () => {
    const c=component('radar/single-view-audit');
    c.applyPreset('realtime');
    c.calculate();
    assert.ok(c.result.eventScores.every(e => e.avgHrs===0));
    assert.match(c.generatePrompt(),/Avg lag 0h \(instant\)/);
    c.setHours('death','mortgage','1');
    c.calculate();
    assert.match(c.generatePrompt(),/Avg lag <1h/);
    c.silos.forEach(s=>c.setHours('death',s,'1'));
    c.calculate();
    assert.match(c.generatePrompt(),/Avg lag 1h/);
});

test('growth starts at the observed share and never regresses with a higher rate', () => {
    const c=component('radar/margin-erosion');
    assert.equal(c.sCurve(90,.2,38,0),38);
    assert.equal(c.sCurve(90,0,38,5),38);
    assert.ok(c.sCurve(90,.4,38,5) > c.sCurve(90,.1,38,5));
    assert.ok(c.sCurve(90,.4,38,5) <= 90);
});

test('cloud growth and shutdown savings handle no baseline and a production-only portfolio', () => {
    const c=component('radar/cloud-bill-shock');
    Object.assign(c.spend,{currentMonthly:0,threeMoAgo:0,prodPct:100});
    assert.equal(c.momGrowth,0);
    c.spend.currentMonthly=100000;
    assert.equal(c.momGrowth,null);
    c.answers.shutdown=0;
    c.calculate();
    const prod=c.result.totalSavings;
    c.spend.prodPct=95;
    c.calculate();
    assert.ok(c.result.totalSavings > prod && c.result.totalSavings <= prod+5000);
});

test('Cloud FinOps prompts describe the scored answers until recalculation', () => {
    const c=component('radar/cloud-bill-shock');
    c.calculate();
    const before=c.generatePrompt();
    c.answers.tagging=4;
    c.spend.currentMonthly=77777;
    assert.equal(c.generatePrompt(),before);
    c.calculate();
    assert.notEqual(c.generatePrompt(),before);
    assert.ok(c.generatePrompt().includes(c.questions[0].scale[4]));
});

test('waste uses actual sprint cadence and no waiting is a zero cost', () => {
    const c=component('radar/gov-velocity-gap');
    c.inputs.approvalSteps.forEach(step=>{step.waitDays=0;});
    c.calculate();
    assert.equal(c.result.annualWasteCost,0);
    c.inputs.sprintDurationDays=7;
    c.calculate();
    assert.equal(c.result.sprintsPerYear,52);
    c.inputs.sprintDurationDays=14;
    c.calculate();
    assert.equal(c.result.sprintsPerYear,26);
});

test('paste normalization runs before the browser drops signs and separators', () => {
    let paste;
    load('shared/numeric-paste',{window:{},Event,document:{addEventListener:(name,cb,capture)=>{
        assert.equal(name,'paste');assert.equal(capture,true);paste=cb;
    }}});
    for(const [raw,expected] of [
        ['1250,50',1250.5],['١٢٥٠٫٥٠',1250.5],['۱۲۵۰٫۵۰',1250.5],['−2000',-2000],
        ['2 000,00',2000],['1,250.50',1250.5],['1,250',null],['123abc',null],['1.2.3',null]
    ]) {
        let prevented=false, invalid='',inputs=0;
        const field={value:'',validity:{valid:true},matches:()=>true,addEventListener(){},reportValidity(){},
            dispatchEvent:e=>{if(e.type==='input')inputs++;},setCustomValidity:m=>{invalid=m;}};
        paste({target:field,clipboardData:{getData:()=>raw},preventDefault(){prevented=true;}});
        assert.ok(prevented,raw);
        if(expected===null) {assert.ok(invalid);assert.equal(inputs,0);}
        else {assert.equal(Number(field.value),expected);assert.equal(inputs,1);}
    }
});

test('generated names stay distinct after deletion and duplicate names remain identifiable in ranked results', () => {
    const window={};
    load('radar/mobile-workflow',{window,document:{addEventListener(){}}});
    const rows=[{name:'New KPI 1'},{name:'NEW KPI 3'},{name:'New KPI 1'}];
    assert.equal(window.RadarRows.next(rows,'New KPI'),'New KPI 2');
    const copy=window.RadarRows.labeled(rows);
    assert.equal(copy[0].name,'New KPI 1 · Row 1');
    assert.equal(copy[2].name,'New KPI 1 · Row 3');
    assert.equal(rows[0].name,rows[2].name);
});

test('a stronger role fit cannot lose the positive verdict just by becoming more balanced', () => {
    const c=component('radar/agile-talent-radar');
    c.candidate.role='Risk SME';
    for (const key of Object.keys(c.scores)) c.scores[key]=4;
    let previous=0;
    for(const tech of [2,3,4]) {
        c.scores.tech=tech;
        c.runMath();
        assert.ok(c.result.roleFit>=previous);
        previous=c.result.roleFit;
        assert.match(c.result.verdict,/STRONG/);
    }
    for(const key of Object.keys(c.scores)) c.scores[key]=5;
    c.runMath();
    assert.equal(c.result.roleFit,100);
    assert.doesNotMatch(c.result.verdictDesc,/3\/5/);
});

test('lock-in briefs follow the assessed architecture and keep the submitted inputs', () => {
    const c=component('radar/ai-lockin');
    const layer=c.dims.find(d=>d.id==='abstraction');
    c.dims.find(d=>d.id==='vendorPct').score=5;
    for (const [score,label] of [[1,'production gateway'],[2,'internal SDK'],[5,'first workload to migrate']]) {
        c.primaryVendor='Provider A';
        c.spend.monthlyAI=1234;
        layer.score=score;
        c.calculate();
        const brief=c.generatePrompt();
        assert.ok(brief.includes(label));
        if (score<=2) {
            assert.match(brief,/provider-switch test/);
            assert.doesNotMatch(brief,/through the gateway FIRST|first workload to migrate|choose the abstraction architecture/i);
        }
        c.primaryVendor='Provider B';
        c.spend.monthlyAI=8888;
        layer.score=score===5?1:5;
        assert.equal(c.generatePrompt(),brief);
    }
});

test('Radar pauses review after editing and respects controls disabled for other reasons', () => {
    let mount, publish;
    const noop = () => {};
    const events = {};
    const action = disabled => ({
        disabled, dataset: {},
        hasAttribute(name) { return name === 'data-radar-stale' && 'radarStale' in this.dataset; }
    });
    const allowed = action(false), unavailable = action(true);
    const element = () => ({ setAttribute: noop, addEventListener: noop, append: noop });
    const run = element();
    const inputs = {
        hasAttribute: () => false,
        querySelector: () => run,
        addEventListener: (name, handler) => { events[name] = handler; }
    };
    const tool = {matches: () => false, querySelector: () => inputs};
    const panel = {
        closest: () => tool, prepend: noop, querySelector: () => null,
        querySelectorAll: selector => {
            assert.match(selector, /data-radar-export/);
            assert.match(selector, /tool-prompt-action/);
            return [allowed, unavailable];
        }
    };
    load('radar/mobile-workflow', {
        document: { addEventListener: (_, init) => init(), createElement: element },
        window: { matchMedia: () => ({}), RunReview: { mount: noop, draft: noop, present:noop } },
        Alpine: { directive: (name, fn) => { if (name === 'radar-results') mount = fn; } }
    });
    mount(panel, {}, {
        evaluateLater: () => callback => { publish = callback; },
        effect: fn => fn(), cleanup: noop
    });
    publish({score: 60});
    events.input({target: {closest: () => true}});
    assert.equal(allowed.disabled, false);
    events.change({target: {closest: () => null}});
    events.input({target: {closest: () => null}});
    assert.equal(allowed.disabled, true);
    publish({score: 75});
    assert.equal(allowed.disabled, false);
    assert.equal(unavailable.disabled, true);
});
