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

test('Teach uses only the live calculation’s matching receipt, including before a reload',()=>{
    const run=(task,runId,value,savedAt=3)=>({
        ...receipt('capex','neutral',savedAt,task),runId,
        snapshot:{...receipt('capex','neutral',savedAt,task).snapshot,
            metric:{label:'CapEx share',value,unit:'%'}}
    });
    const api=coach([run('b','second',90,4),run('a','first',50)]);
    const outcome={tool:'capex',caption:'Observation',savedAt:3,taskKey:'a',runId:'first'};
    const evidence=overrides=>api.guidance({tool:'capex',outcome:{...outcome,...overrides}}).focus.snapshot.metric;
    const metric=evidence({});
    assert.equal(metric.value,50);
    const claim='I would test one approval because control adds 2 days.';
    assert.match(guide.mark(5,'My CapEx share is 80%. '+claim,0,metric).concern,/50%/);
    assert.equal(guide.mark(5,'My CapEx share is 50%. '+claim,0,metric).concern,'');
    assert.equal(guide.mark(5,'My target CapEx share is 80%. '+claim,0,metric).concern,'');
    for(const mismatch of [{runId:'old'},{taskKey:'b'},{savedAt:4},{preview:true},{recallScope:'tool'}]){
        assert.equal(evidence(mismatch),undefined);
    }
});

