'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const source=name=>readFileSync(join(__dirname,'..','js','mascot','amr-'+name+'.js'),'utf8');

function scene() {
    let listener,raf,now=0;
    const handlers=new Map(),seen=new Set();
    const window={navigator:{connection:{saveData:false}}};
    const document={baseURI:'https://example.test/',addEventListener:(k,v)=>handlers.set(k,v),
        removeEventListener:(k,v)=>{if(handlers.get(k)===v)handlers.delete(k);}};
    const env={window,document,navigator:window.navigator,URL,atob,performance:{now:()=>now},
        matchMedia:()=>({matches:false,addEventListener(){}}),
        IntersectionObserver:class {
            constructor(fn){this.fn=fn;}
            observe(sprite){listener=this.fn;seen.add(sprite);}
            unobserve(sprite){seen.delete(sprite);}
        },
        requestAnimationFrame:fn=>{raf=fn;return 1;},cancelAnimationFrame:()=>{raf=null;}};
    for(const file of ['scenes','actions','tool-choreography','character','proportions','studio']) runInNewContext(source(file),env);
    runInNewContext(source('skeleton').replace('window.AmrSkeleton=','window.internal={mesh,deform,fineMotion};window.AmrSkeleton='),env);
    runInNewContext(source('art').replace('window.AmrArt = {','window.art={frames,clips,propTrack};window.AmrArt = {'),env);
    return {window,document,seen,handlers,rig:window.AmrSkeleton,art:window.art,
        show:(sprite,visible)=>listener([{target:sprite,isIntersecting:visible}]),
        frame:()=>{const fn=raf;raf=null;now+=93;fn?.(now);}};
}

test('Each registered atlas cell including replacements and running has a measured, articulated bind pose',t=>{
    const {window,rig,art}=scene();
    for(const tool of window.AmrToolChoreography.tools) {
        const track=art.propTrack(tool,'tool-input');
        assert.ok(track.cells.every(c=>rig.bind(c)),tool);
    }
    const all=new Set([...art.frames.values(),...art.clips.get('run-right').cells]);
    const sheets=new Set(),poses=new Set();
    for(const cell of all) {
        const bind=rig.bind(cell);
        assert.ok(bind,cell.frame);
        assert.equal(bind.p.length,13);
        assert.equal(bind.detail.eyes.length,2);
        assert.equal(bind.detail.digits.length,10);
        for (const {iris,brow,confidence} of bind.detail.eyes) {
            assert.ok([...iris,...brow,confidence].every(Number.isFinite),cell.frame);
        }
        for (const {tip,root,confidence} of bind.detail.digits) {
            assert.ok([...tip,...root,confidence].every(Number.isFinite),cell.frame);
        }
        assert.equal(bind.file,cell.bindFile || cell.file);
        assert.equal(bind.slot,cell.bindIndex ?? cell.index);
        poses.add(bind.file+':'+bind.slot);sheets.add(bind.file);
        const parts=rig.sample(bind,1.2,.47,.75,-.5,{action:'tap'},'work');
        assert.equal(parts.length,21);
        for(const [c,s,x,y] of parts) {
            assert.ok(Number.isFinite(x+y) && Math.abs(c*c+s*s-1)<1e-6,cell.frame);
        }
        assert.notDeepEqual(parts[2],parts[0]);
        if (!bind.free) {
            assert.deepEqual(parts[8],parts[4]);
            assert.deepEqual(parts[16],parts[4]);
        }
    }
    assert.equal(poses.size,1813);assert.equal(sheets.size,282);
    assert.equal([...art.clips.values()].filter(c=>c.cells[0]?.atlas==='studio-rig').length,6);
    t.diagnostic(poses.size+' registered cells across '+sheets.size+' sheets + 6 studio rig performances');
});

test('Local pupil, brow and finger movements are independent of the head and wrist transforms',()=>{
    const {window,rig}=scene();
    const bind=rig.bind({file:'amr-character',index:0});
    const still=Array.from({length:21},()=>[1,0,0,0]);
    const state={rig:bind,width:192,fine:new Float32Array(192*256*2),time:.78,index:0,x:1,y:-.5};
    const xy=([x,y])=>state.fine[2*(x+y*192)];
    const vertical=([x,y])=>state.fine[2*(x+y*192)+1];
    window.internal.fineMotion(state,still,.4);
    const {eyes,digits}=bind.detail;
    const hands=digits.map(d=>xy(d.tip));
    assert.ok(new Set(hands).size>5);
    assert.ok(eyes.every(e=>Math.abs(xy(e.iris))>.35));
    assert.notEqual(vertical(eyes[0].brow),vertical(eyes[1].brow));
    assert.equal(xy([96,114]),0);
    state.x=-1;
    window.internal.fineMotion(state,still,.4);
    assert.ok(eyes.every(e=>xy(e.iris)>.3));
    assert.deepEqual(digits.map(d=>xy(d.tip)),hands);
    state.time=1.5;
    window.internal.fineMotion(state,still,.4);
    assert.notDeepEqual(digits.map(d=>xy(d.tip)),hands);
});

