'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
function fixture() {
    const handlers={}, blocked=new Set(), reduced={matches:false}, document={hidden:false};
    const window={addEventListener:(k,f)=>handlers[k]=f,AmrLife:{mode:'balanced'},
        AmrGallery:{duration:id=>blocked.has(id)?0:2500},
        AmrScenes:{allowed:id=>!blocked.has(id)},AmrArt:{has:()=>true}};
    let t=100;
    vm.runInNewContext(readFileSync(join(__dirname,'../js/mascot/amr-interactions.js'),'utf8'),{
        document,window,matchMedia:()=>reduced,performance:{now:()=>t}});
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
    assert.equal(gesture(draw(i=>({x:57+27*Math.sin(i*.16),y:31+25*Math.cos(i*.16)}))),'dizzy');
    assert.equal(gesture(draw(i=>({x:30*Math.sin(i*.51),y:i*.17}))),'wiggle');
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
    assert.equal(s.rotation(-345,170),undefined);assert.equal(s.rotation(-321,260),'dizzy');
    assert.equal(s.rotation(-400,6000),undefined);
    s.rotation(0,6100);s.rotation(321,6300);s.rotation(340,6375);
    assert.equal(s.rotation(321,6470),'dizzy');
});
