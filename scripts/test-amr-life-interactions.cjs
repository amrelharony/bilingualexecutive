'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const source = readFileSync(join(__dirname,'../js/mascot/amr-life.js'),'utf8');
function page(mode='playful',hour=12,navigator={},prior=false,art) {
    const start = new Date(2026,4,5,hour).getTime();
    let now = start, handle = 0, resting = '', busy = false;
    const jobs = new Map(), actions = [], postures = [], captions = [], small = [];
    function target(fields={}) {
        const listeners = {};
        return Object.assign({
            addEventListener(name,fn){(listeners[name]??=[]).push(fn);},
            dispatchEvent(e){for (const fn of listeners[e.type]||[]) fn(e);},
            send(type,options={}){this.dispatchEvent({type,target:this,...options});}
        },fields);
    }
    const placement = {side:'right',edge:'bottom'};
    const root = target({dataset:{theme:'light'}});
    const selector = target({value:mode});
    let expanded = false, observeOptions;
    const menu = {getAttribute:()=>String(expanded)};
    const figure = target({closest:()=>({dataset:placement})});
    const media = target({matches:false});
    const document = target({
        documentElement:root,
        querySelector:key=>key==='.amr-page-figure'?figure:key==='.app-options-toggle'?menu:null,
        getElementById:id=>id==='amr-style'?selector:null
    });
    const window = target({
        location:{hash:'#book'},
        navigator,visualViewport:target({scale:1}),
        MutationObserver:class {constructor(callback){observeOptions=callback;}observe(){}},
        AmrArt:art||{has:()=>true}, AmrPose:{current:{pose:'book'},scenes:[]},
        AmrStage:{busy:()=>busy||!!resting,eligible:()=>!busy},
        safeStorage:{get:key=>key==='amr-style'?mode:key==='amr-visit-v1' && prior?start-30000:null,set:()=>{}}
    });
    window.addEventListener('amr-life-play',({detail})=>{
        detail.played = true;
        actions.push(detail.pose);
        if (detail.caption) captions.push(detail.caption);
    });
    figure.addEventListener('amr-life',({detail})=>{
        assert.equal(detail.source,detail.duration?'waking':'rest');
        resting = detail.duration ? '' : detail.pose;
        detail.played = true;
        if (/^(?:glance-|shift-weight$|hands-free$|fidget$|straighten$)/.test(detail.pose)) small.push([now-start,detail.pose,detail.duration]);
        else postures.push(detail.pose);
    });
    figure.addEventListener('amr-rest-stop',()=>{resting='';});
    function advance(ms) {
        const stop = now+ms;
        while(jobs.size) {
            const [id,next] = [...jobs].sort((a,b)=>a[1].at-b[1].at)[0];
            if (next.at>stop) break;
            jobs.delete(id);
            now=next.at;
            next.fn();
        }
        now=stop;
    }
    runInNewContext(source,{
        window,document,Event,CustomEvent,AbortController,matchMedia:()=>media,
        Math:Object.assign(Object.create(Math),{random:()=>.2}),
        Date:class extends Date {static now(){return now;}},
        setTimeout(fn,ms){jobs.set(++handle,{at:now+ms,fn});return handle;},
        clearTimeout(id){jobs.delete(id);}
    });
    return {window,document,actions,postures,small,root,media,placement,advance,captions,rest:()=>resting,
        mode(value){selector.value=value;selector.send('change');},
        options(value){expanded=busy=value;observeOptions();},
        cover(value){busy=value;},pose(pose){window.AmrPose.current={pose};window.send('amr-pose-change',{detail:{pose}});}};
}

test('Playful yawns, falls asleep, holds the nap and wakes on fresh input',()=>{
    const f=page();
    f.advance(17999);
    assert.deepEqual(f.actions,[]);
    f.advance(1);
    assert.equal(f.actions.length,1);
    f.advance(27000);
    assert.equal(f.actions[1],'sleepy');
    f.advance(44999);
    assert.equal(f.rest(),'');
    f.advance(1);
    assert.equal(f.rest(),'doze');
    f.advance(600000);
    assert.equal(f.rest(),'doze');
    assert.equal(f.actions.length,2);
    f.document.send('pointermove');
    assert.equal(f.rest(),'');
    assert.deepEqual(f.postures,['doze','wake']);
    f.advance(300000);
    assert.equal(f.actions.length,2);
});

