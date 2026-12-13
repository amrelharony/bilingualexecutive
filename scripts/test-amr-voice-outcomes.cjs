'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');

// Exercise the chat's actual speech handlers with controlled OS callbacks
// and timers. No microphone, installed voice or network access required.
const source=readFileSync(join(__dirname,'../js/mascot/mascot-assistant.js'),'utf8');
const speech=source.slice(source.indexOf("  input.addEventListener('input'"),source.indexOf('  function updateUnread()'));

function setup(){
  const controls={},timers=new Map(),mics=[],sent=[],lips=[],utterances=[];
  function control(name) {
    return controls[name]??={
      textContent:'',value:'',parentElement:{},classList:{add(){},remove(){}},
      setAttribute(k,v){this[k]=v;},addEventListener(k,v){this['on'+k]=v;},
      focus(){},remove(){},before(el){this.pause=el;},querySelector:control
    };
  }
  const input=control('draft'),status=control('status'),portrait=control('portrait'),reply=control('reply');
  input.maxLength=500;
  const document={hidden:false,querySelector:()=>null,createElement:()=>control('pause'),addEventListener(k,f){this[k]=f;}};
  const synth={paused:false,speaking:false,getVoices(){return [{name:'Local',lang:'en-US',localService:true}];},
    speak(u){utterances.push(u);this.speaking=true;u.onstart();},
    cancel(){this.speaking=false;},pause(){this.paused=true;},resume(){this.paused=false;}};
  const window={
    addEventListener(k,f){this[k]=f;},
    SpeechRecognition:class {
      start(){mics.push(this);}
      abort(){this.aborted=true;}
      stop(){this.stopped=true;}
    },
    SpeechSynthesisUtterance:class {constructor(text){this.text=text;}},
    speechSynthesis:synth,
    AmrCharacter:{speak(_,active){lips.push(active);},speechEvent(_,event){lips.push(event);}}
  };
  const setTimer=(fn,delay)=>{timers.set(fn,delay);return fn;},clearTimer=key=>timers.delete(key);
  const tick=()=>{for(const fn of [...timers.keys()])if(timers.delete(fn))fn();};
  const context={window,document,navigator:{},form:control('form'),input,voiceStatus:status,
    panel:{...control('panel'),open:true},welcome:control('welcome'),portrait,modeButton:control('mode'),sprite:{},
    MutationObserver:class {observe(){}},modeControls(){},paintPortrait(){},updateSend(){},exchange:null,gestureTimer:0,stopPresentation(){},
    setTimeout:setTimer,setInterval:setTimer,clearTimeout:clearTimer,clearInterval:clearTimer,
    performance,askDraft:'',streaming:false,recognition:null,lastSubmit:0,reply,sent};
  runInNewContext(speech+`
    function submitQuestion(value) {
      sent.push(value);
      input.value='';
      readAnswer(reply,'Read this reply',session);
    }
    this.start=(auto=true)=>{
      offerMicrophone(false);
      handsFree.checked=auto;
      startTalk.onclick();
    };
    this.cancel=stopVoice;
    this.play=()=>readAnswer(reply,'Hello there.');
  `,context);
  function result(mic,words,final=true){mic.onresult({results:[Object.assign([{transcript:words}],{isFinal:final})]});}
  function speak(){
    context.start();
    const mic=mics.at(-1);
    mic.onstart();result(mic,'Review my result');mic.onend({});
    return utterances.at(-1);
  }
  return {context,input,status,reply,lips,control,synth,speak,mics,sent,tick,document,result,utterances,
    micButton:control('.mascot-voice-btn'),start:control('.amr-talk-start'),talk:control('.amr-talk')};
}

test('A pending microphone can be canceled without a late transcript or an automatic send',()=>{
  const {context,input,status,mics,micButton,talk,result,sent,tick}=setup();
  context.start();
  assert.match(status.textContent,/Waiting/);
  assert.equal(micButton['aria-pressed'],'false');
  const mic=mics[0];
  micButton.onclick();
  assert.equal(mic.aborted,true);
  mic.onstart();result(mic,'do not send');mic.onend({});tick();
  assert.equal(talk.hidden,true);
  assert.equal(input.value,'');
  assert.deepEqual(sent,[]);
  context.start();tick();
  assert.equal(mics[1].aborted,true);
  assert.match(status.textContent,/did not start/);
});

test('Denial, silence, network and language failures preserve drafts and explain the actual problem',()=>{
  for(const [error,message] of [['not-allowed',/permissions/],['no-speech',/No speech/],
    ['network',/connection/],['audio-capture',/microphone is available/],['language-not-supported',/language/]]){
    const {context,input,mics,status,micButton,talk,sent,tick}=setup();
    input.value='Keep this';
    context.start();
    mics[0].onerror({error});mics[0].onend({});tick();
    assert.equal(micButton['aria-pressed'],'false');
    assert.match(status.textContent,message);
    assert.equal(input.value,'Keep this');
    assert.equal(talk.hidden,true);
    assert.equal(mics.length,1);
    assert.deepEqual(sent,[]);
  }
});

