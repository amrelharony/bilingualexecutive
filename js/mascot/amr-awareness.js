/* Only remember Amr's state, never pointer samples, input contents or questions.
   Transient DOM cues are discarded on blur, a route change or a real result. */
(() => {
    'use strict';
    const actor=document.querySelector('.amr-page-figure');
    if (!actor || !window.AmrCharacter) return;
    const storage=window.safeStorage, key='amr-character-v5';
    const stage=window.AmrStage, life=window.AmrLife;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const allowed=()=> !reduced.matches && ['balanced','playful'].includes(life.mode) && stage.eligible();
    const time=()=>window.AmrPose?.scenes?.find(s=>s.kind==='time')?.pose?.slice(5);
    const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',month:'2-digit',day:'2-digit',year:'numeric'}).format(new Date());
    const routines={
        dawn:['stretch','straighten','fix-hair','clock-in'],
        morning:[window.AmrStudio?'arrive-work':'clock-in','coffee-break','retrieve-folder','check-math','report-ready'],
        midday:['incoming-call','lunch-break','polish','listen-close'],
        afternoon:['tea','read-chart','remote-present','present','report-ready'],
        sunset:['pack-report','pack-up','head-home','mirror-talk'],
        evening:['pack-up','mirror','little-book','save-place','chess-match'],
        night:['little-book','save-place','spreadsheet-nap','sleepy']
    };
    const extras=['incoming-call','paper-storm','chess-match','miniature-bank','technical-debt','shred-process',
        'signed-copy','trophy-selfie','spreadsheet-nap','mirror-talk','polish','drop-pen','mirror','selfie',
        'little-book','present','fix-hair','late','side-rest','report-ready','catch-papers','check-math'];
    const read=()=>storage?.getJSON(key)||{};
    const initial=read();
    const fresh=initial.at<=Date.now() && Date.now()-initial.at<45*60000;
    let mood=fresh && window.AmrCharacter.moods.includes(initial.mood)?initial.mood:'relaxed';
    let routine=initial.day===today() && initial.period===time() && Number.isInteger(initial.step)?initial.step:0;
    let period=initial.period, day=initial.day, moodUntil=0, moodTimer, moodPriority=0, count=0, pending;
    actor.dataset.mood=mood;
    const save=()=>storage?.setJSON(key,{at:Date.now(),day,period,step:routine,mood});
    function feel(next,priority=1,duration=7000) {
        if (life.mode==='quiet' || document.hidden || !window.AmrCharacter.moods.includes(next)) return;
        if (moodUntil>Date.now() && priority<moodPriority) return;
        clearTimeout(moodTimer);
        moodUntil=Date.now()+duration;
        moodPriority=priority;
        if (mood!==next) {
            mood=next; actor.dataset.mood=next;
            save();
        }
        if (next!=='relaxed') moodTimer=setTimeout(()=>feel('relaxed',0),duration+180);
    }
    function reset() {
        moodUntil=0; moodPriority=0; mood=actor.dataset.mood='relaxed';
        storage?.remove(key); clearTimeout(moodTimer); clearTimeout(pending);
    }
    window.addEventListener('amr-sync-scope-change',reset);
    function phrase() { return 'feel-'+mood+'-'+(1+count++%4); }
    const choose=(list,recent)=> {
        const fresh=list.filter(id=>!recent.includes(id));
        return fresh[Math.floor(Math.random()*fresh.length)];
    };
    function surprise(recent=[]) {
        const bank=window.AmrBank?.state?.();
        const familiar=window.AmrOffice?.collectionSize>=6 || bank?.level>=2;
        const repertoire=familiar && life.mode==='playful' ? extras.concat(['inside-laptop','filing-day','make-chair','remote-present']) : extras;
        return choose(repertoire,recent);
    }
    function next(options,explore,recent) {
        if (explore) return mood!=='relaxed' && Math.random()<.55 ? phrase() : surprise(recent);
        const now=time();
        if (now!==period || day!==today()) {
            period=now;day=today();
            routine=day===initial.day && period===initial.period && Number.isInteger(initial.step)?initial.step:0;
        }
        const special=options.filter(id=>!recent.includes(id) && /^(encore-holiday|iftar-|offer-dates|gift-envelope|summer-jacket|cool-lemonade|make-umbrella|dry-umbrella|catch-|warm-hands)/.test(id));
        if (special.length) return special[0];
        const list=routines[now] || [];
        if (routine<list.length && !options.includes('iftar-clock')) return list[routine];
        return options.find(p=>!recent.includes(p)) || choose(options,recent);
    }
    function played(pose) {
        if (routines[period]?.[routine]===pose) {routine++;save();}
        if (['sleepy','spreadsheet-nap','doze'].includes(pose)) feel('sleepy',2);
        if (['graduate','graduate-ten','climb-progress','chapter-done','progress-chart','five-tools'].includes(pose)) feel('proud',3,38000);
        if (['hint','reassure','quiz-review'].includes(pose)) feel('encouraging',3);
        if (extras.includes(pose)) feel('playful');
        window.AmrOffice?.discover(pose);
    }
    window.AmrAwareness=Object.freeze({get mood(){return mood;},next,phrase,played,surprise,feel});
    const reactions={invalid:'encouraging',start:'curious',work:'focused',edit:'focused',calculating:'focused',
        improved:'impressed',same:'reflective',changed:'reflective',worse:'concerned'};
    const visited=new Set();
    let previous, outcome, cabinet;
    function resultGesture(receipt) {
        if (!window.AmrStudio) return;
        const record=window.AmrResultMemory?.get(receipt.tool,receipt.taskKey);
        if (!record || record.savedAt!==receipt.savedAt) return;
        const n=record.snapshot.metric?.value;
        if (receipt.tool==='roi' && n>=500) return ['inspect-roi',life.mode==='playful' && window.AmrOffice?.collectionSize>=6 ?
            'I brought a magnifier. Shall we check the upfront cost?' : 'Worth checking the year-one benefits and upfront costs.'];
        if (receipt.tool==='legacy' && receipt.phase==='improved') return ['lighten-load','A lighter load. Which change helped most?'];
        if (receipt.tool==='legacy' && (n>=70 || receipt.tone==='caution')) return ['debt-pack','Which dependency could you retire first?'];
    }
    window.addEventListener('amr-pose-change',({detail:{pose,activity}})=>{
        if (previous==='tool-result' && outcome && !pose.startsWith('tool-')) outcome=null;
        previous=pose;
        if (activity?.preview || activity?.historical || activity?.repeated) return;
        if (pose==='tool-input' || pose==='tool-result') {
            const result=pose==='tool-result';
            const emotion=reactions[activity?.phase] || (activity?.tone==='caution'?'concerned':activity?.tone==='positive'?'proud':'confident');
            feel(emotion,result?4:2,result?35000:7200);
            clearTimeout(pending);
            outcome=result?activity:null;
            if (result && outcome) {
                // Wait until the tool's explanation has actually finished.
                const receipt=outcome;
                pending=setTimeout(()=>{
                    if (!allowed() || outcome!==receipt || window.AmrPose?.current.pose!=='tool-'+receipt.tool) return;
                    const reaction=resultGesture(receipt);
                    if (reaction) return life.offer(reaction[0],{caption:reaction[1],duration:3200,priority:2});
                    const comic=life.mode==='playful' && ({
                        excelfragility:'spreadsheet-nap',
                        board:'mirror-talk',bionicbank:'miniature-bank',vsm:'shred-process',flow:'paper-storm',
                        resistneg:'chess-match',vendor:'chess-match',memo:'signed-copy'
                    })[receipt.tool];
                    life.offer(comic || phrase(),{duration:comic?3100:1700,priority:2});
                },5060);
            }
        } else if (pose==='thinking') feel('focused',2);
        else if (pose==='reading') feel('reflective',1);
        else if (pose.startsWith('tool-')) {
            feel('curious',1);
            if (visited.has(pose)) return;
            visited.add(pose);
            if (visited.size===6 && life.mode==='playful') {
                clearTimeout(cabinet);
                cabinet=setTimeout(()=>{
                    if (allowed() && window.AmrPose?.current.pose===pose && !outcome)
                        life.offer('filing-day',{duration:3000,caption:'Six tools already. Time for a bigger cabinet.'});
                },3200);
            }
        }
    });
    function direction(el,handle=false) {
        const r=el.getBoundingClientRect(), a=actor.getBoundingClientRect();
        const side=r.left+r.width/2<a.left+a.width/2?'left':'right';
        if (handle) {
            const lo=Number(el.min||0),hi=Number(el.max||100);
            const value=(el.valueAsNumber-lo)/(hi-lo||1);
            const reverse=(side==='right')!==(getComputedStyle(el).direction==='rtl');
            return 'lever-'+side+'-'+Math.max(0,Math.min(3,Math.floor((reverse?1-value:value)*4)));
        }
        const dy=r.top+r.height/2-(a.top+a.height*.4);
        return 'point-'+side+'-'+(Math.abs(dy)<a.height*.5?'middle':dy<0?'up':'down');
    }
    let fieldTimer, chartTimer, lastPoint=0;
    function field(event) {
        const el=event.target;
        if (!el.closest?.('#app-content') || !allowed()) return;
        const lever=el.matches('input[type=range]');
        const option=el.matches('select,[role=listbox],[role=combobox]');
        if (!lever && !option && event.type!=='invalid') {
            if (event.type==='focusin' && !stage.busy() && el.matches('input,textarea,[contenteditable=true]') &&
                !window.AmrPose?.current.pose.startsWith('tool-')) stage.indicate('follow-field',1400);
            return;
        }
        clearTimeout(fieldTimer);
        fieldTimer=setTimeout(()=>{
            if (!el.isConnected || !el.getClientRects().length || !allowed()) return;
            if (event.type==='invalid') feel('encouraging',3);
            const pose=direction(el,lever);
            const cue=option && event.type==='focusin'?'notice-'+pose.split('-')[1]:pose;
            stage.indicate(cue,lever?960:1450);
            if (lever) window.AmrOffice?.discover('pull-lever');
        },lever?20:85);
    }
    for(const type of ['focusin','input','invalid']) document.addEventListener(type,field,true);
    document.addEventListener('submit',e=>{
        if (e.target.closest('#app-content') && allowed()) life.offer('clip-ready',{priority:2,duration:1250});
    },true);
    const progress='progress,[role=progressbar]';
    const chart='canvas,[role=img][aria-label],.chart-container,svg[data-chart],'+progress;
    const blocks='.directory-card,.study-entry,.tool-card,.book-outline';
    function inspect(e) {
        if (!allowed() || Date.now()-lastPoint<7600 || stage.busy()) return;
        const target=e.target.closest?.(chart+', '+blocks);
        if (!target?.closest('#app-content') || target.contains(e.relatedTarget)) return;
        const graph=target.matches(chart);
        if (!graph && life.mode!=='playful') return;
        clearTimeout(chartTimer);
        chartTimer=setTimeout(()=>{
            if (!allowed() || !target.isConnected || !(target.matches(':hover') || target.matches(':focus-within') || e.pointerType==='touch')) return;
            const moved=stage.visit(target,!graph);
            if (target.matches(progress)) {
                setTimeout(()=>{if (allowed() && target.getClientRects().length) life.offer('climb-progress',{duration:2440,priority:2});},moved?410:0);
            } else if (graph) {
                setTimeout(()=>{
                    if (target.getClientRects().length && allowed()) life.offer(moved?'side-rest':direction(target),{duration:1700,priority:2});
                },moved?410:0);
            } else if (!moved && !target.matches('.directory-card')) life.offer('side-rest',{priority:1,duration:1750});
            lastPoint=Date.now();
        },e.pointerType==='touch'?155:graph?580:1350);
    }
    for(const type of ['pointerover','focusin']) document.addEventListener(type,inspect,{passive:true});
    document.addEventListener('scroll',()=>clearTimeout(chartTimer),{passive:true,capture:true});
    // Detect a deliberate winding around Amr or three crossings near his
    // shoulders, without binding touch-action or cancelling a browser gesture.
    let trace, lock=0;
    function move(e) {
        if (e.timeStamp<lock || !e.isPrimary || e.buttons && e.pointerType!=='touch' || !allowed() || stage.busy()) return;
        const r=actor.getBoundingClientRect();
        const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height*.44;
        const radius=Math.hypot(x,y), theta=Math.atan2(y,x);
        if (radius<12 || radius>Math.max(155,r.height*1.65)) {trace=null;return;}
        if (!trace || trace.id!==e.pointerId || e.timeStamp-trace.start>1800 || e.timeStamp-trace.last>320)
            trace={id:e.pointerId,start:e.timeStamp,theta,turn:0,side:0,crosses:0,low:y,high:y};
        const d=theta-trace.theta;
        trace.turn+=Math.atan2(Math.sin(d),Math.cos(d));
        trace.theta=theta;trace.last=e.timeStamp;
        trace.low=Math.min(trace.low,y);trace.high=Math.max(trace.high,y);
        if (Math.abs(x)>20 && trace.side!==Math.sign(x)) {
            if (trace.side) trace.crosses++;
            trace.side=Math.sign(x);
        }
        const circle=Math.abs(trace.turn)>5.4 && trace.high-trace.low>50;
        const wave=trace.crosses>=3 && trace.high-trace.low<48;
        if ((circle || wave) && e.timeStamp-trace.start>=210 && life.offer(circle?'dizzy':'wave',{priority:3,duration:1640})) {
            feel('playful',2);lock=e.timeStamp+5600;trace=null;
        }
    }
    document.addEventListener('pointermove',move,{passive:true});
    document.addEventListener('visibilitychange',()=>{if(document.hidden){trace=null;clearTimeout(pending);clearTimeout(fieldTimer);}});
})();
