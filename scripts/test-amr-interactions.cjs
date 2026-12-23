'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
function fixture(hour=10) {
    const handlers={}, blocked=new Set(), reduced={matches:false}, document={hidden:false};
    const window={addEventListener:(k,f)=>handlers[k]=f,AmrLife:{mode:'balanced'},
        AmrGallery:{duration:id=>blocked.has(id)?0:2500},
        AmrScenes:{allowed:id=>!blocked.has(id)},AmrArt:{has:()=>true}};
    let t=100;
    vm.runInNewContext(readFileSync(join(__dirname,'../js/mascot/amr-interactions.js'),'utf8'),{
        document,window,Date:class { getHours(){return hour;} },matchMedia:()=>reduced,performance:{now:()=>t}});
    return {...window.AmrInteractions,window,document,reduced,handlers,blocked,tick:n=>t+=n};
}
test('a contact follows through into the portrait without a queue on intermediate taps',()=>{
    const s=fixture();
    assert.equal(s.tap({head:true,side:'left'}),'pat-left');
    const actual=Array.from({length:6},()=>{s.tick(90);return s.tap({})});
    assert.deepEqual(actual,['','knock-glass','','','','dizzy']);
    // The next time he is tapped like this he giggles instead.
    s.tick(1000);s.tap({});s.tick(90);s.tap({});s.tick(90);assert.equal(s.tap({}),'tickle');s.tick(1000);
    s.tick(80);assert.equal(s.tap({head:true,side:'right'}),'pat-right');
    s.tick(1000);assert.equal(s.tap({}),'poke');
});
test('varying patience applies only to deliberate pokes and clears with time or account change',()=>{
    const s=fixture();
    const poke=()=>{s.tick(1100);return s.tap({})};
    assert.deepEqual(Array.from({length:5},poke),['poke','poke','bashful','shrug','shy']);
    s.tick(60000);assert.equal(poke(),'poke');
    s.handlers['amr-sync-scope-change']();
    s.window.AmrLife.mode='playful';
    assert.deepEqual(Array.from({length:5},poke),['poke','poke','poke','poke','bashful']);
});
test('personal scenes continue safely, with no invented tool outcomes, food or celebratory cues',()=>{
    const s=fixture();
    assert.equal(s.tap({pose:'weather-rain'}),'dry-umbrella');
    s.tick(1280);assert.equal(s.tap({pose:'dry-umbrella'}),'weather-drizzle');
    s.tick(1280);s.blocked.add('coffee-break');assert.equal(s.tap({pose:'time-morning'}),'clock-in');
    s.tick(1280);s.blocked.add('holiday-mothersDayCard');assert.equal(s.tap({pose:'holiday-mothersDay'}),'poke');
    s.tick(1280);assert.equal(s.tap({pose:'tool-result'}),'poke');
    s.tick(1280);s.window.AmrLife.cautious=()=>true;
    assert.equal(s.tap({pose:'time-night'}),'listen');
});
test('Quiet, professional, background and reduced motion do not consume the next tap',()=>{
    const s=fixture();
    for(const mode of ['quiet','professional']){s.window.AmrLife.mode=mode;assert.equal(s.tap({}),'')}
    s.window.AmrLife.mode='balanced';s.reduced.matches=true;
    assert.equal(s.tap({}),'');s.reduced.matches=false;s.document.hidden=true;assert.equal(s.tap({}),'');
    s.document.hidden=false;assert.equal(s.tap({}),'poke');
});
test('closed loops and zigzags count while small jitter and straight swipes do not',()=>{
    const {gesture}=fixture();
    const draw=fn=>Array.from({length:40},(_,i)=>fn(i));
    assert.equal(gesture(draw(i=>({x:57+27*Math.sin(i*.16),y:31+25*Math.cos(i*.16)}))),'circle-spin');
    assert.equal(gesture(draw(i=>({x:30*Math.sin(i*.51),y:i*.17}))),'tickle-zigzag');
    assert.equal(gesture(draw(i=>({x:5*Math.sin(i),y:i/5}))),undefined);
    assert.equal(gesture(draw(i=>({x:i*2,y:i}))),undefined);
});
const wave = Array.from({length:19},(_,i)=>({x:-108+10*Math.abs(i%12-6),y:Math.sin(i*.35)*5}));
test('a wave requires three broad horizontal sweeps with two real turns',()=>{
    const {gesture}=fixture();
    assert.equal(gesture(wave),'wave-back');
    assert.equal(gesture(wave.map(({x,y})=>({x:-x,y}))),'wave-back');
    assert.equal(gesture(wave.slice(0,13)),undefined,'back and forth only once');
    assert.equal(gesture(wave.map(({x,y})=>({x:x/2,y}))),undefined,'too narrow');
    assert.equal(gesture(wave.map(({x},i)=>({x,y:i*1.7}))),undefined,'diagonal');
    const correction=[0,10,20,30,40,50,60,53,40,53,61,68,79,84];
    assert.equal(gesture(correction.map(x=>({x,y:1}))),undefined,'correcting a swipe');
});

