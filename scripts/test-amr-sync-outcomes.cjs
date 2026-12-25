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
        const {p_action:action,p_code:code,p_epoch:epoch,p_runs:runs,p_cursor:key} = JSON.parse(options.body);
        if (action === 'create' && !groups.has(code)) groups.set(code, {epoch:webcrypto.randomUUID(), rows:new Map()});
        const group = groups.get(code);
        if (!group) return {ok:false,json:async () => ({message:'Unknown device link code'})};
        const reset = !!epoch && epoch !== group.epoch;
        let removed=false;
        if(!reset&&action==='forget'){
            const row=group.rows.get(key);
            if(row?.runs[0]?.runId===runs[0].runId&&row?.runs[0]?.savedAt===runs[0].savedAt){
                row.taskVersion=(row.taskVersion||0)+1;
                row.runs=[];
                removed=true;
            }
        }
        if (!reset && action === 'clear') {
            group.epoch = webcrypto.randomUUID();
            group.rows.clear();
        }
        if (!reset && action === 'write') for (const run of runs) {
            const {tool,taskKey} = run.snapshot, key = tool + '/' + taskKey;
            const row = group.rows.get(key) || {tool,taskKey,runs:[]};
            if((run.taskVersion||0)!==(row.taskVersion||0))continue;
            if (!row.runs.some(r => r.runId === run.runId))
                row.runs = [...row.runs,run].sort((a,b) => b.savedAt-a.savedAt).slice(0,2);
            group.rows.set(key,row);
        }
        return {ok:true, json:async () => ({epoch:group.epoch, rows:reset ? [] : [...group.rows.values()],
            removed,reset, nextCursor:null, serverNow:Date.now()})};
    };
}
function browser(rpc, items = new Map(), skew = 0, session = new Map(), realtime = {}) {
    const store = {get length(){return items.size;},key:n=>[...items.keys()][n],
        getItem:k=>items.get(k) ?? null, setItem:(k,v)=>items.set(k,v), removeItem:k=>items.delete(k)};
    const win = new EventTarget();
    const document = new EventTarget(), navigator = {onLine:true};
    Object.assign(win,{localStorage:store, sessionStorage:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v)},
        Alpine:{store:()=>({supabaseUrl:'https://local.example',supabaseKey:'anon',supabase:realtime.db})},
        AmrComparisons:{compare:(a,b)=>({cue:b.caption,summary:a.caption+' → '+b.caption})}});
    const env = {window:win,localStorage:store,document,navigator,crypto:webcrypto,queueMicrotask,Event,
        setTimeout:realtime.setTimeout||(()=>1), clearTimeout:realtime.clearTimeout||(()=>{}),AbortController,TextEncoder,performance,btoa,atob,location:{origin:'https://app.example',pathname:'/'},
        Date:class extends Date { static now(){return Date.now() + skew;} }, fetch:rpc};
    for (const file of ['js/components/shared/storage-helpers.js','js/mascot/amr-result-memory.js','js/mascot/amr-memory-sync.js',
        'js/mascot/amr-coach.js','js/mascot/amr-guide.js'])
        runInNewContext(readFileSync(join(__dirname,'..',file),'utf8'),env,{filename:file});
    return {items, navigator, document, api:win.AmrMemorySync, store:win.AmrResultMemory,guide:win.AmrGuide,
        tasks(){
            win.crypto=webcrypto;
            env.CustomEvent=CustomEvent;
            for (const file of ['amr-comparisons','amr-tasks'])
                runInNewContext(readFileSync(join(__dirname,'..','js/mascot/'+file+'.js'),'utf8'),env);
            return win.AmrTasks;
        },
        run(taskKey, score, savedAt, tool='example') {
            const caption=score+' points';
            win.AmrResultMemory.save({snapshot:{tool,taskKey,caption,tone:'neutral',kind:'result',
                fingerprint:String(score),metric:null,measures:[],nextStep:'Review.'}, savedAt,comparison:null,repeated:false});
        },result:(task='alpha')=>win.AmrResultMemory.get('example',task)};
}

