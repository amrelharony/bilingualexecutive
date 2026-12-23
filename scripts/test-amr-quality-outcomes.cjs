'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {library,audit,inspectMesh}=require('./check-amr-quality.cjs');

test('Full sprite quality gate checks the signed artwork and every installed performance',t=>{
    const {stats,issues}=audit();
    t.diagnostic(JSON.stringify(stats));
    assert.deepEqual(issues,[]);
    assert.equal(stats.tools,163);
    assert.equal(stats.plans,stats.tools*4*11);
    assert.ok(stats.sheets>=285&&stats.bindings>=1813&&stats.entries>=2375);
    // Carrying, walking and sleeping are films now, with no joints to bend between keys.
    assert.equal(stats.poses,2*stats.bindings);
    assert.ok(stats.clips>=1030&&stats.transitions>=14250&&stats.studio>=6);
});

test('The gate detects a reversed cell and a drifting edge',()=>{
    const uv=new Float32Array(25*33*2);
    assert.equal(inspectMesh(uv).min,64);
    uv[2*(25*9+13)]=10;
    uv[0]=.5;
    const result=inspectMesh(uv);
    assert.ok(result.min<0&&result.boundary===.5&&result.offset===10);
});

test('Posture eases across prop keys with the feet planted and the wrists still touching',()=>{
    const {art,physics,skeleton}=library();
    const key=id=>skeleton.bind(art.frames.get('prop-mysteryshop-'+id));
    const a=key('reach'),b=key('use');
    const entry=physics.transition(a,b);
    const first=physics.settle(entry,0,300),half=physics.settle(entry,90,300);
    assert.ok(first&&half);
    for(const k of Object.keys(first))assert.equal(half[k],first[k]*.5);
    assert.equal(physics.settle(entry,180,300),undefined);
    const parts=skeleton.sample(b,1,.3,0,0,null,'work',0,0,0,null,first);
    for (const i of [11,19])assert.deepEqual([...parts[i]],[1,0,0,0]);
    for (const i of [8,16])assert.equal(parts[i],parts[4]);
    assert.equal(physics.transition(a,skeleton.bind(art.clips.get('run-right').cells[0])),undefined);
    const focus={rig:b,eyeX:0,eyeY:0,x:0,y:0,shoulderX:0};
    physics.followProp(focus,{move:'press',side:'right'},55);
    assert.ok(focus.eyeX>focus.x&&focus.x>focus.shoulderX&&focus.shoulderX>0);
});

test('Expression changes lead the neck and stay contextual on warnings and previews',()=>{
    const {window,skeleton}=library();
    let name='curious';
    window.AmrBehavior={expression:()=>name};
    const actor={tracking:{}};
    const e=skeleton.expression(actor,40);
    assert.ok(e.left>e.right&&e.left/.84>e.angle/.044&&e.angle>0);
    name='pleased';
    assert.ok(skeleton.expression(actor,900,'invalid').angle<0);
    assert.ok(skeleton.expression(actor,900,'preview').left<0);
    assert.ok(skeleton.expression(actor,900,'first').dip<0);
    actor.tracking.closest=()=>true;
    assert.ok(Math.abs(skeleton.expression(actor,900).left)<.001);
    assert.ok(Math.abs(skeleton.breathing(.6)-skeleton.breathing(.51))>.02);
    for(let i=0;i<200;i++)assert.ok(Math.abs(skeleton.breathing(i*.05))<=1);
});

test('Pressing, turning and releasing articulate the fingers differently with a fixed grip',()=>{
    const {art,physics,skeleton}=library();
    const rig=skeleton.bind(art.frames.get('prop-mysteryshop-use'));
    const parts=skeleton.sample(rig,.5,.3);
    const s={index:0,rig,x:0,y:0,time:.5,width:192,fine:new Float32Array(192*256*2)};
    function pose(move){
        s.clip={motions:[{move}]};
        physics.fineMotion(s,parts,.4);
        return Buffer.from(s.fine.buffer).toString('base64');
    }
    assert.equal(new Set(['press','turn','release'].map(pose)).size,3);
});

test('Economy mode limits canvas work and preserves the active gesture',()=>{
    const {art,window,physics,skeleton}=library();
    const cell=art.frames.get('prop-mysteryshop-use'),rig=skeleton.bind(cell);
    let economy=false,drawn=0;
    window.AmrBehavior={economy:()=>economy};
    const width=192,height=256;
    const pixels=()=>({data:new Uint8ClampedArray(width*height*4)});
    const s={index:0,rig,x:0,y:0,time:0,start:0,last:0,emphasis:0,duration:700,
        uv:new Float32Array(25*33*2),surface:{canvas:{width,height},g:{
            getImageData:pixels,createImageData:pixels,putImageData(){drawn++;}
        }}};
    physics.render({},s,100);
    const normal=s.interval;
    economy=true;
    physics.render({},s,200);
    const active=s.interval;
    physics.render({},s,900);
    assert.ok(active>normal&&1000/active<=14&&1000/s.interval<=8);
    assert.equal(drawn,3);
    assert.equal(s.fine.byteLength+s.src.byteLength+s.dst.byteLength,786432);
});
