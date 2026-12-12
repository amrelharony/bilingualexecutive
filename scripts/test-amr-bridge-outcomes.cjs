const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
globalThis.crypto ??= require('node:crypto').webcrypto;
const {invite,seal,read,random,admit,validDraft,controlsFor,matches} = require('../js/mascot/amr-bridge.js');

test('a scan is stripped before the router runs and consumed only once',()=>{
    const code=fs.readFileSync(require.resolve('../js/mascot/amr-bridge-scan.js'),'utf8');
    const window={dispatchEvent(){},addEventListener(){}};
    const secret=random(32);
    let path;
    const location={pathname:'/book/',search:'?amr=1',hash:'#companion='+secret};
    const history={replaceState:(_,__,p)=>{path=p;}};
    vm.runInNewContext(code,{window,location,history,Event});
    assert.equal(path,'/book/?amr=1');
    const scan=window.takeAmrBridgeInvite();
    assert.equal(scan.token,secret);
    assert.ok(scan.until>Date.now() && scan.until<=Date.now()+180000);
    assert.equal(window.takeAmrBridgeInvite(),undefined);
    location.hash='#pair=another-feature';
    path=undefined;
    vm.runInNewContext(code,{window,location,history,Event});
    assert.equal(path,undefined);
    assert.equal(window.takeAmrBridgeInvite(),undefined);
});

test('ephemeral keys agree only between the two participants',async()=>{
    const secret=random(32);
    const [a,b,c,other]=await Promise.all([invite(secret),invite(secret),invite(secret),invite(random(32))]);
    assert.equal(a.room,b.room);
    assert.notEqual(a.room,other.room);
    assert.ok(!a.room.includes(secret));
    assert.notEqual(a.share,b.share);
    await assert.rejects(a.accept(a.share));
    await assert.rejects(a.accept('invalid'));
    await assert.rejects(invite('invalid'));
    const [ak,bk,ck]=await Promise.all([a.accept(b.share),b.accept(a.share),c.accept(a.share)]);
    assert.match(ak.pin,/^\d{6}$/);
    assert.equal(ak.pin,bk.pin);
    assert.equal(ak.key.extractable,false);
    const msg={from:random(12),to:random(12),seq:1,kind:'draft',data:'Private draft text'};
    const packet=await seal(ak.key,msg);
    assert.deepEqual(Object.keys(packet).sort(),['box','iv']);
    assert.ok(!JSON.stringify(packet).includes(msg.data));
    assert.deepEqual(await read(bk.key,packet),msg);
    assert.equal(await read(a.key,packet),undefined);
    assert.equal(await read(ck.key,packet),undefined);
    assert.equal(await read(bk.key,{...packet,box:packet.box.slice(8)}),undefined);
    assert.notEqual(packet.iv,(await seal(ak.key,msg)).iv);
    await assert.rejects(seal(ak.key,{...msg,data:'x'.repeat(32001)}));
});

test('the presenter must approve before receiving remote controls',()=>{
    const host={id:random(12),phase:'waiting',host:true,peer:'',last:0,expires:Date.now()+60000};
    const phone=random(12);
    const hello={kind:'hello',seq:1,from:phone,to:'',data:random(65)};
    assert.equal(admit(host,hello,false),true);
    const msg={kind:'control',seq:3,from:phone,to:host.id,data:'next'};
    assert.equal(admit(host,msg,false),false);
    Object.assign(host,{phase:'compare',peer:phone,keys:{},last:1});
    assert.equal(admit(host,msg,true),false);
    host.phase='approved';
    assert.equal(admit(host,{...msg,kind:'ready'},true),true);
    assert.equal(admit(host,msg,true),false);
    host.phase='online';
    assert.equal(admit(host,hello,false),false);
    for(const data of ['open','previous','next','play','close','vote-cro-yes','vote-customer-no'])
        assert.equal(admit(host,{...msg,data},true),true);
    for(const data of ['approve','submit','save','reset','vote-cro-maybe',{},'__proto__'])
        assert.equal(admit(host,{...msg,data},true),false);
    assert.equal(admit({...host,host:false},msg,true),false);
    assert.equal(admit(host,{...msg,from:random(12)},true),false);
    assert.equal(admit(host,{...msg,to:random(12)},true),false);
    assert.equal(admit({...host,last:msg.seq},msg,true),false);
    assert.equal(admit({...host,expires:Date.now()-1},msg,true),false);
});

test('draft review accepts only bounded, unique, non-credential fields',()=>{
    const field={key:'number|own.clicks|0',value:'18',label:'Our bank'};
    const draft={id:random(12),tool:'mysteryshop',fields:[field]};
    assert.equal(validDraft(draft),true);
    for(const fields of [[],[field,field],[null],[{...field,key:'text|secret|0'}],[{...field,value:{}}],[{...field,value:'p'.repeat(431)}]])
        assert.ok(!validDraft({...draft,fields}));
    assert.ok(!validDraft({...draft,tool:'[id]'}));
});

test('matching does not apply a value, bypass validity or create a model from incoming data',()=>{
    const field={type:'number',value:'7',getAttributeNames:()=>['x-model.number'],getAttribute:attr=>attr==='x-model.number'?'own.clicks':'',
        _x_model:{get:()=>7,set:()=>assert.fail('applied without review')},closest:()=>null,getClientRects:()=>[{}],
        cloneNode:()=>({get validity(){return {valid:Number(this.value)>=0};}})};
    const panel={querySelectorAll:()=>[field,{...field,disabled:true},{...field,type:'password'},{...field,id:'email'},
        {...field,readOnly:true},{...field,type:'file'},{...field,getClientRects:()=>[]}]};
    const rows=controlsFor(panel);
    assert.equal(rows.length,1);
    const draft={key:rows[0].key,value:'31'};
    assert.equal(matches(panel,[draft])[0].next,31);
    assert.equal(matches(panel,[{...draft,value:'-1'}]).length,0);
    assert.equal(matches(panel,[{...draft,key:'number|other|0'}]).length,0);
});
