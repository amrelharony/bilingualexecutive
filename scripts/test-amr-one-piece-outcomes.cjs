'use strict';
// Amr is always one drawing, and his mouth follows the words. The body put
// together from a head, arms and legs stood stiff with both arms hanging.
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const root=join(__dirname,'..');
const source=name=>readFileSync(join(root,'js/mascot/amr-'+name+'.js'),'utf8');
function app(){
    const window={navigator:{},addEventListener(){}};
    const env={window,URL,navigator:window.navigator,document:{baseURI:'https://example.org/',addEventListener(){},getElementById(){},querySelector(){}},
        matchMedia:()=>({matches:false,addEventListener(){}}),IntersectionObserver:class{}};
    for(const file of ['scenes','actions','tool-choreography','character','props','stand','studio','proportions','moments','context','stories','packs','gyro-art','art'])
        runInNewContext(source(file).replace('window.AmrArt = {','window.art={clips,frames,portraitName,finished,settle,local};window.AmrArt = {'),env,{filename:file});
    return window;
}

test('no pose on the site uses the body assembled from parts',async()=>{
    const {whole,supports}=await import('data:text/javascript,'+encodeURIComponent(readFileSync(join(root,'assets/amr-279/renderer.js'),'utf8')));
    for(const name of ['rest','talk','hello','gaze-left','200:rest','unknown']) assert.equal(whole(name),false,name);
    for(const name of ['shrug','umbrella','unsteady','walk-right']) assert.ok(whole(name),name);
    const {clips,frames,portraitName}=app().art;
    let pictures=0;
    const check=(pose,cell)=>{
        const name=portraitName(pose,cell);
        if(!name || !supports(name)) return;
        assert.ok(whole(name),pose+' would show '+name);
        pictures++;
    };
    for(const [pose,{cells}] of clips) for(const cell of cells) check(pose,cell);
    assert.ok(pictures>60);
    // A drawing on its own only shows where no clip has its name.
    for(const pose of ['night','celebrate','sunny','rain','cold']) check(pose,frames.get(pose));
});

test('the scenes of the day, the weather and the stories show one of his finished drawings',async()=>{
    const {whole,poster}=await import('data:text/javascript,'+encodeURIComponent(readFileSync(join(root,'assets/amr-279/renderer.js'),'utf8').replaceAll('import.meta.url','"https://example.org/assets/amr-279/renderer.js"')));
    const {clips,portraitName}=app().art;
    // What a winter, a weekend, a change of weather or a chat about a story brings up.
    const scenes=['season-weekend','season-summer','season-school','weather-cloud','weather-fog','weather-clear',
        'weather-scorch','weather-downpour','holiday-bloom','holiday-ghost','story-dino','story-ahwa','device-dark','skid-left'];
    for(const pose of scenes) for(const name of [pose,'encore-'+pose].filter(name=>clips.has(name))) for(const cell of clips.get(name).cells){
        const drawing=portraitName(name,cell);
        assert.ok(whole(drawing),name+' would show '+drawing);
        // The list in the chat shows the same drawing.
        const file=/amr-279\/(poses\/[\w-]+\.webp)"\) 50% 50%/.exec(poster(drawing))[1];
        assert.ok(readFileSync(join(root,'assets/amr-279',file)).length>1000);
    }
    assert.equal(poster('rest'),'');
});

