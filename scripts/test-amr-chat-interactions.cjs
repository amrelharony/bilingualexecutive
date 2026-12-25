'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');

const source=readFileSync(join(__dirname,'../js/mascot/mascot-assistant.js'),'utf8');
const section=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
function setup() {
    const taps=[],poses=[],timers=new Map(),motion={matches:false},place={left:50};
    const portrait={
        addEventListener(type,fn){ this[type]=fn; },
        getBoundingClientRect:()=>({left:place.left,top:80,width:60,height:100})
    };
    const env={
        panel:{open:true,getBoundingClientRect:()=>({left:300,width:400})},portrait,sprite:{dataset:{pose:'at-rest'}},
        window:{
            matchMedia:()=>motion,AmrLife:{mode:'balanced'},
            AmrInteractions:{tap:e=>{taps.push({...e});return taps.length===1?'pat':'';}},
            AmrArt:{paint(s,pose){s.dataset.pose=pose;poses.push(pose);},preview:()=>({duration:2120})}
        },
        input:{value:''},mode:'ask',context:{key:'here'},gallery:{hidden:true},
        narration:null,recognition:null,session:null,
        available:()=>env.panel.open,stopVoice(){env.narration=null;},
        setTimeout(fn,ms){timers.set(fn,ms);return fn;},clearTimeout(fn){timers.delete(fn);}
    };
    runInNewContext(section('  const reducePortrait =','  let returnFocus')+
        '\nthis.react=react;',env);
    const tap=(clientX,clientY,detail=1)=>portrait.click({clientX,clientY,detail});
    return {tap,poses,taps,env,timers,motion,place};
}

test('chat taps share the gesture sequence, preserve burst pauses and still wave by keyboard',()=>{
    const f=setup();
    f.tap(55,100);
    assert.deepEqual(f.taps,[{pose:'at-rest',head:true,side:'left'}]);
    assert.deepEqual([...f.timers.values()],[2120]);
    f.tap(106,144);
    assert.deepEqual(f.taps[1],{pose:'pat',head:false,side:'right'});
    assert.deepEqual(f.poses,['pat']);
    f.tap(0,0,0);
    assert.deepEqual(f.poses,['pat','wave']);
    assert.equal(f.taps.length,2);
    f.env.narration={};
    f.tap(50,85);
    assert.equal(f.env.narration,null);
    assert.equal(f.taps.length,2);
});

test('he points at results from either side, and thanks, a note and an empty search each look different',()=>{
    for (const [kind,left,pose] of [
        ['results',50,'point-right-down'],['results',900,'point-left-down'],
        ['nothing',50,'ask-again'],['thanks',50,'bashful'],['greeting',50,'wave'],['note',50,'key-point']
    ]) {
        const f=setup(),events=[];
        f.place.left=left;
        f.env.window.AmrInteractions.record=e=>events.push(e);
        f.env.react(kind);
        assert.deepEqual(f.poses,[pose],kind);
        assert.deepEqual(events,[kind==='thanks'?'thanked':'chatted']);
        [...f.timers.keys()][0]();
        assert.equal(f.poses.at(-1),'at-rest','he settles after '+kind);
    }
});

test('a note never gets a cheerful gesture while a result is under review',()=>{
    for (const review of [f=>{f.env.context.outcome={tone:'caution'};}, f=>{f.env.window.AmrLife.cautious=()=>true;}]) {
        const f=setup();
        review(f);
        f.env.react('note');
        assert.deepEqual(f.poses,['feel-reflective-1']);
    }
});

test('quiet modes, voice, reduced motion and a closed window prevent reactions',()=>{
    for(const block of ['quiet','professional','reduced','narration','session','recognition','closed']){
        const f=setup();
        if(block==='reduced')f.motion.matches=true;
        else if(block==='closed')f.env.panel.open=false;
        else if(['recognition','session','narration'].includes(block))f.env[block]={};
        else f.env.window.AmrLife.mode=block;
        for(const kind of ['results','nothing','thanks','greeting','note'])f.env.react(kind);
        if(block!=='narration')f.tap(55,100);
        assert.deepEqual([f.poses,f.taps,f.timers.size],[[],[],0],block);
    }
});

