/* Measurements are in 192 × 256 stage units, even on the high resolution
   atlases. Keep the same reference for the gallery, page, tools and dialogs.
   Measurements don't require a device camera or live pose estimation. */
(() => {
    'use strict';
    const master = Object.freeze({temple:62,crown:8,waist:157,ankle:229,sole:249});
    // New drawings for poses with duplicate hands. Select them before preloading
    // the performance so the original pose can never flash during a transition.
    const redraw = {
        'amr-kit-05:2':0,'tool-actions/repairkit:0':0,'tool-actions/readiness:2':1,
        'tool-actions/vendor:2':2,'tool-actions/vendor:5':3,
        'tool-actions/batchgauge:3':5,'tool-actions/batchgauge:5':6,'tool-actions/ailockin:5':7
    };
    const gestures = {
        'tool-actions/repair:3':0,'tool-actions/repair:4':1,'tool-actions/agenticready:5':3,
        'tool-actions/mmr:5':4,'tool-actions/auditgame:2':5,'tool-actions/auditgame:5':6
    };
    function replacement(file,slot) {
        const key=file+':'+slot;
        if (Object.hasOwn(redraw,key)) return {file:'repairs',cols:4,rows:2,index:redraw[key]};
        if (Object.hasOwn(gestures,key)) {
            const index=gestures[key];
            // The crouching inspector extends 10px into the free gutter.
            return {file:'repairs-b',cols:4,rows:2,index,x:index===3?98.25:undefined};
        }
        if (key==='amr-kit-05:10'||key==='tool-actions/fintechplan:0')
            return {file:'tool-actions/fintechplan',cols:3,rows:2,index:1};
        // Keep the hand on the crate throughout the magnifier sweep.
        if (key==='tool-actions/batchgauge:2') return {file,cols:3,rows:2,index:0};
    }

    // Source temple width, belt, crown, sole, figure centre, horizontal
    // adjustment, clear left/right limits. Group by action, never by speed,
    // so identical stances don't pulsate as a prop or an eyebrow moves.
    const groups={
        'life/audit':   [57,162,8,251,93,3,31,157],
        'life/coach':   [58,152,9,250,92,5,0,160],
        'life/day':     [58,151,9,249,91,5,26,159],
        'life/desk':    [61,158,9,251,91,5,39,156],
        'life/errands': [56,146,8,250,92,5,4,156],
        'life/extras':  [57,146,12,247,92,4,42,172],
        'life/habits':  [62,156,9,250,93,3,35,162],
        'life/measures':[58,149,10,249,92,4,20,173],
        'life/physical':[56,147,8,247,92,3,2,178],
        'life/play':    [57,146,10,246,88,5,21,178],
        'life/reading': [62,167,10,251,88,7,32,164],
        'life/study':   [54,144,7,250,92,4,40,154],
        'life/suit':    [58,150,8,250,90,6,26,166],
        'life/surprise':[58,153,10,248,92,4,36,149],
        'life/weather': [57,146,10,249,94,1,0,192],
        'executive/atelier10':[52,136,8,238,78,5,13,170],
        'executive/burden10':[55,143,8,242,81,0,4,181],
        'executive/cairo':[59,155,8,250,94,1,26,168],
        'executive/controls':[54,146,11,247,105,-2,4,173],
        'executive/curiosity10':[62,158,10,249,93,3,25,166],
        'executive/efficiency':[55,137,8,245,79,0,24,181],
        'executive/keepsakes':[55,153,10,248,89,3,9,165],
        'executive/outfits10':[53,147,11,247,96,0,41,142],
        'executive/overtime':[58,150,10,248,91,2,1,183],
        'executive/perch':[52,144,9,245,90,1,21,156],
        'executive/practice':[55,150,10,249,89,5,36,159],
        'executive/strategy':[53,155,8,248,87,3,22,167],
        'executive/summit10':[55,150,5,246,91,1,8,176],
        'executive/transfer10':[56,141,10,235,92,3,24,168],
        'executive/vault':[55,134,11,233,61,0,7,180]
    };
    const second={
        'executive/atelier10':[52,134,8,240,80,4,8,164],
        'executive/burden10':[52,137,10,247,58,0,7,182],
        'executive/efficiency':[51,140,8,246,58,0,10,180],
        'executive/perch':[49,132,4,250,93,1,39,148],
        'executive/summit10':[51,142,11,246,70,0,23,178],
        'executive/transfer10':[56,142,9,248,90,3,34,177],
        'executive/vault':[54,142,10,250,70,1,22,158]
    };
    // The jaw and speech layers use the same coordinates. Their common
    // slight width correction is applied to the finished stack in CSS.
    const scenes={
        'listen':[62,159,8,248,116,-19,23,164],
        'time-morning':[62,168,9,248,97,0,36,155],
        'time-evening':[62,163,9,248,97,0,34,155],
        'time-dawn':[62,155,9,248,89,7,24,169],
        'holiday-copticChristmas':[62,162,9,248,88,7,32,158]
    };
    // Individual upright outliers only. A kneel, step, lift, jump or crouch
    // needs its own silhouette. Leave the face and the shoe size alone.
    const belts={
        adr:{4:167},aikillswitch:{3:172},aria:{3:173,4:171},bilingual90day:{4:168},
        blameidx:{2:171,3:175,4:164},charter:{3:166,5:166},datacontract:{5:168},
        datagov:{1:164,2:166,3:174,4:165,5:173},dumbpipecost:{3:174,4:166},
        escaperoom:{4:168},factsaudit:{5:166},featurefactory:{3:167},fintechattack:{4:167,5:167},
        flywheel:{3:168},gemba:{5:167},greenlight:{3:168},hiddenspread:{3:174,4:171,5:173},
        ias38:{1:167,2:165,3:176,4:170,5:166},invismap:{5:166},jargonbuilder:{5:167},
        kpi:{3:165},library:{3:172,4:168,5:168},memo:{4:167},piicarry:{3:166},
        policyencoder:{4:168},psysafety:{2:166},resistneg:{4:166,5:166},
        reskill:{1:168,2:169,3:177,4:172,5:169},scaleroadmap:{4:166},
        selfdrive:{2:166,3:168,4:175,5:166},silobreaker:{3:167},storyboard:{4:166},
        stratcompass:{5:167},threelevelai:{3:167},threephaseroadmap:{4:165},
        turnaround:{3:172,4:163},velvalue:{3:166},vsfunding:{3:167},zombieproj:{3:167}
    };
    // On drawings with enough space above the hair, raise the whole upper
    // body first. This keeps hands locked to props and preserves the face.
    const closeCrop = new Set(['bilingual90day:4','datagov:1','gemba:5','ias38:1','ias38:2',
        'ias38:3','ias38:4','ias38:5','resistneg:4','reskill:1','reskill:2','threephaseroadmap:4',
        'velvalue:3','zombieproj:3']);
    // Measured on the registered cells, with the rest, reaching, working,
    // presenting, approving and inspecting drawings side by side. The three
    // numbers are available lift above the hair, jacket take-up, and the
    // hip centre under the jacket (several hips are hidden behind a prop).
    // Never stretch faces or shoes. Walking and kneeling keep their bends.
    const standing={
        psysafety:{3:[15,3,184],4:[6,0,171]},
        shadow:{3:[11,4,178],4:[3,3,170]},
        maturity:{3:[5,8,176]},
        boardtriage:{0:[0,0,168],1:[0,0,168],2:[0,0,169],3:[3,8,178],4:[2,7,177]},
        geology:{3:[16,3,181],4:[6,0,169]},
        safetyplan:{3:[22,2,189,204],4:[13,0,178,194]},
        bioniceconomics:{3:[10,5,180],4:[1,3,172]},
        vsm:{1:[9,2,173],2:[7,5,176],3:[5,11,180],4:[3,11,179]},
        twoinbox:{1:[7,2,174],2:[7,5,175],3:[4,12,181],4:[2,11,178],5:[5,2,172]},
        vendor:{1:[4,3,171],3:[4,13,182],4:[3,8,175]},
        scaleroadmap:{3:[14,3,181]},
        adr:{3:[14,4,182]},
        jargonbuilder:{3:[16,2,182],4:[10,0,170]},
        fintechattack:{3:[20,0,181]},
        escaperoom:{3:[32,0,195,199],4:[14,0,175,188],5:[28,0,205,202]},
        bubblesim:{3:[2,10,178],4:[4,3,172]},
        gemba:{3:[2,12,183]},
        resistneg:{3:[16,5,185]},
        bilingual90day:{3:[15,7,188,207],5:[13,3,184,209]},
        selfdrive:{3:[10,2,177]},
        conway:{3:[29,0,186,165],4:[24,0,184,168],5:[16,0,202,169]}
    };
    const calibration=(file,index)=>file.startsWith('tool-actions/') && standing[file.slice(13)]?.[index];
    // Tall props can put a row of markers below the belt. In that case
    // transfer the length change below the printed part of the diagram.
    const hingeY=([,,hip,edge])=>edge ?? Math.min(hip-9,174);
    function liftY(y,row) {
        const [lift,take]=row;
        if (y<=92) return y-lift;
        const hinge=hingeY(row);
        if (y<=hinge) return y-lift-take*(y-92)/(hinge-92);
        if (y<229) return y-(lift+take)*(229-y)/(229-hinge);
        return y;
    }
    function positionJoints(file,index,points,detail) {
        const row=calibration(file,index);
        if (!row) return;
        const move=point=>{point[1]=Math.round(liftY(point[1],row));};
        // The detector sometimes mistook the lower corners of the case or
        // the padlock for a knee. Use the leg under the actual jacket.
        if (file==='tool-actions/boardtriage') points[11]=[points[7][0],227];
        if (file==='tool-actions/escaperoom' && index===5) {
            points[7][0]=67;points[8][0]=38;
        }
        for(let k=0;k<2;k++){
            const hip=points[7+k],ankle=points[11+k];
            hip[1]=row[2];
            points[9+k]=[(hip[0]+ankle[0])/2,(hip[1]+ankle[1])/2];
        }
        points.forEach(move);
        for (const eye of detail.eyes) {move(eye.iris);move(eye.brow);}
        for (const digit of detail.digits) {move(digit.tip);move(digit.root);}
    }
    function layout(file,index) {
        if(file.startsWith('tool-actions/')) {
            const tool=file.slice(13);
            const belt=belts[tool]?.[index];
            const row=calibration(file,index);
            if (!belt && !row) return;
            const lift=!belt?0:closeCrop.has(tool+':'+index)?2:Math.min(12,belt-master.waist);
            const y=[[0,-lift],[92,92-lift],[229,229],[256,256]];
            if (belt) y.splice(2,0,[belt,master.waist]);
            if (row) {
                // Compose with the older belt correction once, without
                // rasterising the image twice on small screens.
                const hinge=hingeY(row);
                const source=belt?belt+(hinge-master.waist)*(229-belt)/(229-master.waist):hinge;
                y.splice(y.length-2,0,[source,hinge]);
                for(const pair of y) pair[1]=liftY(pair[1],row);
            }
            return {x:[[0,0],[192,192]],y};
        }
        if(file==='repairs-b' && (index===5 || index===6)) {
            // The visor sits further forward than the hair beneath it.
            return {x:[[0,6],[192,186]],y:[[0,0],[18,17],[105,98],[246,248],[256,256]]};
        }
        if (file==='executive/atelier10' && index>=6) {
            // The raised canopy needs space. Both umbrella frames already
            // include the offset that keeps the tip in the sampling window.
            const bottom=index===7 ? 255 : 250;
            return {x:[[0,0],[52,47],[132,145],[192,192]],y:[[0,0],[38,34],[110,118],[150,158],[223,228],[bottom,255]]};
        }
        const row = file.startsWith('scenes/')?scenes[file.slice(7)]:index>=4 && second[file] || groups[file];
        if (!row) return;
        const [temple,belt,top,base,center,dx,left,right]=row;
        const k=master.temple/temple;
        const mid=Math.max(2+38*k,Math.min(center+dx,190-38*k));
        const x0=center-38,x1=center+38,d0=mid-38*k,d1=mid+38*k;
        // Wider props may need their own gutters, outside the head/torso.
        const l=Math.min(k,(d0-2)/Math.max(1,x0-left));
        const r=Math.min(k,(190-d1)/Math.max(1,right-x1));
        const x=[[0,d0-l*x0],[x0,d0],[x1,d1],[192,d1+r*(192-x1)]];
        const neck=top+Math.round(temple*1.31),ankle=base-19;
        const cap=Math.max(master.crown,top-3);
        const chin=cap+(neck-top)*Math.min(1.21,k);
        const y=[[0,Math.max(0,cap-top)],[top,cap],[neck,chin],[belt,master.waist],
            [ankle,master.ankle],[base,master.sole],[256,master.sole+256-base]];
        // The unused wide trolley drawing spans the free gutter on the left.
        if (file==='executive/burden10' && index===6) return {x:[[-16,3],[18,16],[94,106],[186,189]],y};
        // On the ladder both shoes rise off the baseline. Leave room for
        // the extra rung while keeping head height proportional to width.
        if (file==='executive/summit10') {
            if(index===5) return {x,y:[[0,0],[18,12],[85,92],[246,248],[256,258]]};
            if(index===6) return {x,y:[[0,0],[9,7],[76,87],[246,248],[256,258]]};
            if(index===7) return {x:[[0,-14],[46,28],[109,117],[192,207]],y:[[0,4],[55,81],[188,213],[246,249],[256,259]]};
        }
        if (file==='executive/atelier10' && index===3) return {x,y:[[0,0],[78,88],[241,248]]};
        if (file==='executive/perch' && index<4) return {x,y:[[0,0],[77,89],[152,158],[245,248],[256,259]]};
        return {x,y};
    }
    const layers=new WeakMap();
    function clear(sprite) {
        const pair=layers.get(sprite);
        if(!pair)return;
        pair.canvas.remove();pair.look?.remove();layers.delete(sprite);
        delete sprite.dataset.registration;
    }
    function canvas(sprite,name) {
        const node=document.createElement('canvas');
        node.className=name;
        node.width=384;node.height=512;node.setAttribute('aria-hidden','true');
        sprite.prepend(node);
        return node;
    }
    // Paint inside the existing paper or laptop. Use the sheet's own
    // coordinates, then project through the same joint map as his fingers.
    function instrument(g,axes,pose,index,beat) {
        if(pose!=='repair-chart' && pose!=='technology-view') return;
        function map(axis,value) {
            const i=axis.findIndex(pair=>pair[0]>=value);
            const [a,b]=axis[i-1],[c,d]=axis[i];
            return b+(d-b)*(value-a)/(c-a);
        }
        const point=([x,y])=>[map(axes[0],x),map(axes[1],y)];
        const stroke=(list,color,width)=>{
            g.beginPath();list.forEach(p=>g.lineTo(...point(p)));
            g.strokeStyle=color;g.lineWidth=width*(g.canvas?.width || 384)/384;g.stroke();
        };
        g.save();g.lineJoin='round';g.lineCap='round';
        if(pose==='technology-view') {
            stroke([[257,230],[245,238],[257,246]],'#65ebc6',5);
            if(beat>0) stroke([[278,225],[266,250]],'#fff4d9',5);
            if(beat>1) stroke([[290,229],[302,237],[290,245]],'#65ebc6',5);
            if(beat>2) stroke([[245,259],[264,259],[296,258]],'#edcb80',4);
        } else if(beat<6) {
            const [x,y]=[[207,249],[227,244],[230,235],[232,240]][index];
            const split=[[x+4,y-30],[x-8,y-9],[x+4,y+1],[x-9,y+23],[x+1,y+32]];
            stroke(split,'#fff5e2',15);
            stroke(split,beat<4?'#992f21':'#146357',4);
            if(beat>=3) {
                for(const dy of [-12,6,22]) {
                    if(beat===3 && dy>0) break;
                    const join=[[x-15,y+dy+4],[x+9,y+dy-4]];
                    stroke(join,'#69410d',9);
                    stroke(join,'#ffca4a',5);
                }
            }
        }
        g.restore();
    }
    const original={x:[[0,0],[192,192]],y:[[0,0],[256,256]]};
    function draw(sprite,cell,image,beat=0,skinned=false,finished=false) {
        const plan=cell.file && (layout(cell.file,cell.index) || (skinned && original));
        if (!plan || !image?.naturalWidth) return clear(sprite);
        let pair=layers.get(sprite);
        if (!pair) {
            const base=canvas(sprite,'amr-registration');
            pair={canvas:base,g:base.getContext('2d',{willReadFrequently:true})};layers.set(sprite,pair);
        }
        const {g}=pair;
        if (!g) return clear(sprite);
        const scale=image.naturalWidth/cell.cols/192;
        const [u,v]=cell.position.split(' ').map(parseFloat);
        const sx=Math.round(u*(image.naturalWidth-192*scale)/100);
        const sy=Math.round(v*(image.naturalHeight-256*scale)/100);
        // The joint mesh is redrawn many times a second, so it stays small. A
        // finished drawing is painted once and can use every pixel of the screen.
        const small=finished ? sprite.clientHeight*(window.devicePixelRatio || 1)<=230 : scale<=1 || sprite.clientHeight<=155;
        const resolution=skinned && (small || window.AmrBehavior?.economy?.()) ? 1 : 2;
        if (pair.canvas.width!==192*resolution) {
            pair.canvas.width=192*resolution;pair.canvas.height=256*resolution;
        }
        g.clearRect(0,0,pair.canvas.width,pair.canvas.height);
        // Use shared integer boundaries on the destination canvas. Adjacent
        // pieces meet at every device pixel ratio and at fractional CSS sizes.
        const axes=[plan.x,plan.y].map(axis=>axis.map(([src,dst])=>[src*scale,Math.round(dst*resolution)]));
        const [xs,ys]=axes;
        for (let i=1;i<xs.length;i++) for(let j=1;j<ys.length;j++) {
            const [x,l]=xs[i-1],[x1,r]=xs[i],[y,t]=ys[j-1],[y1,b]=ys[j];
            g.drawImage(image,sx+x,sy+y,x1-x,y1-y,l,t,r-l,b-t);
        }
        if(cell.file==='executive/curiosity10') instrument(g,axes,sprite.dataset.pose,cell.index,beat);
        sprite.dataset.registration='true';
        const follow=!skinned && sprite.classList.contains('amr-page-sprite') && /^(tool|lever)-/.test(sprite.dataset.pose);
        if (follow) {
            pair.look ||= canvas(sprite,'amr-registration amr-look');
            const head=pair.look.getContext('2d');
            head.clearRect(0,0,384,512);head.drawImage(pair.canvas,0,0,384,158,0,0,384,158);
        } else if (pair.look) {pair.look.remove();pair.look=null;}
        return pair;
    }
    window.AmrProportions=Object.freeze({master,layout,replacement,positionJoints,draw,clear});
})();
