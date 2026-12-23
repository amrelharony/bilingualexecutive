'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const base = join(__dirname,'..');
const source = name => readFileSync(join(base,'js/mascot',name+'.js'),'utf8');
test('ten uses describe practice by name for attempts, outcomes and unsuccessful runs alike',()=>{
    for(const [type,won] of [['tool-open',false],['game-complete',false],['game-complete',true],['calculation',false]]){
        let model;
        const notes=[];
        const Alpine={store(name,value){if(name==='gamification') model=value;},data(){}};
        const document={addEventListener(type,cb){if(type==='alpine:init') cb();}};
        runInNewContext(readFileSync(join(base,'js/components/shared/gamification.js'),'utf8'),
            {document,Alpine,window:{TAB_LABELS:{mysteryshop:'Mystery-Shop Test'}}});
        Object.assign(model,{_initialized:true,_save(){},_notify:note=>notes.push(note)});
        for(let i=0;i<11;i++){
            model._lastFpAt=0;
            model.trackAction(type,{toolId:'mysteryshop',won});
        }
        const practice=notes.filter(n=>/practice/i.test(n.title));
        assert.equal(practice.length,1);
        assert.match(practice[0].message,/10 uses of Mystery-Shop Test/);
        assert.doesNotMatch(JSON.stringify(notes),/master|mysteryshop/i);
        assert.equal(model.tools.mysteryshop.practiceMilestone,true);
        assert.equal(model.tools.mysteryshop.mastered,undefined);
    }
});
function fixture(saved,type) {
    const store = new Map([['amr-style',saved]]);
    const window = new EventTarget();
    const select = Object.assign(new EventTarget(),{type});
    const document = Object.assign(new EventTarget(),{
        hidden:false, documentElement:{dataset:{}}, querySelector:()=>null, activeElement:null,
        getElementById:id=>id==='amr-style' ? select : null, baseURI:'https://example.org/'
    });
    const media = Object.assign(new EventTarget(),{matches:false});
    let handles=0, busy=false, now=1700000000000;
    const drawn = [];
    const timers=new Map();
    const env = {
        window, document, Event, URL, matchMedia:()=>media, Date:class extends Date {static now(){return now;}},
        CustomEvent: class extends Event { constructor(name,{detail}){ super(name); this.detail=detail; } },
        setTimeout(fn,ms){timers.set(++handles,{fn,ms});return handles;},
        clearTimeout(id){timers.delete(id);},
        IntersectionObserver:class {observe(){} unobserve(){}},
        navigator:{}
    };
    window.safeStorage = {get:key=>store.get(key),set:(key,value)=>store.set(key,value)};
    window.AmrStage = {busy:()=>busy,eligible:()=>true};
    window.addEventListener('amr-life-play',event=>{drawn.push(event.detail.pose);event.detail.played=true;});
    for(const id of ['amr-scenes','amr-actions','amr-tool-choreography','amr-art','amr-life']) {
        runInNewContext(source(id),env,{filename:id+'.js'});
    }
    return {window,media,document,select,store,drawn,timers,advance:ms=>{now+=ms;},setBusy:value=>{busy=value;}};
}
test('the settings switch turns every reaction on or off, and older choices are kept',()=>{
    for (const [saved,mode] of [[null,'playful'],['balanced','playful'],['quiet','quiet'],['professional','professional']])
        assert.equal(fixture(saved,'checkbox').window.AmrLife.mode,mode,String(saved));
    const {window,select,store}=fixture('quiet','checkbox');
    assert.equal(select.checked,true);
    select.checked=false;select.dispatchEvent(new Event('change'));
    assert.equal(window.AmrLife.mode,'playful');
    assert.equal(store.get('amr-style'),'playful');
});
test('mode is local, playful by default, and quiet and reduced motion stop spontaneous reactions',()=>{
    const {window,media,select,store,drawn,timers}=fixture('not-a-style');
    const api=window.AmrLife;
    assert.equal(api.mode,'playful');
    assert.ok(api.offer('selfie',{priority:5}));
    function choose(value){select.value=value;select.dispatchEvent(new Event('change'));}
    choose('quiet');
    assert.equal(store.get('amr-style'),'quiet');
    assert.equal(timers.size,0);
    assert.equal(api.offer('selfie',{priority:5}),false);
    choose('professional');
    assert.equal(api.offer('drop-pen'),false);
    assert.ok(api.offer('graduate',{priority:4}));
    choose('playful');
    media.matches=true;media.dispatchEvent(new Event('change'));
    assert.equal(api.offer('selfie'),false);
    assert.equal(timers.size,0);
    assert.deepEqual(drawn,['selfie','graduate']);
    assert.equal(fixture('playful').window.AmrLife.mode,'playful');
});
test('a result beats a joke, focus and background activity suppress idle events, and ignored scenes do not queue',()=>{
    const {window,document,drawn,setBusy}=fixture();
    const api=window.AmrLife;
    assert.ok(api.offer('first-chapter',{priority:4}));
    assert.equal(api.offer('selfie'),false);
    setBusy(true);
    assert.equal(api.offer('polish',{priority:5}),false);
    setBusy(false);
    document.activeElement={matches:()=>true};
    assert.equal(api.offer('where-were-you',{priority:4}),false);
    document.activeElement=null;
    document.hidden=true;
    assert.equal(api.offer('selfie',{priority:5}),false);
    assert.deepEqual(drawn,['first-chapter']);
});
test('a delayed Playful hint belongs only to the same unanswered validation attempt',()=>{
    for(const boundary of ['unchanged','professional','balanced','reduced','task','scope','scroll','hidden','route']) {
        const {window:w,document,media,select,timers,drawn,advance}=fixture('playful');
        w.AmrPose={current:{pose:'tool-roi'}};
        function pose(pose,activity) {
            w.AmrPose.current={pose,activity};
            w.dispatchEvent(Object.assign(new Event('amr-pose-change'),{detail:w.AmrPose.current}));
        }
        pose('tool-input',{tool:'roi',phase:'invalid'});
        advance(950);
        pose('tool-input',{tool:'roi',phase:'invalid'});
        assert.ok([...timers.values()].some(t=>t.ms===2550));
        if (['balanced','professional'].includes(boundary)) {
            select.value=boundary;select.dispatchEvent(new Event('change'));
        }
        if (boundary==='reduced') {media.matches=true;media.dispatchEvent(new Event('change'));}
        if (boundary==='task') w.dispatchEvent(new Event('amr-task-changing'));
        if (boundary==='scope') w.dispatchEvent(new Event('amr-sync-scope-change'));
        if (boundary==='hidden') {document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));}
        if (boundary==='route') pose('academy');
        if (boundary==='scroll') document.dispatchEvent(new Event('scroll'));
        advance(2200);
        pose('tool-roi');
        advance(350);
        const pending=[...timers.values()].filter(t=>t.ms===2550);
        assert.equal(pending.length,boundary==='unchanged'?1:0,boundary);
        pending.forEach(t=>t.fn());
        assert.deepEqual(drawn,boundary==='unchanged'?['hint']:[],boundary);
    }
});
test('calendar, weather and clock produce ready illustrations including combined conditions',()=>{
    const {window:w}=fixture();
    const list=(...ids)=>w.AmrLife.surroundings(ids.map(pose=>({kind:pose.startsWith('holiday')?'occasion':pose.split('-')[0],pose})));
    assert.equal(list('weather-wind','time-morning')[0],'catch-coffee');
    assert.equal(list('weather-wind','time-sunset')[0],'catch-papers');
    assert.equal(list('weather-hot')[0],'hydrate');
    assert.equal(list('weather-cold')[0],'warm-hands');
    assert.equal(list('weather-rain')[0],'dry-umbrella');
    assert.equal(list('holiday-ramadan','weather-wind','time-morning').some(p=>p.includes('coffee')),false);
    for (const id of w.AmrScenes.ids) {
        assert.ok(w.AmrArt.has('encore-'+id));
        for (const pose of list(id)) assert.ok(w.AmrArt.has(pose),pose);
    }
});
test('every new sheet is a transparent 4 × 2 WebP with eight reachable cells and finite scene timings',()=>{
    const {window:w}=fixture();
    const root=join(base,'assets/companion/life');
    const names=readdirSync(root);
    const frames=new Map(), clips=new Map();
    // Production registers the movement sheets before installing life actions.
    const motion = ['wave','pat','high-five','delight','land','curious'];
    for (const sheet of motion) for(let i=1;i<=8;i++) {
        const key='motion-'+sheet+'-'+i;
        frames.set(key,{key});
    }
    const inputs=['curious','greet','bookmark','doze','lunch',...w.AmrScenes.ids];
    for(const pose of inputs)clips.set(pose,{cells:Array(8).fill({pose})});
    w.AmrActions.install((atlas,keys,cols,file)=>{
        assert.equal(cols,4);
        assert.equal(keys.length,8);
        const bytes=readFileSync(join(base,'assets/companion',file+'.webp'));
        assert.equal(bytes.toString('ascii',12,16),'VP8X');
        assert.ok(bytes[20]&16,'alpha channel');
        assert.equal(bytes.readUIntLE(24,3)+1,1536);
        assert.equal(bytes.readUIntLE(27,3)+1,1024);
        keys.forEach(key=>frames.set(key,{key}));
    },frames,clips);
    assert.equal(frames.size,(names.length+motion.length)*8);
    for (const {ready,release,scene} of Object.values(w.AmrActions.holds)) {
        assert.equal(clips.get(ready).cells.at(-1),clips.get(release).cells[0]);
        assert.deepEqual(clips.get(scene).cells,clips.get(ready).cells.slice(0,-1).concat(clips.get(release).cells));
        assert.equal(clips.get(release).continueFrom.ready,ready);
        assert.equal(clips.get(release).continueFrom.scene,scene);
        // The release timer includes 550 ms for settling. Even a lift at
        // the very start of the hold must fit the complete gesture.
        const duration=id=>clips.get(id).timing.reduce((sum,ms)=>sum+ms,0);
        assert.ok(duration(scene)<=duration(release)+550,release);
    }
    const used=new Set();
    for(const [id,clip] of clips){
        if(inputs.includes(id))continue;
        assert.equal(clip.cells.length,clip.timing.length,id);
        assert.ok(clip.timing.every(ms=>Number.isFinite(ms)&&ms>0),id);
        assert.ok(clip.cells[clip.still] && clip.cells.every(Boolean),id);
        for(const cell of clip.cells)if(cell.key)used.add(cell.key);
    }
    assert.deepEqual([...frames.keys()].filter(k=>!k.startsWith('motion-') && !used.has(k)),[]);
});
test('prop detail shots remain within the storyboard and never reference missing cells',()=>{
    const {window:w}=fixture();
    const frames=new Map();
    const names=readdirSync(join(base,'assets/companion/life'));
    for(const file of names)for(let i=0;i<8;i++) {
        const id=file.replace('.webp','~')+i;
        frames.set(id,{id});
    }
    for(const tool of w.AmrToolChoreography.tools)for(const phase of ['edit','calculating','invalid','same','improved','worse']){
        const pose=['edit','calculating','invalid'].includes(phase)?'tool-input':'tool-result';
        const plan=w.AmrToolChoreography.plan({tool,phase},pose);
        const inserts=w.AmrActions.inserts(tool,plan,frames);
        assert.ok(inserts.length<=plan.order.length,tool);
        assert.ok(inserts.every(Boolean),tool);
    }
});
