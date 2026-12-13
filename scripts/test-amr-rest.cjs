'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const source=readFileSync(join(__dirname,'../js/mascot/amr-rest.js'),'utf8');

function fixture(saved={},hour=12) {
    const map=new Map(),events=[],fields={};
    let time=new Date(2026,11,13,hour).getTime();
    class Clock extends Date {
        static now(){return time}
        constructor(...args){super(...(args.length?args:[time]))}
    }
    for(const name of ['scheduled','start','end','times','focus','pause-info']){
        fields[name]={setAttribute(){},addEventListener(type,fn){this[type]=fn}};
    }
    const window={
        safeStorage:{getJSON:()=>saved,setJSON:(key,val)=>map.set(key,{...val}),get:key=>map.get(key),set:(key,v)=>map.set(key,v),remove:k=>map.delete(k)},
        addEventListener(){},dispatchEvent:e=>events.push(e.type)
    };
    const document={hidden:false,addEventListener(type,fn){this[type]=fn},getElementById:id=>fields[id.slice(4)],
        documentElement:{toggleAttribute(){},setAttribute(){},removeAttribute(){},style:{setProperty(){},removeProperty(){}}}};
    runInNewContext(source,{window,document,Date:Clock,Event,clearTimeout(){},setTimeout(){}});
    return {fields,events,map,rest:window.AmrRest,advance(min){time+=min*60000;document.visibilitychange()}};
}
test('scheduled rest crosses midnight and ends exactly at the selected local minute',()=>{
    const f=fixture({schedule:true,from:'22:00',to:'07:00'},21);
    assert.equal(f.rest.active,false);
    f.advance(60);assert.equal(f.rest.active,true);
    f.advance(539);assert.equal(f.rest.active,true);
    f.advance(1);assert.equal(f.rest.active,false);
    assert.deepEqual(f.events,['amr-rest-change','amr-rest-change']);
});
test('focus survives reload, can end early and respects a concurrent schedule',()=>{
    const f=fixture();
    f.fields.focus.click();
    const reload=fixture(f.map.get('amr-pause-v1'));
    assert.equal(reload.rest.active,true);
    reload.advance(30);assert.equal(reload.rest.active,false);
    f.fields.scheduled.checked=true;f.fields.scheduled.change();
    f.fields.start.value='10:00';f.fields.start.change();
    f.fields.end.value='13:00';f.fields.end.change();
    f.fields.focus.click();assert.equal(f.rest.active,true);
    f.fields.end.value='10:00';f.fields.end.change();
    assert.equal(f.rest.active,false);
    assert.match(f.fields['pause-info'].textContent,/different/);
});
test('custom glow accepts only a hex color and clears without changing other local values',()=>{
    const f=fixture();
    f.rest.setAura('ABCDEF');assert.equal(f.map.get('amr-glow'),'#abcdef');
    f.rest.setAura('url(test)');assert.equal(f.map.get('amr-glow'),'#abcdef');
    f.rest.setAura('off');assert.equal(f.map.has('amr-glow'),false);
});
