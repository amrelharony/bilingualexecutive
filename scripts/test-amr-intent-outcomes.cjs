const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

function fixture(tool='roi', editor=null) {
    const handlers={}, timers=new Map(), signals=[], saved=[];
    let tick=0, busy=false;
    const app={viewMode:'tools',currentTab:tool};
    const panel={
        closest:s=>s.includes('currentTab') ? panel : null, getClientRects:()=>[{}],
        querySelector:s=>s.includes('[aria-busy') && busy ? panel : null, querySelectorAll:()=>[]
    };
    const shell={_x_dataStack:[app],querySelector:()=>panel};
    const document={hidden:false,addEventListener:(k,fn)=>{handlers[k]=fn;},
        querySelector:s=>s==='.app-shell'?shell:s==='#precise-value-dialog[open]' && editor?.open?editor:null};
    const Alpine={$data:()=>app,effect:fn=>fn(),nextTick:fn=>fn()};
    const window={Alpine,addEventListener(){},dispatchEvent(){},
        AmrOutcomeReaders:{[tool]:()=>({caption:'Settled result'})},
        AmrComparisons:{snapshot:()=>({tool,taskKey:'task',fingerprint:'settled',caption:'Settled result'}),taskKeyFor:()=> 'task'},
        AmrResultMemory:{get:()=>saved.at(-1),save:r=>{saved.push(r);return true;}}
    };
    const env={
        window,document,Alpine,CSS:{escape:v=>v},Event,queueMicrotask:fn=>fn(),
        setTimeout(fn){timers.set(++tick,fn);return tick;},clearTimeout:id=>timers.delete(id)
    };
    for (const name of ['amr-tool-choreography.js','amr-tool-activity.js'])
        runInNewContext(readFileSync(join(__dirname,'../js/mascot',name),'utf8'),env,{filename:name});
    const stream=window.AmrToolActivity;
    stream.subscribe((pose,activity)=>{if(pose) signals.push(activity);});
    const field={tagName:'INPUT',type:'search',validity:{valid:true},closest:panel.closest,
        matches:s=>s.includes('input:not(') || s==='input[type=search]' && field.type==='search'};
    function click(control,dataset={},disabled=false) {
        const button={tagName:'BUTTON',dataset,getAttribute:key=>key==='data-amr-manipulate'?dataset.amrManipulate:null,
            closest:s=>s.includes('button,') && !s.includes('nav,') ? button : panel.closest(s),
            matches:s=>s.includes(':disabled') ? disabled : control==='advance' ?
                s==='[data-sim-advance]' : s.includes('[data-amr-manipulate]')};
        handlers.click({target:button});
    }
    return {signals,saved,stream,field,click,panel,
        send:(type,extra={})=>handlers[type]({type,target:field,...extra}),
        busy:()=>{busy=true;return stream.resultFor(panel);},
        flush(){for (const [id,fn] of timers) {timers.delete(id);fn();}}};
}

test('Applying an exact slider value reacts after the dialog closes once, unless another edit supersedes it',()=>{
    let close;
    const editor={open:true,addEventListener(name,fn,{once}){
        assert.equal(name,'close');assert.ok(once);close=fn;
    }};
    const f=fixture('fintechimmune',editor);
    f.field.type='range';
    f.send('input');f.send('change');
    assert.equal(f.signals.length,0);
    editor.open=false;close();
    assert.deepEqual(f.signals.map(s=>s.control),['slider']);
    editor.open=true;f.send('input');
    editor.open=false;f.field.type='number';f.send('input');close();
    assert.deepEqual(f.signals.map(s=>s.control),['slider','number']);
});

test('partial IME edits cancel stale lookups and only the committed search earns a receipt',()=>{
    const f=fixture('glossary');
    f.send('input');
    f.send('input',{isComposing:true});f.send('input',{isComposing:true});
    f.stream.resultFor(f.panel)();
    f.flush();
    assert.equal(f.signals.length,1);
    assert.equal(f.saved.length,0);
    f.send('compositionend',{data:'committed'});
    f.send('input',{inputType:'insertFromComposition'});
    f.send('change');
    f.flush();
    assert.deepEqual(f.signals.map(s=>s.control || s.kind),['search','search','lookup']);
    assert.equal(f.saved.length,1);
    assert.equal(f.stream.lastOutcome().caption,'Settled result');
    f.send('input',{isComposing:true});
    f.send('compositionend',{data:''});f.flush();
    assert.equal(f.signals.length,3);
    assert.equal(f.stream.lastOutcome(),null);
    assert.equal(f.stream.savedForCurrentTask().caption,'Settled result');
});

test('native pairs, toggle changes and busy cancellation respect the current action',()=>{
    const f=fixture();
    Object.assign(f.field,{type:'checkbox',checked:true});
    f.send('input');f.send('change');
    f.field.checked=false;
    f.send('input');f.send('change');
    assert.deepEqual(f.signals.map(s=>s.control),['toggle-on','toggle-off']);
    const stale=f.busy();
    f.send('input');f.flush();stale();f.flush();
    assert.equal(f.signals.some(s=>s.phase==='calculating'),false);
    assert.equal(f.saved.length,0);
    const finish=f.busy();f.flush();
    assert.equal(f.signals.at(-1).phase,'calculating');
    finish();f.flush();
    assert.equal(f.signals.at(-1).phase,'first');
    assert.equal(f.saved.length,1);
    f.send('input');
    const count=f.signals.length;
    f.busy();
    f.send('beforetoggle',{target:{matches:s=>s==='dialog'},newState:'open'});
    f.flush();
    assert.equal(f.signals.length,count,'a dialog cancels pending gestures');
    f.stream.subscribe(()=>assert.fail('a gesture from before the dialog cannot replay'));
});

test('simulation advance is neutral until completion, row edits are draft-only',()=>{
    const f=fixture();
    f.click('advance',{simRecord:'false'});
    f.click('advance',{},true);
    assert.equal(f.signals.length,0);
    f.click('advance');
    assert.equal(f.signals[0].control,'advance');
    assert.equal(f.signals[0].phase,'work');
    assert.equal(f.saved.length,0);
    f.stream.resultFor(f.panel)();f.flush();
    assert.equal(f.saved.length,1);
    f.panel.querySelectorAll=s=>s==='[data-amr-live]' ? [f.panel] : [];
    for (const control of ['add','remove','reorder']) {
        f.click(control,{amrManipulate:control});
        f.stream.resultFor(f.panel)();
        assert.equal(f.signals.at(-1).control,control);
        assert.equal(f.stream.lastOutcome(),null);
    }
    f.flush();
    assert.equal(f.saved.length,1);
    assert.equal(f.stream.savedForCurrentTask().caption,'Settled result');
});
