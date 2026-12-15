const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const load = name => fs.readFileSync(name,'utf8');
const manifest = JSON.parse(load('scripts/js-bundle.manifest.json'));
const files = manifest.map(path=>({path,code:load(path)}));
const noop = () => {};
const read = (obj,path) => path.split('.').reduce((row,key)=>row?.[key],obj);
const dataOnly = model => JSON.stringify(Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(model))
    .filter(([,descriptor])=>'value' in descriptor)
    .map(([key,descriptor])=>[key,descriptor.value])));

// The original files run independently of the adapters, with browser services
// stubbed. The second context is hostile to any attempt to use real services.
async function harness() {
    const {instrument} = await import('./amr-scenario-bundle.mjs');
    const compiled=instrument(files,load('index.html'));
    const leaks=[];
    const blocked = (...args)=>{leaks.push(args[0] || 'service');throw Error('Unexpected external call');};
    const callbacks = [];
    const isolated={window:{fetch:blocked,StorageHelpers:{load:blocked,save:blocked}},
        document:{addEventListener:(name,cb)=>callbacks.push(cb)},
        fetch:blocked, setTimeout:blocked, setInterval:blocked, localStorage:{getItem:blocked,setItem:blocked},
        sessionStorage:{getItem:blocked,setItem:blocked}, navigator:{sendBeacon:blocked}};
    const original={};
    const environment={window:{StorageHelpers:{load:()=>[],save:noop}},document:{addEventListener:(_,cb)=>cb()},
        Alpine:{store:()=>new Proxy({},{get:()=>noop}),raw:x=>x},setTimeout:cb=>cb(),clearTimeout:noop,
        localStorage:{getItem:()=>null,setItem:noop},_toast:noop};
    for (const [index,file] of compiled.entries()) {
        if (file.path.endsWith('amr-scenario-models.js')) vm.runInNewContext(file.code,isolated);
        const id=file.code.match(/AmrScenarioModels\.register\("([^"]+)"/)?.[1];
        if (!id) continue;
        vm.runInNewContext(file.code,isolated);
        environment.Alpine.data=(_,fn)=>{original[id]=fn;};
        vm.runInNewContext(files[index].code,environment);
    }
    return {api:isolated.window.AmrScenarioModels,original,leaks,callbacks};
}
function fixture(id,factory) {
    const m=factory();
    m.$nextTick=noop;
    if (id==='mysteryshop') { m.own.clicks=6; m.rival.clicks=2; }
    if (id==='roi') m.inputs.name='Example';
    if (id==='vendor') m.inputs.vendorName='Vendor';
    if (id==='regsim') m.selectedReg=m.regulations[0];
    if (id==='storyboard') m.frames=m.starterFrames;
    if (id==='jargonbuilder') m.terms=m.presets;
    if (id==='three-r') m.roles=[{...m.roleArchetypes[0],headcount:10}];
    if (id==='flywheel') m.links=[2,3,4,3].map((strength,i)=>({strength,fromName:'ABCD'[i],toName:'BCDA'[i]}));
    if (id==='silodensity') { m.departments=['A','B','C'].map(name=>({name}));m.rebuildPairs(); }
    if (id==='shadowrisk') { m.newToolName='Example';m.addTool(); }
    if (id==='claylayer') {m.inputs.layerName='Management';m.inputs.primaryObjection='Costs';m.addLayer();}
    if (id==='blameidx') for (const row of m.incidents) for (const q of m.questionDefs) row.answers[q.key]='yes';
    if (['readiness','cultural-debt'].includes(id)) for (const q of m.questions) m.answers[q.id]=3;
    if (['zombiescrum','featurefactory','bubblekit'].includes(id)) {
        for (const row of (m.ceremonies || m.axes || m.protections)) for (const q of (row.questions || row.items)) q.value='yes';
    }
    return m;
}
function originalReport(id,m) {
    if (id==='squad') return m.stats;
    if (id==='ticker') return m;
    if (id==='fintechimmune') m.runAnalysis();
    else if (id==='bionicbank') m.calculateMetrics();
    else if (id==='regsim') m.runImpactMath();
    else if (id==='factspentest') m.runPenTest();
    else if (id==='dt_tracker') m.runFinancialModel();
    else (m.runAnalysis || m.runMath || m.calculate || m.analyze).call(m);
    return ({flow:m.metrics,adr:m.winner,roi:m.results,dt_tracker:m.results,capex:m.stats,
        sprintcheck:m.analysis,vendor:m.analysis,regsim:m.analysis,bionicbank:m.metrics})[id] || m.result;
}
function verify(result,report) {
    for (const metric of result.metrics) {
        const expected=read(report,metric.path);
        assert.equal(metric.value,expected==null ? null : Number(expected),metric.path);
    }
}
function change(m,field,value,id) {
    const keys=field.path.split('.');
    const key=keys.pop();
    if (id==='squad') {
        m.roster=Array(value).fill(m.catalog[key]);
        return;
    }
    const object=keys.reduce((obj,k)=>obj[k],m);
    if (id==='stratcompass' || id==='bilingual-compass') {
        const from=Object.keys(object).filter(k=>k!==key).sort((a,b)=>object[b]-object[a])[0];
        object[from]+=field.start-value;
    }
    object[key]=value;
}
test('every component can change a published metric without touching the live model or services',async t=>{
    const {api,original,leaks,callbacks}=await harness();
    assert.equal(callbacks.length,api.tools.length-api.shellTools.length);
    const misses=[];
    for (const [id,factory] of Object.entries(original)) {
        try {
            const live=fixture(id,factory);
            const before=dataOnly(live);
            const s=api.create(id,live);
            assert.ok(s,'no scenario');
            verify(s.before,originalReport(id,fixture(id,factory)));
            let changed=false;
            for (const [i,field] of s.fields.entries()) {
                for (const v of field.values || [field.min,field.max ?? 2*field.start+1]) {
                    if (v===field.start) continue;
                    const after=s.trial(i,v);
                    if (!after || !after.metrics.some((m,i)=>m.value!==s.before.metrics[i].value)) continue;
                    const alternate=fixture(id,factory);
                    change(alternate,field,v,id);
                    const actual=originalReport(id,alternate);
                    verify(after,actual);
                    const trace=s.walkthrough(i,v);
                    verify(trace,actual);
                    assert.ok(trace.steps.length,'no calculation walkthrough');
                    changed=true;
                    break;
                }
                if (changed) break;
            }
            assert.ok(changed,'no changed output');
            assert.equal(dataOnly(live),before,'live model mutated');
            assert.equal(s.trial(0,NaN),null,'NaN accepted');
            assert.equal(s.trial(0,Infinity),null,'infinite value accepted');
        } catch(error) {misses.push(id+' '+error.message);}
    }
    assert.deepEqual(misses,[]);
    assert.deepEqual(leaks,[]);
    t.diagnostic(Object.keys(original).length+' isolated Alpine calculators compared with their component reports');
});

