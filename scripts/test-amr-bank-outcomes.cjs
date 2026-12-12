'use strict';
const assert = require('node:assert/strict');
const M = require('../js/mascot/amr-bank-model.js');

// Preserve arithmetic for users with older chapter-only receipts.
const first = M.initial();
const base = M.preview(first);
assert.deepEqual(first.points, [54,46,56,37,58]);
assert.deepEqual(base.after, [61,44,57,36,61]);
assert.deepEqual(base.finances, {accounts:610,income:12,cost:12,net:-3});
assert.equal(M.tally(base).yes, 5);
assert.deepEqual(M.preview(first,{chapter:1}).after, [63,44,57,36,61]);
for (let chapter=1;chapter<=10;chapter++) {
    const normal = M.preview(first,{chapter});
    assert.notDeepEqual(normal.after,base.after);
    assert.deepEqual(M.preview(first,{chapter,caution:true}).after,[61,44,57,34,61]);
}
const result = M.commit(first,{chapter:1,caution:false,tool:'private',label:'sensitive'});
assert.deepEqual(result.history[0].study,{chapter:1,caution:false});
assert(!JSON.stringify(result).includes('sensitive'));
assert(!JSON.stringify(result).includes('private'));
assert.deepEqual(first,M.initial());
assert.equal(M.career(result).rank,'Manager');
assert.equal(result.budget,15);
const noVotes = Object.fromEntries(M.roles.map(role=>[role,false]));
const tie = {...noVotes,ceo:true,cfo:true,cto:true};
assert.equal(M.commit(first,null,tie),null);
const vetoed = M.commit(first,null,tie,true);
assert.equal(vetoed.skills.some(Boolean),false);
assert.equal(vetoed.history[0].live.every(Boolean),true);
assert.equal(M.commit(first,null,{...tie,chro:true}).skills[0],true);
assert.equal(M.commit({...first,budget:0},null,{},true),null);
assert.equal(M.commit({...first,budget:0,plan:2},null,{},true).budget,0);

// Additional stress produces a backlog, fatigue and four delivery points
// lost to debt. The sums must include clipping to 0..100.
const stress = M.preview({...first,points:[2,2,39,58,99],settings:{demand:500,adoption:50,pressure:3}});
assert.deepEqual(stress.after,[0,0,36,62,100]);
assert.equal(stress.finances.accounts,0);
assert.equal(M.incident({points:[0,0,39,58,99]}).length,3);
assert.equal(M.incident({points:[0,0,40,57,49]}).length,0);
const assumptions = M.preview({...first,settings:{demand:2500,adoption:150,pressure:0}});
assert.equal(assumptions.finances.accounts,1625);
assert.equal(assumptions.finances.income,32);
assert.equal(M.preview({...first,round:2}).skill,false);
assert.equal(M.preview({...first,round:2,guard:1}).skill,true);

// One successful sweep is possible with the opening 18 credits, but
// collecting skills still requires the final board approval.
let bank=M.initial();
const levels=[1];
const titles=new Set();
for (let turn=0;turn<6;turn++) {
    titles.add(M.story(bank).title);
    assert.equal(M.career(bank).day,turn*15+1);
    assert.equal(bank.graduated,false);
    if(turn===5) {
        const bypass=M.commit(bank,null,noVotes,true);
        assert(bypass.skills.every(Boolean));
        assert.equal(bypass.graduated,false);
    }
    bank=M.commit({...bank,guard:turn===2?1:0});
    assert(bank);
    const loaded=M.restore(JSON.parse(JSON.stringify(bank)));
    assert.deepEqual(loaded,bank);
    levels.push(M.career(loaded).level);
}
assert.deepEqual(levels,[1,2,3,4,5,5,6]);
assert.equal(M.career(bank).quarter,2);
assert.equal(M.career(bank).day,1);
assert.equal(bank.budget,18);
assert.equal(bank.quarterNet,0);
assert.equal(bank.completed,3900);
assert.equal(bank.graduated,true);
assert.equal(M.career(bank).unlocks.length,6);
assert.equal(M.commit({...first,round:5,budget:15,plan:2},null,{},true).budget,20);
assert.equal(M.commit({...first,round:5,budget:1,plan:2},null,{},true).budget,19);

