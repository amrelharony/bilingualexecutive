/* Join two drawings of Amr into one movement. Each clip is a row of finished
   illustrations, and a hard cut between them is what makes him look like a
   puppet. The old drawing melts away under the new one, and the new one starts
   with its head where the old head was, then settles over its own shoes. */
(() => {
    'use strict';
    const W=192, H=256, sole=246, probe=[48,64];
    const states=new WeakMap();
    // Steps already flow into each other, and blending would double his legs.
    const gait=/^(?:walk|set-off|run|circle-spin)/, hanging=/^(?:light-|steady-|strong-)?(?:lifted|held|drag-|swing-|dangle-|fly-|fall|touch-down|jump|hop)/;
    let sample;
    const able=() => typeof Element==='function' && !!Element.prototype.animate &&
        typeof KeyframeEffect==='function' && 'composite' in KeyframeEffect.prototype;
    const supported=able();

    const layers=sprite=>[...sprite.children].filter(node=>node.localName==='canvas' &&
        !node.classList.contains('amr-ghost') && !node.classList.contains('amr-look') && node.width*4===node.height*3);
    const mirrored=sprite=>sprite.style.scale.startsWith('-') || sprite.style.transform.includes('scaleX(-1)');
    // How far a cut still has to settle, from 1 to 0 with a slight overshoot.
    const settle=p=>p>=1 ? 0 : Math.exp(-5*p)*(Math.cos(4*p)+1.25*Math.sin(4*p));

    function compose(nodes,canvas,flip) {
        const g=canvas.getContext('2d',{willReadFrequently:canvas.width<W});
        g.setTransform(1,0,0,1,0,0);
        g.clearRect(0,0,canvas.width,canvas.height);
        if (flip) g.setTransform(-1,0,0,1,canvas.width,0);
        for (const node of nodes) g.drawImage(node,0,0,canvas.width,canvas.height);
        return g;
    }
    // His hair is the highest dark, colourless patch. Return its centre and top
    // in stage units, or nothing when a prop or a hat covers it.
    function crown(nodes) {
        const [w,h]=probe;
        if (!sample) {
            sample=document.createElement('canvas');
            [sample.width,sample.height]=probe;
        }
        const {data}=compose(nodes,sample).getImageData(0,0,w,h);
        const dark=(x,y)=>{
            const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];
            return data[i+3]>180 && Math.max(r,g,b)<84 && Math.max(r,g,b)-Math.min(r,g,b)<30;
        };
        for (let y=0;y<h*.6;y++) {
            let run=0, end=0;
            for (let x=0,now=0;x<w;x++) {
                now=dark(x,y) ? now+1 : 0;
                if (now>run) {run=now;end=x;}
            }
            if (run<4) continue;
            const middle=end-run/2;
            let sum=0, count=0;
            for (let v=y;v<Math.min(h,y+5);v++) for (let x=Math.max(0,Math.round(middle-11));x<Math.min(w,middle+11);x++) {
                if (dark(x,v)) {sum+=x+.5;count++;}
            }
            return count<18 ? null : {x:sum/count*W/w, y:y*H/h};
        }
        return null;
    }

    // Call before anything of the old drawing is removed or painted over.
    function before(sprite) {
        if (!supported || document.hidden || !sprite.isConnected || sprite.clientHeight<44) return null;
        const nodes=layers(sprite);
        if (!nodes.length) return null;
        let state=states.get(sprite);
        if (!state) {
            state={ghost:document.createElement('canvas'),runs:[]};
            state.ghost.className='amr-ghost';
            state.ghost.setAttribute('aria-hidden','true');
            state.ghost.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1';
            states.set(sprite,state);
        }
        const detail=sprite.clientHeight*Math.min(2,window.devicePixelRatio || 1)>300 ? 2 : 1;
        if (state.ghost.width!==W*detail) {state.ghost.width=W*detail;state.ghost.height=H*detail;}
        compose(nodes,state.ghost);
        const left=state.cut ? settle((performance.now()-state.cut.at)/state.cut.length) : 0;
        return {state, mirror:state.mirror ?? mirrored(sprite), head:crown(nodes), pose:state.pose,
            slant:left*(state.cut?.slant || 0), stretch:1+left*((state.cut?.stretch || 1)-1)};
    }
    function stop(state) {
        for (const run of state.runs) run.cancel();
        state.runs.length=0;
        state.cut=null;
        state.ghost.remove();
    }
    // Call once the new drawing is on the canvas. beat is how long it stays.
    function after(sprite,old,beat=400) {
        const pose=sprite.dataset.pose || '';
        // Finished drawings without joints of their own still breathe.
        sprite.toggleAttribute('data-breathes',!sprite.dataset.skeleton && !sprite.dataset.rig && !gait.test(pose) && !hanging.test(pose));
        if (!old) return;
        const {state}=old, flip=mirrored(sprite);
        stop(state);
        state.pose=pose;state.mirror=flip;
        const nodes=layers(sprite);
        if (!nodes.length || gait.test(pose) && gait.test(old.pose || '') || beat<90) return;
        const head=crown(nodes);
        let slant=0, stretch=1, joined=false;
        if (head && old.head && !hanging.test(pose) && !hanging.test(old.pose || '')) {
            const at=(point,turned)=>turned ? W-point.x : point.x;
            // Where the old head is on screen, including an unfinished settle.
            const height=(sole-old.head.y)*old.stretch, x=at(old.head,old.mirror)-old.slant*height;
            const dx=x-at(head,flip), k=height/(sole-head.y);
            // A larger change is a new place, such as a seat. Don't stretch him to it.
            // A prop beside him would lean along, so there the limit is lower.
            if (Math.abs(dx)<(sprite.hasAttribute?.('data-prop') ? 14 : 36) && k>.86 && k<1.16) {stretch=k;slant=-dx/height;joined=true;}
        }
        const box=getComputedStyle(sprite).transformOrigin.split(' ')[1];
        const pivot=(sole/H-parseFloat(box)/sprite.offsetHeight)*100 || 0;
        const about=(a,d)=>'translateY('+pivot.toFixed(2)+'%) matrix(1,0,'+a.toFixed(4)+','+d.toFixed(4)+',0,0) translateY('+(-pivot).toFixed(2)+'%)';
        const side=flip ? -1 : 1, length=Math.min(330,Math.max(150,beat*1.15));
        if (Math.abs(slant)>.002 || Math.abs(stretch-1)>.002) {
            const frames=Array.from({length:13},(_,i)=>{
                const left=settle(i/12), d=1+left*(stretch-1);
                return {transform:about(side*left*slant*d,d)};
            });
            state.runs.push(sprite.animate(frames,{duration:length,composite:'add'}));
            state.cut={slant,stretch,length,at:performance.now()};
        }
        // The old drawing rides along, so both faces stay on top of each other.
        if (flip!==old.mirror) {
            const copy=document.createElement('canvas');
            copy.width=state.ghost.width;copy.height=state.ghost.height;
            compose([state.ghost],copy);
            compose([copy],state.ghost,true);
        }
        state.ghost.style.transformOrigin='50% '+(sole/H*100)+'%';
        state.ghost.style.transform='matrix(1,0,'+(side*(old.slant-slant)*old.stretch).toFixed(4)+','+(old.stretch/stretch).toFixed(4)+',0,0)';
        sprite.style.isolation='isolate';
        sprite.prepend(state.ghost);
        // Two faces must not show at once. The new one is there within three
        // screen refreshes, and only the outline of the old one melts away.
        // In the air his legs swing far, and two pairs of them would show.
        const quick=beat<170 || hanging.test(pose), melt=quick || !joined ? 85 : 170;
        for (const node of nodes) state.runs.push(node.animate([{opacity:0},{opacity:1}],{duration:quick ? 35 : 50,easing:'ease-out'}));
        const fade=state.ghost.animate([{opacity:1},{opacity:1,offset:.4},{opacity:0}],{duration:melt,fill:'forwards'});
        state.runs.push(fade);
        fade.onfinish=()=>state.ghost.remove();
    }
    function clear(sprite) {
        const state=states.get(sprite);
        if (state) stop(state);
        sprite.removeAttribute('data-breathes');
    }
    // Nobody holds a pose for exactly the same time twice. Short contacts and
    // steps keep their measured length.
    const vary=ms=>ms<240 ? ms : ms*(.9+.24*Math.random());
    window.AmrFlow=Object.freeze({before,after,clear,vary,settle});
})();
