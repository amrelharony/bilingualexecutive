const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

// Exercise the same submit, result, edit, navigation and modal events as the UI.
function storageFixture() {
    const items = new Map();
    return {get length(){return items.size;}, key(i){return [...items.keys()][i];},
        getItem(k){return items.get(k) ?? null;}, setItem(k,v){items.set(k,v);},removeItem(k){items.delete(k);}};
}

function fixture(storage = storageFixture()) {
    const handlers = {}, signals = [], poses = [], timers = new Map(), microtasks = [], afterBindings = [];
    const app = {viewMode:'tools', currentTab:'a'};
    let observeRoute, modal = false, timerId = 0;
    const shell = {_x_dataStack:[app], querySelector:()=>panels[app.currentTab]};
    const panels = {};
    for (const id of ['a','b','glossary']) {
        panels[id] = {
            id, task:'first', value:4,
            closest(selector) { return selector.includes("currentTab === '" + id + "'") ? this : null; },
            querySelector:()=>null, querySelectorAll:()=>[], getClientRects:()=>[{}]
        };
    }
    const document = {
        hidden:false,
        querySelector(selector) { return selector === '.app-shell' ? shell : modal ? {} : null; },
        addEventListener(type, fn) { handlers[type] = fn; }
    };
    const Alpine = {$data:()=>app,effect(fn){observeRoute=fn;fn();},nextTick:fn=>afterBindings.push(fn)};
    const events = {};
    const window = {
        Alpine, localStorage:storage,
        addEventListener(name,fn){events[name]=fn;},
        dispatchEvent(e){signals.push(e.type);events[e.type]?.(e);},
        AmrOutcomeReaders:Object.fromEntries(Object.keys(panels).map(id=>[id,p=>({tone:'caution',caption:p.value+' points'})])),
        AmrComparisons:{
            snapshot(id,p,origin,outcome) {
                return {tool:id,taskKey:p.task,fingerprint:String(p.value),caption:outcome.caption,tone:outcome.tone,
                    metric:null,measures:[],nextStep:'Review the score.'};
            },
            taskKeyFor(id,p){return p.task;},
            compare(before,after) { return {cue:after.caption, summary:before.caption+' → '+after.caption}; }
        }
    };
    const env = {
        document,window,localStorage:storage,Alpine,CSS:{escape:v=>v},Event,
        queueMicrotask:fn=>microtasks.push(fn),
        CustomEvent:class extends Event { constructor(name,options){super(name);this.detail=options.detail;} },
        setTimeout(fn){timers.set(++timerId,fn);return timerId;},clearTimeout(id){timers.delete(id);}
    };
    for (const file of ['js/components/shared/storage-helpers.js','js/mascot/amr-result-memory.js','js/mascot/amr-tool-activity.js'])
        runInNewContext(readFileSync(join(__dirname,'..',file),'utf8'),env,{filename:file});
    const activity = window.AmrToolActivity;
    activity.subscribe((kind,detail)=>poses.push({kind,detail}));
    function settleBindings() { while (microtasks.length) microtasks.shift()(); }
    function finishReaction() { for (const [id,fn] of timers) { timers.delete(id); fn(); } }
    function begin() {
        const p = panels[app.currentTab];
        handlers.submit({target:p});
        const finish = activity.resultFor(p);
        return () => { finish(); settleBindings(); finishReaction(); };
    }
    return {env, panels, signals, poses, begin, storage, activity, events, settleBindings, finishReaction, current:()=>activity.lastOutcome(),
        pending(value){panels[app.currentTab].value=value;handlers.submit({target:panels[app.currentTab]});activity.resultFor(panels[app.currentTab])();},
        run(value,task='first') { Object.assign(panels[app.currentTab],{value,task}); begin()(); return activity.lastOutcome(); },
        move(id) { app.currentTab=id;observeRoute(); },
        focusChat(value) { modal=value; },
        background(value) { document.hidden=value;handlers.visibilitychange(); },
        search(task, settled = true) {
            const p=panels[app.currentTab];
            const input={matches:s=>s.includes('textarea') || s==='input[type=search]',closest:s=>p.closest(s),validity:{valid:true}};
            handlers.input({type:'input',target:input});
            // Native input can run microtasks after capture, before Alpine updates its x-model.
            settleBindings();
            Object.assign(p,{task,value:0});
            while (afterBindings.length) afterBindings.shift()();
            if (!settled) return;
            finishReaction();
            return activity.lastOutcome();
        },
        editInvalid(){
            const p=panels[app.currentTab];
            handlers.input({type:'input',target:{matches:()=>true,closest:s=>p.closest(s),validity:{valid:false}}});
        }
    };
}

