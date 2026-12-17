'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const tutor=require('../js/mascot/amr-tutor.js');
const guide=require('../js/mascot/amr-guide.js');
const source=path=>readFileSync(join(__dirname,'..',path),'utf8');
const receipt=(tool,kind='result')=>({tool,kind,caption:'Current result',savedAt:2,runId:'b',taskKey:'same'});
const ids=[...source('js/app.js').split('tools: {')[1].split('dashboardTools: [')[0]
    .matchAll(/\{ id: '([^']+)', label: '([^']+)'/g)].map(m=>m[1]);

test('empty lookup results offer recovery without claiming a match',()=>{
    const id='translator', r=receipt(id,'lookup');
    const review=caption=>tutor.diagnose({id,receipt:{...r,caption}}).title;
    assert.equal(review('No matching translations. I found 1 board example.'),'Try another search');
    assert.equal(review('Cloud OPEX'),'Review your match');
});

// Exercise the same compiled, isolated factories served to the application.
let ready;
async function isolated() {
    if (ready) return ready;
    const {instrument}=await import('./amr-scenario-bundle.mjs');
    const files=JSON.parse(source('scripts/js-bundle.manifest.json')).map(path=>({path,code:source(path)}));
    const compiled=instrument(files,source('index.html'));
    const blocked=()=>{throw Error('Tutor contacted an external service');};
    const window={Alpine:{$data:()=>({})},fetch:blocked,StorageHelpers:{load:blocked,save:blocked}};
    const env={window,document:{querySelector:()=>null,addEventListener(){}},fetch:blocked,setTimeout:blocked,setInterval:blocked};
    for (const file of compiled) {
        if (file.path.endsWith('amr-scenario-models.js') || file.code.includes('AmrScenarioModels.register("')) {
            runInNewContext(file.code,env);
        }
    }
    runInNewContext(source('js/mascot/amr-coach.js'),env);
    ready=window;
    return window;
}
test('All 163 tools have field guidance and a review. Every trial replays the actual model without changing its baseline',async t=>{
    const w=await isolated(),models=w.AmrScenarioModels;
    assert.equal(ids.length,163);
    const field={id:'',type:'text',getAttribute:()=>null,matches:()=>false};
    let runs=0,trials=0;
    for (const id of ids) {
        const lesson=w.AmrCoach.exercise(id);
        assert.ok(lesson?.question,id);
        const hint=tutor.hint(id,field,lesson,guide.rules[id],'mentor','beginner');
        assert.ok(hint.length>12,id);
        const model=models.sample(id);
        const before=JSON.stringify(model?.before);
        const review=tutor.diagnose({id,model,receipt:receipt(id,lesson.rehearsal?'decision':'result'),lesson});
        assert.ok(review?.title && review.detail,id);
        assert.doesNotMatch(review.detail,/\b(?:NaN|undefined|null)\b/,id);
        if (!model) continue;
        runs++;
        assert.equal(JSON.stringify(model.before),before,id);
        if (review.trial) {
            const {index,value,metric,from,to}=review.trial;
            assert.deepEqual(model.before.metrics[metric],from,id);
            assert.deepEqual(model.trial(index,value).metrics[metric],to,id);
            trials++;
        }
    }
    assert.equal(runs,models.tools.length);
    assert.ok(trials>60);
    t.diagnostic(runs+' isolated models and '+trials+' measurable trials using the default examples');
});
test('A weighted journey comparison identifies real differences, handles parity and refuses stale mismatches',async()=>{
    const id='mysteryshop',model=(await isolated()).AmrScenarioModels.sample(id);
    const {ownScore,rivalScore}=model.before.stage.result;
    const state={own:{clicks:6,friction:[]},rival:{clicks:2,friction:[]},metrics:[{key:'clicks',label:'Clicks',weight:1}],
        result:{ownScore,rivalScore,delta:ownScore-rivalScore}};
    const diagnose=()=>tutor.diagnose({id,state,model,receipt:receipt(id)});
    assert.match(diagnose().detail,/Clicks · 4 × 1 = 4/);
    state.own.clicks=99;
    assert.doesNotMatch(diagnose().detail,/Clicks · 97/);
    state.own.clicks=2;
    state.result={ownScore:2,rivalScore:2,delta:0};
    const paired={before:{stage:{result:state.result}}};
    assert.match(tutor.diagnose({id,state,model:paired,receipt:receipt(id)}).title,/Equal/);
});
test('ROI sensitivity compares the same 10% change. Swamp tests one dimension at a time. Immunity separates the threat gap from urgency',async()=>{
    const models=(await isolated()).AmrScenarioModels;
    const check=(id,state)=>tutor.diagnose({id,state,model:models.sample(id),receipt:receipt(id)});
    const roi=check('roi');
    assert.match(roi.title,/ROI/);
    assert.ok(Math.abs(roi.trial.value/roi.trial.field.start-1.1)<1e-9);
    const swamp=check('dataswamp');
    assert.match(swamp.trial.field.path,/^dimensions\.\d+\.score$/);
    assert.equal(swamp.trial.value,swamp.trial.field.start+1);
    const state={result:{immunityScore:models.sample('fintechimmune').before.metrics[0].value,mapped:[
        {threatLevel:7,capability:3},{threatLevel:8,capability:4},{threatLevel:6,capability:2},
        {threatLevel:5,capability:5},{threatLevel:4,capability:2}
    ]}};
    assert.match(check('fintechimmune',state).detail,/3 competitors share this gap/);
});
test('Comparisons require a matching task, unit, run and metric. Simulations use committed consequences only',()=>{
    const id='workingsoftware',r=receipt(id,'decision');
    const now={value:43,label:'Progress',unit:'%'},prev={...now,value:42};
    const record={snapshot:{tool:id,taskKey:'same',metric:now},savedAt:2,runId:'b',trend:[{savedAt:1,metric:prev}]};
    assert.equal(tutor.priorReading(record,r).change,'+1 percentage points');
    for (const override of [{preview:true},{historical:true},{taskKey:'other'},{runId:'different'},{savedAt:3},{tool:'other'}]) {
        assert.equal(tutor.priorReading(record,{...r,...override}),undefined);
    }
    prev.unit='/100';
    assert.equal(tutor.priorReading(record,r),undefined);
    const result=tutor.diagnose({id,receipt:r,model:{get fields(){throw Error('Previewed a future answer');}},
        decision:'Quality 52 → 55',tip:'Check working software.'});
    assert.match(result.detail,/Quality 52 → 55/);
    assert.equal(tutor.diagnose({id,receipt:{...r,preview:true}}),null);
    assert.equal(tutor.diagnose({id,receipt:{...r,historical:true}}),null);
});
test('A repeated field binds to the exact row. Short hints never read the user’s text or a dynamic label',()=>{
    const model={fields:[{path:'items.1.score'},{path:'items.0.score'}]};
    assert.equal(tutor.fieldMatch(model,'item.score',(list,k,alias)=>list==='items' && k==='0' && alias==='item'),1);
    assert.equal(tutor.fieldMatch(model,'item.score',()=>false),undefined);
    const field={id:'shop-rival-clicks',type:'number',min:'0',get value(){throw Error('read private value');},
        hasAttribute:key=>key===':aria-label',matches:()=>false,getAttribute:key=>{if(key==='aria-label')throw Error('read personal label');}};
    assert.equal(tutor.fieldTitle(field,0),'Clicks');
    assert.match(tutor.hint('mysteryshop',field),/one point/);
    assert.match(tutor.hint('mysteryshop',field,null,null,'mentor','beginner',false),/one real example/);
});
