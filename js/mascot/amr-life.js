/* Transient reactions have a single owner. User input and actual tool output
   interrupt an idle scene. A missed scene never queues behind someone's work. */
(() => {
    'use strict';
    const modes = {
        professional:'A discreet review of results. Tap to chat or drag to reposition.',
        balanced:'Amr follows your gestures and reacts to your work. Hold his jacket, then release for a high five. Tap to chat.',
        playful:'Amr reacts as you point, scroll, copy and tap. Wave beside him, or hold his head for a pat.',
        quiet:'A still companion. Tap for chat or drag to reposition.'
    };
    const saved = window.safeStorage?.get('amr-style');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const selector = document.getElementById('amr-style');
    // The settings offer one switch, still or moving. A 'balanced' left by that
    // switch means moving, so it gets every reaction like a first visit does.
    const lively = saved === 'balanced' && selector?.type === 'checkbox';
    let mode = Object.hasOwn(modes,saved) && !lively ? saved : 'playful';
    const info = document.getElementById('amr-style-info');
    const surprise = document.querySelector('[data-amr-surprise]');
    const stage = document.querySelector('.amr-page-figure');
    const typing = () => document.activeElement?.matches('input,textarea,select,[contenteditable=true],[role=slider]');
    const paused = () => document.hidden || reduced.matches || mode === 'quiet' || !window.AmrStage?.eligible();
    let playing, lastIdle = 0, lastAction = Date.now(), idleTimer, recent = [];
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
    const easterEggs = ['play-ball','play-music','play-phone','selfie','polish','drop-pen','mirror','catch-pointer','where-were-you','present','peek','little-book','fix-hair','late'];
    const periods = {
        dawn:['stretch','straighten'], morning:['coffee-break','clock-in','straighten'],
        midday:['lunch-break','late'], afternoon:['tea','check-math','present','erase'],
        sunset:['pack-up','clock-in'], evening:['pack-up','little-book','mirror'], night:['sleepy','little-book']
    };
    function cancel() {
        playing = null;
        window.dispatchEvent(new Event('amr-life-cancel'));
    }
    const idleGestures = ['straighten','hands-free','glance-left'];
    function offer(pose,{priority = 1, caption = '', duration = 2400} = {}, idleCue = false) {
        const now = Date.now();
        if (window.AmrRest?.active && priority < 5) return false;
        if (window.AmrScenes?.allowed?.(pose)===false) return false;
        // Only this module's silent reading cues may interrupt a Balanced rest.
        if (mode !== 'playful' && priority < 3 && !(idleCue && mode === 'balanced')) return false;
        if (/^(?:graduate(?:-ten)?|progress-chart|five-tools|chapter-done|quiz-passed|trophy-selfie|selfie|cheer|celebrate|feel-(?:proud|playful|impressed)-\d+)$/.test(pose) && cautious()) return false;
        if (paused() || window.AmrStage.busy() || !window.AmrArt?.has(pose) ||
            typing() && priority < 5 ||
            playing && playing.until > now && playing.priority > priority) return false;
        if (priority < 3 && playing?.pose === pose && now < playing.until + 1600) return false;
        const vote = window.AmrBehavior?.decide(priority === 3 ? 'milestone' : 'life',pose,duration,priority);
        if (vote && !vote.allowed) return false;
        duration=vote?.duration ?? duration;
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
    // A pastime is his own idea, so it only uses the drawings with a real neck.
    // The weather and the occasion of the day still show their own scene.
    const drawn = pose => window.AmrArt?.complete?.(pose) !== false;
    function surroundings(scenes) {
        const given = kind => scenes.find(s => s.kind === kind)?.pose;
        const time = scenes.find(s=>s.kind==='time')?.period || given('time')?.slice(5);
        const sky = given('weather')?.slice(8);
        const special = given('invitation') || given('occasion');
        const options = [];
        const idea = (...poses) => options.push(...poses.filter(drawn));
        const variation = pose => window.AmrScenes?.extraIds?.includes(pose) ? pose : 'encore-' + pose;
        if (special) options.push(variation(special));
        if (sky === 'storm') options.push('weather-storm');
        if (sky === 'downpour' || sky === 'scorch') options.push(given('weather'));
        options.push(...scenes.filter(scene => scene.kind === 'season').map(scene => scene.pose));
        if (window.AmrCharacter) {
            if (special === 'holiday-ramadan') options.unshift('iftar-clock');
            if (special === 'holiday-ramadanDates') options.unshift('offer-dates');
            if (special === 'holiday-eidFitrEnvelope') options.unshift('gift-envelope');
        }
        const fasting = window.AmrScenes?.fasting?.(scenes) ?? (given('occasion') === 'holiday-ramadan' && !given('invitation'));
        if (sky === 'wind') idea(time === 'morning' && !fasting ? 'catch-coffee' : 'catch-papers');
        if ((sky === 'hot' || sky === 'scorch') && !fasting) idea('hydrate');
        if ((sky === 'hot' || sky === 'scorch') && window.AmrCharacter) idea(fasting?'summer-jacket':'cool-lemonade');
        if (sky === 'rain' || sky === 'drizzle' || sky === 'downpour') {
            if(window.AmrOffice?.hasProp?.('umbrella')) idea('make-umbrella');
            idea('dry-umbrella');
        }
        if (sky === 'snow' || sky === 'cold') idea('warm-hands');
        if (sky && !options.includes(given('weather'))) options.push(variation('weather-' + sky));
        if (time) idea(given('time')==='stretch'?'stretch':'encore-time-' + time,...(periods[time] || []));
        return options.filter(p=>window.AmrScenes?.allowed?.(p,scenes)!==false);
    }
    // Page senses share one cooldown. Direct gestures, task progress and
    // real outcomes are deliberately outside this budget.
    let lastCue = -Infinity, lastCueName = '';
    const cues = new Map();
    // A theme switch or a copy is the visitor's own action, so it is always answered.
    const requested = new Set(['lights','copy']);
    // So are leaving and coming back, even on a page that is drawing slowly.
    const visits = new Set(['peek','return']);
    const urgent = new Set(['offline','online','low','charging','return','help',...requested]);
    let readingSince, lastScroll = -Infinity, lastKey = -Infinity;
    function gap(now, temperament=window.AmrInteractions?.temperament?.()) {
        // A slow, sustained scroll means the reader is following the text.
        if (now-lastKey < 8000 || now-lastScroll <= 4000 && lastScroll-readingSince >= 3000) return 60000;
        return 20000 * (temperament?.cooldown || 1);
    }
    function available() {
        return !window.AmrRest?.active && mode === 'playful' && !paused() && !typing() && !cautious() &&
            !/^(tool-|thinking$|reading$|cheer$)/.test(window.AmrPose?.current?.pose || '') &&
            !document.querySelector('#app-options-panel:not([style*="display: none"]):focus-within');
    }
    // With a tool open he still answers what the visitor does to the page. The
    // pastimes, the weather and the naps wait until the tool is put away.
    const atWork = new Set(['lights','copy','peek','return','offline','online']);
    const besideTool = () => mode === 'playful' && !document.hidden && !reduced.matches && !!window.AmrStage.work &&
        /^tool-(?!(?:input|result)$)/.test(window.AmrPose?.current?.pose || '');
    function cue(key, pose, duration, cooldown = 60000, caption = '') {
        const now = Date.now();
        const working = atWork.has(key) && besideTool();
        if (!working && !available() || now - (cues.get(key) ?? -Infinity) < cooldown) return false;
        // A connection or battery recovery can follow its own alert before
        // the shared interval elapses. Never displace an active gesture.
        if (urgent.has(key)) {
            if (playing?.until > now && !(requested.has(key) && playing.pose.startsWith('spot-'))) return false;
        } else if (now-lastCue < (key === lastCueName ? 60000 : gap(now))) return false;
        const priority = requested.has(key) ? 5 : visits.has(key) ? 4 : 1;
        if (working) {
            const length = Math.max(duration,window.AmrArt?.preview?.(pose)?.duration || 0);
            if (!window.AmrStage.work(pose,length,true)) return false;
            playing = {pose,priority,until:now+length};
        } else if (!offer(pose,{duration,caption,priority})) return false;
        lastCue = now;
        lastCueName = key;
        cues.set(key,now);
        return true;
    }

    // The first two actions are the only invitations to interact. Sitting
    // and dozing are quiet resting postures, held until genuine input.
    let step = 0, restPose = '', sceneDelay = 15000 + Math.random()*15000;
    let phoneAtRest = false;
    window.addEventListener('amr-phone-rest', ({detail})=>{
        const resting = !!detail?.resting && mode === 'playful' && !document.hidden && !reduced.matches;
        if (resting === phoneAtRest) return;
        phoneAtRest = resting;
        if (!resting) {
            // The sensor owns the pickup reaction. Release the seat first.
            stand();
            step = unanswered = 0;
            lastAction = Date.now();
        }
        idle();
    });
    function posture(pose,duration=0) {
        if (!stage?.dispatchEvent || !available() || window.AmrStage.busy() ||
            !window.AmrArt?.has(pose) || playing?.until > Date.now()) return false;
        // A first pointer glance can track a wake-up but must not cut it short.
        const detail = {pose,duration,source:duration ? 'waking' : 'rest',played:false};
        stage.dispatchEvent(new CustomEvent('amr-life',{detail}));
        return detail.played;
    }
    function stand(respond=false) {
        if (!restPose) return;
        restPose = '';
        stage.dispatchEvent(new Event('amr-rest-stop'));
        if (respond) posture('wake',2300);
    }
    // Reuse the Office greeting's prior visit. On a first morning visit the
    // stretch replaces the normal pastime instead of adding a second greeting.
    const arrival = new Date(Date.now());
    const previousVisit = Number(window.safeStorage?.get('amr-visit-v1'));
    let morning = arrival.getHours() >= 5 && arrival.getHours() < 11 &&
        new Date(previousVisit).toDateString() !== arrival.toDateString();
    function pastime() {
        if (morning) {
            morning = false;
            const now = new Date(Date.now());
            if (now.getHours() < 11 && arrival.toDateString() === now.toDateString()) return 'stretch';
        }
        const options = surroundings(window.AmrPose?.scenes || []);
        const explore = !options.length || Math.random() < .24;
        const pose = window.AmrAwareness ? window.AmrAwareness.next(options,explore,recent) :
            (explore ? choose(easterEggs.filter(drawn)) : options.find(p => !recent.includes(p)));
        // Reserve sleep for the next step and avoid changing clothes on a pause.
        if (!pose || recent.includes(pose) || ['sleepy','spreadsheet-nap','summer-jacket'].includes(pose))
            return choose(['straighten','fix-hair','turn-page','peek'],recent);
        return pose;
    }
    function playfulIdle(now) {
        if (step >= 3 || step < 2 && resting()) return;
        const h = new Date(now).getHours();
        const temperament = window.AmrInteractions?.temperament?.();
        const pace = (h >= 23 || h < 5 ? .6 : 1) * (phoneAtRest ? .4 : 1) * (temperament?.pace || 1);
        const at = [sceneDelay,45000*pace,90000*pace];
        // Skip a pastime if the next action is already a yawn.
        // Planning to skip a late pastime must not mark a gesture as played.
        // Otherwise a tool returning to rest can erase the validation timer.
        const target = !step && Math.max(lastAction+sceneDelay,lastCue+gap(now,temperament)) >= lastAction+at[1] ? 1 : step;
        // A network cue may briefly borrow a seat. Keep the original idle
        // clock, but wait for the expression to finish rather than skip a rest.
        const due = Math.max(lastAction + at[target],target < 2 ? lastCue + gap(now,temperament) :
            (playing?.until || 0) + 40);
        nextScene = due;
        if (due > now) { idleTimer = setTimeout(idle,due-now); return; }
        if (!available() || window.AmrStage.listening || !restPose && window.AmrStage.busy()) {
            stand();
            step = 0;
            lastAction = now;
            if (!resting()) idleTimer = setTimeout(idle,sceneDelay);
            return;
        }
        step = target;
        if (step < 2) {
            if (step === 0 ? cue('pastime',pastime(),3050,120000) : cue('yawn','sleepy',3050)) unanswered++;
        } else {
            stand();
            if (posture('doze')) restPose = 'doze';
        }
        step++;
        playfulIdle(now);
    }
    // Nobody stands like a statue. Between the scenes he shifts his weight, puts
    // his hands in his pockets, sets a cuff right or looks around. None of it is an invitation,
    // so it never counts as one and never delays a scene.
    const smallActs = ['shift-weight','glance-left','hands-free','shift-weight','glance-up','fidget','shift-weight','glance-right','watch-overhead','straighten'];
    let smallTimer, smallTurn = Math.floor(Math.random()*smallActs.length), nextScene = 0;
    function small() {
        clearTimeout(smallTimer);
        if (mode !== 'playful' || step > 1) return;
        smallTimer = setTimeout(() => {
            const pose = smallActs[smallTurn%smallActs.length], length = window.AmrArt?.preview?.(pose)?.duration || 2400;
            if (step < 2 && !restPose && !window.AmrStage.listening && nextScene-Date.now() > length+500 && posture(pose,length)) smallTurn++;
            small();
        },8000+6000*Math.random());
    }
    function idle() {
        clearTimeout(idleTimer);
        clearTimeout(smallTimer);
        const now = Date.now();
        if (document.hidden || reduced.matches) return;
        if (mode === 'playful') { playfulIdle(now); return small(); }
        if (mode !== 'balanced' || resting()) return;
        const delay = lastIdle ? 14000 : 3600;
        const remaining = Math.max(lastAction + delay,lastIdle + delay*1.7) - now;
        if (remaining > 0) { idleTimer = setTimeout(idle,remaining); return; }
        const pose = window.AmrPose?.current?.pose || '';
        if (!paused() && !typing() && !pose.startsWith('tool-') && pose !== 'reading' &&
            !document.querySelector('#app-options-panel:not([style*="display: none"]):focus-within')) {
            const next = !lastIdle && now < welcomeUntil ? 'wave' :
                idleGestures.find(pose => !recent.slice(0, 2).includes(pose));
            if (!cautious() && offer(next, {duration: next === 'wave' ? 1450 : 2400}, true)) {
                lastIdle = now;
                unanswered++;
            }
        }
        if (!resting()) idleTimer = setTimeout(idle,delay);
    }
    function preference() {
        stopCheck();
        clearTimeout(networkTimer);
        hiddenChange = undefined;
        noticed = false;
        warmNetwork();
        monitorPower();
        phoneAtRest = false;
        resetWork();
        forgetTaps();
        document.documentElement.dataset.amrMode = mode;
        if (selector?.type === 'checkbox') selector.checked = mode === 'quiet';
        else if (selector) selector.value = mode;
        if (info) info.textContent = reduced.matches ? 'Your device’s reduced motion setting keeps Amr still.' : modes[mode];
        const tips = document.querySelector('[data-amr-hold-tips]');
        if (movementHelp) movementHelp.textContent = reduced.matches || mode==='quiet' || mode==='professional'
            ? 'Tap to chat. Drag or use arrow keys to reposition.' : fullHelp;
        if (tips) tips.hidden = reduced.matches || mode === 'quiet' || mode === 'professional';
        if (surprise) surprise.hidden = reduced.matches || mode === 'quiet' || window.safeStorage?.get('amr-page-visible') === 'false';
    }
    function activate(next) {
        if (!Object.hasOwn(modes,next)) return;
        stand();
        clearSenses();
        pendingThemeUntil = 0;
        step = 0;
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
    selector?.addEventListener('change',()=>activate(selector.type === 'checkbox' ? (selector.checked ? 'quiet' : 'playful') : selector.value));
    document.querySelector('[data-amr-page-toggle]')?.addEventListener('click',()=>queueMicrotask(preference));
    reduced.addEventListener('change',()=>{
        clearTimeout(greetingTimer);
        clearTimeout(previewTimer);
        resetHints();
        preference();cancel();resetSenses();
    });
    function surpriseMe() {
        clearTimeout(previewTimer);
        const until = Date.now()+5100;
        function play() {
            if (paused()) return;
            if (!offer(window.AmrAwareness?.surprise(recent) || choose(easterEggs.filter(drawn)), {priority:5,duration:3200}) && Date.now()<until)
                previewTimer = setTimeout(play,260);
        }
        previewTimer = setTimeout(play,200);
    }
    surprise?.addEventListener('click',surpriseMe);
    function attend(e) {
        lastAction = Date.now();
        if (step || restPose) {
            stand((e.type==='pointermove' || e.type==='pointerdown' || e.type==='keydown') &&
                !stage?.contains?.(e.target) && !e.target?.closest?.('button,a,input,select,textarea,[contenteditable],dialog'));
            // Waking by moving the mouse need not invite two more performances.
            // He may still sit and sleep again if the reader goes away.
            step = e.type === 'pointermove' && resting() ? 2 : 0;
            sceneDelay = 15000 + Math.random()*15000;
            idle();
        }
        if (e.type === 'pointermove') {
            if (press && moved(e)) forgetTaps();
            return;
        }
        clearSenses();
        if (e.type === 'pointerdown') beginTap(e);
        else if (e.type !== 'focusin' || e.target?.id !== 'app-content') forgetTaps();
        if (e.isTrusted && e.type === 'keydown' && mode === 'playful') lastKey = lastAction;
        if (e.isTrusted && (e.type === 'pointerdown' || e.type === 'keydown' && !e.repeat)) work();
        clearTimeout(greetingTimer);
        if (e.type!=='focusin' && e.type!=='wheel' && e.type!=='scroll') {
            const restart=resting();
            unanswered=0;
            if (restart) idle();
        }
        clearTimeout(struggleTimer);
        clearTimeout(previewTimer);
        // The page button reads the live pose before handing the scene to chat.
        if (playing && stage?.contains?.(e.target) && ['pointerdown','focusin','keydown'].includes(e.type)) return;
        if (playing && (playing.priority < 3 || typing() || e.type === 'input' || e.type === 'pointerdown')) cancel();
    }
    for (const name of ['pointermove','pointerdown','keydown','input','focusin','wheel','scroll'])
        document.addEventListener(name,attend,{capture:true,passive:true});
    window.addEventListener('amr-pose-change', event => {
        const {pose,activity} = event.detail;
        if (restPose || step) resetSenses();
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
    // Only a field that actually received inline advice can earn a nod.
    // Keep the field identity until blur, never its contents or a result.
    let correction, correctionTimer, lastNod = -Infinity;
    function toolForCorrection(state = window.AmrPose?.current) {
        if (state?.pose === 'tool-input') return state.activity?.tool;
        return state?.pose !== 'tool-result' && state?.pose?.startsWith('tool-') ? state.pose.slice(5) : null;
    }
    function forgetCorrection() {
        clearTimeout(correctionTimer);
        correctionTimer = correction = null;
    }
    function acknowledgeCorrection() {
        const candidate = correction;
        clearTimeout(correctionTimer);
        correctionTimer = setTimeout(() => {
            forgetCorrection();
            const {field,tool,changed} = candidate;
            if (paused() || typing() || cautious() || window.AmrRest?.active ||
                mode === 'professional' || tool !== toolForCorrection() ||
                !field.isConnected || field.disabled || field.readOnly || !field.validity?.valid ||
                !field.getClientRects().length || field.getAttribute('aria-invalid') === 'true' ||
                field.closest('dialog,[inert],[aria-hidden=true]') || help || !changed ||
                Date.now()-changed > 6000 || Date.now()-lastNod < 5000) return;
            lastNod = Date.now();
            window.dispatchEvent(new Event('amr-field-corrected'));
        }, 350);
    }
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
        close.addEventListener('click',()=>{dismissed.add(field);forgetCorrection();clearHelp();field.focus({preventScroll:true});});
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
        } else (field.closest('[data-field-advice-group]') || field.closest('label') || field).before(help);
        const old=field.getAttribute('aria-describedby');
        field.setAttribute('aria-describedby',[old,text.id].filter(Boolean).join(' '));
        text.textContent=fieldAdvice(field);
    }
    for (const type of ['input','change']) document.addEventListener(type,event=>{
        if (correction) {
            const field = event.target;
            if (field !== correction.field || !event.isTrusted) forgetCorrection();
            else {
                clearTimeout(correctionTimer);
                correctionTimer = null;
                correction.changed = !event.isComposing && field.validity?.valid ? Date.now() : 0;
                if (correction.changed && document.activeElement !== field) acknowledgeCorrection();
            }
        }
        dismissed.delete(event.target);
        invalidFields.delete(event.target);
        if (event.target===helpField) clearHelp();
    },true);
    document.addEventListener('focusout',event=>{
        if (correction?.changed && correction.field === event.target) acknowledgeCorrection();
    },true);
    window.addEventListener('amr-pose-change',({detail})=>{
        if (correction && (correction.tool !== toolForCorrection(detail) ||
            detail.activity?.phase === 'calculating')) forgetCorrection();
    });
    for (const type of ['amr-mode-change','amr-rest-change','pagehide'])
        window.addEventListener(type,forgetCorrection);
    document.addEventListener('visibilitychange',forgetCorrection);
    reduced.addEventListener('change',forgetCorrection);
    function resetAdvice() {
        forgetCorrection();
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
        const field=fields.includes(document.activeElement)?document.activeElement:fields[0];
        suggest(field);
        const tool = toolForCorrection();
        if (field === helpField && tool && !reduced.matches && (mode === 'balanced' || mode === 'playful'))
            correction = {field,tool};
    }
    document.addEventListener('invalid', event => {
        if (!event.target.closest?.('#app-content') || event.target.type === 'password') return;
        forgetCorrection();
        invalidFields.add(event.target);
        clearTimeout(validationTimer);
        validationTimer=setTimeout(showInvalidField,0);
        if (help) return;
        const state = window.AmrPose?.current;
        failure(state?.activity?.tool || (state?.pose.startsWith('tool-') && state.pose.slice(5)));
    },true);
    // Read only the action, never the selection, clipboard, or field value.
    document.addEventListener('copy', event => {
        if (!event.isTrusted || !event.target?.closest?.('#app-content') ||
            event.target.closest('input,textarea,[contenteditable],dialog')) return;
        cue('copy','keep-quote',2840,30000);
    });
    let peekTimer, endTimer, themeTimer, peeking = false;
    const ended = new Set();
    function clearSenses() {
        if (correctionTimer) forgetCorrection();
        clearTimeout(peekTimer);
        clearTimeout(endTimer);
        clearTimeout(themeTimer);
        clearTimeout(stretchTimer);
        clearTimeout(focusTimer);
        clearTimeout(helpTimer);
        clearTimeout(networkTimer);
        peeking = false;
    }
    // Only deliberate input counts towards a stretch. Track elapsed time,
    // never which keys were pressed or what was entered.
    let workSince, lastWork = -Infinity, stretchTimer;
    let focusTimer;
    const edits = new Map();
    function resetWork() {
        lastKey = lastWork = lastScroll = -Infinity;
        edits.clear();
        clearTimeout(focusTimer);
    }
    // Count edits per minute instead of inspecting characters or keys.
    // Input events include phone keyboards and composed text.
    function writing(target) {
        return target?.matches?.('textarea,input:not([type]),input[type=text],[contenteditable=true]') &&
            target.closest('#app-content') && !target.closest('dialog,.vip-access-form,[autocomplete]');
    }
    document.addEventListener('input',e=>{
        if (mode !== 'playful' || reduced.matches || document.hidden || !e.isTrusted || e.isComposing ||
            !writing(e.target) || window.AmrPose?.current?.pose.startsWith('tool-')) return;
        lastKey = Date.now();
        const minute = Math.floor(lastKey/60000);
        for (const n of edits.keys()) if (minute-n >= 10) edits.delete(n);
        edits.set(minute, (edits.get(minute) || 0)+1);
    },true);
    document.addEventListener('focusout',e=>{
        if (!edits.size || !writing(e.target)) return;
        const minute = Math.floor(Date.now()/60000);
        let count = 0;
        for (const [n,amount] of edits) if (minute-n < 10) count += amount;
        if (count < 300) return;
        edits.clear();
        // Leave the keyboard alone and drop the cue if the reader moves on.
        focusTimer = setTimeout(()=>cue('focus','feel-focused-1',1600,1800000),550);
    },true);
    function work() {
        if (mode !== 'playful' || reduced.matches || document.hidden) return;
        if (lastAction - lastWork >= 180000) workSince = lastAction;
        lastWork = lastAction;
        if (lastWork-workSince >= 25*60000 && lastWork-(cues.get('stretch') ?? -Infinity) >= 3600000)
            stretchTimer = setTimeout(()=>{
                if (cue('stretch','stretch',2600,3600000)) workSince = lastWork;
            },1000);
    }

    // Count completed, stationary single-finger taps on inert content only.
    const helped = new Set();
    const control = 'a,button,label,input,select,textarea,summary,form,nav,dialog,audio,video,canvas,svg,[contenteditable],[role],[onclick],[\\@click],[x-on\\:click],[tabindex]:not(#app-content),[draggable=true],[data-tool-id]';
    const zoomed = () => Math.abs((window.visualViewport?.scale ?? 1)-1) > .01;
    const routeKey = () => window.location?.hash || 'book';
    let press, taps = [], helpTimer, expiry;
    const moved = e => e.pointerId !== press.id || Math.hypot(e.clientX-press.x,e.clientY-press.y) > 12;
    function forgetTaps() {
        press = null;
        taps = [];
        clearTimeout(expiry);
        clearTimeout(helpTimer);
    }
    function beginTap(e) {
        if (!e.isTrusted || !e.isPrimary || !['touch','pen'].includes(e.pointerType) || press || !available() ||
            zoomed() || routeKey().startsWith('#tool/') || helped.has(routeKey()) ||
            !e.target.closest?.('#app-content') || e.target.closest(control) ||
            window.getComputedStyle?.(e.target)?.cursor === 'pointer') return forgetTaps();
        press = {id:e.pointerId,x:e.clientX,y:e.clientY,at:lastAction};
        clearTimeout(expiry);
        expiry = setTimeout(forgetTaps,1500);
    }
    document.addEventListener('pointerup',e=>{
        if (!press) return;
        if (!e.isTrusted || moved(e) || Date.now()-press.at > 450 || zoomed()) return forgetTaps();
        taps = taps.filter(p=>press.at-p.at <= 1500 && Math.hypot(press.x-p.x,press.y-p.y) <= 32);
        taps.push(press);
        press = null;
        if (taps.length < 3) return;
        forgetTaps();
        const page = routeKey();
        helpTimer = setTimeout(()=>{
            if (page === routeKey() && !zoomed() && document.getSelection?.()?.isCollapsed !== false &&
                cue('help','hint',2700,300000,'Tap me if you need help.')) helped.add(page);
        },550);
    },{capture:true,passive:true});
    document.addEventListener('pointercancel',forgetTaps,true);
    window.visualViewport?.addEventListener?.('resize',forgetTaps);

    // The offline expression crosses two sheets. Load both while a connection
    // exists. They also contain every frame of the acknowledgement on return.
    function disconnected() {
        const nav = window.navigator;
        // Android may leave onLine true until after a new transport is selected.
        // Only "none" is conclusive. A missing or unknown type is normal.
        return nav?.onLine === false || nav?.connection?.type === 'none';
    }
    let offline = disconnected();
    let noticed = false, networkTimer, hiddenChange;
    function warmNetwork() {
        if (offline || mode !== 'playful' || document.hidden || reduced.matches ||
            window.navigator?.connection?.saveData || window.safeStorage?.get('amr-page-visible') === 'false') return;
        window.AmrArt?.warm?.('feel-concerned-1',{complete:true});
    }
    function networkCue() {
        if ((!offline && !noticed) || !available()) return;
        const now = Date.now(), key = offline ? 'offline' : 'online';
        // Limit losses, not their recovery. Each accepted loss earns exactly
        // one acknowledgement even when the previous outage lasted longer.
        const cooldown = offline ? 10000 : 0;
        if (now - (cues.get(key) ?? -Infinity) < cooldown) return;
        // Only yield our own idle posture. The stage still arbitrates holds,
        // work and sensor reactions. Do not wake a long-unattended phone.
        const prior = restPose;
        if (prior) {
            if (now - lastAction > 300000) return;
            stand();
            step = 2;
        }
        const shown = cue(key,offline ? 'feel-concerned-1' : 'agree',offline ? 1550 : 1300,cooldown);
        if (shown) noticed = offline;
        if (prior) idle();
    }
    function networkChanged(down) {
        if (offline === down) return;
        offline = down;
        clearTimeout(networkTimer);
        warmNetwork();
        if (mode !== 'playful' || reduced.matches) return;
        if (document.hidden) {
            hiddenChange = Date.now();
            return;
        }
        // A quick recovery may arrive while the concerned expression is
        // playing. Only wait for an ambient clip, never for work or a gesture.
        const delay = (playing?.until || 0)-Date.now();
        if (delay > 0 && delay <= 3100 && playing.priority === 1 && available() && !window.AmrStage.busy())
            // Settle before playfulIdle can return him to his seat (+40 ms).
            networkTimer = setTimeout(networkCue,delay+10);
        else networkCue();
    }
    // On Android a transport can stay "unknown" and onLine can stay true
    // through a complete outage. Verify only after a handoff or failed asset,
    // never on a timer. A response of any status proves the host is reachable.
    let probe, lastCheck = -Infinity, unreachable = false, leftAt;
    function stopCheck() {
        probe?.abort();
        probe = undefined;
    }
    function nativeConnection(down) {
        stopCheck();
        unreachable = false;
        networkChanged(down);
    }
    function mayCheck() {
        const nav = window.navigator;
        return mode === 'playful' && !document.hidden && !reduced.matches &&
            nav?.maxTouchPoints > 0 && !nav.connection?.saveData && window.isSecureContext &&
            window.safeStorage?.get('amr-page-visible') !== 'false' && window.fetch &&
            !disconnected() && !typing() && !document.querySelector('dialog[open]') &&
            !/^(tool-|thinking$|reading$|cheer$)/.test(window.AmrPose?.current?.pose || '');
    }
    async function verifyReachability() {
        const now = Date.now();
        if (!mayCheck() || probe || now-lastCheck < (unreachable ? 1200 : 5500)) return;
        lastCheck = now;
        // Require two consecutive failures to avoid reacting to a slow handoff.
        for (let i=0; i<2; i++) {
            const request = new AbortController();
            probe = request;
            const timeout = setTimeout(()=>request.abort(),1900);
            let reachable = false;
            try {
                await window.fetch('/robots.txt',{method:'HEAD',cache:'no-store',credentials:'omit',
                    referrerPolicy:'no-referrer',mode:'same-origin',signal:request.signal});
                reachable = true;
            } catch {} finally { clearTimeout(timeout); }
            if (probe !== request) return;
            probe = undefined;
            if (!mayCheck()) return;
            if (reachable || i === 1) {
                unreachable = !reachable;
                networkChanged(unreachable);
                return;
            }
        }
    }
    const transport = () => window.navigator?.connection?.type;
    let lastTransport = transport();
    function checkConnection(event) {
        const switched = lastTransport !== transport();
        lastTransport = transport();
        if (disconnected()) return nativeConnection(true);
        if (!unreachable && offline) nativeConnection(false);
        const returned = leftAt != null && Date.now()-leftAt >= 500;
        if (event?.type === 'focus') leftAt = undefined;
        if (returned || event?.persisted || switched || unreachable && event?.type !== 'change') verifyReachability();
        warmNetwork();
    }
    window.addEventListener('offline',()=>nativeConnection(true));
    window.addEventListener('online',()=>nativeConnection(false));
    window.addEventListener('blur',()=>{leftAt=Date.now();});
    window.addEventListener('focus',checkConnection);
    window.addEventListener('pageshow',checkConnection);
    window.addEventListener('pagehide',stopCheck);
    window.navigator?.connection?.addEventListener?.('change',checkConnection);
    window.addEventListener('error',e=>{
        if (e.target?.tagName === 'IMG' && e.target.src?.startsWith(window.location.origin+'/assets/'))
            verifyReachability();
    },true);
    document.addEventListener('pointerdown',()=>{
        if (unreachable && Date.now()-lastCheck >= 15000) verifyReachability();
    },{passive:true});

    // Optional browser signal. Never persist readings or request permission.
    let battery, low = false, generation = 0;
    function powerChange() {
        if (!battery) return;
        window.AmrBehavior?.power(!battery.charging && battery.level<=.2);
        if (battery.charging && low) {
            low = false;
            cue('charging',window.AmrMoments?.catalog?.['device-charging']?'device-charging':'feel-relaxed-2',1900);
        } else if (!battery.charging && battery.level <= .15 && !low) {
            low = true;
            cue('low',window.AmrMoments?.catalog?.['device-low']?'device-low':'feel-reflective-1',1900,1800000);
        }
    }
    async function monitorPower() {
        const current = ++generation;
        battery?.removeEventListener('levelchange',powerChange);
        battery?.removeEventListener('chargingchange',powerChange);
        battery = null;
        window.AmrBehavior?.power(false);
        low = false;
        if (mode !== 'playful' || reduced.matches || document.hidden || !window.navigator?.getBattery ||
            window.safeStorage?.get('amr-page-visible') === 'false') return;
        let source;
        try { source = await window.navigator.getBattery(); } catch { return; }
        if (current !== generation || !source?.addEventListener) return;
        battery = source;
        battery.addEventListener('levelchange',powerChange);
        battery.addEventListener('chargingchange',powerChange);
        powerChange();
    }
    const root = document.documentElement;
    root.addEventListener?.('pointerleave', event => {
        if (event.pointerType !== 'mouse' || event.relatedTarget || !available() && !besideTool()) return;
        clearTimeout(peekTimer);
        peekTimer = setTimeout(()=>{peeking = cue('peek','goodbye',2280,45000);},350);
    });
    root.addEventListener?.('pointerenter', event => {
        if (event.pointerType !== 'mouse') return;
        clearTimeout(peekTimer);
        if (peeking && playing?.pose === 'goodbye') {
            if (besideTool()) window.AmrStage.work('hello-again',1000,true);
            else if (available()) offer('hello-again',{duration:1000,priority:5});
        }
        peeking = false;
    });

    const options = document.querySelector('.app-options-toggle');
    let muteUntil=0, mutePlayed=false;
    const settingsOpen = () => options?.getAttribute?.('aria-expanded') === 'true';
    let theme = root.dataset.theme, pendingThemeUntil = 0;
    function acknowledgeMute() {
        if (!muteUntil || settingsOpen()) return;
        const deadline=muteUntil;
        muteUntil=0;
        // An explicit mute may have happened underneath the settings sheet.
        // Wait for the sheet to close without ever playing a sound.
        requestAnimationFrame(()=>{
            if (mutePlayed || Date.now()>deadline || settingsOpen() || cautious() ||
                mode!=='playful' && mode!=='balanced' || window.Alpine?.store?.('audio')?.enabled ||
                window.AmrPose?.current?.pose?.startsWith('tool-')) return;
            mutePlayed=offer('x109',{priority:3,duration:window.AmrArt?.preview?.('x109')?.duration || 3100});
        });
    }
    window.addEventListener('app-sound-change',({detail})=>{
        muteUntil=detail===false && !mutePlayed && !document.hidden ? Date.now()+10000 : 0;
        if (muteUntil) { pendingThemeUntil=0; clearTimeout(themeTimer); acknowledgeMute(); }
    });
    function showTheme() {
        clearTimeout(themeTimer);
        themeTimer = setTimeout(()=>{
            cue('lights',theme === 'dark' ? 'lights-off' : 'lights-on',2100,5000);
        },600);
    }
    window.addEventListener('theme-changed', event => {
        const previous = theme;
        theme = event.detail;
        if (!previous || previous === theme || mode !== 'playful' || reduced.matches || document.hidden) return;
        if (settingsOpen()) pendingThemeUntil = Date.now()+6000;
        else showTheme();
    });
    // The panel covers Amr. Only acknowledge a recent switch as it closes.
    if (options && window.MutationObserver) new window.MutationObserver(()=>{
        if (settingsOpen()) return;
        if (muteUntil) acknowledgeMute();
        if (!pendingThemeUntil) return;
        if (Date.now() <= pendingThemeUntil) showTheme();
        pendingThemeUntil = 0;
    }).observe(options,{attributes:true,attributeFilter:['aria-expanded']});

    // This app scrolls the book inside #app-content. Wait for the scroll and
    // its 450 ms safety window to finish, never move him or scroll for the user.
    let lastTop = 0;
    document.addEventListener('scroll',event=>{
        const pane = event.target;
        if (pane?.id !== 'app-content') return;
        const now = Date.now(), elapsed = now-lastScroll;
        const down = pane.scrollTop > lastTop;
        if (elapsed > 4000 || Math.abs(pane.scrollTop-lastTop) > Math.max(elapsed,8)*1.4)
            readingSince = now;
        lastScroll = now;
        lastTop = pane.scrollTop;
        clearTimeout(endTimer);
        const atEnd = () => pane.scrollHeight > pane.clientHeight*1.6 &&
            pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 8;
        if (!down || !atEnd() || mode !== 'playful' || reduced.matches) return;
        const route = routeKey();
        if (ended.has(route)) return;
        endTimer = setTimeout(()=>{
            const position = stage?.closest?.('#amr-page-companion')?.dataset;
            if (!position || position.edge === 'top' || !atEnd()) return;
            const side = position.side === 'left' ? 'right' : 'left';
            if (cue('end','spot-'+side+'-up',2430,120000)) ended.add(route);
        },500);
    },{capture:true,passive:true});
    function resetSenses() {
        muteUntil=0;
        clearSenses();
        hiddenChange = undefined;
        forgetTaps();
        clearTimeout(greetingTimer);
        phoneAtRest = false;
        edits.clear();
        pendingThemeUntil = 0;
        stand();
        step = 0;
        lastTop = 0;
        lastScroll = -Infinity;
        lastAction = Date.now();
        idle();
    }
    for (const name of ['hashchange','amr-task-changing','amr-sync-scope-change'])
        window.addEventListener(name,resetSenses);
    document.addEventListener('visibilitychange',()=>{
        clearSenses();
        forgetTaps();
        monitorPower();
        phoneAtRest = false;
        resetWork();
        pendingThemeUntil = 0;
        stand();
        step = 0;
        clearTimeout(greetingTimer);
        if (document.hidden) {
            muteUntil=0;
            stopCheck();
            hiddenAt=Date.now();clearTimeout(previewTimer); resetHints(); cancel();
        } else {
            // Android quick settings can obscure the tab for the transition.
            // Re-check after the figure has been restored, never while hidden.
            if (offline !== (disconnected() || unreachable)) {
                offline = disconnected() || unreachable;
                // An event can still be in the browser's queue on resume.
                hiddenChange = hiddenAt;
            }
            warmNetwork();
            if (Date.now()-hiddenChange <= 10000)
                networkTimer = setTimeout(networkCue,350);
            hiddenChange = undefined;
            const elapsed = Date.now()-hiddenAt;
            if (elapsed>=500) verifyReachability();
            hiddenAt=undefined;
            lastAction = Date.now();
            const current=window.AmrPose?.current;
            if (mode==='playful' && elapsed >= 12000 && elapsed < 1800000 && !/^tool-(?:input|result)$/.test(current?.pose)) {
                unanswered=0;
                greetingTimer=setTimeout(()=>{
                    if (window.AmrPose?.current===current)
                        cue('return','glad-return',1800);
                },350);
            }
        }
        idle();
    });
    window.addEventListener('amr-rest-change',()=>{
        clearTimeout(previewTimer);cancel();resetHints();resetSenses();
    });
    preference();
    idle();
})();
