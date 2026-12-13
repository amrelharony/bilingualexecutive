const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const script = readFileSync(join(__dirname, '../js/mascot/amr-milestones.js'), 'utf8');

// Drive the same observers and public events as the app. No storage, network
// or clock shared with a user's browser.
function fixture({store=new Map(), landing=false, completed=0, mode='balanced', reduced=false}={}) {
    const effects = [], next = [], poses = [], offers = [], discoveries = [], records = new Map();
    const call = fn => fn();
    let now = 1700000000000, timer = 0, result;
    const timers = new Map();
    function flush(beforeTimers=()=>{}) {
        effects.forEach(call);
        next.splice(0).forEach(call);
        beforeTimers();
        const callbacks = [...timers.values()];
        timers.clear();
        callbacks.forEach(call);
    }
    function target() {
        const listeners = new Map();
        return {
            addEventListener(type, fn) {
                if (!listeners.has(type)) listeners.set(type, []);
                listeners.get(type).push(fn);
            },
            fire(type, detail={}, target) {
                for (const fn of listeners.get(type) || []) fn({detail,target});
            }
        };
    }
    const app = {showLanding:landing, viewMode:'academy', savedToolIds:[],
        metroMap:[{chapters:Array.from({length:10},(_,i)=>({id:i+1,status:i<completed?'completed':'active'}))}]};
    const study = {quiz:{}, notes:{}, bookmarks:[], isBookmarked:id=>study.bookmarks.includes(id)};
    const document = {...target(), body:{classList:{contains:()=>false}},
        querySelector(sel) {
            if (sel === '.app-shell') return {_x_dataStack:[app]};
            if (sel === 'dialog[open]') return this.dialog;
        },
        getElementById(id){return this.dialog === id ? {open:true} : null;}
    };
    const sync = {linked:false};
    const window = {...target(),
        Alpine:{$data:()=>app, store:()=>study, effect:fn=>{effects.push(fn);fn();}, nextTick:fn=>next.push(fn)},
        AmrLife:{mode, offer:(pose,options)=>{poses.push(pose);offers.push(options);return true;}},
        AmrOffice:{discover:id=>{if (!discoveries.includes(id)) discoveries.push(id);}},
        AmrPose:{current:{}},
        AmrMemorySync:{state:()=>sync},
        AmrToolActivity:{lastOutcome:()=>result},
        AmrResultMemory:{get:(tool,key)=>records.get(tool+key), all:()=>[...records.values()],
            latest:tool=>[...records.values()].find(r=>r.snapshot.tool===tool)},
        safeStorage:{get:key=>store.get(key),set:(key,value)=>store.set(key,value),remove:key=>store.delete(key)}
    };
    function run(tool, options={}) {
        result = {tool, taskKey:'private-task', persisted:true, savedAt:++now, ...options};
        const key = tool+result.taskKey;
        const prior = records.get(key);
        result.previousAt = prior?.savedAt;
        if (!result.preview && result.persisted) {
            records.set(key,{savedAt:now,previousAt:prior?.savedAt,snapshot:{tool,kind:options.kind||'result'}});
        }
        window.fire('amr-result-memory-change');
        flush();
        return result;
    }
    runInNewContext(script, {window, document, Date:{now:()=>now}, matchMedia:()=>({...target(),matches:reduced}),
        setTimeout(fn){timers.set(++timer,fn);return timer;}, clearTimeout:id=>timers.delete(id)});
    flush();
    return {app, study, poses, offers, discoveries, document, window, sync, run, store, records, flush, later:ms=>{now+=ms;}};
}

function complete(f,id,beforeTimers) {
    f.app.activeChapterId=id;
    f.flush();
    f.app.metroMap[0].chapters[id-1].status='completed';
    f.app.activeChapterId=null;
    f.flush(beforeTimers);
}

