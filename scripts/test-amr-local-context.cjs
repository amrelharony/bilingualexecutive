const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const run = (file, globals) => runInNewContext(readFileSync(join(__dirname,'..',file),'utf8'),globals);

function scenes(timeZone, language='en-US', enabled=true) {
    const window = {navigator:{language},safeStorage:{get:()=>String(enabled)}};
    function DateTimeFormat(locale,opts) {
        return new Intl.DateTimeFormat(locale,{timeZone,...opts});
    }
    run('js/mascot/amr-scenes.js',{window,Intl:{DateTimeFormat,Locale:Intl.Locale}});
    return window.AmrScenes;
}
const poses = (scene,date,weather=null,occasion=null) =>
    Array.from(scene.choices(occasion,weather,new Date(date)), item=>item.pose);

test('weekend follows locale and local hour, while visitor clocks can differ on the same instant',()=>{
    const eg=scenes('Africa/Cairo'), us=scenes('America/New_York'), uk=scenes('Europe/London');
    const fri='2026-03-06T09:00:00Z', sun='2026-03-08T16:00:00Z';
    assert.deepEqual(poses(eg,fri),['time-morning','season-weekend']);
    assert.deepEqual(poses(us,fri),['time-night']);
    assert.deepEqual(poses(uk,fri),['time-morning']);
    assert.deepEqual(poses(us,sun),['time-midday','season-weekend']);
    assert.deepEqual(poses(eg,sun),['time-evening']);
    assert.ok(!poses(us,'2026-03-08T13:59:00Z').includes('season-weekend'));
    assert.ok(!poses(us,'2026-03-09T02:00:00Z').includes('season-weekend'));
    assert.doesNotMatch(us.choices(null,null,new Date(fri))[0].caption,/Cairo/);
});

test('winter, summer and school use the local calendar, southern seasons and seasonal preference',()=>{
    const eg=scenes('Africa/Cairo'), au=scenes('Australia/Sydney');
    assert.equal(new Set(eg.extraIds).size,8);
    for (const pose of eg.extraIds) assert.ok(!eg.ids.includes(pose));
    for (const [date,north,south] of [['2026-01-07','winter','summer'],['2026-07-07','summer','winter']]) {
        assert.ok(poses(eg,date).includes('season-'+north));
        assert.ok(poses(au,date).includes('season-'+south));
        assert.ok(poses(eg,date,{south:true}).includes('season-'+south));
    }
    for (const [day,inTerm] of [['09-14',false],['09-15',true],['10-10',true],['10-11',false]]) {
        const d='2026-'+day+'T10:00:00Z';
        assert.equal(poses(eg,d).includes('season-school'),inTerm);
        assert.ok(!poses(au,d).includes('season-school'));
    }
    const off=scenes('Africa/Cairo','ar-EG',false);
    assert.deepEqual(poses(off,'2026-01-09T09:00:00Z',null,'ramadan'),['time-morning']);
    for (const id of ['season-winter','holiday-ramadanSuhoor','holiday-ramadanSweets']) assert.equal(off.allowed(id),false);
});

test('suhoor drum is quiet before dawn and qatayef follow iftar by an hour',()=>{
    const s=scenes('Asia/Dubai'), sunsetAt=Date.parse('2026-03-02T14:15:00Z');
    const at=t=>s.choices('ramadan',{sunsetAt},new Date(t));
    const cue=t=>at(t).find(item=>item.kind==='invitation')?.pose;
    assert.equal(cue('2026-03-01T20:59:00Z'),undefined);
    assert.equal(cue('2026-03-01T21:00:00Z'),'holiday-ramadanSuhoor');
    assert.equal(cue('2026-03-02T00:30:00Z'),undefined);
    assert.equal(cue(sunsetAt-1),undefined);
    assert.equal(cue(sunsetAt),'holiday-ramadanDates');
    assert.equal(cue(sunsetAt+3599999),'holiday-ramadanDates');
    assert.equal(cue(sunsetAt+3600000),'holiday-ramadanSweets');
    assert.ok(!s.allowed('holiday-ramadanSweets',at(sunsetAt-1)));
    assert.ok(!s.allowed('hydrate',at(sunsetAt-1)));
    assert.ok(!s.allowed('coffee-break',at('2026-03-01T21:30:00Z')));
    assert.ok(s.allowed('holiday-ramadanSweets',at(sunsetAt+3600000)));
});

test('visitor weather separates heat, gusts and heavy showers with precipitation first',()=>{
    const s=scenes('Africa/Cairo');
    const weather=(values={})=>s.choices(null,{ready:true,local:true,code:0,tempC:29,apparentC:38,...values})
        .find(item=>item.kind==='weather');
    assert.equal(weather().pose,'weather-scorch');
    assert.match(weather().caption,/nearby/);
    assert.equal(weather({apparentC:37}).pose,'weather-hot');
    assert.equal(weather({apparentC:32}).pose,'weather-hot');
    assert.equal(weather({gustKph:55}).pose,'weather-wind');
    assert.equal(weather({dust:140}).pose,'weather-scorch');
    assert.equal(weather({dust:150}).pose,'weather-dust');
    for (const code of [65,67,81,82]) assert.equal(weather({code,gustKph:64}).pose,'weather-downpour');
    assert.equal(weather({code:61}).pose,'weather-rain');
    assert.equal(weather({code:96}).pose,'weather-storm');
    assert.equal(weather({code:81,observedAt:Date.now()-7210000}),undefined);
});

