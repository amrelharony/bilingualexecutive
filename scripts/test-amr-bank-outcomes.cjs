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
    assert.equal(evidence.ops.after[0],base.ops.after[0]-2);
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
