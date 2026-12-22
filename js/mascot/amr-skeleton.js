/* Frame-specific skeletons, in the same 192 × 256 coordinates as the
   registered artwork. The authored cells supply the large pose changes.
   Between those keys the spine, limbs, head and held object articulate
   relative to the measured joints of the current drawing. */
(() => {
    'use strict';
    const W=192,H=256,step=8,nx=W/step+1,ny=H/step+1;
    const identity=[1,0,0,0];
    const midpoint=(a,b,u=.5)=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];
    const clamp=(x,l=-1,h=1)=>Math.max(l,Math.min(h,x));
    const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    // Slightly shorter inhale, a longer release and a varying pause. Shoulders,
    // elbows and coat tails sample this same rhythm with their own delay.
    function breathing(t) {
        const phase=1.55*t+.18*Math.sin(.68*t);
        return Math.sin(phase+.23*Math.sin(phase));
    }
    // Brow rises are in stage pixels. The neck moves a little later and
    // independently. Neither the scale nor the position of the face changes.
    const expressions={
        neutral:  [0,0,0,0,0],
        curious:  [.84,.22,.044,-.21,.04],
        focused:  [-.25,-.25,0,.28,.12],
        uncertain:[.12,.59,-.036,.12,.06],
        pleased:  [.58,.56,.018,-.23,.12],
        attentive:[.92,.43,-.022,.12,.045],
        surprised:[1.1,1.08,.016,-.57,0],
        relieved: [.25,.32,-.019,.38,.21],
        bashful:  [.22,.08,-.041,.78,.16],
        weighing: [.72,-.16,.037,.32,.095],
        inviting: [.62,.75,-.026,-.36,.06],
        reflective:[-.12,.24,.027,.64,.08],
        delighted:[.95,.74,.024,-.32,.18],
        careful:  [.38,.18,-.024,.42,.055]
    };
    function expression(s,elapsed,phase) {
        const e=s.expression ||= {left:0,right:0,angle:0,dip:0,squint:0};
        // Resolve the expression from the current action in either book.
        // Never override a caution with a smile, even on a rapid rerun.
        const still=s.still || s.rig?.dialogue || s.rig?.faceGrip ||
            s.tracking?.closest?.('[data-scrolling],[data-yielding],[data-dragging]');
        let name='neutral';
        if (!still) {
            const pose=s.pose;
            name=window.AmrBehavior?.expression?.() || 'neutral';
            if (phase==='invalid' || phase==='worse' || pose==='caution' || pose==='offline') name='uncertain';
            else if (s.performance?.mood) name=s.performance.mood;
            else if (phase==='improved' || /^(approve|high-five|pat|wave|pickup|delight)/.test(pose)) name='pleased';
            else if (/^(ear|listening-hand|listen|curious)/.test(pose)) name='attentive';
            else if (/^(shake|shoe|hop-ready|peek|startle|spin)/.test(pose)) name='surprised';
            else if (/^(hop-land|chapter-done|online)$/.test(pose)) name='relieved';
            else if (/^(write|read|think|quiz|watch|highlight)$/.test(pose)) name='focused';
            else if (name==='neutral' && s.contact) name='curious';
            if (name==='pleased' && ['same','preview','changed','calculating'].includes(phase)) name='focused';
        }
        e.name=name;
        const [left,right,angle,dip,squint]=Object.hasOwn(expressions,name)?expressions[name]:expressions.neutral;
        const face=1-Math.exp(-elapsed/82),neck=1-Math.exp(-elapsed/165);
        const lift=still ? 0 : s.performance?.lift || 0;
        e.left+=(left+lift-e.left)*face;
        e.right+=(right+lift*.68-e.right)*face;
        e.squint+=(squint-e.squint)*face;
        e.angle+=(angle+(still?0:s.performance?.turn || 0)-e.angle)*neck;
        e.dip+=(dip+(still?0:s.performance?.dip || 0)-e.dip)*neck;
        return e;
    }
    const move=(m,[x,y])=>[m[0]*x-m[1]*y+m[2],m[1]*x+m[0]*y+m[3]];
    // Compose a local rotation at a bind-space joint with its parent's affine transform.
    function bone(parent,[x,y],angle,dx=0,dy=0) {
        const c=Math.cos(angle),s=Math.sin(angle);
        const a=parent[0]*c-parent[1]*s,b=parent[0]*s+parent[1]*c;
        return [a,b,(parent[0]-a)*x-(parent[1]-b)*y+parent[2]+dx,
            (parent[1]-b)*x+(parent[0]-a)*y+parent[3]+dy];
    }
    // Two-link inverse kinematics. Keep the illustrated bend direction even
    // when the limb is near full extension or partly hidden behind an object.
    function reach(root,mid,end,parent,goal,uncertain,bendX=0,bendY=0) {
        const a=move(parent,root),b=move(goal,end),d=distance(a,b);
        const l=distance(root,mid),r=distance(mid,end);
        const baseline=midpoint(move(parent,mid),move(goal,mid),l/Math.max(1,l+r));
        let joint=baseline;
        if (!uncertain && d>2 && l>2 && r>2) {
            const u=(l*l+d*d-r*r)/(2*d),v=Math.sqrt(Math.max(0,l*l-u*u));
            const dx=(b[0]-a[0])/d,dy=(b[1]-a[1])/d;
            const bend=(end[0]-root[0])*(mid[1]-root[1])-(end[1]-root[1])*(mid[0]-root[0]);
            const h=Math.sign(bend)*v;
            const target=[a[0]+dx*u-dy*h,a[1]+dy*u+dx*h];
            joint=midpoint(baseline,target,Math.min(1,Math.abs(bend)/(d*6),1.8/Math.max(.01,distance(baseline,target))));
        }
        if (!uncertain && (bendX || bendY)) joint=[joint[0]+bendX,joint[1]+bendY];
        function link(p,q,u,v) {
            const angle=Math.atan2(v[1]-u[1],v[0]-u[0])-Math.atan2(q[1]-p[1],q[0]-p[0]);
            const [x,y]=midpoint(p,q),[tx,ty]=midpoint(u,v);
            return bone(identity,[x,y],clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-.13,.13),tx-x,ty-y);
        }
        return [link(root,mid,a,joint),link(mid,end,joint,b),goal];
    }

    const cached=new WeakMap();
    // Read the silhouette of the registered drawing. On a crossover step
    // the nearer shin leads. A joint behind a prop is still needed to skin
    // the limb but must not become an interactive hand or shoe on the prop.
    function placeLimbs(file,slot,p,detail) {
        if (file==='amr-character' && slot===9) {
            // The umbrella shaft was mistaken for the middle of his face.
            p[0]=[105,81];p[9]=[118,201];p[10]=[83,201];
        } else if (file==='tool-actions/cultural-debt' && slot===4) {
            p[0]=[101,53]; // look forward over the rucksack
        } else if (file==='tool-actions/zombieroom' && slot===2) {
            // The pointing arm grips the handle. The other rests on his knee.
            p[3]=[74,121];p[5]=[77,165];
        } else if (file==='tool-actions/zombieroom' && slot===5) {
            p[3]=[65,143];p[5]=[80,128];p[6]=[42,168];
        } else if (file==='amr-motion-walk' && slot===3) {
            p[9]=[126,162]; p[10]=[79,182];
            p[11]=[107,202]; p[12]=[69,230];
        } else if (file==='executive/efficiency' && slot===7) {
            p[11]=[26,217]; p[12]=[49,228];
        } else if (file==='tool-actions/unbundle' && slot===2) {
            p[11]=[104,226]; // behind the stack of parcels
            return 11;
        } else if (file==='tool-actions/repairkit' || file==='amr-kit-05' && slot===2) {
            p[11]=[82,212]; // behind the toolbox in all six kneeling poses
            return 11;
        } else if (file==='tool-actions/maturity' || file==='tool-actions/geology' ||
                   (file==='amr-kit-03' || file==='amr-kit-06') && slot===4 ||
                   file==='tool-actions/dodaudit' && (slot===1 || slot===2)) {
            // The chart, rock or box covers a foot. Keep a virtual ankle for
            // skinning without treating a tap on the object as a shoe tap.
            p[11]=[p[7][0],228];
            return 11;
        } else {
            const funding=file==='amr-kit-07' && slot===7 || file==='tool-actions/vsfunding' && slot===0;
            if (file==='tool-actions/ailockin' && slot<5 || file==='amr-kit-04' && slot===7 ||
                file==='tool-actions/agenticready' && (slot===2 || slot===3)) {
                p[5]=[p[3][0],p[3][1]+12]; // hidden behind the robot
                return 5;
            }
            if (funding || file==='amr-kit-10' && slot===8) {
                p[5]=funding?[87,121]:[91,132];
                // The detector placed fingertips on a coin or the knight.
                for(const digit of detail.digits) if (digit.k===0) digit.confidence=0;
                return 5;
            }
        }
    }
    // Slots where the lids are closed, the gaze is fixed on a book, or
    // glasses cover the eyes. Preserve the painted eyelid and pupil detail.
    const fixedEyes={
        'amr-character':[1,8,10,12,13,15], 'executive/dialogue':[7],
        'executive/expression':[0,6], 'amr-motion-bashful':[2,3],
        'amr-motion-cheer':[2,4], 'amr-motion-coffee':[4,5],
        'amr-motion-delight':[2], 'amr-motion-eyes-down':[1,2],
        'amr-motion-high-five':[4,6], 'amr-motion-idle':[4,5],
        'amr-motion-pat':[1,2,3], 'amr-motion-poke':[4,6],
        'amr-motion-think':[0], 'amr-motion-wave':[5],
        'amr-motion-write':[1,2,3,4,5,7], 'life/coach':[4,5],
        'life/physical':[6], 'life/reading':[1,2,3,5,6]
    };
    // One entry per slot, bit 0 for the screen-right hand, bit 1 for
    // screen-left. Wrists inside pockets follow the pelvis. In those frames
    // a fingertip estimate is actually on the cloth underneath the cuff.
    const pockets={
        'amr-gaze':'333333333', 'amr-character':'3311000011000000',
        'amr-motion-attention':'33333333', 'amr-motion-bashful':'33311113',
        'amr-motion-cheer':'00000013', 'amr-motion-coffee':'11111111',
        'amr-motion-curious':'33311113', 'amr-motion-delight':'30000003',
        'amr-motion-eyes-down':'33333333', 'amr-motion-high-five':'31111113',
        'amr-motion-pat':'33333103', 'amr-motion-poke':'32000003',
        'amr-motion-think':'11111111', 'amr-motion-wave':'11111111'
    };
    // Loose ends in each illustrated scarf cell, from the last fixed
    // contact (collar or fist) to the fringe. The two sides of the open
    // scarf have different pivots. All coordinates are in stage pixels.
    const scarves={
        'scenes/weather-cold':[
            [[73,133,73,180],[117,133,121,180]],
            [[107,116,108,153]],[[103,133,102,154]],[[100,125,101,152]]
        ],
        'scenes/weather-wind':[
            [[100,98,18,119],[108,110,108,151]],
            [[96,94,15,113],[107,112,108,151]],
            [[58,117,41,147]],[[132,110,140,149]]
        ]
    };
    function bind(cell,still=false) {
        if (still || window.navigator?.connection?.saveData || !cell?.file) return;
        if (cached.has(cell)) return cached.get(cell);
        const file=cell.bindFile || cell.file,slot=cell.bindIndex ?? cell.index;
        const code=tracks[file]?.slice?.(36*slot,36*slot+36);
        if (code?.length!==36) return;
        const bytes=atob(code);
        const p=Array.from({length:13},(_,i)=>[bytes.charCodeAt(i*2),bytes.charCodeAt(i*2+1)]);
        const detail=landmarks(file,slot);
        window.AmrProportions?.positionJoints?.(file,slot,p,detail);
        const occluded=placeLimbs(file,slot,p,detail);
        // Occlusions and long straight props can attract fingertip landmarks.
        // Never flex a graphic, a tool label or the other arm as a finger.
        const pocketMask=Number(pockets[file]?.[slot] || 0);
        for(const digit of detail.digits) {
            const radius=file==='amr-motion-high-five' || file==='life/suit' ? 56 : 45;
            if ((pocketMask & (1<<digit.k)) || occluded===5+digit.k || distance(digit.tip,p[5+digit.k])>radius) digit.confidence=0;
        }
        const shoulders=midpoint(p[1],p[2]),hips=midpoint(p[7],p[8]);
        const neck=midpoint(shoulders,p[0],.37),grip=midpoint(p[5],p[6]);
        const gait=file==='run' || file==='amr-motion-walk' || file==='executive/transfer10' && slot<4;
        const air=/^amr-motion-(carry|swing|fall|fly)$/.test(file);
        const free=file==='run' || air || /^amr-(motion-(walk|wave|attention|eyes-up|eyes-down|idle|high-five|pat|poke|cheer|land|delight|startle|curious)|gaze)$/.test(file) ||
            (file==='amr-character' && slot<8) || (file==='executive/dialogue' && slot>=4) || file==='executive/expression' ||
            file==='executive/outfits10' || file==='life/physical' || (file==='life/day' && slot<4);
        // The ladder, trolley, vault, lever and toolbox stand on the ground.
        // Their registered contact frames provide the large changes of grip.
        const fixed=(file==='executive/summit10' || file==='executive/burden10') && slot>=4 ||
            (file==='executive/vault' || file==='executive/controls') && slot<4 ||
            file==='executive/efficiency' || (file==='executive/atelier10' && slot===3);
        const rig={file,slot,p,shoulders,hips,neck,grip,gait,air,free,low:bytes.charCodeAt(26),
            detail,occluded,pocketMask,scarf:scarves[file]?.[slot],fixedEyes:!!fixedEyes[file]?.includes(slot),
            fixed,seated:file==='executive/perch' && slot<4,
            faceGrip:!free && Math.min(distance(p[0],p[5]),distance(p[0],p[6]))<48,
            dialogue:file==='executive/dialogue' && slot<4};
        cached.set(cell,rig);
        return rig;
    }
    // A grip moves as a single rigid object, even for two-handed tools.
    // The measured wrists follow it via IK, with the arms absorbing the motion.
    function contact(rig,beat,phase,u,breath) {
        const action=beat?.action,side=beat?.side==='left'?-1:beat?.side==='right'?1:0;
        const pulse=Math.sin(Math.PI*u),follow=Math.sin(2*Math.PI*u);
        // One bounded stroke per contact. Both wrists follow the same
        // transform and return to the illustrated grip at either boundary.
        if (beat?.move) {
            const weight=.6+.4*(beat.level ?? .75);
            switch (beat.move) {
                case 'reach': return [side*1.35*pulse,-1.4*pulse,.012*side*pulse];
                case 'settle': return [0,.55*pulse,0];
                case 'press': case 'mark': case 'stamp':
                    return [side*1.45*pulse,1.85*pulse-.6*follow,-.017*side*follow];
                case 'write': return [2*follow,.6*follow-.8*pulse,-.026*follow];
                case 'release': return [-1.8*pulse,-1.4*pulse,.03*pulse];
                case 'scan': case 'trace': return [2.4*follow,-.9*pulse,.016*follow];
                case 'adjust': case 'dial': case 'turn':
                    return [1.9*side*pulse,-.45*pulse,.037*(side || 1)*pulse];
                case 'compare': case 'balance':
                    return [side*1.9*pulse,-.9*pulse,side*.043*weight*pulse];
                case 'sort': case 'move': case 'measure': case 'plot':
                    return [(side || 1)*2.4*pulse,-1.1*pulse,.021*follow];
                case 'inspect': case 'listen': return [.65*side*pulse,-1.55*pulse,.013*follow];
                case 'present': case 'lift': case 'open':
                    return [.5*side*pulse,-2.4*weight*pulse,.012*follow];
                case 'place': case 'build': case 'connect': case 'guard':
                    return [1.35*side*pulse,-1.5*follow,.015*side*pulse];
            }
        }
        const check=phase==='invalid' || phase==='worse' || phase==='changed';
        const present=phase==='improved' || phase==='positive';
        const pen=rig.file==='amr-motion-write' || beat?.icon==='pencil' || rig.file==='life/desk' && rig.slot>3;
        const stamp=action==='stamp' || rig.file==='life/audit' && rig.slot>5;
        if (stamp || action==='tap' || action==='pulse' || rig.file==='life/desk' && !pen) {
            const press=stamp?2.6:1.5;
            return [0,press*pulse-.65*follow,-.013*side*follow];
        }
        if (rig.file==='life/measures' && rig.slot<4) {
            const tilt=rig.slot<2?-1:1;
            return [.6*tilt*pulse,-pulse,.045*tilt*pulse];
        }
        if (rig.file==='executive/burden10') {
            const weight=[.4,1,2,.35][rig.slot] || 0;
            return [0,weight*pulse+.4*breath,-weight*.009*pulse];
        }
        if (pen) return [1.8*follow,-pulse+.5*breath,-.03*follow];
        if (action==='transfer' || action==='move' || action==='grow' || beat?.icon==='tape')
            return [(side || 1)*2.2*pulse,-1.1*pulse,.021*follow];
        if (beat?.icon==='scale' || beat?.icon==='coin') return [0,-.7*pulse,(side || 1)*.045*pulse];
        if (check || action==='inspect') return [side*pulse,.9*pulse,.025*follow];
        if (present || action==='appear' || /holiday|report|surprise/.test(rig.file))
            return [.7*side*pulse,-2.1*pulse,.018*follow];
        return [.6*side*pulse,-.9*pulse-.36*breath,.012*follow];
    }
    // Bone order matches the skin weights below. All transforms use the
    // original bind pose, so there is no cumulative drift on looping clips.
    // Keep the portrait inside the mesh's travel limit as one rigid unit.
    // Limiting individual vertices at diagonal extremes could compress an
    // eye or stretch the smile when the shoulder and neck turned together.
    function portrait(head,center) {
        const [x,y]=move(head,center);
        const turn=.085*Math.tanh(Math.atan2(head[1],head[0])/.085);
        const room=6.6-Math.abs(turn)*42;
        const bound=offset=>room*Math.tanh(offset/room);
        return bone(identity,center,turn,bound(x-center[0]),bound(y-center[1]));
    }
    function sample(rig,t,u=1,x=0,y=0,beat,phase,emphasis=0,shoulderX=x,acknowledgment=0,face,entry,pose) {
        const {p,hips,shoulders,neck,grip,gait,air,free,low}=rig;
        const breath=breathing(t),sway=Math.sin(.89*t+.27*Math.sin(.45*t)),pulse=Math.sin(Math.PI*u);
        const shift=gait || air || rig.seated || rig.fixed ? 0 : Math.sin(.68*t)*.64;
        const period=rig.file==='executive/transfer10'?2:4;
        const stride=gait ? Math.sin((rig.slot+u)*Math.PI/period) : air ? Math.sin(5*t) : 0;
        const cup=rig.file==='amr-motion-curious' && (rig.slot===3 || rig.slot===4);
        const listen=cup ? (rig.slot===4 ? .86 : .45)+.08*Math.sin(2*t) : 0;
        const settle=rig.file==='amr-motion-land' && rig.slot>=2 && rig.slot<6 ? pulse : 0;
        const roll=gait ? stride*.018 : sway*.009-.011*listen;
        const shoulder=pose?.shoulder || 0;
        const weight=rig.scarf ? 0 : pose?.weight || 0;
        const pelvis=rig.seated ? identity : bone(identity,hips,roll+.006*shift-.008*weight,
            .62*sway+shift-1.35*listen+weight,.24*breath+1.65*settle+(rig.scarf ? 0 : pose?.knees || 0));
        const spine=bone(pelvis,midpoint(hips,shoulders,.25),-.65*roll+.008*breath+.008*shoulderX+.048*shoulder,
            1.4*shoulder,-1.18*breath);
        const live=pose?.balance ? pose : null;
        const chest=bone(spine,shoulders,.006*sway-.012*stride-.005*shift+(live?.chest || 0)*.061,
            (entry?.x || 0)+2.7*(live?.chest || 0),-.3*breathing(t-.09)-.9*emphasis+(entry?.y || 0));
        const [dx,dy,angle]=contact(rig,beat,phase,u,breath);
        const prop=rig.fixed || rig.seated ? identity : free ? chest :
            bone(chest,grip,angle+(live?.hand || 0)*.093,
                dx+(entry?.gripX || 0)-2.6*(live?.arm || 0),
                dy-.85*emphasis+(entry?.gripY || 0)-(live ? 3.2*live.opening+3.5*live.shift : 0));
        const nod=phase==='improved'?-.8*pulse:phase==='invalid'?pulse:.38*Math.sin(t*2.25);
        const head=rig.dialogue ? identity : rig.faceGrip ? prop :
            bone(chest,neck,-.034*listen+.089*x+.022*y-.009*sway+.011*nod+.021*acknowledgment+(face?.angle || 0),
                (live?4.5:1.5)*x+(entry?.headX || 0),2.6*y+nod+2.2*acknowledgment+(face?.dip || 0)+(entry?.headY || 0));
        const parts=[pelvis,spine,chest,(live || pose?.gyro || shoulder) ? portrait(head,p[0]) : head,prop];
        for (let k=0;k<2;k++) {
            const side=k?-1:1;
            const shoulder=p[1+k],elbow=p[3+k],wrist=p[5+k];
            const shrug=live ? 1.3*live.shift-1.65*side*live.arm : 0;
            const clavicle=bone(chest,shoulders,side*breathing(t-.12)*.018+.016*stride,0,shrug);
            const flare=live ? side*(2.5*live.opening-.9*live.shift) : 0;
            parts.push(clavicle);
            if (cup && k===1) {
                // The palm stays cupped against the illustrated ear even as
                // the gaze changes. Let shoulder and elbow absorb the turn.
                const palm=bone(head,wrist,.016*Math.sin(3*t),.4*listen,0);
                parts.push(...reach(shoulder,elbow,wrist,clavicle,palm,low&(1<<k)));
            } else if (free && (rig.pocketMask & (1<<k))) {
                // Keep the cuff tucked into the pocket during head turns.
                parts.push(...reach(shoulder,elbow,wrist,clavicle,pelvis,low&(1<<k),flare,shrug));
            } else if (!free) {
                parts.push(...reach(shoulder,elbow,wrist,clavicle,prop,low&(1<<k),flare,shrug));
            } else {
                const wave=(rig.file==='amr-motion-wave' || rig.file==='amr-motion-high-five') && wrist[1]<shoulder[1]+12;
                const swing=(low&(1<<k)) ? .25 : 1;
                const counter=live ? .102*live.arm-side*(.087*live.opening+.041*live.shift) : 0;
                const upper=bone(clavicle,shoulder,swing*(side*(.038*stride+.017*breathing(t-.2))+counter));
                // At high-five contact the palm opens and waits, while
                // a greeting continues past the wrist in a small wave.
                const raise=wave && rig.file==='amr-motion-high-five';
                const bend=live ? .11*live.hand+.13*side*live.shift : 0;
                const fore=bone(upper,elbow,swing*(bend+(raise ? -.024*pulse : wave ? .085*Math.sin(t*9) : .024*Math.sin(t*1.9+side)-.023*side*stride)));
                const offer=live ? .14*live.hand+side*live.palms :
                    pose?.gyro ? side*pose.palms : k===1 && !rig.faceGrip ? pose?.palm || 0 : 0;
                const hand=bone(fore,wrist,swing*(raise ? .042*pulse : wave ? .14*Math.sin(t*9-.6) : .026*Math.sin(t*2.4+side))+offer);
                parts.push(upper,fore,hand);
            }
            const hip=p[7+k],knee=p[9+k],ankle=p[11+k];
            // Let the striking heel settle before lifting the opposite toe.
            const lift=air ? side*stride*1.9 : gait ? Math.max(0,side*stride)*pulse*2.3 : 0;
            // Roll the unloaded shoe from heel to toe. The planted boot
            // remains in stage space, including when the knees flex to land.
            const toe=gait ? .047*side*stride*Math.cos(Math.PI*u) : 0;
            // During a small acknowledgment only the unloaded heel rises.
            // Use the ball of that shoe as pivot, not the ankle.
            const heel=pose?.heel && k===(pose.freeSide ?? 1) && !air && !gait && !rig.scarf &&
                !rig.occluded && Math.abs(p[11][0]-p[12][0])>=32 ? pose.heel : 0;
            const boot=lift ? bone(identity,ankle,-.045*lift+toe,.45*lift,-lift) :
                heel ? bone(identity,[ankle[0]+side*14,ankle[1]+14],side*heel) : identity;
            // Follow the hip toward the loaded foot. The original stance
            // already supplies the distance between the two knees.
            const step=live && !rig.scarf;
            const flex=step ? .58*live.chest+.24*side*live.opening : 0;
            parts.push(...reach(hip,knee,ankle,pelvis,boot,low&(4<<k),flex,step ? .36*live.shift : 0));
            const seam=midpoint(shoulder,hip,.55);
            parts.push(bone(spine,seam,side*.022*breathing(t-.26)+.039*stride));
        }
        return parts;
    }

    // Per-cell fine controls are in the same registered 192×256 space as
    // the joint tracks. Each digit has its own distal pivot, including thumbs.
    function landmarks(file,slot) {
        const bytes=atob(details[file].slice(slot*56,slot*56+56));
        const byte=i=>bytes.charCodeAt(i);
        const pair=i=>[byte(i),byte(i+1)];
        const eyes=[],digits=[];
        for(let k=0;k<2;k++) {
            eyes.push({iris:pair(k*4),brow:pair(k*4+2),confidence:byte(38+k)/255});
            for(let i=0;i<5;i++) {
                const n=8+15*k+3*i,tip=pair(n),delta=byte(n+2);
                const root=[tip[0]+((delta>>4)-8)/.65,tip[1]+((delta&15)-8)/.65];
                digits.push({k,i,root,tip,confidence:byte(40+k)/255});
            }
        }
        return {eyes,digits};
    }
    // The broad skin grid cannot resolve an individual pupil or fingertip.
    // Add short-range, feathered inverse offsets in the transformed head or
    // hand's local space. Restrict every offset to the drawing's interior.
    function stamp(s,point,dx,dy,rx,ry,angle=0) {
        const {width,fine}=s,scale=width/W;
        // A few kneeling drawings put a fingertip or tool down on the
        // floor. Do not ripple that contact through a planted shoe.
        if (s.mesh?.plant) {
            const room=(s.mesh.plant-point[1])/Math.max(rx,ry);
            if (room<=1) return;
            if (room<2) {dx*=room-1;dy*=room-1;}
        }
        const x=point[0]*scale,y=point[1]*scale;
        const cx=Math.cos(angle),cy=Math.sin(angle),r=Math.max(rx,ry)*scale;
        const left=Math.max(2,Math.floor(x-r)),right=Math.min(width-2,Math.ceil(x+r));
        const top=Math.max(2,Math.floor(y-r)),bottom=Math.min(H*scale-2,Math.ceil(y+r));
        for(let row=top;row<bottom;row++) for(let col=left;col<right;col++) {
            const a=col+.5-x,b=row+.5-y;
            const u=(a*cx+b*cy)/(rx*scale),v=(b*cx-a*cy)/(ry*scale);
            const d=u*u+v*v;
            if (d>=1) continue;
            const f=(1-d)*(1-d)*(1+2*d)*scale;
            const i=(row*width+col)*2;
            fine[i]-=dx*f;fine[i+1]-=dy*f;
        }
    }
    function fineMotion(s,parts,u) {
        const {rig,x,y,time:t,clip,index}=s;
        const head=parts[3],beat=clip?.motions?.[index] || clip?.beats?.[index],phase=clip?.phase;
        const {eyes,digits}=rig.detail;
        const live=s.performance?.balance ? s.performance : null;
        const preserve=live || s.performance?.gyro || s.performance?.shoulder;
        const [left,right]=eyes.map(q=>move(head,q.iris));
        const cupped=rig.file==='amr-motion-curious' && (rig.slot===3 || rig.slot===4);
        const raised=rig.file==='amr-motion-high-five' && rig.slot===3;
        const tilt=Math.atan2(right[1]-left[1],right[0]-left[0]);
        // Both eyes settle on the same spot. Tiny refocusing movements
        // subside during eye contact and resume with the next glance.
        const gaze=s.contact ? 0 : Math.sin(1.45*t)*.12+Math.sin(.77*t)*.08;
        const lift=['invalid','worse'].includes(phase) ? -.36 : phase==='improved' ? .75 : 0;
        s.fine.fill(0);
        // The broad gestures already contain a painted direction of gaze.
        // In a continuous hold keep both pupils together and inside their
        // original lids, even when only one landmark is high confidence.
        const spacing=distance(left,right);
        const pair=spacing>15 && spacing<31 && !rig.fixedEyes ?
            clamp((Math.min(eyes[0].confidence,eyes[1].confidence)-.69)*5,0,1) : 0;
        for(const [i,eye] of eyes.entries()) {
            const strength=preserve ? pair : clamp((eye.confidence-.59)*4,0,1);
            const side=i?1:-1;
            const gazeScale=s.performance?.gyro ? 0 : 1;
            const targetX=preserve ? .44*s.eyeX*gazeScale : (s.eyeX ?? x)*.95+gaze;
            const targetY=preserve ? .25*s.eyeY*gazeScale : (s.eyeY ?? y)*.56+(s.contact ? 0 : .08*Math.cos(t*1.6));
            if (!rig.fixedEyes && spacing>9) {
                const iris=i?right:left;
                stamp(s,iris,targetX*strength,targetY*strength,5.5,3.5,tilt);
                // Follow the local eye axis. Both lids narrow slightly
                // together during a smile without disturbing the pupils.
                if (!preserve && strength && s.expression?.squint>.025 && !rig.dialogue) {
                    const narrow=clamp(s.expression.squint*3,0,.62)*strength;
                    const ax=-Math.sin(tilt),ay=Math.cos(tilt);
                    for (const sign of [-1,1]) {
                        stamp(s,[iris[0]+sign*2.1*ax,iris[1]+sign*2.1*ay],
                            -sign*narrow*ax,-sign*narrow*ay,5,1.9,tilt);
                    }
                }
            }
            // The speaking portrait already has its own brow and blink
            // layers. Keep them registered rather than duplicating them.
            if (!rig.dialogue) {
                const mood=i ? s.expression?.right : s.expression?.left;
                const attention=.22*Math.sin(t*2.15+side*.7)+lift+(s.brow || 0)*(i ? .74 : 1)+(mood || 0);
                const brow=preserve ? .35*clamp(.55*attention+.3*side*x-.25*y-.1*(live?.smile || 0)) :
                    attention+.54*side*x-.3*y;
                stamp(s,move(head,eye.brow),preserve ? 0 : side*.15*attention,-strength*brow,9,3.1,tilt);
            }
        }
        const impulse=Math.sin(Math.PI*u),tap=beat?.move ? ['press','mark','stamp'].includes(beat.move) :
            /^(tap|pulse|stamp)$/.test(beat?.action);
        const release=beat?.move==='release' || beat?.move==='present';
        const pinch=beat?.move==='write' || beat?.move==='adjust' || beat?.move==='turn';
        for(const {i,k,root,tip,confidence} of digits) {
            if (confidence<=.16) continue;
            const hand=parts[8+8*k];
            // Extend the index on a press, oppose the thumb to a pen or
            // dial, and uncurl the little finger first when letting go.
            const press=tap && i===1 ? impulse*impulse*.58 : 0;
            const lead=release ? 4-i : i;
            const curl=Math.sin(Math.PI*clamp((u-lead*.038)/.84,0,1));
            const grip=release ? -.84*curl : pinch ? (i<2 ? 1.12 : .28)*curl :
                tap && i===1 ? -.72*curl : .66*curl;
            // Hands in contact with props flex against them. Keep the
            // illustrated grip closed and let a free hand curl farther.
            const amount=rig.free ? .103 : rig.fixed ? .023 : .045;
            const wave=Math.sin(2.6*t-i*.48+k*.75);
            // Fingers close in sequence to cup the ear. At high-five
            // contact, the thumb leads and the fingertips spread instead.
            const open=k!==1 ? 0 : raised ? (i-1.8)*.52 : cupped ? .65*curl+.22 : 0;
            const spread=live ? live.spread*(rig.free ? .82 : .31)*(i-1.75)+live.hand*(k?-.44:.44) :
                (k===1 && raised || s.performance?.gyro) ? (s.performance?.spread || 0)*(i-1.75)*.48 : 0;
            const flex=(wave+grip+open+spread)*(i===0?-.75:1);
            const rot=bone(hand,root,(k?-1:1)*amount*flex);
            const here=move(hand,tip),to=move(rot,tip);
            const weight=clamp((confidence-.16)*1.7,0,1);
            const limit=rig.free ? (live ? 1.22 : .85) : .37;
            stamp(s,here,weight*clamp(to[0]-here[0],-limit,limit),
                weight*clamp(to[1]-here[1]+press,-limit,limit),3.75,3.75);
        }
    }

    // Capture capsules in stage units, with a separate jacket hem on each
    // side. Share weights between adjacent joints and keep the face rigid.
    function capsules(rig) {
        const {p,hips,shoulders,neck}=rig;
        const entries=[];
        function add(a,b,r,strength=1) {
            const dx=b[0]-a[0],dy=b[1]-a[1];
            entries.push([a[0],a[1],dx,dy,1/Math.max(.01,dx*dx+dy*dy),1/(r*r),strength]);
        }
        const waist=midpoint(hips,shoulders,.24);
        add(p[7],p[8],20);
        add(waist,midpoint(neck,waist),25);
        add(neck,shoulders,24);
        add(p[0],p[0],26);
        add(p[5],p[6],rig.free?1:23,rig.free?0:1.35);
        for (let k=0;k<2;k++) {
            const shoulder=p[1+k],elbow=p[3+k],wrist=p[5+k];
            const hip=p[7+k],knee=p[9+k],ankle=p[11+k];
            add(shoulders,shoulder,14);
            add(shoulder,elbow,14);
            add(elbow,wrist,13,1.6);
            add(wrist,midpoint(wrist,elbow,-.26),14,rig.free?2:4);
            add(hip,knee,15);
            add(knee,ankle,15);
            add(ankle,[ankle[0]+(k?-6:6),ankle[1]+12],16,3);
            const seam=midpoint(shoulder,hip,.75);
            add(seam,[hip[0]+(k?-12:12),hip[1]],13,1.5);
        }
        return entries;
    }
    const meshes=new Map();
    function mesh(rig) {
        if (meshes.has(rig)) return meshes.get(rig);
        const entries=capsules(rig),weights=new Float32Array(entries.length);
        const ids=[],values=[],offset=new Uint16Array(nx*ny+1);
        const [cx,cy]=rig.p[0];
        for (let row=0;row<ny;row++) for (let col=0;col<nx;col++) {
            const x=col*step,y=row*step,i=row*nx+col;
            const face=Math.hypot((x-cx)/36,(y-cy)/42);
            const solid=rig.dialogue ? y<89 : face<.94;
            offset[i]=ids.length;
            if (solid) {ids.push(3);values.push(1);continue;}
            let total=0;
            for(let j=0;j<entries.length;j++) {
                const [a,b,dx,dy,inv,r,w]=entries[j];
                const u=clamp(((x-a)*dx+(y-b)*dy)*inv,0,1);
                const sx=x-a-u*dx,sy=y-b-u*dy;
                const d=1+(sx*sx+sy*sy)*r;
                let weight=w/(d*d*d);
                if (j===3) weight+=4*clamp((1.38-face)*2.3,0,1);
                // Outside the body, keep an extended chart, umbrella or
                // backpack coupled to the wrist instead of the nearest shin.
                if (j===4 && !rig.free)
                    weight+=rig.fixed ? .1 : .025*clamp((rig.grip[1]+45-y)/20,0,1);
                weights[j]=weight;
                total+=weight;
            }
            let retained=0;
            for(let j=0;j<entries.length;j++) if (weights[j]>.015*total) {
                ids.push(j);values.push(weights[j]);retained+=weights[j];
            }
            for(let k=offset[i];k<ids.length;k++) values[k]/=retained;
        }
        offset[nx*ny]=ids.length;
        const result={offset,ids:new Uint8Array(ids),weights:new Float32Array(values)};
        // A boot with an identity transform still inherits a little motion
        // from the shin, prop and coat through skin weights. Fade that sway
        // before the first ankle (before the knees on the winter drawings).
        // Lock to a grid line so bilinear interpolation cannot cross it.
        if (!rig.gait && !rig.air) {
            const [a,b]=rig.p.slice(11,13);
            const contact=rig.scarf ? Math.min(rig.p[9][1],rig.p[10][1]) : Math.min(208,a[1]-step,b[1]-step);
            const plant=result.plant=step*Math.floor(contact/step);
            const span=rig.scarf ? plant-rig.hips[1] : 32;
            result.stance=Float32Array.from({length:ny},(_,row)=>{
                const u=clamp((plant-row*step)/span,0,1);
                return u*u*(3-2*u);
            });
            // Only the unloaded shoe may roll around its toe. Blend across
            // the gap between the ankles, including mirrored drawings.
            result.right=Float32Array.from({length:nx},(_,col)=>
                clamp(.5+(col*step-(a[0]+b[0])/2)*Math.sign(a[0]-b[0])/16,0,1));
        }
        // Cap cached geometry for gallery sessions on memory-limited phones.
        if (meshes.size>=18) meshes.delete(meshes.keys().next().value);
        meshes.set(rig,result);
        return result;
    }
    // Inverse skinning on a shared grid ensures that adjacent bones always
    // meet. Edge vertices stay fixed to prevent cutting off a shoe or prop.
    function deform(mesh,parts,uv,balance=false,scarf,swing) {
        const {offset,ids,weights}=mesh;
        const raised=parts[11]!==identity ? 11 : parts[19]!==identity ? 19 : 0;
        for (let row=0;row<ny;row++) for (let col=0;col<nx;col++) {
            const i=row*nx+col,x=col*step,y=row*step;
            const stance=mesh.stance?.[row] ?? 1;
            if (!stance && !raised) {uv[2*i]=uv[2*i+1]=0;continue;}
            let sx=0,sy=0;
            for(let j=offset[i];j<offset[i+1];j++) {
                const m=parts[ids[j]],w=weights[j],a=x-m[2],b=y-m[3];
                sx+=w*(m[0]*a+m[1]*b-x);
                sy+=w*(m[0]*b-m[1]*a-y);
            }
            // Displace only the free cloth, perpendicular to its length.
            // Influence falls to zero at the hand and outside the fringe.
            if (scarf && swing && y>=72 && y<=200) for(const [ax,ay,bx,by] of scarf) {
                const dx=bx-ax,dy=by-ay;
                const u=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1);
                if (!u) continue;
                const d=((x-ax-u*dx)**2+(y-ay-u*dy)**2)/484;
                if(d>=1) continue;
                const shift=swing*u*u*(1-d)**2;
                sx+=dy*shift;sy-=dx*shift;
            }
            if (stance<1) {
                sx*=stance;sy*=stance;
                if (raised) {
                    const m=parts[raised],a=x-m[2],b=y-m[3];
                    const w=(1-stance)*(raised===11 ? mesh.right[col] : 1-mesh.right[col]);
                    sx+=w*(m[0]*a+m[1]*b-x);
                    sy+=w*(m[0]*b-m[1]*a-y);
                }
            }
            // Motion stays inside one 8px halo of occupied tiles, even for
            // the larger phone response. Keep the same falloff at all edges.
            const limit=Math.min(balance ? 7 : 4.25,x*.43,(W-x)*.43,y*.43,(H-y)*.43);
            const scale=Math.min(1,limit/Math.max(.001,Math.abs(sx),Math.abs(sy)));
            uv[2*i]=sx*scale;uv[2*i+1]=sy*scale;
        }
        return uv;
    }
    // Bilinear filtering in premultiplied alpha avoids dark fringes on hair
    // and hands. Only visit occupied tiles and the pixels they can reach.
    function tiles(src,width,height) {
        const block=width*step/W;
        const used=new Uint8Array(nx*ny);
        for(let y=0;y<height;y++) {
            const line=Math.floor(y/block)*nx;
            for(let x=0;x<width;x++) if (src[y*width+x]>>>24) {
                const i=line+Math.floor(x/block);
                if (!(used[i]&1)) {
                    for(let v=-1;v<=1;v++) for(let u=-1;u<=1;u++) used[i+v*nx+u]|=2;
                }
                used[i]|=1;
                x+=block-1-x%block;
            }
        }
        const list=[];
        for(let i=0;i<used.length;i++) if (used[i] && i%nx<nx-1 && i<nx*(ny-1)) list.push(i);
        return list;
    }
    function raster(s) {
        const {src,dst,uv,width,list,fine}=s;
        const scale=width/W,block=step*scale;
        const fineLimit=s.performance?.balance ? 1.52*scale : scale;
        for(let tile=0;tile<list.length;tile++) {
            const cell=list[tile],i=cell*2,j=i+nx*2;
            const x=cell%nx*block,y=Math.floor(cell/nx)*block;
            for(let row=0;row<block;row++) {
                const f=(row+.5)/block,g=1-f;
                const l=(g*uv[i]+f*uv[j])*scale,t=(g*uv[i+1]+f*uv[j+1])*scale;
                const dx=((g*uv[i+2]+f*uv[j+2])*scale-l)/block;
                const dy=((g*uv[i+3]+f*uv[j+3])*scale-t)/block;
                let a=x+l+.5*dx,b=y+row+t+.5*dy;
                let out=(y+row)*width+x;
                for(let col=0;col<block;col++,out++,a+=1+dx,b+=dy) {
                    // Sample the outside edge exactly. Original cells sometimes
                    // touch it, so no read ever reaches into an adjacent row.
                    if (x+col===0 || x+col===width-1 || y+row===0 || y+row===H*scale-1) {
                        dst[out]=src[out];continue;
                    }
                    const fx=fine[out*2],fy=fine[out*2+1];
                    const px=fx ? clamp(a+clamp(fx,-fineLimit,fineLimit),0,width-1.01) : a;
                    const py=fy ? clamp(b+clamp(fy,-fineLimit,fineLimit),0,H*scale-1.01) : b;
                    const ix=px|0,iy=py|0,k=iy*width+ix;
                    const c=src[k],d=src[k+1],e=src[k+width],h=src[k+width+1];
                    if (!(c|d|e|h)) {dst[out]=0;continue;}
                    const u=Math.round((px-ix)*16),v=Math.round((py-iy)*16);
                    const p=(16-u)*(16-v),q=u*(16-v),r=(16-u)*v,z=u*v;
                    if (((c&d&e&h)>>>24)===255) {
                        const rb=((c&0xff00ff)*p+(d&0xff00ff)*q+(e&0xff00ff)*r+(h&0xff00ff)*z+0x800080)>>>8;
                        const green=(c&0xff00)*p+(d&0xff00)*q+(e&0xff00)*r+(h&0xff00)*z+0x8000;
                        dst[out]=0xff000000|(rb&0xff00ff)|((green>>>8)&0xff00);
                    } else {
                        const a0=(c>>>24)*p,a1=(d>>>24)*q,a2=(e>>>24)*r,a3=(h>>>24)*z;
                        const alpha=a0+a1+a2+a3;
                        if (alpha<128) {dst[out]=0;continue;}
                        const red=((c&255)*a0+(d&255)*a1+(e&255)*a2+(h&255)*a3)/alpha;
                        const green=((c>>>8&255)*a0+(d>>>8&255)*a1+(e>>>8&255)*a2+(h>>>8&255)*a3)/alpha;
                        const blue=((c>>>16&255)*a0+(d>>>16&255)*a1+(e>>>16&255)*a2+(h>>>16&255)*a3)/alpha;
                        dst[out]=(((alpha+128)>>>8)<<24)|(Math.round(blue)<<16)|(Math.round(green)<<8)|Math.round(red);
                    }
                }
            }
        }
    }

    const actors=new Map();
    // Store only the last visible posture, never its canvas or a full actor.
    // This also carries the breathing phase over a tool-input → result cut.
    const previous=new WeakMap();
    function posture(s) {
        const {rig,mirror,last,time,expression,propFocus}=s;
        return {rig,mirror,last,time,expression,propFocus};
    }
    function transition(from,to) {
        if (!from || from===to || [from,to].some(r=>r.fixed || r.faceGrip ||
            r.air || r.gait || r.seated || r.dialogue)) return;
        // Follow the last stance for a fraction of a beat. Never translate
        // the image or interpolate between two different faces. The spine
        // and elbows absorb the correction while the shoes stay planted.
        const follow=(a,b,k,max)=>clamp((a[k]-b[k])*.32,-max,max);
        const x=follow(from.shoulders,to.shoulders,0,.94);
        const y=follow(from.shoulders,to.shoulders,1,.8);
        const carry=!from.free && !to.free;
        return {x,y,headX:follow(from.p[0],to.p[0],0,1.85)-x,
            headY:follow(from.p[0],to.p[0],1,1.35)-y,
            gripX:carry ? follow(from.grip,to.grip,0,1.5) : 0,
            gripY:carry ? follow(from.grip,to.grip,1,1.5) : 0};
    }
    function settle(entry,ms,duration) {
        const length=Math.min(duration*.82,180);
        if (!entry || ms>=length) return;
        const u=clamp(ms/length,0,1),w=1-u*u*(3-2*u);
        return {x:entry.x*w,y:entry.y*w,headX:entry.headX*w,headY:entry.headY*w,
            gripX:entry.gripX*w,gripY:entry.gripY*w};
    }
    let clock=0,observer,target;
    function point(event) {
        const focus=event.type==='focusin' && event.target.getBoundingClientRect?.();
        target=focus ? {x:focus.left+focus.width/2,y:focus.top+focus.height/2,until:performance.now()+2200}
                     : {x:event.clientX,y:event.clientY,until:performance.now()+1650};
    }
    const events=['pointermove','pointerdown','focusin'];
    function clear(sprite,replacing=false) {
        if (!replacing) { delete sprite.dataset.skeleton; delete sprite.dataset.emotion; }
        const actor=actors.get(sprite);
        if (replacing && actor?.visible) previous.set(sprite,posture(actor));
        else previous.delete(sprite);
        if (!actors.delete(sprite)) return;
        observer.unobserve(sprite);
        if (!actors.size) {
            for (const name of events) document.removeEventListener(name,point,true);
            document.removeEventListener('visibilitychange',visibility);
            if (clock) cancelAnimationFrame(clock);
            clock=0;target=null;
        }
    }
    function capture(s) {
        const {canvas,g}=s.surface;
        const {width,height}=canvas;
        try {
            const raw=g.getImageData(0,0,width,height);
            if (!s.output || width!==s.width) {
                s.width=width;s.output=g.createImageData(width,height);
                s.dst=new Uint32Array(s.output.data.buffer);
                s.fine=new Float32Array(width*height*2);
            } else s.dst.fill(0);
            s.src=new Uint32Array(raw.data.buffer);
            s.list=tiles(s.src,width,height);
            s.mesh=mesh(s.rig);
            return true;
        } catch {
            // Browser extensions and cross-origin policies can disable pixel
            // access. Keep the already registered, full illustrated frame.
            return false;
        }
    }
    // Gaze leads the neck. Ease from the last visible direction across
    // changes of grip, then face the reader again to present the result.
    function followProp(s,motion,elapsed) {
        const {rig}=s;
        if (!motion?.move || rig.faceGrip || s.contact ||
            s.tracking?.closest?.('[data-scrolling],[data-yielding],[data-dragging]')) {
            s.propFocus=null;
            return;
        }
        const focus=s.propFocus ||= {x:s.x,y:s.y,eyeX:s.eyeX,eyeY:s.eyeY,shoulder:s.shoulderX || 0};
        const up=motion.move==='present' || motion.move==='settle';
        const side=motion.side==='left' ? -1 : motion.side==='right' ? 1 : 0;
        const grip=clamp((rig.grip[0]-rig.p[0][0])/44);
        const x=up ? 0 : clamp(.62*side+.38*grip);
        const y=up ? 0 : clamp((rig.grip[1]-rig.p[0][1])/90,.35,.85);
        const eyes=1-Math.exp(-elapsed/56),head=1-Math.exp(-elapsed/128);
        focus.eyeX+=(x-focus.eyeX)*eyes;
        focus.eyeY+=(y-focus.eyeY)*eyes;
        focus.x+=(.67*x-focus.x)*head;
        focus.y+=(.76*y-focus.y)*head;
        focus.shoulder+=(.52*focus.x-focus.shoulder)*(1-Math.exp(-elapsed/205));
        s.eyeX=focus.eyeX;s.eyeY=focus.eyeY;
        s.x=focus.x;s.y=focus.y;s.shoulderX=focus.shoulder;
    }
    // A single beat belongs to an authored cell. Every curve starts and
    // ends at rest, including when the user keeps a finger on the screen.
    function performanceBeat(rig,pose,clip,index,u) {
        if (rig.dialogue || rig.air || rig.gait || rig.fixed || rig.seated) return;
        const slot=rig.slot, phase=clip?.phase;
        const last=index===clip?.timing?.length-1;
        const arc=Math.sin(Math.PI*u);
        const sweep=Math.sin(2*Math.PI*u)*arc;
        const late=Math.sin(Math.PI*clamp((u-.18)/.82,0,1))**2;
        const rise=arc*arc;
        const quiet=window.AmrLife?.mode==='professional';
        if (!quiet && pose?.startsWith('gyro-')) return window.AmrGyroArt?.motion(pose,index,u);
        if (pose==='tool-result' || pose==='caution' || pose==='approve') {
            if (clip?.finish || phase==='invalid' || phase==='worse' || pose==='caution')
                return {mood:'careful',turn:-.028*rise,dip:1.45*late,ink:last?'pause':null};
            if (phase==='same') return {mood:'reflective',lift:.42*rise,dip:1.65*late};
            if (phase==='changed' || phase==='preview') return {mood:'weighing',turn:.033*sweep};
            if (slot===4 && (phase==='improved' || phase==='first' || phase==='result'))
                return {mood:'pleased',lift:.42*rise,dip:2.4*late,ink:'glint'};
            return {mood:'focused',turn:.017*arc,dip:.84*rise};
        }
        if (pose==='tool-input' || pose==='write' || pose==='mark-quiz' || pose==='note-saved')
            return {mood:'focused',dip:1.32*arc,lift:phase==='edit'?0:.32*rise,turn:-.013*sweep};
        if (pose==='think' || pose==='thinking' || pose==='quiz' || pose==='quiz-review' || pose==='compare')
            return {mood:'weighing',turn:.025*arc,dip:.92*late,lift:.56*rise};
        if (pose==='guide' || pose==='reveal' || pose==='open-card' || pose==='explain')
            return {mood:last?'inviting':'reflective',dip:last?1.76*late:1.12*arc,turn:-.03*arc,
                lift:last?.48*rise:0,ink:last?'idea':null};
        if (pose==='chapter-done' || pose==='quiz-passed' || pose==='first-chapter' || pose==='save-card')
            return {mood:last?'pleased':'reflective',dip:last?2.4*late:1.3*arc,lift:.36*rise,ink:last?'ribbon':null};
        if (pose==='highlight' || pose==='read' || pose==='turn-page' || pose==='little-book' || pose==='retrieve-bookmark')
            return {mood:last && pose==='highlight'?'inviting':'focused',dip:1.3*arc,turn:.028*sweep,
                ink:last && pose==='highlight'?'glint':null};
        if (quiet) return;
        const again=clip?.repeat;
        switch (rig.file) {
            case 'amr-motion-curious':
                if (slot===3 || slot===4)
                    return {mood:'attentive',weight:-1.7*arc,dip:.85*rise,turn:(again?-.056:-.029)*arc,
                        lift:.48*rise,ink:slot===4?'echo':null};
                if (slot===5 || slot===6)
                    return {mood:'inviting',palm:-.12*arc,dip:1.54*late,turn:.035*arc};
                break;
            case 'amr-motion-wave':
                if (slot>=2 && slot<=5)
                    return {mood:'pleased',lift:.42*arc,turn:.031*arc,palm:.12*sweep,
                        weight:1.28*arc,heel:slot===3?.072*arc:0,ink:slot===3 && index===3?'sweep':null};
                break;
            case 'amr-motion-pat':
                if (slot>=1 && slot<=3)
                    return {mood:'bashful',dip:2*rise,turn:-.035*arc,knees:1.65*late};
                if (slot===4 || slot===5)
                    return {mood:again?'delighted':'pleased',weight:1.3*arc,dip:1.45*late,
                        lift:.52*rise,ink:slot===4?'heart':null};
                break;
            case 'amr-motion-high-five':
                if (slot===2) return {mood:'inviting',knees:1.75*rise,lift:.6*arc};
                if (slot===3) return {mood:'delighted',turn:.023*rise,palm:-.1*sweep,spread:rise,
                    weight:1.42*arc,heel:.095*arc,ink:'rays'};
                if (slot===5 || slot===6) return {mood:'pleased',palm:.12*arc,dip:1.58*late,ink:again && slot===6?'glint':null};
                break;
            case 'amr-motion-land':
                if (slot===3) return {mood:'surprised',knees:1.65*rise,lift:.56*arc};
                if (slot===5 || slot===6)
                    return {mood:'relieved',dip:2*late,weight:1.82*arc,heel:.087*arc,ink:slot===6?'tread':null};
                break;
        }
    }
    // Transparent stroke sprites in local joint coordinates. The dark key
    // line stays readable in daylight. Avoid placing text over the artwork.
    const inking={
        echo:   ['M6 -10 Q-2 0 6 10 M-2 -16 Q-15 0 -2 16','#72e1d2'],
        sweep:  ['M8 12 Q-7 9 -9 -8 M1 15 Q-10 13 -14 4','#6ad5c9'],
        rays:   ['M-3 -3 L-13 -11 M-7 6 L-17 5 M6 -7 L4 -17','#ffcb69'],
        tread:  ['M-16 0 Q0 4 16 0 M-7 8 L6 8','#7fdacd'],
        heart:  ['M0 12 C-24 -3 -9 -18 0 -9 C9 -18 24 -3 0 12Z','#f99180',true],
        glint:  ['M0 -15 Q2 -2 13 0 Q2 2 0 15 Q-2 2 -13 0 Q-2 -2 0 -15Z','#ffd575',true],
        idea:   ['M-5 4 C-17 -10 -1 -18 7 -11 Q15 -5 5 4 Z M-4 9 H4 V12 H-4 Z','#ffcb69',true],
        ribbon: ['M-9 -13 H9 V13 L0 6 L-9 13Z','#76d9ca',true],
        pause:  ['M-6 -9 V9 M6 -9 V9','#ffd575']
    };
    const inkPaths=new Map();
    function drawInk(s,parts,u) {
        if (s.performance?.gyro && !window.AmrBehavior?.economy?.()) {
            window.AmrGyroArt.draw(s.surface.g,s.width/W,s.performance,s.pose);
            return;
        }
        const mark=s.performance?.ink;
        if (!mark || u<=0 || u>=1 || s.clip?.beats?.[s.index]?.icon || s.clip?.effect ||
            window.AmrLife?.mode==='professional' || window.AmrBehavior?.economy?.() ||
            typeof Path2D!=='function') return;
        const {g}=s.surface,{p}=s.rig;
        let [x,y]=move(parts[3],p[0]);
        x+=x>105?-56:56;
        y-=10;
        if (mark==='echo' || mark==='sweep' || mark==='rays') {
            [x,y]=move(parts[16],p[6]);
            x-=mark==='rays'?24:32;
            y-=mark==='rays'?22:14;
        } else if (mark==='tread') {
            [x,y]=move(parts[19],p[12]);
            x-=39;y+=7;
        }
        const [d,color,fill]=inking[mark];
        if (!inkPaths.has(mark)) inkPaths.set(mark,new Path2D(d));
        const path=inkPaths.get(mark),scale=s.width/W;
        const progress=Math.sin(Math.PI*u);
        const size=.81+.22*progress;
        g.save();
        g.setTransform(scale*size,0,0,scale*size,
            scale*clamp(x,20,W-20),scale*clamp(y-7*u,21,H-18));
        g.globalAlpha=Math.min(1,progress*2.2);
        g.lineJoin='round';g.lineCap='round';
        g.lineWidth=fill?4:8;g.strokeStyle='#163835';g.stroke(path);
        if (fill) { g.fillStyle=color;g.fill(path); }
        else { g.lineWidth=4;g.strokeStyle=color;g.stroke(path); }
        g.restore();
    }
    function render(sprite,s,now) {
        if (!s.src && !capture(s)) {clear(sprite,true);sprite.dataset.skeleton='still';return;}
        const {rig,clip,index}=s;
        const pointer=target && target.until>now;
        const elapsed=clamp(now-s.last,0,125);
        s.time+=elapsed/1000;s.last=now;
        const sign=s.mirror ? -1 : 1;
        const controlled=s.tracking && window.AmrStage;
        if (controlled) {
            // The motion controller has already smoothed each joint. Raw
            // pointer events must not bypass a scroll, quiet mode or editor.
            const axis=name=>clamp(+s.tracking.style.getPropertyValue('--amr-'+name) || 0);
            s.eyeX=sign*axis('eyes-x');s.eyeY=axis('eyes-y');
            s.x=sign*axis('head-x');s.y=axis('head-y');
            s.shoulderX=sign*axis('shoulders-x');
        } else {
            const rect=pointer && sprite.getBoundingClientRect();
            const x=rect ? sign*clamp((target.x-rect.left-rect.width*.5)/Math.max(95,rect.width*1.7)) : 0;
            const y=rect ? clamp((target.y-rect.top-rect.height*.21)/Math.max(110,rect.height)) : 0;
            const ease=1-Math.exp(-elapsed/96), eyes=1-Math.exp(-elapsed/34);
            s.x+=(x-s.x)*ease;s.y+=(y-s.y)*ease;
            s.eyeX=(s.eyeX || 0)+(x-(s.eyeX || 0))*eyes;
            s.eyeY=(s.eyeY || 0)+(y-(s.eyeY || 0))*eyes;
            s.shoulderX=(s.shoulderX || 0)+(s.x-(s.shoulderX || 0))*(1-Math.exp(-elapsed/165));
        }
        // A quick brow lift, then a small dip and a slower recovery. Do not
        // break hand-to-face contact or move a prop when the reader returns.
        const contact=controlled && !rig.dialogue && !rig.faceGrip && !rig.air && !rig.gait &&
            s.tracking.dataset.amrContact;
        if (contact && !s.contact) s.contactAt=now;
        s.contact=contact;
        const age=contact ? now-s.contactAt : Infinity;
        const pulse=(start,length)=>Math.sin(Math.PI*clamp((age-start)/length,0,1))**2;
        s.brow=age<400 ? .96*pulse(0,400) : 0;
        const acknowledge=age<700 ? pulse(110,590) : 0;
        const u=clamp((now-s.start)/s.duration,0,1);
        // Keep the facial overlay in its authored position. While speaking,
        // carry stressed syllables through the shoulders and clasped hands.
        const cue=s.pose==='speaking' && sprite.dataset.prosody;
        const stress=cue==='emphasis' ? 1 : cue==='question' ? .72 : cue==='pause' ? -.28 : 0;
        s.emphasis+=(stress-s.emphasis)*.55;
        const motion=clip?.motions?.[index] || clip?.beats?.[index];
        followProp(s,motion,elapsed);
        const paused=s.tracking?.closest?.('[data-scrolling],[data-yielding],[data-dragging]');
        const follow=!paused && !contact && !rig.fixed && !rig.seated && !rig.dialogue && !rig.faceGrip &&
            !rig.air && !rig.gait && !s.pose?.startsWith('gyro-') &&
            window.AmrGyroArt?.follow(s.balanceHost,now,sign);
        s.performance=paused ? undefined : follow || performanceBeat(rig,s.pose,clip,index,u);
        if (follow && rig.scarf) {
            // Fingers stay wrapped around the same fabric. Keep the large
            // counter-swing for drawings where the arms are actually free.
            follow.chest*=.28;follow.arm*=.4;follow.hand*=.3;
            follow.opening*=.45;follow.shift*=.32;
        }
        if (follow) {
            s.eyeX=follow.gazeX;s.eyeY=follow.gazeY;
            s.x=follow.neckX;s.y=follow.neckY;s.shoulderX=follow.chest;
        } else if (s.performance?.gyro) {
            const {gazeX,gazeY}=s.performance;
            s.eyeX=gazeX;s.eyeY=gazeY;
            s.x=.54*gazeX;s.y=.55*gazeY;s.shoulderX=.34*gazeX;
        }
        // The opt-in orientation signal can outlast an angular-rate burst.
        // Keep the pose and weight-bearing feet. Lead with the eyes, turn
        // through the collar, then let the scarf catch up to the shoulder.
        const upright=!paused && !contact && !rig.fixed && !rig.air && !rig.gait &&
            !rig.dialogue && !rig.faceGrip && !rig.seated && !s.performance?.gyro;
        const style=s.balanceHost?.style;
        const tilt=upright && style?.getPropertyValue ?
            sign*clamp(parseFloat(style.getPropertyValue(s.tracking?'--amr-tilt-x':'--amr-lean'))/(s.tracking?1:10) || 0) : 0;
        const ease=(old,target,ms)=>target+((old || 0)-target)*Math.exp(-elapsed/ms);
        s.turn=ease(s.turn,tilt,83);
        s.shoulder=ease(s.shoulder,s.turn,128);
        const cloth=rig.scarf && upright ? clamp(1.22*s.shoulder+.28*(follow?.chest || 0)) : 0;
        s.fringe=ease(s.fringe,cloth,185);
        const swing=upright && Math.abs(cloth)+Math.abs(s.fringe)>.008 ? .065*s.fringe+.103*(cloth-s.fringe) : 0;
        if (upright && (tilt || Math.abs(s.turn)+Math.abs(s.shoulder)>.012)) {
            s.eyeX=clamp(.4*(s.eyeX || 0)+.8*tilt);
            s.x=clamp(.34*s.x+.77*s.turn);
            s.shoulderX=clamp(.25*s.shoulderX+.81*s.shoulder);
            s.performance ||= {};
            s.performance.shoulder=s.shoulder;
        }
        const mood=expression(s,elapsed,clip?.phase);
        if (sprite.dataset && sprite.dataset.emotion!==mood.name) sprite.dataset.emotion=mood.name;
        const entry=settle(s.entry,now-s.start,s.duration);
        const parts=sample(rig,s.time,u,s.x,s.y,motion,clip?.phase,s.emphasis,s.shoulderX,acknowledge,mood,entry,s.performance);
        deform(s.mesh,parts,s.uv,!!(follow || s.performance?.gyro || s.performance?.shoulder),rig.scarf,swing);
        fineMotion(s,parts,u);
        raster(s);
        s.surface.g.putImageData(s.output,0,0);
        drawInk(s,parts,u);
        if (s.lids) {
            const [a,b,x,y]=parts[3];
            s.lids.style.transform='translate('+(x/W*100)+'%,'+(y/H*100)+'%) rotate('+Math.atan2(b,a)+'rad)';
        }
        const moving=contact || pointer || u<1 || rig.gait || rig.air;
        s.interval=window.AmrBehavior?.economy?.() ? (moving ? 74 : 142) :
            follow || Math.abs(tilt-s.shoulder)>.025 ? 32 : contact || pointer ? 36 : moving ? 46 : 81;
    }
    function tick(now) {
        clock=0;
        if (document.hidden) return;
        let visible=false;
        for(const [sprite,s] of actors) {
            if (!sprite.isConnected) {clear(sprite);continue;}
            if (!s.visible) continue;
            visible=true;
            if (now-s.last>=s.interval) render(sprite,s,now);
        }
        if (visible) start();
    }
    function start() {
        if (!clock && actors.size && !document.hidden) clock=requestAnimationFrame(tick);
    }
    function visibility() {
        if (document.hidden) {
            if (clock) cancelAnimationFrame(clock);
            clock=0;
        } else start();
    }
    function draw(sprite,rig,surface,pose,clip,index,mirror) {
        if (!rig || !surface?.g) {clear(sprite);return;}
        sprite.dataset.skeleton='active';
        let s=actors.get(sprite);
        if (!s) {
            if (!actors.size) {
                for (const name of events) document.addEventListener(name,point,{passive:true,capture:true});
                document.addEventListener('visibilitychange',visibility);
            }
            observer ||= new IntersectionObserver(entries=>{
                for (const entry of entries) {
                    const state=actors.get(entry.target);
                    if (!state) continue;
                    if (!entry.target.isConnected) {clear(entry.target);continue;}
                    state.visible=entry.isIntersecting;
                }
                start();
            });
            s={x:0,y:0,emphasis:0,last:performance.now(),time:0,visible:false,interval:0,
                uv:new Float32Array(nx*ny*2),tracking:sprite.closest('.amr-page-figure')};
            s.balanceHost=s.tracking || sprite.closest('.amr-figure');
            actors.set(sprite,s);observer.observe(sprite);
        }
        const startAt=performance.now(),prior=s.rig ? posture(s) : previous.get(sprite);
        previous.delete(sprite);
        const recent=prior && startAt-prior.last<250 && !document.hidden;
        s.entry=recent && !!mirror===!!prior.mirror ? transition(prior.rig,rig) : null;
        if (recent && !s.rig) {
            s.time=prior.time;
            s.expression=prior.expression;
            if (s.entry) s.propFocus=prior.propFocus;
        }
        Object.assign(s,{surface,rig,clip,index,mirror,start:startAt,src:null,pose,
            lids:sprite.querySelector('.amr-lid-anchor'),duration:clip?.timing?.[index] || 700});
        if (s.visible && !document.hidden) render(sprite,s,s.start);
        start();
    }

    // Packed bind poses, keyed by original atlas and index (including repaired
    // cells). Each 36-character record contains 13 byte pairs for eye centre,
    // shoulders, elbows, wrists, hips, knees and ankles, then one confidence
    // mask. Left/right pairs use the character's perspective. Measurements
    // are taken after proportion correction, before any mirroring.
    const tracks={
        "amr-character": "YTJ8bEZrhYo8iHygRp9xplKmcMJRxXHlUeQAYTJ8bEZrhIo7iHugSKBwqFKnb8RRxnHlUeUAYjJ9a0hphok9iHyfNndxpVKlcMVRxnLlUuUAZTmAcExqiY81fX+lNGh0q1SpdMhUyHTmVeYAYi91ZE5kfH87fYyOMJ5pnVSfUsBpwDngfOcAYjB1ZE5keX86fYqKL5tpnFaeUsFpwTrge+gAYCx4W0xZhHE3bJVgLF1ukFKPfqtFpmLGOcUAYTR2bEZofoc2gI+TMZFln0ifgbRNt27ePOAAYziEY1ZdjIA8VoSVREB6m16aer1cwHviW+MAS1OChkqCiZ04m4GqSY92sFSxd7JUr3fkVOMAXD6CZUprjYY+iXt4UXl2olekdcNWw3blV+UAYWB+h0aJeqFPoWmWcJdysVSzcslRyHLoUucDYTyEbkxukIg/ioSfUn14pVikeMNYxXjkWOQAWkJ+aUZyjok5j4F4Sn51pFSldsNVxXblVeUAXD5/ZENzmng/jpNgXJN0p1SpcrxRwHHkUeQAXUd7dkB3ipYwlYSQO5Bxq1CtcsRQynDlUeUA",
        "amr-fieldwork": "WzeDXUVklIQzh5N5NXx4mlKZer5OvH3lTOQARzVrYy5peXAegohbPINinj+gY8I5wmXmN+gASjlsXTZocnssgIKFTHtknEWdZL8/wGTlPOUATTF0VkVXgXYoWpRsLjxuk06Ub71LvHHmSOQASDVpYjNoe3Q8g36IYYtknUacZ7tCvWnkPuMFUzVyYUJigno0f45iMHdunU+fcr5KwXbkReUATjZwZTlrdoEoh4yNHnxsnkqfb75FwHHkQuIAQzprXzBmdYUkgo2NPHZgmkCbYr08vmTkOeMA",
        "amr-gaze": "ajF6a0BrhoY2iHueQJxuok+jb7xNtnLkTeIAXiZ+akJpiIY3hX2cQptyo1GicsBOu3TlT+MAVCx8aEVnhoM6hH6aQ5lwoFKgcMFPvXPlUOMAXDF5ZUJmhYI5g3yZQplvoFGeb8FOvnLlUOQAXzN+bkFuh4s2inygQp9xpVClcrhOsXTkTuIAYzB7ZEZjhIA6gXyYQ5dvoFGeb8FOwHLlT+MAWD54ZUJohIM5hHyaQpluoVGhb8NPw3LkUOQAYUR8bEJrh4g4iHyeQp1wpVGlccFOv3PlT+QAZUB8aEVnhYQ4hHybQptvolGhb8JOwHLlTuQA",
        "amr-kit-01": "RkVkbi12bpUqkXqMSItdqj6sXsc5zl/mNegAWzNsW0FXd3slaYVvG4hOjT+MQKxyoSTIh9EASj9qYC5mdn4khISILZxapDmjWMEuvlnmJ+QBTjZmXjRifHMaeXhXLYxknUWgZsBCw2bkP+UASTtYUSdQVHUmclSZRm47gRyARasmrDzcGOAASDlqWTJddnsudYx3Sl9ml0SYZr1AvWbkPOQAMzpUXxxkZHAPg354EptOmyudTr4kvU7lIeQANjxWUyJjaX0qhIOKRpJDkSaVZa43t1fgGeMBUjV0ZT9mgYIzhpN3L45qokuhasBIwGflQuUAjFaFdFxoe4g4f3qTUohUmDaUbbNGvWDgJOMAUEtcZDlmXntEhHV+YIs8lyyaUL5OujrfDuMFTTVyazJshnwhgpZsPI5qoEehbbhBvmzjPuQA",
        "amr-kit-02": "UzlyaDxrgYMmgpKKK4ZsoEyicb5KwnLkSOQASjhwWztljV88fZFAUmpsnEyca8BGwGnmQOYASTxrYzFqfn4wf5F0UnVlnESdaMA/wmrmPOYAQTZaWydlZHwyenx9UWlUmjWcWL4yvlfjL+QAZzR8YUZeiYE5gZh0KXtzmlGYdr5OvnbkTeIAQztuUDBgdX4he4+gS2tgnjqYXLk2uF3kNOIFNjtdVSBodkkQiZA3FphbnTejWrU2ul3hNOIAQDpgZipba4YNcG6NLGxMnS2YS70nvUriI+IBeziWWWNcp3JcdqZ8cneNl26bk7psu5TiaeIAVTl4UDpQj2QjZKR7GHloiEiIeKtEr2/XP9gAPjphWilihHwWfqiAN3VUlTOWVLQvulTkKOIAPDhUbyRsXI0YilefJqBMpi+mTrwuvk7kLuQA",
        "amr-kit-03": "OjVRaB9vbmYoi4RFQqJQoDGjWLguvVbkKuUBYTxtWy9TaYche3iRQ2lMlCqQZbY0vFbhJ+QBPzdoYChsgYQtipB4P55eozyjX7g5wF/kNuUAMTdRZBhkXX8Pfk6PKpBHmyacSL4gvkjlFuUAWzhmVTlbdWU7gIhjTKFMiyyOYaMuvVK+GuUERzxXXihcVoIcfmmbMJk6kBuQPqsctDbWEt4BMzdWWiJmdHIYhqeANn5TojGkVMIuwlTlKuQBODpdTyBidWcOgpBYMYFSkS6WUbssu1DjJeQBPDdbUSVme0kyiHo3Tp1OmjCcTLgsvkvjJeQBTjV2ZTNpkI0ZiqSOGpBmoESgabdCtmjjP+QETjpjVSdRe1sVd5VdOXA/kR6RRbUkuj3fGOQBKjNUURhqckIiiHY8PptUmC6dS7cpvUXjI+QB",
        "amr-kit-04": "Wzh2aD5rmWsshIxMRIZyoVChcsJJw3DnRuYAOTtXYiRlbXEcgIZ5PIFImyubRb0nv0TjJuMARDxtVjNul1dCg4s+ZIdpnEibasBCwGrmPeYAPT1oVi5qgXwdiZmHLY9km0KgY7Q+wmTkO+UARkRYaiJaUZEahlanP4A/qxelUs8qnDbYId8ESzZtXDJhioQde6KKGoVlmESbaLZEvWjiQ+MBPTxgViddcoEUgIeiLHVYmjaaWL8zvlnmMOUBPTtOWiFdUYogjGB6R348qxeqXMk8nxvUJOQBSD9lWC1ig1sSgJRRLHtcmzyeW7c2vFrmM+QAPDhoWi1nh3AaiKhuL4BhmkCdYrs9wGLjOuUATDxjRihOfz0udYQ/Uo85fRp/NKwiri3XGt8BSjpuYzJle3sifop5LntmnEScZsBAwGbmP+YA",
        "amr-kit-05": "ZzWEY1FmjX8+fquENHB6nlqde8BXwHvlV+UATztvZTJjhHkcf46AOnxst0G4eNc5wnDPLuQMZkN2ZkJkco5CjIR+V7FaoDajc89E3Ua+JsoEPjdYbCVrYIgYiFidJJ5NozCkTrsvuEzjLuQAYDZ7Y01ofoJGgpCDNIJynlSedMFRwHTlUeUAMjJMaRZpVIUMgk6YGJdBnCSdQLwivULhIOIAXDp9aEBmiXwhgJt8IHdun0udcMBGwnDmROYAWTt7ZzxkioEke4qMOnNxnUycdMBIwHPmR+QANDdLUh9fUmkxcGpmV2M9liKYPLsgvjjgFuQBTjRoWjNYdHwhd4RoOXFinTqdY74zwWTfMOcEMzdLaxpsUocPiVKVG5lFpiqoRcQmxUPlIeUATTxjVypPdmwVbJpfNmhFlSiUVLoqvFfkIuQA",
        "amr-kit-06": "fDSeZmdemYhSYISePE6VnnifnL57wKDje+MCQzFdWyddbHAae2xwMHtMmy2aRLwovETaFNYARjpYXiNbaGoMdntvH4BCmCWZQbwcvUDhFeAAODhObh9uXIkRi1ORIJFFqSmqRcgmykTkJuUAXzZkWzJSbXEYb4KAMHtFkCeMSqoku0LFGugAazmQalRlqJA6daWeLV9/pVqjfbZavX7jWOQAVDRzXDxgh2MnbqNgFW9onkqgaLlEvGniPeMAWj19XTxgmWAdbaRvG3pzo0ylbKtMq3DkRuIAYTV7ZUFYgo4iapSqLlhuoE+ec7xRvXTlTOQAUDxgXSpaXn0afHd2MH9ClSaVS7kkvEHjEt0AMTNVRh1gb0MnfIBDRZFFkSiWQLYgukTdFOAAMzJOaRhpW34MgmmMFplCoiaiP8AgwD7iH+IA",
        "amr-kit-07": "PjpgUSxkeEcwgYBFSH9anjmgVMIwwk7nJ+UBKTNFYBZsR4A8cE6JZVhCmSabP8AfwD/lFuQBPjteXSdmdn0hh5aQO5VWoDahVL80v1LkMOUBRzdsUi1djF8UeJZkHoBjoUClX7tBwF7bQNwAKTNCWxZgWnMSfn5wLXg+mSabPb0hwDziGeQBUTpWVytNTnYgblpwLpA4gBp+RqkuqT/cIeAAQzNdWzBcZn4ieH6DEIhcmD+aXL06wFziM+UAOTVPVCRSX28Wb3t+LWw/kCeRQLcfuj3cFeMBWjt+Y0Bhkn8peKWUEoNxm1CbcrtMvHPkRuQAVjl2YEJjhH42fZ+KLo5wnFCcc8BLwHPkROMATTNsXDlge3oZgJ+RFJFpmEqabb5Gv2/kP+MARDhpVzNag3shf5+UL2ZjmUOZYL48v17kNeQA",
        "amr-kit-08": "RzlYZCRgX34ognGGToFEmyiZRcEivkXmHOgBSzRvXTNihnsdfZ57JnxmmEWaZ7xFvmbjQuMAWTlwWi9UdnofdmyWJZZPiiyGb6sio3DdFNsARDpkWClgdYATfYqdKndVlzOXVb0xvVTmMOQATDhgXSdXbnUddoKAMo5ElCSQVb0lt0LOGuIENTVWXiZndFkegopPPH5UoDSiVLkyvVXjLuMAST1sVzRbjmUhcYpsOnFnnEWdabpEumbjQuMAPDNgYiBkeXAOeJF5NoBQnSqgUrAoulDiI+MAPjVmYClkgHgefKx7DYBanjmeWrw2vVrlNOUAMThUTB5ma0wthGdKRJhLji2VSK4luEPgHeAFVD14Yjxihn4ngIGbQXtsnEydcL1LvnLlSuQALTxSVhhlblkUhoBJNYVLmiqeSa8qvEziJ+MB",
        "amr-kit-09": "SjZpZDZgcn8Xb4V3L3hdoD6gW705v1zmNOUASDdkZTBobIAzf4GPUHdgnECbYL85wGLmNOYARDxjZi5jcIIYgIKCMHRgpT+lYsI6w2TlNuYAQzxmYyxig4ASgKx4KHpbnjqhXLg4wmLmNeYAQDlfYChdcXUQdlJ6LYBRmDCXVL0svVflKuMBQjVlZSpscnsshYSFVINin0CfZsI3wmjnNOgANDhUaBtpXYAPiG12EaNOoCyjUMInwlDnJOcANDVRTSRcZFw9bmdKX1lIkiyWSrwiwEbeFekFQjNiXipecXQMdoddHn5RlTKXVLcwvFfjLeAAMjNTXR5iaHwOgqSOHo5Mny6jUL0swFPjKuIBNDNYVSFna2QohnJRQphSnDGdVL0uvVflK+IBPjlcYCdfX5IMenavJHVSoDKfVL4uvlbmLeMB",
        "amr-kit-10": "PjtXVCxga2k+dXhWZV5LlzCYSr0qvkfmIeQBMDRLXiRiUnYzfF54VndImy+cSb8swEjiJOMAODZTaSJrY3sUhm1nIJ5JpS2kSL4qv0bkJuMAOTpOVyRaUnQfdViGN4U1khuUKrs5uBLeP+gATDlsYDVkgHsjgKaCFohinkKfZLhAvWTkPOUAMjtRTiBkbEEnhHU8QptFkCqWRLQlu0TjHuQBMTpMYxhnUnQsdmBsVnFDmySbQMAcvzvoE+kBNTtOUR9eZ0kjeHhKQHE8lyKYOr0avDbgEuMAPTpWWidbZHkVdXONNG9MlyqVTbkivULiGuMFODxeUidddVgQdX5NJXRUoi+jScIou0fmIeIAOzxSYCVeXH4aemaUN4pAmySaQLQevELjFOMAPDldQydUcjo5anQ/WG1OgCqEYLIesGngEtkF",
        "amr-kit-11": "OzxbYipoZHk6gXJwWndXnTyeVL43wFLlMuYBQDxaYTVmb2IgeH9QGpFIljyZOLpmpB3db9QAPzZiXCtldHggg5F3PIBdmj6cYL46wGLkN+UAKjZJWxplXHwnfVhuQ29GnSqdRcImwELlIOYASjxgXChcV3oUe1KGPH1AliSUVbcfvEzhFeMBRTtpYDBngXwlfqB/QHtfnD6dYMA5wl/nOOcAKTNFZhdlV4AYf2+RNIY+niSePr8ewD3jGOMAWDxkXSpEV4UPYluCLmM4jhZ+TrIweyatGr0FMzVQbBhrV4gPgmWUNYRHoyajRsIgw0XkGuUASzNjZDRjcHskfHtwHXBenD+cXrw6wF3kN+QAVThyXkRfgXAyb5R4Knlrl1GXWrxiuEHaauAAQTZlZyBmcoMRhXSJFIlTojCgVL8wv1TmLuUA",
        "amr-kit-12": "UDl1ajhsh4csi5KYN5lpp0mnarZIuGnkQuIARDxnXTBnf1oegI1MOoBemz2bWsA2vlfoM+cATztyWjlmgnUnfIaLR35pnUeda8FCwmznQOcATDxpZzhmeoMoiIZ0SIhcoEKgTsFYsS/gcuMAQzxYaCBmaIEOhFRyGpxMoi2gSsMlwEbmIOQAUDV4YDxhhoo1fY5+KnZuoE2icbpOvHXkSuMAQjtrUixikWoZh4NaMIRmoD+iX705wWLlNuQAMzlUZBxkYIANgFiVHJZMmSybTbwovUvjJOQAXDSAakBtmIA2iJKDNqF4n1KherpQuXjnT+YIZTWOaVFlooA+e5yPNGx+o1qgfsRXw4HlVeYAPj1iaSVpincNgYZ0IX5UpTCkUsAtwFLoLeYARzxoZDFqdHwggIl9Pn1inUCeZMA6wGPmN+cA",
        "amr-kit-13": "RDtnWyxnenUugo94TZBUojWeUbIwuEXiJOMANTNYYh5jbHsNgG1+HoJMpiykSsEmwkLhIOQAODZWbB5tYogPiWmHJIxIrCqtRsYnyUToJOcAODRRah9qWoUSiFmNHIxIpiqmSMQqxUjkKeQAUjZ1YDxghnY0foaDTHhsnEqcbL5FwGnjPuUAQTZgYDBhboAndZqSHntgnUKgZMA+w2LmOOYB",
        "amr-motion-attention": "YDV+bEVriIY4hn+dRJ1ypFKjcsJQwHTmTuQAUjZ4akBsh4Q2iIGaRZ1yo1OjdMBRw3XlTuQATzNyZDxpg342hoCXRpxxn1Ohc8NRxHPlTuUARDl0aD50iIA6kIOYTqJ3oVemdrpSxHbkUeYAXzV+bERriIY3h36dQ5xypFGjcrxPuXTmTOQAXzV+akVpiIU4hX6bQ5tyo1KhcsFQwXXmTuQAXDR8ZkJlhoI0gHuZPpZtnk6dcMFMvXXmTuQAbjV6bkRhfosufW+dN5VkoUWcbL1GunflUeMA",
        "amr-motion-bashful": "YDh8cEVwh4s5in+gRKByp1KncsRQxHTmUOYAXDd8bkZuiIg6iYCeRZ1yplOlc8RQxXTmUOYAYER+cUVxiow4jIChRaFyqFKocsNQxHTmUOYAW0V8bkVmiokmW4GgOERyplOldMZRxnToUeYAYTh9Yk9bhn4wVH+WQj1ynVSbcsJTwnLoUugAYDV/bUpkjIYsXoSdPkl0pFSidMNRw3ToUOYAXTR+bENoioYogYKdMIB0pFKkdMNRxHTmUOUAYDZ9bURsioc2iIGdQ51ypVGlc8NQxHXmUOYA",
        "amr-motion-carry": "XS9+ZURliIM5hYygOKByoFKgdMJQwnToT+gAXC5+YERijHsye5ORLpJym1Kbc8BQvnPeTd4AWy97ZEVihn40f5h6KHxwnVGdgr1CvW3hT94AWi97WkZakHAqbphZJlpxmU+ah7U8tW7UT9MAXS5+VklWkHAwbJlYKlh0lFOUiLA7tHTWTtgAXC94WkhZhHord5BpO3BslU6WgrhaumbeQtsAXS56XUZagng0cZSEKIRslEqUg7FXrmfeP9YAXS57YERegn00eJSLKIxpmEiWgrZSsWndP9oA",
        "amr-motion-cheer": "Xjd8b0Jvh4o3ioyjNKJwpFCkcsNNw3LlS+MAYDt8cUZxh5E5jo2FNINyplGmdMZPxXTmUOQAYDd/bEdsjIU8hHOAVYB0olOhdcJQwHXkUOMAYTd+ZUhliII8g5NzM3RznVSddsBRwHXlUeMAYTZ/ZkZnkH48gHh1W3dyn1GfjLtWvnPjRuMAYDJ7Y0hhmXQqdZpiLWBwl1GWfrZLt3DYQtsAYDZ/akhjj4MwfoaYOXB1n1OddsBQv3blUOIAXzZ+bEVsi4Y4hYKcQptyolOhdL5Qu3TlT+MA",
        "amr-motion-coffee": "XzqBdEF0j44xi4KjO5Z1qVGrdbdRwHfkUOQAXjiAcEJujYwrhoGhPH90plCmdMJPxnblTuUAXjx+cEFui4oqi4GgMXxyplCmc8JPxnblTuMAXzx+bEJmjIkqgYKfOG5ypVCkc8BOxXXkTuMAXzt9cEJmi4wqgICiNmtxqE+mcsNOyXXlTOUAYTWAbUVqjIkthoGePX1zpVGkdMJPxHblTuMAXzGBbEJqjIcthYGdPoB0pVCkdMFOxXXkTOIAYTiCcUJwkIswiIOhO5R1qVKqdb9RxXflUOMA",
        "amr-motion-curious": "Xjt+ckRyio42jn+jQ6JyqFKocrxQunTmUOQAVzR+bEVriok4iX6fRZ5ypVOkc8JRv3TmUOMAXER+akNoioMwgn2cPJtvpE+jc8NLvnLmUOQAV0N+akZoi4QrgICcM2lxo1Gid8NOw3TmUeYAWD9/Y0xhin8ueIGYOmFynlSdeMJOwHDoUeQAXUSEcUtykow2joejMH54qlepfMVSxXbnVOYAWDZ+aUVqiYQ9ioKbM4tyo1KjdMNOwnPmTeMAWjJ7aENoh4Q4hX6cQ5xwoVKgcsBQwHPmUOMA",
        "amr-motion-delight": "XjZ+bURsioY4hoGcQ5tyo1KidMBQwHXmUOQAXTR8aURojH4xfoWJQYlwn1KgcsBOwHLmTeQAXTR+ZkZlkIMufY12PHhyoFOgdMJPwnPmTuUAXzV8ZEpkjXg0dZVgLWNynlOfdcFQw3TnTuYAYTd2Z09mh4AyfZZuRoZ4nVyhkL1dwYblO+AAXjZ7akhnin44fJuNLY9zoVSjdMBQw3TnT+YAYDOBY0pjmX80f5NyOXJ3nlSeeMNSw3bmUeYAXDd6bkJsh4Y2hn6bQpxwpFKkcsBOv3LmTuQA",
        "amr-motion-eyes-down": "YDZ8b0dvh4k8iX6dRpxyplKkcsJRwnPmUOUAYDl8bkhshoY8hn6cRZtwpFOjccRRxHLmUOYAYkx8cEhwh4o7in6fRJxxp1OmcsRRw3PmUOYAYD58bkhsh4Y8h36cRpxwpVOkccVRxXPnUOYAYTx8b0hvh4g8iH6dRZxxplOlcsNRxHTmUeYAYjx7bkhuhog8iX6cR51wpVOkccJRw3LmUOQAYzt9bkpsh4g8iH6cR5xypVSkcsRRxHPoUecAXz57bElshoY9h32bRptwpFSkcMRRxXLoUeYA",
        "amr-motion-eyes-up": "YDp7dUZ2gZQ+koKrPaxvrVGscMhRy3HmUecAXjV6dUZ1gZM+kYKqPatvrFGqcMdRyXDmUeYAXi96dEZ1gpI+kIKpPapwqlGpcMhRyHLnUeYAXi16ckZzgpE/kIKpPqlwqlGpcMdRyXLmUeYAXzR5cUhwgJBAj4CpP6puqlGpb8hRynDoUucAWy54bElsgIxAjH+mP6hvp1OmbsZSym/oUucAXjR4b0hugI8/jn+nPqluqFGnbsdRym/oUecAXC14aktqfotCi36lQadupVSkbcVTyG/oU+cA",
        "amr-motion-fall": "XzF4YEdgink2e313RHlui1OOfpNUmGiyVLUAXzF4YEtgh3w4e5JuM29vklKTgadWo2jFUcQAYDJ3Ykxhh3o3epRpMG1ullKXeLVUtWnXSNQAYTJ6YE5hiHc7dpBiNGZ0nliedcJVwXLmUuQAXzJ4Xkxfh3c3dpNnMGlym1Sadb9Uvm/kUOQAXzV4YEpghHk6dpJ7NXlvm1ObeL5VvmzkTeUAYTh6YkZghHo4d5KKModsnE+cgrtXvmziRN4AYzZ7XkpahXg9cJKLN4JsmE+XgbZWuG/eRN4A",
        "amr-motion-fly": "VzBmXDpSZHsjcXZvOmxEjyuKco5chEuwOa0AgjGKXGlMjnBMTaJuNl1ni1N/Vq5Lnyq4HqoAeS+BWV5GkFtISaZPMVVWg0Z4Opo9kB6iGKgEfC+EVmNKlFhLTqhPM1tWgkh6N5Q8kxqgF6QEeTJ7WFhJiGQ5Up5mIGJdikaAULBEoi3DIboAbTJ6WVBOhG42XJt6Im5bjj+Lbq1UrEjRMMsAaDF1WExRhGg0YJxoJGlbiz2OfqNZrGHSO9UAZzF4W0pYgXk0cpaOIYxalTyWhKpSsmjcNN0A",
        "amr-motion-high-five": "YDOAakVpioU6hIGaRZp0oFSedLtRunTkT+IAXTWCakhljoQyeISZPIR1oFSgdrxSvXjjUuQAW0WBdkt1lI4xhoeiLHp2qlWqh8I8w3flSuUAYDqEb0tkkok7XoedKzt3o1WgeMFTxHjkUuQAVi59W1RUhHhHUH+JQEFvjVSKfapcqWrGTsYAXj2Eckxsk4sog4egMHV1pVSjgMBMvHTmT+QAXUODdkl0ko45hIeiMJJ4qlSseLVTu3jkUuQAXjd9a0JqioU0hIGbP5lyoFKgdLZPsnbjUOMA",
        "amr-motion-idle": "XjZ5a0Vqg4g7h4ahO6Jvo1GjbsNLwmrlQuIAXj58c0Vyh443i5GjMKJxqVKpcMRMw2rlQuUAYTd+aklpioM8g5OaNJh0olaicsJPwmzlROMAYTl9a0pqh4Y+h46gPKB0o1aidMNQxGzlQOIAYTp8a0prh4c+h46hPKF0pFakcsRQxWzmQuQAYDl8bkdshos+ioujPqRypVSkcsJOw2zmReYAXzZ6akZphIc8hoehPKBwo1KicMNNw27nSOMAXjd7bERrhIk6iIiiOaJwpFGkcMNOw27mS+UA",
        "amr-motion-land": "XjJ6WEdWiWc2YJpxKWpqik6KhItBi2y4TrgAXTF4WUVXhmszZph4J3Fpj0qOgqhKnW7STtYAXjN4WkdYhG83apWDLHtpkEqPhaZMpmzUQ9MAYkx6aUVlhn45e5KSM49jm0GbhKhMo2jUQdIAYTJ8YEdcjHg0cpuKJoVql0iWhLNQtGviQuEAWzF4ZEJhhH8xe5KVJ5JsnE2cfL1OwGrmQeYAXDF4YUZglHcqeIZ5RHdwnVCccsBLwXLoR+cAXDB6ZEJihIA0f4GWQpdynFKbdLxOvnTmS+UA",
        "amr-motion-lunch": "XTx8b0Zuioo0i36QPIFxqFGocsdOyHPnTuYAXzl+cEdrjos1iIGRP3RzqFKodMdRxnXmUeYAXjl9cEVrjYwyhoGRPnFyqFGnc8VQxXXmUOUAXj58cERsjYwzhoCSPnJyqFGoc8ZQx3TmUOYAXTd8b0VvjIs0jICRPYNyqFGpcsZOyHTmTuYAXTJ9bUhsjIo1iX6PP4JyplKmcsdQxnTnUOYAXTh9bkRujYkyiYCMPoFyo1Gkc8JOxHTmTeUAXj57cEVwios1jX6SPoRxqFGpcsdPyHPnUOcA",
        "amr-motion-pat": "XTV8b0Nvh4o3i36gRaFxp1Gncb9QxHTmTuQAXkN7bUVuh4k7in6fRqBxp1KocsRRxnXmUeYAXU56dUJ1ho84kHykQ6Rvq1GscMNPx3PnTuUAXzZxbDxsgIY0iXqdQJ5spk6nbsJMxHDmTOMAYDSEbkxqjIo8hoGfSKB0plSkdLxSvXXlUeMAXzmAbktljYsuV4GhOjZyp1Klc8RQyHTmUeYAXjN+Z0JmlIQshIB1QXVyo1CjcMRNxXLmTOUAXjR+bkNuiIo5ioCgRqByplKmcrxQvnTlTuQA",
        "amr-motion-poke": "YDR/a0VriYY5hoCbRZtyoVOgdMBQvnTlTuQAYTWAaEZoln04hI6ORZt0olShdsBRvnblT+QAWDZ8YENolHY1gI19LJN2nFeedsBNvnHmQOUAUTpzYkBkgYYshoJ9NHlrn02gb8RKxHHoQuYAVztzZkBmfoIogIh1RIRonkige8BSw3XnQOcAWjZ2Y0Jjfnwte5CFKYxunE+ee79UwnbmRecAVj12a0NqfoY3iJJ+LIBuok+jeMNKxXnnROYAWzZ7bEBsh4Yzhn6cPptuok6icL1MuXHlTOMA",
        "amr-motion-report": "XDp9aUZoh4k1hIqkNp5yolSicsJUw3LnUOUAXDt9a0dpjIotgYCbQoFwp1GmcsJRxXLmUeYAXzx+b0hsjo0tgIKaPn1yqVKqdMZTyHXmVOYAYEB+d0d1kJEqioSfOoF0rlOwdchUyHbmVuYAXjx+akZqk4ouhJBzRI1yplGmcsJRxnTnU+cAYD9+bUdwjYM2jZB2UIx0qVSqdcdUyXbmVucAXD17a0VqiYUthY10NJByplGocsRSyHTnUucAXjt+bEhrkYc7fJR0MoV2qFSodcZUyXbmVOYA",
        "amr-motion-rest": "XzR+bERsiIs7i4qlOaZypVGldMRPxHPlUOQAXjR/bEdpiIs2gYqlQopyplKlc8RPxHPlT+MAWzN9a0Vmh4o8eoqlVGhxpFGhcsROw3LlTeMAXjl/a0ZpiIs2g4qlRoZypVKkc8NPxHPlUOMAXzl/akZpioRCgHGIWoV0pVKkc8ROxXPnUOYAXzeBaUZoiIJJgm6Ab350oVOjc79QxHLmT+QAXTaBaEVnh4FIgm6AbH50olKicsBOw3LmTuQAXT6AaUdqiIRIhXSIboJ1olSjc8NQxXPnUOYA",
        "amr-motion-startle": "YDV+bUZsiIc8h36cRpxyolOhcr9RwHTkUOIAXzZ8bkVuh4c6iH6cRZ1wpFKkcb9QwHPlTuQAUUFxc0F1e440jIiFLIhtqU+rccVOynPmTuUATD5tbEBueoUwi4R6LHxsolCkgL5SxGjiQuQAYzV6aUlkfoUwf5CDPIFun1OggL1WwmzjReQAYD58ckhuhIw2h5KeMKBspE6lfsFWxGrjQecAXzZ8cEVuh4g2hpSdLZ1wpFGlcsJQxHLmTuYAXzd8bkRth4g5h36cRJxxpFKjcr9RwXTmUOQA",
        "amr-motion-swing": "XDF4ZEhohn0/gpGMQpZ4m12gh71swZTce+UATDJuYD1ogngsfZKIKYp0mFmhirtywaDcieQASTJuVEJigmMwcZdrIm51i12XkK16t6TMk9oAQTFsVkBigmAqbKFfHmd8iGOUlZ6CqKLAlsoAZjJ/Zk5ein46dZOIMYlsnVGYXsJEvEblL94AaDJ+Zk5fj300dY2EJYxpn02aU8M6uzfkHdwAcDGBYVFXkm46ZZ9jI29ol06OT704sDPeHdQAajOCZVJckHg4bJ5sInZonE6UTL05sDDeG9IA",
        "amr-motion-think": "YEOAbkVviok7jYGgN6hyp1KncsFQxHLmTuYAXjuAakdpioc3iYCeR3lzplOlcsVRxXLmT+YAXTyBbUhrjYo8iIKgUXR1plSldMNUxXTlUuYAXDiBaUhoiYVEgoCcXWp0olSgc8BSwnPmUeUAXjqDbUxpjIhIhIKgYG12pVajc8RPw2/lROMAWzyBcUpujIw4jIKiQHt0qlSpc8hOxnHlSuUAWzaAaktoiog6g4KeN250pVOjdMRRxHPnTuUAWjl/bEZpiohAhoGeVHJypFKkcsRQxHLnT+YA",
        "amr-motion-walk": "XTBpXE5gb3w6dYaBMJJXk1SXS7pvuzDghOQAXS9sWlFgcHs8doZ2M5NcklaXVLhxuDjXaOYAXS9pWk9fbHg/doB/OJJelFOWV7x3qUvjV88AXi9qV1FeYHZeezyLfnBgkU+VTrOBombKaeQBXS9oV1RgQnVmezSKhnBZkVSWTLh0uzDgi+QBXS9rWFBgPHZafTCKgnhXj1WUWLh4tTnYb+kFXi9pWlBdcHg8c4OANJFiklKWXbd2qljpTMYEXS9qW05ecXo6dIh6MJFYklSWTrp0uzThiuQA",
        "amr-motion-wave": "XzV+bEZth4g+ioCcP6Rzo1SjcsBRxHTmUeYAXjV9bEZph4gtfH+bM4hyolKhcr9QwnLmUOUAXzR+akhmiIcwfoGaNG10olKgdMBRwXTmUeQAYDqAcE5uiIs7foGfM250plOlc8JSxHTmUuYAYDeAbUxpiYk2fIKdM2p1pFSidMNUxHXmU+UAYjaAa01oioY4eYObM2l1o1ShdcFTwnXmU+QAYDV/aklqiIY2gYKaMHZ0olShdMNSwnTmUuUAYDZ+bEZsiIc6iIKbNqFzo1Kjc79RwHTmUeUA",
        "amr-motion-write": "YTeBbkZskIs6hISaW3h0pVOkdcBRw3bmUeYAXTqAbERrj4sxh4KRQoB0pVGlc8ROxXTmTuYAXjqAbkRrjo00hYKSS4B0pVGldMJPxHXmTuYAXjp+bkJri442hoCTUIRzpVGldMJQxXXmUOYAYzyEcUhqkI81iISURIB1pVOldcRRw3bmUecAYkGCdEVwkJE3i4SXTol1qVSqdsRSxXjnUucAXjWAbUVojYwzhIKRQn1zpFGjc8NOw3TmTuUAX0B/ckJujZEziYGVS4ZzqFGqdcRQx3bmUOcA",
        "amr-tools": "XTl+bEBrkI8ujoqONo1xqU+qcsZPzHLlUOUAPjdeZihqZYsdiXiJN4BYpjimWsc3yVrjN+QAZVF1bj1jfJksiHuMN6dVmjaWarc8tl/jMeMATj9zazhrfowkkoihOYtrqEqnbLdKr2/mSOMAXDZ8YUJjhIk2gJKRLpBwoE+eccJOw3HjTOIAXTV8aEZqh345fpZ4KnpynVGddb9QvnbmT+QAUjlxZTpseIAwhZCGSn1poEqiasRHxWvmReYAPjhdXihqdmUiiX5RPYlWojahV8A0vljkM+QAZDh8aEJdhokne4KdOWhwoU6edLdQu3XkTuMAVDl6aDxqgoAsg5SDRIRyn06fdsJKwnjmRuUAWzeBbD5pnIIkeJOPL350oE6fd75Jv3XmReUASD5rZi9xg24siYlcToJinUKfY70+wWTlPOUB",
        "executive/atelier10": "WTJ6aTxnh4QqgY2FMIZspkqmasJGxWjkP+QASjpdaSZiZ4MPfXKYIYZKpSyjR8UkxELlGuUAUzxiYy1ea3okd4d6PntLny2cR8Anv0TkHuUASjRvZDZngXs2hIeIWYlpokOjbqJwjXDil7oAWDN6aTxohYUqg46GLYhsp0qnacRExmfkP+UASD1YaSRiaH0Rf3mODpxFoiehRcMfwkDlGeQAZD51bkZnfoUxgJOBPndsoU6ga8NGwmfkPuMAcEd8blFmj3Q7eZpfQmhwpVKjbMlHyGrrP+kA",
        "executive/burden10": "UTRoZDlkeH4sgHJ6Q3hjn0igY8A/wmDlNuYATDVnYzhieX4ofXJ5QnpinUieY79BwGDlNugAi1yEeFZpgokzg4OXUYtanzmYcrxGvlzmK+UAOC5bZixkZoAfgHKXNntUoDigUMIwwUrlJ+QAOztIZx5pVYAmhmaTOptBoiiiP7wewDzhFeMAPENRVzBrXFw8jnRbU6c7lCScV7c3u0reHOAAP0BOZChmWH0vgGaOR5QynR+bKro8ugvXQOQANy1dVCpeeFIPd3NbHpFSnTOdTsIzwirbLuUA",
        "executive/cairo": "XDd8ZEhok3I6fnt1PIx1qVKodcJMw3XlSOQAXDd9Ykhpmmg9hphUPJ52qFWodcNQxnTnSOkAXTV+aEhoioA+gX6FTYR1qVKndcNOx3XmSecAXDd9aUpmh4ZFeoyhToF2qVandcRQxXTmSeYAWzh/ZkpfioYqao2kNUx0olSgccZKxG/pROcAXzaCZUhljYE7gJ+PI4p4oVegcsZLxG7pROgAXDR+Z0ZljIQ2hH6TQp5wpFKibsZLxW/pROgAXTWCZEhlkIU2h4SSTXZ2o1ejcsdMxnDqRekA",
        "executive/controls": "cj2Sa1xpnYtLeqKjOYCIpGqjicRjxYfkXeUAYz6CbUtskIo5gJajJ457pFqlf8RYxYTlWOYAaT1+b0hoiYsyd4+lKoZ0o1KjeMRRwn7lVOUAcD6Nb1tnlJJofpaph5FzolaefLdLwoLoNNsAbDeTaFlqqIZIhZeSP56IpWikhMJjwX7lQt8AaziPZlVnooRBfZCPLI6Go2SihMNaxIHlUOYAcjaYal5jq4hIbJySLW+Jo2ehh8JdwoLlVuYAdjSJa1FgnYg9YI2TKVB5olifesNSwHvmTuYA",
        "executive/curiosity10": "YDR/ZUpmjIA8gYqGRIV1o1aidMVQxHLoSugAYDSCZkpljoM8hY6IOXp1olWhdMVQxHPnSucAZUOGYkxekn4yeJKFPm11olSgdMVQxHPoSugAWjWBZEhkjIA/go+IVW51oFWgdMRQxHPoSugAYDV7Z0ppfIJAg4eQP6B0olaidMRRxXPoSegAXDh8ZkhogYJAhIqLPqByolWidMNRxHPoSugAXDl8ZEhof4BAg4eLP6BzolahdMRQxHPnSecAWTN5YEZjgn0seoeKL2ZzoFSgdMRQxHPnSuYA",
        "executive/dialogue": "XTV5akZqg4U9h3SRUpBupVGmb8VPyHLoTugAXTV4akZqg4U9iHSRU5BupVGmbsVPx3LoTugAXTV4akZqg4U8iHSRUpBupVGmbsVPyHLoTugAXTV5akZqg4U8h3SRUpBupVGmb8VPyHLnTugAXjZ6aEhkgog2f4SjOmxwolKgcMVQxXLoT+cAXjZ7akhqgopDgoSjPYBwo1KicMVQxnLoTugAXzZ7aUdkgootd4SjOFpvolKgcMVQxXLoT+cAXzt7akZsg4k/ioSjQaRwpFOkcMVQx3LoTugA",
        "executive/efficiency": "cVGGbEtsjJFOkpavXrJkmz6YgK85tH7dKuAAVUN5ZEBogIRIhYSgXKJvmkiZjKg2sITALt8APixxWDZcf3M8coWGTI11nE6dh6w+t37fLOIARjVlZCxgdYMbgXiANYBcojigaa8zsmbhIeAAQzhnWy1jdHosf4N0RWhfnzyfWsMywFLoJ+QATjpiZS1jcnctfYOASYpSojSfTsMtwUnlIuUAOjhRYxlhYHsefEB5P3VGoCieQsMgwT3mFugASTpscC9mhI0Zg3KaEnBQqC2jTMAnwR/YJOAA",
        "executive/expression": "XTZ4akZqg4Y9iHORUpBuplGmb8VPyHLoTugAXTN4akZqg4Y9h3SRUpBupVGmb8VPx3LnTukAXT14akVqg4U8iHORUpBuplGmb8VPyHLoTugAXTd4akZqg4Y8h3ORUpBupVGmb8VPyHLnTugAXTV4akZqg4Y8iHORUpBupVCmb8VOyHLoTugAXTR5akdpg4Y9h3SRUpBuplGmb8VPxnLoTugAYDx5akdphIY8h3ORUpBupVGmb8ZPyHLpT+kAXTJ6akdpg4c9h3ORUpBupVGlb8ZPxnLoT+gA",
        "executive/keepsakes": "XDJ8Z0JojoEzhISJRYtyo1GjcMNLxG7mReYAXjiAaERkjYgsfYGSP3dxo1GgccNLw2/mReYAXj58aT9oiIkwhICTRYJwpFCkcMRKxW7oRecAXDJ+ZUZliHg8eoKCR4NyoVKgcMNLwm7nReYAXDJ9Z0Joj4A0hYWIQotyo1GicMNLwm7mReYAXTt+ZUBnj38yhISKQYxxoFChcMFLwW7mReYAYDByYj9cg3kpXopkGU9vnU+db8JKw27oReYAXzFvYj1efnwmYIJqGE9tnU6eb8FKw27pReYA",
        "executive/outfits10": "YDJ+aUNpiIg7iIyjOaN0olKic8RMwnTmSOUAYDN+aEdliIgwe4yjLmd0o1Kgc8RNw3TnSuUAYDN+aEhliIg2g4yjOG90o1KhdMVNw3TnSuYAYDSAZ0VmgYNCgmCDW2l0n1KddMNOwnToSOYAYDOAakNqiYo6iYyjOaR0pFKjc8RMw3PmSOUAYDN/aUZliYowfIyjLmd0pFGic8VNxHTnSeYAYDN/aUdliYk1hI2jOG90pFGjc8VNxHTnSuYAYDSBaEVogoRChGOEWml0oFKedMJOwnToSeUA",
        "executive/overtime": "YDyAaUlmiog1g42jOpx1o1aicsROxG7mROYAYDuAaUZniYc2iY6jQ4d2pFakcsVOxG/lReYAXziBaU5jh4Y4gJKTRGN2pFeidMZOw2/mRuUAYTaBaVFkioo6f5eCRmN4pFiidcZQw2/mR+UAYDyCZ0hmi4k6hYyISIh3pFikdMZQxG7mRecAWzmEX0dilHo8fpiOSpF4oFegdr1QwG/mReUAXTCAWEVcjXg3fpCROJR2mlaZdbxRu3DlRuUAUzh5ZEJmh4QzgJB6N45yoFOidcJNxG/mReUA",
        "executive/perch": "ZjV9ZEZigX40gpKWP55ilUWWerBOtGXjP+MAW0B3Zz5ofoIpiIyYNaBbmD2bgKtRsmbiP+MAWTt6Zj1kgYYxg42jKKFql0qXdqM+om/bRdgASTx4XjFjgIIuhGmJSIlqoDyiWqBellTkg7oAcjGUZlRjmopDhIyiSJt8o1qdcsNYvUjaYOUAVzV7T0hmgUtOiodIdIt4oFujcsBSzkrbVuYFXDWEZD5glI0kfoKYO2t0o0yhcsBIvHLkReMAVTF6ZDxliYU0iW6UUoRypEukccFHwW/kQuMA",
        "executive/practice": "YTeBZktnloU8g5RxVHR6oVigd8RRw3TmSeYAXDp+ZEZmkIRCgpBwWWx2oFWgdcNQw3TnSeYAXjeCZkpnloU2iZZxOXt6o1iid8VSw3TmSuYAXDeAZUlkloQzgZZwNmp6olehd8VRw3TmSuYAYjyEZUpjkoIqdZ5+RHN4pViidsNSwnTnSecAXzaEaUlnk4VGf5Oaanp6pVmkdcBSwnTmSeYAYDmFakhmkoYyg5KbTX14p1endcNSw3PmSecAXzSFaURomZEviqCINoh5pFajd8JSwnTmSeYA",
        "executive/strategy": "YD+Ha0dqjYs5hI6PV294olSidsNNxHLmRecAXj+BbEJliYUkd4qOQG5zpE+jdMNJxHHnQ+YAXDmEbEJpio4wh4qQS3p0ok+idbhLwXHmQuUAZDh9cT5ngJEeXYSPHj1tpEqkbsNFw2rmPuYAXDqHa0dpkIswf42YTnZ4o1SjeMBPwnTlR+YAWj2EbEBpipAmg4iYRXV2pFGkdsBMw3LmReUAWDqAaz5lh4sgfYeWQHJzo0+idMJJw3DmQ+QAUzV5bDhqgIkYhoqWL4ZxpEulcr5HxW7lQOQA",
        "executive/summit10": "Wzp6bkNsmIckgpd1LHJwplCmbsVLxWvoROYAY0OAbUNumlwmXJI+LT50q06qbsRIxWzpROUMYUKCdD90lpstjpOUPJJ2zEjCcqdNomvnReYEWkV3bT93kFwmi55EH3Fyu0rFbsVI42zoROUMQDtaaypsbHcdiIV1GqJRpTSkTsQuxErmJ+YART5XYi1lbGsbfIZpGZRKkzCaY5YtvVbCKeYATjBjVkVcc2dXc4docnpRijyObI46tlq1NeAARS5oVTpcfUkwb4ovM4hgi0iPYZZHpFzBRsUA",
        "executive/transfer10": "XzVwZE5lb4M9gIGGNJ5lm1aeUsBzvTjihuMAYDZvZFBlboJAgICFOJ9onlegYsFmwEbeUugAYjVuYVRmbIFDgIGEPJ5fnFqgUcN6vC7ikeQAZDV0ZVdncIVKgoKHRqFpnlmgdrxqwkzbWeoAXjd4ZElpk3A/iIB0O6NwolSjcMNPxW/mS+cAXjh2Z0lpfIM/iIN+OqJwo1Skb8VOxm/oSugAWDVyY0Vpg2o7hpxjNqFsolKkbMRNxW7oSOgAWTR1Y0hph2k+iJNTO6Jvo1SkcMNQxm/nS+cA",
        "executive/vault": "ak9laDBbWooegE6lIqQ6lhqQSLYitz/fHuAAVUJgXzxnZnFHkHh2ZahCmyebRbwkvkLgGOQARj9cYC1ocG4gj4ZwOKRGoyykRcAjwT7hFuMANTJQYiBjZXIMgXFaGJtLoy6lSMApw0PhHOUARzZkZjJmb4g5hH2HXHpeo0KjX706wlziMOcAPi5lYzJebYIwd3yGSF5goEKfX8A7wFzjMOYAW0VgbC1oX4ghinSHJ6lZojyiXcA2xFziMOgAVUJnaS5haIkafnyGNoFYojmgX781wlvjMOgA",
        "life/audit": "XDmCaERoj4M3hIGPTI91pFKkdsVNxHXlSOYAWzt/Z0JljYQmdn6RNm9yolChdcRLxHXlSOUAWjt7Yz9pnGwxhZVsRpBvok6jcsNJxXHlReUAWDt4Yjpqm28qhoByMI5uokuiccVIxXLmReUAYjiHZkpmmYA6gY+GRoZ7o1iiesZSw3rmTucAXjiEX0ZllYI2gJJ2QoV4oFSheMROxHflS+YAXTmCZkZiloEueJCOQm91oVKgd8JNwnfmSuYAYkGAakRikoUycoiQTHVyo0+hdMRJw3XlR+YA",
        "life/coach": "YTWCa0xriolDipCiQqR4o1mieMJUwnPmS+UAYTWBak5li4g5fZKjOGp5o1qieMVUw3PmTOUAYDaCalFki4g/dJGiMGt5olqgeMRUwnPmTOUAZDaFa1Joj4k/fJSiK3J8o12iesZXxHbmUOYAZjmGaVJnkIRKg5CMYHB7olygeMNUwXPnTOUAYzaHa0xqkIZEiZCPQqV6o1qieMJUw3PmTOYAYjSEaktrkINEiZGQQ6V5pFmkecBUwnPmTOYAYTWDaUpojYk6hZCQSHZ6o1qiecNVwnTmTOYA",
        "life/day": "YjaCakxpiopCiYulRKR1o1eidcRUw3TnTOgAYDWEaE5jjIhJfY6kXml4olqgdsRUwXTnTecAZC6BW0tenEAnRYE8QkJ9nVydecBUwHToTegAYTSAZExmlYQ4hIZvSnF4o1midsVTw3ToTegAYTSAaElkjYQugo2PNnp2o1eidsRTwnTnTegAajeCaUpekYYncYiUNmp1olWfdcNUwHToTecAbDiDaktfkoombIWUNWN2o1egdcRUwHToTecAYTOEZUpomIQ9hZB+Np95o1ijd8VTw3TnTOgA",
        "life/desk": "XzWAaEdojoU8hoSLTIp1pFSldcRQxHTmS+YAXjuBZklnjYZEhoiJWXJ2oVaidcNRw3TmTOYAXjqBaEhojog8hoqJVX11olWidcNRxHTmS+cAXTV9ZEVliIU2hJB0TIJ2oVWidsRQxHTmTOYAXzqBZkZmkIQ8h4mLTn52o1SldcRQxHTmS+cAXzeCZkdlkYU5iouMSnt3o1ajdcRRw3TmS+YAYkGCZkhikoU3gIyMUHt2o1akdcRRxHTmS+cAYj6DaEhmkIU8homNU4F2pFWldcNRxHTmS+cA",
        "life/errands": "YTuCakxoiodCho+iVIB4olqhdcRUxHLoUOgAYTuEak1ojIk+gZCiX3d4olqgdcNUw3LpUOcAZTqCZEtonnU6gYR2NpZ5oVmhdcNUw3LnT+cAYTeAa0priIlAiY6iPaF1o1ejc8NSxHLoT+cAYTqEZkpolIQ/iI2JTop6o1qjdsVUxHLoUOgAcDSGalFhlIs4aJKQJ2B5olqgdsRUwHLpUOgAbDqKalFomYo8f4yVMHF5plqkdsdUw3LoUOcAYTiCZU1mj4BKhXODaZJ5o1qidcZUxHLoUOgA",
        "life/extras": "Xjd+ZkppjYhCiYSDQKN2oFegdsNRw3XmSuYAWzd7YkpqkGhCiJxeP6J3oFihdcJRw3XmSuYAUzR6WkdrlE8/iqg3PKJ1nFegdr5RwnXmSuYAUDN4WEZkkk80hKg4OnN1nFeedcBRwnXmSuUAYjeCaUpniog+jZKkS4V4pFijd8ZSxHXmSuYAYDaBakxki4k8h5OjRHx5o1mjeMZSxHbmSuYAWTKAYFBkioVpZpOjik57o1qkd8hRx3boSugAZDuCak1mi4lEgZOjUo55pVqmd8RTw3bnS+gA",
        "life/habits": "XTN8ZkZmiYI5hn6HSHlzo1SjcsVQxHTnS+YAXDl9ZkZliYM4g3yIRXVyo1SjcsVQxHXnTOYATDx1Vz9oinA+hoN8THp6nVyidcVRw2/oReUAXTR8ZkZnioQ5hnyESIBzpFOkcsVQxXTmTOYAYTiHZlJglYY0YI6OPEh8pFygeMZUw3XoTOYAXDR7XkdmjIA9hYRvPaB2oFehdcRSxHToTOYAVDR8YEdqmmc+iZNMPKR4o1ikeMZQxnXoSOgAXTR/ZkhmiIU3hY2iRIV3o1ejdcZSxHTnTOYA",
        "life/measures": "YTuAaUVojow1i4qQQ4l0olOidMBOwHXlSeYAYDaAaUZojow2h4qQRH90olSidMJOwXXlSeYAYTuBaUZokos2iYiQPY51olSjdMBOwHblSuYAYTeAY0dmjYc2h4N+PY10oFSgdcJOwHblSuUAYj6BaEZokoY6iISJTo11pFSldMJOwnblSeYAYT2BZ0Zolokyh46IPol1o1SjdMROwnXmSuYAYT2CZ0Zmln0wfKqAH351o1SjdMROwnXmSuYAYT2DaEdokIU4ho6UPZF0oVSidMBOwHblSeYA",
        "life/physical": "UjR9YUdri31BiZOaPqJ7nlugeMJSwXTmSOUARzZyWj9mh2YyeKBtIYd4l1ibeL1Mu3DmPeQATDdyVT5liWIyeaFgJIh0lVWbiLRXvHjdQuAAUjJ0Yz5ogX0zgIqQNpVvnVCfdMBLwHTlReUAVTJ+XUZkmHUzfo12SH56nVqffsJSwnrnSOYAVDp7YDlhlH0lf4eBNYRvo02jhMFDxHbnNOgAVjp7XTpfjnwofIaDOoNsokyjgsBCw3boNOgAWDJ7Zj5ki4MvgIGKQIpvoU6icsFIwnLnQ+YA",
        "life/play": "YTSAaExmiIZAhY2iP6F1olegdcRRw3LoSOYAYTSAZ1BjiYU6eI6iNWh3o1qhdcVRw3LoSOYAbTeAaE9iiYY4co+iM1x2o1mgdcZSw3LoSOcAZDWDYE9fjYBEgJpwOG55oFqfdsRSw3LoSOYAYzZ4ZkJjgoUwiI2gOHhuolCib8RLw3LmSOUAZD16YkZahX8ya5GZOHVunlCdgb5HwXjmReUAWH99eT2XioBEuYyeTNputU68lrQrvXzkPOUAYjCEZlBjjYY/hJOjPnF6o1qhd8ZSw3LoSeUA",
        "life/reading": "aDSFaVBolIBCgoyKUot8o12jeMVWw3PoTOgAZzeIak5pkoI9gpOHQoZ7olugeMRUwnPoTOgAZTqIaFBhlYY4eIyUSG96olufeMNUwXToTOgAZD6GaUdolYQ2gIuLPoV2oleidsJTwnToTOgAZzSFZ1FjkIhAf4iOPG16o1ugeMRVw3PoTecAZzyGZk5jkIY5foiRSHd6oVugeMNVw3ToTOgAZjyGZlBhkIc1doqUR3V6olugeMNWwnPoTegAYDJ/Z01jiYQ2eYeRM2h6oVqgeMNVwnTnTecA",
        "life/study": "XzR+aEZohoQ6hIqgSJV1oFagdsJQwnXmSuUAXzN/aUZoiIc1g4OXRX10oVSgdcJQwXblSuQAYTuDaUhnkIk2hImWQXx0o1SgdcNPwXXmSuQAXzN/aEVpgog8iJaEVJV0pFKkdsFQw3bmSuYAXzN/Z0ZojYQ2ho6JP4p1oVSidsFQwnbmSuYAYDqAZUdlmXoyfp17RHh1olShdsJQwnXmSuYAXzKBaERploQwhpZ/MH52olKjdsFPwnXmSuUAXzOCZkVlln02epqENIJ1oFKidrdRu3blSuUA",
        "life/suit": "bEKCa0hqjIg8ipGjPKZ4pVeld8dRxnboSOgAZjmGaktpnIk2hYh+S317p1imeMhSxXXnSecAZzWGakxmnIMwgoqVSJN7plmmeMRTxHboSegAZDCGak1rnIo8ioiFU4R7qVmoeMdSxHbnSuYAZDKHYkxhkIRBgpqgO598o1uhesVTxHbnSuYAZS+LaFFglIota5ukLUx8pVqjecdTw3boSuYAZjeKaE1flIsqUJulNi17pFqjecZSxHboSuYAZzOKaE1llIowf5qlNGJ8plqkeclSxHbnSuYA",
        "life/surprise": "XTZ7aUZohYM7hICRRpFxpFKjccVMxHDoR+YAXjh+aEdnioQzgoCRQnpyo1OhccVMwnDoR+UAXjaBaUhkjIcwgICSN29ypFKgccVMw3DoR+UAXjV+aUhmhoU7iIqUNnxypFOjcsVMxHDoR+UAXzZ/YUtkgoNFg4qGOIJyoFSecsRNwnDoSOUAYTmCXkxmjIZHhY+EOYh0olSgcsVMw3DoSOYAXzl/ZkRmkIU0gomIPYhyolOicsVMxHDoR+YAXjN/XUZjkG80dJN6Mn10oFSecsRNwnDoSOUA",
        "life/weather": "WTJ6aUZmgog5f4eiN5BxolKjcsJOw3DmS+YAaDyEZk5mjoREhICISpp6o1qiesVXw3rmVOgAZjWGaFRkjYVIdZOgPYJ+omCgfsRbw3vmVuUAXDV8aUhohIk8goqkOZd0o1WjdMRRw3PmTuUAXTh+Y0ZlkIA1hpN4Pn14oFqgdsRUwnPnTecAXTd/XENbln4od4Z1Llx2oFOfdMVQxHTmTeYAWjR9YkJjiYQ/hXh9YH1yolChccNLw3DlR+UAWjl9XT5ghYU+hXRzWnJwnk6db8NKw2/mSOUA",
        "scenes/bookmark": "Xzp+bUVqiYwyhHuRQnhypFGjc8JPw3PlUOQAYTl+a0Rph4swf3qQSHpyoVGgdL1QvnTkUuMAYDaBaUhpjoU0g3yOSX11o1KjdL5QwHPlUOMAXzWAakVqjoY1hnWQToJ1pFKkdb1QwnTkUOMA",
        "scenes/holiday-copticChristmas": "VTt4aTxsloQxiox2To1vpkumbsRJyG7mSOUAVDt4ZDxsmX0ziY5qToxupUumbcNJx27lSOMATzl1Xjxqmmk6hpJQWoJvok2jb75LxG/kSuMAVDV3YD5qnGY8hJhLXXxtoUyibcFKxGzlSOQA",
        "scenes/holiday-copticChristmasGift": "XTl+a0Jqi4Q2gYCQTX5yolChc8NOxHTmTeYAXTl8bERpi4UyfoCURXZyolCgcsNNw3TmTeQAXjZ9aUVpjIE3gX6FSIVyoFGgc8JPwnXmTuUAXzR9aEZognVBdnyAToByoFGgc8JOwnTmTeUA",
        "scenes/holiday-copticEaster": "aDuAcktvh448hoCjLo50qVSpc8dUxHTmU+YAYjt2bENtg4k5h3GCLI5tp0+pbcdOyW/mTuYAajd5cEhrg4k5gJaCLXlyqVSocshSynTmUuYAVzdzbj9vgoAyh5x+KIJsqE6pbcZMym7lS+QA",
        "scenes/holiday-earthDay": "YDZ+bERriok3h36WTpZypVGjcsJOwHTkTOMAYzt+bkNrjokuhX6WRnpypk6lccRLxHLlSuQAVTh/XkJsjIlCg493ZHh2olKieMBPwnjkTuQAYTV/aURpgnhAeXuISIdyo1Cjcr9NwHTkS+MA",
        "scenes/holiday-earthDayWater": "bTqOaV5pm4VQfZKbRYqGoWiih8NmxIfkZuYAeTqOa15mmoRKa5CZQnKFoGeghcBmwYfkZ+QAdjyPbV5lnIdNapKbRHCFoGiih8Jmw4jkZuUAdDeQalxqm4VSfZKZSoCFoGeghsFmwofkZuUA",
        "scenes/holiday-egyptNational": "QzhiayxveIImh2yYRIBapDijWsQ2xVvlNuUAOTZhaCptdoE0fmyYVG9ZoDiiW8A4xF3lOOQAOjViaCxqeYA5dW6XWmpaozijW8E3xFzkNuUAOzZdaShsdIA1fGqWVm9WojaiWr82wlrlNuUA",
        "scenes/holiday-eidAdha": "XTZ8bEJsiYY2hn6PTYxypk6lccRNxnLmTuUAWj6Ab0RtkIsyhIORSnt1plCmdMJPxXTlUOQAXTV/Z0Voins6fIOCSIJ1n1Ggdb1PvXTmTuQAXDN+ZkRmgXI/cH6ARX9yoFCjc7dOvHPmTuQA",
        "scenes/holiday-eidFitr": "XjZ8a0RrioU2hn2KRYtxolCjccBPwHLlTuQAWjR6aUBli4UqfYCMPnVwoE6gcb9Ov3TkTuMAXzV+akZig4Y4doeKPnZ0o1Kjdb5PwnXlTOQAXDR8akJqioM0hX2KRItxoVCiccBOwHPlTOQA",
        "scenes/holiday-eidFitrEnvelope": "YjR+akZqiIE7gYKORI1ypFGkcsRQxHPmUuYAYjV+bEdrioQygIKQRYFzpVKldMRRxXTmUuYAYjV/bEZsjYg5iX6CToJ0pVKldMRRxXTmUucAYjV+a0Zrg3pCd4KESIR0pFKkdMNRw3PmUuYA",
        "scenes/holiday-halloween": "ZEJ8b0Zsh4g2g3qXSH1xqVGocsdQyXPmUOYAXzZ9bUZrhog3g3eWSHtyqFGncsVQx3PlUOYAbTuAbUpehog0eWyHPGdxp1CjcshOxnPmUOUAYDZ+bEZof4I/eHmRTHVyp1KmdMVQxnTmUOUA",
        "scenes/holiday-hijriNewYear": "XDZ7bzxtjIovhYCVRopvpkumb8NIxXDmSOUAWz9+cD9wjJAuhoWVToBxo0ykcsBKxHLmSuQAXTZ/bz1uio8uiIKTRYVwpUulcL9KxXHlSOQIXD+Ecj9xkpQtjoiYSIx0qk2qc8BKxnLlSuQM",
        "scenes/holiday-januaryRevolution": "XTZ5bEFrhIM0hHyWP5dspU6lbcJOxG7lTOQAWz19cT1vhJIli4SdOIlvqkyqcMNMyXDlS+QAWD9+bz5whI82joeYWotyqU2qcsFMxnLkS+MAXTWBbjxuhJI2iZKLLotvpEylcLtLwHDkS+MA",
        "scenes/holiday-juneRevolution": "cjSQalVqn4lIiZKCWoCEpGKkhMBfw4XiYOQAbj6Sa1RuqIxIiZyBanyGpGKkhbtgw4biYOQAbTOQaVRqnoZIho+UaXyEpWCkhLtew4TiYOMAajOQaVNpn4dEgJCTNHSFp2CnhcFgxYXiYeQA",
        "scenes/holiday-labourDay": "bjeNb1BvnIZEiZOLUpCBqF+ngcNexoLjXuUAaj2NalRvnohJi6h+YouDpmKmhMNgx4TkYOYAXTaIZklypmI/jq5BPamBp1qogMJYyILjWuYAeDaaclxwsItIhKifLIOMqmmpjbpmvIzkZuQA",
        "scenes/holiday-mawlid": "WDZxazxsdoEvhIGAO5pookqjacBHw2nkRuQAVjlxbTxueIIwhYSCRn5nokiiacBGwmnjReQAVzZ0az1sgnwwfH6FNYNookmiacFHwWrlReUAVzZybDxreIEmhI2AJnFopEijacJGw2nlRuQA",
        "scenes/holiday-mothersDay": "WjZ6bzxuhogwiHabQZprqEmobLhIs2zkRuIAUzl5aTxrl30uhId/P5RupUunbsBIw2/lSOQAVzV5bDpsioMthHKRQotsp0inbcFGxW7kRuMAVzR5aT5oen46eWqPSItspEikbcJGxG7kRuMA",
        "scenes/holiday-mothersDayCard": "Wjt6bkRviIc4iX6QRZByqFGocsNOxXXlTuQAWzl8a0ZsjoU4hoSIRYlzolKjdMBQwnXlUOQAXTt+bEVulIsyiY6LPIt0pFKkdb5Qw3bkTuQAXDV8a0Brj4Qug4yKNYpypE+mc71OxHXlTuQA",
        "scenes/holiday-newYear": "VjZ1bzlugocnhXWcM49opkemarpFvGrkROMAWjt0cDhog4kcg3WdJ3FmpEWkacJExGrlROQAXjZ+b0NskIYfdIGNJF9ypU6mcsBMxHTmTOUASzZrbDJre4AVhJB2FXRgpD+kYMQ8xWLlPOYA",
        "scenes/holiday-ramadan": "YjaBb0hsi4oxgXqeRn52pFKkeLpRt3jlUuQIZjaFb0VljosfbmyOMlx4qFGmeMJQwnjmUeYAZzmHb0ZkiokgbWaILlV4pVCjeMFOwHjlTuMAZTaCb0VohIkbc5GJKF13pFKjeMFQwXjmUOUA",
        "scenes/holiday-ramadanDates": "XT18cEVuiZA2i3+OSYNyqVCocsROyXPlTuQAXT19cEZsiI84g36OS31yqFCmcsVOx3LmTuQAXTZ8bkVriIw2in6OQn5yqFCmcsVOynLlTeMAXjd9b0ZqiI46foGOQn5yp1GlcsROxnTlTuMA",
        "scenes/holiday-shamElNessim": "YjWCbUdslIg0g4WVQox2pFOkd75QvnflTuQAZzaBakVlkYYnd4SSOHF1oFKedr5OvHblTuMAaDSAbEhokogzfoSSMWx1olGgdr9OvnbkTuQAYDeDa0hologse4iUQHp2oVSgeLtRvHflT+MA",
        "scenes/holiday-shamElNessimKite": "VUFzcjxxgZA/kIKgV6Jnq0iqZL5Hw2PkReMAVUFxcjlxgI4zi3icTIVkqUSpZMRFyWTkROUAVDhrcDhvdY8siX6JOJljp0apY8RFx2TlROUATDdsbzhweIcrin53OphmpkeoZ8VExmbkQuQA",
        "scenes/holiday-sinaiLiberation": "Wzl6a0JshoQ1hniHRIZvpU6lb8RLxnHmS+UAWzh8az9slIYshpOELIJvpE2lcMRMx3HlS+UAWjh6Z0Rpgn03gZSAUYlvok6icMBMw3DlS+QAWzd9bEBtkIMuhJCRMZBxpU6mcMJMwnHkS+QA",
        "scenes/listen": "YDR9a0hqh4U+hX6bSJpyolShcr1SwHPmU+UAYDR8a0dnh4Ywgn6bOXZxoVKgcsBRwnLlUuQAVTZ4Y0JhhoAkcX+WLVpxnFGcc79RwHPlUeQAXDV7aUZoh4I6fICXKn1ynVOec75Rv3TmUeQA",
        "scenes/time-afternoon": "YT9+b0Zvh4k6i3ufR5VyplSocsJUxHLlVeUAZTZ+bkVqiIk2h32eRoBypVSmcsRUxHPlVeUAYD9+aEZkioM0foCaPmt0oVSgc8FUwXPmVeUAYTZ+a0Zph4U6hH6bRY90o1SkcsNUwnPmVeUA",
        "scenes/time-dawn": "VzR0aERpfoA2g4prQptvolKjb8JPw3HlTOMAVjp2Y0RngINCg4puWmpwolGgcMJOwnHlTOQAVzR4Y0hegn4qaIxrP09znlSdc8BPwHLlTOMAVzJ0ZUNifoMyhIhuO2xvoVCiccJOw3LkTeMA",
        "scenes/time-evening": "XDmCaz9rlIYwhY2MPol0plCmdsFOxnXlTuQAYjiBakBnkogtgIKPRnZ0pE6kdcBOxHTmTuUAXjaCZ0FokIIzg4KOUXl1pE+kdcBOxXXmTuYAXjOAakBpjIUugoSaQZJ0olCjdrtNvnXkTOQA",
        "scenes/time-midday": "WTZ6ZERogYE4hIGISnpxnlGfcsBQwnLkT+QAVzp4aUBogoYzgYGNSnNvnk6ecsBOwXPlTuMAVjl1XkNggn08fIKJUmVwnFCacsFOwHPlTuQAWTZ4aEJogIM3fn+LUXdwn0+ecsBOwnLlTuUA",
        "scenes/time-morning": "XzSAakFqkYUwg4KGQ4J0ok+jdL9Ow3LkTuQAXzmBa0Nmk4gugIGGRG91pU+ldMNOxHTlTuQAXzqAaUVjlIUweoOERWZ0o0+gdMNOwnPlTuQAXjKAakBrkoYtg4GGQoB1o06kdMBOxHTlTuQA",
        "scenes/time-night": "YDyAakNrkIg0iYWMP4x0plGmc8NOxHPlTuUAXjx/aUJqkIY0h4aLPox0pFGlcsJPxHPmT+UAYDx/aURpkIYvhoWLQH10pFCkcsNPxHPlT+QAWjR/Z0RokIQ1hISJQYh0o1GjcsJQw3PlT+UA",
        "scenes/time-sunset": "XD18a0Rrh4U1iYKUSIpvplGncMVOxXHlTuUAWjt5ZEJniYY2hYOAT3puo0+kb8VOxXDmTuYAWDN6ZUNljII1gICFTnxvoE+gb8JOwHHlTOMAWDJ6ZkJmiYA0g4GRPJpvoFChcMFOwHLkTOMA",
        "scenes/weather-clear": "VjN4aUBngYo2f4alUnJto02ibMJKw23kSuIAVTJ1ZjtniIYrhX+AOn5ro0qkbMNJxWzkSOQAVjV2Xz9ik2olbYZPMk9vnUydbsBJwG/kSOMATzN2WjtnmE4wiIwvK6VwnU6gcL1KwHDkSOQA",
        "scenes/weather-clearNight": "MzJTZyJmXIISg2t7H51LpS6lSMMqw0TkJ+QAOz1QZR5lWoIShWh4FKNIpiymSMUoxUXmJ+cAYkBgVCpNa2MRa4FNJIlDkCaPRrkovEjkKOMALDBQZCJiW4APgm51EXRKpCylSMMqxUfkKOMA",
        "scenes/weather-cloud": "TTVyaTxqgIUxhnaMP4pppUqlasVIxmvlR+QAVDp2bDlrgIgshXSQPIBopEikasVGxmvkRuQATDF2ZjxngogshoSKM4pro0iiasNHxGvkRuMAUTV4YzlqlnUtiZJkR5RspUmmbMJIxmzkSOMA",
        "scenes/weather-cold": "XjN6aERqjIU0hoCBQoBypFClccFPxHHkUOQAXTV6aERoioY2hnpzSHRxoE+gcsBOwHLkTuIAXjR8aUVqhYg8hnB8WnxzoVCgcsBPwHLkUeMAXjN+aUJpjoczh3yASIB0pFClcsJQxHLkUeQA",
        "scenes/weather-drizzle": "SjNsZjtod3svgIGIPZZkoEqhZcJHwmTlReQATztraDZpcIAthX5+Lp5joEeiZMNFw2PmReUASTVqZDlicH4oe358OGpjnUadZMBFwGTkReQATDZvZjhofXsugneHLZtjoEagZMFFwmTkReQA",
        "scenes/weather-dust": "WTV6a0Rpiok5gnyUV3RypVClc75Qw3PlUOMAXDt+Z0Bmk4Uug5R2OXdyo0+kdMJOxHLlUOMAWjZ6V0BblnQpdYpXNltynU6dc79OwHPlTuMAVjB+YUBklIItg4VyO3R0ok+idcJOwnTkTuIA",
        "scenes/weather-fog": "TDhmaDZob4Mpg3WdOIVeoEKgYMJAw2PlP+UAOzVgXTBlan4/cXKbXF1cnj+fYMI+xGLmPuYASDJpVTVihEAne3IqO31jmkWbY8BAwWblP+YAVzhmZjhjdXssfYyGRIdenkKeYcA/wmPmPeYA",
        "scenes/weather-hot": "YTV+a0driYc7iHmKTol0p1KndMVQxnTlUuUAYTWBa0Zrhok6ipKFV4l1plGodcRRxnXlUuYAaTB5VkdYkFQ8gog5PX1zmlObcsBUwnLlVOQAXjV+ZUJlkIM0kZJlM4p0pFCldcVQynTkUeQA",
        "scenes/weather-rain": "RDdoYjVpgnY2hXhlUYNmnkagZsBDw2fkROQAQTdnZDZogHw6g4BsWINmnkefaMBEw2fjQuUASkJsby54hIovjnR+VJFmqkKsaMU+yGnmPOcASz5ubzR3h4gyjHaAVpFqqkWtbMRBx2zlQOYA",
        "scenes/weather-snow": "UDZwazRtfIoqin2iKqZjp0KoZMZAyGTkQuQATjluaTVue4Mqi4ZyKqVkpkSoZMRAyGTjQuUAXD90YjdlcoAnhXpsKKNjokKjZcJAxWPkQuUATTZuaTNrdoIoh4R8KKRkpkKnZcZBx2TjQuUA",
        "scenes/weather-storm": "XTN8ZkJojIEygoSXOpZwok+icsBOwHPkTeIAVzJ+YUJlkoAtgXqBRYJ0oFCgdL5QvnXjTuMAXT5+Y0RklIMtgnWASHd0p06mdMJNw3XkTeMAWDB/ZUJmkoMwg4SYP5d1p1CmdMBOv3bkTOMA",
        "scenes/weather-wind": "fDWabGNqpolUh5qgYJuOo2+lkLpsvY/ia+IAcjWcZGRpsYBZjKiGU4WTo3Ckk8NtxJHibOIAgTqaal5prYRKgJV+O3SOpGmkkMVmxJDkZ+MAejSbaF1qqohOhp+gY4GOpGujkMFoxJDjaeMA",
        "tool-actions/adaptation": "PDdcTyVmekYyiHo1Tp1OmDGcTLYsvkvjJuMAPDxYWChpc1YwjHtHSqBOoDGhTLstvkjjI+IAREJdUilmckgujXxASZ1OnjKdTrktvEvgJOAAMjpRaB9xZmUSlXhWLZdIqS2sSr0qxErgJeEAPzNcYCxkcmMKg4VSHnxUojelV740w1biLeMAQUdaWCFiclwgi3xLPo9FnimgRrcmwETgIOEA",
        "tool-actions/adaptflywheel": "NzZTaSJrZHsUhm1nIJ5KpS2kSL0qvkbjJuMANDtSZSZpY3EdhHNkOJNJpSymR8AqxEflJuQANjxUXShlYGYvgnFeSJhJnC2eSLgqwEbiJuMANDZRYyJoYHAhgnBgPpBKoyylR7oqvkfjJuIANDVSZiFoZHMMgnViH4BIpCulSMAow0bjJuMAOz9WYSJmY3EeiHBjNnJIoSqhRrsnwUXjJOQA",
        "tool-actions/adr": "VD14YjxihoAngIGbQXtsnEudcLxLvnLkSuQATkB0ZzZogoUiiX+jOYJnp0WnacNCyWrmP+YAUk10bThvg4wmkX6mO4ppq0WsbMREx27lReMASEJ0dC94hJUenIepNp5nt0K6Zr5C0WnlQuUMTTZ4ajpmi4gbiImeKnZsp0incLtIvnDjReIAUVhzdDN2hJMkm4CwOoxkqD+lZLw/uGjkP+QA",
        "tool-actions/agenticready": "RkRYaiJaUZEahlamP4A+qxelUs8qnDXYIeAATUFdZSZdUpIeiVirQ4M+qxamV88woDvYJOAETUpYaSdjYo8klYScRpxAphimXrsvtjnYIN8BPThRYxtjV4galXWVPI1AqhuqXMAvrTnbIuABPDdRZhtlVJAgjlmqRoI9qhaoYMAzpjrXIOAEPlROcx51UZwkmlS3SJY+rxiwUtc2rT7UI90E",
        "tool-actions/agilecompliance": "Wj19XTxgmmAdbaRvG3p0pEymbKtMrXDkRuMAW0B8Vz9alWMiaJpvJHV0pUykc6VLmHDgSuAIVEh5YDdimGwYdJd8Jn5ypkiocadLrXHgSOEASkZkdy5xbqAOjoulHqNYtzSxWbg0tF3kMeYMUzx1aDlpmG4QhJhpHnJsqkWrbbdOtnDlSeMIVkV4VDJXjmcgepFqPHBtoEWdbo1Khm7fSd0M",
        "tool-actions/aikillswitch": "MTRLXiRiUnYzfF53VndImi+cSb8swEjiJeIANDhKXiRjUXgugHiJToBDnyqeQsAowj/kIOUBMkZCYx5oQIAnhF2FS4Y6oyGjPMIcxTjkGOgBKjxBaBpqT4gfhoWFPX8/oiikQcMjxUHjHuUBMjZUXidlbGMRgnpPJIBNojOjTsAuw0rkJ+QARVJUZidoTokoj4qbQn42mBuYP7sjvT3kHuUB",
        "tool-actions/ailockin": "PDtOWiFeUIogjGB6R348qheqXMk8nxvTJOQBO0xPZB5pY30hkIx+QoQ+qxitV8w4oifSJeEBQkpWYiReaH4tfXWDT3pBphuhU9A6myjNJt0BLzlHYBtkToMckmKDPYE7qhirWs08oR/TJt8BNDdMYh5iVoUckFCDQIQ8qhqpXMo6qhzVJ+ABO09SYCJta3MljaB3SIA7qBioUtY+phLQIt4F",
        "tool-actions/aivelocity": "UDxgXSpaXn0afHh2MH9ClSaVS7gkvEHiEt4AV0NmZDBeaoAngIR8RXxBmySXSr4fvkDkFOQAUktgbChmZosUjX57L49CpCSlT8IfykbiEuQARTtWbiFqZJAbjXeAPIdHrCquSMIkyUnkH+MAQzVbaSVlaYgShn55JnxSpzKnUsUtxFDlJeQATUdgWyZYYoAhgXB6QHpFlCiSUbsqu0rgIeAA",
        "tool-actions/andoncord": "UzVyYUJigno0gI5jMHdunU+gcr5KwnblRuUARjxnYDJmcIE5foV7UnFgm0KdZLs8wGTiN+QARTlmXTBmbII6foKDVW5enECdY7s8wGTjOeMARThkZy9mboYqg4KARoBcoz+jYL48xGTlOOcASTRqYzhgeoAgeohtLHFmoEWgab9Aw2vkOuQAU0NqWDJZbIIsfH97SHBblzyXYLs8vmPiOuEA",
        "tool-actions/aria": "RDtmWyxnenUugo94TpBSojSfULQvvUXiJOMARjxgVytidXYugIh0RpFLmTCXSLosvUDjHuMASE9gbi5xd4AhjpJ8PJxLqjCqTL4svUTjIOIAPD5bbiZqZ4QWhYV3LYpMqjCoSsQsxETkJOQAQD1cbidrboMYiYl7LIROqTCmTMMsxUblJOQARmFacid4aI8pnXyQQo5ApyqqQ74nwETjIeIB",
        "tool-actions/assessment": "MzdWWiJmdHEYhqZ/Nn5SozCkVMMuwlTlKuQBNDZaVyJmbHEdipaGOH1UpTCmU8AuvlDjKOIBOkJdVCVoeHAskJqDSH5UozCmVL4zwlDkLeMBMT5RbB51Zo4anpaMOphLri2wTr0vt0rjKOEBOjRaYCZmeH0SiZ6GJoVVojakVsIzwlbiL+IBOVVcaB12aoYfnWicPK1SqC2pTrcotkPgHt4F",
        "tool-actions/auditgame": "VztkXSpEV4UPYluCLmM4jhZ+TrIweyWtGrwFUz5eVypLVmwcaFt4Nn89lByJSsYwnSm7HtEBU0lbYylXUY0gflyIQJU5mhmPQ8UvpBy9HdMASj5MZiFkRpEcmFSOP6c1pxaqP8cwuCjYF9gEQzJQZCBhVpINjWeIJpU6qBapVLQ0rzbVGtsAS0peZiRWTJYSe1aMLoU/qxybRsoomzzBHM8F",
        "tool-actions/batchgauge": "STtYUSdPVHYmc1SaRm47gBuARqsmrDzbGOAAUEBgWCtVW4AugWCiTno7hxuFSbQmtz7jE+MATkJdVCpRV3steWuNVHo8ih+GRbQntzrhF+MBOzVUXSdgYmkhfnhcPIJLmzCYSLgsvEPeJOAAQTZmYy9ngHYckIBhJ4xcozyjVsM2wlLoLuQARj9cWS1YZncSbIqMIINOljSUS7ssu0bgJOAB",
        "tool-actions/bilingual-compass": "TjV2ZTRpkI0ZiqSOGpBmoESgabdCt2jjP+QETjt4YjRriYwhkJmPKJJmpUWlZbNCvmPiOuMFWEJ8aDlqipYeh5yaPIpnq0aqZ7FEwGPeO+MFSzRxaTNugJMglZaWN5ZlrUKtZqxBsGTeP+ENTDNyZThlgpAhipqZL35mpkilarZHt2jgQOANVkWCYThmkogklJiaOJFsqkanaKA+omjePeIM",
        "tool-actions/bilingual90day": "QztrUixikmoZh4NaMIRmoECiX705wGLlNuQATkB1YDJomXEYkYthMoxoq0CrY7E9sGPjOuUATUBzYzBomXMdkY1mNI5jrjytX8Q5yF/mOOYATER4ci14moITrI5wKaBrwj/FY5o5sGTjPOUMSzRwYzBjh3MUiohmKHZkqT6qY7k8xGXiPOUBT1N0bS92lngcoIhyNKVqvEK5Zqw8sGXkP+UE",
        "tool-actions/bingo": "RTtpYDBmgXwlfqB/P3tfnD6dX8A5wWDnOecAQjpkXi5meX0pe5yCQntemz+cYL86wGHnOeYATEBoXDJheYAne5iARXpfmz+bX8A6wF7oOOYAPjdgZihpgHwXf6V9K4NcnDudXsA2wF3oNOgAQTZjYi9lf3cbfKZ6MHlhmkGbYr88wGLnO+YASEBmXi1ihHklfKF+SHNcmDuaXr04vmDnN+cA",
        "tool-actions/bionicbank": "ODZWbB5tYokPiWmIJIxIrCqtRsUnyEToJOYAPDxdZShlZX8bfGqHLntPpTCjS8UrxEjqJ+YAOD5YZiZkZIIVeHSLLXxMpS6jSMUqxEfqJuUANzdSaSNpWXoWgmh8JotIpSqlRcAoxUXnJOUANzVUZiNmWnwRgmh7I39JoyyjRsIoxEboJeQAOEBYYyJmX4AWhmp9KnpNoy2kSMMoxEboJuUA",
        "tool-actions/bioniceconomics": "YTV7ZUFZgY8iapOpLlhuoE6dc7tRu3TlTeMAXjxuaDdacosacHqhNG9anjiaXLE8s2DiOOIAaE18bEFbk4gbaaagNm5joECdaLxCrWriNuAASz9icSdvcogNkYd8JJtSujG2VLowsk/kKOIMSDVgaSpicoMOhoR+G3VWrjOuVMMwwk7lKOIISkxgZR9eXYgRimyEMnxImiaaTb0kwEXlHeAA",
        "tool-actions/blameidx": "UzlyaDxsgYIngpKJK4ZtoEyicsBKwnLlSOQAT0F4YjRyn3oglZBdPaJoqkiuaLhDzWrkP+YAVT96aDppjo8YeKKFJ39tpkumccZIx3HmQuUAOUFecSR0bpcYlH+JOo9VrjO0Wsg0113mM+gAQDViaihob5AYi36NLoFcpT6mYMI8ymLjOeUAVExsaixgbpUVh3qoOHpYojacW740tWDkNOQA",
        "tool-actions/board": "PjldXihpdWUiiX5RPYlVojahV700vVjkM+QAPj1eXShndGwmioBbQItWozikWMA2x1rjNuUAPz1jVypkhl0wh4RSTXlZmzmcV7g2uFjhM+IBPDpgXyhufGIilIFXOZNVqDaqVsY2ylfjM+QBRDdmWzBjeGIahohUI3xdoT6iXrw8xGHiOuIAR05qZS5vjW4fkodjOJRcrDytWcQ6xVreOOIA",
        "tool-actions/boardroom": "OTtXYiRlbXEcgId5PIFImyubRb0nv0TjJuMANztXWiZkcWoqgIx1SYNAmiSYQL4ZvTzkD+QAPkxdYyhvfHAoj5CARYk7nB6cVLgovkTiEOcAOzdcYyllbHQkdoJyHH5WmjabVLswvVTjLOIAMThWZCJhbHYKfYZ6G3RImiybSL4mvUjkIeIAMzxUXxtdXYIbfmyXL2hAlCKRP7sYvD7jFeIB",
        "tool-actions/boardtriage": "TztvZTJjhXocf46AOnxst0G4eNc5wmzQLuMMTjxqYzRigHYjgIeAQ4Bjrjyvepw5voTOLeIMUD9vYDVignQhgoR8QIJst0GzjNg8voTOMOIMUDVuZDZlioIhiY5oNpVuvUK9cOA8o2nCN+AMUDRsZThjhIYeiINzL3Rst0O6br5BtWjOOd8NV09qaDJgankkfYJ1QIZdpDigWMczvmLUNN8F",
        "tool-actions/bubblekit": "RDtkWClgdoATfYqdKndVlzOXVL0xvVTmMOQASDxoYC1edIIbfISbM3tanDicXcAzv13lMOQAQ0FeYChkbYsUgoWqLX9ToDKfVsItwVjmKOUAOTpbYiVpbIcQioalLIdVpDSlV8MzxFflLOUARDRoXC1ddIMUhIqgH3RcnjqcXMI0v17mMOQAR0tpYCZodo8cnYKxMoRboTakWrw2vlviM+MA",
        "tool-actions/bubblesim": "UDp1ajhsh4csi5KYN5lpqEmnarRItmnkQuIATT91YjVvlngmkI1iMqRsq0mqbLVGsWvlReQESD5zWzJsmG4kkItTOKhspkepaLNEt2jkQuUETjd6by5zkJYbpouuLp9rskS2arxFrGrlReIMTTd1bDRthI4bm4yrMIdprEWsa75Fv2rmROQAW0d4YzZri4cekoycP45sqkeqasBFv2zlReMB",
        "tool-actions/canvas": "PjpfUSxleEQwgX9FSH9anjmgVcIwwk7nJ+UBPztgVS1ne2AwiYFMS4ZUozWjTMMtxEblIuQBRkZdVjFqcFU6i3xKVotOojKiTcAuwkjjI+MBM0JUZCNzblQiln5FPpVIqDCqRr4qvkThIeIBND5XZiZtdk8RioJKJoZOqTKoS8csxUjlJOQBPFhabiJ4b5EnnYygPoZIrSqvQbYmvEHiHuIB",
        "tool-actions/capex": "QzNcWzBcZX4ieH6EEIhcmD+aXL06v1ziM+UAPztRWythZ18hfn5RFJZOnjagUL0zv1DjKuQAO0JGaRpkQocOhU+YJIU8pCKlPbwgxT7jGuQANkNMdBh4VJoUnGSmEqRIsC21SbEzt0njLeAONzxUaShqWYUPi2CAGH1OpjKnUMEwwk/jK+QBRFRXcyZ3X5QVlFGdEKNMpjCpT7g3v1TiM+MA",
        "tool-actions/charter": "NTVXXSZndFcegopPPH5UoDWiVLkyvVXjLuMAQz5lXTFqhWMnjIpXPJpbojukWrw1vFnmMOUARENgWi1mhmQqjoZUTJlZpjipWL8yvVflKeQFOTVbVydqfFgekIpIOohaqDepU8IzuFHkLeQBPztaXy5qjFwclI1NJIFapzqpWsY2yVblMuUBRE1jXCpqi2IjkIhVPppeqDaqUsYwvVDjKuIB",
        "tool-actions/clapforred": "KjZJWxplXHwnfVhuQ29GnSqdRcImwELlIOYAKjhCZhRnTogeg0t4O3U7nB+cOcAYwDfmEuYAOT5KXSRmU3U1hGhtWYY4mRyaP7wZvj7mD+gAKjdHZxhqVH0fgmF2QIJEniegRMEhwUDmG+gAKjZGXBhkWH4jflFuP25BmySaQMAevz/mGOkATDtjXShXUYckhEegRHA3kBiMRrIbtz/mEuUA",
        "tool-actions/claylayer": "QDlfYChdcXUQdlJ6LYBRmDCWVL0svFflKuMBQjtgaS9kZYEggoiBOYxUpTaiUr4zu03lKeIARkRgazJnb4wkgV+YQo9SpTaiUsIwvE7mJOMBOzlcayZraokVkpF2M5VOrTCuTMYsykrlJ+QBNTpWZCZoYH8TgmxwH5pMpy+oS8YqxEjkIuMATk5kayxfZo8hfmCoQYlLmCyUTLYqtkvgKOAA",
        "tool-actions/cloudbillshock": "OjVSaB9vb0snioNFQqJQnzGjWLgvvVbkKeUBOz5aXR9mb2wchYlQRYI/lyCYSrchvELkFuYBPkBdUCVodE8pi41DUIJBkiCVW7Iwt0viGugANTZXbB5scm8Pg41RLoNNnyugULwnwFPlIuUBPDReaCRpd28NgI1MKH5VnDOcWLwvvljmKOYBMj5RXhlnamgSgoRNMXJImiiaTL0kvVDlHuYB",
        "tool-actions/cognitive": "YDZ7Y01ofoJGgpCDNIJznlSedMFRwXXlUeUAU0Nxaj5re5Izg4SIMJNppkunaslJyGrlR+QAWEh6cEBwh5UvjouTP5VvrE6tccVOx3LlTOMAVDh1ZjxnhIImhoeWMo1pqEuoashIymrkRuUAVDdwYjxidoUkfISNJ2pmokmjaMNGxWniROMAYFV2cjlofJEohoKqRINepjujXb04wl7jN+MA",
        "tool-actions/compdef": "VDl6aDxqgn8sg5SDRIRyn0+fdsJKwnjnRuUAVTp+Zz5pi34ngJ2FQ4Bxn0+edcBKwnfmRuQAVD57aD5rh38sgJ6IUINwnk2fdsBIwnjmReQAUTN6Yjtnin4jfaV9OX50m1Caer5Lv3nmSOQAUTJ4YjxliXgcfqB+KnVym06beb9IvnvmRuQAVj2AUTZalG4me6WARXxslEWUdL1CvnjoQeYA",
        "tool-actions/conway": "ODxeUidddVcQdX5NJXRUojCiScIou0fmIeIAPT1hXClidW4SfoBaJnxcojSjVMAuukjoIuMFPlFeYiZrcGIYjH5cOpFeqTCrTsgmwUbmHOQFL1ZLeh+JbHYVpYhoNp1Brye4P7gnuDzjGuYFL05RdB6CbGwMnYdqIZpJrC61RbsvukLlIOQBNXZThhyUc38YtYZ1MsNG2STcatgZ/zbnFOgN",
        "tool-actions/cultural-debt": "jFaGdFxoe4g3gHuSUohUmDaTbbNGvWDhJOIAjWyCilh8fKI2lH6kTp5UsDSoa8JGymDnKukAhVyCelZwf5A2jH+XUZFYpjyjbro/y2PmIOMAYTR0ZU5se40+loiAWZRsqVSqbMRQw27nRekAUD5+ZlBrkX08jp5qWI51pVenc8NRxG/mSugAj1WKblpuh4xFl5h8Y5ljqUSpf7pOy3DkOOcF",
        "tool-actions/culture": "STxrYzFqfn4wf5B1UnVlnESdaMA/wmrmPOYASjttZDRqgX43gJh7WnRmnUacacBAwWnmPOYARTxmaDBvd4Q5hY1+W3plnUSgaME/w2rnPegARDlqaDBsfoIwhpN5U35mnUWgacFAw2rnPugARjhvaDFogoMcgJh9M3ton0agasBBwmvnPucATD9vYC1kg30ogJd7UHpkmEKYZ709wGrmPOYA",
        "tool-actions/datacontract": "PjteXSdmdnwhh5aQO5VWoDahVL40v1LkMOUBPzxdXyZmdIQgjJSWOZlTpjKnU8ExvlDmKuQBQkVhWyVpdIQhko2VPJtWozOlUrYytFHjK+AFNUNSbCN0bYwcmJOWOZtOrDGwUr4yv1DiKuEBOT9eZChveoQTj5mXJYtXpDimVrQ1tVTiLeMFRFJgZilufIwekpKhOZlOrDCsT8Utvk7jKeIB",
        "tool-actions/datagov": "PzdpYShsgYMtipB4P55eozyjX7g5wF/kNuUASDxwYTBniH4gi5RvPJpmqEKpY706wmLkNuUASUZyYi5pjXgaj5ZkN5JnqUKpZrs+tWbkOOQAPz5oZiZwhIMXlpt7NJRgrDywYbg5sGPlNOUAQzZsYCpph4YXjpl9LIRhpD2kYbg5sWTjNeIATFVtbyhxhqYempeYOphgsDKwT68vsFHjKuQE",
        "tool-actions/datamesh": "RzdsUi1djF8UeJZkHn9joUClX7tBwF7bQNwAQjpsUiteiWQVfJZsJ39mokCjYrg2vGDeON4IQUZqWy1ojmkXhIN6MItpqUSrYMA4wF7bOtsEMUVUaRxyZHwSkXaAJphZrDOzY7YyrGDfNuIMMz9Xbh5waoEMi29+H4dZuDC9bL0z6mrgPuIMOFteZSB0eXoYk2x9MKBdrDi0YpYwsGDcPdsE",
        "tool-actions/dataslo": "UTpXVytNTnYgbllwLpA3gBl+R6guqT/cIeAAVzpeVzBRTXwhdlt+LJw4hR6ERq4tsDzaIeAAU0VaXDNZVH04fmyUVZQ8jSCMQrQvtjzdI+IBMUBHbx9vS48WkWCgLZlAqiqrP8Aoxj7gJOIBOThRaShoWooRhGmeIHxMpDKlScAww0jgLOABT1VYbyppTYwhj1CXPY04mx+bPrgpvT7dJOIB",
        "tool-actions/dataswamp": "SjlsXTZocnssgIOFS3tjnEWdZL8/wGTlPOUATDtsZDZodIAqgIGPSYBknkWdY8A+wGTmOeUATj1qXjdmcnoygnaEVohgm0Kcab08wGjlNuUBSjZsZjRqc34jgIWKOoBjnESbZL0+vmblOuQASTZqZTZob4AggoSLMn1mnUadaL4/vmjmOeUATztvWzZjhHYufoSGTnRil0OYYrw+vGbkOuQA",
        "tool-actions/detector": "SjpuYzJle3sifop4LntmnEScZsBAv2bmP+YATDh0YDZkhHYmfZN2OHtpm0ebaMBBv2jmPOYAVD5sYTBofnwqgJZ+Rn5mnEScZsA/wGjmPeYASzVtYDZofH0mfJV8QXpmmkWaZr5CvmbmPuYASDJrXzNhfH0ieZN6NXNnm0SaaL9AvmnmPuUAVT1wYjBmgX0mfZOAQHtkmEKYZb49vmbmPeYA",
        "tool-actions/dodaudit": "QztuUDBhdYAhe5CgTGtfnTuXXLo2uF3kNOEFR0RpZy5scYYxkm+NUIdkqDymc7MzpUvdLOANSkBmXDVkcXc8g26JU4xaljmYcbI0vGCdMN4EQDhlYy1odIUej4yiOYRdpzymW8I6xlriOOMATDZvYjxlf4gejZGjLnxkqEaoZLxBzGLiPeMAUlVmbC1nZ40bi3ySOIVZpjWjVMgzvlThMeEB",
        "tool-actions/dpcanvas": "KTRFYBZsR4A8cE6JZlhCmSabP8Afvz/kFuQBLjtKWyFoS3hFb1SIZl1FmyqcP8AfvzvmEukAPD1aVxxgYHowglWYYHg6kxyUPL0VvTrkD+UBKjNLbBZtRY0qgH6IVIFDnCedQr8iwD/kHOYNNTRUXSJpbkMMgI04JHpQnTCeS8IqwUjmIuUBTTxfQCFZhDYogZYuUoA4jRiORrgWukLkFOQB",
        "tool-actions/dt_tracker": "ODpdTyBidWgOgpBYMYFSkS6WUbsru1DjJeQBODxfVSRmemwWiZBkNINaoDCiU7QwvlHiKuMFNkRaVh9rcHEfloeKPY5Soi2mVbsyvlTgL+MBMT5Ncht3Wo4XooWROJxIryuxS8AuuUvjJuIFMzhUZyBsbYQOk41kIo5SqjGqUrYym1LjKeANPFZeaBxvdIcSlIqULZxHryWsQaQnq0PeId8F",
        "tool-actions/dumbpipe": "TjZmXjRjfHMaeXhXLYxknUWgZsBCw2bkP+UAQj1gVTJnaHJLfm5gaWlZmzydW8AzwV3mKuYBTz1jVTNmbXVGhXRpaHBcmkGcXrg5wmDkMeUBQzdgXixkb3YeipeAO41ZnjyjXrU6w2biNuUBQTdgXS1kbXgeiJB0NIRanj6hYLs7w2biNeUBSVJoXi9rkGggkpGAQodXmDabWrI2sWLjLOEB",
        "tool-actions/dumbpipecost": "fDSeZmhemYhSYISePE6VnnifnL57wKDje+MCeDqZY2palIhYXIKgO1WYl32Xn7t8uqbifeACekqVbFpbiItNWmx+PFyMnmyYl8NykqLecN0CiUWldXpupJBgcJCgTGaarn6snMl+vaLjgeIAekGZcGlwsn5Je6aSS2yOpnKolMZyxprmc+UAcGqYdmSHro9oq6Wtbp6eooSln7x0vqbieOMA",
        "tool-actions/eagles": "NDhUaBtpXYAPh212EaNOoCyjUMInwlDnJOcALDhOZRdnWnYnfWpxUYBInieeSsIjwEvmIOgALz1OZRhpWnczgW5xXoVInSieSsAjwEvoH+cALjZQZhloXHoQg250M39MnyugUMEnwlDoJOYANTdXZiBnYH4MgnF0H31TnzChVsEtwVbnKuYAMz5OZBhoXH4PhGx2M3tLoCqgT8Inwk/oJOYA",
        "tool-actions/embedthreat": "TDxjRihPgT4vdoU/Uo85fhuAM64iri3XGd8BTFZeYytqc2A2iYJdVKA8liKWPrEkuzfaHuABRkxeXiZlc3EoioBWRJtCoCWgPLMkuzbdIOIBNzRUZh5qXIQQkWiNIpRKrC2sSsAsvkjiJuEAMTNJYx5mUXIOiI5nIIBDpCumRcAqwkbiIuIBSFNWZx9xbH0en3djO51GqyesP7YmszjcIN4F",
        "tool-actions/empiricism": "ZzR8YEZeiYE5gZh0KHtzmlGZdr5OvnbkTeMAUD9taTxpe4sui4l4JpRmpkioZshGymTkQuQAUD9wYzZri3wmlZNjNptmpkipZsFEymbhQuIASThnZThmdo0tkYh6SJVgqkStYMZD0GDiQOUATTduZTtkfoUdjIxxJnVmpkioZsVFymTjQeMAT05pczBxcqAjn4GJRYpaqjyrXMQ8zFzgOeIA",
        "tool-actions/escaperoom": "PDxSYCVeXH4aemaUN4o/mySaQLMevELjFOQART5gWyxieF0cgYJRNZZMoi6gSr0qvkjoH+YBSkxdZClsb2kdjIBdPptHpiynQ7cpvEPkH+QBMFhKiR6JUqoSpV+VMa1E3ingSLEutEPkIOUNOEJXdid2a4UUkohbJo5LrjCtS8QuxkjmJ+YBRHtmhSiSh4AbsoR0PrZk1DLWS7covEXkJOQN",
        "tool-actions/esgchain": "UjZ0ZT9mgYIyhpJ3Lo9qoUuhasBIwGflQuQAY0V3ZEpmfn04gpN6PJdpoEyeabtKvGbmP+UCZkV1YzpqknI6lpB5Up1opEimZr1Gw2TlP+UATTtsaD5seoIuloxkN55npUumar1LwmnmR+QBVTh1Y0Rll380g5ZsOplqo06karxLwGrlRuUAYEp+Y0ZujHY8l5R0WYxkpUalY7s+u2HlNuUA",
        "tool-actions/excel": "RzVrYy1peXAfgodbPINinj+gY8I5wmXmN+gATj5rYjRphHEqg5RdToNjnUKfZr07wmTmNugBTj9sXjNpgW43iJRYXYVim0GdZsA5wWXnNuYBRjVsZSxpfXYegpRcQINmnEKeaL48wGnmOOYBQjZmYypofm4PgJZcKH1inT+eZcA4wGflNeYAVT11UjZah10neJhUTHtilj+WY743vWTlNeYA",
        "tool-actions/excelfactory": "RjpYXiNbaGoMdntvH4BCmSWZQrwcvkDhFeEARzxVYClbYXIWcnZ2KH5AmyaaPr0fvz7iFeEAVUBeWy9WaGcYcXlvKIZFmiqXQ7whvULeFeAAN0VEcBtyVHgYlGhzMKY9rCSuO8IiwDreHOEAQjpdayhlan4Mgnx/GXNUrTGrSM8sxkHoIeMESmZbbSZyZnYelHh0Opo4oBygPrUmuTvdG+AB",
        "tool-actions/excelfragility": "NjxWUyJjaX0qhIOKRpNDkSaVZa82t1fgGeMBQD5mTCRbfm4jg55yO49UkCqVaLQ0ulvhG+MEP0BhTCNbcnskjoSYQ4VIlSiZZLc6vVrlHuQBNUxUax53YpQdnn6fPJBMqy2uUscryFDkJuMAMjtUXSRnY4MMhoeQHoJRoDKiVMAtwlTlIuIBREBmSiJWeXEigICUQHpOiSqOXrEyuVriJOQA",
        "tool-actions/expgap": "WzNrW0FXd3skaoVvG4hNjT6MQKxyoSTIh9EAXTRsVUdWdHgqZIFuHoNWiUiHQqtynCbLgtMAWzduWkBZdoA/e4RzXG1dkUKSdqNAtITSJMsAUjRsXT5de3sxeI5xS31gk0eVbq9CsXnWNtEATDJmWjlaeHYhd4hjLG5glESVbK0+s3fUNtEAYTl1Vj9Oc38ya391TmlfhECCap08n3jJM8UA",
        "tool-actions/factsaudit": "SzZuXDJhioMde6KKGYVlmUSbaLVEvGjiQ+MBTz1vZTZmd4MghpeNNn1kpUWlZr4/xGXkO+QBS0RsYy9ldIMdhZSBOn5gpT+jX745wWDkNuUBPEZgaid4enUhnntjPZterDewVLg0tlrhMuIFST9sajZueo0djJqVLIBjqESmZMI/xmTjOuQARUdpZy1qeYghjJabOYliqECpYsA8x2PlOeUA",
        "tool-actions/factspentest": "PTxgViddcoAUgIiiLHVYmjaaWL8zvlnmMOUBRD5jXipheIoOgJCyJXZYojahWMMzwVrlMOMBT0RsWi5aiogcg462OHNamTmYWrw3vlriM+IBN0RUbCJxYI4Zkn6wNpVOqjCsUsAwvVLjK+MBOEVdbCp1bJESlIa0II1bqDypW8Q2yFzkMuMBRlRgZiZpe5gXk47IK4ZSpDKkVLY1rVbjMOIJ",
        "tool-actions/featurefactory": "eziWWWNcpnJcdqZ8c3eOl26ck7ptu5TiaeIAeEScaF9qsINLhqiWXIeOp2yqkbdqvpTjaOIAekqeal9rsYhKiKWVYYSQr2mvk69qsJPjaOIAfTShZWZmroVcfJyRVnyRqG6qkLVswJLkbOIAejafamNmr4hNhayTUHGQqG2qlMVsx5bja+IAhlinbmlsrJ1MfZuKYISTrHKsl8luxpbjbOMA",
        "tool-actions/feed": "XDt9aEFmiHwhgJp8IHdun0udcMBGwXDmROYAWTt4Zj5mfnwhgpKAIXptnkqdcMJHwnDmReYAVTx4Z0Bmfn0mgpJ/JXZwnk6dcsBKwHLmR+UAWDZ4ZT9lf3omeZZ7P3hum02ZcL5IvnPlReUAVDh3Zj9jfnohepR8HXFunEuacr9IwHLmRuYAWEB1aTdne4QogZCHS3NqnkedbsFEwnLnROYA",
        "tool-actions/fintechattack": "PTpWWidbZHkUdHKNM3BMlyqVTbgivULiGuIFQzdgXSpcb4Ued5OVPW9Xoy+dVrwowFDQHuYFRUliXSheb30We1qENoNUny2bUaomulbIHuEEMElMeB17XpQPmmaEKqNCsiW2Qbgkt0DjG+IBNTtPbCNtV4AMh2BvIoVJpiynSL4qwkTkIOMBPWBaeSB6dJQboZ6YN5JGsCSvZ44cvkLdFeMF",
        "tool-actions/fintechimmune": "RkVkbi12bpUqkXqMSItdqj6sXcc5zl/mNegATkNlaDJxdIsyjoKFTolcpj+pX8I4yGHkMOcAUURpYzJveI00kIGLUItipkOoZro8yWnkNOgASkNjcS91c5EkloGLQJNarTyxXb82z2TkMeYASkBjcCpxcpAblICFMo1drDywYsY2z2nkMOYAT1Zhbip5aJgynXKUTI5PpjOoWLwwvF7jJ+IA",
        "tool-actions/fintechplan": "MzdLaxprUogPiVKWGphFpiqoRcUmxUPlIeUALjhIaBppTogiglSVRIJCpCalRMAkxELlIOUBNUBNahtrUosgiV2SQpJFpCikRr0mwkTkIOUBLThJaxhsUIYYil+GNpdCpiSoQsAixkLlHuUAMjRQZRxpY4IOhFp4HZdIoyukSsMow0jlJuQAL0BLYhRpXIQciUxtQJRCoCSjQroiwkPjH+QA",
        "tool-actions/flow": "ST1sVzRajmUhcYpsOnFonUWdabpEumfjQuMAWzx/YkZgjYApdZSdOnZ1qVCoc7pOunXiTuQAVUF4WD9dlmsnco11O3dyok6jcrxNu3XgTOIAQz9YcCFtcYYMj4FyIp1QtCq0VLUnrVzjHOAARzhabidlboQMhH1+GHdSsS6xV8As71rnIOUATlNyYC9jjXIWf4p9M3ptoEaicqM/pnXeUN8A",
        "tool-actions/flywheel": "OTpOVyRaUXQfdFiFNoU0khuUKLs5uBLeP+gAOktLaSdrUYkiiVucPJcwoBydLME7vRrlQOkAPE9NbiRtV4sejlOgNJ4nphalJ8g1xBHoPOsBKT9FbBhtSowPj1qcK5JBqSisQsEmy0LlIeUBMTVOYSBlXmwKgHJgHoBIoi2jSMAqwkTkIeQARlpTaiZvRowgkWKlPpIwnBaaQLcnuj7lG+sB",
        "tool-actions/franchise": "PDNgYiBkeHAOeJF5NoBQnSugUq0oulDiI+MEQThoYCdjgG8NeJp4JYBUoi2gUL0nvEzjIeMAUjt7XzVgn3MWdpd7Kn1opT+iWLswuFDlJuMAOjRfYCRldnANfJRyIINYmDKdXLYwu1rgLuMAQTRgYipceHEMd5N1IW5UnDCbWLgtu1bgJ+IART1uRyZMhVkUb5ZgJ3NLiCSIW7EqtEreHOQA",
        "tool-actions/future": "RzxoZDFqdHwhgIh9Pn1inUCeZL86wGPmN+cATjxsZjVoc38efoaGNn5lnUKeaMA6wGnmNeUAUkFuXTFidXscfoKFPHpimD6YZr04vGflNuUASTZqaS5ocn4cgIeCMIJjnUKeZsA+wGflPOUASDhoZzJlcHwYe4N/KXdknkKeZ8A9wGnmOuUAUkFrYjBkbIEegH2FO3tbmTmYZL00vGnmNOYA",
        "tool-actions/gemba": "TDxpZzhmeoMoiIZ0SIdcoEKgTsBYtS/fcuMASEBpajFrfI4gkYh6O41bqD6pRbBMrSvfY+IISEJoajBscJ0okXyJTJVaqTqpRcJRsS7iZeMARThvcCd1e6UiqYeORZtmwj7GZt5B7mXlQOYERDVrazFseJcdmIiDMohbpz+mRrpSsyzdaOMAWEVyZzVsf5oilIqISoZoq0asbMVHy2znRuQA",
        "tool-actions/geology": "XzZkWzJSbHEYb4KAMHtFkCeNSqoju0LFGugAYjlsVzhPcnEibISEOnxFkCeMSLUku0TYGuIAXztoWDZQbnIfa4KBPHpCjySLRKUju0LCGuIAS0VYdCRvZogRlICAL6JEuCa3Qb0kwkDmIOIISDhhZzBkb3sOgoODH3VYqjWrVsotxUnkJuMEYD5sVTNMb2gkcH5sQ3pIkCqLS7YouErWJNsE",
        "tool-actions/glossary": "WTt7ZzxkioEke4qMOnRxnUycc8BIwXTmR+UAVz59aztqkIYhf46TPHpvoEugc75HwnTmRuUAWkB+aD5pkIImgIqRQn1xnk6ec8BJwHPnSOYAWDd/bj9sjoAmg5aQQX10oE6gdrxLv3XlSOQAWTZ7aUNkiYEheI2MKmxynk+ddb9KwXTmR+UAZEB6Yjpcgn4meoaMRXVqmkeYbMBEwG/mROUA",
        "tool-actions/goldilocks": "WTlwWjBUdnofdmyWJZZPiiyGb6sipHDbFNsAbEiDXEJbi3s8hX2TSK9dizmIe6YmqnvXFd0AYjx4XDlWdnwofH6TNpVXizKGZ6kkqmHgFdwAXDxxYjFad4YofnGmO55QjSqGaqkgrnLTFOAATzh0aTlkf4Iff4GLJnJonkWcasA8wGzoNuYAWUVyXTBYcocqg2N0PKlQji6LaLIhr2bjEuMA",
        "tool-actions/govgap": "VTl4UDpQj2QjZKR7GHloiEiIeKtEr2/XP9kAVz54WDxainAkbpyGG4FnmEiXa7pFuWjiQtwAWUV7XT5ekW8hb6OFGIFpnEqbcL9IuGrjQeAAXDh+Z0VlhIQyfZCBJ41xplKlcrxQv3LiSuIAXDV+ZUVln4YwfJdzJYt0plKldLlRvHLkSuIAYVOBZDxjjZImgHyARIRsnkqca7FLq2vfSt4A",
        "tool-actions/govquadrant": "PjphWilihHwWfqiANnVUljKWVLQvu1TjKOMASkFuZS9pg4UcipqWOYZgpTykXLk4uGDjNOMASEdsZC5pf34ehpaVO4BdozigW702ul3jM+MASzxuaC5rhJgbkpibMItdqzqpXbg5umDjNuMASDdyZS9phZsalJyWLYhjqT2nYLE6tGPjOOQMU1d0bjByh5YcmpqoNKBkqkCsYr47vWDkOeIA",
        "tool-actions/govtightrope": "VThyXkRfgXAyb5R4Knlrl1GXWrxiuEHaauAASTdqWjlef2oobpJ2J3xmlkqaf6dLwGjCSuQATjdwW0JggG4vcZN4KH1qmFKZWLxnuETedOAAVi91YENggnA0bJN3KndtllCWbrZNtW/bS9kAUyp1XERdg20za5J0LHVuklKTbrRStW7aUtoAVjt1SzZRg1wsb49lOYhogEqDaaNKomnPS9AA",
        "tool-actions/greenlight": "azmRalRlqJA5daWeLV+ApVqjfLVavX7jWOQAZTuJZUxjmYs2hZekK3F2plSjdr5SvXrmUOQAaEGQaE9lnpc2goqpK257qVimer5WxIDkVuQAYz2Iaktrl5I6j5quLHl3rVWrdsVUxHrmVeYAbD+RcFZroZY/fp2rM2iEq2GohMBexobkW+UAZ0GKZUpkjZE0mGqfLoB0pVKjdLxRvHjiUOIA",
        "tool-actions/guardrails": "MzNOaRhpW34MgmmNFppCoiaiQL8gwD7iIOIANjtRZhtkYHsMgG+MFphCnyWgQsAgv0DkHeMASD9lXCxdd3Ywd4yKRYxOmC6RS7khu0XjFuAAMzNMaBdmWnwMfmuDHohBoSSiQMAewj/jGuMAODRQaBxjXn0Ke26LG3hEoCegQsIhwEHjHuMARDxeUCBMaGsQcnaAMHo6jxqLNbsVujHkEeUA",
        "tool-actions/hiddenspread": "TTxjWCpPdmwVbJpfNmhFlSiUVLoqvFfkIuQATEBqVC5ahF0cdJpjPHFMnC6ZVsApwlbmHuUAS0tvYC5mhHYghJZ5PoRaojmiXsI4xlflLeYAPD1ebSVuhYQYi6BrNpVSqzKtVLwwxFPlJ+YBPkFfbylxen4YjppwLItUqDapVMUyxVbkK+UAR2RndCZ5hIwhnpV4OKBOqS6oUcA0uVDlLeMA",
        "tool-actions/hippo": "UEtcZTllX3tFhHR+YYs8lyyaUL5OujrfDuMFUWtehTiFXp0+pXKjWKk/tSeyS80k1DzqD+kBVGRmekJ+coxTl4CNZZ1DrjCsV8Uhy0LnEOYAPTdGaBplV3oNiWiBKo88piGoOsEbxzjkFukAOzVOZx5jWX4Mgmx/IH5GoSqjRb8kxELlHegAS1tccC11a4ctnH+LSJA7nB6cSL0kvjziD+QF",
        "tool-actions/hipposim": "QzxYaCBmaIEOhFRyGpxMoi2gSsQlwEbmIOQAQDpYbB1nU48ke12oUn9EoiagRLwevkHkGOYBQDpTaiBkVIQSd2KJRIBFoCaeRLwfvkDkGOUBPDVYaxtoYIwOhGKjKopLpiqoSsMkw0nkHuUARDNfaSheY4oLemSjHm9SojCgUcIrwEzkJOQAOjtTZhhoZIAPhE5wNIhIpCilSMIkwkjkHuUA",
        "tool-actions/hirefire": "QTZlZyBncoMRhXSJFIlTozCgVL4wv1TmLuUAPj1eZipgaIUQdmyRImxSojKgU8AywFTmMOYAOjtcZx9qYoAQg2yKE4hPoi6gUMAtwVLmLeUAOTVebxpxaY0YjmyVJZdOqCyoTqUqtE7jJ+IMPTddaSdpdHoShIdnHoBWozSjVMMyw1TmMOYAPD1eaCJrYJAXh3SLN3pSozCkUq8wu1LlLeQM",
        "tool-actions/ias38": "Vjl3YEJihH42fZ+KLo5wnFCcc8BLwHPlROMAYUCLbEZpnJYeiqeXKHZ3qVGld65Sq3jkSeMAWj2KZT9ompAilZqhJ451p0yldKdOo3LjP+IMWDZ8Zzxqjo8lk5aXJJJvpkulccJGu3DkQuIAXjaKcEFmnJghiJ6tLHFyrUqpc7pLuHbnSOQAUUGCYC5mkocZkJKhQ5NspESkbKpEqXLiReAE",
        "tool-actions/instantloanmvp": "ZTWOaVFlooE/e5yPM2x+o1qgfsRXw4HlVeYAYT2NaUxoooM4hZ+QO39+o1qifsNXw4HmVuUAYT6NaUtun4g2i4SWQoaApFujf8RXw4DlVucAYzaNaFFmooA+eJ+LM26BoV6ggMJawoDlV+YAYDWKZ05moIA4dJiNKml9n1qefsFXwYHlVuYAYz6KY0hlon40gqSNUH16nFedfL5WwIDlVuYA",
        "tool-actions/invismap": "SD9mWC1ihFsSgJRRLHtcmzyfW7Y2vFrmM+QASkRlYC9qgWIYi4dWMIJaozmkWLs5tVThMOMBS0lmXyxle2IVhoVWL4BaoDihWr43u1jiNOMBMjZVYiBsb1sWkX9JL5BJqS2qSsAsxU3kKeIBNTNXXCZmZ1cUhXdQJ3tQozKkT7swvlDjKuIBP0paYiZscGUjjntbP4VQqTKqTcQwvU7jKuIB",
        "tool-actions/jargonbuilder": "QzxmYyxihIASgKt4KHpbnjqhXLY4wWLmNuYATT5pZTNld4IagpyAMH5cpTylXLs5xF3kN+UATUFvZDZnh3QchZt+L4lgpkClXbs6vF7jNuUANkZTfCF9WaEWoHCbMp1LtS63UL4w31LmLOQAO0JabidwY5EOjnWVHoRTqTOpVcYyyVbkMOQAT1Bncy5ucp4dj4e8QYhWrDSqU74wuFXmLOQA",
        "tool-actions/kpi": "LTxSVhhlblkUhn9JNoVLmiqfSa8qvEziJ+MBNzxfVSBogGAWjYdIN4pRoy2mT7UqtE7iJOMFQEhXXCBxcFwtkoBOS5RGoCigSLclu0rhIOIBMzlVZBtwcGcQlYVLMo9KqyqtTcAoykvjJOMBPUFhaypxeH0Ok4lbGoNcqjqqW8M2ylrjMuUBQFdiYh5wfHAWm4JaOZZOpyyrTr4qvFDjJ+IF",
        "tool-actions/labaudit": "SjlwWztljl88fJFAUmpsnEycbMBGwGnmQOcATDpvYzlnfn4ofY52SHRpnkmeasBEwGrmP+cASTl1SjNrpGU+hZRIYXdqmkmbbr5Cv3DnPegASjhrZTVnfH0sfop1Sn1on0egar9DwGzmP+cASzZvZDdlhHcifY5mN3dpnUiea79EwG7nPucAVT1vWjFbeHwpfIp8THJdlTqWabw2vW/nNekA",
        "tool-actions/legacy": "ODhObh9uW4kRilORIJFFqSmqRcgmykTlJuUAOz5MaB9mUYMOg2SOHJBCpSmmRMcmyETmJOUARUJaWyxlbWQ0hnpOVpVEoiqjRMIoxUPlJeUANzhKaRtoU4EPg2OFG4pEoimmRsMoxEXjJuQAODVSYSNgaGgOfXRZFnBLoC6hSsIqwkjkJuMASkRgWClcb2Ymg3xOQG9EliiWRrwovUXiJeMA",
        "tool-actions/library": "NDdLUh9fUmkycGpkV2Q+lyKYPLsgvjjgFuQBPTpUYChicnk5dZN2WmpDoCigQ78jxD7jF+MBPEZRaSJsU4YmiWCKRodDpimoRsAmyT/jGOYALTpFZhhoS4APhGSDLYRCoCekQ8MixkLkGuUAMz5TaiFuaIYMiGWQI4NHoiykRroqxELhIeMBT2NQdx1xUJogl2SRQZA0phqmPMAeyzzkGeYA",
        "tool-actions/lighthouse": "SDVpYjNoe3U8g36IYYtknEabZ7xCvmnkPuMFQERgYDBtcog+eIikY1xdo0ClXMA5yl3lNOgBQURgVSxpdII6c4qjYFpfoz+kXr46x2DjNuYBQDhmaCpqcYgckIiWOY9dqjyrXMI5zGDkNucAPj1kcSpxbJAakYeZLIpdqzytXsQ50WDjNuUARlxqcSh3fpoooIS1SJVgpj+pW7Q8sl7kOeUE",
        "tool-actions/lighthouseconsole": "TztyWzlmgHYnfIWLR35onUeda8FCwmznQOcATTpvYDpoenknfoKSRINpnEicbMBCwW7mQeYATj5wYDloenskgIKRQoNpnUidbMJCwm/nQOYATjNvZTdqensrfoeOS3tsnUicbMBDwGzlQeUASjNvXDhfenYhd4OLNW9sm0ibbr9FwHDmROUATD9wXTZmgXQgeoaMQXxsm0iab8BCwHDmQuYA",
        "tool-actions/lighthousescale": "RD1nXTBnflofgI1MOoBemz2bWsA2vlfoM+cARD9mYC9qfWAehJFYNotbnjqgV8IzwFXoMeYAO0JjZSVqcoQQhHGWLYVPoC6hTMIqwkvnKOUAPDRhayRrcoQcgZiMQnxSnzCcUbwsvVDnJ+UAPzRoaSpicocMe3CWHHJWmDKWVb0vvFXnLOQBSj5nYSplcoAigl6BO3RZmDaXV70zvVboMOUA",
        "tool-actions/lineage": "KTNCWxZgW3ISfn5wLXg+mSabPr0hvzziGeQBNTtKVyBfZnImeEmUP246lyKYO7sevjnfFuIBOEdGXiNkQH4lg0CdQIMxmxmbPL0hvjngF+QBL0dAdRx3RY8OllaMIKI5qSarPLwqvjziHuUAM0BNcCJwUZAMkFOcGINGqSyqRsIpxULgI+MAM1ZKZhhzQpMemUuWOIo4nyCiPbggwDreG+AF",
        "tool-actions/marginrisk": "Sj9qYC5mdX4khYSILZxapTijWMIuwFnmJ+QBQkJbXSxndF4fhoFgKqBQpTKkUMAqvlDkIOEAREFiWy1leFwdhoJkJ59aojekVrEyuFriKuIAPjpdYillb3oXiYd+MopWozilWL00xl7jLuUBRDleYy9hb4gYgoSjJXNZnjygXLg3wmLiMeMAP1NfZihtb4wej3+nOIpVozanV7E0vWDiKuUB",
        "tool-actions/maturity": "WzhmVTlbdWU7gIhkTKFMiyyNYaMuvVLAGuUEWzlhVzZbamo8h4FjT6tJkiyUW7YyxlLoIe8EWjldVjRbamI6hoJdT6dElCiVUbwtxEvbHusAQzdWbCRsZ3cYlIBoM5tKsi21R8gr00PmI+MAQi1eYCpibHcVhoJyKoBVozSkVccwxFHoJ98ATk5daidkVI8ki1GARJ1GoCeeT7AttkjEIOME",
        "tool-actions/memo": "NDNYVSFnamYohnJRQphSnDCdVL0uvVflK+IBSENqZDFpdHEifnhlQHxbqDqlWMQ0vl3jMOMBVEZ1ZDBvg4kgmomIQIhirDyrXsQ2zWDjM+QBOjdgZSVxaocXnGyTNpFYqDaqWL02vVveMuIBTDhxZjZqeIoclouXI31mqUKqYL47vmDhNuIBQ0FsXCdnfn0VkoaXMJxjpj2pXLE4sGDgM+IF",
        "tool-actions/meridianday1": "XDWAakBtmIA2iJKDNqF4n1KgerdQuHjmT+YIX0CEakFvn4Y2jJOBNKZ4o1KleMBQvnjoUekAX0KCaj5snIMefICTMX55plSpe7tPtHrpT+cAXTeDZ0dqpn02gZeCLHF4m1Sbeb5RvnnoT+YCXTaAYEJpnHk1g5JvMp94mFObebtOt3jmTuQAWjyCZUNmkIA4fJOeVWp1m1KaecBPwHnmTucA",
        "tool-actions/mmr": "NDVRTiRcZF09bmhKX1lIkyyXSrwiwEfeFekFPj1cXSpmcnI6gotuWmxMny2hS7gqvUzdH+ABTUdnZTJlgXcwhJCHSI5JnCuZS7YqsFHYI94BNjhWbCBrYZMQlWyeK5hOsSyyTMMtuEreJOMFNDVSYCZjYHsXhGlrLYFLoy2jScQpwUbhH+AASDlfXixebHwwfZKKTYVVmjaaVLcyvE7VKt8B",
        "tool-actions/mysteryshop": "WzaDXUVkk4Qzh5N5NXx4mVKYer5OvH3lTOQAWzeBZUVqmoYqhpN/MX94m1KbesBOvn3mTOUAXD6GaUBsnIMshYyDOYN4nFKcesBOwHznS+YAWzaBZ0VqmIMuhpSBMoB2nlKeecBOwHvlTOUAWjaBZkhpn4AngJGAMnh4nFOcesBQvnvlTOQAXECAYj5onIEygpiDWH12mlCaesBOwH7nTeYA",
        "tool-actions/national-rails": "QzpqXzBldYUkgo2NPHZgmkCbYr08vmTkOeMAQj1pXjBodH0nhIqFQ3pgm0CcYrg8wGTiNuQARD1mZTJmco0khIqMRHxgnUGeY7w8wmXkOOUAQjpmZi5mdYojhI6FQnxdoj2iYMA4xmLlNOcARzdrZjZjdo4dgI+PKXVkoEWhaL0/w2rlOeUAUEVuXTNgdIsng4OLRHpcmj2ZYLw7vmTkOeMA",
        "tool-actions/nbc": "QzVlZSpscnsshYOFVINinj+fZsE3wmjmNOcASzhsYjdldX0oeICNTHFlnUScab80vmroKeYATT5pZTZqaH0of3WMSnpjnUKdZr84wGbmLuUARjdpZStsdHsegn6AP35jnT+eZsA2wWfmMuYARDhpaTBqenYhgIdrN3xknkKgZL85v2XlNuUAUz1oYixrb3k2gomAYH9inD2daL4xvmzmLeYB",
        "tool-actions/omar2015": "TjZwZTlqdoAohoqOHn1snkqfb75FwHHlQuMARzpmYTJmb4UhjIKLKINin0OgZr88wmbjN+QARj9pYC5mcIMeiYCKMoJinkKgZr49w2fjOeQAQzhjZitlbIsWiICJKIBdpD6mYMM7yGTlOOYASDRmXjNebYMXfYCLJHJjnUOeaL0+wmnjOeQAS0FsWzBgc4QdhoSHLnlgm0GbZLw/v2biPOIA",
        "tool-actions/onyx": "NTtOUR9eZ0gjeHhKQHE8lyKYOrwavDbgEuMAQUNlZipwe4cklnCSQYxgqzasULgvtEfmI+QNSD5iWTBeeHAoenh3SnRUojOdTMErvkXmJOMBOEtbdyR8a4ARoXhwJqZUsTK0TLcusUbjJuUFQDtdbCtpb3oOiX14HnhUqDapTr0ywk7jK+QARlFmYSdmemwUjYVpMJFOqC2qSLcowkjjJOUA",
        "tool-actions/p2pready": "MTdRZBhkXX8Pfk6PKpBHmyacSL0gvUjkFuUAMjhOZRZkWIIYe1qZRX1FmiSYR7wevUjlFuoANztUYh1iXn4Ye2KYQ31LmiqXS74ivEbkGOUANDRXZhtlYYAPgHqIFpxOni2hUL4mvVDkIuMAOjRdZSZjZIEMfGmZJHRXnDObV8AsvVXlJeQAMjtTYhdjXX4bfWKXRnxKmCmXTL0hvEzkGOUA",
        "tool-actions/phygital": "MTpMYhhnUnQsdmBsVnFDmySbQMAbvzvoE+kBODtXZR5lbnoee4qGR3lCniSdP7sbvjvoE+kAO0BZZCBkbH0SfoSGPH4/nSGcPL0YvzjoEukANDlWbBpsbIAQg4yGNn5HoSegR8AiwUPmHOgAPjdgaididIMMgIF0GHNRoC6gUcAqwE7oJOcAQEBgWB5bbHYQfYmANng+lR6VPbscvj3oGOgA",
        "tool-actions/piicarry": "RDFdWydebHAae2xwMHtMmy2bRLwovETaFNYASjdjWDJdcGgifHluN3pQnTCdUMMrwk/dFtcAWEFpWzZcbGIeeH1qOHpQmzKaTL8rvUbgFM8APD1MaiJqS4AUi1eALY0/piioPb0kxTzgHeYASTxlbC5kg4IMfXh9HHFUpzGlSLwnwULeGN4AUl5jci1xgI4ml3l6QK9ApCKmRrsnukHcH98F",
        "tool-actions/policyencoder": "PzlcYCdfYJIMenavJHVSoDKgVMAuv1bmLeMBR0FtaSxofpQOiITAJ3xdrDqqWcc1yF3lMeQAU0Z4bi1uh5kRkYbHMJ1msT+vXbY1rF/jMuQEQDhmcChwapcTm3u1KKNZsTiwV7g24l3jM+MMRjluay1rdJgVl3/DG35gqzqqXcQ2vl7kM+MBQ0BsVShfg30Si4C8K5hmpD2kdpo2nWDgM+AE",
        "tool-actions/psysafety": "QTZaWydlY3wyent9UWlUmjWcWL4yv1fjL+QAQUFeaSZvZJcpkX6bSIBWqTSrWMgyy1zmMOcANTxVZxxtYZAkkHiWQoROqS+rVMUsyFbkKeUANUdWeR18Y6AUpHqXM5xPszC4VcUy4FrkMOQANjtZbCJuZpQPkn2MJopXqTasWsg00FzkM+UARkhdZCBkYI4VkHaaOoNMoy2kUr0uulnjMOUA",
        "tool-actions/readiness": "ZzWEY1FmjX4+fqqENHB6nlqde8BXwHvlVuYAbkCCaU5ojYw5lIB/OIJ0q1WndMRRw3LkS+MAU0BwYz5mfIMwhpORTINmnUqgZ7tIv2bgQuIAZDt7a0VugYwwkoySR5FurE6rbcNMxm/kSuMBaTiCZExliogyjIhuQn54plejdcFUuHXjTuIBbFCIcVBujpQ/i4qiYoJ0rVOpcsBRs3DkTeEB",
        "tool-actions/redscreen": "SjxgXShcV3oUe1KFPH1AliSVVbcfvEzhFeMBSkNLYydgSH0TfVyGIpgymRmaRboevDviE+UAUklOZCxiVn4YhWqEJKgwmxecR7oovD7jEuQANkFFbyBuRowWkk6SPZA8qCepP7cmuD/jGuYBODZUYyRlb2MOh3xPKYZGoiyjR7Usu0LhG+IBTURUXCJbS4MkiUyORo85mByXQLckvD/fHOQB",
        "tool-actions/regsim": "MzVQbBhrV4gPgmWUNIRHoyajRsIgw0XkGuUAOzlVZSBiXIUTgGuZOYI6mxqbSL0cvj7lFOgAQUpVYidxVHU3i2hxYJE2nRieTr0cwUPlDuoBMjVUbBlsXoYPhGyOM4lLpiqnS8MlxEjlH+YAMjRRaRlqY3wPg2ByN4hLoyqkS8MmxEjmIuYAPz5YVBxXZnYafVxqQoQ6lxiVQrwUvUDlD+YB",
        "tool-actions/repair": "SzZpZDZhcn8Xb4R3L3hdoD6gW705v1zmNOUAUj5qaThjcoUedIOENn5dqT+oW8M6xFjlNOgAVkR2aTxjkYAYb5KDMHtmqEOlWsA+wFrjNuYAUjNvYDxjdoAwg4SOSJZno0ijaLpFwmjeQN8BSjRsYDNgfIkhgYCiMXxfmz+bXrI8uV7gOOAAU11rdy56cIUgoIKKQJ1XsDOuULQwtVPkLOME",
        "tool-actions/repairkit": "ZkN2ZkJkco5CjIR+V7FaoDajc89E3Ua+JsoEXTlmWTxXbnc5g31vTqtOky6aaYw/5U24HL0EVD9pVixVb1gWd3RfNZpToCulY3w34lK2G7QFQDRUXSFeYnUbinhiOJZIpSSqZa426lTTE9QESjBcXChYbHcTg4FgLHtJoCyjZJQ55lHGFtYETkheXCZUZnIceX1hP4xOmiqdXXk64mDFGscN",
        "tool-actions/resistneg": "UDR4YDxihoo1fo59KnZtoE2icblOu3XkSuMAVDt7ZT5mhpw2eoqJMIFsq0qqbrpMs27mSOMIYD+EYz5joHkbhJ59MIpxq0yqb7dPtHLmSuQAVEN/djZ2iq0WoJKbJJhvwUi7cb9JsXDlSeIMUzF6aTZjiJ0bi4+KK3ZsrUarbbxIuG7lReMAY0qFaj5mk4wkj46eQYJ1qk+pdL5VwHflUeUA",
        "tool-actions/resisttype": "RDxtVzNulllCg4o+ZIdpnEicasBCwGrmPeYARTtxWDNvn1FChY5HYo5qmkibbL1DwGznPucASz90TjZqoF5Kio5PZpJklEOUerlKu2/lOOUARzduZjdqeHgogY5+SHxpnUieasBCwmvlPOYARzZsZDRkdXkTfIh8KHVonUWea8BAwG3lPOUATz9vVzFee3QnfIN7SHRllkCWZr08vWrlOOUA",
        "tool-actions/reskill": "RDxjZi5jcIIYgIKCMHRgpT+lYsI6w2TlNuYAXzx+ZElejX4uboqLRnJvpk6kb8BIvnDkReUAR0FgbCtobYYTgoKELINbqzusXsE4yGDkNuUASjppbjNrd44hioGCOIVirz+wZMc+zmPlPecAUDZsaTpjeYYfgId/LnRoq0aqasRFxmrlQeUAVU9xbjdueJcnjnqeRoFirz+wZcQ+0GXjPOcA",
        "tool-actions/reversementor": "MjNTXR5iaHwOgqWOHo5Mny6iUL0swFPjKuIBSkJwZC1uiGMakI5mHaRaqjusV7o2xV3jMeQAVEdyYSxulmsYkZN1HqtkqzyvXLc2uGDgNuQAOThebyNzeZUQnZ+gKKVUrTSwV7c04FzfMeIIR0Nvcy93g50XoKK2G41grDyuWrk5vmDiNOMAQz9sWydijI0SjKKwIpJfpzmpXLY4yGPgNOEB",
        "tool-actions/risksim": "SzNjZDRjcHskfHtwHXBenD+cXrw6wF3kN+QASTlrWTNghHMte4KFQ4tekz2UWrY1ulTiL+IATjhtXzpkeHsrgIF1N4ZmnUifYr0/wFrjNeIATTRgZDJjan8nenV0H3JcnD+cWrs5v1fkM+UAODNXWSpcZm4TdnRgJ29UlTaWUrw0vVDkMeYAVDVvWTpdd3Yzfl50LHVklUaUYLs/u17jO+AA",
        "tool-actions/roadmap12": "SD5rZi9xhG4riIlcToJinUKeY70+wWTlPOUBSj1tZjNrhHIogopdS4Bin0GfZMA8wmXlOeUAUkByXzZqh3QvipJaVYxjokKjab87w2PlNuUARDRsYC5og2wYgpJXK4Rhm0KcYr0/v2TlPeYARTJrWzJjeGYbfoRVI3djmkKaY70/vWTkO+MATz1wTDJdh045gI9MYIRjj0KRcLU/uWjjMeUB",
        "tool-actions/roi": "UjlxZTpseYAwhZCFSn1qoEqiasRHxGvmReYAUTxxZjtreYI0hZCJUn5qoEyha8NIxGzmReYAU0FvZjlrdYAzhYeQUYNookmjasRGxWzmReYAUzZyYzxpeHwvgJCDSntqnUudbMBIwGzmReUAVDZyXD1dfHkkd5R9LnBsnEubb8BGwHDmQuUAVUByWjZieHwqf42FR3tmmEaZar9Fvm7lROUA",
        "tool-actions/roleplay": "WzeBbD5pnIIkeJOOLn50oE6fd75Jv3XmReUAXT2CbEJrnIQofZSSSXtzn06ddr5Iv3XmReYAWEB9bDlrk4MmgpSQR4BxoE2fdb5IwHXmReYAWDV9bjhugoMfg5OSQ4N0nU2gebZKvHjmRuQAWTZ+aUJnk4IcfJWPMHV2nFCber1KvXfmRuQAXj+CZkJllX4peZOMSHp0nE+Zdr9IvnXmReUA",
        "tool-actions/safetyplan": "VDRzXDxgh2MnbqJgFW9onkqgaLpEvGniPeMAWD5qYzNfgHAWcpZ4G3lYpzakWsM0vlfkLuIAUUVmaC5mfnENeZlsFYBXqTaoW742ulvjMOIAWUl+eD56nIUhi6uAFJR0w0rDiKRGomvkSOQMVD91bDpwj3QUiKNvGHNstEi0aaJEj2jjQeIEW0ZyXDVZgXskfpVqQX1mpD6jarhFtWniQOEM",
        "tool-actions/scaleroadmap": "PjVmYClkgHcffKx7DYBanjmeWrw2vlrmNOUARz9vZy9rgoYkkKWJFo5mp0GnZrs6w2bkOOYATUpmZCdudoIbkJt9O5VapzWqWsIwvlziLuQAQEJrcyp5hI4VmaWKLaBetDy1X684rGLiNuQEQjpraSxpgYAOhquAGXZipj6oZbs7yGXkOeYAQldlbCRxdJMem5SQOoZUqzCsVsUutVfjLuUA",
        "tool-actions/selfdrive": "NTNYYh9jbHsNgG1+HoJMpiykScEmw0LhIOQAQDxfYClgdnYZe3Z2KYBSozGgTMQqwEPjIOQAQEZgZypodYMSgHR7JHxRqDKkTsgtwkfkJ+MAOj5ccSRxaJYQkXJ3IZtSujC3VMAxqkjkJOINQjxkaS5rdocRhn53H4BZqDinVcgyxUnlKOMAR1xmaSpvdHwYiXWELo5VpzKmSMIqtkTkIOME",
        "tool-actions/shadow": "YTxtWy5Taoche3iRQ2lMlSqQZbY0vFbgJ+QBUjtvVzJbeH4vfX6YV2VSmjGUZLowvlfmIeIBVUpsaixlcI4YjoKbOYtZpDSiabo2ul/kKeEBSEJtdCp1c5wYnIepOJZdtTqyXrA5sWHkM+MFSzhuayxqbZYVkICoK4JeqzmpYLA5pGDiMOAMUl1ueit1ep0fnXq1P45XsDKrW8Y2vlrlMeIB",
        "tool-actions/shadowrisk": "PDhUbyRsXI4YilefJqBMpi+mTrwuvk7lLuQAOzxTZCRrY2YaiXpbHqZOpDClT8Mux0/mLuYAQ0BZaStoWIIigotxRYFOozCiUMAuxE7lLuYBOzdYayZqXIschl+kNoxNpi+nUMQtxU7mLuQANThVayRqXYsPhGCkIoBMpS6lT8QtxU/mLuUASj9WZiZpXIgwhGClU4BNpTCkT8Iuxk7nLeYA",
        "tool-actions/shields": "TDhfXSdXbnUedoKAMo5FlCSQVr4lt0LMGuIEXjlqXDZXdXUpd4eDPJBGlyeQRK8ivUbaGOUAXDtwVzdUeW0zcYOJQpJOkiqOSaojuEbRGuAEQTRTZCBjYHgOhnl6JZVJqiirQqkkvUjSG+EARy5WYiZdZHgOg3l8HnVNpC+lS70pwk7aI+MATU5dYydeaGwbg3pvNpJCmyKWQKUeuEPPGt0A",
        "tool-actions/silobreaker": "PDlcQydUcjo5anRAWG1LgCqFYLMesGTgEtkFPzlaTy1Xalg8cHhPWXdIjiiOZa0duGriEuQEQkJfVClabFs6d3RfUotJjiiLZqwet2jXEuAELj1CahpsSIMQi1+EF6Q6qSSrNsUayDPkFOgAMDpIbh1wVX8Lj2N9HotBqCirQcAkxj/mHOYAQHhegSGGcp0SnnW6Kq9CtyO2PbwauC3mGuYM",
        "tool-actions/silodensity": "MzpUXxxkZHAPgn54EptOmyueTr4kvU7lIeQAPjtaVyJdb2MUfIpqNoFFliSVQrwcvEDlEuUAPTxiSihVflwSbJRqJ3RSiTCLTrcotkjjIeMALjlQXhpiY3ERfH53LoBJlyiaSb0hvEjlGeUAODRaXSdba28MdoF1FGxSlS+WUrsmu07lH+QAOD1XVBpaZWoXe3Z1NmtIliaUSLwgu0fmF+QA",
        "tool-actions/simulator": "Pj1haSVqincNgYZ0IX5UpTCkUsAtwFLoLeYARD9oaipodX8OfYKKJ3xUqTKnTsMtw07pK+gAQEBqZSlpjnUTgI17J4BcpjalVcIwwlPoMOYAPjhiaSVoe3oMgIJxG4dUpTCkVL4vvlToLecARjlqZi5jhnUMeIpyGG9aojagXMM0wl7oMucASj9mXyNjiXQOf4ZyKn1QnCyZUL0mvVPmIOYA",
        "tool-actions/singleview": "SDlrWTJddnsudYx3Sl5mmESYZr0/vWbkPOQAQjtkYCtlcnocfop4PHRelzyXYLw0vGDlMOQASDxpWTBfdXsweIx4SmBllUOWaLw+vWjkOuUAQzRvZCxke3wXfo57KYVnnUOdar4+vmzlO+UARjNyZDJgfXwVfJB5J3FmnUKdar88wGzmOeYART1sYi9ke30pepF8VHRkm0Caabw8vG3kOeQA",
        "tool-actions/skillmatrix": "SDdkZTBoboAygIGPUHdgm0CbYL85wGLmNOYATjxsXDZjdn4qfH6TSndil0KWYbw6vGHlM+UATD5sXzNjc38nfX6SRnpgmECXYLs4vWDlM+UARjdjYy5nZIAlfnyMRnlemT6aYL04vmHlNOYARDVjWy5gbngSeYKHKHBglj6WYrw3vWLlMuUAS0BsYC5jcoAhf3yRQ35elz2WX7w2vWLlMuYA",
        "tool-actions/sprintcheck": "PjdYbCVrYIgYiVidJJ5NozCkTrovu0zjLuQAPUBQZiRpWnQUhmxxH55LpC+lS8QsxEvlK+UAQEFUaSNnV4UghmCEN5FMpC6jTsMuxE3lLuUAOjVSaSJpUoUUhl+GIZtMpDClTsItw03kKuMAOjRYaCRnYIgSgWCkInpOoTCgT8ItwU/kLeIAPT9aZSVnV3wthmB+R3FQoDKgUMIwwk7mLuUA",
        "tool-actions/squad": "ZTh8aEJdhYone4KdOmhwoE6ddLNQuHXkTuMAUThqZDRedIYqe3ugRm9coD6dXMA7w13kOeMATT1fZy5iZocofXGiRXtaoDyeXL86xF7jOeMARjlmayprapIakH6bK4xbqTyqXMg7zF7kOuUAUjdqaDNkcIwdiH+bKHldokGjYME/yGPjPOQAWEx0azZkgY8khISuQH1jo0CiYrxAv2ThQN4A",
        "tool-actions/stats": "MTJMaRZpVIUMgk6YGJdBnCSdQLoivULhIOIARjhOXiRbP4ImfTagTIAulBSPMrgWuyvgEOUAQjpPXSNaQoMkfTqgRYMulRKPNrcXuyzeEOUALjNJZhhpVX0OgmRyHZpFoCqjQ8AjwELjHuQANjNSaCFeWogMfVyYFG9KnCycSL0nv0XiJOMARDpVWiBRS38ifTSKPGovjBOIPLEZtzDgEOUA",
        "tool-actions/storyboard": "QjNiXipecnQMdoddHn5QlTKXVLYwvFfjLeEATkV0ajVqi4ESg5VwKIhksD+uW645q2HiNOMMUEdwZi5rincVhpRzNphjrD+vXb44vWDiNOMAPDhkaCVudn4Ul4dgKaJarDitWbc3tl7gM+MASjlsajNqenwXlIpsHnpgqj2rXrs5w2LiNeMAQz5oXSZjeXQbkYZpPHVeozSkVa0urFrgKd4E",
        "tool-actions/strangler": "OjtbYipoZHk6gXJwWnZXnTueVL43wFLlMuYBODVQWSpiVHg2fVyOVHFImC+aSb8qvknlI+MAOD9QVSdjXlUrgGhcQ4tCmCqbSL0ovkjjIeQANjxIaiJsSoUPjF6EIZxEpC2oR8MqxEbjJeQANTZPYyRkX30SgFuQJ3xLmi+cTL8tvk7jKOEAPlpSayR0TY0nlkicQ4o8oSGkRLghvkTjG+QB",
        "tool-actions/stratcompass": "PT1pVS5qgXoeiZmILY9km0KgY7Q+wmTkPOUAQj5sXDBpfoEij4+RMYxho0CkXr87w1zlNuQAQUpnZC9ye4MelnKaNpRip0KqYMA8xF/kOOQBP0RnbC12eIcdnHKXOJpfqUCsX7o/vmHlOuMBPz9jZy9xdoIZloeUJohfpj+pYbk+yGPiOuMBTFRlaSd0eowempOXPJZdrTuwXsY5y2DmOOUA",
        "tool-actions/superapp": "PThoWi1nhnAaiKhvL4BhmkCdYrs9wWLkOuUAN0FaXiRseoMcj5l5PIVUozSmUq4zqFTiLuMBO0hdYCFteYEalJl7NpdUqDKsVK8ytFrjMOQBNDdaYiJteYIWk5RwLZBSqjGqVMUyxFbjMOQANzZcYCdneIMViJZ6J35XoDiiWL42w1riM+QAPVJiayR2fpobnZSSNpRUrjKwUbE0slbiMeMB",
        "tool-actions/superbuilder": "ODRQah9qWoUSiFqNHIxIpiqnSMQqxUjkKeQANTpRVyVkZ0MqgHA4R4BIni2dSMErwEjlKuQBOD1RVSZkYzszgXA1UX1InS2fScEswUjlKeQBMzZRYCRnZWMmgXQ8Qn9JoC6gScIqwkjmKOUBNDNUWiJiaEUPgHU4H31Mni6eS8ArwEnkKOMBNT1SUiRkczwshHM0S4pKmi+bSr0twEjkKuQB",
        "tool-actions/swampescape": "QDxaYTVmb2IgeH9QGpJIlzyaOLpmpB7cb9QARD5aZTZkbmsed4RXFJJDnjaeNL5qox7ddNYASzReUT1XdVgoYopIIn9JjkSORbZumyfReMsAQjNdXTNhbXQwhIJkTH5YnD+ebKw8wWrXMeMAOTxWYixoZ2IiiHtLNoFUoDylcKY5sGvWKuQATERkXzBhbIsyiIGFUXlJkCyOUqczo1XVLt0A",
        "tool-actions/talent-radar": "TTpjVSdRe1sVd5VdOXA/kR6RRbYluj3gGOQBVDxmXCxZdHQafI5oPHdCnCWZP7okwD7gHOUBVkRuXCpWfGIRe5BhJ4ROnSydRboqvj/dIOIAMTVSaB5vY3kSlXhfK6FOqi2tQroquEHfH94FOzBaZCdjb3cMhoBgGnpQqDKuTL0xv0jiJt8NTEhlVSNXdmERgJBiNH1KlCqXRbYqvULbJeAB",
        "tool-actions/talent": "Wzh1aD5rmWssg4xMRIZyoVChcsBJwnDnRuYAUTl2Zz5rmG0thI9RR4h0oVKidcFLw3TnSOYATzpyXEFjkG09b4VRV1BxnVGccMJLwnLoSOYAUTZ6aj1slH4hgp9iNoN2oFKgd8BMwHfmSOUAUDd5ZT9nkn4gfptnNHR2nVKeeMBLwHjmSOQAXEB9ZztokIAffpWQPIBxnU6cdL1IvnXmQ+UA",
        "tool-actions/three-r": "MTtQTyBkbEAnhHU7QptFkCqWRLMlu0TjHuMBRD9oUyxni10yjYJOTKZdnDebTbIwqk3lJuIFSkBuUDBiklgdhpBcMp5pnT+dTrEzr1TmKuQEQklqayp5hIYWoJymK6RkpjqnTrAzsFTnLeQNRTdpYDBlgYMSiaOWJHddoziiU7Mzs1jjKuABSFBvYytrj4gVjp6qLJdpqDiqTq8yqlTlKuMM",
        "tool-actions/threelevelai": "PjtXVC1ga2k/dXhWZV5LlzCYSrwqvkfmIeQBOz1SWilkYG02e29lWmdCnSueRMAmwkLlHeQBQ0pdYi1pb284hYhvU31JozCjScIoxELkHeUAMUBNbCJuXYASjHuGLo9EqSqqRcIox0PjIeQBNTVSYidjY3IPf3dqIn1KoTGjScArwkbkJOMASlNTaSpnRoseilh9JqgylRiVQ7kpuj/jIOUA",
        "tool-actions/threephaseroadmap": "TDlsYDVkgHsjgKaCFohinkKfZLhAvWTkPOUATT5yXzZomHEkiY5ULZFjpkSlXsI8wl3kOOYAVUF2XTZioHYcgJ9jIYxnpkSlYbo+vmDjOuYAOkthdCR6hJgRoJ+VK51UsDWwULcwr0zkJuQMRzZuZjBojG4fiIlcKpJerDyrWcc2w1rkMeYAUk5yYjRlhIAgiY6SPYhfozygV8Q0tlnkMeQB",
        "tool-actions/ticker": "TjJ0VkVXgXYoWpRsLjxuk06Ub71LvHHmSOQAVDl0Wj9nhHIwfZZ7THNtl0uYb71IvXLmReUAUEBxWzloe3g6fZCFY2xsmkuacr5Hv3XmReUAUTV0Wz5jg3gtd5d2TXFvlk2Vcr1IvHblReQAUTVzXDxmgXYoe5d4O3dwl06Ydb5JvnjmReUATjtxVjpigXExepV+SmpulUuWdb1HvXjlReUA",
        "tool-actions/translator": "XTV8aEZqh345fpZ5KnpznFGddb9QvnbmT+QAYDZ9aktqh4I6g5aLPXh4nFadesBUwHrmVOUAWzh7aUVoiHw6foOETH5ymlOadb5OvnbmS+MAXzh8bEdrhIE/f5WEMoJ0nVOddb9Qv3bmT+QAYDd9Z0djhH4wfpB+P3V2nFObeMBSvnjlUuQAXjiBXkxli3tEfYhwXW57l1mYfb1Xvn3mV+YB",
        "tool-actions/tshape": "KjNUUBhqckIiiHY8PptUmC6dS7cpvUXjI+QBOT5dVyVvdWIuj3tNRqNfoDmmUbgzuEvgKuMBO0NYVCBub1UklnpKQJ1UpjKsT7IxskzkKeAFLjlSYhp0cGEXl4JIOZpOqjCvUr0wxFHiKuEBPDZaXSpoeGMMiYROHoBYoTqjWL02xFrgMuUBP0haWSFpcFwhkXxLP6JSpjGqUbsxvk/jLeMB",
        "tool-actions/turnaround": "MThUTR5la04thGhLQ5hKjyyWSK4lukPgHeAFNzxdUiRqekwtiXFORp1SmS6dTrEqqkjhHuEFOElbVSFvak0qkGpNSKNdoDaiUbsqq0fiIeAFMjVQZhZsamURj3VNM4xJrCavSrYlxEnjIeEFOTxaZihvdFoNj35SGIBZozamWrwyv1jkKuMBPVldZB1ycnETnHxbNphIqCqsSrYovErjI+IB",
        "tool-actions/twoinbox": "TTNsWzlgenkbgJ+RFZFpmEqabb5Gv2/kP+MAWUOBbzxqmoQUeKSHJHhysEmscKtKpXLkQuMAVEeCbDpsmYgWg6aRMH52tE6vbqNKnm7kP+QAVDp7dCpxiqUYj6OgEqBsvkC5bLRFp27kQOMMUjiEdTVrmKISk5fDIXhutkK0cLtFq2/mQOQMWESDYS5ulZsqmZqRUoBwsEara7RCqmziQuIN",
        "tool-actions/unbundle": "TjRpWjNYdHwhd4RoOXFinTqdY78zwmTiMOgERDdiXi1fdHwggIZsOXVgpzipZMI0yGPdMOMMQzhkYCxieHwYgopyL35mqT6uasg4y2T/LuAMMjdOZBtoYG4OiHVqKI9GpiqoQsAnxj/jIOIANDtTbCNrY4ARiHd1IoNMqS+qRMAqxD/iIeIAS2BidCd0Zo4fmnx2Op9GqCaoQbgmtj7fIN4B",
        "tool-actions/velvalue": "MTNURh1gb0MofIBCRZJFkSeWQbcgukTdE+EAODxYTh9nb1Aoin9LSp1LmyihRrAitD7dFd8APkhcUCRqck8wlYNLVaZFnCKgRLAerDzdEtwEPjlUaRxobHAOioFVJpRGqyitSLEowkbjIOIBPTNUZyBiankMiYBgGXtJqSyqSbYoxEbiH+EAQktiUSBccmAThYBSMHxMlCmXSLcnuUPdHeAA",
        "tool-actions/vendor": "RDhpVzNag3whf6CUL2ZjmUOaYL88wF7lNeQATj5zbjpog5IhipyuMmxprkWsarJCtmnkPuMIVEFxYz1kfYcvhpOgSZZmpEelZrhExGPhP+IATzp4ci11hK8apJmwQ5howkG+arZDrmnlPeMMUjl7cT1tgpgnlJm1Nm5wsEuvcsJK3nDoReMMUERuZDRpfYgnj5KgRo5jpkOmZLRCxGThPuIB",
        "tool-actions/vendorpyramid": "SDlYYyRgYH4ognGGToFDmyiZRcEivkXmHOgBSEBTYShiTn02g2eKV4RCmyacQ74hwEDjF+MBT0NcYihcZXgqgnR+S4Y+lyGURbseuz/jFeMAPDZIYxpjSIAOiF58KJk/pSKnP8McxT7kFuYAPTBcZSZgZIIMfHGHInlMoS6gSsQowUjmIeQAUU1bbShgYooghGmTQIs8lhyUPLsdvT7hGuMB",
        "tool-actions/vested": "SzRvXTNihnsdfZ57JnxmmEWaZ7xFvmbjQuQAVD15ZDZokH4cjKCGHYproEiib7hHvnDiQuIAUkN6WzpklGokepZ+J4dwm0ygcLdKs3PgROEASzdrYjZmdX0Yi3uPKYVmokijasBFxGzkQOMATDVwZzZkfoAeiJiUJHZlokWiaMI/xGnmO+UATkpwYjNqgn0ijI+XOIRjoEKgY7lAwGbhOuIA",
        "tool-actions/vsfunding": "OTRQVCRSX28Wb3t+LWs/kCeRQLcfuj3cFeMBOzlPVSZWWHEYcGGDLm89kieSQbckvEDbG+EBOUBQWCZcUnQad2BgLHQ/lyeaQ70kwD/fGuMBLz5EbBxrTIMSjmKLK5Q/qSirP8Imxz/iIeQANz9SbydvV48Rj1inGINMqDKoTcMwxEviK+MAR2BaciNvSo8YkIabNpc6pCGjPbklwTzfH+IB",
        "tool-actions/vsm": "Wjt+YkBhkn4peKWUEoNxm1CbcrtMvXPkRuQAYkaKdEdsmJ0edZqvNH50sE6rdLpOsXbnSeUEY0WMckdrlp0thpqzTI51tFGudbFPrHjmSOQMWDuCdjZulaIPiqGxLIZwvUS4ca1IqHLmROQMWTiKdz1wmZ4RjJ62IHNyu0W4crRJq3PmReMMWEeBZDdikI4YfpmvKn1xqUmodbROsHjkSuMA",
        "tool-actions/watermelonscan": "TTVyazJshnwhgpZsPI5qoEehbbhBvmzkPeQASjpwZjRpgXolgJNtP4xqnEmda71Cv2zlP+UATT9yYzJppW8mgJtsQI5om0acabtAvmrlPuUASDVsZDJmenYkfI6EQH5omUaaa71Cvm7kPuUASzdzZTZojXUlfZNkP4hsm0qdbbtDvm3kP+QATj9yZTZqe3kggIOLQntnmESXabw+vWvkPOQA",
        "tool-actions/waterscrumfall": "QDpgZipba4YNcG+NLGxNni2YSr4nvUrjI+IBSUBmaDFlbJQbgX2lOXdXrTioVMo1xVTkMeIBSkBlZC5ddIQXdGyTMm1SozKdTbswvkvdLeAAOzhWZCVlZHQPinhsIYBPqjCqS8YuykjfK+AAQTZoYzBjf30akIV1JnlcpDylWsI6xVrUNuMBVk9uZThicoYeeGylLHxdoD2eZ702u1/UMuAE",
        "tool-actions/whatif": "MzlUZBxkYIANgFiUHJZMmSyaTbwovUvjJOQANDlUXx5jZGwNf3p1G5VLmS2aTLwpvEvjJeIANThUXh1iZW4MfX52GpRJmSqaSbsmu0jjIuIAMDRRYBtjX3cOfnRyLINKnCmfS70mvkzjJOMAOjVaYyRfZHoNe3J+FWtSnC+cVL4svlPkKuMALzxRYBhmY3wUgExqPIVEmiSaRrohvkbjHuQA",
        "tool-actions/workingsoftware": "QDZiXStldHggg5F3PIBdmj6cYL06v2LjN+UAPzheWjBlbHk1hIiCS3hYmTybWrs3vlzmMOUARERdYjBqbIA4ioeGUn5Znz6iXL88xF/kNuUAPkBabC5wbIQujoqDSIRXozylWcA2xVzjMuYAOThZYipkYn4chYh9L31ZmzyeXL04v17jMuQASVpgdy55b5UvnpKWTptPqTKpV7E1uFziLeMA",
        "tool-actions/zombieproj": "RzxXXihcVoIcf2mcMJo5kBuQPqodtTbWEt4BPkJSYiRmVoYcjFqdNKQ5lhuXQrMkvDzaFeABPUJRYCFlVoUfi1+hOKU7mh2cRbUkvTnZFd4BNDNUZx9pV4sSjoebIZhIqyyrSr4uxUrjKuMBNDNUZiFmWIsQi1igIolKqy2qTsMyyk7kLOMBQlNhYiJranYilm14P65KoSamTLgotkXgJNwA",
        "tool-actions/zombieroom": "KTNFZxdlV4AZf2+RNIY+niSePr8ewD3jGOMARThXWClbRYIyhD6iWpM2kRiQRLIeuTzjDugBRz1bTChYhCk2hUUsaJE4iheLTa4htjziEOUBKTVFaBhqT34ciGOCOJZCoiikQsEiwkDkHOQAMDNMYR1oXGAMgGlKJIBIoCuiSMIlwkbkHuQASDxcUidUTnMjfjh1Sn4zjBeLRrQkszziFecB",
        "tool-actions/zombiescrum": "NjtdVSBodkkQio83FphbnjekWrY2ul3iNOIAREFqZC5xhGUfkoVQJKhor0KxX7U8uGDjPOMMR0BqXC9riFggi4xGIZxgqkCtXcE8yV7hOeMAPThiZShsbIYakopuKqBXqTirVb42xVfiM+QBSDVqXzNigmIYioxbJnJjp0KmYbs/w2DiPOIATlBuZTFrhm8mkXx4RIRgqD2qXrc8uGDgOuAF",
        "run": "YDJsWlRecng8b4Z9M4tVkFOTS7RvuSrZhOMAYDJqWFReb3pAcIJ1N45ej1SUWbVxtTi9YOUAYDJqWlJdY3U/cnh8QItbjVCRTrR1oFLES8gAYTJoU1hcSG5cdjiDfWxQh1OKSayBkijGab0BYTJkVVlfQm5geTKDfm5Uj1iSS7VytynXiOMAYDJqV1dgQGxhejODhXZZjFSPXrR5sDfGZuYBYDJpWVReY3Q/cHZ8NYxajkyUXrZ3pFDnULwAYTJrWVNebndAcYR5M4tUj1aUU7R4qy7UjNkA"
    };
    // 42 bytes per original frame. Eye and brow centres, ten distal
    // digit pivots relative to tips, then eye and hand confidence values.
    // The offline measurements require no model, camera or network at runtime.
    const details={
        "amr-character": "VzJVLG8ycStuqbRvsqRvsbdzsqdztMZUq0NRs3RQs2ZMsndItJbi5pubVzNVLHAzcSttqrRtsaZrsMhvsrdwtMZRqmNPsXRPsGZLsHdHspbc3ZibWDNWLXAycSxyqJRxr5Vxr6d0sKd0sbc/ZH4zXowxXX0tX30pZozj5Z3dWzlZM3Q4dTJwq8VzsqVzsah2s6d2tLdJVi09Qo8zQa8sRK4nS63o6ZnqXTBbK3UudiiSmmOSncaPn9aOodePorg2sJMzsHkxr2otrXoqrHnh6uDqXDFZK3QudSiQlWOSl7SPmdaPm9aRnLc1rJMxrYkvq3ksqnkoqHnn8OToWy1XJnIpcyCMS86ePV+nP0+vSDyyUio3R00eOs0UPuwQRusQUNnk6ufqWjRYLnMydCyYnjSnmzSqnDSpnUSnnUU+nmMroaMno6Ijo5MfpKTi5+30YTdeMXc0dy5/mJWCnpaBn5aCoaeDoKdVMmtYMTZXMzVVNkZQOFfX7KLAXFJaTHZPdkh1rrZ5spZ7sZl8sqh/sqdWgzlYhlVZiGZZindYjHjf6J3GWUBWOm85bzNwa+lua8ZvcJZvc4ZvdoZeaylea2Vfb4Zfcpdfdpfk4NvWWmFYXHFgclpFkNg+lMQ+lrY+mLc/mseCkTaElYWDlpeCmZeBnJfm9NCwXD9ZOXI5czJzpNZ2rJV2rKd5rch6sMZhbyllcVZmdXZmd3hlfHfh4J7VVUNRPWw9azZ6adx4a8Z4b5Z3c4Z2dodTbjpWcGVWcoZXdYdZeIfi2uPVVEBROms8bDZ/V7iBW4GGXoGJYIKNX5R2iwiDlBmCkyp/lTp9lTrq6MfJV0ZWQG9IcUJ5g/p2hedyiPhxi/h0j9lHgylOhCdRiBhRiihPjjnc2OPj",
        "amr-fieldwork": "WTZWMHAvcCiRa8uIbviFcPmEc/qFdto4bTo/cBhDcRlFdCpDd0ri5NrfQDY9MFgyWSt/WreAXYGDX4GIX5GNXqJVfydefzZWg4dRhZhOh5jr2tTERzlEM10zXSyNhXmJga2Ff56Bf45+gnxmcxdtcjZkeJZifJZffZfm1s7EUzBQK2UpZCOgXFydW9uZXduVX9uTY7sxJU42Hzo7IDo+Iyo9KFno49bPQjU/MFkxWiqLeIqJgWaDfHyFiFSFh3Z/fwqNiwqOixuMjiuHjzrw11TPTzVML2YyZyyiUBykTq6hTa6eTq6bUJ5NaA44UJ8uTp8jUr8bX87p39TlRzZFMF8yYCyajFqUio6OiX6IiX6BiowjahwmbCYocEYnc1god1js2L7dRDtBNVg1WS6Wf3qTgtmPheqNidqMjbtWbCdcazVUcoRRdZZOeJbp0s/b",
        "amr-gaze": "TyhQIWMuZyhwpKVxrJVyq5hzq6h0rrZPpURKrHRKrHZHq3dDrobx45ukUyZRIGwmbh9yo6R0q5R0q6d1q6d2rrZJonVHqYVJqXZGqHdCqZbq35WmXytcJ3EmcCBxoKZ0qJZ0qZd1qKh2q7ZJoIRJpYVJpXdGpIdDpYfU4J2oPi09KE4uTylvn6Z0p4Z0p5h0pal1qLdKoIRJpIVIpXZGpIdDpYfs5pqsVDNSLm0zbixzpKVxraVzrqd0r7Z2sLZNpVRKq3VKq2ZGq4dDrobq6Zqjci5xKIEsgSZxn5V0p5Z0qJd1pqh1qbZJn4VHpIVJpHdGpHdDpIfe56ClPj08OFA/UDpvoaVzqIZ0qJh0p6l1qqdJooRJpYZHpYdGpXhDp4fn556qVUNTPmxCbT5ypZRxq6ZzrZd0rad0sLZNpGROqmZNq1dKq2hFrYfm4pGdbj9tO388gTdxoaV0qZZzqqdzqbh0rLZIooRGqIVHqHZEp3dBqIfZ4Z+t",
        "amr-kit-01": "OUg2QlFCUjyMfUyKfY2GfI6Ae353fJ1dgRhehWZdiYZcjYdakYfe3sbJXzNeLXQxdSuIWr2FWOqAXup+Y8p9aLkim5IenHgcm2gamWkWl2nX5dvgSEBGO145XjOFcZmQdDaQdjeOd/igeGg9pzNEsRdGsQhEshk/sjjr10PjRDlBNFkwWCppSbx0R0h1R3l3SZd8SYdEjiVFk1NEllRBmVQ+m1bqzpjtSjtJN141XzFTrGNopRhqpxdnpjdlqCddYQlfZGdZaqdXb6dVc6jtz4XFSTlHNVw0XS6lbxmmboyhbI2cao6Ya41XQx5dQyhfTFVfUGZeVHfTt9bNMTwtN0UyRSyHg0WRhESUhFOXgkOWf1Qfq3Edr2Yar2cWrmgRrWjt5N7iMz0vOUg0Ry6Xg1yVg52Sgo6Ngo6IhH5YjwlikC5kkD9lkk5jlU3o5M/NTjZLMWQxZSuRX8+OZ8aMa8aMb7eMcbgrh1ozg1w2g3w5hI08iIzr3eXXglWCUJhYm1R9gsx7g+d4hcl2ial0jappgRdohXZliJhji5lij4nj5dzFUkxQR2ZFZ0CgdGmhdIeidZejd5ekeZdxei16dBl6dRp5eCp2fkrd13XDSDZFL2AyYSymXE2iW7yaXMyVXsuRYqtRhRlkjApmjAtljBthjSvp3s/K",
        "amr-kit-02": "SjpHNGI2YjCLfeiJgteKhdiMiciNjsg+gic+hEU9h0c7ilg5j1jr2tHcSDhFNF0wXSqEJ62EKtOFMMOHNcSKN7VeVhtjWXZhXqZiYqZjZafd0N7NSDxFNl43XzCQZcuMaOeLaueLbuiNcchtbRd0bDZocqVndKdld5fj1N3LNzozNEwzTCyYdxmidU2hdE2ddE2XdlxnXQhoYHRlZIViaJZha5be2rzYXTdZMnExciuaYb2VYueTZ9iTa7iTb6kgbGwlbRkpcBksczoseErb59reQT0+OFc0Vy2ZnWiWnM6Snb+Onq+Ko45rXQduYEJqZHNlaIRia5Xc0dPSMj0vN0g0Ry2GRYCMSoKOSqSTS7SYSrQokicomEYpmzconzglo0js4MrYPjs6NlQ0VC1/kWZ9kad9kah9kqh9kphJcCJIc3RAdac8dqg4eJjj047leDl1NI0xjSurcqmkfdeff9magdqag7mIbCqPgBeRghiRgxmMhDje6rXVUjtPNmcyZyylkmGql7KrmOKul9OxlLQliGMZlnEWl1ITlkMOlGPj393VOzw3N1AzUCykccqhdNWheMahfLihgbhSbgdbbiRRdIRNdpZLepbZ2NDdMjgwMko3TDFQo5ZVp5dVp5hXpZhWqKcvomYtpXcrp3coqHckqYjm5ZKw",
        "amr-kit-03": "MzYxMEw0TS19SJeBS4KFTZGKTqGQTqNbriNZr1lWsGlTsWlSsVnn5c60VzxWN206bjWHjFyFio+BiH97iH92i31bWwlcXkJZYnJWZZNTaZTZz9HOODc2MlA0US+MZIyPadSNbeWOceaQdNhWpCRbrCharilYrjlVrznp59jWMjcvMkYxRis4ktYymdY0m9g4ncg+n6g9kUdDlkdAl2lAmVk+mlnn5tavXjleM3M7djWPajaWbEKaa2GeanGgZ3JjrTRltmNjuHRfuWVZu2ba59nLRTxCN1w2XC+CgzaEi1eHiQqCig9xj5hKoiNCrZc+rIo5rIo0rXnoyC7XLTgqM0UzRi2qb6qlcvekd/eke+ilf9lNcghQdFVNeYZKfadHgaft69zBNjwyNkwzSyyTbw+XfnW/eom/eoi/egtOeAdWezRPgHZMhIdJh4jb0xnRPzc8MVQxVCp1NWZ/OGCBOYCEOZGHOJJppyJorVhirXpermlYr3ne0cTFSjVHMGIxYiubguiZh9aYiteZjsibkrkphScsiTYtizgtjkkrkknq4NbVTjpONGQ7ZzWPZGWVZ4GYaaKdaqKha6RWZQhYa1JTb4ROc5ZKdpbhy8TTJjMjLj0tPidoR5NxTXJ1TIN6S5N/SJRSoERTqlhTrEhRrVhPrmfw7sqv",
        "amr-kit-04": "TzlMM2c0aC1xNM91L5h3MKeAMIaGMIdfgQhhg0VbhYZXiJdViofgya/KODo2NE82Ty6JhWOOiHKSiZKWh5OchIRZfwZcgmRXhIVShpdOiJfX297ZQT0+OFc0Vy1uQ+N0SIB6SoGBSoKISZN5ghmOhAuRgw2QhByNhDrk1b7JOT41OU81Ti+dgciZhOeYiPiYjOiaj8lAhwdCijZCjTdBkUg/lEnZ1s/hR0VGP11FXz9Nv5Bdy3BhzJBly5Bqx4FddgdfekJYgZNThKVQiKbo0cbNRjdDMlwyXSuff9icg9abhticitifjskleicnfiYpgCgogzgmhzny3NTWOz03OFA0UC2Un5mOn+yKod2Ho82Gp6xCaBhHZiRFbWRCcXVAdHbf1cjnPjw7N1M1VC+lp5CprKSrrsStq6WvqqVicwZkdVJfeXRbfpVXgabOx1a1RkBEO1w5XDOBVcWDWXKGWoKKWZOPV5RJdwVLeVNFe3Y/fZc7fpfn1NndNjozNE0zTSynXrqkYuajZdijatikbsk+bzxTfwdVgQhSgxlNhTni5NPWTTxLOGE1YjBvScNzT3F3UHJ8UYJ/T6RtlxNznFJrn4RmopVio4bp09HUSDpFNV41Xi6acmqUcMyRcMyOcayKdZs+cilDdEZEdkdDeUhDe0np28Tj",
        "amr-kit-05": "XTZbMHU0dy6me8mkftejgtijhcmkirk8Xno5YTM5ZUQ3aVU0bFbh6tPgSzxJNmM4ZDGCiaSGi5KJjqOPj6OUj6RefgRZhIFVh4JRiINMiHXp3dDkZERjPXtEfT6BZ72Ba+d/b7d9c6d9dpduyWBt0YNl0JVfzpZayofb59bYNTcyMU02Ti9MoaZMqKZPqahRqKhRrLYxolYxqWYvqlgrq3gnq4fk44iQWDdWMm80cC6heymoe2ylen2he32dfHwhfNgUe9wVe80Ze7wffKzm5M/OJzMlLEAyQitBm7VDobZEoqdGo6dGo6camJYbnHYanGcYnHcXnIjg44igWTxWNnA2cDChdbmZd/eWefiVfPmXf+kpajoqb0YrcUcrdFgqd1jc3tbgVz1UN202bi+Gg9t6ivl2jPp0jup2kdlccAdjcCRXc4RSdJVOdYfb2NDJMTgtM0YxRiqOcASPb8eXcaaUcciVc5d2XgZ5Y1F1ZXJxaHNtaXTp5y7OTTZKMGIxYyp8brKDc5GHdLKMdLORdLRXbAZXcVJSdXNMd4VIeYbu5N/kKjcoMUI1RC9RpIZRpJlRo5pPoqlOpagjqIUhsIYhsHcer4kbsJjp53GETT1LOGI6YzSfY3OjZ6GjatKlbOKpbNNXYwVZZ1FSa4NLbpVGcJbo2c3f",
        "amr-kit-06": "czVxMIszjC1upeNlrflkrvtmsPppsPlNTlJHUYFCVII8VHQ1VXTk8MjHPDI6LFQvVilfd4RjepJnepNreZRueKRLfCRKgHJGg3NChYM/hXXq39PcRTpENFw7XjV7fHOAfoOEfpOIfpOMfZQ5ikE1kJIykpMtkoYoknbk0dfZLzgtMkc3SDFGidhFjLdFkKhFk6hGlqgyizgyjmcxkXgvlIgul4jq5tHUXjZeMHQ8eDaFinWXjTKcjkGgjEGhiWNQgAFOg2BHhoRCiJc/infW397gYjlgNHs2ezCQnfiJqOiLquqNq9qSrLk2RG0lQTktShYuTyYtUkfd6dbUTjVLMGQyZSyjaHOnbJSpbrStb7SxbrYcZzcbbTUccCYadDcXdzfu5NfgVT9SOmw5bTOVf7OZiqOdi7WijLanjLYvgUQri2QnjlUij1YbkWXj3+DgWTRZL3I3dDKNu8WauamYuZqXupmWuWhJWTNFXIE/XoI6XoQ1XnXe3qXRUTxQN2Y7aTV5WLyMXpiKZLiKariLb6hGcglHdmREe4VDf4ZDg3fo3LveLjQqMEQsRCZ9TGSFT3OIUJSNUJSRUJRqlANom3RinqddoqhZpojr6M25KjMoLUIzRCxrmGRynXJ0noJ3nZJ6moQhnnYeo3Udomgao3cWpIfj5tyX",
        "amr-kit-07": "PDs5NVM1Uy5wT8RzUGJ2UXN6UYN9T5RfdhhieVZffIdcgIhbhIje1dG9JjMjLj4uPihcgZpXhtxRhc1Nhq5Lipx6Rwp9SDN5THR3UIV1VJbl3bHKPjs7NVQ2VTCYiJiUjOeTj9iTlNmUl8pWlQVWmmRRnYZNn4hKooji2sbUQzlANFkxWiuHeaCLfZOPfraUfbeZfbc1hzEyjHMujmYpjmclj2fs0tffJzQkLj4uPid5ZCR8aiZ1bIZzbKh1bodGbQlHcGZDdYc/eZc9fKjm4B3AUTxQNmc9ajddYpxaZtlWaLpUa6tSb5o9p4A6q6M2rJQyrIQsqpTjyLzZQjNALVgtWSeVfCmafVuafFyXfGyTfWwNfXkSgUYUg1gUh1kTimns0b3RNjczMU0uTChfiaNRgNhTfcpKdsNFgQRGYhdHZFRDaoZBboc+cYfY1CfUVj1TOG02bS+sl3mplbyllayilpyfmIsTfGYUgSYVgycViCgTiznd3rvRVTpSNGsyayyffdmZgseYhbiZiamZjakmhV0shUsvhHszhns2i4rd2M/GTTRKL2IuYyizi36pks2kk76glK2clZwTilkglTollTwnl0somUrr38bQQzg/MlgxWCufjNmdj9ebkribl7mbm7kuS240SBo4Sik7Tjk9Uknp1Lzb",
        "amr-kit-08": "SDpIM149YTd9fQh2g0N0glR2giVzhHdyfwV0hEFwh2JriXNniXXs2DjOQjU/MFkwWiqYb9iVdOSUeOaWfNeZf8g1dDc4d0Q4eUY3fVg1gUjs1tLbVjlWNG08bzddpLJwrFN0rHN3q3N6qHQsq5IisMQer7QbrKYYqabo6+ftQztANFkzWCyckk2XmK6Sl6+OmJ+Jmo5EaS1EakVCbkU/clU6dVfsz87dSTdKMF88Yzd/jpKBlrOFmMSImcSNmbVMjyZNnmRKoWdFomhBpFjs1+DhLzYrMUUwRSmBTLeEUIGIUZKNUaKSULRWdQdhdBdQe8dNfshMgrfs6tPORz5EOV02XTB6dbN8dpOBd5WGeJaLe5ZbdBRZdoJUeJRPeZVKeobp19vhODM2LU8xUCqLh6SWiYaaiZeeiJejiIdWhBZZh2RViGVQiHZKiXbi6NG5Nzc0Mk4xTyurb6mrduSreeesfdiugcgVeVcWfjUXgUcVhEgUiFjj49nULzkrM0UwRCleVYJkV2JoV4JsVoNwVJNgnQRipyddp0lcpzlXp2ne3reyUz9QOWk2aTB6mOp2msxxmr1vnKxtn6pXcSldcCRdcSVbcSZXdDfj3MXAKz0oOEE1QS9xSah1THN3TJJ9TJOCS6ROfQdZfxZPgolKhZlIiZjk3tHF",
        "amr-kit-09": "Qjc/MVoyWix/eIaBfJKFfqOJf6OOf6RGhVFBi7M+iaY5iKc0iJfq1dfgQTY/MFk0Wi2XjmiSjp2Ni56Ji56FjI1qbAhxbCZncpZkdqZjeJfk1MTGQj4+OFg3WDCKcHyJd+iGeemFfNqEfspNcRVRdFJLd4NGeZVDfIXh0NXqPz48OVY3VjCgcKigd9OieuSlfeapf9dEcRhDdkJBeUM+fFQ6flbf18/hPjo7NFQzVCySb5SVdKKYdsOdd8SheMVJiSJGjJVAjac7j6g3j5jc0MLVPDY5MFQzVSyUgWqPfq2Jfa6Efa6Bf51teSh4eCh0fFhygGhvhHje3c67MjgvM0gySCuFbAmHa3yFan2Ban1+a20ctHEZuVYWuVYUuFcQtmfq4rjgMDcsMkUvRSiiYjuoZUmna2imanmkbml+SwiATTF8UlJ5VmN1WWTt607iPDQ5LlMuUyiGY4SJZnKNZpKSZZKYY5M5fBVCgCUzg6gvh6ktipjl2srbLzQrL0QtRSemgfqmjOenjsmplMmpmKkxiRczjTkzj0oylEowmFrj5FbULzUrMEUvRShmVKVrVmNvVnNzVYR3U5RemwRloxhipClepDpapUrv7dLIOTs2NVA1UC6GtniBtZx9s416s410tHs/dCU/d3E7eXI3fIMzfnTZ0Kvg",
        "amr-kit-10": "Pjo7NVMzVC2PaiCQbIiNbsmNcbePcZmCUgmDVVJ/WXJ8XXJ3XoTh0UXULDUpL0MvRCh1bCxuaqdxb0dubnhscLdvbAhybEdpdaZoeaZmfJfi3jTGLzYsMEc1SC9kaZZwa1Nza3J3aoN7Z4MwpVQtqnQsqXgpqngirJfn69GHOjo3NU8zTy1RlIJWmJRYmKRcl6VglaVNlEFJmKNEmbRAmLQ9l6XV0sXKRzlFNF01Xi+ke7iigNWggteghsijibkificjgzUlhTcjiTghjEnw2c/aMTwtN0Y0Ri5uQ3V1RWN4RoN9RYOBRIRemAhpqQdoqgllqwlgrCnw6dbIMjsvNUczRy2CkgaAkkh/lCh9lRh9lid2awd2b3NxcpRtc5ZqdZfn3EPQMzwvN0g0SS53UIR5VaJ5WMN8XMN/XbVZZQhjdididyhgeClceknq47rEPDo5NVIzUi1lh3hih6Bif3BfgY9ffZpcawVabFJTcHJPcnJJdHTVyzLLNz00OEw0TC51WIJ5W4J9XJSCXJSHW5Q9bxc/cVQ+dlQ6eGY3e2bj3NDmOTw2N082UC9xn1B6lF90rHB1nIRzlc5TmyBRoaJJoaREoaY/n5fb2EXSOjo3NVAzUS1qS5NwS3NzTJR2TKR6TKRwZRdva4Rrb5Zqcpdodpfi28/f",
        "amr-kit-11": "Ojw2NlA1UC6ZZEiYa5WZa6ebbamdboxxaQl1bFZzcHdxdIdveIfR0UvGPDw5NlM1Uy6OQ0yUQ1uUQ2yTQ2yTRGwko4Mfo4oeomoaomoVoXnj2KzfOjc3MlEyUSyVbIuSctaPduiRediSfclNbDxgeClgeStcfEpXf2rk4c3KKDclMT4wPilWU39bT41dUH1eUo1fV3xMWU1WUT1ZUU5bVU5aWm3l3qDDSjtINmA4YjF1cPVzchdqdle/eQW/dgtbdgdudQZVfsZRgsdOhbfr1hzQQzxANlk0WS6rd5mlePeke+ijfuikgclWcRhdcTVbdVVZeGZXe2fk0tbWITMeLTkwOiqEiymIl2aGnGeEnWiBnmhLfipXjidYkBhWkhhRkzju577dVjtXNmlAbDtZcZ1aedpXerxUfa1Tgp1LYAZJY4JDZ5Q/aqY7bKbh1bfWLDUqL0Q0Ri15jjh/lld/mVh7mmh3nGhPgxdVhWZRh3dNiIhJiojm6c/NRjNELV0wXip6ZJp6aLZ5ard5bbd5cKgfYY0gaUYia0cibUghcFjw2dfkVDlRM2kxaSuThXSWh5SZiJWdh6aghZYuiJMriIYph3clh3chh3fa2NrcNjY0MU82UTBqgdhohOdnh9hni9loj8gfgTgihDcjhzkiikkhjlnk4cPZ",
        "amr-kit-12": "STpHNGA4YjKTmrSMpvaJqPeLp/iOqNhHnDVMqRdPqRhMqihKq0jv4MvSQj4+OFc1Vi6IVnGOWXORWpOVWpSZWZRWfQdafkRUgWRPgnZKhHfk1MvPTDxJN2E1Yi6Pi3qIkKyBjq19j6x4kapkgBdrgTRjg3RdhIZYhYbk18nHSj1HOGA3YDCDX5yRWsmOXuiOY+iOZ8lYfwpdhjhdikdbjGhXjlnk1MthQzxCNlg/WzlFXfxBXOlAY8dDaZdEbocnonYqpFYopWcipYgdp6nixc5/TTZKMWIuYiiadI2TccuOcrqLdZuHd5sVX/4Le9QPftUVgMYcgcfp3dPfQD08OFUzVS1mXPFlXsBuYYJ0YYV5YoZHehlMekRJfVVGf2ZDg2fj1czaLjsrNUQzRCxNl6ZPnJZQnKhRnahTnaclmXUjnJYhnYcfnYccnYjo5ISlVzVVMG0zby2HeMmCfceAf8iBgrmChblDq2M7r5c4rok0rnkvrojj39DYXjVcL3Yzdy2NkeaGmfiGmumIm9qMnMkoXsopYFgsZDktaDktbEnh6d/UOz44N1I4UjFwdNZ0dZR5doV9d4aBeJc8eRc7e2U4fmU0f3cwgGfc1s/XRT1DN1s2XC+aehmjejugeEybeGyXeFxWdydbdUZYeWZVfHZRfXfq1L/M",
        "amr-kit-13": "RTxCNlo2Wi+TbIqScOeQc+iPdtmReblqmRFrnUJdm6dZm5hVm4js1crALzQsL0YvRypbe+Zef8VfgbdihLhlhqgyeSgzfUQxgGYug2cshmfo6rTZMDYtMEc2STBgiKdsjHNvjIRzjYR2joQ9hRg7i3U4jnY0kZcylYfs7M3hLzQtL0c0SC5Ng8lOh8ZPiqdQjqhRkagshDgthlYsiWcrjHgrkWjp6snhTzdMMWYxZip/eep7ffh2fup1gdt1hctkbhhmb0RkdFVidmdfemfe28bWPDY5MVMxUyujnHWqnHeqnXepnXelnXgLb/wHhcUJiMYNirYTi7fp2nvn",
        "amr-motion-attention": "VjVUL240cC50pKR0q6V1q6d3q6d3rbZJooVJpYZJpXdGpYdDppfl56CzRzdEMV8zYC13oqR5qJZ5qJd6p5h6qadRolVPqHVOpmdLqHdGqZfv4Z+YNjczMEszSyx1oKR4qKZ4qKh4pbl4qLdToVVRpYdRpmhNp3hJqZfq55+cLUIoO0A6PjF5oLR/poZ+ppd+pJiCp5dWpVZWqWZVqWhSqnhQq4fx65mYVTVUL241by90o6Rzq6Z0q6d2q6d2rbZPolVLqIVMp2dJqIZDqJbk5puaWjVYL3Ezci1xoqVxqaZzqad0qbh1q7ZLn3VKpYVKpHdHpIdDpJff4piiXDNYLHEscSRsn7VtpZdspahvprhwqcZJnXZJpYVJpXdGpXhBp5ff6ZadcTVyLIY7ijNbouZZqMdaqLlbqslirpdBnHVBpXRBpGc/pXc7pXfj7IaN",
        "amr-motion-bashful": "VjhUM283cDFwqLRxr6Rzr6Z1sKZ2scVPqGRNrXVMrGZJrYdEr5bp5JmjVzdUMW40by11pKV1q6V2q6d4q6d4rbZKo3VKqIVKpndIp3dEqJfj5J6uVkVUQG5CbjtsqdRtr8ZtsMdysrd0s8ZNqGRLrWZLrWdJrndEr5bf4p2iVEZRQWpBaztzp7V0rbV2rqd4r6d5sKY/Op1AQadARKVCQ5RAQZfn35KYXjhbM3ExcSt6mpZ5n6d6oah6oah5ordKMotGKY1FKHxEKGxDKmrn7Ke+XTVaL3QvdCl2oqZ2qqR4qZd5qad5rLVLPotKQpdJQoZJQnZGP3fk8ZK4WDRWLnAxcCp2o6R3qZV4qKd6p6h7qbdHezhGfkNEgjNBhDQ9hUbg5J3iVjVUL241cC9wpcRuq7Zwq7d0rKd1rbdPpWRNqoRNqWZJqYdDq6bn5pub",
        "amr-motion-carry": "WC5VJm8tcSOBr6KGubOHudSIudWMt7VCs3E+u1M9vEQ6ukY3uFbj4fTwWC9VJ28scCOJoqKRqaSRq8SUqsWYqbY7olI1q1MzrjMwrDQrq1Xn6vP4WC9WKW8sbySQbqyhZUuoZ0ytbEuvdUk1c0sjaKoca5kXcJkWd5jm7O/dWS9XKW8rbySESOuTNH6bMn6lNW6tPkw6RzwpNZ4eNr8WO80RR8vh7OrqXS9aKXIqciKGSOuYNX6hNW6qOE6wQzs8RT0qNK4gNs4ZO80URsve7enqXS9aKHIpciGJWYqLXLOLYMOOY8SRZbZNYCpMZnNKapVJbZZHcJfh6NrnWi9XKXAqcCSkkiOxjjSxkFOvkVOskWQwlnIcl7IWl7ERl8IQlLPq8d/tWS9XKXAscCWdnUKon2KsoGGtn3KtnGMooKIZobIVoqESoaIRnaPt8vbz",
        "amr-motion-cheer": "VTdRLW40byuCs6KFucaFuNiHt8iLt8c+tHI6uVU6uUY4uEc0t1fj2/TuVztVNXA5cTKGcZ+Ybzuab1ybcV2bdmw+cX4ra8wpa70ob60mdazk3ujsWDdVMXA1cS5mdK1ma5tlaqxla5xmb5pkdWxla2tla3xlbHxlcHze37GvWDdWMHI0cy2NXZ+mWTypWzyrXzyrZUs2XI8eVu0aWN0ZXd0ZY8zl5vHwWjZYMHM0dC1paL9rYZtrX5tsX5xtY4tmalxrYTptX0xtYGtuY2zf5avDWzJYKnQvdCeIVuiOWIKQW3OSXnWVYYY/Uig9VXM7WYM5W4U2Xobj69zgWTZXMHIycyx6n8SApHV9pJd/pJiBpZc/UX9LZXRLaHdKa3dKbnjh5ZjcVzZVMG80cS5vpMRxq6Vzq6d1q7d3rbZPpGRMqYRMqHZIqIdDqJfi5Jyl",
        "amr-motion-coffee": "VDxSNWw7bjRyp8V0rqV1rrd4r7d5r8ZMlDdNmEZNmjdMnkdJoVjv7J/dUzlRM2w3bTF5pbV5rKV5q7Z6rKZ8rKZPdChRdlRQeVVOfGZMfnfo5aThTTpLMWQ9aDV4pZZ0rMZ1rKd2rrd4rqY/byhAc1RAdWY+eHc9e3fu4pfiUTtQM2k+bDZ6oqZ2qcV2qbd5qad5q6ZMXRlNXzNNZFRMaGVJanbq4p7kUztRNGo9bDZ6pZZ3rLV5rKd6rqZ6r6VLVxpMWURMXlNKYnRIZXbl35TlXzdcL3YzditvpMVurMVvrMd0rbd1r8ZQbwpRckVQdmVPeHdNfHfW5ZDZWDNWLXAucSh6oqV7qZV6qbZ8qKd9qaZQdBhSd0RRelZQfWZNf2jh5qXcWDlWM3A3cTF1psV0rbR2rMd5rbd6rbZNkjZNlkZOmDhMnEhKnljo5J/e",
        "amr-motion-curious": "VTxTNm07bjVyqLV0r7V0r7d2sbZ3sbZNqWRKrnVKrmZHrndEsIbs6piyVTNSLG0ubSZxpLZxraRyrJd0rbd0r8ZKpYRKq3RKqXdHqXhDq5ff4pSkWURWP3A+cDZupbRvrZZvr6dzrqh0r6dLpFRHq4VHq3dErHdBrYfi6qKnV0NTPW08bTRxpLRyrKVxrcd0rLh0r8ZFVF47R545RY41RX8vSo3j5ovjXT1aN3E0cC5zn6VwqLRxqLdyp8l0qsZMT1xBQ40/P306P301Q43k6YzgWUVWP3A+cDd0qdZ4sbV5sMd9s6V/ssYqY48gYo4sZT0zaD03blzg5ZXZUTZOMGkzaSx7oKV7qqV7qqZ6p6h6qsY0e50fe9kbfdoagtoah8rq5aPqUjJQLWowayp0oqR0qqV0q6d2qqd2rLdLo3RJqIVJqHZGqHZDqYbm5p20",
        "amr-motion-delight": "VjZTMG41cC9yo7RzqrV0qqd3qqd4q6dJoIVKpHVKpHdHpHdDpZfj4pinVzRVLm8ycCt1jsV5kYZ6kpd9lIiAlohTijZQjoZPj4dLkZhIlIfg4dzbWTNXLXIxcyqAb8iCcaSEc6WGdqaJd6hQbihNcWRMc3ZKdndJeIfa3tzhWTRWLXEyciqFTt6ZQV6hQV6oR02sUTs7Tk0nQb0fQs0ZR8wVUcvc5OjmXjZcL3YxdiqRXauTYrWSZLaSaKeTaqhciTVZjJZWjZhSj6hPkZnd6dnUWjZYMHE0ci6XnJOvnDSwnESxnESwmWU1nmMhpLMcpKMZo7MWobTk5+ftXDNZLHMvdCeRWY+HaXaHa2eHb2iHcng6V69LaHZLa3dKbohJcYjg59vgVTZTMW02bzBxo7RzqqV0qqd2qqh2rLZKonRJp5VJpXdGp4ZCp5fl5Zqr",
        "amr-motion-eyes-down": "VTVTL240cC50oqV2qKZ2qKd3p6h3qbdKooVKp4RKpXdHpYdEppfk5JypVTpTM245cDJxoaV0p5Z0p5h0p7h1qbdLoYVLpYVLpXdJpYdFpZfh3ZaiVktURm9LcEVzo6V0qaZ0qqd0qbh0rMZJooZKpXdKpWhJpXhFp5fk4pStVj9TNW4+cDR4n5Z4o6d5pJh5o6h4pbdLooVLp4ZLp3dJp4dFqIfg4aCsUT1ON2k7ajZ6n5Z6pKd6pJh6o6h5pbdKoYVKpYVKpXdHpYdFpZfq4qWsSz9IOWE9YDd0oKZ1pqZ2pqh2pbh2qMdNoXZMp3VLpndKpndFqJbs2ZqfYjthNXk4ejB5n5Z6pJZ6pJh6pKh4psdLoIZLpYZLpHdJpIdFpIfS35qrZT9lOHlAfDl0n6Z2pJd3pJh3pKh2pbdNoHVMpYVMpXdJpYdGpofX156j",
        "amr-motion-eyes-up": "VTpTNG46bzR6u5J8waV9wMd+wMeAv7dGunNEwWVEwkVBv0c/vmfv5/DuVzVVLnAzcSx6upN8wKV9v8d+v7eAv6ZGunNEwGVEwUZCv0c/vWji3uvsVy9VKXAucSh6u5J9wKV9v8d/v7eBvqdGu4JEwWVEwUZCv0c/vWjh5+ztWS1WJXIscyN6uZN9v6V9v8Z/v7aAvrZGuoJEv2VEwUVCvldAvWfj6OzwXzNcLnUvdSp5uZN7v6V7vsd8v8d+vrZHuoJFv2VFwEZDvldBvGjc6OvuYy5gKXYpdSN3uJN6vqV7vcZ8vbZ9vLZIuHNGvmZGv0ZEvVdDu2ja5evqYTJeLXYtdid3uJN6vrV6vsZ7vsd9vbZGuYJEv2VEwEVDvUdAvGfZ5uvsZixjJngndyF3t5N5vKZ6vLd7vLd8u7ZJuHJHvWZHvkZFvEdEu1fe4Ono",
        "amr-motion-fall": "VzJVLG8wcSpvcNhwcrRzdZZ0eJd2e5hVbzhUcWRSdHVQd4ZPeofo59rgWDJWLHAxcSuKYoyPZJOQZ7OTarOXa7VAZGw5Y2Q3Z1M0alQxbFXq6+TkWTJXLHExciuHWc2RVaeSWMWVW8WZXac+XF00Vlg0WUcyXUcuYVfk6uTeWjNYLXMydCuCUtyQRG2VQX+bQ36hSm1EVT03R50xRJ4qR50jTqzi8OzuWDNWLXAxcSuHWL2UTG2bTG2gUG2lV1xAWE4xS64sS64mUK0gV6zh6vLvWTZXL3AzcSyIebqdbUqkb0qnc0qqeTlDd1oqadwja9sfb9wdd9rn6fT9WjhYMnI3czCLlcWmjjeqkCerkjerlDdDkDYrj8Ylj8Yhj8YckMbo6OnlXjZcMXU0di+NmMSokDiskSitkzislThKkCYzkMUtkrQnk8UjlcXm9Ofo",
        "amr-motion-fly": "Xy5dKHIqcyRxZZp1aMR1a8V2b7Z3cbdPYhhOZXNMaIVKa6ZIbZfd59Paiy6IKZ4qnSS0ZCm2Z4e1apezbKizcJgydbEjc8QgcrMgb6Qga7T49djqgi2AKJUqlSS2UEe3Nk+4NU+6Nk65OE0oa7IgZ6YdZKUdX6YdV6fp6sTWhSyDJ5cplyO3Qzy2QmqzSHmzTIiyT4grb8MharUfZLcgXrciVbnz86vdgjKCLJQxlSyubya3ZSa5ZDa5ZDe2ZEYaebELddYIcdUHbMYIZ8fp7dDsdS9zKocriCWmijO1giW4giW4gTW3gTYghaEOhNQJg9MIf8MIecXu++jqcTBvKoMrgyaXY6umT26xT063VT27XzovX18aUc4OVt0IX+sHbdjl9uvzbzBuK4IsgyainkO1lSa2lza0mTavmkYln4IMm+YJndQJnsQKnsXm9+Tf",
        "amr-motion-high-five": "VzRVLnAzcSxxoMR0pqZ1p6h4pah4qLdSn1VPpHVOpGdKpXdFpZff4pqdWzRYL3Ivcih4ocV7ppZ6pbh8pad+pqdNkFNKlJNHlYRElIY/lIbe56PlWkRXP3E+cDdvqvVvssRwsdd2sseAspc/aj0uWZ4oWJ4gXK4aZbzd5p7oXTpaNXU1dS90o+V1q7R1q8d5q8h6rMc7HT4sC54jCZ8aDK8SFc7f7YfjXi1bKHEocSJ6jZZ0lNZ1lsV4k5h8lXdUMi1DH585Hq8vJM4pL8zl75rpXD1ZOHM3czFxqNZ0r7V1r7d5sbd9sbdLcglAZEc8ZjY4aDcvbFfi45ndWkRXPnE9cTd0qdV2r5R3rqd8sKd/r6c8nlQnoqMjo5Mfo5MbpKTZ4prmVTZTMW42bzBsodVtqaVvqqd0qqh2q6dPolRKqIRKp3dGqIdCqZfl5Z+h",
        "amr-motion-idle": "VjZUMG41cC9+sKKAtsZ/tteBtseDtLdHsWJDt2ZBt1c+tVg6tWfk4PTxVj5UOG88cDWLsaKOttaNt9aPt9aRtcc7sWI2uEQ2uSU0uSYxt0fj4uvsWjZXLnIycymOp6KPr9WOsOePsOeTr9c7qXI3sUM2sTQ0sTUwr1Xe4eTrWzlZM3I2cy+JrpKLtNWLtdaNtdaPs7ZHsHJEtVZDtjdAtUc8tFfi4OvvWzpZNHM3dDCIsKKKttaJtteLtteNtcdHsWJEtlZCt0c+tkc6tVfg3efwWTpWM3E3cjCDsqKFt8aEuNeGuNeIt8dKtGFFuGZEuVdBt1g9t2ff2e3rWTZXMHEzci1/sKKBtsaBt9eCt9eFtcdHsXJDt2VBt1Y+tVg6tGfh3u/wVjZUMG41cC6AsaKBuMWBuNeDuNeGt8dFtHFBuWVAuVY9t1c6t2fl3fDu",
        "amr-motion-land": "VzJVLG8wcCqibhmsaDmxaTqzbzqzdkgxdXYZYdsRaNgOb9gOeMfn6OHwVjFULG4vbymSe6qpb0qxcTq0djq1fjg0dVgaaMsRbtkPdNkPfdfo6u3xWDRWLm8xcCuUjZatgyiyhCiziCiyjTg1hHcceNkVfOkTgtgUitfn7e7oXE1aR3RKdkSFlsmZhE2hg06piD2tkTxIkio2fq4rfs4ig80cj8ri7PL0XDNZLXMwdCqXmKOwkkSzlVS0l2WzmWYulnIalrMVmKITm6ISmqPm8eftVTFSK2wubSeNp5KcrGOgrHKjqnKlp3MxpWIhrJIeroEbrXIYqYPl6PTxVTFTLG0ubidzcfh1dnR1d3Z2end3fXdabhlac4VZdZdYeKdXfJfd4dnaVjFTK20ubid7m5R6ocZ7oqd8oqd6o7ZUnzRNo3ZNo2dJpIdEpJjh45qZ",
        "amr-motion-lunch": "Uz5QN2o7bDRwiOllj+llkNpmkdpplblGcktMcTdPdChPdjlNeUrk3MnbVDpSM205bzJxi+hokOhnkepok+prlslIYzxOYyZQZSdRaDdRa0nk48/kUzlRM2w5bTJxi+hokOlnkdpoktprlslKXitQXRdSXxdTYyhRZzjl49XrUz9RN2s+bDdxi+hnkPhlkfpmk+pqlslLXjxQXSdSXxhTYyhRZzni3dDnVzhUMm4zbixvivlmkOhlkepnktpqlslHdUpNdSZPdzdPejhOfUnj4s3cWDNVLW8vcChwiOlmjullj+pnkdpqlLlHckpPdCdQdihQeDlPe0ri5MrbVDhSMm02bjB1hMpoi/lmjPpnj/prkslJcTtPcSdScyhSdTlQeEri4c7WVT5TOGw+bjhwiulmkOllkOpmktpqlslJdDtOdCdQdyhQeTlPfUnj3svc",
        "amr-motion-pat": "VDVSL2w0bS55paV6raV6rKd6rKd6rrZJp4RIq4VIqndGq3dDq4fo57G6V0NWPW9EcT10p6R0raV0rqZ2r6Z2sLVQqFRPrGZNq2dKq3dFrZfg5ZWiVU5TSG1Ob0l0qpR1r6Z1sKd2sad2srZLq2RLr2ZLr2dIrnhEr4fm5ZysVzRYLW09cTh1ooV2qaV2qad3p6h3q6VJpXVHqoVJqWZFqodBrJbb4KmhXTVYL3IrcCN2pcZ3r6R3rad5r6Z5r6VNp3RLrZRLq3dIq4dErJfi5pmlWzpZNHA2cTB2p7Z2r7V2r6d4saZ2scVEGz1SFQpVFhpVGRpTHjrx9JjUVjRULm4ycCxuZflqaLVqapVrboZrcIdUZRhYaGRYa3VXbYZYb4fh4NbhVTVTL200by5yqKRzsKR0r6d2saZ2srVRqERNrXVNrGZJrIdDrpbo6p6c",
        "amr-motion-poke": "VjRULm8zcC1vo8RxqaV0qpd3qah4q6dNoGVLpIZLo2dHpIdDpJfi5ZulWjVXMHMzdCx6kdZ+l4Z/mJiBmZiFnJhNo3RLppVLpXZJpYdEppbh49qjVDZRMWwxbCp0e/d1fsR2gtR6hsWAibU1o2IlqJIhqoEdqZIap5Pg3N3kTzpMNWY1Zi9zbr6GYkyMY12SZ0yXbUxFak0yXc4rXr4mYr0iaszt5/PtVjxSNm01bS59ZM2RWE2XWU2cXk2fZ0taeSplhCdliDhjizlfj0je3PLcWDZWMG8xbyqakUSfkoKgkqKik6OjkZQ1nGIro3IppFMlpFMho2Ti5ufrWD1UOG00bC6Pb52jazmmbEqqbzusdDowb44XauoRb+kQdOkQfNjc2OjuUTVPL2o0ay5zoqR0qaZ2qqd4qZh4q6ZPojVLqXRMqFdGqYdCq5bo5p2k",
        "amr-motion-report": "WjpYNHE2ci6AtaKEvLWEvcaFvMaHu7Y/rnI5t5M3t3U0tmYws3bY1+3wWjxXNXE3cS9tm/dlodlkotpmottqpblYfydWgnNThXRQhnVNiHba3MvYWj1XNnI4cjBxl/lontlnntppnspsoalSejdRfINPf3NLgYRIgXbl5MjdV0FUO28/cTlwnfhooulnotppo8pspLlPfDhPfXRLgXNIgnRFg3bi6s/fWj5XN3I4cTCDcsiGdYKIdoONd5OSdqVcjiZikjVWlJhSlqhPmZja3tbOW0FXOXI6cjKGdriIeIKLeZOQeZOVeJVqhxd1hydnjadkkKhikqjd4tnEWT9VN3A3by6AdbmCd4KGeZKKeZOOeKQzhZtMlRZPlghNmChKmjjb3dvIVT1SN205bjOIdbeLeIOOeYOTeZSYeZUZffkWkMQZlMUflaYmlqbq5eHn",
        "amr-motion-rest": "VjRULm8zcCyBtqKEvbSFvcaHvcaKu7ZBuIE/vmU+vkU7vEc4uVfi3vXwWDRVLXAycSqAt6GEvLWFvMeHvMeKu7dWlENSmINQmnRLm3RHm3Xh4/DmWDVVLW8xbymAtqGDvLWDvNeGvMeJu8ZXUo1qTixuT0xwUkxvV2zf4ffSVzpUM283cC6AtqGEvLSFvMaHvMaLu7ZhiBZhi2Nej2NbkWNYkmXe2u/VWDpVM283cC9Xi+dYjZRbj4RekHZhkYZ6eSh+fGZ/fWd+f1h8gWji3ceqWTlVMnA0cCxOeNpLeMZJecdJfMdLfch5eHh6eod7eoh8fIh9fojj47yhVzlSMm0xbSlNeNpKeMdJecZJe8dKfch4eXd6eod6eph7fIh8foji4LmdVkJSPG06bDJPfNlPfqdNf6hMgLlMgrl7fFd6fad8fph9f4h9gofh4pmo",
        "amr-motion-startle": "VjVUL240cC52oZV1qKZ2qJd3p6h3qbZKoYVKpYVKpXdGpIdDpZfj45moVTVSLG00byt3n5Z3pqZ4pph4pah4qKZRo1VNqoRPqWZKqXdEqqbj4pySUEFOO2c8ZzV6edyVcDybcjyfdzygfjo3d20cb9wWdOsUeesUg9nl3ujmSj5HN2E5YTJ0bOyLXl6SXl6XYl6ca0w9bE0nXs4hXr4bYs4Wa8zq4PDxXzVdL3YxdyuSeHujcjmndjmqejmpfzlYfBtMcHpKcFpFcls/d3rg7OPqXz5cN3Y4djCTqnOXr8SYsNSZsNWdr6Y6sXIztlMxtkUttkUotFbX5uTsVjZTMG40cC6RqoOWsMSWsdWYsdabr7Y1rnIwslQusjYrsjYnsFbl4uXsVTZTMG41by93oaV3pqZ4pqd5pZh4qLZSo1RNqYRNqGZJqIdEqZfj4qKU",
        "amr-motion-swing": "VDJRLGwvbimRnHOSnsaTn8eUn8eXn8hRoFNNonhKo3pIpXlFqHnj5eTlRjJELV4vXymUmHOYmaWYmcaZmcedmaY4kEQ0lHYylGgul2grmWjy393pRDJAK1ssWiOjfTOvczexbiiwaTiuZTkpW24VTr4NUc0IWN0GZNrx4ujyOTM0LFArTiK3YRm2Sl63SU62S02yT10pV00ZRZ4RRq4KTM0GV8rl6sLoYDJeLHcueCmIiLSKi6aLjriNkKiPk6g2mYIzmmcymkgvmlgrm2je7NzmYjJgLXoveyl8h9SAi5aCjJiFj5iIkZgmn6MjnmginkgfnUgbnWfa7dvebDJpK4MtgySUUa6lQ16tRE6zSk23VToVgNQIeOYHdeYIcdYKatjl9ubrZTJiLXsufCiPW82jTl6rT06xVjyzYUoUhcQHeegGdOgKb9kPacrc7+7g",
        "amr-motion-think": "WkRYPXFBcjpwpsRyrZVyrqd1rrd2sLVAuXE+vlU9v0Y6vUc2u1fk6JbtWDxVNHA4cC90pKVyq7Vyq7d1q7h2rsZZalxWZFZVb2JScnJQcnTl4JHfWTxWN281by13o7Z3rKV3rLd4rbd4r8ZeYDtjXjdkY1ZiaHZia3bm5J7LWThWM24ybixvotZxqqV0q6d1qrl0rcZbVpx0WFhwXpdwY6dvZ6fj5ZbLWjtXNXAzcC15o6Z4rLR5rLd6rKh6rbdeW4tzXVZvYqZwZqdvaqfk6KPNVz1TNG43bS1yqcV1r6V1r7d4sKd5saZTbGxPbVNOcVJMdGRIdXbi4ZrcVjZSLm0wbSd6oqV5qqV5qad7qah7q6ZAWo09XmM9YFM7YlQ4Y2Xk4KbaVjtTNmw1bS91o6Z0q6V0q6d2rLh2rsZhYTtkXTdmYkZlZ2Zkambn4pvG",
        "amr-motion-walk": "Yi5gKXYrdyWPglaRhZSPiLWPibeRi6czo5QvopouoXorn3onnnrY6MvYYy1hKHcqdyWNcFiMdLSMdcaNd8eOecg1o6MxoYown3otnnopnXne7tjfYi1gJ3YqdySJglWIhcaHh8iHiMiHirg6o6M3oZk2oHsyn3ovnnrg8crYYy1hKHcqdyQylrUxl5gyl5gzmIgzmYeMYziNZ4WMaaaNa5eNbqfd6azNYi1gJ3YqdyQvnKUtm5gsm5ksmogsm4eVZCiXZ4WVaaaXbJeXb5fX58PJYi1gJ3YqdyQtm5UunIkunIkxnHkynYiUbyeVc5WUdaaUd5eUe5fb67bAYi1gKHYqdyWLhGSKhraIh8iHicmHi7g3oqM0oIoynnsvnXosnHri9NHfYi1gKHYrdyWRdmeQecWPe8ePfteRgcg1o5MwopovoHorn3oonnnY6NHZ",
        "amr-motion-wave": "VzVVL3AzcS1xpLN0rIR0q5d2q7d3rLZKtGJGuXZEuWdBuGc+uGfi5I7qVjVUL28zcCxuo8Rvq5Rvqqdzqqd0q7dEj0RCk2VAlFc9lWg4l2jf45PkWTVXLnIycit2oaR1qKR2p6d5pqh5qLZFWk02S64zSp8uTI8pUo3h55HjXjpbNHU1dS92o6V0q7R0qrZ4q6Z4rLY5VH8fTuwaU+wXWewYYtrc54vsWzhYMHMzcyt1orV0qrR0qbd4qrd5q8ZDVU4yR64rR64lS74gU83k6JToXDZZMHMzdCt5oKV7ppV7pZd9pZh+p5c/T28mSN0eTNwaUewaXNrd5p3xWDVWMHAzci16n6V5o5Z5pKd7pJh7pbc8Zm0uY2YsZ0Ypajclb1jg45zhVzZVMHA0cS53oqR7p4Z6ppd7pqd9qKZCsmI7umQ6u1U3uVYzt2bj4Z7v",
        "amr-motion-write": "WTdXMXE2ci9wntRxopZzo5d3pJh5pqdxdSZ1d2JyeYNwe4Rue4bg3N7VWTpXM3A3cTB0ielvi9htjNltj9pukslWdhhXd0RVe1RSfWZQfmfd3NjfWztYNHE5czF9ibpvi9prjOtqj9trksphdylkekNifVRegGVbgnfa3NfRWjtZNHE6czN9iapujdpqjutokNtplMpjfTlrfjRtfzRqgTZngkfZ29PQYD1dNnc3dzCFipp0jdpwjutvkNtwlMpbcyladkRYeVRVfGZSfWfS4dzWX0FeOnZAeDmBi6xykOpukettk+tul8pjgShpgzRnh0ViiWZfi3fQ2trOWzVYL3Iwcil9hcxwi+ptjOtrjutukcpXcClWdENUd2NReWVPe3fg59niWkBZOXJAdDh/i6tvkOprkOxqkuxrlsphfSlmfzRkg0VhhWZeh2fX4NXN",
        "amr-tools": "UzlRNGw4bTJ8gvl7hOd5iOh3i+l6j8lFgTlKhDdLhzhLijlKjknm393dNjgzM040Ty2JfWyFeryAeax8e5t5fItQeQhQeEVKf5ZGg6dEhpfp5t/fZFFjS3pTfE10fNpyf8dzgqhxhqlxiqlGuHJDv5Q/wZU7wIY4vXfY1c3yS0FIPGI7YjSMl6iJmeiHm9qGn7qGo6pRgglQhkNNiWVKjIZHkIfj1tHZVTdSMWw0bi6VgsySguqNhdqLibuJjqsrgzwugxozh0o1ilo3j2rj49fZVjVTL24zby2sbCq5dCi4djm1eDmveUkVa9sHdOgIdukLd9kRecnj5unsSjlHM2I2Yy+YepqTfOiPf+mOgtmOhcpkdhducyZieZZffKdefpfo2tDHODk1NE82UDBzUrd3VnJ6V4J/V4OCVpNOezxaiEpbijpZjEpXjErs7dbAWzhaMXM7djWHnaiCna18nK14nK11n6xVYyVUZmBPaXFJa4JFbITf5NrZUDtMNGc0Zy2ZecmTe/eRfviQgfmShNlWeSldfCZffidfgSlchDni3tfWUzhQMWs1bC58jPh5lth5ltl7l8mAmalBcW1IiCRIiyZGjSZDkDbj29bkQz9AOFs5XDJ9Y7Z/Z4GCZ4GHaJGMZaNpeQhueUVrfGVof3ZlgYfj1NXJ",
        "executive/atelier10": "UjNQLWkyayyEfceDgNaCg+iChtiFicg+gUdBhCZChyhBijk/jUnl3eHlSTpJM2A9YzdrqJNyrKV0rrV3q7d7qqc8hSY4i3c0jZgxkJkukons4NndVD1UNmo+bDiHdYWIfMOJgNOMg9SPhMVXdRdYe1RXgFVTg2ZQhWbr3+XfRDRBL1sxXCuEmIGIm5SJnrONnbWPnLZvgyh5hzV6hzZ5iTZ2ijfx3d7AUTRPLmgzaiyHfcaGgNaEg+iGhtiIicg9gjc/hDZAiCc/ijg9jknp3uHmSj5KN19AYjl8oXKKn2SNn2ONnHSNmXUXq3IUsGUSsFYPsFYKrmfq3NzrWjpaNG1AcTudb22ldmmld3qjeYqgfIpPajlPbERPb2ZPcndPdmfq8OHhaERoPnpKfkWYR5+jQW2lQX2nRH2qS2tQVzpRWEVRXmVQYnZPZXft7+3g",
        "executive/burden10": "SjVHL2IzYy1ob8hocbRpdKZqd5dteYdRbyhScXRSc5ZRdqZQeafu5c/fRTZCL10xXipocNhpcqRqdZZsd4dueodQbyhRcoRRdJZQd6dQeqfx383cgFqAU5Zdmld8i9p7jsd7kZh6lZh5mJlngwdniIVki6dijqhfkajz7tXKNy8yKE0oTCB3pWSCpGSGpGOHonSJn2U+Z31PakpSbkpTc0pReVnk8OffOjo6MlE+VTd7jyp8pFR6p0R3p0Vyp2ZPniZUrDRUrDZTrDVRqlbi6ODNOkQ3P047TTSAXEiNWiaQWTaSWUaSWEZnqzVqtDZptjdpuCdluTfd5K3SPz88OVU7VjVnm3Rpn5Rpn6RrnqVsnaVemiVcnZRYnqRVoKVSoZXr6LvTNS8wKUomSB9obpFsdWNvdnNydXN1coM3lhU4mkM1nFQynlYuoEbm59jT",
        "executive/cairo": "VjlTM200bi5kgaRpf0RrfVZufFdwendNm1JHnJVFm3dBnHc9nHfm4s/hVjlUM200bi6HR5iLSnKNTJKRTJOUS6RHsnFEt1VDt0ZAtkc7tVfs5tLrVzZTL24ybyl4fblxi+ZujOhujuhwj9hZfjhfjRZjjghjjilijjnn58fDVzhUM200bi6IspKJtraItceItbeKtKdehyRSk2RRk1ZPlGZNlGbk5eG5WThWMnAzcCyHtpKIu9aIu9eKvNeNurc+MC5HLApKLCpLMCpKNUre6vDeWThWMnAzcCyffbidgcadg7eeh6ifipgsfTgtgUYug1cth2gsimjd4dvXVzVTLW4wbihtk9Zul6dwmJlynIl0n4lWpDZWq3ZYqklXrUlMsJjk5NiCWDZVMG8xbylxktZ0lpd2mIh4m4l6noldaCljZxZlaxZlbidicjjn5+He",
        "executive/controls": "YD9dOHc8eDaatJKduNaeuNeguNeitsczjsQlisMjjqIjjqIljKTk6+jWUj5POGk8ajaPtZGRutaSuteUuteWuMclnLQdnpIboHEXoIIUnYP26PDpWDtXNW8+cjiJtZKLudaMudeNutePubczmYIqmpMmm4Mjm3MgmXTr7e/rZkBjOn47fjWKu6GLvtaMvtiNvtiRvregn0OgpZKbppKWppOSpJTq8eLkYjlfNHkyeSyCiOqBkneClGmCmHmFnHlFspFBtmVAtkY+s0c8sVfn8uvjXjpaNXU0dS59het6jol7kXl7lol+mYkgodMbooQeonQfn3Ygnnbn7u3WZzhjMn8yfiqHiOuFkXiGlGmFmHmGnIgWa+cabXcdcFggckkidVnv9unVYi1jJXk0fC96iOt2knd2lXl2mYh2nZgcPNwaP3cdREcfSDgeTEjm6u7W",
        "executive/curiosity10": "WDRWLnAycSt+fdh9gdZ8g+d9h9iAishSfjdVgTZWgydVhThSiTnn6dTWWTRXL3AxcSuHgMiDhOeCh+iCiumEjtk/a4o/clQ/dVU+eFY8fFfl5+HcYERePXk+eTeIfdiGf9eCgeiChOmDiNpTXjlSY1JQZ3RNanVLbHbS3trfVzVTMG0ubSaIf8mDg+eCheiCidmDjMpWUo1uVSpuWFprXYppZZjr7NzJWTVWL3AycSubjkqPkKyJj6yGkJyCkpxLsXJJt1RHuEVEt0ZAtmbo6drtWjhXMXAzcCqUh4qQj6uLjqyIj5yFkZtKsXJHtlVGt0ZDtkdAtlbl6t3uWjlXM3A0cS2akGiUj5yRjp2Pjo2Oj3xLsXJJtlVHt0ZEtkdAtlfm6qnvUjRPLmkwaSmckViUj6yRjqyOjp2MkIxBVE44Ro40RX0vR30oTIzq5bXe",
        "executive/dialogue": "VDVSL2s0bC5iitlck9daluhbmdhenchkjChqlDdqlzhpmjhnnEju7rrEVDVSL2szbC5ii9lclNdaluhbmehfnchkjChqlDdqlzhqmjhnnEjv7ra/VDVRLmozbC1iitlck9dblelbmelenMhkjChqlDZqljhpmjhmnEjv7bi/VDVSL2szbC5iitlblNdaluhbmdhfncdkjShqlTdrlzhpmzhnnUjw7rrCVTVSMGszbS58taF8udZ8udd9udeAuMdLXHxCT3pGYUJEZFNBZWXr6fTdVTVSMGs0bS58taF9ucZ9udd9udeAuLcqbf0rgKcygYk3gok7g4rq6vTOVzVVMG4zby18taJ9usZ9utd9udeAuLdKSG5DOY5BNn49N344O33u7fTdVj1TOG05bTN8tZF9usZ9utZ9ucd/uLdMt3FKvVVJvUZGvEdDu2fq6PHx",
        "executive/efficiency": "ZVNjTXxOfUiUx2KbzJKdy7OgyrSkx6Ryx1JwzGRtzGVpzFZjy2bo+PfhUkVPQGg9aDd0sqJ7uIV+t5eCt6iHt5dxtEJutpdptZlktKlftZnx8ejUPSw6KFMlUh95mZJ+noaCnpiGnpiKnZhjn1FfoqZbophWoZlRoYno597TQzU/LVgvWCZrdrdveuRvfddvgOhxg9hShhJQjpJLjpRHj5VDj5bw2LzkQDk8NVQyVCyGZJqDZeaBauaBb+eDcshEVJxXVmdWXZZVYadWZKft497QTztPM2Q+ZziBi3OFj4OIj6ONj5ORjpRqkRVrlWJol3Jll3Nhl3Tj3d3WOTg5MU47UjUjbPodadkca9kdbNofcMpQckdPc3dPdoZQeXZPe4ff4cSGQjw+N1g1WC5fqaJir2Rmr2Zqr3ZtroYVV30WWDYZXjUYY1UYZlbn09TX",
        "executive/expression": "UzZRL2o1ay5iidlckudblelbmdhenMhkjChpkzdqljhpmjhlnEjq6bjCUzNQK2oxbChhitlbk+ZalehbmOhenMhkjChqlTZqlzhpmzhmnUju67TAUz1SOGo9bDhiidlckedalelamelcnNhkjChpkjdqlThpmTdlnEfw67rBVDhRM2o1ay5iitlck9ZalelbmdhenMhkjChplTZplzhomkhlnFju7bfATTNLLWM2ZTBiitlclOdaluhbmdhenMhkjChqlDZqlzdpmjhlnEjz6LjAXzNdLXQxdSpgitlblNZZluhamehenMdkjDhqlTZqlzdpm0hlnUjh87HCWT9WOW85bjJjicpck+dalvhamehencdkiyhqkidqljhpmThlnEfk57TCWjJWK3AsbyRhitlbldZZluhamehenMdkjDhqlTZqlzhpmjhlnEjk7q+8",
        "executive/keepsakes": "UzNQLmsxbSp0hNhxiOZwi/dwj/d0kthahBhehyZfiidfjiddkCjf3+biVjtSNG01bi+Bhp1ti+tnjexlj+xok8tZchdYdENWeENTe1RQfFfk39zkWD5XN3A/cjmBiaxtjutnj/xlkfxnldtbeRhheyRffiVdgTZYgkfj5tjSUzRRLmsxbSp6irN1k+dxlOhwk+hzk8hQilNVkzZZkxhbkihakTnl5dvHUzNRLmswbSp9iNZ3keh0kvlzkul2lMlMiDdVkSdXkhlXkylVlEnj5NbPVz1VNXA5cDF8i9d1lPhzlflxlelzlthMijdRlSdVlSlVlSlTljnj383DVi1WJ20ycC13UN6HQW+OPm+UQW+aSV4kMA0pLwgvNwguPQkrSBjl6OjfVi5VKGw0by+AWkuHR06CYaCCY8KGZLQlMg4pMAgvOAguPwkrSRjr6cng",
        "executive/outfits10": "VjNULW4ycCyDsaKFuNWFuOeHuNeJtsdGtWFDuWVAuVY8uFc4t2fn5fbxVjRULm4ycCyDsaKFt8aFuNeHuNeJtsdBUD8yQZ8tP58nQp8hSa3l6fLsVzRULm4ycCyDsqKFuMWFuNeHt9eKtsdCXZ06TK89ZGI7Z2M4Z1Tl4vLYVjZUMG4ybyxKgddGda1Fdq1Edb9HhadVVrxvWUZuXnZuYpZuZpbp6YjHVjNULm4ycCyDsqKFuMaFuNeHt9eJtsdGtWFDuWVAulY9uFc4t2fp5/PwVzRULm4zcCyDsqKFt8aFuNeHt9eJtsdBUD8yQZ8tP58nQZ8hSa3o6fLqVjRULm4ycCyDsqKFt9aFuOeHt9iJtsdDX506S68+ZWI8Z2M5aFTn5PDTVjZUMW4ybyxRgddWhUZRhmdXhzdYiDhVV8xvXEVtX4VtY6VuZ5bt63vH",
        "executive/overtime": "XT5aN3M5dDKGtKKIubWIucaLucaNt7ZNpENJq3dHrGdErGhArGfd6O3mVj1TN205bTKHtKGJucWJudaLucaNt7dNd0xTeSlafApcfxtahCvr5+3gXDZYLnIxciemhxqrlUenl1ehl3mdmXhISG9KRCpORRlRSihSTjnn7uDcXjVbL3MvcyiZaI+sbEyscFupdGuid3tMSJ5NRCpSRRlWSxdWTzjn8uHZWz1YN3E4cjGGe8qFfOiBf+p/gtqAhrpcgQhfgyhhhylgijpdjkrl4tvXWDpVNW0zbS2PksaJneiFnfmGnuqIn9hgjxhknDhinFpenmpbn2nm6NrUWDNUKm4ubiSBl9V9oud+o+iAo9mDpMhJmTVMpCdNpRhKpThFplje3ubbUzhOL2cxZieOaZqNafeJbviIcemIdcpMiDxLmjNDnlM9omMzo4Pt6tjq",
        "executive/perch": "XjVcL3Yzdy2ZpEKgqYKgrJKfrJOeq5RSrlFNt2NLuFNGuFRAtmTk69/xVUFRPGs9azaLqXGXsJKYsqKZspKaroRJr1JGt2NEuVM+uVU4t2bw7e/qUjxPN2g4aTKWqzajrDWnqyanqzalqkYerdYPq+YLq+ULquYNqdb48OrnQj0/OFk4WTJVgPlQhvVOivZPjvdSkOhcgBljgRdlhRhkiRlijQnu4LSyazNoLYEvgil7o+Z9qbZ/q6eBrbaDrrdboCZSqqNRq3RMq4VKqYXn85lzUDdMMWYwZSmFRKmLQliKQleKQleJQWiLeSuOehaQfSeRgReOhCjw5rbmUzZRMWozay15hs5lj/pfkPxek/xil+tcZAVeZ0Jca0FXbGNSbWXg3t7dTjNLLWUwZipUj+hSk5hUlIlWl3lYmXlkcDx1ejh3fUl4gjl1h0jz67PZ",
        "executive/practice": "XjdbMXUzdSyPW82NYsaLZ7aMa6eMbpdhYUpsZEZrZ3dpapdpbpji5urPWTpWNG82cC+KW72IYsaHZqaHapeHbZdjWDxpWSZqXGVpYYRpZIXp4ufJXjdZLnQwcyaQXL2OYraNZqaNapeNbpcvZM9HcRlPcRtScxxSdizl7unhWjZYMHEyciyPWs2NYbaMZaaMaZeMbJdDVipGWkRFXWREYIVDY4bg6OvjXj1bOHQ4dTKTeamXe5OYfbObf7Sgf6ZgdCVhd2Jde3JZe3RWfHTb5d3iXDZZMHIxciuDqMOLrpWOrJeSq5iVq5d5c0d5dqV5eLd6e7d7fqfh6+jJXTpbNHM2dC+DqMOLroWNrKeRq5iUq6dmdxdse0JrfkNogFRkgVbc5OrZWjVXL3ExciuXd8mVeuWUfeaVgeeYg8hHfihJgjRJhTVGh0ZDiUfk6+Tf",
        "executive/strategy": "W0FYO3I7cjSYjJmQj9mLjsuHj7yFkqpXWb10XEdzXnhzZIdxZ4nl5bTMWUBWOnA8cTWSjJmHjuqBjuyAkNuAk7pjbwRnc0Fhd2Bad3NVdmXk5JrTWjlWM3AxbymTi6qIj+mDj9uCkMuBk8pkaQlpZxVobjRkcWZhdHfk57PUUTRRLGg5bDKCh/p/jvp6jux3kOx4kso0GU8xHRQwJQMuLRIqMDTu5J3UVz1UN282bzCklAmIlMyAlMx6lcx2l9t1eQR3eUFxfGFsfmJnfmPi39bUU0BPOWs5azKckht7let1ldxwltxumNpmcgVpckFkd1Bed2JYd3Tm4b3YVTtSNW02bS+alBp3lOtvlexrlutrmNphagdobSJkcDJfckNZdFXm4cDUTDZJMGUyZiuklwiJlLyAlMx3k910ldxAeTxZhwhdhwlbiApViiro2sPZ",
        "executive/summit10": "VDtSNWw5bjKJaemIa6WJb5WLcZaNdJdAZilAaWQ/bHQ9b3U6cIfk3+nkV0VVP25CbzyAJb1+Itd/JdZ/KdWBK8c/J04/IxhAJBhAJyc9Kkjj69bMVURSPmxBbTqEieiCjdaCj8eDksiGlbhPiihTjjZTkDZSkjdQlTjq5d/nT0hMQmRDZD2hK0yjLaOkMNOmM+SqNdYtYmorYmMqZGQnZ3QlaGbt6M3KQDo+NVY3VzCXfDafdEagc0aeclebcmcosWIjtGYitFcds2gasmjp3tXlRT1DOFs4XDKRcTaScXSUcZOXb5SZbYQnoGMioncgoWkbomkYo2jx19vnTjBLK2MqYySKcWSPdISRdKSTcqWWcZaHeDaHfIaFfZiEgZeBg5fq497YRC1AKFkmWCCVHDyYDF6UJJKUJ6OXJ6VDklM/lWY8lWg4lWg0lWj14c7c",
        "executive/transfer10": "WzRZLnIydCyOfmmIgcmGg8qDhcuCiLo9sHI2snczsHkwr3ksrnjh5dnkXjVbL3QydSuOflmIgcmGgsqDhcuCiLs/r4I5rok2rnkyrHovrHjm8tzkYTReLngweCmRflmJgdmGg9qEhcuDiLtCroM8sIc5r3g1rnkyrIjb69XbYzRhLnkxeiqSf2qMgcqIg8uGhcuFibtPr3NJsYdGr3lDrno/rXnk9NvkXThbMXM0dC1qgcJtglRwgWV0f3Z3fXdDs4I+tHc8snk6sng3snje5dPaXDdaMXM0dC2FcXmJdrmEd8qBecuBfKpBtII+tHc7s2k5snk3snji59HbVjRTLmwwbSmyWBizXoitX7qpYcunZKo9snI4tWY3tGczs2gysmjk49zeVjVTLmwwbSmIPb2XMV6aMm6fNW2jOm1DsnM9tXc8tGg5s3g4s2jp5urV",
        "executive/vault": "X05fSHVOeElFtqFRvKNTuaVTuaVStqYtt4QivcYdvbUZuqYWtpbc6djjVkJUPGw/bjiFfTWLflKOfmKRfWKSe2N/rzR+tnd6tYp2t4lyuInk497dRT5COFs6XTSJf3OZgmGcg3GegoGffnNSpxZYsyZXsyhWsihRsDjx3OnHLzMsLEcwSClwRWxySbVwTcRwUsVxVLcuoDUto3UqpoYmp5ciqYfr8NfYRTdCMFw0XiySeyuXfFySe22Oe32HfHx1cQl7dCN7djN5eDN2eTXw3s/mQC48J1UnVSCTexqXfEyTe22Oe22Ge3xGRH9ZQkxcQ11eRm1dTHzw68TWWkZdP25PdEqLfSqRfEyOe22Je22DfHw3uWMyvXcuvHkqunomuXni6cDtVkJVOWxCcDqRfBqXfEyTfF2Pe22IfGxVexpWdCRVeSJSfSNPfzXw6cfg",
        "life/audit": "VjtTNW43bzB0itlrlOhplelpltlrmMhdiililDhklDpklkpil1nm6M3NUj1PN2s5azNwi9pmluhklulkl+lomMhMczRLdHJHdoNDdYU+dXbo5cHgVD1RN2w2bC5/dtF+eaKDeqOJeJaPdpdWiilgkyhjkxpilSpfljrn49XAUj5PNmo4ai9of8Rpf2RtflVwfGd0e2c1iVhEjxlKjwtKjytGkUrl39XMWjlXMnI0cy2Cf9l6g+h2hvl2ifp5jNlTfzhbgxddhxhcihlYjCnk5OLmWTlVM3AzcSyPY8yHZOiGaNmGbLiGcKlQfzdXgydYhxhXiBlTijnl5+DdWDpVNG81cC6Gith9jvh5kfl5lPp8ltlhaQZja0NdcGJXcXRTcnXj3tjcW0FaPHRDdj19jOh2kulxlflwl/lzmulnfkNlf5NfgKRZf6ZVfpfl6NvP",
        "life/coach": "WjZVLnIxciiItKKLuNaLuNeNuNePtrdPtGJLuWVJuVZFuGdBt2fj6ensWTZWMHEyciyJtJKMuMaNuNeOuNeStrhEW4tBXnJBYmE/Y3Q8Y3Xj5+3WXDZYLnMwcyeJs6KMuMaMt9iOt9iRtrciYOgSWegnZSUoaCcmajjh7OfYXjZbMHUxdSuNspKPt8aPt9eRuNeTtrcXX+sIZ+gHaOkJauoObMrg7uvqYzpgNHo1ey+MgMuJg9mDhuqBiduBjNptXip2Xjd0Y3dxZ5dva5fX5+DQXThaMXQydCuOhMqKhemFieqCi9uCj8pRs1JNtmZLtkdGtWhDtWje5+DoWTVWL3ExcyuPhsqLh9qFiuqCjNuCkcpRtFJMt2dKtlhGtWlDtWjl5+LlWDVVL3EyciyOhcqJh+qFieqDjNuCkMtQXI9ZbnRZcIdZc4hYd3jo5ePR",
        "life/day": "WThVMHEycCmBs6KCusWDuteFuseIubdRtGFNuWRLulVHuVZDuGbm4vPuWjhWMnAxbyqEsqKFusWGuteIuteMubdbUJ1ySS12Sz15Tj53Ul7l5vvYWDFVK24pbSN0RcZ5Mo9yOsx3NYh6MohGRnVKRYdKR4dKSXVKR2fu7nWqWTVWMHExcip0X/lxY7NzZoR1aYV2a4ZbYSlgY2RgZnRfaYVfbIbm6N7YWjVXL3ExciqIibeCjvh+kPp9kvp/ltpJbjhHdFRFd2ZCe3dAfnfl6dnbZTdkMHs5fzR4k/Z1ludymflznPl2n+hRZQVNanRHbZZDb5dAcofa6tTeZzdnMX47gTZ0j+dwlOhtl/lumfpxndlQXhZMYnNHZYVDZ5dAaYfd4t7eWjRXLnEwcil/cPl/cuZ8dvd7e/h9fug9r4I4sWY2sVczsWcxsWfk6N3b",
        "life/desk": "VzZVL28zcCx6gsh2i9Z0juZ0kOh3lNdegyhghjViiyVijyZfkTfo5+LZWzxYNnE2cS+BfOx9ftp2getzhOt0idtbWY1vXCduYGdtZIdtaYfs7eDNWztZNXI3cy+BfPx/fup5gut2hut1idtveyVzfFNrf4VlgZZigpfj5NrUVjZTMG0ybiyCXf6cXpqZZdmXa9mXcMlcdTxygRl0gRtzgitthEru6dnHWTxXNXE3cTB6hPl3iOh0i/hzj/l2k9lkdSdndjNlekNifVVgf1fl4eDcXDhZMXIycit/heh6ivd3jPh2kPl5lNlhbhlgcDNddVNZd3VXenbl7d3hXkJbPXQ8dDZ9hfl6ifh3jPh2kfh5lNlteyNvfVBqgWFlgXNggXXZ5uDbXj9cOXU9dzZ6iPh2i/hzjvlxkfp1ldlqeBZtezNqf1RmgnZkhWfc4+TX",
        "life/errands": "XjtbNXU3djCIr6ONs7eMssiOsriOsahodhhveRZufSdsgEhpg0jb5NDLXTtaNXQ3dTCIr6ONsreMssiNsriOsbh1cRZ5dXN3d4R1eYZyfJbc5NjZYTpeMXg3eS1phMNphmJthWNwhGR0gmZApGI6p3Y4pWg1pmgyp2fZ49DdWThWMnA0cS2GsKOLsreLssiMsriOsahHsXJGs1dFtEhBskk/skjn5dnlXjtbMnQ2dS2Bgel8g/h5hfp4iep7jdphgQllghhnhhlmiTpjjUrn6+DWXS5dJXM0dyyJhemEheqAiOx+itx/j8ssS24WQ80PTNsNWMgQY7bu6eTlWTdXMG86cjR/iep3jrp1kKx0k6t1l6ssWZ0vWxgzXygzYzgyZ2nk5OjlXTlaM3MzcyxidtxZfZlZf4lbgopehYmBkEiAlKh/lql9mal8m5rj7LrV",
        "life/extras": "WDhVMm80cC18ctx2celvdvlte+puf9pMsXFKtlVHt0ZEtkZAtWbj4eLpVjhSMm0ybSubSK2YSPmTTfmRUvmSV9pKsXJItlVGt0ZDtkc/tVfo4ejsUjROLmcrZiSqHX2nHeilI/ekKPemLOhHs2JFt1VEt0ZAtkc9tVfm5t7fTjNKLWMrYiOqHnymHvekI/ekKPemLeg7VZ9MZnZLaodKbZhKcojv5eDXWzhYMnI0cy2MtJKNt9aMt+iNt9iPtrdWcD1ecBljdBpjdytifTvh5OPfWTdWMXAycSyPtJKPt9eOt+iPt9iRt7hXfSpPao5GbmtBan89b47n6eWDVjJSLWspaiKRtZKRudePuOiQuNiSt8igPVyZKV6ZKE6YKE6YK03s7+i+XTxbNnU4djGQtJKQt9ePt9iPt9iRtrhyjBdtknJnl3JimXRcm2bZ4+LE",
        "life/habits": "VzRULW4ybytwgthpidhniupojNpqj8lbbBlZblRaclRYdWZWd3fr7NHbVjpTM203bjBvgdhoielliupmjNppj8lXZTpYZ0RYa0RXb1RVcWbr59PqRz5CN103XC50fNZthPhuhOpvhdpziMlcbClfbjZecVdddGhbd3j05MrUVjRULm0ybyxpeelmfdZkgNhkg9lnhclbeBhZe2NYfWZWgHdUg3fn6NnQXjhaMnMwcimDhtiAitZ+jud+keiBldhHLC1QKxhRLBhTLylQNUnh89/eWDVVL24xbyp3W+12XOdzYeZ0ZOd2aNhJsGJHtlVFt0ZCt0c+tlft6+XxWjJWK24tbSV6Pex+OLaAO8WDPNWJPMdGtXJEulZCu0Y/uUc8uFfe6NTtVzVUL20ybyuFsaGGttaFtteGtdeItMdXexhYfDVZfzZYgzdWhTjo6O/Z",
        "life/measures": "WD1WN3A5cTOBf/1/h+p5ivt2jfx3kdpRgClYgxhdhwleiQtZjjrk4NzgWTdWMHA0cSyFgN1/h+p6iut3jex3kdtTay1bbClicglidwpefCrm497eXDxaNnM4dDGDgsx3h/pxiftwjPxzkdtFg0pNiShSixpTjhtRkirf4+XhXDhZMXM1dC56a+12avpub/xrdPtteOtGhDlNiShSixtTjhtRkjrg5uvhW0BYOnI6cjRzfvpxi+dwj/hwkvl0lthjfxtrjRZqkChplDhklkjj5ebVWz9YOnI5cjN6ffl8f+d7g9h8h8h+i7lReSlXhxZXihhSjDhPkEjn6NfaWz9YOnI5czSjdsaifOWhf/ejguimhdgudBgugSQthCYphjcliEje5d3kWz9YOXI5cjOUkHqEltt9lsx5l8x3l8o4j4lJl0lRlztSl0pTl1rm5drT",
        "life/physical": "SjZHMWEuYSiLqpKOsLWOsMaQsMaTrqdHtHFEuGRBuVU/uFY7tmbu5erhQTY8L1cuViWheHWyaDm7Zym+aim8ckcjjIcKg+gFhekEidkFkbfv4eLkRjhBMVwxXCmdaJerT0yzTzy3UUy6V0oolYMPkOYNktUNlcUPl8X54+TeSjRILmIxYyqFnpOHo8aGpOeHo9iJo8dDoUJCpkVAqEY9qEc5qFfp4ebrUTJMKWcsZyJ7b+h+cZSAdIaCd3eCeodccSlddWVcd4dce4dbfojr6uneTztLNmY2ZzB2ddl3eqR6foZ6gYd7hIdHeSlHfnZFgZdEhahEiZjw4NjhUDtONmc3aDF2e8h3gJV5g5d5hoh7iphOejlPgGZOg4dNh4hMiojp4NPeUTNOLWkwailwg9hxiJdyioh0joh1kohUgyhUiXZTi4hRj4hQkojm3N7c",
        "life/play": "XDVYL3IucieEsaKHtsaHt9eJtseLtbdLtHFHuGVFuFZAt1c9tmbh6+npWzVYL3EucSeHsaKLtsaLtteMtseOtbdFVT07SUk5TDg0U0YuWWff6enWXTNdLXQ6eDSHsqKLtsaLt9eMt9ePtbdFRE9BPSk7S2I4UHI1UnTe4enUXjZaL3QvdCivWiy7YTq7Yzu4ZEyyZ1smWN0WYuoWY9saY9wgZcvl8OTbWDRXK244cjCFr6KYsWSesFOhrlSgrFVJZzxHaSdHbjdHckhGdljo5+rkYDxfM3Y+eTaPq4Glp0Soq0Onq1OnqkRWfQdKcUg8fJQ3hIMyiIPf59vYTYNKf2N7Y3Z/saGOtXKUtYKbtHKfsnNb8XBW92RV+DNR+ENL9GTx6OTeYDFcKnYrdSOJtKKNucWNudaPudeSuMdJWj1JWxdLYTdLZVdKaWjY6u/h",
        "life/reading": "XzRdLngyeSx9h+h6iud4jOh6kNh9lMhjhihoiSZpiyhojzhlkUne5eHZXzhcMXc0eC2Mf8iHhOeEh/iEieiGjNhOfVhSgCdVghhWhBlThznd497dYTxdNng2eC+DjOl9jtl5j+p3kup5ldphaDhkaUNhbGJcbnNXb3Xc69vZXz9cNnY9eDV9huh5h+l1iep1i+p2j9pMfTdPgDdRgihRhClPhznd4tjbYDRdL3gxeSuJgp11iNpviexvi+xwj9pFWWxEXURFYkREZlVDaWbg5+LiYD1dN3g3eDCJhJ10jOpwjPxvj+txktpjbihjcUNfdGRbdnZYeHfV5drSYD5cOXY3djCMhpx4j+lzj/tykep0lMphcgdidERfd1VbeXZYe3fW5djVWjNYLXIwcyqJhZx2i+pxi/xxjexzkMo+UW43V1Q5XVQ4YWQ0ZHbi59rc",
        "life/study": "VzRVLm8ycCyDr6KFsseEstiFsciHsbhglxZenGlcnHtYn4pVoYrn6+zTVzRULm8xcCt7j9pwk+ttlOxrltxtmspedhded1Nbe2NXfGRUfWbk597bWD1VN3A4cDJ/jtp0k+pwlftwmOxznNpYbwhYcTRWdTRUeDZQeUfk4OPmVzRVLm8xcCueeIqae+aXfueXgeiYhMlulxZ1myl0m0pzm0pvnFrm7NfDVzRVLm8xcCuIhMiFi+eCjuiBkemClNlKhUhOjTdRjxhRkilPlTnm6N3iWjpXNXE3cjCMfcWNgJOPgqOTg6SXg6ZYdidYdlNWeUJTeUROeVXo4+HgWDNVLW8wcSqJcfmIdOaHd/aIeueMfdg9cjg/djRAeCY/eyc7fTjm6eLrVzRVLm8xcCqRjMKTlcWTlsaVl7aWl7Y8i2I4kTU5kiY4kzY3lEbm6r/B",
        "life/suit": "YUNfPXdBeTuIs6KMucaNudaOudaRuLdKtmFFvGVDvUVAvFY8umfY4/HvYDhdMng2eTB5cOl4dIR4dnZ4eXZ4fHddbylec4VfdZZfeKdffJfc5t3XYjVfLnkxeip2k+d3mYZ5m4d7nYh9oYhgkiZgmIZemphcnZlZn5nc6uvVXjFbKnYveCh9br54fHZ4fmd3gnd4hXhdcH1le4dlfJhlgahlhaje5+PYYTJeKngueSaUsJOltUOrtUOusUSwqUZIr1MzuMMtt8QptcQmsMXl9vr/ZS5gJ3ooeiCUtpKWu9aWvOaYvNeZusc9MU05JCw6Iy06JS05KT3n8OjPYzhgMnoxeiuUtpKWu9aWu+eYu9eZucdHDx5VBwpXBwxYDBpVEUvl8OneYDNdLXgweSqUtpKWu9aWu+eYu9eausdFSQ1LSBdNSgdNTRdKUDje6PLr",
        "life/surprise": "VzZUMG8zcC15kbdwm+hunOltnOlvnshRkFdYmydbnChbnClZnUjn6dTVVzpUM241by57jalvl+lrmOprmdpunMhbciladEJXdkJTeENOeVXn5dDfWTdVL28ybyl5jshsmPhpmPpqmepunMlHYUpPXiZMXyZIYjZAZGfp6c3LWDVWL3AycSyOj6qGlcqAlsx8ls17mMsxbposblkzcjk4djk5eUnk5da6WDlUM24zbyuLetmJfOiGfeqGgNqGg8o4dUk7dhg+eSk+fDo9f0rq5NzWXTpaNHM0dC2LddqHdeiDd+qDe9qEfso3fUg6fik9fyo+gjs+hkvi5+XZWDpVNG82cC97fvh5guh2hPp2h+p5i9pMgChQgihShBpRhytPi0rl4N7iVzRVLm4xbyuMebaGgeiDgvmDhOqFiNk6fFRAgSdBghlAhSk+iDnl5Nzg",
        "life/weather": "VTJRLGwubCaAsaKCtceCtciDtMiFsrg/oZI6ooY4oXc0n3gxoXfk5ujXYD9cOXY5dzNugPhwh5lxiYpxjIpzj4pBp7RPq3hSqXpUp3pVpYrh7dm2YTVdLXgvdyePsJORtsaPttaRtceStKc9lZI7lHc7kmg6kVg0kHjh7+yuVjVUMG0zbiyDsqKEt8aDtteFtsiGtbhBqJM7qYY5qHg1qHgyqHfp5e3dWThWMnA0cC2Jb8iJc7SLdqWNeaaPe6dSchdQdmRNeXVKe4dJfnfl5d3hWDlVMm8zbyx0afpyapZ0b3Z0cnd0dohATjlCUmRBV2M/WXQ8W3Xn6OTqVzVTL20xbipxaH91ZIx0ZZx1aJx1b5praD1zYzx1Y0x2Zlx2a23v6rLaVjpUM203bjB0XJ9wWN1sWd1rXLxqYZxeW25mWjxpWk1qXW1qYn3w7NDe",
        "scenes/bookmark": "VjtUNW45bzN7hZxmjOpijPthjutjkNpZbRlXb0NWclNTdGRPdXbh3M7bVzpVM287cTR4g5xliupfiuxejOxfjttfeiVjfWJffnNafoVVfobe3cjDVjdTMW4zby1phupfkuhek+lglNlklslfeDhleERke0RifUVefkbm5NnOVDZSMGwzbi1diulbjphbkIlckolelolgdiljeEVje2ZjfmdigWjj4c7N",
        "scenes/holiday-copticChristmas": "UzxQNmk3ajBzb/lxb+N3csN8dLSAdaZhihhzjBp1ixt1iypyijng2dmtUj1PNmg3aTFzZvhzZdJ5abF+aqKCaqViiAhxiwpzixpxjCpuizrh3N60TTpKNWM0Yy15Rtl7SaF9S6GCTJKHTJVudxmAfRqBfRt/fRx7fjvs3uHPTTVKL2QzZi2BPNqBP8GEQ7GIRaGNRaRxbxuFdgmGdxqDdyp/eTrw39/O",
        "scenes/holiday-copticChristmasGift": "VjtUNG43by9xkPllkfphj/xhkOtkkdtleidrezNqfkNmgFRhgGbb2a7UVTtTNW44bjFvjvpjkfpfkfxhketklNpdcCdhcTNedFNadmRXd2bf2a7TVDZRMGw0bi15gMlsiOlpiOpoieprispTf1leiCliiRpjiipgi0rg4MnKVTVTL20zbix5gKZuhulphupph+priMpRf2ZbhihfhxphhypgiDrh5MW5",
        "scenes/holiday-copticEaster": "VjpUNG47cDV1qaR3r6Z3sKd4sbd4srUiircljkcmj0knkUknlFni4qPYUDdQMGc8ajZqbp1XcdlWdMpWd7pYfKohisgkjlcmj0gnkUkmlVnn4M3WWzRbLnM5djSnb021d0q2dzuyeUyufFsia8kncUYocjgodUgod0nd5OjWTTdLMWU1Zi+saz25dEm6dkq3eFqze1ofc8kheVcje0gjfUkjgFnp4O3b",
        "scenes/holiday-earthDay": "VTVTL240by5vlPhnmullm+pnnNppnslcmjZenVdenVhdnmhbn2nl6Me6XTtdNHU+eDhvk/lmmepkmetmm9ppnchfdyZndjRdeXVXe5ZTfJfV28fHVTlRM2oxaiuQY72LZdmHaemEa9qEb8pzZD2AaymBbSqBbyt/cjrn2+nQVjVTL280cC5xhsdqkvdnlPhnlfhpl9hSh0dYkSdclBhdlRhbljjj5dbQ",
        "scenes/holiday-earthDayWater": "XTxaNXU4dTGBosSBqJaCqKeGqKiJqahHl5RDl4ZBl3c+lng6lnff4aXjajhqMYI7hDV/o8N+qJV/qaeCqLiGqahGgoNAhIY/gng7gXg4f3jn66/iZjllM349gTeGobSFprWGpreIpriLp7hFgZNAgZc+f4c7fXg4e4fc4Z/jaDZmMIE1gi9+osN/p5Z/p6eEp6iHqKhWgGdSgnRQhGVMhmZIh2bj5aTO",
        "scenes/holiday-egyptNational": "OTc3MVI3UzBdn8VfopVgpJZipadlp6dXeShYfHRWfZZVgJZUgpfc2b/IMzgvMkwySytcnsReopVepKdipJdkp6dpZSlqZ2RoaoVnbYZlb4fYzrnEMzcvMUsxSylenMVhoYVhopdko5dmpadwXilxY2RvZYVtaYVra4fe1sPLMTYuMEo1Sy5anMVdoJZdoqdfo6dipadqZChrZWRpaYZobIZnb4fg3cHS",
        "scenes/holiday-eidAdha": "UzZRMGs1bC97j4hpk+hnktpnlNlnlshfhylqjhhtjxlukSlqkTni4Jy2Vz9UOW06bjN/jslqkvlnkfpnkvpqlNlfdSZmdkNjeWRfe3VcfHbY1rbIWDVWMG8xcCt5fcdyhudviPhvielyislSe1lZhiddiBheiRlbiind4dPPUzRQLmsxbCt2hMVwkOZrkfhrkfhvkthPg1VVkCZZkAhZkRhXkjjg3dPR",
        "scenes/holiday-eidFitr": "VTVTL200by53iMhtkPdrkflrkeluk8lLiUdWjyhYkClYkTlWklnj5cXGUDROL2kyaix7jrhpkflokeppkdpskslYbylccDJZckJUdGNQdWbj27XUVTZSMG4zbyyNipiBkPh/kOp9kdp+lLlNbAhTcApXcgxXdA1VeC3i4q3GUjRQL2oyayx2iMhtkfhqkPlrkdltkslNiDdWjyhYkClYkTlWklnj3sXK",
        "scenes/holiday-eidFitrEnvelope": "VzRVLnAzcS11jsdwktdvlNhwldlzmMhVjzZYkjZYlDdXljhTmFji5N7fWDVVL3A0cS10kdZwldZwl9hxmdh0nMhahDRch3VUh5hQh5lMiKnh5NzNVzVVL3A0cS5yd9lveaZwe5ZvfpdvgZhddilfeWVfe3dffodggXjh3tXRVzVVL3A0cS53iMR3jMh3jMp3jsp5kLlTh0RSjEdTjjlSjzlQkUnk5drP",
        "scenes/holiday-halloween": "XUFcO3VCdzxwl9hjmvpem/penPlgnelieSdhfHNdfoRYf5VVf4bW3qfGVTZTMG0zby1qlthfmPpcmfpbm+pem8lfdShed3JbeXNXeoVTe4bj45/QXzheMHY+ezdiftpOg/pMg/xMhOtQhctUXShTX2JPYnFKY4NGZIXi47nfVjZTMW40by11kadjl/lemPpdmfpem9lkciVhdXJddoRYd5ZUeIfl5rPG",
        "scenes/holiday-hijriNewYear": "UjVQL2s0bC5vkvpllupjlfxklutnmdlchClkhjVliCZjizZgjTfh3bjSV0FUO247bjR9lPlxl/pul/ttmPtwm9lofBhtfURrgENoglRjgmbT1a3NUzZRMGs1bS54l/htl/tql+xqmettnMlifghif0Reg2RbhXZZhmfg3rPNWEFVO3A7cDR8mfhxm/pum/ttnOpvndlkiAdsihVhjHZcj4dakYfT1KnC",
        "scenes/holiday-januaryRevolution": "UzVRMGs1bS9tnNZqn8lqn8prn8ttorpRnCZSn0hSn0pQoVpNomnn5M/YVz5UOG45bjOHmciDmtx/mb18mq16nKtLgShNhFVNh1VLiWZIi2fc18nZWEFWO245bjOTlZmLltuHlc2Dlr2BmaxwhDd8hidxiZhtjKhpj6jT1cy5VDVSMGw1bS+PgLiOhOaNh9eOiciPi7kxgEgzhCY0hhgziSgyjDnk4d3f",
        "scenes/holiday-juneRevolution": "aDVlL4Azgi2EdOqBdsaBeLeBe7iEfahqdjltd0VueUZtfFdrfljg5djVakBnOoA5gTORdPqNdceNd7eNeqiOfZh9cSiDdFWCdnaBeHd/e3jZ4dHaZDRhLnwxfSt7j+h8k4h8lYl9mYmAnIh2bSqCbzmDcUqEdEqCeGrc6+DUYTNfLnkxeit7j+h8lJd9loh/mYiBnYgiXe0SZOkRZ+oTaeoYbcre5+Ds",
        "scenes/holiday-labourDay": "ZDZiMX02fjCFhciEibaFi7eGjqiIkahljRdpkzhqkzpolUpkl3rb5dzNZT5hOXs3ezCoa6ynb8elcseldbikebh5gSmAhDmAhjp/iUp8i0rc59nVWzZXMXEvcSitJ56oJvemLdWlMcSlNKZIuGJGv0VGvzZDvjY/vEfd4uPlbTZrMIY2hy+SoPaRp9mTp8uUqMuYqrkZdOsIfegIf+gKgdkOg9nj7M7t",
        "scenes/holiday-mawlid": "TjVML2Y0aC6Tf3iThIqMhIuGg4yChYpHpGRFqIRFpndBqIY9qafp4LOeTzpMNGc3ZzCTgneShoqMhZuHhZuDh5pddidleEZce5hZfahYgZjh1arDTjZLMGY1Zy93hcR0j+dzj+h0keh2ksg+hFZBjzZDkChCkSg+k0jn4dDaTTZLMGY0Zy6Sg2eTiHqMh4yFh4yBiIs6YT4vUY8rUI8lUY8dV57s36/l",
        "scenes/holiday-mothersDay": "TzVNMGg1aS5hntZdo8VdptZhptdnqLdUmTdXn0ZXoUdVo0dRpVjo5NTVTjtLNWU1ZS5wfOdufcRvf8VygcZ2grdTlCdVmUdVmllSnmhRoWji1svTTDZKMGU0Zi1ek9ZYl7dYmcdbm7hfnLhXhhhYiUdZi0lYj1lXklno4cDMTTVKL2YzZyxajddVk9dVldhWmMhYm8hajBdfkSdgkylflildmTjr5bS7",
        "scenes/holiday-mothersDayCard": "Uz1PN2o5azJwjNdskNdqkuhrlehul9hWjDdZkDZbkihalThXl0jh29PXUzxQNWs4bDF2g+h0h9dziOlzitl2jclShTdUiDZVijhVjDhSj0ni2dXXVT5SN206bjOAg/h+hed8iPh8i+mAjtlMgydPhTdQiChPizhMjkng2tvcUjVPMGo0bC5+huZ9iud7jPh7j/mAkthBh0ZFiidHjRhGkClDkzjn3t3n",
        "scenes/holiday-newYear": "SzZJMGQ1Zi9lpcRkq6VgqchkqclnrMdDh0lGjldFkFhElGhDmGjo4JPeSjpJM2I9ZTdjpcRjqqZhqthlqshnrcc2YCk5ZEQ6Z0Y6akc5bVfn3ZPiVDdRMW0zbS1ti+dqkMRqkcZtlMZwlscyU0swW2AvYGAsY2IoZGTc287QQTY+MFk0Wi6gXj+2aBm5aQq3bBqycDklZCsmaTQnbDUmb0Yjckfn1Onq",
        "scenes/holiday-ramadan": "WDVWL3A0ci5npfViqOlhqOpjqcpmq7lffDdefpRagaVWgaZTgpff38bEXDZaMHU1di9UiPpJjOpJi9pJi9pNi8tNXDVMYIJGYpJCYZQ+YZbi6a/dVj1TOG05bTNTgfpFh/pEh/pEh+tIiNtHTiZGUYJBVZI+VpQ5V5Xj4MXhWzVZMHQ1dS+keCyrhEiohUmjh2meiWk/WzY9XYI5X5M0YKUxYJbf49fX",
        "scenes/holiday-ramadanDates": "Wj5XN3E7cjR5g+tuj/lrjvtqj+tqkcpeeSpiezRhfjRdgURZglbZ3LDWWT5XOHE7cjR7h9puj/lrjutqkOprkcpjfDZlfmFff3NZf5VVf4fX2bG8UzdRMWs0bC18gcxtj/ppjOxoi+xpjsxTayxRbzVQdERPdmZMeHfk363cVDhRMmw0bS56hPtuj/psjvxsj+tvkcpSbQtSdClUdhxUeC1TfTzm4bLU",
        "scenes/holiday-shamElNessim": "WDVWL3E0ci14keltmOlqmOprmNpvm7lWiydakTZckyhblihWl0jf4cvcWDRXLW83cjF2julplelplepqltpumLlScRVYdENVd0NSeEVNelbh3M7fVzJWK242cTB5j9lqluholvppluptmMkxUm8zUSo5Vxk7Wyo6YEni4MjjVjpTNG01bS95kelul+ltltptl9pxmblcfRVbgXRYg3RVhWVQhXbi3cvU",
        "scenes/holiday-shamElNessimKite": "U0JQPGo9ajZ6osV5o9h3pdl3p9l3qsluqyRvsUdts0hptEhktVje2czSUkFQO2o+azdondZooLZoorhppKhqqLhjfylngkNlg0RkhURghlbf2srJSjdIMWM2ZTB4fsh2gdZ2g8h2h8h3irlNnyRNo2ZKpGdHpXhEp2jr283gRjdDMl8zYCx7ZYx8acZ8a8Z8b7d9cadPmCZQnWVOnmdLoXdJo2ju3tHa",
        "scenes/holiday-sinaiLiberation": "UjlQMmk4azBpf9llgsZkg8dlhchniLhTgThWgkVYgzdXhjdViEjh2tXbUjlQMmo3azCGeeiCe9aCfdeDgNeGg8g3eDk8ejY9fCc9fjg6gUjm3OXmUjlPMmk3ajCPdsmNeMaMe8eNfsePf7hqjSZvkFZlkJlikZlflJjj3NO8UTdPMWk2azCHlsSAnOh9nOp+nNqBnbk6lkVDnChGnChFnThBnWjn3Nfa",
        "scenes/listen": "VjRUL24zby1vo8RxqqVyqpd0qqh1rLZRoHVPqIRPqHdLqYZJqZbh5p+jVjRULm8zcCxxorRzqaRyqbd0qLh1q8ZPaSpSajRSbSVQcDZMckfj5JXoTzdMMWYxZyt0m6V2oaV2oqd4oah5orc+RG04O403OWwzOG0tPXvr44/VUzZRMGszbCxxn8NzpKV0pJd2o7h3pccPb/oHfucIf9cLgdgTgsjm4Yno",
        "scenes/time-afternoon": "VD9SOWw/bjlup7RsrKdsrLlvrslzsMdWkzdYlzZZmzdZnjdWnzjr55vZVjRWLG44cTFvp7RvrpVvrrdxrsh0sLVZcylcdCZdeCddeyhafjji4J/UTz1OOGY/aDpyorR0p6Zzqrd1qLh2q7ZPWStQWSZRXiVRYiZOZTfu5JDkVjZUMG41cC9uo8Rvqadvqblyqcp1rbdUjjdWkzVYlyZXmidTnDfl45/Z",
        "scenes/time-dawn": "TTRLLmYyZyuIWayrXEysWz2qXD2mXTxLonVJp3VKpmdGpYdDpZjo3bikVjpRNWovaCiOXoqrXzyqXzynXzyiYTxVVaxsVThsXGZrX4drZIfh26/NUzVPMGksaCaLW5urXTysXD2rXTymXjtTPk5RPlZSQkRQRENPRUXT2rnFTzJMLGcuaCiGXaumXyynXi2mXyyiYUtFWCtHW0ZIX2RIYoZJZIbl27/h",
        "scenes/time-evening": "VTtTNW03bjB+g/l6h+l2ifp0i/t3j9lLfzlTgShYhAlZhwpViird19XgXDlbMnQ7dzR3g+xpifpjjPtijvxlkupicidndEJkdkJfd1RaeGbY3NbWVzhUMm40by5qivlilOlhk+pklepplspncChzcBZ0chZzdRZudzbf38/YVDRSLm0ybixxo9NzqqV0qqd3qrh6rKdXkChVlohTmIlPm5lMnZnh4qPT",
        "scenes/time-midday": "TzVNL2c1aS6HhItziNxuh91riMxsiqtfcjlic0RfdlRceGVYeXbl3svOUTxONWg3aTCJi5d4j+pxjdxvjtxvkLpfaydlbTNkcENiclRfdFXc173ZVDpRNGk0aS2Jh5l4ittxitxvi8xvjLthUhpoUQdqVSZqWCZpWjfk38jjTzZNMGc1aS6Ghat5j9pxjdxvjsxuj7trdyRvelJufVNrf2Nof2Xo4czh",
        "scenes/time-morning": "VTRSLm0zby12gelridlpiepqidpuirpYdxhbe1RZfWZYf2ZWgmfe4cjTWDlWMnA4cjFxfvlkhflhhPtjhvpoh8pXYihcY0RbZ1RYamVXbGba2b3dWjtXNHA4cjFyefllf/lhgPtigftphMpXVBpcVjRbW1RZX3VXYnfZ2b7XVDNRLmwybSt0f+lph+lnhutoh9tricpWdRlZeFVYe1ZXflZWgEfe3sbT",
        "scenes/time-night": "WT1XNnE8cjV5hPl2hehwiflvi/p0j9lLhDlRhShWiBlXixlVjirb29jhVzxVNm47cDV5gvl1hehviPlvivp0jtpLgzlQhThViBlWihlTjTrb2trfWj1YN3E8czV5g/l2hOhwiPpwivpzjtpYcylac0NVd1JReFRNeGbg39vgWDRULm4ubid6gPl1gvlvhfpviPpzi9pNgDlTgihWhRlWiRlTjDrf4Nzg",
        "scenes/time-sunset": "WD5WOG87cTWFkZxwmuttmNxrmsxsnLpdghheh2VciXZbjIdZj3jZ3cjQVj1UN205bjOKbo52duxyd91wed1wfMxmciZucDVndnZiepdefJfh3tTSVjNTLW0vbil/fatrhPpphexohtxpiLpleUZteURkfYVff6dcgJfg4sS/VzJVLG4vbyh1i8lumfhrm/lqnfltn9lOpENLqYVJqndGq3hDrWjg5svm",
        "scenes/weather-clear": "TjRLL2UzZix9uJF/vcV/vdeBvdeEu7dtawZtbnNpcJRncqVldZbs3+/XTjNMLmYyZytvddlvdsRvecVxfKZ0fqdLdjhLdkRLeVVJfHZGfnfq3tjmUDVOMGc0aC5yOr1yNtdxOeVzPOR2P9VDN25DNidFOSVEPDVCP0bg39vSUzBQK2gsaCVxJNxuHclvHMlwG9l2Hdg0t3IzvEUzuzcvuUctuEfV1c3t",
        "scenes/weather-clearNight": "NDEwK0osSiV4aTx8ald6bId6cId5dYcpo3QnppYmp4cjp4ggp5jg4KO2QT1BOFU8VzZ3ZTt0aadwa8hub8hucbgft4IcvWQbvlUYvEYVumfizrvXWz9cOms/bTqFV1aIWIaIXJeGXZiGX5g1kUQylZcvlpktmJkqmonSyIDpLS8pKUMpQiJ7Zit+aFd9aod+bIh9cZgIVq8WXUwbXk0fYU0hZG3i47PU",
        "scenes/weather-cloud": "TTRKL2ItYidohOllicZki9dkjshnkchQhShSiEZSikhRjGhQkGns39LWTztMNWY5ZzJqhdteidtcitxcjcxekbtOdDlSdDVPeGVLe3ZKfXfm3NfYUDBMK2MoYiJ7gNl4g+d3hdh3iNl5i8k+gklChDdEhydDijhBjUnp39HhSzZIMGIyYyx9YrR/ZZKEZZOJZpWNZ5ZZiStojypojztnkTtkk1vr5tvL",
        "scenes/weather-cold": "VDRSLW0zbixxdtpve5VwfYZxgIdxg4dQdDlReXRRe3ZQfodPgIjd39jeVDVSL2w0bi5uY9prZ5VraYZrbHZqb3dTZDlXZ2VXaXZXa5ZXbpfh4NDaVTRTL200by5tbI1rZIxqZIxqZY1qaotkbExpZUtqZFxrZWxsamzi6KrJVTNTLW0zbyxvcttueoRvfHZufndugYdXcipYd3VYeIdZfIdZfojc39rV",
        "scenes/weather-drizzle": "RzNELV4tXiaAl5KDnrODn9SEn9WHnrZKnVVGooRGoHdDoYc/oZjr3tyRTTxLNWM6ZTSPdimZdkqadkqYdkuVeUo3rnI0tGQztUUxtDYtslbl28XrRjZCMFwvXCmTdSibdUmbdUqadlqXeFpCWTpFXmRGX4ZGYpZHZYf03cfZSDZFMF8yYCxmj8RllMdnlMlplslrl8g2rHE0s1Q0tDUyszYusUbt287r",
        "scenes/weather-dust": "UTZOMGkyaixojOlokoZolHhql3hrm3h3bgd1cGNxc4RvdYVsd4bm3NXQVD1SNmw6bTSGatiFbcSGcLWJdKaMdqdNbyhPcURMdFRJdnZGeHfh3OPrUTZPMWk1ay96Pf53Q7Z5SZV6TXV6UHY8Pm5ERURGSmRGTnREUYbc1NTmVjBSK2sqayN2YflzZKR0aIR0aoZ0bIZMYRpPZFRPZ3VOaYZObIfq7Nfh",
        "scenes/weather-fog": "QjhAMlo3XDFxrZNxssZxstdxscdzsbdGe0lLg0dJhGlHh3lEiXnm2ODMOTU2ME8wTypxrJJwssZvstdvscdwsLdwRi13UFl0UopyV4lwW4nd5NrPQzNALlgtVyZbJdpXIbdVIOhXIddaIddQcylVfkhSfmpQgWpNg2nv2KrZVzdYMmw8bzajgBmpkUSolEWllUafllddjSRXm2VTmXdRmHhQl2jc5Ord",
        "scenes/weather-hot": "WDRWL3A0cS1qg9loiqVpi5drjIhskIhhgjdkhWRjh2ZhinZejHfg4tHYVzVVL280cS6Rd6mPesaOfLeOf6iPgqlughdxhVZtiHdqiohojYjg3tjUXS5cKHAwciuAJc15H+t2Idt0I9t1KslCbFtFbzdGcUhGdVhFeGnn7t7iVDZRMGszbS2CVK2ORG6SQX+XQ3+cSX07ezk9fDc+fkk+gmk+hnnm4+fe",
        "scenes/weather-rain": "QTc9MVcxWCttVflqWMZpW6ZqX5dqY5dpfhhngoRkhJZkh5djiofq2s/QPzY8MFUwVSl6Wtx3XqZ3YZZ2ZIZ2Z4dufidvgXRshJZrh5dqiYfk1dzXPUQ6PVY/VzhjcPhicaVjdYVkeHZle4dqiSluimZtjXdtkHdrlHff183WQEM8PVc7VjRkdOdjdbVjeKVke5ZlfZdqijlvjGZwjmdwkWdulWfb0MfU",
        "scenes/weather-snow": "RjVEL140YC5vtMJxurVzu8d1u8d6u7Y3tmIyvXUxvVYsvFcovGfx3d3iTDtKNGM1Yy2RYUyiYSmjYTqiY0qhZUo3tmIyvXQwvlUsvWYnvHbl2K3eX0BcOnM5czKLXBmSXVmRXGqRXXqQYHo2tWIyvGUvvVUrvGYnu2bP2pzhRTdCMV0zXi2McWmYcliZcnmcdGqcdmo2tWEyvGUwvVYsvFYnu2by3Zbf",
        "scenes/weather-storm": "VDNRLWwybSx8nZV9o5d9ppd/o5iCpodDnIVCoYRCo3Y/pHY7pYbi462tVzJTLGwqayNpe+lnfZVnf5ZogodphYhbeRhcfnVbf4dZgohYhYji5dDNVkBTO207bTZkddlgd6dieXdhfHdhf4hZbBhdbVVdb2dbcndadXjh2tDTWS9WKm4obSJ3mbZ3n6Z4oad6oah6oqdHmHZGnYVGnXdEnXc/nYji5Z6j",
        "scenes/weather-wind": "cjVwL4s0jC6RpKWPrJWNrMiRrMmTr8dso1Rpp4ZppXhnpohip5nc55iLczRvLYgshySTf+iUhMSVh9aYi8acjbdfeV1KbcxCb9s+csw7esrp7NX0czhyMoo8jTeGbet9b+d7cdd6dNh7d9lFZzlGajNGbjNEcEVBdEbj6erlbzVtL4cziC2Op8SPr6SMrdiPrtiRsNZub0tyc4ZzdpZ0eJd2fIfg7ZLa",
        "tool-actions/adaptation": "Pzc8MVQxVCp2NmZ/OGCBOYGEOZGHOJJppyJorVhirHpdrnlYrnne0cXGPzw8NlM1Uy92QXiBRFGFRXGIRYGMRINipCRmsiVjtDditSddtTfl3cnVRENBPlc7VzVwQod7Q1J9RXGBRYGERJJjoiNlsCVisjdftCdatDft38DXLjorNUU2RjB6UVeFU0GIVHGMVYGQVYI+hD5SnRVUngdSoRhNoyjw6tHcPDM5LVMvVCmDSlqOTEGSTnCWToCaToEnVo81b3U0dJczeKg0fojg0dTSQEc9Q1RAVTpySIZ9SWGBSoKFSoKJSoJdhgdjhgVSj7ZPlLdNl6fm5tHQ",
        "tool-actions/adaptflywheel": "LzYtMEc1SC9kaZZwa1Nza3J3aoN7Z4MzpTQuq4Uuqngrq2gjrZfn69KGMj0vN0g2SC9uaId7a0J9a3KCanKGZ3RWkgZZmUNXnkJRo1NMpFTs4NDaNT4xOUk1SS9wX3d3YlN6YnJ/YYODXnRimiZdoZdZoqlXpZlWqYjp4MzELjYrMUYyRyxvY2d5ZUN8ZXKAZIKDYoNUhypjlxZimhdfnRdbnyfo6tDILTYqMEUzRi12ZEd8aFN/aHKCZnKGZIMpZ38ye4YxfZgwgZgwhIns6dHQOkA3PE44TjJ0ZEZ3ZVN6ZXN/ZIOCYoQ6WY1QXSdKZIZJaJZHa5fd28rT",
        "tool-actions/adr": "Uz9QOWk2aTB6mOp2msxymr1vnK1tn6pYcSldcCRdcSVbcSZXdDfj3ca/TUJKPGE4YTF3odpzosxuor5rpK1pp6xQdwhTdyZKfIdEgKhDhajq28fHUU5OSWZFZj53ptpzqfxuqs1rq75psKxWfghYgRRMhZZJiJhHj4jg39DOQ0NAPVo+WzeDoup/o9x7pc53qL50rL1Hij1cmhhfnRpeoBpZozrn2c7aSThFMmAxYCqDm+l9nct6na13nq11oqwwW48+bnQ9cZY9dZg9eojp18bWUFlNVWRQZEt9rsp3sOxzsb1wta1tt6xdgwdbhiJQjoJLj4RHkIXi6NLM",
        "tool-actions/agenticready": "R0VGP11FXz9Nv5Bdy3BhzJBly5Bqx4FddgdfeUJYgJRThKVQiKbo0sLNUEJQO2RCZzxQxZBbzoJez6JhzqJly5JeegZff2JXhKRTiKZQi7bs3svMTkpORWNLZUahl6qhquShreejr9ilssdmlwNonUNdoZdYpahWqajm33jAODg3Mk86UTSnm6eqo7Srq6CrlK+qp5NNdD9ijSdjjylikSldk0nv9E/FODc3MU46UTVQv5BbyJJeyqFiyaFmxqJUXl9cc7ZaecZbfsdbhLft8t7MPFQ6T1FQUkpLyZFX0oFc1JFf0pFjz4NmkgNrkyVbmKdYm6hUn6fk7NLK",
        "tool-actions/agilecompliance": "VT9SOmw5bTOVf7KZiqOdi7WijLanjLYvgkQri2QnjlUij2YbkWbj3+HfV0NVPm08bTaHgsGOjJGSj7KXkLKcj7M6gkIzj3EvklEpk2IikmLh5eHmUUpORWZDZz6CisGHj4SLkpWQlKaUlaU9iEM4kZQ1k4Yxk3grlXfn5NzmRUdCQltDXD19nqiYogh8o8iYowmZpAs5mypEuCNDuxY/vBc4vSjw1z7dTT5LOGQ6ZDSGccOOeYKRe5SVfKWZfaUoUn80aoM0bpYzc5cyeIfs4NrdU0dRQ2dAZzqAcbOEdpGHeaKMfKORfaRdeABff0FWf3ZOfohJf5jl5crH",
        "tool-actions/aikillswitch": "LDUpL0MvRCh1ay5uaKd0bjdubnhsb8hvbBhybEdpdaZoeKZmfJbi3jTGMzgwM0gySCxscjpudThqeHhofHpkgJtpdwdudSdif6ZfhKdeh4fq5EayMkcvQkZARzpufElxfgVkhKVlhWtfiAppfgdxfhdhhqdeirhcjaji3Sq6KD0lNz44PzFhamtbanpcb2lWcXtTdqpVcglZcTdPe6ZNf6dNg6fl3zjBLzcsMUYwRip3TYd9UHOAUIOFT4OJTpQtZI83epY1fag1gqg1hpjo49TWRlJETVlNW0eSoaiXaa+Yo7GYo8icqJY9aL1YaCpYbEpTcolRd5n03CnB",
        "tool-actions/ailockin": "Pjw7N1M1VC+lp5CprKSrrrStrKSvq6VicwZkdVJfeXRbfpVXgabQyGO3PEw6R1BGUUCkY1+nerKqfKerepiqfa9gewZhe0Nbg4RXh5ZTi6bU1zfDRklFRVhDWT+fUIqhbKShbM+jbL+lo6VscgVudVNoe4RjgZRghJXg1Tu6LzksNEQ1RS9LYZ+kfcWnfcergIarfI9JaF9hfDhifjphgjpehDnW2yyhMjcwMkgySSykp4SpsrSrtLattKWusaZSXk9Yd6VXfbdWhMhWi6fe3l+8PE85S01HTkKZn5CcpKWepsWhpcampLZhcxZqdTNgepZdfqdZgrfQ16iu",
        "tool-actions/aivelocity": "UTxQN2Y7aTV5WL2LXpiKZLiKariKb6hGcglHdmREe4VDf5dBg4fo3LvdWENXPW1Dbz2Ra2qScKeSdceTe7aUf6dmbwhvbgZfeJRcfJVYfpbh3b/DVEtURWhLa0WIXzyMX6iMY8iOabePbahMgwhKhWNHioRFjpZEkobm5cTfQDpAM1c/WjmIXi6LYaiLZciMa8iNcapYeAhidAlQgtdQh8dPi8fm27PKQDQ/LVY3WTGOXE6RY5iRaKiRbqiRcpkxW386coU6d5c5e5g5f5jr367WTUdMQ2BFYkB/XWyGX6eHZ8eHbseHdKdbawlhbSdVd5ZSe6dQf6fm3r3H",
        "tool-actions/andoncord": "TzVML2YyZyyiUBykTq6hTa6eTq6bUY1NaQ44UJ8uTp8jUr8bX87p39TmRzxENls1Wy6fcSudb52Zba6VbJ6Sb45rXwpwXClnaYVkbKZjb5bj08/KRTpBNFk0Wiyadx2Zdo2UdI6PdI+Ldo1xXAt2WClrZ4Voa6Znb5bq0cTOQjg/Mlg0WS2aciyZcJ2Vbq6Sbp6PcH1Va05qeBhteRptfStpgjnq19fYRTVCL1swWymeXCygWo6dWJ+ZWJ+VWo4yVI89aIU9a5c8b6g9dJjx2tLYUkNPQGU8ZjeUcT2Tb56Obp+Mbo+HcH1iYApnYyZcbqVZcaZXdJjm39TT",
        "tool-actions/aria": "RTxCNlo2Wi+TbIqScOeQc+iPdtmQeslqmRFrnUJdnKdZm5hVm4js1cq/RD1CN1o3WzCPY3uMZeiKauiJbtmKccpfnDFhoWJVoJZRoZhNopfr1MzRR1BFS11JXkOXbIuUb9eRdOiRd9iRe7pbpxFdq0NOqahJqqlGqpnt1s7bNz80Ok06TjSVYwyWZMmTaOmSbNqTcco2dn9MiyZNkCdMkydJlTjm68PqOj43OVE6UjOVbFuScNiPc9mNdtmOero1an9EfGZDgIhBhJhBiYjl49TdRWNCX1hcWVeAdGyEe1aGgTaIgDmAgXlBeI1WfEdTg4ZRiaZRjKf14D3R",
        "tool-actions/assessment": "LTgqM0UzRi2qb6qlcvakdvike+ilf9lNcghQdFVNeIZKfZdHgaft7NzCMDgtMkYyRiydcnuYePaXfPeXgeiYhclQcAhQbVZPd4VMe5ZKf6bv79DEOEQ0QEw6SzSfd5mcefebfvibg+mciNpfbApjajZcdJZaeadZf6bZ387FKz8oOkI6QzOcdHyXefWVfveVg/mXiMpXjgdelBRNmcdLnshJorju5NDCNDUxL0sxTCujcYuhd/Wge/efgOighMkwZ384fqY3g8c3iLg3jajp5dfUNlczVEpPS0pNao49cMdAdodCfGZBf3dYvCBYwWROvplKwZlFwYnk68jV",
        "tool-actions/auditgame": "VjtWNmlAbDtZcY1aedpXe7xUfa1TgpxLYAZJZIJDZ5Q/aqY7bKbi1bjXVT5VOWZAaTxZa31bdNxYda5Vd69Tfp1NlDBLoYBHpIBDo3A/oXHo06LpUUhSRGRMZkdbdJpbedpXfLtVgKtUhZpcqCBZroROqqhKqJpGqZjp277VTD5MN19EYz5ZfHxbhPhXiLlWjLpWkKtbphZfvGJdvlRZv1RTvlbp0bTeRTNELFk0XCxqal9rd/Voe9dlf9llhMo2bl87jaU5k9c5mcg4n8j21MnYTUxNSF5NYEpUdaxTfNlSf6pPg6pNhppDn2A+qrE7q5I3q5IzqIPtz8Hh",
        "tool-actions/batchgauge": "SjtJN141XzFSrWNopRhqpRdppSdopyddYQlfZGdZaqdXb6dVc6jszonEUUBPPGQ4ZDNet3JzsCV3riV4qzV3qjVjZxtobHdkcqdid6hhfKjl18/DT0JNPmI8Yzd8fip9iWhzjrpwkrpul5liZRlkaGdgbpdec6ddd5fe0muiOjY4ME4yUCx1XnaBYlKEYnKIYYKMXoNMcjxdiSZeixdbjSdWjkjp8NPaQTU+MFYuVih1ScpyVqN0WZZ2XpZ4YZc3fAo1g3c2h4g3iYk4jonq0sfiRkFEPVc4WDSNfweJiYKFhwiJiAiJhyg0hTY0iUU0jUUxkEYtkUf05Tbs",
        "tool-actions/bilingual-compass": "SjVHMGIxYiubgumZh9WYiteZjsibkrkphScsiTYtizgtjkkrkknq4NbUTjtLNmQ1ZC6ThdiSivaRjfiSkumTl8o1hzg2iyc4jjg3kkk2l0nm3M3OVkNTPmw9bTeaj7eYkvaXlemXmumYn8pYiwNfkjJQkrhMlblImKje3cnSRjVDL10xXiuai2mXkOaWlOiVmOmVncpVjAddkAZJl8dHnMhEoMj04NPPSTRGL18wXyqZj9aXkueVleqWmtqXn8o3WX9CcXRBdYY/eZg/fojw3srbVUZSQmk+aTiTlcmSmPiPnfqPovuPqdtYjAVckgNKlbhHmslFnrno6NfS",
        "tool-actions/bilingual90day": "QD08OFUzVS1mXPFlXsBuYYN0YYZ5YoZHehlMeTVJfVVGf2ZDg2fj1cvbS0JHPGA5YDNwZfNvaLJ3a5N9bZSCbpZRfwpQgDVNh0RHi3VEkHbs29jYSkJGPV87XzRuafNva7F3b4N9cIWCcYZRhQhRi1JNkGNIlHRGlmbq2t3eRUZCQFxBXTp3bsd5coF/dIGDdIKIc6RJkQdQlAU+nbY7osg5p8jw39jWRTRCL1wwXSp5bsR6cXF/cnKEcoOJcpQuVY88a6Q7b8Y7dLc7eKj039rkTFVJUWBMYEdzdcZ1eIF5eYF/eZKDeKNSqwFZtCJJsqlDtapAuZnx4dXh",
        "tool-actions/bingo": "QzxANlk0WS6rd5mlePeke/ijfumkgclWcBhdcTVbdVVZeGZXe2fk0tbWQDo8NFYzViyleJmge+eefeidgOmeg8lZchhecjZddlZbeWdYfGjf28rVSUFFPF04XjKgeaide+eafeiZf+qbg8pdcgdhdDVeeGVce3dZfXfk2MzXOTc2MVAyUSuwdHmqdvaoeOine+ipfdk9dzxUiQdWiQhUiBhQhzne39DLPTY6MFQwVCqucnmpdeaoeOioe+iqfck7Zn1HcndIdIhId4hIe3nl2tLaSEBFPFs4XDOqdYinduelePike+mlftlmbxVsbkRhc7Vfdadcd6fk18rE",
        "tool-actions/bionicbank": "MDYtMEg2SjBgiKdsi3NvjIRzjYR2joQ9hRg7i3U4joc0kZcylYfs7MvgOD02N043TzFhh6ZrinRui4VxjJV1jZVJfSNIgYREg4ZAg4c7hIfc28XaNUExO0o6SjR5i2Z8joKAkJOEkZOHkZRHgjNGhHRBh4Q9hoY4hobo4M/fLzgtMkY1SC9igaZxg1N0hHN3hHN6g3QvfW5BlQZDlRhDlShBlDnv7tHLLzYsMUYzRyxkf6ZzglN1g3N4g4N7g4QuZX84eHY3e5g3fpg2g4ju6sHaNkIzPko7SzZifZdugWNxgnN1gnN3gnQ8azo9bEM9cGQ7c3U6dobm3sni",
        "tool-actions/bioniceconomics": "WTRZL3I3dDKMvLSZupiXuZmYu5mZuYhJWTNGXIFAXoI6XoQ1XnXd36bQWzxbNnFCdTx2sIR9sZZ9sKeAsJaDsIVQdyJNeIJHepRCepY9eZfj57DgZkxnRnxRgE2mtHCqvcGswtKtwtOwwbRTeCBPeaNJeaZEeqc/e5ja4eXiRj5FN1xBYDyDfISNgXGQg5GUgpKagZMuiz1DnxdFoQhEohhAoynv2s/PQzRCLVk3XTGBgqWPh2KTiIGXh5GbhZImUl8uZ4QsbJYrcKcrdZfq1dbWSUtKRl1PYUtwfHd8fmR8fmV8fnd7gHg+ZF1QayVJcpZHeLZHfqbq2Y/d",
        "tool-actions/blameidx": "SjpHNGI2YjCLfeiJgteKhdiMiciNjsg+gic+hEU9h0c7ilg5j1jr2tDaTUJKPGM8YzV2V+Z3W7F8YLGDYqOIY6VQliphpRhgpypeqTpZq0ns4dTUU0BRO2k5aTSafaeagbKbhdSfiNWjisZCfxVAg2I9hnM4iIU0inbk3tjeNUIxPEs8SzWEcqyAdvZ/e8d+gMh9g7lMeS5jiBlmigtkjAtdkDrq5tTSOjY3MFEyUyt6fOp9fOd5guh5h9h6i7k3Y39Ed4VEe6dEf6hFhJji19LdU05RSmdIaUONoW2Do619n593nY9yno5efgBmgRJQgNhLgslHhMnk4svb",
        "tool-actions/board": "ODk1M082UDBzUqd3VnJ6V4J/V4ODVpNOezxaiEpbijpZi0pXjErs7dbAPT06OFI2UzB1Wad4XXJ8XYOAXYSEXJVciAVfjVRWkZZSlJdQlpjj38zdQT0+OFY2VjB1Ucd3VIJ7VYOAVpOEVZNlawloajRkcnRhdpZeepfj28/bNjwzNk02TTBvWKZzWXJ2WnN7WoR/WZRFgD1VkhlXlCtXlitWmTry6tPMPjg7MlUzVi19VKiCWIKFWYKJWZONWKQpWo80cYUzdZcyeZgyf4jw39bdRFBBS1lIWUJ3ZKh6Z3J9Z4KBZ5OGZqNYjgVblDJOmaZKnqdHoZf53M/W",
        "tool-actions/boardroom": "ODo2NE82Ty6JhWOOiHKSiZKWh5KchIRZfwZcgmRXhIVShpdOiJfY297ZNzs0NE0zTCyRhWOViYKZiZKeh5OhhIRjgRZng0RhhnRbiIZYiofY2dzJPkw6RlJDUTyOj3OUkXOakoKfkYKkj3NdgxdihURdiGVZinZVjYfe3t3aODY1ME4wTimRZEygcTehdDifdzibekgJd/oIiKYLi6YPjKcTjKfa3+/nLzgrMkYwRSmJhXSQiHOUiYKYh4OdhIQhXI4xa0YybUgycFgxdFjm3+HYMjwvN0YzRix0nAlgntpioXljn2pcnwguUpxCWFZAXZZAYZc/Zafi1jnN",
        "tool-actions/boardtriage": "SzxJNmM4ZDGCiaWGi5KJjqOPj6OUj6RefgRZg3FVh4JRiINMiHTp3c/jTj1MN2Q5ZjJ4i7OBkYKFk6OJk6OOkqRijBFflJFalpJWl5NSloXp3t3nT0FNO2U8ZjZ0haN7jpF+j6ODj6OIjqRfixFel3Bbm3FWnGJRm2Pq497xTDZJMGI0ZC59abSDb4GHcZGMcZKRcKRJhRpXnRRYoAZWohdQozfw4trbSzVJL2IyYyxvd7R5fYB8fpKBfpKHfJQ0UY8+ZZQ+aqY+cKc+dJfz4tjiV1BXS2xRbk10drZ8fXJ/fpODfqSHfaRdlTBeoWFSnZZMnadJnZfo6Nnd",
        "tool-actions/bubblekit": "QztANFkzWCyckk6XmK6Sl6+OmJ+Jmn5EaS1DakVCb0Q/clU6dVbsz87dSD1FN102XS6TmFqPl56Jlq+El5+Amo5QbAxMb0RKdFRHd2VEe2bp1MrhQkI+PFY6VjOXqEuRpZ6MpZ+GpZ+BqX1Mbx5GdVNEelNBflQ9gWbi1NHbNTsyNUs1Sy+an0yTna6OnK+JnZ+FoH4+cz5WhghYiAlXigpSjSny4MnWPjU7L1UwVSmalV2UnM2Qm66MnJ6In44mU28xaZQybJcycJgydYju183YRUtCR1hFWUCSrGyLrL6GrK+Crp9+sn1RbwtSbwZGfnFDgoNAhYTx19ne",
        "tool-actions/bubblesim": "STpHNGA4YjKTmrSMpvaJqPeLp/iOqNhHnDVMqRdPqRhNqihKq0jv4MrRS0BIOmE6YjRuYfVwZKF3aIJ8aoSBapVIqRNNuBdOughLvBlIvTjr39HkRj9COls3XDFvVOVxV5F3WYJ8WZOCWZRQrxNRvSZRvxhPwChKwDjx28viRzhEMl81YC+Sr5eNtMuAs/57s953tM0+hS9TnAdWngpTohpOpTny4b/XRjhDMl4zXyyXr4mDsv18sv56st54s80yX49BeKNBfMZCgsdDiKjv2rvUUUxOSGZDZz6OvZeBwPx6ve92vt90wa1kigRqigNWlLRSl6VOm6bp5MbU",
        "tool-actions/canvas": "PDs5NVM1Uy5wT8RzUGJ2UXN6UYN9T5RfdhhieVZffIdcgIhbhIje1dK9Qjw+NlY0VS1zUMZ2UnJ5UnN9UoKBUJRlfQdogkRihHdfiIddjIfo1s++RkhDQ1o/WjhyTrZzUHJ2UHN7UIN+TpR1hQZ0ikVrjJdokJhmlYjk09bNMEItPEY8RjVuTKVzT2N2T2N6T3N9TZRHgW5djyhgkhlglRpdmSrv6NjOMj8vOUg5STJ1UqV6VGJ9VXOBVIOGU5Mta486f4c5gpg5hpk5i4jz5tXVPFo5VVBTUU01p5YzqIcxqaczqJk3q5g9coxRcElNfJZMgqdMhZfh5nPJ",
        "tool-actions/capex": "QjNALVguWSeUfCmafVuZfGyXfWyTfWwNfXkSgUYUg1gUh1kTimns0bnQPjw7NlM0Uy2JTjaNUHOPUpOSVZOTVoQRiVgVjEcXj0kWk1kXmFno08bMPEQ9PVJIVUNSkqhQk+lNlttKmttKn7o2eyg5flUzhJYxiJcxjIfg18PDMkQvPUg/STl3oil8skV6tUZ3t0ZxuFcUmGkYnkYaoEgapFkaqWnk4s3FNDwxN0o3SjBnfYhmgKdlgJllgpllhJkeZW4odWQod3cneognfnjq4HXgQ1ZAUVZNVkc3mfQ3nMRBondGpGhJp3gNkY0VlikYnDkZokoZqFrs2dXN",
        "tool-actions/charter": "LzYrMUUwRSmBTLeEUJGIUJKNUaKSULRWdQdhdBdQe8dNfshMgqft6tPOQT8+OVY4VjF5WNd8W5GAXKGFXaKLXLRXnhNXrDZUrjhQrjlLrkjp4NTiQUU+QVc9Vzd2XMR3X5F8YZGCYZKHYKNsnANzo0Jup1RqqVVkrFbg3NDXMzcwMUkySitzS8d4T3J7UJKAUJKFT5RYeQlceydMg8dKiMhJjLjw6dvIOTw2NlA3UC93VMV7V4GAWIGFWJKJV6MoYI8zdoUzepcyfqgzhIjs49jbQE4+SlVHVkJzW9Z2XIJ6XZF/XqKGXaNgnAJloiJVpLhRqLpNranv4tTT",
        "tool-actions/clapforred": "KDclMT4wPilWU39bT41dT31eUo1fV4xLWV1WUT1ZUk5aVV5aW23l36LEKDklMz4zPi1LZp9VZ2pWaFpWampUbHtHZTxTYypWZCtXaDtWbUrl4pbEOj43OU41Ti9wX114ZUd5aFZ6amd6a2dvfSh3fjZxg3dvh4duiYfa1pe/JjcjMT0yPixpZGxtYmluZGluaHluaolXdyplfylkgipjgipfhDnu65a+KTcmMT4xPipRVX9XT31ZUH5bUo1bV41HWE5TUj1WUk5XVk5XXGzh3ajGTzpNNmI1Yy85tKFLvHJOvIJQu5JSt4NKVY5gWDdeX2hcZodba5ft2ui7",
        "tool-actions/claylayer": "Pjo7NFQzVCySb5SVdKKYdsOdd8SheMZJiCJGjJVAjac7j6g3kJjcz8LWQDw9N1Y0Vi6CfoaGhJKIhrKMiMKRibRTkCRQlZVLl5dHmphEnZjg0sjWRkVCP1s9WzaGhnqPjIeOjpeQkZeSkohZnEFVoaZQoahMoplIo5nm0HzcNjozNE00TS2PbYeRd7CTetGXfdKcfsVBfE9XlRdamAlYnBlVnynl37nSMTsuNkg1SC5nV51oY9RnZ8ZobMZrb8g1ojMuq5Ysq4korokjsIjv4sPbTk5LSmJHY0JKZO5ObPVQdMVQd7VPedhmlQBqojBdooVUoZdPopfq2V/B",
        "tool-actions/cloudbillshock": "MzYxMEw0TS19SJeBS4KFTpGKTqGPTqNbriNZsFlWsWlTsWlSsVnn5c20PD45OVA3UTCDUpWHVnGKVpKPVpKUVZNheAhreRZjfnZdgpdbhYfg3dDJPkA7O1I4UjKHRZaMSYKPSpOUSqOYSqRrfAZ3fRZngKhkg6hih6ji3NLFLzcsMUYzRyyETpiKVXGNVpGSV6KXVaM7eVxVhxhXhglVhhlQhTno5sfLNjU0L04xTyuFS5aJUHKMUJORUJOVT5QzbH1Bd0dDeUhDfFlBgFnm49rgMT4uO0Q0RC+BUoaEVoGHV5GMVqKSVaMwV75LWClJZHVHaYdGbZfp3c7N",
        "tool-actions/cognitive": "WDdWMm80cC6heymoe3ylen2he32dfHwge+gUe8wVe80ae7wffKzm5NDPUkRPPWg/aTiYdz2VeH2Md56FeJ6AeY0hk5slkX0sj34xj441kY3o4dDUVklURGxEbT2Gg8yDiNiDi7iCkKmClJlNhStRikhTjUpVkltVmFro5M/QTTlLNGQ1ZS+OkI2Amdx6mc12m81znrxBeU9SlhRTmQZSnQZMnifu4NHnTzhMMmU1Zy+Ygj2Vg32Mg52Hg46BhY0sSY80X4Q0ZJYzaJgzbojv4c7UX1VfUHRVd1GUpz6PqH6FqJ5+qJ54qp1lgQRrgyNciaVYiqdVjafa6tTV",
        "tool-actions/compdef": "UDtMNGY0Zy2ZecmTe/eRfviQgfmShNlWeSpdfBZffidegSlchDnj3tjVUT1ON2c1aC+efMmXfueVgfiUg+mVh9lefBhqfRVegHdag4dXhYfh3dXFUEFMO2Y5ZjKifsqagfeYg/iYhumZidlugxZ8hRVth5ZoiZdkipff3NW+SDVFMF8vYCildOmgdvedefidfPmfgNlJcVxhfxhjfwphgBpbgTrt4dXOSDVFL18vYCigd9maeeeYfPiYf+iag9k0Y3xAbmZAcXdAdHg/d3jv3traVD9RO2g1aDCjeNmde/iafvmZgumahdpidwdteCZkfWZggHZdgmfr39XC",
        "tool-actions/conway": "Nz00OUw0TC51WIJ5W4J9XJOCXJSHW5Q9bxc/cVQ9dmQ6eGY3e2bi28/nPT06OVE2UTB1XZV5YXJ9YoOCY5OIYpQ9cxhAdkQ+e2Q6f3Y4g2bk1s3gP1I8TlJKUkRzYZV4Y4J7ZJOAZJOGY5RejgVjkTFXmIFSm5NPnITo387fLVcqUUJSQ0yBa5iHcHKLcJOPcKOUb6VQkAhbjghJmLdInbdHorf17dDKK08oSUFLQkSCcIeGdYGJdaOPdqOUdKQpfY81kHc2lIc1mJg1nInv49TVNXczc0hwSWqAfZWEf4KIgJONgKOSfqVSzAFZ1BJGz5lB0Zo91Jnv79De",
        "tool-actions/cultural-debt": "glWCUJhYm1N9gsx7g+d5hbl2ial1jappgRdohXZliJhji6lhjpnj5dzEgmqDZJdwm2t8lLt5l8l3m5l1n5l0o5lmlwZjmZZinahgorhepajs59LJe1p7VZFelFl6h9p6i8d5jph2kpl1lplmhhhji4Zij6dglLhfl6jk5dTDVjdTMmswayqWaS2mdCimdjileUmhfUpogipqiJVpjKdqkadqlajp4NnEYDldM3czeCyXUb2WWuSVX9aWZMeYaLhtfgprg5ZqiadqjKdpkajb4tHChVSGT5pXnVONfZehcDqidjijeUief6OAkQaIkQR4m5RzobVxpKbl63/R",
        "tool-actions/culture": "SDxFNl43XzCQZcuMaOeLaueLbuiNccltbRd0bDZocqVndKdld5fj1d7LSDtFNV41Xy6abKuUb/eScveSduiTeNl1agd8aCdxb5ZvcpZudZbn2dbRRDxBNlo2Wi+NccqJdOaHd+eIe9iKfsh0cQd4cmR0dYZyeIdve5fr1dbRQTo9NFc0WC2UaruRb+ePcveQduiSeNludAd5cRdpebZofKdnfqjm2NLMQjg/MlkzWS2abKuUcOeSdPeSd+iTedk6Z41KdHZKdodKeIhKfHjp1traTT9LO2E2YTGbbaqWcOeUdOeUd+iUedltcAd7bwdodrZneadlfafl29TP",
        "tool-actions/datacontract": "Pjs7NVQ2VTCYiJiUi+eTj9iTlNmUl8pWlRVWmmRRnYZNn4hKoojh2sbVPzw8NlQ3VTCUjbmSkeaRlciRmqiRnqlWmQVVn1RNoZhKo5lIp4nm2sTTQUU+QVU9VTiRi8mPj+eNk8iMmMiNnKlanQNZo3RVpYdRqIhNq4jg3cbRM0MwPUk9Sjebi5mZj/eXk/iXl+mYnclDhW5cmxZenRhdoRhZpCjo5L3aN0AzOk06TjOcjqiZkuaYltiYmsmZn7kub383g5Y2h6c1i6g1kJjk4sDYQlNAT1ZMV0aSkbuQleaPm7ePoJiPpZlbnAJeozJNoshKpblHqant2szZ",
        "tool-actions/datagov": "ODc1MlA0US+MZIyPadSNbeWOceaQdNhWpCVbrCharjlYrjlVrznp59nXSTxHOF01Xi+MVp2RXOWOYtaOZtePachXohRatCVYtSdWtSdStDfl1dbeSkZIQl5AXzqOSY+TT/aRVeaRWeeSXdlUjAZakTZQl5dMm5hKnYji19jVOj43OFE6UjOdbYqbcvWad/aafOebf8hBfU5bkAhekgpelQpYmCnk5snVPzY9MVYyVyyXaLyYb/WXdPaXeOeZfMg3Zn9De4ZBf6dBhKhBiZjr2s/bTVVLUmFPYUqRf6yUhuSTitaUj7eVlKhYjAhdjBZNmLRLnLZKoafq3tPM",
        "tool-actions/datamesh": "QzlANFkyWiuHeaCLfZOPfrWUfbeZfbc1hzEyjHQujmYpjmclj2fs0tjeQDs9NVUzVSyFfLCKf5SOf5eTgJiYgZc/iTE9jII4joUzjocvj3fo29TlQEg9RFQ+UzhtjsBxlGR1knd6kYh/kodLlDBKm4NEmZdAm5c8nYfg4eTqMEUtP0Y/RjmAak+UiDOUjDSRkDSLkkZAoyA7ppQ3pZgyp5kvqIjs4dfdMT8uOUc5SDNhh7Nph4JuiZNyiqR3iqUnbI8xf5Ywg6gwiKgxjJjw5tLaNl0zWklTSE5RhdNWiHNZioNeioRjipRNsDBStUNDsqk+sqo6tZrn89Tm",
        "tool-actions/dataslo": "UTxQNmc9ajddYpxaZdpWaLpUa6tRb6o9p4A6q6M2rJQyrIQsqpTjyLvYVztWNG07bzVibmthculfdspdebpcfZo5q3E2tKMztZQvtIUrsoXj2LbeVEZTQWhDaz6ipAZ0qYRxq3Ohf69qrvd0nyJ1p3NuqpVprJZlr4bj2zLSLUEpO0M9RDVBj49Kn6hHn4dEnMpDn5w4iUxJoDRIoyRGpTZBpkbr5R/XNDkxM0o1Sy6GpQeJqgt4rjh0sjaGrgglYY8xdXUxd3cweogwfnjw6CjVT1ZPUGRXZlKXajmWjZCaasybbqhRcYdXhAdgiRNRkZRNlqVLmZbk3CLK",
        "tool-actions/dataswamp": "RzlEM10zXSyOhHmJga2Ef56Bf459goxlcxdtcjZkeJZie5dffZfm1s7DTDtJNmI1Yi6Mj4mGjK2Cip5/i316joxkehZweBZkfYZhgJddg5fh1s2/TT1KOGM2Yy99iXh7iKh6inh4jYh1j3pxgxd7hSZtipZqjKdojpfl2VfKRTZDMF0yXiyTiXmPiJ2Jh52Fh42BioxHdF1ifgljfwpifxpdgTru287CRTdBMVwyXCuTinmQiZ2LiJ2HiI2Dinw9Z35IdoZHeJdHe5hHfpjt1s3XTztMNmIxYiuKh3mFhq2AhJ18hY13h4xrbAZ3ahdlcrVkdaZidqfh2dTI",
        "tool-actions/detector": "SDpFNV41Xi6bclqUcMyRcLyNcqyKdZs+cilDdEdEdkdDeUhCe1np2sTiTThKMmExYiugcomecMyab82Xcb2TdKxKcilPdEZQdkdPeUhPfEjt4MrbS0JIPV87YDWcdKmXdteVeOiVfNiVfslgdxZpeCZlfEZjfldegWfk2tXGRTZCMFsxXCqYb7mUcteSddiSeNiTfMlZdBdldCdbd3dXephVfZjv3NLNQzI/LVktWSeZaquTcNeRc9iRdsmReck+YX1HbmdHcHhHdIhGd3jv2tXeTUJKPl45XzSXdKqQd9eNedeNfciNf7lbdhZldyZaeYdVfKhTfpjj2NHN",
        "tool-actions/dodaudit": "QT0+OFc0Vy2ZnWmWnc6Snb+Onq+Ko45rXQduYFJqZHNlaIRha5Xc0dPRRUZCQFo9WjZxgUVsg2BtgTVsgzNsh1ZrfgZtglFphXNniIZji4br0kHJR0NEPlw6WzNxkwFslpVql5VqmIRsmKdwigRukHNpk5Zml5dimpjp2WPLPjk6NFQxVCqXo3yQosyMpbyJqK2HrpxWfAZefyNPhLZLibdIjabk0tHESjdGMV8wXymYn42Sn82OoL6Mo66IqJ40WX9Ab4Q/c6Y/d6hAfZjt2dbUUlZQUWZQZ0p6i+FqjfRzijJ4i0dtjchXhQJeiyBKi8ZGjLdCkLfj5B3N",
        "tool-actions/dpcanvas": "JjMjLj4uPidcgZpXhdxRhc1Ohq1Lipx6Rwp9SDN6THN3UIV1VJbl3bLJLzkrNEQxRCtegZpZh9xVh81RiK5Oi5x6SQuASTR+TmR7U4R6V4Xe0sXOPD45OVE0UC1flYlbmM5Tls9Ql59Mmox6dxSGeRR1e6dwfLhtfbjU0KC+KDMlLkAvQCmIdlmHeZaPewaUdvqQfMpqfRdwf1dlgrhjhahhh6jn4iWyMzQxLkswSymHQoSNRWGQRoGURYKYQ5MyaGw9dGc7dog6eIk6fInl29TXQ0FAPVc5VzKKNoSOOHKTOYKXN4ObNpRueQd6exZpgLdkg8hih6jf08jG",
        "tool-actions/dt_tracker": "NjwyNkwzSyyQcA+XfnW/fIi/eoi/egxOeAdWezRPgHZMhIdJh3ja0xjRNj4zOEw1Sy+NegiUfpSXffe/eoi/ag9PfAdSfjNJg5ZGh5dEipfm3B3dM0YwQUc8RzWCfCqSiQJ0hUe/h4m/jQlXgghdhSNWi3VQkaZOlZfr5h3NKz8oOUI9RDaGgA+Siqq/jYu/j4y/lQpVkgddlxRKncdIoshHp6jw5xnELDopNEM1RC+Pb3+VhZWYg9eegZ6dgp8sb380hpUziqczj6czlKjx6B/XPFc5U1BRUUxMbo49cNg9dqY+e4Y8f4dLpxBKr1NAr4c7r5g4sXjn4tPb",
        "tool-actions/dumbpipe": "RDlANVkwWCppSbx0R1h1R3l3SZd8SYdEjhVFk1NEllRBmWQ+m1bqzpbtQz0/OFc2Vy9rT519UWh9UGyAVWqAW3tvT1+ATyqCUUuDV1qDXWru3lPZRUFCO1k6WTR1X5p5XId4W2l8YFh7ZI5tWG57VUl8WFl8Xnh9Y3jr2UfOQjc+MVcxWCqFcpuVjFaUjXeXjXeajXhLdU9kiBdniApniwpjjirq2GHRQTc+MVYxVyuClYCMlWaLlZeSlleVloc9Z49JfZZIgadHhahHipjn12TQSlJHTlxLXUaAeMqRlyCGkcCNlaCUgX9neQljfDVWhsZVirdUkKbl0UHG",
        "tool-actions/dumbpipecost": "czVxMIszjC1upeRkrflkrvtmsPppsPlMTlJHUYFCVII8VHQ2VXTk78jIZj1jN305fTJuquJlt/Zlt/ZktfhmsuhGVoJAWZI8WnM4WXQyWHXt8cDRaUtmRYBKgURXbPxVcMdWdKZWeadWf6dMZ1NDapI/anM6anQ0anTk8LvYgUV/P5lDmj19pNN0tvRxt/Vxt/ZztfdQaXRGapJCanI+anM2aITZ6rvHc0FvO4o+izefnIKhnXijnIqknpmonohWUG9cZXRbaYZZbodYcojZ7Li+Xm9banRqc2WUvaGYwnWbwoefwpilwpdjhb54iCd4jlZ3k4V4lpfh9drB",
        "tool-actions/eagles": "MjgvM0gySCuFbAmHa3yFan2Ban19a3wctHEZuVYWuVYTuFcQtmfq4rbgKzgnM0AyQCtwbUl6a1l6anl8anl9anlufgd+fwZ8hRR2iyRujkTo46HKLT4qOkI2QzCDaAqHaFuDZ2yAZ2x8aHt9hBaLhRZ5iaZ1iqdxi6jr3rfDLDYoMUIxQiqDaiqGanyCaY5/aH57an1Gbz1ceBpeeRtceytXfjnn5L/OMjcvMUgwSCqDazqGaoyDaI2AaI19aX0rZX82dHY2doc2eYg2fHjt4s3aMj8vO0U2RjGFayqGa4yCao1/aY17an1QcgdZcSdPd4ZMe5dKfpfs4MnO",
        "tool-actions/embedthreat": "TTxLOGE1YjBvScNzT3F3UHJ8UYJ/T6RtlxNznFJrn4RmopZio4bp09DUTFdKU2BRYUxzZLR1aHJ6anJ/aYOCZ5RtrDBur3Vmr5hisZletIjo39XbRU1DSFpGW0FuXMRwYXF1YnN6YoN9YJRioRFjqFFZqZZWrJZTr4bq0NDbMTUuL0cySCtvh4lsjclpkclqkrlplLkrfG8/kBhBkhpClio/mjnw65XoKzQoLkIwQypiqHdjqHhiqodjb49iqYcnYY8wd4YvfKcugKgvhZjq6UPVP1c9UlJOU0lkZMVpamFtanJxaoN1aJRbnwJdpzJNp7dLqalJrYjr39HS",
        "tool-actions/empiricism": "XDdZMnExciuaYb2VYueTZ9iTa7iTb6kgbGwmbRkpcBksczoseErc59veUT9OOWY5ZzKMYK6IX/iEZueDa8eEb7grgjwthCgwiUkxjVkwkmru5OPcT0FLO2Q4YzGMSdyJS/WIUtWJV8aLWcdCixtFkDhHlUlGmnlHnmrm3+LbSDhEMl0xXSqLYJ6HYfiFZ/eFbNeGcbhUfF9tjydvkiltlDpql0ry5OHITDdJMWExYiqNVa+JVviHXeaHY8aHZ6gmVY8zaJM0bKY0cbc0dqfr4OPdUFBNS2NGZECEa46Ba/h/ceZ+dsZ+e7dldwpqchldhaRbirVZkLXs4OXK",
        "tool-actions/escaperoom": "OTw2N081UC9xn1B5lF90rHB0nZRzlc9TmyBRoqJJobREoaY/n5fb2EfSRT5DOVo4WzJ2XJR/XmKDXoOHXYOMXJRPozBLqrNFqqZAqqc7qpfs0MjgQFE9TFRIVENyZKR8aGKAaYOEaZOIZ5RfpxBcsKJUsLZQsadLsZfl18XTMFgtUkVTRk1lgH5kfYpjf5pkhYhkiYhKohtZuBZZuxdXvCdSuyju8HjPM0IxPUo+Sjh9WpeGYnGJYpONY6OSYqQvcX85hZY4iac4jqg4k5ju5cvURntEd1h0WXB1fZV8gGKBgHOFgIOIfpRctgJouxJUv6ZQwrdMxKj02tLq",
        "tool-actions/esgchain": "TjZLMWUxZSuRYM6OZ8aMa8aMb7eMcbgrh1oyg1w2g3w5hIw8iIzr3eXXZEViQHg/eTmIdMWLeJWMe5eOf5eRgpg8kk1Ak2xEk31Hlo1JmYzc2crXW0lZRXFCcT1/edOCgKaFgqiIhKmLhqhsjgptk1RpnIVnoKdnpJfV49TMSTxGNmA3YTCBXKmEYaKFY7SHZ8WJaMY+iT9Dh21FjIxFlalHmpnx4tzUUjhOM2gyaCuPTL6IWcSJXqWLY5aMaJc4jz07kGxAkH1Dk4xFl4zq2+HVXUtaR3JEcj6HbLiFb9OHctSKd8SNe8Z1ewp8eQZsibNqjLVokqXX5NPO",
        "tool-actions/excel": "QDY9MFgyWSx/WreAXYGDX4GIX5GNXqJVfyZefzZVg4dRhZhOh5jr2dTETz9NOWQ4ZTKHYbeIZYGMZpGRZpKXZaNqfxdvgVZqg4ZohYdliIjh3NS9TUFLO2I5YzOGXaaJYYKMYpGRYpKWX6N5fAeCfSZ4gYd0hIdxh5jh2s/MPzY8MFYxVyqEXsaGYoGKY5CPZJGVYqNUdDxvgghygQpwggpqgirr2tS6Ozc4MVMyVCyHYKaJZIGMZZGSZpGXZKM3am1BdmdCeGhBe3lAfnnj3NDeVT1SOWc0aC+MV9aOWoCSXJCXXKGdWqNteAV9eAZne7hkfqlggajp3NvB",
        "tool-actions/excelfactory": "RTpENFw7XjV7fHOAfoKEfpKIfpOMfJQ5ikE1kJIykpMtkoYoknbk0dfaRzxGNV07YDV2gWN9g3KChIKGg4KKgoM+jGE5kaQ1kqUxkpYskZfhz9HYVEBUOmpDbT15fHSAf3KDf5KIfoKMfYM/l0A7nqE2n6Myn5Utn4Xn2NfiMkQwPklGTEBreHZ5e0J8fGKAe3KCeHNGpSdNtjdOtyhMuDhKuDjt5s+2PDs6NFQ5VjJ6iXSDjXKGjoKLjYOOi4QkWF8ta4Urb5crc5gpd4jk3NXSS2hKZF9mYWJ0fHZ8f2KAgHODf4OHfpRXoxBdqyJLqqhHrKlFrpjo1dPb",
        "tool-actions/excelfragility": "Mz0vOUg0Ry6Xg1yVg52Rgp6Ngo6IhH5YjwlikC5kkD9lkk5jlU3o5NDNQD89O1M2UzGfZXmfaNSgbuShc+akdsdPgQlQgjZQh0dPi2dPkGjo4dncPkI7PlA5UTSSl22Mlb+Glb+Al697nI9kewVrfgJZg7ZWiLdUj6bi49LTNEwxR0hDSD2TnE2PmK+Ilq+Cl559mo1afwljfghUjJRQkbZQlabv6NLKMTsuNkUzRS2XjFyTiq+Nia+Hip+DjI4nZI8zeIUyfKcygKgzhJjt39DWREFCPlY4VjOPlVuEk799k695lZ91mY5gdARodhNYfaZTgbdRhafs29HK",
        "tool-actions/expgap": "XzNeLXQxdSuIW72FWeqAXup+Y8p9aLkim5IenHgcm2gamWkWmGjW5dvhXjRdLXMydSyHWK6DW9l/Xtp9Y8p7Z8ojmaIenXccm2gal1gWlWje7dDfXDhaMnE1cy6MXZ6HW+yCYeqAZtp/a8p2Xgp3ZURubKVsb6Zpcpbc3tTPUjRQLmcuaCedVi6eWaqaX8mZZMqYabpibhxwfSdyfylxgipthTnp5s/QTDNJLGEuYid6SO+WSaqTTsmRU9mQV8oyUH87Y5U7Z6c7a6c7cJfu4dPiYzliNHc5eTSCYM2BXvp8Y9t6aMt4bKtoYQdvYzVkbJRhcJVfcobj7tvN",
        "tool-actions/factsaudit": "RjdDMlwxXSuff9ichNabhticitifjskleicnfiUpgCgogzgmhzny3NXWTj5LOWQ5ZTOfjWifjpmfkamfk6qfl5lRdgdVdiRLfIZHgKdFg5fu3nfWSUVHQV8/XzmadFuagYGZfZeagZ2agYxWdhZXdmRSfIRNf5VLgYbo2FnXOEc1Qk5CTzxtZ4dwaWJzanF3aZJ7Z5NXiwpfjSdQmMZOnbdNoafi7dDGREFBPFk7WjWcjIiak+aZl+eam+ibntgyYn87d4Y7epc7fpg7g4jt2dTcREdBQ1hAWTqZiH2XmOaWnfeXoOiZpdhXhwVdjjJLjLhIj7lFkqnq2dLV",
        "tool-actions/factspentest": "Oz03OFA0UC2Un5mPn+uKod2Ho82Gp6xCZxhHZjRFbWRCcXVAdHbe1cfoRD9BOlg4WDKYsoiTs92QtM+Nt8+Lu609axlBbCM6dYQ2d5Y0e5bs09TeUERNQGM9YzeNupeLudyHus6Evr6Cwq1QZwhVaSRNcIRJdKZHd5fm4s/dMUUuQEc/SDmHsoiCsN1/sM58tL56t61BgU5YlhdamAhYmhlTnCnt6dHIN0UzQEw+TDiStHiKte2Htc6Ft66Buqwpbn8yhJYyh6cxi6gzkIjp5NLZRVVDUVhNWUiSzoaMy+yIzN6G0L+D1J5FeghHfkNAhoQ9iZY6jJfw38nf",
        "tool-actions/featurefactory": "eDl1NI0xjSuqdKikfdeef9magdqag8mIbBqPgBeRghiRgxmMhDje6rTVdEZwQYk/ijiYj+mVpfaUqPeVqviarOd7iQR3ikNtjoZnkJdkkoji69nEdkxyR4xEjD6bi8qRnfiMoPmMovqPpel8fQZ/gTN6iFJ2i2RzjmXr79bZdjZzMIwxjSqKg+yAmPh+nPqAn/qEoulEaP07fsU9g7ZAh6ZGiafs7+nadDdwMooziyytipqjlvidl/qamvqbnOpTTH9fYoVfZ4Zea5hecZfo9c3Hglp/V5ZSl06gbH+LcsiNeXeMfneMg2h3nVB2o3BtnZRml5hilojk9dPW",
        "tool-actions/feed": "WTxWNnA2cDChdbiad+eWefiVfPmXf9kpajoqb0YrcUcrdFgqd1jc3tffVj1TNm02bTCaebmSe/iQffiPgfmRg9knbjkpcTYrczgqdkgpeljc2tPkVD1RN2o3aTCbeLiVe/eSffiRf/mTgtkwaDoybjYzcDczdDgxdkji3dTeVDdRMWsxayuadciUd/eSefiTfOmUf9lbdRZndRVZeJZUe6dSfajf2NPPUThOMmgxaCuZd8iTefeRe/mQfvmSgdkmYyolaEYmakclbGgkcWjZ19HXV0BWPG0+bzmXf8mRgveOhfmNiPmOi9lNWJ5oXkdlZIZjaadjbKjc38/H",
        "tool-actions/fintechattack": "PDo5NVIzUi1lhXlfhNBifnBffXhdfalbawVZbFJTcHJPcnJKdHTVyjHMRDhCM1gyWS1ulIRrj6hpkWhpjjpokIhlbQVib0FadHFVd4JQeITt0j7SRUpDRVlCWT1fgRdbhZNahZNZi6FcitZbfwVah2FVjHBRkHJMkWPny13RL0ktQ0VFRj5up2B2q0ZzrHd0rWZ4qFk+lCxOqhVQrBdOrhhKsCjx6kfZMTwuNkg3SDFbdoVkdWRodnNsdIRxcoQraH81fIc1gag0hak1iojv4cfQPmE7XlBbUVZzeH5whYJrh6RuiIduirc5eJ5TeTlMhJZLiqdKjqjp4U3L",
        "tool-actions/fintechimmune": "OUg2Q1FCUjyMfUyKfY2GfI6Ae453fJ1dgRhehWZdiYdcjodakYfe38XKRUdAQlk/WDd9cJ6Tc2uRdH2RdH2Pd3xkfAlkgYZjhadiiahhjpjrz7bKRklCQ1tAXDmNeo+Fe8x/fb16gK12hJxmfQlngmVjh6dii6hgkZfjy8XEPkY7QFU/VTiUez2PfZ2LfJ6FfJ59fJ5WgBxpjhhrjxpqkhpklznf2sPVPkM7PFU8VTV5ca6RdGuPdXyPd3yPeXw5b49HhIVGh6dGi6dFkajb1bDgRVpCVlpSW011gL6Dgn2Bg357g49zg55nfAtoeSlfiIRejYZdkIbs1rC6",
        "tool-actions/fintechplan": "KjcoMUI1RC9SpIZSpKhSpJlQo6lPpagip4YhsIYgsIYdr4kbsJjo5nqJLTgpM0I0Qy1SpXRTo5hRo6hQoqlQo6hffSdlf0Zcg5dYh5hViZjq43y3NUEzPEo7SzWSkA9dl/dZkplamGlRmctdlBRhl0RXmYdTnIdQnYff4CS6JTgiMzw1PS9weSp6hTd5iTd3i0hzjEhRnxNLoZdFoqhDoplAo4ns7dDMKjYnMEEzQi1TYa9McYVNdHdOd3hPeoc1mSUxnoYtn5gqopknpJns5c3VL0AtPEM5RDM2W/s2W/c4YrY7aIY9bHZckwRglUZUlqhQmKlMm6ju3M/I",
        "tool-actions/flow": "Rz5EOV02XTB6dbN8dpOBd5WGeJaLe5ZbcxVZdoJUeJNPeZVKeobp19viWD1VN242bjCGrcKTuZGXu6Gdu6KhuJNccAlYbzNVdTJQeVNLe1Xq5fDWUERMP2U7ZTV0eNV4fpN7gaSBgqaHg6ZaeBRXf2JTgnNPhHRKhWXm4uHoPT49N1RCWDx1dJZ8eXF/e5KDe6OHe6QxkCpDoyRDpRZBpxc+qCjo28fLQzdCMFo6XTNyfqd6hoF9iJGCiaKHiKMhWG8sbHYrcJcqdZgpeYjr19LdS1VIUV9NX0h9fLZ8jvN6kfZ7lPd/luhWdgZZfBNJfqdDgbdBhKft4M7d",
        "tool-actions/flywheel": "Ojo3NU4zTy1RlIJWl4RYmKRcl6VflaVNlEFJmKNFmaRAmLQ9l6XV0sXIO0s4RU9EUD5ZpVRbp5RcqKNfpZRhpKVVpzFQq6NLrKRHrKVDq6Xd35XTPU86S1FHUkFUpXVWqJVVqYRYp3RWprZSqQJKr6JFsKRAsKU6rqbk32vUJz8kOj07PTRsh3l2jxppj9lvl4RFnTE5fl5KlSRKmCVImzZFnTbt5B/hLTUqMEQwRSl6YzWCZVKHZ2GLZXGOY3IoY38yeoYxfZgxgpgxhojn4tDPR1pFVllTWk45v4FAxIJDw4NEwpRHv4NdkQNQlMRMl8hKmrlKnpjl1Zqt",
        "tool-actions/franchise": "ODM2LU8xUCqKhrSWiXWZiZeeiJejiIdWhBZYh2RViGVQiHZKiXbh6NC6Pjk7M1QzVSyRh8Opi1Kti3KvioOxiIRJhQZJiERDi1M+jGQ4jWTl3NLdTj1LOGM3ZDF+hNV+h6SFh5WLh5aRh5ZEhCZFhWRBh2U8h3Y1iHbu3dnQNDUxL0swTCqVeJalfWOqfnKsfYOve3QzfSlAihdCixdBiyg+ijnn5drOPDQ6LlMxVCqUfKajf2Opf3Osf3OwfnQoVJ85ZGc6Z2g6aWg5bGjl2tfWSDxFOFs0Wy+Na6Sdb2OhcIOmcIOrcIRLcAlJbyZEciY+djY5eUbt2t7Y",
        "tool-actions/future": "RT1CN1s2XC+aehmjejugeEybeFyXeFxVdydbdUZYeWZVfHZRfXfr1MDMSj1HOGA2YTCfhRmkhTughEybhGyVhWtPeRhTejVRfUVNf1ZJgmfp2MDaT0JNPmU6ZjWdgimfhEyag2yUg2yQg2xYdBdccjVadkZWeWZRemfi28DVQjZAMFoyWyyafSuifkugfUybfGyWfWtKfQhLflZIgWZGg2dDhWfm1cHaQDk9NFgzWC2YexqffEude0yZe1yUfGw3ZW1CcUdDdEdBd1g/emjn1cDfTkNMPmQ6ZDWYgxiahEuVhFuRg1yLg2pWdhdbczZYd0ZTeWZPe2fk3r/P",
        "tool-actions/gemba": "Sj1HOGA3YDCBYauRWrmPXtiOY+mPZ8lYfwpdhjhdijdajHdXjhnl1cpiR0FDO1w5XDOTXw+UYMmSY+qRZ+uQa8tWew1YfCRYfhNXfxRSfybq19etSENGPl07XjZydcyIb6yEcs2Bdsx+e7xQgztVizZXjiZYlAtQpYHl185mPjg8M1Y1Vy+Ba6+YaLyVbtuSdeuQetxTfE9ulAdylwlxmwlsnSnt3trQQDY9MFcwWCl9dMiZYX6ZYo+Xap2UdJs1YY9EeKREfcZEgsdFh6ft1cPSTkpLRmNBYzyIaY+YZ6uVa8uTcduSd7trdAhycAhifrVgg8ZgiKbp39jX",
        "tool-actions/geology": "XjZeMHQ8eDaFinWXjUKcjkGfjFGgiWNQfwJOg3BHhoRCiJY+iofV3t3gYTpiNHc/ezmGkGSVkkKalFGekmGgkGJXiRBUjIJNjZZHj5dDkIfU3N/SXzxfNnNCeD2EjmSTj0KYj1GbjVGei1JchxBajIFTj5NOkIVJkIbW4N/WR0NGPV1JYESGg2aVhTKZhVGdhGGfgmJIlRpWsBRVsxZRtRdLtzjt1triRTlCM1s1XC+FjXSWjzKbj0GfjEGgilIqVn81bIUzcaczdqgye4jx2uPWYD9hOnRFd0F/d3SOeUGSeWCWeHCZdnJiiCBolzBblIZTlIhPlYja3drI",
        "tool-actions/glossary": "Vz1UN202bi+Gg9t6ivl2jPp1jup2kdlccAhjcCRXc4RRdJVOdYfb19DHVEBROms4azKHisp6lPl1lPp0lvp2meldeQZkeSRae3ZTfZdPfZje2NG+WEJVPG46bjOEicp3kelzlPpylup0mNlhfhZpfzVjgWZagodVgojW3dq+UjlPM2ozai2Nh9qAj/l8kPp8kup9ldpceRdpeRZae5dVfahRf5ji19e5VTdSMWsxbCuJgtt9i/l6jOp5jup7kck0T189YmQ8ZnY6aHc5a3jf2tLVZUBkPHlCfD6GhNt7i+l2jvp1kOp1ktlldiRwdyNkeHZceadYe5jb2tbK",
        "tool-actions/goldilocks": "VjlWNG08bzddpbJwrFN1rGN4q3N6qHQsq5IisLQer6QbrKYYqabo6+fsbEhsQ4FLhEdon8JspaRupcdypch1pchXx3FU0XJNyHlJxHpEwnrg6trhYz1jOHhAezyBmJR/odR8pPV9p+aAqMZGmjVIpSVIqBZHqRdEqjfW29biWDtYNW5AcjthubJtwIRxv5Z1vpZ5vpZQt2BLvIRGtnhAs3o7snnr7tnjSDlFM2A1YC+Hh4qAiLx7iKx3iZx0i5ssW446amY6bmc5cGg3c2jv3tHcWUVZQW5IcURWXfxTYMdVZYZVa2ZVcHZRwlBNyINFvppAvIs7vHrl5dTs",
        "tool-actions/govgap": "UjtPNmcyZyylkmGql7KrmNKul9OxlLQliGMZlnEWl1ITlkMOlGPj393WVUBRO2k4aTGanXCipKGkp8GmpcKqorMtjEQdnmAaolAWoVERnWPs5eHhV0ZUQmw+bDigmnCkosKlpOOno+SrocUsjjMbnnEZokEVokIQnlPh5ubiVjlTNG01bi+kbhysiEOrjDSojkahj0Yyl0QcqJAbqmAXqWETpHLl5OPdVjdTMWwxbSqTU6+HaXWHbWeHcmeId3g0mDMdo5AbpGEZo2EUn3Pl3t3bX1VdUnNNdEh9Zo5pb8ZsdXdtfHZsf3dhkjBknlBVmKdQlqlMl5nd7tLf",
        "tool-actions/govquadrant": "Ozw3N1AzUCykccqhddWheMahfLehgbhSbgdbbiRRdIRNdpZLepbZ2dDeR0RDPlw8XDWei5maj+eZk/mZmOmanslVfwZcgSRRiIZMi5dKj4fm0cbWRklCRFpBWzudi3uYj+mXlOqWmeqXnstXdwVceCNTf4RPg5ZNhofs1M/jRT1CN1s4XDKcjHmYj/iXlOmXmemYn8pQfghUfxdEiLdCjLhAkajw2MvOQjg/M1kzWSygg32ch/iajPmakeqblsozaX8/fpU/gac/hqdBi5jq1dPaUVlOVWVRZUyem3uanfiZo+mZqNuZr8tToANcpxRJqLlEq8pCr7nm7tHU",
        "tool-actions/govtightrope": "VDlRM2kxaSuThXSWh5SZiJWdh6aghZYuiIMriJYph3clh3chh3fb2NrdSTdGMl4wXiqShHSWh4SZh5Wdh6WghZU0inMxi5Uti4cniocjiofq3d7iTjdLMWQvZCmSiIOViYSYiZWciJafh5YwjIIsjJUpjHYljHYhi3bl29/dUC9OKWktaiWShIOWhoSYhpWbhZWfhJYuh4Irh4QohXYkhHcghIfk3uLjUilPI2klaR6PhIOUg4WXg5Wbg5aegZYzhIMthJUrgncngncjgXfn6N/jVTxSOGg2aTCLdIOOdZSRdZaUdZaZdJZQmUFOpGJKo1VDoGY7nYfu5d3c",
        "tool-actions/greenlight": "YzpgNHs2ezCQnfeJqOiKquqNq9qSrLk2RG0mQSgtShYuTyYtUkfd6NbUYzxgNnk2ejCDo/h+sciBsrmDs7qItak0XVstYTQvZTUvaUYtbmfZ5N3iYENdPnc9dzZyn/plq+llrutosdtttbk1V1suWTUxYEUwZFUuaGbX4drkXT5bOHQ7dTSGrfh/vciCv7qFwqqLxZkyYG0sZCQuaSUubkYtcVfd4tzaZUBiOnw8fDaIpfiAsdiCtNmGtrqLuKk7Tl4yURY1ViY1WzY0X0fg6d/cYkJgPng8eTZahN9HhsxWmxVUoTdWpkc7ZD41aRQ3bzU2dUY0eVfb5dTV",
        "tool-actions/guardrails": "KjMoLUIzRCxrmGRynXJ0npJ3nZJ6m4MhnnYfo3Udo2cbo3cXpIfj5tuUMTwvNkg4STJsmYR0o4J3pJF6o5J+n5MdnZYfoXUdoGcboWcXoYjr4t2KR0BEO1w7XTWLmGOSoHGWoJKanqOfnJNem0JYoKJVoaNRoZRMoITn0t7iKzMpLEM1RS9+eDuHh0aGikaDjFeAjlgwgylAkgdCkghBkhk+kino6drSMDMuLUg0Si5xlGV5l3N8mIN/mIKCloQnY24wc3YvdpcueZgufZjr6NvVQz5AOlY3VzJ3jFSAkWKDknGHkYGLjoJLiDFRkUJBipg9iZo4iZns1t7e",
        "tool-actions/hiddenspread": "TT1LOGI6YzSfY3OjZ6GjatKlbOKpbNRXYwVZZ1FSa3NLbpVGcJbo2cvdS0FIO2A7YDSZaZOabsKbcuOedeSidtVdbAZfblFYdHJSdpRPeJbj1tDaSkxISF9FXz+Re5OTfbCUgeKXhOSahtVcfQZdgGJYhZRViJZRi4fp2s3jOD40OE45TzKgZ2miasOjbuSkcuWndNdHhDxdlxdflwldmhpYnSrf58zSOkI3PFE8UTWZa4mhb8OhcuWidualeNc3cW9BhIZAh5c/i6g/jpja39PYR2VFYlpeW1mJcZiUb8OUc+SWd+SYedZdlAddmCRMo7ZKprhHq7jo0MzH",
        "tool-actions/hippo": "UkxQR2ZFZ0CgdWmhdIehdZejdpikeZdxei15dBl6dRp5eCp2fkre123CVGtSZmhkaV58oQV9n2R+n2R/n3SAnnRuohlzozZwpkVtqVZprlfl35K4VWVTYGlealiEkVeGknWGkoSHkoWIkoR6lSh+llV+mVZ8nWZ6oGfe2p3LNzc3ME47UjVwkDN6jkR8jlN/i2N/iWQ9ey1Pigc7jsg6lLg6l5je6NLNNTQ0Lk02TzB0jlJ/jVOBjGOCi3SDiGUoYY80d4Uzeaczfagzgpjk5MrLTFxKWF9WYFCbfUidgZSegZWegZaegaZkfwlugQZcjqNZkrVYlqbd2EOz",
        "tool-actions/hipposim": "Qz1CNlg/WzlFXvxAXOlAZLdDaZdEbocnonYppGYnpWchpYgcpqnixc+BPjo9NFQ+VzhVsqJTuOZTuOhUuNdXt7dzhAR8iTF5jEFwjnJpjoTc1rvFPzo+NFQ+VzhsjYV1kGJvkINykmJukIdqiQNwjlFokIFjkINdj4Th20K+NjQ1Lk04UDJcsqJcttZbttdbtddcs8gzgmpQkQdTkAhSkRhNkTjl7MPHPTM8LFQ0Vy1isLJitMdhtNdhs8hisrclVI8zZ4Y0aoczbYgycIjn3cnNODs4NU0/UTs6XPs1XtY3ZZU5anY6bXZWjARVj3VKkMdHkahEkpje49PO",
        "tool-actions/hirefire": "Njc0MU82UTBqgdhohOdnh9hni9loj8gegTgihDgjhzkiikkhjlnk4cTZOz44OFA3UTFuiJpfjepcj9takttalco7aTRAb0I+clI6dGQ2dGXf17zeNj00N0w3TDFngshkhOlhh+pfiuphj8odgjgghCciiCgiizkgj0ni3sDXMDctMUg1Si9ki9lhj/ldkfpblepbmNovjD1ElhlFlhtFlypDl0rr6MHJNTczMk00Ti6LUL2GUveEV+eDXMeDXrglaH8vdmYweGcwfHgvf2nq4d7iOz85OlA4UDJ0gblwg/huh+lsitprjspTdgZYdVZMe7dJfbhGf6jd3cDO",
        "tool-actions/ias38": "VTpSNGsyayyefdmZgseYhbiZiamZjZklhW0shUsvhGwzhnw2i4vc187FXkJaPHQ6dDOhjdmdkdaclMidmKmdnalIcAlEaiQ9b0M3dGQxd3bT6NDZWEBVO203bTGTleiRmKmRnYmRoXmQpokkfG0vgFgzgnk1hXo4inrd387SUThOMmk0aS2jjS2LmMuCl8x9mMx7mLsWgK4lgkopg3kthIkxh4rn173QVzdUMW4ybyyMoviMp6qJq5qIsZuJuKoxSH9AYnRAZZY/aac9bpjk4svYTkRLP2M6YzSUkK2HnuiFosqEpcyDqrxkhQdwhwVcj8ZZk9hYl7jk3MjL",
        "tool-actions/instantloanmvp": "XjVcL3Yzdy2NkeaGmfiGmeqHm+qLnMkoXsopYFgsZDktaDksbEnh6d7UXj5bOHQ3dTCOkPeHmfiHmuqJnNqMnck0a65KcRlPdhlReBpPfDrX5dPWWkBXOnE6cTRnlPhjm8llm8tpnKttnqlBd5xVeilbfRpdfxtbgyvl5MfTXTdaMXQzdC2Ni/eGkumFk+qHlNqLlsklXdonX1gpYzgqZzgpaknj6tXZWzZYMHIxciuHjuaBluiAluqCl9qGmMkbVsseWUghXjghYzghZ0nl6eHYYUBeO3U4djKUjuaMlviLl/qMmOqPmslueAZ5dgZqe5dmfpdkgJjX6c7L",
        "tool-actions/invismap": "RkBEO1w5XDOBVcWDWXKGWoKKWYOPV5RJdwVLeVNEe4Y/fZc6fqjm1NrcSkRIPl8+YDd5XsZ7YXF/YXGDYIKIXpNKfRVLgWNEg5ZAhac9iJfl19XfS0pJRV9EYD52X8R5YXF8YoGBYoKGYJNLfQRMgWJFg5VAhac9iJfs3dbhLTgqMkM0RC1uTKRyTmJ2TnN6ToR+TJQ7eU9PjBhTjwpUkgpRlir16+LgMDQtL0YvRiltUZVxU2N0VHJ5U4N8UZQsXH81cZU0daczebg0f5jw6uPbP0s8R1NEUz5vXrVwXnJ0X4J5X4N8XqRchgJkizJRi8dPjrhMkajr6djP",
        "tool-actions/jargonbuilder": "Pz48OVY3VjCgcKigd9OieuSlfeapf9dEchhDdkJBeUM+fFQ6flbf18/iTEBJOmE5YTKZfKSag8OaheWdidegjNhMeRZLekJIflNFgVRBhFXo2MjkSkJHPV87XzSUgqSWiLKYi8SbjsafkcdKgQhKg0JHiEJEi2NAj2Xj1M/qMUYuQUdDSDyBhT2TjFuTjm2QkX2MlnxBiE9XnCdZnRlYnxlVoyju6MzPN0I0PE4+TzeIiX5/h8x7h7p3iKt1i4onZX8ye5Yyfpcygqgyh4jm7NbXTVNLT2FLYkaVtn2Rtb6Mta+Itp+FuX1hgQZphBJZiqRVjbZTkabn193L",
        "tool-actions/kpi": "Kz0oOEE1QS5xSah1THJ3TJJ9TJOCS6ROfQdZfxdPgolKhZlIiZjk3tLFND4xOUk1SS9ySrZ3S4J7TYKATZOFTJRPgAdbgyZPiJhMi6hLkJjt4dLJN040SUtESz50UaZ6U3J9VIKCVJKHUqRniQhtjDZjkKhglbhfmbjg6NDCLjorM0U3RjB2S6h9T2GBUIKGUJKLT6RNgghXhzdKirhHj7lGkqjy7M2+OUI1PFA8UDV+XJiDYXGGYpKKYZOPYaQgZX8veXUufYctgYgthXjf487aQVc+U1NNU0hwXKd2X3B6X4J/X5KDXqRbigZgkCNRlrZPm7dMn7fo28jO",
        "tool-actions/labaudit": "SDlFNF0wXSqDJ72EKtOFMMOHNcSLN6VdVxtiWnZhXqZiYqZjZafd0N7OSjpINGAzYCyhak2Za5ySa6yMa62GbqxmaxdvaSdhcKVfc6ZddZbe09HQRzlENF0xXCp9Ndp+OLGBP6KGQ5OJRpZpZWyIbAqKbAyKbgyHcCvcz9PKSDdFMl0xXiqeaCueamuXaoyPapyFa8tebSx0dhl2dxt1eBpveznn2bPLSDZFMF4vXiifUk+aVK2TVb2NV72FW7w/ZH1PcGZQcndPdXhNeHjl1sfYVD5ROWg2aDChchqddHyTdK2Ldb2Edr1saQZ1aBZkbrZicbdgc5fg2MfP",
        "tool-actions/legacy": "LzgtMkc3SDFGidhFjLdFj6hFk6hGlqgyizgyjmcxkXgvlIgul4jq5dLSPj48N1M6VDNzlzR6k1R9k1V8lGV6k2YwiicvjmYukXcslYcsl3ji1cviRkNDPVs+XDdwS6hxToN0TpN3T5N7TqNxlBVvmYhqm6lnnapkoZnp1czIMzcyMUo5TTNydj1/hjd/iUh8jEh3kFgsgCktg0YshmgriXgpjXjo6NjcMzYxMEozTC1wVIdyV3N1V5N5VpR9VZQZUp8qY3YoaJcoa5gocIjp5dXaSkRJP19AYDt0S7d2TYR5TpN+TZOCS6Q9V55ZWylTYYlNabdNbbjq3dPT",
        "tool-actions/library": "MDgtM0YxRiqObwWTb6eXcaaXcaeXcpd2XgZ5Y1F2ZWJxaHNuaXTp6DHOPTo6NFI0UiyVeqeefHOhe4SmepSqeZV8ZwWAaEJ8bEJ4b0NycVTj2r3dOkc3Qk8/Tzl5cEh1cZhzcntxdJlxdJlaeipmgydnhyhlijlhj0ne407QKTomND82QC9sdYlvdrhsfchrg8driLc/cS1VghlXhAlVhhpPiDnu5b/PMT4tOEY6RzNigc1RidpPitxNj9xOlMsraI85eHY3fKg3gKg3hZjs3cnNRWREYFhiWl53jCOEizZujPlsj/tslNpDeX1VfllQhZhOi6dMj7jnzLrO",
        "tool-actions/lighthouse": "QjU/MFkxWiqGeIqJgVaDfGyFhzSKhTZ/fwqNixqOixuMjSuHjzrx11HQQkM/PlU7VTSUoXqQor2Joa+Fop9/po16Rz5/QwV/QwV+RQZ6SCfh18u9QkQ/QFU7VTaUqGqPqZ+IqZ+CqZ98rI1+Sxx9TkB7UFB5U1B1VWLb0svROzk4NFE0Ui6QlXyMka+Hka+Ckp99lo1Gdz9dhhpfiBtfihxbjzrj3MbWOT42OU85UDOSmWqOl66Ila+Dl56AmY04bG9AhKZAh6g+i7g9kaji4cTXR1xEWVlSWUyUrn6NsK+HsJ+Cso99t31ohQhuhgdck8Vcl8danLfm3NfJ",
        "tool-actions/lighthouseconsole": "TDxJN2E1Yi6Qi3qJkJyBjq19j6x4kapkfxdrgDRjgnVdhIZYhYbk1srHSzxHNmA0YC2Qj2qIlayBlKx8lKt4lZpghiZqhyVeiYZXiqdTi5fk2Me8TUBKO2I3YjGRjmqIlayAlbx7lat4lppfiBVnijRZjJZTjKhPjJjk18LCRjRDLl4xXyuXi2qPj62Ijr2Dj61/kJtodRZzcidld6Zhe6defKjt3c23RDNBLlsuWyeOiXqHjqyBjax9jJ15jps4WZ5JZ3ZIapdIbJhHb4jt3M7aS0BIPF83XzKSi2qKlKqBkrt8kqt3lKlhgyRshSNehYZVhKdQhajj18fE",
        "tool-actions/lighthousescale": "Qj4+OFc1Vi6IVnGOWYORWpOVWpSaWZRWfQdafkRUgGVQgnZLhHfk1MvOQj8/Olc4VzGGYaKLY4KOZZOUZpSZZqRShwdXhzVPi3VKjYZGj4fl2cbSOkI3PU86TzRunodxomlxo1d0okh0o5dKhQdPh0RHiXVCi4Y+jIfW2zrUNTUzL00zTyyghWqijbWjkMWkk8anlbdfdgdndTddeYdafZdYf5fi5Mm2OTQ2L1AvUCielTeam/isnEeunUiqnFglYHw0aWY0bHc0b3gzcnjk4jzVQUE+PlQ5VTRLkcZLlMdNkblOlaZNk6g6WJ5YWxlRZodQbJZQb5fk2lvR",
        "tool-actions/lineage": "JzQkLj4uPid4ZCR8aiZ2bHd0bJh1bodGbQlHcGZDdYc/eac9fKjm4B7BNDwwN0k1SS5DppNDqcdCqbdBqKhBp6dVZRZWZlZQbJZNb5dMcpfq4bjKOkg4Qk5DUD1ArpRBsKZBr6hAr6dCrpdafgVdgUZThZdQiJhNipjc4pPJK0koQ0JEQj1feG1whTdwiEhvi0lrkFg1pTQyqYUwq5ctrpgrsIjs3sfRMEEsO0Y7RjRRlbdQltpPmKpNnKpMoKoYZ58od2Ume4cmfpgmg4jh17HGNFcxU0hPSEldjidcjZpYkatVlqpTnJoras1GaylGcmdDd4dCfJfl5KG9",
        "tool-actions/marginrisk": "SEBFO145XjOFcYmMdFaNdjeLdpiPePg9pzNEsRdFsQhEshg/sjjr10fjQ0JAPFc8WDV7dZGJeXKMeZKQdpOTcoQ+qSNDtBdCtRg/thk7tijn19rjRUFDPFo7WjV3d6KFfXKIfZOOe5OSd4Q4qCM/sxdAtAg+tAk5tjjs1NrgPTo6NFI0Uy6JeJmQesiXeauYdo+dew9RgwdRhzZGjpdDkahBlajm2iTWQzlBM1k2Wi+XpVmSpoyLp32EpY5+qHspVI84aYQ2baY2cZc2dojl0rHYP1Q8T1NNVEiIrIiDtMd3tPp0tOpztslVhAVbhhRLjKdHj6dEkajr37TT",
        "tool-actions/maturity": "XjleM3M7djWOajWWbEKaa2GeanGgZ3JjrjNlt2NjuHRfuWVZu2ba59rMWzpbNHA8czeAc2KOcVKRcYGUcIGXbIJjukJlw3Njx4JgyXNbyWTg69nbWzpbNG88cjeBb2KOcGKRcIGUb4GXaoJotTJnvoJlwnNixHNdxWTh7NnXPTg7MVQ4VjGJazaVbTKabUGea0GgZ0I/gl9SmxdUnglSoRpNpjnv5ePlPC85KVMrVCWNdzaZdjOedjKgdUOgckQ0YX87d5Y6fLc6grg6h6jo5OLdTk9OSmNSZk5NZ95LadhHbsdHc6ZGd5dcqzBgsVNWsYZRsYdNsofu6Mvc",
        "tool-actions/memo": "LzUrMEUvRShlVKVrVmNvVnNzVYN3UpRemwRloxhipClepDpapUru7dLHRkVCP1s9WzZpbKdraXRvaHNyaJN3ZZRfdwRheENbgYJXhIRUh3Xl07rXSktGRl9CXzyRbz6UcUmXdWyafmqfiWljgARlhjBgjGFbkHJYkmTq2YjgNTgyM0s0TC2JS5yRTXeRUZaTU4aUVZZShAhbhxZKj7dJlLhHmKjw5lPNRTpCNFw1XS6RTWqVb2CXU4SaanCdV3QoWX8zcpMzdaYyeacyf5fz3E/aP0M8P1M5VDSJYE+abS2abn+fb0+idmxTnwFYphNGprhBqbo+rKno2zfX",
        "tool-actions/meridianday1": "VzVVMG0zby2GeMmBfceAf8iBgrmChblDq2M7r5c4rok0rnkvrnjk4NDXX0FcPHQ7dTSEduiBeLeCe6eFfZiGgZhBr2M6tIY3s3gysngrsojT4dPYVEVRQGs+ajdlmfRentRjn7Vqn5dwoJdQgwZJhZREhpVAhpY7h4bb2czTWDlVM24zby2Ldrx3hvZ2h/h3iOh+isg9bFg4cIM1cXMxcXQscHXh4NfVWTZWMW8zcCyHUb9/ZcZ/aKeBa5iCbpg/pmU4roY0rXcwrXcrrHfj497eWD5VOm02bTGGqLSQsIaUr5iZrYidq4hZVp1xWEhvXohvZJduaJfk4tvI",
        "tool-actions/mmr": "MDcsMkUvRSigYlqoZUmmammlanmkbml/SwiATTF8UlJ5VmN1WWTt6krjPz08OVQ1VC+Vd0CZZoCaYZWaba+Xdop5Xgl5YEN1Z2Nya3NvbnTl3TnRTEhJQ2FCYjuFd2aIeHaGeYeIeoiLfHZojgRnlWNhmYVdnoZZonbs3oHPMTouNEg0SS2Ufw6Tj4iMkAyFkg6Xkw46fV9PlhhRmhlRnRpMoTn37injMTYtMUcuRidnS69jW7RkYIVkZIZkaJc1ZH9Bd4Y/fadAgqc/h6jt6MfVSTlHNVw0XS6jeHaje6WkeqajeaiieahpiSNvjjRejrhckKlZkZnt4WXU",
        "tool-actions/mysteryshop": "WTZWMHAvbyiSa8uIbviFcPmEc/qFdto3bTo/cBhDcRlFdCpDd0ri5NrgWDdUMW8wbymNctqDdPiAdvmAeOqCfNo6dSlDdxdHeBlIexpGfzri4N3WVz9UOW46bzN8d/p1fPlxfvpwgPtzhOpHeSlRfChTfRlUfxpSgirf3NbZUjhPMmozay2MddqDd+iAefqAfOqCgck6djhDeBdGeRlHfBpFfzrq3eDeUjhPMmsxayuBdvl7eOl3eup2fep5gtk8ZH1JcUdKckhJdllHeVnp3djjWkJYPW85bzOYdauId/qFeeuDfeuDgdpxdhh9cxd1eXZyfYZwfmfT2tPF",
        "tool-actions/national-rails": "RDtBNVg1WS6Wf3qTgtmPheqNidqMjrtWbCdcazVUcoRRdZZOeJbp0tDaQT4+OFc3Vy+WeWqSe8qOftuNgsyLiLtcbghgbDVZdYRXeJZVfJbe08bQRD1BOFk2WS+We3uSftmOguqMh9uLi7ticgdlczRdfIRZf5ZWgpfnz8bFQDo9NVU1Vi+Yc2yUdumReeqPfuuPhLtgdAZndSVYe6ZWfrhTgqfn28LPRThBMloyWyybf2uWgtmSheqRiduPjssxW389boQ9cZY8dJg9eIny283YT0ZMQmI9YjiRe2qMfMqHgduFhdyDi7xhbQdobgVZd6RWeqZVfpfl4dPP",
        "tool-actions/nbc": "PDY5MFQzVSyTgWqPfq6Jfa6Efa6Bf51teih4eCh0fFhygGhvhHjf3s+7RzhEMl4yXyuOiZmFi+t+it17i815jsxtawdwbDVocYRkc5ZhdJfn2MnHSUBGOmA5YDOCiah8itx3it10jM1xj6xldBZychZpd2VieZZee5fi0su8Pzc8MVYzVy2LeXqGebx/ebx6e6x2fZtUchlgcBhZdndWeodVfYjk2MTMPjk7M1UzVSyRXK6KW+uDXvqBY+qBZ8o+a41SdUZSd2dSeWhRfGnh19TZSUJGPV45XjSYeTmVea2Pd6+LeK6Ge516eyaBekZ/e2d+fld6f3jf1NK+",
        "tool-actions/omar2015": "RzZFMF8yYCybjFqUio6OiX6IiX6BiowjahwmbCYncEYndGcneGjs2MDeRTtBNVo0Wi2VijuPh32Jho2FhX1/iHs6dgg4eDY3fGc1f4g1hHjrz7/LQ0E/PFg4WDKViUyRhX2Lg32Fg31/hHxJeAhMejVGf3ZEg4dDh3jm08fcQDk9M1U0Vy2bfxyVfY2Pe46Jen2Be4xAdghKdwY5frc3grg2hqfm18DWRDRBLlowWimahT2Ug42Ogo2IgX6Bgo0rVH83a4U3bpc2cpg1d4jt1rXXSkJGPlw5XDSWhDyQgo2JgY2GgH2AgnxIcAZQcSRCdpY+eqg7fajk1M7k",
        "tool-actions/onyx": "MzwvN0g0SS53UIR5VaJ6WMN8XMN/XbVZZQhjdididyhfeDlcejnq47rEP0Q8P1Q9VDZYfGphiTNch4dajWdYjkpbeAxjiSVkiydijjhdkkjg3zLGRkBDPFo4WzKOfHiLfqeJgLiJgamJg5llZwlreiVrfSdpfzhkgkfs1XXONEwxRkpHSkBrd7R6fmJ8fpOAfZSGfJQ4lzxJrwZJsghGtRlBtzjv5tPhOzs4NVI3Ui+BgmOJhFKNhIKSg4KXgYQjXn8ybnQxcoYxdocxeoji2cjZRVNCT1hLWEV2bsSFcmKIcpONc5OScqRQjwRZlAJGmKZDm6g+nqj11tHW",
        "tool-actions/p2pready": "MjcvMkYxRis3ktYymdYzm9g3ncg9n6g9kVdDl0dAl2lAmEk+mlnn5tWtMzgwM0cxRytYp6RYq8dXq9dYqrdYqKdgdSlpdDZqdzZpejZkfEfm3r/LNzw0N0szSy1fppNeqMdeqdheqMhfqLdheyhrfDZffpZbgZdXg4fb2Ly7MjQwL0cvSCmLfjqUiDeUiUiSi0iOjFkoqkIkrmcirlgcrWkXrHno69jeODQ2L00vTilop5NnqsdnqsdnqbdoqKcyYV0/bkdAcFg/c2k9d2jj5dHdMjwvOEQzRS5gpZJeqMZeqNdep8hfpsdjdydueCZteSdje2hcf4jp3byx",
        "tool-actions/phygital": "MjsvNUczRy2ClCaBkniAlEh/k1l/l0d2awd2b3NxcZVtc5ZqdZfn2z/QNzs0NU00TS2Wj1amkjOqk0OqkkOpkVRpdhZreGRne4ZifZddf6fd3MbJO0E3PE85TzKIkGWbkjOgkjOjkTOij0RggQVqgxRYg7dUhLhPhsja3tvALjorNEU1Ri6ajDalj0Opj0OpjkOnjGVXeQZbe2VXfoZUgJdRg5fu6cPCODg1Mk8zUCx/bIeBbpSEcKWJcKaPcKYgW34waUYxbEcxb0gvc1jn5tbcP0E8PVM4UzKOhWagiTOliUKniEOnhVRXdgRkdwVPechMfLhJfrjj3dPU",
        "tool-actions/piicarry": "PDI6LFQvVilfd4RjeoJnepNreZRveJRLfCRKgHJGg3NChYM/hXTq39TdSThGMV80YC1sdqRzfpJ2fqR7fqR/faRReyVQgYFMg4JIhYNEhXT03tXjWEJWPG0/bzl0doJ4e5N7e6SAe6SEeZVVeSZUfYJRgXFNgnJKgXTn3tLgNj00N049UDdagGdkgEVkf2Zmf3ZngGVBfStKiUZAjqc+kqc8lZfr64jRRD1BN1s6XDNlgaRrh3Jwh4R1hpR5hZQnVG8waHUvbIYucJctdIjs1sjVUl5RWWZeaVptfYNxgIJ1gZN5gJR9f5VbvyBhxTNSwplNw5pKxZnj3cvQ",
        "tool-actions/policyencoder": "OTs2NVA1US6GtniBtZx9s416s410tHs/dCU/d3E7eoI3fIM0fnTZ0KnfRUNBPVo8WjR8zOaAy5p9ypt9yYt7yXpGfQJGgmFBhXI9h3Q4iHXr06ngSUtGRl9DXz2O0XaHz6yDzp1/zY17zntOqRBTsUJErZk+r6o5sZnw3sDiOjk3M1I1Uy6MvnmGvJ2Buo58u353vHw1jU9JpxdKqRlJrBpErzro3tDZQDo9NFc1WC6LzYeDyqx/yZ18yY15ynwgWG8pcJQpdaYpebcpf6fs1b/TQUE+PlQ5VTOLyHaFx6yAxZ17xJ13xYxJoxBQrDI9qao4q6s0rqrq38vX",
        "tool-actions/psysafety": "NzozNEwzTCyYdxmidU2hdE2ddE2YdkxnXQhoYHRlZIViaJZha5be2r3YPkI7PFQ6VTOclAmglU2elF6alG6VlkxicwhrcSZfe6VdfqZcgafd2cXLMz0vOEg3STGUkQiaj02Zjk6Uj02NkFxedwhkeDZYgaZWhadUiabz5MHPMUguQkdCSDyUiwqajF6YjF+TjF6OjU5Agz9bkgldlAxclwxXmyvw6criMTwtNkc3SDGTgRmagm2Ygm6Ug26PhV0van87fZY7grc7h7g7jKj17MjdRkhERFpAWjqTlBmUlW6RlV+Llm+GmF5begZkeRVRgsZPh7dMirjq0brZ",
        "tool-actions/readiness": "XTZbMHU0dy6me8mkftejgtijhcmjisk8Xno5YTM5ZUQ3aVU0bFbg6tPgbUBsOYRAhjlzfbZ2f4J8f4OBfnSHfIVHckpEdiRFekZEfkdBgmfe5rffVEJRPGg7aDWUg8mSiNaRi7iRj6iQlKljeQdlfENhgYVeg4dchoft783LWD1WN287cTWSbF+WakeVfk+Zbw+ZcSVcfxxskRdukxltlhlomDnr7DjZXjlcM3U3djGcd1SXrsCZeZebdYadeHdKXH9VcXRUdJZTeJhTfIjm7EbUaVFnTX5MgEeXd1mXfYKXfIOZe4aZfZdzbSt7cER6dnR3eoV2fobn9VTV",
        "tool-actions/redscreen": "SjtINmA4YjF1cPVzchdqdve/egS/bw9bdgZudQZVfsZRgsdOhbfr1h3PTkNMPGJAYzpnkjRvhUdxgUhxgEhwgEc3ozI1rHIxsHMtsmQosmTo3LflV0hWQ2pHbEF9iyOJfzeDiHR9i5d6jpgyuXMtx8IryaInyJIjw4Tk45/oNkEzO0s8TDVsfTpbh/VWhLtQkLdOj59chwdbipVWkcZTlrdSmqfh4SHCNjUzL0wxTSqAVUWHV0KLWGGPV3KUVXI1aH9BfIY/gac+hrg+i6jo4c/WTkROP2JEZT9NYI1MX8pGYrhDY6hBZZhmhwZviRVbkMdXlMlVmbjn2LXP",
        "tool-actions/regsim": "LDUqL0Q0Ri15jjh/lld/mVd8mmh3nGhOgxdVhVZRh3dOiHhJiojn6c7OOjk4NE8yUCx+lSiDolaCpUZ/pld6p2dVgxZYhWVThodPiJdLiYjh4tPKQUo+RVZCVj1tb2ptcJdrdKZrdKhrdqh1jCd1kIVxkqZwlJdulpfj2ZrPLDYpMEMzRC19hTmDkUeDlEiBlUd9lldLhydTikZQjGZLjndHj3fn6LvMLDUqMEQyRStdX51ZarZZbqZacKdbc6hRhwdWiWZTi2dPjndKj4fp6cDCQT4/OlQ1VDBSVt5LXNZMY6VNZ4dNa4degwVhhWVfhndYiIhTipji0sa6",
        "tool-actions/repair": "QjY/MVoyWix/eIaBfJKFfqOJf6OOf6RGhVFCi7M+iaY5iKc0iJfq1dbgUEBOOmY6ZzN9iYSAjZKCjqOGkLOLkLRMk3BHlrVDlJc+kpg6kZfh3tDjVUVSP2s9azd/isOFj4OIkJaNkpaSk6ZHkHBBlbM9kZc4j5g0jJje2s/fTTVKL2MxZCqTmISUoZeRqaSTo5iTppZckRlnpRZoqAdnqghhqxf06k/iRTVCMFsxXCqFpHt9o553pI5ypI5qqJs8Yn9Ed4RDeZdDfadDgpj018DWUV9OW2ZXZlJ5iYZ8jIGAj5GFj6KJj7RhmwNpoyBWpLVRp8dPqqfe3NDX",
        "tool-actions/repairkit": "ZERjPXtEfT6BZ72Ba+d/b7d9c6d9dpduyWBt0YNl0JVfzpZayofb59bYXTtcNXM6dTR9Wnx+Xvh8YNl6Y8l6Z7pkxVBjzoJd0JNY0IRUznTe6M7XU0BTOmhBazxqcIBxdXN0d5J4dqN7dKNXriBRv3JMwXNHwWVAvmbp2cvUPDQ7L1M0VS95ZUOAamCCa5CHaaCNZYJPgwxcoSRcpBZZpxdUqifs3dbRRjBFKlwyXyx7a2KCb3GFcJCJcKGObZI4V29AcIU+dbc9e7g8gqj23tfXTkhORGJKZUZ0ZmR6aHJ9aYKCaJKGZZNXq2BhtzBPtKVKtJZGtITp4MXF",
        "tool-actions/resistneg": "TTZKMWIuYiiadI2TcsuOcruLdZuHd4sVX/4Le9QPftUUgNYcgcfp3dLfUjxPN2c2ZzCTcZ+McsmHdbmDd6mAe5odbf0ViqUZj6Yhj4cmkJju4t/WXkBbO3Q6dTSJjbCOkYOTkpWZk5WelKRLm0BFoKNAn5Y6n4c0oYbY6tneT0VMP2VAZjqghI+YhdqUhbmQh6mMiIochP1CoVJBo0Q+pUQ3p1X06tjGTDNKLWQvZSmXcZ+RcsiMdaiId6iGeZkzU39BapRAbqY/c7c/d6ju3uLgYEtdR3VEdT6Nh8+JjOiIkZeFl3eDnHhihRJqjzFYjLlTj7pPkqnU59XU",
        "tool-actions/resisttype": "QT0+OFczVy1uRON0SIB6SoGCSoKISZN5ghmOhAuRgw2QhByNhDrk1LzJRTxBN1ozWi1zV+B9W2GCW2KIW4ONWpN5iiiOiwuRiQ2RiguOiyru08y9SUFFPF02XTBwXfB6XoCBYYGHYpKNYaJ6jxiMkQyQkQ2QkR2NkSzi1sPEQDg8MlcxVyqjeiuXfI2Pe46He418faxhcBhvbRhidadfeaddfKfl1LDFQTY+MFgwWCmadTqWeHuNeI18eN13e6suX55BblZDcGhCc2hAd2nq1JDgT0BMPGI4YjOVdE+JgYuBf4x1f81uf91oagdwaBdhb6Zfc6Zddafj2a7P",
        "tool-actions/reskill": "Qj4+OFg3WDCKcHyJd+iGeemFfNqEfspNcRVRdEJLd3NGepRDfYXh0NbqXj5bN3M3dDB1ltN/m4SCnpSGoZSJopVdf1FYhKRVhJdQg5dNg4fX49PfRUJCPFo7WzSHcYuGdveDeNiCfMiCf7lLfwZLg2JFhYVBh5c+iYfn0NPkRDtBNVs4XDF6but8c8V7d7Z8fJd7f6hAb39agidehBldhBpZhzrt29bQTDZJMGMzZCyCa9uDcsWCdqaCeZeCfag1Vm9AaYQ/baY+cac+dZju39vgU1FQTWdJaERyh+tyi/Zzkadxlpdwm5hmdAdudBZff6Rcg6ZYhqfi4M3Q",
        "tool-actions/reversementor": "LzQrL0QtRSemgeqmjOenjsmpk7mpmKkxiRgzjTkzj0oylEowmFrk5UnVR0REPl08XTWDcrORfoGTf6KYf6KdfZMuqBUvrEgvr0ouskost1ndzdjZSUxGR19EXz5+hMGAiIGFipKJipOPiaQxryUys0kyt0oxvEsuwErt29fcMzkvM0o1Sy6hldmgm7ahnoeho3ihqIkzkE9GqQhJqgpHrBtEryvu4cHVQEU9PldAWDmhqdihraegspigt4mgvJoial8sfoQqg5Yph5gojZfp0MjYQEE9PVQ4VTOiodmjpbejqoiisHigtpk7kQNElxMzmagunbkroanl2r3T",
        "tool-actions/risksim": "RjNELV0wXip6ZJp6aMZ5ard5bbd5cKgfYY0gaUYia0cibUghcFjw2dfkSjlHNF0yXSx0jMVxkNdxkdhzkch1kqhYjChZkGlakmpZlWpYmGrt2rzBTjlLNGIwYiqDZ4qBareAbKh/b6iAcZlGfyhHgzdGhVhFiGlDi2nm2tTVQjZAMFgxWSp3aIl1bMZ0bcdzcMh1crkhZXwia0YlbUclb2gjcmjq09LiODM1LU0uTihwTpx0UsZzVsdyWbdyXLgwW348aYY7a5g7bpg7cpjf48reSzpHNl0yXSxJaeg9aNlJbmhJcWhKdWgpZ3orakctbUgtcGgtcmno08ra",
        "tool-actions/roadmap12": "Qz9AOFs5XDJ7Y8Z+Z4GCaICHaJGMZaNpeQdueUVrfGVofnZlgYfj1NbHRj5COVw3XTB+YsaAZ4GDaIGIaJKNZqNpfAZvfEVmf5ZjgqdhhJfn0tXDT0JMPGY7ZzWDX8WHYoGLY5GPY5KUYaRxiBd7jCRujpZokLdkkqfg29POPjU6L1QuVSiBWMeEXXGHXoGMXpGRXKM7djxPhxdRhwlQhxpKiDnr39fbPDM5LVQtVSZ7V7aAW3KDXIGIW5KNWaQoYZ03bkc4cUg3dFg1eFjp4drdTT5KOmE1YTCAUsWEVHGHVoGLVpGPVKN8gySLhxV5ibh2i6hyjanl2tHZ",
        "tool-actions/roi": "SjlHM2I2Yy+YepqTfOiPf+mOgtqOhspkdhducidjeZZffKdefpfo2s/IUD5NOGY3ZjCZf6qUgeiRg+qQh9qQispudhdzdkVre5VofZZlf5fi3crMUkFQO2g9aTWUh5qOiOmLiuqJjuqJkcpufhh1fTZqg5ZnhZZliIfi4dPQTDZJMGQzZSyceImXeuiTfPmTf+mTgspkdBdscjZieJZfe6ddfafn3cvJTjZLMGUzZyycdpmXduiUefmTfOmTf9k3VH9EZlZEamdEbXhCcXjt49bXVEFRPGg5aTOTe6qOfOmLf+qJguqLh8phdBdrcxZeeZZbfJZafofl4NDI",
        "tool-actions/roleplay": "UzhQMWs1bC58jPh5lth5ltl7l8mAmalBcW1IiCRJixZGjSZDkDbi2tPkWj9XOXE5cTKAj/d5lOh3lul5l+l+mchoeSZwd0RnfIRhfZZdfYbW1sa5V0JUPG08bjWBi/h8k+l8k9p9lMqClqlmfRhwfiRngWRggoZcg4fU1sO7UDdNMWgzaSyAjfh6leh6lep9ltqCl6ldfidugAZqgThihHldh3ng2sq5UDdNMWgyaCuBi/h6k+l7k9p/lMqDlpk6Yn1Hb0ZJcUhIdEhGd1nm3M/bXEFZPHA5cDR/jPd5kul5kep6ktqAlKlleSVudjVke4VefJdbfZfX28a3",
        "tool-actions/safetyplan": "TjVLMGQxZSyjaHOnbJSpbrStb7SxbrUcZzcbbTUccCYadCcXdzfv5NjhVz9XOG1BcDuZiWGhjZGkj7Gnj7GqjqMychcxfDIxgSUvhBYqiSbf4tzWT0VOP2VHZ0GeeGKlfZGof7Grf8KvfrMuewUtgTMshjUpijYljzbi3trYU0pQRGlGakCfhaKijLKkj9OnkdSrksYfhSYfizMejyUclCYYlzfn4dHITkFLO2Q9ZTaYd6Oef4KfgLSkgaWogrUjVT8raGMqa3Uob4YmdHfr5dTXWUZYQW5FcECIcMKQe5CSf8GWgtGbgsNkiABokjBYkqZRkqlNlZjh59TM",
        "tool-actions/scaleroadmap": "Nzc0Mk4xTyurb6mrduSreeesfeiugckVeVcWfjUXgTcVhEgTiVjj49rTRUFBPFo4WjGmfpilguWkheelieinjskef0kghSYhiScgjDgekDnz1tTXQ09ASldGWECgcWqfd+Wee/eef/igg9hbkgRjliRRm7dOnbhLoKjw4drUPEM4PFI8UjWpf4ilhPSliPamjOiokdk5kExMpxZPqQdOqxhKrCjk5NjOPTo5NFQzVC2tdomse/Ssfvesgvivh9kfWX8sboQrcaYrdagreZjl2NTdQFg+VFROVEmZfWqWhPWVifaVjfiXktk7bq1WbzlOe6ZMgLdMhLjw59XW",
        "tool-actions/selfdrive": "LzQsL0YvRypbe+Zef7VfgbdihLhmh6gyeSgzfUUxgFYug3cshmfo6rXZPjw7NlQ2VS9lecNofqJqgbVtg7ZwhbdAfCdAglM9hXY4iIc3infj1sTZPUg6QlNBVDpne8NpfaRqgcZug7Zyhrc9eCY/fWI7gHQ4gnY1hWbb0rjbNUAyOkw7TTVkdpdpe4JtfZNwf6N1gKUuiE48ozM9pyU6qiU2rDbv6r/gPD44OFM4UzJwdaZxebN0e7V3fbZ6f7YpY380d4UzeZcyfZgygojj3cbWRl1DWVpWW1FliLJoiqNqjrRtkMZxkcZJlCBMoFA+nZc4nag0npnp1c3S",
        "tool-actions/shadow": "VzxWN206bzSHjGyFio+AiI97iH92i31bWwlcXjFZYnJWZZNUaZTYz9DOVDtSNmg1aS+Gl2+ElJ+Ako98kn94lW53VQl/VCR0XZJwYaNuY5Xe1sXGVkpWRWtLbUaPmlyLlp+GlZ+Bln98mG5biQVcjmFXkXJTlHRPlXXf3czSRUNCPVxAXTmTp06MpK6Io5+Foo+ApW5ViAlhiAdOksZNmMdLnLfp1cfNRzhFM141Xy+KpXyGoq6CoY9/oX57pG03Ym9AeJQ/fKc+gbc+hpft1cfYU11SWWdaaVWAtX16sa92sY5xsX5ts21Ldl1ZfjRUhoRRi6VRkJbf3MHG",
        "tool-actions/shadowrisk": "MjgwMko3TDFNpKZRqpZRqqdVqahVrKYwomYup3YsqGcpqXclqpjm5o+qOTw2N082Ti+NXCiVVjWYVTWYVTWVU0Yrt3InvXYmvVcivGceu2fh4NzsQUE+PFY5VjOVb0mVjYCUiaCUcJqXcWdffCdlgENjgmRhhGRdhWbaz0TJNTczMk00Ti5bt6JbvcRbvcVavcVbu7VFfUxWixhYjRlWjypSkUno5c/bMDksNEc0Ry1bt5JbvcVbvNZcvMZdurYsaH4zeIcze5gzfpgzg5js4tXOQUM+P1Q7VTZbuJFbvsRbvdZbvcZdu7ZtfhR3fSZmgrdkhKhhh6jb09C/",
        "tool-actions/shields": "STdKMF88Yzd/j5KBlrOFmMSImcSNmbVMjidNnmRKoWdFomhBpFjt2N7hWzlbM3E9dTiFkJKKnLGNntKRn9OVn8NWljRVo4RSpodQqGhKqnfi6uLYWDtYNW4/cjl7moOFqpCIq7COqrGTqKJcmzRWroNSsHVOsWZIsWXh5t3iPDM7LFM1Vi+EhjKMjHCOjpCRjpGUjII2izpHoyNGpyRDqSU/qibq3tbUQS1AJ1cxWyt/iVKHj3GJkZGOkpGRkYImUn8vaoUvbpcvdJgveIjr0trUS01LSGFPY0pxdYR4fIF6frJ9gLOBgLRSnCBbozRJo6lFpapDqJnt38nT",
        "tool-actions/silobreaker": "Ozo4NVAzUS1qS5NwS3NzTJR2TKR6TKRwZRdva4Rrb5Zqcpdodpfi287eQjk/NFUzVi1yS4Z4TnN6UKN9UaOAUaRxcRdydXVweYZtf5dqhIfq1NLQQ0NAPlY8VjZnapFwa3NxbZR1bqR5b6RthxZqjpZokbhnlqhkmZjl1cPMLTwqNkI5QzJrb057fiZ7gjd6hEh2iFgcrHQarmgarmkZr2kXsHnq38C8LToqNEM2RDBjhGNohXFqhZJuhZJxg5Mma38xgoYvhacviqgvj5jr3crPQnhAdVRxVW2Pmj2T1Z+TrLeWqpiZ5XtPwQBRyDE/xqg5x6k1ypnz2kbR",
        "tool-actions/silodensity": "MTwtN0UyRSyHg0WRhESUhFOXglOWf1Qfq2Edr2Uar1cWrmgRrWjt5N7hPTw5OFAzUC2Pe2OZfoKdfpKfe5OheIRYggVZhGNVhnRSh3ZNiHbg4eHgOz04OU4zTS6HfsKSgqWVgbeafqiefKhHfAQ/g2M6hWQ0hWYvhGbh4NbULDkoNEExQCuFg2SRhFOUg2KXgmOYf2NEdDxWhCdXhBlVhClPhUnt7d7ZODM0LkwsTCWGgmSSglOVgmKYf2OZfmQZUY8oYkYoZVgoaFgna1ng5N/eNz00Oko0Si93g3SFhFOJhGKNgmOPgGQzUb5NVWhLXIhLYpdKZqjk4dLX",
        "tool-actions/simulator": "Oz44N1I4UjFwdNd0dZR4dpV9d4aBeJY8eRc6e2U4fmU0f3cwgGfc1s7YQj8/Olk5WTKHkGaSj0SVj2SXjmSYjmRGeRdKfENHgEJEgkRAg0Ti0s3lPUE6PFQ5VDJ1fdV4fqN8gKWBgpaGg6ZEfQdEgURAhFQ8hWY3h2bZ09HcOTg2M1A0US5yc6d1dYR5dpR9dpaBdpYlfGo4iyc6jRc5jig1jjjl39LVQjo/NVk1WS95dMZ6dZR/dpWEd5aJeJYgVX8sZWYraXcqa3gobnjp1dTZQEQ+QFQ7VDVudNZxdaR3d5R8eJaAeaZIeAdNeDRIfVRDf2Y/gmbd1tff",
        "tool-actions/singleview": "STlHNVw0XS6lbxmmboyhbI2cap6Ya41XQx5dQyheS1VfUGZeVGfSt9XOQzpANVczVy6lcymlc5yhcZ2db46ZcH1QZAlYZCZZaTdYbkdXcUjh2NHbSjtIN1w2XTGlcSmlcJygbp2bbZ2Ybn1YQx5dRChfTUVgUVZfVWfRttrNRTNCLlktWSejczqhdJydcp2YcZ2Ucow7fTpPjAdSjAhRixlMiznt09LURzJELVwsXCWlcDqjcZyeb62abp2Wb4wxWn8+aWY/a3g/bnk+cmjs29TcRT5COlg0WC+mdjuld5yedZ2YdJ6Tdpxzawd2bVZxcXdwdHdtd3fn087Q",
        "tool-actions/skillmatrix": "QTY/MFk0Wi2XjmiSjZ2Ni56Ji56FjI1qbAhxbCZncpZkdpZjeJfj1MLGTD1JN2E2Yi+NlWmHlZ6ClJ59lI13lYxkcQduciRldnVgeYZde4bb0MHLST9GOV83XzCNlXmFlZ2AlJ17lI11lothdBZodTReeYVbfJZYfpfYy8PLQTc+MVgzWSyUjViNjZ2Gi52Bi517jZxfcBdocDZfdZZceJdae5fh0rzEQDQ+L1cwWCqViUiSiXyKiI2Fh41+iow0WX5BaGZBanhAbYlAcXjo1bXeTEBJO2A4YDKOlXmIla2ClJ19lJ14lotdeBdldyZcfIZZf4dWgYfWzMDG",
        "tool-actions/sprintcheck": "NTcyMU01Ti9MoaZMqKZNqahQqLlRrMYxolYxqmYwq0gsrGcnrIfj44SPPUE7OlM9VDWAdSaEcmOFcmOFcnOFcHUpo3Yop4Ynp3ckp3ggqIjd1dWrPkI8O1Q9VjZugTd1fkZ0f1ZzgWdvg4dQkhVTl0NRmERNmkRHmlXe2J3cMjYwMEo0Sy1zeCt/hjd/iDh7ikh2jEgso3UqpYcqpXgnpXgjp5jj4c+tMjUvL0kzSy1VtqFWu8ZYu8dZu8dcubcrYX80cnU0doczeJgzfIjq5d3NPEE5PFE7UjVzgSZ7fhd5fyhogKllgKk8WsxUXFdRYJdRZaZSaafa2IrC",
        "tool-actions/squad": "WzhaMXM7djaHnaiCna18nK14nK11n6xVYyRVZmBPaXFJa4JFa4Tf5NrYTThNMmM7ZjaGpWp/pI16o452om5wpXtnbAdnbkFec4JZdJNWdYXp4NPPTj1ONmM/ZTqFp2l/qI16p351pW9tqYxmegRqfUFegZNbg5RXhYTi2sPOPzo9NVY3VzCSl0uMlY6HlI6BlH56lX03dk9GiSlKixpJjipGkjrr3MnlSzdKMWI6ZDSPm1qLmX6Hl36Cl258mXwyV487b3U7coc6dog6e4js38rXVEtURmpObUqJtHmCsp5+sI96sH52sW1jgQFlhUBWh7RRiKZNiZbo6drf",
        "tool-actions/stats": "JzMlLEAyQitBmrZDoLZEoadGoqZHoqcamJYcnHYbnWcZnHcYnIjf4oScRjhGMls6XzUrtJA4u4I9upQ/upJBt4NugwNzhENmh5dhiKhciqjp0dzHQzpDNFg8WzUxs4I+uoJBuYNDuZJFtYNohwNoimNfi6ZZjKdVjKfkz9rFJTQjLj4wPip0Xk19a1d+blh8cGl4c3kjnmUjoWYioWggoWgdoXnu7c2vLjQrLkYxRypXmYZWnJhWn5dWn5ZVn6YZUI8oYUYnZGcnZ2gna2jo7YfURTpFNVk8Wzccgf0We84Weq4WfK0Xfq06T65WUjlTVmlPW5pPZJfn1K62",
        "tool-actions/storyboard": "PDQ5LlMuUyiGY4SJZnKMZpKSZZKYY5Q4fBVBfyYzg6gvh6ktipjl2svaTUZJQWE+YTiCdsOKe3GNfIKTfJOYeZRDmDBHoFA6nZYznKgvnJjp39PgRkxDSFtDWz2AfMKLgXGOgZOTgaSYgKRRpCBYqzJJqKlDqao+qprt1t3dNjkzM000Ti59Y5aDaHGGaZGLaZKQaKM0jE9HpRdKqAlIqxpEriru6c7hQztANFo2Wy+AcKaFdHKHdZKMdZORc6QmV28wboQvcqYudqcte5jr2N3hQj8/PFc3VzF8bKSFcnGHdJGNdJKScqNAWI5YWylRaJVQbbZQcbft4NfQ",
        "tool-actions/strangler": "Ojw2NlA1UC6ZZEiZa5WZbKedbZmdboxxaQl1bFZzcHdxdIdveIfQ0E3HOTU1ME4vTihrj1dqnHhonWhkm3lfnHhrXip1ZDhoa7hnb6lkdLjM0qq8N0EzPUs3SzFkYoVqZ5NraKNuaKNvaLVZhiddjWhYkIlUlIhRlojL05u3Mz4vOEk5SjJqc013fDh3fjl2gUlzhFkxm1csopcro5kopYkmqInp38nHMzYvMEkwSShRmKRTnqZTobZVoqZVo7YxYn87dIY7d5c7e6g7gJjd3LC+P1s8V1JUU05Ep4VFq6VGq6VGqqZIqJdefQhgf1ZXh6ZVi6ZSjqbl3ofI",
        "tool-actions/stratcompass": "OT41OU81Ti+dgciZhOeYiPiYjOiaj9lAhwdCijZCjTdBkUg/lEnZ1c/hQD89OlU3VjGSiXiNjeeLkfmLlumLm8lFghdEh2RDinZAjoc+knji18rnPUw6R1NDUz1gpKlbpJdYq7Vbqchcr+VTjxRblzFLmKZGnKdEn5fl4T7WOUU2QFA/UTiJgT1fhahdiaxemLVem7dDhF9amxZcnShZoTlVpDnh6UjcOUE1PE87UDSHkkiFlIqDlKiJmHiIm5grZY86fHU6gZc5hZg5iojj5kbbQlg/VVdPV0qUi3iWkdaUl/eTnOiUoshhkAVklCNRm8VOnrdLoqfp287T",
        "tool-actions/superapp": "NjozNE0zTSynXrqkYuajZdijasikbsk+bzxTfwdVgQhSgxlNhTni5NLWNUMyPUo7SjWdY42YaPaXbPeWceiXdslWegdedSdQgrVPhadNiafo4dHWOko3RU5DTj6dZ4yYafaXbveXdOiXeMlTjwZbkgRImrZGnbhEobjg6dTYLzgsM0U0RS2ZW42UX/eSY/iSaOmTbso4dl9LiihPjilPkSpLlTnz7dTmMTYuMEcxSCuZZIyUafaTbfeTcuiTd9kvYH83doU1eqc0f7g1hJjv5MzbPFM6T1FMUUaVfH2RgPePhviOi+mPkclVhwhZiSVKk7VIl6dGm6fo59fV",
        "tool-actions/superbuilder": "LzQtL0c0SC5NhMhOh8dPiqdQjqhRkagshDgthkYtiWcrjHcrkGjp6snhNDswNUk1SS5oNJltN3NwN4N1NoN5NZVdeBhiejVbf4ZYg5dWh5fw6MrFNz80Oks3SzBkNKllNYNpNoNvNoNzNZRqcghudDZneIdjfadjgZfj4cvLLTcqMUMzRC1qNplrOYNuOYJzOZN4OKRadhdmdRdVfMhTgbhShajv6c/FLjQrLkQwRSpsNphvOHNxOYJ1OJJ7NpQsYX82doU0eaczfqgzg5jy69DVMj8vO0U2RTFjM7hmNHNoNYNtNZNxNJNmhwZujCVcjslZkrlXlanz7dHJ",
        "tool-actions/swampescape": "PDw5NlM1Uy6OQ0yUQ1uUQ2yTQ2yTRGwko4Mfo4keomoaomoVoXnj2KzfQz5AOVg2WC+aSRuhSUuhSVydSWyaSmwapZIVp4gTp2kPpWkLpHjz0r7kTTNKLmApXiOeOxqkO1ukPFyiPGyfPmwskoInl4gll2khlmkclnfz3L7aQDM9LVUtViaUVSybWGyaV22XV22TWG1YZ09ocjlpdEtod0tle2ru4cDJODw1Nk41TS2LPSuRPkqQPWyPPmyNQFo4aJ9FeJVGfKdHf6hHhJji4q3YS0RJQF88XzeXeByaeW2ZeX+VeX+Re25paRlvaDdkdqNhe6NefZXq3M/G",
        "tool-actions/talent-radar": "TjpONGQ7ZzWOY2WVZ3GYaaKdarOha6RWZghYa1JTb4ROc5VKdpbgzMXTVT1UN2pAbTqDaJaLbIGOb6GTcaKZcpNZbQhZcWJVd4NRe5VNfobhysPbVkVWP2tHbkOEZIaLaYGObKGTbqKZb6NBgSZBikM+jmY6kWY3lGfl3cDbLjYrMEUyRix0YYeAZVKEZ4GJZ5KOZ5M/lSpPrxVOsRdMsxdHtCjo5r3ONjEzLE4uTid/Y2eGaGGJaYGOapGTaYMiVn8vbnQtcpYtd6gufYjl5MTWTUhMRGFGY0KEZJiMaXGQa5GVbaKabqNScgdUd1JPfnNJgqVFhZfhxcTU",
        "tool-actions/talent": "TzlMM2c0Zy1xNM51L5h3MKZ/MJaFMJdggQhig0RbhYZXiJdViofhybDJTzhLMmYyZit3Ns99MpZ/NbSFNrSNNaZjgQhkhUReh4ZaiZdXi5fi1brHTzlNNGI1Yi92QZx1Mah3Mrd8MriFM5hbOU9jMSxoMhtpNTppOEqypbPXTTdKMmUxZSuRS72TTMaWT8aaUdahVMdFdlxdhxdehwlbhxpWiTrk27PRTDdIMWMxYyqOT6+STKaVT8aZUdahUrg7XZ5LbFZMb1dLcWlKdWnq3anbUkRPQGY8ZzaKmbScoGOgonKhonOjonRdfQdifzVVgqdShKhPhqjd2sbL",
        "tool-actions/three-r": "MTwtN0Y0Ri5uQ3V1RXN4R4N9RYOBRYNemAhpqQdoqQplqxlhrCnx6dbIQkE/O1c5VzNwUbR8VGJ/VYODVISIVJRnpwdrtjhotjpkt0pit0nn2cHJR0FEPVw5XDR5XdZ/aZODaZaIa5eObqZRmAZNpHRKp4hHqnlEsGfk0M7WPEs5RVNFUz+hnLmdnvibovuZpeyYq8w6jk9PpwZRqwhQrglLshjl373eQDc8MVYzVyykj7ihkveglvmgm+qgoNopV483bIQ1cKY1dKc0eZjq18TZRVJCTllKWUSgpaidp/maq/yZr+2YtsxMmgJPnhM9oag4pKk2p5ny1cbN",
        "tool-actions/threelevelai": "Pjo7NVMzVC2PaiCRa4eNbsmNb7mPcJqCUgmDVVJ/WXJ8XXJ3XoTh0UTUPD05OFE1US6PXyeNXqaNYfSNavGNbcF8Wwl+W0J3YXFzZXJvZYTd2CvLQko/RldCVzyKa3iLcrSMd8aMfNaOfrdrcQlxcSZwdzZvfEZrf1fr4MzaL0ArOkU6RTOUgUeViIiUiJmUi5iUjIk7fE5LkSZOlBdNlxdKmifx52XoMjUuL0cvRyh7bUWFb0KJcGGNcHGRbnMsYX83d3Y0e6c0fpg1g4jo6MzWSlRHUFxMXUdpcSltcGlndYhjeKlfeakztnMuvrQrv6QnvpUju4Xw4abn",
        "tool-actions/threephaseroadmap": "RzlFNF01Xi+ke7iigNWggteghsiiicgificjgzUlhTcjiTghjEnw2s/aST9GOl44XzJ8W6KEXHKHXYOMXJSPW6U/iSg+jGQ/kWY9lnc7mmfr2NPmUkNPPmc7aDWLYNWTaaKVbMOab8SecMU3jCQ1kFY0lVgymVkvnkjj4dvaNUwyR0tGSz+fh6icjuSbkuecl9ifnMk+hS5PmQdRnAhPoBlKpTjv6MjjQzU/L1kxWSp2U9h5WZJ8XYN/YYSCY5Y+jBY+kFY+lFg7mGg5nGns1c/fUVBOTWVIZUNufPqNkQBpfS6/gQpWifpfjQFkljFQk8hMlqlImKjt6CDV",
        "tool-actions/ticker": "UzBQK2UpZSOgXGydW9uYXNyWX8uUY7sxJU42Hzo7ITo+Iyo9KFnn4tbQVTlTM2kzaSyed2qZd8uTeMyPe8uMfqtqaxdxaCdnbYZkcZZhcofp3c3MT0FMO2U6ZTSfgnmXguuRhOyOhtyLiryAWQmHWxN8Y4R5aJV2a5bX08nHTTVKMGIwYyqnbWqha9ubbOyYb9yVcrtqaQdtamVpboVncZZlc4bt5NPOSzZIMGExYiqkcXmecduZc9yVddyTebtHZWxQcIdQc5hPdphPeZjt5NDaTTxLN2IzYi2heGqbeOuXedyTfNyPf7xTVltlWkdhYZZgZZZfaZfr3czB",
        "tool-actions/translator": "VjVTL24zby2sbCq4dDi4dim0eEmveVkVa9sHdOgIdukLd9kSecnj5urtWTZWMXA0cS2ugyq5jCe5jii0kDiskVhEaqpBbTRCcTZBdDc/dkfh5dTKWjhYM3A0cS6VghiBi6d3i8hxi8hvjMdGbttGfLdJfahRfolYgYjf4rWzVzdVMW81cC6tdyq4gDi4gii1g0mvhEkcdeoPfugPf9kRgdkYgsni5OLgWDdWMXA0cS2ndSq0fSizfyivgTmngmlKXH9Va0ZWbjdVcThTdUjl5NPTWzhYNHAzcSyYdXmYb4uXb3qVbnyUb31ZV712V0pyYJdxZZdxaZfk6XzR",
        "tool-actions/tshape": "JjMjLj0tPidoR5NxTXJ1TIN6SpR/SJRSn0VTqlhTrEhRrUhPrmfw7sqxOT82OU44TjFrVqVwV2J0V3J5VoN9VJNdqyRXvGRXvEZWvEZUvEbh5M/VOUU2QU08TTdsUqZwVHJ0VXJ4U4J8UZNgkwdnlhRYnpZTorhSppfV3djMKjonNEE1Qi9vTrh2U2F6U4KAUoKFUJNNhi1fmRdinAlhngpcoRnx5NTSOTY2ME8xUCt3VcaAWWKDWWKHWIOMVYMrXX84dXQ3eIc2fJg3g3jj4tDdPko7RlJCUz1wVaV0VGJ3VHJ7UnJ/UJNeqBJkrTRVsKhRsppOtojk6dXT",
        "tool-actions/turnaround": "LzkrM0UwRCleVYJkV2JoV4JsVoNwVJNgnQRipydepzlcpzlXp1ne3reyNj4yOUo0SS5lVoRuWVFxWXJ2V4N6VZNjowRkrThgrkldr0lXr2nn4L7FNUkyRUo/STljV3VuWkFxWnJ1V4J5VJNnowVorkhgr4pesGpcsWrf5Mi5LzYtL0c1SS9qSpd0TGJ3TYJ8TZOATJRFeTxbhwheiQpejApZkSns7NDTND0wN0s3SzB2Wnd7XWB9XoGBXYKGW5QdZX8seHUse3crfogrg3jx3cfdPls6V1BQUEpsXZd1XmJ4X4J9X4OBXpRSiwdgjgVLltZKm8dJn8jh5MbR",
        "tool-actions/twoinbox": "TTRKL2IuYyizi26pkc2kkr6glK2clZwTilkglTollUwnlkwomFrq38bPV0VTP209bDacj4Kom5GqnaKsnaOum5Q9hTA/i3EziZUuiJcpiIfW3MfdUUlORGdAZzqenoGpq6Cqr9CsrtKvrLNRgQFWhTBJg5ZBhKg9hqje3NjZTjpMNGU6aDSoj2ysk5mqlKunmcqqnIocrEAetCYhtEgks1kmsmnv5EazTDlJM2M0ZC6iw3mWwc6Rv7+MwZ+Iw44oT483apQ0b8Y0c8gyeLjq3tXYTklLRWNAYztzfQZniqBmgcdoh0loiEp1hAB9ijBsh6dlhqlhiKru6TPF",
        "tool-actions/unbundle": "TTZKMGIxYyp8bqKDc5GHdLKMdLORdKRXbAZXcVJSdXNMd4VIeYbu49/jQzdAMVcwWCqAb5KEdJGHdrKMdsSRd7RZcgZbc1JWd2JReXNMe3Tu3dTkQTs+NVYyVyyBdpGFeqKJe7SNfLaSfLZQegVLf2JEgZZAhJc8h5fo2NHcLTcqMkQzRSx2c3OFdUOJdmKMdHKPcXM7fT1NlBdQlghQlxlLmCnw8NvcMjwvNkc3SDGCfzOIgVKMgXKQgHKTfXMrZn81eoY0fqc1g6g0h5j26NPTS2BJXV5ZX1R7eFaDekKHenKLeYKOd4NemgRinwRNpMhKp8lJq6np3svN",
        "tool-actions/velvalue": "LjQqMEQsRCZ9S3SFT3OIUJSNUJSQUJRqlANom3RinqhdoqhZpojr6c28NT4xOko1Si94UoSCV3OGWJSLWJSQWJVxogF0qXJtqpZnrahispfs4MPJPUk5RVA/UDp6UpSGWHKLWZKQWZOUWZR2ogR6q2F2rnRwsZZrtZfi5cnROTk4M1A8UzeCWGaLXWGNXYKSXYKVXIMvfX9KjwhNlQlMmBlJnCnn6szWODM4LU83UjCBZGaKaWKNaoKRaYKTaIMgWH8rcYQpdJcpeJcpfYff5dHSQ0pBR1dDVz90V6Z/XWGDXYKIXZONXZROcAdXbwdHepVEf6dDhJfs2MPT",
        "tool-actions/vendor": "Qzg/MlgxWCugjMmdj9ebk7ibl7mbnLkuS240SBo4Sik8Tig9Uknp1LrbTUBJOmI5YTKdodiZpceYqLiYrKmYsbkzUG85Tyo+VDhCWDdDXFjo26/kVENRPmc7ZzWTkcmRlMePmKiPnaiOoqhkmRRkn1VeoYdboohXpHjs7tDTSDtFNl83YDGZntmWo8aUqKeUq6mUsapjjAhvkAVblsdYm8hWoMjv4MnKTzpMNGY1Zi6aqOeXrMeWr6iXs5mVuLo4UE8/USdEVjZGWUZGXWft3cTeUEZNQmI+YzmRktmOlsaMmbiMnqiMo6ljigVqjiRakLdXlLhVlqnr6dDJ",
        "tool-actions/vendorpyramid": "SDpIM149YTeAfQh2g0N0glR2gyRzhHdyfwV0hEFwh2JriXNniXXr1zjOSEFJOl5EYT14hAd2iHF1hFZ0hkVviZd6gwR7iFJ3i2JzjmJujmTk1kLVT0RQPWRJaEN1hmN6inJ9ioOBioODiYRqgwdtiVJqjmJmkHJhkXTh18PNODU4Lk84UjNuZE59diV+eSd8fDh4gDhBlBdJnjZJoDhGozhBpjji6M7bOTE1KlAtUSVyknOAjkOEjlKHjGKJimMuX386dHU5d4c4e5g3f4jk3tfdU01TSGdRak1GZfxEZKlCaJhBbodBcodglBBnmjBWmKZQmahNm5fi4YnN",
        "tool-actions/vested": "QjU/MFkwWiqYb9iVdOSUeOaWfNeZf8g1dDc4d0Q4eUY3fVg1gUjt19LcTkFLOmU6ZTOZfNiXgeWWhOiYiMiajLkrfCgsgTQthDcsiEgpjEjk38/ZS0dHQmA/YDiFh+OGi8eGjtiJkciNlMg6hxQ5i0Y4jkc2kUgzlkjr393gRTlCNFsyXCyChZl6itp4i7x0j7t0k5pKfAZNfxU+hKc7iLg6jKjz24LVRTdCMVwyXSugl3qalb6WlK6SlZ2Ol30pVI82a4U2b5c1cpg1d4j038jZSkxIR19FYD+ZmGuSlq+NlZ+Jlo+GmX1XeQhYeyZKhKZIh6hGjKfu3NjW",
        "tool-actions/vsfunding": "NjczMU0uTChmiYNQgOhTfMtKdgNFgQRGYhdHZFRDaoZBbpc/cYfY1CTVODs1NU0zTS1pcH9fb/ZidtJlcKdlcQ5EaCdHa2RDcYZBdYc/d4ja0yvbN0M0Pkw7TDVdXIhfYJNkYYNpYoNtYoVDaRdEbGVAcpY+dpc9eYjZ2LLhLD4oOUI6QjNwfjx5kkR5ljV3mEZzmUY5g0xGlyVImiZHnDdFnjjs4tvWNUAxOko7SjRYsKVZsqhYsqhYsqhXsqgaaY4oeGQoe3cnfogog3jk4qLaSGFGXVxfXlqJnzpdqfWNpgeMoQ9Fn+1VoQBcpyJJpblEp6pCqpns0h/K",
        "tool-actions/vsm": "Vj1TOG01bS+rmHiplrumlayilqyfmIsTfGYUgSYVgycViCgTiznd3rjRX0dbQnRAdDmnr3qaqs2Xqq2Tqo2OroxNkkBNm4FBlKc7kag3kZfO4szXX0hcQnVAdTqjsp2ZsM2VsZ2Ss42NuHxqmDBxn0BgmrdamrlXm6nO4s3KUj1PN2k5ajOsq52krMufrpqar4uWtIpJlkBDmZQ9l5g4mJkzmYjn3szVUzpQNGo0ai6lspyasN2Wsa2StI2OuIwqSX86Z4Q4aqY3b7g0dKjn28rXVUlSRmpAajumsnmart2Vrq+SsI+OtI0+kFA/mnA3lXYvkYkqknjh4NHZ",
        "tool-actions/watermelonscan": "SDZFL2AyYSylXE2iW7yaXMyVXsuRY6pRhRlkjApnjAtljBtijSvq3tHISDtFNl4zXi2lXUulXpydXc2WXs2RYbxSiRhjjhpkjhtjjitgjjvl3dHHSkFIPGA5YDODbeWCbbOIcJWNcZaRcpdWiyhnlAholBpolRpllSrl2tvLQjU/MFkwWimjhEidhHyVg52Pg42JhotXcStsfghufwlsgRloginm18nORjhDM14xXiuIT9qDVsWEWqeHXpeIYphUgxljixlkixpijCpfjDrq3c3LTUFKPWE4YTOSjViMjpyCjK18j6x2kKtedRZqcxZaeqZXfKZTfqfh18nF",
        "tool-actions/waterscrumfall": "Pjs6NlQ0VC1/kWZ9kad9kah9kqh9kphJcCNHc4RAdac8dqg4d5jj047mSEBFO104XTKJnmWJoJiHobiIoamJo5ZWehJVfoNQgZVLgpdGhJfm1k3gSUFFPF45XjJWlPlonahYnPhZnfhQnvZNczFLdpRGeKZBeKc9eZfk00fiOjg3Mk8yTyuNWA2aczOadzSYeTWSezY5eRY4f3M0g4Uxh5cxjHbj39zbPzc8MVUvVSl/bIqBbZiAbpiAb5mBcYgoWJ85b4Q4cqY3dqg4fJjs233YVlFTTWhJaURdv4BizINnxZhrwZlvwJhDfiJAg3Q9h4c5i4g3j4fr7NvV",
        "tool-actions/whatif": "LjsrNUQzRCxNl6ZQnJZRnJdRnLdUnKclmXUjnJYhnYcfnYccnYfn5H+lMDssNUUyRSt6hXKHh1OLiGKNhXOOg3QlmXQknJUjnIYgnIcdnIfu5t6kMDosNUUyRSuDilGLjnKNjoKPioORhoQhmIQhmpYfmocdmocbmoju6d+uKzYnMUEvQSiIZDuTckeUdDiRdkmMd0lHfQlTjSdWjhdTjChNjEnr6d7TNDYxMUswSylxiGR2i4N5jJN8i5N/ipQYT58pYWYoZXcnaHgna2jn39XUKz0oOUA0QDBJUH01WJc3X2Y3ZGc3aGdZiiNej0RRjrhNj6lKkKnp287I",
        "tool-actions/workingsoftware": "Ojc3MlEyUSyVbIuRcuePduiRediSfclNbDxgeClgeStcfEpXgGrk4c3LPTk5M1IzUyyOcnqLeMaIfNiJgdiMhclfbBhoaSddcqZcd6dce6fm2szPQ0RBP1g+WDeNeYqJgNeIg9iIiMmJjMlldRdudEdjfLdif7hhhKjr28nFPEE5O1I7UjWNcYuLddaJeueLfteMg8hgeAdpdydcf7dbg7hah6fh487GNzg0Mk0xTSuPaYuKctaJdseLeciMfrg3Y39BdXVBeJdBfJhCgYjl5sfhSFtGV1xSXE2Ug3yTidaRjviRlOmSmspnlgVxmBVfoMVeo7dbpafn4M7O",
        "tool-actions/zombieproj": "RTxDN1w2XC+AgTeCi2aHiQmCighyjphKoiNCrJc+rIo5rIo0rXnoyDHWO0M4PVA8UTVcrotmxVVlx1VkyGddxvBNsSJFvIhCu3o+u3k6u2jc4z/SPUM6PVI7UjRsn09swndrwmdpxZhoxOFSsjJLvYdGvYhDvnhAvVfe4zjZLjUrL0UxRiqigAafgbakf5mlgImlg3k4mCQyqXIvrGQtr2QqsFXw7y/eLzQsLkUwRiqAXB9/hUR6gUl9gRx4igkraH8zgKYyhLcyibgyj6jt6yPRQlQ/T1VMVkdgdrhjeYNofIJtfJNye5RbvCBgwzJUxIdPx4dLx4jw2sjY",
        "tool-actions/zombieroom": "ITMeLTkwOiqFiymHl2eGnGeEnWiBnmhLfSpXjidYkBhWkihRkzfu6LzeQTg/M1k1Wi87toFHvIJLu4NNu5JOtoR3jhaBkCVvlsdumadqnLfn0tnNST5GOls1Wy9IsYFRt6JSuLNVuKNXtZSGiwWGk4Z/k6l6l8p2mrnp08vPITQeLjoxOyp0dzt/gzd/hjd8iEh4ilhOlxdYmyhZmylZmyhUmzns49K6KDQlLkExQitrRHZzSGJ1SIF4R5J7RJM0bl0+eWc9fIg9f4k9g3nw6t7TSzxIOFwzXC6paqqncdSmddWpedarfMYvtaEpvMMmvaMhu6Qctqblz223",
        "tool-actions/zombiescrum": "Mj0vN0g0Ry2GRYCMSpKOSqSTS7SYSrQokicomEYpmzcon0glo0js4MrYQ0M/PVg6VzN5X6B/Y4SDZJWIZKWMY6Y3qiM2r0c2szg0tzkxuzji1MXcRUFBPFo4WTF/UpGEV4OHWKSMWKWPV6U0nDU0okY0pEgzqEkwrUnq0tLfPDk4M1EzUiyCkKCUm2Cbm3Cgl4Ckk3A0jk5FqBdHqQlFrBpAsDnn1pPdRjVDLlwvXCiAZJKGaoOIa6SNbKSSbKUsUX85aZQ5baY4cag5dpjy2svUT1FLTmFHYUJnnMBzrHB2raB9q5CCpZBocwlpdSZbgrRZh6ZXi6bl24LR",
        "run": "ZzFlK3kueiiPekeOfcWNf9aNgsiOhLg1nKMynIkxmnotmXopl3nt7tnlZzFlK3kueiiIb1iIcaSIc8aIdseKd7g6nZM2nIk0mXoxmXkul3nu9NziZzBlK3kteSiAf2WAgMZ+gsh9hMh/hahLmXRFm5hDmYpAmok9mXnt9c7lZzFlK3kueigyjKYwi5kxiooxiYowiomGYkmIZoWHaaaJa6eJbqfs78TVZzFlK3kueigvkKUsj5krjokqjYkpjIiHY0mJZYWJaKaLaqaMbKfo7szQZzFlK3kueigylZQxk4ovlIkvknkukoiRbDiRcZWRcqaSdqeSeKft8sXKZzFlLHkueiiBfmV/f8d9gdh8g8l+hak3m7Q0mokzmHswmHotl3nq9MrXZzFlK3kueiiOcleMdcaMd8eLesiMfbg1m6Qym4kxmGotl3oplnnt8dfl"
    };
    window.AmrSkeleton=Object.freeze({bind,draw,clear,sample,breathing,expression,performanceBeat});
})();
