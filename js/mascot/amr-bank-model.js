/* Meridian Trust is a teaching simulation. Its indices, costs and votes are
   fictional. Every forecast and replay passes through the same pure functions. */
(() => {
    'use strict';
    const fields = ['conversion','delivery','team','risk','debt'];
    const names = ['Completion','Delivery','Team health','Risk','Tech debt'];
    const ranks = ['Analyst','Manager','Director','Executive','Transformation Leader','Bilingual Executive'];
    const perks = ['Study desk','Oak side table','Leather chair','Globe stand','Glass bookcase','Presentation easel'];
    // Each promotion changes the case, the brief and a teach-back exercise.
    // Earlier exercises stay accessible after a promotion.
    const mandates = [
        ['First observations','A new analyst has been asked to check the evidence before operations acts.',
            'Trace a change in the forecast to its source.',
            'A trainee blames the release for a rise in completions. Twice as many people applied. What do you ask first?',
            ['How many people completed the form?','What share finished in each period?'],1,
            'Compare rates at the same volume. More applications can raise the count even when completion falls.'],
        ['The branch queue','Two branch managers are lending staff for a single shift. Only one team can own the exception queue.',
            'Protect team capacity during the handover.',
            'A manager wants to split escalations across three desks. How do you limit handoffs?',
            ['Give one team ownership and a backup','Rotate responsibility every hour'],0,
            'One accountable team can close the loop. Check its backlog and workload after the shift.'],
        ['A shared platform','A partner team wants the same release window. Your platform group will inherit both support queues.',
            'Balance delivery with future maintenance.',
            'A second team needs the same data feed. What would you have the lead demonstrate?',
            ['A duplicate feed delivered today','A shared contract with a recovery owner'],1,
            'A reusable contract with a named owner limits duplicate maintenance and unclear dependencies.'],
        ['The regional pilot','The region wants a launch date before the control review. Branches must still handle exceptions.',
            'Define when the region should pause expansion.',
            'A director wants to scale a fast pilot. Which condition should stop the next rollout?',
            ['Unreviewed exceptions exceed a stated limit','The sponsor has not picked a launch slogan'],0,
            'Make the limit observable. Agree who can halt rollout and who investigates the exceptions.'],
        ['Two markets, one team','A second market asks for the same specialists. Nova is recruiting experienced reviewers.',
            'Transfer decision rights without exhausting specialists.',
            'How would you tell if mentoring a second team has worked?',
            ['Count the workshops they attended','Watch them resolve a new exception unaided'],1,
            'Test independent judgment in a new case. Keep a clear escalation route for unfamiliar risks.'],
        ['The successor briefing','The board wants your successor to run the next decision and defend it to engineers and finance.',
            'Translate a technical constraint into a business consequence.',
            'A successor says a legacy fix is essential. What would help the board test the claim?',
            ['Show the change in delivery and upkeep per turn','Read the architecture diagram aloud'],0,
            'Tie debt to delivery and upkeep. Revisit the forecast after the next turn and explain any variance.']
    ];
    // A rank-specific case runs beside the quarter's main decision. A zero
    // choice keeps the older forecasts and unopened assignments unchanged.
    const assignments=[
        ['Duplicate applications','An analyst discovers the same customer in the mobile and branch totals. How will you correct the baseline?',
            ['Check duplicate IDs by hand',[0,-1,0,-2,0]],['Build a reusable matching rule',[1,-2,0,0,-2]]],
        ['The Friday shift','A branch manager has one specialist available while a direct debit batch fails. Where do you put them?',
            ['Cover the customer queue',[2,-1,1,0,0]],['Train the relief team',[-1,0,3,-1,0]]],
        ['Two systems, one deadline','Two directors need separate reporting feeds before month end. Your engineers can ship only one change.',
            ['Publish a common data contract',[0,-1,1,-1,-3]],['Offer a temporary adapter',[1,3,0,0,2]]],
        ['Suspicious declines','One region has twice as many declined applications. The executive committee needs your expansion decision.',
            ['Pause the region and investigate',[-2,-1,1,-4,0]],['Expand with a second reviewer',[2,0,-2,-1,0]]],
        ['Shared specialists','A newly acquired lender needs your transformation team. A second market is also about to launch.',
            ['Train local decision owners',[0,-2,4,-1,0]],['Share a deployment pipeline',[0,3,-1,1,-2]]],
        ['The succession vote','Your successor wants to retire an expensive exception engine. The board wants proof that the service will hold.',
            ['Run both engines for one cycle',[1,-1,0,-3,2]],['Delegate retirement in stages',[0,1,2,1,-3]]]
    ];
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
        ['pressure','Extra market pressure',0,3,1,0],
        ['weight','Study influence (%)',0,150,25,100]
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
    const initialOps=[36,30,20,58];
    const operatingNames=['Handoffs','AI exposure','Automation','Nova completion'];
    const initial = ()=>({
        version:1,round:0,points:[54,46,56,37,58],budget:18,skills:[false,false,false,false,false],
        operations:initialOps.slice(),mentored:ranks.map(()=>false),
        graduated:false,settings:{...defaults},plan:0,guard:0,assignment:0,history:[],quarterNet:0,totalNet:0,completed:0
    });
    function career(s) {
        const level=s.graduated?6:Math.min(5,1+s.skills.filter(Boolean).length);
        return {level,rank:ranks[level-1],quarter:Math.floor(s.round/6)+1,day:s.round%6*15+1,
            graduated:s.graduated,unlocks:perks.slice(0,level)};
    }
    function story(s) {
        const index=s.round%6, season=Math.floor(s.round/6)%3;
        const [headline,body]=stories[index][season];
        const level=s.skills?career(s).level:s.level||1;
        const [brief,context,responsibility]=mandates[level-1];
        const title=level===1?headline:brief+' · '+headline;
        return {index,level,title,detail:body+' '+context,responsibility,question:objective[index],choices:plans[index],assignment:assignments[level-1]};
    }
    function mentor(s,i,answer) {
        if(!validIndex(i,career(s).level)||!validIndex(answer,2)||mandates[i][5]!==answer)return null;
        const mentored=s.mentored?.slice()||ranks.map(()=>false);
        mentored[i]=true;
        return {...s,mentored};
    }
    function assignment(level,d) {
        // These secondary objectives are a separate record from the five
        // promotion skills. Each has a different beneficiary and trade-off.
        const cases=[
            ['Verify the baseline','Find an extra 10 completions without raising risk.',
                d.finances.accounts-d.baseline.accounts>=10&&d.delta[3]<=0],
            ['Protect the shift','Reduce handoffs while holding team health steady or better.',
                d.ops.after[0]<d.ops.opening[0]&&d.delta[2]>=0],
            ['Fund the shared platform','Hold upkeep flat or lower and raise delivery by at least 2.',
                d.finances.cost<=d.baseline.cost&&d.delta[1]>=2],
            ['Set the expansion limit','Keep risk at 45 or lower without losing completions.',
                d.after[3]<=45&&d.delta[0]>=0],
            ['Build a second team','Gain 2 team points while keeping handoffs under 45.',
                d.delta[2]>=2&&d.ops.after[0]<45],
            ['Defend the business case','Beat Nova on completion while earning a nonnegative net return.',
                d.after[0]>d.ops.after[3]&&d.finances.net>=0]
        ];
        const [task,target,met]=cases[level-1];
        return {task,target,met};
    }
    const highIsBad=new Set(('unbundle hiddenspread piicarry claylayer legacy dumbpipe culture marginrisk '+
        'hippo silodensity excelfragility esgchain blameidx labaudit zombiescrum waterscrumfall '+
        'featurefactory govgap shadowrisk cloudbillshock zombieproj resisttype ailockin superapp embedthreat repairkit cognitive compdef').split(' '));
    // Only the bounded effect is retained. A high score is good on a
    // readiness scale and bad on a risk scale. Units never mix directly.
    const swamp=globalThis.window?.AmrComparisons?.dataSwampThresholds || {poorBelow:3,healthy:4};
    const warning=item=>item.caution || item.tone==='caution';
    const contextOnly=item=>Number.isFinite(item.metric?.value??item.value)?item.tool==='fintechplan':item.tone==='neutral';
    function signal(study) {
        // Preserve chapter-only records and already-modelled shifts when
        // replaying an old turn. Fresh receipts always have a tool identifier.
        if(!study.tool)return reading(study);
        if(contextOnly(study))return {field:0,points:0,rule:study.tool==='fintechplan'?
            'Urgency describes the threat and available capability. Only a response can change completion.':
            'No directional measure. This result adds context only.'};
        const rated=reading(study);
        if(!rated || !warning(study))return rated;
        const adverse=rated.field>=3 ? rated.points>0 : rated.points<0;
        if(adverse)return rated;
        // The model must not award mitigation for merely discovering a
        // warning, including one overriding a seemingly healthy value.
        return {field:rated.field,points:0,rule:'The tool flagged a warning. No improvement is credited.'};
    }
    function reading(study) {
        const {chapter,tool,metric}=study,entry=evidence[chapter],caution=warning(study);
        if(!entry)return null;
        if(validIndex(study.field,5)&&bounded(study.points,-4,4))
            return {field:study.field,points:study.points,rule:'Saved study effect'};
        const value=metric?.value??study.value,unit=metric?.unit||'';
        const target=entry[1],domain=entry[0];
        if(!Number.isFinite(value))return {field:caution?3:target,points:caution?(tool?2:-2):entry[2],
            rule:caution&&tool?'Unresolved warning adds 2 risk points.':'Qualitative review · '+domain};
        const effect=(field,n,rule)=>({field,points:Math.sign(n)*Math.min(4,Math.round(Math.abs(n)))||0,rule});
        if(tool==='dataswamp'){
            const {poorBelow,healthy}=swamp;
            const change=value<poorBelow?Math.ceil((poorBelow-value)*2):value>=healthy?-Math.floor((value-healthy+1)*2):0;
            return effect(4,change,'Data quality below '+poorBelow+'/5 adds debt. Scores from '+poorBelow+' to below '+healthy+' hold steady. A healthy '+healthy+'/5 removes 2 debt points and 5/5 removes 4.');
        }
        if(tool==='mysteryshop')return effect(0,2*(1-value),'Completion gains 2 points per 1× below parity and loses 2 per 1× above it.');
        if(tool==='expgap')return effect(0,1-value/2,'Parity adds 1 completion point. Each 2 points of experience gap remove 1.');
        if(tool==='aivelocity')return effect(1,2*(value-1),'Delivery gains 2 points per multiple above 1×.');
        if(tool==='roi'||tool==='dt_tracker')return effect(1,value/25,'Delivery capacity changes by 1 point per 25% return.');
        if(tool==='vsm'||tool==='roadmap12')return effect(1,(14-value)/4,'Delivery changes by 1 point per 4 units below or above a target of 14.');
        const scale=scaled.find(row=>row[0]===tool);
        if(scale) {
            const [,axis,mid,step,label]=scale;
            return effect(axis,(value-mid)/step,label+' · baseline '+mid+'. Each '+Math.abs(step)+' above it '+(step>0?'adds 1 to ':'subtracts 1 from ')+names[axis].toLowerCase()+'.');
        }
        const max=unit==='%'?100:/^\/\d+$/.test(unit)?Number(unit.slice(1)):0;
        if(max>0 && !['capex','phygital','shields'].includes(tool)) {
            const adverse=highIsBad.has(tool);
            const score=(value/max-.5)*8*(adverse?-1:1);
            const field=tool==='legacy'?4:tool==='culture'||tool==='claylayer'?2:target;
            return effect(field,score*(field>=3?-1:1),'Midpoint '+max/2+' on a '+max+' point scale. '+(adverse?'Lower':'Higher')+' is better. Each eighth of the scale moves the index by 1.');
        }
        // Unbounded amounts and non-directional counts size a review rather
        // than implying that a larger expense or a longer list is desirable.
        const size=Math.min(4,1+Math.floor(Math.log10(1+Math.abs(value))));
        return effect(caution?3:target,size*(caution?1:Math.sign(entry[2])),
            'Review effort starts at 1 and rises at magnitudes 9, 99 and 999. An unresolved warning adds risk.');
    }
    const maxStudies=163;
    const studyList=study=>(Array.isArray(study)?study:study?[study]:[]).filter(r=>bounded(r?.chapter,1,10)).slice(0,maxStudies);
    // The independent operating channels are handoffs, AI review exposure,
    // automation and net credits. Only small modeled shifts enter the archive.
    const channels=['Handoffs','AI exposure','Automation','Net credits'];
    const scaled=[
        ['bioniceconomics',1,0,4,'Weekly hours saved'],
        ['excel',4,25000,10000,'Annual spreadsheet cost ($)'],
        ['excelfactory',4,50,25,'Annual errors'],
        ['geology',4,500,250,'Latency (ms)'],
        ['regsim',3,100000,50000,'Compliance cost ($)'],
        ['shadow',3,1,1,'High-risk tools'],
        ['workingsoftware',4,10,5,'Gap between reported and actual progress'],
        ['conway',1,50,-12.5,'Team coupling'],
        ['velvalue',1,0,.25,'Velocity and value correlation'],
        ['vendorpyramid',2,4,-2,'Number of suppliers'],
        ['onyx',1,0,1,'Annual net benefit ($M)'],
        ['future',1,1000,100,'Projected profit ($M)'],
        ['franchise',4,100000,50000,'Scale-up cost ($)'],
        ['dumbpipecost',0,12,3,'Months until margin turns negative'],
        ['aikillswitch',3,2,-1,'Automatic stop triggers']
    ];
    // These are turn mechanics, not forecasts. Topic names are static. A
    // replay only keeps the bounded four-channel vector, never a tool name.
    const studyRules=Object.freeze({
        "mysteryshop":["journey","Repeated taps"],
        "expgap":["journey","Touchpoint gaps"],
        "vsm":["journey","Longer lead times"],
        "roadmap12":["journey","Schedule slippage"],
        "legacy":["repair","Older system logic"],
        "excelfactory":["repair","Spreadsheet errors"],
        "geology":["repair","Layer latency"],
        "workingsoftware":["repair","Progress discrepancies"],
        "aivelocity":["productivity","AI-supported delivery"],
        "bioniceconomics":["savings","Engineering hours saved"],
        "aikillswitch":["exposure","Stop controls"],
        "shadow":["exposure","Ungoverned software"],
        "shadowrisk":["exposure","Supplier technology risk"],
        "bionicbank":["balance","Process allocation"],
        "aria":["balance","Automation boundaries"],
        "conway":["links","Team coupling"],
        "silobreaker":["links","Route efficiency"],
        "silodensity":["links","Department isolation"],
        "roi":["return","Year-one return"],
        "dt_tracker":["return","Two-year return"],
        "onyx":["return","Settlement benefit"],
        "future":["return","Projected operating profit"],
        "excel":["annual","Spreadsheet overhead"],
        "regsim":["project","Implementation costs"],
        "franchise":["project","Rollout costs"],
        "flow":["automation","Time available for repeatable work"],
        "guardrails":["automation","Automated release gates"],
        "policyencoder":["automation","Policy tests"],
        "datacontract":["automation","Generated validation rules"],
        "batchgauge":["automation","Real-time readiness"],
        "dataslo":["automation","Service reliability"],
        "dpcanvas":["automation","Publication readiness"],
        "strangler":["automation","Modernized capabilities"],
        "datagov":["automation","Data monitoring"],
        "canvas":["automation","Product definition"],
        "factsaudit":["safety","AI assurance"],
        "factspentest":["safety","Tested safeguards"],
        "detector":["safety","Source verification"],
        "piicarry":["safety","Data retention risk"],
        "ailockin":["safety","Model portability"],
        "lineage":["safety","Source traceability"],
        "esgchain":["safety","Reporting provenance"],
        "agenticready":["agent","Agent readiness"],
        "threelevelai":["agent","Delegated decisions"],
        "selfdrive":["agent","Autonomous decisions"],
        "superapp":["friction","Platform dependence"],
        "embedthreat":["friction","Distribution asymmetry"],
        "invismap":["friction","Relationship visibility"],
        "singleview":["friction","Customer context"],
        "storyboard":["friction","Customer journey quality"],
        "dumbpipe":["friction","Loss of direct contact"],
        "national-rails":["friction","Channel adoption"],
        "omar2015":["friction","Application delays"],
        "instantloanmvp":["friction","Approval delivery"],
        "fintechimmune":["friction","Competitive preparedness"],
        "phygital":["friction","Branch redesign"],
        "dataswamp":["rework","Data cleanup"],
        "excelfragility":["rework","Workbook fragility"],
        "watermelonscan":["rework","Reporting accuracy"],
        "hippo":["rework","Decision overrides"],
        "psysafety":["rework","Early escalation"],
        "blameidx":["rework","Incident learning"],
        "cultural-debt":["rework","Team habits"],
        "culture":["rework","Workplace friction"],
        "safetyplan":["rework","Staff protections"],
        "greenlight":["rework","Escalation discipline"],
        "andoncord":["rework","Early warnings"],
        "clapforred":["rework","Status disclosure"],
        "redscreen":["rework","Incident response"],
        "bingo":["rework","Behavior tracking"],
        "swampescape":["rework","Data recovery"],
        "escaperoom":["rework","Workbook recovery"],
        "sprintcheck":["quality","Sprint delivery"],
        "zombiescrum":["quality","Ceremony quality"],
        "dodaudit":["quality","Release coverage"],
        "empiricism":["quality","Testing assumptions"],
        "featurefactory":["quality","Outcome focus"],
        "agilecompliance":["quality","Control coverage"],
        "govgap":["quality","Approval drag"],
        "govquadrant":["quality","Governance maturity"],
        "compdef":["quality","Unnecessary objections"],
        "waterscrumfall":["quality","Gate delays"],
        "auditgame":["quality","Audit preparation"],
        "risksim":["quality","Release risk"],
        "govtightrope":["quality","Approval balance"],
        "zombieroom":["quality","Ceremony repair"],
        "repairkit":["quality","Delivery diagnosis"],
        "repair":["quality","Recovery actions"],
        "assessment":["alignment","Organizational capability"],
        "talent":["alignment","Leadership profile"],
        "adaptation":["alignment","Learning capacity"],
        "skillmatrix":["alignment","Cross-functional strengths"],
        "tshape":["alignment","Collaboration"],
        "bilingual-compass":["alignment","Leadership balance"],
        "talent-radar":["alignment","Role fit"],
        "twoinbox":["alignment","Shared ownership"],
        "reversementor":["alignment","Mentoring match"],
        "claylayer":["alignment","Manager resistance"],
        "resisttype":["alignment","Stakeholder resistance"],
        "eagles":["alignment","Volunteer involvement"],
        "mmr":["alignment","Decision delegation"],
        "p2pready":["alignment","Product ownership"],
        "readiness":["alignment","Delivery readiness"],
        "maturity":["alignment","Organizational maturity"],
        "cognitive":["alignment","Attention load"],
        "squad":["alignment","Team throughput"],
        "gemba":["alignment","Workplace discovery"],
        "hipposim":["alignment","Evidence-led decisions"],
        "resistneg":["alignment","Stakeholder agreement"],
        "bilingual90day":["alignment","First-quarter execution"],
        "goldilocks":["pilot","Pilot fit"],
        "charter":["pilot","Charter readiness"],
        "bubblekit":["pilot","Pilot protection"],
        "labaudit":["pilot","Rejection risk"],
        "turnaround":["pilot","Recovery likelihood"],
        "flywheel":["pilot","Cycle strength"],
        "adaptflywheel":["pilot","Feedback speed"],
        "threephaseroadmap":["pilot","Roadmap coherence"],
        "lighthouse":["pilot","Pilot checklist"],
        "bubblesim":["pilot","Pilot health"],
        "lighthouseconsole":["pilot","Demo readiness"],
        "simulator":["pilot","Turnaround coordination"],
        "unbundle":["commercial","Revenue erosion"],
        "hiddenspread":["commercial","Pricing exposure"],
        "marginrisk":["commercial","Margin erosion"],
        "dumbpipecost":["commercial","Margin runway"],
        "fintechattack":["commercial","Market share"],
        "cloudbillshock":["commercial","Cloud cost exposure"],
        "zombieproj":["commercial","Unproductive projects"],
        "velvalue":["commercial","Value alignment"],
        "boardroom":["coordination","Pitch consensus"],
        "memo":["coordination","Memo clarity"],
        "jargonbuilder":["coordination","Communication clarity"],
        "boardtriage":["coordination","Board priorities"],
        "board":["coordination","Stakeholder preparation"],
        "translator":["coordination","Translation practice"],
        "glossary":["coordination","Shared vocabulary"],
        "library":["coordination","Reference material"],
        "feed":["coordination","Daily practice"],
        "kpi":["coordination","Outcome definition"],
        "roleplay":["coordination","Negotiated agreement"],
        "whatif":["coordination","Contingency preparation"],
        "meridianday1":["coordination","Leadership priorities"],
        "adr":["scope","Option comparison"],
        "capex":["scope","Ticket classification"],
        "ias38":["scope","Work classification"],
        "stratcompass":["scope","Investment mix"],
        "shields":["scope","Capital constraints"],
        "superbuilder":["scope","Service count"],
        "stats":["scope","Analytics review"],
        "fintechplan":["scope","Response urgency"],
        "datamesh":["load","Domain count"],
        "vendorpyramid":["load","Supplier count"],
        "nbc":["load","Alert workload"],
        "three-r":["load","Retraining assignments"],
        "reskill":["load","Redeployment targets"],
        "lighthousescale":["load","Rollout scale"],
        "scaleroadmap":["load","Rollout duration"],
        "ticker":["budget","Meeting costs"],
        "vested":["budget","Supplier bonus"],
        "hirefire":["budget","Team transition costs"],
        "vsfunding":["funding","Funding difference"],
        "vendor":["contract","Supplier negotiation"],
    });
    const operationNotes={
        journey:'Friction adds handoffs and costs a credit for each point lost. Gains remove handoffs.',
        repair:'Each extra point of repair work adds a handoff and costs a credit. Improvements remove handoffs.',
        productivity:'Productivity moves automation and credits together. Gains also add oversight exposure.',
        savings:'Recovered time changes automation and credits by the delivery points.',
        exposure:'The risk change shifts AI exposure. Each extra point costs a credit.',
        balance:'Lower risk frees capacity for automation. Higher risk adds oversight exposure.',
        links:'Each improvement point removes one handoff. Setbacks add handoffs.',
        return:'The modeled gain or loss moves net credits by the delivery points.',
        annual:'One simulated credit per $25,000 of annual cost, rounded up, at most four.',
        project:'One simulated credit per $100,000 of project cost, rounded up, at most four.',
        automation:'Stronger processes support more automated work. Weak processes move work back to people.',
        safety:'Better assurance reduces exposure during AI review. Weaker assurance increases it.',
        agent:'Readiness enables automation and reduces oversight exposure. Weak readiness reverses both.',
        friction:'A clearer customer path removes handoffs. A weaker path adds handoffs.',
        rework:'Earlier detection prevents repeat handoffs. Hidden problems add handoffs.',
        quality:'Consistent delivery removes manual handoffs and supports automation. Gaps reverse both.',
        alignment:'Shared ownership reduces internal handoffs. Unclear responsibilities add them.',
        pilot:'A prepared pilot removes rollout handoffs. A struggling pilot needs more coordination.',
        commercial:'A stronger position releases simulated operating credits. A weaker one consumes them.',
        coordination:'Clearer communication removes a handoff. A warning adds a clarification step.',
        scope:'A review removes one handoff. A warning adds a second review instead.',
        load:'A larger workload adds coordination steps using the size of the base effect.',
        budget:'A positive cost uses simulated credits equal to the size of the review, up to four.',
        funding:'The sign of the funding difference determines whether the bank gains or spends review credits.',
        contract:'Supplier leverage or savings affects handoffs. Weaker terms require closer coordination.'
    };
    const mapped=tool=>Object.hasOwn(studyRules,tool) ? studyRules[tool] : null;
    function qualitative(kind,caution) {
        const direction=caution?1:-1;
        if (['safety','exposure','agent','balance'].includes(kind))
            return [[0,direction,0,0],caution?'The warning adds a point of AI oversight exposure.':'A review removes one point of AI oversight exposure.'];
        if (['automation','productivity','savings'].includes(kind))
            return [[0,0,-direction,0],caution?'One automated step returns to manual review.':'A reviewed process can automate one step.'];
        if (kind==='quality')
            return [[direction,0,-direction,0],caution?'One manual handoff replaces an automated step.':'One routine handoff moves to automation.'];
        return [[direction,0,0,0],caution?'A warning adds a manual checkpoint before proceeding.':'The review removes one coordination step.'];
    }
    function rationale(item) {
        const rule=mapped(item.tool);
        if (!rule) return '';
        const [kind,topic]=rule;
        if(contextOnly(item))return topic+' · Context only. No operating adjustment.';
        if (!Number.isFinite(item.metric?.value??item.value)) return topic+' · '+qualitative(kind,warning(item))[1];
        if (warning(item))return topic+' · '+operationNotes[kind]+' The warning blocks any gains.';
        return topic+' · '+operationNotes[kind];
    }
    function effects(item) {
        if(item.effects)return item.effects.slice();
        if(contextOnly(item))return [0,0,0,0];
        const raw=operatingEffect(item);
        // Lower exposure and fewer handoffs are gains, just like additional
        // automation and credits. Only retain costs of an unresolved warning.
        return warning(item)?raw.map((v,i)=>i<2?Math.max(0,v):Math.min(0,v)||0):raw;
    }
    function operatingEffect(item) {
        const rule=mapped(item.tool);
        if (!rule) return [0,0,0,0];
        const [kind]=rule;
        const {points:p,field}=signal(item);
        const v=item.metric?.value??item.value;
        if(!Number.isFinite(v))return qualitative(kind,warning(item))[0];
        const expense=n=>-Math.min(4,Math.ceil(Math.max(0,v)/n))||0;
        // Convert changes on risk/debt axes to the same favorable direction
        // as changes on completion, delivery or team health.
        const gain=(field>=3?-p:p)||0,loss=-gain||0;
        switch(kind){
        case 'journey':return [-p||0,0,0,Math.min(0,p)];
        case 'repair':return [p,0,0,Math.min(0,-p)||0];
        case 'productivity':return [0,Math.max(0,p),p,p];
        case 'savings':return [0,0,p,p];
        case 'exposure':return [0,p,0,Math.min(0,-p)||0];
        case 'balance':return [0,p,-p||0,0];
        case 'links':return [field===4?p:-p||0,0,0,0];
        case 'return':return [0,0,0,p];
        case 'annual':return [0,0,0,expense(25000)];
        case 'project':return [0,0,0,expense(100000)];
        case 'automation':return [0,0,gain,0];
        case 'safety':return [0,loss,0,0];
        case 'agent':return [0,loss,gain,0];
        case 'quality':return [loss,0,gain,0];
        case 'commercial':return [0,0,0,gain];
        case 'scope':case 'coordination':return [warning(item)?1:-1,0,0,0];
        case 'load':return [v>0?Math.abs(p):0,0,0,0];
        case 'budget':return [0,0,0,v>0?-Math.abs(p)||0:0];
        case 'funding':return [0,0,0,Math.sign(v)*Math.abs(p)||0];
        case 'friction':case 'rework':case 'alignment':case 'pilot':case 'contract':
            return [loss,0,0,0];
        }
    }
    function combined(study,weight=100){
        const raw=studyList(study).reduce((sum,item)=>add(sum,effects(item)),[0,0,0,0]);
        return raw.map(v=>Math.sign(v)*Math.min(8,Math.round(Math.abs(v)*weight/100))||0);
    }
    function snapshot(study) {
        const records=studyList(study).map(item=>{
            const row={chapter:item.chapter,caution:!!warning(item)};
            if(mapped(item.tool)||Number.isFinite(item.metric?.value??item.value)||item.field!==undefined){
                const {field,points}=signal(item);
                Object.assign(row,{field,points});
                const shifts=effects(item);
                if(shifts.some(Number))row.effects=shifts;
            }
            return row;
        });
        return records.length>1?records:records[0]||null;
    }
    function evidenceEffect(study,weight=100) {
        const raw=studyList(study).reduce((sum,item)=>{
            const {field,points}=signal(item);
            return add(sum,shift(field,points));
        },shift(0,0));
        return raw.map(n=>Math.sign(n)*Math.min(6,Math.round(Math.abs(n)*weight/100))||0);
    }
    // The drivers persist across quarters. Effects use their opening values
    // so the next turn makes the delayed consequences visible.
    function pressures(ops,completion) {
        const [links,exposure,automation,rival]=ops,events=[];
        if(links>=55)events.push(['Handoff queues',[0,-3,-2,0,0]]);
        if(links<=20)events.push(['Few handoffs',[0,2,1,0,0]]);
        if(exposure>=55)events.push(['AI exception review',[-2,-1,0,4,0]]);
        if(automation>=45)events.push(['Automated work',[0,3,1,0,0]]);
        if(rival-completion>=12)events.push(['Nova wins applicants',[-2,0,0,0,0]]);
        return events;
    }
    function operations(s,index) {
        const opening=s.operations||initialOps;
        const shifts=[
            [[-2,0,0],[4,4,3],[3,0,0]],
            [[-8,-2,0],[9,1,0],[12,3,0]],
            [[0,5,16],[4,28,35],[3,-4,-4]],
            [[-17,-2,0],[16,5,0],[-2,0,0]],
            [[-2,-14,4],[5,-8,0],[0,-3,0]],
            [[0,1,0],[9,7,0],[-5,-5,0]]
        ];
        const adjustments=[[0,0,0],[0,-9,0],[-7,0,0],[0,-5,0],[-2,-6,3],[-4,0,0],[-6,-4,0]];
        const delta=add(shifts[index][s.plan],adjustments[s.guard]);
        delta.push((index===5?3:1)+s.settings.pressure);
        const after=add(opening,delta).map(clip);
        return {opening,after,now:pressures(opening,s.points[0])};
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
        return settings.every(([k,,min,max,step])=>k==='weight'&&v?.weight===undefined||
            bounded(v?.[k],min,max)&&(v[k]-min)%step===0);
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
        const {index,choices,level}=story(s);
        const selected=choices[s.plan],guard=safeguards[s.guard];
        const spend=selected[2];
        const {demand,adoption,pressure}=s.settings;
        const factors=[[selected[0],selected[3]],[guard[0],guard[3]],['Routine system wear',shift(4,2)],...incident(s)];
        const sideCase=s.assignment?assignments[level-1][s.assignment+1]:null;
        if(sideCase)factors.push(sideCase);
        // Old historical records predate the four operating drivers.
        const ops=s.before&&!s.operations?null:operations(s,index);
        if(ops) factors.push(...ops.now);
        const review=evidenceEffect(study,s.settings.weight);
        const extra=combined(study,s.settings.weight);
        if (studyList(study).length) factors.push(['Study review',review]);
        if (ops) {
            // Delivery and ownership evidence can also reduce handoffs.
            ops.after[0]=clip(ops.after[0]-review[1]-review[2]+extra[0]);
            ops.after[1]=clip(ops.after[1]+review[3]+extra[1]);
            ops.after[2]=clip(ops.after[2]+extra[2]);
        }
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
        if(ops)ops.next=pressures(ops.after,after[0]);
        const report={index,selected,guard,after,delta,factors,demand,spend,ops,review,affordable:spend<=s.budget,
            finances:operating(after,demand,spend),baseline:operating(s.points,demand),skill:achieved[index]||false};
        report.extra=extra;report.sideCase=sideCase;report.remainingBudget=s.budget-spend;
        report.finances.net+=extra[3];
        report.votes=voteProjection(report);
        if(ops)report.assignment=assignment(level,report);
        return report;
    }
    function tally(report,seats={}) {
        const votes=report.votes.map(v=>({...v,actual:typeof seats[v.role]==='boolean'?seats[v.role]:v.yes,
            live:typeof seats[v.role]==='boolean'}));
        const yes=votes.filter(v=>v.actual).length;
        const decision=yes>=4;
        return {votes,yes,decision};
    }
    const validChallenge=text=>typeof text==='string' && text.length<=220 && !!text.trim() &&
        !/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(text);
    // Map a short board question to a public projection. The speaker chooses
    // the topic, never a method name. No private task text or advice is read.
    const issues=[
        [/handoff|dependenc|queue|ownership|تسليم|اعتماد/i,2,'handoffs',d=>d.ops.after[0],-1],
        [/\bai\b|exposure|governance|ذكاء|انكشاف/i,3,'AI exposure',d=>d.ops.after[1],-1],
        [/debt|legacy|rework|(?:^|[^\p{L}])(?:ال)?(?:دين|ديون)(?!\p{L})/iu,2,'technical debt',d=>d.after[4],-1],
        [/risk|safety|exception|control|مخاطر|مخاطرة/i,3,'risk',d=>d.after[3],-1],
        [/team|capacity|people|staff|فريق|موظف/i,4,'team health',d=>d.after[2],1],
        [/delivery|speed|delay|سرعة|تأخير/i,2,'delivery',d=>d.after[1],1],
        [/conversion|completion (?:rate|percentage|%)|onboarding rate|(?:نسبة|معدل) (?:ال[إا]كمال|التحويل)/i,5,'completion %',d=>d.after[0],1],
        [/customer|\baccounts?\b|complete|applicant|عميل|عملاء|حسابات/i,5,'completed accounts',d=>d.finances.accounts,1],
        [/upkeep|maintenance|operating costs?|صيانة/i,1,'upkeep credits',d=>d.finances.cost,-1],
        [/spend|spent|cost|outlay|project credits|تكلف|انفاق|أنفق|صرفنا/i,1,'project credits',d=>d.spend,-1],
        [/\bnet\b|return|surplus|profit|ربح|صافي/i,1,'net credits',d=>d.finances.net,1],
        [/\b(?:votes?|voted|voting|voters?|tally|ballots?|majority|approval|approved)\b|board support|تصويت|[أا]صوات|موافقة|صوت(?:ان|ين|وا|ت)?|المعارضين|المؤيدين/i,0,'yes votes'],
        [/automat(?:e|ion|ing)|أتمت|اتمت/i,2,'automation points',d=>d.ops.after[2],1],
        [/budget|ميزانية/i,1,'remaining budget credits',d=>d.remainingBudget,1],
        [/starting budget|opening budget|initial budget|budget before|الميزانية (?:الأصلية|قبل)/i,1,'starting budget credits',d=>d.remainingBudget+d.spend,1],
        [/\b(?:applicants?|demand|attempts?|application starts?)\b|المتقدمين|الطلبات الواردة/i,5,'applicants',d=>d.demand,1],
        [/\b(?:fail\w*|incomplete|unsuccessful|abandon\w*|drop(?:ped)?[ -]?off|uncompleted|(?:not|never)\s+(?:complete|finish)\w*)\b|n['’]t\s+(?:complete|finish)|لم يكمل/i,
            5,'incomplete applications',d=>d.demand-d.finances.accounts,-1]
    ];
    function boardTopic(text,previous) {
        const has=i=>issues[i][0].test(text);
        if(has(11))return 11;
        if(has(14))return 14;
        if(has(13)&&/remaining|left(?:over)?|available|unspent|after|متبقي|تبقى|بعد/i.test(text))return 13;
        if(has(12))return has(1)&&/exposure|risk|مخاطر|انكشاف/i.test(text)?-1:12;
        if(has(1)&&/exposure|risk|governance|مخاطر|انكشاف/i.test(text))return 1;
        if(has(8))return 8;
        if(has(10))return 10;
        if(has(9))return 9;
        if(has(13))return 13;
        const applications=has(15)||/\b(?:applications?|accounts?|customers?|people|users?)\b|طلبات|حسابات/i.test(text);
        const percentage=/%|٪|percent|نسبة/i.test(text);
        if(applications&&has(16))return percentage||has(6)?-1:16;
        if(has(6)||(/onboard|complet|إكمال/i.test(text)&&percentage))return 6;
        if(applications&&/\b(?:complet\w*|finish\w*|successful\w*)\b|أكمل/i.test(text))return 7;
        if(has(15)||applications&&/\b(?:start\w*|beg[ai]n\w*|attempt\w*)\b/i.test(text))return 15;
        if(has(3))return 3;
        if(has(2))return 2;
        if(has(0))return 0;
        if(has(5))return 5;
        if(has(4))return 4;
        if(has(7))return 7;
        // Only reuse an earlier measure for an explicit follow-up. A new
        // threshold must name its own measure, even in the same discussion.
        if(validIndex(previous,issues.length)&&/^(?:what else|why|what about alternatives|and alternatives|tell me more|لماذا|ماذا أيضا)[?؟.!\s]*$/i.test(text.trim()))return previous;
        return -1;
    }
    function discuss(s,study,seats,role,text,previous) {
        const speaker=roles.indexOf(role);
        if(speaker<0||!validChallenge(text))return null;
        const query=text.normalize('NFKC').replace(/[\u064b-\u065f\u0670ـ]/g,'')
            .replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16)).replace(/٫/g,'.')
            .replace(/(\d)[,٬](?=\d{3}\b)/g,'$1');
        const topic=boardTopic(query,previous);
        const unclear=()=>({topic:-1,target:speaker,response:/[\u0600-\u06ff]/.test(query)?
            'أي مقياس تقصد؟ حدّد مقياسًا واحدًا، مثل نسبة الإكمال أو عدد الحسابات أو المخاطر أو الأتمتة أو الأصوات.':
            'Which measure should I check? Name one, such as completion rate (%), completed accounts, risk, automation points, net credits or yes votes.'});
        // Predictions cover the current proposal only. Do not reinterpret
        // a historical or multi-period question as a current threshold.
        if(topic<0||/\b(?:last|previous|next|prior)\s+(?:quarter|year|period|day|month|round|turn|vote|meeting)\b|yesterday|\bhow (?:long|many (?:seconds|minutes|hours|days|weeks|months|years))\b|الماضي|السابق|القادم/i.test(query))
            return unclear();
        // A number inherits the proposal's unit only if no incompatible unit
        // was stated. Game credits have no exchange rate to actual currency.
        const unitError=()=>({topic:-1,target:speaker,response:/[\u0600-\u06ff]/.test(query)?
            'ما المقياس والوحدة المقصودان؟ استخدم أرصدة المحاكاة للتكاليف، ونسبة مئوية لمعدل الإكمال، وعددًا للأصوات أو الحسابات.':
            'Which measure and unit should I check? Use simulation credits for costs, a percentage for completion rate, or a count for votes or completed accounts.'});
        if (/\p{Sc}|(?:^|[^\p{L}])(?:usd|eur|gbp|egp|aed|sar|jpy|cad|aud|inr|chf|cny|kwd|qar|bhd|omr|rub|hkd|nzd|brl|kes|zar|dollars?|pounds?|euros?|rupees?|riyals?|dirhams?|cash)(?!\p{L})|جنيه|دولار|ريال|درهم|يورو/iu.test(query) || /\d\s*TRY\b|\bTRY\s*\d/.test(query)) return unitError();
        const [,target,label,measure,sign]=issues[topic];
        const d=preview(s,study),count=tally(d,seats);
        const numbers=query.match(/-?\d+(?:\.\d+)?/g)||[];
        const limit=Number(numbers[0]);
        if(/\d/.test(query)&&(
            numbers.length!==1||!Number.isFinite(limit)||Math.abs(limit)>1e9||
            /\b(?:seconds?|days?|hours?|months?|weeks?|minutes?|years?|million|billion|thousand)\b|\d\s*[kmb]\b|ساعة|ساعات|أيام|يوم|دقيقة|دقائق|أشهر|سنوات|مليون|ألف/i.test(query)||
            (/%|٪|percent|بالمئة|بالمائة|في المئة|في المائة/i.test(query)&&topic!==6)||
            (/\bcredits?\b|أرصدة|رصيد/i.test(query)&&![8,9,10,13,14].includes(topic))||
            (/\bpoints?\b|نقاط|نقطة/i.test(query)&&![1,2,3,4,5,12].includes(topic))||
            (/\d\s*(?:people|persons?|users?|أشخاص|شخص|مستخدم)/i.test(query)&&![7,11,15,16].includes(topic))||
            (/\d\s*(?:members?|employees?|staff|humans?|voters?|players?|teams?|أفراد|موظف|أعضاء|عضو)/i.test(query)&&topic!==11)||
            (/\b(?:applicants?|accounts?|customers?)\b/i.test(query)&&![6,7,15,16].includes(topic))||
            (topic===6&&/\d\s*(?:applicants?|accounts?|customers?|حساب|عميل|عملاء)|(?:accounts?|applicants?|customers?|people|users?)\s*[:=]\s*\d/i.test(query))||
            (topic===6&&!bounded(limit,0,100))||
            ([7,15,16].includes(topic)&&(!Number.isInteger(limit)||limit<0))||
            (topic===11&&(!Number.isInteger(limit)||!bounded(limit,0,6)))))return unitError();
        if(topic===6&&/\b(?:accounts?|applicants?|customers?)\b/i.test(query)&&
            /\b(?:count|how many|number of)\b/i.test(query))return unclear();
        const format=(value,unit)=>topic===6?value+'% completion':value+' '+(value===1?unit.replace(/(votes|applicants|applications|accounts)$/u,x=>x.slice(0,-1)):unit);
        const threshold=(value,unit)=>numbers.length?' That is '+(value===limit?'equal to':value>limit?'above':'below')+' '+format(limit,unit)+'.':'';
        if(topic===15||topic===16)return {topic,target,response:'This turn assumes '+d.demand+' applicants. '+
            'The proposal projects '+d.finances.accounts+' completed accounts and '+format(d.demand-d.finances.accounts,issues[16][2])+'.'+
            (numbers.length?' For '+label+', '+measure(d)+' is '+(measure(d)===limit?'equal to':measure(d)>limit?'above':'below')+' '+format(limit,label)+'.':'')};
        if(topic===14)return {topic,target,response:'The starting budget is '+s.budget+' credits.'+threshold(s.budget,label)+
            ' The plan spends '+d.spend+' credits and leaves '+d.remainingBudget+' remaining.'};
        if(topic===11){
            const cast=count.votes.filter(v=>v.live);
            const yes=cast.filter(v=>v.actual).length,no=cast.length-yes;
            const against=/\b(?:no votes?|negative|against|oppos\w*|reject\w*|dissent\w*|nay(?:s)?|vot(?:e|es|ed|ing)\s+no)\b|ضد|رفض|رافض|معارض|عارض|سلبي|بلا(?:\s|$|[.؟])|(?:صوتوا|صوت|تصويت) لا/i.test(query);
            const support=/\b(?:yes|positive|in favou?r|vot(?:e|es|ed|ing)\s+for|support\w*)\b|مؤيد|لصالح|موافق|إيجابي|بنعم|مع القرار/i.test(query);
            // Abstentions and hypothetical negations are not a side of this
            // ballot. Never turn either into a yes vote.
            if(/\babstain\w*|\babstention\w*|\b(?:not|never|without)\b|n['’]t\b|امتناع|امتنع|لم يصوت/i.test(query))return unclear();
            if(against&&support&&numbers.length)return unclear();
            const liveOnly=/\b(?:cast|actual|live|players?|guests?|humans?)\b|فعلي|مباشر/i.test(query);
            const simulated=/\bsimulated\b|محاكا/i.test(query);
            if(liveOnly&&simulated)return unclear();
            const total=!against&&!support&&(liveOnly||simulated||/\b(?:total|altogether|how many (?:votes|(?:people |members )?(?:have )?voted|ballots|voters)|number of votes)\b|عدد ال[أا]صوات|إجمالي|كم صوت/i.test(query));
            const forCount=liveOnly?yes:simulated?count.yes-yes:count.yes;
            const participants=liveOnly?cast.length:simulated?6-cast.length:6;
            const value=total?participants:against?participants-forCount:forCount;
            if (/[\u0600-\u06ff]/.test(query)) {
                const side=total?'صوتًا':against?'ضد القرار':'لصالح القرار';
                const scope=liveOnly?'المشاركون':simulated?'المحاكاة':'الحصيلة الحالية';
                const requested=numbers.length?limit:/صوت(?:ان|ين)(?!\p{L})/u.test(query)?2:null;
                const comparison=requested!==null?' العدد '+(value===requested?'يساوي':value>requested?'أكبر من':'أقل من')+' '+requested+'.':'';
                return {topic,target,response:scope+' · '+value+' من 6 '+side+'.'+comparison+
                    ' إجمالي الأصوات المؤيدة '+count.yes+'، والمعارضة '+(6-count.yes)+'. أصوات المشاركين '+cast.length+'، وأصوات المحاكاة '+(6-cast.length)+'. المطلوب 4 أصوات مؤيدة.'};
            }
            const source=liveOnly?'Players have cast ':'The current tally is ';
            const split=cast.length+' live vote'+(cast.length===1?'':'s')+' ('+yes+' yes, '+no+' no) and '+
                (6-cast.length)+' simulated vote'+(cast.length===5?'':'s')+'.';
            const headline=against&&support?forCount+' in favor and '+(participants-forCount)+' against':
                value+' of 6 '+(total?'votes':against?'against':'in favor');
            return {topic,target,response:(simulated?'The simulation supplies ':source)+headline+'.'+threshold(value,total?'votes':against?'no votes':'yes votes')+
                ' '+split+' '+(liveOnly||simulated||total?'The combined tally is '+count.yes+' of 6 in favor. ':'')+
                'Four yes votes are required. '+(count.decision?'The proposal has enough support.':'The proposal needs '+(4-count.yes)+' more yes vote'+(count.yes===3?'':'s')+'.')};
        }
        const mine=count.votes[speaker],value=measure(d);
        const alternatives=plans[d.index].map((_,plan)=>plan===s.plan?null:preview({...s,plan},study))
            .filter(candidate=>candidate?.affordable)
            .sort((a,b)=>sign*(measure(b)-measure(a))||b.finances.net-a.finances.net);
        const alt=alternatives[0];
        const first=labels[speaker]+(mine.live?' voted ':' is projected to vote ')+(mine.actual?'yes':'no')+'. ';
        const answer=d.selected[0]+' projects '+format(value,label)+'.'+threshold(value,label)+' '+
            (alt?'Forecast with the same safeguard · '+alt.selected[0]+' would give '+format(measure(alt),label)+'.':'No other plan fits the remaining budget.')+
            ' The current tally is '+count.yes+' of 6.';
        return {topic,target,response:first+answer};
    }
    function affordablePlan(round,budget,preferred=0) {
        const choices=plans[round%6];
        return choices[preferred][2]<=budget?preferred:choices.findIndex(choice=>choice[2]<=budget);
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
            round:s.round,plan:s.plan,guard:s.guard,assignment:s.assignment||0,settings:{...s.settings},budget:s.budget,
            before:s.points.slice(),after:d.after.slice(),study:snapshot(study),
            operations:d.ops.opening.slice(),level:career(s).level,
            ballot:ballot.votes.map(v=>v.actual),live:ballot.votes.map(v=>v.live),
            skill:d.skill&&!s.skills[d.index]&&ballot.decision,net:d.finances.net,quarterNet:net,accounts:d.finances.accounts
        };
        const complete=periodEnd && allTrue(skills) && ballot.decision;
        const remainder=s.budget-d.spend;
        const budget=periodEnd?18+Math.min(2,remainder):remainder;
        return {...s,round:s.round+1,plan:affordablePlan(s.round+1,budget),guard:0,assignment:0,points:d.after.slice(),skills,operations:d.ops.after,
            graduated:s.graduated||complete,history:[...s.history,entry].slice(-24),
            budget,quarterNet:periodEnd?0:net,
            totalNet:s.totalNet+d.finances.net,completed:s.completed+d.finances.accounts};
    }
    const values=(v,len,test)=>Array.isArray(v)&&v.length===len&&v.every(test);
    const points=p=>values(p,fields.length,n=>bounded(n,0,100));
    const bool=n=>typeof n==='boolean';
    const drivers=v=>values(v,4,n=>bounded(n,0,100));
    const validStudy=r=>bounded(r?.chapter,1,10)&&bool(r.caution)&&
        ((r.field===undefined&&r.points===undefined)||(validIndex(r.field,5)&&bounded(r.points,-4,4)));
    const validRecord=r=>validStudy(r)&&(r.effects===undefined||r.field!==undefined&&values(r.effects,4,v=>bounded(v,-4,4)));
    const validStudies=v=>v==null||(Array.isArray(v)?bounded(v.length,1,maxStudies)&&v.every(validRecord):validRecord(v));
    const legal=s=>bounded(s?.round,0,1e7)&&validIndex(s.plan,3)&&validIndex(s.guard,safeguards.length)
        &&(s.assignment===undefined||validIndex(s.assignment,3))&&bounded(s.budget,0,20)&&validSettings(s.settings);
    function restore(raw) {
        if (raw?.version!==1 || !legal(raw) || !points(raw.points)||!values(raw.skills,5,bool)||
            !bool(raw.graduated)||!Number.isSafeInteger(raw.completed)||raw.completed<0||
            !Number.isSafeInteger(raw.quarterNet)||!Number.isSafeInteger(raw.totalNet)||
            !Array.isArray(raw.history)||raw.history.length!==Math.min(raw.round,24)) return null;
        if(safeguards[raw.guard][2]>career(raw).level||
            raw.operations!==undefined&&!drivers(raw.operations)||
            raw.mentored!==undefined&&!values(raw.mentored,6,bool)) return null;
        if (!raw.history.every((r,i)=>legal(r)&&r.round===raw.round-raw.history.length+i&&points(r.before)&&points(r.after)
            &&values(r.ballot,6,bool)&&values(r.live,6,bool)&&bool(r.skill)&&Number.isSafeInteger(r.net)
            &&Number.isSafeInteger(r.quarterNet)&&bounded(r.accounts,0,2500)
            &&(r.level===undefined||bounded(r.level,1,6))
            &&(r.operations===undefined||drivers(r.operations))&&validStudies(r.study))) return null;
        // Reconstruct a known shape on both sides of a handoff. Never
        // forward arbitrary fields, tool labels, notes or measurements.
        const common=s=>({round:s.round,plan:s.plan,guard:s.guard,assignment:s.assignment||0,budget:s.budget,
            settings:Object.fromEntries(settings.map(([k])=>[k,s.settings[k]??defaults[k]])),
            quarterNet:s.quarterNet,...(s.operations?{operations:s.operations.slice()}:{})});
        return {...initial(),...common(raw),plan:affordablePlan(raw.round,raw.budget,raw.plan),points:raw.points.slice(),skills:raw.skills.slice(),
            totalNet:raw.totalNet,completed:raw.completed,graduated:raw.graduated,
            mentored:raw.mentored?.slice()||ranks.map(()=>false),
            history:raw.history.map(r=>({...common(r),before:r.before.slice(),after:r.after.slice(),
                ballot:r.ballot.slice(),live:r.live.slice(),skill:r.skill,net:r.net,accounts:r.accounts,
                study:snapshot(studyList(r.study).map(({chapter,caution,field,points,effects})=>({chapter,caution,field,points,effects}))),
                ...(r.level?{level:r.level}:{})}))};
    }
    const model=Object.freeze({fields,names,ranks,perks,roles,labels,topics,settings,defaults,plans,safeguards,evidence,
        mandates,mentor,signal,studyList,operatingNames,assignments,channels,effects,rationale,combined,maxStudies,discuss,validChallenge,
        initial,career,story,incident,preview,tally,commit,restore,evidenceEffect,operating,subtract});
    if (typeof module==='object'&&module.exports) module.exports=model;
    else window.AmrBankModel=model;
})();
