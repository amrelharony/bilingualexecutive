'use strict';
// Amr beside an open tool, and the joins between two drawings.
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const source=name=>readFileSync(join(__dirname,'../js/mascot/'+name),'utf8');

function bench({mode='playful',pose='tool-roi',cautious=false,free=()=>true,controls=['slider']}={}) {
    let now=0,handle=0;
    const jobs=new Map(),played=[],warmed=[];
    const target=(fields={})=>{
        const listeners={};
        return Object.assign({addEventListener(name,fn){(listeners[name]??=[]).push(fn);},
            send(type,detail={}){for (const fn of listeners[type] || []) fn({type,target:this,...detail});}},fields);
    };
    // A node that matches the listed selectors, as the browser would answer.
    const node=(kind,height=30)=>{
        const own={slider:'[role=slider]',field:'textarea',control:'button',picture:'canvas'}[kind];
        const el={isConnected:true,getBoundingClientRect:()=>({height,width:120}),
            matches:q=>q===':focus-visible' || q.split(',').includes(own),
            closest:q=>q.includes('amr-page-companion') ? null : q.includes('#app-content') || q.split(',').includes(own) ? el : null};
        return el;
    };
    const figure=target(), shell={dataset:{toolOpen:'true'}}, root=target();
    // What the open tool asks for: a slider, a field, both or neither.
    const form={querySelector:q=>controls.includes(q.startsWith('input[type=range]')?'slider':'field') ? {} : null};
    const document=target({documentElement:root,querySelector:q=>q==='.app-shell'?shell:q.includes('#app-content')?form:figure});
    const window=target({AmrLife:{mode,cautious:()=>cautious},AmrPose:{current:{pose}},
        AmrArt:{host:pose=>({radar:'talent-radar'})[pose] || /^tool-(?!(?:input|result)$)(.+)/.exec(pose)?.[1] || '',
            bench:(id,kind)=>({pose:'bench-'+kind+'-'+id,duration:900}),preview:()=>({duration:3000}),warm:pose=>warmed.push(pose)},
        AmrStage:{work(id,duration,urgent){if (!free(urgent)) return false;played.push(id);return true;}}});
    runInNewContext(source('amr-bench.js'),{window,document,performance:{now:()=>now},
        Math:Object.assign(Object.create(Math),{random:()=>.5,floor:Math.floor,max:Math.max,min:Math.min}),
        setTimeout(fn,ms){jobs.set(++handle,{at:now+ms,fn});return handle;},clearTimeout(id){jobs.delete(id);}});
    return {window,document,figure,shell,played,warmed,node,
        tick(ms){const end=now+ms;for(;;){const next=[...jobs].sort((a,b)=>a[1].at-b[1].at)[0];if(!next || next[1].at>end)break;
            jobs.delete(next[0]);now=next[1].at;next[1].fn();}now=end;},
        over(el){document.send('pointerover',{target:el,pointerType:'mouse',buttons:0});},
        click(el){document.send('click',{target:el});},
        go(next){window.AmrPose.current={pose:next};window.send('amr-pose-change');}};
}

test('he answers what the mouse rests on with the tool in his hands, and varies the answer',()=>{
    const s=bench();
    const slider=s.node('slider'),field=s.node('field'),button=s.node('control');
    s.over(slider);s.tick(120);s.over(field);s.tick(120);
    assert.deepEqual(s.played,[],'passing over is not interest');
    s.tick(200);
    assert.deepEqual(s.played,['bench-type-roi']);
    s.over(button);s.tick(400);
    assert.equal(s.played.length,1,'one answer at a time');
    s.tick(1700);
    assert.deepEqual(s.played.slice(1),['bench-reach-roi']);
    s.tick(400);s.over(s.node('control'));s.tick(2200);
    assert.equal(s.played[2],'bench-show-roi');
});

test('small icons are not pictures, and a chart is',()=>{
    const s=bench();
    s.over(s.node('picture',20));s.tick(400);
    assert.deepEqual(s.played,[]);
    s.over(s.node('picture',200));s.tick(400);
    assert.deepEqual(s.played,['bench-show-roi']);
});

