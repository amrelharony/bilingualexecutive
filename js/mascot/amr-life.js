/* Transient reactions have a single owner. User input and actual tool output
   interrupt an idle scene. A missed scene never queues behind someone's work. */
(() => {
    'use strict';
    const modes = {
        professional:'A discreet review of results. Tap to chat or drag to reposition.',
        balanced:'Amr follows taps and scrolling, greets you and reacts to your work. He stays in place and rests while you read.',
        playful:'Adds playful gestures, idle scenes and throws. Amr still gives priority to your work.',
        quiet:'A still companion. Tap for chat or drag to reposition.'
    };
    const saved = window.safeStorage?.get('amr-style');
    let mode = Object.hasOwn(modes,saved) ? saved : 'balanced';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const selector = document.getElementById('amr-style');
    const info = document.getElementById('amr-style-info');
    const surprise = document.querySelector('[data-amr-surprise]');
    const stage = document.querySelector('.amr-page-figure');
    const typing = () => document.activeElement?.matches('input,textarea,select,[contenteditable=true],[role=slider]');
    const paused = () => document.hidden || reduced.matches || mode === 'quiet' || !window.AmrStage?.eligible();
    let playing, lastIdle = 0, lastAction = Date.now(), idleTimer, recent = [], lastGesture = 0;
    let previewTimer, struggleTimer, lastHint, greetingTimer, hiddenAt;
    let unanswered=0;
    const welcomeUntil = Date.now() + 20000;
    const resting = () => unanswered >= 2;
    const movementHelp=document.getElementById('amr-movement-help');
    const fullHelp=movementHelp?.textContent;
    // Consult the visible receipt at playback, including for delayed rewards
    // scheduled before the reader changed the result or opened another task.
    function cautious(result=window.AmrToolActivity?.lastOutcome?.() || window.AmrPose?.current?.activity) {
        return !!result && !result.historical && (result.tone==='caution' || result.phase==='worse');
    }
    const easterEggs = ['selfie','polish','drop-pen','mirror','catch-pointer','where-were-you','present','peek','little-book','fix-hair','late'];
    const periods = {
        dawn:['stretch','straighten'], morning:['coffee-break','clock-in','straighten'],
        midday:['lunch-break','late'], afternoon:['tea','check-math','present','erase'],
        sunset:['pack-up','clock-in'], evening:['pack-up','little-book','mirror'], night:['sleepy','little-book']
    };
    function cancel() {
        playing = null;
        window.dispatchEvent(new Event('amr-life-cancel'));
    }
    const idleGestures = ['straighten','clock-in','fix-hair'];
    function offer(pose,{priority = 1, caption = '', duration = 2400} = {}, idleCue = false) {
        const now = Date.now();
        if (window.AmrScenes?.allowed?.(pose)===false) return false;
        // Only this module's silent reading cues may interrupt a Balanced rest.
        if (mode !== 'playful' && priority < 3 && !(idleCue && mode === 'balanced')) return false;
        if (/^(?:graduate(?:-ten)?|progress-chart|five-tools|chapter-done|quiz-passed|trophy-selfie|selfie|cheer|celebrate|feel-(?:proud|playful|impressed)-\d+)$/.test(pose) && cautious()) return false;
        if (paused() || window.AmrStage.busy() || !window.AmrArt?.has(pose) ||
            typing() && priority < 5 ||
            playing && playing.until > now && playing.priority > priority) return false;
        if (priority < 3 && playing?.pose === pose && now < playing.until + 1600) return false;
        const detail = {pose, duration, caption:typing() ? '' : caption, source:'life', played:false};
        window.dispatchEvent(new CustomEvent('amr-life-play',{detail}));
        if (!detail.played) return false;
        playing = {pose,priority,until:now+duration};
        recent = [pose,...recent.filter(p => p !== pose)].slice(0,5);
        window.AmrAwareness?.played(pose);
        return true;
    }
    function choose(list) {
        const fresh = list.filter(p => !recent.includes(p));
        const options = fresh.length ? fresh : list.filter(p => p !== recent[0]);
        return options[Math.floor(Math.random()*options.length)];
    }
    function surroundings(scenes) {
        const given = kind => scenes.find(s => s.kind === kind)?.pose;
        const time = scenes.find(s=>s.kind==='time')?.period || given('time')?.slice(5);
        const sky = given('weather')?.slice(8);
        const special = given('invitation') || given('occasion');
        const options = [];
        if (special) options.push('encore-' + special);
        if (window.AmrCharacter) {
            if (special === 'holiday-ramadan') options.unshift('iftar-clock');
            if (special === 'holiday-ramadanDates') options.unshift('offer-dates');
            if (special === 'holiday-eidFitrEnvelope') options.unshift('gift-envelope');
        }
        const fasting = window.AmrScenes?.fasting?.(scenes) ?? (given('occasion') === 'holiday-ramadan' && !given('invitation'));
        if (sky === 'wind') options.push(time === 'morning' && !fasting ? 'catch-coffee' : 'catch-papers');
        if (sky === 'hot' && !fasting) options.push('hydrate');
        if (sky === 'hot' && window.AmrCharacter) options.push(fasting?'summer-jacket':'cool-lemonade');
        if (sky === 'rain' || sky === 'drizzle') {
            if(window.AmrOffice?.hasProp?.('umbrella')) options.push('make-umbrella');
            options.push('dry-umbrella');
        }
        if (sky === 'snow' || sky === 'cold') options.push('warm-hands');
        if (sky) options.push('encore-weather-' + sky);
        if (time) options.push(given('time')==='stretch'?'stretch':'encore-time-' + time,...(periods[time] || []));
        return options.filter(p=>window.AmrScenes?.allowed?.(p,scenes)!==false);
    }
    function idle() {
        clearTimeout(idleTimer);
        const balanced = mode === 'balanced';
        const delay = balanced ? (lastIdle ? 14000 : 3600) : 45000;
        const now = Date.now();
        if (resting() || document.hidden || reduced.matches || !balanced && mode !== 'playful') return;
        const remaining = Math.max(lastAction + delay,lastIdle + delay*1.7) - now;
        if (remaining > 0) { idleTimer = setTimeout(idle,remaining); return; }
        const pose = window.AmrPose?.current?.pose || '';
        if (!paused() && !typing() && !pose.startsWith('tool-') && pose !== 'reading' && !document.querySelector('#app-options-panel:not([style*="display: none"]):focus-within')) {
            if (balanced) {
                const next = !lastIdle && now < welcomeUntil ? 'wave' :
                    idleGestures.find(pose => !recent.slice(0, 2).includes(pose));
                if (!cautious() && offer(next, {duration: next === 'wave' ? 1450 : 2400}, true)) {
                    lastIdle = now;
                    unanswered++;
                }
                if (!resting()) idleTimer = setTimeout(idle, 14000);
                return;
            }
            const options = surroundings(window.AmrPose?.scenes || []);
            const explore = !options.length || Math.random() < .24;
            const next = window.AmrAwareness ? window.AmrAwareness.next(options,explore,recent) :
                (explore ? choose(easterEggs) : options.find(p => !recent.includes(p)));
            if (!next || recent.includes(next)) { idleTimer=setTimeout(idle,delay); return; }
            const caption=window.AmrAwareness?.review?.(next) || '';
            if (next && offer(next,{caption,duration:caption?4400:next === 'sleepy' ? 3550 : 3050})) {
                lastIdle = now;
                // A stationary reader owes the mascot no response.
                unanswered++;
                if (resting()) return;
            }
        }
        idleTimer = setTimeout(idle,delay);
    }
    function preference() {
        document.documentElement.dataset.amrMode = mode;
        if (selector) selector.value = mode;
        if (info) info.textContent = reduced.matches ? 'Your device’s reduced motion setting keeps Amr still.' : modes[mode];
        const tips = document.querySelector('[data-amr-hold-tips]');
        if (movementHelp) movementHelp.textContent = reduced.matches || mode==='quiet' || mode==='professional'
            ? 'Tap to chat. Drag or use arrow keys to reposition.' : fullHelp;
        if (tips) tips.hidden = reduced.matches || mode === 'quiet' || mode === 'professional';
        if (surprise) surprise.hidden = reduced.matches || mode === 'quiet' || window.safeStorage?.get('amr-page-visible') === 'false';
    }
    function activate(next) {
        if (!Object.hasOwn(modes,next)) return;
        mode = next;
        unanswered=0;
        clearTimeout(greetingTimer);
        clearTimeout(previewTimer);
        resetHints();
        window.safeStorage?.set('amr-style',mode);
        preference();
        cancel();
        lastAction = Date.now();
        window.dispatchEvent(new CustomEvent('amr-mode-change',{detail:{mode}}));
        idle();
    }
    window.AmrLife = Object.freeze({get mode(){return mode;},offer,surroundings,cautious});
    selector?.addEventListener('change',()=>activate(selector.value));
    document.querySelector('[data-amr-page-toggle]')?.addEventListener('click',()=>queueMicrotask(preference));
    reduced.addEventListener('change',()=>{
        clearTimeout(greetingTimer);
        clearTimeout(previewTimer);
        resetHints();
        preference();cancel();idle();
    });
    function surpriseMe() {
        clearTimeout(previewTimer);
        const until = Date.now()+5100;
        function play() {
            if (paused()) return;
            if (!offer(window.AmrAwareness?.surprise(recent) || choose(easterEggs), {priority:5,duration:3200}) && Date.now()<until)
                previewTimer = setTimeout(play,260);
        }
        previewTimer = setTimeout(play,200);
    }
    surprise?.addEventListener('click',surpriseMe);
    function attend(e) {
        lastAction = Date.now();
        if (e.type === 'pointermove') return;
        clearTimeout(greetingTimer);
        if (e.type!=='focusin' && e.type!=='wheel' && e.type!=='scroll') {
            const restart=resting();
            unanswered=0;
            if (restart) idle();
        }
        clearTimeout(struggleTimer);
        clearTimeout(previewTimer);
        if (playing && (playing.priority < 3 || typing() || e.type === 'input' || e.type === 'pointerdown')) cancel();
    }
    for (const name of ['pointermove','pointerdown','keydown','input','focusin','wheel','scroll'])
        document.addEventListener(name,attend,{capture:true,passive:true});
    window.addEventListener('amr-pose-change', event => {
        const {pose,activity} = event.detail;
        if (activity?.phase === 'invalid') failure(activity.tool);
        else if (failedTool && pose !== 'tool-' + failedTool) resetHints();
        if (['tool-input','tool-result','thinking'].includes(pose)) {
            lastAction = Date.now();
            cancel();
        }
    });
    window.addEventListener('amr-tool-hover',event => {
        if (mode !== 'playful') return;
        const tool = event.detail?.tool;
        if (!tool) {
            if (playing?.pose.startsWith('tool-')) cancel();
        } else if (window.AmrPose?.current?.pose !== 'tool-'+tool) {
            offer('tool-'+tool,{priority:2,duration:1650});
        }
    });
    // An acknowledgement on a real validation failure. No profiling, field
    // contents, automated edits or unsolicited chat.
    let failures = 0, lastFailure = 0, failedTool;
    function resetHints() {
        clearTimeout(struggleTimer);
        failures = 0;
        failedTool = undefined;
        lastFailure = 0;
        if (playing?.pose === 'hint') cancel();
    }
    function failure(tool) {
        if (mode !== 'playful' || reduced.matches || help) return;
        const now = Date.now();
        if (!tool || failedTool === tool && now-lastFailure < 550) return;
        failures = failedTool === tool && now-lastFailure < 25000 ? failures+1 : 1;
        failedTool = tool;
        lastFailure = now;
        if (failures < 2 || now - (lastHint || 0) < 45000) return;
        clearTimeout(struggleTimer);
        struggleTimer = setTimeout(() => {
            if (mode === 'playful' && !help && lastFailure === now &&
                window.AmrPose?.current?.pose === 'tool-' + tool && Date.now()-lastAction > 1800 &&
                offer('hint',{priority:2,caption:'Tap me for help with this step.'})) lastHint = Date.now();
        },2550);
    }
    // Field-specific guidance lives in the form, where it works even when
    // the keyboard is open or all mascot animation has been disabled.
    const dismissed=new WeakSet();
    const invalidFields=new Set();
    let help,helpField,validationTimer;
    function clearHelp() {
        if (!help) return;
        const ids=(helpField.getAttribute('aria-describedby') || '').split(/\s+/).filter(id=>id && id!=='amr-field-advice-text');
        if (ids.length) helpField.setAttribute('aria-describedby',ids.join(' '));
        else helpField.removeAttribute('aria-describedby');
        help.remove();
        help=helpField=null;
    }
    function fieldAdvice(field) {
        const shop=field.id?.match(/^shop-(own|rival)-(clicks|screens|fields|timeMin)$/);
        if (field.validity?.badInput) return field.validationMessage || 'Enter a valid value.';
        if (shop && field.validity?.valueMissing) {
            const item={clicks:'clicks',screens:'screens',fields:'fields',timeMin:'minutes'}[shop[2]];
            return 'Enter the number of '+item+' for '+(shop[1]==='rival'?'the rival app':'your app')+'. Use 0 if none were needed.';
        }
        if (field.validity?.rangeUnderflow) return 'Use a value of at least '+field.min+'.';
        if (field.validity?.rangeOverflow) return 'Use a value of at most '+field.max+'.';
        if (field.validity?.stepMismatch && field.step==='1' && Number.isInteger(Number(field.min))) return 'Use a whole number without decimals.';
        const label=(field.getAttribute('aria-label') || field.labels?.[0]?.textContent || '').trim().replace(/\s+/g,' ').slice(0,75);
        if (label && field.validity?.valueMissing) return 'Complete “'+label+'” before continuing.';
        return field.validationMessage || 'Check this field before continuing.';
    }
    function suggest(field) {
        if (field===helpField && help?.isConnected) return;
        clearTimeout(struggleTimer);
        clearHelp();
        if (dismissed.has(field)) return;
        helpField=field;
        help=document.createElement('div');
        help.id='amr-field-advice';
        help.className='amr-field-advice';
        const text=document.createElement('span'),close=document.createElement('button');
        text.id='amr-field-advice-text';
        text.setAttribute('role','status');
        close.type='button';close.setAttribute('aria-label','Dismiss field hint');close.textContent='×';
        close.addEventListener('click',()=>{dismissed.add(field);clearHelp();field.focus({preventScroll:true});});
        help.append(text,close);
        const cell=field.closest('td');
        const row=cell?.closest('tr');
        if (row) {
            const extra=document.createElement('tr'),slot=document.createElement('td');
            slot.colSpan=Array.from(row.cells).reduce((sum,c)=>sum+c.colSpan,0);
            // Browsers usually anchor the native validity bubble below
            // the focused control. Keep the hint visible above its row.
            slot.append(help);extra.append(slot);row.before(extra);
            help=extra;
        } else (field.closest('label') || field).before(help);
        const old=field.getAttribute('aria-describedby');
        field.setAttribute('aria-describedby',[old,text.id].filter(Boolean).join(' '));
        text.textContent=fieldAdvice(field);
    }
    for (const type of ['input','change']) document.addEventListener(type,event=>{
        dismissed.delete(event.target);
        invalidFields.delete(event.target);
        if (event.target===helpField) clearHelp();
    },true);
    function resetAdvice() {
        resetHints();
        clearTimeout(validationTimer);
        invalidFields.clear();
        clearHelp();
    }
    document.addEventListener('reset',resetAdvice,true);
    window.addEventListener('amr-sync-scope-change',resetAdvice);
    window.addEventListener('amr-task-changing',resetAdvice);
    window.addEventListener('hashchange',resetAdvice);
    // A submission fires one invalid event per field. Microtasks may run
    // between them. Wait until native validation has chosen the first focus.
    function showInvalidField() {
        const fields=[...invalidFields].filter(field=>field.isConnected && field.validity &&
            !field.validity.valid && field.getClientRects().length);
        invalidFields.clear();
        if (!fields.length) return;
        suggest(fields.includes(document.activeElement)?document.activeElement:fields[0]);
    }
    document.addEventListener('invalid', event => {
        if (!event.target.closest?.('#app-content') || event.target.type === 'password') return;
        invalidFields.add(event.target);
        clearTimeout(validationTimer);
        validationTimer=setTimeout(showInvalidField,0);
        if (help) return;
        const state = window.AmrPose?.current;
        failure(state?.activity?.tool || (state?.pose.startsWith('tool-') && state.pose.slice(5)));
    },true);
    // Only play the cursor trick when a mouse actually loiters beside him.
    stage?.addEventListener('pointerenter', e => {
        if (mode !== 'playful' || e.pointerType !== 'mouse' || Date.now()-lastGesture<24000) return;
        const start = Date.now();
        setTimeout(() => {
            if (mode === 'playful' && !window.AmrPose?.current?.pose?.startsWith('tool-') && stage.matches(':hover') && !stage.matches(':active') && start>=lastAction-250 &&
                offer('catch-pointer',{priority:2,duration:1950})) lastGesture = Date.now();
        },630);
    });
    document.addEventListener('visibilitychange',()=>{
        clearTimeout(greetingTimer);
        if (document.hidden) {
            hiddenAt=Date.now();clearTimeout(previewTimer); resetHints(); cancel();
        } else {
            const elapsed = Date.now()-hiddenAt;
            hiddenAt=undefined;
            lastAction = Date.now();
            const current=window.AmrPose?.current;
            if (mode==='playful' && elapsed >= 60000 && elapsed < 1800000 && current && !current.pose.startsWith('tool-')) {
                unanswered=0;
                greetingTimer=setTimeout(()=>{
                    if (window.AmrPose?.current===current && !typing() && !paused())
                        offer('welcome-back',{priority:2,duration:1650});
                },350);
            }
        }
        idle();
    });
    preference();
    idle();
})();
