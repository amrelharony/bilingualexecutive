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
        runInNewContext(source(file).replace('window.AmrArt = {','window.art={clips,frames,portraitName,finished};window.AmrArt = {'),env,{filename:file});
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
    const scenes=['season-winter','season-weekend','season-summer','season-school','weather-cloud','weather-fog','weather-wind','weather-dust',
        'weather-scorch','weather-downpour','holiday-christmas','holiday-newYearEve','holiday-valentine','story-dino','story-ahwa','device-dark','skid-left'];
    for(const pose of scenes) for(const name of [pose,'encore-'+pose].filter(name=>clips.has(name))) for(const cell of clips.get(name).cells){
        const drawing=portraitName(name,cell);
        assert.ok(whole(drawing),name+' would show '+drawing);
        // The list in the chat shows the same drawing.
        const file=/amr-279\/(poses\/[\w-]+\.webp)"\) 50% 50%/.exec(poster(drawing))[1];
        assert.ok(readFileSync(join(root,'assets/amr-279',file)).length>1000);
    }
    assert.equal(poster('rest'),'');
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