test('a private task resumes on a paired device without its nickname or private action text in any transfer',async()=>{
    const service=server(),requests=[];
    const rpc=async(url,options)=>{requests.push(options.body);return service(url,options);};
    const desk=browser(rpc),phone=browser(rpc);
    const a=desk.tasks(),b=phone.tasks();
    const tool='dataswamp';
    const existing=a.key(tool);
    desk.run(existing,45,100,tool);
    const {code}=await desk.api.create();
    const first=await a.identifier(tool,'Private Initiative East'),second=await a.identifier(tool,'Private Initiative West');
    assert.notEqual(first,second);
    assert.notEqual(first,existing);
    assert.notEqual(first,await a.identifier('lineage','Private Initiative East'));
    desk.run(first,1,1000,tool);
    desk.run(second,3,2000,tool);
    desk.store.save({snapshot:{tool:'shields',taskKey:'old',caption:'25.06%',tone:'neutral',kind:'result',
        fingerprint:'old',metric:null,measures:[],nextStep:'private cap 4321 with $87K'},savedAt:2500});
    await desk.api.refresh();
    await phone.api.join(code);
    assert.equal(await b.identifier(tool,'  private    initiative EAST '),first);
    assert.equal(b.key(tool),existing);
    assert.ok(b.select(tool,first));
    assert.equal(a.label(tool,first),b.label(tool,b.key(tool)));
    assert.equal(phone.store.get(tool,b.key(tool)).snapshot.caption,'1 points');
    phone.run(b.key(tool),2,3000,tool);
    await phone.api.refresh();await desk.api.refresh();
    assert.equal(desk.store.get(tool,first).previousAt,1000);
    assert.equal(desk.store.get(tool,second).snapshot.caption,'3 points');
    assert.equal(desk.store.get(tool,existing).snapshot.caption,'45 points');
    assert.doesNotMatch(JSON.stringify([requests,[...phone.items],[...desk.items]]),/private initiative|private cap 4321|\$87K/i);
    assert.ok(await desk.api.forget(desk.store.get(tool,first)));
    await phone.api.refresh();
    assert.equal(b.key(tool),existing);
    assert.equal(phone.store.get(tool,first),null);
    assert.equal(phone.store.get(tool,second).snapshot.caption,'3 points');
});

