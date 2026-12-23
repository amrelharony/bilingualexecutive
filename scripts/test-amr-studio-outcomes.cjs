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
    const win={AmrStudio:studio,AmrCharacter:{moods:['relaxed','focused','impressed','proud','curious','confident','concerned']},
        addEventListener:(kind,fn)=>events[kind]=fn,AmrPose:{current:{pose:'tool-'+activity.tool},scenes:[{kind:'time',pose:'time-morning'}]},
        AmrLife:{mode,offer:id=>offers.push(id)},AmrStage:{eligible:()=>true},
        AmrResultMemory:{get:()=>({snapshot:{metric:{value:metric}},savedAt:3}),all:()=>history}};
    const actor={dataset:{}};
    vm.runInNewContext(read('amr-awareness'),{window:win,document:{querySelector:()=>actor,addEventListener(){}},
        matchMedia:()=>({matches:false}),setTimeout:(fn,t)=>{if(t===5060) timers.push(fn);},clearTimeout(){}});
    events['amr-pose-change']({detail:{pose:'tool-result',activity:receipt}});
    timers.forEach(fn=>fn());
    return {offers,awareness:win.AmrAwareness,win,events};
}
test('current warning or deterioration beats progress and playful callbacks even after the result settles',()=>{
    for (const tone of ['positive','neutral','caution']) for(const phase of ['first','improved','worse','same','changed']){
        if (tone!=='caution' && phase!=='worse') continue;
        const {offers,awareness}=scene({tool:'board',tone,phase},100,'playful');
        assert.equal(awareness.mood,'concerned',phase);
        assert.deepEqual(offers,[],phase);
        assert.ok(!scene({tool:'legacy',tone,phase},5,'playful').offers.includes('lighten-load'));
    }
});
test('Playful callbacks unlock in stages, alternate and stay out of serious modes',()=>{
    const {awareness:a,win}=scene({tool:'roi'},5,'playful');
    assert.equal(a.familiarity(),0);
    assert.equal(a.aside('coffee-break'),'');
    win.AmrOffice={collectionSize:6};
    assert.ok(a.aside('drop-pen'));
    assert.equal(a.aside('repair-chart'),'');
    win.AmrOffice.collectionSize=12;
    assert.ok(a.aside('repair-chart'));
    assert.equal(a.aside('chess-match'),'');
    win.AmrBank={state:()=>({level:6})};
    assert.equal(a.familiarity(),5);
    assert.ok(a.review('chess-match'));
    const lines=Array.from({length:5},()=>a.aside('coffee-break'));
    assert.equal(new Set(lines).size,5);
    assert.equal(a.aside('coffee-break'),lines[0]);
    assert.equal(a.aside('constructor'),'');
    assert.equal(a.aside('tool-result'),'');
    for(const mode of ['quiet','professional','balanced']){
        win.AmrLife.mode=mode;
        assert.equal(a.review('chess-match'),'');
        assert.equal(a.aside('trophy-selfie'),'');
    }
});
test('Distinct active days count once per Cairo day and reset on account changes',()=>{
    let saved={visits:4,lastVisit:'2020-02-12'};
    const events={};
    const win={AmrCharacter:{moods:['relaxed']},AmrLife:{mode:'playful'},
        addEventListener:(type,fn)=>events[type]=fn,
        safeStorage:{getJSON:()=>saved,setJSON:(_,value)=>{saved=value;},remove:()=>{saved=null;}}};
    const document={querySelector:()=>({dataset:{}}),addEventListener(){}};
    vm.runInNewContext(read('amr-awareness'),{window:win,document,
        matchMedia:()=>({matches:false}),setTimeout(){},clearTimeout(){}});
    const a=win.AmrAwareness;
    document.hidden=true;a.visit();
    assert.equal(saved.visits,4);
    document.hidden=false;a.visit();a.visit();
    assert.equal(saved.visits,5);
    assert.equal(a.familiarity(),2);
    events['amr-sync-scope-change']();
    assert.equal(a.familiarity(),0);
    assert.equal(saved,null);
});
test('Only the current committed result can trigger a special prop',()=>{
    for (const mode of ['balanced','professional','quiet']) {
        assert.deepEqual(scene({tool:'roi'},500,mode).offers,[]);
        assert.deepEqual(scene({tool:'legacy'},81,mode).offers,[]);
    }
    assert.equal(scene({tool:'roi'},500,'playful').offers[0],'inspect-roi');
    assert.notEqual(scene({tool:'roi'},499,'playful').offers[0],'inspect-roi');
    assert.notEqual(scene({tool:'roi',savedAt:1},910,'playful').offers[0],'inspect-roi');
    assert.equal(scene({tool:'legacy'},81,'playful').offers[0],'debt-pack');
    assert.equal(scene({tool:'legacy',phase:'improved'},33,'playful').offers[0],'lighten-load');
    assert.deepEqual(scene({tool:'roi',comparison:{tradeoff:true}},501,'playful').offers,[]);
    for(const flag of ['preview','repeated','historical'])
        assert.deepEqual(scene({tool:'roi',[flag]:true},810,'playful').offers,[]);
    assert.deepEqual(scene({tool:'roi'},810,'quiet').offers,[]);
});
test('Day, weather and holiday props respect context and ordering',()=>{
    const a=scene({tool:'roi'},5).awareness;
    assert.equal(a.next([],false,[]),'arrive-work');
    assert.equal(a.next(['make-umbrella','dry-umbrella'],false,[]),'make-umbrella');
    assert.equal(a.next(['iftar-clock','make-umbrella'],false,[]),'iftar-clock');
    assert.equal(a.next(['make-umbrella','dry-umbrella'],false,['make-umbrella']),'dry-umbrella');
});