test('Between the scenes he shifts, looks around and never delays or doubles a scene',()=>{
    const f=page();
    f.advance(45000);
    assert.deepEqual(f.actions.length,2);
    assert.ok(f.small.length>=2 && f.small.length<=5,JSON.stringify(f.small));
    assert.equal(new Set(f.small.map(([,pose])=>pose)).size,f.small.length,'no act twice running');
    // The first scene is due at 18 seconds and the yawn at 45.
    for (const [at,,length] of f.small) for (const due of [18000,45000]) assert.ok(at>=due || at+length<due,at+' runs into '+due);
    const before=f.small.length;
    f.advance(300000);
    assert.equal(f.small.length,before,'a sleepy man keeps still');
    for (const mode of ['balanced','professional','quiet']) {
        const calm=page(mode);calm.advance(120000);
        assert.deepEqual(calm.small,[],mode);
    }
});

test('At night he falls asleep sooner and a keyboard shortcut wakes him',()=>{
    const f=page('playful',23);
    f.advance(53999);
    assert.equal(f.rest(),'');
    f.advance(1);
    assert.equal(f.rest(),'doze');
    f.document.send('keydown');
    assert.deepEqual(f.postures,['doze','wake']);
});

test('The first morning visit substitutes a stretch for the pastime without extra greetings',()=>{
    for (const [hour,prior,stretch] of [[5,false,true],[10,false,true],[9,true,false],[11,false,false]]) {
        const f=page('playful',hour,{},prior);
        f.advance(18500);
        assert.equal(f.actions.length,1);
        assert.equal(f.actions[0]==='stretch',stretch);
    }
});

test('A resting phone shortens the idle ladder and silently hands pickup back to motion',()=>{
    for(const mode of ['playful','balanced','quiet','professional']) {
        const f=page(mode);
        f.advance(12000);
        f.window.send('amr-phone-rest',{detail:{resting:true}});
        f.advance(23900);
        assert.equal(f.rest(),'');
        f.advance(60100);
        assert.equal(f.rest(),mode==='playful'?'doze':'');
        f.window.send('amr-phone-rest',{detail:{resting:false}});
        assert.equal(f.rest(),'');
        assert.deepEqual(f.postures,mode==='playful'?['doze']:[]);
        f.advance(48000);
        assert.equal(f.rest(),'');
    }
});

test('Temperament sets quiet intervals and nap time, and a mouse wake still permits silent rest',()=>{
    const f=page();
    f.window.AmrInteractions={temperament:()=>({pace:1.3,cooldown:1.5})};
    f.window.send('offline');
    f.advance(29500);
    assert.deepEqual(f.actions,['feel-concerned-1']);
    f.advance(500);
    assert.equal(f.actions.length,2);
    f.advance(86999);
    assert.equal(f.rest(),'');
    f.advance(1);
    assert.equal(f.rest(),'doze');
    f.document.send('pointermove');
    const count=f.actions.length;
    f.advance(160000);
    assert.equal(f.rest(),'doze');
    assert.equal(f.actions.length,count);
});

test('A return after two minutes is greeted only on the same calm page and leaves longer returns to the Office',()=>{
    for(const status of ['same','account','navigation','too-long','cautious','tool','covered']){
        const f=page();
        f.document.hidden=true;f.document.send('visibilitychange');
        f.advance(status==='too-long'?1800100:125000);
        f.document.hidden=false;f.document.send('visibilitychange');
        if(status==='account')f.window.send('amr-sync-scope-change');
        if(status==='navigation')f.pose('academy');
        if(status==='tool')f.pose('tool-roi');
        if(status==='covered')f.cover(true);
        if(status==='cautious')f.window.AmrToolActivity={lastOutcome:()=>({tone:'caution'})};
        f.advance(500);
        assert.deepEqual(f.actions,status==='same'?['glad-return']:[],status);
    }
});

