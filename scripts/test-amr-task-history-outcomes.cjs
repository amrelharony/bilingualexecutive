const { test }=require('node:test');
const assert=require('node:assert/strict');
const { join }=require('node:path');
const { readFileSync, readdirSync }=require('node:fs');
const { runInNewContext }=require('node:vm');
const read=f=>readFileSync(join(__dirname,'..',f),'utf8');
const alpha='t1.'+'a'.repeat(32), beta='t1.'+'b'.repeat(32);

function browser() {
    const db=new Map(),receipts=new Map(),panels=new Map();
    const localStorage={
        key:i=>[...db.keys()][i], get length(){return db.size;},
        getItem:k=>db.get(k)??null, setItem:(k,v)=>db.set(k,v), removeItem:k=>db.delete(k)
    };
    const window=new EventTarget();
    const document={querySelector:q=>panels.get(q.split("'")[1])};
    const Alpine={$data:p=>p.model};
    Object.assign(window,{localStorage,document,Alpine,
        AmrMemorySync:{historyScope:()=>window.owner||'device'},
        AmrResultMemory:{get:(id,key)=>receipts.get(id+'/'+key)}
    });
    const context={window,localStorage,document,Alpine,Event,CustomEvent};
    for(const file of ['js/components/shared/storage-helpers.js','js/mascot/amr-comparisons.js','js/mascot/amr-tasks.js'])
        runInNewContext(read(file),context);
    const signal=(name,detail)=>window.dispatchEvent(new CustomEvent(name,{detail}));
    const mount=(id,model)=>panels.set(id,{_x_dataStack:[model],model,querySelector:()=>null});
    return {db,window,context,receipts,signal,mount,tasks:window.AmrTasks,h:window.StorageHelpers};
}

test('A14 rerunning a named calculator uses its own measurement including one from another device',()=>{
    const {h,tasks,mount,receipts,window}=browser();
    window.owner='linked';
    const state={history:[],result:null};
    mount('dataswamp',state);
    tasks.select('dataswamp',alpha);
    h.save('dataswamp',{swampIndex:0.82});
    state.result={swampIndex:0.82};
    tasks.select('dataswamp',beta);
    assert.equal(state.result,null);
    assert.deepEqual([...state.history],[]);
    h.save('dataswamp',{swampIndex:5});
    tasks.select('dataswamp',alpha);
    assert.equal(state.history[0].data.swampIndex,0.82);
    receipts.set('dataswamp/'+alpha,{savedAt:Date.now(),snapshot:{metric:{value:3},privateNotes:'do not copy'}});
    h.save('dataswamp',{swampIndex:4});
    const rows=h.load('dataswamp');
    assert.deepEqual(Array.from(rows,h=>h.data.swampIndex),[0.82,3,4]);
    assert(!JSON.stringify(rows).includes('privateNotes'));
    assert.equal(h.getTrend(rows,'swampIndex','dataswamp'),'improving');
    tasks.select('dataswamp',beta);
    assert.equal(h.loadLatest('dataswamp').swampIndex,5);
    assert.equal(h.getTrend(h.load('dataswamp'),'swampIndex'),'insufficient');
});

