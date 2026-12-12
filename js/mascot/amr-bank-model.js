/* Meridian Trust is a teaching simulation. Its indices, costs and votes are
   fictional. Every forecast and replay passes through the same pure functions. */
(() => {
    'use strict';
    const fields = ['conversion','delivery','team','risk','debt'];
    const names = ['Completion','Delivery','Team health','Risk','Tech debt'];
    const ranks = ['Analyst','Manager','Director','Executive','Transformation Leader','Bilingual Executive'];
    const perks = ['desk','reports','boardroom','lab','awards','diploma'];
    const roles = ['ceo','cfo','cto','cro','chro','customer'];
    const labels = ['CEO','CFO','CTO','CRO','CHRO','Customer'];
    const topics = [
        ['Customer focus','Gain 4 points of completion while keeping the risk increase at 3 or less.'],
        ['Modernization','Cut debt by 3 and gain 4 delivery points in the same turn.'],
        ['Responsible AI','Pilot AI with a reviewer, gain 3 delivery points and keep risk level or lower.'],
        ['Team design','Raise team health by 4 while holding or improving delivery.'],
        ['Risk ownership','Reduce risk by 4 without losing more than 1 point of completion.']
    ];
    const settings = [
        ['demand','Applicants per turn',500,2500,100,1000],
        ['adoption','Uptake of new features (%)',50,150,10,100],
        ['pressure','Extra market pressure',0,3,1,0]
    ];
    const defaults = Object.fromEntries(settings.map(([k,,,,,v])=>[k,v]));
    const objective = [
        'How can you remove a delay without dropping the identity check?',
        'Can the next release improve both speed and the system behind it?',
        'Who can catch an error before a customer sees a decision?',
        'Where can you remove a handoff without exhausting the team?',
        'How will the team prove a control worked without slowing every customer?',
        'Which evidence would convince the board to fund another quarter?'
    ];
    // One turn covers 15 days. New situations rotate each quarter. A standing
    // operating policy always has a zero-budget option so play cannot deadlock.
    const stories = [
        [
            ['Forty-five minutes to join','In Chapter 9, Sarah needs 45 minutes to open a Meridian account. Nova takes three. A failed ID scan sends her to a branch.'],
            ['A rival arrives on campus','Nova is signing up students between lectures. A third of Meridian’s applicants leave at the document screen.'],
            ['The missing first deposit','Students who finish the form still wait for a branch call. Nova lets them continue in the app.']
        ],
        [
            ['Three days in spreadsheets','Ahmed spends three days reconciling files for one risk report. A late feed leaves his team correcting balances by hand.'],
            ['A broken handoff','The app and the reporting team disagree on account status. Engineers have a fortnight before the next release.'],
            ['Another delayed report','A new branch feed uses different account identifiers. The reporting team is preparing another manual fix.']
        ],
        [
            ['The AI shortlist','A vendor offers to sort incomplete applications overnight. Branch teams worry that a bad match could delay the wrong person.'],
            ['A queue after the holiday','Backlogged ID images are flooding the review team. A model can spot blurry photos, with occasional false alarms.'],
            ['An unclear exception','A team wants to use AI to classify service complaints. A wrong category could leave a customer waiting another week.']
        ],
        [
            ['Five teams, one promise','A single form update crosses five desks. Nobody owns the full journey. Product leads want their strongest engineers back.'],
            ['The resignation letter','An exhausted lead has resigned. Customer service and engineering each thought the other team owned onboarding.'],
            ['Another reorganization','A new executive wants every project to share a central pool of testers. Your current testers already serve three teams.']
        ],
        [
            ['A file the auditors can’t find','A sample review found a missing approval trail. Branch leads propose sending every application through a second review.'],
            ['Exceptions are piling up','A change to the ID process created a manual queue. A risk lead asks for a clear record of every exception.'],
            ['A quiet warning','A branch flagged a gap between the published process and the live application. Customer support wants one clear rule.']
        ],
        [
            ['The next 90 days','The board will fund only one expansion. Nova has announced another launch. Sarah needs evidence of what can scale.'],
            ['The budget hearing','The pilot faces renewal. A regional manager asks for the new journey everywhere. Finance wants to see operating costs first.'],
            ['A partnership offer','A partner wants your onboarding service in its app. You must decide whether the operating model can handle more demand.']
        ]
    ];
    // Deltas are always ordered by fields. Named assumptions are applied
    // separately and can be inspected before the board approves a proposal.
    const plans = [
        [
            ['Fix the failed scan','Offer a guided retry, then hand hard cases to a person.',3,[7,-1,1,-1,1]],
            ['Launch instant signup','Move checks later and promote speed across every channel.',2,[12,2,-4,9,6]],
            ['Keep the branch visit','Give applicants a clearer checklist at the branch.',0,[-3,0,2,-2,3]]
        ],
        [
            ['Repair the data feed','Assign an owner, automate checks and retire the manual join.',4,[0,8,3,-3,-12]],
            ['Add a temporary layer','Ship a quick connector and leave the source untouched.',2,[2,7,-2,3,9]],
            ['Delay modernization','Keep the spreadsheet process and release the engineers.',0,[-1,-4,-4,3,8]]
        ],
        [
            ['Pilot with reviewers','Limit AI to triage and have a person verify uncertain cases.',3,[3,7,0,1,1]],
            ['Automate the queue','Expand immediately and review disputed cases later.',4,[6,12,-4,10,5]],
            ['Stay with manual review','Rely on the existing team during the surge.',0,[-2,-3,-3,-3,2]]
        ],
        [
            ['Form a product team','Give one group responsibility for the whole journey.',3,[2,5,8,-1,-2]],
            ['Move everyone at once','Reassign specialists and start a larger release immediately.',2,[2,9,-7,4,3]],
            ['Clarify who owns the queue','Name a duty lead but keep each team separate.',0,[0,-1,3,0,1]]
        ],
        [
            ['Log every exception','Build traceable controls into the application workflow.',3,[1,1,1,-10,-2]],
            ['Add a review desk','Send every case to a second person before approval.',1,[-5,-5,-3,-8,2]],
            ['Run a targeted sample','Ask a rotating team to review only flagged cases.',0,[0,-2,-2,-3,2]]
        ],
        [
            ['Expand one region','Set a stopping rule and take the pilot to one more region.',2,[4,2,1,1,-1]],
            ['Roll out nationwide','Pursue maximum reach while operations catch up.',4,[10,-4,-7,8,6]],
            ['Stabilize the pilot','Keep the existing footprint and resolve outstanding faults.',0,[0,2,3,-4,-6]]
        ]
    ];
    const safeguards = [
        ['As proposed','No change to the plan.',1,[0,0,0,0,0]],
        ['Human review','Add a reviewer at the point of highest exposure.',1,[0,-2,-1,-4,0]],
        ['Pair the teams','Share ownership and pair specialists for one release.',2,[0,-1,4,0,-2]],
        ['Narrow the rollout','Test a smaller audience before wider expansion.',3,[-2,1,1,-3,-2]],
        ['Automate the check','Invest delivery capacity in a repeatable test.',4,[0,-2,0,-3,-5]],
        ['Fund a reserve team','Move some launch capacity to service recovery.',5,[-2,2,3,-1,0]],
        ['Mentor a second team','Have a senior team teach the next launch cohort.',6,[1,0,4,0,-1]]
    ];
    const evidence = [
        null,['Customer journey',0,2],['Data quality',4,-3],['Team culture',2,3],['Delivery',1,3],
        ['Oversight',3,-3],['Ownership',2,2],['Pilot execution',1,2],['Communication',2,2],
        ['Meridian case study',0,2],['Responsible AI',3,-2]
    ];
    const allTrue = list=>list.every(Boolean);
    const add = (a,b)=>a.map((n,i)=>n+b[i]);
    const subtract = (a,b)=>a.map((n,i)=>n-b[i]);
    const shift = (i,n)=>fields.map((_,j)=>j===i?n:0);
    const clip = n=>Math.max(0,Math.min(100,n));
    const validIndex = (n,size)=>Number.isInteger(n) && n>=0 && n<size;
    const bounded = (n,lo,hi)=>Number.isInteger(n) && n>=lo && n<=hi;
    const initial = ()=>({
        version:1,round:0,points:[54,46,56,37,58],budget:18,skills:[false,false,false,false,false],
        graduated:false,settings:{...defaults},plan:0,guard:0,history:[],quarterNet:0,totalNet:0,completed:0
    });
    function career(s) {
        const level=s.graduated?6:Math.min(5,1+s.skills.filter(Boolean).length);
        return {level,rank:ranks[level-1],quarter:Math.floor(s.round/6)+1,day:s.round%6*15+1,
            graduated:s.graduated,unlocks:perks.slice(0,level)};
    }
    function story(s) {
        const index=s.round%6, season=Math.floor(s.round/6)%3;
        const [title,detail]=stories[index][season];
        return {index,title,detail,question:objective[index],choices:plans[index]};
    }
    function evidenceEffect(study) {
        const entry=study&&evidence[study.chapter];
        if (!entry) return [0,0,0,0,0];
        // Caution cues prioritize reducing exposure. A neutral or positive
        // review directs effort to its own domain. Raw scores never mix.
        return study.caution?shift(3,-2):shift(entry[1],entry[2]);
    }
    function incident(s) {
        const effects=[];
        if (s.points[3]>=58) effects.push(['Review backlog',[-4,-2,-1,0,0]]);
        if (s.points[4]>=50) effects.push(['Legacy slowdown',[0,-Math.ceil((s.points[4]-49)/15),0,0,0]]);
        if (s.points[2]<40) effects.push(['Team fatigue',[0,-3,0,2,0]]);
        return effects;
    }
    const overhead = debt=>4+Math.ceil(debt/8);
    function operating(points,demand,spend=0) {
        const accounts=Math.round(points[0]*demand/100);
        const income=Math.floor(accounts/50);
        const cost=overhead(points[4]);
        return {accounts,income,cost,net:income-cost-spend};
    }
    function validSettings(v) {
        return settings.every(([k,,min,max,step])=>bounded(v?.[k],min,max)&&(v[k]-min)%step===0);
    }
    function voteProjection(d) {
        const [c,v,t,r,b]=d.delta;
        const [conversion,delivery,team,risk,debt]=d.after;
        const movement=(n)=>n>0?'up '+n:n<0?'down '+Math.abs(n):'unchanged';
        const votes=[
            [c+v-r>=-1 || (c>=0 && risk<=45),
                'Completion is '+movement(c)+' and delivery is '+movement(v)+'.',
                'These changes keep the strategy moving.',
                'I want a smaller launch that protects delivery.'],
            [d.finances.net>=-3 || d.finances.cost<d.baseline.cost || d.spend<=1,
                'We spend '+d.spend+' credits. The turn ends at '+d.finances.net+' net.',
                'The net, lower upkeep or modest outlay earns my vote.',
                'Can we cut the outlay or reduce recurring upkeep?'],
            [(b<=2 && v>=-2) || (b<0 && debt<65) || (v>=5 && b<=4),
                'Debt is '+movement(b)+'. Delivery would reach '+delivery+'.',
                'The platform can absorb this release.',
                'That leaves too much rework. Retire a dependency first.'],
            [r<=0 || (risk<=48 && r<=3),
                'Exposure is '+movement(r)+' at '+risk+' out of 100.',
                'We keep exposure within the test limits or reduce it.',
                'Who will review exceptions before we expand?'],
            [t>=0 || (team>=48 && t>=-2),
                'Team health is '+movement(t)+' at '+team+'.',
                'Staffing looks sustainable for this turn.',
                'The people doing the work need time or an extra pair of hands.'],
            [c>=0 && (r<=4 || conversion>=80),
                'We expect '+d.finances.accounts+' completions from '+d.demand+' attempts.',
                'The journey still works for people trying to join.',
                'Please test this with a customer who needs help signing up.']
        ];
        return votes.map(([yes,measure,pass,hold],i)=>({role:roles[i],yes,measure,reason:yes?pass:hold}));
    }
    function preview(s,study=null) {
        const {index,choices}=story(s);
        const selected=choices[s.plan],guard=safeguards[s.guard];
        const spend=selected[2];
        const {demand,adoption,pressure}=s.settings;
        const factors=[[selected[0],selected[3]],[guard[0],guard[3]],['Routine system wear',shift(4,2)],...incident(s)];
        if (study && evidence[study.chapter]) factors.push(['Study review',evidenceEffect(study)]);
        if (adoption!==100 && selected[3][0]>0)
            factors.push(['Uptake adjustment',shift(0,Math.round(selected[3][0]*adoption/100)-selected[3][0])]);
        if (pressure) factors.push(['Market pressure',[-pressure,0,-pressure,pressure,0]]);
        const raw=factors.reduce((prior,[,effect])=>add(prior,effect),s.points);
        const after=raw.map(clip);
        if (raw.some((n,i)=>after[i]!==n)) factors.push(['Index limits',subtract(after,raw)]);
        const delta=subtract(after,s.points);
        const change=(i,n)=>n>0?after[i]>=clip(s.points[i]+n):after[i]<=clip(s.points[i]+n);
        const achieved=[
            change(0,4) && delta[3]<=3,
            change(4,-3) && change(1,4),
            s.plan===0 && s.guard===1 && change(1,3) && delta[3]<=0,
            change(2,4) && delta[1]>=0,
            change(3,-4) && delta[0]>=-1
        ];
        const report={index,selected,guard,after,delta,factors,demand,spend,affordable:spend<=s.budget,
            finances:operating(after,demand,spend),baseline:operating(s.points,demand),skill:achieved[index]||false};
        report.votes=voteProjection(report);
        return report;
    }
    function tally(report,seats={}) {
        const votes=report.votes.map(v=>({...v,actual:typeof seats[v.role]==='boolean'?seats[v.role]:v.yes,
            live:typeof seats[v.role]==='boolean'}));
        const yes=votes.filter(v=>v.actual).length;
        const decision=yes>=4;
        return {votes,yes,decision};
    }
    function commit(s,study=null,seats={},override=false) {
        const d=preview(s,study);
        const ballot=tally(d,seats);
        if (!d.affordable || (!ballot.decision && !override)) return null;
        const periodEnd=d.index===5;
        const skills=s.skills.slice();
        if (d.skill && ballot.decision) skills[d.index]=true;
        const net=s.quarterNet+d.finances.net;
        const entry={
            round:s.round,plan:s.plan,guard:s.guard,settings:{...s.settings},budget:s.budget,
            before:s.points.slice(),after:d.after.slice(),study:study?{chapter:study.chapter,caution:!!study.caution}:null,
            ballot:ballot.votes.map(v=>v.actual),live:ballot.votes.map(v=>v.live),
            skill:d.skill&&!s.skills[d.index]&&ballot.decision,net:d.finances.net,quarterNet:net,accounts:d.finances.accounts
        };
        const complete=periodEnd && allTrue(skills) && ballot.decision;
        const remainder=s.budget-d.spend;
        return {...s,round:s.round+1,plan:0,guard:0,points:d.after.slice(),skills,
            graduated:s.graduated||complete,history:[...s.history,entry].slice(-24),
            budget:periodEnd?18+Math.min(2,remainder):remainder,quarterNet:periodEnd?0:net,
            totalNet:s.totalNet+d.finances.net,completed:s.completed+d.finances.accounts};
    }
    const values=(v,len,test)=>Array.isArray(v)&&v.length===len&&v.every(test);
    const points=p=>values(p,fields.length,n=>bounded(n,0,100));
    const bool=n=>typeof n==='boolean';
    const legal=s=>bounded(s?.round,0,1e7)&&validIndex(s.plan,3)&&validIndex(s.guard,safeguards.length)
        &&bounded(s.budget,0,20)&&validSettings(s.settings);
    function restore(raw) {
        if (raw?.version!==1 || !legal(raw) || !points(raw.points)||!values(raw.skills,5,bool)||
            !bool(raw.graduated)||!Number.isSafeInteger(raw.completed)||raw.completed<0||
            !Number.isSafeInteger(raw.quarterNet)||!Number.isSafeInteger(raw.totalNet)||
            !Array.isArray(raw.history)||raw.history.length!==Math.min(raw.round,24)) return null;
        if(safeguards[raw.guard][2]>career(raw).level) return null;
        if (!raw.history.every((r,i)=>legal(r)&&r.round===raw.round-raw.history.length+i&&points(r.before)&&points(r.after)
            &&values(r.ballot,6,bool)&&values(r.live,6,bool)&&bool(r.skill)&&Number.isSafeInteger(r.net)
            &&Number.isSafeInteger(r.quarterNet)&&bounded(r.accounts,0,2500)
            &&(!r.study || (bounded(r.study.chapter,1,10)&&bool(r.study.caution))))) return null;
        return raw;
    }
    const model=Object.freeze({fields,names,ranks,perks,roles,labels,topics,settings,defaults,plans,safeguards,evidence,
        initial,career,story,incident,preview,tally,commit,restore,evidenceEffect,operating,subtract});
    if (typeof module==='object'&&module.exports) module.exports=model;
    else window.AmrBankModel=model;
})();
