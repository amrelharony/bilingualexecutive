const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const root = join(__dirname, '..');
const run = (path, env) => runInNewContext(readFileSync(join(root, path), 'utf8'), env, { filename:path });
function scenes() {
    const window = {};
    run('js/mascot/amr-scenes.js', { window });
    return window.AmrScenes;
}
const conditions = (data) => scenes().choices(null, { ready:true, ...data }).map(s => s.pose);

test('the same daylight rule survives another holiday, lost weather and opt-out',()=>{
    let enabled=true;
    const window={HolidayEngine:{getHijriDate:()=>({month:9})},safeStorage:{get:()=>String(enabled)}};
    run('js/mascot/amr-scenes.js',{window});
    const {allowed,choices,fasting}=window.AmrScenes;
    const sunsetAt=Date.parse('2026-03-03T15:55:00Z');
    for(const id of ['ramadan','mothersDay']){
        const when=t=>choices(id,{sunsetAt},new Date(t));
        const morning=when('2026-03-03T07:00:00Z');
        assert.equal(morning.find(s=>s.kind==='time').pose,'stretch');
        for(const item of ['coffee-break','encore-time-morning','tea','cool-lemonade','lunch-break','hydrate']){
            assert.equal(allowed(item,when(sunsetAt-1)),false,item);
            assert.equal(allowed(item,when(sunsetAt)),true,item);
            assert.equal(allowed(item,when(sunsetAt+1)),true,item);
        }
        assert.ok(fasting(choices(id,null,new Date('2026-03-03T17:59:00Z'))));
        assert.ok(!fasting(choices(id,null,new Date('2026-03-03T18:00:00Z'))));
    }
    enabled=false;
    const morning=choices('ramadan',null,new Date('2026-03-03T07:00:00Z'));
    assert.equal(morning.length,1);
    assert.equal(morning[0].pose,'time-morning');
    assert.equal(allowed('coffee-break',morning),true);
    assert.equal(allowed('encore-holiday-ramadan',morning),false);
});

