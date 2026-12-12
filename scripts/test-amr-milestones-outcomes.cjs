const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const script = readFileSync(join(__dirname, '../js/mascot/amr-milestones.js'), 'utf8');

// Drive the same observers and public events as the app. No storage, network
// or clock shared with a user's browser.
function fixture({store=new Map(), landing=false, completed=0, mode='balanced', reduced=false}={}) {
    const effects = [], next = [], poses = [], records = new Map();
    const call = fn => fn();
    let now = 1700000000000, timer = 0, result;
    const timers = new Map();
    function flush() {
        effects.forEach(call);
        next.splice(0).forEach(call);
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
        metroMap:[{chapters:Array.from({length:10},(_,i)=>({status:i<completed?'completed':'active'}))}]};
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
        AmrLife:{mode, offer:pose=>poses.push(pose)},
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
    return {app, study, poses, document, window, sync, run, store, records, flush, later:ms=>{now+=ms;}};
}

test('visits begin at entry, avoid a welcome on rapid reloads and distinguish a long absence', () => {
    const f=fixture({landing:true});
    assert.deepEqual(f.poses,[]);
    f.app.showLanding=false; f.flush();
    assert.deepEqual(f.poses,['welcome']);
    assert.deepEqual(fixture({store:f.store}).poses,[]);
    f.document.hidden=true; f.document.fire('visibilitychange');
    f.later(3600000);
    f.document.hidden=false; f.document.fire('visibilitychange'); f.flush();
    assert.deepEqual(f.poses,['welcome','welcome-back']);
    f.document.hidden=true; f.document.fire('visibilitychange');
    f.later(4*86400000);
    f.document.hidden=false; f.document.fire('visibilitychange'); f.flush();
    assert.equal(f.poses.at(-1),'retrieve-folder');
});

test('opened bookmarks and chapter milestones reflect transitions, not restored totals or chapter order', () => {
    const f=fixture();
    f.study.bookmarks.push(5);f.flush();
    f.app.activeChapterId=5;f.flush();
    f.app.metroMap[0].chapters[4].status='completed';f.app.activeChapterId=null;f.flush();
    f.app.metroMap[0].chapters[9].status='completed';f.flush();
    assert.deepEqual(f.poses,['welcome','bookmark','retrieve-bookmark','first-chapter','chapter-done']);
    const g=fixture({completed:9});
    g.app.metroMap[0].chapters[9].status='completed';g.flush();g.flush();
    assert.deepEqual(g.poses,['welcome','graduate']);
});

test('quiz feedback waits for dismissal and distinguishes unfinished attempts, review and success', () => {
    const f=fixture();
    for (const score of [null,0,5]) {
        f.study.quiz={active:true,score,passed:score===5};f.flush();
        f.study.quiz={active:false};f.flush();
    }
    assert.deepEqual(f.poses,['welcome','quiz-review','quiz-passed']);
});

test('only a successful note save earns feedback and no note is read', () => {
    const f=fixture();
    for (const success of [false,true]) {
        f.study.notes={active:true,get content(){throw Error('note access');}};
        f.flush();
        Object.assign(f.study.notes,{active:false,error:!success,status:success?'Saved on this device':'Not saved'});
        f.flush();
    }
    assert.deepEqual(f.poses,['welcome','note-saved']);
});

test('five distinct completed tools, excluding previews, drafts, failed saves and simulation decisions', () => {
    const f=fixture();
    f.run('preview',{preview:true,persisted:false});
    f.run('failed',{persisted:false});
    f.run('midway',{kind:'decision'});
    for (const tool of ['a','b','c','a','d']) f.run(tool);
    f.run('a',{taskKey:'another-task'});
    assert.deepEqual(f.poses,['welcome']);
    f.window.AmrPose.current.pose='tool-result';
    f.run('e');f.window.fire('amr-result-memory-change');f.flush();
    assert.deepEqual(f.poses,['welcome']);
    f.window.AmrPose.current.pose='forge';f.window.fire('amr-pose-change',{pose:'forge'});f.flush();
    f.run('f');
    assert.deepEqual(f.poses,['welcome','five-tools']);
});

