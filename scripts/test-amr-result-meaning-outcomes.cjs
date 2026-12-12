const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { join } = require('node:path');
const { readFileSync } = require('node:fs');

// Run the Alpine models, decision review, receipt and gesture code together.
// JSON round trips mirror a second visit with only the saved measures available.
function model(tool, file, component) {
    const data = {};
    const Alpine = {
        data:(name,create)=>data[name]=create, directive(){}, $data:p=>p.model,
        store:()=>({trackToolUse(){},trackCalculation(){}})
    };
    const window = {Alpine};
    const context = {window,Alpine,setTimeout:f=>f(),document:{addEventListener:(_,f)=>f()}};
    for (const name of ['mascot/amr-comparisons','mascot/amr-outcomes-forge','mascot/amr-outcomes-sims',
        'mascot/amr-tool-choreography','components/sims/decision-review','components/'+file]) {
        vm.runInNewContext(readFileSync(join(__dirname,'../js',name+'.js'),'utf8'),context,{filename:name});
    }
    const m=data[component]();
    m.$nextTick=()=>{};
    const panel={model:m,querySelector:()=>null,querySelectorAll:()=>[{getClientRects:()=>[1]}]};
    const motion=window.AmrToolChoreography;
    function receipt() {
        const outcome=window.AmrOutcomeReaders[tool](panel);
        const result=window.AmrComparisons.snapshot(tool,panel,null,outcome);
        return JSON.parse(JSON.stringify(result));
    }
    function reaction(now,before) {
        const comparison=window.AmrComparisons.compare(before,now);
        const phase=motion.compare(now,before);
        const plan=motion.plan({...now,comparison,phase},'tool-result');
        return {phase,comparison,approval:plan.order.includes(4)};
    }
    return {m,receipt,reaction,phase:motion.compare};
}

test('Pilot ROI follows the sign of net benefits even close to parity',()=>{
    const {m,receipt,reaction}=model('roi','forge/lighthouse-roi','lighthouseRoiComponent');
    m.inputs.name='Pilot';
    function calculate(annual) {
        m.inputs.cost_avoided=annual;
        m.calculate();
        return receipt();
    }
    for (const net of [-500,-1,0,1,500]) {
        const r=calculate(205000+net);
        assert.equal(r.metric.value,net/205000*100);
        assert.equal(r.tone,net<0?'caution':net===0?'neutral':'positive');
        assert.equal(reaction(r).approval,net>0);
        assert.doesNotMatch(r.caption,/-0%/);
        assert.doesNotMatch(m.results.roiText,/-0%/);
        if (net<0) {
            assert.match(r.caption,/just over 12/);
            assert.match(r.nextStep,/shortfall/);
        } else if (net===0) {
            assert.match(r.caption,/Break-even/);
            assert.match(r.nextStep,/break-even/);
        } else assert.match(r.caption,/just under 12/);
    }
    const loss=calculate(204999),even=calculate(205000),gain=calculate(205001);
    assert.equal(reaction(even,loss).phase,'changed');
    assert.equal(reaction(even,gain).phase,'worse');
    assert.equal(reaction(gain,loss).phase,'improved');
    assert.match(reaction(gain,loss).comparison.summary,/-0\.000488% to 0\.000488%/);
    assert.match(calculate(1e8).caption,/under 0\.1 mo/);
    Object.assign(m.inputs,{duration_weeks:1,squad_cost_per_week:0.1,software_cost:0.2});
    assert.equal(calculate(0.3).tone,'neutral');
    Object.assign(m.inputs,{squad_cost_per_week:0,software_cost:0});
    assert.equal(calculate(10).metric,null);
});

test('Two-in-a-Box bounds both scores and explains conflicting movement without praise',()=>{
    const {m,receipt,reaction}=model('twoinbox','forge/two-in-box','twoInBoxComponent');
    const calculate=()=>{m.calculate();return receipt();};
    const initial=calculate();
    m.bizCandidate.techLiteracy=10;
    const middle=calculate();
    m.techCandidate.p_l_ownership=10;
    const last=calculate();
    assert.deepEqual([initial,middle,last].map(r=>[r.measures[0].value,r.metric.value]),[[100,40],[99,65],[71,100]]);
    for (const [from,to] of [[initial,middle],[middle,last],[last,initial]]) {
        const {phase,comparison,approval}=reaction(to,from);
        assert.equal(phase,'changed');
        assert.equal(comparison.tradeoff,true);
        assert.equal(approval,false);
        assert.match(comparison.cue,/Trade-off .*Swap .*Pair /);
        assert.match(comparison.summary,/KPI swap readiness .* while pair strength /);
    }
    assert.match(reaction(middle,initial).comparison.summary,/40\/100 to 65\/100 while pair strength fell from 100\/100 to 99\/100/);
    assert.equal(reaction(middle,{...initial,measures:[]}).phase,'changed');
    Object.assign(m.bizCandidate,{customerEmpathy:1,p_l_ownership:1,riskAppetite:1});
    Object.assign(m.techCandidate,{techLiteracy:1,riskAppetite:10});
    const low=calculate();
    assert.equal(low.measures[0].value,0);
    assert.equal(low.tone,'caution');
    assert.equal(reaction(last,low).phase,'improved');
});

