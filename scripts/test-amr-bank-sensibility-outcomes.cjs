'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const M=require('../js/mascot/amr-bank-model');
const {journalImpact}=require('../js/mascot/amr-bridge');
const source=file=>readFileSync(join(__dirname,'..','js',file+'.js'),'utf8');
const initial=M.initial(),base=M.preview(initial);

// Use the same readers and stored metric units as the app instead of
// approximating which direction an arbitrary 1–5 score should take.
function readers(){
    const factories={};
    const window={Alpine:{$data:m=>m,data:(key,f)=>{factories[key]=f;}},
        StorageHelpers:{save(){},load(){return [];}}};
    const env={window,Alpine:window.Alpine,document:{addEventListener:(_,fn)=>fn()}};
    for(const name of ['components/radar/data-swamp','components/forge/fintech-planner',
        'mascot/amr-outcomes-radar','mascot/amr-outcomes-forge','mascot/amr-comparisons','mascot/amr-coach','mascot/amr-bank-model'])
        vm.runInNewContext(source(name),env,{filename:name});
    const receipt=(id,m)=>{
        const result=window.AmrOutcomeReaders[id](m);
        const saved=window.AmrComparisons.snapshot(id,m,null,result);
        const {tone,metric}=JSON.parse(JSON.stringify(saved));
        return {tool:id,tone,metric,chapter:window.AmrCoach.chapterFor(id),caution:tone==='caution'};
    };
    return {window,factories,receipt};
}

test('Higher Swamp Detector quality cannot make debt worse in the browser or standalone bank',()=>{
    const {factories,window,receipt}=readers();
    const m=factories.dataSwampComponent();
    m.$nextTick=()=>{};
    const debt=[];
    for(const score of [1,2,3,4,5]){
        m.dimensions.forEach(d=>d.score=score);
        m.runAnalysis();
        const item=receipt('dataswamp',m);
        assert.equal(item.metric.value,m.result.swampIndex);
        assert.equal(item.metric.unit,'/5');
        assert.equal(window.AmrBankModel.signal(item).points,M.signal(item).points);
        debt.push(M.preview(initial,item).after[4]);
    }
    assert.deepEqual(debt,debt.slice().sort((a,b)=>b-a));
    assert(debt[0]>base.after[4]);
    assert.equal(debt[2],base.after[4]);
    assert(debt[3]<base.after[4]&&debt[4]<debt[3]);
});

test('Fintech Planner urgency at both extremes adds context and cannot buy completions',()=>{
    const {factories,receipt}=readers();
    const m=factories.fintechPlannerComponent();
    m.$nextTick=()=>{};
    for(const capability of [0,10]){
        Object.assign(m.inputs,{internalCapability:capability,urgency:10,strategicImportance:10});
        m.runMath();
        const item=receipt('fintechplan',m);
        assert.equal(item.metric.value,10-capability);
        const forecast=M.preview(initial,item);
        assert.deepEqual(forecast.after,base.after);
        assert.deepEqual(forecast.finances,base.finances);
        assert.deepEqual(forecast.ops,base.ops);
        assert.match(M.rationale(item),/Context only/);
    }
});

test('No tool earns a benefit for a caution, including a veto over an otherwise good score',()=>{
    const {window}=readers();
    const catalog=source('app').split('tools: {')[1].split('dashboardTools: [')[0];
    const tools=[...catalog.matchAll(/\{ id: '([^']+)', label: '/g)].map(m=>m[1]);
    assert.equal(tools.length,M.maxStudies);
    for(const tool of tools){
        const chapter=window.AmrCoach.chapterFor(tool);
        for(const value of [null,-20,0,1,5,50,100,100000]){
            const item={chapter,tool,caution:true,metric:value===null?null:{value,unit:'/100'}};
            const d=M.preview(initial,item);
            const msg=tool+' '+value;
            assert(d.after.every((v,i)=>i<3?v<=base.after[i]:v>=base.after[i]),msg);
            assert(d.ops.after.every((v,i)=>i===2?v<=base.ops.after[i]:v>=base.ops.after[i]),msg);
            assert(d.finances.net<=base.finances.net,msg);
        }
    }
    for(const item of [{tool:'simulator',chapter:9,metric:{value:0,unit:''}},{tool:'whatif',chapter:8,metric:null}]){
        item.caution=true;
        const d=M.preview(initial,item);
        assert(d.after[3]>base.after[3]);
        assert(d.ops.after[1]>base.ops.after[1]);
        const saved=M.restore(M.commit(initial,item,{},true)).history[0];
        const replay=M.preview({...saved,points:saved.before},saved.study);
        assert.deepEqual(replay.ops,d.ops);
        assert.deepEqual(replay.after,d.after);
    }
    const neutral=M.preview(initial,{chapter:8,tool:'whatif',tone:'neutral',metric:null});
    assert.deepEqual(neutral.after,base.after);
    assert.deepEqual(neutral.ops,base.ops);
});