// Every alternative uses the historical settings. Evaluate all approaches
// for every plan across six topics and all three rotating quarters.
let probes=0;
for(let turn=6;turn<42;turn++) {
    if(turn<18)titles.add(M.story(bank).title);
    for(let plan=0;plan<3;plan++)for(let guard=0;guard<M.safeguards.length;guard++) {
        const s={...bank,plan,guard};
        const d=M.preview(s);
        assert(d.after.every(n=>n>=0&&n<=100));
        assert.deepEqual(d.delta,d.factors.reduce((a,[,delta])=>a.map((n,i)=>n+delta[i]),[0,0,0,0,0]));
        const next=M.commit(s,null,{},true);
        if(!d.affordable){assert.equal(next,null);continue;}
        const r=next.history.at(-1);
        const replay=M.preview({...r,points:r.before},r.study);
        assert.deepEqual(replay.after,next.points);
        assert.equal(replay.finances.net,r.net);
        assert.equal(replay.finances.accounts,r.accounts);
        assert.equal(M.tally(replay).votes.every((v,i)=>v.actual===r.ballot[i]),true);
        assert(M.restore(next));
        probes++;
    }
    bank=M.commit({...bank,plan:turn%3,guard:turn%7},null,{},true);
}
assert.equal(titles.size,18);
assert.equal(bank.history.length,24);
assert.equal(bank.history[0].round,18);
assert.equal(bank.graduated,true);
for(const invalid of [null,{}, {...first,plan:3},{...first,guard:2},{...first,budget:-1},
    {...first,round:1},{...first,points:[1,2,3,4,101]},{...first,settings:{...M.defaults,demand:501}},
    {...result,history:[{...result.history[0],study:{chapter:11,caution:false}}]}]) {
    assert.equal(M.restore(invalid),null);
}
console.log('Meridian Trust passed · '+probes+' forecast replays · 18 base briefs · six levels · local history');

const test=require('node:test');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const measured=(chapter,tool,value,unit='')=>({chapter,tool,metric:{value,unit,label:'private'}});
const studies=[measured(1,'mysteryshop',2,'×'),measured(2,'legacy',90,'/100'),measured(4,'flow',75,'%')];

test('Measurements from separate tools combine in points, with caps and adjustable influence',()=>{
    assert.notDeepEqual(M.preview(first,{chapter:1,value:2}).after,M.preview(first,{chapter:1,value:10000}).after);
    assert.notDeepEqual(M.preview(first,studies[0]).after,M.preview(first,measured(1,'mysteryshop',10000,'×')).after);
    assert.deepEqual(M.preview(first,studies).review,[-2,2,0,0,3]);
    assert.deepEqual(M.preview(first,studies).after,[59,46,57,36,64]);
    assert.deepEqual(M.preview({...first,settings:{...first.settings,weight:0}},studies).after,base.after);
    assert.equal(M.evidenceEffect([measured(1,'expgap',9),measured(1,'mysteryshop',4)],150)[0],-6);
    assert.equal(M.evidenceEffect(measured(1,'expgap',1.5))[0],0);
    assert.equal(M.evidenceEffect(measured(3,'culture',100,'%'))[2],-4);
    assert.equal(M.evidenceEffect(measured(3,'cultural-debt',25,'/25'))[2],4);
    assert.equal(M.evidenceEffect(measured(3,'hippo',100,'/100'))[2],-4);
    assert.equal(M.signal(measured(4,'aivelocity',3,'×')).points,4);
    assert.equal(M.signal(measured(7,'roi',-50,'%')).points,-2);
    assert.deepEqual(M.evidenceEffect(measured(1,'mysteryshop',1.25,'×')),[-1,0,0,0,0]);
});

