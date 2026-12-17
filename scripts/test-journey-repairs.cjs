const test = require('node:test');
const assert = require('node:assert/strict');
const {runInNewContext} = require('node:vm');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

function load(name, values = {}) {
    const factories = {};
    const env = {
        Alpine:{data(id,fn){factories[id]=fn;},store(){return {};}},
        document:{addEventListener(event,fn){if(event==='alpine:init')fn();}},
        window:{}, ...values
    };
    runInNewContext(readFileSync(join(__dirname,'..','js/components',name+'.js'),'utf8'),env);
    return {factories,api:env.window};
}

test('Amr shortcuts and cloud cost rank first in the same finder as exact titles', () => {
    const {api:{ToolSearch:search}}=load('shared/tool-finder');
    const tasks={...search.tasks,cloudbillshock:'cloud cost'};
    const items=Object.keys(tasks).map(id=>({id,label:'Name '+id}));
    assert.equal(items.length,9);
    for(const t of items){
        assert.equal(search.filter(items,'',tasks[t.id])[0].id,t.id);
        assert.equal(search.filter(items,'',t.label)[0].id,t.id);
    }
    assert.ok(search.rank({id:'x',label:'Cloud cost'},'','cloud cost')>search.rank(items.at(-1),'','cloud cost'));
});

test('Omar resumes both sides of the feedback step and keeps the ending without scoring twice', () => {
    const saved=new Map([['other','kept']]);
    const localStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
    const {factories}=load('sims/omar-2015',{localStorage});
    function visit(){
        const a=factories.omar2015Component();
        a.$nextTick=()=>{};
        a.init();
        if(a.checkpoint)a.resumeVisit();
        return a;
    }
    const state=a=>JSON.stringify([a.day,a.history,a.state,a.feedback,a.gameOver,a.outcome]);
    let a=visit();a.start();
    for(let i=0;i<6&&!a.gameOver;i++) {
        a.applyChoice(a.currentEvent.choices[0]);
        assert.equal(state(visit()),state(a));
        if(!a.gameOver) {
            a.nextDecision();
            assert.equal(state(visit()),state(a));
        }
    }
    assert.equal(visit().gameOver,true);
    visit().replay();
    assert.equal(saved.size,1);
    assert.equal(saved.get('other'),'kept');
    saved.set('book.omar2015.v1','{"choices":["obsolete"]}');
    assert.equal(visit().checkpoint,null);
});

test('Directory filters only restore in their original collection',()=>{
    const history={state:{bookDirectory:{group:'radar',filter:'free',query:'cloud'}}};
    const {api:{BookRoutes:router}}=load('shared/section-history',{history});
    const a={currentGroup:'radar'};
    router.restore(a);
    assert.equal(a.toolQuery,'cloud');
    assert.equal(a.toolFilter,'free');
    a.currentGroup='forge';
    router.restore(a);
    assert.equal(a.toolQuery,'');
    assert.equal(a.toolFilter,'all');
});

test('Selecting a destination consumes the modal without leaving a phantom Back entry',()=>{
    const history={state:{bookLayer:'vip'},calls:[],
        pushState(...params){this.calls.push('push');this.state=params[0];},
        replaceState(...params){this.calls.push('replace');this.state=params[0];}};
    const {api:{BookRoutes:router}}=load('shared/section-history',{history});
    router.destination({...history.state,layerTarget:{id:'roi'},bookToolFromDirectory:true},'#tool/roi');
    assert.deepEqual(Object.keys(history.state),['bookToolFromDirectory']);
    router.destination({bookChapter:2},'');
    assert.deepEqual(history.calls,['replace','push']);
});

test('Tool chat preserves the previous tool when the next search result requires access',()=>{
    const location=new URL('https://example.org/?section=radar#tool/dataswamp');
    const history={state:{amrChat:location.hash},
        replaceState(state,_,url){ this.state=state;if(url)location.href=url; }};
    const {api:{BookRoutes:router}}=load('shared/section-history',{location,history,URL});
    const a={toolRouteId:'dataswamp',openVipTerminal(_,id){this.requested=id;},
        syncToolLocation(){this.result=location.hash;}};
    const roi={id:'roi',vip:true};
    router.selectTool(a,'forge',roi);
    assert.equal(a.requested,'roi');
    assert.equal(history.state.bookLayer,'vip');
    assert.equal(location.hash,'#tool/dataswamp');
    a.isVipMode=true;
    router.selectTool(a,'forge',roi);
    assert.equal(a.result,'#tool/roi');
    assert.equal(location.search,'?section=forge');
    assert.equal(history.state.bookLayer,undefined);
    assert.equal(history.state.bookToolFromDirectory,true);
});