test('Rest yields silently to active tools, reduced motion, page changes and hidden tabs',()=>{
    for(const cause of ['tool','reduced','route','hidden']) {
        const f=page();
        f.advance(130000);
        assert.equal(f.rest(),'doze');
        if(cause==='tool')f.pose('tool-roi');
        if(cause==='reduced'){f.media.matches=true;f.media.send('change');}
        if(cause==='route')f.window.send('hashchange');
        if(cause==='hidden'){f.document.hidden=true;f.document.send('visibilitychange');}
        assert.equal(f.rest(),'',cause);
        f.advance(120000);
        assert.deepEqual(f.postures,['doze'],cause);
    }
});

test('A mouse briefly crossing the edge does nothing, leaving and returning get paired gestures',()=>{
    const f=page(),mouse={pointerType:'mouse'};
    f.root.send('pointerleave',mouse);
    f.advance(349);
    f.root.send('pointerenter',mouse);
    f.advance(800);
    assert.deepEqual(f.actions,[]);
    f.root.send('pointerleave',mouse);
    f.advance(365);
    f.root.send('pointerenter',mouse);
    assert.deepEqual(f.actions,['goodbye','hello-again']);
    f.root.send('pointerleave',mouse);
    f.advance(500);
    assert.equal(f.actions.length,2);
});

test('End of a long page points inward once after scroll settle, cancelling on route or touch',()=>{
    for (const side of ['left','right']) {
        const f=page(),pane={id:'app-content',clientHeight:400,scrollHeight:1200,scrollTop:800};
        f.placement.side=side;
        const scroll=top=>{pane.scrollTop=top;f.document.send('scroll',{target:pane});};
        scroll(800);
        f.advance(470);
        f.document.send('pointerdown');
        f.advance(100);
        assert.deepEqual(f.actions,[]);
        scroll(300);scroll(798);f.window.send('hashchange');f.advance(600);
        assert.deepEqual(f.actions,[]);
        scroll(795);f.advance(510);
        assert.deepEqual(f.actions,[side==='left'?'spot-right-up':'spot-left-up']);
        scroll(350);scroll(796);f.advance(550);
        assert.equal(f.actions.length,1);
    }
});

test('Copy and theme cues respect cooldown, active work, privacy and motion preferences',()=>{
    const selected={isTrusted:true,target:{closest:q=>q==='#app-content'}};
    for(const state of ['quiet','professional','balanced','reduced','tool','covered','untrusted','editor','playful']){
        const f=page(['quiet','professional','balanced'].includes(state)?state:'playful');
        if(state==='reduced') { f.media.matches=true;f.media.send('change'); }
        if(state==='tool') f.pose('tool-mysteryshop');
        if(state==='covered') f.cover(true);
        f.document.send('copy',state==='untrusted'?{...selected,isTrusted:false}:
            state==='editor'?{isTrusted:true,target:{closest:()=>true}}:selected);
        if(state==='playful') {
            f.document.send('copy',selected);
            f.window.send('theme-changed',{detail:'dark'});
            f.advance(650);
        }
        assert.deepEqual(f.actions,state==='playful'?['keep-quote']:[],state);
    }
    const f=page();
    f.window.send('theme-changed',{detail:'light'});
    f.advance(1000);
    assert.deepEqual(f.actions,[]);
    f.window.send('theme-changed',{detail:'dark'});
    f.advance(620);
    assert.deepEqual(f.actions,['lights-off']);
});

test('A recent settings theme change waits for dismissal and never follows into a task',()=>{
    for(const state of ['recent','expired','tool','route']) {
        const f=page();
        f.options(true);
        f.window.send('theme-changed',{detail:'dark'});
        f.advance(state==='expired'?7000:1200);
        assert.deepEqual(f.actions,[]);
        f.document.send('pointerdown');
        f.options(false);
        if(state==='tool') f.pose('tool-roi');
        if(state==='route') f.window.send('hashchange');
        f.advance(650);
        assert.deepEqual(f.actions,state==='recent'?['lights-off']:[],state);
    }
});

function tap(f,overrides={},during=()=>{}) {
    const sample = {isTrusted:true,pointerType:'touch',isPrimary:true,pointerId:1,
        target:{closest:q=>q==='#app-content'},clientX:30,clientY:80,...overrides};
    f.document.send('pointerdown',sample);
    during(sample);
    f.advance(65);
    f.document.send('pointerup',sample);
    f.advance(175);
}

