'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const { readFileSync }=require('node:fs');
const { join }=require('node:path');
const { runInNewContext }=require('node:vm');

const source=name=>readFileSync(join(__dirname,'../js/mascot/amr-'+name+'.js'),'utf8');
const key='amr-progress-v1';
function fixture(items=new Map(),blocked=false) {
    const records=[],writes=[];
    const window=new EventTarget();
    window.safeStorage={
        getJSON:k=>items.get(k),
        setJSON(k,v){if(blocked)return false; writes.push(k); items.set(k,v);return true;},
        remove(k){if(blocked)return false;items.delete(k);return true;}
    };
    const shell={tools:{},viewMode:'tools'};
    const document={querySelector:()=>shell};
    window.Alpine={$data:()=>shell};
    window.AmrResultMemory={all:()=>records};
    window.AmrMemorySync={historyScope:()=>window.epoch || 'device'};
    const env={window,document,Event};
    for(const name of ['tool-choreography','progress','coach']) runInNewContext(source(name),env);
    return {api:window.AmrProgress,coach:window.AmrCoach,window,items,writes,records};
}
const saved=(tool,savedAt,tone='caution',kind='result')=>({savedAt,
    snapshot:{tool,kind,tone,taskKey:'task',caption:'Sample',nextStep:'Try again',fingerprint:'private'}});
const daysAgo=(now,days)=>{const d=new Date(now);d.setDate(d.getDate()-days);return d.getTime();};

test('Progress shows the active Monday week across year boundaries, only counts real outcomes and keeps tools distinct',()=>{
    const {api}=fixture();
    const now=new Date(2026,0,1,12).getTime();
    const log=[saved('roi',now),saved('roi',now-5),saved('expgap',daysAgo(now,3)),
        saved('flow',daysAgo(now,4),'positive','document'),saved('workingsoftware',daysAgo(now,11),'neutral','simulation'),
        {...saved('mysteryshop',daysAgo(now,1)),preview:true},saved('glossary',daysAgo(now,2),'neutral','lookup'),
        saved('omar2015',daysAgo(now,2),'positive','decision'),saved('roi',now+5),
        saved('gemba',daysAgo(now,26)),saved('not-a-tool',daysAgo(now,1))];
    log[0].trend=[{savedAt:daysAgo(now,2)},{savedAt:daysAgo(now,23)},{savedAt:now+1000}];
    const {weeks}=api.report(log,[],now);
    assert.deepEqual(Array.from(weeks,w=>[w.days,w.tools]),[[3,2],[1,1],[1,1],[1,1]]);
    assert.deepEqual([...weeks[0].active],[true,true,false,true,false,false,false]);
    assert.equal(new Date(weeks[0].from).getDay(),1);
    assert.equal(new Date(weeks[0].from).getFullYear(),2025);
});

test('Recurring concerns require separate recent tools with an unresolved warning in one chapter',()=>{
    const {api}=fixture();
    const now=Date.now()-10, tracks=[{tools:['mysteryshop','expgap','fintechimmune'],name:'Customer',business:'What changed?'}];
    const a=saved('mysteryshop',now-40), b=saved('expgap',now-20);
    const themes=records=>api.report(records,tracks,now).themes;
    assert.equal(themes([a,a]).length,0);
    assert.equal(themes([a,b]).length,1);
    assert.equal(themes([a,b,saved('expgap',now,'positive')]).length,0);
    assert.equal(themes([a,saved('expgap',daysAgo(now,32))]).length,0);
    assert.equal(themes([a,saved('expgap',now,'caution','decision')]).length,0);
    assert.equal(themes([{...b,preview:true},a]).length,0);
});

test('Weekly digests are optional. Experience follows tool history, overrides and deletions',()=>{
    const {api,records,coach}=fixture();
    const now=Date.now()-10;
    assert.equal(api.experience('flow'),'beginner');
    assert.equal(api.summary(records),'');
    records.push(saved('flow',now));
    assert.equal(api.experience('flow'),'practiced');
    records[0].trend=[{savedAt:daysAgo(now,14)},{savedAt:daysAgo(now,7)}];
    assert.equal(api.experience('flow'),'experienced');
    assert.equal(api.experience('roi'),'beginner');
    api.configure({target:1,weekly:true});
    assert.match(api.summary(records),/Weekly target met/);
    assert.match(coach.answer('progress'),/Weekly target met/);
    api.configure({level:'experienced',weekly:false});
    assert.equal(api.experience('roi'),'experienced');
    assert.equal(api.summary(records),'');
    records.length=0;
    api.configure({level:'auto'});
    assert.equal(api.experience('flow'),'beginner');
});

