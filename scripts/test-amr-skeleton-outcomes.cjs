'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {compileFunction,runInNewContext}=require('node:vm');
const source=name=>readFileSync(join(__dirname,'..','js','mascot','amr-'+name+'.js'),'utf8');

function scene(fullCatalog=false) {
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
    const modules=['scenes','actions','tool-choreography','character','proportions','studio'];
    if(fullCatalog) modules.push('moments','context','stories','packs','gyro-art');
    for(const file of modules) runInNewContext(source(file),env);
    // Bind browser doubles explicitly. Keep pixel loops in this realm to
    // avoid a VM boundary on every typed-array access in the atlas audit.
    const player=source('skeleton').replace('window.AmrSkeleton=','window.internal={mesh,deform,fineMotion,followProp,raster,render};window.AmrSkeleton=');
    compileFunction(player,Object.keys(env))(...Object.values(env));
    runInNewContext(source('art').replace('window.AmrArt = {','window.art={frames,clips,propTrack};window.AmrArt = {'),env);
    return {window,document,seen,handlers,rig:window.AmrSkeleton,art:window.art,
        show:(sprite,visible)=>listener([{target:sprite,isIntersecting:visible}]),
        frame:()=>{const fn=raf;raf=null;now+=93;fn?.(now);}};
}

test('Repeated holds join exactly on the contact cell and settle with one quieter recovery',()=>{
    const {window,rig,art}=scene();
    for (const {ready,release} of Object.values(window.AmrActions.holds)) {
        const start=art.clips.get(ready), first=art.clips.get(release);
        const again=art.clips.get(release+'-again');
        assert.equal(again.cells[0],start.cells.at(-1));
        assert.equal(again.continueFrom.ready,ready);
        const full=art.clips.get(again.continueFrom.scene);
        assert.deepEqual(full.cells,start.cells.slice(0,-1).concat(again.cells));
        assert.equal(full.timing.length,full.cells.length);
        assert.equal(full.loop,-1);
        assert.notDeepEqual(again.cells,first.cells);
        for (const [idx,cell] of full.cells.entries()) {
            const bind=rig.bind(cell);
            const beat=rig.performanceBeat(bind,release,full,idx,.5);
            const parts=rig.sample(bind,.1,.5,0,0,null,null,0,0,0,null,null,beat);
            assert.ok(parts.flat().every(Number.isFinite));
            // One foot is always planted even during heel accents.
            assert.equal(Array.from(parts[11]).join(','),'1,0,0,0');
            const [a,b,tx,ty]=parts[19];
            const toeX=bind.p[12][0]-14, toeY=bind.p[12][1]+14;
            assert.ok(Math.abs(a*toeX-b*toeY+tx-toeX)<1e-6);
            assert.ok(Math.abs(b*toeX+a*toeY+ty-toeY)<1e-6);
        }
    }
});

test('Result accents keep neutral and caution separate from a positive verdict',()=>{
    const {rig}=scene();
    const bind=rig.bind({file:'tool-actions/assessment',index:4});
    const response=(phase,finish)=>rig.performanceBeat(bind,'tool-result',{phase,finish,timing:[500]},0,.5);
    assert.equal(response('first').ink,'glint');
    assert.equal(response('improved','expression@1').ink,'pause');
    for(const phase of ['invalid','worse','same','changed','preview'])
        assert.ok(!['pleased','delighted'].includes(response(phase).mood));
    assert.equal(rig.performanceBeat(bind,'rest',{},0,.5),undefined);
});

test('Tool strokes keep both wrists registered, plant the feet and focus on the edited side',()=>{
    const {window,rig,art}=scene();
    const {followProp}=window.internal;
    for (const tool of window.AmrToolChoreography.tools) {
        const track=art.propTrack(tool,'tool-input','neutral',{tool,control:'text',phase:'work'});
        const bind=rig.bind(track.cells[1]);
        const rest=rig.sample(bind,.1,.36,0,0);
        for(const move of ['press','release','write','scan','adjust','compare','balance','sort','inspect','place','present']) {
            const motion={move,side:'right',level:.8};
            const parts=rig.sample(bind,.1,.36,0,0,motion,'work');
            assert.ok(parts.flat().every(Number.isFinite),tool);
            assert.deepEqual(parts[4],parts[8],tool);
            assert.deepEqual(parts[4],parts[16],tool);
            for(const boot of [12,20]) assert.deepEqual(parts[boot],rest[boot],tool);
            assert.notDeepEqual(parts[4],rest[4],tool);
        }
        if (bind.faceGrip) continue;
        const state={rig:bind,x:0,y:0,eyeX:0,eyeY:0};
        for (const side of ['left','right']) {
            const sign=side==='left'?-1:1;
            for (let i=0;i<10;i++) followProp(state,{move:'press',side},50);
            assert.ok(state.eyeX*sign>0 && state.x*sign>0 && state.eyeY>0,tool);
        }
        for (let i=0;i<15;i++) followProp(state,{move:'present',side:'left'},50);
        assert.ok(Math.abs(state.eyeX)<.01 && Math.abs(state.y)<.01,tool);
        state.tracking={closest:()=>true};
        const before=state.eyeX;
        followProp(state,{move:'write',side:'left'},100);
        assert.equal(state.eyeX,before);
        assert.equal(state.propFocus,null);
    }
});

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
        // The twelve films bring their own movement and are never bent.
        if(cell.file.startsWith('motion/')) {assert.equal(bind,undefined,cell.frame);continue;}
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

