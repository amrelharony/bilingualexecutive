'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {join}=require('node:path');

// Exercise the real voice engine and chat consent, pause and cancellation
// handlers without a hardware speaker, browser, downloaded model or network.
const source=name=>readFileSync(join(__dirname,'../js/mascot',name),'utf8');
const engine=source('amr-natural-voice.js');
const chat=source('mascot-assistant.js');
function part(start,end){
    const a=chat.indexOf(start),b=chat.indexOf(end,a);
    assert.ok(a>=0&&b>a,'Missing chat handler '+start);
    return chat.slice(a,b);
}
const handlers=part('  function available(playback','  function standby(')+
    part('  let narration = null;', '  voiceButton.hidden =')+
    part('  function spokenLines(', '  function clearVoiceCheck(')+
    part('  function readAnswer(', '  function labelAnswer(')+
    part('  function finishClose()', '  window.visualViewport?.addEventListener');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const phrase='Private synthetic task has a changed score.';
function setup({store=new Map(),denyStorage=false,unavailable=false,preview}={}){
    const workers=[],requests=[],contexts=[],sources=[],events=[],device=[],timers=new Set();
    const localStorage={
        getItem(k){if(denyStorage)throw Error();return store.get(k)??null;},
        setItem(k,v){if(denyStorage)throw Error();store.set(k,v);}
    };
    const listeners={};
    const button=()=>({
        textContent:'Listen',setAttribute(k,v){this[k]=v;},classList:{add(){},remove(){},contains:k=>k==='open'},
        append(...nodes){this.children=nodes;},closest(){return null;},
        after(el){this.offer=el;},before(el){this.pause=el;},remove(){this.removed=true;},
        focus(){document.activeElement=this;},scrollIntoView(){}
    });
    const reply=button(),status=button();
    const document={hidden:false,createElement:button,querySelector:()=>null,
        addEventListener(name,fn){this[name]=fn;}};
    class Worker{
        constructor(url,opts){this.url=url;this.type=opts.type;this.sent=[];workers.push(this);}
        postMessage(msg){this.sent.push(msg);}
        terminate(){this.dead=true;}
        emit(data={samples:new Float32Array(2400),rate:24000}){
            this.onmessage?.({data:{id:this.sent.at(-1).id,...data}});
        }
    }
    class AudioContext{
        constructor(){contexts.push(this);this.destination={};}
        async resume(){this.state='running';}
        async suspend(){this.state='suspended';}
        async close(){this.state='closed';}
        async decodeAudioData(){return {duration:1};}
        createBuffer(channels,n,rate){
            return {duration:n/rate,copyToChannel(data,i){this.copied=channels===1&&i===0&&data.length===n;}};
        }
        createBufferSource(){
            const output={connect(dest){this.dest=dest;},start(){this.playing=true;},
                stop(){this.playing=false;},disconnect(){this.dest=null;}};
            sources.push(output);
            return output;
        }
    }
    const fetch=async(url,options)=>{
        requests.push({url,options});
        return preview?preview():{ok:true,arrayBuffer:async()=>new ArrayBuffer(2)};
    };
    const window={
        Worker:unavailable?null:Worker,AudioContext,WebAssembly,fetch,
        addEventListener(name,fn){(listeners[name]??=[]).push(fn);},
        speechSynthesis:{
            pause(){},resume(){},cancel(){},
            getVoices(){return [{voiceURI:'local',lang:'en-US',localService:true}];},
            speak(u){device.push(u);u.onstart();}
        },
        SpeechSynthesisUtterance:class{constructor(text){this.text=text;}},
        AmrCharacter:{speak(_,active){events.push(active);},speechEvent(_,name){events.push(name);}}
    };
    const timer=(fn,ms)=>{const key={fn,ms};timers.add(key);return key;};
    const clear=key=>timers.delete(key);
    const env={window,document,Worker,fetch,localStorage,Float32Array,AbortController,performance,
        setTimeout:timer,setInterval:timer,clearInterval:clear,clearTimeout:clear,
        panel:{open:true,...button()},voiceStatus:status,sprite:{},portrait:button(),reply,playbackAvailable:true,
        input:{},talkBox:{},again:0,session:null,recognition:null,dictationOnly:false,
        startTalk:button(),standby(){},micControl(){},stopPresentation(){},
        privacy:{querySelector:button},attach:{},chatEntry:null,context:{},gestureTimer:0,
        clearSearchNote(){},cancelReply(){},endExchange(){},clearVoiceCheck(){},
        gallery:{hidden:true},modeList:{hidden:true},returnFocus:null,requestAnimationFrame(){}};
    runInNewContext(engine+'\n'+handlers+[
        'this.play=(text,sample,auto)=>{',
        '  voiceCheck=sample?{reply:{contains:()=>true}}:null;',
        '  readAnswer(reply,text,auto?{auto:true}:null);',
        '};this.stop=stopVoice;'
    ].join('\n'),env);
    const click=name=>{
        const box=reply.offer;
        assert.ok(box&&!box.removed,'Consent or retry offer needed');
        const action=box.children.find(n=>n.textContent===name);
        assert.ok(action,'Missing '+name);
        action.onclick();
    };
    const play=(text=phrase,sample=false,auto=false)=>env.play(text,sample,auto);
    const start=()=>{play();click('Download & listen');return workers.at(-1);};
    const expire=()=>{for(const token of [...timers])if(timers.delete(token))token.fn();};
    const hide=()=>{for(const listener of listeners.pagehide)listener();};
    const closeChat=()=>{env.panel.open=false;env.finishClose();env.panel.open=true;};
    return {workers,requests,contexts,sources,events,store,device,play,click,start,hide,expire,closeChat,
        stop:env.stop,status,reply,api:window.AmrNaturalVoice};
}