test('every holiday and each cold, windy or dusty day has a film with the object in his hands',()=>{
    const window=app(), {clips}=window.art;
    const days=window.AmrScenes.ids.filter(id=>id.startsWith('holiday-')).concat('weather-cold','weather-snow','weather-wind','weather-dust');
    assert.equal(days.length,27);
    for(const id of days){
        const takes=['','encore-','inspect-','return-',...(id.startsWith('weather-') ? ['settle-'] : [])].map(name=>clips.get(name+id));
        for(const {cells,timing,still,loop} of takes){
            assert.ok(cells.every(cell=>/^motion\//.test(cell.file)),id);
            assert.equal(new Set(cells.map(cell=>cell.file)).size,1,id+' stays on one sheet');
            assert.ok(cells.every((cell,i)=>!i || cell.index!==cells[i-1].index),id+' never stops on a drawing twice');
            assert.equal(cells.length,timing.length,id);
            assert.ok(timing.every(ms=>ms>=120) && cells[still] && loop===-1,id);
        }
        // Each take has its own order of drawings or its own pace.
        assert.equal(new Set(takes.map(take=>take.cells.map(cell=>cell.index)+'/'+take.timing)).size,takes.length,id);
    }
    // Days that are not on the calendar of the older sheets.
    for(const [id,sheet] of Object.entries({'holiday-christmas':'christmas-star','holiday-newYearEve':'new-year-countdown','holiday-valentine':'flowers',
        'holiday-womensDay':'flowers','holiday-piDay':'calculator','holiday-environment':'seedling','holiday-octoberSix':'flag-wave',
        'holiday-ramadanSuhoor':'suhoor-drum','holiday-ramadanSweets':'sweets','season-winter':'winter-scarf','weather-dustGuard':'sand-dust'}))
        assert.ok(clips.get(id).cells.every(cell=>cell.file==='motion/'+sheet),id);
});

test('each of the 42 sheets of the last set is on the site',()=>{
    const window=app(), {clips}=window.art;
    for(const id of ['zombieroom','roi']) for(const kind of ['press','rest','show','point','high','low','set','close','back']) assert.ok(window.AmrArt.bench(id,kind),kind);
    const seen=new Map();
    for(const [pose,{cells}] of clips) for(const cell of cells){
        const name=/^motion\/(.+)/.exec(cell.file)?.[1];
        if(name) (seen.get(name) || seen.set(name,new Map()).get(name)).set(cell.index,pose);
    }
    const sheets=['christmas-star','new-year-bell','new-year-countdown','christmas-gift','cairo-sketchbook','ramadan-lantern','ramadan-dates','suhoor-drum',
        'eid-kahk','eidiya','to-work','work-breathe','press-mid','reach-high','reach-low','point-mid','lean-close','two-hands','show-it','step-back',
        'balance-scale','stamp-it','phone-call','catch-papers','drop-pen','open-vault','chess-move','build-bank','two-charts','calculator','certificate',
        'late-briefcase','winter-scarf','windy-day','sand-dust','flag-wave','flowers','spring-eggs','kite','candle','seedling','sweets'];
    assert.equal(sheets.length,42);
    for(const name of sheets){
        const bytes=readFileSync(join(root,'assets/companion/motion',name+'.webp'));
        assert.deepEqual([bytes.readUIntLE(24,3)+1,bytes.readUIntLE(27,3)+1],[1536,1024],name);
        // The first drawing of a sheet can be the one the sheet before it ends on.
        assert.ok(seen.get(name)?.size>=6,name+' plays '+(seen.get(name)?.size || 0)+' of its drawings');
    }
});

test('at a tool his hand goes to the prop, does its work there and comes back to him',()=>{
    const window=app(), {clips}=window.art, {ids,apart,meets}=window.AmrProps;
    const spots={press:'p',rest:'w',set:'w',close:'w',high:'h',low:'l'};
    const plain=(id,kind)=>!apart(id) || spots[kind] && !meets(id,spots[kind]);
    const path=pose=>clips.get(pose).cells.map(cell=>cell.file.slice(7)+(cell.index+1));
    let beside=0;
    for(const id of ids) for(const kind of ['press','rest','show','point','high','low','set','close','back']){
        const {pose}=window.AmrArt.bench(id,kind), {cells,timing}=clips.get(pose);
        assert.equal(cells.length,timing.length,pose);
        // He points at what is as high as his finger, and shows the rest.
        if(kind==='point') assert.equal(pose.startsWith('bench-point-'),apart(id) && meets(id,'p'),pose);
        if(plain(id,kind)){
            // He holds these props, stands on them, or his hand would end in
            // the empty air above them. So he uses them as drawn.
            assert.ok(cells.every(cell=>cell.file==='tools/'+id),pose);
            continue;
        }
        beside++;
        assert.ok(cells.every(cell=>cell.beside===id && cell.propUrl),pose);
        const steps=path(pose);
        assert.match(steps[0],kind==='back' ? /^step-back3$/ : /^to-work[25]$/,pose);
        assert.match(steps.at(-1),kind==='back' ? /^step-back3$/ : /^to-work[12]$/,pose);
        // He never walks to the prop and away again within one gesture.
        const places=cells.map(cell=>window.AmrProps.shift(id,cell.file));
        assert.ok(Math.max(...places)-Math.min(...places)<=64,pose+' '+[...new Set(places)]);
    }
    assert.ok(beside>900,String(beside));
    // A tall prop can be used at any height, a low one only from above his knees.
    assert.ok(['p','w','h','l'].every(spot=>meets('zombieroom',spot)) && ['p','w','h'].every(spot=>!meets('roi',spot)) && meets('roi','l'));
});

test('picked up at a tool he leaves the prop behind, however hard he is pulled',()=>{
    const {settle,local}=app().art, sprite={};
    settle(sprite,'tool-roi');
    assert.ok(local(sprite,'glance-up').cells.every(cell=>cell.beside==='roi'));
    for(const pose of ['lifted','light-lifted','held','drag-left','steady-swing-left','dangle-right','light-fall','fall-end','touch-down','strong-fly-right','strong-land'])
        assert.ok(local(sprite,pose).cells.every(cell=>!cell.beside),pose);
});

test('waiting and looking around are the standing figure, whatever name asks for it',()=>{
    const {clips,frames}=app().art;
    const ways=['up-left','up','up-right','left','center','right','down-left','down','down-right'];
    const poses=['living','at-rest','idle','blink',...['gaze-','notice-','scan-'].flatMap(name=>ways.map(way=>name+way)),
        'look-up-left','look-up-right','look-down-left','look-down-right'];
    for(const pose of poses){
        const [cell]=clips.get(pose).cells;
        assert.equal(cell.atlas,'studio-rig',pose);
        if(pose!=='living') assert.ok(frames.has('film-'+cell.like),pose+' has a picture for the gallery');
    }
});

test('he speaks with his hands, and the words move his mouth in every drawing',()=>{
    const window=app(), {clips}=window.art, {cells,loop}=clips.get('speaking');
    assert.equal(loop,0);
    assert.ok(cells.every(cell=>cell.file==='motion/talk'));
    assert.ok(new Set(cells.map(cell=>cell.index)).size>=6);
    // A canvas that records what is painted on it.
    const log=[], sheets=[];
    const canvas=(width=384,height=512)=>({width,height,getContext(){return {
        clearRect:(...box)=>log.push(['clear',...box]), drawImage:(image,...at)=>log.push([image,...at])};}});
    let now=0;
    const win={performance:{now:()=>now},AmrArt:{paint(){}}};
    const env={window:win,document:{hidden:false,createElement:()=>canvas()},matchMedia:()=>({matches:false}),
        setTimeout:()=>1,clearTimeout(){},Image:class {constructor(){sheets.push(this);this.naturalWidth=456;}}};
    runInNewContext(source('character'),env);
    const sprite={isConnected:true,dataset:{pose:'speaking'},classList:{},appendChild(){}};
    const surface={canvas:canvas()};
    win.AmrCharacter.speak(sprite,true,'Boom, you see a new home for the money.');
    const mouths=new Set();
    for(const cell of cells){
        win.AmrCharacter.draw(sprite,cell,'speaking',clips.get('speaking'),0,false,surface);
        for(const until=now+900;now<until;now+=30){
            log.length=0;
            win.AmrCharacter.speechEvent(sprite,'resume');
            // The clean face first, then one mouth of the sheet over it.
            assert.equal(log[0][0],'clear');
            assert.equal(log.length,3);
            const [sheet,x,y,w,h,left,top]=log[2];
            assert.equal(sheet,sheets[0]);
            assert.ok(x%76===0 && x<456 && y===0 && w===76 && h===52);
            assert.ok(Math.abs(left+38-192)<4 && Math.abs(top+26-144)<4,'on his lips');
            mouths.add(x/76);
        }
    }
    assert.equal(sheets.length,1);
    assert.match(sheets[0].src,/\/motion\/lips\.webp\?v=/);
    assert.ok(mouths.size>=5,'mouths '+[...mouths]);
    const bytes=readFileSync(join(root,'assets/companion/motion/lips.webp'));
    assert.deepEqual([bytes.readUIntLE(24,3)+1,bytes.readUIntLE(27,3)+1],[456,52]);
});

test('Book 2 plays only finished drawings',()=>{
    const code=readFileSync(join(root,'human-ai/amr-figure.js'),'utf8');
    assert.doesNotMatch(code,/amr-279|clip\('(?!motion\/|tools\/)/);
    assert.match(code,/'gyro-twist': clip\('motion\/startle'/);
});