test('scene keys navigate visible matches and Escape clears the filter before closing',()=>{
    let handler,focus,updates=0;
    const field={value:'look',focus(){focus='query';}};
    const rows=[0,1,2].map(i=>({focus(){focus=i;}}));
    const env={gallery:{addEventListener(k,fn){handler=fn;}},sceneList:{querySelectorAll:()=>rows},sceneQuery:field,clearSearchNote(){},renderScenes(){updates++;}};
    runInNewContext(section("  gallery.addEventListener('keydown'", "  window.addEventListener('amr-scenes-change'"),env);
    function key(target,key){
        let used=false;
        handler({target,key,preventDefault(){used=true;},stopPropagation(){}});
        return used;
    }
    assert(!key(field,'Home'));
    key(field,'ArrowDown');assert.equal(focus,0);
    key(rows[0],'End');assert.equal(focus,2);
    key(rows[2],'Home');assert.equal(focus,0);
    key(rows[0],'ArrowUp');assert.equal(focus,'query');
    assert(key(field,'Escape'));assert.equal(field.value,'');assert.equal(updates,1);
    assert(!key(field,'Escape'));
});

function commands(f) {
    const d=f.env;
    d.window.AmrScenes={allowed:id=>id!=='tea',fasting:()=>false};
    d.window.AmrArt.preview=()=>({duration:2000,thumbnail:'available'});
    runInNewContext(readFileSync(join(__dirname,'../js/mascot/amr-packs.js'),'utf8'),d);
    runInNewContext(readFileSync(join(__dirname,'../js/mascot/amr-stories.js'),'utf8'),d);
    const clips=new Map(['quiz-review','catch-papers','listen','tea','turn-page','feel-relaxed-2'].map(k=>[k,{cells:[{},{},{},{}]}]));
    d.window.AmrStories.install(null,new Map(),clips);
    assert.equal(Object.keys(d.window.AmrStories.catalog).length,9);
    for(const id of Object.keys(d.window.AmrStories.catalog)){
        assert.equal(clips.get(id).cells.length,7);
        assert.equal(clips.get(id).timing.length,7);
    }
    runInNewContext(readFileSync(join(__dirname,'../js/mascot/amr-gallery.js'),'utf8'),d);
    runInNewContext(section('  const stories =','  function submitQuestion(')+
        '\nthis.command=sceneCommand;this.scene=sceneFor;this.play=txt=>performCommand(sceneCommand(txt));',d);
}

test('commands stay local, use only eligible book scenes, and respect aliases and pack numbers',()=>{
    const f=setup();commands(f);const d=f.env;
    for(const text of ['play music','Can you dance?','Play with me','/player','dance now']) assert.equal(d.command(text),null);
    assert.equal(d.play('/PLAY'), 'Amr · AI Reviewer');
    assert.equal(d.play('/play x001'),'Amr · Slip a ribbon into the book');
    assert.equal(d.play('/play'),'Amr · Dinosaur Priorities');
    assert.equal(d.play('/play deadline'),'Amr · Deadline Rabbit Rush');
    assert.equal(d.play('/play high-five'),'Amr · Give a high five');
    assert.equal(d.play('/play Give a high five'),'Amr · Give a high five');
    for(let n=1;n<=124;n++){
        const key='x'+String(n).padStart(3,'0');
        assert.equal(d.scene(key).id,key);
        assert.equal(d.play('/play '+key), 'Amr · '+d.scene(key).label);
        assert.equal(f.poses.at(-1),key);
    }
    const count=f.poses.length;
    for(const name of ['reviewer','dino','rabbit','octopus','ahwa','escape','comic','retry','quiet']){
        assert.equal(d.scene(name).id,'story-'+name);
    }
    assert.equal(d.scene('debrief').id,'story-ahwa');
    for(const name of ['tea','x125','x000','unknown','tool-result','constructor'])
        assert.match(d.play('/play '+name),/unavailable/);
    assert.equal(f.poses.length,count);
    f.motion.matches=true;
    assert.match(d.play('/dance'),/Motion is off/);
    assert.deepEqual(f.poses.length,count);
});