test('the twenty flagged presentation drawings stay aligned with their eyes, ground and legs',()=>{
    const {window,rig,art}=scene();
    const flagged=new Set(['psysafety','shadow','maturity','boardtriage','geology','safetyplan',
        'bioniceconomics','vsm','twoinbox','vendor','scaleroadmap','adr','jargonbuilder','fintechattack',
        'escaperoom','bubblesim','gemba','resistneg','bilingual90day','selfdrive']);
    let count=0;
    for(const tool of window.AmrToolChoreography.tools){
        art.propTrack(tool,'tool-input');
        const cell=art.frames.get('prop-'+tool+'-present');
        const {p,detail}=rig.bind(cell);
        if (!flagged.has(tool)) continue;
        count++;
        assert.ok(p[0][1]>=49 && p[0][1]<=57,tool+' head centre');
        assert.ok(detail.eyes.every(({iris})=>Math.abs(iris[1]-p[0][1])<10),tool+' eyes');
        for(let i=0;i<2;i++){
            const hip=p[7+i][1],knee=p[9+i][1],ankle=p[11+i][1];
            assert.ok(hip<knee && knee<ankle,tool+' knee ordering');
            assert.ok(ankle>=222 && ankle<=232,tool+' shoe contact');
            const length=window.AmrProportions.master.sole-hip;
            assert.ok(length>=74 && length<=90,tool+' standing span '+length);
        }
    }
    assert.equal(count,20);
    // A true walking pose keeps its bent knee and crossing ankles.
    const p=rig.bind(art.frames.get('prop-gemba-approve')).p;
    assert.ok(p[11][0]<p[12][0]);
    assert.notEqual(p[9][1],p[10][1]);
});

test('crossed feet keep their own ankle, and a hidden limb cannot turn a prop into a shoe or wrist',()=>{
    const {window,rig,art}=scene();
    for (const id of ['vsfunding','repairkit','unbundle']) art.propTrack(id,'tool-input');
    const points=frame=>window.AmrArt.joints({dataset:{frame}});
    for(const [frame,slot] of [['tool-vsfunding',5],['tool-fintechattack',5],['prop-vsfunding-rest',5],
        ['prop-repairkit-reach',11],['prop-unbundle-use',11]]){
        const bind=rig.bind(art.frames.get(frame));
        assert.ok(bind.p[slot].every(Number.isFinite),frame);
        assert.equal(points(frame)[slot],null,frame);
        assert.ok(points(frame)[slot+1].every(Number.isFinite),frame);
        if(slot===5) assert.ok(bind.detail.digits.filter(d=>d.k===0).every(d=>d.confidence===0));
    }
    const walk=points('motion-walk-4'),lean=points('efficiency@7');
    assert.ok(walk[12][0]<.4 && walk[11][0]>.5);
    assert.ok(lean[11][0]<.17 && lean[12][0]>.23);
});