test('entry and return stay quiet outside Playful, even after several days',()=>{
    for (const options of [{},{mode:'quiet'},{mode:'professional'},{mode:'playful',reduced:true}]) {
        const f=fixture({...options,landing:true});
        f.app.showLanding=false;f.flush();
        f.document.hidden=true;f.document.fire('visibilitychange');
        f.later(4*86400000);
        f.document.hidden=false;f.document.fire('visibilitychange');f.flush();
        assert.deepEqual(f.poses,[]);
        assert.deepEqual(fixture({...options,store:f.store}).poses,[]);
    }
});

test('Playful greets at entry on an overview only, once, and never over a tool',()=>{
    const f=fixture({mode:'playful',landing:true});
    assert.deepEqual(f.poses,[]);
    f.app.showLanding=false;f.flush();
    assert.deepEqual(f.poses,['welcome']);
    assert.deepEqual(fixture({mode:'playful',store:f.store}).poses,[]);
    for (const route of ['academy','tools']) {
        f.document.hidden=true;f.document.fire('visibilitychange');
        f.app.viewMode=route;f.flush();f.later(3600000);
        f.document.hidden=false;f.document.fire('visibilitychange');f.flush();
        assert.deepEqual(f.poses,['welcome','welcome-back']);
    }
    const direct=fixture({mode:'playful',landing:true});
    direct.app.viewMode='tools';direct.app.showLanding=false;direct.flush();
    assert.deepEqual(direct.poses,[]);
});

test('bookmarks, quizzes, notes and reader transitions leave inline feedback in charge',()=>{
    for (const mode of ['balanced','playful']) {
        const f=fixture({mode});
        f.poses.length=0;
        f.study.bookmarks.push(5);f.flush();
        f.app.activeChapterId=5;f.flush();
        for (const score of [null,0,5]) {
            f.study.quiz={active:true,score,passed:score===5};f.flush();
            f.study.quiz={active:false};f.flush();
        }
        for (const success of [false,true]) {
            f.study.notes={active:true,get content(){throw Error('note access');}};
            f.flush();
            Object.assign(f.study.notes,{active:false,error:!success,status:success?'Saved on this device':'Not saved'});
            f.flush();
        }
        f.app.activeChapterId=null;f.app.savedToolIds.push('roi');f.flush();
        assert.deepEqual(f.poses,[]);
    }
});

test('one brief chapter acknowledgement follows a real completion, never a restored total',()=>{
    const f=fixture();
    f.app.metroMap[0].chapters[0].status='completed';f.flush();
    assert.deepEqual(f.poses,[]);
    complete(f,5);complete(f,5);
    assert.deepEqual(f.poses,['chapter-done']);
    assert.equal(f.offers[0].caption,'2 of 10 chapters complete.');
    assert.equal(f.offers[0].duration,950);
    const first=fixture();
    complete(first,5);
    assert.deepEqual(first.discoveries,['first-chapter']);
    const gated=fixture({completed:7});
    gated.window.AmrStudio={};
    gated.app.metroMap[0].chapters[8].vip=true;
    complete(gated,8);
    assert.deepEqual(gated.poses,[]);
    assert.deepEqual(gated.discoveries,['climb-progress']);
    const last=fixture({completed:9});
    complete(last,10);last.flush();
    assert.deepEqual(last.poses,['chapter-done']);
    assert.deepEqual(last.discoveries,['graduate']);
    const playful=fixture({mode:'playful',completed:9});
    playful.window.AmrStudio={};
    complete(playful,10);
    assert.deepEqual(playful.poses,['welcome','graduate-ten']);
    assert.deepEqual(playful.discoveries,['graduate-ten']);
});