test('Grounded props, standing feet and dialogue anchors stay planted while other bones respond',()=>{
    const {rig}=scene();
    const sample=(file,index=0,beat)=>rig.sample(rig.bind({file,index}),1,.57,.9,.5,beat);
    const identity=[1,0,0,0];
    const speaking=sample('executive/dialogue');
    assert.deepEqual([...speaking[3]],identity);
    assert.notDeepEqual([...speaking[2]],identity);
    const stressed=rig.sample(rig.bind({file:'executive/dialogue',index:0}),1,.57,.9,.5,null,null,1);
    assert.notDeepEqual(stressed[2],speaking[2]);
    assert.deepEqual(stressed[3],speaking[3]);
    assert.deepEqual(stressed[8],stressed[16]);
    for(const id of [11,19]) assert.deepEqual([...speaking[id]],identity);
    const ladder=sample('executive/summit10',6);
    assert.deepEqual([...ladder[8]],identity);
    assert.notDeepEqual(ladder[7],ladder[8]);
    const wave=sample('amr-motion-wave',3);
    assert.notDeepEqual(wave[6],wave[7]);assert.notDeepEqual(wave[7],wave[8]);
    assert.notDeepEqual(wave[9],wave[10]);
    assert.notDeepEqual(wave[12],wave[20]);
    const run=sample('run',1);
    assert.notDeepEqual(run[11],run[19]);
    const tap=sample('tool-actions/mysteryshop',1,{action:'tap',side:'right'});
    const pencil=sample('tool-actions/mysteryshop',1,{icon:'pencil'});
    assert.notDeepEqual(tap[4],pencil[4]);assert.deepEqual(tap[0],pencil[0]);
    const input=rig.bind({file:'amr-gaze',index:4});
    assert.notDeepEqual(rig.sample(input,1,1,-1,0)[3],rig.sample(input,1,1,1,0)[3]);
});

test('Skin mesh keeps the entire stage boundary stationary and never folds across representative poses',()=>{
    const {window,rig}=scene();
    const {mesh,deform}=window.internal;
    const uv=new Float32Array(25*33*2);
    for(const file of ['tool-actions/mysteryshop','tool-actions/repair','run','life/desk','amr-motion-wave',
        'executive/dialogue','executive/perch','executive/summit10','executive/atelier10','executive/transfer10']) {
        for(let index=0;index<(file.startsWith('tool-')?6:8);index++) {
            const bind=rig.bind({file,index});
            for(const x of [-1,1]) {
                const pose=rig.sample(bind,1.7,.4,x,x,{action:'stamp',side:'right'});
                deform(mesh(bind),pose,uv);
                for(let y=0;y<33;y++) for(let col=0;col<25;col++) {
                    const i=2*(y*25+col);
                    if (y===0 || col===0 || y===32 || col===24) {
                        assert.ok(!uv[i] && !uv[i+1]);continue;
                    }
                    const xx=8+uv[i+2]-uv[i],yy=8+uv[i+51]-uv[i+1];
                    const xy=uv[i+3]-uv[i+1],yx=uv[i+50]-uv[i];
                    assert.ok(xx*yy-xy*yx>0,file+':'+index);
                }
            }
        }
    }
});

test('Reduced motion, data saver, intersection, page visibility and cancellation stop the player',()=>{
    const {window,document,seen,handlers,rig,show,frame}=scene();
    const cell={file:'amr-motion-idle',index:1};
    assert.equal(rig.bind(cell,true),undefined);
    window.navigator.connection.saveData=true;
    assert.equal(rig.bind(cell),undefined);
    window.navigator.connection.saveData=false;
    const sprite={dataset:{},isConnected:true,closest(){},querySelector(){}};
    let draws=0;
    const raw=()=>({data:new Uint8ClampedArray(192*256*4)});
    const surface={canvas:{width:192,height:256},g:{
        getImageData:()=>{const pixels=raw();pixels.data.fill(255);return pixels;},
        createImageData:raw,putImageData:()=>draws++}};
    rig.draw(sprite,rig.bind(cell),surface,'idle',null,0,false);
    frame();assert.equal(draws,0);
    show(sprite,true);frame();assert.equal(draws,1);
    show(sprite,false);frame();assert.equal(draws,1);
    document.hidden=true;handlers.get('visibilitychange')();show(sprite,true);frame();assert.equal(draws,1);
    document.hidden=false;handlers.get('visibilitychange')();frame();assert.equal(draws,2);
    rig.clear(sprite,true);frame();assert.equal(draws,2);
    assert.equal(seen.size,0);assert.equal(sprite.dataset.skeleton,'active');
    assert.ok(!handlers.has('pointermove'));
    rig.draw(sprite,rig.bind(cell),surface,'idle',null,0,false);
    show(sprite,true);sprite.isConnected=false;frame();
    assert.equal(seen.size,0);assert.equal(sprite.dataset.skeleton,undefined);
});
