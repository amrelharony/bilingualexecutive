'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const guide=require('../js/mascot/amr-guide.js');
const source=path=>readFileSync(join(__dirname,'..',path),'utf8');
const index=source('js/app.js').split('tools: {')[1].split('dashboardTools: [')[0];
const tools=[...index.matchAll(/\{ id: '([^']+)', label: '([^']+)'/g)].map(([,id,label])=>({id,label}));
function coach(records=[]) {
    const window={Alpine:{$data:()=>({tools:{all:tools}})},AmrResultMemory:{all:()=>records}};
    runInNewContext(source('js/mascot/amr-coach.js'),{window,document:{querySelector:()=>({})}});
    return window.AmrCoach;
}
const receipt=(tool,tone,savedAt=3,taskKey='a')=>({snapshot:{tool,tone,caption:'Observation',kind:'result',taskKey},savedAt});

test('guide and teach intents accept chat requests without hijacking a regular question',()=>{
    for (const [message,mode] of [
        ['Show me how to reduce customer onboarding friction','guide'],
        ['Any contradictions?','guide'],['Can I teach Amr about ROI?','teach'],
        ['Show your math','numbers'],['Review my decisions','decisions'],['My leadership style','profile'],
        ['What is a journey? ',null],['Define demographics',null]
    ]) assert.equal(guide.intent(message),mode,message);
});
test('every tool gets a chapter, an exercise and a related tool, including simulations',()=>{
    const api=coach();
    assert.ok(tools.length>=150);
    for (const {id} of tools) {
        const {id:chosen,track,steps}=api.guidance({tool:id});
        assert.equal(chosen,id);
        assert.equal(api.chapterFor(id),track.chapter);
        assert.ok(guide.lessons[track.chapter-1],id);
        assert.ok(steps.length && steps.every(s=>s.tool!==id && tools.some(t=>t.id===s.tool)),id);
    }
    assert.equal(api.guidance({tool:'roi'},'Show me how to reduce onboarding friction').id,'mysteryshop');
    assert.equal(api.guidance({tool:'mysteryshop'},'Explain my ROI').id,'roi');
});
test('guide flags mixed evidence only on relevant runs and never uses a preview as evidence',()=>{
    const api=coach([receipt('mysteryshop','caution'),receipt('roi','positive')]);
    const mixed=api.guidance({tool:'mysteryshop'}).link;
    assert.ok(mixed.mixed && mixed.evidence.length===2 && mixed.caveat);
    assert.equal(api.guidance({tool:'mysteryshop',outcome:{tool:'mysteryshop',caption:'Demo',preview:true}}).link,null);
    assert.equal(api.guidance({tool:'talent'}).link,null);
    assert.ok(api.guidance({tool:'talent'},'Do I have conflicting results?').link.mixed);
});
test('a review follows only a newer run of the same task or an explicit review date',()=>{
    const item={created:10,baseline:8,due:'2027-01-03',taskKey:'abc',tool:'roi'};
    const inputs=[receipt('roi','neutral',9,'abc'),receipt('roi','neutral',11,'other'),
        receipt('expgap','neutral',13,'abc'),{...receipt('roi','positive',14,'abc'),preview:true}];
    assert.equal(guide.review(item,inputs,'2027-01-02').due,false);
    assert.equal(guide.review(item,inputs,'2027-01-03').due,true);
    inputs.push(receipt('roi','caution',15,'abc'));
    inputs.at(-1).snapshot.metric={label:'Return',unit:'%',value:15};
    inputs.at(-1).trend=[{savedAt:8,metric:{label:'Return',unit:'%',value:10}}];
    assert.equal(guide.review(item,inputs,'2027-01-02').change,'Return 10% → 15%');
    assert.equal(guide.review(item,inputs,'2027-01-02').latest.savedAt,15);
    assert.equal(guide.review({...item,closed:16},inputs,'2027-01-04').due,false);
});
test('practice levels use clear criteria, ease after two misses and store no answer',()=>{
    const response='I would remove one step if customer drop off exceeds 10% and review the result next week.';
    const result=guide.mark(1,response,2);
    assert.equal(result.missing,-1);
    let summary=guide.progression(null,result.matches);
    assert.equal(summary.level,1);
    assert.ok(!JSON.stringify(summary).includes('customer'));
    const missing=guide.mark(2,'Nothing to add.',1);
    assert.equal(missing.missing,0);
    summary=guide.progression(summary,missing.matches);
    assert.equal(summary.level,1);
    assert.equal(guide.progression(summary,missing.matches).level,0);
});
test('live demonstrations use the isolated calculators, explain real values, and never save',async()=>{
    const {instrument}=await import('./amr-scenario-bundle.mjs');
    const files=JSON.parse(source('scripts/js-bundle.manifest.json')).map(path=>({path,code:source(path)}));
    const all=instrument(files,source('index.html'));
    const blocked=()=>assert.fail('Unexpected call to a live service');
    const env={window:{fetch:blocked,StorageHelpers:{save:blocked,load:blocked}},document:{addEventListener(){}},
        localStorage:{setItem:blocked,getItem:blocked},fetch:blocked,setTimeout:blocked};
    for (const file of all) {
        if (file.path.endsWith('amr-scenario-models.js') || file.code.includes('AmrScenarioModels.register("')) runInNewContext(file.code,env);
    }
    const models=env.window.AmrScenarioModels;
    const shop=models.create('mysteryshop');
    assert.match(guide.explain(shop).join('\n'),/6 ÷ 2 ≈ 3×/);
    assert.equal(shop.trial(0,4).metrics[0].value,2);
    assert.equal(shop.fields[0].start,6);
    let original;
    runInNewContext(source('js/components/forge/mystery-shop.js'),{
        Alpine:{data:(_,create)=>{original=create();}},document:{addEventListener:(_,run)=>run()}
    });
    Object.assign(original.own,{clicks:7,screens:2,fields:3,timeMin:4,friction:['a']});
    Object.assign(original.rival,{clicks:5,screens:1,fields:0,timeMin:1.5,friction:[]});
    const live=JSON.stringify(original);
    const result=guide.explain(models.create('mysteryshop',original)).join('\n');
    assert.match(result,/28.5 ÷ 10 ≈ 2.85×/);
    assert.equal(JSON.stringify(original),live);
    const roi=models.sample('roi');
    for (const id of models.tools) {
        const model=models.sample(id);
        assert.ok(model,id);
        assert.ok(!/NaN|undefined|\[object Object\]/.test(guide.explain(model).join(' ')),id);
    }
    assert.match(guide.explain(roi).join('\n'),/205,000/);
    assert.equal(guide.explain(roi).length,4);
});