test('A pen can request the same gentle help as a finger, once per route',()=>{
    const f=page();
    for(let i=0;i<3;i++)tap(f,{pointerType:'pen'});
    f.advance(650);
    assert.deepEqual(f.actions,['hint']);
});

test('Three stationary taps offer a single optional hint on each page',()=>{
    const f=page();
    tap(f);
    f.document.send('focusin',{target:{id:'app-content'}});
    tap(f,{clientX:62});tap(f);
    assert.deepEqual(f.actions,[]);
    f.advance(450);
    assert.deepEqual(f.actions,['hint']);
    assert.deepEqual(f.captions,['Tap me if you need help.']);
    for(let n=0;n<31;n++){f.document.send('pointermove');f.advance(10000);}
    tap(f);tap(f);tap(f);f.advance(700);
    assert.deepEqual(f.actions,['hint']);
    f.window.location.hash='#academy';f.window.send('hashchange');
    tap(f);tap(f);tap(f);f.advance(700);
    assert.deepEqual(f.actions,['hint','hint']);
});

test('Gestures, controls, zoom, interruptions and active tools cannot trigger tap help',()=>{
    for (const reason of ['mouse','scroll','drag','cancel','multi','editor','hold','timeout','far','untrusted',
        'selection','zoom','resize','route','tool','quiet','reduced']) {
        const f=page();
        tap(f);tap(f);
        const changes={
            multi:{isPrimary:false},editor:{target:{closest:()=>true}},untrusted:{isTrusted:false},
            mouse:{pointerType:'mouse'},far:{clientX:63}
        };
        if(reason==='timeout')f.advance(1050);
        if(reason==='tool')f.pose('tool-roi');
        if(reason==='quiet')f.mode('quiet');
        if(reason==='reduced'){f.media.matches=true;f.media.send('change');}
        tap(f,changes[reason],e=>{
            if(reason==='drag') f.document.send('pointermove',{...e,clientY:110});
            if(reason==='cancel') f.document.send('pointercancel',e);
            if(reason==='hold') f.advance(500);
        });
        if(reason==='route')f.window.send('hashchange');
        if(reason==='zoom')f.window.visualViewport.scale=2;
        if(reason==='resize')f.window.visualViewport.send('resize');
        if(reason==='scroll')f.document.send('scroll');
        if(reason==='selection')f.document.getSelection=()=>({isCollapsed:false});
        f.advance(600);
        assert.deepEqual(f.actions,[],reason);
    }
});

test('A stretch needs 25 minutes of genuine work, resets at a three-minute pause and waits an hour',()=>{
    const f=page();
    function active(minutes,isTrusted=true) {
        for(let i=0;i<minutes*6;i++) {
            f.document.send('keydown',{isTrusted});
            f.advance(10000);
        }
        f.document.send('keydown',{isTrusted});
        f.advance(1200);
    }
    const count=()=>f.actions.filter(item=>item==='stretch').length;
    active(26,false);
    active(24);
    f.advance(180000);
    active(24);
    assert.equal(count(),0);
    active(1);
    assert.equal(count(),1);
    active(59);
    assert.equal(count(),1);
    active(1);
    assert.equal(count(),2);
});

test('Network cues follow changes, suppress flapping and stay silent during tool use',()=>{
    for(const state of ['playful','quiet','balanced','tool']) {
        const f=page(state==='tool'?'playful':state);
        if(state==='tool') f.pose('tool-roi');
        f.window.send('online');
        f.window.send('offline');
        f.window.send('offline');
        f.window.send('online');
        f.window.send('offline');
        for (let i=0;i<7;i++) {f.advance(3000);f.document.send('pointermove');}
        f.window.send('online');
        assert.deepEqual(f.actions,state==='playful'?['feel-concerned-1','agree']:[],state);
        assert.deepEqual(f.captions,[]);
    }
});

