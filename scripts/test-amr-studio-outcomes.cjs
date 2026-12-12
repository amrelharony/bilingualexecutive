const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..','js','mascot',name+'.js'),'utf8');
const baseURI='https://example.com/';
const window={};
vm.runInNewContext(read('amr-studio'),{window,document:{baseURI},URL});
const studio=window.AmrStudio;

test('Studio scenes have complete timelines, an accessible still and installed images',()=>{
    const clips=new Map(),frames=new Map(),art=new Set();
    studio.install((atlas,names,cols,file)=>{
        assert.equal(cols,4);
        art.add('assets/companion/'+file+'.webp');
        names.forEach(frame=>frames.set(frame,{atlas,frame}));
    },frames,clips);
    for (const id of studio.ids) {
        const clip=clips.get(id);
        assert.ok(clip.cells.every(Boolean),id);
        assert.ok(clip.cells[clip.still],id);
        assert.equal(clip.cells.length,clip.timing.length);
        assert.ok(clip.timing.every(ms=>Number.isFinite(ms)&&ms>0));
        if (clip.cells[0].url) art.add(new URL(clip.cells[0].url).pathname.slice(1));
    }
    assert.equal(art.size,8);
    for(const name of art) assert.ok(fs.statSync(path.join(__dirname,'..',name)).size>1000,name);
    assert.equal(clips.get('walk-across').loop,0);
    assert.ok(clips.get('make-umbrella').cells.at(-1).position.endsWith('96.5%'));
    assert.ok(!clips.get('filing-day').cells.some(c=>c.frame==='burden10_6'));
});

test('Small and large multistroke drawings use the same shape rules',()=>{
    const shape=(strokes,k)=>studio.recognize(strokes.map(line=>line.map(([x,y])=>({x:8+x*k,y:5+y*k}))));
    for(const k of [.6,1,2]) {
        assert.equal(shape([[[15,0],[15,95]],[[15,51],[100,51],[100,95]]],k),'chair');
        assert.equal(shape([[[18,90],[18,46],[107,46],[107,6]],[[107,46],[107,90]]],k),'chair');
        assert.equal(shape([[[0,53],[12,19],[50,2],[90,20],[99,53]],[[50,2],[50,100],[63,94]]],k),'umbrella');
        assert.equal(shape([[[4,2],[15,10],[33,27],[56,47],[77,69]]],k),undefined);
    }
    assert.equal(studio.recognize([]),undefined);
    assert.equal(studio.recognize([[{x:1,y:3}]]),undefined);
});

function scene(activity,metric,mode='balanced',history=[]) {
    const timers=[],events={},offers=[];
    const receipt={savedAt:3,taskKey:'abc',...activity};
    const win={AmrStudio:studio,AmrCharacter:{moods:['relaxed','focused','impressed','proud','curious','confident']},
        addEventListener:(kind,fn)=>events[kind]=fn,AmrPose:{current:{pose:'tool-'+activity.tool},scenes:[{kind:'time',pose:'time-morning'}]},
        AmrLife:{mode,offer:id=>offers.push(id)},AmrStage:{eligible:()=>true},
        AmrResultMemory:{get:()=>({snapshot:{metric:{value:metric}},savedAt:3}),all:()=>history}};
    const actor={dataset:{}};
    vm.runInNewContext(read('amr-awareness'),{window:win,document:{querySelector:()=>actor,addEventListener(){}},
        matchMedia:()=>({matches:false}),setTimeout:(fn,t)=>{if(t===5060) timers.push(fn);},clearTimeout(){}});
    events['amr-pose-change']({detail:{pose:'tool-result',activity:receipt}});
    timers.forEach(fn=>fn());
    return {offers,awareness:win.AmrAwareness};
}
test('Only the current committed result can trigger a special prop',()=>{
    assert.equal(scene({tool:'roi'},500).offers[0],'inspect-roi');
    assert.notEqual(scene({tool:'roi'},499).offers[0],'inspect-roi');
    assert.notEqual(scene({tool:'roi',savedAt:1},910).offers[0],'inspect-roi');
    assert.equal(scene({tool:'legacy'},81).offers[0],'debt-pack');
    assert.equal(scene({tool:'legacy',phase:'improved'},33).offers[0],'lighten-load');
    for(const flag of ['preview','repeated','historical'])
        assert.deepEqual(scene({tool:'roi',[flag]:true},810).offers,[]);
    assert.deepEqual(scene({tool:'roi'},810,'quiet').offers,[]);
});
test('Day, weather and holiday props respect context and ordering',()=>{
    const a=scene({tool:'roi'},5).awareness;
    assert.equal(a.next([],false,[]),'arrive-work');
    assert.equal(a.next(['make-umbrella','dry-umbrella'],false,[]),'make-umbrella');
    assert.equal(a.next(['iftar-clock','make-umbrella'],false,[]),'iftar-clock');
    assert.equal(a.next(['make-umbrella','dry-umbrella'],false,['make-umbrella']),'dry-umbrella');
});