test('a missed chapter acknowledgement never queues behind a task, scroll, modal or preference change',()=>{
    for (const cancel of [
        f=>f.document.fire('scroll'),f=>f.document.fire('pointerdown'),f=>f.document.fire('input'),
        f=>f.document.fire('keydown'),f=>f.document.fire('focusin'),f=>f.window.fire('amr-task-changing'),
        f=>f.window.fire('amr-sync-scope-change'),f=>f.window.fire('amr-pose-change',{pose:'tool-input'}),
        f=>{f.document.dialog='open';},f=>{f.document.hidden=true;},f=>{f.app.viewMode='tools';},
        f=>{f.window.AmrLife.mode='playful';},f=>{f.document.activeElement={matches:()=>true};},
        f=>{f.window.AmrLife.cautious=()=>true;}
    ]) {
        const f=fixture();
        complete(f,1,()=>cancel(f));f.flush();
        f.app.viewMode='academy';f.document.dialog=null;f.document.hidden=false;f.flush();
        assert.deepEqual(f.poses,[],String(cancel));
        assert.deepEqual(f.discoveries,['first-chapter']);
    }
    for (const options of [{mode:'quiet'},{mode:'professional'},{reduced:true}]) {
        const f=fixture(options);
        complete(f,1);
        assert.deepEqual(f.poses,[]);
        assert.deepEqual(f.discoveries,['first-chapter']);
    }
});

test('five distinct completed tools update the Office silently, excluding previews, failed saves and simulation decisions',()=>{
    for (const mode of ['balanced','quiet','playful']) {
        const f=fixture({mode});
        f.poses.length=0;
        f.run('preview',{preview:true,persisted:false});
        f.run('failed',{persisted:false});
        f.run('midway',{kind:'decision'});
        for (const tool of ['a','b','c','a','d']) f.run(tool);
        f.run('a',{taskKey:'another-task'});
        assert.deepEqual(f.discoveries,[]);
        f.window.AmrPose.current.pose='tool-result';
        f.run('e',{phase:'worse',tone:'caution'});
        f.window.fire('amr-result-memory-change');f.flush();
        f.window.fire('amr-pose-change',{pose:'forge'});f.flush();
        f.run('f');
        assert.deepEqual(f.poses,[]);
        assert.deepEqual(f.discoveries,['five-tools']);
    }
});

test('revisits, edits and consecutive improvements never add a second result gesture or store private task data',()=>{
    const f=fixture({store:new Map([['amr-last-gain-v1','1234']])});
    function visit(id) { f.app.viewMode='tools';f.app.currentTab=id;f.flush(); }
    visit('roi');f.window.fire('amr-pose-change',{pose:'tool-input',activity:{tool:'roi',phase:'edit'}});
    visit('dashboard');visit('roi');
    f.run('roi');f.run('roi',{phase:'improved'});f.window.fire('amr-result-memory-change');
    f.run('roi',{taskKey:'other',phase:'improved'});
    f.run('roi',{phase:'improved',preview:true,persisted:false});
    f.run('roi',{phase:'improved'});f.run('roi',{phase:'same',repeated:true});f.run('roi',{phase:'improved'});
    f.window.fire('amr-sync-scope-change');f.run('roi',{phase:'improved'});
    visit('dashboard');visit('roi');
    assert.deepEqual(f.poses,[]);
    assert.deepEqual([...f.store.keys()],['amr-visit-v1']);
    for (const value of f.store.values()) assert.match(value,/^\d+$/);
});

test('QR and code link discoveries require confirmation and never replay after dialog dismissal',()=>{
    const f=fixture();
    f.document.dialog='amr-qr-dialog';f.window.fire('amr-device-linked');
    f.sync.linked=true;f.window.fire('amr-sync-state');f.flush();
    assert.deepEqual(f.discoveries,[]);
    f.document.dialog='amr-pair-dialog';f.window.fire('amr-device-linked');f.flush();
    f.app.viewMode='tools';f.app.currentTab='mysteryshop';
    f.document.dialog=null;f.document.fire('close');f.flush();
    assert.deepEqual(f.poses,[]);
    assert.deepEqual(f.discoveries,['device-transfer']);
    const form={matches:sel=>sel==='[data-amr-sync-join-form]'};
    for(const phase of ['connecting','failed']) {
        const g=fixture({mode:'quiet'});
        g.sync.phase=phase;g.document.fire('submit',{},form);
        g.sync.phase='syncing';g.sync.linked=true;g.window.fire('amr-sync-state');g.flush();
        g.sync.phase='synced';g.window.fire('amr-sync-state');g.flush();
        assert.deepEqual(g.discoveries,phase==='connecting'?['device-transfer']:[]);
        assert.deepEqual(g.poses,[]);
    }
});
