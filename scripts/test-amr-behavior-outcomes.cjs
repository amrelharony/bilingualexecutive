const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const source=readFileSync(join(__dirname,'../js/mascot/amr-behavior.js'),'utf8');
function setup() {
    const events=new Map(),saved=new Map();
    let t=30000;
    const on=(key,fn)=>events.set(key,fn);
    const field={isConnected:true,matches:()=>true,getClientRects:()=>[{}],
        get value(){throw Error('raw value');},get textContent(){throw Error('label');}};
    const document={documentElement:{dataset:{}},getElementById:()=>null,querySelector:()=>null,
        querySelectorAll:()=>[],addEventListener:on,hidden:false,activeElement:field};
    const media={matches:false};
    const window={AmrLife:{mode:'balanced'},addEventListener:on,dispatchEvent(){},
        safeStorage:{get:k=>saved.get(k),set:(k,v)=>saved.set(k,v)}};
    const navigator={connection:{}};
    let observer;
    class PerformanceObserver {
        static supportedEntryTypes=['longtask'];
        constructor(fn){observer=fn;}
        observe(){}
    }
    runInNewContext(source,{window,document,navigator,innerWidth:390,matchMedia:()=>media,
        Date:{now:()=>t},CustomEvent:class{},PerformanceObserver});
    return {api:window.AmrBehavior,field,media,navigator,document,saved,window,
        emit:(id,obj={})=>events.get(id)(obj),advance:ms=>{t+=ms;},block:()=>observer({getEntries:()=>[{startTime:t,duration:137}]})};
}
test('Changes of focus and pauses expire without reading or storing field contents',()=>{
    const {api,advance,field,emit,saved}=setup();
    api.focus('roi',field);
    assert.equal(api.expression(),'curious');
    assert.ok(api.anticipatingKeyboard());
    advance(9800);
    assert.equal(api.context('roi').reason,'pause');
    assert.equal(api.context('mysteryshop'),null);
    api.working('roi',field,'edit','number',true);
    assert.equal(api.expression(),'focused');
    advance(1100);api.working('roi',field,'edit','number',true);
    assert.equal(api.context('roi').reason,'revision');
    api.working('roi',field,'invalid','number');
    assert.equal(api.context('roi').reason,'invalid');
    assert.equal(api.expression(),'uncertain');
    emit('amr-task-changing');
    assert.equal(api.context('roi'),null);
    for(let i=0;i<3;i++){advance(1100);api.working('capex',field,i?'edit':'work','slider');}
    assert.equal(api.context('capex').reason,'experiment');
    advance(180001);assert.equal(api.context('capex'),null);
    assert.equal(saved.size,0);
});
test('No approval for mixed results, previews, reruns, ungraded changes or intermediate decisions',()=>{
    const {api,advance,media}=setup();
    const win={tool:'roi',phase:'improved',tone:'positive'};
    for (const variant of [{comparison:{tradeoff:true}},{preview:true},{repeated:true},{historical:true},
        {phase:'changed'},{kind:'decision'},{kind:'lookup'},{tone:'caution'},{phase:'worse'}]) {
        api.outcome({...win,...variant});
        assert.notEqual(api.expression(),'pleased');
    }
    api.outcome(win);assert.equal(api.expression(),'pleased');
    media.matches=true;assert.equal(api.expression(),'neutral');
    media.matches=false;advance(1900);assert.equal(api.expression(),'neutral');
});
test('Incidental reactions respect active work, reading, cooldown and explicit input',()=>{
    const {api,field,document,emit,advance}=setup();
    document.activeElement=null;
    assert.ok(api.decide('life','tea',1600).allowed);
    assert.equal(api.decide('notice','message',2100).allowed,false);
    assert.ok(api.decide('direct','tap',1200).allowed);
    advance(1800);assert.equal(api.decide('life','tea',1600).allowed,false);
    assert.ok(api.decide('sensor','pickup-wave',1650).allowed);
    advance(7000);
    api.working('roi',field,'work','number');
    assert.equal(api.decide('notice','message',2100).allowed,false);
    assert.ok(api.decide('result','tool-result',2300).allowed);
    advance(5600);
    for(let i=0;i<13;i++){emit('scroll',{});advance(100);}
    assert.equal(api.reading(),true);
    advance(3200);assert.equal(api.decide('ambience','coffee').allowed,false);
    advance(4500);assert.ok(api.decide('ambience','coffee').allowed);
    assert.ok(api.decide('invitation','tap').allowed);
    api.choose('silent');assert.equal(api.decide('notice','message').allowed,false);
    assert.ok(api.decide('input','tool-input').allowed);
    api.choose('executive');assert.equal(api.decide('life','coffee').allowed,false);
    api.choose('friendly');assert.ok(api.decide('life','tea').allowed);
});
test('Only stable taps count toward thumb reach, and the preference stays on the device for this session',()=>{
    const {api,emit,saved}=setup();
    const tap=(x,drag=false)=>{
        const point={pointerId:2,isPrimary:true,pointerType:'touch',clientX:x,clientY:340,target:{}};
        emit('pointerdown',point);
        if (drag) emit('pointermove',{...point,clientY:248});
        emit('pointerup',point);
    };
    for(let i=0;i<6;i++)tap(320,true);
    assert.equal(api.hand(),'');
    for(let i=0;i<4;i++)tap(33);
    assert.equal(api.hand(),'left');
    for(let i=0;i<9;i++)tap(320);
    assert.equal(api.hand(),'right');
    assert.equal(saved.size,0);
    api.choose('silent');api.choose('unknown');
    assert.equal(api.silent(),true);
    assert.deepEqual([...saved],[['amr-personality','silent']]);
});
test('Animation economy follows Data Saver, low power and temporary rendering pressure',()=>{
    const {api,navigator,advance,block}=setup();
    assert.equal(api.economy(),false);
    navigator.connection.saveData=true;assert.equal(api.economy(),true);
    navigator.connection.saveData=false;
    api.power(true);assert.equal(api.economy(),true);
    api.power(false);assert.equal(api.economy(),false);
    block();advance(1200);block();
    assert.equal(api.economy(),true);
    advance(16000);assert.equal(api.economy(),false);
});