test('Operating choices carry forward into later turns',()=>{
    const ai=M.commit({...first,round:2,plan:1},null,{},true);
    assert(ai.operations[1]>=55&&ai.operations[2]>=45);
    const forecast=M.preview(ai);
    assert(forecast.factors.some(([name])=>name==='AI exception review'));
    assert(forecast.factors.some(([name])=>name==='Automated work'));
    const rival=M.preview({...first,operations:[56,10,4,80]});
    assert(rival.factors.some(([name])=>name==='Handoff queues'));
    assert(rival.factors.some(([name])=>name==='Nova wins applicants'));
    const reorganized=M.commit({...first,round:3},null,{},true);
    assert(M.preview(reorganized).factors.some(([name])=>name==='Few handoffs'));
    const evidence=M.preview(first,studies);
    // Flow removes two handoffs. Above-parity customer friction adds two
    // and high legacy exposure adds another three through the direct channel.
    assert.equal(M.preview(first,studies[2]).ops.after[0],base.ops.after[0]-2);
    assert.equal(evidence.ops.after[0],base.ops.after[0]-2+2+3);
    assert.equal(evidence.finances.net,M.operating(evidence.after,evidence.demand,evidence.spend).net-5);
});

test('All 163 studies fit one turn and replay offline with only bounded modeled effects',()=>{
    const items=Array.from({length:163},(_,i)=>measured(i%10+1,'tool-'+i,50,'%'));
    items[162]=measured(4,'bioniceconomics',12,' h');
    const d=M.preview(first,items);
    assert.deepEqual(d.review,[0,3,0,0,0]);
    assert.deepEqual(d.extra,[0,0,3,3]);
    assert.equal(d.finances.net,base.finances.net+3);
    assert.equal(d.ops.after[2],base.ops.after[2]+3);
    const saved=M.commit(first,items,{},true);
    assert.equal(saved.history[0].study.length,163);
    assert(!JSON.stringify(saved).includes('bioniceconomics'));
    assert(!JSON.stringify(saved).includes('private'));
    const loaded=M.restore(JSON.parse(JSON.stringify(saved)));
    assert.deepEqual(loaded,saved);
    const r=loaded.history[0],replay=M.preview({...r,points:r.before},r.study);
    assert.deepEqual(replay.finances,d.finances);
    assert.deepEqual(replay.ops,d.ops);
    r.study.at(-1).effects[3]=200;
    assert.equal(M.restore(loaded),null);
    r.study.at(-1).effects[3]=3;
    r.study.push(r.study[0]);
    assert.equal(M.restore(loaded),null);
});

test('Every real catalog tool has a named simulation rule and qualitative warnings replay without private input',()=>{
    const source=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
    const catalog=source('js/app.js').split('tools: {')[1].split('dashboardTools: [')[0];
    const ids=[...catalog.matchAll(/\{ id: '([^']+)', label: '/g)].map(m=>m[1]);
    assert.equal(ids.length,M.maxStudies);
    const window={};
    vm.runInNewContext(source('js/mascot/amr-coach.js'),{window});
    const labels=new Set();
    const batch=ids.map((tool,index)=>{
        const chapter=window.AmrCoach.chapterFor(tool);
        const normal={tool,chapter,caution:false},warning={tool,chapter,caution:true};
        const sample=measured(chapter,tool,86,'/100');
        for (const example of [normal,warning,sample]) {
            assert.ok(M.rationale(example).length>24,tool);
            assert.doesNotMatch(M.rationale(example),/undefined|private/);
            const effect=M.effects(example);
            assert.equal(effect.length,4,tool);
            assert.ok(effect.every(n=>Number.isInteger(n)&&Math.abs(n)<=4),tool);
        }
        assert.notDeepEqual(M.effects(normal),M.effects(warning),tool);
        labels.add(M.rationale(sample).split(' · ')[0]);
        return index%2?sample:warning;
    });
    assert.equal(labels.size,ids.length);
    const save=M.commit(first,batch,{},true);
    const restored=M.restore(JSON.parse(JSON.stringify(save)));
    const historical=restored.history[0].study;
    assert.equal(historical.length,ids.length);
    assert.ok(historical.every(row=>!('tool' in row || 'metric' in row)));
    assert.deepEqual(M.combined(historical),M.combined(batch));
    assert.deepEqual(M.preview(first,historical).finances,M.preview(first,batch).finances);
    assert.deepEqual(M.effects({tool:'detector',chapter:10,caution:true}),[0,1,0,0]);
    assert.deepEqual(M.effects({tool:'datagov',chapter:2,caution:true}),[0,0,-1,0]);
    assert.deepEqual(M.effects({tool:'auditgame',chapter:5,caution:true}),[1,0,-1,0]);
});

