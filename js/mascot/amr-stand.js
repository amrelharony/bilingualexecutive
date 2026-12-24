/* Amr standing at rest, drawn from his reference portrait. The trousers,
   jacket, free arm and head are separate pictures, so he can breathe, shift
   his weight, look around and blink. Every head brings its own neck. */
(() => {
    'use strict';
    // Everything is measured on a 384 × 512 stage with the soles at 491.
    // [x, y, width, height] in the sheet, then the top left corner on stage.
    const sheet='assets/companion/motion/stand.webp?v=figure-6';
    const parts={
        torso:[2,2,170,189,107.39,150.36],
        legs:[190,2,146,224,114.7,270.24],
        arm:[350,2,44,150,107.39,211.77],
        // Each head has its own neck, so a turn never leaves a gap at the collar.
        'front':[2,232,115,173,129,24], 'left-1':[121,232,114,173,133,24], 'left-2':[239,232,112,173,134,24],
        'left-3':[355,232,125,173,127,24], 'left-4':[484,232,128,173,127,24], 'right-1':[616,232,115,176,131,20],
        'right-2':[735,232,113,176,130,20], 'right-3':[852,232,126,175,123,22], 'right-4':[2,426,126,175,126,21],
        'up-1':[132,426,115,175,131,21], 'up-2':[251,426,115,173,132,23], 'down-1':[370,426,113,173,130,24],
        'down-2':[487,426,113,171,131,26], 'down-left-1':[604,426,115,174,121,22],
        'down-left-2':[723,426,117,177,120,21], 'down-right-1':[844,426,111,174,131,22],
        'down-right-2':[2,620,118,175,144,20], 'pleased':[124,620,114,173,131,23], 'grin':[242,620,114,179,132,17],
        'laugh':[360,620,112,173,121,23], 'worry':[476,620,116,171,120,25], 'surprise':[596,620,114,171,129,26],
        'curious':[714,620,120,179,115,19], 'brows':[838,620,113,180,125,17], 'weigh':[2,814,115,173,130,25],
        'proud':[121,814,113,173,126,23], 'content':[238,814,115,170,131,26],
        'up-left-1':[357,814,114,168,127,29], 'up-left-2':[475,814,113,167,131,30],
        'up-left-3':[592,814,117,168,131,29], 'up-left-4':[713,814,123,168,126,29],
        'up-left-5':[840,814,127,168,123,29], 'up-right-1':[2,1008,114,165,128,31],
        'up-right-2':[120,1008,115,166,126,31], 'up-right-3':[239,1008,118,166,125,30],
        'up-right-4':[361,1008,123,166,124,30], 'up-right-5':[488,1008,127,166,120,30]
    };
    const neck=[191.5,187], hip=[192.2,299.7], crotch=336, knee=380, ankle=447, shoulder=[131,216], wrist=[125,303];
    // Pupils on each head that can blink, from its own corner.
    const pupils={
        front:[[40,76],[83,75]], 'left-1':[[33,78],[80,77]], 'left-2':[[16,77],[61,77]], 'left-3':[[16,72],[51,77]],
        'left-4':[[16,72],[50,75]], 'right-1':[[40,80],[86,79]], 'right-2':[[54,80],[97,79]], 'right-3':[[74,78],[112,74]],
        'right-4':[[76,79],[113,74]], 'up-1':[[38,68],[84,68]], 'up-2':[[37,64],[82,64]], pleased:[[39,75],[84,74]],
        grin:[[36,80],[81,79]], worry:[[43,80],[86,71]], surprise:[[40,75],[82,74]], curious:[[41,91],[86,82]],
        brows:[[39,81],[83,78]], weigh:[[39,69],[81,68]], proud:[[37,68],[81,67]],
        'up-left-1':[[31,68],[73,69]], 'up-left-2':[[18,66],[60,68]], 'up-left-3':[[17,67],[57,70]], 'up-left-4':[[19,63],[55,67]],
        'up-left-5':[[20,57],[57,62]], 'up-right-1':[[37,69],[81,67]], 'up-right-2':[[53,67],[92,64]], 'up-right-3':[[62,68],[98,63]],
        'up-right-4':[[67,67],[102,60]], 'up-right-5':[[70,62],[103,54]]
    };
    const clamp=(n,low=-1,high=1)=>Math.min(high,Math.max(low,n));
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

    const faces={curious:'curious', uncertain:'worry', weighing:'weigh', surprised:'surprise', pleased:'pleased',
        delighted:'grin', inviting:'pleased'};
    function draw(g,image,name,alpha=1) {
        const [x,y,w,h,left,top]=parts[name];
        if (alpha<=0) return;
        g.globalAlpha=alpha;
        g.drawImage(image,x,y,w,h,left,top,w,h);
        g.globalAlpha=1;
    }
    // Close his eyes: stretch the skin above them.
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
    // His eyes reach a thing first. Then the head turns through every drawing on
    // the way, and stays with one until he has clearly moved on to the next.
    function headFor(s,x,y,headX,headY) {
        const [way='',aside='']=/^(left|right|up|down)(-(?:left|right))?-\d$/.exec(s.head || '')?.slice(1) || [];
        const now=+(s.head || '').slice(-1) || 0;
        const step=(value,own,...edges)=>edges.filter((edge,i)=>value>edge-(own && now>i+1 ? .07 : 0)).length+1;
        const side=headX<0 ? 'left' : 'right', turn=Math.abs(headX), bow=Math.abs(headY), high=headY<0 ? 'up' : 'down';
        // Overhead he turns through five drawings a side, so nothing jumps.
        const over=way==='up' && aside==='-'+side;
        if (high==='up' && bow>.34 && turn>(over ? .06 : .1)) return 'up-'+side+'-'+step(turn,over,.24,.4,.58,.78);
        if (bow>.34 && turn>.3) return high+'-'+side+'-'+step(Math.max(turn,bow),way===high && aside==='-'+side,.66);
        if (turn>.3 && turn>=bow*.8) return side+'-'+step(turn,way===side && !aside,.3,.56,.8);
        if (bow>.3) return high+'-'+step(bow,way===high && !aside,.7);
        if (Math.abs(x)>.24) return (x<0 ? 'left' : 'right')+'-1';
        if (Math.abs(y)>.34) return (y<0 ? 'up' : 'down')+'-1';
        return '';
    }
    const angle={2:.43,3:.68,4:.92};
    // From the chat beside him he glances at the reader or a little further into
    // the chat. He never turns his back on it.
    const glance=([homeX,homeY],lookX,lookY)=>homeX ?
        [lookX*homeX<0 ? -homeX : .25*Math.sign(lookX),Math.max(0,lookY)] : [.6*lookX,lookX ? -homeY : 0];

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
        // Beside a chat, looking at it is where he rests.
        const [homeX,homeY]=s.home || [0,0];
        const watching=Math.abs(s.eyeX-homeX)+Math.abs(s.eyeY-homeY)>.16 || pose!=='living' || s.contactAt!=null;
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

        const [glanceX,glanceY]=s.home ? glance(s.home,m.lookX,m.lookY) : [m.lookX,m.lookY];
        const x=clamp(s.eyeX+glanceX), y=clamp(s.eyeY+glanceY);
        // The neck starts after the eyes and overshoots a little.
        const headX=still ? s.headX : spring(s,'neckX',clamp(s.headX+glanceX*.86),dt,s.headX ? 26 : 11,.82);
        const headY=still ? s.headY : spring(s,'neckY',clamp(s.headY+glanceY*.8),dt,s.headY ? 26 : 11,.86);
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

        // Head and neck. The head holds level while the shoulders move.
        const since=life-m.blinked;
        const blink=since<0 || since>.29 ? 0 : since<.07 ? since/.07 : since<.12 ? 1 : 1-(since-.12)/.17;
        const closed=Math.max(clamp(blink,0,1),narrow,(mood?.squint || 0)*1.1,.3*nod);
        const feeling=mood?.name==='delighted' && s.contactAt!=null ? 'laugh' : poke>.35 ? 'surprise' :
            welcome>.2 ? 'grin' : pose==='poked' && t>.5 || arch>.1 || act('grin',0,1.9)>.25 ? 'pleased' :
            act('raise',0,.85)>.3 ? 'brows' : act('half',0,1.9)>.3 ? 'content' : act('sigh',0,3.1)>.45 ? 'proud' : faces[mood?.name] || '';
        const head=still ? (s.look || s.home) && headFor(s,x,y,s.headX,s.headY) || 'front' : headFor(s,x,y,headX,headY) || (nod>.5 ? 'down-1' : feeling || 'front');
        if (head!==(s.head || 'front')) {
            const stem=name=>name.replace(/-\d$/,'');
            const next=stem(head)===stem(s.head || 'front') || /-1$/.test(head) || head==='front' || /^up/.test(head) && /^up/.test(s.head);
            // A picture that stays still shows where he looks at once.
            if (!still) s.turn={from:s.head || 'front',at:life,length:next ? .085 : .14};
            // People blink as they look far away or change their expression.
            if (!next && s.mind && life-s.mind.blinked>.6) s.mind.blinked=life-.05;
        }
        s.head=head;
        const turned=s.turn ? (life-s.turn.at)/s.turn.length : 1;
        if (turned>=1) s.turn=null;

        g.translate(neck[0]+.5*headX,neck[1]+.5*headY+1.3*nod+1.2*(mood?.dip || 0)-poke);
        g.rotate(-.5*tilt+.018*headX+.01*drift+(mood?.angle || 0)*.5-.01*nod-.02*poke+.03*(m.act==='half' ? swell(life-m.actStart,0,1.9) : 0));
        g.scale(1+.012*narrow,1+.012*narrow-.006*nod);
        g.translate(-neck[0],-neck[1]);
        const face=(name,alpha)=>{
            // Carry each drawing towards the next, so the turn has no step.
            const way=/^left/.test(name) ? -1 : /^right/.test(name) ? 1 : 0;
            const lead=way && angle[name.slice(-1)] ? (headX-way*angle[name.slice(-1)])*4.5 : 0;
            g.save();
            g.translate(lead,0);
            draw(g,image,name,alpha);
            if (alpha===1 && pupils[name] && closed>.2) lower(g,image,name,closed);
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
    const kept=['born','drawn','mind','head','turn','expression',
        ...['neckX','neckY','weight','arm','hand'].flatMap(name=>[name,name+'V'])];
    function inherit(s,prior) {
        for (const name of kept) if (prior[name]!==undefined) s[name]=prior[name];
    }
    window.AmrStand=Object.freeze({sheet,render,inherit});
})();