function nearby(mode='balanced') {
    const {window,document,reduced}=fixture(),offers=[],timers=new Map(),listeners={};
    const actor={dataset:{},getBoundingClientRect:()=>({left:304,top:542,width:48,height:64})};
    const paper={closest:()=>null};
    let now=1000;
    document.addEventListener=(type,fn)=>(listeners[type]??=[]).push(fn);
    document.querySelector=()=>actor;
    window.AmrCharacter={moods:['playful']};
    window.AmrStage={eligible:()=>true,busy:()=>false};
    window.AmrLife={mode,offer:(pose,options)=>{offers.push([pose,options.duration]);return true;}};
    vm.runInNewContext(readFileSync(join(__dirname,'../js/mascot/amr-awareness.js'),'utf8'),{
        document,window,matchMedia:()=>reduced,
        setTimeout(fn,delay){timers.set(fn,now+delay);return fn;},clearTimeout:fn=>timers.delete(fn)
    });
    function tick(ms) {
        now+=ms;
        for(const [fn,due] of timers) if(due<=now){timers.delete(fn);fn();}
    }
    function emit(type,event={}) {
        for (const fn of listeners[type]||[]) fn({type,target:paper,timeStamp:now,...event});
    }
    function sweep(touch=false,during=()=>{},dy=0) {
        wave.forEach(({x,y},i)=>{
            tick(28); during(i);
            const point={identifier:1,clientX:328+x,clientY:570+y+dy};
            if (touch) emit(i?'touchmove':'touchstart',{touches:[point]});
            else emit('pointermove',{...point,isPrimary:true,pointerType:'mouse',pointerId:1});
        });
        if (touch) emit('touchend',{touches:[]});
    }
    return {window,document,reduced,offers,emit,sweep,tick};
}