test('an elapsed duration does not count as a scheduled review',()=>{
    const count=text=>guide.mark(5,text,2).matches[4];
    const line='I would test one approval because the cost of control includes 2 days of waiting.';
    for (const text of [line,'The review already costs our team 2 days.',
        'I will test one approval tomorrow.','We will not review next week.',
        'We will review the cost. Friday is a holiday.','فريق العمليات ينتظر يومين بسبب الموافقات.']) {
        assert.equal(count(text),false,text);
    }
    for (const text of [line+' Our operations team will review every Friday.',
        'We will check the result in two weeks.','Tomorrow the owner will follow up.',
        'سيراجع فريق العمليات القرار غدا.']) {
        assert.equal(count(text),true,text);
    }
});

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
test('all catalog entries have a distinct coaching question and a named cross-check in another tool',()=>{
    const advisor=coach(),questions=new Set();
    const models=require('../js/mascot/amr-scenario-models.js');
    for(const {id} of tools) {
        const lesson=advisor.exercise(id);
        assert.ok(lesson?.question.endsWith('?'),id);
        assert.ok(lesson.test.length>18,id);
        assert.notEqual(lesson.tool,id);
        assert.ok(tools.some(t=>t.id===lesson.tool),id);
        assert.equal(Boolean(lesson.rehearsal),!models.tools.includes(id),id);
        assert.ok(advisor.guidance({tool:id}).steps.some(s=>s.tool===lesson.tool && s.reason===lesson.test),id);
        questions.add(lesson.question);
    }
    assert.equal(questions.size,tools.length);
});
test('guide flags mixed evidence only on relevant runs and never uses a preview as evidence',()=>{
    const api=coach([receipt('mysteryshop','caution'),receipt('roi','positive')]);
    const mixed=api.guidance({tool:'mysteryshop'}).link;
    assert.ok(mixed.pending && mixed.evidence.length===2 && !mixed.caveat && !mixed.mixed);
    const confirmed=api.confirmComparison(mixed.evidence);
    assert.ok(confirmed.mixed && confirmed.caveat);
    assert.equal(api.guidance({tool:'mysteryshop',outcome:{tool:'mysteryshop',caption:'Demo',preview:true}}).link,null);
    assert.equal(api.guidance({tool:'talent'}).link,null);
    assert.ok(api.guidance({tool:'talent'},'Do I have conflicting results?').link.pending);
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
test('paired English and Arabic teaching answers cover the same five checks',()=>{
    const en='I would remove one form field because 20% of customers abandon this step. If complaints increase, our team will stop tomorrow.';
    const ar='سأحذف حقلاً واحداً من النموذج لأن ٢٠٪ من العملاء يتركون هذه الخطوة. إذا زادت الشكاوى، فسيوقف فريقنا التغيير غداً.';
    const a=guide.mark(1,en,2),b=guide.mark(1,ar,2);
    assert.equal(a.missing,-1);
    assert.deepEqual(b.matches,a.matches);
    assert.equal(b.unsupported,false);
    assert.equal(guide.mark(1,'لن أحذف حقلاً من النموذج حتى لو انسحب ٢٠٪ من العملاء.',0).matches[2],false);
    assert.ok(guide.mark(1,'سأزيد عدد الخطوات رغم انسحاب ٢٠٪ من العملاء.',0).concern);
    assert.equal(guide.mark(1,'لن أزيد الخطوات. سأحذف حقلًا لمنع انسحاب ٢٠٪ من العملاء.',0).missing,-1);
    const cases=[ar,'سأتتبع مصدر البيانات في ١٠ سجلات','سأراجع تأخير الفريق خلال ٣ أيام','سأقيس الانتظار في ٤ تذاكر',
        'سأقارن تكلفة المراجعة في ٥ طلبات','سأعين مسؤولاً للمنتج خلال ٣ أيام','سأقيس عائد الاستثمار في ١٠ معاملات',
        'سأعرض على المجلس تكلفة ٤ أخطاء','سأراجع قرار القرض في ١٠ طلبات','سأختبر المساعد في ٢٠ حالة'];
    cases.forEach((text,i)=>{
        const grade=guide.mark(i+1,text,0);
        assert.equal(grade.unsupported,false,text);
        assert.equal(grade.missing,-1,text);
    });
});
test('changing whitespace cannot award another level or impose another miss',()=>{
    const trial=new Map(),id='mysteryshop';
    const next=(previous,text,attempts=trial)=>guide.practiceTrial(attempts,previous,text,guide.mark(1,text,0),id);
    const good='I will remove one field because 20% of customers leave. If complaints rise, our team will stop tomorrow.';
    const first=next(undefined,good);
    assert.equal(first.updated.level,1);
    for(const duplicate of [good+'  ', good.toUpperCase(),good.replaceAll(' ','   '),good.slice(0,-1)]){
        assert.equal(next(first.updated,duplicate).updated,first.updated);
    }
    const miss=next(first.updated,'There is nothing else I can add.');
    assert.equal(miss.updated.misses,1);
    assert.equal(next(miss.updated,'There is nothing else I can add. ').updated,miss.updated);
    assert.equal(next(miss.updated,good).updated,miss.updated);
    assert.equal(next(miss.updated,'هذه صياغة لا تتعلق بالموضوع ولا أفهمها').updated,miss.updated);
    assert.equal(next(first.updated,good,new Map()).updated.attempts,2);
    assert.doesNotMatch(JSON.stringify(first.updated),/field|complaints|20%/);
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
test('chapter-specific conflicts block advancement even when all five word cues are present',()=>{
    const texts=[
        'We will increase friction by adding 100 clicks if customers can finish by next week.',
        'We will overwrite balance records if the reports differ by 1 tomorrow.',
        'I would punish staff for reporting 2 delays next week.',
        'We will add three queues to the release if time exceeds 12 hours.',
        'I would remove all compliance checks if costs rise by 5 percent.',
        'We will give sole ownership to the vendor if costs rise by 10 percent.',
        'We should exclude costs from the ROI pilot next week.',
        'I will hide the cost impact of this board decision.',
        'We should approve all loan applications if a queue has 10 customers.',
        'I would disable human review for the AI assistant after two weeks.'
    ];
    texts.forEach((text,i)=>{
        const mark=guide.mark(i+1,text,2);
        assert.ok(mark.concern,text);
        assert.equal(mark.matches[2],false);
        assert.equal(guide.progression(null,mark.matches).level,0);
    });
    assert.match(guide.mark(1,'I will reduce clicks from 2 to 8.',0).concern,/direction/);
    assert.equal(guide.mark(1,'I would not increase friction. I would remove two clicks if the team agrees next week.',2).concern,'');
    assert.equal(guide.mark(1,'We will test a shorter form and stop if we increase friction by 1 click.',2).concern,'');
});
test('recent practice highlights improvement without retaining a reply',()=>{
    let row;
    for (let i=0;i<12;i++) row=guide.progression(row,[true,i>=9,true,true,false]);
    assert.equal(row.recent.length,6);
    const advice=guide.development(row);
    assert.match(advice.gains,/Show evidence/);
    assert.match(advice.next,/owner/);
    const insights=guide.decisionHabits([
        {reason:'Compare 10 records before deciding.',due:'2025-06-01',closed:123},
        {reason:'If it fails then reverse course.',due:'2025-05-01'}
    ],'2025-07-01');
    assert.match(insights.join(' '),/1 of 2 decisions due/);
    assert.match(insights.at(-1),/overdue/);
});
test('contrast, negation, units and contradictory alternatives in practice',()=>{
    const mark=text=>guide.mark(1,text,0);
    for(const text of [
        'I would remove 2 unnecessary clicks rather than add clicks to the application.',
        'Instead of adding clicks, I would remove two redundant screens from the application.',
        'I would not add clicks. I would test one less step and compare customer completion rates.',
        'I would compare abandonment logs and remove the worst form field.'
    ]) assert.equal(mark(text).missing,-1,text);
    for (const text of [
        'Customer issue 123 remove.',
        'Customer problem 4321. I would remove a screen.',
        'My office has 5 people. I would remove the screen.',
        'I would not remove 2 unnecessary clicks.',
        'I would add 2 clicks rather than remove clicks from the application.',
        'I would remove 2 clicks. We should increase friction by adding 5 clicks.'
    ]) assert.notEqual(mark(text).missing,-1,text);
});
test('teaching distinguishes signed direction, percentage points and an explicit claim about the saved measurement',()=>{
    const metric={label:'First-year ROI',value:-12.5,unit:'%'};
    const concern=text=>guide.mark(7,text,1,metric).concern;
    assert.match(concern('I would increase adoption from 4 to 8 and reduce cost from -2 to 10.'),/direction/);
    assert.equal(concern('We would increase ROI from -15% to -12.5%.'),'');
    assert.match(concern('I would increase adoption from 25% to 50%, or 100 percentage points.'),/25 percentage points/);
    assert.equal(concern('I would increase adoption from 25% to 50%, or 25 percentage points.'),'');
    assert.match(concern('My first-year ROI is 12.5%. I would check costs.'),/same run/);
    assert.equal(concern('My first-year ROI is -12.50%. I would check costs.'),'');
    assert.equal(concern('My first-year ROI target is 12.5%. I would check costs.'),'');
});
test('numeric cross-checks can find a discrepancy even between neutral results',()=>{
    const metric=(id,value,unit='%')=>{
        const r=receipt(id,'neutral');
        if (['dpcanvas','charter'].includes(id)) r.snapshot.kind='document';
        r.snapshot.metric={label:id,value,unit};return r;
    };
    const check=(...entries)=>{
        const advisor=coach(entries);
        const link=advisor.guidance({tool:entries[0].snapshot.tool}).link;
        if (!link) return null;
        assert.ok(link.pending && !link.mixed && !link.test);
        return advisor.confirmComparison(link.evidence);
    };
    const flow=metric('flow',40);
    assert.match(check(flow,metric('waterscrumfall',25)).test,/35 percentage points/);
    assert.equal(check(flow,metric('waterscrumfall',60)),null);
    assert.equal(check(flow,metric('waterscrumfall',20,' days')),null);
    assert.match(check(metric('roi',-10),metric('dt_tracker',22)).test,/Year one is -10%/);
    assert.match(check(metric('mysteryshop',1.5,'×'),metric('expgap',0,'')).test,/1.5×/);
    assert.equal(check(metric('roi',-10),{...metric('dt_tracker',22),preview:true}),null);
    for (const [a,b] of [
        [metric('aivelocity',2,'×'),metric('bioniceconomics',0,' h')],
        [metric('dpcanvas',100),metric('lineage',30,'/100')],
        [metric('dpcanvas',95),metric('piicarry',77,'/100')],
        [metric('charter',95),metric('bubblekit',45,'/100')],
        [metric('goldilocks',9,'/10'),metric('charter',35)],
        [metric('agilecompliance',100),metric('dodaudit',80)],
        [metric('psysafety',90,'/100'),metric('blameidx',75,'/100')],
        [metric('skillmatrix',90,'/100'),metric('twoinbox',45,'/100')]
    ]) {
        assert.ok(check(a,b)?.mixed,a.snapshot.tool);
        assert.equal(check(a,{...b,preview:true}),null);
    }
    assert.equal(check(metric('lineage',95,'/100'),metric('dataswamp',5,'/5')),null);
    assert.equal(check(metric('lineage',95,'/100'),metric('dataswamp',3,'/5')),null);
    assert.match(check(metric('lineage',95,'/100'),metric('dataswamp',1,'/5')).question,/traceable source/);
    assert.equal(check(metric('dpcanvas',90),metric('lineage',30,'/100')),null);
    assert.equal(check(metric('dpcanvas',89),metric('piicarry',77,'/100')),null);
    assert.equal(check(metric('charter',95),metric('bubblekit',55,'/100')),null);
    assert.equal(check(metric('goldilocks',9,'/10'),metric('charter',50)),null);
    const source=metric('compdef',70,'/100'),obligation=metric('agilecompliance',100);
    assert.match(check(source,obligation).test,/≥ 70\/100/);
    assert.equal(check(metric('compdef',69,'/100'),obligation),null);
    assert.equal(check(metric('compdef',80,'%'),obligation),null);
    assert.equal(check(source,{...obligation,preview:true}),null);
    assert.match(check(metric('agenticready',85,'/100'),metric('factsaudit',2,'/5')).question,/intended use/);
    assert.match(check(metric('greenlight',85,'/100'),metric('watermelonscan',20)).question,/escalation/);
    assert.match(check(metric('fintechimmune',85,'/100'),metric('dumbpipe',73,'/100')).question,/relationship/);
});
test('paired journal and profile imports validate first and never accept raw replies or profile keys',()=>{
    const data=new Map();
    const window={dispatchEvent(){},safeStorage:{
        getJSON:key=>data.get(key), remove:key=>data.delete(key),setJSON:(key,v)=>{data.set(key,v);return true;}
    }};
    for (const file of ['amr-coach','amr-guide'])
        runInNewContext(source('js/mascot/'+file+'.js'),{window,Event,document:{}});
    const c=window.AmrCoach, g=window.AmrGuide;
    const profile={...c.exportProfile(),goal:'Check uptake',privateCode:'never',commitments:[{text:'Review results',due:'2026-12-14',done:''}]};
    assert.equal(c.importProfile(profile),true);
    assert.equal(c.importProfile({...profile,goal:'Wrong',perspective:'bad'}),false);
    assert.equal(c.exportProfile().goal,'Check uptake');
    const entry={text:'Remove a step',reason:'Fewer clicks',tool:'mysteryshop',due:'2026-12-17',created:1,taskKey:'',baseline:0};
    const practice={1:{...guide.progression(null,[true,true,true,false,false]),tool:'mysteryshop',answer:'never'}};
    assert.ok(g.importMemory({practice,decisions:[entry]}));
    assert.equal(g.practiceLevel(1),1);
    assert.equal(g.importMemory({practice,decisions:[{...entry,due:'2026-02-30'}]}),false);
    assert.equal(g.importMemory({practice:{1:{...practice[1],hits:[999,2,3,4,5]}},decisions:[]}),false);
    assert.equal(g.exportMemory().decisions.length,1);
    assert.doesNotMatch(JSON.stringify([...data]),/never/);
});
test('journal export projects legacy storage, excludes raw answers and refuses a damaged local history',()=>{
    const data=new Map();
    const window={dispatchEvent(){},safeStorage:{
        getJSON:key=>data.get(key),remove:key=>data.delete(key),setJSON:(key,value)=>{data.set(key,value);return true;}
    }};
    for (const file of ['amr-coach','amr-guide','amr-handoff'])
        runInNewContext(source('js/mascot/'+file+'.js'),{window,Event,document:{},TextEncoder,TextDecoder,btoa,atob});
    const journal=window.AmrHandoff.sections.journal;
    const entry={tool:'mysteryshop',text:'Try one change',reason:'Reduce friction',due:'2026-12-21',created:1,
        taskKey:'',baseline:0,privateKey:'never'};
    data.set('amr-decisions-v1/device',[entry]);
    data.set('amr-practice-v1',{1:{...guide.progression(null,[true,true,true,false,false]),tool:'mysteryshop',answer:'never'}});
    const result=journal.read();
    assert.ok(journal.describe(result));
    assert.equal(result.decisions[0].text,entry.text);
    const encoded=window.AmrHandoff.chunks('journal',result,'1234567890123456');
    assert.doesNotMatch(JSON.stringify(encoded.map(window.AmrHandoff.collector())),/never|privateKey|answer/);
    data.set('amr-decisions-v1/device',[entry,{bad:true}]);
    assert.equal(journal.read(),null);
    assert.equal(journal.write(result),false);
    assert.equal(data.get('amr-decisions-v1/device').length,2);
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
        const actual=guide.workings(model);
        assert.ok(actual?.steps.length,id);
        const story=guide.demonstration(model);
        assert.ok(story?.field && story.index>=0,id);
        const reading=story.result.metrics[story.metric];
        const baseline=model.before.metrics[story.metric];
        assert.ok(reading.value!==baseline.value || reading.category!==baseline.category,id);
        assert.equal(story.field.start,model.fields[story.index].start,id);
        assert.deepEqual(story.result.metrics,model.trial(story.index,story.value).metrics,id);
        assert.equal(actual.truncated,false,id);
        assert.deepEqual(actual.metrics,model.before.metrics,id);
        for (const step of actual.steps) {
            assert.ok(step.args.every(v=>Number.isFinite(v)||typeof v==='boolean'),id);
            assert.doesNotMatch(guide.termName(step.label)+' '+guide.equation(step),/NaN|undefined|Infinity|\[object Object\]/,id);
        }
        assert.ok(!/NaN|undefined|\[object Object\]/.test(guide.explain(model).join(' ')),id);
        if (!['mysteryshop','roi','flow','expgap'].includes(id)) {
            const [rule,output,example]=guide.explain(model);
            assert.ok(guide.rules[id] && rule===guide.rules[id],id);
            assert.ok(output && example,id);
        }
    }
    assert.match(guide.explain(roi).join('\n'),/205,000/);
    assert.equal(guide.explain(roi).length,4);
    const ticker=models.sample('ticker');
    assert.deepEqual(Array.from(ticker.walkthrough().steps,s=>guide.equation(s)),
        ['6 × 125 = 750','750 ÷ 60 = 12.5','12.5 × 1.2 = 15']);
    assert.equal(guide.equation(ticker.walkthrough(0,5).steps[0]),'5 × 125 = 625');
    assert.equal(ticker.before.metrics[0].value,15);
    assert.equal(guide.equation({op:'/',args:[1,3],value:1/3}),'1 ÷ 3 ≈ 0.33333333');
});
