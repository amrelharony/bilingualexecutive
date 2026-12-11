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

test('scene catalog covers the calendar engine and every registered scene ships as a four-frame atlas', () => {
    const catalog = scenes();
    const assets = join(root, 'assets/companion/scenes');
    assert.equal(new Set(catalog.ids).size, 32);
    const contextFiles = readdirSync(assets).filter(name => /^(holiday|time|weather)-/.test(name));
    assert.deepEqual(Array.from(catalog.ids, id => id + '.webp').sort(), contextFiles.sort());
    const table = readFileSync(join(root, 'js/components/shared/holiday-engine.js'), 'utf8')
        .split('const HOLIDAYS = {')[1].split('};')[0];
    const calendarIds = [...table.matchAll(/^\s*(\w+):\s*\{\s*priority:/gm)].map(m => m[1]).sort();
    assert.deepEqual(Array.from(catalog.ids.filter(id => id.startsWith('holiday-')), id => id.slice(8)).sort(), calendarIds);
    for (const id of catalog.ids) {
        const image = readFileSync(join(assets,id + '.webp'));
        assert.equal(image.toString('ascii',12,16), 'VP8X', id);
        assert.ok(image[20] & 16, id + ' alpha');
        assert.equal(image.readUIntLE(24,3)+1,384, id + ' width');
        assert.equal(image.readUIntLE(27,3)+1,512, id + ' height');
    }
    for (const id of calendarIds) assert.equal(catalog.choices(id,null)[0].pose,'holiday-'+id);
});

test('the Cairo clock crosses its five dayparts and cannot turn an offline day into a weather report', () => {
    const choice = hour => scenes().choices(null, { ready:false, tempC:38, code:95 }, new Date('2026-01-01T'+hour+':00:00Z'))[0];
    for (const [hour, name] of [['02','night'],['03','dawn'],['05','morning'],['10','midday'],['14','evening'],['18','night']]) {
        assert.equal(choice(hour).pose, 'time-'+name);
        assert.match(choice(hour).caption, /Cairo/);
    }
    assert.equal(scenes().choices('constructor', null).length, 1);
    assert.equal(scenes().choices(null,null,new Date('2026-01-05T09:15:00Z'))[0].pose,'time-morning');
    assert.equal(scenes().choices(null,null,new Date('2026-07-05T09:15:00Z'))[0].pose,'time-midday');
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
        ['storm',{ code:96,tempC:36,windKph:42 }], ['rain',{ code:56,windKph:40 }], ['rain',{ code:82 }],
        ['snow',{ code:85,tempC:-1 }], ['fog',{ code:48,tempC:10 }], ['dust',{ code:1,dust:60 }],
        ['wind',{ code:3,windKph:36 }], ['hot',{ code:0,tempC:40 }], ['cold',{ tempC:0,code:3 }],
        ['cloud',{ code:2 }], ['clear',{ code:1,isDay:1 }]
    ];
    for (const [name,data] of cases) assert.equal(conditions(data)[0], 'weather-'+name);
    assert.equal(conditions({code:0,isDay:0}).length,1);
    assert.equal(conditions({tempC:null,code:null}).length,1);
    assert.equal(conditions({code:95,observedAt:Date.now()-7200001}).length,1);
    const row = scenes().choices('ramadan',{ready:true, code:61,tempC:13});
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
        count++;
        return {ok:true,json:async()=>({utc_offset_seconds:10800,current:{...current,time}})};
    };
    run('js/components/shared/weather-engine.js',{document,Alpine,fetch,window:{},AbortController,
        setInterval:()=>1,setTimeout,clearTimeout});
    init();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(count,1);
    assert.equal(store.ready,true);
    assert.equal(store.tempC,0);
    assert.equal(store.windKph,null);
    assert.equal(store.aq.dust,9);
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
});

test('book ambient scenes rotate, holiday previews update immediately, and tool results take priority', () => {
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
    const document={hidden:false,querySelector:()=>shell,addEventListener(){}};
    run('js/mascot/companion-sprites.js',{
        window,document,CustomEvent:class {},setTimeout(fn,ms){timers.set(++id,{fn,ms});return id;},
        clearTimeout(k){timers.delete(k);}
    });
    const play = ms => [...timers.values()].find(t=>t.ms===ms).fn();
    assert.equal(window.AmrPose.current.pose,'weather-rain');
    play(20000);
    assert.match(window.AmrPose.current.pose,/^time-/);
    window.HolidayEngine.previewId='earthDay';
    listeners.get('amr-calendar-change')();
    assert.equal(window.AmrPose.current.pose,'holiday-earthDay');
    shell.viewMode='tools';shell.currentTab='roi';
    effects[1]();
    assert.equal(window.AmrPose.current.pose,'tool-roi');
    result('tool-result',{caption:'22% return',tool:'roi'});
    assert.equal(window.AmrPose.ambientScene().pose,'holiday-earthDay');
    assert.equal(window.AmrPose.current.caption,'22% return');
    assert.equal([...timers.values()].some(t=>t.ms===20000),false);
    play(4800);
    assert.equal(window.AmrPose.current.pose,'tool-roi');
});
