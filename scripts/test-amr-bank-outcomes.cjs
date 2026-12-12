'use strict';
const assert = require('node:assert/strict');
const M = require('../js/mascot/amr-bank-model.js');

// Check arithmetic independently of presentation or network. A receipt
// contributes only an explicit chapter/tone adjustment, never its raw amount.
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
console.log('Meridian Trust passed · '+probes+' forecast replays · 18 briefs · six levels · local history');