test('forget one linked task checks the latest version and prevents stale uploads without losing other work',async()=>{
    const rpc=server(),phone=browser(rpc),desk=browser(rpc);
    const {code}=await phone.api.create();
    phone.run('alpha',1,1000);phone.run('beta',10,1200);
    await phone.api.refresh();await desk.api.join(code);
    const old=desk.result();
    phone.run('alpha',2,2000);await phone.api.refresh();
    assert.equal(await desk.api.forget(old),false);
    assert.equal(desk.result().snapshot.caption,'2 points');
    phone.navigator.onLine=false;
    phone.run('alpha',3,99999);phone.run('gamma',6,4000);
    assert.ok(await desk.api.forget(desk.result()));
    assert.equal(desk.result(),null);
    phone.navigator.onLine=true;
    await phone.api.refresh();await desk.api.refresh();
    assert.equal(phone.result(),null);
    assert.equal(desk.result(),null);
    assert.equal(desk.result('beta').snapshot.caption,'10 points');
    assert.equal(desk.result('gamma').snapshot.caption,'6 points');
    const reopened=browser(rpc,phone.items);
    reopened.run('alpha',4,5000);await reopened.api.refresh();await desk.api.refresh();
    assert.equal(desk.result().snapshot.caption,'4 points');
    assert.equal(desk.result().previousAt,undefined);
    assert.ok(await desk.api.forget(desk.result()));
    await reopened.api.refresh();
    assert.equal(reopened.result(),null);
});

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
test('decision journals survive local and remote clears while staying separate across links and devices',async()=>{
    const service=server(), requests=[];
    const rpc=async(url,options)=>{requests.push(options.body);return service(url,options);};
    const second=browser(rpc);
    let first=browser(rpc);
    const texts=()=>first.guide.exportMemory().decisions.map(d=>d.text).join(',');
    const save=text=>assert.equal(first.guide.importMemory({practice:{},decisions:[
        {tool:'mysteryshop',text,reason:'Private rationale',due:'2026-12-21',created:123,taskKey:'',baseline:0}
    ]}),true);
    save('Browser only');
    const {code}=await first.api.create();
    assert.equal(texts(),'');
    assert.match(first.items.get('amr-decisions-v1/device'),/Browser only/);
    save('Private link A');
    await second.api.join(code);
    assert.equal(second.guide.exportMemory().decisions.length,0);
    await first.api.clear();
    assert.equal(texts(),'Private link A');
    first=browser(rpc,first.items);
    await second.api.refresh();
    await second.api.clear();
    await first.api.refresh();
    assert.equal(texts(),'Private link A');
    first.api.disconnect();
    assert.equal(texts(),'Browser only');
    const other=await first.api.create();
    assert.equal(texts(),'');
    save('Private link B');
    first.api.disconnect();
    await second.api.clear();
    await first.api.join(code);
    assert.equal(texts(),'Private link A');
    first.api.disconnect();
    await first.api.join(other.code);
    assert.equal(texts(),'Private link B');
    assert.ok(![...first.items.keys()].some(key=>key.includes(code.replaceAll('-','').toLowerCase())));
    assert.doesNotMatch(requests.join(''),/Browser only|Private link|Private rationale/);
});
test('existing epoch-keyed journals stay available across an upgrade and a linked result clear',async()=>{
    const rpc=server(), owner=browser(rpc);
    await owner.api.create();
    const {code,epoch}=JSON.parse(owner.items.get('bilingual_amr_link_v1'));
    const earlier=new Map([['bilingual_amr_link_v1',JSON.stringify({code,epoch})],['amr-decisions-v1/'+epoch,
        JSON.stringify([{tool:'mysteryshop',text:'Original',reason:'Rationale',due:'2026-12-21',created:1,taskKey:'',baseline:0}])]]);
    const client=browser(rpc,earlier);
    await client.api.clear();
    assert.equal(client.guide.exportMemory().decisions[0].text,'Original');
    assert.equal(browser(rpc,earlier).guide.exportMemory().decisions[0].text,'Original');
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

function qrServer() {
    const service = server(), tickets = new Map(), requests = [];
    const ok = body => ({ok:true,json:async () => body});
    const unavailable = () => ({ok:false,status:404,json:async () => ({code:'P0002'})});
    const rpc = async (url, options) => {
        if (!url.endsWith('/amr_qr_pair')) return service(url, options);
        const req = JSON.parse(options.body);
        requests.push(req);
        const {p_action:action,p_code:owner,p_ticket:ticket,p_claim:claim,p_packet:packet} = req;
        const entry=tickets.get(ticket);
        if (action === 'issue') {
            for (const [id, t] of tickets) if (t.owner === owner) tickets.delete(id);
            tickets.set(ticket, {owner,packet});
            return ok({serverNow:Date.now(),expiresAt:Date.now()+300000});
        }
        if (action === 'cancel') return ok({revoked:entry?.owner === owner && tickets.delete(ticket)});
        if (!entry) return unavailable();
        if (action === 'inspect') return ok({same:entry.owner === owner});
        if (entry.claim && entry.claim !== claim) return unavailable();
        entry.claim = claim;
        return ok({packet:entry.packet});
    };
    return {rpc,requests};
}

test('QR transfers private memory after confirmation and leaves conflicting links intact', async () => {
    const {rpc,requests}=qrServer();
    const desktop=browser(rpc), phone=browser(rpc), other=browser(rpc), replay=browser(rpc);
    desktop.run('alpha',4,Date.now());
    const code=(await desktop.api.create()).code.replace(/-/g,'').toLowerCase();
    const original=(await other.api.create()).code;
    const invite=await desktop.api.createQrInvite();
    const url=new URL(invite.url);
    assert.equal(url.origin,'https://app.example');
    assert.equal(url.search,'');
    assert.equal(url.hash,'#amr-link='+invite.token);
    assert.match(invite.token,/^[A-Za-z0-9_-]{43}$/);
    assert(!url.href.includes(code));
    const issued = requests[0];
    assert.match(issued.p_packet,/^[A-Za-z0-9_-]{59}$/);
    assert(!issued.p_packet.includes(code));
    assert(!issued.p_ticket.includes(invite.token));
    assert(invite.expiresAt > Date.now()+290000);
    await assert.rejects(other.api.joinQrInvite(invite.token), e=>e.code === 'different-history');
    assert.equal(other.api.state().code,original);
    assert.equal(requests.filter(r=>r.p_action==='consume').length,0);
    assert.equal((await phone.api.joinQrInvite(invite.token)).alreadyLinked,false);
    assert.equal(phone.result().snapshot.caption,'4 points');
    assert.equal((await phone.api.joinQrInvite(invite.token)).alreadyLinked,true);
    await assert.rejects(replay.api.joinQrInvite(invite.token), e=>e.code === 'unavailable');
    assert(requests.filter(r=>r.p_action==='consume').every(r=>!('p_code' in r)));
    assert(!JSON.stringify(requests).includes(invite.token));
    const next=await desktop.api.createQrInvite();
    await assert.rejects(replay.api.joinQrInvite(invite.token), e=>e.code==='unavailable');
    await desktop.api.cancelQrInvite(next.token);
    await assert.rejects(replay.api.joinQrInvite(next.token), e=>e.code==='unavailable');
});

test('QR retries a lost claim response after reload and resumes a partially completed link', async () => {
    const {rpc}=qrServer(), desktop=browser(rpc);
    desktop.run('alpha',7,Date.now());
    await desktop.api.create();
    const {token}=await desktop.api.createQrInvite();
    let loseAck=true, afterConsume=false, listCalls=0;
    const unstable=async (url,options) => {
        const response=await rpc(url,options);
        const {p_action:action}=JSON.parse(options.body);
        if (action==='consume') {
            afterConsume=true;
            if (loseAck) {loseAck=false; throw new TypeError('lost response');}
        }
        if (afterConsume && action==='list' && ++listCalls === 2) throw new TypeError('lost network');
        return response;
    };
    const items=new Map(), tabSession=new Map();
    let phone=browser(unstable,items,0,tabSession);
    phone.navigator.onLine=false;
    await assert.rejects(phone.api.joinQrInvite(token), /internet/);
    phone.navigator.onLine=true;
    await assert.rejects(phone.api.joinQrInvite(token), /reach/);
    assert.equal(phone.api.state().linked,false);
    phone=browser(unstable,items,0,tabSession);
    const linked=await phone.api.joinQrInvite(token);
    assert(linked.linked && linked.phase==='pending');
    await phone.api.refresh();
    assert.equal(phone.result().snapshot.caption,'7 points');
});

test('only the linked phone can match a QR task hint and the hint changes per scan',async()=>{
    const {rpc}=qrServer();
    const a=browser(rpc), b=browser(rpc), other=browser(rpc);
    const tool='dataswamp', key=await a.tasks().identifier(tool,'Private initiative');
    await a.api.create();a.run(key,3,Date.now(),tool);await a.api.refresh();
    const invite=await a.api.createQrInvite();
    const tag=await a.api.qrTaskHint(invite.token,tool,key);
    assert.match(tag,/^[0-9a-f]{24}$/);
    assert.equal(await b.api.qrTaskHint(invite.token,tool,key),'');
    await b.api.joinQrInvite(invite.token);
    assert.equal(await b.api.qrTaskHint(invite.token,tool,key),tag);
    assert.equal(await b.api.qrTaskHint(invite.token,tool,'not-saved'),'');
    await other.api.create();other.run(key,3,Date.now(),tool);await other.api.refresh();
    assert.notEqual(await other.api.qrTaskHint(invite.token,tool,key),tag);
    assert.notEqual(await a.api.qrTaskHint((await a.api.createQrInvite()).token,tool,key),tag);
});

test('turning on sync preserves the imported task, without reusing it for a different link',async()=>{
    const rpc=server(), tool='dataswamp', desk=browser(rpc), other=browser(rpc);
    const picks=desk.tasks(), original=picks.key(tool);
    const a=await picks.identifier(tool,'Morning'), b=await picks.identifier(tool,'Evening');
    picks.select(tool,a);
    desk.run(a,3,Date.now()-1000,tool);
    desk.run(b,5,Date.now(),tool);
    await desk.api.create();
    assert.equal(picks.key(tool),a);
    desk.api.disconnect();
    assert.equal(picks.key(tool),original);
    picks.select(tool,a);
    await desk.api.join((await other.api.create()).code);
    assert.equal(picks.key(tool),original);
    assert.equal(desk.store.get(tool,a),null);
});

test('a late phone acknowledgement still confirms a retired QR, but retirement alone never establishes success',async()=>{
    const win=new EventTarget(), document=new EventTarget(), parts=new Map(), timers=new Map();
    let serial=0, receive, closed=0, linked=0;
    const element=selector=>{
        if (!parts.has(selector)) {
            const el=new EventTarget();
            Object.assign(el,{querySelector:element,showModal(){this.open=true;},hidden:false});
            parts.set(selector,el);
        }
        return parts.get(selector);
    };
    document.querySelector=element;
    document.getElementById=element;
    const channel={on(_kind,_filter,cb){receive=cb;return this;},subscribe(){}};
    Object.assign(win,{
        AmrMemorySync:{state:()=>({linked:true}),createQrInvite:async()=>({token:'abc',url:'https://app.example',expiresAt:Date.now()+300000}),qrActive:async()=>false},
        AmrLinkQR:{draw:async()=>{},clear(){}},AmrQRScan:{read:()=>null},
        Alpine:{store:()=>({supabase:{channel:()=>channel,removeChannel:()=>{closed++}}}),$data:()=>null}
    });
    win.addEventListener('amr-device-linked',()=>{linked++});
    const env={window:win,document,crypto:webcrypto,TextEncoder,Event,
        setTimeout(fn,ms){timers.set(++serial,{fn,ms});return serial;},clearTimeout(n){timers.delete(n);}};
    const next=async()=>{
        const [k,t]=[...timers].sort((a,b)=>a[1].ms-b[1].ms)[0];
        timers.delete(k);
        await t.fn();
    };
    runInNewContext(readFileSync(join(__dirname,'../js/mascot/amr-qr-pairing.js'),'utf8'),env);
    const open=async()=>{
        receive=null;
        element('[data-amr-sync-qr]').dispatchEvent(new Event('click'));
        for(let i=0;i<100&&!receive;i++)await new Promise(r=>setTimeout(r,2));
        assert.equal(typeof receive,'function');
        await next();
        assert.equal(element('[data-amr-qr-image]').hidden,true);
    };
    await open();
    assert.equal(closed,0);
    receive({payload:{proof:'wrong'}});
    assert.equal(linked,0);
    const proof=Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode('amr-qr-received/abc'))).toString('hex');
    receive({payload:{proof}});
    assert.equal(linked,1);
    assert.equal(closed,1);
    assert.match(element('[data-amr-qr-status]').textContent,/Phone linked/);
    await open();
    await next();
    assert.equal(linked,1);
    assert.equal(closed,2);
    assert.match(element('[data-amr-qr-status]').textContent,/QR code closed/);
});

