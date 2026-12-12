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
        for (const id of performances) {
            const cell={frame:id,atlas:'studio-rig',url:new URL('assets/rig10.webp?v=ten-1',document.baseURI).href,
                size:'88.8889% 100%',position:'50% 50%'};
            clips.set(id,{cells:[cell],timing:[1],still:0,loop:-1});
        }
        const cells=Array.from({length:8},(_,index)=>({
            frame:'run-'+index,atlas:'studio-run',file:'run',index,cols:4,
            url:new URL('assets/amr-run.webp?v=next-1',document.baseURI).href,
            size:'400% 200%',position:(index%4*100/3)+'% '+(index<4?'0':'100')+'%'
        }));
        for(const id of runs) clips.set(id,{cells,timing:[83,69,70,81,83,69,70,81],still:2,loop:0,mirror:id==='run-left'});
    }

    // Source coordinates in a 1024 × 1536 bind pose. Angles are inherited at
    // the hip, shoulder, elbow, wrist and knuckle. Keep each shoe planted.
    const actors=new Map();
    const frozen=new WeakMap();
    const clamp=n=>Math.min(1,Math.max(-1,n));
    let target, clock=0, image;
    function point(e) {
        if (e.type==='focusin') {
            const r=e.target.getBoundingClientRect();
            target={x:r.left+r.width/2,y:r.top+r.height/2,until:performance.now()+2500};
        } else target={x:e.clientX,y:e.clientY,until:performance.now()+1700};
    }
    function render(s,now) {
        const {g,canvas,pose}=s;
        const t=s.still?0:(now-s.start)/1000;
        const counting=pose==='count-steps';
        const count= Math.min(3, Math.floor(t/.61)+1);
        const pulse=counting&&!s.still&&t<1.83?Math.sin(t%.61*Math.PI/.61):0;
        const study=pose==='squint' || pose==='follow-field';
        const narrow=study ? (s.still ? .7 : Math.sin(Math.min(1,t/1.62)*Math.PI)) : 0;
        const follow=!s.still && target && target.until>now;
        const r=follow && canvas.getBoundingClientRect();
        // The page can start tracking before the first sprite is loaded.
        const eye=axis=>s.tracking?.style.getPropertyValue('--amr-eyes-'+axis);
        const focused=pose==='follow-field' && follow;
        const side=s.still?0:counting?-.65+count*.15:eye('x')&&!focused?clamp(+eye('x')):follow?clamp((target.x-r.left-r.width/2)/Math.max(90,r.width*1.8)):Math.sin(t*1.15)*.25;
        const up=s.still?0:counting ? .82 : eye('y')&&!focused?clamp(+eye('y')):follow?clamp((target.y-r.top-r.height*.21)/Math.max(95,r.height)):Math.cos(t*2)*.12;
        const startled=pose==='poked'?Math.sin(Math.min(1,t*1.9)*Math.PI):0;
        const welcome=pose==='welcome-in'?Math.sin(Math.min(t*.48,1)*Math.PI):0;
        s.x+=(side-s.x)*.29; s.y+=(up-s.y)*.29;
        const breath=Math.sin(t*2.1), sway=Math.sin(t*1.28);
        const shift=4*sway+4*s.x, lift=3*breath+startled*4;
        g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,canvas.width,canvas.height);
        g.setTransform(1/3,0,0,1/3,64/3,0);
        function pivot(x,y,angle,paint) {
            g.save();g.translate(x,y);g.rotate(angle);g.translate(-x,-y);paint();g.restore();
        }
        function cut(points) {
            g.save();g.beginPath();
            for(let i=0;i<points.length;i+=2) g.lineTo(points[i],points[i+1]);
            g.closePath();g.clip();g.drawImage(image,0,0,1024,1536);g.restore();
        }
        // All joints are specified in the original bind pose. Project them
        // onto the same belt, ankle and sole heights as the standing master.
        const master=window.AmrProportions?.master;
        // The bind pose has a 50-unit head. Its pivots sit just above the
        // visible belt and cuffs. All other performances share these anchors.
        const belt=master?(master.waist-2)*6:930,ankle=master?(master.ankle-1)*6:1368;
        const head=(master?.temple||62)/50;
        for (const sign of [-1,1]) {
            const left=sign<0, centre=left?408:612;
            const edge=left?314:704;
            const thigh=left?[314,892,464,891,469,850,522,850,514,921,474,1150,314,1150]:
                [504,850,557,850,563,891,704,892,704,1150,550,1150,511,921];
            g.save();g.translate(512,ankle);g.scale(1.09,(ankle-belt)/601);g.translate(-512,-1400);
            pivot(centre,1410,shift/615,()=>{
                cut([edge,1134,512,1134,512,1413,edge,1413]);
                pivot(centre,1140,-.006*breath*sign,()=>cut(thigh));
            });
            g.restore();
            g.save();g.translate(512,ankle);g.scale(1.09,1.06);g.translate(-512,-1400);
            cut([512,1400,edge,1400,left?251:770,1536,512,1536]);
            g.restore();
        }
        g.save();g.translate(512,belt);g.scale(1.09,1.05);g.translate(-512+shift,-799-lift);
        pivot(510,799,.008*sway+.013*s.x,()=>{
            // Backing at the collar keeps the neck continuous on a head turn.
            cut([435,413,587,413,625,453,705,479,659,625,678,711,601,711,583,902,
                445,902,425,711,347,711,365,620,319,479,406,448]);
            for (const sign of [-1,1]) {
                const left=sign<0, shoulder=left?350:674, elbow=left?258:766;
                // Jacket tails lag the torso. Keep an overlap across the waist
                // and the button placket so that no seam opens as he turns.
                const hem=s.still?0:sign*(.013*Math.sin(2.1*t-sign*.32)+.033*startled+.017*welcome)+s.x*.012;
                pivot(left?460:563,700,hem,()=>cut(left?
                    [349,696,459,696,453,901,310,901]:[571,696,677,696,716,901,572,901]));
                const reach=counting&&left?-.08+.085*pulse:-.20+sign*s.x*.042+.21*welcome+.026*breath+.12*startled;
                pivot(shoulder,541,-sign*reach,()=>{
                    cut(left?[336,470,353,478,367,616,290,713,209,639]:[688,470,671,478,657,616,734,713,815,639]);
                    pivot(elbow,654,sign*(.095*welcome+.045*breath+.028),()=>{
                        cut(left?[214,623,296,702,201,832,132,793]:[810,623,728,702,823,832,892,793]);
                        // Work in hand-local coordinates to mirror the digit pivots.
                        g.save();
                        if (!left) {g.translate(1024,0);g.scale(-1,1);}
                        pivot(166,803,sign*.044*sway-.08*welcome,()=>{
                            const hand=points=>cut(left?points:points.map((n,i)=>i%2?n:1024-n));
                            if (!left) {g.translate(1024,0);g.scale(-1,1);}
                            hand([121,792,147,784,192,812,174,891,147,898,95,879,92,854,43,842,46,809]);
                            const digits=[[100,861,45,900,61,920,118,874],[115,871,62,931,87,947,135,881],
                                [131,881,91,946,117,953,149,886],[145,884,125,944,152,949,164,887]];
                            digits.forEach(([x,y,...rest],i)=>pivot(left?x:1024-x,y,sign*(.018*Math.sin(t*3+i)+.028*welcome+
                                (left&&i===count-1 ? .052*pulse : 0)),
                                ()=>hand([x-3,y-4,...rest,x+18,y-4])));
                        });
                        g.restore();
                    });
                });
            }
            g.save();g.translate(6*s.x,4*s.y);
            // A single uniform scale at the neck keeps the eyes, smile and
            // hair together through turns. The collar stays on the jacket.
            g.translate(516,416);g.scale(head/1.09,head/1.05);g.translate(-516,-416);
            pivot(516,416,.07*s.x-.046*startled,()=>{
                cut([312,0,699,0,699,383,594,405,576,446,452,446,431,390,312,380]);
                const blink=(t+2.36)%4.17<.14 || t%11.5>11.35;
                for (const [x,y] of [[458,243],[577,236]]) {
                    // Eyelid, pupil and brow respond at different rates.
                    if (blink) {
                        g.fillStyle='#bb7755';g.beginPath();g.ellipse(x,y,26,10,-.05,0,Math.PI*2);g.fill();
                        g.strokeStyle='#512a20';g.lineWidth=3;g.beginPath();g.moveTo(x-23,y);
                        g.quadraticCurveTo(x,y+9,x+23,y-1);g.stroke();
                    } else {
                        g.drawImage(image,x-12,y-9,24,17,x-12+5*side,y-9+2*up,24,17);
                    }
                    if (narrow>.05 && !blink) {
                        const h=7*narrow;
                        g.save();g.beginPath();g.ellipse(x,y,40,17,-.05,0,Math.PI*2);g.clip();
                        g.drawImage(image,x-41,y-18,82,10,x-41,y-18,82,10+h);
                        g.drawImage(image,x-41,y-8,82,17,x-41,y-8+h,82,17-h*1.5);
                        g.drawImage(image,x-41,y+9,82,10,x-41,y+9-h*.5,82,10+h*.5);
                        g.restore();
                    }
                    const rise=Math.max(0,-5*s.y)+startled*10+welcome*4-narrow*(x<500?5:-4);
                    if (Math.abs(rise)>1) {
                        // Fill the old brow with the surrounding skin as it lifts.
                        const d=Math.min(8,rise);
                        g.save();g.beginPath();g.ellipse(x,y-38,51,31,0,0,Math.PI*2);g.clip();
                        g.drawImage(image,x-52,y-70,104,26,x-52,y-70,104,26-d);
                        g.drawImage(image,x-52,y-44,104,23,x-52,y-44-d,104,23);
                        g.drawImage(image,x-52,y-21,104,14,x-52,y-21-d,104,14+d);
                        g.restore();
                    }
                }
            });g.restore();
        });
        g.restore();
        if(counting){
            g.lineWidth=6;g.strokeStyle='#fff5cd';g.textAlign='center';g.textBaseline='middle';g.font='bold 70px system-ui';
            for(let n=1;n<=(s.still?3:count);n++){
                const x=76,y=290+(n-1)*128-(n===count?10*pulse:0);
                g.fillStyle='#114b3e';g.beginPath();g.arc(x,y,55,0,Math.PI*2);g.fill();g.stroke();
                g.fillStyle='#fff1ba';g.fillText(String(n),x,y);
            }
        }
    }
    function tick(now) {
        clock=0;
        if (document.hidden) return;
        let any=false;
        for (const [sprite,s] of actors) {
            if (!sprite.isConnected) {clear(sprite);continue;}
            if (!s.visible || !image.naturalWidth) continue;
            if (now-s.last>=40) {render(s,now);sprite.dataset.rig='active';s.last=now;}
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
            frozen.set(sprite,s.canvas);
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
    function draw(sprite,cell,pose,still,source) {
        clear(sprite);
        if (cell.atlas!=='studio-rig' || !source?.naturalWidth) return;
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
        canvas.width=384;canvas.height=512;canvas.setAttribute('aria-hidden','true');
        canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
        if (!still && !actors.size) {
            for(const name of ['pointermove','pointerdown','focusin']) document.addEventListener(name,point,{passive:true,capture:true});
            document.addEventListener('visibilitychange',start);
        }
        sprite.appendChild(canvas);
        const tracking=sprite.closest('.amr-page-figure');
        const state={canvas,pose,g,tracking,still,x:0,y:0,last:-100,start:performance.now(),visible:false};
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
