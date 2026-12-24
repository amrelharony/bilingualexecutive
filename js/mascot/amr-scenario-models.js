/* What If models. Each experiment gets a new calculator instance, a private copy
   of the inputs, and inert services. Only reviewed field paths can be changed.
   Never call a method on the user's live panel or publish an experiment. */
(() => {
    'use strict';
    const controls = (path, label, min = 0, max = null, step = 1, nudge = step) =>
        ({path, label, min, max, step, nudge});
    const n = controls;
    const score = (path, label = 'Score', max = 5) => n(path, label, 1, max);
    const pct = (path, label, delta = 10) => n(path, label + ' (%)', 0, 100, 1, delta);
    const choice = (path, label, values = [false, true]) => ({path, label, values});
    const answer = path => choice(path, 'Answer', ['no','yes']);
    const money = (path, label) => n(path, label + ' ($)', 0, null, .01, 0);
    const metric = (path, label, unit = '') => ({path, label, unit});
    const plan = (field, label, unit, inputs, second) => ({metrics:[metric(field,label,unit),second].filter(Boolean), inputs});
    const plans = {
        mysteryshop: plan('ratio','Weighted friction','×',[
            n('own.clicks','Your clicks',0,null,1,-2), n('own.screens','Your screens',0,null,1,-1),
            n('own.fields','Your form fields',0,null,1,-1), n('own.timeMin','Your minutes',0,null,.1,-1),
            n('rival.clicks','Rival clicks'), n('rival.screens','Rival screens'), n('rival.fields','Rival form fields'),
            n('rival.timeMin','Rival minutes',0,null,.1,1)
        ],metric('ownScore','Your friction score')),
        expgap: plan('experienceGapIndex','Experience gap index','',[
            score('touchpoints.*.score','Your score',10), score('touchpoints.*.benchmark','Benchmark',10)
        ],metric('cxDebt','CX debt','%')),
        roi: plan('roiPercent','First-year ROI','%',[
            money('inputs.revenue_generated','New annual revenue'), money('inputs.cost_avoided','Annual savings'),
            money('inputs.software_cost','Setup'), money('inputs.squad_cost_per_week','Weekly squad cost'),
            n('inputs.duration_weeks','Pilot weeks',0,null,.1,-2)
        ],metric('netProfit1Year','Net benefit','$')),
        capex: plan('totalValue','Estimated ticket cost','$',[
            n('unitCost','Cost per ticket ($)',1,1000000000,1,0),choice('sensitivity','Accounting stance',[0,50,100])
        ],metric('capexValue','Estimated CapEx','$')),
        excel: plan('annualCost','Annual cost','$',[
            n('inputs.steps','Process steps',5,200,5,-5),money('inputs.salary','Hourly cost')
        ],metric('annualHours','Annual work',' h')),
        flow: plan('efficiency','Flow efficiency','%',[
            n('steps.*.wait','Wait',0,null,.1,-1),n('steps.*.work','Work',0,null,.1,1)
        ],metric('totalLeadTime','Lead time')),
        adr: plan('total','Winning score','',[score('criteria.*.weight','Weight'),score('options.*.scores.*','Score')]),
        dt_tracker: plan('roi24','Two-year ROI','%',[
            money('inputs.monthlyHardSavings','Monthly savings'),money('inputs.initialCost','Upfront cost'),
            money('inputs.monthlyCost','Monthly cost'),n('inputs.confidence','Confidence (%)',0,100,10)
        ],metric('endingBalance','Ending balance','$')),
        vendor: plan('leverage','Negotiating leverage','/100',[score('inputs.dependency','Dependency',10),money('inputs.spend','Spend'),score('inputs.quality','Quality',10)],metric('waste','Estimated waste','$')),
        squad: plan('velocity','Velocity','',[n('members.*','Team members',0,12)],metric('quality','Quality','/100')),
        ticker: plan('burnRatePerMinute','Cost per minute','$',[n('attendees','Attendees',1,50,1,-1),n('avgRate','Average hourly rate ($)',50,500,25),choice('includeContextTax','Context tax')]),
        assessment: plan('total','Audit score','/75',[score('assessmentData.*.questions.*.score','Score')]),
        talent: plan('category','Profile','',[score('talentSkills.*.val','Rating')]),
        shadow: plan('totalCost','Annual cost','$',[choice('inventory.*.integration','Connection',['silo','api']),money('inventory.*.licenseCost','Annual license')],metric('hiddenTax','Hidden tax','$')),
        regsim: plan('cost','Implementation cost','$',[pct('inputs.legacyScore','Legacy score',-10),pct('inputs.dataGovernance','Data governance')],metric('timeline','Timeline',' months')),
        bionicbank: plan('bionicScore','Bionic score','/100',[pct('processes.*.aiPercent','AI allocation')],metric('avgRisk','Average risk','%')),
        policyencoder: plan('coverage.testCount','Generated tests','',[n('input.testCount','Requested tests',3,20,1,-3)]),
        dumbpipe: plan('score','Utility risk','/100',[pct('inputs.commodity_share','Commodity revenue',-10),pct('inputs.aggregator_share','Aggregator traffic',-10),pct('inputs.daily_logins','Daily logins'),n('inputs.nps','NPS',-100,100,1,10)]),
        fintechimmune: plan('immunityScore','Immunity','/100',[score('competitors.*.capability','Capability',10),score('competitors.*.threatLevel','Threat',10)]),
        adaptation: plan('aq','Adaptability','/100',[score('dimensions.*.val','Rating',10)]),
        sprintcheck: plan('score','Sprint health','/100',[n('inputs.completedPts','Completed points',0,null,1,5),n('inputs.addedPts','Added points'),n('inputs.mood','Team morale',1,10)]),
        cognitive: plan('score','Cognitive load','%',[n('inputs.interruptions','Daily interruptions',0,50,1,-5),n('inputs.meetings','Weekly meeting hours',0,40,1,-2),score('inputs.ambiguity','Ambiguity',10)]),

        // Radar. Include the impact of caps, vetoes and weighted ratings.
        marginrisk: plan('projectedErosionRate','Projected erosion','%',[n('projectionYears','Projection years',1,10),n('products.*.growthRate','Growth (%)',1,50,1,5),pct('products.*.currentPenetration','Penetration')],metric('totalProjectedRisk','Projected risk','$M')),
        superapp: plan('displacementScore','Displacement','/100',[score('dimensions.*.score')]),
        dataswamp: plan('swampIndex','Swamp index','/5',[score('dimensions.*.score'),n('hoursWasted','Weekly hours lost',0,null,1,-2),n('teamSize','Team size',1)],metric('annualDataTax','Annual data tax','$')),
        hippo: plan('hippoScore','HIPPO index','/100',[choice('scenarios.*.basis','Decision basis',['senior','data']),choice('scenarios.*.outcome','Outcome',['failure','success'])],metric('decisionQualityRatio','Decision quality','%')),
        watermelonscan: plan('honestyScore','Honesty','%',[choice('projects.*.reportedStatus','Reported status',['Red','Amber','Green']),n('projects.*.scheduleSlip','Schedule slip (%)',0,50,1,-5),score('projects.*.teamMorale','Morale')],metric('totalMismatchSeverity','Mismatch severity')),
        batchgauge: plan('readinessScore','Readiness','%',[choice('dataFlows.*.currentMode','Processing mode',['Batch','Near-Real-Time','Real-Time']),score('dataFlows.*.migrationEffort','Migration effort',10)],metric('totalMigrationCost','Migration cost')),
        psysafety: plan('composite','Safety','/100',[score('questions.*.value','Rating')]),
        silodensity: plan('siloDensityIndex','Silo density','/100',[score('pairs.*.collaboration','Collaboration'),n('avgHandoffDelay','Average handoff delay',.5,null,.5,-.5)],metric('frictionCost','Friction cost','$')),
        blameidx: plan('blameIndex','Blame index','/100',[answer('incidents.*.answers.*'),n('avgResolutionHours','Hours to resolution',1,null,1,-2)],metric('blameCost','Blame cost','$')),
        zombiescrum: plan('zombieIndex','Zombie index','/100',[answer('ceremonies.*.questions.*.value')]),
        govgap: plan('gapScore','Governance gap','/100',[n('inputs.approvalSteps.*.waitDays','Wait days',0,30,1,-1),n('inputs.sprintDurationDays','Sprint days',1,30),n('inputs.teamCount','Team count',1,50)],metric('annualWasteCost','Annual waste','$')),
        dodaudit: plan('coverageScore','Coverage','%',[choice('categories.*.items.*.checked','Verified')]),
        govquadrant: plan('governanceMaturity','Governance maturity','%',[score('questions.governance.*.value','Rating'),score('questions.agility.*.value','Rating')],metric('dataAgility','Data agility','%')),
        shadowrisk: plan('avgRisk','Average risk','/100',[score('tools.*.dataSensitivity','Sensitivity'),n('tools.*.userCount','User count',1,1000)],metric('aggregateExposure','Exposure')),
        p2pready: plan('readiness','Readiness','/100',[score('questions.*.value','Rating')],metric('migrationWeeks','Migration',' weeks')),
        tshape: plan('collaborationReadiness','Collaboration','/5',[score('members.*.breadth.*','Breadth'),score('members.*.depth','Depth',10)],metric('teamTRatio','Team T ratio')),
        maturity: plan('effectiveLevel','Effective maturity','/5',[score('capabilities.*.value','Rating')],metric('avgMaturity','Average maturity','/5')),
        readiness: plan('finalScore','Readiness','/100',[choice('answers.*','Answer',[1,3,5])],metric('preliminary','Before adjustments','/100')),
        'cultural-debt': plan('total','Culture score','/25',[choice('answers.*','Answer',[1,3,5])]),
        'bilingual-compass': plan('needleScore','Needle score','/100',[n('time.*','Time share (%)',0,100,5)]),
        'talent-radar': plan('roleFit','Role fit','/100',[score('scores.*')],metric('avg','Average rating','/5')),
        zombieproj: plan('avgScore','Zombie score','/100',[n('projects.*.monthsSinceValue','Months since delivery'),score('projects.*.morale','Morale'),pct('projects.*.budgetConsumed','Budget used')],metric('totalOpportunityCost','Opportunity cost','$')),
        resisttype: plan('avgResistance','Average resistance','%',[score('stakeholders.*.q1','First response'),score('stakeholders.*.q2','Second response'),score('stakeholders.*.q3','Third response'),score('stakeholders.*.q4','Fourth response')],metric('coalitionStrength','Coalition strength')),
        stratcompass: plan('balanceScore','Balance','/100',[n('allocations.*','Budget share (%)',0,100,5)]),
        factsaudit: plan('overallAvg','FACTS score','/5',[score('useCases.*.scores.*')],metric('highRiskCount','High-risk cases')),
        agenticready: plan('readiness','Readiness','/100',[score('questions.*.value','Rating')],metric('nextTierGap','Next tier gap')),
        compdef: plan('avgDefense','Defense','/100',[n('excuses.*.age','Year',1980,2030,1,5)]),
        embedthreat: plan('totalAsymmetry','Asymmetry','/10',[n('touchpoints.*.bankSignal','Bank signal',0,10),n('touchpoints.*.compSignal','Rival signal',0,10)],metric('criticalCount','Critical touchpoints')),
        invismap: plan('trustPremium','Trust premium','/100',[score('products.*.trustImpact','Trust impact',10),score('products.*.embeddedRisk','Embedded risk',10)],metric('totalLeak','Total leakage')),
        labaudit: plan('organRejectionProb','Rejection risk','%',[choice('lab.primaryKpi','Primary KPI',['prototypes','code_to_prod','revenue','adoption']),choice('lab.reportingLine','Reporting line',['strategy','technology','marketing','operations']),pct('lab.integrationRatePct','Integration rate'),n('lab.avgTimeToProdMonths','Months to production',1,36,1,-3),choice('lab.sharedTeamWithCore','Shared core team'),choice('lab.corePoApproved','Core owner approval')],metric('issues.length','Open issues')),
        singleview: plan('empathyScore','Empathy','/100',[n('propagationHours.*.*','Hours to propagate',0,2160,1,-24)]),
        boardtriage: plan('confidence','Board confidence','/100',[score('risks.*.score')]),
        repairkit: plan('overall','Severity','/100',[n('answers.*.*','Severity',0,3)]),
        waterscrumfall: plan('speedLossPct','Speed loss','%',[n('upstream.*.days','Upstream days',0,null,1,-2),n('downstream.*.days','Downstream days',0,null,1,-2),n('sprint.weeks','Sprint weeks',1,6)],metric('waitCost','Wait cost','$')),
        cloudbillshock: plan('shockProb','Bill shock risk','/100',[n('answers.*','Hygiene',0,4),money('spend.currentMonthly','Current monthly spend')],metric('hygieneScore','Cost hygiene','/100')),
        ailockin: plan('lockInIndex','Lock-in','/100',[score('dims.*.score'),money('spend.monthlyAI','Monthly AI spend')],metric('exitCost','Exit cost','$')),
        esgchain: plan('greenwashRisk','Greenwashing risk','%',['sourceMaturity','lineage','assurance','automation','recompute'].map(k=>n('kpis.*.'+k,k,0,3)),metric('avg','Average maturity')),
        empiricism: plan('score','Empiricism','/100',[n('answers.*','Rating',0,4)]),
        excelfragility: plan('portfolioFragility','Fragility','/100',['vol','regCrit','keyPerson','age','macros','externalLinks'].map(k=>score('sheets.*.'+k,k)),metric('highFrag','High fragility count')),
        featurefactory: plan('factoryIndex','Factory index','/100',[answer('axes.*.questions.*.value')]),

        // Forge. Each model owns its nonlinear calculations and rounding.
        goldilocks: plan('score','Gate score','/10',[choice('checks.*','Met')]),
        mmr: plan('total','Reinvention','/25',[n('snapshot.timeApproving','Time Approving · Score',1,5,1,-1),score('snapshot.rulesAuthored','Rules Authored · Score'),score('snapshot.blockersRemoved','Blockers Removed · Score'),score('snapshot.translation','Translation · Score'),score('snapshot.redKilled','Red Killed · Score')]),
        storyboard: plan('authenticity','Authenticity','/100',[score('frames.*.customerEmotion','Customer emotion')]),
        'three-r': plan('totalCost','Total cost','$K',[n('roles.*.headcount','Headcount'),n('roles.*.automatability','Automatability',0,1,.05),score('roles.*.technical','Technical skills')],metric('buckets.RETRAIN','Retrain assignments')),
        shields: plan('volumeCap.capitalImpactPct','Capital impact','%',[n('volume.customerCap','Customer cap',0,null,1,0),pct('volume.assumedDefault','Assumed default'),n('volume.valuePerTxn','Transaction value ($K)',0,null,.1,0)],metric('volumeCap.stressLossM','Stress loss','$M')),
        reskill: plan('redeploymentGoal','Redeployment goal','',[pct('program.redeploymentTarget','Redeployment target'),n('program.totalHeadcount','Headcount',0,null,1,0),pct('program.atRiskPct','At risk')],metric('totalCostM','Program cost','$M')),
        vested: plan('bonusPaidM','Bonus','$M',[pct('params.bonusPoolPct','Bonus pool'),n('contract.annualValueM','Annual value ($M)',0,null,.1,1)],metric('outcomeCost','Outcome cost','$M')),
        piicarry: plan('toxicity','Toxicity','/100',[pct('portfolio.encryptedPct','Encrypted'),pct('portfolio.governedPct','Governed'),n('portfolio.retentionYears','Retention years',0,null,1,-1)],metric('cumulativeLossM','Cumulative loss','$M')),
        nbc: plan('dailyAlerts','Daily alerts','',[n('program.customerBaseM','Customers (millions)',0,null,.1,1),pct('program.churnRate','Churn'),pct('risks.falsePositiveRate','False positives',-10)],metric('totalRisk','Total risk')),
        eagles: plan('reframeScore','Reframe score','/100',[score('reframe.*'),pct('program.volunteerTargetPct','Volunteer target')],metric('realVolunteers','Volunteers')),
        fintechplan: plan('response_urgency','Urgency','/10',[score('inputs.urgency','Urgency',10),score('inputs.strategicImportance','Strategic importance',10),score('inputs.internalCapability','Internal capability',10),pct('inputs.marketShareThreat','Market share threat')],metric('revenue_at_risk','Revenue at risk')),
        dumbpipecost: plan('fiveYearCumulativeLoss','Five-year loss','$',[pct('inputs.erosionRate','Erosion rate',-5),money('inputs.annualFeeIncome','Annual fees'),money('inputs.interchangeIncome','Interchange income'),money('inputs.advisoryIncome','Advisory income')],metric('revenueLossPct','Revenue loss','%')),
        unbundle: plan('totals.endErosionPct','Projected erosion','%',[n('inputs.projectionYears','Forecast years',1,20),pct('inputs.products.*.fintechPenetration','Penetration'),pct('inputs.products.*.ceiling','Ceiling')]),
        lineage: plan('healthScore','Lineage health','/100',[score('inputs.nodes.*.qualityScore','Quality')],metric('avgQuality','Average quality','/5')),
        dpcanvas: plan('readiness','Publish readiness','%',[score('inputs.criticality','Criticality',10),n('inputs.consumerCount','Consumers')],metric('consumerValue','Consumer value')),
        excelfactory: plan('totalExcelTax','Annual spreadsheet cost','$',[n('inputs.errorsPerQuarter','Quarterly errors',0,null,1,-1),n('inputs.numCriticalSpreadsheets','Critical spreadsheets',1,null,1,-1),money('inputs.hourlyCost','Cost per hour'),n('inputs.avgHoursPerWeek','Weekly hours',0,null,.1,-2)],metric('annualErrors','Annual errors')),
        safetyplan: plan('safetyScore','Safety','/100',[choice('painPoints.*.selected','Applies'),score('painPoints.*.impact','Impact')],metric('estimatedCost','Estimated cost','$')),
        greenlight: plan('protocolMaturity','Protocol maturity','/100',[n('inputs.responseSLA','Response hours',.5,72,.5,-2),n('inputs.teamSize','Team size',1,200)],metric('timeToEmbed','Time to embed')),
        agilecompliance: plan('overallCoverage','Coverage','%',[choice('regulations.*.selected','In scope')],metric('totalGapRisk','Gap risk')),
        velvalue: plan('correlation','Correlation','',[n('sprints.*.velocity','Velocity'),money('sprints.*.revenueImpact','Revenue impact'),money('sprints.*.costSaved','Cost saved')],metric('totalRevenue','Revenue','$')),
        aivelocity: plan('compositeMultiplier','Productivity','×',[n('phases.*.aiAssistedHours','AI-assisted hours',0,null,.1,-2),n('phases.*.currentHours','Current hours',0,null,.1,2),money('annualToolCost','Annual tool cost')],metric('netSavings','Net savings','$')),
        dataslo: plan('overallHealth','Health','%',[pct('datasets.*.actualAccuracy','Actual accuracy'),pct('datasets.*.actualCompleteness','Actual completeness'),n('datasets.*.actualFreshness','Actual freshness',0,null,.1,-1),pct('datasets.*.actualAvailability','Actual availability')],metric('totalSlosMet','Targets met')),
        guardrails: plan('totalSaved','Annual time saved',' days',[n('gates.*.currentWaitDays','Wait days',0,null,.1,-1),n('gates.*.teamSize','Team size',1)],metric('totalSavings','Estimated savings','$')),
        datamesh: plan('understaffedDomains.length','Understaffed domains','',[n('domains.*.teamSize','Team size',1),score('domains.*.complexity','Complexity',10)]),
        vsm: plan('leadTimeDays','Lead time',' days',[n('steps.*.waitTime','Waiting hours',0,null,.1,-4),n('steps.*.workTime','Work hours',0,null,.1,-1)],metric('efficiency','Efficiency','%')),
        ias38: plan('capitalizationRate','Capitalization rate','%',[n('items.*.hours','Hours',0,null,.1,8),money('hourlyRate','Hourly rate')],metric('totalCost','Total cost','$')),
        vendorpyramid: plan('portfolioHealth','Portfolio health','',[score('vendors.*.strategicAlign','Strategic alignment'),score('vendors.*.riskScore','Risk'),score('vendors.*.innovationScore','Innovation')],metric('totalValueAtRisk','Value at risk','$')),
        charter: plan('costPerWeek','Weekly cost','$',[n('charter.timeline','Timeline in weeks',1),money('charter.budget','Pilot budget')],metric('readinessScore','Readiness','%')),
        roadmap12: plan('totalCapacity','Capacity',' h',[n('inputs.teamSize','Team size',1,100),n('inputs.hoursPerWeek','Hours per week',1,80)],metric('adjustedWeeks','Risk-adjusted schedule',' weeks')),
        franchise: plan('totalCost','Scale-up cost','$',[n('inputs.targetTeams','Target teams',2),n('inputs.pilotTeamSize','Pilot squad size',1),money('inputs.teamCostPerWeek','Weekly team cost')],metric('totalTimeline','Schedule',' weeks')),
        skillmatrix: plan('bilingualScore','Bilingual score','/100',[score('inputs.bizSkills.*','Business rating'),score('inputs.techSkills.*','Technical rating')],metric('competencyBalance','Balance','/100')),
        reversementor: plan('programCost','Program cost','$',[n('inputs.duration','Duration',1,12),n('inputs.numSeniors','Seniors',1),n('inputs.numJuniors','Juniors',1),score('inputs.seniorityGap','Seniority gap')],metric('matchingScore','Mentor match','/100')),
        jargonbuilder: plan('communicationHealth','Communication health','/100',[score('terms.*.miscommunicationRisk','Miscommunication risk')]),
        turnaround: plan('successProbability','Modeled success','%',[score('inputs.execSupport','Executive support'),n('inputs.teamSize','Team size',1),money('inputs.budget','Available budget')],metric('weeklyBurn','Weekly burn','$')),
        claylayer: plan('resistanceScore','Resistance','/100',[score('layers.*.influence','Influence',10)],metric('totalInfluence','Total influence')),
        flywheel: plan('momentum','Momentum','/100',[score('links.*.strength','Link strength')]),
        adaptflywheel: plan('rotationSpeed','Rotation','/100',[score('gears.*.*','Strength',10)],metric('bottleneckScore','Bottleneck','/10')),
        bioniceconomics: plan('totalSavedHoursPerWeek','Weekly time saved',' h',[n('squad.engineers','Engineers',1,50),n('squad.genaiToolingPerSeatK','Tools per seat ($K)',0,20,.5)],metric('bionicTotalCost','Bionic cost','$K')),
        factspentest: plan('totalScore','Defense','/100',[choice('model.ownerNamed','Owner identified'),choice('model.usesProtectedAttrs','Uses protected attributes'),choice('model.usesProxies','Uses proxies'),choice('model.ragGrounded','Grounded responses')]),
        geology: plan('totalLatency','Total latency',' ms',[choice('layers.*.voltage','Mode',['Batch','Hybrid','Realtime']),n('layers.*.decade','Year',1970,2030,1,10)],metric('avgAge','Average age',' years')),
        hiddenspread: plan('totalAsymmetry','Asymmetry','/100',[score('products.*.opacity','Opacity'),score('products.*.frustration','Frustration',10),n('products.*.revenue','Revenue',0,500,5)],metric('totalAtRisk','Total at risk')),
        onyx: plan('totalNetBenefit','Annual net benefit','$M',[n('portfolio.costOfFundsBp','Funding cost (bp)',1,500,1,25),n('portfolio.fxCurrentSettlement','FX settlement days',0,5),n('portfolio.repoCurrentSettlement','Repo settlement days',0,5)],metric('totalTrapped','Trapped capital','$M')),
        phygital: plan('utilizationPct','Space utilization','%',[n('current.sqFt','Floor area (sq ft)',1,null,1,0),n('current.financialAdvisors','Financial advisors'),n('current.tellers','Tellers')],metric('totalAnnualBenefit','Annual benefit','$')),
        threelevelai: plan('startLevel','Starting level','/3',[score('readiness.*','Rating',10)]),
        twoinbox: plan('swapKpiStrength','KPI swap readiness','/100',[
            score('bizCandidate.techLiteracy','Business lead tech literacy',10),score('techCandidate.p_l_ownership','Tech lead P&L',10),
            score('bizCandidate.customerEmpathy','Business lead customer empathy',10),score('bizCandidate.p_l_ownership','Business lead P&L',10),
            score('techCandidate.techLiteracy','Tech lead tech literacy',10),score('bizCandidate.riskAppetite','Business lead risk appetite',10),
            score('techCandidate.riskAppetite','Tech lead risk appetite',10)
        ],metric('pairStrength','Pair strength','/100')),
        vsfunding: plan('totalDelta','Projected funding difference','$',[n('inputs.persistentSquads','Persistent squads'),money('inputs.squadCostPerYear','Annual cost per squad'),n('inputs.years','Forecast years',1,7),n('inputs.confidenceFactor','Confidence (%)',0,150,5)],metric('annualWaste','Annual waste','$')),
        bubblekit: plan('overall','Protection score','/100',[answer('protections.*.items.*.value')]),
        scaleroadmap: plan('horizonUsed','Planned horizon',' months',[n('inputs.horizon','Available months',6,48,1,6)]),
        threephaseroadmap: plan('coherence','Coherence','/100',[score('phases.*.bets.*.confidence','Confidence')])
    };

    const factories = new Map();
    const noop = () => {};
    const inert = {
        window:{StorageHelpers:{save:noop,load:()=>[]},localStorage:{getItem:()=>null,setItem:noop},
            ChartHelpers:new Proxy({}, {get:()=>noop})},
        document:{getElementById:()=>null}, setTimeout:fn=>fn(), clearTimeout:noop,
        _toast:noop, Alpine:{raw:value=>value,store:()=>new Proxy({}, {get:()=>noop})}
    };
    // The live calculator never records operations. A short-lived collector
    // exists only during a synchronous, explicitly requested isolated replay.
    const operators={
        '+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>a/b,'%':(a,b)=>a%b,'**':(a,b)=>a**b,
        '<':(a,b)=>a<b,'>':(a,b)=>a>b,'<=':(a,b)=>a<=b,'>=':(a,b)=>a>=b,'===':(a,b)=>a===b,'!==':(a,b)=>a!==b,
        reading:x=>x,count:x=>x,fixed:(x,d)=>x.toFixed(d)
    };
    const compute=(_,op,...args)=>(operators[op] || Math[op])(...args);
    let replay=null;
    function step(label,op,...args) {
        const value=compute(label,op,...args);
        if (replay && replay.steps.length>=3000) replay.truncated=true;
        else if (replay && (Number.isFinite(value) || typeof value==='boolean' || ['reading','fixed'].includes(op) && numeric(value)) &&
            args.every(v=>Number.isFinite(v) || typeof v==='boolean' || numeric(v))) {
            replay.steps.push({label,op,args:args.map(x=>typeof x==='boolean'?x:Number(x)),
                value:typeof value==='boolean'?value:Number(value)});
        }
        return value;
    }
    function register(id, install) {
        document.addEventListener('alpine:init', () => install(window,compute));
        // Resolve factories lazily. There is no init(), storage read, watcher, chart
        // or delayed calculation in a trial. The production timer is never replaced.
        factories.set(id, () => {
            let create;
            install({...inert, Alpine:{...inert.Alpine,data:(_,fn)=>{create=fn;}}},step);
            factories.set(id,create);
            return create();
        });
    }
    const read = (obj,path) => path.split('.').reduce((row,key)=>row?.[key],obj);
    const nice = value => String(value).replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
    const safeKey = key => !['constructor','prototype','__proto__'].includes(key) && /^[a-zA-Z0-9_-]+$/.test(key);
    const numeric = n => (typeof n === 'number' || (typeof n === 'string' && n.trim())) && Number.isFinite(Number(n));
    const copy = data => JSON.parse(JSON.stringify(data));
    const output = {flow:'metrics',adr:'winner',roi:'results',dt_tracker:'results',capex:'stats',regsim:'analysis',bionicbank:'metrics',
        sprintcheck:'analysis',vendor:'analysis',squad:'stats'};
    const options = {capex:['Conservative','Balanced','Aggressive'],hippo:['Senior override','Data-driven']};

    // Shell tools have no stand-alone Alpine factory. Copy only their value
    // objects and keep these small rules in parity with app.js (tested).
    const shellTools=Object.freeze(['assessment','dumbpipe','talent','shadow']);
    function instance(id) {
        if (id==='talent') return {talentSkills:[],calculate() {
            const v=this.talentSkills.map(s=>s.val), [tech,biz,,eq]=v;
            this.result={category:v.every(n=>step('All skills','===',n,3))?'MEDIOCRE GENERALIST':
                step('Technology','>=',tech,4)&&step('Business','>=',biz,4)?'THE BILINGUAL':
                step('Technology','>=',tech,4)&&step('Empathy','<=',eq,2)?'TECHNICAL SPIKE':
                step('Business','>=',biz,4)&&step('Technology','<=',tech,2)?'BUSINESS SPIKE':
                step('Empathy','>=',eq,4)&&step('Business','>=',biz,3)?'CULTURAL GLUE':'GROWTH PROFILE'};
        }};
        if (id==='shadow') return {inventory:[],calculate() {
            const hiddenTax=this.inventory.reduce((sum,x)=>step('Hidden tax','+',sum,
                step('Integration cost','*',x.licenseCost,x.integration==='silo'?.5:.1)),0);
            this.result={hiddenTax,totalCost:step('Annual cost','+',hiddenTax,
                this.inventory.reduce((sum,x)=>step('Licenses','+',sum,Number(x.licenseCost)),0))};
        }};
        if (id === 'assessment') return {assessmentData:[],calculate() {
            const rows = this.assessmentData.map(row=>row.questions.map(q=>Number(q.score)));
            let total = rows.flat().reduce((a,b)=>step('Audit subtotal','+',a,b),0);
            if (step('Compliance','<=',rows[1][3],2)) total = step('Adjusted score','floor',step('Compliance penalty','*',total,.8));
            if (step('Safety','<=',rows[2][1],2)) total = step('Safety cap','min',total,40);
            this.result = {total};
        }};
        if (id === 'dumbpipe') return {inputs:{},calculate() {
            const i = this.inputs;
            const exposure=step('Exposure','+',step('Commodity revenue','*',.5,i.commodity_share),
                step('Aggregator traffic','*',.4,i.aggregator_share));
            const reach=step('Engagement','*',.4,step('Login cap','min',i.daily_logins,50));
            const raw=step('NPS adjustment','+',step('Net exposure','-',exposure,reach),
                step('NPS penalty','<',i.nps,0) ? 10 : step('NPS credit','>',i.nps,50) ? -10 : 0);
            this.result={score:step('Risk','max',0,step('Risk cap','min',100,step('Risk','round',raw)))};
        }};
        return factories.get(id)?.();
    }

    function snapshot(id,live,model) {
        if (id==='dumbpipe') live=live?.dumbPipeCalc;
        if (id==='shadow') live=live?.shadowAudit;
        const data = {};
        for (const [key,desc] of Object.entries(Object.getOwnPropertyDescriptors(model))) {
            if ((desc.value == null && key!=='selectedReg') || typeof desc.value==='function' ||
                /chart(?!er)|history|result|analysis|loading|timer|^attacks$|^antiPatternCombos$|^stats$|^interval$/i.test(key)) continue;
            const value = live ? live[key] : model[key];
            if (value !== undefined && typeof value !== 'function') data[key] = copy(value);
        }
        if (id==='squad') data.members=data.catalog.map(role=>data.roster.filter(r=>r.id===role.id).length);
        if (!live && id==='mysteryshop') {
            data.own.clicks=6;
            data.rival.clicks=2;
        }
        if (id==='capex') data.sensitivity=data.sensitivity>50 ? 100 : data.sensitivity<50 ? 0 : 50;
        return data;
    }

    function fieldsFor(id,data) {
        const fields=[];
        function visit(spec,row,keys,path=[],labels=[]) {
            const [key,...rest]=keys;
            if (row==null) return;
            if (key==='*') {
                for (const k of Object.keys(row).filter(safeKey)) {
                    const item=row[k];
                    const q=data.questions?.find?.(q=>q.id===k) || data.questionDefs?.find(q=>q.key===k)
                        || data.criteria?.find(q=>String(q.id)===k);
                    const name = id==='squad' ? data.catalog[k].title : item?.label || item?.name || item?.title || item?.theme ||
                        item?.group || item?.text || item?.techTerm || item?.layerName || q?.code || q?.label || q?.text ||
                        (item?.deptA && item.deptA+' / '+item.deptB) || (item?.fromName && item.fromName+' → '+item.toName) ||
                        data.patterns?.[path[1]]?.questions?.[k]?.q || data.riskMeta?.[k]?.label ||
                        (Array.isArray(row) ? 'Item '+(Number(k)+1) : nice(k));
                    visit(spec,item,rest,[...path,k],[...labels,String(name).slice(0,100)]);
                }
            } else if (key) {
                if (Object.hasOwn(row,key)) visit(spec,row[key],rest,[...path,key],labels);
            } else {
                const full=path.join('.');
                const label=[...labels,nice(spec.label)].join(' · ');
                const field={...spec,path:full,label};
                const question=data.questions?.find?.(q=>q.id===path[1]);
                if (spec.values) {
                    if (!spec.values.includes(row)) return;
                    field.start=row;
                    field.names=spec.values.map((v,i)=>question?.options?.find(x=>x.score===v)?.label ||
                        (path.at(-1)==='basis'||id==='capex' ? options[id]?.[i] : '') ||
                        (typeof v==='boolean' ? (v?'Yes':'No') : nice(v)));
                } else {
                    if (!numeric(row)) return;
                    field.start=Number(row);
                    if (!Number.isInteger(field.start) && field.step>=1) field.step=.01;
                    if (field.start<spec.min || (spec.max!=null && field.start>spec.max)) return;
                    if (question?.scale) field.scale=question.scale;
                    if (id==='squad') field.max=12-data.roster.length+field.start;
                    if (id==='bionicbank') field.max=data.processes[path[1]].maxAi;
                    if (id==='stratcompass' || id==='bilingual-compass') {
                        field.max=field.start+Math.max(...Object.entries(data[path[0]]).filter(([key])=>key!==path[1]).map(([,n])=>Number(n)));
                    }
                    if (id==='mysteryshop' && row>0) {
                        const side=data[path[0]];
                        if (!side.friction.length && data.metrics.every(m=>m.key===path[1] || !Number(side[m.key]))) {
                            field.min=Math.min(field.step,field.start);
                        }
                    }
                }
                fields.push(field);
            }
        }
        for (const spec of plans[id].inputs) visit(spec,data,spec.path.split('.'));
        if (id==='expgap') fields.sort((a,b)=> {
            const debt = f => {
                const row=data.touchpoints[f.path.split('.')[1]];
                return f.path.endsWith('.score') ? (row.benchmark-row.score)*row.impactWeight : -100;
            };
            return debt(b)-debt(a);
        });
        if (id==='flow'||id==='vsm') fields.sort((a,b)=>b.start-a.start);
        return fields;
    }

    function calculate(id,data) {
        const m=Object.assign(instance(id),data,{$nextTick:noop});
        if (id==='squad') {
            m.roster=m.catalog.flatMap((r,i)=>Array(m.members[i]).fill(r));
        } else if (id!=='ticker') {
            const fn=m.runAnalysis || m.runMath || m.runDiagnostics || m.runFinancialModel || m.runPenTest ||
                m.runImpactMath || m.calculateMetrics || m.runCompile || m.calculate || m.analyze;
            fn.call(m);
        }
        const r=id==='ticker' ? m : m[output[id] || 'result'];
        if (!r || r.error) return null;
        const metrics=plans[id].metrics.map(metric=>{
            const value=read(r,metric.path);
            if (metric.path.endsWith('.length')) step(metric.label,'count',value);
            if (metric.path==='category') return {...metric,category:value,value:null};
            if (id==='flow' && metric.path==='totalLeadTime') return {...metric,unit:' '+m.unit,value};
            return {...metric,value:numeric(value) ? Number(value) : null};
        });
        if (metrics.every(metric=>metric.value===null && !metric.category)) return null;
        const extra={};
        if (id==='mysteryshop') Object.assign(extra,{own:Number(m.own.clicks),rival:Number(m.rival.clicks),verdict:r.verdict});
        if (id==='roi') extra.payback=r.payback;
        if (id==='capex') extra.ratio=r.ratio;
        if (id==='flow') Object.assign(extra,{work:r.totalWork,wait:r.totalWait});
        if (id==='expgap') {
            extra.critical=r.criticalCount;
            extra.weights=r.analyzed.reduce((sum,t)=>sum+t.impactWeight,0);
            extra.weightedGaps=r.analyzed.reduce((sum,t)=>sum+t.weightedGap,0);
            const first=r.analyzed[0];
            if (first) extra.first={score:first.score,benchmark:first.benchmark,weight:first.impactWeight,
                gap:first.rawGap,weighted:first.weightedGap};
        }
        if (id==='adr') extra.winner=r.name;
        let stage=null;
        if (id==='mysteryshop') stage={own:{clicks:extra.own},rival:{clicks:extra.rival},result:{ownScore:r.ownScore,rivalScore:r.rivalScore}};
        if (id==='roi') stage={results:{annualValue:r.annualValue,totalInvestment:r.totalInvestment,paybackMonths:r.paybackMonths}};
        if (id==='capex') stage={stats:m.stats,analysis:m.analysis.map(({type})=>({type}))};
        if (id==='expgap') stage={result:{criticalCount:r.criticalCount,experienceGapIndex:r.experienceGapIndex}};
        return {metrics,extra,stage};
    }

    function create(id,live) {
        if (!Object.hasOwn(plans,id)) return null;
        const model=instance(id);
        if (!model) return null;
        const data=snapshot(id,live,model);
        const fields=fieldsFor(id,data);
        if (!fields.length || (id==='silodensity' && !data.pairs.length) || (id==='regsim' && !data.selectedReg)) return null;
        function trial(index,value,record=false) {
            const fresh=copy(data);
            let transfer='';
            if (index!==undefined) {
                const field=fields[index];
                if (!field) return null;
                if (field.values ? !field.values.includes(value) :
                    !Number.isFinite(value) || value<field.min || (field.max!=null && value>field.max) ||
                    Math.abs(value)>Number.MAX_SAFE_INTEGER || (field.step>=1 && !Number.isInteger(value))) return null;
                const path=field.path.split('.'),key=path.pop();
                const parent=path.reduce((row,k)=>row[k],fresh);
                if (id==='stratcompass' || id==='bilingual-compass') {
                    // Move the same share out of the largest other bucket.
                    const from=Object.keys(parent).filter(k=>k!==key).sort((a,b)=>parent[b]-parent[a])[0];
                    const next=Number(parent[from])+field.start-value;
                    if (next<0 || next>100) return null;
                    parent[from]=next;
                    transfer=nice(from)+' moves to '+next+'% to keep the split at 100%.';
                }
                parent[key]=value;
            }
            const previous=replay;
            replay=record?{steps:[],truncated:false}:null;
            try {
                const result=calculate(id,fresh);
                return result ? {...result,transfer,...(replay || {})} : null;
            } finally { replay=previous; }
        }
        const before=trial();
        return before ? {id,before,fields,trial,walkthrough:(index,value)=>trial(index,value,true)} : null;
    }

    // Some calculators need named rows or selections before their first run.
    // Populate only fresh, inert instances. No active Alpine data is consulted.
    function sample(id) {
        if (!Object.hasOwn(plans,id)) return null;
        if (id==='assessment') {
            const sections=[
                ['Data Velocity','Accessibility Quality Ownership Architecture Trust'],
                ['Agile Delivery','Funding Releases Architecture Compliance Vendors'],
                ['Culture','Literacy Safety Decisions Silos Talent']
            ];
            return create(id,{assessmentData:sections.map(([title,names])=>({
                title,questions:names.split(' ').map(text=>({text,score:3}))
            }))});
        }
        if (id==='dumbpipe') return create(id,{dumbPipeCalc:{inputs:{commodity_share:60,aggregator_share:20,daily_logins:10,nps:30}}});
        if (id==='talent') return create(id,{talentSkills:['Tech Fluency','Business Acumen','Data Literacy','Empathy / EQ','Change Tolerance']
            .map(label=>({label,val:3}))});
        if (id==='shadow') return create(id,{shadowAudit:{inventory:[{name:'Sample tool',integration:'silo',licenseCost:2000}]}});
        if (!['roi','vendor','regsim','storyboard','jargonbuilder','three-r','flywheel','silodensity','shadowrisk',
            'claylayer','readiness','cultural-debt','zombiescrum','featurefactory','bubblekit'].includes(id)) return create(id);
        const m=instance(id);
        if (!m) return null;
        m.$nextTick=noop;
        switch (id) {
            case 'roi': m.inputs.name='Onboarding pilot';break;
            case 'vendor': m.inputs.vendorName='Sample provider';break;
            case 'regsim': m.selectedReg=m.regulations[0];break;
            case 'storyboard': m.frames=m.starterFrames;break;
            case 'jargonbuilder': m.terms=m.presets;break;
            case 'three-r': m.roles=[{...m.roleArchetypes[0],headcount:10}];break;
            case 'flywheel': m.links=[2,3,4,3].map((strength,i)=>({strength,fromName:'ABCD'[i],toName:'BCDA'[i]}));break;
            case 'silodensity':
                m.departments=['Sales','Operations','Support'].map(name=>({name}));
                m.rebuildPairs();
                break;
            case 'shadowrisk': m.newToolName='Sample tool';m.addTool();break;
            case 'claylayer': m.inputs.layerName='Management';m.inputs.primaryObjection='Costs';m.addLayer();break;
            case 'readiness': case 'cultural-debt':
                for (const question of m.questions) m.answers[question.id]=3;
                break;
            case 'zombiescrum': case 'featurefactory': case 'bubblekit':
                for (const row of m.ceremonies || m.axes || m.protections) {
                    for (const question of row.questions || row.items) question.value='yes';
                }
                break;
            default: return create(id);
        }
        return create(id,m);
    }

    const api=Object.freeze({register,create,sample,shellTools,tools:Object.freeze(Object.keys(plans))});
    if (typeof module==='object' && module.exports) module.exports=api;
    else window.AmrScenarioModels=api;
})();