// Test only the wake-up channel. Snapshot transfer still uses the normal RPC.
function signalBus() {
    const channels = new Set(), messages = [];
    const db = {
        channel(topic) {
            const ch = {
                topic,
                on(type, options, handle) {
                    assert.equal(type, 'broadcast');
                    assert.equal(options.event, 'changed');
                    this.handle = handle;
                    return this;
                },
                subscribe(ready) { channels.add(this); ready('SUBSCRIBED'); },
                send(message) {
                    messages.push({topic, message});
                    for (const peer of channels)
                        if (peer !== this && peer.topic === topic) peer.handle(message);
                }
            };
            return ch;
        },
        removeChannel(ch) { channels.delete(ch); }
    };
    // On some networks the live channel never connects, but a plain request still goes out.
    const blocked = {
        channel: topic => ({
            on() { return this; },
            subscribe(report) { report('CHANNEL_ERROR'); },
            send() { throw Error('Not connected'); },
            async httpSend(event, payload) {
                const message = {type:'broadcast', event, payload};
                messages.push({topic, message});
                for (const peer of channels) if (peer.topic === topic) peer.handle(message);
            }
        }),
        removeChannel() {}
    };
    function client(service, live = true) {
        const timers = new Set();
        const api = browser(service, new Map(), 0, new Map(), {
            db: live ? db : blocked,
            setTimeout(fn,ms) { const item={fn,ms}; timers.add(item); return item; },
            clearTimeout(item) { timers.delete(item); }
        });
        api.timer = () => [...timers].sort((a,b) => a.ms-b.ms)[0];
        return api;
    }
    async function ready(count) {
        for (let n=0; n<100 && channels.size!==count; n++)
            await new Promise(resolve => setTimeout(resolve, 2));
        assert.equal(channels.size, count);
    }
    return {client, messages, channels, ready};
}

