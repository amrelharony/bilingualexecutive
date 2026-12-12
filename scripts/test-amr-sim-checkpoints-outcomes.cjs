const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const checkpoints=require('../js/mascot/amr-sim-checkpoints.js');

const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const catalog=[...read('js/app.js').split('    sims: [')[1].split(']')[0].matchAll(/id: '([^']+)'/g)].map(m=>m[1]);
const components=new Map([...read('index.html').matchAll(/x-data="([^"]*)"[^>]*x-sim-guide:([a-z0-9-]+)/g)].map(m=>[m[2],m[1]]));
const factories={};
let effects=0;
const touch=()=>++effects;
const stats=new Proxy({},{get:()=>touch});
const Alpine={data(name,factory){factories[name]=factory;},store:()=>stats};
const env={
    window:{Alpine,StorageHelpers:stats}, Alpine,document:{addEventListener(n,fn){fn();}},
    _toast:touch, setInterval:touch, clearInterval:touch, setTimeout:touch,
    Math:Object.assign(Object.create(Math),{random(){touch();return .1;}})
};
for(const name of fs.readdirSync(path.join(root,'js/components/sims'))){
    if(!name.endsWith('.js') || ['sim-stage.js','decision-review.js'].includes(name))continue;
    vm.runInNewContext(read('js/components/sims/'+name),env,{filename:name});
}
for(const name of ['case-study','negotiation-dojo','war-games']){
    vm.runInNewContext(read('js/components/radar/'+name+'.js'),env,{filename:name});
}
const make=t=>factories[components.get(t)]();
const wire=x=>JSON.parse(JSON.stringify(x));
function start(t){
    const a=make(t);
    if(t==='bingo')a.startNewGame();
    else if(t==='future')a.selectScenario(a.scenarios[0].id);
    else if(['roleplay','whatif'].includes(t))a.start(0);
    else if(a.start)a.start();
    return a;
}
function transfer(t,a) {
    const b=make(t);
    const before=wire(b),original=wire(a);
    const calls=effects;
    const draft=checkpoints.snapshot(t,a);
    assert.ok(draft,'missing '+t+' checkpoint');
    const data=wire(draft.data);
    assert.equal(checkpoints.valid(t,data),true);
    assert.equal(checkpoints.valid(t,{...data,gameOver:true}),false);
    assert.equal(checkpoints.valid(t,{...data,constructor:{}}),false);
    assert.equal(checkpoints.valid(t,{...data,['__proto__']:{}}),false);
    assert.equal(checkpoints.valid(t,null),false);
    assert.equal(checkpoints.preview(t,b,{...data,outcome:{won:true}}),undefined);
    const next=checkpoints.preview(t,b,data);
    assert.ok(next,'missing '+t+' preview');
    assert.equal(typeof next.summary,'string');
    assert.ok(next.details.length && next.details.every(x=>typeof x==='string'));
    assert.deepEqual(wire(a),original,'snapshot mutated live state');
    assert.deepEqual(wire(b),before,'preview mutated receiving state');
    assert.equal(effects,calls,'preview touched rewards, storage, randomness or timers');
    for(const [key,value] of Object.entries(next.patch)){
        assert.ok(Object.hasOwn(b,key),t+' unknown field '+key);
        assert.notEqual(typeof value,'function');
        assert.ok(!['timerInterval','demoTimerHandle','leaderboard','isSubmitting'].includes(key));
    }
    Object.assign(b,next.patch);
    const reverse=checkpoints.snapshot(t,b);
    const expected=wire(a),received=wire(b);
    for(const key of Object.keys(expected)){
        if(['timerInterval','demoTimerHandle','$refs','leaderboard','isSubmitting'].includes(key))continue;
        if(t==='future'&&key==='timer')continue;
        if(t==='conway'&&['teams','dependencies'].includes(key))continue;
        if(t==='aria'&&key==='rules')continue;
        if(t==='regsim'&&key==='inputs')continue;
        if(t==='simulator'&&key==='finalMessage')continue;
        if(t==='escaperoom'&&key==='logs'&&!a.active)continue;
        assert.deepEqual(received[key],expected[key],t+' '+key);
    }
    if(!a.$refs)assert.deepEqual(reverse?.data,data,'must support onward transfer');
    assert.equal(effects,calls,'onward transfer triggered a side effect');
    return {b,data,next};
}
test('the three legacy adapters plus the new adapters cover the entire simulation catalog',()=>{
    assert.deepEqual([...checkpoints.ids,'bionicbank','omar2015','gemba'].sort(),catalog.sort());
});
const first={
    fintechattack(a){a.pickVector('lending');a.playCard('lowfees');},
    conway(a){a.teams=[{id:39,name:'Treasury',type:'silo'},{id:57,name:'Platform',type:'platform'}];a.toggleDependency(39,57);a.newTeamName='Operations';},
    escaperoom(a){a.resolveMove(a.gamePath[0].options[1]);},
    silobreaker(a){a.openBlockedRoute(0);a.selectTile('it-1','IT');a.routeTo('Business');a.selectTile('ops-3','Ops');a.timer=41;},
    strangler(a){a.startMigration(a.getAvailable()[0].id);},
    swampescape(a){a.makeChoice(0);},
    'national-rails'(a){a.applyChoice(a.currentDecision.choices[1].id);},
    andoncord(a){a.choose(a.currentScenario.options[0]);},
    workingsoftware(a){a.callVendorCEO();a.engageLawyers();a.applyApproach('demo');},
    clapforred(a){a.applyReaction(a.currentMeeting.reactions[0].id);},
    redscreen(a){a.timeElapsed=48;a.makeChoice(a.currentScenario.options[0].id);},
    bingo(a){a.toggleTile(2);a.toggleTile(7);a.mobileRow=4;},
    zombieroom(a){a.timer=160;a.useHint();a.submitDiagnosis(a.currentRoom.diagnoses.find(d=>!d.correct).id);},
    auditgame(a){a.makeChoice(a.currentScenario.actions[0].id);},
    regsim(a){a.selectedReg=a.regulations[2];a.inputs.legacyScore='87';},
    risksim(a){a.playCard('pilot');},
    govtightrope(a){a.makeChoice('medium');},
    hirefire(a){a.makeProjectChoice(a.getProjectActions().actions[0].id);},
    bubblesim(a){a.deployShield('exec');a.resolveRound();a.deployShield('budget');},
    lighthousescale(a){a.scaleDecision(3,'High');a.scaleDecision(2,'Med');},
    lighthouseconsole(a){a.choose(a.currentEvent.options[1]);},
    hipposim(a){a.makeChoice(a.strategies[0].id);},
    resistneg(a){a.chooseStrategy(Object.keys(a.currentArchetype.strategies)[1]);},
    bilingual90day(a){a.takeAction(a.currentPhaseDef.actions[0]);a.advancePhase();},
    roleplay(a){a.choose(a.currentScenario.nodes.start.options[1]);},
    whatif(a){a.choose(a.currentScenario.nodes.start.options[1]);},
    meridianday1(a){a.makeChoice(1);},
    instantloanmvp(a){for(let i=0;i<5;i++)a.chooseAction(a.actions[i].id);},
    simulator(a){a.makeChoice(0);},
    future(a){a.year++;a.calculateYearlyMath();a.triggerEvent(a.year);},
    aria(a){a.addRule();a.rules[2].note='Reserve Friday payroll';a.rules[2].amount=4.75;},
    selfdrive(a){a.makeChoice('override');},
    superbuilder(a){a.addService(a.availableServices[0].id);a.skipTurn();}
};
for(const t of checkpoints.ids){
    test(t+' · transfer both the initial setup and a real decision, without side effects',()=>{
        const a=start(t);
        transfer(t,a);
        first[t](a);
        const {data}=transfer(t,a);
        assert.ok(checkpoints.same(t,data,wire(data)));
        assert.equal(checkpoints.snapshot(t,{...a,gameOver:true}),undefined);
        assert.equal(checkpoints.snapshot(t,{...a,outcome:{won:true}}),undefined);
    });
}

test('resolves decision paths, delayed consequences and pending feedback at later rounds',()=>{
    const paths={
        'national-rails':a=>a.applyChoice(a.currentDecision.choices[3].id),
        andoncord:a=>a.choose(a.currentScenario.options[1]),
        clapforred:a=>a.applyReaction(a.currentMeeting.reactions.at(-1).id),
        meridianday1:a=>a.makeChoice(a.round===1?2:0),
        swampescape:a=>a.makeChoice(1),
        auditgame:a=>a.lastAction?a.nextTurn():a.makeChoice(a.currentScenario.actions[2].id),
        govtightrope:a=>a.lastChoice?a.nextScenario():a.makeChoice('medium'),
        hirefire:a=>a.projectDecisionMade?a.nextQuarter():a.makeProjectChoice(a.getProjectActions().actions[0].id),
        workingsoftware:a=>{if(a.currentReview)a.nextQuarter();else {a.callVendorCEO();a.applyApproach('docs');}},
        hipposim:a=>a.lastResult?a.nextRound():a.makeChoice(a.strategies.at(-1).id),
        selfdrive:a=>a.makeChoice('rule'),
        redscreen:a=>a.makeChoice(a.currentScenario.options[2].id),
        bubblesim:a=>a.skipShield(),
        resistneg:a=>a.strategyRevealed&&!a.canSecondAttempt()?a.nextRound():a.chooseStrategy(Object.keys(a.currentArchetype.strategies)[0]),
        lighthousescale:a=>a.scaleDecision(1,'Low'),
        superbuilder:a=>a.skipTurn(),
        lighthouseconsole:a=>a.choose(a.currentEvent.options.find(o=>!o.usesShield))
    };
    for(const [t,step] of Object.entries(paths)){
        const a=start(t);
        for(let j=0;j<18&&!a.gameOver&&!a.outcome&&!a.inDemo;j++){
            step(a);
            if(!a.gameOver&&!a.outcome) transfer(t,a);
        }
    }
});
test('routing replay preserves capital, selected tiles, expired rounds and review screens',()=>{
    const t='silobreaker',a=start(t);
    a.timer=47;
    for(const [i] of a.blockedRoutes.entries())a.openBlockedRoute(i);
    for(const r of a.requiredRoutes){
        a.selectTile(r.from,a.findTile(r.from).dept);
        a.routeTo(r.to);
    }
    assert.equal(a.roundActive,false);
    transfer(t,a);
    a.nextRound();
    a.timer=0;
    a.endRound();
    transfer(t,a);
    a.nextRound();
    a.selectTile('biz-3','Business');
    transfer(t,a);
});
test('Zombie Room keeps both attempts, fixes, hint penalties and the review phase',()=>{
    const t='zombieroom',a=start(t);
    first.zombieroom(a);
    a.submitDiagnosis(a.currentRoom.diagnoses.find(d=>d.correct).id);
    transfer(t,a);
    a.submitFix(a.currentRoom.fixes.find(d=>d.correct).id);
    transfer(t,a);
    a.nextRoom();
    transfer(t,a);
    const wrong=a.currentRoom.diagnoses.find(d=>!d.correct).id;
    a.submitDiagnosis(wrong);
    a.submitDiagnosis(wrong);
    transfer(t,a);
});
test('Demo Day accepts prior answers and unsent text without running a timer',()=>{
    const t='lighthouseconsole',a=start(t);
    for(let i=0;i<12;i++)a.choose(a.currentEvent.options.find(o=>!o.usesShield));
    assert.equal(a.inDemo,true);
    a.submitDemoAnswer('Start with a smaller live transaction.');
    a.demoTimer=113;
    a.$refs={demoAnswer:{value:'Half-written answer'}};
    const {b,next,data}=transfer(t,a);
    b.$refs={demoAnswer:{value:''}};
    next.afterApply(b);
    assert.equal(b.demoTimerHandle,null);
    assert.equal(b.$refs.demoAnswer.value,a.$refs.demoAnswer.value);
    assert.ok(checkpoints.same(t,data,{...data,seconds:112}));
    assert.ok(!checkpoints.same(t,data,{...data,draft:'new answer'}));
    assert.equal(checkpoints.preview(t,b,{...data,answers:['done','done','done']}),undefined);
});
test('a fresh clock starts once, only after the recipient requests it',()=>{
    const a=start('redscreen');
    first.redscreen(a);
    const {next,b}=transfer('redscreen',a);
    const listeners=new Set();
    const button={focus(){},remove(){}};
    const panel={
        ownerDocument:{createElement(){return button;}},prepend(){},
        addEventListener(k,fn){listeners.add(fn);},removeEventListener(k,fn){listeners.delete(fn);}
    };
    const before=effects;
    next.afterApply(b,panel);
    next.afterApply(b,panel);
    assert.equal(effects,before);
    assert.equal(listeners.size,1);
    for(const fn of listeners)fn({target:button});
    assert.equal(effects,before+1);
    assert.equal(listeners.size,0);
    assert.equal(b.timeElapsed,48);
});
test('Future Bank keeps the difference between a crisis and an already resolved year',()=>{
    const t='future',a=start(t);
    first.future(a);
    a.resolveEvent(a.activeEvent.choices[0]);
    transfer(t,a);
    while(a.year<2029){a.year++;a.calculateYearlyMath();}
    a.triggerEvent(a.year);
    transfer(t,a);
    a.resolveEvent(a.activeEvent.choices[0]);
    transfer(t,a);
    a.year++;a.calculateYearlyMath();
    transfer(t,a);
    a.isPlaying=false;
    assert.equal(checkpoints.snapshot(t,a),undefined);
});
test('a received graph uses local IDs and editable rules preserve all user fields',()=>{
    const c=start('conway');first.conway(c);
    const {b}=transfer('conway',c);
    assert.equal(b.hasDependency(b.teams[0].id,b.teams[1].id),true);
    assert.equal(b.newTeamName,'Operations');
    const a=start('aria');first.aria(a);a.removeRule(1);
    a.rules[0].threshold=123;
    const rules=transfer('aria',a).b.rules;
    assert.equal(rules[0].threshold,123);
    assert.equal(rules[1].note,a.rules[1].note);
});
test('rejects malformed and impossible paths before scoring, timers or storage',()=>{
    const cases={
        risksim:{choices:[2,2,2]},
        simulator:{choices:[0,1,0]},
        workingsoftware:{choices:[0],pending:false,escalations:[[2,1],[2,1]]},
        fintechattack:{vector:-1,choices:[[1,true]]},
        bubblesim:{choices:[0],selected:0},
        hirefire:{choices:[[0,0]],pending:true},
        hipposim:{choices:[[2,10,1]],pending:true},
        instantloanmvp:{choices:[[1,true]]},
        strangler:{choices:[[1,0,-1],[1,0,-1]],round:1},
        aria:{rules:[[0,1,Infinity,0,1,'x']]},
        conway:{teams:[['name',0]],links:[[0,1]],name:'',type:0},
        bingo:{order:Array.from({length:24},(_,i)=>i),row:2,marked:[0,1,2,3,4]},
        escaperoom:{name:'guest',path:[1,2,3],moves:[[0,true]]},
        zombieroom:{seconds:180,round:0,rooms:[[true,[],-1]]},
        silobreaker:{past:[],running:true,seconds:60,steps:[0],selected:-1},
        lighthouseconsole:{choices:[],answers:['unearned answer'],seconds:0,draft:''},
        future:{scenario:1,choices:[],year:2029,pending:false},
        roleplay:{scenario:0,choices:[1,1]},
        whatif:{scenario:0,choices:[1,1]}
    };
    const before=effects;
    for(const [t,d] of Object.entries(cases)){
        assert.equal(checkpoints.preview(t,make(t),d),undefined,t);
    }
    assert.equal(effects,before);
});