test('Reconnect and charging acknowledge a settled recovery even before the normal cooldown',async()=>{
    const f=page();
    f.window.send('offline');
    f.advance(3000);
    f.window.send('online');
    assert.deepEqual(f.actions,['feel-concerned-1','agree']);
    f.advance(2000);
    f.window.send('offline');
    f.advance(2000);
    f.window.send('online');
    assert.equal(f.actions.length,2);
    const listeners={};
    const source={level:.1,charging:false,addEventListener:(name,fn)=>{listeners[name]=fn;}};
    const g=page('playful',12,{getBattery:async()=>source});
    await new Promise(setImmediate);
    g.advance(3400);
    source.charging=true;
    listeners.chargingchange();
    assert.deepEqual(g.actions,['feel-reflective-1','feel-relaxed-2']);
});

test('Unhurried reading and recent keys lengthen the pause after an ambient cue',()=>{
    for(const activity of ['reading','typing','skim','pause']) {
        const f=page();
        f.window.send('offline');
        for (let i=0;i<4;i++) {f.advance(6000);f.document.send('pointermove');}
        const pane={id:'app-content',clientHeight:730,scrollHeight:20000,scrollTop:0};
        for(let i=0;i<5;i++) {
            f.advance(900);
            if(activity==='typing') f.document.send('keydown',{isTrusted:true});
            if(activity==='reading'||activity==='skim') {
                pane.scrollTop+=activity==='skim'?2100:120;
                f.document.send('scroll',{target:pane});
            }
        }
        const leave=()=>{f.root.send('pointerleave',{pointerType:'mouse'});f.advance(350);};
        leave();
        assert.equal(f.actions.includes('goodbye'),['skim','pause'].includes(activity),activity);
        if (f.actions.length===1) {
            f.advance(8300);
            leave();
            assert.equal(f.actions.at(-1),'goodbye',activity);
        }
    }
});

test('A theme switch may cut short his pointing at the button, and nothing else',()=>{
    for (const [pose,cut] of [['spot-left-up',true],['catch-book',false]]) {
        const f=page();
        assert.ok(f.window.AmrLife.offer(pose,{priority:5,duration:2300}));
        f.window.send('theme-changed',{detail:'dark'});
        f.advance(700);
        assert.deepEqual(f.actions,cut?[pose,'lights-off']:[pose]);
    }
});

test('A copy and a theme switch are answered at once, even in the middle of unhurried reading',()=>{
    const f=page();
    f.window.send('offline');
    f.advance(3000);
    f.document.send('copy',{isTrusted:true,target:{closest:q=>q==='#app-content'}});
    assert.equal(f.actions.at(-1),'keep-quote');
    f.advance(2500);
    f.window.send('theme-changed',{detail:'dark'});
    f.advance(600);
    assert.equal(f.actions.at(-1),'lights-off');
});

test('Sustained writing is acknowledged only after leaving a safe field on the same page',()=>{
    for (const state of ['long','short','hidden','tool','quiet','dialog','cancel','expired','untrusted','composing','route']) {
        const f=page(state==='quiet'?'quiet':'playful');
        const target={
            get value(){throw Error('No access to the text');},
            matches:()=>true,
            closest:q=>q==='#app-content'||state==='dialog'
        };
        if(state==='tool')f.pose('tool-roi');
        const edit=()=>f.document.send('input',{target,isTrusted:state!=='untrusted',isComposing:state==='composing'});
        f.document.activeElement=target;
        for(let i=0;i<299;i++)edit();
        if(state==='expired')f.advance(610000);
        if(state!=='short')edit();
        f.advance(1000);
        assert.deepEqual(f.actions,[]);
        f.document.activeElement=null;
        f.document.send('focusout',{target});
        if(state==='cancel')f.document.send('pointerdown');
        if(state==='route')f.window.send('hashchange');
        if(state==='hidden'){f.document.hidden=true;f.document.send('visibilitychange');}
        f.advance(850);
        assert.deepEqual(f.actions,state==='long'?['feel-focused-1']:[],state);
        assert.deepEqual(f.captions,[]);
    }
});