// Run the actual report banner alongside chat's lastOutcome reader. Simulate
// the final memory write and notification from a paired device's sync response.
function linkedFixture() {
    const f=fixture(), {window,document}=f.env;
    const memory=window.AmrResultMemory;
    let id=0, notice, button;
    window.AmrMemorySync={
        enqueue(record){ record.runId='local-'+(++id); return true; },
        timestamp:prior=>Math.max(Date.now(),(prior||0)+1)
    };
    document.createElement=()=>({
        dataset:{}, handlers:{}, children:[], setAttribute(){}, before(){},
        append(...items){ this.children.push(...items); },
        addEventListener(name,fn){ this.handlers[name]=fn; }
    });
    runInNewContext(readFileSync(join(__dirname,'../js/components/shared/result-review.js'),'utf8'),f.env);
    const inputs=document.createElement();
    inputs.querySelectorAll=()=>[];
    f.panels.a.classList={contains:()=>false};
    f.panels.a.getAttribute=()=>"currentTab === 'a'";
    window.RunReview.mount(f.panels.a,inputs,{querySelector:()=>null,getAttribute:()=>null,prepend:el=>notice=el},
        {before:bar=>button=bar.children[1]});
    const toggle=()=>button.handlers.click();
    toggle();
    const current=()=>memory.get('a','first');
    function receive(record) {
        memory.store(record);
        window.dispatchEvent(new Event('amr-result-memory-change'));
    }
    function newer(score,taskKey='first') {
        const prior=current();
        const snapshot={...prior.snapshot,taskKey,caption:score+' points',fingerprint:String(score)};
        return {...prior,runId:'remote-'+(++id),savedAt:prior.savedAt+100,previousAt:prior.savedAt,
            comparison:window.AmrComparisons.compare(prior.snapshot,snapshot),snapshot};
    }
    return {...f,notice,toggle,record:current,receive,newer};
}

test('a later synced result updates chat and labels the earlier report without changing its inputs or replaying a reaction',()=>{
    const f=linkedFixture();
    f.run(4);
    const reactions=f.poses.length;
    f.receive(f.newer(7,'other-task'));
    assert.equal(f.current().caption,'4 points');
    assert.doesNotMatch(f.notice.textContent,/Earlier report/);
    f.receive(f.newer(8));
    assert.equal(f.current().caption,'8 points');
    assert.equal(f.current().historical,true);
    assert.equal(f.current().recallScope,'task');
    assert.equal(f.current().comparison.summary,'4 points → 8 points');
    assert.match(f.notice.textContent,/Earlier report.*Open Amr/);
    assert.equal(f.panels.a.value,4);
    assert.equal(f.poses.length,reactions);
    assert.equal(f.run(10).comparison.summary,'8 points → 10 points');
    assert.equal(f.notice.textContent,'8 points → 10 points');
});

test('a synced correction to the baseline updates both chat and the open report, including after backgrounding',()=>{
    const f=linkedFixture();
    f.run(4);
    const run=f.record();
    f.background(true);
    f.receive({...run,previousAt:run.savedAt-10,comparison:{cue:'Changed',summary:'6 points → 4 points'}});
    assert.equal(f.current(),null);
    f.background(false);
    assert.equal(f.current().historical,false);
    assert.equal(f.current().comparison.summary,'6 points → 4 points');
    assert.equal(f.notice.textContent,'6 points → 4 points');
    f.receive({...run,previousAt:run.savedAt-1,comparison:null,repeated:true});
    assert.equal(f.current().phase,'same');
    assert.match(f.notice.textContent,/Same result/);
});

