/* The Toolkit's registered drawings and timing, driven by the book's existing director.
   Only AmrArt owns the playback clock. No second floating button or idle timer. */
(() => {
    'use strict';
    const data = window.AmrAgileSheets;
    if (!data) return;
    const setting = 'amr-appearance-v1';
    let appearance = window.safeStorage?.get(setting) === 'executive' ? 'executive' : 'agile';
    const source = name => new URL('assets/agile-amr/' + data.files[name], document.baseURI).href;
    const cache = new Map(), cells = new Map(), layers = new WeakMap();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const calm = () => reduced.matches || ['quiet','professional'].includes(window.AmrLife?.mode);
    const scenes = data.gallery.map(([id,label,group,n]) => Object.freeze({
        id,label,group,thumbnail:'url("' + source('thumbs') + '") ' + n%16*100/15 + '% ' +
            Math.floor(n/16)*100/8 + '% / 1600% 900% no-repeat'
    }));
    const gallery = new Set(scenes.map(s=>s.id));
    const aliases = {
        'at-rest':'idle', living:'idle', forge:'idle', radar:'idle', sims:'idle', academy:'idle',
        book:'idle', greet:'wave', welcome:'wave', 'welcome-back':'wave', reading:'scene.reading', 'listen-close':'hold.watching',
        'high-five-ready':'hold.highFive','high-five':'highFive', poked:'poke', pat:'patLeft',
        'pat-right':'patRight', 'pat-left':'patLeft', listen:'bashful', curious:'lookAround',
        'curious-return':'lookAround', 'double-take':'startle', 'look-around':'lookAround',
        doze:'hold.dozing', sleepy:'yawn', 'spreadsheet-nap':'hold.dozing', 'lost-papers':'dizzy',
        'drag-left':'swing-left', 'drag-right':'swing-right', 'little-book':'scene.reading',
        'catch-pointer':'peekFound', 'feel-impressed-2':'happy', peek:'peekFound', 'sit-down':'hold.sitting', 'stand-up':'standUp',
        'fly-left':'hold.flying', 'fly-right':'hold.flying', fall:'hold.falling',
        'balance-left':'hold.tipLeft', 'balance-right':'hold.tipRight', 'lean-in':'hold.watching',
        'jacket-left':'hold.wind', 'jacket-right':'hold.wind', brace:'hold.whoa',
        recover:'steady', 'shake-off':'steady', straighten:'steady', 'peek-hide':'hold.peekHide',
        'peek-found':'peekFound', 'turn-around':'lookAround', 'thumbs-up':'thumbsUp',
        thinking:'scene.sticky.think', bookmark:'scene.reading', 'save-place':'scene.reading',
        'edge-seat':'hold.sitting', 'side-rest':'hold.sitting', 'corner-peek':'peekFound',
        coffee:'scene.coffee', lunch:'scene.koshary', 'coffee-break':'scene.coffee', 'lunch-break':'scene.koshary', 'take-bite':'scene.koshary',
        'warm-hands':'scene.cold',
        'weather-clear':'scene.sun', 'weather-hot':'scene.heat', 'weather-snow':'scene.snow',
        'weather-cold':'scene.cold', 'weather-cloud':'scene.grey', 'weather-clearNight':'scene.stars.scope',
        'weather-wind':'scene.wind', 'weather-rain':'scene.rain', 'weather-drizzle':'scene.rain.feel',
        'weather-dust':'scene.dust', 'weather-storm':'scene.storm',
        'time-morning':'scene.coffee', 'time-midday':'scene.koshary', 'time-evening':'scene.evening',
        'time-night':'scene.reading.doze', 'holiday-ramadan':'scene.fanous', 'holiday-newYear':'scene.newyear',
        'holiday-eidFitr':'scene.kahk', 'holiday-eidAdha':'scene.adha', 'holiday-mawlid':'scene.mawlid',
        'holiday-shamElNessim':'scene.eggs', 'holiday-mothersDay':'scene.flowers',
        'holiday-earthDay':'scene.green', 'holiday-labourDay':'scene.work', 'holiday-halloween':'scene.spooky',
        'holiday-egyptNational':'scene.flag'
    };
    // Original base sheet. The final three idle cells are the quick blink.
    const basic = {
        idle: [0,[1400,1000,1000,120,240,240],0,0],
        wave: [24,[167,166,167,167,166,167],-1,1,4],
        waiting: [48,[167,166,167,167,166,167],-1,3],
        jumping: [32,[125,125,125,125,125],-1,2],
        review: [64,[200,200,200,200,200,200],-1,4]
    };
    const fixed = {rest:'base/0',lifted:'lifted/0','swing-left':'lifted/1','swing-right':'lifted/2',
        speaking:'talk/0', 'face-soft':'faces/4'};
    const directions = ['up','up-right','right','down-right','down','down-left','left','up-left'];
    function cell(ref) {
        if (!cells.has(ref)) {
            const [pack, index] = ref.split('/');
            cells.set(ref, {agile:true, url:source(pack), frame:'agile-'+pack+'-'+index,
                atlas:'agile-'+pack, base:pack==='base', index:Number(index)});
        }
        return cells.get(ref);
    }
    function clip(key) {
        if (cache.has(key)) return cache.get(key);
        let rows, loop=-1, still=0;
        if (Object.hasOwn(basic,key)) {
            const [start,timing,repeat,freeze,count=timing.length]=basic[key];
            rows=timing.map((ms,i)=>['base/'+(start+i%count),ms]);
            loop=repeat; still=freeze;
        } else if (Object.hasOwn(fixed,key)) rows=[[fixed[key],450]];
        else if (/^look-(?:[0-9]|1[0-5])$/.test(key)) rows=[['base/'+(72+Number(key.slice(5))),350]];
        else if (key==='walk-left' || key==='walk-right') {
            const offset=key==='walk-right'?0:3;
            rows=[0,1,2,1].map(i=>['stroll/'+(offset+i),210]);
        } else if (Object.hasOwn(data.clips,key)) [rows,loop,still]=data.clips[key];
        else return;
        const track={cells:rows.map(([ref])=>cell(ref)),timing:rows.map(([,ms])=>ms),loop,still,
            agile:true, duration:rows.reduce((total,row)=>total+row[1],0)};
        cache.set(key,track);
        return track;
    }
    function resolve(sprite, pose, ambient) {
        if (typeof pose!=='string') return;
        const page=sprite.classList.contains('amr-page-sprite');
        if (!page && !sprite.closest('.amr-chat-avatar')) return;
        if (pose.startsWith('agile-scene:')) return clip('scene.'+pose.slice(12));
        if (appearance!=='agile') return;
        // Never swap the book's custom prop, outcome, or its skeleton mid-task.
        if (page && !/^(?:time|weather|holiday)-/.test(pose) && /^tool-/.test(window.AmrPose?.current?.pose || '')) return;
        const name=pose.replace(/^(?:light|steady|strong)-/,'').replace(/^encore-(?=(?:time|weather|holiday)-)/,'');
        if (name.startsWith('gaze-')) {
            const i=directions.indexOf(name.slice(5));
            return clip(i<0?'idle':'look-'+i*2);
        }
        if (name==='idle' || name==='living' || name==='at-rest' || /^(forge|radar|sims|academy|book)$/.test(name) ||
            (ambient && /^(time|weather|holiday)-/.test(name))) {
            return clip(calm()?'rest':'idle');
        }
        return clip(Object.hasOwn(aliases,name)?aliases[name]:name);
    }
    function clear(sprite) {
        const layer=layers.get(sprite);
        if (!layer) return;
        layer.canvas.remove();
        layers.delete(sprite);
        delete sprite.dataset.agile;
    }
    function drawFrame(layer,index,base) {
        const ctx=layer.context, h=base?208:224;
        ctx.clearRect(0,0,192,224);
        ctx.drawImage(layer.image,index%8*192,Math.floor(index/8)*h,192,h,0,224-h,192,h);
    }
    function draw(sprite, info, image, pose) {
        let layer=layers.get(sprite);
        if (!layer) {
            window.AmrSkeleton?.clear(sprite);
            window.AmrStudio?.clear(sprite);
            window.AmrProportions?.clear(sprite);
            const canvas=document.createElement('canvas');
            canvas.width=192; canvas.height=224;
            canvas.className='amr-agile-frame';
            canvas.setAttribute('aria-hidden','true');
            layer={canvas,context:canvas.getContext('2d'),image};
            if (!layer.context) return;
            layers.set(sprite,layer);
            sprite.append(canvas);
        }
        layer.image=image;
        if (pose==='speaking') { layer.started=performance.now();layer.last=-1; }
        sprite.style.backgroundImage='none';
        sprite.style.scale='';
        sprite.dataset.agile='true';
        sprite.dataset.atlas=info.atlas;
        sprite.dataset.frame=info.frame;
        sprite.dataset.pose=pose;
        delete sprite.dataset.phase;
        drawFrame(layer,info.index,info.base);
    }
    function speech(sprite,sample) {
        const layer=layers.get(sprite);
        if (!layer || sprite.dataset.pose!=='speaking') return false;
        // Six poses each have four mouth shapes. Keep the book's phoneme clock.
        const beat=Math.floor((performance.now()-layer.started)/1950)%6;
        const slot=beat*4+sample.shape;
        if (slot!==layer.last) drawFrame(layer,slot,false);
        layer.last=slot;
        layer.canvas.dataset.viseme=sample.mouth;
        sprite.dataset.prosody=sample.cue;
        return true;
    }
    // A tap during a personal scene carries it into chat. Never manufacture
    // a task completion, weather change, or tool result from a tap.
    const replies = {
        coffee:'coffee.yawn', koshary:'koshary.more', rain:'rain.under', snow:'snow.ball',
        stars:'stars.wish', fanous:'fanous.offer', flowers:'flowers.smell', green:'green.plant',
        evening:'evening.wave', ball:'ball.kick', reading:'reading.show'
    };
    function followUp(frame,pose) {
        const family=frame?.match(/^agile-([a-z]+)-/i)?.[1];
        if (appearance!=='agile' || !Object.hasOwn(replies,family) ||
            window.AmrScenes?.allowed?.(pose)===false) return;
        const key='scene.'+replies[family];
        return clip(key)?key:undefined;
    }
    function setAppearance(value) {
        if (!['agile','executive'].includes(value) || value===appearance) return;
        appearance=value;
        window.safeStorage?.set(setting,value);
        window.dispatchEvent(new Event('amr-appearance'));
    }
    function bearing(dx,dy,previous) {
        if (Math.hypot(dx,dy)<48) return 'center';
        const sector=(Math.atan2(dx,-dy)*8/Math.PI+16)%16;
        const prior=Number(previous?.slice(5));
        // Leave a small margin at a sector boundary to prevent flicker.
        if (previous?.startsWith('look-') && Math.abs((sector-prior+24)%16-8)<.63) return previous;
        return 'look-'+Math.round(sector)%16;
    }
    function contextScene(scene) {
        if (appearance!=='agile' || !scene?.pose || !Object.hasOwn(aliases,scene.pose) ||
            window.AmrScenes?.allowed?.(scene.pose)===false) return;
        // Keep the book illustration if its label describes a different prop.
        if (!/^(weather-(clearNight|cold|hot|snow|rain|drizzle|dust)|time-(midday|morning)|holiday-(ramadan|labourDay|eidFitr|shamElNessim|egyptNational))$/.test(scene.pose)) return;
        return scene.pose;
    }
    window.AmrAgile=Object.freeze({scenes:Object.freeze(scenes), get appearance(){return appearance;},
        setAppearance,resolve,draw,clear,speech,bearing,contextScene,followUp,
        greetingDuration:pose=>pose?.startsWith('scene.')?clip(pose)?.duration:0,
        duration:id=>gallery.has(id)?clip('scene.'+id)?.duration:0});
})();
