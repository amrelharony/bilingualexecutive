const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const crypto = require('node:crypto');
globalThis.crypto ??= crypto.webcrypto;
const {invite,seal,read,random,admit,validDraft,controlsFor,matches}=require('../js/mascot/amr-bridge.js');
const {chunks,collector}=require('../js/mascot/amr-handoff.js');
const {snapshot,preview}=require('../js/mascot/amr-exercise.js');
const source=file=>fs.readFileSync(require.resolve('../js/'+file+'.js'),'utf8');

test('cold links wait for the deferred Amr scripts and leave intervening navigation alone',()=>{
    const app=source('app');
    const start=app.indexOf('this.$nextTick(',app.indexOf('this.showLanding = !previewAmr'));
    assert.ok(start>=0);
    const entry=app.slice(start,app.indexOf('this.isMobile =',start));
    for(const amrEntry of ['bank','guide','office','lab']){
        const location={href:'https://example.org/?'+amrEntry+'=1&keep=1'};
        const window={},calls=[];
        let ready;
        const document={readyState:'interactive',querySelector:()=>null,addEventListener:(event,fn)=>{
            assert.equal(event,'DOMContentLoaded');ready=fn;
        }};
        const history={replaceState:(_,__,url)=>calls.push(url.search)};
        vm.runInNewContext(entry,{window,document,history,location,URL,previewAmr:true,amrEntry,
            $nextTick:fn=>fn(),_dismissPreloader(){},requestAnimationFrame:fn=>fn()});
        assert.deepEqual(calls,[]);
        window.AmrOffice={open:(_,room)=>calls.push(room||'office')};
        window.AmrBank={open:()=>calls.push('bank')};
        window.AmrGuide={open:()=>calls.push('guide')};
        if(amrEntry==='office')location.href+='#tool/flow';
        ready();
        assert.deepEqual(calls,amrEntry==='office'?[]:[amrEntry,'?keep=1']);
    }
});

test('multilingual transfers require every authenticated frame in sequence and respect bounds',()=>{
    const value={answer:'عمل ممتاز 🗂'.repeat(2650)};
    const parts=chunks('journal',value,random(12));
    assert.ok(parts.length>2);
    const accept=collector();
    assert.equal(accept(parts[1]),undefined);
    assert.equal(accept(parts[0]),undefined);
    assert.equal(accept({...parts[1],id:random(12)}),undefined);
    assert.equal(accept(parts.at(-1)),undefined);
    assert.equal(accept({...parts[0],count:257}),undefined);
    assert.equal(accept({...parts[0],count:1,part:'x'.repeat(24001)}),undefined);
    for(const part of parts.slice(0,-1))assert.equal(accept(part),undefined);
    assert.deepEqual(accept(parts.at(-1)),{key:'journal',value});
    assert.equal(accept(parts.at(-1)),undefined);
    assert.equal(accept({...parts[0],count:1,part:'!'}),undefined);
    assert.throws(()=>chunks('bank','z'.repeat(256*18000),random(12)));
});

test('board QR is consumed once and a role is cryptographically separate from other seats and private pairing',async()=>{
    const token=random(32);
    const window={dispatchEvent(){},addEventListener(){}};
    const location={hash:'#companion='+token+'.cto',pathname:'/',search:'?amr=1'};
    const history={replaceState:(_,__,value)=>assert.equal(value,'/?amr=1')};
    vm.runInNewContext(source('mascot/amr-bridge-scan'),{window,location,history,Event});
    assert.equal(window.takeAmrBridgeInvite().seat,'cto');
    assert.equal(window.takeAmrBridgeInvite(),undefined);
    const [host,guest,other,privateDevice]=await Promise.all([invite(token,'cto'),invite(token,'cto'),invite(token,'cfo'),invite(token)]);
    assert.equal(host.room,guest.room);
    assert.equal(new Set([host.room,other.room,privateDevice.room]).size,3);
    await assert.rejects(invite(token,'owner'));
    const m={kind:'hello',from:random(12),seq:1};
    const encoded=await seal(host.key,m);
    assert.deepEqual(await read(guest.key,encoded),m);
    assert.equal(await read(other.key,encoded),undefined);
    assert.equal(await read(privateDevice.key,encoded),undefined);
    const [a,b]=await Promise.all([host.accept(guest.share),guest.accept(host.share)]);
    assert.equal(a.pin,b.pin);
    const vote={...m,kind:'seat-vote',seq:2,data:{vote:'yes',token:random(12)}};
    assert.deepEqual(await read(a.key,await seal(b.key,vote)),vote);
});

test('a guest can vote but cannot switch slides, transfer work, or control another seat',()=>{
    const s={seat:'cro',host:true,expires:Date.now()+20000,keys:{},phase:'online',id:random(12),peer:random(12),last:4};
    const msg={kind:'seat-vote',to:s.id,from:s.peer,seq:5,data:'vote-cro-yes'};
    assert.equal(admit(s,msg,true),true);
    for(const kind of ['status','draft','bundle','receipt','visit','control','seat-brief'])
        assert.equal(admit(s,{...msg,kind},true),false);
    for(const change of [{phase:'waiting'},{seat:undefined},{peer:random(12)},{last:5},{expires:Date.now()-1}])
        assert.equal(admit({...s,...change},msg,true),false);
    assert.equal(admit({...s,host:false},{...msg,kind:'seat-brief'},true),true);
    assert.equal(admit({...s,host:false},msg,true),false);
});