test('first English reply and hands-free turns wait for approval, silent cancellation or local device choice',()=>{
    const s=setup();
    assert.equal(s.api.selected,true);
    assert.equal(s.api.installed,false);
    s.play(phrase,false,true);
    assert.match(s.reply.offer.children[1].textContent,/MB.*text stays here/i);
    s.click('Cancel');
    assert.equal(s.reply.offer.removed,true);
    assert.equal(s.store.size,0);
    s.play();s.click('Use device voice');
    assert.equal(s.device[0].text,phrase);
    assert.equal(s.device[0].voice.localService,true);
    assert.equal(s.api.selected,false);
    assert.equal(s.workers.length+s.requests.length+s.contexts.length,0);
    assert.equal(setup({store:s.store}).api.selected,false);
});

test('preview fetches only the static sample, with no reply text, model, or stored preference',async()=>{
    const s=setup();s.play(phrase,true);await settle();
    assert.equal(s.workers.length,0);
    assert.deepEqual(s.requests.map(r=>r.url),['assets/amr-voice/sample.wav?v=2']);
    assert.equal(s.requests[0].options.body,undefined);
    assert.equal(s.sources[0].playing,true);
    s.sources[0].onended();
    assert.equal(s.store.size,0);
    assert.equal(s.reply.textContent,'Listen');
    s.play();s.click('Cancel');
});

test('canceling a delayed preview aborts fetch and discards a late decoded buffer',async()=>{
    let resolve;
    const s=setup({preview:()=>new Promise(done=>{resolve=done;})});
    s.play(phrase,true);s.stop();
    assert.equal(s.requests[0].options.signal.aborted,true);
    resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)});await settle();
    assert.equal(s.sources.length,0);
    assert.equal(s.reply.textContent,'Listen');
});