test('Local pupil, brow and finger movements are independent of the head and wrist transforms',()=>{
    const {window,rig}=scene();
    // Both hands in the original standing fixture are in pockets. Check
    // independently moving fingers on the landing drawing with open palms.
    const bind=rig.bind({file:'amr-motion-land',index:3});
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

test('Ear contact follows the skull while the pocket hand follows the belt',()=>{
    const {rig}=scene();
    for(const slot of [3,4]) {
        const cup=rig.bind({file:'amr-motion-curious',index:slot});
        assert.ok(cup.detail.digits.filter(d=>d.k===0).every(d=>!d.confidence));
        const parts=rig.sample(cup,1,.5,.9,.3);
        assert.deepEqual(parts[8],parts[0]);
        const offset=([a,b,c,d],[x,y])=>[a*x-b*y+c,b*x+a*y+d];
        const ref=offset(parts[3],cup.p[6]), wrist=offset(parts[16],cup.p[6]);
        assert.ok(Math.hypot(ref[0]-wrist[0],ref[1]-wrist[1])<.6);
    }
    assert.ok(rig.bind({file:'amr-motion-high-five',index:4}).fixedEyes);
    assert.equal(rig.expression({pose:'ear'},80).name,'attentive');
    assert.equal(rig.expression({pose:'approve'},80,'invalid').name,'uncertain');
    assert.equal(rig.expression({pose:'approve'},80,'improved').name,'pleased');
});

test('reading gaze, head turns and a single acknowledgment keep the illustrated body independent',()=>{
    const {rig,art}=scene();
    const bind=rig.bind(art.clips.get('weather-cold').cells.at(-1));
    const still=rig.sample(bind,.95,1,0,0,null,null,0,0);
    const head=rig.sample(bind,.95,1,.83,0,null,null,0,0);
    const nod=rig.sample(bind,.95,1,0,0,null,null,0,0,1);
    for(const action of [head,nod]) {
        assert.notDeepEqual(action[3],still[3]);
        action.forEach((part,k)=>{if(k!==3)assert.deepEqual(part,still[k]);});
    }
});

test('scarf turns articulate the upper body and loose ends without tipping either shoe',()=>{
    const {rig,window:{internal:{mesh,deform}}}=scene();
    for (const file of ['scenes/weather-cold','scenes/weather-wind']) for(let index=0;index<4;index++) {
        const bind=rig.bind({file,index}),uv=new Float32Array(25*33*2);
        const turn=sign=>rig.sample(bind,1,.6,sign,0,null,null,0,sign,0,null,null,
            {shoulder:sign,weight:4*sign,knees:3,heel:.1,freeSide:sign===1?0:1});
        const left=turn(-1),right=turn(1);
        for (const k of [0,9,10,11,17,18,19]) assert.deepEqual(left[k],right[k],file+' fixed lower body');
        for (const k of [11,19]) assert.deepEqual([...left[k]],[1,0,0,0]);
        for (const k of [2,3,8,16]) assert.notDeepEqual(left[k],right[k],file+' torso, head and grip');
        deform(mesh(bind),left,uv,true,bind.scarf,0);
        const rest=uv.slice();
        deform(mesh(bind),left,uv,true,bind.scarf,.09);
        assert.ok(uv.some((n,i)=>Math.abs(n-rest[i])>.4),file+' '+index+' fringe moves');
        for(let i=0;i<uv.length;i++) {
            const y=Math.floor(i/50)*8;
            if(y<72 || y>200) assert.equal(uv[i],rest[i]);
        }
    }
    for (const css of ['assets/amr-page.css','assets/amr-life.css','assets/amr-character.css',
        'assets/companion-sprites.css','assets/amr-studio.css','human-ai/amr-figure.css']) {
        const sheet=readFileSync(join(__dirname,'..',css),'utf8');
        assert.doesNotMatch(sheet,/(?:transform|rotate|translate):[^;]*var\(--amr-(?:tilt-x|lean|shoulders-)/);
        assert.doesNotMatch(sheet,/animation:\s*amr-(?:peek|quiet-breath|breathe|cheer|greet|listen)\b/);
    }
});

test('both scarf packs preserve every lower-leg pixel across opposite tilts and breaths',()=>{
    const {rig,window:{internal:{mesh,deform,fineMotion,raster}}}=scene();
    // An opaque, high-contrast texture makes subpixel drift visible in the output.
    const src=Uint32Array.from({length:192*256},(_,i)=>0xff000000|((i*871733)&0xffffff));
    for(const file of ['scenes/weather-cold','scenes/weather-wind']) for(let index=0;index<4;index++) {
        const bind=rig.bind({file,index}),grid=mesh(bind);
        const state={rig:bind,width:192,src,dst:new Uint32Array(src.length),list:Array.from({length:800},(_,i)=>i).filter(i=>i%25!==24),
            uv:new Float32Array(25*33*2),fine:new Float32Array(src.length*2)};
        const row=Math.min(bind.p[9][1],bind.p[10][1]);
        for(const [sign,time] of [[-1,.7],[1,3.2],[0,5]]) {
            Object.assign(state,{time,x:sign,y:0,eyeX:sign,eyeY:0,performance:{shoulder:sign}});
            const parts=rig.sample(bind,time,.6,sign,0,null,null,0,sign,0,null,null,state.performance);
            deform(grid,parts,state.uv,true,bind.scarf,.09*sign);
            fineMotion(state,parts,.6);
            raster(state);
            const first=row*192;
            assert.ok(state.dst.subarray(first).every((v,i)=>v===src[first+i]),file+' '+index+' lower legs');
            assert.ok(state.dst.subarray(0,first).some((v,i)=>v!==src[i]),file+' '+index+' upper motion');
        }
    }
});

test('opposite held phone angles preserve planted feet on every registered drawing in both readers',t=>{
    const {window,rig,art}=scene(true);
    const {mesh,render}=window.internal;
    window.AmrStage={};
    for(const tool of window.AmrToolChoreography.tools) art.propTrack(tool,'tool-input');
    const poses=new Map();
    function add(cell) {
        if(cell.file.startsWith('motion/')) return;
        const bind=rig.bind(cell);
        assert.ok(bind,cell.frame);
        poses.set(bind.file+':'+bind.slot,bind);
    }
    for(const cell of art.frames.values()) add(cell);
    let studio=0;
    for(const clip of art.clips.values()) {
        if(clip.cells[0]?.atlas==='studio-rig') {studio++;continue;}
        for(const cell of clip.cells) add(cell);
    }
    assert.equal(studio,6);
    assert.equal(poses.size,1813);
    // Give every texel a distinct colour. Even a fraction of a pixel of
    // drift changes the readback, including in otherwise transparent areas.
    const src=Uint32Array.from({length:192*256},(_,i)=>0xff000000|((i*871733)&0xffffff));
    const surface={g:{putImageData(){}}};
    const dst=new Uint32Array(src.length),fine=new Float32Array(src.length*2);
    const uv=new Float32Array(25*33*2);
    const hosts=[-1,1].map(sign=>{
        const host={dataset:{},style:{getPropertyValue:k=>({'--amr-tilt-x':String(sign),'--amr-lean':sign*10+'deg'})[k] || ''}};
        window.AmrGyroArt.connect(host,{read:()=>({x:sign,y:.55*sign,z:.72*sign,vx:0,vy:0,vz:0})});
        for(let t=0;t<1200;t+=50) window.AmrGyroArt.follow(host,t);
        return host;
    });
    let fixed=0,walk=0,air=0,responsive=0;
    for(const [id,b] of poses) {
        const grid=mesh(b);
        const legStart=Math.floor(Math.min(208,b.p[11][1]-8,b.p[12][1]-8)/8);
        const stationary=!b.air && !b.gait;
        if(b.air) air++; else if(b.gait) walk++; else fixed++;
        // Render the complete deformation and fingertip field. Rasterize
        // only the rows under test, using the production sampler.
        const list=[];
        for(let row=legStart;row<32;row++) for(let x=0;x<24;x++)list.push(row*25+x);
        const first=legStart*8*192;
        const reacts=stationary && !b.fixed && !b.dialogue && !b.faceGrip && !b.seated;
        if(reacts) responsive++;
        for(const book of [1,2]) {
            const head=[];
            for(const [i,host] of hosts.entries()) {
                const sign=i?1:-1;
                const state={rig:b,surface,src,dst,uv,fine,list,mesh:grid,width:192,pose:'rest',duration:700,
                    time:i?3.2:.7,last:1100,start:0,x:0,y:0,emphasis:0,turn:0,shoulder:sign,fringe:sign,
                    tracking:book===1?host:null,balanceHost:host};
                dst.fill(0,first);
                render({dataset:{}},state,1200);
                assert.ok(uv.every(Number.isFinite),id);
                if(stationary) assert.equal(Buffer.compare(Buffer.from(dst.buffer,first*4),
                    Buffer.from(src.buffer,first*4)),0,id+' book '+book+' sign '+sign);
                const [x,y]=b.p[0];
                head.push(uv[2*(Math.round(y/8)*25+Math.round(x/8))]);
                if(reacts) assert.equal(Math.sign(state.turn),sign,id);
            }
            if(reacts) assert.ok(Math.abs(head[0]-head[1])>.25,id+' head follows the turn');
        }
    }
    assert.deepEqual({fixed,walk,air,responsive},{fixed:1761,walk:20,air:32,responsive:1690});
    t.diagnostic(poses.size+' poses × 2 readers × 2 endpoints, '+fixed+' planted');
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