test('Board answers use the visible tally with live and simulated votes distinguished',()=>{
    for(const n of [0,3,6]){
        const seats=Object.fromEntries(M.roles.map((role,i)=>[role,i<n]));
        const a=M.discuss(initial,null,seats,'ceo','Can we reach at least 4 yes votes?');
        assert.ok(a.response.includes(n+' of 6 in favor'));
        assert.ok(a.response.includes((n<4?'below':'above')+' 4 yes votes'));
        assert.doesNotMatch(a.response,/5 simulated yes/);
    }
    for(const seats of [{cfo:false,cto:true},{}]){
        const count=M.tally(base,seats).yes,live=Object.keys(seats).length;
        const a=M.discuss(initial,null,seats,'cro','How many yes votes?');
        assert.ok(a.response.includes(count+' of 6 in favor'));
        assert.ok(a.response.includes(live+' live votes'));
        assert.ok(a.response.includes(6-live+' simulated votes'));
        const actual=M.discuss(initial,null,seats,'ceo','How many live yes votes?');
        assert.ok(actual.response.includes('cast '+(live?1:0)+' of 6'));
    }
});

test('ballot sides, time periods, spending and incompatible units are resolved before comparison',()=>{
    const ask=q=>M.discuss(initial,null,{ceo:false,cfo:true},'ceo',q).response;
    assert.match(ask('Did 2 members vote against?'),/2 of 6 against.*equal to 2 no votes/);
    assert.match(ask('Did 2 members vote for the plan?'),/4 of 6 in favor.*above 2 yes votes/);
    assert.match(ask('How many members voted against?'),/2 of 6 against/);
    assert.match(ask('How many votes are live?'),/cast 2 of 6 votes/);
    assert.match(ask('How many simulated votes are against?'),/1 of 6 against/);
    assert.match(ask('How many votes do we have in total?'),/6 of 6 votes/);
    assert.match(ask('What is the remaining budget after project cost?'),/15 remaining budget credits/);
    assert.match(ask('What was the budget before project spending?'),/18 credits.*3 credits.*15 remaining/);
    assert.match(ask('How much of our budget will we spend?'),/3 project credits/);
    assert.match(ask('Can customer completion reach 60%?'),/61% completion.*above 60%/);
    for(const q of ['Is our completion rate above 60 accounts?','Are there 3.5 votes against?',
        'How many votes did we have last quarter?','How many accounts next year?']){
        assert.match(ask(q),/Which measure/,q);
        assert.doesNotMatch(ask(q),/below|above|projects/);
    }
});
test('Board measures have their own units and ambiguous thresholds ask for clarification',()=>{
    const ask=(text,topic)=>M.discuss(initial,null,{},'ceo',text,topic);
    const automation=ask('How much automation do we get?');
    assert.match(automation.response,/20 automation points/);
    assert.doesNotMatch(automation.response,/AI exposure/);
    assert.match(ask('AI exposure below 35?').response,/30 AI exposure.*below 35 AI exposure/);
    assert.match(ask('كم مقدار الأتمتة؟').response,/20 automation points/);
    assert.match(ask('How much remaining budget?').response,/15 remaining budget credits/);
    assert.match(ask('What are our operating costs?').response,/12 upkeep credits/);
    assert.match(ask('Can completion reach 50%?').response,/61% completion.*above 50% completion/);
    assert.match(ask('Can we reach 1,000 accounts?').response,/below 1000 completed accounts/);
    assert.match(ask('What else?',automation.topic).response,/automation points/);
    for(const q of ['Can we hold onboarding under 50?','Under 50?','Can we get 80% yes votes?',
        'Would delivery take under 5 days?','Can we get AI exposure and automation under 30?',
        'Could we do 50% conversion and 2 cost credits?']){
        const reply=ask(q,automation.topic);
        assert.match(reply.response,/Which measure/);
        assert.doesNotMatch(reply.response,/projects|above|below/);
    }
});

