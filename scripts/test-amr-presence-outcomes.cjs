'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'), {join}=require('node:path'),vm=require('node:vm');
const read=file=>readFileSync(join(__dirname,'..',file),'utf8');
function stage(mode='balanced'){
    const actor={dataset:{},addEventListener(){}},help={textContent:'Hold to interact.'};
    const handlers={},timers=new Map(),seen=[],base=Date.UTC(2026,11,12,12);
    let now=base,id=0,busy=false;
    const on=(type,fn)=>(handlers[type]??=[]).push(fn);
    const send=event=>(handlers[event.type]||[]).forEach(f=>f(event));
    const window={addEventListener:on,dispatchEvent:send,safeStorage:{get:key=>key==='amr-style'?mode:null,getJSON(){},setJSON(){}},
        AmrStage:{eligible:()=>!busy,busy:()=>busy},AmrPose:{current:{pose:'forge'},scenes:[{kind:'time',pose:'time-afternoon'}]}};
    const document={baseURI:'https://example.test/',getElementById:id=>id==='amr-movement-help'?help:null,documentElement:{dataset:{}},
        querySelector:q=>q==='.amr-page-figure'?actor:null,addEventListener:on,hidden:false};
    const context={window,document,navigator:{},URL,Event,CustomEvent:class extends Event{constructor(name,{detail}){super(name);this.detail=detail;}},
        Math:Object.assign(Object.create(Math),{random:()=>.92}),Date:class extends Date{constructor(...a){super(...(a.length?a:[now]))}static now(){return now}},
        matchMedia:()=>({matches:false,addEventListener(){}}),IntersectionObserver:class{},
        setTimeout(fn,ms){timers.set(++id,{fn,time:now+ms});return id},clearTimeout:key=>timers.delete(key)};
    for(const file of ['scenes','actions','character','tool-choreography','props','proportions','studio','art','gallery','life','awareness']){
        const js=read('js/mascot/amr-'+file+'.js').replace('window.AmrArt = {','window.track=propTrack;window.clips=clips;window.AmrArt = {');
        vm.runInNewContext(js,context,{filename:file+'.js'});
    }
    on('amr-life-play',e=>{e.detail.played=true;seen.push(e.detail.pose)});
    const step=ms=>{
        const end=now+ms;
        while(timers.size){
            const [key,timer]=[...timers].sort((a,b)=>a[1].time-b[1].time)[0];
            if(timer.time>end)break;
            timers.delete(key);now=timer.time;timer.fn();
        }
        now=end;
    };
    return {w:window,seen,step,help,send,cover:value=>{busy=value},hide:value=>{document.hidden=value;send({type:'visibilitychange'})}};
}
test('Balanced greets once, settles into a quiet action and yields to active tool work',()=>{
    const f=stage();
    f.step(3300);assert.deepEqual(f.seen,[]);
    f.step(550);assert.deepEqual(f.seen,['wave']);
    f.step(23500);assert.deepEqual(f.seen,['wave']);
    f.step(900);assert.deepEqual(f.seen,['wave','straighten']);
    for (const state of [{pose:'tool-dataswamp'}, {pose:'tool-result'}, {pose:'reading'},
        {pose:'forge',activity:{tone:'caution'}}]){
        const g=stage();g.w.AmrPose.current=state;
        g.step(120000);assert.deepEqual(g.seen,[]);
    }
});
test('book gallery uses complete native clips and checks seasonal eligibility again at playback',()=>{
    const {w}=stage();
    const gallery=w.AmrGallery;
    const all=gallery.list();
    assert.equal(all.length,175);
    for(const id of ['wave-back','high-five-together','friendly-pat','shoe-hop','pickup-wave','pickup-book']) {
        assert.ok(all.find(scene=>scene.id===id)?.tip,id+' has gesture instructions');
    }
    for(const key of ['id','label'])assert.equal(new Set(all.map(item=>item[key])).size,all.length);
    // Greetings, touches, moods and the times of day share films, so a few show the same drawing.
    assert(new Set(all.map(item=>item.thumbnail)).size>=all.length-18,String(all.length-new Set(all.map(item=>item.thumbnail)).size));
    for(const {id,thumbnail} of all){
        assert(w.AmrArt.has(id),id);
        assert(gallery.duration(id)>=1600 && gallery.duration(id)<=6500,id);
        const url=new URL(thumbnail.match(/^url\("([^"]+)"\)/)[1]);
        assert.match(url.pathname,/^\/assets\/(companion\/|amr-)/);
        assert(require('node:fs').existsSync(join(__dirname,'..',url.pathname)),url.pathname);
    }
    assert.equal(gallery.duration('unknown'),0);
    assert(gallery.duration('holiday-ramadan'));
    w.safeStorage.get=k=>k==='amr-seasonal'?'false':null;
    assert.equal(gallery.duration('holiday-ramadan'),0);
    assert(!gallery.list().some(s=>s.id.startsWith('holiday-')));
});
test('each tool hold uses its own neutral props without generating a verdict',()=>{
    const {w}=stage();
    for(const id of w.AmrToolChoreography.tools){
        const name=w.AmrArt.demonstration(id);
        assert.equal(name,'demonstrate-'+id);
        const clip=w.clips.get(name);
        assert.deepEqual(Array.from(clip.cells,c=>c.frame),
            ['reach','touch','use','done','present'].map(beat=>'prop-'+id+'-'+beat));
        assert.equal(clip.loop,-1);
        assert.equal(clip.phase,undefined);
        assert(clip.timing.reduce((a,b)=>a+b,0)<=2300);
    }
    for (const invalid of ['input','result','missing']) assert.equal(w.AmrArt.demonstration(invalid),undefined);
});
test('unanswered idle gestures stop, stay paused under a cover and resume only on meaningful interaction',()=>{
    for(const mode of ['balanced','playful','quiet','professional']){
        const f=stage(mode);f.cover(true);f.step(120000);assert.equal(f.seen.length,0);
        f.cover(false);f.step(1800000);
        const n=['balanced','playful'].includes(mode)?2:0;
        assert.equal(f.seen.length,n);assert.equal(new Set(f.seen).size,n);
        f.send({type:'pointermove'});f.step(450000);assert.equal(f.seen.length,n);
        f.send({type:'wheel'});f.step(450000);assert.equal(f.seen.length,n);
        f.send({type:'input',target:{closest:()=>null}});f.step(450000);assert.equal(f.seen.length,n*2);
        assert.equal(f.help.textContent.includes('Hold'),['balanced','playful'].includes(mode));
    }
});
test('return greetings measure actual hidden time and are dropped after input or navigation',()=>{
    for(const mode of ['balanced','professional','quiet']) {
        const f=stage(mode); f.hide(true); f.step(65000); f.hide(false); f.step(500);
        assert.deepEqual(f.seen,[]);
    }
    const f=stage('playful');f.step(68000);f.hide(true);f.step(1400);f.hide(false);f.step(400);
    assert(!f.seen.includes('glad-return'));
    for(const event of ['pointerdown','navigate','return']){
        f.hide(true);f.step(65000);f.hide(false);
        if(event==='navigate')f.w.AmrPose.current={pose:'academy'};
        if(event==='pointerdown')f.send({type:'pointerdown',target:{closest:()=>null}});
        f.step(500);assert.equal(f.seen.includes('glad-return'),event==='return');
    }
});
test('all tools keep their own correction props, never stamp checks on warnings and settle before timeout',()=>{
    const {w}=stage();let tested=0;
    const phases=['start','work','edit','invalid','calculating','preview','first','improved','same','worse','changed'];
    for(const mode of ['balanced','playful','professional','quiet']){
        w.AmrLife={mode};
        for(const tool of w.AmrToolChoreography.tools)for(const [i,phase] of phases.entries()){
            const input=i<5,kind=input?'tool-input':'tool-result';
            for(const tone of input?['neutral']:['neutral','caution','positive']){
                const t=w.track(tool,kind,tone,{tool,tone,phase,repeated:phase==='same',preview:phase==='preview'});
                const last=t.timing.slice(0,-1).reduce((a,b)=>a+b,0);
                // Watching a slider, the typing or a calculation lasts as long as it takes.
                assert(input&&t.loop>=0 || last<(input?900:phase==='same'?1200:4800),tool+' '+phase+' '+last);
                if(['invalid','edit'].includes(phase)){
                    // His own drawing of the tool, or a film with the prop still beside him.
                    assert(t.cells.every(c=>c.frame.startsWith('prop-'+tool+'-') || c.beside===tool));
                }
                if(phase==='worse'||tone==='caution'&&phase!=='preview'){
                    assert.equal(t.cells[t.still].frame,'prop-'+tool+'-inspect');
                    assert(!t.beats.some(b=>['star','check'].includes(b?.icon)));
                    assert(!t.order.includes(4));
                }
                tested++;
            }
        }
    }
    assert.equal(tested,14996);
    const mixed={phase:'changed',tone:'positive',comparison:{tradeoff:true}};
    assert.equal(w.AmrCharacter.coaching('progress',mixed,'twoinbox'),'guide-progress-changed');
    for(const pose of ['startle','light-startle','steady-startle','strong-startle']){
        const t=w.clips.get(pose);
        assert(t.timing.slice(0,2).reduce((a,b)=>a+b,0)<450,'the start itself is quick, the settling is not');
    }
});
test('requested scene replays, field selection and Lab controls address all 225 variations',()=>{
    const {w}=stage(),seen=new Set(),groups=w.AmrCharacter.groups;
    for(const pose of w.AmrScenes.ids){
        const scene={pose,kind:pose.split('-')[0]};
        w.AmrPose.scenes=[scene];
        for(let i=0;i<10;i++){
            const take=w.AmrScenes.replay(scene);
            assert(w.AmrArt.has(take));seen.add(take);
        }
        w.AmrPose.scenes=[];assert.equal(w.AmrScenes.replay(scene),null);
    }
    for(const direction of w.AmrCharacter.directions)
        for(const type of ['pointerdown','keydown','change'])seen.add(w.AmrAwareness.selectionLook('notice-'+direction,type));
    for(const name of groups['Hand gestures'].filter(n=>n.endsWith('-reach')))
        for(const action of ['reach','hold','finish'])seen.add(name.slice(0,-6)+'-'+action);
    const inventory=['Daily routines','Occasion variations','Weather variations','Hand gestures','Attention']
        .flatMap(g=>groups[g]).filter(n=>!n.startsWith('notice-'));
    assert.equal(inventory.length,225);
    for(const pose of inventory)assert(seen.has(pose)&&w.AmrArt.has(pose),pose);
    const scene={kind:'time',pose:'time-morning',fasting:true};
    w.AmrPose.scenes=[scene];assert.equal(w.AmrScenes.replay(scene),null);
    assert(!w.AmrScenes.allowed('coffee-reach'));
});
test('essential scripts are served locally and animation registration tolerates missing GSAP',()=>{
    const html=read('index.html');
    assert(!/<script[^>]+src="https:\/\/cdn\.jsdelivr\.net/.test(html));
    const files=[...html.matchAll(/<script defer src="(dist\/vendor\/[^"]+)"/g)];
    assert.equal(files.length,8);
    for(const [,file] of files)assert(read(file).length>200,file);
    vm.runInNewContext(read('js/animations.js')+'\nAPP_ANIM.animateBookHero();APP_ANIM.initScrollReveal();',{window:{}});
});