test('Playful metaphors never combine unrelated saved tasks',()=>{
    const run={tool:'legacy',taskKey:'app'};
    const own={snapshot:{tool:'legacy',taskKey:'app',tone:'caution'}};
    const other={snapshot:{tool:'datagov',taskKey:'data',tone:'caution'}};
    const another={snapshot:{tool:'legacy',taskKey:'archive',metric:{value:80}}};
    assert.equal(scene(run,12,'playful',[own]).offers[0],'debt-light');
    assert.equal(scene(run,12,'playful',[own,other]).offers[0],'debt-light');
    assert.equal(scene(run,12,'playful',[own,other,another]).offers[0],'debt-light');
    assert.equal(scene(run,44,'playful').offers[0],'debt-medium');
    assert.equal(scene(run,73,'playful').offers[0],'debt-pack');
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

test('chart summaries compare each visible series and horizontal category values',()=>{
    const {chartReadings}=scene({tool:'roi'},100).awareness;
    const lines=chartReadings({config:{type:'bar'},options:{indexAxis:'y'},data:{datasets:[
        {label:'A',data:[{x:12,y:'East'},{x:4,y:'West'}]},
        {label:'B',data:[{x:3,y:'East'},{x:9,y:'West'}]},
        {label:'C',data:[null,{}]}
    ]}});
    assert.deepEqual([...lines],['A · Highest · East 12 · Lowest · West 4','B · Highest · West 9 · Lowest · East 3']);
});
test('journal rolls over at Cairo midnight and keeps decisions out of automatic captions',()=>{
    const {win,awareness}=scene({tool:'roi'},0,'balanced',[]);
    const now=Date.parse('2026-12-11T22:05:00Z');
    win.AmrGuide={exportMemory:()=>({decisions:[
        {created:now-600000,closed:now,text:'Private decision'},
        {created:now,closed:null,due:'2026-12-12',text:'Private work'}
    ]})};
    win.AmrOffice={awardsOn:()=>['Secret award']};
    const day=awareness.dailyBrief(false,now);
    assert.equal(day.date,'2026-12-12');
    assert.equal(day.reviews.length,1);
    assert.equal(day.decisions.length,1);
    assert.equal(day.due.length,1);
    assert.equal(awareness.dailyBrief(true,now).decisions[0].text,'Private decision');
    assert.doesNotMatch(awareness.review('review-day'),/Private|Secret/);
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
    const actor={dataset:{},classList:{contains:()=>true},appendChild(node){this.child=node;}};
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
    for(const file of ['amr-scenes','amr-actions','amr-character','amr-tool-choreography','amr-proportions'])
        vm.runInNewContext(read(file),context);
    vm.runInNewContext(read('amr-art').replace('window.AmrArt = {',
        'window.catalog=clips;window.propTrack=propTrack;window.AmrArt = {'),context);
    const catalog=win.catalog;
    const ids=[...catalog.keys()];
    const groups=win.AmrCharacter.groups;
    const office=read('amr-office');
    const secrets=vm.runInNewContext(office.slice(office.indexOf('const finds='),office.indexOf("const key='amr-office-discoveries"))+';Object.keys(finds)');
    // Exclude single-source holds even when the rig animates them. Compare
    // real cells after repairs, so aliases cannot inflate a category count.
    function signature(clip,includeTiming=false) {
        const cells=clip.cells.map(c=>[c.url,c.position,c.size].join('|'));
        if (new Set(cells).size<2) return null;
        const timing=includeTiming?[clip.timing,clip.loop??-1,clip.effect||'']:[];
        return JSON.stringify([cells,!!clip.mirror,...timing]);
    }
    const check=(label,keys,min)=>{
        for (const name of keys) assert.ok(catalog.get(name)?.cells.length,name);
        const count=new Set(keys.map(name=>signature(catalog.get(name))).filter(Boolean)).size;
        assert.ok(count>=min,label+' '+count+'/'+min);
        t.diagnostic(label+' '+count+' / '+min);
    };
    check('Expressions',groups.Expressions,40);
    check('Eye movements',groups.Attention,36);
    check('Gestures',groups['Hand gestures'],60);
    // Carrying, falling, landing and walking are single films. Force changes
    // their pace, not their drawings, so each one counts once.
    check('Physics',groups.Motion,24);
    check('Coaching and learning',groups.Coaching,55);
    check('Collectibles',secrets,50);
    check('Body movement',ids.filter(id=>groups['At the controls'].includes(id) ||
        studio.ids.includes(id) || /^(?:walk|lifted|drag|swing|fly|fall|land|balance|jacket|recover|brace|stretch|dizzy|lean-in)/.test(id)),75);
    for(const [name,n] of [['time',70],['weather',40],['holiday',60]])
        check(name,ids.filter(id=>id.includes(name+'-')),n);
    const tools=win.AmrToolChoreography;
    const plans=new Set();
    const performances=new Set(ids.map(name=>signature(catalog.get(name),true)).filter(Boolean));
    const base=performances.size;
    const inputs=['start','work','edit','invalid','calculating'];
    for(const tool of tools.tools) for(const phase of inputs.concat(['preview','first','improved','same','worse','changed'])){
        const kind=inputs.includes(phase)?'tool-input':'tool-result';
        const activity={tool,phase,tone:phase==='worse'?'caution':'neutral'};
        const track=win.propTrack(tool,kind,activity.tone,activity);
        const motion=signature(track);
        assert.ok(motion,tool+' '+phase);
        plans.add(motion);
        performances.add(signature(track,true));
    }
    // Categories overlap. Deduplicate complete timelines across the full library.
    assert.ok(plans.size>=489);
    assert.ok(performances.size>=1020);
    t.diagnostic(base+' distinct multi-cell clips + '+plans.size+' tool plans = '+performances.size+' performances');
});