test('Feedback is reversible, scoped to a suggestion, and reshapes the coaching path after reloading',()=>{
    const {api,items,coach}=fixture();
    const context={tool:'roi'};
    const first=coach.next(context);
    assert.equal(api.helpful(first.tool,'next'),null);
    api.feedback(first.tool,'next',false);
    assert.equal(api.helpful(first.tool,'demo'),null);
    const reload=fixture(items);
    assert.notEqual(reload.coach.next(context).tool,first.tool);
    assert.equal(reload.api.helpful(first.tool,'next'),false);
    reload.api.feedback(first.tool,'next',null);
    assert.equal(reload.coach.next(context).tool,first.tool);
    assert.equal(reload.api.helpful(first.tool,'next'),null);
    const contextWithResult={outcome:saved('roi',Date.now()).snapshot};
    assert.doesNotMatch(reload.coach.answer('explain','',contextWithResult),/Another check/);
    reload.api.feedback('roi','result',false);
    assert.match(reload.coach.answer('explain','',contextWithResult),/Another check/);
    assert.equal(reload.api.feedback('roi','private question',true),false);
    assert.equal(reload.api.feedback('private tool','next',true),false);
    assert.equal(reload.api.feedback('roi','next','private answer'),false);
    assert.doesNotMatch(JSON.stringify(items.get(key)),/private/);
});

test('Unfinished tools persist only as bounded bookmarks, clear after completion and respect study privacy and history switches',()=>{
    const {api,items,window,writes}=fixture();
    for(let i=0;i<40;i++) api.working('roi');
    assert.equal(writes.length,1);
    api.working('glossary');api.working('private field');
    assert.equal(api.exportLocal().open.length,1);
    assert.equal(fixture(items).api.exportLocal().open[0].tool,'roi');
    assert.deepEqual(Object.keys(api.exportLocal().open[0]).sort(),['at','tool']);
    api.completed('roi');
    assert.equal(api.exportLocal().open.length,0);
    for(const tool of window.AmrToolChoreography.tools) api.working(tool);
    assert.equal(api.exportLocal().open.length,8);
    window.epoch='linked-epoch';
    window.dispatchEvent(new Event('amr-sync-scope-change'));
    assert.equal(api.exportLocal().open.length,0);
    api.working('roi');
    assert.equal(api.exportLocal().open.length,1);
    assert.doesNotMatch(JSON.stringify(api.exportLocal()),/linked-epoch/);
    items.set('amr-coach-v1',{useStudy:false});
    window.dispatchEvent(new Event('amr-coach-change'));
    api.working('flow');
    assert.equal(api.exportLocal().open.length,0);
    assert.equal(items.get(key).open.length,0);
});

test('Blocked storage stays useful for this visit. Unknown persisted input is never exported or copied to paired profiles',()=>{
    const visit=fixture(new Map(),true);
    assert.equal(visit.api.configure({level:'experienced'}),false);
    assert.equal(visit.api.experience('roi'),'experienced');
    assert.equal(visit.api.durable,false);
    const {api,coach,items}=fixture(new Map([[key,{scope:'device',level:'bogus',target:10,weekly:1,
        ratings:[{tool:'roi',kind:'result',helpful:true,text:'private input'},null],
        open:[{tool:'flow',at:Date.now(),phrase:'private goal'},false]}]]));
    const state=api.exportLocal();
    assert.equal(state.weekly,false);
    assert.equal(state.level,'auto');
    assert.equal(state.target,0);
    assert.doesNotMatch(JSON.stringify(state),/private/);
    assert.doesNotMatch(JSON.stringify(coach.exportProfile()),/ratings|level|weekly|target|open/);
    assert.ok(api.reset());
    assert.equal(items.has(key),false);
    assert.equal(api.helpful('roi','result'),null);
});