test('Optional battery sensing only runs while Playful is enabled, including pending requests',async()=>{
    let reads=0;
    const listeners=new Map();
    const battery={
        charging:false,level:.18,
        addEventListener:(type,fn)=>listeners.set(type,fn),
        removeEventListener:type=>listeners.delete(type)
    };
    const f=page('balanced',12,{getBattery:async()=>{reads++;return battery;}});
    assert.equal(reads,0);
    f.mode('playful');f.mode('quiet');
    await new Promise(setImmediate);
    assert.equal(listeners.size,0);
    f.mode('playful');
    await new Promise(setImmediate);
    battery.level=.15;listeners.get('levelchange')();
    battery.level=.13;listeners.get('levelchange')();
    f.advance(11000);f.document.send('pointermove');f.advance(10000);
    battery.charging=true;listeners.get('chargingchange')();
    assert.deepEqual(f.actions,['feel-reflective-1','feel-relaxed-2']);
    f.media.matches=true;f.media.send('change');
    assert.equal(listeners.size,0);
    f.media.matches=false;f.media.send('change');
    await new Promise(setImmediate);
    assert.equal(listeners.size,2);
    f.document.hidden=true;f.document.send('visibilitychange');
    assert.equal(listeners.size,0);
});

test('An immediate reconnect waits for the expression to finish, never for input or a new task',()=>{
    for(const reason of ['none','pointer','tool','route','hidden','quiet','reduced','cover','caution','flap']){
        const f=page();
        f.window.send('offline');f.advance(330);
        f.window.send('online');f.advance(200);
        assert.deepEqual(f.actions,['feel-concerned-1']);
        if(reason==='pointer')f.document.send('pointerdown');
        if(reason==='tool')f.pose('tool-dataswamp');
        if(reason==='route')f.window.send('hashchange');
        if(reason==='hidden'){f.document.hidden=true;f.document.send('visibilitychange');}
        if(reason==='quiet')f.mode('quiet');
        if(reason==='reduced'){f.media.matches=true;f.media.send('change');}
        if(reason==='cover')f.cover(true);
        if(reason==='caution')f.window.AmrPose.current.activity={tone:'caution'};
        if(reason==='flap')f.window.send('offline');
        f.advance(2000);
        assert.deepEqual(f.actions,reason==='none'?['feel-concerned-1','agree']:['feel-concerned-1'],reason);
    }
});

test('An interrupted recovery cannot swallow the next genuine outage',()=>{
    const f=page();
    f.window.send('offline');f.advance(400);
    f.window.send('online');f.document.send('pointerdown');
    f.advance(11000);f.window.send('offline');
    assert.deepEqual(f.actions,['feel-concerned-1','feel-concerned-1']);
});

test('A missed warning during work cannot produce a stray recovery outside the tool',()=>{
    const f=page();
    f.pose('tool-roi'); f.window.send('offline'); f.advance(3000);
    f.pose('book'); f.window.send('online'); f.advance(5000);
    assert.deepEqual(f.actions,[]);
});

test('Quick settings can hide the page briefly. Only acknowledge a recent matching change on return',()=>{
    for(const state of ['lost','restored','expired','typing','delayed']) {
        const nav={onLine:true}, f=page('playful',12,nav);
        f.document.hidden=true; f.document.send('visibilitychange');
        nav.onLine=false;
        if(state!=='delayed')f.window.send('offline');
        if(state==='restored')nav.onLine=true;
        f.advance(state==='expired'?12000:800);
        assert.deepEqual(f.actions,[]);
        f.document.hidden=false;f.document.send('visibilitychange');
        if(state==='typing')f.document.send('keydown');
        f.advance(1000);
        // Twelve seconds away is long enough for a welcome instead.
        assert.deepEqual(f.actions,['lost','delayed'].includes(state)?['feel-concerned-1']:state==='expired'?['glad-return']:[],state);
    }
});