test('linked peers wake on committed writes and clears without sharing results in broadcasts', async () => {
    const bus=signalBus(), rpc=server();
    const desk=bus.client(rpc), phone=bus.client(rpc), unrelated=bus.client(rpc);
    const {code}=await desk.api.create();
    await phone.api.join(code);
    await unrelated.api.create();
    await bus.ready(3);
    assert.equal(phone.timer().ms,30000);
    desk.run('alpha',76,Date.now());
    assert.equal(bus.messages.length,0);
    await desk.api.refresh();
    assert.equal(bus.messages.length,1);
    const {topic,message}=bus.messages[0];
    assert.match(topic,/^amr-refresh-[a-f0-9]{64}$/);
    assert.equal(topic.includes(code.replaceAll('-','').toLowerCase()),false);
    assert.deepEqual(Object.keys(message.payload),['proof']);
    assert.match(message.payload.proof,/^[a-f0-9]{64}$/);
    assert.equal(topic.includes(message.payload.proof),false);
    assert.equal(phone.result(),null);
    assert.equal(phone.timer().ms,100);
    assert.equal(unrelated.timer().ms,30000);
    await phone.timer().fn();
    assert.equal(phone.result().snapshot.caption,'76 points');
    assert.equal(bus.messages.length,1);
    for (const channel of bus.channels) channel.handle({payload:{proof:'unrelated'}});
    // The channel was live throughout this check, so the next one can wait.
    assert.equal(phone.timer().ms,300000);
    await desk.api.clear();
    assert.equal(phone.timer().ms,100);
    await phone.timer().fn();
    assert.equal(phone.result(),null);
    phone.document.hidden=true;
    phone.document.dispatchEvent(new Event('visibilitychange'));
    await bus.ready(2);
    assert.equal(phone.timer(),undefined);
    phone.document.hidden=false;
    phone.document.dispatchEvent(new Event('visibilitychange'));
    await phone.timer().fn();
    await bus.ready(3);
    phone.api.disconnect();
    unrelated.api.disconnect();
    desk.api.disconnect();
    await bus.ready(0);
});

