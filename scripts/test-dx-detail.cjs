const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function radar(name) {
    const filename=require.resolve('../js/components/radar/'+name+'.js');
    let create;
    const Alpine={
        data:(_,factory)=>{create=factory;},
        store:()=>({trackToolUse(){},trackCalculation(){}})
    };
    const window={StorageHelpers:{save(){},load(){return [];},getTrend(){return null;},trendArrow(){return '';},trendColor(){return '';},historyForPrompt(){return '';}}};
    const document={addEventListener:(_,fn)=>fn()};
    vm.runInNewContext(fs.readFileSync(filename,'utf8'),{Alpine,window,document},{filename});
    return Object.assign(create(),{$nextTick(){}});
}

test('Talent Radar explains role-specific shortfalls even above its low-rating cutoff',()=>{
    const tool=radar('agile-talent-radar');
    tool.candidate.role='Product Owner';
    for(const key of Object.keys(tool.scores))tool.scores[key]=5;
    for(const n of [5,4,3]){
        tool.scores.data=n;
        tool.calculate();
        const r=tool.result,prompt=tool.generatePrompt();
        assert.equal(r.roleFit,n===3?88:100);
        assert.match(r.verdict,/STRONG/);
        assert.doesNotMatch(r.verdictDesc,/Gaps on \(none\)|backfilled|flat 3\/5|5 to 5/i);
        assert.ok(prompt.includes(r.targetNote));
        if(n===3){
            assert.match(r.verdictDesc,/Data Literacy is 3\/5 against a target of 4\/5/);
            assert.match(r.action,/Data Literacy/);
        }else{
            assert.match(r.verdictDesc,/All five role targets are met/);
            assert.doesNotMatch(prompt,/largest gap|must be 5\/5|largest shortfall/i);
        }
    }
    const scored=tool.generatePrompt();
    tool.scores.data=5;
    tool.candidate.role='Scrum Master';
    assert.equal(tool.generatePrompt(),scored);
    tool.calculate();
    assert.equal(tool.result.roleFit,100);
    assert.match(tool.generatePrompt(),/Scrum Master/);
});

test('Role-fit guidance consistently names all shortfalls across the seven role targets',()=>{
    const tool=radar('agile-talent-radar');
    for(const role of tool.roles){
        tool.candidate.role=role;
        for(const n of [1,2,3,4,5]){
            for(const key of Object.keys(tool.scores))tool.scores[key]=n;
            tool.scores.eq=5;
            tool.runMath();
            const r=tool.result;
            for(const axis of r.deficits){
                const key=axis.axis+' is '+axis.actual+'/5 against a target of '+axis.target+'/5.';
                assert.equal(r.verdictDesc.includes(key),axis.gap>0,role+' '+axis.axis);
            }
            assert.equal(r.verdictDesc.includes('All five role targets are met.'),r.roleFit===100);
            assert.doesNotMatch(r.verdictDesc,/Gaps on \(none\)|undefined|NaN|include \./);
        }
    }
});

test('No approvals waiting means no invented bottleneck or invalid percentage',()=>{
    const tool=radar('gov-velocity-gap');
    tool.inputs.approvalSteps.forEach(step=>step.waitDays=0);
    tool.calculate();
    assert.equal(tool.result.annualWasteCost,0);
    assert.equal(tool.result.bottleneckRanking.length,0);
    assert.match(tool.generatePrompt(),/no reported approval waits/i);
    assert.doesNotMatch(tool.generatePrompt(),/\bNaN\b|Infinity|undefined|primary bottleneck/i);
    tool.inputs.approvalSteps[0].waitDays=2;
    tool.calculate();
    assert.equal(tool.result.bottleneckRanking.length,1);
    assert.match(tool.generatePrompt(),/100% of total wait/);
});

test('Batch Gauge warns about critical batch workloads only when they exist',()=>{
    const tool=radar('batch-gauge');
    tool.dataFlows.splice(1);
    for(const [mode,hours,count] of [['Near-Real-Time',.25,0],['Batch',24,1]]){
        Object.assign(tool.dataFlows[0],{currentMode:mode,batchIntervalHours:hours,criticality:4,slaTargetHours:12});
        tool.calculate();
        const r=tool.result;
        assert.equal(r.batchCount,count);
        assert.equal(r.criticalBatchCount,count);
        assert.equal(/critical flows (?:still )?run in batch/i.test(r.verdictDescription),!!count);
        assert.ok(tool.generatePrompt().includes(r.verdictDescription));
    }
});

test('FACTS critical findings supersede reassuring copy on both A and B reports',()=>{
    const tool=radar('facts-audit');
    tool.useCases.push({...structuredClone(tool.useCases[0]),name:'Comparison'});
    for(const [size,grade,count] of [[3,'B',5],[2,'A',1]]){
        tool.useCases.splice(size);
        tool.useCases.forEach((item,index)=>{
            for(const key of Object.keys(item.scores)){
                item.scores[key]=index===0&&(size===3||key==='fairness')?1:5;
            }
        });
        tool.calculate();
        const r=tool.result,draft=tool.generatePrompt();
        assert.equal(r.grade,grade);
        assert.equal(r.criticalFindings.length,count);
        assert.equal(r.reviewStatus,'Review required');
        assert.ok(draft.includes(r.gradeDesc));
        assert.doesNotMatch(draft,/audit.ready|mostly compliant|minor gaps|strong governance across all/i);
    }
});

test('Single-View counts the 24th hour and excludes the 25th',()=>{
    const tool=radar('single-view-audit');
    tool.applyPreset('realtime');
    tool.silos.forEach(s=>tool.setHours('death',s,24));
    for(const [hour,percent] of [[24,100],[25,86]]){
        tool.setHours('death',tool.silos[0],hour);
        tool.calculate();
        assert.equal(tool.result.eventScores[0].pct24h,percent);
        assert.match(tool.generatePrompt(),/within 24h/i);
    }
});

test('Cloud shutdown savings are limited to non-production spend',()=>{
    const tool=radar('cloud-bill-shock');
    for(const [share,amount] of [[100,0],[98,180],[5,8550]]){
        Object.assign(tool.spend,{currentMonthly:100000,threeMoAgo:100000,prodPct:share});
        tool.calculate();
        const actual=tool.result.leakTable.find(item=>/shutdown/i.test(item.lever))?.savings??0;
        assert.equal(actual,amount);
        assert.ok(actual<=(100-share)*1000);
    }
});