test('a cold portrait holds from its first painted frame and ignores a superseded callback',()=>{
    const f=setup();commands(f);
    const callbacks=[];
    f.env.window.AmrArt.paint=(sprite,pose,ready)=>callbacks.push(ready);
    f.env.play('/play reviewer');
    assert.deepEqual([...f.timers.values()],[9500]);
    f.env.play('/play octopus');
    callbacks[0]();assert.deepEqual([...f.timers.values()],[9500]);
    callbacks[1]();assert.deepEqual([...f.timers.values()],[2000]);
});

test('dance plays three cancellable beats using only the portrait timer',()=>{
    const f=setup();commands(f);
    const advance=()=>[...f.timers.keys()][0]();
    f.env.play('dance');assert.deepEqual([...f.timers.values()],[800]);
    advance();assert.deepEqual([...f.timers.values()],[1000]);
    advance();advance();
    assert.deepEqual(f.poses,['wave','cheer','spin','at-rest']);
    f.env.play('/dance');
    f.env.play('/play high-five');
    advance();
    assert.deepEqual(f.poses.slice(-3),['wave','high-five','at-rest']);
});

test('tool and scene counts announce once after typing settles and never after leaving',()=>{
    const timers=new Map(),status={};
    const d={panel:{open:true,querySelector:()=>status},
        setTimeout(fn,ms){timers.set(fn,ms);return fn;}, clearTimeout(fn){timers.delete(fn);}};
    runInNewContext(section('  const searchStatus =','  function syncFinder()')+'\nthis.note=searchNote;this.clear=clearSearchNote;',d);
    const field={value:'te',closest:()=>null};
    d.note(field,'15 tools');
    field.value='team';d.note(field,'4 tools');
    assert.deepEqual([...timers.values()],[450]);assert.equal(status.textContent,'');
    [...timers.keys()][0]();assert.equal(status.textContent,'4 tools · team');
    d.note(field,'5 tools');d.clear();assert.equal(timers.size,0);
    d.note(field,'1 scene');d.panel.open=false;
    [...timers.keys()][0]();assert.equal(status.textContent,'');
});

test('a scene plays beside an open chat when no figure stands on the page, and otherwise closes it',()=>{
    const events=[],count={};
    const d={
        pageFigure:null,appShell:{},document:{body:{classList:{contains:()=>false}},querySelector:()=>null},
        window:{AmrGallery:{duration:()=>1300},AmrArt:{replay(){events.push('replay');}}},
        gallery:{hidden:false,querySelector:()=>count},searchStatus:{},panel:{open:true,close(){events.push('close');}},
        gestureTimer:0,sprite:{dataset:{pose:'selfie'}},clearSearchNote(){},clearTimeout(){},setTimeout(){},requestAnimationFrame(){},restPortrait(){},
        paintPortrait(state){events.push(state.pose);}
    };
    runInNewContext(section('  function timedPortrait(','  function gesture(')+section('  const previewInChat =','  function renderScenes(')+'\nthis.play=playScene;',d);
    d.play({id:'selfie',label:'Selfie'});
    assert.deepEqual(events,['selfie','replay']);
    assert.equal(count.textContent,'In chat · Selfie');
    assert.equal(d.searchStatus.textContent,'In chat · Selfie');
    d.pageFigure={closest:()=>null};
    d.play({id:'wave',label:'Wave'});
    assert.equal(events.at(-1),'close');
});