test('Working Software keeps every score in range and reaches all three endings in 6,561 paths',()=>{
    const {m,receipt}=model('workingsoftware','sims/working-software','workingSoftwareSimComponent');
    const counts={};
    const tones={WORKING_PRODUCT:'positive',WATERMELON:'caution',PARTIAL:'neutral'};
    for(let seed=0;seed<3**8;seed++) {
        m.start();
        let n=seed,demos=0,found=0;
        for(let q=0;q<8;q++) {
            const id=m.reviewApproaches[n%3].id;
            if(id==='demo') demos++;
            if(m.events[q].surfaceableBy.includes(id)) found++;
            m.applyApproach(id);
            assert.ok(m.state.qualityScore>=0 && m.state.qualityScore<=100);
            n=Math.floor(n/3);
            m.nextQuarter();
        }
        const key=m.outcome.verdictKey;
        counts[key]=(counts[key]||0)+1;
        const r=receipt();
        assert.equal(r.tone,tones[key]);
        assert.equal(r.metric.value,m.state.visiblePct-m.state.actualPct);
        assert.equal(m.outcome.demoCount,demos);
        assert.equal(m.outcome.surfacedCount,found);
        assert.ok(r.nextStep.startsWith(demos+' live demo'));
        assert.equal(key==='WORKING_PRODUCT',demos>=7);
        if(demos===8) {
            assert.equal(m.state.actualPct,79);
            assert.equal(m.state.qualityScore,100);
            assert.doesNotMatch(r.nextStep,/mixed|report-only/i);
        }
    }
    assert.deepEqual(counts,{WATERMELON:6376,PARTIAL:168,WORKING_PRODUCT:17});
    m.start();
    for(let q=0;q<25;q++) m.callVendorCEO();
    m.engageLawyers();
    assert.equal(m.state.qualityScore,100);
    assert.equal(m.state.vendorTrust,0);
});

test('National Rails ranks verdicts before adoption across 65,536 ordered comparisons',()=>{
    const {m,receipt,reaction,phase}=model('national-rails','sims/national-rails','nationalRailsComponent');
    const all=[];
    for(let seed=0;seed<256;seed++) {
        m.start();
        let n=seed;
        for(let q=0;q<4;q++) {
            const options=m.currentDecision.choices;
            m.applyChoice(options[n%options.length].id);
            n=Math.floor(n/options.length);
        }
        const r=receipt();
        assert.equal(r.metric.value,m.state.customerAdoption);
        assert.equal(r.measures[0].value,m.state.defaultChannelClaim);
        assert.deepEqual(r.measures.map(x=>x.label),['Default-channel claim','API readiness','Fee revenue']);
        assert.equal(r.tone==='positive',m.state.customerAdoption>=25 && m.state.defaultChannelClaim>=60);
        all.push(r);
    }
    let competitive=0,burned=0;
    const rank={positive:2,neutral:1,caution:0};
    for(const before of all) for(const after of all) {
        const movement=phase(after,before);
        const verdict=rank[after.tone]-rank[before.tone];
        if(verdict) assert.equal(movement,verdict>0?'improved':'worse');
        const adoption=after.metric.value-before.metric.value;
        const claim=after.measures[0].value-before.measures[0].value;
        if (!verdict && adoption*claim<0) assert.equal(movement,'changed');
        if(before.tone==='positive' && verdict<0 && adoption>0) {
            if(after.tone==='neutral') competitive++; else burned++;
            const {comparison,approval}=reaction(after,before);
            assert.equal(comparison.tradeoff,true);
            assert.equal(approval,false);
            assert.match(comparison.summary,/Customer adoption rose .* while default-channel claim fell .*verdict changed/);
            assert.match(comparison.cue,/Adoption .*Claim /);
        }
    }
    assert.equal(competitive,227);
    assert.equal(burned,40);
});