test('improvement requires a linked pair of gains on the same task and no private values persist', () => {
    const f=fixture();
    const tool='private-tool';
    f.run(tool);f.run(tool,{phase:'improved'});f.window.fire('amr-result-memory-change');
    f.run(tool,{taskKey:'other',phase:'improved'});
    f.run(tool,{phase:'improved',preview:true,persisted:false});
    assert.deepEqual(f.poses,['welcome']);
    f.run(tool,{phase:'improved'});f.run(tool,{phase:'same',repeated:true});f.run(tool,{phase:'improved'});
    assert.deepEqual(f.poses,['welcome','progress-chart']);
    for (const value of f.store.values()) assert.match(value,/^\d+$/);
    f.window.fire('amr-sync-scope-change');f.run(tool,{phase:'improved'});
    assert.equal(f.poses.length,2);
});

test('the fifth tool and consecutive improvements never celebrate a warning or deterioration',()=>{
    for(const last of [{phase:'improved',tone:'caution'},{phase:'worse',tone:'positive'}]){
        const f=fixture();
        for(const tool of ['a','b','c','d']) f.run(tool);
        f.run('e',last);
        f.run('d',{phase:'improved'});f.run('d',last);
        f.window.AmrPose.current.pose='forge';f.window.fire('amr-pose-change',{pose:'forge'});f.flush();
        assert.deepEqual(f.poses,['welcome']);
    }
});

test('show QR handoff only after confirmation and dialog dismissal', () => {
    const f=fixture();
    f.document.dialog='amr-qr-dialog';f.sync.linked=true;
    f.window.fire('amr-sync-state');f.flush();
    f.document.dialog=null;f.document.fire('close');f.flush();
    assert.deepEqual(f.poses,['welcome']);
    f.document.dialog='amr-pair-dialog';f.window.fire('amr-device-linked');f.flush();
    assert.deepEqual(f.poses,['welcome']);
    f.app.viewMode='tools';f.app.currentTab='mysteryshop';
    f.document.dialog=null;f.document.fire('close');f.flush();
    assert.deepEqual(f.poses,['welcome','device-transfer']);
});

test('creating a sync space or failed code entry does not imply another device is connected', () => {
    const form = {matches:sel=>sel==='[data-amr-sync-join-form]'};
    const f=fixture();
    f.document.fire('submit',{},form);
    f.sync.phase='synced';f.sync.linked=true;f.window.fire('amr-sync-state');f.flush();
    assert.deepEqual(f.poses,['welcome']);
    const g=fixture();
    g.sync.phase='connecting';g.document.fire('submit',{},form);
    g.sync.phase='syncing';g.sync.linked=true;g.window.fire('amr-sync-state');g.flush();
    g.sync.phase='synced';g.window.fire('amr-sync-state');g.flush();
    assert.deepEqual(g.poses,['welcome','device-transfer']);
});

test('unfinished work is a tab-only reminder, not an invented saved result', () => {
    const f=fixture();
    function visit(id) { f.app.viewMode='tools';f.app.currentTab=id;f.flush(); }
    const edit=()=>f.window.fire('amr-pose-change',{pose:'tool-input',activity:{tool:'roi',phase:'edit'}});
    visit('roi');edit();visit('dashboard');visit('roi');
    assert.deepEqual(f.poses,['welcome','retrieve-folder']);
    assert.deepEqual([...f.store.keys()],['amr-visit-v1']);
    f.document.fire('reset');visit('dashboard');visit('roi');
    assert.equal(f.poses.length,2);
    edit();f.run('roi',{preview:true,persisted:false});visit('dashboard');visit('roi');
    assert.equal(f.poses.length,2);
    f.run('roi');visit('dashboard');visit('roi');
    assert.deepEqual(f.poses,['welcome','retrieve-folder','retrieve-folder']);
});

test('a queued milestone is cancelled when a new edit or a different memory scope arrives', () => {
    for (const cancel of ['amr-sync-scope-change','amr-pose-change']) {
        const f=fixture();
        f.window.AmrPose.current.pose='tool-result';
        for (const tool of ['a','b','c','d','e']) f.run(tool);
        f.window.fire(cancel,{pose:'tool-input'});
        f.window.AmrPose.current.pose='forge';f.window.fire('amr-pose-change',{pose:'forge'});f.flush();
        assert.deepEqual(f.poses,['welcome']);
    }
});

test('quiet mode, reduced motion and active typing suppress unsolicited feedback', () => {
    for (const options of [{mode:'quiet'},{reduced:true},{landing:true}]) {
        const f=fixture(options);
        f.document.activeElement={matches:()=>true};
        f.app.showLanding=false;f.flush();
        f.study.bookmarks.push(2);f.flush();
        assert.deepEqual(f.poses,[]);
    }
});
