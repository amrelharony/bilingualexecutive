const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..','js','mascot',name+'.js'),'utf8');
const baseURI='https://example.com/';
const window={};
vm.runInNewContext(read('amr-studio'),{window,document:{baseURI},URL});
const studio=window.AmrStudio;

test('Studio scenes have complete timelines, an accessible still and installed images',()=>{
    const clips=new Map(),frames=new Map(),art=new Set();
    studio.install((atlas,names,cols,file)=>{
        assert.equal(cols,4);
        art.add('assets/companion/'+file+'.webp');
        names.forEach(frame=>frames.set(frame,{atlas,frame}));
    },frames,clips);
    for (const id of studio.ids) {
        const clip=clips.get(id);
        assert.ok(clip.cells.every(Boolean),id);
        assert.ok(clip.cells[clip.still],id);
        assert.equal(clip.cells.length,clip.timing.length);
        assert.ok(clip.timing.every(ms=>Number.isFinite(ms)&&ms>0));
        if (clip.cells[0].url) art.add(new URL(clip.cells[0].url).pathname.slice(1));
    }
    assert.equal(art.size,7);
    for(const name of art) assert.ok(fs.statSync(path.join(__dirname,'..',name)).size>1000,name);
    assert.equal(clips.get('walk-across').loop,0);
    assert.ok(clips.get('make-umbrella').cells.at(-1).position.endsWith('96.5%'));
    assert.ok(!clips.get('filing-day').cells.some(c=>c.frame==='burden10_6'));
});

test('Small and large multistroke drawings use the same shape rules',()=>{
    const shape=(strokes,k)=>studio.recognize(strokes.map(line=>line.map(([x,y])=>({x:8+x*k,y:5+y*k}))));
    for(const k of [.6,1,2]) {
        assert.equal(shape([[[15,0],[15,95]],[[15,51],[100,51],[100,95]]],k),'chair');
        assert.equal(shape([[[18,90],[18,46],[107,46],[107,6]],[[107,46],[107,90]]],k),'chair');
        assert.equal(shape([[[0,53],[12,19],[50,2],[90,20],[99,53]],[[50,2],[50,100],[63,94]]],k),'umbrella');
        assert.equal(shape([[[4,2],[15,10],[33,27],[56,47],[77,69]]],k),undefined);
    }
    assert.equal(studio.recognize([]),undefined);
    assert.equal(studio.recognize([[{x:1,y:3}]]),undefined);
});

function scene(activity,metric,mode='balanced') {
    const timers=[],events={},offers=[];
    const receipt={savedAt:3,taskKey:'abc',...activity};
    const win={AmrStudio:studio,AmrCharacter:{moods:['relaxed','focused','impressed','proud','curious','confident']},
        addEventListener:(kind,fn)=>events[kind]=fn,AmrPose:{current:{pose:'tool-'+activity.tool},scenes:[{kind:'time',pose:'time-morning'}]},
        AmrLife:{mode,offer:id=>offers.push(id)},AmrStage:{eligible:()=>true},
        AmrResultMemory:{get:()=>({snapshot:{metric:{value:metric}},savedAt:3})}};
    const actor={dataset:{}};
    vm.runInNewContext(read('amr-awareness'),{window:win,document:{querySelector:()=>actor,addEventListener(){}},
        matchMedia:()=>({matches:false}),setTimeout:(fn,t)=>{if(t===5060) timers.push(fn);},clearTimeout(){}});
    events['amr-pose-change']({detail:{pose:'tool-result',activity:receipt}});
    timers.forEach(fn=>fn());
    return {offers,awareness:win.AmrAwareness};
}
test('Only the current committed result can trigger a special prop',()=>{
    assert.equal(scene({tool:'roi'},500).offers[0],'inspect-roi');
    assert.notEqual(scene({tool:'roi'},499).offers[0],'inspect-roi');
    assert.notEqual(scene({tool:'roi',savedAt:1},910).offers[0],'inspect-roi');
    assert.equal(scene({tool:'legacy'},81).offers[0],'debt-pack');
    assert.equal(scene({tool:'legacy',phase:'improved'},33).offers[0],'lighten-load');
    for(const flag of ['preview','repeated','historical'])
        assert.deepEqual(scene({tool:'roi',[flag]:true},810).offers,[]);
    assert.deepEqual(scene({tool:'roi'},810,'quiet').offers,[]);
});
test('Day, weather and holiday props respect context and ordering',()=>{
    const a=scene({tool:'roi'},5).awareness;
    assert.equal(a.next([],false,[]),'arrive-work');
    assert.equal(a.next(['make-umbrella','dry-umbrella'],false,[]),'make-umbrella');
    assert.equal(a.next(['iftar-clock','make-umbrella'],false,[]),'iftar-clock');
    assert.equal(a.next(['make-umbrella','dry-umbrella'],false,['make-umbrella']),'dry-umbrella');
});
