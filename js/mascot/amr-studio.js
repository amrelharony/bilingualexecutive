/* Hand-keyed performances. Each scene is loaded on demand. */
(() => {
    'use strict';
    const takes = {
        'debt-light':['burden10','00',[540,1040],1],
        'debt-medium':['burden10','011',[320,580,945],2],
        'debt-pack':['burden10','01212',[380,350,820,360,920],4],
        'lighten-load':['burden10','213',[550,405,1150],2],
        'filing-day':['burden10','457',[520,740,1370],2],
        'inspect-roi':['curiosity10','01232',[340,350,830,690,750],2],
        'repair-chart':['curiosity10','0122310',[420,340,390,430,430,420,840],6],
        'business-view':['curiosity10','01230',[410,325,520,540,1000],0],
        'technology-view':['curiosity10','44444',[180,250,310,310,1300],4],
        'review-yesterday':['curiosity10','03123',[470,610,340,690,630],3],
        'review-day':['curiosity10','13210',[320,470,630,380,1010],4],
        'inside-laptop':['curiosity10','456767',[520,430,640,470,360,810],3],
        'graduate-ten':['summit10','0123',[420,425,815,1650],3],
        'climb-progress':['summit10','4567',[380,340,415,1130],3],
        'walk-across':['transfer10','0123',[150,132,150,132],0,0],
        'arrive-work':['transfer10','0147',[180,150,720,840],3],
        'remote-present':['transfer10','5656',[460,550,400,1150],1],
        'head-home':['transfer10','7401',[820,500,175,175],0],
        'navy-suit':['outfits10','01230',[305,620,620,840,1400],0],
        'camel-suit':['outfits10','45674',[305,620,620,840,1400],0],
        'make-chair':['atelier10','01123',[580,200,185,690,1530],4],
        'make-umbrella':['atelier10','4567',[490,465,610,1300],3]
    };
    const performances=['living','welcome-in','poked','follow-field','count-steps','squint'];
    const runs=['run-right','run-left'];
    // Waiting is standing. These names draw the same figure as 'living'.
    const waiting=['at-rest','idle','blink'];
    // Where he looks for a while: across, up or down, each from -1 to 1. A long
    // look comes back once. The names are shared with the older drawings, and
    // the last column is the finished drawing that stands for it in a list.
    const looks={};
    for (const [way,x,y,like] of [['up-left',-.62,-.62,'look-up-left-6'],['up',0,-.86,'look-straight-up-5'],['up-right',.62,-.62,'look-up-right-6'],
        ['left',-.74,0,'look-left-5'],['center',0,0,'breathe-1'],['right',.74,0,'look-right-5'],
        ['down-left',-.56,.7,'follow-slider-2'],['down',0,.84,'look-up-down-7'],['down-right',.56,.7,'follow-slider-6']]) {
        for (const name of ['gaze-','notice-','scan-']) looks[name+way]={x,y,like,twice:name==='scan-'};
        if (x && y) looks['look-'+way]={x,y,like};
    }
    function install(register,frames,clips) {
        for (const sheet of new Set(Object.values(takes).map(t=>t[0]))) {
            register('studio-'+sheet,Array.from({length:8},(_,i)=>sheet+'_'+i),4,'executive/'+sheet);
        }
        // The trolley and the open canopy need their own gutters.
        frames.get('burden10_5').position='31.25% 100%';
        frames.get('atelier10_7').position='100% 96.5%';
        for (const [id,[sheet,order,timing,still,loop=-1]] of Object.entries(takes)) {
            const cells=[...order].map(n=>frames.get(sheet+'_'+n));
            clips.set(id,{cells,timing,still,loop,mirror:false});
        }
        for (const id of [...performances,...waiting,...Object.keys(looks)]) {
            const cell={frame:id,atlas:'studio-rig',url:new URL(window.AmrStand?.sheet || 'assets/companion/motion/stand.webp',document.baseURI).href,
                size:'266.6667% 137.5%',position:'0% 0%',like:looks[id]?.like || waiting.includes(id) && 'breathe-1'};
            clips.set(id,{cells:[cell],timing:[looks[id]?.twice ? 1700 : 1],still:0,loop:-1});
        }
        const cells=Array.from({length:8},(_,index)=>({
            frame:'run-'+index,atlas:'studio-run',file:'run',index,cols:4,
            url:new URL('assets/amr-run.webp?v=next-2',document.baseURI).href,
            size:'400% 200%',position:(index%4*100/3)+'% '+(index<4?'0':'100')+'%'
        }));
        for(const id of runs) clips.set(id,{cells,timing:[83,69,70,81,83,69,70,81],still:2,loop:0,mirror:id==='run-left'});
    }

    // The standing figure is drawn by amr-stand.js. This part decides where
    // he looks and stops the drawing while he can't be seen.
    const actors=new Map();
    const frozen=new WeakMap();
    const posture=new WeakMap();
    const clamp=n=>Math.min(1,Math.max(-1,n));
    // Beside an open chat he is turned to it. He follows the pointer there and
    // now and then looks back at the reader, never away from the chat or up.
    const homes={right:[.5,.08],left:[-.5,.08],below:[0,.62]};
    const toward=(value,home)=>home ? Math.sign(home)*Math.max(0,value*Math.sign(home)) : value;
    let target, clock=0, image;
    function point(e) {
        if (e.type==='focusin') {
            const r=e.target.getBoundingClientRect();
            target={x:r.left+r.width/2,y:r.top+r.height/2,until:performance.now()+2500};
        } else target={x:e.clientX,y:e.clientY,until:performance.now()+1700};
    }
    function aim(s,now,t,count) {
        if (s.look) {
            const {x,y,twice}=s.look, there=s.still || !twice || t<.6 || t>.9 && t<1.4;
            turn(s,now,there ? x : 0,there ? y : 0);
            return;
        }
        if (s.still) return;
        const follow=target && target.until>now;
        const focused=s.pose==='follow-field' && follow;
        // AmrStage already smooths each joint and pauses during scrolling.
        // Missing axes are at rest. A fresh pointer mustn't bypass those
        // decisions while the motion controller is waiting for its first turn.
        if (s.tracking && window.AmrStage && !focused && !count) {
            const axis=key=>clamp(+s.tracking.style.getPropertyValue('--amr-'+key)||0);
            s.eyeX=axis('eyes-x'); s.eyeY=axis('eyes-y');
            s.headX=axis('head-x'); s.headY=axis('head-y');
            s.bodyX=axis('shoulders-x'); s.bodyY=axis('shoulders-y');
            return;
        }
        // Gallery previews, counting and a deliberate glance at a field
        // have their own targets. Keep the delay stable on slower phones.
        const lean=clamp(parseFloat(s.host?.style.getPropertyValue('--amr-lean'))/10 || 0);
        const r=follow && !count && s.canvas.getBoundingClientRect();
        const x=count ? -.65+count*.15 : r ? clamp((target.x-r.left-r.width/2)/Math.max(90,r.width*1.8)) : lean;
        const y=count ? .82 : r ? clamp((target.y-r.top-r.height*.21)/Math.max(95,r.height)) : 0;
        if (s.home && !count) {
            const [homeX,homeY]=s.home;
            // The pointer moves his eyes a little around the chat.
            turn(s,now,r && homeX ? homeX+.3*toward(x-homeX,homeX) : homeX+(homeX ? 0 : .5*x),homeY+(r ? .3*Math.max(0,y) : 0));
            return;
        }
        turn(s,now,x,y);
    }
    // The eyes go first, then the head, then the shoulders.
    function turn(s,now,x,y) {
        const dt=s.still ? Infinity : Math.min(125,now-s.last);
        const eyes=1-Math.exp(-dt/32),head=1-Math.exp(-dt/80),body=1-Math.exp(-dt/140);
        s.eyeX+=(x-s.eyeX)*eyes; s.eyeY+=(y-s.eyeY)*eyes;
        s.headX+=(s.eyeX-s.headX)*head; s.headY+=(s.eyeY-s.headY)*head;
        s.bodyX+=(s.headX-s.bodyX)*body; s.bodyY+=(s.headY-s.bodyY)*body;
    }
    function render(s,now) {
        const t=s.still ? 0 : (now-s.start)/1000;
        aim(s,now,t,s.pose==='count-steps' ? Math.min(3,Math.floor(t/.61)+1) : 0);
        if (s.still || s.pose!=='living' || !s.tracking?.hasAttribute('data-amr-contact')) s.contactAt=null;
        else s.contactAt??=now;
        window.AmrStand.render(s,now,image);
    }
    function tick(now) {
        clock=0;
        if (document.hidden) return;
        let any=false;
        for (const [sprite,s] of actors) {
            if (!sprite.isConnected) {clear(sprite);continue;}
            if (!s.visible || !image.naturalWidth) continue;
            if (now-s.last>=(window.AmrBehavior?.economy?.() ? 74 : 31)) {
                render(s,now);sprite.dataset.rig='active';s.last=now;
            }
            any=true;
        }
        if(any) start();
    }
    function start() {if (!clock && actors.size) clock=requestAnimationFrame(tick);}
    let observer;
    function clear(sprite,replacing=false) {
        const s=actors.get(sprite);
        if (s) {
            observer.unobserve(sprite);actors.delete(sprite);
            frozen.set(sprite,s.canvas);posture.set(sprite,s);
        }
        // Hold the last correct pose during slow or offline atlas changes.
        if (!replacing && frozen.has(sprite)) {
            frozen.get(sprite).remove();frozen.delete(sprite);delete sprite.dataset.rig;
        }
        if (!s) return;
        if (!actors.size) {
            for(const name of ['pointermove','pointerdown','focusin']) document.removeEventListener(name,point,true);
            document.removeEventListener('visibilitychange',start);target=null;
        }
    }
    function draw(sprite,cell,pose,still,source,prop) {
        clear(sprite);
        if (cell.atlas!=='studio-rig' || !source?.naturalWidth || !window.AmrStand) return;
        still=still || !!navigator.connection?.saveData;
        image=source;
        if (!observer) {
            observer=new IntersectionObserver(entries=>{
                for(const item of entries) {
                    const s=actors.get(item.target);
                    if (s) s.visible=item.isIntersecting;
                }
                start();
            });
        }
        const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
        if(!g)return;
        const resolution=window.AmrBehavior?.economy?.() && sprite.clientHeight<=155 ? 1 : 2;
        canvas.width=192*resolution;canvas.height=256*resolution;canvas.setAttribute('aria-hidden','true');
        canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
        if (!still && !actors.size) {
            for(const name of ['pointermove','pointerdown','focusin']) document.addEventListener(name,point,{passive:true,capture:true});
            document.addEventListener('visibilitychange',start);
        }
        sprite.appendChild(canvas);
        const tracking=sprite.closest('.amr-page-figure');
        const startTime=performance.now();
        const home=homes[sprite.closest('[data-amr-beside]')?.dataset.amrBeside];
        const state={canvas,home,pose:cell.beside || waiting.includes(pose) ? 'living' : pose,look:!cell.beside && looks[pose],g,tracking,beside:cell.beside,prop,host:sprite.closest('.amr-figure'),still,eyeX:home?.[0] || 0,eyeY:home?.[1] || 0,headX:home?.[0] || 0,headY:home?.[1] || 0,bodyX:home?.[0] || 0,bodyY:0,
            last:startTime-31,start:startTime,visible:false};
        const before=posture.get(sprite);
        if (!still && before) window.AmrStand.inherit(state,before);
        if (!still && pose==='follow-field' && document.activeElement) point({type:'focusin',target:document.activeElement});
        render(state,state.start);
        sprite.dataset.rig=still?'still':'active';
        if (still) {frozen.set(sprite,canvas);return;}
        actors.set(sprite,state);
        observer.observe(sprite);
    }
    // Normalize only the geometry of this sketch. Look for a seat with two
    // legs and a back, or a canopy with a single central handle.
    function recognize(lines) {
        const points=lines.flat();
        if (points.length<5 || points.length>4096) return;
        const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
        const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
        if (w<20 || h<22) return;
        const samples=[];
        for(const stroke of lines) for(let i=1;i<stroke.length;i++) {
            const a=stroke[i-1],b=stroke[i];
            const n=Math.max(1,Math.ceil(Math.hypot((a.x-b.x)/w,(a.y-b.y)/h)*25));
            for(let j=0;j<=n;j++) samples.push([(a.x+(b.x-a.x)*j/n-x)/w,(a.y+(b.y-a.y)*j/n-y)/h]);
        }
        const near=(lo,hi,top,bottom)=>samples.some(([u,v])=>u>=lo&&u<=hi&&v>=top&&v<=bottom);
        const ends=near(0,.3,.72,1)&&near(.7,1,.72,1);
        if (ends && near(.32,.68,.25,.75) && (near(0,.29,0,.2)||near(.71,1,0,.2))) return 'chair';
        if (near(.23,.77,0,.18)&&near(.26,.74,.7,1)&&near(0,.2,.12,.63)&&near(.8,1,.12,.63)&&!ends) return 'umbrella';
    }
    window.AmrStudio=Object.freeze({install,draw,clear,recognize,ids:[...performances,...runs,...Object.keys(takes)]});
})();