test('Costs, time savings, exposure and dependencies have distinct transparent effects',()=>{
    assert.deepEqual(M.effects(measured(2,'excel',50000,'$')),[0,0,0,-2]);
    assert.deepEqual(M.effects(measured(4,'aivelocity',3,'×')),[0,4,4,4]);
    assert.deepEqual(M.effects(measured(2,'conway',100)),[4,0,0,0]);
    assert.deepEqual(M.effects(measured(10,'aikillswitch',4)),[0,-2,0,0]);
    assert.deepEqual(M.effects(measured(5,'regsim',200000,'$')),[0,0,0,-2]);
    const mix=Array(10).fill(measured(4,'aivelocity',3,'×'));
    assert.deepEqual(M.combined(mix),[0,8,8,8]);
    assert.deepEqual(M.combined(mix,0),[0,0,0,0]);
    const muted=M.preview({...first,settings:{...first.settings,weight:0}},mix);
    assert.deepEqual(muted.finances,base.finances);
    assert.deepEqual(muted.ops,base.ops);
});

test('Rank-specific choices change the forecast and replay with the pre-promotion rank',()=>{
    const cases=new Set();
    for(let i=0;i<6;i++){
        const s={...M.initial(),graduated:i===5,skills:first.skills.map((_,j)=>j<i)};
        const versions=[0,1,2].map(assignment=>M.preview({...s,assignment}));
        cases.add(M.story(s).assignment[0]);
        assert.equal(new Set(versions.map(v=>v.after.join(','))).size,3);
        for(const assignment of [1,2]){
            const saved=M.restore(M.commit({...s,assignment},null,{},true));
            const r=saved.history[0];
            assert.equal(r.assignment,assignment);
            assert.equal(saved.assignment,0);
            assert.deepEqual(M.preview({...r,points:r.before},r.study).after,versions[assignment].after);
        }
    }
    assert.equal(cases.size,6);
    assert.equal(M.restore({...first,assignment:3}),null);
    const old=M.initial();
    delete old.assignment;
    assert.equal(M.restore(old).assignment,0);
});

test('Board discussion answers the topic against live votes, a threshold and affordable alternatives',()=>{
    const ask=(text,topic)=>M.discuss(first,null,{cfo:false},'cfo',text,topic);
    const answer=ask('Could we earn at least 4 net credits?');
    assert.equal(answer.target,1);
    assert.match(answer.response,/CFO voted no/);
    assert.match(answer.response,/projects -3 net credits/);
    assert.match(answer.response,/below 4/);
    assert.ok(M.plans[0].slice(1).some(([name])=>answer.response.includes(name)));
    assert.equal(ask('What else?',answer.topic).topic,answer.topic);
    assert.equal(ask('What about customer completion rate?').target,5);
    assert.equal(ask('ما مستوى المخاطر؟').target,3);
    const constrained=M.discuss({...first,budget:0,plan:2},null,{},'cto','Can we reduce debt?');
    assert.match(constrained.response,/No other plan fits/);
    for(const invalid of ['',{},null,'x'.repeat(221),'x\u0001'])assert.equal(ask(invalid),null);
    assert.equal(M.discuss(first,null,{},'invalid','Risk?'),null);
});

