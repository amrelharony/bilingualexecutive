/* A separate, optional room with the same tool, chapter and chat state.
   No Office visit makes a tool receipt or marks a chapter complete. */
(() => {
    'use strict';
    const storage=window.safeStorage;
    const app=()=>window.Alpine?.$data(document.querySelector('.app-shell'));
    const chapters=()=>app()?.metroMap?.flatMap(part=>part.chapters)||[];
    const done=()=>chapters().filter(c=>c.status==='completed').length;
    const canOpen=()=>done()===10;
    const places=[
        ['sky','Window','cloud-sun',16,28],['clock','Clock','clock',50.4,12],
        ['board','What if','chart-line',79,15],['shelf','Trophies','trophy',79,30],
        ['files','Results','folder-open',77,51],['books','Library','book-open',91,68],
        ['laptop','Laptop','laptop',22,61],['cup','Coffee','mug-hot',10,74],
        ['desk','Journal','pen-nib',26,79]
    ];
    const finds={
        'incoming-call':'The unexpected call','paper-storm':'Buried in paperwork','chess-match':'Playing both sides',
        'miniature-bank':'A bank in miniature','technical-debt':'The weight of technical debt','shred-process':'One step is enough',
        'signed-copy':'A signed first edition','birthday':'Amr’s birthday party','trophy-selfie':'A moment to remember',
        'open-vault':'The secret vault','spreadsheet-nap':'Asleep on a spreadsheet','mirror-talk':'The rehearsal',
        'selfie':'Camera ready','polish':'A fine polish','drop-pen':'The runaway pen','mirror':'Last look',
        'little-book':'Pocket library','present':'The presentation','fix-hair':'Perfect parting','late':'Running late',
        'side-rest':'A moment to lean','report-ready':'The big reveal','catch-papers':'Caught in the wind','check-math':'Double-check',
        'wave':'A wave back','dizzy':'Round and round','high-five':'High five','pat':'A pat on the head',
        'catch-pointer':'Catch the cursor','edge-seat':'Take a seat','corner-peek':'A peek around the corner',
        'lost-papers':'Gather the papers','coffee-break':'Freshly brewed','stretch':'First light','clock-in':'Off to work',
        'tea':'Tea for two','sleepy':'One last yawn','pack-up':'Home time','save-place':'A golden bookmark',
        'dry-umbrella':'After the rain','warm-hands':'Winter warmth','cool-lemonade':'Cairo lemonade',
        'iftar-clock':'The lantern lights','offer-dates':'After sunset','gift-envelope':'Eidiya',
        'pull-lever':'A helping hand','graduate':'The graduate','five-tools':'Five different tools',
        'device-transfer':'Across devices','first-chapter':'First chapter'
    };
    const hints={
        'open-vault':'Complete all ten chapters','birthday':'Look in the journal','edge-seat':'Rest by a card or the desk',
        'lost-papers':'Find the loose papers','pull-lever':'Move a slider','high-five':'Hold Amr’s jacket',
        'pat':'Hold Amr’s head','wave':'Wave your pointer','dizzy':'Circle your pointer','graduate':'Complete the Academy',
        'first-chapter':'Finish a chapter','device-transfer':'Link another device','five-tools':'Save five tools’ results',
        'catch-pointer':'Hover in Playful mode','coffee-break':'Try the coffee cup','trophy-selfie':'Take a souvenir photo',
        'signed-copy':'See the journal','incoming-call':'Try the laptop','mirror-talk':'Look in the journal'
    };
    const key='amr-office-discoveries-v5';
    const saved=storage?.getJSON(key);
    const known=new Set(Array.isArray(saved)?saved.filter(id=>Object.hasOwn(finds,id)):[]);
    const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const scenes=()=>window.AmrPose?.scenes||[];
    const get=kind=>scenes().find(s=>s.kind===kind);
    const fasting=()=>get('occasion')?.pose==='holiday-ramadan' && !get('invitation');
    const photo='assets/amr-office.webp?v=exec-5';
    let dialog,room,actor,pane,stamp,readout,invoker,interval,rest,dwell,current,playing;
    function discover(id) {
        if (!Object.hasOwn(finds,id) || known.has(id) || id==='open-vault' && !canOpen()) return;
        known.add(id);
        storage?.setJSON(key,Array.from(known));
        return true;
    }
    function reset() {
        known.clear();storage?.remove(key);
        if(dialog?.open) pick('shelf',true);
    }
    // Direct gestures can come from pointer, keyboard or the opt-in sensors.
    document.querySelector('.amr-page-figure')?.addEventListener('amr-life',e=>{
        if (e.detail.played) discover(e.detail.pose);
    });
    function make(tag,parent,style,text) {
        const element=document.createElement(tag);
        if (style) element.className=style;
        if (text) element.textContent=text;
        parent.append(element);
        return element;
    }
    function icon(parent,name) {make('i',parent,'fa-solid fa-'+name).setAttribute('aria-hidden','true');}
    function button(box,label,handler,style='office-action',glyph) {
        const b=make('button',box,style);b.type='button';
        if(glyph) icon(b,glyph);
        make('span',b,'',label);
        b.addEventListener('click',()=>handler(b));
        return b;
    }
    function update() {
        const date=new Date(),t=clock.format(date),[h,m]=t.split(':').map(Number);
        stamp.textContent='Cairo · '+t;
        room.style.setProperty('--office-hour',(h%12*30+m/2)+'deg');
        room.style.setProperty('--office-minute',m*6+'deg');
        room.dataset.sky=get('weather')?.pose.slice(8)||'';
        room.dataset.period=get('time')?.pose.slice(5)||(h>=19 || h<6?'night':'day');
    }
    function act(id,detail,duration=3260) {
        if (!dialog?.open || !window.AmrArt?.has(id)) return;
        if(id==='open-vault' && !canOpen()) return;
        clearTimeout(rest);clearTimeout(dwell);
        playing=true;
        const first=discover(id);
        readout.textContent=(first?'Discovered · ':'')+(detail||finds[id]||'');
        window.AmrArt.paint(actor,id);
        window.AmrArt.replay(actor);
        rest=setTimeout(()=>{
            playing=false;
            window.AmrArt.paint(actor,'at-rest');
        },duration);
    }
    function talk(mode) {
        dialog.close();
        window.openAmr(invoker,mode);
    }
    function read(id) {
        const state=app();
        dialog.close();
        document.getElementById('amr-chat')?.close();
        if(document.querySelector('#app-options-panel')?.getClientRects().length) document.querySelector('.app-options-toggle')?.click();
        if (state.viewMode!=='academy' || state.activeChapterId) state.navigateToSection('academy');
        if (id) window.Alpine.nextTick(()=>state.openChapter(id));
    }
    function pick(id,focus=false) {
        current=id;
        clearTimeout(dwell);
        for (const btn of room.querySelectorAll('[data-place]'))
            btn.setAttribute('aria-pressed',String(btn.dataset.place===id));
        pane.replaceChildren();pane.scrollTop=0;
        const head=make('div',pane,'office-subhead');
        const title=make('h3',head,'',places.find(p=>p[0]===id)?.[1]||'Explore the room');
        title.tabIndex=-1;
        if(id) button(head,'All objects',()=>pick('',true),'office-back','arrow-left');
        const note=msg=>make('p',pane,'office-note',msg);
        const group=()=>make('div',pane,'office-grid');
        const action=(label,fn,ic)=>button(pane,label,fn,'office-action',ic);
        const play=(label,pose,ic)=>action(label,()=>act(pose),ic);
        if (!id) {
            note('Tap a marker or choose an object. Tap Amr to chat.');
            const g=group();
            for (const [name,label,ic] of places) button(g,label,()=>pick(name,true),'office-action',ic);
            button(g,'Ask Amr',()=>talk(),'office-action office-ask','comments');
        } else if (id==='books') {
            title.textContent='Your library';
            note(done()+' of 10 chapters complete. Finish the set to open the vault.');
            action('Open Academy',()=>read(), 'graduation-cap');
            chapters().forEach(c=>{
                const locked=c.status==='locked'||(c.vip && !app().isVipMode);
                const btn=action(c.id+'. '+c.title,()=>read(c.id),locked?'lock':c.status==='completed'?'circle-check':'book');
                btn.disabled=!!locked;
                if (locked) btn.setAttribute('aria-label',c.title+' · locked');
            });
            act('little-book');
        } else if (id==='board') {
            title.textContent='What if?';
            note('Try a different assumption. Your saved result stays as it is.');
            action('Try a scenario',b=>window.AmrScenarios.open(b),'sliders');
            action('Challenge my decision',()=>talk('challenge'),'scale-balanced');
            play('Build a model bank','miniature-bank','landmark');
            act('read-chart','Which assumption would change your decision?');
        } else if (id==='files') {
            title.textContent='Filing cabinet';
            note('Revisit your previous runs or find connections between tools.');
            for(const [tab,label,ic] of [['results','Review results','folder-open'],['insights','Find connections','link'],['profile','What Amr remembers','gear']])
                action(label,b=>window.AmrCoach.open(b,tab),ic);
            play('Sort the paperwork','paper-storm','file-lines');
            play('Simplify the process','shred-process','scissors');
            act('retrieve-folder','Which result should we pull up?');
        } else if (id==='laptop') {
            note('Choose how you want to work through a decision.');
            action('Coach me',()=>talk('coach'),'compass');
            action('Translate for my audience',()=>talk('translate'),'language');
            action('Rehearse for the board',()=>talk('boardroom'),'users');
            play('Take a call','incoming-call','phone');
            play('Open a late spreadsheet','spreadsheet-nap','table');
            play('Lift technical debt','technical-debt','toolbox');
            act('key-point','Tell me who you need to convince.');
        } else if (id==='desk') {
            title.textContent='Desk journal';
            note('Choose a short rehearsal or take a break with Amr.');
            action('Review my progress',()=>talk('progress'),'chart-line');
            action('Plan my next step',b=>window.AmrCoach.open(b,'path'),'route');
            play('Sign my copy','signed-copy','pen-nib');
            play('Practise in the mirror','mirror-talk','comments');
            play('Throw Amr a birthday party','birthday','cake-candles');
            play('Pick up loose papers','lost-papers','file-lines');
            act('signed-copy');
        } else if (id==='cup') {
            title.textContent=fasting()?'A quiet break':'Coffee break';
            note('Take a minute with Amr. Your work will be here when you return.');
            if (!fasting()) {
                play('Coffee','coffee-break','mug-hot');
                play('Tea','tea','mug-saucer');
                play('Iced lemonade','cool-lemonade','lemon');
            }
            play('Play chess','chess-match','chess-knight');
            play('Take a seat','edge-seat','chair');
            play('Peek around the corner','corner-peek','eye');
            act(fasting()?'iftar-clock':'coffee-break');
        } else if (id==='clock' || id==='sky') {
            title.textContent=id==='clock'?'Cairo time':'Over the Nile';
            const sky=get('weather'), time=get('time'), occasion=get('occasion');
            note(id==='clock'?stamp.textContent:sky?.caption||'Cairo weather is unavailable. The clock still follows Cairo time.');
            const list=[id==='sky' && sky, occasion, get('invitation'),time].filter(Boolean)
                .filter(s=>!(fasting()&&/^time-(morning|midday|afternoon)$/.test(s.pose)));
            for (const scene of list)
                action(scene.action,()=>act('encore-'+scene.pose,scene.caption),'circle-play');
            if(occasion?.pose==='holiday-ramadan') play(fasting()?'Check the time':'Share dates',fasting()?'iftar-clock':'offer-dates','moon');
            if(occasion?.pose==='holiday-eidFitr') play('Open an eidiya','gift-envelope','gift');
            const lead=list[0];
            if(lead) act('encore-'+lead.pose,lead.caption);
            action('Surprise me',()=>act(window.AmrAwareness.surprise([])),'wand-magic-sparkles');
        } else if (id==='shelf') {
            title.textContent='Trophy shelf';
            const count=done();
            note(count+' of 10 chapters complete · '+known.size+' of '+Object.keys(finds).length+' moments collected on this device.');
            const unlocked=canOpen();
            action(unlocked?'Open the secret vault':'Visit the library',()=>unlocked?act('open-vault'):pick('books',true),unlocked?'key':'book');
            action('Take a souvenir selfie',()=>{
                act('trophy-selfie');pick('shelf');
                pane.querySelector('.office-action:nth-of-type(2)')?.focus({preventScroll:true});
            },'camera');
            const lucky=Object.keys(finds).filter(n=>!known.has(n)&&!hints[n]&&!(fasting()&&['tea','cool-lemonade'].includes(n)));
            if (lucky.length) action('Find a new moment',()=>{
                act(lucky[Math.floor(Math.random()*lucky.length)]);
                pick('shelf');pane.querySelector('.office-action:nth-of-type(3)')?.focus({preventScroll:true});
            },'wand-magic-sparkles');
            const order=Object.keys(finds).sort((a,b)=>Number(known.has(b))-Number(known.has(a)));
            for(const n of order) {
                const locked=!known.has(n) || (n==='open-vault'&&!unlocked);
                const btn=action(locked?hints[n]||finds[n]:finds[n],()=>act(n),locked?'lock':'circle-play');
                btn.disabled=locked;
            }
            if (known.size) action('Reset collection…',b=>{
                b.disabled=true;
                const confirm=action('Erase collected moments on this device',reset,'trash');
                const cancel=action('Cancel',()=>{confirm.remove();cancel.remove();b.disabled=false;b.focus();},'xmark');
                cancel.focus();
            },'rotate-left');
        }
        if(focus) title.focus({preventScroll:true});
    }
    function build() {
        dialog=make('dialog',document.body,'amr-office');
        dialog.id='amr-office';
        dialog.setAttribute('aria-labelledby','office-heading');
        const header=make('header',dialog,'office-head');
        const copy=make('div',header);
        stamp=make('span',copy,'office-time');
        make('h2',copy,'','Amr’s office').id='office-heading';
        const close=button(header,'Close office',()=>dialog.close(),'office-close','xmark');
        close.autofocus=true;
        const body=make('div',dialog,'office-body');
        const stage=make('div',body,'office-stage');
        room=make('div',stage,'office-room');
        room.style.backgroundImage='url("'+photo+'")';
        make('div',room,'office-window');
        const hands=make('div',room,'office-hands');
        make('i',hands);make('i',hands);
        const figure=button(room,'Chat with Amr',()=>talk(),'office-figure');
        actor=make('span',figure,'office-actor');
        actor.setAttribute('aria-hidden','true');
        for (const [name,label,ic,x,y] of places) {
            const btn=button(room,label,()=>pick(name,true),'office-pin',ic);
            btn.dataset.place=name;
            btn.title=label;
            btn.style.left=x+'%';btn.style.top=y+'%';
            btn.setAttribute('aria-controls','office-pane');
            btn.addEventListener('pointerenter',e=>{
                if(e.pointerType!=='mouse' || playing || window.AmrLife.mode==='quiet' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
                const dir=(y<40?'up-':y>65?'down-':'')+(x<53?'left':'right');
                dwell=setTimeout(()=>window.AmrArt.paint(actor,'notice-'+dir),180);
            });
            btn.addEventListener('pointerleave',()=>{
                clearTimeout(dwell);
                if(!playing) window.AmrArt.paint(actor,'at-rest');
            });
        }
        readout=make('p',stage,'office-caption');
        readout.setAttribute('role','status');
        pane=make('section',body,'office-pane');pane.id='office-pane';
        dialog.addEventListener('close',()=>{
            clearTimeout(dwell);clearTimeout(rest);clearInterval(interval);
            window.AmrArt.cancel(actor);playing=false;
            if(document.activeElement===document.body && invoker?.isConnected) invoker.focus({preventScroll:true});
        });
        dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
        dialog.addEventListener('click',e=>{
            if(e.target===dialog) {
                const b=dialog.getBoundingClientRect();
                if (e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) dialog.close();
            }
        });
        window.addEventListener('amr-scenes-change',()=>{
            if(!dialog.open) return;
            update();
            if(current==='sky'||current==='clock') pick(current);
        });
    }
    function open(trigger) {
        if (!dialog) build();
        if (dialog.open) return;
        invoker=trigger;
        dialog.showModal();update();pick('');
        interval=setInterval(update,10000);
        const due=window.AmrCoach?.reviewDue?.();
        act(due?'report-ready':window.AmrAwareness?.phrase()||'at-rest',
            due?'Open the journal to review a due commitment.':'Welcome in. What shall we work on?',1850);
    }
    window.AmrOffice=Object.freeze({open,discover});
    document.querySelector('[data-amr-office]')?.addEventListener('click',e=>open(e.currentTarget));
})();
