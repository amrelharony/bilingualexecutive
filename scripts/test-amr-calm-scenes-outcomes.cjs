'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

function run(path,env) {
    runInNewContext(readFileSync(join(__dirname,'..','js',path+'.js'),'utf8'),env,{filename:path});
}
function timerQueue() {
    const timers=new Map();
    let count=0;
    return {
        timers, setTimeout(fn,ms){timers.set(++count,{fn,ms});return count;},
        clearTimeout:id=>timers.delete(id),
        finish(ms) {
            for(const [id,task] of [...timers]) if (task.ms===ms && timers.delete(id)) task.fn();
        }
    };
}

function feedback(mode='balanced') {
    let model;
    const timers=timerQueue();
    const dialogs=[];
    const document=Object.assign(new EventTarget(), {
        querySelectorAll:()=>dialogs,
        createElement:()=>({dataset:{},setAttribute(attr,value){this[attr]=value;},remove(){this.removed=true;}})
    });
    const window={
        AmrLife:{mode}, AmrInterruptions:{paused:()=>mode!=='playful'},
        AmrStage:{eligible:()=>true,busy:()=>false},
        bookMascot:{isAvailable:()=>true,notify(){throw Error('Action feedback reached the chat');}}
    };
    const Alpine={store(name,value){
        if(name==='gamification') model=value;
        if(name==='haptics') return {fire(){throw Error('Unexpected reward vibration');}};
    },data(){}};
    run('components/shared/gamification',{Alpine,document,window,...timers});
    document.dispatchEvent(new Event('alpine:init'));
    Object.assign(model,{_initialized:true,_save(){}});
    return {model,window,dialogs,...timers};
}

test('operational feedback stays visible in every style, even with gamification muted',()=>{
    for(const mode of ['balanced','quiet','professional','playful']) {
        const {model}=feedback(mode);
        model.quietMode=true;
        for(const type of ['warning','error','info','success']) {
            model._queueToast({type,message:'Current action'});
            model._queueToast({type,message:'Current action'});
            const notice=model.popToast();
            assert.equal(notice.type,type);
            assert.equal(notice.message,'Current action');
            assert.ok(notice.operational && notice.icon && notice.color);
            assert.equal(model.popToast(),null);
        }
        model._notify({type:'error',message:'Could not save.'});
        model._queueToast({type:'success',message:'Done'});
        assert.equal(model.popToast().message,'Could not save.');
        assert.equal(model.popToast(),null);
    }
});

test('a native dialog receives one text-only status, with cleanup on close or timeout',()=>{
    const {model,dialogs,timers,finish}=feedback('quiet');
    const nodes=[];
    const dialog=Object.assign(new EventTarget(),{appendChild:node=>nodes.push(node)});
    dialogs.push(dialog);
    model._queueToast({type:'error',message:'One'});
    model._queueToast({type:'success',message:'Done'});
    assert.equal(nodes[0].textContent,'One');
    assert.equal(nodes[0].dataset.tone,'error');
    model._queueToast({type:'warning',message:'<b>Two</b>'});
    assert.equal(model.popToast(),null);
    assert.equal(nodes.length,1);
    assert.equal(nodes[0].textContent,'<b>Two</b>');
    assert.equal(nodes[0].dataset.tone,'warning');
    assert.equal(nodes[0].role,'status');
    assert.equal(timers.size,1);
    dialog.dispatchEvent(new Event('close'));
    assert.ok(nodes[0].removed);
    assert.equal(timers.size,0);
    dialogs.length=0;
    model._queueToast({type:'success',message:'Copied'});
    dialogs.push(dialog);
    assert.equal(model.popToast(),null);
    assert.equal(nodes[1].textContent,'Copied');
    finish(3000);
    assert.ok(nodes[1].removed);
    assert.equal(timers.size,0);
});

test('XP, rank and achievements survive muted feedback and never produce a second result cue',()=>{
    for(const mode of ['balanced','quiet','professional','playful']) {
        const {model,window}=feedback(mode);
        model.xp=299;
        window.AmrStage.busy=()=>true;
        model.trackAction('tool-open',{toolId:'roi',group:'forge'});
        assert.ok(model.achievements.includes('first_steps'));
        assert.equal(model.rank.level,2);
        assert.equal(model.xp,299+24+25);
        window.AmrStage.busy=()=>false;
        assert.equal(model.popToast(),null);
        model.lastActiveDate=new Date(Date.now()-86400000).toISOString().slice(0,10);
        model.streak=model.bestStreak=6;
        model._updateStreak();
        assert.equal(model.bestStreak,7);
        assert.ok(model.achievements.includes('week_warrior'));
        assert.equal(model.popToast(),null);
    }
    const {model,window}=feedback('playful');
    model.xp=299;
    model.trackAction('team-join');
    assert.equal(model.pendingToasts.length,1);
    window.AmrStage.eligible=()=>false;
    assert.equal(model.popToast(),null);
    window.AmrStage.eligible=()=>true;
    assert.equal(model.popToast(),null);
});

