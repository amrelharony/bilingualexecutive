'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const {webcrypto} = require('node:crypto');
const source = path => readFileSync(join(__dirname,'..',path),'utf8');
const index = source('js/app.js').split('tools: {')[1].split('dashboardTools: [')[0];
const tools = [...index.matchAll(/\{ id: '([^']+)', label: '([^']+)'/g)].map(([,id,label]) => ({id,label}));

function fixture(items = new Map(), rpc) {
    const storage = {
        get length() {return items.size;},
        key:i => [...items.keys()][i], getItem:k => items.get(k) ?? null,
        setItem:(k,v) => items.set(k,String(v)), removeItem:k => items.delete(k)
    };
    const window = new EventTarget();
    const document = new EventTarget();
    document.querySelector = () => ({});
    window.localStorage = storage;
    const app = {
        tools:{all:tools}, metroMap:[{chapters:[{id:1,status:'completed'},{id:2,status:'active'}]}],
        glossaryData:[{term:'Example term',def:'From the glossary.',ref:'See Chapter 5'}]
    };
    window.Alpine = {
        $data:() => app,
        store:name => name === 'gamification' ? {tools:{expgap:{uses:3},capex:{uses:1}}} :
            {supabaseUrl:'https://local.example',supabaseKey:'test'}
    };
    window.AmrComparisons = {compare:(a,b) => ({summary:a.caption + ' → ' + b.caption,cue:b.caption})};
    const env = {window,document,localStorage:storage,Event,crypto:webcrypto,AbortController,
        CustomEvent:class extends Event { constructor(name,init){ super(name); this.detail = init.detail; } },
        navigator:{onLine:true}, performance,TextEncoder,queueMicrotask, setTimeout:()=>1,clearTimeout(){},
        fetch:rpc || (() => { throw Error('Unexpected network request'); })};
    const scripts = ['js/components/shared/storage-helpers.js','js/mascot/amr-result-memory.js','js/mascot/amr-coach.js'];
    if (rpc) scripts.push('js/mascot/amr-memory-sync.js');
    for (const path of scripts) runInNewContext(source(path),env,{filename:path});
    const memory = window.AmrResultMemory;
    function save(tool, caption, tone = 'caution', taskKey = 'same', kind = 'result', metric) {
        const old = memory.get(tool,taskKey);
        const snapshot = {tool,caption,tone,taskKey,kind,metric:metric || {label:'Test metric',value:items.size,unit:'%'},
            measures:[],fingerprint:'digest-'+caption,nextStep:'Review a published guide.'};
        const savedAt = Math.max(Date.now(),(old?.savedAt || 0) + 1);
        memory.save({snapshot,savedAt,comparison:old ? window.AmrComparisons.compare(old.snapshot,snapshot) : null});
        return memory.get(tool,taskKey);
    }
    return {window,save,items,memory,coach:window.AmrCoach};
}

test('every catalog entry can be recalled, reviewed and followed by an existing different tool',() => {
    const {coach,save} = fixture();
    assert.ok(tools.length >= 150);
    for (const t of tools) save(t.id,'Reading-' + t.id);
    for (const {id} of tools) {
        const text = coach.answer('progress','',{tool:id});
        assert.ok(text.includes('Reading-' + id),id);
        const step = coach.next({tool:id});
        assert.notEqual(step.tool,id);
        assert.ok(tools.some(t => t.id === step.tool),step.tool);
        assert.ok(!/\b(undefined|NaN)\b/.test(text));
    }
});

test('a direct request to slow down takes priority in each local coaching mode',()=>{
    const {coach}=fixture();
    coach.setPreferences({depth:'detailed'});
    for(const mode of ['coach','challenge','explain']){
        const answers=['I am overwhelmed and frustrated','I am proud I succeeded!','Please start again slowly, one step at a time']
            .map(q=>coach.answer(mode,q));
        assert.equal(new Set(answers).size,3);
        for(const answer of answers){
            assert.ok(answer.length<170);
            assert.doesNotMatch(answer,/Business ·|Technology ·|Together ·|Explore Chapter/);
        }
        assert.match(coach.answer(mode,'I am overwhelmed, please slow down',{tool:'mysteryshop'}),/^Let’s take just one step.*Mystery-Shop/);
        assert.match(coach.answer(mode,'اشرح بالراحة خطوة خطوة'),/خطوة واحدة/);
        assert.doesNotMatch(coach.answer(mode,'Why is delivery slow?'),/one step|glad|telling me/);
    }
});
test('coaching connects related warnings without assuming spend, scope or causality',() => {
    const {coach,save} = fixture();
    save('expgap','Friction 18');
    save('cultural-debt','Culture score 11/25');
    save('roi','Year one −20%');
    save('capex','CapEx share 62%','neutral');
    const answer = coach.answer('coach','What patterns do you see?');
    assert.match(answer,/same initiative/);
    assert.doesNotMatch(answer,/digest-|same task|Related warnings|Mixed signals|cannot show overspending/);
    const confirm=()=>{
        const pending=coach.guidance({tool:'expgap'}).link;
        assert.ok(pending.pending && !pending.text && !pending.test);
        return coach.confirmComparison(pending.evidence);
    };
    const first=confirm();
    assert.match(first.caveat,/cannot establish a cause.*cannot show overspending/);
    assert.deepEqual(Array.from(first.evidence,r=>r.snapshot.caption),
        ['Friction 18','Culture score 11/25','Year one −20%','CapEx share 62%']);
    save('expgap','Healthy gap','positive');
    assert.doesNotMatch(coach.answer('coach','Any contradictions?'),/Mixed signals/);
    assert.match(confirm().text,/Mixed signals/);
});

test('no pattern or personal baseline from unrelated tools, drafts, other tasks or a sample',() => {
    const {coach,save} = fixture();
    const previous = save('expgap','Prior journey');
    save('mysteryshop','Simulation only','positive','other','decision');
    save('flow','Just a lookup','positive','other','lookup');
    save('memo','Unrelated result','positive');
    assert.match(coach.answer('challenge','Any contradictions?'),/No comparable pair/);
    assert.doesNotMatch(coach.answer('coach','',{tool:'expgap'}),/Prior journey|Unrelated/);
    save('roi','Pilot caution');
    const outcome = {...previous.snapshot,historical:true,recallScope:'tool',savedAt:previous.savedAt};
    const other = coach.answer('coach','',{outcome});
    assert.match(other,/Another task/);
    assert.doesNotMatch(other,/Pilot caution/);
    const sample = coach.answer('challenge','',{outcome:{tool:'expgap',caption:'Demo',preview:true}});
    assert.match(sample,/Example only/);
    assert.doesNotMatch(sample,/Prior journey|Pilot caution|Mixed signals/);
});

test('individual preferences survive reload and both audiences can translate supported concepts',() => {
    const {coach,items} = fixture();
    assert.equal(coach.setPreferences({depth:'detailed',perspective:'technology'}),true);
    const reopened = fixture(items).coach;
    assert.equal(reopened.preferences().depth,'detailed');
    assert.match(reopened.answer('translate','SLO'),/Technology · /);
    assert.doesNotMatch(reopened.answer('translate','SLO'),/Business · /);
    for (const q of ['ROI','lead time','technical debt','SLO','API','customer friction','Example term']) {
        const text = reopened.answer('translate',q,{perspective:'both'});
        assert.match(text,/Business · .+\nTechnology · .+\nTogether · .+/);
    }
    assert.match(reopened.answer('translate','unknown proposal'),/couldn’t match/);
    assert.doesNotMatch(reopened.answer('coach','',{perspective:'business'}),/Technology · /);
    const step = reopened.next({},'My onboarding experience');
    assert.ok(reopened.answer('coach','My onboarding experience').includes(step.label));
});

test('recommendations change with the verdict and prioritize accessible tools',() => {
    const {coach,window} = fixture();
    const outcome = {tool:'roi',caption:'Pilot',tone:'caution'};
    assert.equal(coach.next({outcome}).tool,'goldilocks');
    outcome.tone = 'positive';
    assert.equal(coach.next({outcome}).tool,'charter');
    const app = window.Alpine.$data();
    app.tools = {all:tools.map(t => ({...t,vip:t.id === 'charter'}))};
    assert.equal(coach.next({outcome}).tool,'goldilocks');
    app.isVipMode = true;
    assert.equal(coach.next({outcome}).tool,'charter');
});

test('progress respects the study setting, due date, completed actions and same-task trend',() => {
    const items = new Map();
    const {save,coach} = fixture(items);
    save('roi','Year one −15%');
    save('roi','Year one −8%');
    const profile = {goal:'Customer onboarding',useStudy:false,commitments:[
        {text:'Trace two handoffs',due:'2020-01-01'},{text:'Already done',due:'2019-12-25',done:'2020-01-02'}]};
    items.set('amr-coach-v1',JSON.stringify(profile));
    const answer = coach.answer('progress');
    assert.equal(coach.reviewDue(),true);
    assert.match(answer,/Ready to review/);
    assert.match(answer,/Trace two handoffs/);
    assert.match(answer,/Repeated warning/);
    assert.match(answer,/Year one −15% → Year one −8%/);
    assert.doesNotMatch(answer,/Often used|Completed chapters|Already done/);
    assert.equal(coach.next().tool,'mysteryshop');
    items.set('amr-coach-v1',JSON.stringify({...profile,useStudy:true}));
    assert.match(coach.answer('progress'),/Completed chapters · 1\nOften used · Experience Gap/);
    assert.doesNotMatch(coach.answer('explain','',{tool:'expgap'}),/Trace two handoffs/);
    items.set('amr-coach-v1',JSON.stringify({commitments:[profile.commitments[1]]}));
    assert.equal(coach.reviewDue(),false);
});

test('readings are bounded, task specific and deletable only for the exact reviewed local version',() => {
    const {save,memory} = fixture();
    const first = save('roi','Run 0');
    for (let i=1;i<=7;i++) save('roi','Run '+i);
    const last = memory.get('roi','same');
    assert.equal(last.trend.length,5);
    assert.ok(last.trend.every(item => !item.caption && item.savedAt < last.savedAt));
    assert.equal(save('roi','Other task','caution','different').trend,undefined);
    assert.equal(memory.remove('roi','same',first.savedAt),false);
    assert.equal(memory.remove('roi','same',last.savedAt),true);
    assert.equal(memory.get('roi','same'),null);
    assert.ok(memory.get('roi','different'));
    memory.useScope('linked');
    const linked = save('roi','Linked result');
    assert.equal(memory.remove('roi','same',linked.savedAt),false);
    assert.equal(memory.get('roi','same').snapshot.caption,'Linked result');
});

test('first link and subsequent writes never upload local coaching or trend history',async () => {
    const writes = [];
    const epoch = webcrypto.randomUUID();
    const {save,window,items} = fixture(new Map(), async (_,options) => {
        const body = JSON.parse(options.body);
        if (body.p_action === 'write') writes.push(...body.p_runs);
        return {ok:true,json:async () => ({epoch,rows:[],nextCursor:null,serverNow:Date.now()})};
    });
    items.set('amr-coach-v1',JSON.stringify({goal:'Private commitment'}));
    save('expgap','Old');
    save('expgap','New');
    await window.AmrMemorySync.create();
    save('expgap','Again');
    await window.AmrMemorySync.refresh();
    assert.equal(writes.length,2);
    assert.doesNotMatch(JSON.stringify(writes),/trend|Private commitment|amr-coach-v1/);
});

test('Sprint and Flow coaching compares a health score to the active-time percentage',()=>{
    const {coach,save}=fixture();
    save('sprintcheck','Delivered','positive','same','result',{label:'Sprint health',value:86,unit:'/100'});
    save('flow','Long queues','caution','same','result',{label:'Flow efficiency',value:19,unit:'%'});
    const pending=coach.guidance({tool:'sprintcheck'}).link;
    const answer=coach.confirmComparison(pending.evidence);
    assert.match(answer.test,/Sprint health is 86\/100.*19%/);
    assert.doesNotMatch(answer.test,/success|forecast|probability/i);
});
