const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const source = readFileSync(join(__dirname,'../js/mascot/amr-senses.js'),'utf8');

const rect = (left,top,width=100,height=40) => ({left,top,width,height,right:left+width,bottom:top+height});
function target(extra={}) {
    const listeners = new Map();
    return Object.assign({
        addEventListener(type,run) { listeners.set(type,[...(listeners.get(type)||[]),run]); },
        send(type,event={}) { for (const run of listeners.get(type)||[]) run({type,...event}); }
    },extra);
}
function element({box=rect(100,100),say,href,own=false,download=false,watch=false,button=false,expanded=null}={}) {
    const el = {
        dataset:say?{amrSay:say}:{}, isConnected:true, pathname:href||'',
        getBoundingClientRect:()=>box, hasAttribute:name=>name==='download'&&download,
        getAttribute:name=>name==='aria-expanded'?expanded:null,
        matches:q=>q==='a[href]'?!!href:q==='[data-amr-watch]'?watch:false,
        closest:q=>q.startsWith('#amr-page-companion')?(own?el:null):
            q==='[data-amr-say]'?(say?el:null):q.startsWith('a[href]')?(href||button||say?el:null):null
    };
    return el;
}
function page({free=true,spots=[]}={}) {
    let now = 100000, handle = 0;
    const jobs = new Map(), cues = [];
    const root = target({dataset:{theme:'light'}});
    const document = target({documentElement:root,hidden:false,activeElement:null,querySelectorAll:()=>spots});
    const window = target();
    const context = {window,document,innerHeight:800,innerWidth:1280,performance:{now:()=>now},AbortController,
        Date:class extends Date {static now(){return now;}},
        setTimeout(run,ms){jobs.set(++handle,{at:now+ms,run});return handle;},clearTimeout(id){jobs.delete(id);}};
    runInNewContext(source,context);
    const f = {window,document,root,cues,free,
        advance(ms) {
            const end = now+ms;
            for (;;) {
                const next = [...jobs].filter(([,j])=>j.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];
                if (!next) break;
                jobs.delete(next[0]); now = next[1].at; next[1].run();
            }
            now = end;
        },
        hover(el,wait=320) { document.send('pointerover',{pointerType:'mouse',buttons:0,target:el}); f.advance(wait); },
        scroll(pane,...tops) { for (const top of tops) { pane.scrollTop=top; document.send('scroll',{target:pane}); f.advance(30); } f.advance(620); }
    };
    f.senses = window.AmrSenses.start({figure:()=>({getBoundingClientRect:()=>rect(1180,670,96,128)}),
        play:(kind,detail)=>{ if (!f.free) return false; cues.push([kind,detail.pose,detail.caption]); return true; }});
    return f;
}
const pane = () => ({clientHeight:800,scrollHeight:9000,scrollTop:0});

