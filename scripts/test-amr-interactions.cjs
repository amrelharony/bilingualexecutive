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
    assert.deepEqual(actual,['','tickle','','','','dizzy']);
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