test('a nearby mouse wave or one-finger wave plays once, then observes cooldown',()=>{
    for (const mode of ['balanced','playful']) for (const touch of [false,true]) {
        const s=nearby(mode);
        s.sweep(touch,i=>{if (i===1 && touch) s.emit('pointercancel',{pointerType:'touch'});});
        s.tick(199);assert.deepEqual(s.offers,[]);
        s.tick(1);assert.deepEqual(s.offers,[['wave-back',2050]]);
        s.sweep(touch);s.tick(250);assert.equal(s.offers.length,1);
        s.tick(3000);s.sweep(touch);s.tick(220);assert.equal(s.offers.length,2);
    }
});
test('a finger can wave on open space above a phone toolbar, but not across the page',()=>{
    for (const [touch,dy,count] of [[true,-145,1],[false,-145,0],[true,-230,0]]) {
        const s=nearby();
        s.sweep(touch,undefined,dy);s.tick(220);
        assert.equal(s.offers.length,count);
    }
});
test('a swipe, touch cancellation, dragging or a control crossing cannot become a wave',()=>{
    for (const stop of ['scroll','touchcancel','dragstart','editor','drawing','multitouch']) {
        const s=nearby();
        s.sweep(true,i=>{
            if (i!==10) return;
            if (stop==='multitouch') s.emit('touchmove',{touches:[{},{}]});
            else if(stop==='editor'||stop==='drawing') {
                const selector=stop==='editor'?'textarea':'canvas';
                s.document.elementFromPoint=()=>({closest:q=>q.includes(selector)});
            } else s.emit(stop);
        });
        s.tick(240);assert.deepEqual(s.offers,[],stop);
    }
});
test('a pending wave yields to real work, caution, motion preferences and page changes',()=>{
    for (const stop of ['quiet','professional','caution','reduced','hidden','tool','busy','selection']) {
        const s=nearby();
        s.sweep();
        if(stop==='quiet'||stop==='professional')s.window.AmrLife.mode=stop;
        if(stop==='caution')s.window.AmrLife.cautious=()=>true;
        if(stop==='reduced')s.reduced.matches=true;
        if(stop==='hidden')s.document.hidden=true;
        if(stop==='tool')s.window.AmrPose={current:{pose:'tool-input'}};
        if(stop==='busy')s.window.AmrStage.busy=()=>true;
        if(stop==='selection')s.document.getSelection=()=>({isCollapsed:false});
        s.tick(240);assert.deepEqual(s.offers,[],stop);
    }
});
test('a face-down pause and a real pickup are distinct and a cancelled sample cannot resume',()=>{
    const s=fixture().sensors();
    assert.equal(s.posture(0,0,-1,0),undefined);
    assert.equal(s.posture(0,0,1,400),undefined);
    s.posture(0,0,-1,500);assert.equal(s.posture(0,0,1,1050),'peek');
    s.posture(0,0,-1,2000);assert.equal(s.posture(0,0,1,2800),undefined);
    s.posture(0,0,1,4100);assert.equal(s.posture(.7,.4,.4,16500),'curious-return');
    s.posture(0,0,-1,29000);s.reset();assert.equal(s.posture(0,0,1,30000),undefined);
});
test('a twist requires sustained one-direction rotation and releases only after slowing',()=>{
    const s=fixture().sensors();
    assert.equal(s.rotation(340,0),undefined);assert.equal(s.rotation(-340,90),undefined);
    assert.equal(s.rotation(-345,170),undefined);assert.equal(s.rotation(-321,260),'spin');
    assert.equal(s.rotation(-400,6000),undefined);
    s.rotation(0,6100);s.rotation(321,6300);s.rotation(340,6375);
    assert.equal(s.rotation(321,6470),'spin');
});
test('visits grow warmer or more active and cool off with elapsed time or an account change',()=>{
    const s=fixture();
    assert.equal(s.temperament().name,'calm');
    s.record('highFive');s.record('thanked');
    assert.equal(s.temperament().name,'affectionate');
    assert.equal(s.temperament().cooldown,.8);
    s.tick(3600000);assert.equal(s.temperament().name,'calm');
    s.record('thrown');s.record('tickle');
    assert.equal(s.temperament().name,'playful');
    assert.equal(s.temperament().pace,1.3);
    s.handlers['amr-mode-change']();
    s.record('shaken');assert.equal(s.temperament().name,'shy');
    for(let i=0;i<4;i++)s.record('poke');
    assert.equal(s.temperament().name,'grumpy');
    s.handlers['amr-sync-scope-change']();
    s.window.AmrLife.mode='quiet';s.record('shaken');
    assert.equal(s.temperament().name,'calm');
    assert.equal(fixture(1).temperament().name,'sleepy');
});
test('patience stays consistent for a series even when repeated pokes change his mood',()=>{
    const s=fixture();
    const series=()=>Array.from({length:5},()=>{s.tick(1200);return s.tap({})});
    assert.deepEqual(series(),['poke','poke','bashful','shrug','shy']);
    s.handlers['amr-mode-change']();
    s.record('tickle');s.record('tickle');
    assert.deepEqual(series(),['poke','poke','poke','poke','bashful']);
});
test('a run needs three genuine, positive outcomes in five minutes and never persists',()=>{
    const s=fixture();
    const finish=(n,more)=>s.completed({tool:'example',tone:'positive',savedAt:n,...more});
    for (const more of [{repeated:true},{preview:true},{historical:true},{comparison:{tradeoff:true}},
        {kind:'lookup'},{phase:'same'},{phase:'worse'},{tone:'caution'}]) assert.equal(finish(7,more),false);
    assert.equal(finish(1),false);assert.equal(finish(1),false);
    assert.equal(finish(2),false);assert.equal(finish(3),true);
    assert.equal(finish(4),false);s.tick(300001);
    assert.equal(finish(5),false);assert.equal(finish(6),false);
    s.handlers['amr-sync-scope-change']();assert.equal(finish(7),false);
});
test('play shortcut respects editing, motion, held keys, idle time and mismatches',()=>{
    const s=fixture(), keys=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','A'];
    const attempt=(opts={})=>keys.map(key=>s.playKey({key,...opts})).filter(Boolean).length;
    assert.equal(attempt({target:{closest:()=>true}}),0);
    assert.equal(attempt({ctrlKey:true}),0);assert.equal(attempt({repeat:true}),0);
    for(const key of keys.slice(0,-1))s.playKey({key});
    s.tick(2050);assert.equal(s.playKey({key:'a'}),false);
    assert.equal(attempt(),1);s.reduced.matches=true;assert.equal(attempt(),0);
});
test('a phone flip does not suppress a separate twist and an immediate repeat is quiet',()=>{
    const s=fixture().sensors();
    const twist=at=>{
        s.rotation(0,at);
        s.rotation(330,at+100);s.rotation(330,at+185);
        return s.rotation(330,at+270);
    };
    s.posture(0,0,-.95,0);
    assert.equal(s.posture(0,0,1,600),'peek');
    assert.equal(twist(2400),'spin');
    assert.equal(twist(4800),undefined);
    s.posture(0,0,-.95,5400);
    assert.equal(s.posture(0,0,1,6700),undefined);
    s.posture(0,0,-.95,8100);
    assert.equal(s.posture(0,0,1,9100),'peek');
});
