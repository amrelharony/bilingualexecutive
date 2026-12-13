'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');

// Capture the prop paths separately from the registered body cells. Raster
// registration, fingertip contact and silhouette still need browser checks.
function load() {
    let commands;
    const ctx=new Proxy({}, {
        get:(_,op)=>(...p)=>commands.push([op,...p]),
        set:(_,op,v)=>{commands.push([op,v]);return true;}
    });
    const document={createElement:()=>({style:{},dataset:{},getContext:()=>ctx,setAttribute(){}})};
    const window={},clips=new Map();
    const file=join(__dirname,'../js/mascot/amr-packs.js');
    runInNewContext(readFileSync(file,'utf8'),{window,document},{filename:file});
    const packs=window.AmrPacks;
    packs.install(null,{get:frame=>frame},clips);
    const sprite={appendChild(){}};
    function draw(id,beat){
        commands=[];
        packs.draw(sprite,clips.get(id),beat,id,false);
        return commands;
    }
    return {packs,clips,draw};
}

test('the new miniatures use a variety of full-body drawings, including in the workshop',()=>{
    const {clips}=load();
    const tracks=[...clips.values()].map(c=>c.cells.join('/'));
    assert.ok(new Set([...clips.values()].flatMap(c=>c.cells)).size>=32);
    assert.ok(new Set(tracks).size>=20);
    const workshop=Array.from({length:24},(_,i)=>clips.get('x'+String(81+i).padStart(3,'0')));
    assert.ok(new Set(workshop.map(c=>c.cells.join('/'))).size>=10);
    for (const [id,clip] of clips) {
        assert.ok(new Set(clip.cells).size>=2,id);
        assert.equal(clip.cells.length,8,id);
        assert.equal(clip.still,6,id);
        assert.equal(clip.loop,-1,id);
    }
    for (const [id,source] of [['x001','bookmark-'],['x002','reading~'],['x016','motion-write-'],
        ['x023','reading~'],['x025','controls@'],['x045','audit~'],['x115','play~'],['x116','play~']]) {
        assert.ok(clips.get(id).cells.every(frame=>frame.startsWith(source)),id);
    }
});

test('the corner moves bottom right to bottom left and the shelf filter holds beat five',()=>{
    const {packs,clips,draw}=load();
    const position=i=>{
        const [,x,y]=draw('x108',i).filter(row=>row[0]==='arc').at(-1);
        return [packs.get('x108').mirror?64-x:x,y];
    };
    assert.deepEqual(position(0),[50,49]);
    assert.deepEqual(position(7),[14,49]);
    const target=draw('x112',4);
    assert.notDeepEqual(target,draw('x112',3));
    for(const beat of [5,6,7]){
        assert.deepEqual(target,draw('x112',beat));
        assert.equal(clips.get('x112').cells[4],clips.get('x112').cells[beat]);
    }
});

test('pen reaches the moving bead, radar peg and the highlighted key within the mounted board',()=>{
    const {draw}=load();
    for(const id of ['x015','x025','x038']) {
        const tips=[];
        for(let beat=1;beat<=6;beat++) {
            const marks=draw(id,beat);
            const [,x,y,s]=marks.find(op=>op[0]==='roundRect');
            const [,px,py]=marks.filter(op=>op[0]==='lineTo').at(-1);
            assert.ok(px>x&&py>y&&px<x+s&&py<y+s);
            if(id!=='x038'){
                const [,cx,cy]=marks.filter(op=>op[0]==='arc').at(-1);
                assert.ok(Math.abs(px-(x+s*cx/64))<.01 && Math.abs(py-(y+s*cy/64))<.01);
            }
            tips.push(px);
        }
        assert.ok(Math.max(...tips)-Math.min(...tips)>13,id);
    }
});

test('the plane folds then flies and returns, the yo-yo hand moves, and the cord coils up',()=>{
    const {draw}=load();
    assert.ok(draw('x115',0).some(([op])=>op==='roundRect'));
    assert.ok(draw('x115',2).some(([op])=>op==='closePath'));
    const flight=y=>draw('x115',y).find(([op])=>op==='translate')[2];
    assert.ok(flight(0)-flight(4)>60 && flight(7)-flight(4)>40);
    const wrist=i=>draw('x116',i).find(([op])=>op==='translate');
    assert.notDeepEqual(wrist(0),wrist(3));
    const cord=i=>draw('x114',i).find(([op])=>op==='roundRect')[2];
    assert.ok(cord(0)-cord(7)>45);
});