test('Every rank has a case, an assessed responsibility and a mentoring exercise',()=>{
    const cases=new Set(),responsibilities=new Set(),duties=new Set();
    for(let i=0;i<6;i++){
        const s={...M.initial(),graduated:i===5,skills:first.skills.map((_,j)=>j<i)};
        const c=M.story(s),d=M.preview(s);
        assert.equal(c.level,i+1);
        cases.add(c.title);responsibilities.add(c.responsibility);duties.add(d.assignment.task);
        assert.equal(typeof d.assignment.met,'boolean');
        const correct=M.mandates[i][5];
        assert.equal(M.mentor(s,i,1-correct),null);
        assert.equal(M.mentor(s,i+1,0),null);
        const earned=M.mentor(s,i,correct);
        assert.equal(M.restore(earned).mentored[i],true);
        assert.equal(s.mentored[i],false);
    }
    assert.deepEqual([cases.size,responsibilities.size,duties.size],[6,6,6]);
});

test('History replays without copying raw metrics, and old saves migrate',()=>{
    let s=M.initial();
    for(let i=0;i<40;i++) {
        const selected={...s,settings:{...s.settings,weight:25*(i%7)},plan:s.budget<4?2:i%3};
        const next=M.commit(selected,studies,{},true);
        assert(next);
        s=M.restore(JSON.parse(JSON.stringify(next)));
        const r=s.history.at(-1);
        const replay=M.preview({...r,points:r.before},r.study);
        assert.deepEqual(replay.after,s.points);
        assert.deepEqual(replay.ops.after,s.operations);
        assert.equal(replay.finances.net,r.net);
    }
    const text=JSON.stringify(s);
    assert(!/private|mysteryshop|legacy|metric/.test(text));
    assert(text.length<30000);
    const old=JSON.parse(JSON.stringify(result));
    delete old.operations;delete old.mentored;delete old.settings.weight;
    const previous=old.history[0];
    delete previous.operations;delete previous.level;delete previous.settings.weight;
    assert.equal(M.restore(old).settings.weight,100);
    assert.deepEqual(M.preview({...previous,points:previous.before},previous.study).after,previous.after);
    assert.equal(M.restore({...s,operations:[10,20,30,101]}),null);
    assert.equal(M.restore({...s,mentored:[true]}),null);
    assert.equal(M.restore({...s,history:s.history.map(r=>({...r,study:[{chapter:2,caution:false,field:3,points:99}]}))}),null);
});

test('Approved seats are exclusive and handoff sanitizes incoming data',()=>{
    const map=new Map();
    const window={AmrBankModel:M,safeStorage:{get:k=>map.get(k),set:(k,v)=>{map.set(k,v);return true;}},
        dispatchEvent(){},addEventListener(){}};
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/mascot/amr-bank.js'),'utf8'),{
        window,document:{addEventListener(){}},CustomEvent:class {}
    });
    const api=window.AmrBank;
    for(const role of M.roles){
        assert(api.reserve(role));
        assert(!api.reserve(role));
        assert.equal(api.brief(role).open,false);
        assert.equal(api.present('open',role),'Vote from your own seat');
        assert.equal(api.present('vote-'+role+'-yes'),'Open the board or review first');
        assert.equal(api.present('vote-'+role+'-yes',role==='ceo'?'cfo':'ceo'),'Vote from your own seat');
        assert(api.release(role));
        assert.equal(api.brief(role),null);
    }
    assert.equal(api.reserve('invalid'),false);
    assert.equal(api.transferSummary({}),null);
    assert.equal(api.importBackup({...bank,budget:1000}),false);
    assert.equal(api.importBackup({...bank,secret:'private',settings:{...bank.settings,secret:'private'}}),true);
    assert.equal(api.transferSummary(api.backup()).closedTurns,bank.round);
    assert(!JSON.stringify(api.backup()).includes('private'));
    assert.equal(api.state().rank,'Bilingual Executive');
});