test('The backpack combines distinct warning tasks, without counting a rerun twice',()=>{
    const run={tool:'legacy',taskKey:'app'};
    const own={snapshot:{tool:'legacy',taskKey:'app',tone:'caution'}};
    const other={snapshot:{tool:'datagov',taskKey:'data',tone:'caution'}};
    const another={snapshot:{tool:'legacy',taskKey:'archive',metric:{value:80}}};
    assert.equal(scene(run,12,'balanced',[own]).offers[0],'debt-light');
    assert.equal(scene(run,12,'balanced',[own,other]).offers[0],'debt-medium');
    assert.equal(scene(run,12,'balanced',[own,other,another]).offers[0],'debt-pack');
    assert.equal(scene(run,44).offers[0],'debt-medium');
    assert.equal(scene(run,73).offers[0],'debt-pack');
});

test('Chart cues read visible values and skip hidden datasets and missing points',()=>{
    const {chartSummary,progressValue}=scene({tool:'roi'},100).awareness;
    const chart={config:{type:'line'},data:{labels:['Mon','Tue','Wed','Thu'],
        datasets:[{data:[9,5,8,2]},{label:'Wait',data:[4,null,7,{y:15}]}]},isDatasetVisible:i=>i>0};
    assert.equal(chartSummary(chart),'Wait rises · Mon 4 → Thu 15');
    chart.config.type='bar';chart.getDataVisibility=i=>i!==3;
    assert.equal(chartSummary(chart),'Highest · Wed 7 · Lowest · Mon 4');
    chart.isDatasetVisible=()=>false;
    assert.equal(chartSummary(chart),'');
    assert.equal(progressValue({matches:()=>true,position:-1}),null);
    assert.equal(progressValue({matches:()=>true,position:.72}),.72);
    const attrs={'aria-valuenow':'35','aria-valuemin':'10','aria-valuemax':'60'};
    assert.equal(progressValue({matches:()=>false,getAttribute:k=>attrs[k],hasAttribute:k=>k in attrs}),.5);
});

test('Morning and evening reports disclose counts only and use the appropriate Cairo day',()=>{
    const records=[{savedAt:Date.now(),snapshot:{tone:'caution',caption:'do not disclose this'}},
        {savedAt:Date.now()-86400000,snapshot:{tone:'positive'}}];
    const {review}=scene({tool:'roi'},0,'balanced',records).awareness;
    assert.equal(review('review-day'),'Today · 1 saved task · 1 to review');
    assert.match(review('review-yesterday'),/^Yesterday · 1 saved task\./);
    assert.equal(scene({tool:'roi'},0).awareness.review('review-day'),'');
});

test('Speech shapes respond to consonants, interior vowels and punctuation',()=>{
    const win={};vm.runInNewContext(read('amr-character'),{window:win});
    const shapes=win.AmrCharacter.visemes;
    const codes=t=>Array.from(shapes(t),b=>b[0]);
    assert.deepEqual(codes('boom'),[0,2,0,0]);
    assert.deepEqual(codes('meet'),[0,3,1,0]);
    assert.notDeepEqual(codes('باب'),codes('بوب'));
    assert.ok(shapes('Go!').some(([,ms])=>ms>=180));
    assert.equal(codes('Repeat').at(-1),0);
});

