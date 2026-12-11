const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

// Exercise the same submit, result, edit, navigation and modal events as the UI.
function fixture() {
    const handlers = {}, signals = [], poses = [], timers = new Map();
    const app = {viewMode:'tools', currentTab:'a'};
    let observeRoute, modal = false, timerId = 0;
    const shell = {_x_dataStack:[app]};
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
    const Alpine = {$data:()=>app,effect(fn){observeRoute=fn;fn();}};
    const window = {
        Alpine, dispatchEvent(e){signals.push(e.type);},
        AmrOutcomeReaders:Object.fromEntries(Object.keys(panels).map(id=>[id,p=>({tone:'caution',caption:p.value+' points'})])),
        AmrComparisons:{
            snapshot(id,p,origin,outcome) {
                return {taskKey:p.task,fingerprint:String(p.value),caption:outcome.caption,nextStep:'Review the score.'};
            },
            compare(before,after) { return {summary:before.caption+' → '+after.caption}; }
        }
    };
    runInNewContext(readFileSync(join(__dirname,'../js/mascot/amr-tool-activity.js'),'utf8'),{
        document,window,Alpine,CSS:{escape:v=>v},Event,
        setTimeout(fn){timers.set(++timerId,fn);return timerId;},clearTimeout(id){timers.delete(id);}
    });
    const activity = window.AmrToolActivity;
    activity.subscribe((kind,detail)=>poses.push({kind,detail}));
    function begin() {
        const p = panels[app.currentTab];
        handlers.submit({target:p});
        const finish = activity.resultFor(p);
        return () => { finish(); for (const [id,fn] of timers) { timers.delete(id); fn(); } };
    }
    return {panels, signals, poses, begin, current:()=>activity.lastOutcome(),
        run(value,task='first') { Object.assign(panels[app.currentTab],{value,task}); begin()(); return activity.lastOutcome(); },
        move(id) { app.currentTab=id;observeRoute(); },
        focusChat(value) { modal=value; },
        background(value) { document.hidden=value;handlers.visibilitychange(); },
        search(task) {
            const p=panels[app.currentTab];
            Object.assign(p,{task,value:0});
            const input={matches:s=>s.includes('textarea') || s==='input[type=search]',closest:s=>p.closest(s),validity:{valid:true}};
            handlers.input({type:'input',target:input});
            for (const [id,fn] of timers) { timers.delete(id); fn(); }
            return activity.lastOutcome();
        },
        editInvalid(){
            const p=panels[app.currentTab];
            handlers.input({type:'input',target:{matches:()=>true,closest:s=>p.closest(s),validity:{valid:false}}});
        }
    };
}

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
    assert.equal(f.search('first term').caption,'0 points');
    assert.equal(f.search('different term').comparison,null);
    assert.equal(f.search('different term').repeated,true);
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