test('every calculator storage alias resolves to its registered tool and honours previews',()=>{
    const {h,window}=browser(),html=read('index.html');
    let count=0;
    for(const dir of ['radar','forge'])for(const file of readdirSync(join(__dirname,'..','js/components',dir))) {
        if (!file.endsWith('.js'))continue;
        const src=read('js/components/'+dir+'/'+file);
        const name=src.match(/Alpine\.data\(['"]([^'"]+)/)?.[1];
        const aliases=[...new Set(Array.from(src.matchAll(/StorageHelpers\.(?:save|load|loadLatest|historyForPrompt)\('([^']+)/g),m=>m[1]))];
        for(const alias of aliases){
            const start=html.indexOf('x-data="'+name+'"');
            const id=html.slice(0,start).match(/currentTab === '([^']+)'[^>]*$/)?.[1];
            assert(id,file+' missing tool ID');
            assert(h.isCalculator(id),file+' unknown history');
            assert.equal(h.localKey(alias),h.localKey(id),file);
            window.RunReview={isPreview:tool=>tool===id};
            assert.equal(h.save(alias,{score:2}),false,file);
            assert.equal(h.load(alias).length,0,file);
            count++;
        }
    }
    assert(count>=65,'catalog scan should cover all persisted calculator histories');
});

test('automatic subject keys stay distinct while original unscoped data remains untouched',()=>{
    const {h,db,mount}=browser();
    db.set('bilingual_tool_charterBuilder',JSON.stringify([{data:{readinessScore:33}}]));
    const state={charter:{pilotName:'Private pilot A'}};
    mount('charter',state);
    assert.equal(h.load('charterBuilder').length,0);
    h.save('charterBuilder',{readinessScore:45});
    state.charter.pilotName='Private pilot B';
    assert.equal(h.load('charterBuilder').length,0);
    h.save('charterBuilder',{readinessScore:8});
    state.charter.pilotName='Private pilot A';
    assert.equal(h.loadLatest('charter').readinessScore,45);
    assert(![...db.keys()].some(k=>k.includes('Private pilot')));
    assert(db.get('bilingual_tool_charterBuilder').includes('33'));
});

test('N03 clearing the current scope removes calculator history and leaves unrelated data alone',()=>{
    const {window,h,tasks,db}=browser();
    h.save('dataswamp',{swampIndex:1});
    h.save('red_screen_stats',{count:3});
    db.set('profile','kept');
    tasks.select('dataswamp',alpha);
    h.save('dataswamp',{swampIndex:2});
    window.owner='owner-one';
    assert.equal(h.load('dataswamp').length,0);
    h.save('dataswamp',{swampIndex:3});
    window.owner='owner-two';
    assert.equal(h.load('dataswamp').length,0);
    h.save('dataswamp',{swampIndex:4});
    db.set(h.progressKey(),'{}');
    db.set(h.localKey('culture'),'[{"score":55}]');
    assert(h.clearCalculatorHistory());
    assert.equal(h.load('dataswamp').length,0);
    assert.equal(h.load('culture').length,0);
    assert(!db.has(h.progressKey()));
    window.owner='owner-one';
    assert.equal(h.loadLatest('dataswamp').swampIndex,3);
    window.owner='device';
    assert.equal(h.loadLatest('dataswamp').swampIndex,2);
    tasks.clear();
    assert.equal(h.loadLatest('dataswamp').swampIndex,1);
    assert(h.clearCalculatorHistory());
    assert.equal(h.load('dataswamp').length,0);
    tasks.select('dataswamp',alpha);
    assert.equal(h.load('dataswamp').length,0);
    assert.equal(h.loadLatest('red_screen_stats').count,3);
    assert.equal(db.get('profile'),'kept');
    window.localStorage.removeItem=()=>{throw Error('blocked')};
    assert.equal(h.clearCalculatorHistory(),false);
});

test('forgetting a task invalidates just that calculator and its active report',()=>{
    const {tasks,h,mount,signal}=browser(),model={history:[],result:null};
    mount('psysafety',model);
    tasks.select('psysafety',alpha);
    h.save('psych-safety',{composite:30});
    tasks.select('psysafety',beta);
    h.save('psych-safety',{composite:70});
    model.result={composite:70};
    signal('amr-stored-results-change',{removed:true,key:'psysafety/'+beta});
    assert.equal(model.result,null);
    assert.equal(model.history.length,0);
    tasks.select('psysafety',beta);
    assert.equal(h.load('psych-safety').length,0);
    tasks.select('psysafety',alpha);
    assert.equal(h.historyForPrompt('psych-safety')[0].composite,30);
});

test('a drop in cost or risk is an improvement and a preview cannot inherit a personal trend',()=>{
    const {window,h}=browser();
    for (const key of ['hippoScore','displacementScore','totalLatency','totalAsymmetry','cxDebt','projectedErosionRate','totalErosionPct','revenueLossPct']){
        assert.equal(h.getTrend([{[key]:'30.2'},{[key]:'30.1'}],key),'improving',key);
        assert.equal(h.getTrend([{data:{[key]:20}},{data:{[key]:30}}],key),'worsening',key);
    }
    h.save('psych-safety',{composite:3});
    window.RunReview={isPreview:()=>true};
    assert.equal(h.historyForPrompt('psych-safety').length,0);
    assert.equal(h.getTrend([{swampIndex:1},{swampIndex:5}],'swampIndex','dataswamp'),'insufficient');
});

test('changing tasks resets manual approval and clearing mid-run discards a late report',()=>{
    const {window,context,mount,tasks,h}=browser();
    const model={history:[],loading:false,result:null};
    mount('dataswamp',model);
    const panel=window.document.querySelector('[x-show="currentTab === \'dataswamp\'"]');
    panel.classList={contains:()=>false};
    panel.getAttribute=()=>"currentTab === 'dataswamp'";
    window.document.createElement=()=>({
        dataset:{},events:{},children:[],setAttribute(){},before(){},remove(){},
        append(...nodes){this.children.push(...nodes)},
        addEventListener(k,f){this.events[k]=f},removeEventListener(){}
    });
    window.Alpine.nextTick=callback=>callback();
    const inputs=window.document.createElement();
    inputs.querySelectorAll=()=>[];
    runInNewContext(read('js/components/shared/result-review.js'),context);
    let approve;
    const review=window.RunReview,dispose=review.mount(panel,inputs,{querySelector:()=>null,getAttribute:()=>null,removeAttribute(){},prepend(){}},
        {before:bar=>approve=bar.children[1]});
    tasks.select('dataswamp',alpha);
    approve.events.click();
    assert(review.decision(panel).personal);
    tasks.select('dataswamp',beta);
    assert(!review.decision(panel).personal);
    approve.events.click();
    const pending=review.decision(panel);
    assert(pending.personal);
    // Explicit-input reports have a status region without the approval bar.
    const notice={dataset:{},hidden:true};
    const shop={querySelector:sel=>sel==='[data-result-notice]' ? notice : null};
    window.document.querySelectorAll=sel=>sel==='[data-result-notice]' ? [notice] : [];
    review.display(shop,{historical:true});
    assert.match(notice.textContent,/Earlier report/);
    assert.equal(notice.hidden,false);
    model.loading=true;
    tasks.clear();
    assert.equal(notice.hidden,true);
    assert.equal(notice.textContent,'');
    assert(pending.cancelled);
    model.result={swampIndex:1};
    assert.equal(h.save('dataswamp',model.result),false);
    assert(review.discard(panel));
    assert.equal(model.result,null);
    assert.equal(h.load('dataswamp').length,0);
    approve.events.click();
    assert(review.decision(panel).personal);
    assert.equal(h.save('dataswamp',{swampIndex:3}),true);
    assert.equal(h.load('dataswamp').length,1);
    dispose();
});

test('a storage removal from another tab clears the matching rendered result only',()=>{
    const {window,mount,h,tasks,db}=browser();
    const model={history:[],result:null};
    mount('dataswamp',model);
    tasks.select('dataswamp',alpha);
    h.save('dataswamp',{swampIndex:4});
    const key=h.localKey('dataswamp');
    model.history=h.load('dataswamp');
    model.result={swampIndex:4};
    function remove(key) {
        db.delete(key);
        window.dispatchEvent(Object.assign(new Event('storage'),{key,newValue:null}));
    }
    remove(h.localKey('dataswamp',beta));
    assert.equal(model.result.swampIndex,4);
    assert.equal(model.history.length,1);
    remove(key);
    assert.equal(model.result,null);
    assert.equal(model.history.length,0);
});

test('a new task survives a same-tab reload before the first run and observes later removal',()=>{
    const {window,context,receipts,signal}=browser(), tab=new Map();
    window.sessionStorage={getItem:k=>tab.get(k)||null,setItem:(k,v)=>tab.set(k,v),removeItem:k=>tab.delete(k)};
    const reload=()=>{runInNewContext(read('js/mascot/amr-tasks.js'),context);return window.AmrTasks};
    const tool='dataswamp',original=window.AmrTasks.key(tool),key=tool+'/'+alpha;
    window.AmrTasks.select(tool,alpha);
    assert.equal(reload().key(tool),alpha);
    receipts.set(key,{snapshot:{tool,taskKey:alpha}});
    signal('amr-stored-results-change',{key});
    assert.equal(reload().key(tool),alpha);
    receipts.delete(key);
    assert.equal(reload().key(tool),original);
});

test('a saved task survives a same-tab reload without crossing device, deletion or clear boundaries',()=>{
    const {window,context,receipts,signal}=browser();
    const tab=new Map();
    window.sessionStorage={getItem:k=>tab.get(k)||null,setItem:(k,v)=>tab.set(k,v),removeItem:k=>tab.delete(k)};
    const reload=()=>{runInNewContext(read('js/mascot/amr-tasks.js'),context);return window.AmrTasks};
    const tool='dataswamp',original=window.AmrTasks.key(tool);
    const key=tool+'/'+alpha;
    receipts.set(key,{snapshot:{tool,taskKey:alpha,caption:'private indicator'}});
    window.AmrTasks.select(tool,alpha);
    assert.doesNotMatch(JSON.stringify([...tab]),/private indicator/);
    assert.equal(reload().key(tool),alpha);
    window.owner='different-epoch';
    assert.equal(reload().key(tool),original);
    window.AmrTasks.select(tool,alpha);
    receipts.delete(key);
    assert.equal(reload().key(tool),original);
    receipts.set(key,{snapshot:{tool,taskKey:alpha}});
    window.AmrTasks.select(tool,alpha);
    signal('amr-stored-results-change',{removed:true,key});
    assert.equal(reload().key(tool),original);
    window.AmrTasks.select(tool,alpha);
    window.AmrTasks.clear();
    assert.equal(reload().key(tool),original);
    window.sessionStorage.getItem=()=>{throw Error('blocked')};
    assert.equal(reload().key(tool),original);
});
