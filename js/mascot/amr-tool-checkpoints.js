/* One contract per tool. Only answers, draft content and navigation travel.
   Fixed questionnaires use the receiver's labels and methods. List rows are
   user data and can be added, edited, reordered or removed on either screen. */
(() => {
    'use strict';
    const n='number',t='text',b='boolean',q='answer',choice='choice',numericKeys='scores',measurements='measures';
    const list=(items,max=512)=>[items,max],fixed=items=>[items,512,true],optional=items=>[items,0];
    const specs={
        fintechimmune:{competitors:list({name:t,threatLevel:n,capability:n,revenueAtRisk:n,id:n}),editingId:optional(n),nextId:n},
        compdef:{excuses:list({text:t,category:t,age:n})},
        expgap:{touchpoints:fixed({score:n,benchmark:n}),view:t,timeMetric:fixed({spendMin:n,saveMin:n,sessions:n})},
        marginrisk:{products:list({name:t,revenue:n,currentPenetration:n,ceiling:n,growthRate:n,midpoint:n}),projectionYears:n},
        dumbpipe:{dumbPipeCalc:{inputs:{commodity_share:n,aggregator_share:n,daily_logins:n,nps:n}}},
        dataswamp:{dimensions:fixed({score:n}),teamSize:n,hoursWasted:n,hourlyRate:n},
        batchgauge:{dataFlows:list({name:t,currentMode:t,criticality:n,batchIntervalHours:n,slaTargetHours:n,migrationEffort:n,annualCost:n})},
        singleview:{propagationHours:{death:{mortgage:n,cards:n,savings:n,collections:n,marketing:n,wealth:n,compliance:n},divorce:{mortgage:n,cards:n,savings:n,collections:n,marketing:n,wealth:n,compliance:n},birth:{mortgage:n,cards:n,savings:n,collections:n,marketing:n,wealth:n,compliance:n},fraud_victim:{mortgage:n,cards:n,savings:n,collections:n,marketing:n,wealth:n,compliance:n},address_change:{mortgage:n,cards:n,savings:n,collections:n,marketing:n,wealth:n,compliance:n},name_change:{mortgage:n,cards:n,savings:n,collections:n,marketing:n,wealth:n,compliance:n},insolvency:{mortgage:n,cards:n,savings:n,collections:n,marketing:n,wealth:n,compliance:n}},eventKey:t},
        silodensity:{deptInput:t,departments:list({name:t},6),pairs:list({deptA:t,deptB:t,collaboration:n},15),avgHandoffDelay:n,hourlyRate:n},
        excelfragility:{sheets:list({name:t,vol:n,regCrit:n,keyPerson:n,age:n,version:t,testCoverage:t,macros:n,externalLinks:n})},
        esgchain:{kpis:list({name:t,sourceMaturity:n,lineage:n,assurance:n,automation:n,recompute:n})},
        "cultural-debt":{answers:{q1:q,q2:q,q3:q,q4:q,q5:q}},
        hippo:{scenarios:fixed({basis:t,avgProjectValue:n,outcome:t,subQuestions:fixed({answer:b})})},
        watermelonscan:{projects:list({name:t,reportedStatus:t,scheduleSlip:n,budgetVariance:n,teamMorale:n,defectRate:n,budget:n})},
        blameidx:{hourlyRate:n,avgResolutionHours:n,incidents:list({label:t,answers:{individualsNamed:q,blamelessPostmortem:q,recurred:q,rootCause:q,learningShared:q,processChanged:q}})},
        labaudit:{lab:{reportingLine:t,primaryKpi:t,integrationRatePct:n,avgTimeToProdMonths:n,sharedTeamWithCore:b,corePoApproved:b,governanceWaiverActive:b,yearsRunning:n,prototypesShipped:n,prototypesInCore:n}},
        culture:{isCheckinOpen:b,answers:{q1:q,q2:q,q3:q}},
        psysafety:{questions:fixed({value:n})},
        empiricism:{answers:{q1:n,q2:n,q3:n,q4:n,q5:n,q6:n,q7:n,q8:n}},
        dodaudit:{categories:fixed({items:fixed({checked:b})})},
        zombiescrum:{ceremonies:fixed({questions:fixed({value:q})})},
        waterscrumfall:{sprint:{weeks:n,teamSize:n,hourlyRate:n},upstream:list({name:t,days:n,embedded:b}),downstream:list({name:t,days:n,embedded:b})},
        featurefactory:{axes:fixed({questions:fixed({value:q})})},
        govgap:{inputs:{rawVelocity:n,sprintDurationDays:n,teamCount:n,sprintCost:n,approvalSteps:list({name:t,waitDays:n})}},
        govquadrant:{questions:{agility:fixed({value:n}),governance:fixed({value:n})}},
        shadowrisk:{tools:list({name:t,dataSensitivity:n,userCount:n,monthlyCost:n,manualHoursPerMonth:n,hasBackup:q,hasAuditTrail:q,approvedVendor:q},8),newToolName:t},
        cloudbillshock:{spend:{currentMonthly:n,threeMoAgo:n,prodPct:n},answers:{tagging:n,idle:n,shutdown:n,rightsize:n,reserved:n,forecast:n,showback:n,anomaly:n,orphans:n,engineering:n}},
        shadow:{shadowAudit:{form:{name:t,users:n,costPerUser:n,dataLevel:t,integration:t},inventory:list({id:n,name:t,licenseCost:n,dataLevel:t,integration:t})}},
        datagov:{products:fixed({slo:{freshness:n,accuracy:n},status:t}),selectedProduct:optional(t),activeIncident:optional({type:t,startTime:t,totalCost:n})},
        p2pready:{questions:fixed({value:n})},
        maturity:{capabilities:fixed({value:n})},
        zombieproj:{projects:list({name:t,monthsSinceValue:n,budgetConsumed:n,budgetTotal:n,ftCount:n,timeRemaining:n,businessCaseValid:t,sponsorEngaged:t,morale:n}),marketRatePerFTE:n},
        assessment:{selectedIndustry:t,selectedTitle:t,assessmentData:fixed({questions:fixed({score:n})})},
        dt_tracker:{inputs:{projectName:t,initialCost:n,monthlyCost:n,monthlyHardSavings:n,teamSize:n,efficiencyGain:n,avgSalary:n,confidence:n}},
        adaptation:{dimensions:fixed({val:n})},
        "bilingual-compass":{time:{value:n,ops:n,innovation:n,risk:n},weeks:n,oneQuadrantStreak:n},
        "talent-radar":{candidate:{name:t,role:t},scores:{tech:n,business:n,data:n,eq:n,change:n}},
        tshape:{members:list({name:t,depth:n,breadth:{business:n,tech:n,data:n,leadership:n}})},
        talent:{talentSkills:fixed({val:n})},
        boardroom:{pitch:t},
        resisttype:{stakeholders:list({name:t,q1:n,q2:n,q3:n,q4:n,influence:n})},
        stratcompass:{allocations:{growth:n,cost:n,innovation:n,compliance:n}},
        agenticready:{questions:fixed({value:n})},
        factsaudit:{useCases:list({name:t,scores:{fairness:n,accountability:n,completeness:n,transparency:n,security:n}})},
        factspentest:{model:{name:t,useCase:t,usesProtectedAttrs:b,usesProxies:b,ownerNamed:b,piiAtRest:t,explainabilityType:t,killSwitch:t,ragGrounded:b,biasTested:t}},
        ailockin:{primaryVendor:t,spend:{monthlyAI:n,totalLLMCalls:n},dims:fixed({score:n})},
        invismap:{products:list({name:t,serviceType:t,currentVisibility:t,trustImpact:n,embeddedRisk:n})},
        superapp:{dimensions:fixed({score:n})},
        embedthreat:{touchpoints:list({name:t,bankSignal:n,competitor:t,compSignal:n,productAtRisk:t})},
        detector:{policy:t,aiOutput:t},
        readiness:{answers:{q1:q,q2:q,q3:q,q4:q,q5:q,q6:q,q7:q,q8:q,q9:q,q10:q,q11:q,q12:q,q13:q,q14:q,q15:q},activePart:n},
        boardtriage:{risks:{dumbPipe:{score:n,q1:b,q2:b},dataSwamp:{score:n,q1:b,q2:b},missingBench:{score:n,q1:b,q2:b}}},
        repairkit:{answers:{featureFactory:list(n),cloudBillShock:list(n),waterScrumFall:list(n),zombieScrum:list(n),innovationTheater:list(n)}},
        sprintcheck:{inputs:{day:n,plannedPts:n,completedPts:n,addedPts:n,blockers:n,mood:n}},
        cognitive:{inputs:{teamSize:n,interruptions:n,meetings:n,tools:n,ambiguity:n}},
        stats:{selectedDay:n,hour:n},
        mysteryshop:{journeyName:t,own:{name:t,clicks:n,screens:n,fields:n,timeMin:n,friction:list(t,32),dropOff:list(t,256)},rival:{name:t,clicks:n,screens:n,fields:n,timeMin:n,friction:list(t,32),dropOff:list(t,256)}},
        unbundle:{inputs:{products:list({name:t,revenue:n,fintechPenetration:n,growthRate:n,ceiling:n}),projectionYears:n}},
        fintechplan:{inputs:{competitorName:t,valueProp:t,urgency:n,strategicImportance:n,internalCapability:n,marketShareThreat:n,currentRevenue:n}},
        hiddenspread:{products:list({name:t,revenue:n,marginSource:t,opacity:n,frustration:n}),showOption:b,option:{currentMargin:n,voluntaryCutPct:n,attackerErosionPct:n,timeHorizonYears:n,volatility:n,riskFreeRate:n}},
        dumbpipecost:{inputs:{annualFeeIncome:n,interchangeIncome:n,advisoryIncome:n,customerBase:n,annualInfraCosts:n,erosionRate:n},moneyScale:n},
        piicarry:{portfolio:{scenario:t,piiRecordsM:n,retentionYears:n,encryptedPct:n,governedPct:n,finePerRecord:n,classActionMult:n,deletePolicyPct:n}},
        excel:{inputs:{process_name:t,steps:n,frequency:n,salary:n,criticality:n}},
        excelfactory:{inputs:{numCriticalSpreadsheets:n,avgHoursPerWeek:n,hourlyCost:n,errorsPerQuarter:n,avgCostPerError:n,auditPrepHoursPerQuarter:n,fteCount:n,marketRate:n,automationCost:n,discountRate:n}},
        legacy:{input:t,targetAudience:t,language:t},
        geology:{layers:list({name:t,voltage:t,decade:n,criticality:n}),showMinCut:b,layerReliability:{availability:measurements}},
        greenlight:{inputs:{escalationTrigger:t,responseSLA:n,noBlameGuarantee:t,feedbackLoop:t,recognitionMethod:t,teamName:t,approverName:t,effectiveDate:t,teamSize:n}},
        safetyplan:{painPoints:fixed({selected:b,impact:n,effort:n})},
        agilecompliance:{regulations:fixed({selected:b})},
        squad:{roster:list({id:t,uid:n},12),nextMemberId:n},
        bioniceconomics:{squad:{engineers:n,avgFTECostK:n,currentReleasesPerMonth:n,currentPrCycleDays:n,complianceReviewDays:n,genaiAdoptionPct:n,genaiToolingPerSeatK:n},showQueue:b,queue:{prsPerDayBaseline:n,reviewerCount:n,reviewsPerReviewerPerDay:n,minReviewHours:n}},
        aivelocity:{hourlyRate:n,sprintsPerYear:n,annualToolCost:n,phases:fixed({currentHours:n,aiAssistedHours:n})},
        velvalue:{sprints:list({id:n,sprintNum:t,velocity:n,revenueImpact:n,custSatDelta:n,costSaved:n})},
        ticker:{paused:b,attendees:n,avgRate:n,includeContextTax:b,currentCost:n,elapsedSeconds:n},
        guardrails:{gates:list({id:n,name:t,currentWaitDays:n,frequency:t,whatItChecks:t,teamSize:n,teamHourly:n})},
        canvas:{canvasData:{name:t,owner:t,jobs:t,slo1:t}},
        dpcanvas:{inputs:{productName:t,domainOwner:t,consumers:t,consumerCount:n,criticality:n,sloAvailability:n,sloCompleteness:n,sloAccuracy:n,accessMethod:t,schema:t,qualityChecks:t}},
        datacontract:{activeArtifact:t,contract:{productName:t,domainOwner:t,description:t,consumers:t,sloFreshness:n,sloCompleteness:n,sloAccuracy:n,escalation:t},fields:list({name:t,type:t,nullable:b,regex:t,min:t,max:t,isPK:b,isPII:b,owner:t,notes:t}),showDiff:b,proposedFields:list({name:t,type:t,nullable:b,regex:t,min:t,max:t,isPK:b,isPII:b,owner:t,notes:t})},
        datamesh:{domains:list({id:n,name:t,dataProducts:t,consumers:t,sloTarget:n,teamSize:n,complexity:n}),dependencies:list({from:n,to:n})},
        lineage:{inputs:{nodes:list({id:n,name:t,type:t,owner:t,refreshFreq:t,qualityScore:n}),edges:list({from:n,to:n}),newNode:{name:t,type:t,owner:t,refreshFreq:t,qualityScore:n},newEdge:{from:choice,to:choice}},nextNodeId:n},
        dataslo:{datasets:list({id:n,name:t,targetFreshness:n,targetCompleteness:n,targetAccuracy:n,targetAvailability:n,actualFreshness:n,actualCompleteness:n,actualAccuracy:n,actualAvailability:n}),daysElapsed:n,errorBudgetWindow:n},
        capex:{input:t,sensitivity:n,unitCost:n,showAllTickets:b},
        vsfunding:{inputs:{annualBudget:n,avgProjectMonths:n,projectsPerYear:n,startupCostPct:n,shutdownCostPct:n,knowledgeLoss:n,avgRework:n,persistentSquads:n,squadCostPerYear:n,yieldUpliftPct:n,years:n,confidenceFactor:n}},
        vsm:{steps:list({id:n,name:t,workTime:n,waitTime:n,handoffs:n,automated:b}),avgHandoffCost:n,targetEfficiency:n},
        ias38:{items:list({id:n,name:t,type:t,hours:n}),hourlyRate:n},
        twoinbox:{productLine:t,bizCandidate:{name:t,tenure:n,p_l_ownership:n,customerEmpathy:n,techLiteracy:n,riskAppetite:n},techCandidate:{name:t,tenure:n,p_l_ownership:n,customerEmpathy:n,techLiteracy:n,riskAppetite:n},showHalfLife:b,decay:{initialTrust:n,cadencePerWeek:n,adherencePct:n,meetingBoost:n,naturalDecayPerWeek:n,conflictEvents:list({week:n,severity:n,label:t}),collaborationFloor:n,horizonWeeks:n}},
        vendor:{step:t,inputs:{vendorName:t,spend:n,model:t,dependency:n,quality:n},moves:list(t,512)},
        vendorpyramid:{vendors:list({id:n,name:t,strategicAlign:n,riskScore:n,innovationScore:n,contractType:t,annualSpend:n})},
        vested:{contract:{vendorName:t,annualValueM:n,durationYears:n,ftePeak:n,currentModel:t},kpis:fixed({target:n,weight:n,current:n}),params:{bonusPoolPct:n,severityPenaltyPct:n,penaltyCapPct:n,sev1HoursPerYear:n,automationSavingsPct:n}},
        goldilocks:{candidate:t,checks:{q1:b,q2:b,q3:b,q4:b,q5:b,q6:b,q7:b,q8:b,q9:b,q10:b}},
        bubblekit:{kit:{pilotName:t,sponsorName:t,sponsorLevel:t,squadName:t,squadSize:n,durationWeeks:n,colocated:b,charterSigned:t,startDate:t},protections:fixed({items:fixed({value:q})})},
        shields:{product:t,volume:{customerCap:n,valuePerTxn:n,assumedDefault:n,bankCapital:n},fallback:{txnsPerDay:n,humanReviewMins:n,reviewerCostHr:n,durationWeeks:n,confidenceTarget:n},parallel:{srcSystemCost:n,cloudCopyCost:n,durationMonths:n,corruptionRisk:n}},
        charter:{charter:{pilotName:t,problemStatement:t,successMetrics:list({id:n,metric:t,target:t}),teamComposition:list(t),timeline:n,budget:n,governanceModel:t,scalingCriteria:t,killCriteria:t},selectedRole:t},
        roadmap12:{inputs:{goal:t,teamSize:n,hoursPerWeek:n,constraints:t,complexityLevel:t}},
        lighthouse:{lighthouseData:fixed({checked:b})},
        roi:{inputs:{name:t,duration_weeks:n,squad_cost_per_week:n,software_cost:n,revenue_generated:n,cost_avoided:n,old_cycle_time:n,new_cycle_time:n}},
        flow:{processName:t,unit:t,steps:list({id:n,name:t,work:n,wait:n,type:t})},
        franchise:{inputs:{pilotTeamSize:n,targetTeams:n,trainingTimePerTeam:n,teamCostPerWeek:n,infraReplicationCost:n,productivityRamp:n,weeklyValuePerTeam:n}},
        scaleroadmap:{inputs:{org:t,currentStage:t,squadCount:n,domain:t,horizon:n,riskAppetite:t}},
        turnaround:{inputs:{painPoint:t,budget:n,teamSize:n,execSupport:n}},
        adr:{title:t,status:t,criteria:list({id:n,label:t,weight:n}),options:list({id:n,name:t,scores:numericKeys})},
        repair:{activeRepair:optional(n)},
        skillmatrix:{inputs:{bizSkills:{pnl:n,risk:n,regulation:n,strategy:n,customer:n,marketing:n,operations:n,hr:n,compliance:n,governance:n},techSkills:{cloud:n,api:n,data:n,aiml:n,devops:n,security:n,architecture:n,ux:n,agile:n,analytics:n}}},
        reskill:{program:{programName:t,totalHeadcount:n,atRiskPct:n,programDurationMo:n,costPerSeatK:n,redeploymentTarget:n},modules:fixed({selected:b})},
        jargonbuilder:{inputs:{techTerm:t,businessTranslation:t,context:t,example:t,miscommunicationRisk:n},terms:list({id:n,techTerm:t,businessTranslation:t,context:t,example:t,miscommunicationRisk:n}),searchQuery:t,filterRisk:n},
        claylayer:{inputs:{layerName:t,influence:n,resists:{change:b,technology:b,process:b,communication:b,leadership:b},primaryObjection:t},layers:list({id:n,name:t,influence:n,resists:list(t,5),primaryObjection:t})},
        nbc:{program:{programName:t,customerBaseM:n,churnRate:n,avgRevPerCustomer:n,cciAlertsPerDay:n,avgConfidence:n},triggers:fixed({selected:b}),risks:{employeeBacklash:n,customerCreepiness:n,falsePositiveRate:n,biasRisk:n}},
        eagles:{program:{programName:t,totalBranchStaff:n,volunteerTargetPct:n,customerTeachingHrsPerYr:n,elderlyCustomerPct:n,digitalAdoptionBaseline:n},teachingSkills:fixed({selected:b}),reframe:{jobKillerNarrative:n,voluntaryVsMandatory:n,celebrateStories:n,kpiAlignment:n}},
        mmr:{snapshot:{timeApproving:n,rulesAuthored:n,blockersRemoved:n,translation:n,redKilled:n}},
        storyboard:{journeyName:t,frames:list({name:t,dashboardStatus:t,customerEmotion:n,customerReality:t,id:n}),nextId:n},
        reversementor:{inputs:{numSeniors:n,numJuniors:n,seniorityGap:n,topics:{cloud:b,ai:b,agile:b,data:b,ux:b,apis:b,devops:b,security:b},duration:n,opportunityCostPerHour:n}},
        memo:{memoText:t},
        policyencoder:{input:{policyName:t,policyClass:t,text:t,precision:t,testCount:n}},
        threelevelai:{useCaseId:t,readiness:{dataMaturity:n,governanceMaturity:n,engineeringMaturity:n,cultureRisk:n},showPert:b,pertTransitions:fixed({O:n,M:n,P:n})},
        aikillswitch:{config:{modelName:t,decisionClass:t,criticality:t,driftMetric:t,driftThreshold:n,latencyThresholdMs:n,falsePositiveCeilingPct:n,fairnessDeltaCeiling:n,fallbackType:t,manualKillRoles:list(t),regulatorNotify:b,jurisdiction:t,modelCommittee:t,slaMinutes:n}},
        adaptflywheel:{gears:{sense:{dataMesh:n,telemetryRealtime:n,npsStreaming:n,marketSensors:n},decide:{poAuthority:n,cadence:n,boardPulse:n,killSwitchSpeed:n},execute:{deployFreq:n,rollbackTime:n,automatedTests:n,onCallReadiness:n}},showSysDyn:b,sysDyn:{initTrust:n,initCapability:n,initBacklog:n,cooperationRate:n,trainingRate:n,demandRate:n,blameRate:n,attritionRate:n,throughputCoefficient:n,trainingDelay:n,horizon:n},showKalman:b,kalmanSeries:list({day:n,observed:n}),kalman:{initialEstimate:n,initialVariance:n,processNoise:n,measurementNoise:n}},
        flywheel:{inputs:{nodeName:t},nodes:list({id:n,name:t},6),links:list({fromId:n,fromName:t,toId:n,toName:t,strength:n},6)},
        threephaseroadmap:{org:t,currency:t,phases:fixed({investmentPct:n,bets:fixed({theme:t,goal:t,confidence:n})})},
        "three-r":{roles:list({id:n,label:t,archetype:t,headcount:n,empathy:n,institutional:n,technical:n,automatability:n}),nextId:n,retrainCost:n,redeployCost:n,releaseCost:n},
        phygital:{current:{sqFt:n,tellers:n,atms:n,financialAdvisors:n,rentMonthly:n,footfallDaily:n,avgTxnVisits:n,advisoryVisits:n,otherVisits:n},selectedZones:list(t),showVoronoi:b,gridSize:n,branches:list({id:n,name:t,x:n,y:n,type:t}),populations:list({id:n,x:n,y:n,density:n})},
        onyx:{portfolio:{fxDailyVolume:n,fxCurrentSettlement:n,secDailyVolume:n,secCurrentSettlement:n,repoDailyVolume:n,repoCurrentSettlement:n,crossBorderDailyVolume:n,crossBorderCurrentSettlement:n,costOfFundsBp:n},showAb:b,ab:{ctlTrials:n,ctlSuccesses:n,varTrials:n,varSuccesses:n,priorAlpha:n,priorBeta:n,minLiftPct:n,mcSamples:n}},
        feed:{day:t,quizState:t,lastChoice:optional(n),scoreChange:optional(n),lesson:t},
        glossary:{glossarySearch:t},
        translator:{searchQuery:t,translatorView:t,boardSearch:t,boardFilter:t},
        board:{agenda:list(t,64)},
        library:{view:t,libraryQuery:t,showRemaining:b,themeFilter:t,stackFilter:t,readBooks:list(t,512),knownTools:list(t,512)}
    };
    const ids=Object.keys(specs);
    const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
    const object=v=>v && typeof v==='object' && !Array.isArray(v);
    const requireValue=(valid,key)=>{if(!valid)throw Error('Incompatible checkpoint field '+key);};
    const record=(v,keys)=>object(v)&&Object.keys(v).length===keys.length&&keys.every(k=>own(v,k));
    const isText=v=>typeof v==='string'&&v.length<=524288&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
    const numeric=v=>v===null||v===''||((typeof v==='number'||(typeof v==='string'&&v.length<=64&&/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)))&&Number.isFinite(Number(v)));
    const bounds={projectionYears:1000,years:1000,horizon:5000,horizonWeeks:5000,mcSamples:100000,trainingDelay:5000,gridSize:500};
    const nested={stats:['selectedDay','hour'],readiness:['activePart'],singleview:['eventKey']};
    function child(panel,key) {
        for(const el of panel?.querySelectorAll('[x-data]')||[]){
            const state=el._x_dataStack?.[0];
            if(state&&own(state,key))return state;
        }
    }
    // Inbound keys are exact. On capture, ignore everything outside the
    // contract, including derived HTML, computed answers and browser handles.
    function project(spec,v,read,key='',local,restore=false) {
        if(Array.isArray(spec)){
            const [item,max,template]=spec;
            if(!max)return v===null?null:project(item,v,read,key,local,restore);
            requireValue(Array.isArray(v)&&v.length<=max,key);
            if(restore&&template)requireValue(Array.isArray(local)&&local.length===v.length,key);
            return v.map((value,i)=>{
                const row=project(item,value,read,key,local?.[i],restore);
                return template&&restore?{...local[i],...row}:row;
            });
        }
        if(object(spec)){
            const keys=Object.keys(spec);
            requireValue(object(v)&&(!read||record(v,keys)),key);
            return Object.fromEntries(keys.map(k=>[k,project(spec[k],v[k],read,k,local?.[k],restore)]));
        }
        if(spec===numericKeys||spec===measurements){
            requireValue(object(v)&&Object.keys(v).length<=512,key);
            return Object.fromEntries(Object.entries(v).map(([id,value])=>{
                requireValue((spec===numericKeys?/^\d{1,18}$/.test(id):isText(id)&&id.length<=128&&!own(Object.prototype,id)&&id!=='prototype')&&numeric(value),key);
                return [id,value];
            }));
        }
        switch(spec){
            case n:requireValue(numeric(v)&&(!own(bounds,key)||Math.abs(v)<=bounds[key]),key);break;
            case b:requireValue(typeof v==='boolean',key);break;
            case t:requireValue(isText(v),key);break;
            case choice:requireValue(numeric(v)||(isText(v)&&v.length<=96),key);break;
            case q:requireValue(v===null||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v))||(isText(v)&&v.length<=128),key);break;
            default:throw Error('Unknown contract');
        }
        return v;
    }
    function read(tool,data,a) {
        requireValue(own(specs,tool)&&record(data,['v','inputs','open'])&&data.v===2,tool);
        requireValue(Array.isArray(data.open)&&data.open.length<=256&&data.open.every((i,j)=>Number.isInteger(i)&&i>=0&&i<1024&&(j===0||i>data.open[j-1])),'open');
        return project(specs[tool],data.inputs,true,tool,a,!!a);
    }
    function valid(tool,data){try{read(tool,data);return true;}catch{return false;}}
    const vendorMoves=['hardball','partnership','threaten'];
    // Replay choices against this device's model. Never accept a remote trust
    // score, savings amount, or bot message. A pending reply lands on resume.
    function vendorChoices(a){
        if(a.step!=='sim')return [];
        const options=vendorMoves.map(key=>{
            const sim={trust:50,savings:0,round:1,history:[]};
            a.makeMove.call({inputs:a.inputs,analysis:a.analysis,sim,addSimMessage:a.addSimMessage},key,true);
            return sim.history[0].text;
        });
        return a.sim.history.filter(m=>m.role==='user').map(m=>vendorMoves[options.indexOf(m.text)]);
    }
    function capture(tool,a,panel){
        const input=Object.fromEntries(Object.keys(specs[tool]).map(k=>[k,nested[tool]?.includes(k)?child(panel,k)?.[k]:a[k]]));
        if(tool==='datagov')input.selectedProduct=a.selectedProduct?.id??null;
        if(tool==='feed')input.lesson=a.currentLesson.term;
        if(tool==='vendor')input.moves=vendorChoices(a);
        if(tool==='ticker')input.paused=a.active||a.paused;
        const open=Array.from(panel?.querySelectorAll('details')||[]).flatMap((d,i)=>d.open?[i]:[]);
        return {v:2,inputs:project(specs[tool],input,false,tool),open};
    }
    function same(tool,left,right) {
        if(!left||!right)return left===right;
        const stable=d=>{
            if(tool==='ticker'&&d.inputs.paused)return {...d,inputs:{...d.inputs,currentCost:0,elapsedSeconds:0}};
            if(tool==='datagov')return {...d,inputs:{selectedProduct:d.inputs.selectedProduct,status:d.inputs.products.map(p=>p.status),
                incident:d.inputs.activeIncident&&{...d.inputs.activeIncident,totalCost:0}}};
            return d;
        };
        return JSON.stringify(stable(left))===JSON.stringify(stable(right));
    }
    const label=k=>k.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
    function describe(data,local){
        const details=[];
        function walk(value,name,source){
            if(value&&typeof value==='object'){
                if(!Object.keys(value).length)details.push(name+' · Empty');
                for(const [k,v] of Object.entries(value)){
                    if(['id','uid','nextId','nextMemberId','nextNodeId'].includes(k)&&typeof v==='number')continue;
                    let part=label(k);
                    if(Array.isArray(value)){
                        const row=source?.[k];
                        const fixedTitle=object(v)&&!own(v,'name')&&!own(v,'label')&&(row?.text||row?.title||row?.label);
                        part=typeof fixedTitle==='string'?fixedTitle:name+' '+(Number(k)+1);
                    }else if(name.endsWith(' / Scores')){
                        const criterion=data.inputs.criteria?.find(item=>String(item.id)===k);
                        if(criterion)part=criterion.label;
                    }
                    walk(v,Array.isArray(value)?part:(name&&k!=='questions'?name+' / ':'')+part,source?.[k]);
                }
            }else details.push(name+' · '+(value===null||value===''?'Blank':value===true?'Yes':value===false?'No':String(value)));
        }
        walk(data.inputs,'',local);
        return {details,summary:details.length===1?'1 item to review':details.length+' items to review'};
    }
    function shadowItem(row) {
        const base={public:1,internal:3,confidential:7,restricted:10}[row.dataLevel];
        requireValue(typeof base==='number','dataLevel');
        const silo=row.integration==='silo',hiddenTax=Number(row.licenseCost)*(silo?.5:.1);
        const risk=Math.min(10,base+(base>=7&&silo?2:0));
        const verdict=risk>=8?'SHUTDOWN':risk>=5?'REGULATE':row.licenseCost>50000?'CONSOLIDATE':'ALLOW';
        return {...row,hiddenTax,trueCost:Number(row.licenseCost)+hiddenTax,risk,verdict};
    }
    function restore(tool,a,data,panel) {
        const patch=read(tool,data,a);
        const todo=[],ensure=(v,k)=>requireValue(v,tool+'.'+k);
        if(tool==='singleview')ensure(a.lifeEvents.includes(patch.eventKey),'event');
        if(tool==='readiness')ensure([1,2,3].includes(patch.activePart),'part');
        for(const k of nested[tool]||[]){
            const state=child(panel,k),value=patch[k];
            ensure(state,k);
            todo.push(()=>{state[k]=value;});
            delete patch[k];
        }
        switch(tool){
            case 'assessment':
                patch.assessmentSubmitted=false;
                patch.percentileResult=null;
                break;
            case 'fintechimmune':patch.showingResults=false;break;
            case 'squad':
                patch.roster=patch.roster.map(member=>{
                    const role=a.catalog.find(item=>item.id===member.id);
                    ensure(role,'role');
                    return {...role,uid:member.uid};
                });
                break;
            case 'board':
                ensure(patch.agenda.every(q=>a.boardRisks.some(r=>r.question===q)),'question');
                break;
            case 'library':
                ensure(patch.readBooks.every(id=>a.books.some(item=>item.id===id))&&patch.knownTools.every(id=>a.techStack.some(item=>item.id===id)),'library');
                todo.push(()=>a.save());
                break;
            case 'ticker':
                todo.push(()=>{clearInterval(a.interval);a.interval=null;a.active=false;});
                break;
            case 'datagov': {
                const id=patch.selectedProduct,inc=patch.activeIncident;
                patch.selectedProduct=patch.products.find(p=>p.id===id)??null;
                ensure(id===null||patch.selectedProduct,'product');
                const detail=(p,i)=>({...i,product:p.name,owner:p.owner,
                    errorMsg:i.type==='schema'?"ERR_NULL_POINTER: 'Credit_Score' field missing in stream.":"ERR_TIMEOUT: Kafka Consumer Lag > 5000ms."});
                if(inc){
                    ensure(patch.selectedProduct&&['schema','latency'].includes(inc.type),'incident');
                    patch.activeIncident=detail(patch.selectedProduct,inc);
                }
                // Only the open product travels with its cost. Another failed one starts its count again.
                patch.products.forEach(p=>{p.incident=p.status==='critical'?detail(p,{type:p.slo.freshness<p.slo.accuracy?'latency':'schema',startTime:'',totalCost:0}):null;});
                todo.push(()=>{if(a.isLive)a.toggleSim();});
                break;
            }
            case 'vendor':
                ensure(['input','sim','analysis'].includes(patch.step)&&patch.moves.every(key=>vendorMoves.includes(key)),'negotiation');
                ensure(!patch.moves.length||patch.step==='sim','moves');
                patch.analysis={};
                patch.sim={active:false,round:0,trust:50,savings:0,history:[],vendorMood:'Neutral'};
                if(patch.step!=='input'){
                    ensure(patch.inputs.vendorName,'vendor');
                    const trial={inputs:patch.inputs,addSimMessage:a.addSimMessage};
                    a.analyze.call(trial);
                    patch.analysis=trial.analysis;
                    if(patch.step==='sim'){
                        a.startSim.call(trial);
                        for(const move of patch.moves)a.makeMove.call(trial,move,true);
                        patch.sim=trial.sim;
                    }
                }
                delete patch.moves;
                break;
            case 'adr':todo.push(()=>a.calculate());break;
            case 'claylayer':
                patch.layers=patch.layers.map(row=>{
                    const {label,strategy,icon}=a.classifyObjection(row.primaryObjection);
                    return {...row,classification:label,strategy,icon};
                });
                break;
            case 'feed':
                ensure(a.day===patch.day&&a.currentLesson.term===patch.lesson&&['pending','wrong','correct'].includes(patch.quizState),'lesson');
                ensure(patch.lastChoice===null||Number.isInteger(patch.lastChoice)&&patch.lastChoice>=0&&patch.lastChoice<a.currentLesson.quiz.options.length,'choice');
                ensure(patch.lastChoice===null?patch.quizState==='pending':(patch.quizState==='correct')===(patch.lastChoice===a.currentLesson.quiz.correct),'attempt');
                ensure(a.lastCompletedDate!==a.day||patch.quizState==='correct','completed');
                if(patch.lastChoice!==null){
                    const result=patch.lastChoice===a.currentLesson.quiz.correct?'win':'loss';
                    if(result==='win')patch.lastCompletedDate=a.day;
                    if(a.lastCompletedDate!==a.day){
                        patch.history=a.history.filter(row=>new Date(row.date).toDateString()!==a.day)
                            .concat({date:new Date().toISOString(),term:patch.lesson,result,choice:patch.lastChoice,delta:0});
                        todo.push(()=>a.saveState());
                    }
                }
                delete patch.lesson;
                break;
            case 'dumbpipe': {
                const {inputs}=patch.dumbPipeCalc;
                delete patch.dumbPipeCalc;
                todo.push(()=>{a.dumbPipeCalc.inputs=inputs;a.dumbPipeCalc.result=null;});
                break;
            }
            case 'shadow': {
                const {form,inventory}=patch.shadowAudit,items=inventory.map(shadowItem);
                delete patch.shadowAudit;
                todo.push(()=>{a.shadowAudit.form=form;a.shadowAudit.inventory=items;a.shadowAudit.save();});
                break;
            }
        }
        const local=panel?.hasAttribute('x-data')&&panel._x_dataStack?.[0];
        if(local) {
            ensure(!local.loading,'busy');
            const reset=['result','results','analysis','errorMessage','generatedPrompt','optionResult','minCutResult','queueResult',
                'diffResult','decayResult','pertResult','sysDynResult','kalmanResult','voronoiResult','abResult'];
            if(tool==='flow')reset.push('metrics');
            for(const k of reset){
                const prop=Object.getOwnPropertyDescriptor(local,k);
                if(prop?.writable&&!(k in patch))patch[k]=typeof prop.value==='string'?'':Array.isArray(prop.value)?[]:null;
            }
        }
        return {patch,...describe(data,a),afterApply(){
            todo.forEach(fn=>fn());
            const expand=()=>Array.from(panel?.querySelectorAll('details')||[]).forEach((el,i)=>{el.open=data.open.includes(i);});
            if(panel&&typeof Alpine!=='undefined')Alpine.nextTick(expand);
            else expand();
        }};
    }
    function preview(tool,a,data,panel){try{return restore(tool,a,data,panel);}catch{return;}}
    function snapshot(tool,a,panel){
        try{
            if(!own(specs,tool)||!a)return;
            const data=capture(tool,a,panel);
            if(valid(tool,data))return {data,...describe(data,a)};
        }catch{/* A partially mounted or incompatible version cannot send a checkpoint. */}
    }
    const api={ids,valid,snapshot,preview,same};
    if(typeof module!=='undefined'&&module.exports)module.exports=api;
    if(typeof window!=='undefined')window.AmrToolCheckpoints=api;
})();
