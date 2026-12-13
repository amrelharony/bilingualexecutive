'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const root=join(__dirname,'..');
function app(){
    const window={navigator:{},addEventListener(){}};
    const env={window,URL,document:{baseURI:'https://example.org/',addEventListener(){},getElementById(){},querySelector(){}},
        matchMedia:()=>({matches:false,addEventListener(){}}),IntersectionObserver:class{}};
    for(const file of ['scenes','actions','character','studio','proportions','moments','packs','art','gallery']){
        const src=readFileSync(join(root,'js/mascot/amr-'+file+'.js'),'utf8')
            .replace('window.AmrArt = {','window.clips=clips;window.AmrArt = {');
        runInNewContext(src,env,{filename:file});
    }
    return window;
}
test('all motion and context sprites have unique exposures, valid source art and one finite timeline',()=>{
    const w=app(), names=Object.keys(w.AmrMoments.catalog);
    assert.deepEqual(names.sort(),[...w.AmrScenes.extraIds,'spin','circle-spin','skid-left','skid-right','tickle-zigzag','look-around',
        'device-low','device-charging','device-light','device-dark'].sort());
    const seen=new Set();
    for(const id of names){
        const clip=w.clips.get(id);
        assert.equal(clip.loop,-1);
        assert.equal(clip.moment,id);
        assert.equal(clip.cells.length,clip.timing.length);
        assert.ok(clip.cells[clip.still]);
        const duration=clip.timing.reduce((a,b)=>a+b,0);
        const limit=({'look-around':900,'tickle-zigzag':1240,spin:1500,'circle-spin':1500,'skid-left':1200,'skid-right':1200})[id]||3050;
        assert.ok(duration<=limit,id);
        for(const cell of clip.cells){
            assert.ok(!seen.has(cell.frame),cell.frame);
            seen.add(cell.frame);
            assert.ok(existsSync(join(root,new URL(cell.url).pathname)),cell.url);
        }
    }
    assert.equal(seen.size,121);
});
test('both nine-frame turns retain the Book head, turn through two profiles and land facing the reader',()=>{
    const w=app();
    for(const id of ['spin','circle-spin']){
        const {cells,mirror,still}=w.clips.get(id);
        assert.equal(mirror,id==='circle-spin');
        assert.equal(cells.length,9);
        assert.equal(cells[2].file,'amr-motion-attention');
        assert.equal(cells[2].index,cells[6].index);
        assert.ok(still<2 || still>6,'preview does not require a live portrait canvas');
        assert.equal(cells.at(-1).index,w.clips.get('look-left').cells[0].index);
    }
});
test('battery and theme reactions are short, non-looping cues with distinct names',()=>{
    const w=app();
    const ids=['device-low','device-charging','device-dark','device-light'];
    assert.equal(new Set(ids.map(id=>w.AmrMoments.catalog[id].title)).size,4);
    for(const id of ids){
        const clip=w.clips.get(id);
        assert.equal(clip.cells.length,5);
        assert.equal(clip.loop,-1);
        assert.ok(clip.timing.reduce((a,b)=>a+b,0)<=1450);
        assert.equal(clip.cells[0].file,id.endsWith('charging')||id.endsWith('low')?'life/extras':'life/play');
    }
});
test('scene gallery includes all illustrated commands, filters fasting and honors the seasonal switch',()=>{
    const w=app();
    const all=()=>new Set(w.AmrGallery.list().map(e=>e.id));
    const catalog=all();
    for(const id of Object.keys(w.AmrMoments.catalog))assert.ok(catalog.has(id),id);
    assert.equal([...catalog].filter(id=>/^x\d{3}$/.test(id)).length,124);
    w.AmrPose={scenes:[{kind:'time',fasting:true}]};
    assert.equal(w.AmrGallery.duration('holiday-ramadanSweets'),0);
    assert.ok(w.AmrGallery.duration('holiday-ramadanSuhoor'));
    w.safeStorage={get:k=>k==='amr-seasonal'?'false':null};
    const quiet=all();
    assert.ok(![...quiet].some(id=>/^(holiday|season)-/.test(id)));
    assert.ok(quiet.has('weather-scorch'));
});