test('a press is answered at once, and hammering the same button makes him knock',()=>{
    const s=bench(),button=s.node('control');
    s.click(button);s.tick(80);
    assert.deepEqual(s.played,['bench-press-roi']);
    s.tick(200);s.click(button);s.tick(80);
    assert.deepEqual(s.played,['bench-press-roi','bench-tap-roi'],'no two presses in a row look the same');
    for (let i=0;i<2;i++) {s.tick(200);s.click(button);}
    s.tick(80);
    assert.equal(s.played.at(-1),'knock-glass');
    const count=s.played.length;
    s.click(button);s.tick(80);
    assert.equal(s.played.length,count,'the knock is not cut short');
});

test('he keeps moving while the visitor thinks, seriously after a poor result, and only beside a tool',()=>{
    const s=bench();
    s.tick(40000);
    assert.ok(s.played.length>=4 && s.played.length<=9,s.played.length+' in 40 seconds');
    assert.ok(new Set(s.played).size>=3);
    const done=bench();
    done.go('tool-roi');done.tick(1400);done.go('tool-result');done.tick(6000);
    assert.equal(done.played.length,1,'the result has the stage');
    done.go('tool-roi');done.tick(2900);
    assert.equal(done.played.length,2,'then he goes back to his prop');
    const sorry=bench({cautious:true});sorry.tick(40000);
    assert.ok(sorry.played.length>=4 && sorry.played.every(id=>/^bench-(recheck|close|low|study|test)-roi$/.test(id)),sorry.played.join());
    // The Radar page has no open tool, but he stands beside a prop there too.
    const section=bench({pose:'radar'});
    section.shell.dataset.toolOpen='false';section.tick(40000);
    assert.ok(section.played.length>=4 && section.played.every(id=>id.endsWith('-talent-radar')),section.played.join());
    for (const pose of ['tool-input','tool-result','thinking','living','weather-rain']) {
        const p=bench({pose});p.click(p.node('control'));p.over(p.node('slider'));p.tick(40000);
        assert.deepEqual(p.played,[],pose);
    }
});

test('a new tool is shown once, balanced only answers and quiet does nothing',()=>{
    const s=bench({pose:'living'});
    s.go('tool-kpi');s.tick(1400);
    assert.deepEqual(s.played,['bench-show-kpi']);
    // Only the drawings this tool can call for at any moment are fetched early.
    assert.deepEqual(s.warmed,['bench-press-kpi','bench-follow-kpi']);
    s.go('forge');s.go('tool-kpi');s.tick(1400);
    assert.equal(s.played.length,1);
    assert.equal(s.warmed.length,2);
    const balanced=bench({mode:'balanced'});
    balanced.tick(60000);assert.deepEqual(balanced.played,[]);
    balanced.click(balanced.node('control'));balanced.tick(80);
    assert.deepEqual(balanced.played,['bench-press-roi']);
    for (const mode of ['quiet','professional']) {
        const q=bench({mode});q.click(q.node('control'));q.over(q.node('slider'));q.tick(60000);
        assert.deepEqual(q.played,[],mode);
    }
});

