// Joint-space animation and transparent vector sprites shared by both books.
// The detector owns recognition only. No sensor readings are kept in artwork.
(() => {
    'use strict';
    const tracks = {};
    function track(id,sheet,frames,timing,still,mirror=false) {
        tracks['gyro-'+id] = {file:'amr-motion-'+sheet,frames,timing,still,mirror,
            duration:timing.reduce((a,b)=>a+b,0)};
    }
    // Use the same illustrated side for both directions. Mirror the whole
    // stage, including the contact point, eyes and the handedness of the dial.
    for (const side of ['left','right']) {
        // Face the target directly. Skip the reverse glance and highly
        // arched brow, and blink only once while opening the hands.
        track('turn-'+side,'attention','04240',[95,205,705,205,190],2,side==='right');
        track('sweep-'+side,'poke','123457',[135,185,465,115,400,185],3,side==='left');
    }
    track('pitch-forward','eyes-down','0162610',[100,125,290,270,320,125,155],6);
    track('pitch-back','eyes-up','014656410',[75,100,155,195,270,230,170,120,125],5);
    // Catch the turn with both hands, take one short step, then settle
    // back on both feet while the hands are still raised.
    track('twist','startle','06234267',[85,150,315,165,155,305,145,165],3);
    function motion(pose,beat,u) {
        const t=tracks[pose];
        if (!t) return;
        const elapsed=t.timing.slice(0,beat).reduce((a,b)=>a+b,0)+u*t.timing[beat];
        const progress=elapsed/t.duration;
        const lift=Math.sin(Math.PI*progress)**2;
        const sway=Math.sin(2*Math.PI*progress)*lift;
        const wheel=pose.startsWith('gyro-turn'), gust=pose.startsWith('gyro-sweep');
        const dive=pose==='gyro-pitch-forward', pitch=dive || pose==='gyro-pitch-back';
        const turn=wheel ? -1 : gust ? 1 : pitch ? 0 : Math.cos(2*Math.PI*progress);
        const glance=pitch ? (dive ? 1 : -1) : 0;
        const effort=progress<.25?'attentive':progress>.72?'relieved':wheel?'curious':
            pitch?'focused':gust?'delighted':'surprised';
        return {mood:effort,gyro:true,progress,icon:wheel?'compass':gust?'wind':pitch?'plane':'pinwheel',
            gazeX:turn*.76*lift,gazeY:glance*.81*lift,lift:.6*lift,
            dip:(glance*2.7+.7)*lift,turn:.045*turn*lift+.028*sway,
            weight:turn*2.1*lift+1.25*sway,knees:(pitch?1.2:2.35)*lift,
            heel:.085*lift,freeSide:turn<0?0:1,
            palms:(gust || !pitch && !wheel) ? .16*sway : .065*sway,
            spread:(gust || !pitch && !wheel) ? lift : 0};
    }
    // Keep the head and torso clear. The sprites turn with the body,
    // travelling through the transparent margin of the 192 x 256 artwork.
    const paths=new Map();
    function draw(g,scale,m,pose) {
        const u=m.progress;
        if (u<=0 || u>=1 || typeof Path2D!=='function') return;
        const ease=Math.sin(Math.PI*u);
        const size=.72+.28*ease;
        const teal='#69ebd2', gold='#ffbf46', dark='#153b40', ivory='#fff5d1';
        function path(d,fill,stroke=dark,w=2.75) {
            if (!paths.has(d)) paths.set(d,new Path2D(d));
            const p=paths.get(d);
            if (fill) {g.fillStyle=fill;g.fill(p);}
            if (stroke) {g.strokeStyle=stroke;g.lineWidth=w;g.stroke(p);}
        }
        function place(x,y,angle) {
            g.setTransform(scale*size,0,0,scale*size,scale*x,scale*y);
            g.rotate(angle);
        }
        g.save();
        g.lineCap='round';g.lineJoin='round';g.globalAlpha=Math.min(1,ease*3);
        if (m.icon==='compass') {
            // The curious drawing tilts its forehead toward this edge.
            // Keep the needle in the empty space beside the lapel.
            place(23,111-9*ease,0);
            g.scale(.90,.90);
            path('M0 -19A19 19 0 1 1 0 19A19 19 0 1 1 0 -19',ivory);
            path('M0 -17V-14M0 14V17M14 0H17M-17 0H-14',null,dark,2.5);
            g.rotate(-1.2*ease+.12*Math.sin(4*Math.PI*u));
            path('M0 -15L7 0L0 15L-7 0Z',teal,dark,2);
            path('M0 -15L7 0H-7Z',gold,dark,2);
        } else if (m.icon==='wind') {
            place(153+12*u,52-25*ease,-.23*ease);
            const stream='M-18 -4H6C23 -4 13 -23 4 -13M-10 6H11Q22 12 11 16';
            path(stream,null,dark,8);
            path(stream,null,teal,4.5);
        } else if (m.icon==='plane') {
            const dive=pose==='gyro-pitch-forward';
            place(159+10*u,dive?83+89*u:94-72*u,dive?1.52:-.62);
            path('M-19 -12L20 -5L-8 14L-7 4Z',ivory);
            path('M-8 14L-7 4L20 -5Z',gold,dark,2);
            path('M-7 4L-17 7L-10 0L20 -5Z',teal,dark,2);
        } else {
            place(156,42-12*ease,5.1*u);
            for (let k=0;k<4;k++) {
                path('M0 0Q-20 -6 -8 -19L4 -8Z',k%2?gold:teal);
                g.rotate(Math.PI/2);
            }
            path('M-4 0A4 4 0 1 0 4 0A4 4 0 1 0 -4 0',ivory);
        }
        g.restore();
    }
    // Resolve a sensor only for the visible page figure, never another
    // instance (chat, settings preview, gallery). No per-event DOM writes.
    const sensors=new WeakMap();
    function connect(figure,sensor) {
        if (sensor) sensors.set(figure,sensor);
        else sensors.delete(figure);
    }
    const limit=value=>Math.min(1,Math.max(-1,value));
    function follow(figure,now,sign=1) {
        const gyro=sensors.get(figure);
        const signal=gyro?.read(now);
        if (!signal) {
            if (gyro) delete gyro.joints;
            return;
        }
        const q=gyro.joints ||= {time:now-16};
        const dt=Math.min(85,Math.max(0,now-q.time));
        q.time=now;
        function damp(key,target,tau) {
            const before=q[key] || 0;
            return q[key]=before+(target-before)*(1-Math.exp(-dt/tau));
        }
        // Look toward the turn first. Shoulders catch up, then the weight
        // settles through the knees. The loose wrist trails the elbow.
        const {x,y,z,vx,vy,vz}=signal;
        const across=limit(x+.34*z), pace=limit(vx+.34*vz);
        const gazeX=sign*damp('eyeX',limit(1.25*across+.52*pace),30);
        const gazeY=damp('eyeY',limit(1.32*y+.54*vy),31);
        const neckX=sign*damp('neckX',limit(across+.27*pace),82);
        const neckY=damp('neckY',limit(y+.30*vy),95);
        const roll=sign*damp('roll',limit(z+.26*vz),104);
        const chest=sign*damp('chest',limit(.72*x+.68*z+.17*pace),124);
        const weight=sign*damp('weight',limit(.7*x+.81*z),172);
        const shift=damp('shift',y,145);
        const arm=sign*damp('arm',limit(.64*x+.73*z+.35*pace),118);
        const hand=sign*damp('hand',limit(.7*x+.72*z),183);
        const opening=damp('open',Math.min(1,Math.hypot(x,y,z)+.14*Math.hypot(vx,vy,vz)),108);
        const effort=Math.min(1,Math.hypot(gazeX,gazeY,roll));
        if (effort+opening<.015) return;
        return {balance:true,gazeX,gazeY,neckX,neckY,roll,chest,arm,hand,shift,opening,
            // A diagonal is one weight transfer. Adding two crouches here
            // shortens the painted shins when both axes are near the limit.
            weight:4.2*weight,knees:Math.min(3.8,Math.hypot(2.35*weight,2.8*Math.max(0,shift))+.35*opening),
            // A reading tilt transfers weight through the knees. Only an
            // authored gesture in motion() above may roll the free heel.
            heel:0,
            palms:.19*opening,spread:1.06*opening,
            mood:neckY>.31?'focused':neckY<-.31?'delighted':Math.abs(roll)>.35?'surprised':'curious',
            lift:.58*effort-.54*neckY,turn:.116*roll-.045*neckX,
            dip:neckY>0?3.85*neckY:1.65*neckY,smile:opening*(.72-.32*neckY)};
    }
    window.AmrGyroArt=Object.freeze({tracks,motion,draw,connect,follow});
})();