test('scene catalog covers the calendar engine and every registered scene ships as a four-frame atlas', () => {
    const catalog = scenes();
    const assets = join(root, 'assets/companion/scenes');
    assert.equal(new Set(catalog.ids).size, catalog.ids.length);
    const contextFiles = readdirSync(assets).filter(name => /^(holiday|time|weather)-/.test(name));
    assert.deepEqual(Array.from(catalog.ids, id => id + '.webp').sort(), contextFiles.sort());
    const table = readFileSync(join(root, 'js/components/shared/holiday-engine.js'), 'utf8')
        .split('const HOLIDAYS = {')[1].split('};')[0];
    const calendarIds = [...table.matchAll(/^\s*(\w+):\s*\{\s*priority:/gm)].map(m => m[1]).sort();
    for (const name of calendarIds) assert.ok(catalog.ids.includes('holiday-' + name));
    for (const id of catalog.ids) {
        const image = readFileSync(join(assets,id + '.webp'));
        assert.equal(image.toString('ascii',12,16), 'VP8X', id);
        assert.ok(image[20] & 16, id + ' alpha');
        assert.equal(image.readUIntLE(24,3)+1,384, id + ' width');
        assert.equal(image.readUIntLE(27,3)+1,512, id + ' height');
    }
    for (const id of calendarIds) assert.equal(catalog.choices(id,null)[0].pose,'holiday-'+id);
});

test('the Cairo clock still works offline and uses today’s solar observation for sunset', () => {
    const choice = hour => scenes().choices(null, { ready:false, tempC:38, code:95 }, new Date('2026-01-01T'+hour+':00:00Z'))[0];
    for (const [hour, name] of [['02','night'],['03','dawn'],['05','morning'],['10','midday'],['12','afternoon'],['14','evening'],['18','night']]) {
        assert.equal(choice(hour).pose, 'time-'+name);
        assert.match(choice(hour).caption, /Cairo/);
    }
    assert.equal(scenes().choices('constructor', null, new Date('2026-03-03T07:00:00Z')).length, 1);
    assert.equal(scenes().choices(null,null,new Date('2026-01-05T09:15:00Z'))[0].pose,'time-morning');
    assert.equal(scenes().choices(null,null,new Date('2026-07-05T09:15:00Z'))[0].pose,'time-midday');
    const now = new Date('2026-03-01T15:55:00Z');
    const sky = {sunsetAt:now.getTime() + 60000};
    assert.equal(scenes().choices(null,sky,now)[0].pose,'time-sunset');
    assert.equal(scenes().choices(null,sky,new Date(now.getTime()+86400000))[0].pose,'time-evening');
});

test('occasion invitations belong to the active celebration and dates appear after sunset', () => {
    const now = new Date('2026-03-01T15:55:00Z');
    const sunsetAt = now.getTime() + 60000;
    const find = (holiday, time, weather) => scenes().choices(holiday,weather,time).find(s => s.kind === 'invitation')?.pose;
    assert.equal(find('ramadan', now, {sunsetAt}),undefined);
    assert.equal(find('ramadan', new Date(sunsetAt), {sunsetAt}),'holiday-ramadanDates');
    assert.equal(find('ramadan', new Date('2026-03-02T00:30:00Z'), null),'holiday-ramadanSuhoor');
    assert.equal(find('ramadan', new Date('2026-03-02T02:30:00Z'), null),undefined);
    assert.equal(find('ramadan', new Date('2026-03-01T20:00:00Z'), null),'holiday-ramadanDates');
    for (const [holiday, suffix] of [['earthDay','Water'],['mothersDay','Card'],['copticChristmas','Gift'],['eidFitr','Envelope'],['shamElNessim','Kite']]) {
        assert.equal(find(holiday,now,null),'holiday-'+holiday+suffix);
    }
    assert.equal(find(null,now,null),undefined);
});

test('a holiday preview reaches the mascot and restores the calendar when stopped, including reduced motion', () => {
    const updates = [];
    const window = { matchMedia:()=>({matches:true}), location:{search:'?holiday=ramadan'},
        dispatchEvent(e){updates.push(e.type);} };
    const document = {getElementById:()=>null};
    run('js/components/shared/holiday-engine.js',{window,document,navigator:{userAgent:'test'},URLSearchParams,Event});
    const calendar=window.HolidayEngine;
    assert.equal(calendar.detectActive(),'ramadan');
    assert.equal(calendar.preview('earthDay').active,'earthDay');
    assert.equal(calendar.previewId,'earthDay');
    calendar.stop();
    assert.equal(calendar.previewId,null);
    assert.equal(calendar.detectActive(),'ramadan');
    assert.deepEqual(updates,['amr-calendar-change','amr-calendar-change']);
});

test('Open-Meteo conditions use real measurements and prioritize precipitation over clothing', () => {
    const cases = [
        ['storm',{ code:96,tempC:36,windKph:42 }], ['drizzle',{ code:53 }], ['rain',{ code:56,windKph:40 }], ['downpour',{ code:82 }],
        ['snow',{ code:85,tempC:-1 }], ['fog',{ code:48,tempC:10 }], ['dust',{ code:1,dust:60 }],
        ['wind',{ code:3,windKph:36 }], ['hot',{ code:0,tempC:36 }], ['scorch',{ code:0,tempC:40 }], ['cold',{ tempC:0,code:3 }],
        ['cloud',{ code:2 }], ['clear',{ code:1,isDay:1 }]
    ];
    for (const [name,data] of cases) assert.equal(conditions(data)[0], 'weather-'+name);
    assert.equal(conditions({code:0,isDay:0})[0],'weather-clearNight');
    assert.ok(!conditions({tempC:null,code:null}).some(id=>id.startsWith('weather-')));
    assert.ok(!conditions({code:95,observedAt:Date.now()-7200001}).some(id=>id.startsWith('weather-')));
    const row = scenes().choices('ramadan',{ready:true, code:61,tempC:13},new Date('2026-03-03T17:00:00Z'));
    assert.equal(row[0].pose,'holiday-ramadan');
    assert.match(row[1].caption,/Rain in Cairo · 13°C/);
    assert.match(row[2].pose,/^time-/);
});

test('Alpine weather setup requests Cairo once and removes stale readings when the forecast fails', async () => {
    let store, init, count = 0, current = { temperature_2m:0,weather_code:61,is_day:0 };
    let time = new Date(Date.now()+3*3600000).toISOString().slice(0,16);
    const document = { addEventListener(e,fn) { if(e==='alpine:init') init=fn; } };
    const Alpine = { store(name,obj) { if(obj) {store=obj;store.init();} return store; } };
    const fetch = async url => {
        assert.match(url,/latitude=30\.0444&longitude=31\.2357/);
        if(url.includes('air-quality')) return {ok:true,json:async()=>({utc_offset_seconds:10800,current:{time,dust:9}})};
        assert.equal(new URL(url).searchParams.get('daily'),'sunset');
        count++;
        return {ok:true,json:async()=>({utc_offset_seconds:10800,current:{...current,time}, daily:{sunset:['2026-07-05T19:59']}})};
    };
    let reconnect;
    run('js/components/shared/weather-engine.js',{document,Alpine,fetch,window:{addEventListener(name,fn){if(name==='online') reconnect=fn;}},AbortController,
        setInterval:()=>1,setTimeout,clearTimeout});
    init();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(count,1);
    assert.equal(store.ready,true);
    assert.equal(store.tempC,0);
    assert.equal(store.windKph,null);
    assert.equal(store.aq.dust,9);
    assert.equal(store.sunsetAt,Date.parse('2026-07-05T16:59:00Z'));
    assert.ok(Math.abs(Date.now()-store.observedAt)<61000,'response offset accounts for Cairo summer time');
    time = new Date(Date.now()-86400000).toISOString().slice(0,16);
    await store.refresh();
    assert.equal(store.ready,false);
    time = new Date(Date.now()+3*3600000).toISOString().slice(0,16);
    current={temperature_2m:null,weather_code:null};
    await store.refresh();
    assert.equal(store.ready,false);
    assert.equal(store.aq,null);
    assert.equal(store.sensors,null);
    current={temperature_2m:17,weather_code:53,is_day:1};
    reconnect();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(store.ready,true);
    assert.equal(store.code,53);
});

test('natural conditions select the book scene, available invitations update, and tools keep their props', () => {
    const timers = new Map();
    const listeners = new Map();
    const effects = [];
    const shell = { showLanding:false,viewMode:'book' };
    const weather = { ready:true,observedAt:Date.now(),code:61,tempC:17 };
    let id = 0, result;
    const window = {
        AmrScenes:scenes(), HolidayEngine:{previewId:null,detectActive:()=>null},
        AmrArt:{has:()=>true}, AmrToolActivity:{subscribe(fn){result=fn;}},
        Alpine:{effect(fn){effects.push(fn);fn();},store:()=>weather,$data:()=>shell},
        matchMedia:()=>({matches:false,addEventListener(){}}),
        addEventListener(k,fn){listeners.set(k,fn);},dispatchEvent(){}
    };
    const document={hidden:false,querySelector:q=>q==='.app-shell'?shell:null,addEventListener(){}};
    run('js/mascot/companion-sprites.js',{
        window,document,CustomEvent:class {},Event,setTimeout(fn,ms){timers.set(++id,{fn,ms});return id;},
        clearTimeout(k){timers.delete(k);}
    });
    const play = ms => [...timers.values()].find(t=>t.ms===ms).fn();
    assert.equal(window.AmrPose.current.pose,'weather-rain');
    assert.equal([...timers.values()].some(t=>t.ms===20000),false);
    weather.code=0;weather.isDay=1;effects[0]();
    assert.match(window.AmrPose.current.pose,/^time-/);
    window.HolidayEngine.previewId='earthDay';
    listeners.get('amr-calendar-change')();
    assert.equal(window.AmrPose.current.pose,'holiday-earthDay');
    shell.viewMode='tools';shell.currentTab='roi';
    effects[1]();
    assert.equal(window.AmrPose.current.pose,'tool-roi');
    result('tool-result',{caption:'22% return',tool:'roi'});
    assert.ok(window.AmrPose.scenes.some(scene => scene.pose === 'holiday-earthDayWater'));
    assert.equal(window.AmrPose.ambientScene().pose,'holiday-earthDay');
    assert.equal(window.AmrPose.current.caption,'22% return');
    assert.equal([...timers.values()].some(t=>t.ms===20000),false);
    play(2300);
    assert.equal(window.AmrPose.current.pose,'tool-roi');
    result(null,{repeated:true});
    window.AmrPose.react('cheer');
    assert.equal(window.AmrPose.current.pose,'tool-roi');
    window.AmrPose.react('cheer','Dancing with you.');
    window.AmrPose.react('wave');
    assert.equal(window.AmrPose.current.pose,'tool-roi');
    window.AmrLife={mode:'playful'};
    window.AmrPose.react('cheer','Dancing with you.');
    assert.equal(window.AmrPose.current.caption,'Dancing with you.');
});

test('the page stays settled during an edit burst, duplicate runs, dialog use and weather updates',()=>{
    const shell={showLanding:false,viewMode:'tools',currentTab:'roi'};
    const timers=new Map(),events={},documentEvents={},effects=[],seen=[];
    const weather={ready:true,observedAt:Date.now(),code:61,tempC:17};
    const reduced={matches:false,addEventListener(k,f){this.onChange=f;}};
    let clock=0,id=0,signal,covered=false;
    const window={
        AmrScenes:scenes(),AmrLife:{mode:'balanced'},AmrArt:{has:()=>true},
        AmrToolActivity:{subscribe(fn){signal=fn;}},
        Alpine:{effect(fn){effects.push(fn);fn();},store:()=>weather,$data:()=>shell},
        matchMedia:()=>reduced,
        addEventListener(k,f){events[k]=f;},
        dispatchEvent(e){if(e.type==='amr-pose-change')seen.push(e.detail.pose);}
    };
    const document={hidden:false,querySelector:q=>q==='.app-shell'?shell:covered && q==='dialog[open]'?{}:null,
        addEventListener(k,f){documentEvents[k]=f;}};
    run('js/mascot/companion-sprites.js',{
        window,document,CustomEvent:class extends Event{constructor(t,opt){super(t);this.detail=opt.detail;}},Event,
        Date:class extends Date {static now(){return clock;}},
        setTimeout(fn,ms){timers.set(++id,{fn,ms});return id;},clearTimeout(k){timers.delete(k);}
    });
    const pose=()=>window.AmrPose.current.pose;
    const input=phase=>signal('tool-input',{tool:'roi',phase});
    const receipt=(extra={})=>signal('tool-result',{tool:'roi',phase:'first',caption:'ROI',...extra});
    for(const phase of ['start','work','edit','start','work']) {input(phase);clock+=630;}
    assert.equal(seen.filter(p=>p==='tool-input').length,1);
    clock+=1800;input('edit');
    assert.equal(seen.filter(p=>p==='tool-input').length,2);
    assert.equal(pose(),'tool-input');
    receipt();assert.equal(pose(),'tool-result');
    signal(null,{phase:'same',repeated:true});assert.equal(pose(),'tool-roi');
    for(const receiptState of [{historical:true},{repeated:true},{preview:true},{kind:'decision'},{kind:'lookup'}]){
        receipt(receiptState);assert.equal(pose(),'tool-roi');
    }
    for (const kind of ['lookup','decision']) {
        clock+=1800;
        const count=()=>seen.filter(p=>p==='tool-input').length;
        const before=count();
        for (let i=0;i<7;i++) {
            input('edit');clock+=710;receipt({kind});clock+=100;
        }
        assert.equal(count()-before,1,kind+' saves must preserve the current typing burst');
        assert.equal(pose(),'tool-roi');
    }
    for (const nav of ['.radar-report-nav button','.forge-view-switch [aria-controls$="-form"]']) {
        receipt();assert.equal(pose(),'tool-result');
        documentEvents.click({target:{closest:selector=>selector.includes(nav)}});
        assert.equal(pose(),'tool-roi');
    }
    receipt();covered=true;events['amr-chat-loaded']();assert.equal(pose(),'tool-roi');
    receipt();covered=false;assert.equal(pose(),'tool-roi');
    receipt();document.hidden=true;documentEvents.visibilitychange();
    document.hidden=false;documentEvents.visibilitychange();assert.equal(pose(),'tool-roi');
    document.activeElement={matches:()=>true};receipt({live:true});assert.equal(pose(),'tool-roi');
    document.activeElement=null;
    const gesture=(control, side, phase='edit', level=.5)=>signal('tool-input',{
        tool:'roi',phase,control,inputCue:{icon:'coin',action:'move',side,level}
    });
    const current=()=>window.AmrPose.current.activity;
    clock+=1800;
    gesture('number','left','start');
    const first=current();
    clock+=150;gesture('number','right');
    assert.equal(current(),first,'rapid changes must not flicker');
    clock+=400;gesture('number','right');
    assert.equal(current().inputCue.side,'right','a different prop can respond inside a typing burst');
    clock+=550;gesture('slider','right');
    assert.equal(current().control,'slider');
    const slider=current();
    for (let i=0;i<6;i++) {clock+=360;gesture('slider','right','work',i/6);}
    assert.equal(current(),slider,'dragging a slider is one gesture');
    gesture('slider','right','calculating');
    assert.equal(current().phase,'calculating');
    const busy=current();
    clock+=550;gesture('choice','left','calculating');
    assert.equal(current(),busy,'repeated busy signals must not restart the pose');
    gesture('slider','right','invalid');
    assert.equal(current().phase,'invalid');
    gesture('slider','right');
    assert.equal(current().phase,'edit','correction clears a stale error immediately');
    const dialog={matches:s=>s==='dialog'};
    covered=true;documentEvents.beforetoggle({newState:'open',target:dialog});
    gesture('slider','right');assert.equal(pose(),'tool-roi');
    covered=false;documentEvents.close({target:dialog});
    gesture('slider','right');assert.equal(pose(),'tool-input','a dialog ends the previous burst');
    receipt();assert.equal(pose(),'tool-result');
    window.AmrLife.mode='professional';events['amr-mode-change']();
    receipt();assert.equal(pose(),'tool-result');
    input('start');assert.equal(pose(),'tool-roi');
    shell.viewMode='book';effects[1]();assert.equal(pose(),'book');
    for(const style of ['quiet','professional']) {
        window.AmrLife.mode=style;events['amr-mode-change']();
        window.AmrPose.react('cheer');window.AmrPose.react('wave');
        effects[0]();assert.equal(pose(),'book');
    }
    window.AmrLife.mode='balanced';reduced.matches=true;reduced.onChange();assert.equal(pose(),'book');
    reduced.matches=false;reduced.onChange();assert.equal(pose(),'weather-rain');
    covered=true;weather.code=0;effects[0]();assert.equal(pose(),'weather-rain');
    covered=false;effects[0]();assert.match(pose(),/^time-/);
});