test('Amr points at what the mouse rests on, and speaks its caption once',()=>{
    const f=page(),link=element({say:'Start here.'}),plain=element({href:'/x',box:rect(1190,100)});
    f.hover(link,319);
    assert.equal(f.cues.length,0);
    f.advance(1);
    assert.deepEqual(f.cues,[['point','spot-left-up','Start here.']]);
    f.advance(8000);
    f.hover(plain);
    f.advance(8000);
    f.hover(link);
    assert.deepEqual(f.cues.slice(1),[['point','spot-right-up',''],['point','spot-left-up','']]);
});
test('Passing over links, touch contact, Amr himself and a busy Amr start nothing',()=>{
    const f=page();
    for (let i=0;i<6;i++) f.hover(element({href:'/'+i}),150);
    f.hover(element(),400);
    f.document.send('pointerover',{pointerType:'touch',buttons:0,target:element({href:'/t'})});
    f.advance(500);
    f.hover(element({href:'/own',own:true}),500);
    f.free=false;
    f.hover(element({href:'/busy',say:'Hello'}),500);
    assert.deepEqual(f.cues,[]);
});
test('A caption that could not play is kept for the next time',()=>{
    const f=page({free:false}),link=element({say:'Start here.'});
    f.hover(link); f.hover(element()); f.free=true; f.hover(link);
    assert.deepEqual(f.cues,[['point','spot-left-up','Start here.']]);
});
test('Downloads and trailers get an answer straight after another cue',()=>{
    const f=page();
    f.hover(element({href:'/a'}));
    f.document.send('click',{target:element({href:'/book.epub'})});
    f.advance(60);
    f.document.send('click',{target:element({button:true,watch:true})});
    f.advance(60);
    f.document.send('click',{target:element({href:'/chapter'})});
    f.advance(60);
    assert.deepEqual(f.cues.map(c=>c[0]),['point','take','watch']);
});
test('Only a fast scroll is a rush, and a slow read to the end is an end',()=>{
    const f=page(),p=pane();
    f.scroll(p,0,500,1000,1600);
    assert.deepEqual(f.cues.map(c=>c[0]),['rush']);
    const g=page(),q=pane();
    g.scroll(q,0,200); g.scroll(q,300,500); g.advance(1000);
    assert.deepEqual(g.cues,[]);
    q.scrollTop=8000; g.scroll(q,8050,8200);
    assert.ok(g.cues.length<=1);
    const h=page(),r={...pane(),scrollHeight:1700};
    for (let top=0;top<=900;top+=150) h.scroll(r,top);
    assert.deepEqual(h.cues.map(c=>c[0]),['end']);
});
test('Most of a short page at once is a rush, a link that jumps down the page is not',()=>{
    const f=page(),short={...pane(),scrollHeight:2600};
    f.scroll(short,400,800,1200);
    assert.deepEqual(f.cues.map(c=>c[0]),['rush']);
    const g=page();
    g.scroll(pane(),6000);
    assert.deepEqual(g.cues,[]);
});
test('A control that was just pressed is not pointed at again',()=>{
    const f=page(),button=element({button:true});
    f.hover(button,100);
    f.document.send('pointerdown',{target:button});
    f.hover(button,2000);
    assert.deepEqual(f.cues,[]);
    f.hover(element({href:'/other'}));
    assert.deepEqual(f.cues.map(c=>c[0]),['point']);
});
test('Popcorn waits for the page to settle, and closing the trailer brings none',()=>{
    const f=page();
    f.free=false;
    f.document.send('click',{target:element({button:true,watch:true,expanded:'true'})});
    f.advance(100); f.free=true; f.advance(700);
    assert.deepEqual(f.cues.map(c=>c[0]),['watch']);
    f.advance(9000);
    f.document.send('click',{target:element({button:true,watch:true,expanded:'false'})});
    f.advance(4000);
    assert.equal(f.cues.length,1);
});
test('In Book 2 a click may cut short his pointing, and nothing else',()=>{
    const f=page(),seen=[];
    let busy='';
    const play=f.window.AmrSenses.figurePlayer({free:over=>!busy||busy===over,react:pose=>seen.push(pose)},()=>{},()=>'playful');
    assert.ok(play('point',{pose:'spot-left-up'}));
    busy='spot-left-up';
    assert.equal(play('rush',{}),false);
    assert.ok(play('take',{}));
    busy='talk';
    assert.equal(play('copy',{}),false);
    busy='';
    for (const dark of [true,false]) play('theme',{dark});
    for (const kind of ['leave','back','watch','copy','rush']) play(kind,{});
    assert.deepEqual(seen,['spot-left-up','catch-book','lights-off','lights-on','goodbye','glad-return','popcorn','keep-quote','scroll-rush']);
});
test('On a phone a described control is introduced when the page settles on it',()=>{
    const spot=element({say:'All 13 chapters.',box:rect(40,300)}),below=element({say:'Later.',box:rect(40,790)});
    const f=page({spots:[below,spot]});
    f.scroll(pane(),100,160);
    assert.deepEqual(f.cues,[['arrive','spot-left-middle','All 13 chapters.']]);
    f.advance(20000);
    f.scroll(pane(),100,160);
    assert.equal(f.cues.length,1);
});
test('Typing, a hidden tab, a script copy and an unchanged theme are left alone',()=>{
    const f=page();
    f.document.activeElement={matches:()=>true};
    f.hover(element({href:'/a'}));
    f.document.activeElement=null;
    f.document.send('copy',{isTrusted:false}); f.advance(100);
    f.window.send('series:color',{detail:{theme:'light'}}); f.advance(200);
    assert.deepEqual(f.cues,[]);
    f.window.send('series:color',{detail:{theme:'dark'}}); f.advance(200);
    f.document.send('copy',{isTrusted:true,target:null}); f.advance(100);
    f.document.hidden=true; f.document.send('visibilitychange'); f.advance(13000);
    f.document.hidden=false; f.document.send('visibilitychange'); f.advance(500);
    assert.deepEqual(f.cues.map(c=>c[0]),['theme','copy','back']);
});
test('Amr listens while any recording plays and stops when the last one ends',()=>{
    const f=page(),heard=[];
    f.window.AmrSenses.start({figure:()=>null,play:()=>false,listen:on=>heard.push(on)});
    const audio=()=>Object.assign(new EventTarget(),{tagName:'AUDIO'}),first=audio(),second=audio();
    f.document.send('play',{target:{tagName:'VIDEO'}});
    assert.deepEqual(heard,[]);
    f.document.send('play',{target:first}); f.document.send('play',{target:first}); f.document.send('play',{target:second});
    first.dispatchEvent(new Event('pause'));
    assert.ok(!heard.includes(false));
    second.dispatchEvent(new Event('ended'));
    assert.equal(heard.at(-1),false);
    f.document.send('play',{target:first});
    assert.equal(heard.at(-1),true);
});
