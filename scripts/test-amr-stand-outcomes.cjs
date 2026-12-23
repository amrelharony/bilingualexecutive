const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const read=name=>readFileSync(join(__dirname,'../js/mascot/'+name),'utf8');

// Play the standing figure on a fake canvas and keep what was drawn, and where.
function stage({pose='living',still=false,saveData=false,page=true,mode='playful',seed=11}={}) {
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
    const sprite={dataset:{},isConnected:true,appendChild(){},closest:s=>page && s.includes('page')?figure:null};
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
        // Recognise a picture by its row in the sheet: heads, eyes, mouths.
        const heads=drawn.filter(d=>d.sy===348),eyes=drawn.filter(d=>d.sh===20 && d.sw===89),mouths=drawn.filter(d=>d.sh===54 && d.sw===80);
        const shoes=drawn.find(d=>d.sx===190 && d.sy>150 && d.sh>30),torso=drawn.find(d=>d.sx===2 && d.sy===2);
        return {heads,eyes,mouths,shoes,torso,head:heads.at(-1),all:drawn.length};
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
test('he blinks at uneven intervals and both eyes close together',()=>{
    const s=stage({seed:5}),closed=[];
    let shut=false;
    s.run(60000,false,(p,t)=>{
        const lid=p.eyes.some(e=>e.sy===508 && e.sx===2+3*93);
        if (lid && !shut) closed.push(t);
        shut=lid;
    });
    assert.ok(closed.length>=9 && closed.length<=32,closed.length+' blinks a minute');
    const gaps=closed.slice(1).map((t,i)=>t-closed[i]);
    assert.ok(Math.max(...gaps)-Math.min(...gaps)>900);
});
test('the eyes arrive before the head, and a full turn swaps to the drawn side view',()=>{
    const s=stage({seed:9});
    s.run(600);
    const home=x(s.look().head);
    s.joints['--amr-eyes-x']=-.7;
    const first=s.run(700);
    assert.ok(first.eyes.length && first.eyes.at(-1).sx===2+4*93,'the eyes look left at once');
    assert.ok(Math.abs(x(first.head)-home)<1.6,'the head has not moved yet');
    s.joints['--amr-head-x']=-.8;
    s.run(1300);
    assert.equal(s.look().head.sx,119);
    // While one head melts into the other, both are on screen.
    s.joints['--amr-head-x']=s.joints['--amr-eyes-x']=0;
    let both=0;
    s.run(2100,false,p=>{if (p.heads.length>1) both++;});
    assert.ok(both>=2);
    assert.equal(s.look().head.sx,2);
});
test('his usual smile is closed, and he grins when a visitor comes close',()=>{
    const s=stage({seed:4});
    s.run(900);
    assert.equal(s.look().mouths.at(-1).sx,2,'closed smile');
    const near=s.run(1250,true);
    assert.equal(near.mouths.length,0,'the portrait itself has the open smile');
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
    assert.ok([119,481].includes(field.look().head.sx));
    for (const options of [{still:true},{saveData:true}]) {
        const a=stage(options);
        assert.equal(a.sprite.dataset.rig,'still');
        assert.equal(a.scheduled(),false);
        assert.equal(a.events.pointermove,undefined);
        assert.ok(a.look().all>8,'the whole figure is drawn once');
    }
});