test('Playful primes only the one sheet required by the offline expression and reconnect',async()=>{
    const navigator={onLine:true,connection:{saveData:false}}, requests=[], steps=[];
    const document={baseURI:'https://example.test/',addEventListener(){}};
    const env={window:{navigator},document,navigator,URL,
        Image:class { set src(url) {
            requests.push([new URL(url).pathname,navigator.onLine]);
            if (navigator.onLine) this.onload(); else this.onerror();
        }},
        matchMedia:()=>({matches:false,addEventListener(){}}),
        IntersectionObserver:class {
            constructor(f){this.f=f;}
            observe(target){queueMicrotask(()=>this.f([{target,isIntersecting:true}]));}
            unobserve(){}
        },
        setTimeout(fn){steps.push(fn);return steps.length;},clearTimeout(){}
    };
    const load=name=>runInNewContext(readFileSync(join(__dirname,'../js/mascot/'+name+'.js'),'utf8'),env);
    load('amr-character');
    env.window.AmrCharacter={install:env.window.AmrCharacter.install,draw(){},clear(){}};
    load('amr-art');
    const art=env.window.AmrArt;
    const f=page('balanced',12,navigator,false,art);
    f.mode('professional');f.mode('quiet');
    navigator.connection.saveData=true;f.mode('playful');
    navigator.connection.saveData=false;f.media.matches=true;f.media.send('change');
    assert.deepEqual(requests,[]);
    f.media.matches=false;f.media.send('change');
    assert.deepEqual(requests,[['/assets/companion/motion/pleased-concerned.webp',true]]);
    const sprite={dataset:{},style:{}};
    f.window.addEventListener('amr-life-play',e=>art.paint(sprite,e.detail.pose));
    async function frames(){
        await new Promise(setImmediate);
        const sequence=[sprite.dataset.frame];
        while(steps.length){steps.shift()();sequence.push(sprite.dataset.frame);}
        return sequence;
    }
    navigator.onLine=false; f.window.send('offline');
    assert.deepEqual(await frames(),['film-pleased-concerned-6','film-pleased-concerned-7','film-pleased-concerned-8']);
    f.advance(2400);
    navigator.onLine=true;f.window.send('online');
    assert.deepEqual(await frames(),['film-pleased-concerned-2','film-pleased-concerned-3','film-pleased-concerned-4']);
    assert.equal(requests.length,1);
});

test('A nap yields to network changes, then resumes on its original clock',()=>{
    for(const [elapsed,rest] of [[91000,'doze'],[244000,'doze']]){
        const f=page();
        f.advance(elapsed);
        assert.equal(f.rest(),rest);
        f.window.send('offline');
        assert.equal(f.actions.at(-1),'feel-concerned-1');
        assert.equal(f.rest(),'');
        f.advance(1610);
        assert.equal(f.rest(),rest);
        f.window.send('online');
        assert.equal(f.actions.at(-1),'agree');
        assert.equal(f.rest(),'');
        f.advance(1400);
        assert.equal(f.rest(),rest);
        assert.ok(!f.postures.includes('wake'));
    }
});

test('A disconnected resting phone stays quiet after a long absence or during an interaction',()=>{
    const old=page();
    old.advance(310000);old.window.send('offline');
    assert.equal(old.rest(),'doze');
    assert.ok(!old.actions.includes('feel-concerned-1'));
    const active=page();
    active.advance(128000); active.window.send('offline');
    active.document.send('pointerdown');active.advance(2400);
    assert.equal(active.rest(),'');
    const boundary=page();
    boundary.advance(89700);boundary.window.send('offline');
    boundary.advance(380);
    assert.equal(boundary.rest(),'');
    boundary.advance(1350);
    assert.equal(boundary.rest(),'doze');
});

test('A second accepted loss has its own recovery even if online events are under 10 s apart',()=>{
    for(const wait of [0,121000]){
        const f=page();
        f.advance(wait);
        f.actions.length=0;
        f.advance(3528);f.window.send('offline');
        f.advance(6654-3528);f.window.send('online');
        f.advance(14954-6654);f.window.send('offline');
        f.advance(15533-14954);f.window.send('online');
        const seats=f.postures.length;
        f.advance(1100);
        assert.deepEqual(f.actions,['feel-concerned-1','agree','feel-concerned-1','agree']);
        assert.equal(f.postures.length,seats,'no seat flashes between the network cues');
        f.advance(1550);
        assert.equal(f.rest(),wait?'doze':'');
        f.window.send('offline');f.window.send('online');
        f.advance(2000);
        assert.equal(f.actions.length,4,'a suppressed outage has no second acknowledgement');
    }
});