test('A missing final event or a throwing Stop cannot leave the mic open or send a late result',()=>{
  for(const outcome of ['stop throws','stop hangs','audio ended']){
    const {context,mics,input,start,micButton,status,sent,tick,result}=setup();
    context.start();
    const mic=mics[0];
    mic.onstart();result(mic,'Draft',false);
    assert.equal(micButton['aria-pressed'],'true');
    if(outcome==='stop throws'){
      mic.stop=mic.abort=()=>{throw Error('invalid state');};
    }
    if(outcome==='audio ended')mic.onaudioend();
    else start.onclick();
    tick();result(mic,'Stale final');mic.onend({});
    assert.equal(input.value,'Draft');
    assert.equal(micButton['aria-pressed'],'false');
    assert.match(status.textContent,/stopped/);
    assert.deepEqual(sent,[]);
  }
});

test('Typing takes over during the hands-free restart delay, even when the edit is erased',()=>{
  const {speak,reply,synth,input,mics,tick}=setup();
  const u=speak();synth.speaking=false;u.onend({});
  assert.equal(reply.textContent,'Listen');
  input.value='Edit';input.oninput();input.value='';input.oninput();tick();
  assert.equal(mics.length,1);
});

test('A mobile pause followed by an unexpected end stops lip movement and never restarts the mic',()=>{
  const {speak,reply,mics,lips,tick,status,synth}=setup();
  const u=speak();reply.pause.onclick();u.onend({});u.onresume();u.onboundary({});tick();
  assert.equal(mics.length,1);
  assert.deepEqual(lips,[true,'pause',false]);
  assert.match(status.textContent,/interrupted/);
  assert.equal(synth.paused,false);
});

test('A normal pause and resume finishes the reply and restarts hands-free exactly once',()=>{
  const {speak,synth,reply,lips,mics,tick,document}=setup();
  const u=speak();reply.pause.onclick();reply.pause.onclick();u.onboundary({});
  synth.speaking=false;u.onend({});u.onend({});tick();
  assert.deepEqual(lips,[true,'pause','resume','boundary','end',false]);
  assert.equal(mics.length,2);
  document.hidden=true;document.visibilitychange();tick();
  assert.equal(mics[1].aborted,true);
  assert.equal(mics.length,2);
});

test('Boardroom instructions and final reviews can play without enabling dictation',()=>{
  const {context,input,synth,reply,mics,utterances}=setup();
  input.disabled=true;
  context.start();
  assert.equal(mics.length,0);
  synth.paused=true;
  context.play();
  assert.equal(synth.paused,false);
  assert.equal(reply.textContent,'Stop');
  assert.equal(utterances.length,1);
  utterances[0].onend({});
  assert.equal(reply.textContent,'Listen');
});

test('A local dialect wins over a remote exact match. Failed playback can use another installed voice',()=>{
  const {context,reply,synth,utterances}=setup();
  synth.getVoices=()=>[
    {name:'Remote',lang:'en-US',localService:false},
    {name:'UK',lang:'en_GB',localService:true},
    {name:'AU',lang:'en-AU',localService:true}
  ];
  context.play();
  assert.equal(utterances[0].voice.name,'UK');
  utterances[0].onerror({error:'voice-unavailable'});
  assert.equal(reply.textContent,'Retry');
  context.play();
  assert.equal(utterances[1].voice.name,'AU');
  assert.equal(utterances[1].volume,1);
});

test('Delayed voice catalogues still use native synthesis directly on the first tap',()=>{
  const {context,synth,utterances}=setup();
  synth.getVoices=()=>[];
  context.play();
  assert.equal(utterances.length,1);
  assert.equal(utterances[0].lang,'en-US');
  assert.equal(utterances[0].voice,undefined);
});

test('A known remote-only voice requires an explicit choice for that reply',()=>{
  const {context,reply,synth,speak,mics,status,tick,utterances}=setup();
  synth.getVoices=()=>[{name:'Online',lang:'en-US',localService:false}];
  speak();tick();
  assert.equal(mics.length,1);
  assert.equal(utterances.length,0);
  assert.equal(reply.textContent,'Use browser voice');
  assert.match(status.textContent,/online/);
  context.play();
  assert.equal(utterances.length,1);
  context.cancel();context.play();
  assert.equal(utterances.length,1);
});

test('Blocked audio and an immediate silent end never reopen hands-free',()=>{
  for(const reason of ['blocked','silent']){
    const {context,reply,synth,speak,mics,status,tick}=setup();
    if(reason==='blocked') synth.speak=()=>{throw {name:'NotAllowedError'};};
    if(reason==='silent') synth.speak=u=>u.onend({elapsedTime:0});
    speak();tick();
    assert.equal(mics.length,1);
    assert.equal(reply.textContent,'Retry');
    assert.match(status.textContent,/Retry/);
    context.cancel();
  }
});