test('sync leaves previews and edits alone and orders simultaneous receipts by run ID',()=>{
    const f=linkedFixture();
    const first=f.run(4);
    f.receive({...f.newer(6),savedAt:first.savedAt,runId:'a'});
    assert.equal(f.current().caption,'4 points');
    f.receive({...f.newer(7),savedAt:first.savedAt,runId:'z'});
    assert.equal(f.current().caption,'7 points');
    f.toggle();
    assert.equal(f.run(9).preview,true);
    f.receive(f.newer(8));
    assert.equal(f.current().caption,'9 points');
    assert.match(f.notice.textContent,/Excluded from history/);
    f.editInvalid();
    f.receive(f.newer(10));
    assert.equal(f.current(),null);
    assert.equal(f.activity.savedForCurrentTask().caption,'10 points');
    assert.match(f.notice.textContent,/Excluded from history/);
});

test('completed changes report the current verdict and identical outcomes stay quiet', () => {
    const f=fixture();
    assert.equal(f.run(4).comparison,null);
    const down=f.run(2);
    assert.equal(down.tone,'caution');
    assert.equal(down.comparison.summary,'4 points → 2 points');
    assert.equal(down.nextStep,'Review the score.');
    assert.equal(f.run(2).repeated,true);
    assert.equal(f.poses.filter(p=>p.kind==='tool-result').length,2);
    assert.ok(f.signals.includes('amr-result-memory-change'));
    f.editInvalid();
    assert.equal(f.current(),null);
    assert.equal(f.run(3).comparison.summary,'2 points → 3 points');
});

test('an empty local search completes even when another query returned exactly the same rows', () => {
    const f=fixture();
    f.move('glossary');
    const first=f.search('first term');
    assert.equal(first.caption,'0 points');
    assert.equal(first.taskKey,'first term');
    assert.equal(f.search('different term').comparison,null);
    assert.equal(f.search('different term').repeated,true);
    f.search('quick exit',false);
    assert.equal(f.activity.savedForCurrentTask(),null);
    f.move('a');f.move('glossary');
    assert.equal(f.activity.savedForCurrentTask().taskKey,'quick exit');
});

test('tasks and tools have separate baselines, and a delayed callback cannot revive an old screen', () => {
    const f=fixture();
    f.run(4); assert.equal(f.run(1,'second').comparison,null);
    const late=f.begin();
    f.move('b'); assert.equal(f.current(),null); late(); assert.equal(f.current(),null);
    assert.equal(f.run(5).comparison,null);
    f.move('a'); assert.equal(f.run(2).comparison.summary,'4 points → 2 points');
    f.begin();
    f.panels.a.task='third';
    assert.equal(f.current(),null);
});

test('chat can receive a finishing run and keep the last result after a phone background/resume', () => {
    const f=fixture(), finish=f.begin();
    f.focusChat(true); finish();
    assert.equal(f.current().caption,'4 points');
    assert.equal(f.poses.length,0);
    f.focusChat(false);f.background(true);f.background(false);
    assert.equal(f.current().caption,'4 points');
    f.focusChat(true);assert.equal(f.current().nextStep,'Review the score.');
});

test('separate browser launches recall the same task, its last change and the last completed tool result', () => {
    const disk=storageFixture(), first=fixture(disk);
    first.run(4,'named');first.run(2,'named');
    const returning=fixture(disk);
    const previous=returning.current();
    assert.equal(previous.historical,true);
    assert.equal(previous.recallScope,'tool');
    assert.equal(previous.comparison.summary,'4 points → 2 points');
    assert.ok(previous.savedAt>0);
    assert.equal(returning.activity.savedForCurrentTask(),null);
    assert.equal(returning.poses.length,0);
    returning.panels.a.task='named';
    assert.equal(returning.current().recallScope,'task');
    assert.equal(returning.activity.savedForCurrentTask().caption,'2 points');
    returning.editInvalid();
    assert.equal(returning.current(),null);
    assert.equal(returning.activity.savedForCurrentTask().caption,'2 points');
    assert.equal(returning.run(3,'named').comparison.summary,'2 points → 3 points');
    assert.equal(returning.run(8,'another').comparison,null);
    assert.equal(returning.run(4,'named').comparison.summary,'3 points → 4 points');
    returning.move('b');
    assert.equal(returning.current(),null);
    returning.run(15,'named');
    const next=fixture(disk);
    assert.equal(next.run(4,'named').repeated,true);
    assert.equal(next.poses.some(p=>p.kind==='tool-result'),false);
});