test('radio drafts target an existing question and only accept enabled options',()=>{
    const fields=[0,1,2].map(n=>({name:'readiness-service',type:'radio',value:String(n),checked:n===0,disabled:n===2,
        getAttributeNames:()=>['x-model.number'],getAttribute:k=>k==='x-model.number'?'answers[q.id]':'Answer '+n,
        _x_model:{get:()=>0,set:()=>assert.fail()},closest:()=>null,getClientRects:()=>[{}]}));
    const panel={querySelectorAll:()=>fields};
    const rows=controlsFor(panel);
    assert.equal(rows.length,1);
    const {key}=rows[0];
    assert.equal(matches(panel,[{key,value:'1'}])[0].next,1);
    assert.equal(matches(panel,[{key,value:'2'}]).length,0);
});

function component(file) {
    let build;
    const document={addEventListener:(_,fn)=>fn()};
    const Alpine={data:(_,fn)=>{build=fn;},store:()=>({trackToolUse(){},trackGameComplete(){assert.fail('Unexpected completion');}})};
    vm.runInNewContext(source('components/'+file),{document,Alpine});
    const app=build();app.$nextTick=()=>{};
    return app;
}
test('Gemba Walk restores even a revealed question from local choices without accepting remote scores',()=>{
    const app=component('sims/gemba-walk');
    app.start();app.askQuestion(0);app.nextDepartment();app.askQuestion(2);
    const {data}=snapshot('gemba',app);
    const receiver=component('sims/gemba-walk');
    const {patch}=preview('gemba',receiver,{...data,metrics:{insight:9999},gameOver:true});
    assert.equal(receiver.active,false);
    assert.equal(patch.metrics.insight,app.metrics.insight);
    assert.equal(patch.metrics.trust,app.metrics.trust);
    assert.equal(patch.selectedQuestion.text,app.selectedQuestion.text);
    assert.equal(patch.gameOver,false);
    assert.equal(preview('gemba',app,{step:1,choices:[3]}),undefined);
    assert.equal(preview('gemba',app,{step:4,choices:[0,0,0,0]}),undefined);
    const draft={id:random(12),tool:'gemba',checkpoint:data};
    assert.equal(validDraft(draft),true);
    assert.equal(validDraft({...draft,fields:[]}),false);
    assert.equal(validDraft({...draft,tool:'unknown'}),false);
});

test('KPI, Omar and Bionic Bank recover their steps, derived values and input limits',()=>{
    const wizard=component('forge/kpi-designer');
    wizard.quickFill(wizard.presets[1]);
    const kpi=snapshot('kpi',wizard);
    assert.equal(kpi.data.step,4);
    assert.equal(preview('kpi',wizard,kpi.data).patch.form.who,wizard.form.who);
    assert.equal(preview('kpi',wizard,{step:3,choices:['','','','']}),undefined);
    const omar=component('sims/omar-2015');
    omar.start();omar.applyChoice(omar.currentEvent.choices[0]);omar.nextDecision();
    const copy=preview('omar2015',omar,snapshot('omar2015',omar).data);
    assert.equal(copy.patch.currentEvent.id,omar.currentEvent.id);
    assert.equal(copy.patch.state.stress,omar.state.stress);
    assert.equal(preview('omar2015',omar,{step:1,choices:[9]}),undefined);
    const bank=component('sims/bionic-bank');
    bank.start();bank.setAiPercent('fraud',37);
    const {data}=snapshot('bionicbank',bank);
    const rebuilt=preview('bionicbank',bank,data);
    assert.equal(rebuilt.patch.metrics.bionicScore,bank.metrics.bionicScore);
    assert.equal(rebuilt.patch.processes.find(p=>p.id==='fraud').aiPercent,37);
    data.choices[0]=bank.processes[0].maxAi+1;
    assert.equal(preview('bionicbank',bank,data),undefined);
});

test('both graduation entries unlock together and older graduates can recover the missing one',()=>{
    for(const initial of [[],['graduate-ten']]){
        let saved=initial;
        let dates={};
        const chapters=Array.from({length:10},()=>({status:'completed'}));
        const window={Alpine:{$data:()=>({metroMap:[{chapters}]})},addEventListener(){},
            safeStorage:{getJSON:k=>k.includes('discoveries')?saved:k.includes('earned-dates')?dates:undefined,
                setJSON:(k,v)=>{if(k.includes('discoveries'))saved=v;else if(k.includes('earned-dates'))dates=v;}}};
        vm.runInNewContext(source('mascot/amr-office'),{window,document:{querySelector:()=>null}});
        window.AmrOffice.discover('graduate-ten');
        window.AmrOffice.discover('graduate-ten');
        assert.deepEqual([...saved].sort(),['graduate','graduate-ten']);
        assert.equal(window.AmrOffice.collectionSize,2);
        assert.equal(window.AmrOffice.awardsOn(dates.graduate).length,2-initial.length);
    }
});

test('new run and furniture sheets retain the inspected transparent artwork',()=>{
    for(const [name,hash] of [
        ['run','afc355ab3bad5431d6df9d37b9e8c6cdc54e856df014967ffc7d10eb8369e688'],
        ['furnishings','a00c5be87ff783b945d5aae95311c03f3207f0174df8fc6a330a6d91c7564669']
    ])assert.equal(crypto.createHash('sha256').update(fs.readFileSync(require.resolve('../assets/amr-'+name+'.webp'))).digest('hex'),hash);
});
