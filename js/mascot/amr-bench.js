/* Amr beside an open tool. The tool reports edits and results by itself; this
   covers everything in between: what the mouse rests on, a press, a choice, the
   keyboard and the quiet minutes. He uses the prop he already holds, never
   covers a field and never comments on a value. Nothing is stored. */
(() => {
    'use strict';
    const shell=document.querySelector('.app-shell'), figure=document.querySelector('.amr-page-figure');
    if (!shell || !figure || !window.AmrStage?.work || !window.AmrArt?.bench) return;
    const slider='input[type=range],[role=slider]';
    const field='select,textarea,[contenteditable=true],input:not([type=range],[type=checkbox],[type=radio],[type=button],[type=submit])';
    const control='button,a[href],summary,label,[role=button],[role=tab],[role=radio],[role=option],input[type=checkbox],input[type=radio]';
    const picture='canvas,svg,table,[role=img],[data-tool-result],[aria-live]';
    // Two answers for each kind of thing, so the same one never plays twice running.
    // While nothing happens he also just stands there like anyone at work.
    const answers={slider:['follow','test'], field:['type','close'], control:['reach','show','set'], picture:['show','point','close'],
        idle:['study','high','hands','show','shift','set','fidget','low','rest','aside','back','test','close','shift','weigh','wait','point','away'],
        // After a poor result he looks into it. Nothing he does then is cheerful.
        serious:['recheck','close','low','study','test']};
    const turns=new Map();
    const mode=() => window.AmrLife?.mode;
    const lively=() => mode()==='playful', willing=() => lively() || mode()==='balanced';
    let last=-Infinity, busyUntil=0, lastSeen, idleTimer, dwell, target;

    const resting=() => {
        const pose=window.AmrPose?.current?.pose || '';
        // A section page has a prop of its own, without an open tool.
        return shell.dataset.toolOpen==='true' || !pose.startsWith('tool-') ? window.AmrArt.host(pose) : '';
    };
    function play(kind,urgent=false) {
        const id=resting(), clip=id && window.AmrArt.bench(id,kind);
        if (!clip || performance.now()<busyUntil || !window.AmrStage.work(clip.pose,clip.duration,urgent)) return false;
        last=performance.now()+clip.duration;
        return true;
    }
    function answer(group,urgent) {
        const list=answers[group], turn=turns.get(group) || 0;
        if (!play(list[turn%list.length],urgent)) return false;
        turns.set(group,turn+1);
        return true;
    }
    const kindOf=node => node.matches(slider) ? 'slider' : node.matches(field) ? 'field' : node.matches(control) ? 'control' : 'picture';
    function find(node) {
        const el=node?.closest?.([slider,field,control].join()) || node?.closest?.(picture);
        if (!el || !el.closest('#app-content,.tool-overlay,.tool-flow-frame') || el.closest('#amr-page-companion,dialog,[inert]')) return null;
        // A small icon in a sentence is not a picture.
        return kindOf(el)==='picture' && el.getBoundingClientRect().height<70 ? null : el;
    }

    // Resting the mouse is interest. Passing over is not.
    function leave() { clearTimeout(dwell); target=null; }
    document.addEventListener('pointerover',event=>{
        if (event.pointerType!=='mouse' || event.buttons || !willing() || !resting()) return;
        const el=find(event.target);
        if (el===target) return;
        leave();
        if (!el) return;
        target=el;
        dwell=setTimeout(function show() {
            if (target!==el || !el.isConnected || el===lastSeen && performance.now()-last<9000) return;
            const wait=last+900-performance.now();
            if (wait>0) { dwell=setTimeout(show,wait+40); return; }
            if (answer(kindOf(el))) lastSeen=el;
        },230);
    },{passive:true,capture:true});
    document.documentElement.addEventListener('pointerleave',leave);
    // The visitor holds the mouse over Amr himself: he lifts the prop to show it.
    figure.addEventListener('pointerenter',event=>{
        if (event.pointerType==='mouse' && willing() && performance.now()-last>1500) play('show');
    });

    // A press is answered at once. If the tool then reports an edit or a
    // result, that report takes over from this short gesture.
    let presses=[], pressed, taps=0;
    document.addEventListener('click',event=>{
        if (!willing() || !resting()) return;
        const el=find(event.target);
        if (!el || kindOf(el)!=='control') return;
        clearTimeout(dwell);
        lastSeen=el;
        const now=performance.now();
        presses=pressed===el ? presses.filter(at=>now-at<1700) : [];
        pressed=el;
        presses.push(now);
        const again=presses.length>=4;
        if (again) presses=[];
        // Wait until pointerdown and the tool's own handler are done.
        setTimeout(()=>{
            if (again && lively()) {
                const length=window.AmrArt.preview('knock-glass')?.duration || 3200;
                if (window.AmrStage.work('knock-glass',length,true)) last=busyUntil=performance.now()+length;
            } else if (play(taps%2 ? 'tap' : 'press',true)) taps++;
        },70);
    },{passive:true});
    document.addEventListener('focusin',event=>{
        if (!willing() || !resting() || !event.target.matches?.(':focus-visible')) return;
        const el=find(event.target);
        if (!el || el===target) return;
        clearTimeout(dwell);
        dwell=setTimeout(()=>{ if (document.activeElement===el && performance.now()>last+700 && answer(kindOf(el))) lastSeen=el; },260);
    },{passive:true,capture:true});

    // Nobody works for a minute without moving. The gaps are never the same.
    // Once a result has been shown he goes back to his prop sooner.
    function wait(soon) {
        clearTimeout(idleTimer);
        if (!lively() || !resting() || document.hidden) return;
        idleTimer=setTimeout(()=>{
            if (performance.now()-last>4500) answer(window.AmrLife.cautious() ? 'serious' : 'idle');
            wait();
        },soon===true ? 1400+1400*Math.random() : 3800+5600*Math.random());
    }
    // The drawings he needs to answer at once: a press, a slider, typing.
    const ready=new Set();
    function prepare(id) {
        const place=document.querySelector('.tool-overlay,#app-content') || document;
        for (const kind of ['press',place.querySelector(slider) && 'follow',place.querySelector(field) && 'type']) {
            const clip=kind && !ready.has(kind) && window.AmrArt.bench(id,kind);
            if (clip) { ready.add(kind); window.AmrArt.warm?.(clip.pose,{complete:true}); }
        }
    }
    const introduced=new Set();
    let introduction, shown=false;
    window.addEventListener('amr-pose-change',()=>{
        const id=resting();
        clearTimeout(introduction);
        wait(shown);
        shown=window.AmrPose?.current?.pose==='tool-result';
        if (!id || introduced.has(id) || !willing()) return;
        // On the first visit he shows what the tool is about.
        introduction=setTimeout(()=>{
            if (resting()!==id) return;
            if (play('show')) introduced.add(id);
            prepare(id);
        },1300);
    });
    window.addEventListener('amr-mode-change',wait);
    document.addEventListener('visibilitychange',()=>{ leave(); wait(); });
    for (const type of ['pointerdown','input','keydown']) document.addEventListener(type,wait,{passive:true,capture:true});
    wait();
})();