test('only the local worker receives reply text, audio and lip cues pause, resume, finish, and release',async()=>{
    const s=setup(),worker=s.start();
    assert.equal(worker.type,'module');
    assert.match(worker.url,/^assets\/amr-voice\/worker\.js(?:\?v=\d+)?$/);
    assert.equal(worker.sent[0].text,phrase);
    assert.equal(s.api.installed,false);
    worker.emit({progress:32});assert.match(s.status.textContent,/32%/);
    worker.emit({id:-1,error:'stale'});worker.emit();await settle();
    assert.equal(s.sources[0].buffer.copied,true);
    assert.equal(s.sources[0].dest,s.contexts[0].destination);
    assert.equal(s.reply.pause.disabled,false);
    await s.reply.pause.onclick();assert.equal(s.contexts[0].state,'suspended');
    assert.equal(s.reply.pause.textContent,'Resume');
    await s.reply.pause.onclick();assert.equal(s.contexts[0].state,'running');
    s.sources[0].onended();await settle();
    assert.deepEqual(s.events,[true,'pause','resume','end',false]);
    assert.equal(s.contexts[0].state,'closed');
    assert.equal(s.sources[0].dest,null);
    assert.equal(s.requests.length+s.device.length,0);
    assert.deepEqual([...s.store],[['amr_english_voice_v1','amr-male-1']]);
    assert.equal(worker.dead,undefined);s.expire();assert.equal(worker.dead,true);
    const restored=setup({store:s.store});restored.play();
    assert.equal(restored.api.installed,true);assert.equal(restored.workers.length,1);
    restored.stop();await settle();
});

test('replay reuses the last reply only while the chat stays open',async()=>{
    const s=setup(),worker=s.start();
    worker.emit();await settle();
    const original=s.sources[0].buffer;
    s.sources[0].onended();
    s.play();await settle();
    assert.equal(worker.sent.length,1);
    assert.equal(s.sources[1].buffer,original);
    s.sources[1].onended();
    s.closeChat();
    s.play();await settle();
    assert.equal(s.workers.at(-1).sent.length,2);
    assert.equal(s.sources.length,2);
    s.workers.at(-1).emit();await settle();
    assert.notEqual(s.sources[2].buffer,original);
    s.stop();
    assert.deepEqual([...s.store],[['amr_english_voice_v1','amr-male-1']]);
});

test('Stop during inference ignores a queued worker response and leaves no audio or consent behind',async()=>{
    const s=setup(),worker=s.start(),late=worker.onmessage;
    s.play();
    late({data:{id:worker.sent[0].id,rate:24000,samples:new Float32Array(2400)}});
    await settle();
    assert.equal(worker.dead,true);
    assert.equal(s.sources.length,0);
    assert.equal(s.api.installed,false);
    assert.equal(s.store.size,0);
    assert.equal(s.reply.textContent,'Listen');
    assert.equal(s.reply.offer.removed,true);
});

test('pagehide stops playback and prevents prefetched speech or a queued end callback restarting it',async()=>{
    const s=setup();
    s.play('First line. '.repeat(23));s.click('Download & listen');
    const worker=s.workers[0];worker.emit();await settle();
    assert.equal(worker.sent.length,2);
    const late=s.sources[0].onended;
    s.hide();late();await settle();
    assert.equal(s.sources[0].playing,false);
    assert.equal(s.contexts[0].state,'closed');
    assert.equal(s.sources.length,1);
    assert.deepEqual(s.events,[true,false]);
    assert.equal(worker.dead,true);
});

for(const mode of ['error','onerror','onmessageerror','timeout']){
    test('failed worker '+mode+' offers retry without storing text or falling back automatically',async()=>{
        const s=setup(),worker=s.start();
        if(mode==='timeout')s.expire();
        else if(mode==='error')worker.emit({error:'load failed'});
        else worker[mode]();
        await settle();
        assert.equal(worker.dead,true);
        assert.equal(s.store.size+s.device.length+s.sources.length+s.requests.length,0);
        s.click('Try again');
        assert.equal(s.workers.length,2);
        s.workers[1].emit();await settle();
        assert.equal(s.sources.length,1);
        s.stop();
    });
}

test('device choice survives reload without persisting a reply and remains usable if storage is denied',()=>{
    const s=setup();s.api.chooseDevice('local');
    const r=setup({store:s.store});assert.equal(r.api.device,'local');r.play();
    assert.equal(r.device[0].voice.voiceURI,'local');
    assert.equal(s.store.size,1);
    const denied=setup({denyStorage:true});
    denied.api.chooseDevice('local');assert.equal(denied.api.device,'local');
    denied.api.chooseMale();assert.equal(denied.api.selected,true);
    assert.equal(denied.store.size,0);
    const unsupported=setup({unavailable:true});
    assert.equal(unsupported.api,undefined);unsupported.play();
    assert.equal(unsupported.device.length,1);
});