function holiday(mode,{reduced=false,seasonal=true}={}) {
    const media=Object.assign(new EventTarget(),{matches:reduced});
    const window=Object.assign(new EventTarget(),{
        AmrLife:{mode},AmrScenes:{seasonal:()=>seasonal},location:{search:'?holiday=earthDay'},
        matchMedia:()=>media
    });
    const document=Object.assign(new EventTarget(),{
        readyState:'loading', getElementById:()=>null, querySelector:()=>null,
        createElement:tag=>{assert.equal(tag,'style');return {};},head:{appendChild(){}}
    });
    const timers=timerQueue();
    run('components/shared/holiday-engine',{window,document,navigator:{userAgent:'test'},Event,URLSearchParams,...timers});
    const calendar=window.HolidayEngine;
    const engine=calendar._Engine;
    engine.create=()=>{engine.width=412;engine.height=932;};
    engine.start=()=>{engine.running=true;};
    return {calendar,engine,document,window,media,...timers};
}

test('calendar previews keep their metadata without banners or automatic decorations outside Playful',()=>{
    for(const [mode,options] of [['balanced'],['professional'],['quiet'],['playful',{reduced:true}],['playful',{seasonal:false}]]) {
        const f=holiday(mode,options);
        assert.equal(f.calendar.start().active,'earthDay');
        assert.equal(f.calendar.preview('newYear').active,'newYear');
        assert.equal(f.calendar.previewId,'newYear');
        assert.equal(f.engine.running,false);
        assert.equal(f.timers.size,0);
        if (!options || options.reduced) assert.equal(f.window.AmrInterruptions.paused(),true);
    }
});

test('Playful decorations stop on input, scrolling, preferences, hidden pages or timeout, with no delayed particles',()=>{
    for(const event of ['pointerdown','scroll','keydown','input','visibilitychange','amr-mode-change','reduced','timeout']) {
        const f=holiday('playful');
        f.calendar.preview('earthDay');
        assert.ok(f.engine.running);
        assert.ok(f.timers.size>1);
        assert.equal(f.window.AmrInterruptions.paused(),true);
        if(event==='reduced') {f.media.matches=true;f.media.dispatchEvent(new Event('change'));}
        else if(event==='timeout') f.finish(3500);
        else (event==='amr-mode-change'?f.window:f.document).dispatchEvent(new Event(event));
        assert.equal(f.engine.running,false);
        assert.equal(f.timers.size,0);
        assert.equal(f.calendar.previewId,'earthDay');
    }
    const f=holiday('playful');
    f.document.querySelector=sel=>sel.includes('data-tool-open')?{}:null;
    f.calendar.preview('newYear');
    assert.equal(f.engine.running,false);
});

test('the season switch works without storage, and stale or invalid measurements never trigger a weather scene',()=>{
    const toggle=new EventTarget();
    let evaluated;
    const window=Object.assign(new EventTarget(),{
        document:{getElementById:()=>toggle},safeStorage:{get:()=>null,set:()=>false},
        HolidayEngine:{getHijriDate:date=>{evaluated=date;return {month:9};}}
    });
    run('mascot/amr-scenes',{window,CustomEvent});
    const now=new Date('2026-03-03T07:00:00Z');
    const scenes=window.AmrScenes;
    assert.equal(scenes.choices('mothersDay',null,now).find(s=>s.kind==='time').fasting,true);
    assert.equal(evaluated,now);
    toggle.checked=false;toggle.dispatchEvent(new Event('change'));
    assert.equal(scenes.seasonal(),false);
    for(const observedAt of [null,NaN,now.getTime()+900001,now.getTime()-7200000]) {
        const items=scenes.choices('ramadan',{ready:true,code:95,observedAt},now);
        assert.equal(items.length,1);
        assert.equal(items[0].pose,'time-morning');
    }
    assert.equal(scenes.choices(null,{ready:true,code:95,observedAt:now.getTime()},now)[0].pose,'weather-storm');
});
