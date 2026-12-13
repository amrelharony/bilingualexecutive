'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const root=join(__dirname,'..');
function fixture(){
    const document={baseURI:'https://example.org/',addEventListener(){},getElementById(){},querySelector(){}};
    const window={navigator:{language:'en-EG'},addEventListener(){},dispatchEvent(){},location:{search:''},
        matchMedia:()=>({matches:true}),AmrLife:{mode:'balanced'}};
    const reduced={matches:false,addEventListener(){}};
    let now=0;
    function DateTimeFormat(locale,options) {
        return new Intl.DateTimeFormat(locale,{timeZone:'Africa/Cairo',...options});
    }
    const env={window,document,navigator:{userAgent:'test'},URL,URLSearchParams,Event,
        Intl:{DateTimeFormat,Locale:Intl.Locale},performance:{now:()=>now},matchMedia:()=>reduced,IntersectionObserver:class{}};
    for (const file of ['components/shared/holiday-engine', ...['scenes','actions','character','proportions','moments','context','art','gallery','interactions'].map(n=>'mascot/amr-'+n)]){
        const src=readFileSync(join(root,'js',file+'.js'),'utf8')
            .replace('window.AmrArt = {','window.clips=clips;window.AmrArt = {');
        runInNewContext(src,env,{filename:file});
    }
    return {window,reduced,advance:()=>{now+=1500;}};
}

test('Cairo dates, Hijri dates and the Halloween interval resolve to illustrated scenes',()=>{
    const {window:w}=fixture(), engine=w.HolidayEngine;
    const fixed={
        '2026-02-14':'valentine','2027-03-08':'womensDay','2027-03-14':'piDay',
        '2026-04-01':'aprilFools','2026-06-05':'environment','2026-07-26':'suezCanal',
        '2026-09-11':'nayrouz','2027-09-12':'nayrouz','2026-09-21':'peaceDay',
        '2026-10-05':'teachersDay','2026-10-06':'octoberSix','2026-12-24':'christmas',
        '2026-12-25':'christmas','2026-12-31':'newYearEve'
    };
    for(let i=25;i<=31;i++)fixed['2026-10-'+i]='halloween';
    for (const [date,expected] of Object.entries(fixed)) {
        const now=new Date(date+'T12:00:00Z');
        assert.equal(engine.detectActive(now),expected,date);
        assert.equal(w.AmrScenes.choices(expected,null,now)[0].pose,'holiday-'+expected);
    }
    assert.notEqual(engine.detectActive(new Date('2026-10-24T12:00:00Z')),'halloween');
    assert.notEqual(engine.detectActive(new Date('2026-11-01T12:00:00Z')),'halloween');
    assert.equal(engine.detectActive(new Date('2026-12-30T22:10:00Z')),'newYearEve');
    const lunar=new Map([['1-10','ashura'],['7-27','israMiraj'],['8-15','midShaban'],['12-9','arafah']]);
    for (let i=0;i<370&&lunar.size;i++) {
        const day=new Date(Date.UTC(2026,0,1+i,12));
        const {month,day:n}=engine.getHijriDate(day), key=month+'-'+n;
        if (lunar.has(key)) {
            assert.equal(engine.detectActive(day),lunar.get(key),key);
            lunar.delete(key);
        }
    }
    assert.equal(lunar.size,0);
    assert.equal(Object.keys(w.AmrContext.occasions).length,16);
});

test('each context layer is a finite registered full-body take with a still and distinct frame IDs',()=>{
    const {window:w}=fixture();
    const all=new Set(w.AmrGallery.list().map(s=>s.id));
    const seen=new Set();
    for (const [id,entry] of Object.entries(w.AmrContext.catalog)) {
        const clip=w.clips.get(id);
        assert.ok(all.has(id),id);
        assert.equal(clip.loop,-1);
        assert.equal(clip.context,id);
        assert.equal(clip.cells.length,clip.timing.length);
        assert.ok(clip.cells[entry.still]);
        assert.ok(clip.timing.reduce((a,b)=>a+b,0)<=3050);
        for (const cell of clip.cells) {
            assert.ok(existsSync(join(root,new URL(cell.url).pathname)),cell.url);
            assert.ok(!seen.has(cell.frame),cell.frame);
            seen.add(cell.frame);
        }
    }
    assert.equal(seen.size,378);
});

test('both tap and handover choose coherent context actions, never a random poke or tool result',()=>{
    const {window:w,advance,reduced}=fixture();
    const a=w.AmrInteractions;
    for(const [pose,next] of Object.entries({
        'weather-downpour':'weather-splash','weather-scorch':'weather-fanBreeze',
        'season-weekend':'season-weekendRest','season-winter':'season-winterSnack',
        'season-summer':'season-watermelon','season-school':'season-schoolNotes',
        'holiday-ramadanSuhoor':'holiday-ramadanMoon','holiday-ramadanSweets':'holiday-ramadanDates',
        'play-ball':'play-kick','play-music':'play-drum','play-phone':'play-scroll',
        'weather-snow':'weather-snowball','weather-cloud':'weather-cloudShape','weather-clearNight':'weather-shootingStar'
    })){
        advance();assert.ok(a.hasContinuation(pose),pose);assert.ok(a.hasContinuation(pose));
        assert.equal(a.tap({pose}),next,pose);
    }
    for(const id of Object.keys(w.AmrContext.occasions))assert.ok(a.hasContinuation('holiday-'+id),id);
    assert.equal(a.hasContinuation('tool-result'),false);
    assert.notEqual(a.continuation('make-chair'),'make-umbrella');
    reduced.matches=true;
    assert.ok(!a.hasContinuation('play-ball'));
    reduced.matches=false;
    w.AmrLife.cautious=()=>true;
    assert.ok(!a.hasContinuation('play-ball'));
});

test('meal times, festive evenings and the seasonal switch respect the existing quiet and fasting rules',()=>{
    const {window:w}=fixture();
    const at=(occasion,h)=>w.AmrScenes.choices(occasion,null,new Date(Date.UTC(2026,11,31,h)));
    const has=(list,id)=>list.some(s=>s.pose===id);
    assert.ok(has(at(null,5),'time-breakfast'));
    assert.ok(!has(at(null,9),'time-breakfast'));
    assert.ok(!has(at('ramadan',6),'time-breakfast'));
    assert.ok(!has(at('newYearEve',16),'holiday-festiveEvening'));
    assert.ok(has(at('newYearEve',17),'holiday-festiveEvening'));
    assert.ok(!has(at('arafah',17),'holiday-festiveEvening'));
    w.AmrPose={scenes:at('ramadan',6)};
    for (const [pose,c] of Object.entries(w.AmrContext.catalog)) if(c.food) assert.equal(w.AmrGallery.duration(pose),0,pose);
    assert.equal(w.AmrInteractions.continuation('season-summer'),'season-beachShade');
    assert.equal(w.AmrInteractions.continuation('season-winter'),'season-winterMittens');
    w.safeStorage={get:key=>key==='amr-seasonal'?'false':null};
    assert.ok(!has(at('newYearEve',17),'holiday-festiveEvening'));
    assert.ok(!w.AmrInteractions.hasContinuation('season-summer'));
    assert.ok(w.AmrInteractions.hasContinuation('play-music'));
});
