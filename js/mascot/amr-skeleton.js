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
    function reach(root,mid,end,parent,goal,uncertain) {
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
        function link(p,q,u,v) {
            const angle=Math.atan2(v[1]-u[1],v[0]-u[0])-Math.atan2(q[1]-p[1],q[0]-p[0]);
            const [x,y]=midpoint(p,q),[tx,ty]=midpoint(u,v);
            return bone(identity,[x,y],clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-.13,.13),tx-x,ty-y);
        }
        return [link(root,mid,a,joint),link(mid,end,joint,b),goal];
    }

    const cached=new WeakMap();
    function bind(cell,still=false) {
        if (still || window.navigator?.connection?.saveData || !cell?.file) return;
        if (cached.has(cell)) return cached.get(cell);
        const file=cell.bindFile || cell.file,slot=cell.bindIndex ?? cell.index;
        const code=tracks[file]?.slice?.(36*slot,36*slot+36);
        if (code?.length!==36) return;
        const bytes=atob(code);
        const p=Array.from({length:13},(_,i)=>[bytes.charCodeAt(i*2),bytes.charCodeAt(i*2+1)]);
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
    function sample(rig,t,u=1,x=0,y=0,beat,phase,emphasis=0) {
        const {p,hips,shoulders,neck,grip,gait,air,free,low}=rig;
        const breath=Math.sin(1.78*t),sway=Math.sin(1.25*t),pulse=Math.sin(Math.PI*u);
        const period=rig.file==='executive/transfer10'?2:4;
        const stride=gait ? Math.sin((rig.slot+u)*Math.PI/period) : air ? Math.sin(5*t) : 0;
        const roll=gait ? stride*.018 : sway*.009;
        const pelvis=rig.seated ? identity : bone(identity,hips,roll,.7*sway,.28*breath);
        const spine=bone(pelvis,midpoint(hips,shoulders,.25),-.65*roll+.008*breath+.008*x,0,-1.18*breath);
        const chest=bone(spine,shoulders,.006*sway-.012*stride,0,-.3*breath-.9*emphasis);
        const [dx,dy,angle]=contact(rig,beat,phase,u,breath);
        const prop=rig.fixed || rig.seated ? identity : free ? chest : bone(chest,grip,angle,dx,dy-.85*emphasis);
        const nod=phase==='improved'?-.8*pulse:phase==='invalid'?pulse:.38*Math.sin(t*2.25);
        const head=rig.dialogue ? identity : rig.faceGrip ? prop :
            bone(chest,neck,.036*x+.011*y-.009*sway+.011*nod,.7*x,.95*y+nod);
        const parts=[pelvis,spine,chest,head,prop];
        for (let k=0;k<2;k++) {
            const side=k?-1:1;
            const shoulder=p[1+k],elbow=p[3+k],wrist=p[5+k];
            const clavicle=bone(chest,shoulders,side*breath*.018+.016*stride);
            parts.push(clavicle);
            if (!free) {
                parts.push(...reach(shoulder,elbow,wrist,clavicle,prop,low&(1<<k)));
            } else {
                const wave=(rig.file==='amr-motion-wave' || rig.file==='amr-motion-high-five') && wrist[1]<shoulder[1]+12;
                const swing=(low&(1<<k)) ? .25 : 1;
                const upper=bone(clavicle,shoulder,swing*side*(.038*stride+.017*breath));
                const fore=bone(upper,elbow,swing*(wave ? .085*Math.sin(t*9) : .024*Math.sin(t*1.9+side)-.023*side*stride));
                const hand=bone(fore,wrist,swing*(wave ? .14*Math.sin(t*9-.6) : .026*Math.sin(t*2.4+side)));
                parts.push(upper,fore,hand);
            }
            const hip=p[7+k],knee=p[9+k],ankle=p[11+k];
            // Let the striking heel settle before lifting the opposite toe.
            const lift=air ? side*stride*1.9 : gait ? Math.max(0,side*stride)*pulse*2.3 : 0;
            const boot=lift ? bone(identity,ankle,-.045*lift,.45*lift,-lift) : identity;
            parts.push(...reach(hip,knee,ankle,pelvis,boot,low&(4<<k)));
            const seam=midpoint(shoulder,hip,.55);
            parts.push(bone(spine,seam,side*.022*Math.sin(1.8*t-.42)+.039*stride));
        }
        return parts;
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
        // Cap cached geometry for gallery sessions on memory-limited phones.
        if (meshes.size>=18) meshes.delete(meshes.keys().next().value);
        meshes.set(rig,result);
        return result;
    }
    // Inverse skinning on a shared grid ensures that adjacent bones always
    // meet. Edge vertices stay fixed to prevent cutting off a shoe or prop.
    function deform(mesh,parts,uv) {
        const {offset,ids,weights}=mesh;
        for (let row=0;row<ny;row++) for (let col=0;col<nx;col++) {
            const i=row*nx+col,x=col*step,y=row*step;
            let sx=0,sy=0;
            for(let j=offset[i];j<offset[i+1];j++) {
                const m=parts[ids[j]],w=weights[j],a=x-m[2],b=y-m[3];
                sx+=w*(m[0]*a+m[1]*b-x);
                sy+=w*(m[0]*b-m[1]*a-y);
            }
            const limit=Math.min(4.25,x*.43,(W-x)*.43,y*.43,(H-y)*.43);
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
        const {src,dst,uv,width,list}=s;
        const scale=width/W,block=step*scale;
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
                    const ix=a|0,iy=b|0,k=iy*width+ix;
                    const c=src[k],d=src[k+1],e=src[k+width],h=src[k+width+1];
                    if (!(c|d|e|h)) {dst[out]=0;continue;}
                    const u=Math.round((a-ix)*16),v=Math.round((b-iy)*16);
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
    let clock=0,observer,target;
    function point(event) {
        const focus=event.type==='focusin' && event.target.getBoundingClientRect?.();
        target=focus ? {x:focus.left+focus.width/2,y:focus.top+focus.height/2,until:performance.now()+2200}
                     : {x:event.clientX,y:event.clientY,until:performance.now()+1650};
    }
    const events=['pointermove','pointerdown','focusin'];
    function clear(sprite,replacing=false) {
        if (!replacing) delete sprite.dataset.skeleton;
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
    function render(sprite,s,now) {
        if (!s.src && !capture(s)) {clear(sprite,true);sprite.dataset.skeleton='still';return;}
        const {rig,clip,index}=s;
        const pointer=target && target.until>now;
        const ex=s.tracking?.style.getPropertyValue('--amr-eyes-x');
        const ey=s.tracking?.style.getPropertyValue('--amr-eyes-y');
        const rect=pointer && !ex && sprite.getBoundingClientRect();
        const side=ex ? +ex : rect ? (target.x-rect.left-rect.width*.5)/Math.max(95,rect.width*1.7) : 0;
        const down=ey ? +ey : rect ? (target.y-rect.top-rect.height*.21)/Math.max(110,rect.height) : 0;
        const elapsed=clamp(now-s.last,0,125);
        s.time+=elapsed/1000;s.last=now;
        s.x+=(clamp(side)*(s.mirror?-1:1)-s.x)*.32;s.y+=(clamp(down)-s.y)*.32;
        const u=clamp((now-s.start)/s.duration,0,1);
        // Keep the facial overlay in its authored position. While speaking,
        // carry stressed syllables through the shoulders and clasped hands.
        const cue=s.pose==='speaking' && sprite.dataset.prosody;
        const stress=cue==='emphasis' ? 1 : cue==='question' ? .72 : cue==='pause' ? -.28 : 0;
        s.emphasis+=(stress-s.emphasis)*.55;
        const parts=sample(rig,s.time,u,s.x,s.y,clip?.beats?.[index],clip?.phase,s.emphasis);
        deform(s.mesh,parts,s.uv);
        raster(s);
        s.surface.g.putImageData(s.output,0,0);
        if (s.lids) {
            const [a,b,x,y]=parts[3];
            s.lids.style.transform='translate('+(x/W*100)+'%,'+(y/H*100)+'%) rotate('+Math.atan2(b,a)+'rad)';
        }
        s.interval=(pointer || u<1 || rig.gait || rig.air) ? 46 : 81;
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
            actors.set(sprite,s);observer.observe(sprite);
        }
        Object.assign(s,{surface,rig,clip,index,mirror,start:performance.now(),src:null,pose,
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
    window.AmrSkeleton=Object.freeze({bind,draw,clear,sample});
})();
