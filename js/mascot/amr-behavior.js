// Amr's page, tool, motion and notification lanes share this arbiter.
// Decisions expire in place. An interruption never queues a surprise later.
(() => {
    'use strict';
    const root = document.documentElement;
    const storage = window.safeStorage;
    const voices = {
        executive:'Brief takeaways and the next decision. Fewer interruptions.',
        mentor:'Step-by-step explanations that adapt as you practice.',
        friendly:'Warm encouragement and gentle gestures as you work.',
        silent:'Visual cues only. Chat stays available on request. No Amr sounds or spoken replies.'
    };
    const saved = storage?.get('amr-personality');
    let persona = Object.hasOwn(voices,saved) ? saved : 'mentor';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const saver = document.getElementById('amr-economy');
    let manual = storage?.get('amr-economy') === 'true';
    let low = false, slowUntil = 0, lastBlock = -Infinity;
    const economy = () => manual || low || !!navigator.connection?.saveData ||
        !!(navigator.deviceMemory && navigator.deviceMemory <= 2) || Date.now() < slowUntil;
    const personality = () => persona;
    const silent = () => persona === 'silent';
    const fieldSelector = 'input:not([type=hidden],[type=password],[type=file],[type=submit],[type=button]),select,textarea,[contenteditable=true],[role=slider],[data-amr-choice],[data-sim-choice],[data-sim-option],[data-sim-record]';
    let current, attentionUntil=0, readingUntil=0, keyboardUntil=0, lastScroll=-Infinity;
    let expressionUntil=0, feeling='neutral', blockedUntil=0;
    const cooldowns=new Map();
    let activeUntil=0, activeUrgency=0;
    const now=()=>Date.now();
    function mood(name,ms) {
        feeling=name;expressionUntil=now()+ms;
    }
    function focus(tool, field) {
        if (!field || !tool || !field.matches?.(fieldSelector)) return;
        const t=now();
        if (current?.tool!==tool || current.field!==field) {
            current={tool,field,since:t,editAt:0,visits:0,corrections:0,invalid:false};
            mood('curious',620);
        }
        current.focused=true;
        if (field.matches('textarea,input:not([type=range],[type=checkbox],[type=radio])')) keyboardUntil=t+750;
    }
    function working(tool,field,phase,control,correcting=false) {
        if (field?.matches?.(fieldSelector)) focus(tool,field);
        else if (current?.tool!==tool || current.field!==field) current=null;
        const t=now();
        const invalid=phase==='invalid';
        if (current) {
            const separate=!current.editAt || t-current.editAt>800;
            if (separate) current.visits++;
            // A return to a valid slider is a trial, not evidence of a mistake.
            if ((invalid && !current.invalid || correcting) && t-(current.fixedAt || 0)>800) {
                current.corrections++; current.fixedAt=t;
            }
            current.editAt=t;
            current.invalid=invalid;
            current.control=control;
        }
        attentionUntil=t+5500;
        mood(invalid?'uncertain':'focused',invalid?1650:1100);
    }
    function context(tool) {
        if (!tool || !current || current.tool!==tool || !current.field.isConnected || !current.field.getClientRects?.().length) return null;
        const {field,visits,corrections,editAt,since,control,invalid}=current;
        const elapsed=now()-(editAt || since);
        if (elapsed>180000) return null;
        const reason=invalid ? 'invalid' : corrections>=2 ? 'revision' :
            visits>=3 && ['slider','number','select'].includes(control) ? 'experiment' :
            elapsed>=9500 && !editAt ? 'pause' : 'field';
        return {field,reason};
    }
    function outcome(result) {
        const t=now();
        current=null;
        const difficult=result?.tone==='caution'||result?.phase==='worse'||result?.comparison?.tradeoff;
        const positive=result?.tone==='positive' && ['first','improved','result'].includes(result.phase) &&
            !result.preview && !result.historical && !result.repeated && !['decision','lookup'].includes(result.kind);
        blockedUntil=t+(difficult ? 18000 : 5500);
        mood(difficult?'uncertain':positive?'pleased':'focused',1850);
    }
    function expression() {
        if (document.hidden || reduced.matches || window.AmrLife?.mode==='quiet' || window.AmrRest?.active ||
            window.AmrLife?.mode==='professional' && now()<attentionUntil) return 'neutral';
        const t=now();
        if (t<expressionUntil) return feeling;
        if (current?.focused && t>=readingUntil && current.field===document.activeElement) {
            const age=t-(current.editAt || current.since);
            if (age>=9500 && age<11100) return 'curious';
            if (age<4500) return 'focused';
        }
        return 'neutral';
    }
    // Baseline relevance, urgency, cooldown in ms. The stage still owns
    // gesture eligibility, permission, reduced motion and direct gestures.
    const policy={
        direct:[100,5,0], invitation:[100,5,0], sensor:[84,4,550],
        result:[98,5,0], input:[92,4,0], validation:[96,5,0], gaze:[71,2,0],
        attention:[67,2,1250], rest:[63,2,4000], ambience:[55,1,12500],
        life:[64,2,6000], notice:[54,1,30000], milestone:[74,3,10000]
    };
    function decide(source,pose,duration=0,priority=0,commit=true) {
        const t=now();
        const [base,rank,delay]=policy[source] || policy.ambience;
        const urgency=Math.max(rank,priority || 0);
        const direct=source==='direct'||source==='invitation'||source==='life' && priority>=5;
        const physical=source==='sensor' && /^(?:balance-|pickup-|skid-|spin|dizzy|peek|curious-return|upside-|look-around|gravity-|lean-)/.test(pose);
        const task=['input','result','validation'].includes(source);
        const idle=!direct && !task && !physical && source!=='gaze';
        const editing=t<attentionUntil || t<keyboardUntil || document.activeElement?.matches?.(fieldSelector);
        const muted=idle && (editing || t<readingUntil || t<blockedUntil || window.AmrRest?.active ||
            t<activeUntil && urgency<=activeUrgency);
        const key=source+'/'+pose;
        const cooldown=direct || task ? 0 : delay*(idle && persona==='executive' ? 2 : 1);
        let score=base+Math.max(0,urgency-rank)*5;
        if (idle) {
            if (muted) score-=65;
            if (persona==='executive') score-=20;
            if (persona==='friendly') score+=6;
            if (economy()) score-=19;
        }
        if (source==='notice' && silent() || !direct && !task && document.hidden ||
            idle && t-lastScroll<450 || source==='sensor' && t<keyboardUntil && !physical) score=0;
        const allowed=score>=50 && (!cooldown || t-(cooldowns.get(key) ?? -Infinity)>=cooldown);
        const ms=idle && persona==='executive' && duration>1800 ? 1800 : duration;
        if (commit && allowed && source!=='gaze') {
            activeUrgency=urgency;
            activeUntil=t+Math.max(0,ms);
        }
        if (commit && allowed && cooldown) {
            if (cooldowns.size>100) for (const [k,stamp] of cooldowns) if (t-stamp>60000) cooldowns.delete(k);
            cooldowns.set(key,t);
        }
        return {allowed,score:Math.max(0,Math.min(100,score)),urgency,duration:ms,cooldown};
    }
    function reset() {
        current=null; expressionUntil=blockedUntil=keyboardUntil=attentionUntil=readingUntil=0;
        lastScroll=-Infinity;
        activeUntil=activeUrgency=0;
        cooldowns.clear();
    }
    // Learn only a session-local preference from deliberate stationary taps.
    // Never move the character or reorder controls underneath a finger.
    let down, votes=0, side='', burst=0;
    function contactStart(e) {
        down=e.pointerType==='touch' && e.isPrimary && !e.target.closest?.('dialog, #amr-page-companion') ?
            {x:e.clientX,y:e.clientY,t:now(),id:e.pointerId}:null;
    }
    function contactEnd(e) {
        const point=down;down=null;
        if (!point || e.pointerId!==point.id || now()-point.t>650 || now()-lastScroll<380 ||
            Math.hypot(e.clientX-point.x,e.clientY-point.y)>10 || innerWidth>750) return;
        const x=point.x/innerWidth;
        const sign=x<.38?-1:x>.62?1:0;
        if (!sign) return;
        votes=Math.max(-6,Math.min(6,votes+sign));
        if (Math.abs(votes)>=4) side=votes<0?'left':'right';
        else if (!votes) side='';
    }
    const cancelTouch=()=>{down=null;};
    document.addEventListener('pointerdown',contactStart,true);
    document.addEventListener('pointerup',contactEnd,true);
    document.addEventListener('pointercancel',cancelTouch,true);
    document.addEventListener('pointermove',e=>{
        if (down && Math.hypot(e.clientX-down.x,e.clientY-down.y)>10) cancelTouch();
    },{passive:true,capture:true});
    document.addEventListener('scroll',e=>{
        if (e.target?.closest?.('dialog')) return;
        const t=now();
        burst=t-lastScroll<1400 ? burst+1 : 1;
        lastScroll=t;down=null;
        readingUntil=t+(burst>=12?7200:1900);
    },{passive:true,capture:true});
    document.addEventListener('focusout',e=>{
        if (current?.field===e.target) current.focused=false;
    },true);
    window.addEventListener('amr-task-changing',reset);
    window.addEventListener('hashchange',reset);
    window.addEventListener('amr-coach-erased',reset);
    window.addEventListener('amr-mode-change',reset);
    document.addEventListener('visibilitychange',()=>{if (document.hidden) {reset();cancelTouch();}});
    if (typeof PerformanceObserver!=='undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
        const observer=new PerformanceObserver(records=>{
            for (const sample of records.getEntries()) {
                if (sample.duration<125 || document.hidden) continue;
                if (sample.startTime-lastBlock<3000) slowUntil=now()+15000;
                lastBlock=sample.startTime;
            }
        });
        observer.observe({type:'longtask'});
    }
    function sync() {
        root.dataset.amrPersonality=persona;
        const info=document.getElementById('amr-personality-info');
        if (info) info.textContent=voices[persona];
        for (const el of document.querySelectorAll('[data-amr-personality-picker]')) el.value=persona;
        if (saver) saver.checked=manual;
    }
    function choose(value) {
        if (!Object.hasOwn(voices,value)) return;
        persona=value;
        storage?.set('amr-personality',value);
        sync();
        window.dispatchEvent(new CustomEvent('amr-personality-change',{detail:{personality:value}}));
    }
    document.addEventListener('change',e=>{
        if (e.target.matches?.('[data-amr-personality-picker]')) choose(e.target.value);
        if (saver && e.target===saver) {
            manual=saver.checked;
            storage?.set('amr-economy',String(manual));
        }
    });
    document.querySelector('[data-amr-view-progress]')?.addEventListener('click',e=>{
        window.AmrCoach?.open(e.currentTarget,'progress');
    });
    window.AmrBehavior=Object.freeze({decide,focus,working,context,outcome,expression,economy,personality,silent,choose,
        power:value=>{low=!!value;},hand:()=>side,reading:()=>now()<readingUntil,
        anticipatingKeyboard:()=>now()<keyboardUntil});
    sync();
})();
