/* Amr standing at rest, drawn from his reference portrait. The trousers,
   jacket, free arm, head and face are separate pictures, so he can breathe,
   shift his weight, look around and blink without changing drawing. */
(() => {
    'use strict';
    // Everything is measured on a 384 × 512 stage with the soles at 491.
    // [x, y, width, height] in the sheet, then the top left corner on stage.
    const sheet='assets/companion/motion/stand.webp?v=figure-4';
    const parts={
        torso:[2,2,170,189,107.39,150.36],
        legs:[190,2,146,224,114.7,270.24],
        arm:[350,2,44,150,107.39,211.77],
        'head-front':[2,348,113,155,129.4,24.72],
        'head-left':[119,348,113,151,130.13,28.73],
        'head-right':[236,348,115,151,129.03,28.36],
        'head-up':[355,348,122,145,126.49,34.21],
        'head-down':[481,348,111,156,131.95,23.62],
        'head-laugh':[596,348,113,156,130.87,23.62]
    };
    const row=(names,y,w,h,cols,at)=>names.split(' ').forEach((name,i)=>{
        parts[name]=[2+i%cols*(w+4),y+Math.floor(i/cols)*(h+4),w,h,...at];
    });
    row('lid-1 lid-2 lid-3 closed left right up down up-left up-right down-left down-right smile bright wide focus doubt worry wink sleepy',
        508,89,20,10,[145.83,92.96]);
    row('m-smile m-rest m-left m-right m-proud m-think m-eh m-m m-ah m-ee m-oo m-s m-whistle m-surprise m-sad m-grimace m-bite m-cheeky m-laugh m-l m-grin',
        590,80,54,12,[150.57,124.7]);
    const neck=[186.7,169.3], hip=[192.2,299.7], crotch=336, knee=380, ankle=447, shoulder=[131,216], wrist=[125,303];
    // Pupils on each head, from its own corner. The front pair comes first.
    const pupils={
        'head-front':[[37.5,77.7],[82.5,77.2]], 'head-left':[[23,76.5],[63.5,79.5]],
        'head-right':[[60,78.5],[100,74]], 'head-up':[[46,61.7],[92,59.5]]
    };
    const clamp=(n,low=-1,high=1)=>Math.min(high,Math.max(low,n));
    const smooth=n=>{const u=clamp(n,0,1);return u*u*(3-2*u);};
    // One hump that starts and ends at rest.
    const swell=(age,start,length)=>age>start && age<start+length ? Math.sin(Math.PI*(age-start)/length)**2 : 0;

    // A damped spring. Weight, neck and arm each settle in their own time.
    function spring(s,name,target,dt,speed,damping=1) {
        const v=name+'V', steps=Math.ceil(dt/.012);
        let place=s[name] || 0, pace=s[v] || 0;
        for (let i=0;i<steps;i++) {
            pace+=((target-place)*speed*speed-2*damping*speed*pace)*dt/steps;
            place+=pace*dt/steps;
        }
        s[v]=pace;
        return s[name]=place;
    }

    /* What he does when nobody asks for anything. Every gap is drawn afresh,
       because a rhythm that repeats is what makes a drawing look like a machine. */
    const between=(s,a,b)=>a+(b-a)*(s.random || Math.random)();
    function awaken(s,t) {
        s.mind={blinkAt:t+between(s,.9,3.2), blinked:-9, lookAt:t+between(s,2.2,4.8), lookX:0, lookY:0,
            shiftAt:t+between(s,2.4,5), hip:between(s,-.5,.5), actAt:t+between(s,6,11), act:'', actStart:-9, depth:1};
        return s.mind;
    }
    const acts=['raise','grin','half','sigh','nod','bounce','tap','look','look'];
    function idle(s,t,watching,calm) {
        const m=s.mind || awaken(s,t);
        if (t>=m.blinkAt) {
            m.blinked=t;
            // Now and then two in a row.
            m.blinkAt=t+(between(s,0,1)<.14 ? .34 : between(s,2.1,6.6));
        }
        if (watching) {
            // A person watching something keeps still and looks at it.
            m.lookX=m.lookY=0;
            m.lookAt=Math.max(m.lookAt,t+between(s,1.2,3));
        } else if (t>=m.lookAt) {
            const away=!m.lookX && !m.lookY && !calm;
            const side=between(s,-1,1);
            m.lookX=away ? clamp(side*1.25,-.98,.98) : 0;
            m.lookY=away ? between(s,-.42,.3) : 0;
            // Most of the time he faces the reader.
            m.lookAt=t+(away ? between(s,.8,2.1) : between(s,3.2,8.5));
            if (Math.abs(m.lookX)>.5) m.blinkAt=Math.min(m.blinkAt,t+.05);
        }
        if (t>=m.shiftAt) {
            m.hip=calm ? between(s,-.3,.3) : -Math.sign(m.hip || 1)*between(s,.35,1);
            m.shiftAt=t+between(s,4.8,11);
            m.depth=between(s,.8,1.2);
        }
        if (t>=m.actAt) {
            m.act=calm ? 'sigh' : acts[Math.floor(between(s,0,acts.length-.001))];
            m.actStart=t;
            m.actAt=t+between(s,7,15);
            if (m.act==='look' && !watching) m.lookAt=Math.min(m.lookAt,t);
        }
        return m;
    }

    const mouths={curious:'m-right', uncertain:'m-left', focused:'m-rest', weighing:'m-think', surprised:'m-eh',
        pleased:'m-grin', delighted:'m-grin', inviting:'m-grin'};
    function draw(g,image,name,alpha=1) {
        const [x,y,w,h,left,top]=parts[name];
        if (alpha<=0) return;
        g.globalAlpha=alpha;
        g.drawImage(image,x,y,w,h,left,top,w,h);
        g.globalAlpha=1;
    }
    // Close an eye that has no drawn lids: stretch the skin above it.
    function lower(g,image,head,closed) {
        const [sx,sy,,,left,top]=parts[head];
        for (const [x,y] of pupils[head]) {
            g.save();
            g.beginPath();g.ellipse(left+x,top+y,11,6.2,0,0,Math.PI*2);g.clip();
            g.drawImage(image,sx+x-12,sy+y-7,24,3,left+x-12,top+y-7,24,4+7.4*closed);
            g.strokeStyle='#4a2a1f';g.lineWidth=1.3;g.globalAlpha=closed;
            g.beginPath();g.moveTo(left+x-8.5,top+y+2.4);g.quadraticCurveTo(left+x,top+y+5.2,left+x+8.5,top+y+1.9);g.stroke();
            g.restore();
        }
    }
    // Lift or lower a brow with the skin around it.
    function brow(g,image,x,y,rise) {
        const d=clamp(rise*3,-1.6,3.6);
        if (Math.abs(d)<.12) return;
        const [sx,sy,,,left,top]=parts['head-front'];
        const u=sx+x-19,v=sy+y,X=left+x-19,Y=top+y;
        g.save();
        g.beginPath();g.ellipse(left+x,Y,18,9.5,0,0,Math.PI*2);g.clip();
        g.drawImage(image,u,v-10,38,6,X,Y-10,38,6-d);
        g.drawImage(image,u,v-4,38,8,X,Y-4-d,38,8);
        g.drawImage(image,u,v+4,38,5,X,Y+4-d,38,5+d);
        g.restore();
    }
    // The eyes jump from one thing to the next, as eyes do. The neck follows.
    function eyesFor(s,x,y) {
        const held=s.eyes || '';
        const edge=held ? .24 : .36;
        const h=x<-edge ? 'left' : x>edge ? 'right' : '';
        const v=y<-edge-.08 ? 'up' : y>edge+.08 ? 'down' : '';
        return v && h ? v+'-'+h : v || h;
    }
    function headFor(s,x,y,laugh) {
        const now=s.head || 'head-front';
        if (laugh) return 'head-laugh';
        const side=now==='head-left' || now==='head-right' ? .4 : .6;
        if (Math.abs(x)>side && Math.abs(x)>=Math.abs(y)*.8) return x<0 ? 'head-left' : 'head-right';
        if (y<(now==='head-up' ? -.5 : -.74)) return 'head-up';
        if (y>(now==='head-down' ? .58 : .8)) return 'head-down';
        return 'head-front';
    }

    /* s carries the canvas, the pose, the smoothed direction of his eyes, head
       and shoulders, and the prop of an open tool. Nothing here reads the page. */
    function render(s,now,image) {
        const {g,canvas,pose}=s, still=s.still;
        const t=still ? 0 : (now-s.start)/1000;
        // The pose starts again with each performance. His breathing doesn't.
        const life=still ? 0 : (now-(s.born ??= s.start))/1000;
        const dt=still ? 0 : Math.min(.05,Math.max(0,(now-(s.drawn ?? now))/1000));
        s.drawn=now;
        const shared=window.AmrSkeleton;
        const mood=shared?.expression?.(s,dt*1000);
        const calm=window.AmrLife?.mode==='professional';
        const watching=Math.abs(s.eyeX)+Math.abs(s.eyeY)>.16 || pose!=='living' || s.contactAt!=null;
        const m=still ? {act:'',actStart:-9,blinked:-9,lookX:0,lookY:0,hip:.35,depth:1} : idle(s,life,watching,calm);
        const act=(name,start,length)=>m.act===name ? swell(life-m.actStart,start,length) : 0;

        // Deliberate performances share the same body.
        const count=pose==='count-steps' ? Math.min(3,Math.floor(t/.61)+1) : 0;
        const tally=count && !still && t<1.83 ? Math.sin(t%.61*Math.PI/.61) : 0;
        const study=pose==='squint' || pose==='follow-field';
        const narrow=study ? still ? .5 : Math.sin(Math.min(1,t/1.62)*Math.PI)*.62 : 0;
        const welcome=pose==='welcome-in' ? still ? .6 : Math.sin(Math.min(t*.48,1)*Math.PI) : 0;
        const poke=pose==='poked' && !still ? Math.sin(Math.min(1,t*1.9)*Math.PI) : 0;
        const arch=s.contactAt!=null ? Math.sin(Math.PI*Math.min(1,(now-s.contactAt)/470)) : 0;

        const x=clamp(s.eyeX+m.lookX), y=clamp(s.eyeY+m.lookY);
        // The neck starts after the eyes and overshoots a little.
        const headX=still ? 0 : spring(s,'neckX',clamp(s.headX+m.lookX*.86),dt,s.headX ? 26 : 11,.82);
        const headY=still ? 0 : spring(s,'neckY',clamp(s.headY+m.lookY*.8),dt,s.headY ? 26 : 11,.86);
        const sway=still ? m.hip : spring(s,'weight',clamp(m.hip+.55*s.bodyX),dt,2.9,.9);
        const inhale=shared?.breathing || (time=>Math.sin(1.55*time));
        const breath=still ? 0 : inhale(life)*m.depth+2.1*act('sigh',0,3.1);
        const drift=still ? 0 : Math.sin(.61*life)+.6*Math.sin(1.37*life+1.3);
        const nod=act('nod',0,.62)+.7*act('nod',.52,.5)+swell(pose==='welcome-in' && !still ? t : -1,.09,.55)+tally*.7;

        g.setTransform(1,0,0,1,0,0);
        g.clearRect(0,0,canvas.width,canvas.height);
        const zoom=canvas.height/512;
        // Beside an open tool he stands to the left of his prop.
        const aside=s.beside ? window.AmrProps.shift(s.beside)*zoom : 0;
        if (s.beside) window.AmrProps.draw(g,s.prop,s.beside);
        // The shoes never slide. The hips travel over them.
        const bounce=act('bounce',0,.52)+.6*act('bounce',.46,.5);
        const across=8.5*sway, down=1.5*Math.abs(sway)+3.4*poke+3.6*bounce-.5*breath;
        const leg=ankle-hip[1], squash=(leg-down)/leg;
        const [lx,ly,lw,lh,left,top]=parts.legs, middle=Math.round(hip[0]-left), hem=Math.round(ankle-top);
        g.setTransform(zoom,0,0,zoom,aside,0);
        g.drawImage(image,lx,ly+hem,lw,lh-hem,left,top+hem,lw,lh-hem);
        // One row of trouser cloth, slanted from its upper to its lower edge.
        const cloth=(from,width,a,b,above,below)=>{
            const slant=(below-above)/(b-a);
            g.setTransform(zoom,0,slant*zoom,squash*zoom,aside+(above-slant*a)*zoom,(ankle-squash*ankle)*zoom);
            const y=Math.round(a-top),h=Math.round(b-top)-y;
            g.drawImage(image,lx+from,ly+y,width,h+1,left+from,top+y,width,h+1);
        };
        const along=y=>across*(ankle-y)/leg;
        for (const side of [-1,1]) {
            // The leg without his weight on it bends a little at the knee.
            const bend=side*(1.1+4.2*Math.max(0,-side*sway)+3*bounce);
            const from=side<0 ? 0 : middle, width=side<0 ? middle : lw-middle;
            cloth(from,width,crotch,knee,along(crotch),along(knee)+bend);
            cloth(from,width,knee,ankle,along(knee)+bend,0);
        }
        cloth(0,lw,top,crotch,along(top),along(crotch));

        g.setTransform(zoom,0,0,zoom,aside,0);
        g.translate(hip[0]+across,hip[1]+down);
        const tilt=-.036*sway+.026*s.bodyX+.004*drift-.014*welcome;
        g.rotate(tilt);
        g.scale(1+.0058*breath,1+.0088*breath-.011*poke);
        g.translate(-hip[0],-hip[1]);
        draw(g,image,'torso');
        // The arm hangs from the shoulder. It trails the body and swings back.
        const trail=still ? 0 : spring(s,'arm',-tilt*.9-(s.weightV || 0)*.055+.03*s.bodyX+.017*breath+.16*welcome+.09*poke+.05*bounce,dt,5.4,.34);
        const hand=still ? 0 : spring(s,'hand',trail*.8-(s.armV || 0)*.07+(m.act==='tap' && life-m.actStart<1.5 ? .11*Math.sin(19*(life-m.actStart)) : 0),dt,9,.45);
        g.save();
        g.translate(...shoulder);g.rotate(clamp(trail,-.12,.2));g.translate(-shoulder[0],-shoulder[1]);
        const [ax,ay,aw,ah,al,at]=parts.arm, cuff=wrist[1]-at;
        g.save();
        g.translate(...wrist);g.rotate(clamp(hand,-.11,.13));g.translate(-wrist[0],-wrist[1]);
        g.drawImage(image,ax,ay+cuff-3,aw,ah-cuff+3,al,at+cuff-3,aw,ah-cuff+3);
        g.restore();
        g.drawImage(image,ax,ay,aw,cuff+1,al,at,aw,cuff+1);
        g.restore();

        // Head and face. The head holds level while the shoulders move.
        const laugh=mood?.name==='delighted' && s.contactAt!=null;
        const head=still ? 'head-front' : headFor(s,headX,headY,laugh);
        if (head!==(s.head || 'head-front')) {
            s.turn={from:s.head || 'head-front',at:life};
            // The raised and lowered heads are drawn towards his left.
            if (head==='head-up' || head==='head-down') s.flip=x<-.12;
            // People blink as they turn, and it hides the change of drawing.
            if (s.mind && life-s.mind.blinked>.3) s.mind.blinked=life-.05;
        }
        s.head=head;
        const turned=s.turn ? (life-s.turn.at)/.12 : 1;
        if (turned>=1) s.turn=null;
        const since=life-m.blinked;
        const blink=since<0 || since>.29 ? 0 : since<.07 ? since/.07 : since<.12 ? 1 : 1-(since-.12)/.17;
        const closed=Math.max(clamp(blink,0,1),narrow,(mood?.squint || 0)*1.1,.3*nod,head==='head-down' ? 0 : .5*poke*(t<.12));
        const rises=[mood?.left || 0,mood?.right || 0].map((lift,i)=>.62*lift+1.05*act('raise',0,.85)*(i ? .7 : 1)+
            .8*arch+1.1*poke+.55*welcome-.35*narrow*(i ? -.6 : 1)+Math.max(0,-.5*y)-.3*blink+.3*tally);

        g.translate(neck[0]+2*headX,neck[1]+.8*headY+2.6*nod+2*(mood?.dip || 0)-1.4*poke);
        g.rotate(-.5*tilt+.05*headX+.013*drift+(mood?.angle || 0)*.9-.012*nod-.03*poke+.05*(m.act==='half' ? swell(life-m.actStart,0,1.9) : 0));
        g.scale(1+.012*narrow,1+.012*narrow-.008*nod);
        g.translate(-neck[0],-neck[1]);
        const face=(name,alpha)=>{
            // Carry each drawing towards the other, so the turn has no step.
            const way=name==='head-left' ? 1 : name==='head-right' ? -1 : 0;
            const lead=(headX+way*.62)*5.2;
            g.save();
            g.translate(lead,headY*(name==='head-front' ? 2.2 : 0));
            if (s.flip && (name==='head-up' || name==='head-down')) {g.translate(2*neck[0],0);g.scale(-1,1);}
            if (alpha<1) {draw(g,image,name,alpha);g.restore();return;}
            draw(g,image,name);
            if (name==='head-front') {
                const [,,,,hx,hy]=parts[name];
                brow(g,image,165-hx,94-hy,rises[0]);
                brow(g,image,213-hx,92-hy,rises[1]);
                const mouth=poke>.35 ? 'm-surprise' : pose==='poked' && t>.5 || arch || welcome || act('grin',0,1.9)>.02 || tally ? 'm-grin' :
                    act('half',0,1.9)>.02 ? 'm-right' : narrow>.2 ? 'm-rest' : mouths[mood?.name] || 'm-smile';
                if (mouth!==s.mouth) {s.lips={from:s.mouth,at:life};s.mouth=mouth;}
                const spoken=s.lips?.from && !still ? smooth((life-s.lips.at)/.16) : 1;
                if (spoken<1) draw(g,image,s.lips.from);
                if (mouth!=='m-grin' || spoken<1) draw(g,image,mouth,spoken);
                const eyes=still ? '' : eyesFor(s,x,y);
                s.eyes=eyes;
                const lid=closed>.86 ? 'closed' : closed>.62 ? 'lid-3' : closed>.38 ? 'lid-2' : closed>.17 && !eyes ? 'lid-1' : eyes || (poke>.4 ? 'wide' : '');
                if (lid) draw(g,image,lid);
            } else if (pupils[name] && closed>.3) lower(g,image,name,closed);
            g.restore();
        };
        if (s.turn) {
            // Old under new, then new over the last of the old. The face
            // stays solid and only the outline melts.
            const u=clamp(turned,0,1);
            if (u<.5) {face(s.turn.from,1);face(head,u*2);}
            else {face(s.turn.from,2-2*u);face(head,1);}
        } else face(head,1);

        if (count) {
            g.setTransform(zoom,0,0,zoom,aside,0);
            g.lineWidth=2;g.strokeStyle='#fff5cd';g.textAlign='center';g.textBaseline='middle';g.font='bold 23px system-ui';
            for (let n=1;n<=(still ? 3 : count);n++) {
                const cx=47, cy=97+(n-1)*43-(n===count ? 3.4*tally : 0);
                g.fillStyle='#114b3e';g.beginPath();g.arc(cx,cy,18,0,Math.PI*2);g.fill();g.stroke();
                g.fillStyle='#fff1ba';g.fillText(String(n),cx,cy);
            }
        }
    }
    // A new performance continues from the way he is standing now.
    const kept=['born','drawn','mind','head','turn','flip','eyes','mouth','lips','expression',
        ...['neckX','neckY','weight','arm','hand'].flatMap(name=>[name,name+'V'])];
    function inherit(s,prior) {
        for (const name of kept) if (prior[name]!==undefined) s[name]=prior[name];
    }
    window.AmrStand=Object.freeze({sheet,render,inherit});
})();
