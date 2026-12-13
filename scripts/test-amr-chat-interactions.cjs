'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');

const source=readFileSync(join(__dirname,'../js/mascot/mascot-assistant.js'),'utf8');
const section=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
function setup() {
    const taps=[],poses=[],mouth=[],timers=new Map(),motion={matches:false};
    let now=0;
    const portrait={
        addEventListener(type,fn){ this[type]=fn; },
        getBoundingClientRect:()=>({left:50,top:80,width:60,height:100})
    };
    const env={
        panel:{open:true},portrait,sprite:{dataset:{pose:'at-rest'}},
        window:{
            matchMedia:()=>motion,AmrLife:{mode:'balanced'},
            AmrInteractions:{tap:e=>{taps.push({...e});return taps.length===1?'pat':'';}},
            AmrArt:{paint(s,pose){s.dataset.pose=pose;poses.push(pose);},preview:()=>({duration:2120})},
            AmrCharacter:{speak(s,on,text){mouth.push([on,text]);}}
        },
        input:{value:''},mode:'ask',context:{key:'here'},gallery:{hidden:true},
        narration:null,recognition:null,session:null,streaming:false,
        available:()=>env.panel.open,stopVoice(){env.narration=null;},
        performance:{now:()=>now},
        setTimeout(fn,ms){timers.set(fn,ms);return fn;},clearTimeout(fn){timers.delete(fn);}
    };
    runInNewContext(section('  const reducePortrait =','  let returnFocus')+
        '\nthis.start=question=>replyPortrait(question, context.key);',env);
    const tap=(clientX,clientY,detail=1)=>portrait.click({clientX,clientY,detail});
    return {tap,poses,taps,env,timers,motion,mouth,advance:ms=>{now+=ms;}};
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

test('only live writes move the mouth, pauses settle it, and stale replies cannot take over',()=>{
    const f=setup(),turn=f.env.start('What changed?');
    assert.deepEqual(f.poses,['thinking']);
    turn.write('First');
    f.advance(80);
    turn.write('First part');
    assert.deepEqual(f.mouth,[[true,'First']]);
    f.advance(180);
    turn.write('First part and more');
    assert.equal(f.mouth.length,2);
    assert.equal(f.timers.size,1);
    [...f.timers.keys()][0]();
    assert.equal(f.mouth.at(-1)[0],false);
    f.env.context.key='elsewhere';
    turn.write('A previous answer');
    turn.finish();
    assert.deepEqual(f.poses,['thinking','at-rest']);
    assert.equal(f.mouth.length,3);
});

test('thanks, a live answer, a caution and an actual failure have distinct reactions',()=>{
    for (const [text,error,outcome,pose] of [
        ['Thank you, Amr!',false,null,'bashful'], ['شكرًا',false,null,'bashful'],
        ['Thanks, but what if this fails?',false,null,'key-point'],
        ['Why?',false,{tone:'caution'},'feel-reflective-1'],
        ['Thanks',true,null,'feel-concerned-1']
    ]) {
        const f=setup();
        f.env.context.outcome=outcome;
        f.env.start(text).finish(error);
        assert.equal(f.poses.at(-1),pose);
    }
});

test('quiet modes, voice, closing, editing and cancellation prevent competing reactions',()=>{
    for(const block of ['quiet','professional','reduced','session','recognition','closed']){
        const f=setup();
        if(block==='reduced')f.motion.matches=true;
        else if(block==='closed')f.env.panel.open=false;
        else if(['recognition','session'].includes(block))f.env[block]={};
        else f.env.window.AmrLife.mode=block;
        f.tap(55,100);
        const turn=f.env.start('Thanks');
        turn.write('Reply');
        turn.finish();
        assert.deepEqual([f.poses,f.taps,f.mouth],[[],[],[]]);
    }
    const f=setup(),turn=f.env.start('Thanks');
    turn.write('Answer');
    turn.cancel();
    f.env.narration={};
    turn.write('Late answer');
    turn.finish();
    assert.deepEqual(f.poses,['thinking']);
    assert.deepEqual(f.mouth,[[true,'Answer'],[false,undefined]]);
    assert.equal(f.timers.size,0);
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

test('the live stream ignores heartbeats and its smile returns 280 ms after the last word',()=>{
    const f=setup(),turn=f.env.start('What is this?');
    turn.write('  ');
    assert.equal(f.mouth.length,0);
    turn.write('  First');
    assert.deepEqual([...f.timers.values()],[280]);
    const gap=[...f.timers.keys()][0];
    f.advance(202);
    turn.write('  First');turn.write('  First  ');
    assert.equal(f.mouth.length,1);
    assert.equal([...f.timers.keys()][0],gap);
    gap();assert.equal(f.mouth.at(-1)[0],false);
});

test('warm words are tempered by risk, active results and errors. Only successful live chats count',()=>{
    const warm='Thanks! Great, brilliant, wonderful.';
    for (const [question,answer,error,caution,pose,event] of [
        ['How?',warm,false,false,'delight','chatted'],
        ['How?',warm+' Spot the risk.',false,false,'feel-reflective-1','chatted'],
        ['How?',warm,false,true,'feel-reflective-1','chatted'],
        ['ty',warm,false,false,'bashful','thanked'],
        ['ty',warm,true,false,'feel-concerned-1',null]
    ]) {
        const f=setup(),events=[];
        f.env.window.AmrInteractions.record=e=>events.push(e);
        f.env.window.AmrLife.cautious=()=>caution;
        f.env.start(question).finish(error,answer);
        assert.equal(f.poses.at(-1),pose);
        assert.deepEqual(events,event?[event]:[]);
    }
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

test('playing a scene during a reply returns to the thread without closing chat or aborting the answer',()=>{
    const events=[];
    const d={
        streaming:true, pageFigure:{closest:()=>null},appShell:{},document:{body:{classList:{contains:()=>false}},querySelector:()=>null},
        window:{AmrGallery:{duration:()=>1300},AmrArt:{replay(){events.push('replay');}}},
        gallery:{hidden:false},searchStatus:{},panel:{open:true,close(){events.push('close');}},
        gestureTimer:0,sprite:{dataset:{pose:'selfie'}},clearSearchNote(){},clearTimeout(){},setTimeout(){},requestAnimationFrame(){},restPortrait(){},
        showScenes(open,focus){d.gallery.hidden=!open;events.push([open,focus]);},
        paintPortrait(state){events.push(state.pose);}
    };
    runInNewContext(section('  function timedPortrait(','  function gesture(')+section('  const previewInChat =','  function renderScenes(')+'\nthis.play=playScene;',d);
    d.play({id:'selfie',label:'Selfie'});
    assert.deepEqual(events,[[false,true],'selfie','replay']);
    assert.equal(d.searchStatus.textContent,'In chat · Selfie');
    d.streaming=false;
    d.play({id:'wave',label:'Wave'});
    assert.equal(events.at(-1),'close');
});
