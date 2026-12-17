const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function load(file, context) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/components/shared',file), 'utf8'),context);
}

test('search handles missing hyphens, reordered terms and collection names', () => {
    const window = {};
    load('tool-finder.js',{window,document:{addEventListener(){}}});
    const shop = {label:'Mystery-Shop Test',desc:'Compare friction'};
    const plan = {label:'90-Day Plan',desc:'Plan the next quarter'};
    const other = {label:'Operations',desc:'A mystery shop exercise'};
    const match = text => window.ToolSearch.filter([other,shop,plan],'Forge',text);
    assert.equal(match('mystery  shop')[0],shop);
    assert.equal(match('Mystery–shop')[0],shop);
    assert.equal(match('pLan 90 day')[0],plan);
    assert.equal(match('FORGE friction')[0],shop);
    assert.equal(match('external').length,0);
});

function fixture(pages = 0, id = 'test') {
    const window = {}, storage = new Map();
    const document = {
        createElement: () => ({
            dataset:{}, children:[], handlers:{}, setAttribute(){}, before(){}, remove(){},
            append(...nodes){this.children.push(...nodes);},
            addEventListener(type,fn){this.handlers[type]=fn;}, removeEventListener(){},
        })
    };
    const context = {window,document,Alpine:{nextTick:fn=>fn()},queueMicrotask:fn=>fn(),
        localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}};
    load('result-review.js',context);
    load('storage-helpers.js',context);
    const inputs = document.createElement();
    const rows = Array.from({length:pages},()=>({}));
    const fields = Array.from({length:pages||1},(_,i)=>({
        value:'5',getAttribute:()=>null,matches:()=>false,closest:s=>s.includes('[data-radar-page]') ? rows[i] : null
    }));
    inputs.querySelectorAll = selector => selector.includes('[data-radar-page]') ? rows : fields;
    const tool = {classList:{contains:()=>false},getAttribute:()=>"currentTab === '"+id+"'"};
    let button, notice;
    const cleanup = window.RunReview.mount(tool,inputs,
        {querySelector:()=>null,getAttribute:()=>null,removeAttribute(){},prepend:n=>notice=n},{before:bar=>button=bar.children[1]});
    function run() {
        const review = window.RunReview.decision(tool);
        window.StorageHelpers.save('test',{score:4});
        window.RunReview.display(tool,{preview:!review.personal,example:review.example,persisted:review.personal});
        return {personal:review.personal, label:notice.textContent, count:window.StorageHelpers.load('test').length};
    }
    function edit(i,value) {
        fields[i].value=value;
        inputs.handlers.input({type:'input',target:fields[i]});
    }
    function canRestore(){
        let recovered = false;
        window.RunReview.draft(tool, true);
        window.RunReview.reconcile(tool, () => { recovered=true; });
        return recovered;
    }
    return {run,edit,canRestore,confirm:()=>button.handlers.click(),cleanup,button,inputs};
}

test('pressing and focusing the review control preserves the tap target until a native click', () => {
    const f = fixture(8);
    let label = f.button.textContent, replacements = 0;
    Object.defineProperty(f.button, 'textContent', {
        get: () => label,
        set: value => { label = value; replacements++; }
    });
    f.inputs.handlers.pointerdown();
    f.inputs.handlers.focusin();
    assert.equal(replacements, 0);
    assert.equal(f.run().personal, false);
    f.confirm();
    assert.equal(f.run().personal, true);
    assert.equal(replacements, 1);
    f.confirm();
    assert.equal(f.run().personal, false);
    f.cleanup();
});

test('a fresh calculation and a reset never replace a reviewed baseline', () => {
    const f=fixture();
    assert.match(f.run().label,/Example result/);
    f.edit(0,'8');
    assert.equal(f.run().count,1);
    f.edit(0,'5');
    assert.equal(f.run().count,1);
    f.confirm();
    assert.equal(f.run().count,2);
    f.confirm();
    assert.equal(f.run().count,2);
    f.cleanup();
});

test('a partial multi-page report needs explicit confirmation to enter history', () => {
    const f=fixture(8);
    f.edit(0,'7');
    assert.equal(f.run().personal,false);
    f.confirm();
    assert.equal(f.run().count,1);
    f.edit(1,'9');
    assert.equal(f.run().count,1);
    for(let i=2;i<8;i++) f.edit(i,'7');
    assert.equal(f.run().count,2);
    f.cleanup();
});

test('reviewed draft recovery requires all values to match the last published result',()=>{
    for(const id of ['cloudbillshock','sprintcheck','unbundle','dataswamp','marginrisk']){
        const f=fixture(0,id);
        f.confirm();
        assert.equal(f.run().personal,true);
        f.edit(0,'10');
        assert.equal(f.canRestore(),false);
        f.edit(0,'5');
        assert.equal(f.canRestore(),true);
        f.cleanup();
    }
});
