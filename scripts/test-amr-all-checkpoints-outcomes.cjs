const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readdirSync,readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const exercise=require('../js/mascot/amr-exercise.js');
const forms=require('../js/mascot/amr-tool-checkpoints.js');
const handoff=require('../js/mascot/amr-handoff.js');
const {validDraft}=require('../js/mascot/amr-bridge.js');
const source=file=>readFileSync(join(__dirname,'..',file),'utf8');

test('every catalog tool has one exercise contract and both adapters load before pairing',()=>{
    const html=source('index.html');
    const expected=readdirSync(join(__dirname,'../assets/companion/tool-actions'))
        .filter(f=>f.endsWith('.webp')).map(f=>f.slice(0,-5)).sort();
    assert.equal(expected.length,163);
    assert.deepEqual([...exercise.ids].sort(),expected);
    const dependencies=['amr-tool-checkpoints','amr-sim-checkpoints','amr-exercise','amr-bridge']
        .map(name=>html.indexOf('src="js/mascot/'+name+'.js'));
    assert.ok(dependencies.every((i,j)=>i>0&&(!j||i>dependencies[j-1])));
    for(const id of exercise.ids)assert.equal(exercise.valid(id,null),false,id);
    assert.equal(exercise.valid('__proto__',{}),false);
});

// Exercise the actual factories, including default advanced settings. Shell
// components and those with async init are covered by the UI integration run.
test('calculator and questionnaire defaults round trip with local template metadata',()=>{
    const catalog=new Map(),html=source('index.html');
    const skip=new Set(['shadow','feed','stats','dumbpipe','assessment','lighthouse','repair','talent','canvas','translator','glossary','board']);
    for(const file of JSON.parse(source('scripts/js-bundle.manifest.json')).filter(f=>f.startsWith('js/components/'))){
        const code=source(file);
        if(!code.includes('Alpine.data('))continue;
        const Alpine={data:(name,f)=>catalog.set(name,f),store:()=>({})};
        const document={addEventListener:(key,fn)=>{if(key==='alpine:init')fn();}};
        const window={StorageHelpers:{load:()=>[]}};
        runInNewContext(code,{Alpine,document,localStorage:{getItem(){return null;},setItem(){}},navigator:{},window},{filename:file});
    }
    const panels=new Map([...html.matchAll(/<\w+[^<>]*?x-show="currentTab === '([^']+)'"[^>]*?>/g)]
        .map(m=>[m[1],m[0].match(/x-data="(\w+)"/)?.[1]]));
    const checked=[];
    for(const id of forms.ids){
        if(skip.has(id))continue;
        const make=catalog.get(panels.get(id));
        assert.equal(typeof make,'function',id);
        const a=make(),other=make();
        if(['fintechimmune','blameidx','reskill','nbc','eagles'].includes(id)){a.init();other.init();}
        const state={activePart:2,eventKey:a.lifeEvents?.[1]};
        const panel={hasAttribute:()=>true,_x_dataStack:[other],querySelectorAll:s=>s==='[x-data]'?[{_x_dataStack:[state]}]:[]};
        const data=exercise.snapshot(id,a,panel)?.data;
        assert.ok(data,'capture '+id);
        const incoming=JSON.parse(JSON.stringify(data));
        assert.ok(exercise.valid(id,incoming),id);
        const copy=exercise.preview(id,other,incoming,panel);
        assert.ok(copy,'preview '+id);
        exercise.apply(other,copy,panel);
        assert.ok(exercise.same(id,data,exercise.snapshot(id,other,panel)?.data),'apply '+id);
        checked.push(id);
    }
    assert.ok(checked.length>=110);
});

test('long Arabic draft survives fragmentation and never transfers extra app state',()=>{
    const state={language:'ar',targetAudience:'Board',input:'خطة التنفيذ 📒\n'.repeat(6000),result:'old answer',session:'private'};
    const data=exercise.snapshot('legacy',state).data;
    assert.deepEqual(Object.keys(data.inputs).sort(),['input','language','targetAudience']);
    const draft={id:'1234567890abcDEF',tool:'legacy',checkpoint:data};
    const pieces=handoff.chunks('exercise',draft,draft.id),receive=handoff.collector();
    assert.ok(pieces.length>5);
    for(const part of pieces.slice(0,-1)) assert.equal(receive(part),undefined);
    const restored=receive(pieces.at(-1));
    assert.equal(restored.key,'exercise');
    assert.equal(validDraft(restored.value),true);
    assert.equal(restored.value.checkpoint.inputs.input,state.input);
    const changed=structuredClone(data);
    changed.inputs.input+='!';
    assert.equal(exercise.same('legacy',data,changed),false);
    data.inputs.admin=true;
    assert.equal(validDraft(draft),false);
    assert.equal(exercise.preview('legacy',state,data),undefined);
});

test('fixed questions keep receiving labels, nested fields and partial inputs are checked',()=>{
    const a={selectedIndustry:'Banking',selectedTitle:'Lead',assessmentData:[{questions:[{score:3}]}]};
    const b={assessmentData:[{title:'Local',questions:[{text:'Question',score:1}]}]};
    const {data}=exercise.snapshot('assessment',a);
    const restore=exercise.preview('assessment',b,data);
    assert.equal(b.assessmentData[0].questions[0].score,1);
    exercise.apply(b,restore);
    assert.deepEqual(b.assessmentData[0],{title:'Local',questions:[{text:'Question',score:3}]});
    const question=data.inputs.assessmentData[0].questions[0];
    question.score=null;
    assert.ok(exercise.preview('assessment',b,data));
    question.score='3oops';
    assert.equal(exercise.valid('assessment',data),false);
    question.score=1;
    question.label='wrong';
    assert.equal(exercise.valid('assessment',data),false);
    delete question.label;
    data.inputs.assessmentData.push({questions:[]});
    assert.equal(exercise.preview('assessment',b,data),undefined);
});

test('dynamic rows retain order and extension data never overwrites a method',()=>{
    const a={roster:[{id:'po',uid:5},{id:'po',uid:3}],nextMemberId:6};
    const other={catalog:[{id:'po',title:'Product Owner'}]};
    const {data}=exercise.snapshot('squad',a);
    exercise.apply(other,exercise.preview('squad',other,data));
    assert.deepEqual(other.roster.map(r=>[r.title,r.uid]),[['Product Owner',5],['Product Owner',3]]);
    data.inputs.roster[0].id='absent';
    assert.equal(exercise.preview('squad',other,data),undefined);
    data.inputs.roster[0].constructor={};
    assert.equal(exercise.valid('squad',data),false);
});

test('time ticks do not void review but an input change does',()=>{
    const a={active:true,attendees:3,avgRate:175,includeContextTax:true,currentCost:10,elapsedSeconds:22};
    const read=()=>exercise.snapshot('ticker',a).data;
    const first=read();
    a.elapsedSeconds++;
    a.currentCost++;
    assert.ok(exercise.same('ticker',first,read()));
    a.attendees++;
    assert.equal(exercise.same('ticker',first,read()),false);
    const b={active:true};
    exercise.apply(b,exercise.preview('ticker',b,first));
    assert.equal(b.active,false);
    assert.equal(b.paused,true);
    assert.equal(b.elapsedSeconds,22);
});
