const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

function fixture(mode='balanced', reduced=false) {
    const saved=new Map();
    const window=Object.assign(new EventTarget(),{
        AmrLife:{mode}, AmrPose:{current:{pose:'forge'}},
        safeStorage:{get:k=>saved.get(k),set:(k,v)=>saved.set(k,v)}
    });
    const context=vm.createContext({window,document:{baseURI:'https://example.test/book/'},
        matchMedia:()=>({matches:reduced}),URL,Event,performance});
    for (const file of ['amr-agile-sheets.js','amr-agile.js'])
        vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/mascot',file),'utf8'),context);
    const page={classList:{contains:v=>v==='amr-page-sprite'},closest:()=>null};
    const avatar={classList:{contains:()=>false},closest:key=>key==='.amr-chat-avatar'};
    return {window, page, avatar, saved, data:window.AmrAgileSheets, api:window.AmrAgile};
}

test('each shipped frame and poster is inside a local, content-addressed WebP sheet',()=>{
    const {data,api}=fixture(), counts={};
    for (const [name,file] of Object.entries(data.files)) {
        const image=fs.readFileSync(path.join(__dirname,'../assets/agile-amr',file));
        assert.equal(crypto.createHash('sha256').update(image).digest('hex').slice(0,8),file.split('.')[1],name);
        assert.equal(image.toString('ascii',12,16),'VP8X',name);
        const w=image.readUIntLE(24,3)+1,h=image.readUIntLE(27,3)+1;
        if (name==='thumbs') { assert.deepEqual([w,h],[16*72,9*84]);continue; }
        assert.equal(w,8*192,name);
        const cellH=name==='base'?208:224;
        assert.equal(h%cellH,0,name);
        counts[name]=8*h/cellH;
    }
    assert.equal(counts.base,88);
    assert.equal(counts.talk,24);
    for(const [name,[rows,loop,still]] of Object.entries(data.clips)){
        assert.ok(loop>=-1&&loop<rows.length,name);
        assert.ok(rows[still],name);
        for(const [ref,ms] of rows) {
            const [pack,slot]=ref.split('/');
            assert.ok(+slot>=0 && +slot<counts[pack],name+' '+ref);
            assert.ok(ms>0,name);
        }
    }
    assert.equal(api.scenes.length,133);
    assert.equal(new Set(api.scenes.map(s=>s.id)).size,133);
    assert.equal(new Set(api.scenes.map(s=>s.thumbnail)).size,133);
});

test('explicit scenes are playable above a tool and finish on their own time even in the alternate outfit',()=>{
    const {api,window,page,avatar,saved}=fixture();
    window.AmrPose.current.pose='tool-dataswamp';
    for(const appearance of ['agile','executive']) {
        api.setAppearance(appearance);
        assert.equal(api.resolve(page,'tool-dataswamp'),undefined);
        assert.equal(api.resolve(page,'tool-input'),undefined);
        assert.equal(api.resolve(page,'tool-result'),undefined);
        for (const {id,label,group,thumbnail} of api.scenes) {
            assert.ok(label&&group&&thumbnail.includes('/book/assets/agile-amr/'));
            const track=api.resolve(page,'agile-scene:'+id);
            assert.equal(track,api.resolve(avatar,'agile-scene:'+id));
            assert.ok(track.cells[track.still].agile);
            assert.equal(api.duration(id),track.timing.reduce((a,b)=>a+b,0));
            assert.ok(api.duration(id)>0);
        }
    }
    assert.equal(saved.get('amr-appearance-v1'),'executive');
    assert.equal(api.resolve(avatar,'at-rest'),undefined);
    assert.equal(api.duration('unknown'),0);
    api.setAppearance('unknown');
    assert.equal(api.appearance,'executive');
});

test('gaze uses the 16 ordered Toolkit frames and ignores jitter near the head and sector edges',()=>{
    const {api,page}=fixture();
    assert.equal(api.bearing(10,10),'center');
    for(let i=0;i<16;i++){
        const vector=t=>[100*Math.sin(t*Math.PI/8),-100*Math.cos(t*Math.PI/8)];
        const look=api.bearing(...vector(i));
        assert.equal(look,'look-'+i);
        assert.equal(api.resolve(page,look).cells[0].index,72+i);
        assert.equal(api.bearing(...vector(i+.56),look),look);
        assert.equal(api.bearing(...vector(i+.84),look),'look-'+((i+1)%16));
    }
});

test('calm preferences, original four-second blink and separate gesture frames survive the port',()=>{
    for (const [mode,reduce] of [['quiet',false],['professional',false],['balanced',true],['balanced',false]]) {
        const {api,page,avatar}=fixture(mode,reduce);
        const resting=api.resolve(page,'time-morning',true);
        assert.equal(api.resolve(avatar,'at-rest'),resting);
        if (mode==='balanced'&&!reduce) {
            assert.equal(resting.duration,4000);
            assert.equal(resting.cells.length,6);
        } else assert.equal(resting.cells.length,1);
        assert.equal(api.resolve(page,'pat-left').cells[0].index,4);
        assert.equal(api.resolve(page,'pat-right').cells[0].index,5);
        assert.equal(api.resolve(page,'strong-land').duration,1100);
        assert.equal(api.resolve(page,'high-five').duration,1040);
        assert.equal(api.resolve(page,'drag-right').cells[0].atlas,'agile-lifted');
    }
});


test('only personal moments carry over on a tap, preserving calendar consent',()=>{
    const {api,window}=fixture('playful');
    assert.equal(api.followUp('agile-rain-1','weather-rain'),'scene.rain.under');
    assert.ok(api.greetingDuration('scene.rain.under')>0);
    assert.equal(api.followUp('agile-goal-1','tool-result'),undefined);
    assert.equal(api.followUp('data','tool-dataswamp'),undefined);
    window.AmrScenes={allowed:()=>false};
    assert.equal(api.followUp('agile-fanous-2','holiday-ramadan'),undefined);
    assert.equal(api.contextScene({pose:'holiday-ramadan'}),undefined);
});