async function api(headers, fetch, method='GET') {
    const server = {exports:null};
    run('api/amr-weather.js',{module:server,fetch,AbortSignal});
    const res={headers:{},setHeader(key,value){this.headers[key]=value;},
        status(code){this.code=code;return this;},json(data){this.data=data;},end(){}};
    await server.exports({method,headers,url:'/api/amr-weather?at=5,3'},res);
    assert.equal(res.headers['Cache-Control'],'private, no-store');
    return res;
}
const geo = {'x-vercel-ip-latitude':'-33.889982','x-vercel-ip-longitude':'151.18626'};

test('forecast validates server headers, ignores query coordinates and rejects writes',async()=>{
    let calls=0;
    const fetch=async()=>{calls++;};
    for (const input of [undefined,' ',['42'],'1e-1','0&other','-91','90.01','NaN']) {
        assert.equal((await api({...geo,'x-vercel-ip-latitude':input},fetch)).code,204);
    }
    assert.equal((await api({'x-vercel-ip-latitude':'15','x-vercel-ip-longitude':'181'},fetch)).code,204);
    assert.equal((await api({},fetch)).code,204);
    assert.equal((await api(geo,fetch,'POST')).code,405);
    assert.equal(calls,0);
});

test('same-origin forecast rounds coordinates, strips identifying data and tolerates air-quality errors',async()=>{
    const urls=[];
    const now=Math.floor(Date.now()/1000);
    const current={time:now,temperature_2m:31.2,weather_code:1,is_day:1,apparent_temperature:38.4};
    const fetch=async(url,opts)=>{
        urls.push(new URL(url));
        assert.equal(opts.cache,'no-store');
        assert.equal(opts.redirect,'error');
        if (url.includes('air-quality')) throw Error('no air report');
        return {ok:true,json:async()=>({current,latitude:-33.9,longitude:151.2,city:'visitor',
            daily:{sunrise:[now-3600],sunset:[now+3600]}})};
    };
    const {code,data} = await api(geo,fetch);
    assert.equal(code,200);
    assert.equal(urls.length,2);
    for(const url of urls) {
        assert.ok(['https://air-quality-api.open-meteo.com','https://api.open-meteo.com'].includes(url.origin));
        assert.equal(url.searchParams.get('latitude'),'-33.9');
        assert.equal(url.searchParams.get('longitude'),'151.2');
    }
    assert.equal(data.south,true);
    assert.equal(data.apparentC,38);
    assert.equal(data.sunsetAt,(now+3600)*1000);
    assert.equal(data.dust,null);
    assert.doesNotMatch(JSON.stringify(data),/latitude|longitude|visitor|city|33\.9|151\.2/);
    current.time=now-7300;
    assert.equal((await api(geo,fetch)).code,204);
    current.time=now;
    current.temperature_2m=null;
    assert.equal((await api(geo,fetch)).code,204);
});

test('Alpine uses local estimates separately from Cairo, drops stale data and avoids GPS or background probes',async()=>{
    let init, store, reply, getNearby, calls=0;
    const document={addEventListener(name,fn){if(name==='alpine:init') init=fn;}};
    const window={location:{},navigator:{connection:{}},addEventListener(){}};
    const Alpine={store(name,obj){if(obj)store=obj;return store;}};
    const time=new Date().toISOString().slice(0,16);
    const fetch=async(url,options)=>{
        if(url==='/api/amr-weather'){
            calls++;
            getNearby=options;
            return {status:200,json:async()=>reply};
        }
        return {ok:true,json:async()=>({utc_offset_seconds:0,current:{time,temperature_2m:14,weather_code:61}})};
    };
    const flush=()=>new Promise(resolve=>setImmediate(resolve));
    reply={tempC:31,code:81,observedAt:Date.now(),south:true};
    function DateTimeFormat(locale,opts){return new Intl.DateTimeFormat(locale,{timeZone:'Australia/Sydney',...opts});}
    run('js/components/shared/weather-engine.js',{document,window,Alpine,fetch,Intl:{DateTimeFormat},
        AbortController, setTimeout,clearTimeout,setInterval:()=>1});
    init();
    await flush();
    assert.equal(calls,1);
    assert.equal(getNearby.credentials,'omit');
    assert.equal(getNearby.referrerPolicy,'no-referrer');
    assert.equal(getNearby.mode,'same-origin');
    assert.equal(store.companionWeather.tempC,31);
    assert.equal(store.companionWeather.local,true);
    assert.ok(store.companionWeather.icon);
    assert.equal(store.tempC,14);
    reply.observedAt-=7210000;
    await store.refresh();
    await flush();
    assert.equal(calls,2);
    assert.equal(store.companionWeather,null,'Cairo weather must never be attributed to other regions');
    window.navigator.connection.saveData=true;
    await store.refresh();
    await flush();
    assert.equal(calls,2);
    window.navigator.connection.saveData=false;
    window.navigator.onLine=false;
    await store.refresh();
    await flush();
    assert.equal(calls,2);
});
