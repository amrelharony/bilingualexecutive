const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const bank = require('../js/mascot/amr-bank-model.js');

function load(file) {
    const stores = {gamification: {trackGameComplete(){}, trackToolUse(){}, trackCalculation(){}}};
    let component;
    const Alpine = {
        data(name,create) { component = create; },
        store(name,value) { if(value)stores[name] = value;return stores[name]; }
    };
    const document = {addEventListener(name,run){if(name==='alpine:init')run();}};
    const source = fs.readFileSync(require.resolve('../js/components/'+file+'.js'),'utf8');
    vm.runInNewContext(source,{window:{},Alpine,document,setInterval:()=>1,clearInterval(){},_toast(){}});
    return file==='shared/gamification'?stores.gamification:component();
}

test('Strangler has a viable route with dependencies, fees, an idle loss and a clean replay',()=>{
    const game = load('sims/strangler-sim');
    const start=id=>game.startMigration(id,()=>.99);
    game.start();
    start('riskengine');start('reporting');
    assert.equal(game.metrics.totalSpent,0);
    ['crm','kyc','payments','lending'].forEach(start);
    game.endTurn();
    assert.equal(game.metrics.vendorCostPaid,50);
    start('reporting');game.endTurn();
    start('riskengine');game.endTurn();game.endTurn();game.endTurn();
    assert.ok(game.outcome.won);
    assert.equal(game.metrics.totalSpent,128);
    assert.equal(game.metrics.vendorCostPaid,90);
    assert.equal(game.outcome.budgetRemaining,game.startingBudget-218);
    game.restart();assert.equal(game.outcome,null);game.start();
    for(let n=0;n<game.maxRounds;n++)game.endTurn();
    assert.equal(game.outcome.reason,'budget-exhausted');
    assert.equal(game.outcome.won,false);
});

test('Lighthouse enforces its budget and clears both controls on replay',()=>{
    const game = load('sims/lighthouse-scale');
    game.start();game.teamCount=3;game.trainingLevel='High';
    assert.equal(game.projectedCost,75);
    const play=(teams,level)=>game.scaleDecision(teams,level,()=>.5);
    play(3,'High');play(3,'High');
    assert.equal(play(3,'High'),false);
    assert.equal(game.metrics.budget,50);assert.equal(game.round,3);
    play(2,'High');play(0,'Low');play(0,'Med');play(0,'High');
    assert.equal(game.outcome.trainingSpend,200);
    assert.equal(game.outcome.budgetRemaining,0);
    assert.match(game.outcome.endingDescription,/Remaining budget \$0M/);
    game.restart();assert.equal(game.outcome,null);game.start();
    assert.equal(game.teamCount,1);assert.equal(game.trainingLevel,'Med');
});

test('Bionic Bank distinguishes low allocation from critical compliance failure',()=>{
    const game=load('sims/bionic-bank');
    for(const level of ['min','standard','max']){
        game.start();
        if(level!=='standard')for(const p of game.processes)game.setAiPercent(p.id,level==='min'?0:p.maxAi);
        game.finalize();
        if(level==='max'){
            assert.equal(game.outcome.archetype,'Compliance Recovery');
            assert.equal(game.outcome.won,false);
        }else if(level==='min')assert.equal(game.outcome.archetype,'Cautious Modernizer');
        else assert.notEqual(game.outcome.archetype,'Compliance Recovery');
        assert.ok(game.outcome.endingDescription);
        game.restart();assert.equal(game.outcome,null);
    }
});

test('Silo rewards one reachable combo per round and detects unaffordable final moves',()=>{
    const game=load('sims/silo-breaker');
    const route=r=>{ game.selectTile(r.from,game.findTile(r.from).dept);game.routeTo(r.to); };
    game.start();
    for(let n=0;n<3;n++){
        if(n)game.nextRound();
        game.blockedRoutes.forEach((_,i)=>game.openBlockedRoute(i));
        game.requiredRoutes.forEach(route);
        assert.equal(game.metrics.comboBonus,3*(n+1));
    }
    assert.equal(game.outcome.score,100);assert.equal(game.metrics.totalRouted,15);
    game.restart();game.start();game.politicalCapital=0;
    assert.equal(game.outOfMoves,false);
    game.requiredRoutes.forEach(route);
    assert.equal(game.outOfMoves,true);
    game.endRound();assert.equal(game.round,1);assert.equal(game.roundActive,false);
});

test('Aria describes zero, above, below and notification-only rules accurately',()=>{
    const aria=load('sims/aria-builder');
    aria.outcome={vaults:{},ruleConfig:[
        {when:'savings_below',threshold:0,action:'alert_only',target:'savings',amount:500},
        {when:'surplus_above',threshold:120,action:'sweep',target:'tax_vault',amount:25}
    ]};
    const prompt=aria.generatePrompt();
    assert.match(prompt,/savings_below \(<\$0\): alert_only\n/);
    assert.match(prompt,/surplus_above \(>\$120\): sweep 25% → tax_vault/);
    assert.ok(!prompt.includes('$500'));
});

test('Conway rejects blank and case-insensitive duplicate names',()=>{
    const game=load('sims/conway-sim');
    for(const name of ['  ','Accounting  team','  ACCOUNTING team ','Risk']){
        game.newTeamName=name;game.addTeam();
    }
    assert.deepEqual(Array.from(game.teams,t=>t.name),['Accounting team','Risk']);
    assert.equal(new Set(game.teams.map(t=>t.id)).size,2);
});

test('Distinct completions, group order and session XP each unlock their own badge once',()=>{
    for(const order of ['srf','sfr','rfs','rsf','fsr','frs']){
        const profile=load('shared/gamification');
        Object.assign(profile,{_initialized:true,_save(){},_notify(){},session:{groups:[],tools:[],xpEarned:0}});
        for(const id of order){
            profile.trackToolUse(id,{s:'sims',r:'radar',f:'forge'}[id]);
            assert.equal(profile.achievements.includes('triple_threat'),profile.session.groups.length===3);
        }
        const sims=['strangler','govtightrope','auditgame','bionicbank','lighthousescale'];
        sims.forEach(id=>profile.trackToolUse(id,'sims'));
        for(const id of sims){
            profile.recordSimulation(id);profile.recordSimulation(id);
            assert.equal(profile.achievements.includes('sim_veteran'),id===sims.at(-1));
        }
        profile.session.xpEarned=460;profile.trackGameComplete(true);
        profile.trackToolUse('more','sims');
        assert.equal(profile.achievements.filter(id=>id==='session_champ').length,1);
    }
});

test('Bank separates application starts, completed accounts, failures and rates',()=>{
    const ask=q=>bank.discuss(bank.initial(),null,{},'ceo',q).response;
    assert.match(ask('Will at least 950 applicants start an application?'),/1000 applicants.*above 950 applicants/);
    assert.match(ask('How many applicants failed to complete their application?'),/390 incomplete applications/);
    assert.match(ask('How many people completed applications?'),/610 completed accounts/);
    assert.match(ask('What percentage of applicants complete their application?'),/61% completion/);
    assert.match(ask('How many minutes will it take to complete an application?'),/Which measure/);
});

test('Every subsequent bank decision and restored draft starts with an affordable choice',()=>{
    let next=bank.initial();
    for(let round=0;round<5;round++)next=bank.commit({...next,plan:round===2?1:0},null,{},true);
    assert.equal(next.budget,1);
    assert.equal(bank.preview(next).affordable,true);
    assert.equal(bank.preview(bank.restore({...next,plan:0})).affordable,true);
    assert.equal(bank.commit({...next,plan:0},null,{},true),null);
});