test('ballot synonyms, Arabic dual forms and contradictory units cannot invert an answer',()=>{
    const ask=q=>M.discuss(initial,null,{},'ceo',q).response;
    assert.match(ask('Did we get 1 negative vote?'),/1 of 6 against.*equal to 1 no vote\./);
    assert.match(ask('Are there more than 4 positive votes?'),/5 of 6 in favor.*above 4 yes votes/);
    assert.match(ask('How many people voted?'),/6 of 6 votes/);
    assert.match(ask('How many votes in favour and against?'),/5 in favor and 1 against/);
    assert.match(ask('كم عدد الأصوات المعارضة؟'),/1 من 6 ضد القرار/);
    assert.match(ask('هل لدينا صوتان ضد القرار؟'),/1 من 6 ضد القرار.*أقل من 2/);
    assert.match(ask('هل لدينا ٥ أصوات لصالح القرار؟'),/5 من 6 لصالح القرار.*يساوي 5/);
    for(const unit of ['USD','USD20','20GBP','20 USD','20 dollars','20 EUR','20 €','20 EGP','£20','20 million credits']) {
        assert.match(ask('Will we spend '+unit+'?'),/Which measure/);
    }
    for (const unit of ['accounts','people','customers','points','users','hours','credits','applicants']) {
        assert.match(ask('Is our completion rate above 60 '+unit+'?'),/Which measure/);
    }
    assert.match(ask('هل التكلفة أكثر من ٢٠ دولار؟'),/المقياس والوحدة/);
    assert.match(ask('هل نسبة الإكمال أعلى من ٦٠ شخص؟'),/المقياس والوحدة/);
    assert.match(ask('What if we spent 3 credits?'),/3 project credits/);
});

test('Journal replacement counts a changed reason as a replacement even with the same date and title',()=>{
    const entry=i=>({created:i,text:'Decision '+i,reason:'Initial'});
    const local={decisions:[entry(1),entry(2),entry(9)],practice:{1:{attempts:1},3:{attempts:2}}};
    const incoming={decisions:[1,2,3,4,5].map(entry),practice:{1:{attempts:1},2:{attempts:3}}};
    incoming.decisions[1].reason='Updated';
    assert.deepEqual(journalImpact(local,incoming),{
        decisions:{incoming:5,retained:1,overwritten:2},practice:{incoming:2,retained:1,overwritten:1}
    });
    assert.equal(journalImpact(local,{decisions:[],practice:{}}).decisions.overwritten,3);
    assert.equal(journalImpact(local,structuredClone(local)).decisions.overwritten,0);
});

test('An open office refreshes deleted records and clears both private surfaces immediately on unlink',()=>{
    // Exercise the Office handlers without a browser or its storage. Leave
    // closed nodes mounted so a hidden dialog cannot hide a stale reason.
    class Node extends EventTarget {
        children=[];dataset={};style={setProperty(){}};
        textContent='';
        append(...nodes){this.children.push(...nodes);}
        replaceChildren(...nodes){this.children=nodes;}
        querySelector(){return null;}
        querySelectorAll(){return [];}
        setAttribute(){}
        toggleAttribute(){}
        scrollIntoView(){}
        focus(){}
        showModal(){this.open=true;}
        close(){this.open=false;this.dispatchEvent(new Event('close'));}
        all(){return [this,...this.children.flatMap(node=>node.all())];}
    }
    const document=Object.assign(new EventTarget(),{body:new Node(),createElement:()=>new Node(),querySelector:()=>null});
    let decisions=[{text:'Personal note',reason:'Private reason'}];
    let results=[{snapshot:{caption:'Private result'}}];
    const window=Object.assign(new EventTarget(),{
        AmrCoach:{calendar:()=>[]},AmrArt:{has:()=>false,cancel(){}},
        AmrResultMemory:{all:()=>results},
        AmrAwareness:{review:()=>'',dailyBrief:()=>({date:'2026-12-12',decisions,results,positive:results,
            reviews:[],due:[],cautions:[],achievements:[]})}
    });
    vm.runInNewContext(source('mascot/amr-office'),{window,document,matchMedia:()=>new EventTarget(),clearTimeout,clearInterval,setInterval:()=>0});
    const text=()=>document.body.all().map(n=>n.textContent).join(' ');
    const dispatch=event=>window.dispatchEvent(new Event(event));
    window.AmrOffice.open(null,'desk');
    const dialog=document.body.children[0];
    const review=document.body.all().find(n=>n.children.some(c=>c.textContent==='Review today'));
    review.dispatchEvent(new Event('click'));
    assert.match(text(),/Private reason/);
    decisions=[];
    window.dispatchEvent(Object.assign(new Event('storage'),{key:'amr-decisions-v1/active-link'}));
    assert.doesNotMatch(text(),/Private reason/);
    assert.match(text(),/Private result/);
    decisions=[{text:'Another note',reason:'Another reason'}];
    dispatch('amr-guide-change');
    assert.match(text(),/Another reason/);
    dispatch('amr-sync-scope-change');
    assert.equal(dialog.open,false);
    assert.doesNotMatch(text(),/Another reason|Private result/);
    window.AmrOffice.open(null,'laptop');
    assert.match(text(),/Private result/);
    results=[];
    dispatch('amr-stored-results-change');
    assert.doesNotMatch(text(),/Private result/);
    results=[{snapshot:{caption:'Restored result'}}];
    dispatch('amr-result-memory-change');
    assert.match(text(),/Restored result/);
    dispatch('amr-sync-scope-change');
    assert.equal(dialog.open,false);
    assert.doesNotMatch(text(),/Restored result/);
});
