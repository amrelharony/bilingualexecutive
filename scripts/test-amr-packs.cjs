'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {join}=require('node:path');

function setup() {
    let commands=[], mounted, depth=0;
    const g = new Proxy({},{
        set(_,key,value){commands.push([key,value]);return true;},
        get(_,key) {
            return (...args)=>{
                if (key==='save') ++depth;
                if (key==='restore') --depth;
                for (const x of args) assert(Number.isFinite(x),key);
                commands.push([key,...args]);
            };
        }
    });
    const sprite={style:{},appendChild(c){assert.equal(mounted,undefined);mounted=c;}};
    const window={addEventListener(){}};
    const document={baseURI:'https://example.test/',addEventListener(){},createElement(tag){
        assert.equal(tag,'canvas');
        return {getContext:()=>g,style:{},dataset:{},setAttribute(){},remove(){mounted=undefined;}};
    }};
    const env={window,document,URL,navigator:{},matchMedia:()=>({matches:false,addEventListener(){}}),IntersectionObserver:class{}};
    for (const name of ['scenes','actions','character','packs','art','gallery']){
        const code=readFileSync(join(__dirname,'../js/mascot/amr-'+name+'.js'),'utf8')
            .replace('window.AmrArt = {','window.clips=clips;window.AmrArt = {');
        runInNewContext(code,env,{filename:name+'.js'});
    }
    const {AmrPacks:packs,clips}=window;
    const frame=(id,beat,still=false)=>{
        commands=[];
        packs.draw(sprite,clips.get(id),beat,id,still);
        assert.equal(depth,0);
        assert.equal(mounted.dataset.pack,id);
        assert.equal(mounted.dataset.beat,still?6:beat);
        assert(commands.some(([name])=>name==='fill'||name==='stroke'));
        return JSON.stringify(commands);
    };
    return {window,packs,clips,sprite,frame,current:()=>mounted};
}

test('124 numbered scenes use their own articulated figure clips and 124 different prop drawings',()=>{
    const {packs,clips,frame,window:w}=setup();
    const stills = new Set();
    const gallery=w.AmrGallery.list().filter(item=>packs.allowed(item.id));
    assert.equal(gallery.length,124);
    assert.equal(new Set(gallery.map(item=>item.label)).size,124);
    for (let i=1;i<=124;i++) {
        const id='x'+String(i).padStart(3,'0');
        const clip=clips.get(id);
        assert.equal(clip.pack,id);
        assert.equal(clip.loop,-1);
        assert.equal(clip.cells.length,8);
        assert.equal(clip.timing.length,8);
        assert.ok(clip.cells.every(cell=>cell.file&&cell.url));
        assert.ok(w.AmrGallery.duration(id)>=1600&&w.AmrGallery.duration(id)<4000);
        const beats=clip.cells.map((_,index)=>frame(id,index));
        assert(new Set(beats).size>=3,id);
        const target=frame(id,0,true);
        assert.equal(target,beats[clip.still]);
        assert(!stills.has(target),id);
        stills.add(target);
    }
    assert.equal(stills.size,124);
});

test('props never stack up or outlive their clip, and unrelated poses receive no thumbnail overlays',()=>{
    const {packs,sprite,current,frame}=setup();
    for (const invalid of ['x000','x125','constructor','time-night','tool-board']){
        assert.equal(packs.allowed(invalid),false);
        packs.thumbnail(sprite,invalid);
        assert.equal(current(),undefined);
    }
    frame('x001',0);
    const first=current();
    frame('x001',1);
    assert.equal(current(),first);
    packs.draw(sprite,null,0,'x001',false);
    assert.equal(current(),undefined);
    packs.thumbnail(sprite,'x124');
    assert.equal(current().dataset.pack,'x124');
    packs.clear(sprite);
    packs.clear(sprite);
    assert.equal(current(),undefined);
});
