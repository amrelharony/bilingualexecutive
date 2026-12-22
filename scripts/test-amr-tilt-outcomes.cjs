'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const code = readFileSync(join(__dirname,'../js/mascot/amr-tilt.js'),'utf8');
function store() {
    const values=new Map();
    return {getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
}
function load(sessionStorage,localStorage,{secure=true,phone=true}={}) {
    const window={orientation:0,isSecureContext:secure,DeviceOrientationEvent:{},DeviceMotionEvent:{}};
    const screen={orientation:{type:'portrait-primary',angle:90}};
    runInNewContext(code,{window,screen,navigator:{maxTouchPoints:0},localStorage,sessionStorage,
        matchMedia:q=>({matches:phone && q==='(pointer: coarse)'})});
    return {api:window.AmrTilt,screen,window};
}
test('Sharing permission across books keeps the exact granted API and never stores readings',()=>{
    const tab=store(),local=store();
    const first=load(tab,local);
    assert.equal(first.api.read(),undefined);
    first.api.remember({orientation:true, motion:false});
    const second=load(tab,local);
    assert.deepEqual({...second.api.read()},{orientation:true,motion:false});
    assert.equal(load(store(),local).api.read(),undefined);
    assert.equal(load(tab,local,{phone:false}).api.read(),undefined);
    assert.equal(load(tab,local,{secure:false}).api.read(),undefined);
    second.api.remember(false);
    const third=load(tab,local);
    assert.equal(third.api.read(),undefined);
    assert.doesNotThrow(()=>third.api.offer({open:true},null,()=>{throw Error('Unexpected offer')}));
    third.api.remember({orientation:false,motion:true});
    assert.deepEqual({...load(tab,local).api.read()},{orientation:false,motion:true});
});
test('Conflicting WebKit screen angles follow handset orientation, consistent and inverted angles are preserved',()=>{
    const {api,screen,window}=load(store(),store());
    assert.equal(api.screenAngle(),0);
    window.orientation=-90;
    screen.orientation={type:'landscape-primary',angle:0};
    assert.equal(api.screenAngle(),-90);
    screen.orientation={type:'landscape-secondary',angle:270};
    assert.equal(api.screenAngle(),270);
    screen.orientation={type:'portrait-secondary',angle:180};
    assert.equal(api.screenAngle(),180);
});
