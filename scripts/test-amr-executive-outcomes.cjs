const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.join(__dirname,'../js/mascot/',name+'.js'),'utf8');
const load = (name,context) => vm.runInNewContext(source(name),context,{filename:name+'.js'});
function createDirector() {
    const window={};
    const ctx={window,Intl};
    for(const file of ['amr-scenes','amr-actions','amr-character','amr-tool-choreography','amr-props']) load(file,ctx);
    const setup={...ctx, navigator:{},URL,document:{baseURI:'https://example.org/',addEventListener(){}},
        IntersectionObserver:class{},matchMedia:()=>({matches:false,addEventListener(){}})};
    const original=window.AmrCharacter;
    let library;
    window.AmrCharacter={...original,install(reg,frames,clips){
        original.install(reg,frames,clips);
        library=clips;
    }};
    load('amr-art',setup);
    return {library,director:window.AmrCharacter,tools:window.AmrToolChoreography};
}
test('all executive cues ship, have complete timing and valid reduced-motion contact frames',()=>{
    const {library,director}=createDirector();
    const ids=Object.values(director.groups).flat();
    assert.equal(new Set(ids).size,ids.length);
    const sources=new Set();
    for(const [id,clip] of library) {
        assert.equal(clip.cells.length,clip.timing.length,id);
        assert.ok(clip.cells[clip.still],id+' still frame');
        assert.ok(clip.loop>=-1 && clip.loop<clip.cells.length,id+' loop');
        assert.ok(clip.timing.every(ms=>ms>0 && Number.isFinite(ms)),id+' timing');
        for (const cell of clip.cells) {
            assert.ok(cell?.url,id);
            if(cell.atlas.startsWith('exec-')) sources.add(cell.frame);
            const disk=path.join(__dirname,'..',new URL(cell.url).pathname);
            assert.ok(fs.existsSync(disk),disk);
        }
    }
    // The other cells of these sheets have a finished drawing in their place.
    assert.equal(sources.size,34);
    assert.equal(director.groups.Motion.length,45);
    assert.equal(director.groups.Expressions.length,44);
    assert.equal(director.groups.Attention.length,36);
    assert.equal(director.groups.Coaching.length,55);
    assert.equal(director.groups['Hand gestures'].length,60);
});
test('advice uses the receipt, preview and repetition take precedence over tone',()=>{
    const {library,director}=createDirector();
    for(const mode of ['coach','challenge','explain','translate','progress']){
        const pick=(activity,tool='roi')=>director.coaching(mode,activity,tool);
        assert.equal(pick({preview:true,tone:'positive'}),'guide-'+mode+'-example');
        assert.ok(pick({repeated:true,tone:'positive'}).endsWith('-same'));
        assert.ok(pick({phase:'improved',tone:'caution'}).endsWith('-caution'));
        assert.ok(pick({historical:true}).endsWith('-returning'));
        assert.ok(pick(null).endsWith('-review'));
        assert.ok(pick(null,null).endsWith('-intro'));
        for(const phase of ['first','same','changed','worse','improved'])
            assert.ok(library.has(pick({phase})));
    }
    assert.equal(director.coaching('boardroom'),undefined);
});
test('coaching selects an appropriate final and still across all ordinary directions and tones',()=>{
    const {library,director}=createDirector();
    const endings=clip=>[clip.cells.at(-1).frame,clip.cells[clip.still].frame];
    const concerned=['film-check-again-3','film-pleased-concerned-6'];
    const matrix={
        neutral: ['first','same','changed','improved','worse'],
        positive:['positive','same','positive','improved','worse'],
        caution: ['caution','caution','caution','caution','worse']
    };
    for(const mode of ['coach','challenge','explain','translate','progress']){
        const guide=(result)=>director.coaching(mode,result,'roi');
        for(const [tone,expected] of Object.entries(matrix)){
            ['first','same','changed','improved','worse'].forEach((phase,i)=>{
                const id=guide({tone,phase});
                assert.equal(id,'guide-'+mode+'-'+expected[i]);
                const clip=library.get(id);
                if(tone==='caution'||phase==='worse'){
                    assert.ok(endings(clip).every(x=>concerned.includes(x)),id);
                    assert.ok(clip.cells.every(c=>!/^film-(?:talk-[2-7]|startle|listen-think|point-left)/.test(c.frame)),id);
                    assert.ok(!clip.effect,id);
                } else if(['improved','positive'].includes(expected[i])){
                    assert.ok(clip.cells.every(c=>!/^film-(?:pleased-concerned-6|good-result-2)$/.test(c.frame)),id);
                }
            });
        }
        const ends=['caution','improved','positive'].map(k=>endings(library.get('guide-'+mode+'-'+k))[0]);
        assert.equal(new Set(ends).size,3,mode);
        assert.equal(guide({tone:'caution',repeated:true}),'guide-'+mode+'-caution');
        assert.equal(guide({tone:'caution',historical:true}),'guide-'+mode+'-caution');
    }
    const moods=director.groups.Expressions.map(id=>library.get(id));
    for(const clip of moods.filter(c=>c.mood==='concerned')){
        assert.ok(endings(clip).every(x=>concerned.includes(x)));
        assert.ok(clip.cells.every(c=>!/^film-(?:talk-[2-7]|startle|listen-think)/.test(c.frame)));
    }
    assert.ok(new Set(moods.map(c=>endings(c)[0])).size>=10);
    const all=moods.concat(director.groups.Coaching.map(id=>library.get(id)));
    assert.equal(new Set(all.map(c=>c.cells.map(x=>x.frame).join('/'))).size,94);
});
test('raising a hand holds the palm up and leaves the jump and landing for the finish',()=>{
    const {library}=createDirector();
    const hand=phase=>library.get('raise-hand-'+phase);
    const hold=hand('hold');
    assert.equal(hold.cells.at(-1).index,3);
    assert.equal(hold.cells[hold.still].index,3);
    assert.deepEqual(['reach','hold','finish'].flatMap(k=>[...hand(k).cells].map(c=>c.index)),[0,1,2,3,4,5,6,7]);
});
test('every tool has a valid plan for all eleven previewable stages',()=>{
    const {tools}=createDirector();
    const inputs=['start','work','edit','invalid','calculating'];
    const results=['preview','first','improved','same','worse','changed'];
    assert.equal(tools.tools.length,163);
    for(const tool of tools.tools) for(const phase of inputs.concat(results)){
        const plan=tools.plan({tool,phase,tone:phase==='worse'?'caution':'neutral'},
            inputs.includes(phase)?'tool-input':'tool-result');
        assert.equal(plan.phase,phase,tool);
        assert.equal(plan.order.length,plan.timing.length);
        assert.ok(plan.order.length>0 && plan.order.every(f=>f>=0&&f<6),tool);
    }
});
function events() {
    const all={};
    return {
        addEventListener(name,fn){(all[name] ||= []).push(fn);},
        fire(name,detail){for (const fn of all[name]||[]) fn({detail});}
    };
}
function awareness(store=new Map()){
    const actor={dataset:{}};
    const document={...events(),querySelector:s=>s==='.amr-page-figure'?actor:null};
    const window={...events(),AmrLife:{mode:'balanced'},AmrPose:{scenes:[{kind:'time',pose:'time-morning'}]},
        safeStorage:{getJSON:key=>store.get(key),setJSON:(key,v)=>store.set(key,v),remove:k=>store.delete(k)}};
    const ctx={window,document,matchMedia:()=>({matches:false}),setTimeout:()=>1,clearTimeout(){}};
    load('amr-character',ctx);load('amr-awareness',ctx);
    return window;
}
test('Cairo routine continues across reload, fasting hours skip drinks and meals',()=>{
    const store=new Map();
    const one=awareness(store).AmrAwareness;
    assert.equal(one.next([],false,[]),'clock-in');
    one.played('clock-in');
    const two=awareness(store).AmrAwareness;
    assert.equal(two.next([],false,[]),'coffee-break');
    assert.equal(two.next(['iftar-clock','summer-jacket'],false,[]),'iftar-clock');
    assert.equal(two.next(['iftar-clock','summer-jacket'],false,['iftar-clock']),'summer-jacket');
});
test('previews leave no mood and real concerns never carry into a new visit',()=>{
    const store=new Map(),win=awareness(store);
    const result=activity=>win.fire('amr-pose-change',{pose:'tool-result',activity});
    result({preview:true,phase:'improved',tool:'roi'});
    assert.equal(store.size,0);
    result({phase:'worse',tool:'roi',caption:'private text',metric:{value:77343}});
    assert.equal(win.AmrAwareness.mood,'concerned');
    assert.doesNotMatch(JSON.stringify([...store.values()]),/private|77343|roi/);
    assert.equal(awareness(store).AmrAwareness.mood,'relaxed');
    result({phase:'first',tool:'roi',kind:'lookup',tone:'positive'});
    assert.equal(win.AmrAwareness.mood,'relaxed');
    result({phase:'worse',tool:'roi'});
    win.fire('amr-pose-change',{pose:'at-rest'});
    assert.equal(win.AmrAwareness.mood,'relaxed');
    win.fire('amr-sync-scope-change');
    assert.equal(store.size,0);
});
