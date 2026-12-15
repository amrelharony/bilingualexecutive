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
function setup({store=new Map(),denyStorage=false,unavailable=false,preview,clock}={}){
    const workers=[],requests=[],contexts=[],sources=[],events=[],device=[],mics=[],timers=new Set();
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
        constructor(){
            contexts.push(this);
            this.destination={};
            this.state='suspended';
            this.resumes=0;
            this.listeners=new Set();
            if(clock)this.currentTime=0;
        }
        addEventListener(name,fn){if(name==='statechange')this.listeners.add(fn);}
        removeEventListener(name,fn){if(name==='statechange')this.listeners.delete(fn);}
        setState(value){
            this.state=value;
            this.onstatechange?.();
            for(const fn of this.listeners)fn();
        }
        async change(action,value){
            if(clock?.block===action)await new Promise(resolve=>{clock.release=resolve;});
            if(clock?.reject===action)throw Error('Audio interrupted');
            if(this.state!=='closed')this.setState(value);
        }
        resume(){return this.change(this.resumes++?'resume':'unlock','running');}
        suspend(){return this.change('pause','suspended');}
        async close(){this.setState('closed');}
        async decodeAudioData(){return {duration:clock?12:1};}
        createBuffer(channels,n,rate){
            return {duration:n/rate,copyToChannel(data,i){this.copied=channels===1&&i===0&&data.length===n;}};
        }
        createBufferSource(){
            const ctx=this;
            const output={connect(dest){this.dest=dest;},
                start(){this.playing=true;if(clock?.onStart)ctx.setState(clock.onStart);},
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
    // Wall time can continue while Android has frozen the audio clock.
    let now=100000;
    const timer=(fn,ms,repeat=false)=>{
        const key={fn,ms,repeat,due:now+ms};timers.add(key);return key;
    };
    const tick=async(ms,moving=true)=>{
        const advance=to=>{
            for(const ctx of contexts){
                if(moving&&ctx.state==='running')ctx.currentTime+=(to-now)/1000;
            }
            now=to;
        };
        const until=now+ms;
        await settle();
        for(;;){
            const next=[...timers].sort((a,b)=>a.due-b.due)[0];
            if(!next||next.due>until)break;
            advance(next.due);
            if(next.repeat)next.due+=next.ms;
            else timers.delete(next);
            next.fn();
            await settle();
        }
        advance(until);
        await settle();
    };
    const clear=key=>timers.delete(key);
    const env={window,document,Worker,fetch,localStorage,Float32Array,AbortController,performance,
        setTimeout:timer,setInterval:(fn,ms)=>timer(fn,ms,true),clearInterval:clear,clearTimeout:clear,
        panel:{open:true,...button()},voiceStatus:status,sprite:{},portrait:button(),reply,playbackAvailable:true,
        input:{value:''},talkBox:{},again:0,session:null,recognition:null,dictationOnly:false,
        lastSubmit:0,listen(){mics.push(now);},
        startTalk:button(),standby(){},micControl(){},stopPresentation(){},
        privacy:{querySelector:button},attach:{},chatEntry:null,context:{},gestureTimer:0,
        clearSearchNote(){},cancelReply(){},endExchange(){},clearVoiceCheck(){},
        gallery:{hidden:true},modeList:{hidden:true},returnFocus:null,requestAnimationFrame(){}};
    if(clock){
        env.performance={now:()=>now};
        env.Date=class extends Date{static now(){return now;}};
    }
    runInNewContext(engine+'\n'+handlers+[
        'this.play=(text,sample,auto)=>{',
        '  voiceCheck=sample?{reply:{contains:()=>true}}:null;',
        '  session=auto?{auto:true}:null;',
        '  readAnswer(reply,text,session);',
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
    return {workers,requests,contexts,sources,events,store,device,play,click,start,hide,expire,closeChat,tick,mics,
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
        if(mode==='timeout'){await settle();s.expire();}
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

function retryOnly(s){
    assert.equal(s.reply.textContent,'Retry');
    assert.match(s.status.textContent,/retry/i);
    assert.equal(s.contexts[0].state,'closed');
    assert.equal(s.device.length,0);
    assert.equal(s.mics.length,0);
    assert.ok(!s.reply.offer||s.reply.offer.removed);
}

test('S23 preview suspended immediately by start never claims to be reading and retries only on tap',async()=>{
    const clock={onStart:'suspended'},s=setup({clock});
    s.play(phrase,true);
    await s.tick(1750);
    assert.equal(s.contexts[0].state,'suspended');
    assert.doesNotMatch(s.status.textContent,/Reading/i);
    assert.equal(s.events.includes(true),false);
    const stale=s.sources[0].onended;
    await s.tick(550);
    retryOnly(s);
    assert.equal(s.contexts[0].resumes,1);
    assert.equal(s.sources[0].playing,false);
    clock.onStart=null;
    s.play(phrase,true);
    stale();
    await s.tick(500);
    assert.deepEqual(s.events.filter(v=>v===true),[true]);
    assert.match(s.status.textContent,/Reading/i);
    s.sources[1].onended();
    assert.equal(s.reply.textContent,'Listen');
    assert.equal(s.workers.length,0);
});

test('short startup suspension recovers when the OS restores playback without calling resume again',async()=>{
    const s=setup({clock:{onStart:'suspended'}});
    s.play(phrase,true);
    await s.tick(750);
    assert.equal(s.events.includes(true),false);
    s.contexts[0].setState('running');
    await s.tick(500);
    assert.deepEqual(s.events,[true]);
    assert.equal(s.contexts[0].resumes,1);
    s.sources[0].onended();
    assert.deepEqual(s.events,[true,'end',false]);
    assert.equal(s.reply.textContent,'Listen');
});

test('a short clip ending before the first poll still needs measurable playback',async()=>{
    for(const moved of [false,true]){
        const s=setup({clock:{}});
        s.play(phrase,true);
        await s.tick(120,moved);
        s.sources[0].onended();
        await s.tick(2600);
        if(moved){
            assert.deepEqual(s.events,[true,'end',false]);
            assert.equal(s.reply.textContent,'Listen');
        }else{
            retryOnly(s);
            assert.equal(s.events.includes('end'),false);
        }
    }
});

for(const state of ['running','interrupted']){
    test('a stalled '+state+' audio clock cannot finish a reply or restart hands-free',async()=>{
        const s=setup({clock:{},store:new Map([['amr_english_voice_v1','amr-male-1']])});
        s.play(phrase,false,true);
        s.workers[0].emit({samples:new Float32Array(24000*8),rate:24000});
        await s.tick(500);
        assert.deepEqual(s.events,[true]);
        const stale=s.sources[0].onended;
        if(state!=='running')s.contexts[0].setState(state);
        await s.tick(2300,false);
        retryOnly(s);
        stale();await s.tick(3000);
        assert.deepEqual(s.events,[true,false]);
        assert.equal(s.contexts[0].resumes,1);
        assert.equal(s.sources.length,1);
        assert.equal(s.mics.length,0);
    });
}

test('deliberate Pause outlasts both watchdogs and manual Resume continues the same source',async()=>{
    const s=setup({clock:{}});
    s.play(phrase,true);
    await s.tick(500);
    s.reply.pause.onclick();
    await s.tick(9000);
    assert.equal(s.contexts[0].state,'suspended');
    assert.equal(s.reply.pause.textContent,'Resume');
    assert.equal(s.reply.pause.disabled,false);
    assert.deepEqual(s.events,[true,'pause']);
    s.reply.pause.onclick();
    await s.tick(800);
    assert.equal(s.contexts[0].state,'running');
    assert.equal(s.contexts[0].resumes,2);
    assert.equal(s.sources.length,1);
    assert.equal(s.reply.pause.textContent,'Pause');
    s.sources[0].onended();
    assert.deepEqual(s.events,[true,'pause','resume','end',false]);
});

for(const action of ['unlock','pause','resume']){
    test('hung '+action+' expires after 4.5 seconds and a late resolution cannot resume audio',async()=>{
        const clock={block:action},s=setup({clock});
        s.play(phrase,true);
        if(action!=='unlock'){
            await s.tick(500);
            if(action==='resume'){
                s.reply.pause.onclick();await s.tick(350);
                assert.equal(s.reply.pause.textContent,'Resume');
            }
            s.reply.pause.onclick();
        }
        await s.tick(4400);
        assert.notEqual(s.reply.textContent,'Retry');
        await s.tick(200);
        retryOnly(s);
        const prior=s.events.slice();
        clock.release();
        await s.tick(3000);
        assert.deepEqual(s.events,prior);
        assert.equal(s.sources.some(x=>x.playing),false);
        assert.equal(s.contexts[0].state,'closed');
    });
}

test('rejected manual resume offers Retry without reopening audio automatically',async()=>{
    const s=setup({clock:{reject:'resume'}});
    s.play(phrase,true);
    await s.tick(500);
    s.reply.pause.onclick();await s.tick(400);
    s.reply.pause.onclick();await s.tick(500);
    retryOnly(s);
    assert.deepEqual(s.events,[true,'pause',false]);
    assert.equal(s.contexts[0].resumes,2);
});

test('a successful Resume promise with no audio progress is still an interruption',async()=>{
    const s=setup({clock:{}});
    s.play(phrase,true);
    await s.tick(500);
    s.reply.pause.onclick();await s.tick(3500);
    s.reply.pause.onclick();await s.tick(1750,false);
    assert.equal(s.status.textContent,'Resuming…');
    assert.equal(s.events.includes('resume'),false);
    assert.equal(s.contexts[0].state,'running');
    await s.tick(250,false);
    retryOnly(s);
    assert.equal(s.events.includes('end'),false);
    assert.equal(s.contexts[0].resumes,2);
});

test('leaving before the stall watchdog fires discards the pending source and all retry callbacks',async()=>{
    const s=setup({clock:{onStart:'suspended'}});
    s.play(phrase,true);
    await s.tick(900);
    const stale=s.sources[0].onended;
    s.hide();stale();await s.tick(6000);
    assert.equal(s.reply.textContent,'Listen');
    assert.equal(s.status.textContent,'');
    assert.equal(s.events.includes(true),false);
    assert.equal(s.sources[0].playing,false);
    assert.equal(s.contexts[0].state,'closed');
});
