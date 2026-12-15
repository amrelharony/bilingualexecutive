const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const source=readFileSync(join(__dirname,'../js/mascot/amr-studio.js'),'utf8');

// Record the actual canvas draws in the original 1024 × 1536 artwork space.
function stage({pose='living',still=false,saveData=false,page=true}={}) {
    const joints={},events={},images=[],translations=[];
    let frame,contact=false;
    const g=new Proxy({
        drawImage(_, ...args){images.push(args);},
        translate(x,y){translations.push([x,y]);}
    },{get:(obj,key)=>obj[key] || (()=>{})});
    const canvas={style:{},setAttribute(){},getContext:()=>g,
        getBoundingClientRect:()=>({left:200,top:100,width:48,height:64})};
    const document={createElement:()=>canvas,addEventListener:(name,fn)=>{events[name]=fn;},
        activeElement:{getBoundingClientRect:()=>({left:10,top:40,width:40,height:20})}};
    const figure={style:{getPropertyValue:key=>String(joints[key]??'')},
        hasAttribute:key=>key==='data-amr-contact' && contact};
    const sprite={dataset:{},isConnected:true,appendChild(){},closest:()=>page?figure:null};
    const window={AmrStage:{}};
    class IntersectionObserver {
        constructor(notify){this.notify=notify;}
        observe(target){this.notify([{target,isIntersecting:true}]);}
    }
    runInNewContext(source,{window,document,navigator:{connection:{saveData}},IntersectionObserver,
        performance:{now:()=>0}, requestAnimationFrame(fn){frame=fn;return 1;}});
    window.AmrStudio.draw(sprite,{atlas:'studio-rig'},pose,still,{naturalWidth:1024});
    return {
        joints,events,sprite,
        scheduled:()=>!!frame,
        tick(t,active=false) {
            images.length=translations.length=0;
            contact=active;frame(t);
            return {
                iris:images.filter(a=>a[2]===24 && a[3]===18),
                brows:images.filter(a=>a[2]===104 && a[3]===23),
                turns:translations.slice()
            };
        }
    };
}
test('studio eyes, neck and torso use independent page channels, including neutral before the first sample',()=>{
    const a=stage(),b=stage();
    a.events.pointermove({type:'pointermove',clientX:10,clientY:10});
    assert.deepEqual(a.tick(50),b.tick(50),'raw page movement must not bypass input guards');
    a.joints['--amr-eyes-x']=.8;
    const glance=a.tick(100);
    assert.deepEqual(glance.turns,b.tick(100).turns,'eyes move before the neck or shoulders');
    assert.equal(glance.iris.length,2);
    for(const patch of glance.iris) assert.equal(patch[4]-patch[0],4);
    a.joints['--amr-head-x']=.5;
    const neck=a.tick(150).turns;
    assert.ok(neck.some(([x,y])=>x===3&&y===0));
    const neutral=b.tick(150).turns;
    assert.equal(neck.filter((p,i)=>p.join()!==neutral[i].join()).length,1);
    a.joints['--amr-shoulders-x']=.25;
    const body=a.tick(200).turns, rest=b.tick(200).turns;
    assert.ok(body.some(([x],i)=>Math.abs(x-rest[i][0]-1)<.001));
});
test('both eyes close together and reopen gradually without flattening the iris during a squint',()=>{
    const s=stage();
    s.joints['--amr-eyes-x']=-1;
    const heights=[];
    for (let t=1600;t<2250;t+=40) {
        const {iris}=s.tick(t);
        assert.equal(iris.length,2);
        assert.equal(iris[0][7],iris[1][7]);
        heights.push(iris[0][7]);
    }
    const low=Math.min(...heights);
    assert.ok(low<=2 && low>0);
    assert.ok(new Set(heights).size>=5);
    assert.equal(heights[0],heights.at(-1));
    const study=stage({pose:'squint'});
    study.joints['--amr-eyes-x']=1;
    for(const patch of study.tick(810).iris) {
        assert.equal(patch[4]-patch[0],5);
        assert.ok(patch[7]>2 && patch[7]<18);
    }
});
test('a return to eye contact lifts the brows once and settles without moving the body',()=>{
    const a=stage(),b=stage();
    a.tick(100,true);
    const peak=a.tick(335,true);
    assert.equal(peak.brows.length,2);
    assert.deepEqual(peak.turns,b.tick(335).turns);
    assert.equal(a.tick(600,true).brows.length,0);
    assert.equal(a.tick(890,true).brows.length,0);
});
test('preview and field focus keep their targets while still or data-saving figures schedule no animation',()=>{
    const gallery=stage({page:false});
    gallery.events.pointermove({type:'pointermove',clientX:500,clientY:120});
    const preview=gallery.tick(120).iris[0];
    assert.ok(preview[4]>preview[0]);
    const field=stage({pose:'follow-field'}).tick(120).iris[0];
    assert.ok(field[4]<field[0]);
    for (const options of [{still:true},{saveData:true}]) {
        const a=stage(options);
        assert.equal(a.sprite.dataset.rig,'still');
        assert.equal(a.scheduled(),false);
        assert.equal(a.events.pointermove,undefined);
    }
});