test('Only verified resting portraits blink, and the overlay leaves before tool use',()=>{
    const win={};
    const document={createElement:()=>({style:{},setAttribute(){},append(){},remove(){actor.child=null;}})};
    const actor={classList:{contains:()=>true},appendChild(node){this.child=node;}};
    const ctx={window:win,document,navigator:{}};
    vm.runInNewContext(read('amr-character'),ctx);
    const source=read('amr-art').replace('window.AmrArt = {','window.cells=frames;window.AmrArt = {');
    for(const name of ['amr-scenes','amr-actions','amr-tool-choreography']) vm.runInNewContext(read(name),ctx);
    vm.runInNewContext(source,{...ctx,document:{baseURI,addEventListener(){}},URL,IntersectionObserver:class{},
        matchMedia:()=>({matches:false,addEventListener(){}})});
    let available=0;
    for(const tool of win.AmrToolChoreography.tools){
        const pose='tool-'+tool,cell=win.cells.get(pose);
        win.AmrCharacter.draw(actor,cell,pose,null,0,false);
        if(actor.child) available++;
        if(['squad','repairkit','skillmatrix'].includes(tool)) assert.ok(!actor.child);
        win.AmrCharacter.draw(actor,cell,'tool-input',{},0,false);
        assert.ok(!actor.child);
        win.AmrCharacter.draw(actor,cell,pose,null,0,true);
        assert.ok(!actor.child);
    }
    assert.ok(available>=36);
});

test('V5 production targets count reusable performances separately from tool choreography',t=>{
    const win={AmrStudio:studio};
    const context={window:win,document:{baseURI,addEventListener(){}},navigator:{},URL,
        matchMedia:()=>({matches:false,addEventListener(){}}),IntersectionObserver:class{}};
    for(const file of ['amr-scenes','amr-actions','amr-character','amr-tool-choreography'])
        vm.runInNewContext(read(file),context);
    let catalog;
    win.AmrStudio={...studio,install(register,frames,clips){
        studio.install(register,frames,clips);
        catalog=clips;
    }};
    vm.runInNewContext(read('amr-art'),context);
    const ids=[...catalog.keys()];
    const groups=win.AmrCharacter.groups;
    const office=read('amr-office');
    const secrets=vm.runInNewContext(office.slice(office.indexOf('const finds='),office.indexOf("const key='amr-office-discoveries"))+';Object.keys(finds)');
    const check=(label,keys,min)=>{
        const count=new Set(keys).size;
        assert.ok(count>=min,label+' '+count+'/'+min);
        for (const name of keys) assert.ok(catalog.get(name)?.cells.length,name);
        t.diagnostic(label+' '+count+' / '+min);
    };
    check('Expressions',groups.Expressions,40);
    check('Eye movements',groups.Attention,36);
    check('Gestures',groups['Hand gestures'],60);
    check('Physics',groups.Motion,45);
    check('Coaching and learning',groups.Coaching,55);
    check('Collectibles',secrets,50);
    check('Body movement',ids.filter(id=>groups['At the controls'].includes(id) ||
        studio.ids.includes(id) || /^(?:walk|lifted|drag|swing|fly|fall|land|balance|jacket|recover|brace|stretch|dizzy|lean-in)/.test(id)),75);
    for(const [name,n] of [['time',70],['weather',40],['holiday',60]])
        check(name,ids.filter(id=>id.includes(name+'-')),n);
    const tools=win.AmrToolChoreography;
    const plans=new Set();
    const inputs=['start','work','edit','invalid','calculating'];
    for(const tool of tools.tools) for(const phase of inputs.concat(['preview','first','improved','same','worse','changed'])){
        const kind=inputs.includes(phase)?'tool-input':'tool-result';
        const plan=tools.plan({tool,phase,tone:phase==='worse'?'caution':'neutral'},kind);
        plans.add(JSON.stringify([tool,plan.order,plan.timing]));
    }
    // Category counts overlap. Count each clip ID and each unique
    // tool-specific frame order with its timing once for the grand total.
    assert.ok(plans.size>=489);
    assert.ok(catalog.size+plans.size>=1020);
    t.diagnostic(catalog.size+' named clips + '+plans.size+' tool plans = '+(catalog.size+plans.size)+' performances');
});