test('two tabs keep independent task records, ignore damaged records and clear only Amr memory', () => {
    const disk=storageFixture(), a=fixture(disk), b=fixture(disk);
    disk.setItem('reader-setting','enabled');
    disk.setItem('bilingual_amr_result_v1/a/bad','{"snapshot":{"caption":"bad"}}');
    disk.setItem('bilingual_amr_result_v1/a/partial','{');
    assert.equal(a.current(),null);
    a.run(4,'one');b.run(6,'two');
    assert.equal(b.run(3,'one').comparison.summary,'4 points → 3 points');
    assert.equal(a.run(9,'two').comparison.summary,'6 points → 9 points');
    assert.equal(a.activity.clearSavedResults(),true);
    b.events.storage({key:'bilingual_amr_result_v1/a/one',newValue:null});
    assert.equal(b.current(),null);
    assert.equal(fixture(disk).current(),null);
    assert.equal(disk.length,1);
    assert.equal(disk.getItem('reader-setting'),'enabled');
});

test('a blocked or full store keeps the tab usable and never claims that a failed write persisted', () => {
    const disk=storageFixture(), f=fixture(disk);
    f.run(5);
    disk.setItem=()=>{throw new Error('quota');};
    assert.equal(f.run(4).persisted,false);
    assert.equal(f.run(2).comparison.summary,'4 points → 2 points');
    assert.equal(fixture(disk).current().caption,'5 points');
    f.move('b');f.move('a');
    assert.equal(f.current().persisted,false);
    assert.equal(f.current().caption,'2 points');
    disk.getItem=()=>{throw new Error('blocked');};
    assert.equal(f.run(3).comparison.summary,'2 points → 3 points');
});

test('backgrounding flushes an already committed calculation before its reaction timer', () => {
    const disk=storageFixture(), f=fixture(disk);
    f.pending(7);f.background(true);
    assert.equal(fixture(disk).current().caption,'7 points');
    assert.equal(f.poses.length,0);
});

test('an explicit completion survives process loss before a lifecycle callback and writes only once', () => {
    const f=fixture();
    f.run(3);
    let writes=0;
    const write=f.storage.setItem.bind(f.storage);
    f.storage.setItem=(key,value)=>{writes++;write(key,value);};
    f.pending(7);f.settleBindings();
    const restored=fixture(f.storage).current();
    assert.equal(restored.comparison.summary,'3 points → 7 points');
    assert.equal(f.poses.filter(p=>p.kind==='tool-result').length,1);
    f.finishReaction();
    assert.equal(writes,1);
    assert.equal(f.current().repeated,false);
    assert.equal(f.current().savedAt,restored.savedAt);
    assert.equal(f.poses.filter(p=>p.kind==='tool-result').length,2);
});

test('switching tools saves the finished result before its reaction and ignores the outgoing draft', () => {
    const f=fixture();
    f.run(3);
    f.pending(7);f.settleBindings();
    Object.assign(f.panels.a,{task:'reset',value:0});
    f.move('b');
    assert.equal(f.current(),null);
    assert.equal(f.poses.filter(p=>p.kind==='tool-result').length,1);
    const returning=fixture(f.storage);
    assert.equal(returning.current().comparison.summary,'3 points → 7 points');
    returning.panels.a.task='reset';
    assert.equal(returning.activity.savedForCurrentTask(),null);
});

test('a quick edit keeps the explicitly completed run as the baseline for the next attempt', () => {
    const f=fixture();
    f.run(3);f.pending(7);f.settleBindings();f.editInvalid();
    assert.equal(f.current(),null);
    assert.equal(fixture(f.storage).current().comparison.summary,'3 points → 7 points');
    assert.equal(f.run(9).comparison.summary,'7 points → 9 points');
});

test('an unfinished or superseded callback cannot be saved by switching tools', () => {
    const f=fixture();
    f.run(3);
    const superseded=f.begin();f.editInvalid();superseded();
    f.move('b');f.move('a');
    const late=f.begin();f.move('b');late();
    assert.equal(fixture(f.storage).current().caption,'3 points');
});

test('persisted timestamps have to be valid JavaScript dates', () => {
    const disk=storageFixture(), f=fixture(disk);
    f.run(3);
    const key=disk.key(0), record=JSON.parse(disk.getItem(key));
    for (const patch of [{savedAt:1e20},{savedAt:'yesterday'},{previousAt:'now'},{previousAt:9e15}]) {
        disk.setItem(key,JSON.stringify({...record,...patch}));
        assert.equal(fixture(disk).current(),null);
    }
});