test('weighted friction, 6 vs 2 clicks, invalid zero, mixed FinOps tickets and zero investment',async ()=>{
    const {api,original}=await harness();
    const example=api.create('mysteryshop');
    assert.equal(example.before.metrics[0].value,3);
    assert.equal(example.trial(0,4).metrics[0].value,2);
    assert.equal(example.trial(0,0),null);
    const shop=fixture('mysteryshop',original.mysteryshop);
    shop.own.fields=2;
    shop.own.friction=['Paper signature'];
    shop.rival.screens=1;
    const mixed=api.create('mysteryshop',shop);
    assert.equal(mixed.before.metrics[0].value,14/4);
    assert.equal(mixed.trial(0,4).metrics[0].value,12/4);
    const tickets=original.capex();
    tickets.input='build fix\nsupport\nnew';
    const audit=api.create('capex',tickets);
    assert.equal(audit.before.extra.ratio,33);
    assert.equal(audit.trial(1,100).extra.ratio,67);
    assert.equal(audit.trial(0,2500).metrics[0].value,7500);
    assert.ok(!JSON.stringify(audit.before).includes('build fix'));
    assert.ok(!JSON.stringify(audit.walkthrough().steps).includes('build fix'));
    const project=fixture('roi',original.roi);
    project.inputs.squad_cost_per_week=0;
    project.inputs.software_cost=0;
    const roi=api.create('roi',project);
    assert.equal(roi.before.metrics[0].value,null);
    assert.equal(roi.trial(2,100000).metrics[0].value,50);
    assert.equal(api.create('expgap').trial(0,5).metrics[0].value,3.5);
});

test('shell tools agree with the app across caps, cutoffs and category boundaries',async ()=>{
    const {api}=await harness();
    const app=load('js/app.js');
    const method=(start,prefix='')=>{
        const i=app.indexOf(start,app.indexOf(prefix));
        const indent=app.slice(app.lastIndexOf('\n',i)+1,i);
        const end=app.indexOf('\n'+indent+'},',i);
        return vm.runInNewContext('({'+app.slice(i,end)+'\n}})');
    };
    const audit=method('get calculateScore()');
    audit.assessmentData=Array.from({length:3},()=>({questions:Array.from({length:5},()=>({score:5}))}));
    for (const safe of [1,2,3,5]) for (const compliance of [1,2,3,5]) {
        audit.assessmentData[2].questions[1].score=safe;
        audit.assessmentData[1].questions[3].score=compliance;
        assert.equal(api.create('assessment',audit).before.metrics[0].value,audit.calculateScore.total);
    }
    const dumbPipeCalc=method('analyze() {','dumbPipeCalc: {');
    for (const nps of [-100,-1,0,50,51,100]) {
        dumbPipeCalc.inputs={commodity_share:80,aggregator_share:70,daily_logins:52,nps};
        dumbPipeCalc.analyze();
        assert.equal(api.create('dumbpipe',{dumbPipeCalc}).before.metrics[0].value,dumbPipeCalc.result.score);
    }
    const talent=method('getArchetype(skills) {','talentManager: {');
    for (const list of [[3,3,3,3],[5,4,1,2],[2,4,5,2],[3,4,4,4],[4,2,3,2],[1,1,1,1]]) {
        const talentSkills=list.map(val=>({val}));
        assert.equal(api.create('talent',{talentSkills}).before.metrics[0].category,talent.getArchetype(talentSkills).label);
    }
    const shadowAudit=method('addTool() {','shadowAudit: {');
    shadowAudit.save=noop;
    shadowAudit.inventory=[];
    shadowAudit.form={name:'Example',users:5,costPerUser:20,integration:'silo'};
    shadowAudit.addTool();
    const shadow=api.create('shadow',{shadowAudit});
    assert.equal(shadow.before.metrics[0].value,shadowAudit.inventory[0].trueCost);
    assert.equal(shadow.trial(0,'api').metrics[0].value,1320);
    assert.deepEqual([...api.shellTools].sort(),['assessment','dumbpipe','shadow','talent']);
});