// The joins. A tiny DOM with two drawings whose heads are in different places.
function flow({reduced=false}={}) {
    let now=0;
    const runs=[];
    class Element { animate(frames,options){const run={node:this,frames,options,cancel(){run.cancelled=true;}};runs.push(run);return run;} }
    class KeyframeEffect {}
    Object.defineProperty(KeyframeEffect.prototype,'composite',{value:'add'});
    // Each canvas is described by where the hair is. Pixels are made from that.
    const canvas=hair=>Object.assign(new Element(),{localName:'canvas',width:192,height:256,hair,style:{},className:'',
        classList:{contains(name){return this.owner.className.split(' ').includes(name);}},
        setAttribute(){},remove(){this.parent?.children.splice(this.parent.children.indexOf(this),1);this.parent=null;},
        getContext(){const own=this;return {setTransform(){},clearRect(){own.seen=null;},drawImage(n){own.seen=n.seen || n.hair;},
            getImageData(){
                const data=new Uint8ClampedArray(48*64*4),h=own.seen;
                if (h) for (let y=0;y<64;y++) for (let x=0;x<48;x++) if (Math.abs(x+.5-h.x/4)<=5 && y>=h.y/4 && y<h.y/4+6) data.set([25,24,26,255],(y*48+x)*4);
                return {data};
            }};}});
    const make=hair=>{const c=canvas(hair);c.classList.owner=c;return c;};
    const sprite=Object.assign(new Element(),{children:[],style:{scale:'',transform:''},dataset:{pose:'wave'},isConnected:true,clientHeight:150,offsetHeight:150,
        attributes:new Set(),toggleAttribute(n,on){on?this.attributes.add(n):this.attributes.delete(n);},removeAttribute(n){this.attributes.delete(n);},
        prepend(n){n.parent=this;this.children.unshift(n);}});
    const window={devicePixelRatio:1};
    runInNewContext(source('amr-flow.js'),{window,Element,KeyframeEffect,document:{hidden:false,createElement:()=>make(null)},
        performance:{now:()=>now},getComputedStyle:()=>({transformOrigin:'56px 139.5px'}),Uint8ClampedArray});
    const show=hair=>{const c=make(hair);c.parent=sprite;sprite.children=[c];};
    return {sprite,runs,show,flow:window.AmrFlow,time:ms=>{now+=ms;},
        cut(hair,pose,beat){const old=window.AmrFlow.before(sprite);runs.length=0;show(hair);sprite.dataset.pose=pose;window.AmrFlow.after(sprite,old,beat);
            return {move:runs.find(r=>r.node===sprite),fade:runs.filter(r=>r.node!==sprite),ghost:sprite.children.find(c=>c.className==='amr-ghost')};}};
}
const matrix=run=>run.frames[0].transform.match(/matrix\(([^)]+)\)/)[1].split(',').map(Number);

test('a new drawing starts with its head where the old head was and settles over the shoes',()=>{
    const s=flow();
    s.show({x:88,y:20});
    const {move,ghost,fade}=s.cut({x:104,y:26},'curious',400);
    const [a,b,c,d]=matrix(move);
    assert.deepEqual([a,b],[1,0]);
    // The hair of the new drawing is 220 above the soles, so it lands on the old one.
    assert.ok(Math.abs((104-c*220)-88)<2.5,'head x '+(104-c*220));
    assert.ok(Math.abs(d*220-226)<4.5,'head y '+d*220);
    assert.match(move.frames.at(-1).transform,/matrix\(1,0,0\.0000,1\.0000,0,0\)/);
    assert.equal(move.options.composite,'add');
    assert.ok(ghost,'the old drawing melts underneath');
    assert.ok(fade.length===2);
});

test('steps and very short beats stay sharp, and a change of place is not stretched',()=>{
    const s=flow();
    s.show({x:96,y:20});
    s.cut({x:96,y:20},'walk-left',78);
    const step=s.cut({x:104,y:20},'walk-left',78);
    assert.ok(!step.ghost && !step.move);
    assert.ok(!s.cut({x:104,y:20},'pat',70).ghost);
    const seat=s.cut({x:104,y:90},'sit-read',900);
    assert.ok(seat.ghost && !seat.move);
});

test('a drawing without joints breathes, a gait or a hanging pose does not',()=>{
    const s=flow();
    s.show({x:96,y:20});
    const breathes=()=>s.sprite.attributes.has('data-breathes');
    s.cut({x:96,y:20},'catch-book',400);assert.equal(breathes(),true);
    for (const pose of ['walk-right','lifted','dangle-left','fall']) {s.cut({x:96,y:20},pose,400);assert.equal(breathes(),false,pose);}
    s.sprite.dataset.skeleton='active';s.cut({x:96,y:20},'tool-roi',400);assert.equal(breathes(),false);
});

test('long holds vary a little, contacts and steps never do',()=>{
    const {flow:f}=flow();
    for (const ms of [78,120,200]) assert.equal(f.vary(ms),ms);
    const holds=Array.from({length:60},()=>f.vary(1000));
    assert.ok(Math.min(...holds)>=900 && Math.max(...holds)<=1140 && new Set(holds).size>40);
    assert.equal(f.settle(1),0);assert.equal(f.settle(0),1);
});