test('a change during a stale list fetch schedules a follow-up, even if the first fetch succeeds',async () => {
    const bus=signalBus(), rpc=server();
    let release, hold=false;
    const desk=bus.client(rpc), phone=bus.client(async (...args)=>{
        const response=await rpc(...args);
        if (hold) await new Promise(resolve=>{release=resolve;});
        return response;
    });
    await phone.api.join((await desk.api.create()).code);
    await bus.ready(2);
    hold=true;
    const pending=phone.api.refresh();
    await new Promise(resolve=>setImmediate(resolve));
    desk.run('alpha',65,Date.now());
    await desk.api.refresh();
    hold=false;
    release();
    await pending;
    assert.equal(phone.timer().ms,100);
    await phone.timer().fn();
    assert.equal(phone.result().snapshot.caption,'65 points');
});

test('a device whose network blocks the live channel still tells the other one at once',async () => {
    const bus=signalBus(), rpc=server();
    const desk=bus.client(rpc,false), phone=bus.client(rpc);
    await phone.api.join((await desk.api.create()).code);
    await bus.ready(1);
    await phone.api.refresh();
    assert.equal(phone.timer().ms,300000);
    desk.run('alpha',76,Date.now());
    await desk.api.refresh();
    assert.equal(phone.timer().ms,100);
    await phone.timer().fn();
    assert.equal(phone.result().snapshot.caption,'76 points');
    assert.deepEqual(Object.keys(bus.messages.at(-1).message.payload),['proof']);
});
