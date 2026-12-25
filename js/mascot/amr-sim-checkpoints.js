/* Cross-device checkpoints contain decisions, never an Alpine object. Resolve every
   selection against this device's catalog and replay the exercise on a detached
   model. No start, finish, storage, reward, random draw or timer runs in preview. */
(() => {
    'use strict';

    const adapters = new Map();
    const owns = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
    const int = (max,min=0) => v => Number.isInteger(v) && v>=min && v<=max;
    const bit = v => typeof v==='boolean';
    const note = max => v => typeof v==='string' && v.length<=max && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
    const list = (max,check,min=0) => v => Array.isArray(v) && v.length<=max && v.length>=min &&
        Object.keys(v).length===v.length && v.every((x,i)=>owns(v,i)&&check(x,i));
    const tuple = (...checks) => list(checks.length,(x,i)=>checks[i](x),checks.length);
    const unique = a => new Set(a).size===a.length;
    const guard = ok => { if(!ok) throw Error('Incompatible simulation'); };
    const finished = () => guard(false);
    const at = (options,i) => {guard(int(options.length-1)(i));return options[i];};
    const by = (options,value,key='label') => options.findIndex(o=>o[key]===value);
    const id = (options,value) => by(options,value,'id');
    const names = s => s ? s.split(' ') : [];
    const tools = (tool,fields,read,replay,check=()=>true) => adapters.set(tool,{fields,read,replay,check});

    // Explicit local method and scenario lists. Mutations are confined to the
    // fresh seed and its own properties. Shared scenario tables are read-only.
    function model(a,dependencies,seed={}) {
        const base=Object.create(null);
        for(const name of names(dependencies)){
            const descriptor=Object.getOwnPropertyDescriptor(a,name);
            if(descriptor?.get) Object.defineProperty(base,name,{get:descriptor.get});
            else base[name]=a[name];
        }
        Object.assign(base,{
            endGame:finished, finishGame:finished, _saveStats:finished, _end:finished,
            startTimer(){}, stopTimer(){}, playSimulation(){}, resumeDemoTimer(){}
        });
        const state=Object.create(base);
        for(const [k,v] of Object.entries({active:true,gameOver:false,history:[],outcome:null,...seed})) {
            if(owns(a,k))state[k]=v;
        }
        return state;
    }
    function result(state,summary,details,afterApply) {
        guard(!state.gameOver && !state.outcome);
        return {patch:{...state},summary,details:details.length?details:['Ready for the first decision.'],afterApply};
    }
    function valid(tool,data) {
        try {
            const ad=adapters.get(tool);
            if(!ad || !data || typeof data!=='object' || Array.isArray(data))return false;
            const proto=Object.getPrototypeOf(data);
            if(proto!==null && Object.getPrototypeOf(proto)!==null)return false;
            const keys=Object.keys(ad.fields);
            return Reflect.ownKeys(data).length===keys.length && keys.every(k=>
                owns(data,k) && owns(Object.getOwnPropertyDescriptor(data,k),'value') && ad.fields[k](data[k])) && ad.check(data);
        } catch {return false;}
    }
    function preview(tool,a,data) {
        if(!a || !valid(tool,data))return;
        try {
            if(a.loading || a.simulating || a.isSubmitting)return;
            return adapters.get(tool).replay(a,data);
        } catch { /* Local scenario mismatch or an impossible decision path. */ }
    }
    function snapshot(tool,a) {
        const adapter=adapters.get(tool);
        if(!adapter || !a || a.gameOver || a.outcome || a.loading || a.simulating || a.isSubmitting)return;
        try{
            const value=adapter.read(a);
            if(!value || !valid(tool,value))return;
            const data=JSON.parse(JSON.stringify(value));
            const rebuilt=preview(tool,a,data);
            if(rebuilt)return {data,summary:rebuilt.summary,details:rebuilt.details};
        } catch { /* No partially reconstructed draft. */ }
    }
    function same(tool,previous,current) {
        if(!previous || !current)return previous===current;
        if(!valid(tool,previous)||!valid(tool,current))return false;
        // Timer ticks alone must not invalidate the send confirmation.
        const stable=d=>JSON.stringify(d,(k,v)=>k==='seconds' ? undefined : v);
        return stable(previous)===stable(current);
    }
    const decisions=(s,details,pending=false)=>result(s,details.length+' decisions'+(pending?' · reviewing feedback':''),details);
    const active=read=>a=>a.active && read(a);
    const pendingValid=d=>!d.pending||d.choices.length>0;
    const review=(d,i)=>i===d.choices.length-1&&d.pending;
    function fields(a,values) {
        const set=()=>{for(const [name,value] of Object.entries(values))if(a.$refs?.[name])a.$refs[name].value=String(value);};
        if(a.$nextTick)a.$nextTick(set); else set();
    }
    function drawFor(event,count) {
        let first=true;
        return ()=>{if(first){first=false;return event<0 ? .99 : 0;}return (event+.5)/count;};
    }

    // Sequential scenarios. Labels only identify the sender's selection during
    // capture. The wire contains option indexes, never effects or narrative.
    function series(tool,{max,n=3,source='history',key='choice',pending,options,seed,dependencies,initialize,play,next}) {
        const schema={choices:list(max,int(n-1))};
        if(pending)schema.pending=bit;
        tools(tool,schema,active(a=>{
            const entries=a[source].filter(h=>h.decisionId!=='delayed');
            const data={choices:entries.map((h,i)=>by(options(a,i),h[key]))};
            if(pending)data.pending=!!a[pending];
            return data;
        }),(a,d)=>{
            const s=model(a,dependencies,seed());
            initialize(s);
            const details=[];
            for(const [i,index] of d.choices.entries()){
                const option=at(options(s,i),index);
                details.push(option.label);
                play(s,option,index);
                if(next && !review(d,i))next(s);
            }
            return decisions(s,details,d.pending);
        },pendingValid);
    }
    series('national-rails',{
        max:3,n:4,options:(a,i)=>a.decisions[i].choices,
        seed:()=>({quarter:0,state:{apiReadiness:20,regulatorTrust:40,customerAdoption:0,feeRevenue:100,defaultChannelClaim:0,partnerCount:0}}),
        dependencies:'maxQuarters decisions advance applyChoice',initialize:s=>s.advance(),play:(s,o)=>s.applyChoice(o.id)
    });
    series('andoncord',{
        max:5,source:'log',options:(a,i)=>a.scenarios[i].options,
        seed:()=>({round:0,log:[],choiceFlags:{},metrics:{bankRisk:20,careerTrajectory:50,culturalDebt:50,psychSafety:50}}),
        dependencies:'maxRounds scenarios advance choose',initialize:s=>s.advance(),play:(s,o)=>s.choose(o)
    });
    series('clapforred',{
        max:4,key:'reaction',options:(a,i)=>a.meetings[i].reactions,
        seed:()=>({round:0,culture:{psychSafety:20,redLightCount:0,greenLightLies:5,executiveTrust:30,stockPrice:1.01}}),
        dependencies:'maxRounds meetings advance applyReaction',initialize:s=>s.advance(),play:(s,o)=>s.applyReaction(o.id)
    });
    series('govtightrope',{
        max:6,key:'choice',pending:'lastChoice',options:(a,i)=>a.scenarios[i].options,
        seed:()=>({round:0,drift:0,driftDirection:null,consecutiveSame:0,choiceFlags:{},metrics:{innovationSpeed:60,riskControl:60}}),
        dependencies:'scenarios loadRound makeChoice nextScenario',initialize:s=>s.loadRound(),
        play:(s,o)=>s.makeChoice(o.id),next:s=>s.nextScenario()
    });
    series('meridianday1',{
        max:7,options:(a,i)=>a.getDecisions()[i].choices,
        seed:()=>({round:0,metrics:{political:50,tech:50,morale:50},delayedEffects:[]}),
        dependencies:'maxRounds getDecisions loadRound makeChoice',initialize:s=>s.loadRound(),
        play:(s,o,index)=>s.makeChoice(index)
    });
    series('swampescape',{
        max:4,options:(a,i)=>a.getDecisions()[i].choices,
        seed:()=>({round:0,metrics:{dataQuality:30,teamMorale:60,budget:100},choiceFlags:{},consecutiveNegative:0,narratorMood:'neutral'}),
        dependencies:'getDecisions _governanceNarrative _governanceChoices _futureNarrative _futureChoices narrator loadRound makeChoice',
        initialize:s=>s.loadRound(),play:(s,o,index)=>s.makeChoice(index)
    });
    series('risksim',{
        max:2,n:4,key:'tactic',options:a=>a.cards,
        seed:()=>({round:0,metrics:{trust:40,velocity:60,patience:3}}),
        dependencies:'cards scenarios loadRound playCard',initialize:s=>s.loadRound(),
        play:(s,o)=>{
            // This component records an immediate loss inline, before endGame.
            guard(s.metrics.trust+o.math.trust-(s.round===0&&o.id==='speed'?10:0)>0);
            s.playCard(o.id);
        }
    });
    tools('simulator',{choices:list(2,int(1))},
        active(a=>({choices:a.history.map((h,i)=>by(a.scenarios[i].choices,h.decision,'text'))})),(a,d)=>{
            const s=model(a,'scenarios makeChoice',{step:0,finalMessage:'',metrics:{politicalCapital:50,velocity:10,risk:50}});
            for(const i of d.choices){at(s.scenarios[s.step].choices,i);s.makeChoice(i);}
            return decisions(s,s.history.map(h=>h.decision));
        });
    for(const tool of ['roleplay','whatif']){
        const negotiation=tool==='roleplay';
        tools(tool,{scenario:int(0),choices:list(negotiation?4:2,int(1))},active(a=>{
            let node='start';
            const choices=a.history.map(h=>{
                const options=a.currentScenario.nodes[node].options;
                const i=by(options,negotiation?h.choice:h.decision,'text');
                node=at(options,i).next;
                return i;
            });
            return {scenario:id(a.scenarios,a.currentScenario.id),choices};
        }),(a,d)=>{
            const s=model(a,'choose',{result:null,finalMessage:null,currentNode:'start',currentScenario:at(a.scenarios,d.scenario),
                metrics:negotiation?{trust:50,leverage:50,patience:3}:{capital:100,innovation:20,stability:80}});
            for(const i of d.choices)s.choose(at(s.currentScenario.nodes[s.currentNode].options,i));
            guard(owns(s.currentScenario.nodes,s.currentNode));
            return result(s,s.currentScenario.title,s.history.map(h=>negotiation?h.choice:h.decision));
        });
    }
    const autonomous=['ai','override','rule'];
    tools('selfdrive',{choices:list(5,int(2))},active(a=>({choices:a.history.map(h=>autonomous.indexOf(h.actionKey))})),(a,d)=>{
        const s=model(a,'events maxRounds loadRound makeChoice',{round:0,aiConfidence:50,aiBoldness:50,metrics:{health:50,satisfaction:50,trust:50}});
        s.loadRound();
        for(const i of d.choices)s.makeChoice(autonomous[i]);
        return decisions(s,s.history.map(h=>h.event+' · '+h.action));
    });

    // Feedback screens are distinct states. Track whether the user has already
    // advanced, even when the decision counter itself already moved forward.
    tools('auditgame',{auditor:int(2),choices:list(8,int(2)),pending:bit},active(a=>({
        auditor:id(a.auditorPersonalities,a.auditorPersonality.id),
        choices:a.history.map((h,i)=>by(a.scenarios[i].actions,h.action)),pending:!!a.lastAction
    })),(a,d)=>{
        const s=model(a,'scenarios loadRound canAfford makeChoice nextTurn getCompoundVelocityBoost',{
            round:0,metrics:{auditScore:0,velocity:0,budget:100},automationInvestments:[],surpriseTriggered:false,
            auditorPersonality:at(a.auditorPersonalities,d.auditor)
        });
        // Drafts from before the budget check may hold more than it allows.
        Object.defineProperty(s,'canAfford',{value:()=>true});
        s.loadRound();
        for(const [i,index] of d.choices.entries()){
            s.makeChoice(at(s.currentScenario.actions,index).id);
            if(!review(d,i))s.nextTurn();
        }
        return result(s,'Audit · '+s.auditorPersonality.label,s.history.map(h=>h.action));
    },pendingValid);
    tools('workingsoftware',{choices:list(8,int(2)),pending:bit,escalations:list(2048,tuple(int(8,1),int(1)))},
        active(a=>({choices:a.history.map(h=>id(a.reviewApproaches,h.approachId)),pending:!!a.currentReview,escalations:a.escalations})),(a,d)=>{
            const s=model(a,'maxQuarters events reviewApproaches advance applyApproach nextQuarter',{
                quarter:0,escalations:[],state:{spent:0,visiblePct:85,actualPct:15,qualityScore:50,scopeStability:80,
                    vendorTrust:70,executiveCalls:0,lawyerOnCall:false}});
            s.advance();
            let j=0;
            for(let i=0;i<=d.choices.length;i++){
                while(d.escalations[j]?.[0]===s.quarter) {
                    const [q,lawyer]=d.escalations[j++];
                    s.escalations.push([q,lawyer]);
                    // No toasts during a preview.
                    if(lawyer){guard(!s.state.lawyerOnCall);s.state.lawyerOnCall=true;s.state.vendorTrust=Math.max(0,s.state.vendorTrust-15);}
                    else{s.state.executiveCalls++;s.state.vendorTrust=Math.max(0,s.state.vendorTrust-5);s.state.qualityScore=Math.min(100,s.state.qualityScore+3);}
                }
                if(i===d.choices.length)break;
                s.applyApproach(at(s.reviewApproaches,d.choices[i]).id);
                if(review(d,i))break;
                s.nextQuarter();
            }
            guard(j===d.escalations.length);
            const details=s.history.map(h=>'Q'+h.quarter+' · '+h.approach);
            if(s.state.executiveCalls)details.push('Vendor CEO calls · '+s.state.executiveCalls);
            if(s.state.lawyerOnCall)details.push('Outside counsel engaged');
            return result(s,'Quarter '+s.quarter+(d.pending?' · review':''),details);
        },pendingValid);
    tools('hipposim',{choices:list(4,tuple(int(3),int(9),int(5))),pending:bit},active(a=>({
        choices:a.history.map(h=>[by(a.strategies,h.strategy,'name'),...h.dice]),pending:!!a.lastResult
    })),(a,d)=>{
        const s=model(a,'scenarios strategies loadRound makeChoice nextRound',{
            round:0,metrics:{dataInfluence:0,politicalCapital:50},strategyUsageCount:{}});
        s.loadRound();
        for(const [i,[strategy,influence,politics]] of d.choices.entries()){
            const draws=[(influence+.5)/10,(politics+.5)/6];
            s.makeChoice(at(s.strategies,strategy).id,()=>draws.shift());
            if(!review(d,i))s.nextRound();
        }
        return decisions(s,s.history.map(h=>h.hippo+' · '+h.strategy),d.pending);
    },pendingValid);
    tools('hirefire',{choices:list(4,tuple(int(2),int(2,-1))),pending:bit},active(a=>({
        choices:a.projectMode.quarterData.map((q,i)=>[id(a.getProjectActions.call({quarter:i,projectMode:a.projectMode}).actions,q.actionId),
            by(a.randomEvents,a.history[i].event,'name')]),pending:a.projectDecisionMade
    })),(a,d)=>{
        const s=model(a,'totalQuarters productQuarters loadQuarter getProjectActions makeProjectChoice processProductQuarter nextQuarter',{
            quarter:0,metrics:{},projectMode:{totalCost:0,hireCost:0,salaryCost:0,rampWaste:0,knowledge:0,delivery:0,
                cumulativeOutput:0,headcount:0,knowledgeLossCost:0,quarterData:[]},
            productMode:{totalCost:0,knowledge:0,delivery:0,cumulativeOutput:0,compoundBonus:0,quarterData:[]}});
        s.loadQuarter();
        for(const [i,[choice,eventIndex]] of d.choices.entries()){
            const event=eventIndex<0?null:at(a.randomEvents,eventIndex);
            guard(!event || event.quarter===s.quarter+1);
            Object.defineProperty(s,'rollRandomEvent',{value:()=>event,configurable:true});
            s.makeProjectChoice(at(s.getProjectActions().actions,choice).id);
            if(!review(d,i))s.nextQuarter();
        }
        return decisions(s,s.projectMode.quarterData.map(q=>q.action),d.pending);
    },pendingValid);

    tools('resistneg',{round:int(2),choices:list(3,list(2,int(3),1))},active(a=>({
        round:a.round,choices:a.archetypes.map(o=>a.history.filter(h=>h.archetypeId===o.id)
            .map(h=>Object.keys(o.strategies).indexOf(h.strategyKey))).filter(group=>group.length)
    })),(a,d)=>{
        const s=model(a,'maxRounds archetypes loadRound chooseStrategy canSecondAttempt nextRound',{
            round:0,cumulativeTrust:0,metrics:{totalReduced:0,roundsWon:0,overallScore:0}});
        s.loadRound();
        for(const [round,attempts] of d.choices.entries()){
            for(const i of attempts){
                // The best strategy now converts at once. Older drafts may hold a second try.
                if(s.selectedStrategy?.won)break;
                guard(!s.strategyRevealed||s.canSecondAttempt());
                s.chooseStrategy(at(Object.keys(s.currentArchetype.strategies),i));
            }
            if(round<d.round)s.nextRound();
        }
        return result(s,'Conversation '+(d.round+1),s.history.map(h=>h.archetype+' · '+h.strategy));
    },d=>d.choices.length===d.round||d.choices.length===d.round+1);
    tools('bilingual90day',{phase:int(3,1),choices:list(13,tuple(int(3,1),int(5)))},active(a=>({
        phase:a.phase,choices:a.log.map(h=>[h.phase,by(a.phaseDefs[h.phase].actions,h.action)])
    })),(a,d)=>{
        const s=model(a,'phaseDefs canTakeAction takeAction advancePhase',{
            phase:1,log:[],rituals:{gembaWalkCount:0,reverseMentorFound:false,greenLightAuditDone:false,clayLayerMapped:false,
                lighthouseSelected:false,bubbleNegotiated:false,zombieKilled:false,twoInBoxAppointed:false,demoDayHeld:false,
                flowMetricsRolled:false,clayUltimatum:false},
            metrics:{credibility:50,executionVelocity:30,politicalCapital:60,signalQuality:40}});
        for(const [phase,i] of d.choices) {
            guard(phase>=s.phase && phase<=d.phase);
            while(s.phase<phase)s.advancePhase();
            const action=at(s.phaseDefs[phase].actions,i);
            // Older drafts may hold the same walk more than once.
            if(action.increment&&!s.canTakeAction(action))continue;
            guard(s.canTakeAction(action));
            s.takeAction(action);
        }
        while(s.phase<d.phase)s.advancePhase();
        return result(s,'Phase '+d.phase,s.log.map(h=>h.action));
    });

    // Random events that already happened travel as indexes or bounded dice.
    // New events use the receiving device's normal random source.
    tools('fintechattack',{vector:int(2,-1),choices:list(2,tuple(int(5),bit))},active(a=>({
        vector:id(a.vectors,a.attackVector?.id),choices:a.history.map((h,i)=>[id(a.cards,a.cardsPlayed[i]),!!h.regulatoryEvent])
    })),(a,d)=>{
        const s=model(a,'vectors cards maxRounds bankCounterResponses synergies totalMarketCustomers marketSharePct pickVector playCard',{
            phase:1,round:0,attackVector:null,cardsPlayed:[],finesReceived:0,bankDefenseLog:[],
            metrics:{customers:0,revenue:0,brandTrust:50,regulatoryRisk:10,marketShare:0}});
        if(d.vector>=0)s.pickVector(at(s.vectors,d.vector).id);
        for(const [i,fined] of d.choices)s.playCard(at(s.cards,i).id,()=>fined?0:.99);
        const details=s.history.map(h=>h.card+(h.regulatoryEvent?' · regulatory fine':''));
        if(s.attackVector)details.unshift(s.attackVector.label||s.attackVector.name);
        return result(s,'Attack · round '+s.round,details);
    },d=>(d.vector>=0||!d.choices.length)&&unique(d.choices.map(c=>c[0])));
    tools('strangler',{round:int(8,1),choices:list(512,tuple(int(8,1),int(5),int(3,-1)))},active(a=>({
        round:a.round,choices:a.history.filter(h=>h.capId).map(h=>[h.round,id(a.capabilities,h.capId),h.eventIndex])
    })),(a,d)=>{
        const s=model(a,'capabilities riskEvents maxRounds startMigration endTurn',{
            round:1,vendorCostBase:60,migrated:[],inProgress:[],parallelThisTurn:0,
            metrics:{budget:a.startingBudget,totalSpent:0,vendorCostPaid:0,migratedCount:0,riskEventsHit:0,totalRiskCost:0}});
        for(const [round,index,event] of d.choices){
            guard(round>=s.round&&round<=d.round);
            while(s.round<round)s.endTurn();
            const n=s.history.length;
            s.startMigration(at(s.capabilities,index).id,drawFor(event,s.riskEvents.length));
            guard(s.history.length===n+1&&s.history[n].eventIndex===event);
        }
        while(s.round<d.round)s.endTurn();
        return result(s,'Migration · quarter '+s.round,s.history.map(h=>h.message));
    });
    tools('bubblesim',{choices:list(4,int(4,-1)),selected:int(4,-1)},active(a=>({
        choices:a.history.map(h=>by(a.shields,h.shield,'name')),selected:id(a.shields,a.selectedShield?.id)
    })),(a,d)=>{
        const s=model(a,'maxRounds loadRound deployShield resolveRound skipShield',{
            round:0,selectedShield:null,shields:a.shields.map(o=>({...o,used:false})),attacks:a.attacks.map(o=>({...o,escalated:false})),
            metrics:{hp:100,shieldsUsed:0,damageBlocked:0,damageTaken:0,synergyBonus:0,politicalFallout:false}});
        s.loadRound();
        const choose=i=>{const o=at(s.shields,i);guard(!o.used);s.deployShield(o.id);};
        for(const i of d.choices){
            if(i<0)s.skipShield();
            else{choose(i);s.resolveRound();}
        }
        const details=s.history.map(h=>h.attack+' · '+h.shield);
        if(d.selected>=0){choose(d.selected);details.push('Ready · '+s.selectedShield.name);}
        return result(s,'Shield · round '+(s.round+1),details);
    });
    const levels=['Low','Med','High'];
    tools('lighthousescale',{choices:list(5,tuple(int(2),list(3,int(3,-3)))),teams:int(3),training:int(2)},active(a=>({
        choices:a.history.map(h=>[levels.indexOf(h.trainingLevel),h.qualityRolls]),
        teams:a.teamCount,training:levels.indexOf(a.trainingLevel)
    })),(a,d)=>{
        const s=model(a,'maxRounds trainingLevels scaleDecision',{
            round:1,milestoneHit:false,teams:[{id:1,name:'Lighthouse Team',quality:100,launched:0}],
            metrics:{totalTeams:1,avgQuality:100,execPatience:100,culturalResistance:2,trainingSpend:0,budget:200}});
        for(const [level,rolls] of d.choices){
            let j=0;
            guard(s.scaleDecision(rolls.length,levels[level],()=>Math.min(.99,(rolls[j++]+3)/6)) !== false);
        }
        const details=s.history.map(h=>'Q'+h.round+' · '+h.newTeams+' teams · '+h.trainingLevel+' training');
        details.push('Next · '+d.teams+' teams · '+levels[d.training]+' training');
        return result(s,'Scaling · quarter '+s.round,details,
            live=>{live.teamCount=d.teams;live.trainingLevel=levels[d.training];});
    });
    tools('instantloanmvp',{choices:list(11,tuple(int(5),bit))},
        active(a=>({choices:a.history.map(h=>[id(a.actions,h.actionId),!!h.event])})),(a,d)=>{
            const s=model(a,'maxWeeks actions _clamp chooseAction',{week:1,currentEvent:null,
                state:{buildProgress:5,policyTightness:50,customerSat:30,regulatorScrutiny:30,modelDefaultRate:6.5,
                    politicalCapital:50,engineerHeadcount:4,uatPassRate:60,approvalsToDate:0,defaultsToDate:0}});
            Object.defineProperty(s,'randomEvents',{value:a.randomEvents.map(e=>({...e,test:()=>d.choices[e.week-1]?.[1]}))});
            for(const [choice,event] of d.choices){
                s.chooseAction(at(s.actions,choice).id);
                guard(!!s.currentEvent===event);
            }
            // Restore a reference to the original local event, never a replay function.
            if(s.currentEvent)s.currentEvent=a.randomEvents.find(e=>e.week===s.week-1);
            return result(s,'Loan pilot · week '+s.week,s.history.map(h=>h.action+(h.event?' · '+h.event:'')));
        });
    tools('superbuilder',{choices:list(5,tuple(int(5,-1),int(4,-1)))},active(a=>({
        choices:a.history.map(h=>[by(a.availableServices,h.added),by(a.randomEvents,h.event)])
    })),(a,d)=>{
        const s=model(a,'availableServices randomEvents maxTurns adjacencyMatrix totalServices networkEffect remainingServices getServiceCost addService skipTurn',{
            turn:1,platformPoints:100,services:[{id:'banking',label:'Banking'}],lastEvent:null,costEscalation:0,
            metrics:{users:10000,retention:50,lockIn:20,revenuePerUser:5}});
        for(const [i,event] of d.choices){
            if(i<0){guard(event<0);s.skipTurn();continue;}
            const service=at(s.availableServices,i);
            guard(!s.services.some(o=>o.id===service.id) && s.getServiceCost(service)<=s.platformPoints);
            s.addService(service.id,drawFor(event,s.randomEvents.length));
        }
        return result(s,'Super app · turn '+s.turn,s.history.map(h=>h.added+(h.event?' · '+h.event:'')));
    });
    tools('escaperoom',{name:note(512),path:list(3,int(4)),moves:list(2,tuple(int(2),bit))},a=>({
        name:a.playerName,path:a.active?a.gamePath.map(o=>id(a.allLevels,o.id)):[],moves:a.active?a.moves:[]
    }),(a,d)=>{
        const s=model(a,'resolveMove',{playerName:d.name,active:!!d.path.length,gamePath:d.path.map(i=>at(a.allLevels,i)),
            level:d.path.length?1:0,hp:100,score:0,playStyle:{manual:0,legacy:0,modern:0},moves:[],
            logs:d.path.length?['SYSTEM: Connected to Corporate Network...','SYSTEM: Threat Scanning...']:[]});
        const details=d.name?['Agent · '+d.name]:[];
        for(const [i,failed] of d.moves){
            const choice=at(s.gamePath[s.level-1].options,i);
            guard(failed?choice.risk>0:choice.risk<100);
            details.push(choice.label+(failed?' · failed':''));
            s.resolveMove(choice,()=>failed?0:.9999);
        }
        return result(s,s.level?'Level '+s.level:'Agent setup',details);
    },d=>d.path.length===0?!d.moves.length:d.path.length===3&&unique(d.path)&&!!d.name);

    // Form and board tools. Preserve drafts, board order and relationships with
    // compact local indexes. A result is always recalculated on the recipient.
    const teamTypes=['silo','squad','platform','gatekeeper'];
    tools('conway',{teams:list(96,tuple(note(512),int(3))),links:list(9120,tuple(int(95),int(95))),name:note(512),type:int(3)},
        a=>({teams:a.teams.map(t=>[t.name,teamTypes.indexOf(t.type)]),links:a.dependencies.map(e=>[id(a.teams,e.from),id(a.teams,e.to)]),
            name:a.newTeamName,type:teamTypes.indexOf(a.newTeamType)}),(a,d)=>{
            const s=model(a,'computeTopology',{teams:d.teams.map(([name,type],i)=>({id:i+1,name,type:teamTypes[type]})),
                newTeamName:d.name,newTeamType:teamTypes[d.type],dependencies:[],metrics:{couplingScore:0,velocity:100,archType:'Greenfield'}});
            const links=new Set();
            for(const [from,to] of d.links){
                guard(from!==to&&!links.has(from+':'+to));
                links.add(from+':'+to);
                s.dependencies.push({from:at(s.teams,from).id,to:at(s.teams,to).id});
            }
            if(s.teams.length)s.computeTopology();
            const details=s.teams.map((t,i)=>{
                const targets=d.links.filter(([from])=>from===i).map(([,to])=>s.teams[to].name);
                return t.name+' · '+t.type+(targets.length?' → '+targets.join(', '):'');
            });
            if(d.name)details.push('New team · '+d.name+' · '+s.newTeamType);
            return result(s,s.teams.length+' teams · '+s.dependencies.length+' dependencies',details);
        },d=>d.teams.every(t=>!!t[0]));
    tools('bingo',{order:list(24,int(23),24),marked:list(24,int(24)),row:int(5,1)},active(a=>{
        const deck=[...a.library.positive,...a.library.negative];
        return {order:a.board.filter(t=>t.id!==12).map(t=>deck.indexOf(t.text)),
            marked:a.board.filter(t=>t.id!==12&&t.selected).map(t=>t.id),row:a.mobileRow};
    }),(a,d)=>{
        const deck=[...a.library.positive,...a.library.negative];
        const texts=d.order.map(i=>at(deck,i));
        texts.splice(12,0,'BILINGUAL MINDSET');
        const board=texts.map((text,i)=>({id:i,text,type:i===12?'neutral':a.library.positive.includes(text)?'good':'bad',
            selected:i===12||d.marked.includes(i)}));
        const s=model(a,'calculateMetrics checkWin',{mobileRow:d.row,board,metrics:{score:0,toxicity:0,status:'IN SESSION'}});
        guard(!s.checkWin());
        s.calculateMetrics();
        return result(s,'Bingo · row '+d.row,d.marked.map(i=>board[i].text));
    },d=>unique(d.order)&&unique(d.marked)&&!d.marked.includes(12));
    const indicators=['legacyScore','cloudAdoption','dataGovernance'];
    tools('regsim',{reg:int(3,-1),values:list(3,int(100),3)},a=>({
        reg:id(a.regulations,a.selectedReg?.id),values:indicators.map(k=>Number(a.inputs[k]))
    }),(a,d)=>{
        const selectedReg=d.reg<0?null:at(a.regulations,d.reg);
        return result({selectedReg,inputs:Object.fromEntries(indicators.map((k,i)=>[k,d.values[i]])),analysis:null},
            selectedReg?.name||'Regulatory setup',['Legacy debt','Cloud adoption','Data governance'].map((k,i)=>k+' · '+d.values[i]+'%'));
    });
    const amount=v=>v===null || (Number.isFinite(v)&&v>=0&&v<=1e12);
    tools('aria',{rules:list(8,tuple(int(4),int(4),amount,amount,int(4),note(2048)),1)},a=>({
        rules:a.rules.map(r=>[a.availableTriggers.indexOf(r.when),a.availableActions.indexOf(r.action),r.amount??null,
            r.threshold??null,a.availableTargets.indexOf(r.target),r.note])
    }),(a,d)=>{
        const rules=d.rules.map(([trigger,action,amount,threshold,target,note],i)=>({
            id:i+1,when:at(a.availableTriggers,trigger),action:at(a.availableActions,action),amount,threshold,target:at(a.availableTargets,target),note
        }));
        return result({active:false,gameOver:false,outcome:null,rules},rules.length+' automation rules',
            rules.map(r=>[
                r.when.replaceAll('_',' '),r.threshold==null?'':'threshold '+r.threshold,
                r.action.replaceAll('_',' '),String(r.amount??''),r.target.replaceAll('_',' '),r.note
            ].filter(Boolean).join(' · ')));
    });

    // Never copy interval handles or start clocks in a preview. On acceptance
    // stop any old local interval, then wait for an explicit user action.
    const paused=new WeakMap();
    function clock(handle,run,label) {
        return (live,panel)=>{
            if(live[handle]!=null)clearInterval(live[handle]);
            live[handle]=null;
            if(!panel?.ownerDocument || !panel.prepend)return;
            paused.get(panel)?.();
            if(!run)return;
            const resume=panel.ownerDocument.createElement('button');
            resume.type='button';
            resume.className='w-full rounded-xl bg-emerald-600 text-white font-bold p-3 mb-4';
            resume.textContent='Resume '+label;
            function remove(){
                panel.removeEventListener('click',restart,true);
                resume.remove();
                paused.delete(panel);
            }
            function restart(e) {
                if(e.target!==resume && !e.target.closest('button'))return;
                remove();
                run(live);
            }
            paused.set(panel,remove);
            panel.prepend(resume);
            panel.addEventListener('click',restart,true);
            resume.focus({preventScroll:true});
        };
    }
    const timer=(on,label)=>clock('timerInterval',on?s=>s.startTimer():null,label);
    tools('redscreen',{seconds:int(31536000),choices:list(4,int(2))},active(a=>({
        seconds:a.timeElapsed,choices:a.history.map((h,i)=>by(a.scenarios[i].options,h.choice))
    })),(a,d)=>{
        const s=model(a,'scenarios loadRound cultureScore makeChoice',{
            round:0,timeElapsed:d.seconds,choiceFlags:{},staffQuit:false,metrics:{recoveryTime:60,teamTrust:50,morale:50,futureResilience:50}});
        s.loadRound();
        for(const i of d.choices)s.makeChoice(at(s.currentScenario.options,i).id);
        return result(s,'Crisis response · '+d.seconds+'s elapsed',s.history.map(h=>h.choice),timer(true,'crisis clock'));
    });
    tools('zombieroom',{seconds:int(180,1),round:int(4),rooms:list(5,tuple(bit,list(2,int(2)),int(2,-1)),1)},
        active(a=>{
            const rooms=a.history.map((h,i)=>[h.hintUsed,h.diagnoses.map(k=>id(a.rooms[i].diagnoses,k)),id(a.rooms[i].fixes,h.fixId)]);
            if(a.phase!=='result')rooms.push([a.showHint,a.diagnosesTried.map(k=>id(a.currentRoom.diagnoses,k)),-1]);
            return {seconds:a.timer,round:a.round,rooms};
        }),(a,d)=>{
            const s=model(a,'rooms dependencies isDependencyMet loadRound useHint submitDiagnosis submitFix nextRoom',{
                round:0,timer:180,fixedRooms:[],hintsUsed:0,metrics:{roomsEscaped:0,totalScore:0,perfectRooms:0,comboBonuses:0}});
            s.loadRound();
            const details=[];
            for(const [round,[hint,diagnoses,fix]] of d.rooms.entries()){
                if(hint)s.useHint();
                for(const i of diagnoses){
                    guard(s.phase==='diagnose');
                    s.submitDiagnosis(at(s.currentRoom.diagnoses,i).id);
                }
                if(fix>=0){guard(s.phase==='fix');s.submitFix(at(s.currentRoom.fixes,fix).id);}
                details.push(s.currentRoom.ceremony+' · '+s.phase+(hint?' · hint used':''));
                if(round<d.round){guard(s.phase==='result');s.nextRoom();}
            }
            guard(d.seconds<=s.timer);
            s.timer=d.seconds;
            return result(s,'Room '+(s.round+1)+' · '+s.timer+'s left',details,timer(true,'room timer'));
        },d=>d.rooms.length===d.round+1);
    const tiles=a=>Object.values(a.deptData).flatMap(o=>o.tiles);
    const routes=list(10,int(5,-4));
    tools('silobreaker',{past:list(2,tuple(int(60),routes)),running:bit,seconds:int(60),steps:routes,selected:int(11,-1)},
        active(a=>({past:a.roundResults.map(r=>[r.timeLeft,r.steps]),running:a.roundActive,seconds:a.timer,
            steps:a.roundActive?a.routingSteps:[],selected:a.roundActive?id(tiles(a),a.selectedTile):-1})),(a,d)=>{
            const s=model(a,'roundConfigs timePerRound routeCostMatrix getRouteCost loadRound selectTile routeTo openBlockedRoute findTile endRound outOfMoves',{
                round:0,roundResults:[],politicalCapital:10,deptData:JSON.parse(JSON.stringify(a.deptData)),
                metrics:{totalRouted:0,totalRequired:0,capitalSpent:0,comboBonus:0}});
            const play=(seconds,steps)=>{
                s.loadRound();
                s.timer=seconds;
                for(const step of steps){
                    guard(s.roundActive);
                    const before=s.routingSteps.length;
                    if(step<0){at(s.blockedRoutes,-step-1);s.openBlockedRoute(-step-1);}
                    else{
                        const route=at(s.requiredRoutes,step);
                        const tile=s.findTile(route.from);
                        s.selectTile(tile.id,tile.dept);
                        s.routeTo(route.to);
                    }
                    guard(s.routingSteps.length===before+1 && s.routingSteps[before]===step);
                }
            };
            for(const [seconds,steps] of d.past){
                play(seconds,steps);
                if(s.roundActive){guard(!seconds || s.outOfMoves);s.endRound();}
            }
            if(d.running){
                play(d.seconds,d.steps);
                guard(s.roundActive);
                if(d.selected>=0){
                    const tile=at(tiles(s),d.selected);
                    s.selectTile(tile.id,tile.dept);
                }
            }
            const details=s.roundResults.map(r=>r.title+' · '+r.routed+'/'+r.total);
            if(d.running)details.push('Current · '+s.completedRoutes.length+'/'+s.requiredRoutes.length+' routed');
            if(s.selectedTile)details.push('Selected · '+s.findTile(s.selectedTile).label);
            return result(s,d.running?'Routing · '+s.timer+'s left':'Round '+s.round+' review',details,timer(d.running,'routing timer'));
        },d=>d.running?d.seconds>0:d.past.length>0&&d.seconds===d.past.at(-1)[0]&&!d.steps.length&&d.selected<0);
    tools('lighthouseconsole',{choices:list(12,int(2)),seconds:int(220),answers:list(2,note(8192)),draft:note(8192)},
        active(a=>({choices:a.log.map((h,i)=>by(a.weekEvents[i].options,h.choice)),
            seconds:a.inDemo?a.demoTimer:0,answers:a.demoAnswers.map(o=>o.answer),draft:a.inDemo?(a.$refs?.demoAnswer?.value??''):''})),
        (a,d)=>{
            const s=model(a,'maxWeeks weekEvents advance choose startDemoDay demoQuestions currentDemoQuestion submitDemoAnswer',{
                currentWeek:0,bubbleShields:5,antiScopeCuts:0,stateFlags:{walkingSkeleton:false,mvpReady:false,internalAlpha:false,demoReady:false},
                metrics:{scope:100,morale:80,stakeholderTrust:50,techDebt:20},log:[],inDemo:false,demoTimer:0,demoQuestionIdx:0,demoAnswers:[]});
            s.advance();
            for(const i of d.choices){
                const option=at(s.currentEvent.options,i);
                guard(!s.inDemo && (!option.usesShield||s.bubbleShields>0));
                s.choose(option);
            }
            guard(s.inDemo?d.seconds>0:!d.seconds&&!d.answers.length&&!d.draft);
            s.demoTimer=d.seconds;
            for(const answer of d.answers)s.submitDemoAnswer(answer);
            const details=s.log.map(h=>'Week '+h.week+' · '+h.choice);
            d.answers.forEach((answer,i)=>details.push('Answer '+(i+1)+' · '+answer));
            if(d.draft)details.push('Draft · '+d.draft);
            return result(s,s.inDemo?'Demo Day · '+d.seconds+'s left':'Pilot · week '+s.currentWeek,details,(live,panel)=>{
                fields(live,{demoAnswer:d.draft});
                clock('demoTimerHandle',s.inDemo?state=>state.resumeDemoTimer():null,'Demo Day timer')(live,panel);
            });
        });
    tools('future',{scenario:int(2),year:int(2030,2026),choices:list(2,int(2)),pending:bit},
        a=>a.activeScenario&&a.isPlaying&&({scenario:id(a.scenarios,a.activeScenario.id),year:a.year,
            choices:a.decisionLog.map(h=>by(a.events[h.year].choices,h.decision)),pending:!!a.activeEvent}),(a,d)=>{
            const s=model(a,'calculateYearlyMath resolveEvent',{activeScenario:at(a.scenarios,d.scenario),year:2026,
                decisionLog:[],isPlaying:true,activeEvent:null,metrics:{profit:1000,customers:5,efficiency:60,techDebt:20}});
            let i=0;
            while(s.year<d.year){
                s.year++;
                s.calculateYearlyMath();
                if(!a.events[s.year])continue;
                const event={...a.events[s.year],year:s.year};
                if(i===d.choices.length){guard(s.year===d.year);if(d.pending)s.activeEvent=event;break;}
                s.activeEvent=event;
                s.resolveEvent(at(event.choices,d.choices[i++]));
            }
            guard(i===d.choices.length&&!!s.activeEvent===d.pending);
            const details=[s.activeScenario.name||s.activeScenario.title,...s.decisionLog.map(h=>h.year+' · '+h.decision)];
            if(s.activeEvent)details.push(s.activeEvent.title);
            return result(s,'Fiscal year '+s.year,details,clock('timer',s.activeEvent?null:live=>live.playSimulation(),'timeline'));
        });

    const api={ids:[...adapters.keys()],snapshot,preview,valid,same};
    if(typeof module!=='undefined'&&module.exports)module.exports=api;
    if(typeof window!=='undefined')window.AmrSimCheckpoints=api;
})();
