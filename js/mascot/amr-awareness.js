/* Only remember Amr's state, never pointer samples, input contents or questions.
   Transient DOM cues are discarded on blur, a route change or a real result. */
(() => {
    'use strict';
    const actor=document.querySelector('.amr-page-figure');
    if (!actor || !window.AmrCharacter) return;
    const storage=window.safeStorage, key='amr-character-v5';
    const stage=window.AmrStage, life=window.AmrLife;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const allowed=()=> !window.AmrRest?.active && !reduced.matches && life.mode==='playful' && stage.eligible();
    const time=()=>{
        const scene=window.AmrPose?.scenes?.find(s=>s.kind==='time');
        return scene?.period || scene?.pose?.slice(5);
    };
    const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',month:'2-digit',day:'2-digit',year:'numeric'}).format(new Date());
    const routines={
        dawn:['stretch','straighten','fix-hair','clock-in'],
        morning:[window.AmrStudio?'arrive-work':'clock-in','coffee-break','retrieve-folder','review-yesterday','check-math','report-ready'],
        midday:['incoming-call','lunch-break','polish','listen-close'],
        afternoon:['tea','read-chart','meeting-watch','remote-present','present','report-ready'],
        sunset:['pack-report','pack-up','head-home','mirror-talk'],
        evening:['pack-up','loosen-collar','mirror','little-book','save-place','review-day','chess-match'],
        night:['little-book','save-place','spreadsheet-nap','sleepy']
    };
    const extras=['play-ball','play-music','play-phone','incoming-call','paper-storm','chess-match','miniature-bank','technical-debt','shred-process',
        'signed-copy','trophy-selfie','spreadsheet-nap','mirror-talk','polish','drop-pen','mirror','selfie',
        'little-book','present','fix-hair','late','side-rest','report-ready','catch-papers','check-math','repair-chart','count-steps','squint',
        'sit-read','briefcase','shrug'];
    // The ones still waiting for drawings with a real neck play only on request.
    const drawn=pose=>window.AmrArt?.complete?.(pose)!==false;
    const read=()=>storage?.getJSON(key)||{};
    const initial=read();
    // Distinct active days, capped at the final set of callbacks. No visit log
    // or personal answers are needed when the reader returns to the study.
    let lastVisit=initial.lastVisit, visits=Number.isInteger(initial.visits)?Math.max(0,Math.min(11,initial.visits)):0;
    let consecutive=Number.isInteger(initial.consecutive) ? Math.min(7,Math.max(0,initial.consecutive)) : 0;
    const turns=new Map();
    // A prior task's expression is never a greeting on reload.
    let mood='relaxed';
    let routine=initial.day===today() && initial.period===time() && Number.isInteger(initial.step)?initial.step:0;
    let period=initial.period, day=initial.day, moodUntil=0, moodTimer, moodPriority=0, count=0, pending;
    actor.dataset.mood=mood;
    const save=()=>storage?.setJSON(key,{at:Date.now(),day,period,step:routine,lastVisit,visits,consecutive});
    function visit(){
        const date=today();
        if(life.mode==='quiet' || date===lastVisit || document.hidden)return;
        // ISO day numbers use the Cairo calendar even across daylight saving transitions.
        const dayDelta=(Date.parse(date)-Date.parse(lastVisit))/86400000;
        consecutive=dayDelta===1 ? Math.min(8,consecutive+1) : 1;
        lastVisit=date;visits=Math.min(11,visits+1);
        save();
        return consecutive;
    }
    function feel(next,priority=1,duration=7000) {
        if (life.mode==='quiet' || reduced.matches || document.hidden || !window.AmrCharacter.moods.includes(next)) return;
        if (moodUntil>Date.now() && priority<moodPriority) return;
        clearTimeout(moodTimer);
        moodUntil=Date.now()+duration;
        moodPriority=priority;
        if (mood!==next) {
            mood=next; actor.dataset.mood=next;
        }
        if (next!=='relaxed') moodTimer=setTimeout(relax,duration);
    }
    function relax() {
        clearTimeout(moodTimer);
        moodUntil=0; moodPriority=0;
        if (mood!=='relaxed') mood=actor.dataset.mood='relaxed';
    }
    function reset() {
        relax();
        lastVisit=undefined;visits=0;consecutive=0;turns.clear();
        storage?.remove(key); cancelPending();
    }
    window.addEventListener('amr-sync-scope-change',reset);
    function phrase() { return 'feel-'+mood+'-'+(1+count++%4); }
    const choose=(list,recent)=> {
        const fresh=list.filter(id=>!recent.includes(id));
        return fresh[Math.floor(Math.random()*fresh.length)];
    };
    function familiarity() {
        const bank=window.AmrBank?.state?.();
        const seen=window.AmrOffice?.collectionSize||0;
        return Math.min(5,Math.max(Math.floor(seen/6), (bank?.level||1)-1,Math.floor((visits-1)/2)));
    }
    function surprise(recent=[],requested=true) {
        const rewards=['inside-laptop','remote-present','filing-day','make-chair','run-right','run-left',
            'edge-seat','corner-peek','lost-papers','straighten'];
        const repertoire=life.mode==='playful' ? extras.concat(rewards.slice(0,2*familiarity())) : extras;
        const pool=(requested ? repertoire : repertoire.filter(id=>!['trophy-selfie','selfie','signed-copy','spreadsheet-nap','late','paper-storm','shred-process','lost-papers','incoming-call','repair-chart'].includes(id))).filter(drawn);
        return choose(pool,recent);
    }
    // Entries unlock from left to right. Replaying a scene alternates the
    // unlocked lines. A new tier gets the first word when it becomes available.
    const asides={
        'coffee-break':['My coffee has a seat on the board.','Coffee has the floor. Again.',
            'The motion to refill passed unanimously.','I moved the coffee closer. Shorter supply chain.',
            'Coffee just promoted me to head of refills.'],
        'drop-pen':['Found the pen. Still looking for its cap.','The pen has requested a desk job.',
            'The cap was in my pocket all along.'],
        'repair-chart':['','The chart broke. The numbers are fine.','Found the missing point. It was on a break.',
            'One dot left early. We’ll plot a return.'],
        'chess-match':['','', 'Both sides want a meeting. I asked for a move.',
            'The knight took a shortcut. Legal, apparently.','The pawns want a clearer promotion path.'],
        'trophy-selfie':['I’ll hold the phone. You take the credit.','Good news. The trophy blinked first.',
            'My good side? Whichever one has the trophy.','I came prepared. I brought confetti.'],
        'signed-copy':['Signed in ink. Remember ink?','My pen made it through the whole signature.',
            'One autograph. Zero approval forms.'],
        'inside-laptop':['','I went looking for the cloud. It’s warm in here.',
            'I found a tab we opened last Tuesday.'],
        'spreadsheet-nap':['','','I closed my eyes for one fiscal quarter.',
            'I counted cells instead of sheep.'],
        'lost-papers':['','I’m testing a paperless office. The papers object.',
            'That was the short version.'],
        'mirror-talk':['','','My toughest audience. He knows all my lines.',
            'We agreed on everything. I’m suspicious.'],
        'corner-peek':['','','','Just checking whether that meeting is over.'],
        'edge-seat':['','','','','Finally, a seat with no committee attached.']
    };
    function aside(pose){
        if(life.mode!=='playful'||!Object.hasOwn(asides,pose))return '';
        const lines=asides[pose].slice(0,familiarity()).filter(Boolean);
        if(!lines.length)return '';
        const previous=turns.get(pose);
        const i=previous?.size===lines.length?(previous.i+1)%lines.length:lines.length-1;
        turns.set(pose,{size:lines.length,i});
        return lines[i];
    }
    // Summaries outside the journal show counts only. Personal decisions and
    // reasons are read from the active journal on demand and never cached here.
    function dailyBrief(yesterday=false,now=Date.now()){
        const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',day:'2-digit',month:'2-digit',year:'numeric'});
        const key=value=>fmt.formatToParts(value).filter(p=>['year','month','day'].includes(p.type))
            .sort((a,b)=>['year','month','day'].indexOf(a.type)-['year','month','day'].indexOf(b.type)).map(p=>p.value).join('-');
        const current=key(now);
        const date=yesterday?new Date(Date.parse(current+'T12:00:00Z')-86400000).toISOString().slice(0,10):current;
        const onDay=value=>Number.isFinite(value)&&key(value)===date;
        const results=(window.AmrResultMemory?.all?.()||[]).filter(r=>onDay(r.savedAt));
        const entries=window.AmrGuide?.exportMemory?.()?.decisions||[];
        const decisions=entries.filter(d=>onDay(d.created));
        const reviews=entries.filter(d=>onDay(d.closed));
        const due=entries.filter(d=>!d.closed&&d.due<=current);
        const achievements=window.AmrOffice?.awardsOn?.(date)||[];
        const cautions=results.filter(row=>row.snapshot?.tone==='caution');
        const positive=results.filter(row=>row.snapshot?.tone==='positive');
        return {date,results,decisions,reviews,due,achievements,cautions,positive};
    }
    function review(pose) {
        if(pose==='meeting-watch')return 'Planning a meeting? What decision would help?';
        if(pose==='loosen-collar')return 'Time to unwind. What went well today?';
        if(pose==='arrive-work'){
            const tasks=window.AmrCoach?.calendar?.() || [];
            const due=tasks.filter(item=>item.due<=today()).length;
            return due ? due+' '+(due===1?'commitment':'commitments')+' due. Check the office calendar.' : '';
        }
        const remark=aside(pose);
        if(remark)return remark;
        if (pose!=='review-day' && pose!=='review-yesterday') return '';
        const yesterday=pose==='review-yesterday';
        const {results:saved,decisions,reviews,achievements,cautions:flagged}=dailyBrief(yesterday);
        const counts=[[decisions,'decision'],[reviews,'review'],[achievements,'discovery','discoveries']]
            .filter(([rows])=>rows.length).map(([rows,n,plural])=>rows.length+' '+(rows.length===1?n:plural||n+'s'));
        if(counts.length)return (yesterday?'Yesterday':'Today')+' · '+counts.join(' · ')+'. Open the desk journal.';
        if (!saved.length) return '';
        const cautions=flagged.length;
        return (yesterday?'Yesterday':'Today')+' · '+saved.length+' saved '+(saved.length===1?'task':'tasks')+
            (cautions?' · '+cautions+' to review':'. Tap me to revisit one.');
    }
    function next(options,explore,recent) {
        if (explore) return mood!=='relaxed' && Math.random()<.55 ? phrase() : surprise(recent,false);
        const now=time();
        if (now!==period || day!==today()) {
            period=now;day=today();
            routine=day===initial.day && period===initial.period && Number.isInteger(initial.step)?initial.step:0;
        }
        const special=options.filter(id=>!recent.includes(id) && /^(season-|weather-(scorch|downpour|storm)|time-breakfast|holiday-|encore-holiday|iftar-|offer-dates|gift-envelope|summer-jacket|cool-lemonade|make-umbrella|dry-umbrella|catch-|warm-hands)/.test(id));
        if (special.length) return special[0];
        const list=routines[now] || [];
        while(list[routine] && (recent.includes(list[routine]) || !drawn(list[routine]) || (list[routine].startsWith('review-') && !review(list[routine])) ||
            window.AmrScenes?.allowed?.(list[routine])===false)) routine++;
        if (routine<list.length && !options.includes('iftar-clock')) return list[routine];
        return options.find(p=>!recent.includes(p)) || choose(options,recent);
    }
    function played(pose) {
        visit();
        if (routines[period]?.[routine]===pose) {routine++;save();}
        if (['sleepy','spreadsheet-nap','doze'].includes(pose)) feel('sleepy',2);
        if (['graduate','graduate-ten','climb-progress','chapter-done','progress-chart','five-tools'].includes(pose)) feel('proud',3,38000);
        if (['hint','reassure','quiz-review'].includes(pose)) feel('encouraging',3);
        if (extras.includes(pose)) feel('playful');
        window.AmrOffice?.discover(pose);
    }
    window.AmrAwareness=Object.freeze({get mood(){return mood;},next,phrase,played,surprise,feel,review,dailyBrief,chartSummary,chartReadings,watchChart,releaseChart,popupDirection,selectionLook,progressValue,familiarity,aside,visit});
    const reactions={invalid:'encouraging',start:'curious',work:'focused',edit:'focused',calculating:'focused',
        improved:'impressed',same:'reflective',changed:'reflective',worse:'concerned'};
    let outcome;
    const needsReview=activity=>activity?.tone==='caution' || activity?.phase==='worse';
    function resultGesture(receipt) {
        if (!window.AmrStudio) return;
        const record=window.AmrResultMemory?.get(receipt.tool,receipt.taskKey);
        if (!record || record.savedAt!==receipt.savedAt) return;
        const n=record.snapshot.metric?.value;
        if (receipt.tool==='roi' && n>=500) return ['inspect-roi',!needsReview(receipt) && life.mode==='playful' && window.AmrOffice?.collectionSize>=6 ?
            'I brought a magnifier. Shall we check the upfront cost?' : 'Worth checking the year-one benefits and upfront costs.'];
        // The metaphor describes the current task only. It must not imply
        // a relationship between different projects or different scales.
        if (receipt.tool!=='legacy' || !Number.isFinite(n)) return;
        if (receipt.phase==='improved' && n<40) return ['lighten-load','A lighter load. Which change helped most?'];
        const pack=n>=70?'debt-pack':n>=40?'debt-medium':'debt-light';
        return [pack, n>=40?'Which dependency could you retire first?':'Which dependency should you watch next?'];
    }
    window.addEventListener('amr-pose-change',({detail:{pose,activity}})=>{
        if (outcome && pose!=='tool-'+outcome.tool) {
            cancelPending();
            relax();
        }
        if (activity?.preview || activity?.historical || activity?.repeated || ['lookup','decision'].includes(activity?.kind)) {
            relax();
            clearTimeout(pending);
            outcome=null;
            return;
        }
        if (pose==='tool-input' || pose==='tool-result') {
            const result=pose==='tool-result';
            const emotion=result && needsReview(activity)?'concerned':activity?.comparison?.tradeoff?'reflective':
                reactions[activity?.phase] || (activity?.tone==='caution'?'concerned':activity?.tone==='positive'?'proud':'confident');
            feel(emotion,result?4:2,result?4800:1200);
            clearTimeout(pending);
            outcome=result?activity:null;
            const streak = result && window.AmrInteractions?.completed?.(activity);
            if (result && outcome && life.mode==='playful' && !needsReview(outcome) &&
                !outcome.comparison?.tradeoff && !['same','preview','decision','lookup'].includes(outcome.phase)) {
                // Wait until the tool's explanation has actually finished.
                const receipt=outcome;
                pending=setTimeout(()=>{
                    if (!allowed() || outcome!==receipt || window.AmrPose?.current.pose!=='tool-'+receipt.tool) return;
                    const latest=window.AmrToolActivity?.lastOutcome?.();
                    if (window.AmrToolActivity?.lastOutcome &&
                        (!latest || latest.historical || latest.savedAt!==receipt.savedAt || latest.taskKey!==receipt.taskKey)) return;
                    if (needsReview(latest) || needsReview(receipt) || latest?.comparison?.tradeoff) return;
                    const reaction=resultGesture(receipt);
                    if (reaction) return life.offer(reaction[0],{caption:reaction[1],duration:3200,priority:2});
                    if (streak && !life.cautious?.()) life.offer('delight',{duration:1440,priority:2});
                },5060);
            }
        } else if (pose==='thinking') feel('focused',2);
        else if (pose==='reading') feel('reflective',1);
        else if (pose.startsWith('tool-')) feel('curious',1);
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
    function popupDirection(control){
        // Web listboxes expose real bounds and the highlighted option. System
        // select pickers don't, so use the space around their anchor instead.
        const byId=attr=>document.getElementById(control.getAttribute(attr)||'');
        const list=byId('aria-controls')||byId('aria-owns')||control.closest('[role=listbox]');
        const option=byId('aria-activedescendant')||list?.querySelector('[role=option][aria-selected=true]');
        const visible=[option,list].find(el=>el?.getClientRects().length);
        const box=(visible||control).getBoundingClientRect();
        const face=actor.getBoundingClientRect();
        let x=box.left+box.width*.5, y=box.top+box.height*.5;
        if(!visible&&control.matches('select')&&control.size<=1){
            const below=(window.visualViewport?.height||window.innerHeight)-box.bottom;
            const menu=Math.min(286,control.options.length*36);
            y=below>=menu||below>=box.top ? box.bottom+Math.min(menu,below)*.5 : box.top-Math.min(menu,box.top)*.5;
        }
        const dx=x-face.left-face.width*.5,dy=y-face.top-face.height*.22;
        const horiz=Math.abs(dx)<20?'':dx<0?'left':'right';
        const vert=Math.abs(dy)<23?'':dy<0?'up':'down';
        return 'notice-'+([vert,horiz].filter(Boolean).join('-')||'center');
    }
    function selectionLook(direction,type) {
        const verb=({pointerdown:'follow',keydown:'scan',change:'check'})[type] || 'notice';
        return direction.replace(/^notice-/,verb+'-');
    }
    let fieldTimer, chartTimer, lastPoint=0;
    function field(event) {
        const el=event.target;
        if (!el?.closest?.('#app-content') || !allowed() || window.AmrPose?.current?.pose?.startsWith('tool-')) return;
        const lever=el.matches('input[type=range]');
        const option=el.matches('select,[role=listbox],[role=combobox],[role=option],[aria-haspopup=listbox]');
        if(!option&&['keydown','pointerdown','change'].includes(event.type))return;
        if(event.type==='keydown'&&!['ArrowDown','ArrowUp','Home','End','Enter',' '].includes(event.key))return;
        if (!lever && !option && event.type!=='invalid') {
            if (event.type==='focusin' && !stage.busy() && el.matches('input,textarea,[contenteditable=true]') &&
                !window.AmrPose?.current.pose.startsWith('tool-')) stage.indicate('follow-field',1400);
            return;
        }
        clearTimeout(fieldTimer);
        fieldTimer=setTimeout(()=>{
            if (!el.isConnected || !el.getClientRects().length || !allowed()) return;
            if (event.type==='invalid') {
                feel('encouraging',3);
                // The form owns the correction. Leave the tool in his hands.
                if (window.AmrPose?.current?.pose?.startsWith('tool-')) return;
            }
            const pose=direction(el,lever);
            const cue=option && event.type!=='invalid'?selectionLook(popupDirection(el),event.type):pose;
            if (stage.indicate(cue,lever?960:1450) && lever) window.AmrOffice?.discover('pull-lever');
        },lever?20:85);
    }
    for(const type of ['focusin','input','invalid','change','keydown','pointerdown']) document.addEventListener(type,field,true);
    const progress='progress,[role=progressbar]';
    const chart='canvas:not(#the-canvas),[role=img][aria-label],.chart-container,svg[data-chart],svg[aria-label],'+progress;
    function progressValue(el) {
        if(el.matches('progress')) return el.position>=0 ? Math.min(el.position,1) : null;
        if (!el.hasAttribute('aria-valuenow')) return null;
        const min=Number(el.getAttribute('aria-valuemin')??0),max=Number(el.getAttribute('aria-valuemax')??100);
        const value=Number(el.getAttribute('aria-valuenow'));
        return Number.isFinite(value) && max>min ? Math.max(0,Math.min(1,(value-min)/(max-min))) : null;
    }
    function chartReadings(chart) {
        const data=chart?.data;
        if (!Array.isArray(data?.datasets)) return [];
        const readings=[];
        const short=(v,fallback)=>String(v??fallback).replace(/\s+/g,' ').trim().slice(0,24);
        const fmt=n=>Number(n.toPrecision(4)).toLocaleString('en',{maximumSignificantDigits:4});
        for(const [i,set] of data.datasets.entries()){
            if(chart.isDatasetVisible?.(i)===false || !Array.isArray(set.data)) continue;
            const type=set.type || chart.config?.type;
            const horizontal=(set.indexAxis||chart.options?.indexAxis)==='y';
            const items=set.data.map((d,j)=>({value:typeof d==='object'?(horizontal?d?.x:d?.y)??d?.r:d,
                label:short(data.labels?.[j]??(horizontal?d?.y:d?.x),'Item '+(j+1)),j})).filter(e=>Number.isFinite(e.value)&&chart.getDataVisibility?.(e.j)!==false);
            if(items.length<2) continue;
            const label=short(set.label,'Series');
            if(type==='line'){
                const a=items[0],b=items.at(-1);
                const verb=a.value===b.value?'ends level':a.value<b.value?'rises':'falls';
                readings.push(label+' '+verb+' · '+a.label+' '+fmt(a.value)+' → '+b.label+' '+fmt(b.value));
                continue;
            }
            if(!['bar','radar','pie','doughnut','polarArea','scatter','bubble'].includes(type)) continue;
            const high=items.reduce((a,b)=>a.value>b.value?a:b),low=items.reduce((a,b)=>a.value<b.value?a:b);
            if (high.value===low.value)readings.push(label+' · all '+items.length+' at '+fmt(high.value));
            else readings.push((data.datasets.length>1&&set.label?label+' · ':'')+'Highest · '+high.label+' '+fmt(high.value)+' · Lowest · '+low.label+' '+fmt(low.value));
        }
        return readings;
    }
    function chartSummary(chart){
        const lines=chartReadings(chart);
        if(lines.length===1&&lines[0].includes(' · Highest · '))return lines[0].slice(lines[0].indexOf('Highest · '));
        return lines.join(' · ');
    }
    const chartNotes=new WeakMap();
    function readingsFor(el){
        const canvas=el.matches('canvas')?el:el.querySelector('canvas');
        if(canvas)return chartReadings(window.Chart?.getChart?.(canvas));
        const svg=el.matches('svg')?el:el.querySelector('svg[data-chart],svg[role=img]');
        if(!svg)return [];
        const points=[...svg.querySelectorAll('[data-value],[aria-valuenow]')].map((p,i)=>({
            x:p.getAttribute('data-label')||p.getAttribute('aria-label')||i+1,
            y:Number(p.getAttribute('data-value')??p.getAttribute('aria-valuenow'))
        })).filter(p=>Number.isFinite(p.y));
        const title=svg.querySelector('title')?.textContent||svg.getAttribute('aria-label');
        if(points.length>=2)return chartReadings({config:{type:svg.dataset.chart==='line'?'line':'bar'},
            data:{datasets:[{label:title,data:points}]}});
        const description=svg.querySelector('desc')?.textContent;
        return description?[description.trim().slice(0,180)]:[];
    }
    function readChart(el){
        const lines=readingsFor(el);
        if(!lines.length)return '';
        const last=chartNotes.get(el);
        const index=last?.lines===lines.join('\n')?(last.index+1)%lines.length:0;
        chartNotes.set(el,{lines:lines.join('\n'),index});
        return (lines.length>1?(index+1)+'/'+lines.length+' · ':'')+lines[index];
    }
    const watches=new WeakMap();
    function releaseChart(el){
        const state=watches.get(el);
        if(!state)return;
        if(state.description===el.getAttribute('aria-description'))el.removeAttribute('aria-description');
        if(state.tabbable)el.removeAttribute('tabindex');
        watches.delete(el);chartNotes.delete(el);
    }
    function watchChart(el){
        if(!el?.closest?.('#app-content')||watches.has(el))return;
        const state={};
        watches.set(el,state);
        const lines=readingsFor(el);
        if(!lines.length){watches.delete(el);return;}
        if(!el.hasAttribute('aria-description')){
            state.description=lines.join('. ');
            el.setAttribute('aria-description',state.description);
        }
        if(!el.hasAttribute('tabindex')){state.tabbable=true;el.tabIndex=0;}
    }
    document.addEventListener('toggle',event=>{
        if(!event.target.open||!event.target.closest?.('#app-content'))return;
        for(const el of event.target.querySelectorAll('svg[data-chart],svg[role=img],canvas'))watchChart(el);
    },true);
    if(typeof document.querySelectorAll==='function'){
        for(const el of document.querySelectorAll('#app-content svg[data-chart],#app-content svg[role=img],#app-content canvas'))watchChart(el);
    }
    function inspect(e) {
        if (!allowed() || Date.now()-lastPoint<7600 || stage.busy() || window.AmrPose?.current?.pose?.startsWith('tool-')) return;
        const target=e.target?.closest?.(chart);
        if (!target?.closest('#app-content') || target.contains(e.relatedTarget)) return;
        clearTimeout(chartTimer);
        chartTimer=setTimeout(()=>{
            if (!allowed() || !target.isConnected || !target.getClientRects().length ||
                !(target.matches(':hover') || target.matches(':focus-within') || e.pointerType==='touch')) return;
            const bar=target.matches(progress);
            const value=bar?progressValue(target):null;
            const caption=value!==null?Math.round(value*100)+'% complete.':readChart(target);
            const pose=bar?(value===0?'count-steps':'climb-progress'):direction(target);
            if (life.offer(pose,{caption,duration:caption?4200:2440,priority:2})) lastPoint=Date.now();
        },e.pointerType==='touch'?155:580);
    }
    // A chart sliding under a stationary pointer should not prompt a reading.
    for(const type of ['pointermove','pointerdown','focusin']) document.addEventListener(type,inspect,{passive:true});
    document.addEventListener('click',e=>{
        if (e.target.closest?.('.book-chart-status button') && allowed())
            life.offer('repair-chart',{duration:3350,priority:2,caption:'Let’s try loading that chart again.'});
    },true);
    // A deliberate small loop, zigzag or wave beside Amr is an invitation.
    // Native scrolling, dragging and drawing controls always own their input.
    let trace, gestureTimer, lock=0, touchEvents=false;
    const controls='button:not(.amr-page-figure),a[href],label,summary,input,select,textarea,canvas,video,audio,dialog,'+
        '[role=button],[role=link],[role=slider],[role=textbox],[draggable=true],[contenteditable]';
    function canPlay(target) {
        return ['balanced','playful'].includes(life.mode) && !reduced.matches && !document.hidden &&
            !window.AmrRest?.active && !life.cautious?.() && stage.eligible() && !stage.busy() &&
            !/^(tool-|thinking$|reading$|cheer$)/.test(window.AmrPose?.current?.pose || '') &&
            !target?.closest?.(controls) && document.getSelection?.()?.isCollapsed !== false;
    }
    function clearGesture() {
        clearTimeout(gestureTimer);
        trace=null;
    }
    function sample(e,point,id,touch=false) {
        if (e.defaultPrevented || e.timeStamp<lock || !canPlay(e.target)) return clearGesture();
        const r=actor.getBoundingClientRect();
        const x=point.clientX-r.left-r.width/2, y=point.clientY-r.top-r.height*.44;
        // On small phones Amr can sit in the navigation bar. A finger needs
        // enough clear space above the buttons for all three passes.
        const distance=Math.hypot(x,y);
        if (distance>(touch ? 200 : 120)) return clearGesture();
        // Touch events retain the original target even when crossing a control.
        if (touch && document.elementFromPoint?.(point.clientX,point.clientY)?.closest?.(controls))
            return clearGesture();
        if (!trace || trace.touch!==touch || trace.id!==id || e.timeStamp-trace.last>250)
            trace={id,touch,points:[]};
        trace.last=e.timeStamp;
        if (distance>120) trace.extended=true;
        if (Math.abs(x)<r.width/2 && point.clientY>=r.top && point.clientY<=r.top+r.height)
            trace.crossedFigure=true;
        // Limit high-frequency samples without losing the first sweep.
        const last=trace.points.at(-1);
        if (!last || Math.hypot(x-last.x,y-last.y)>=2) trace.points.push({x,y});
        if (trace.points.length>96) trace.points.shift();
        clearTimeout(gestureTimer);
        gestureTimer=setTimeout(()=>{
            const path=trace;
            trace=null;
            if (!path || !canPlay()) return;
            const pose=window.AmrInteractions?.gesture(path.points);
            if (pose==='wave-back' ? path.crossedFigure : path.extended) return;
            const duration=pose==='wave-back'?2050:pose==='circle-spin'?1500:1240;
            if (pose && life.offer(pose,{priority:3,duration})) {
                window.AmrInteractions?.record?.('played');
                feel('playful',2);
                lock=path.last+3000;
            }
        },200);
    }
    document.addEventListener('pointermove',e=>{
        if (touchEvents && e.pointerType==='touch') return;
        if (!e.isPrimary || e.buttons && e.pointerType!=='touch') return clearGesture();
        sample(e,e,e.pointerId,e.pointerType==='touch');
    },{passive:true});
    // Chrome can cancel the pointer stream during a horizontal touch. Use
    // one passive touch stream when available. A scroll cancels it for good.
    document.addEventListener('touchstart',e=>{
        touchEvents=true;
        clearGesture();
        if (e.touches.length===1) sample(e,e.touches[0],e.touches[0].identifier,true);
    },{passive:true});
    document.addEventListener('touchmove',e=>{
        if (!trace?.touch || e.touches.length!==1 || trace.id!==e.touches[0].identifier) return clearGesture();
        sample(e,e.touches[0],trace.id,true);
    },{passive:true});
    document.addEventListener('pointercancel',e=>{
        if (!touchEvents || e.pointerType!=='touch') clearGesture();
    },{passive:true});
    for (const type of ['touchcancel','dragstart']) document.addEventListener(type,clearGesture,{passive:true});
    window.addEventListener('blur',clearGesture);
    function cancelPending() {
        clearGesture();
        outcome=null;
        clearTimeout(pending);
        clearTimeout(chartTimer);
        clearTimeout(fieldTimer);
    }
    for (const type of ['scroll','input','pointerdown','keydown','focusout']) {
        document.addEventListener(type,resetAttention,{capture:true,passive:true});
    }
    function resetAttention() {cancelPending();relax();}
    for (const type of ['hashchange','amr-mode-change','amr-chat-loaded','amr-task-changing','pagehide'])
        window.addEventListener(type,resetAttention);
    reduced.addEventListener?.('change',resetAttention);
    document.addEventListener('visibilitychange',resetAttention);
})();
