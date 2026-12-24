const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const read=name=>readFileSync(join(__dirname,'../js/mascot/'+name),'utf8');

// Where each head sits in the sheet: 'front':[2,232,115,173,…]
const names=new Map([...read('amr-stand.js').matchAll(/'([\w-]+)':\[(\d+),(\d+),/g)].map(([,name,x,y])=>[x+','+y,name]));

// Play the standing figure on a fake canvas and keep what was drawn, and where.
function stage({pose='living',still=false,saveData=false,page=true,mode='playful',seed=11,chat}={}) {
    const joints={},events={};
    let frame,contact=false,matrix=[1,0,0,1,0,0],stack=[],drawn=[];
    const times=(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],
        m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];
    const at=(x,y)=>[matrix[0]*x+matrix[2]*y+matrix[4],matrix[1]*x+matrix[3]*y+matrix[5]];
    const g=new Proxy({
        save(){stack.push(matrix);},restore(){matrix=stack.pop();},
        setTransform(...m){matrix=m;},
        translate(x,y){matrix=times(matrix,[1,0,0,1,x,y]);},
        scale(x,y){matrix=times(matrix,[x,0,0,y,0,0]);},
        rotate(a){matrix=times(matrix,[Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0]);},
        drawImage(_,sx,sy,sw,sh,x,y,w,h){drawn.push({sx,sy,sw,sh,from:at(x,y),to:at(x+w,y+h)});}
    },{get:(obj,key)=>obj[key] || (()=>{}),set:(obj,key,value)=>{obj[key]=value;return true;}});
    const canvas={style:{},setAttribute(){},getContext:()=>g,remove(){},
        getBoundingClientRect:()=>({left:200,top:100,width:48,height:64})};
    const document={createElement:()=>canvas,addEventListener:(name,fn)=>{events[name]=fn;},removeEventListener(){},
        activeElement:{getBoundingClientRect:()=>({left:10,top:40,width:40,height:20})}};
    const figure={style:{getPropertyValue:key=>String(joints[key]??'')},hasAttribute:key=>key==='data-amr-contact' && contact};
    const sprite={dataset:{},isConnected:true,appendChild(){},closest:s=>s.includes('beside')?chat && {dataset:{amrBeside:chat}}:page && s.includes('page')?figure:null};
    const random=()=>(seed=seed*16807%2147483647)/2147483647;
    const window={AmrStage:{},AmrLife:{mode}};
    class IntersectionObserver {
        constructor(notify){this.notify=notify;}
        observe(target){this.notify([{target,isIntersecting:true}]);}
        unobserve(){}
    }
    let now=0;
    const world={window,document,navigator:{connection:{saveData}},IntersectionObserver,Math:Object.assign(Object.create(Math),{random}),
        performance:{now:()=>now},requestAnimationFrame(fn){frame=fn;return 1;}};
    for (const key of Object.getOwnPropertyNames(Math)) if (key!=='random') world.Math[key]=Math[key];
    runInNewContext(read('amr-stand.js'),world);
    runInNewContext(read('amr-studio.js'),world);
    const start=next=>window.AmrStudio.draw(sprite,{atlas:'studio-rig'},next,still,{naturalWidth:1024});
    start(pose);
    const look=()=>{
        // Recognise a head by its place in the sheet, and a closing eye by its strip of lid.
        const heads=drawn.flatMap(d=>names.has(d.sx+','+d.sy) ? [{...d,name:names.get(d.sx+','+d.sy)}] : []),lids=drawn.filter(d=>d.sh===3);
        const shoes=drawn.find(d=>d.sx===190 && d.sy>150 && d.sh>30),torso=drawn.find(d=>d.sx===2 && d.sy===2);
        return {heads,lids,shoes,torso,head:heads.at(-1),all:drawn.length};
    };
    return {
        joints,events,sprite,start,look,
        scheduled:()=>!!frame,
        tick(t,active=false) { now=t;drawn=[];contact=active;frame(t);return look(); },
        // 30 drawings a second, like a real page.
        run(until,active=false,each=()=>{}) { for (let t=now+33;t<=until;t+=33) each(this.tick(t,active),t);return look(); }
    };
}
const x=part=>part.from[0];
test('he is never still, his shoes never slide and no two visits look the same',()=>{
    const paths=[3,42].map(seed=>{
        const s=stage({seed}),path=[],feet=new Set();
        s.run(20000,false,p=>{path.push(x(p.torso));feet.add(p.shoes.from.join());});
        assert.equal(feet.size,1,'shoes stay planted');
        const step=Math.max(...path.slice(1).map((v,i)=>Math.abs(v-path[i])));
        assert.ok(step<1.2,'no jump between two drawings: '+step);
        assert.ok(Math.max(...path)-Math.min(...path)>5,'his weight moves from foot to foot');
        return path.map(v=>v.toFixed(1)).join();
    });
    assert.notEqual(paths[0],paths[1]);
});
test('he looks up and down to either side with a head drawn for it, and it comes with its neck',()=>{
    for(const [eyeX,eyeY,name] of [[-.9,-.8,'up-left-5'],[-.2,-.8,'up-left-1'],[0,-.8,'up-2'],[.2,-.8,'up-right-1'],[.9,-.8,'up-right-5'],[-.9,.8,'down-left-2'],[.9,.8,'down-right-2']]){
        const s=stage();
        s.joints['--amr-eyes-x']=s.joints['--amr-head-x']=eyeX;
        s.joints['--amr-eyes-y']=s.joints['--amr-head-y']=eyeY;
        const {head,torso}=s.run(2500);
        assert.equal(head.name,name);
        assert.ok(head.to[1]>torso.from[1]+20*(head.to[1]-head.from[1])/165,'the neck reaches into the collar');
    }
});
test('he blinks at uneven intervals and both eyes close together',()=>{
    const s=stage({seed:5}),closed=[];
    let shut=false;
    s.run(60000,false,(p,t)=>{
        const lid=p.lids.length>0;
        if (lid) assert.equal(p.lids.length%2,0,'both eyes');
        if (lid && !shut) closed.push(t);
        shut=lid;
    });
    assert.ok(closed.length>=9 && closed.length<=32,closed.length+' blinks a minute');
    const gaps=closed.slice(1).map((t,i)=>t-closed[i]);
    assert.ok(Math.max(...gaps)-Math.min(...gaps)>900);
});
test('the eyes arrive before the head, and a full turn passes every drawing on the way',()=>{
    const s=stage({seed:9});
    s.run(600);
    const home=x(s.look().head);
    s.joints['--amr-eyes-x']=-.7;
    const first=s.run(700);
    assert.equal(first.head.name,'left-1','the eyes look left at once');
    assert.ok(Math.abs(x(first.head)-home)<6,'the head has not moved yet');
    const seen=new Set();
    let last=0;
    s.run(1700,false,(p,t)=>{s.joints['--amr-head-x']=-Math.min(.95,(t-700)/800);p.heads.forEach(h=>seen.add(h.name));
        const step=+p.head.name.slice(-1);assert.ok(step>=last && step-last<=1,'one drawing at a time');last=step;});
    assert.deepEqual([...seen],['left-1','left-2','left-3','left-4']);
    // While one head melts into the other, both are on screen.
    s.joints['--amr-head-x']=s.joints['--amr-eyes-x']=0;
    let both=0;
    s.run(2100,false,p=>{if (p.heads.length>1) both++;});
    assert.ok(both>=2);
    assert.equal(s.look().head.name,'front');
});
test('his usual smile is closed, and it widens when a visitor comes close',()=>{
    const s=stage({seed:4});
    s.run(900);
    assert.equal(s.look().head.name,'front','closed smile');
    const near=new Set();
    s.run(1250,true,p=>near.add(p.head.name));
    assert.ok(near.has('pleased') || near.has('grin'),[...near].join());
});
test('a new performance continues from the way he stands',()=>{
    const s=stage({seed:8});
    const before=s.run(9000);
    s.start('poked');
    const after=s.tick(9033);
    assert.ok(Math.abs(x(before.torso)-x(after.torso))<1.2);
});
test('field focus looks at the field, and still or data-saving figures schedule no animation',()=>{
    const field=stage({pose:'follow-field',page:false});
    field.run(500);
    assert.match(field.look().head.name,/left/);
    for (const options of [{still:true},{saveData:true}]) {
        const a=stage(options);
        assert.equal(a.sprite.dataset.rig,'still');
        assert.equal(a.scheduled(),false);
        assert.equal(a.events.pointermove,undefined);
        assert.ok(a.look().all>8,'the whole figure is drawn once');
    }
});
test('beside an open chat he is turned to it, glances at the reader and never looks away from it or up',()=>{
    for (const [chat,toward,away] of [['right',/^right-/,/^left|-left-|^up/],['left',/^left-/,/^right|-right-|^up/]]) {
        const s=stage({page:false,chat}),seen=new Map();
        s.run(90000,false,({head})=>seen.set(head.name,(seen.get(head.name) || 0)+1));
        const all=[...seen.values()].reduce((a,b)=>a+b),share=test=>[...seen].reduce((n,[name,count])=>n+(test(name)?count:0),0)/all;
        assert.equal(share(name=>away.test(name)),0,chat+' '+[...seen.keys()]);
        assert.ok(share(name=>toward.test(name))>.6,chat);
        assert.ok(share(name=>!toward.test(name))>.02,'now and then he looks at the reader');
        // The mouse on the far side of him doesn't turn him away from the chat.
        s.events.pointermove({type:'pointermove',clientX:chat==='right'?-900:1900,clientY:-300});
        s.tick(90033);
        for (let t=90066;t<91600;t+=33) assert.doesNotMatch(s.tick(t).head.name,away);
    }
});
test('on the edge of a phone chat he looks down into it',()=>{
    const s=stage({page:false,chat:'below'}),seen=[];
    s.run(40000,false,({head})=>seen.push(head.name));
    assert.ok(seen.filter(name=>name.startsWith('down')).length>seen.length*.6);
    assert.ok(!seen.some(name=>name.startsWith('up')));
});
test('without motion he is drawn turned to the chat at once',()=>{
    for (const [chat,name] of [['right','right-2'],['left','left-2'],['below','down-1'],[undefined,'front']]) {
        const s=stage({page:false,still:true,chat});
        assert.deepEqual(s.look().heads.map(head=>head.name),[name]);
    }
});
