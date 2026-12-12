const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const { webcrypto } = require('node:crypto');

// Separate browser stores communicate only through the RPC. A retry receives the
// same two retained runs, as it would after a server commit with a lost response.
function server() {
    const groups = new Map();
    return async (_url, options) => {
        const {p_action:action,p_code:code,p_epoch:epoch,p_runs:runs} = JSON.parse(options.body);
        if (action === 'create' && !groups.has(code)) groups.set(code, {epoch:webcrypto.randomUUID(), rows:new Map()});
        const group = groups.get(code);
        if (!group) return {ok:false,json:async () => ({message:'Unknown device link code'})};
        const reset = !!epoch && epoch !== group.epoch;
        if (!reset && action === 'clear') {
            group.epoch = webcrypto.randomUUID();
            group.rows.clear();
        }
        if (!reset && action === 'write') for (const run of runs) {
            const {tool,taskKey} = run.snapshot, key = tool + '/' + taskKey;
            const row = group.rows.get(key) || {tool,taskKey,runs:[]};
            if (!row.runs.some(r => r.runId === run.runId))
                row.runs = [...row.runs,run].sort((a,b) => b.savedAt-a.savedAt).slice(0,2);
            group.rows.set(key,row);
        }
        return {ok:true, json:async () => ({epoch:group.epoch, rows:reset ? [] : [...group.rows.values()],
            reset, nextCursor:null, serverNow:Date.now()})};
    };
}
function browser(rpc, items = new Map(), skew = 0) {
    const store = {get length(){return items.size;},key:n=>[...items.keys()][n],
        getItem:k=>items.get(k) ?? null, setItem:(k,v)=>items.set(k,v), removeItem:k=>items.delete(k)};
    const win = new EventTarget();
    const document = new EventTarget(), navigator = {onLine:true};
    Object.assign(win,{localStorage:store, Alpine:{store:()=>({supabaseUrl:'https://local.example',supabaseKey:'anon'})},
        AmrComparisons:{compare:(a,b)=>({cue:b.caption,summary:a.caption+' → '+b.caption})}});
    const env = {window:win,localStorage:store,document,navigator,crypto:webcrypto,queueMicrotask,Event,
        setTimeout:()=>1, clearTimeout(){},AbortController,TextEncoder,performance,
        Date:class extends Date { static now(){return Date.now() + skew;} }, fetch:rpc};
    for (const file of ['js/components/shared/storage-helpers.js','js/mascot/amr-result-memory.js','js/mascot/amr-memory-sync.js'])
        runInNewContext(readFileSync(join(__dirname,'..',file),'utf8'),env,{filename:file});
    return {items, navigator, api:win.AmrMemorySync, store:win.AmrResultMemory,
        run(taskKey, score, savedAt, tool='example') {
            const caption=score+' points';
            win.AmrResultMemory.save({snapshot:{tool,taskKey,caption,tone:'neutral',kind:'result',
                fingerprint:String(score),metric:null,measures:[],nextStep:'Review.'}, savedAt,comparison:null,repeated:false});
        },result:(task='alpha')=>win.AmrResultMemory.get('example',task)};
}

test('two private browsers import existing tasks and correct a rerun against an unseen device result', async () => {
    const rpc=server(), phone=browser(rpc), desktop=browser(rpc), separate=browser(rpc);
    phone.run('alpha',4,1000); desktop.run('beta',5,1200);
    const {code}=await phone.api.create();await desktop.api.join(code.toLowerCase());
    assert.equal(desktop.result().snapshot.caption,'4 points');
    await phone.api.refresh();assert.equal(phone.result('beta').snapshot.caption,'5 points');
    phone.run('alpha',3,2000);await phone.api.refresh();
    // Desktop has not refreshed since the 4-point baseline.
    desktop.run('alpha',2,3000);await desktop.api.refresh();
    assert.equal(desktop.result().comparison.summary,'3 points → 2 points');
    await phone.api.refresh();assert.equal(phone.result().previousAt,2000);
    await assert.rejects(separate.api.join('0'.repeat(32)),/not found/);
    assert.equal(separate.result(),null);
    desktop.api.disconnect();
    assert.equal(desktop.result(),null);
    assert.equal(desktop.result('beta').snapshot.caption,'5 points');
    await desktop.api.create();
    assert.equal(desktop.result('beta'),null);
    assert.equal(desktop.result(),null);
});
test('a durable offline write survives restart, retries idempotently and cannot undo a remote clear', async () => {
    const rpc=server(), phone=browser(rpc);let loseResponse=false;
    const unreliable=async (url, options) => {
        const response=await rpc(url,options);
        if (loseResponse && JSON.parse(options.body).p_action==='write') {loseResponse=false;throw new TypeError('offline');}
        return response;
    };
    let desktop=browser(unreliable);
    phone.run('alpha',6,1000);const {code}=await phone.api.create();
    await desktop.api.join(code);
    desktop.navigator.onLine=false;desktop.run('alpha',4,2000);
    await assert.rejects(desktop.api.refresh(),/internet/);
    desktop=browser(unreliable,desktop.items);
    assert.equal(desktop.result().snapshot.caption,'4 points');
    loseResponse=true;await assert.rejects(desktop.api.refresh(),/reach/);
    await desktop.api.refresh();
    assert.equal(desktop.result().comparison.summary,'6 points → 4 points');
    assert.equal(desktop.result().repeated,false);
    desktop.navigator.onLine=false;desktop.run('alpha',2,3000);
    await phone.api.clear();desktop.navigator.onLine=true;await desktop.api.refresh();await desktop.api.refresh();
    assert.equal(desktop.result(),null);await phone.api.refresh();assert.equal(phone.result(),null);
});
test('device clock drift preserves run order across a pairing and fresh reruns', async () => {
    const day=86400000, rpc=server(), fast=browser(rpc,new Map(),day), slow=browser(rpc,new Map(),-day);
    fast.run('alpha',4,Date.now()+day-5000);
    await slow.api.join((await fast.api.create()).code);
    const baseline=slow.result();
    assert(Math.abs(baseline.savedAt - (Date.now()-5000)) < 1500);
    const next=slow.api.timestamp(baseline.savedAt);
    assert(next>baseline.savedAt && Math.abs(next-Date.now()) < 1500);
    assert.equal(slow.api.timestamp(next+500),next+501);
    slow.run('alpha',2,next);await slow.api.refresh();await fast.api.refresh();
    assert.equal(fast.result().comparison.summary,'4 points → 2 points');
    assert(slow.api.timestamp(next+500*day) < next+61000);
});
test('an individual rejected receipt does not block independent results in the same batch', async () => {
    const service=server(), client=browser(async (url,options) => {
        const body=JSON.parse(options.body);
        if (body.p_runs?.some(r=>r.snapshot.tool==='invalid')) return {ok:false,status:400,json:async()=>({code:'22023'})};
        return service(url,options);
    });
    const second=browser(service); await second.api.join((await client.api.create()).code);
    client.run('alpha',4,1000,'invalid');client.run('beta',3,2000);await client.api.refresh();
    assert.equal(client.api.state().phase,'pending');
    await second.api.refresh();assert.equal(second.result('beta').snapshot.caption,'3 points');
    assert.equal(second.store.get('invalid','alpha'),null);
});