test('visible Android quick settings can lose connectivity without an offline event',()=>{
    const listeners={};
    const connection={type:'unknown',addEventListener(name,fn){listeners[name]=fn;}};
    const nav={onLine:true,connection}, f=page('playful',12,nav);
    f.window.send('focus');
    listeners.change();
    assert.deepEqual(f.actions,[]);
    connection.type='none';listeners.change();
    f.window.send('focus');
    f.advance(1700);
    connection.type='wifi';listeners.change();
    f.window.send('online');
    assert.deepEqual(f.actions,['feel-concerned-1','agree']);
    f.advance(11000);
    nav.onLine=false;
    f.window.send('focus');f.advance(1800);
    nav.onLine=true;
    f.window.send('pageshow');
    assert.deepEqual(f.actions,['feel-concerned-1','agree','feel-concerned-1','agree']);
});

test('focus and radio changes stay silent when the reader is using a tool or quiet mode',()=>{
    const nav={onLine:true}, f=page('playful',12,nav);
    f.pose('tool-dataswamp');nav.onLine=false;f.window.send('focus');
    f.pose('book');nav.onLine=true;f.window.send('focus');
    f.mode('quiet');nav.onLine=false;f.window.send('pageshow');
    f.advance(3000);nav.onLine=true;f.window.send('focus');
    assert.deepEqual(f.actions,[]);
});

function reachabilityFixture() {
    const nav={onLine:true,maxTouchPoints:5,connection:{type:'unknown'}};
    const f=page('playful',12,nav);
    const attempts=[];
    f.window.isSecureContext=true;
    f.window.fetch=(url,options)=>new Promise((resolve,reject)=>{
        attempts.push({url,options,resolve,reject});
        options.signal.addEventListener('abort',reject,{once:true});
    });
    function handoff() {
        f.window.send('blur');f.advance(800);f.window.send('focus');
    }
    return {...f,attempts,handoff,nav};
}
const settleProbe=()=>new Promise(r=>setImmediate(r));
test('Android can keep reporting online while both same-origin checks fail, then recover',async()=>{
    const f=reachabilityFixture();
    f.window.send('focus');
    assert.equal(f.attempts.length,0);
    f.handoff();
    f.advance(1901);await settleProbe();
    assert.deepEqual(f.actions,[]);
    f.advance(1901);await settleProbe();
    assert.deepEqual(f.actions,['feel-concerned-1']);
    assert.equal(f.attempts.length,2);
    for (const {url,options} of f.attempts) {
        assert.equal(url,'/robots.txt');
        assert.equal(options.method,'HEAD');
        assert.equal(options.credentials,'omit');
        assert.equal(options.cache,'no-store');
        assert.equal(options.referrerPolicy,'no-referrer');
        assert.equal(options.signal.aborted,true);
    }
    f.advance(3000);
    assert.equal(f.attempts.length,2,'no recurring checks');
    f.handoff(); f.attempts[2].resolve({status:404});await settleProbe();
    assert.deepEqual(f.actions,['feel-concerned-1','agree']);
});
test('a transient network handoff, native online event or hidden app cancels a false alarm',async()=>{
    for(const via of ['recovery','hidden','native','quiet']) {
        const f=reachabilityFixture();
        f.handoff(); f.attempts[0].reject(); await settleProbe();
        assert.equal(f.attempts.length,2);
        if(via==='recovery') f.attempts[1].resolve();
        if(via==='hidden'){ f.document.hidden=true;f.document.send('visibilitychange'); }
        if(via==='native') f.window.send('online');
        if(via==='quiet') f.mode('quiet');
        await settleProbe();f.advance(3200);await settleProbe();
        assert.deepEqual(f.actions,[]);
        assert.equal(f.attempts[1].options.signal.aborted,via!=='recovery');
    }
});
test('network probes respect motion, data saving, active tasks and platform capabilities',()=>{
    for (const guard of ['desktop','save-data','quiet','balanced','reduced','typing','tool']) {
        const f=reachabilityFixture();
        if(guard==='desktop')f.nav.maxTouchPoints=0;
        if(guard==='save-data')f.nav.connection.saveData=true;
        if(['quiet','balanced'].includes(guard))f.mode(guard);
        if(guard==='reduced')f.media.matches=true;
        if(guard==='typing')f.document.activeElement={matches:()=>true};
        if(guard==='tool')f.pose('tool-roi');
        f.handoff();
        assert.equal(f.attempts.length,0,guard);
    }
});
