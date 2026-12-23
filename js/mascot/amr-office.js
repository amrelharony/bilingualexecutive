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
        'lost-papers':'Find the loose papers','pull-lever':'Move a slider','high-five':'Hold Amr’s hand',
        'pat':'Hold Amr’s head','wave':'Wave your pointer','dizzy':'Circle your pointer','graduate':'Complete the Academy',
        'first-chapter':'Finish a chapter','device-transfer':'Link another device','five-tools':'Save five tools’ results',
        'catch-pointer':'Hover in Playful mode','coffee-break':'Try the coffee cup','trophy-selfie':'Take a souvenir photo',
        'signed-copy':'See the journal','incoming-call':'Try the laptop','mirror-talk':'Look in the journal'
    };
    Object.assign(finds,{'make-chair':'Built from a sketch','make-umbrella':'Ready for rain','inside-laptop':'A smaller colleague',
        'climb-progress':'Up a rung','poked':'Ticklish toes','filing-day':'Moving day','graduate-ten':'Cap and gown',
        'inspect-roi':'Under the lens','debt-pack':'One more cable','lighten-load':'A weight off my shoulders',
        'repair-chart':'The missing data point','review-day':'Closing the day'});
    Object.assign(hints,{'graduate-ten':'Finish the Academy','make-chair':'Draw a chair in the lab',
        'make-umbrella':'Draw an umbrella in the lab','poked':'Hold Amr’s shoes','inside-laptop':'Look inside the laptop'});
    const key='amr-office-discoveries-v5';
    const datesKey='amr-office-earned-dates-v1';
    const localDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'});
    function awardsOn(date){
        const dates={...storage?.getJSON(datesKey),...pendingDates};
        return [...known].filter(id=>dates[id]===date).map(id=>finds[id]);
    }
    const known=new Set(),pendingIds=new Set(),pendingDates={},pendingStyle={};
    let saveStatus;
    const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const scenes=()=>window.AmrPose?.scenes||[];
    const get=kind=>scenes().find(s=>s.kind===kind);
    const fasting=()=>window.AmrScenes?.fasting?.() ?? (get('occasion')?.pose==='holiday-ramadan' && !get('invitation'));
    const permitted=pose=>window.AmrScenes?.allowed?.(pose)!==false;
    const photo='assets/amr-office.webp?v=exec-5';
    let dialog,room,actor,pane,stamp,readout,invoker,interval,rest,dwell,current,playing,glancing=false;
    const rooms=[['','Study','book'],['lab','Lab','flask'],['meeting','Board','landmark'],['vault','Vault','vault']];
    const roomsByObject={gestures:'lab',lab:'lab',sketch:'lab',wardrobe:'lab',meeting:'meeting',vault:'vault'};
    const interiors={lab:'meridian-lab',meeting:'meridian-board',vault:'meridian-vault'};
    const cabinet='amr-study-style-v10';
    const style={};
    // Only merge local changes, never an old copy of another tab's wardrobe.
    function readOffice() {
        const saved=storage?.getJSON(key);
        known.clear();
        if(Array.isArray(saved))for(const id of saved)if(Object.hasOwn(finds,id))known.add(id);
        for(const id of pendingIds)known.add(id);
        const stored=storage?.getJSON(cabinet);
        for(const k of ['outfit','furniture','fern','light','banner'])style[k]=pendingStyle[k]??stored?.[k];
    }
    function showSaveStatus() {
        if(!saveStatus)return;
        saveStatus.hidden=!pendingIds.size&&!Object.keys(pendingDates).length&&!Object.keys(pendingStyle).length;
        saveStatus.textContent=saveStatus.hidden?'':'Storage unavailable. Some changes are temporary.';
    }
    function writeOffice(storageKey,value) {
        const saved=storage?.setJSON(storageKey,value);
        // Older storage adapters do not return a boolean. Verify their write.
        return saved===true || (saved===undefined&&JSON.stringify(storage?.getJSON(storageKey))===JSON.stringify(value));
    }
    function changeStyle(field,value) {
        readOffice();
        pendingStyle[field]=style[field]=value(style[field]);
        if(writeOffice(cabinet,style))for(const k of Object.keys(pendingStyle))delete pendingStyle[k];
        showSaveStatus();
        refreshWardrobe();
    }
    function refreshWardrobe() {
        if(!dialog?.open)return;
        decorate();
        for(const b of pane.querySelectorAll('[data-outfit],[data-decor],[data-item]')){
            const {outfit,decor,item}=b.dataset;
            const selected=outfit?outfit===stand():decor?!!style[decor]:item===style.furniture;
            b.setAttribute('aria-pressed',String(!b.disabled&&selected));
        }
        if(!playing&&!glancing)window.AmrArt.paint(actor,stand());
    }
    readOffice();
    const banker=()=>window.AmrBank?.state?.()||{level:1,rank:'Analyst',quarter:1,day:1};
    const outfits=[['living','Olive blazer',0],['navy-suit','Navy suit',1],['camel-suit','Camel jacket',2]];
    const decor=[['fern','Brass planter',1],['light','Reading lamp',2],['banner','Gold pennant',3]];
    const furniture=[
        ['table','Oak side table',2,'desk'],['chair','Leather chair',3,'cup'],
        ['globe','Globe stand',4,'sky'],['bookcase','Glass bookcase',5,'books'],
        ['easel','Presentation easel',6,'board'],['cup','Academy trophy',0,'shelf']
    ];
    const owner=level=>level===0?canOpen():banker().level>=level;
    let furnishing;
    const earned=n=>!n || done()>=n || known.size>=n*4 || banker().level>n;
    const stand=()=>outfits.find(([id,,n])=>style.outfit===id && earned(n))?.[0]||'living';
    let navigation,spines,display,challenge;
    function decorate() {
        spines.replaceChildren();
        for(let i=0,total=done();i<total;i++) make('i',spines);
        for(const [id,,n] of decor) room.toggleAttribute('data-'+id,!!style[id] && earned(n));
        challenge.textContent=window.AmrCoach?.calendar?.().length||'';
        const item=furniture.find(([id,,level])=>style.furniture===id && owner(level));
        furnishing.hidden=!item||!!room.dataset.interior;
        if(item){
            furnishing.dataset.item=item[0];
            furnishing.setAttribute('aria-label',item[1]+' · '+places.find(p=>p[0]===item[3])[1]);
            furnishing.onclick=()=>pick(item[3],true);
        }
    }
    function changeRoom(id) {
        const destination=roomsByObject[id]||'';
        const unlocked=destination!=='vault'||canOpen();
        const scene=unlocked?destination:'';
        room.dataset.interior=scene;
        room.style.backgroundImage='url("'+(scene?'assets/'+interiors[scene]+'.webp?v=ten-1':photo)+'")';
        for(const btn of navigation.querySelectorAll('button')) {
            btn.setAttribute('aria-pressed',String(btn.dataset.room===destination));
            if(btn.dataset.room==='vault') btn.querySelector('i').className=canOpen()?'fa-solid fa-vault':'fa-solid fa-lock';
        }
        for(const btn of room.querySelectorAll('[data-place]'))
            btn.hidden=(roomsByObject[btn.dataset.place]||'')!==scene;
        display.hidden=!!scene;
        decorate();
    }
    function discover(id) {
        if (!Object.hasOwn(finds,id))return;
        readOffice();
        // Both graduation animations are earned by the same ten chapters.
        if(id==='graduate-ten' && canOpen()) discover('graduate');
        if (known.has(id) || id==='open-vault' && !canOpen()) return;
        known.add(id);
        pendingIds.add(id);
        pendingDates[id]=localDay.format(Date.now());
        if(writeOffice(key,Array.from(known))){
            pendingIds.clear();
            if(writeOffice(datesKey,{...storage.getJSON(datesKey),...pendingDates}))
                for(const k of Object.keys(pendingDates))delete pendingDates[k];
        }
        showSaveStatus();
        return true;
    }
    function reconcileGraduation() {
        if(canOpen())discover('graduate-ten');
    }
    function reset() {
        pendingIds.clear();
        for(const k of Object.keys(pendingDates))delete pendingDates[k];
        known.clear();storage?.remove(key);storage?.remove(datesKey);reconcileGraduation();
        showSaveStatus();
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
    function updateBreakControl(b) {
        const quiet=fasting();
        const label=quiet?'Quiet break':'Coffee';
        const text=b.querySelector('span');
        if(text.textContent!==label) text.textContent=label;
        b.title=label;
        b.querySelector('i').className='fa-solid fa-'+(quiet?'clock':'mug-hot');
    }
    function update() {
        const date=new Date(),t=clock.format(date),[h,m]=t.split(':').map(Number);
        for (const control of dialog.querySelectorAll('[data-place="cup"],[data-office-break]')) updateBreakControl(control);
        stamp.textContent='Cairo · '+t;
        room.style.setProperty('--office-hour',(h%12*30+m/2)+'deg');
        room.style.setProperty('--office-minute',m*6+'deg');
        room.dataset.sky=get('weather')?.pose.slice(8)||'';
        room.dataset.period=get('time')?.period||get('time')?.pose.slice(5)||(h>=19 || h<6?'night':'day');
    }
    const lively=()=>window.AmrLife?.mode==='playful' && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    function stopGlance() {
        clearTimeout(dwell);
        if(glancing && !playing && dialog?.open) window.AmrArt.paint(actor,stand());
        glancing=false;
    }
    function act(id,detail,duration=3260) {
        if (!dialog?.open || !window.AmrArt?.has(id)) return;
        if (!permitted(id)) {
            id='stretch';
            detail='A quiet stretch with Amr.';
        }
        if(id==='open-vault' && !canOpen()) return;
        clearTimeout(rest);clearTimeout(dwell);glancing=false;
        playing=true;
        window.AmrAwareness?.visit?.();
        const first=discover(id);
        const remark=!detail && window.AmrAwareness?.aside?.(id);
        readout.textContent=(first?'Discovered · ':'')+(detail||remark||finds[id]||'');
        // Start the performance clock when its first frame is actually drawn.
        // Restarting even an identical pose also retires its previous callback.
        const returnToDesk=()=>{
            playing=false;
            window.AmrArt.paint(actor,stand());
        };
        window.AmrArt.cancel(actor,true);
        rest=setTimeout(returnToDesk,20000);
        window.AmrArt.paint(actor,id,()=>{
            clearTimeout(rest);
            rest=setTimeout(returnToDesk,duration);
        });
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
    function sketch() {
        window.AmrArt.warm('make-chair');
        make('p',pane,'office-note','Draw a chair with two legs and a back, or an umbrella with a curved top and handle. Your sketch stays here.');
        const pad=make('canvas',pane,'office-paper');
        pad.width=640;pad.height=290;pad.setAttribute('aria-label','Sketch area. You can also use the two object buttons below.');
        const g=pad.getContext('2d'),strokes=[];
        g.lineWidth=6;g.lineCap='round';g.lineJoin='round';g.strokeStyle='#00665d';
        let active,size=0,answerTimer;
        function plot(e,start) {
            if (size>=4096) return;
            const box=pad.getBoundingClientRect();
            const x=Math.min(640,Math.max(0,(e.clientX-box.left)*640/box.width));
            const y=Math.min(290,Math.max(0,(e.clientY-box.top)*290/box.height));
            if (start) {strokes.push([]);g.beginPath();g.moveTo(x,y);}
            else {g.lineTo(x,y);g.stroke();}
            strokes.at(-1).push({x,y});size++;
        }
        pad.onpointerdown=e=>{
            if (!e.isPrimary || e.button!==0 || size>=4096) return;
            clearTimeout(answerTimer);
            active=e.pointerId;pad.setPointerCapture(active);plot(e,true);
        };
        pad.onpointermove=e=>{if (e.pointerId===active) plot(e,false);};
        pad.onlostpointercapture=()=>{
            active=null;
            answerTimer=setTimeout(()=>{
                if (!pad.isConnected || !dialog.open || active!=null || document.hidden) return;
                const shape=window.AmrStudio.recognize(strokes);
                if (shape) tryProp(shape);
            },720);
        };
        const grid=make('div',pane,'office-grid office-pair');
        const tryProp=what=>{
            clearTimeout(answerTimer);
            if(!what) {
                readout.textContent='Try two chair legs or one umbrella handle, or choose a shape below.';
                return;
            }
            const wet=/rain|drizzle|storm|downpour/.test(get('weather')?.pose||'');
            act('make-'+what,what==='chair'?'A perfect spot to sit.':wet?'Just in time for the rain.':'I’ll keep this for a rainy day.',3800);
            room.dataset.prop=what;
        };
        button(grid,'Show Amr',()=>tryProp(window.AmrStudio.recognize(strokes)),'office-action','wand-magic-sparkles');
        button(grid,'Clear',()=>{clearTimeout(answerTimer);g.clearRect(0,0,640,290);strokes.length=0;size=0;active=null;delete room.dataset.prop;},'office-action','eraser');
        button(grid,'Use chair',()=>tryProp('chair'),'office-action','chair');
        button(grid,'Use umbrella',()=>tryProp('umbrella'),'office-action','umbrella');
    }
    // A local illustrated postcard. Its only inputs are the same four public
    // details visible in the shelf preview, plus two first-party illustrations.
    async function postcard({rank,chapters,moments,date}) {
        const image=async src=>{
            const plate=new Image();
            plate.src=src;
            await plate.decode();
            return plate;
        };
        const [study,sheet]=await Promise.all([image(photo),image('assets/companion/executive/keepsakes.webp?v=figure-4')]);
        const canvas=document.createElement('canvas');
        canvas.width=1200;canvas.height=820;
        const c=canvas.getContext('2d');
        const gold='#ebc682',ivory='#fff6df';
        const gradient=c.createLinearGradient(0,0,1200,820);
        gradient.addColorStop(0,'#1c5948');gradient.addColorStop(.55,'#0a3935');gradient.addColorStop(1,'#062420');
        c.fillStyle=gradient;c.fillRect(0,0,1200,820);
        c.strokeStyle=gold;c.lineWidth=2;c.strokeRect(26,26,1148,768);
        c.lineWidth=1;c.strokeRect(34,34,1132,752);
        const line=(x,y,end)=>{
            c.beginPath();c.moveTo(x,y);c.lineTo(end,y);c.stroke();
        };
        const text=(value,x,y,font,color=ivory)=>{
            c.font=font;c.fillStyle=color;c.fillText(value,x,y,615-x);
        };
        // The photograph is clipped to an arch, leaving the entire selfie
        // frame intact. Cell seven is the still pose of trophy-selfie.
        const arch=r=>{
            c.beginPath();c.arc(892,304,r,Math.PI,2*Math.PI);
            c.lineTo(892+r,518+r);c.lineTo(892-r,518+r);c.closePath();
        };
        c.lineWidth=3;arch(226);c.stroke();
        c.save();arch(214);c.clip();
        c.drawImage(study,268,230,676,1014,678,90,428,642);
        c.fillStyle='rgba(4,30,24,.29)';c.fillRect(678,90,428,642);
        c.restore();
        c.save();c.fillStyle='#190e05a6';c.shadowBlur=18;c.shadowColor='#281503';
        c.beginPath();c.ellipse(890,696,124,12,0,0,Math.PI*2);c.fill();c.restore();
        const w=sheet.naturalWidth/4,h=sheet.naturalHeight/2;
        c.drawImage(sheet,3*w,h,w,h,674,131,436,436*4/3);
        // Open-book maker's mark.
        c.lineWidth=3;
        for(const sign of [-1,1]){
            c.beginPath();c.moveTo(123,130);c.quadraticCurveTo(123+sign*12,119,123+sign*30,121);
            c.lineTo(123+sign*30,160);c.quadraticCurveTo(123+sign*12,158,123,169);c.closePath();c.stroke();
        }
        text('THE BILINGUAL EXECUTIVE',178,154,'bold 26px Arial, sans-serif',gold);
        c.lineWidth=1;line(92,213,600);
        text('Amr’s study',88,336,'bold 82px Georgia, serif');
        text(rank,92,408,'italic 43px Georgia, serif',gold);
        line(92,464,600);
        text(String(chapters),90,566,'bold 76px Georgia, serif');
        text(String(moments),337,566,'bold 76px Georgia, serif');
        text(chapters===1?'CHAPTER':'CHAPTERS',94,607,'bold 23px Arial, sans-serif',gold);
        text(moments===1?'DISCOVERY':'DISCOVERIES',341,607,'bold 23px Arial, sans-serif',gold);
        line(92,653,600);
        text('Cairo  ·  '+date,92,715,'30px Georgia, serif');
        return canvas.toDataURL('image/png');
    }
    function souvenir() {
        act('trophy-selfie');pick('shelf');
        const now=new Date();
        const date=now.toLocaleDateString('en-GB',{timeZone:'Africa/Cairo',dateStyle:'long'});
        const card={rank:banker().rank,chapters:done(),moments:known.size,date};
        const memory=make('div',pane,'office-souvenir');
        const picture=make('span',memory,'office-picture');
        picture.setAttribute('aria-hidden','true');
        window.AmrArt.paint(picture,'trophy-selfie');
        const copy=make('div',memory);
        make('strong',copy,'',card.rank);
        make('p',copy,'',card.chapters+(card.chapters===1?' chapter':' chapters')+' · '+
            card.moments+(card.moments===1?' discovery':' discoveries'));
        make('small',copy,'',date);
        const save=make('a',copy,'office-save','Preparing card…');
        save.setAttribute('aria-live','polite');
        save.download='Amr - '+date+'.png';
        postcard(card).then(url=>{
            if(!save.isConnected)return;
            save.href=url;save.textContent='Save postcard';
            icon(save,'download');
        }).catch(()=>{
            save.textContent='Couldn’t load artwork. Take another selfie to retry.';
            save.removeAttribute('download');
        });
        memory.tabIndex=-1;pane.prepend(memory);memory.focus({preventScroll:true});
        pane.scrollTop=0;
    }
    let refreshPrivate;
    function pick(id,focus=false) {
        refreshPrivate=null;
        changeRoom(id);
        current=id;
        stopGlance();
        for (const btn of room.querySelectorAll('[data-place]'))
            btn.setAttribute('aria-pressed',String(btn.dataset.place===id));
        const prior=pane.querySelector('.office-picture');
        if(prior)window.AmrArt?.cancel(prior);
        pane.replaceChildren();pane.scrollTop=0;
        const head=make('div',pane,'office-subhead');
        const title=make('h3',head,'',places.find(p=>p[0]===id)?.[1]||'Explore the room');
        title.tabIndex=-1;
        if(id && !roomsByObject[id]) button(head,'All objects',()=>pick('',true),'office-back','arrow-left');
        if (['sketch','wardrobe','gestures'].includes(id)) button(head,'Lab',()=>pick('lab',true),'office-back','arrow-left');
        const note=msg=>make('p',pane,'office-note',msg);
        const group=()=>make('div',pane,'office-grid');
        const action=(label,fn,ic)=>button(pane,label,fn,'office-action',ic);
        const play=(label,pose,ic)=>action(label,()=>act(pose),ic);
        if (!id) {
            note('Tap Amr to chat, or explore the objects in his study.');
            const g=group();
            for (const [name,label,ic] of places) {
                const control=button(g,label,()=>pick(name,true),'office-action',ic);
                if(name==='cup') {
                    control.dataset.officeBreak='';
                    updateBreakControl(control);
                }
            }
            button(g,'Ask Amr',()=>talk(),'office-action office-ask','comments');
            if (focus && lively()) act('welcome-in','Welcome to my study.',2300);
            else if (focus) {
                clearTimeout(rest);playing=false;
                window.AmrArt.paint(actor,stand());
                readout.textContent='Welcome to my study.';
            }
        } else if (id==='lab') {
            title.textContent='Innovation lab';
            note('Sketch something for Amr, try a model or bring a note from your phone.');
            action('Draw a prop',()=>pick('sketch',true),'pencil');
            action('Practice gestures',()=>pick('gestures',true),'hand');
            action('Change outfit & decor',()=>pick('wardrobe',true),'shirt');
            action('Scan handwritten notes',b=>window.AmrBridge.open(b,'scan'),'camera');
            action('Try new assumptions',b=>window.AmrScenarios.open(b),'sliders');
            action('Teach Amr',b=>window.AmrGuide.open(b,'teach'),'chalkboard-user');
            action('Investigate a result',b=>window.AmrGuide.open(b,'numbers'),'magnifying-glass-chart');
            act('welcome-in','Can you draw a chair for me?',2500);
        } else if (id==='gestures') {
            title.textContent='Practice gestures';
            note('Choose a gesture, then direct Amr one movement at a time.');
            const select=make('select',pane,'office-gesture');
            select.setAttribute('aria-label','Choose a gesture');
            const entries=window.AmrCharacter.groups['Hand gestures'];
            for (const pose of entries.filter(p=>p.endsWith('-reach') && permitted(p))) {
                const key=pose.slice(0,-6);
                const label=key[0].toUpperCase()+key.slice(1).replaceAll('-',' ');
                make('option',select,'',label).value=key;
            }
            const controls=group();
            for (const [label,take,icon] of [['Start','reach','hand'],['Hold','hold','pause'],['Finish','finish','flag']]) {
                button(controls,label,()=>{
                    const pose=select.value+'-'+take;
                    if(entries.includes(pose) && permitted(pose))
                        act(pose,select.selectedOptions[0].textContent+' · '+label,2400);
                },'office-action',icon);
            }
            act('listen-close','Ready when you are.');
        } else if (id==='sketch') {
            title.textContent='Draw a prop';sketch();act('living','I’ll build what you draw.',2250);
        } else if (id==='wardrobe') {
            title.textContent='Make it yours';
            note('Choose Amr’s resting outfit and study decorations. Earn one tier for each chapter, four discoveries or bank promotion.');
            function option([name,label,n],outfit) {
                const available=earned(n);
                const selected=()=>outfit?stand()===name:!!style[name];
                const btn=action(label+(available?'':' · tier '+n),()=>{
                    changeStyle(outfit?'outfit':name,v=>outfit?name:!v);
                    act(stand(),label+(selected()?' selected.':' put away.'),3200);
                },available?(outfit?'shirt':{fern:'leaf',light:'lightbulb',banner:'flag'}[name]):'lock');
                if (outfit) btn.dataset.outfit=name;else btn.dataset.decor=name;
                btn.disabled=!available;btn.setAttribute('aria-pressed',String(available&&selected()));
            }
            outfits.forEach(o=>option(o,true));decor.forEach(o=>option(o,false));
            make('h4',pane,'office-reward-heading','Study furniture');
            note('Choose one piece for the rug. Tap it in the study to open its activity. Select it again to put it away.');
            const collection=make('div',pane,'office-furnishings');
            for(const [item,label,level] of furniture){
                const available=owner(level);
                const btn=button(collection,label,()=>{
                    changeStyle('furniture',v=>v===item?'':item);
                    readout.textContent=label+(style.furniture===item?' is in your study.':' put away.');
                },'office-action');
                btn.dataset.item=item;
                const image=make('i',btn,'office-piece');
                btn.prepend(image);image.setAttribute('aria-hidden','true');
                btn.disabled=!available;
                btn.setAttribute('aria-pressed',String(available && item===style.furniture));
                if(!available)make('small',btn,'',level?'Reach bank level '+level:'Complete the Academy');
            }
            action('See the study',()=>pick('',true),'door-open');
            act(stand(),'Your outfit appears between office activities.');
        } else if (id==='meeting') {
            const state=banker();
            title.textContent='Meridian Trust';
            note('Simulation · '+state.rank+' · Quarter '+state.quarter+' · Day '+state.day);
            action('Run the bank',b=>window.AmrBank.open(b),'landmark');
            action('Hear the board',b=>window.AmrBank.open(b,'board'),'users');
            action('See my career',b=>window.AmrBank.open(b,'career'),'medal');
            action('Connect a phone',b=>window.AmrBridge.open(b,'remote'),'mobile-screen');
            action('Invite board members',b=>window.AmrBridge.open(b,'seats'),'users');
            action('Rehearse my own pitch',()=>talk('boardroom'),'bullhorn');
            act('remote-present','Six voices. Which trade-off can you defend?');
        } else if (id==='vault') {
            title.textContent='The secret vault';
            if (!canOpen()) {
                note(done()+' of 10 chapters finished. Complete the Academy to unlock the vault.');
                action('Visit the library',()=>pick('books',true),'book');
                action('View discoveries',()=>pick('shelf',true),'trophy');
                act('little-book','The last chapter holds the key.');
            } else {
                note('You completed all ten chapters. Your vault is open.');
                play('Replay graduation','graduate-ten','graduation-cap');
                play('Original graduation','graduate','graduation-cap');
                play('Sign a first edition','signed-copy','pen-nib');
                play('Celebrate with Amr','trophy-selfie','camera');
                action('See my collection',()=>pick('shelf',true),'medal');
                act('open-vault','Welcome to the vault.');
            }
        } else if (id==='books') {
            title.textContent='Your library';
            note(done()+' of 10 chapters complete. Finish the set to open the vault.');
            const library=make('div',pane,'office-volumes');
            for (const c of chapters()) make('span',library,c.status==='completed'?'bound':'',String(c.id));
            action('Open Academy',()=>read(), 'graduation-cap');
            chapters().forEach(c=>{
                const locked=c.status==='locked'||(c.vip && !app().isVipMode);
                const btn=action(c.id+'. '+c.title,()=>read(c.id),locked?'lock':c.status==='completed'?'circle-check':'book');
                btn.disabled=!!locked;
                if (locked) btn.setAttribute('aria-label',c.title+' · locked');
            });
            act('little-book');
        } else if (id==='board') {
            title.textContent='Whiteboard';
            const next=window.AmrCoach?.next({});
            if (next) note('Next challenge · '+next.label);
            action('Walk me through it',b=>window.AmrGuide.open(b,'guide',next?.label),'route');
            note('Try a different assumption. Your saved result stays as it is.');
            action('Try a scenario',b=>window.AmrScenarios.open(b),'sliders');
            action('Challenge my decision',()=>talk('challenge'),'scale-balanced');
            play('Build a model bank','miniature-bank','landmark');
            play('Fix the chart','repair-chart','screwdriver-wrench');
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
            const latest=note('');
            refreshPrivate=()=>{
                const reports=(window.AmrResultMemory?.all()||[]).sort((a,b)=>b.savedAt-a.savedAt);
                latest.textContent=reports.length?'Latest result · '+reports[0].snapshot.caption:'Your saved tool results will appear here.';
            };
            refreshPrivate();
            action('Review results',b=>window.AmrCoach.open(b,'results'),'chart-line');
            action('Continue on another device',b=>window.AmrBridge.open(b,'draft'),'mobile-screen');
            action('Transfer saved work',b=>window.AmrBridge.open(b,'continuity'),'arrow-right-arrow-left');
            play('Look inside the laptop','inside-laptop','laptop');
            action('Coach me',()=>talk('coach'),'compass');
            action('Translate for my audience',()=>talk('translate'),'language');
            action('Rehearse for the board',()=>talk('boardroom'),'users');
            play('Take a call','incoming-call','phone');
            play('Open a late spreadsheet','spreadsheet-nap','table');
            play('Lift technical debt','technical-debt','toolbox');
            act('key-point','Tell me who you need to convince.');
        } else if (id==='desk') {
            title.textContent='Desk journal';
            const events=window.AmrCoach.calendar();
            note(events.length?'Upcoming commitments on this device':'No open commitments. Set one to put it on your calendar.');
            for(const event of events.slice(0,3)) {
                const row=make('div',pane,'office-date');
                make('time',row,'',new Date(event.due+'T12:00').toLocaleDateString(undefined,{month:'short',day:'numeric'})).dateTime=event.due;
                make('span',row,'',event.text);
            }
            action('Decision journal',b=>window.AmrGuide.open(b,'decisions'),'book-open');
            action('Review my progress',()=>talk('progress'),'chart-line');
            const report=make('section',pane,'office-brief');
            report.hidden=true;
            const days=group();
            function brief(yesterday,refresh=false){
                // Rebuild from the active journal rather than keeping a private
                // copy in the DOM after a deletion, even in background tabs.
                report.replaceChildren();report.hidden=true;
                const data=window.AmrAwareness?.dailyBrief(yesterday);
                if(!data)return;
                const {date,decisions,reviews,due,positive,cautions,achievements,results}=data;
                const pose=yesterday?'review-yesterday':'review-day';
                if(!refresh) act(pose,window.AmrAwareness.review(pose)||'No activity recorded for this day.');
                refreshPrivate=()=>brief(yesterday,true);
                report.hidden=false;
                const heading=make('h4',report,'',(yesterday?'Yesterday':'Today')+' · '+date+' · Cairo');
                heading.tabIndex=-1;
                const line=msg=>make('p',report,'office-note',msg);
                line(results.length+' saved · '+positive.length+' positive · '+cautions.length+' to check');
                function section(label,rows,describe){
                    if(!rows.length)return;
                    const list=make('details',report);
                    list.open=true;
                    make('summary',list,'',label+' ('+rows.length+')');
                    for(const row of rows)make('p',list,'office-note',describe(row));
                }
                section('Decisions',decisions,d=>d.text+(d.reason?' — '+d.reason:''));
                section('Follow-ups completed',reviews,d=>d.text+(d.followup?' — '+d.followup:''));
                section('Discoveries',achievements,x=>x);
                section('What went well',positive,r=>r.snapshot.caption);
                section('Worth checking',cautions,r=>r.snapshot.caption);
                section('Open reviews due',due,d=>d.due+' · '+d.text);
                if(!results.length&&!decisions.length&&!reviews.length&&!achievements.length)line('No activity recorded for this day.');
                button(report,'Open saved results',b=>window.AmrCoach.open(b,'results'));
                if(due.length)button(report,'Follow up on a decision',b=>window.AmrGuide.open(b,'decisions'));
                if(!refresh){
                    heading.focus({preventScroll:true});
                    report.scrollIntoView({block:'nearest'});
                }
            }
            button(days,'Review today',()=>brief(false));
            button(days,'Yesterday',()=>brief(true));
            play('Check meeting time','meeting-watch','clock');
            play('Wind down','loosen-collar','moon');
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
            title.textContent=id==='clock'?'Cairo time':'Outside';
            const sky=get('weather'), time=get('time'), occasion=get('occasion');
            note(id==='clock'?stamp.textContent:sky?.caption||'Local weather is unavailable. The clock still follows Cairo time.');
            const other=scenes().filter(s=>s.kind==='invitation' || id==='sky' && s.kind==='season');
            const list=[id==='sky' && sky,occasion,...other,time].filter(Boolean)
                .filter(s=>permitted(s.pose));
            const playScene=scene=>{
                const take=window.AmrScenes.replay(scene);
                if (!take) return pick(id);
                const fresh=scenes().find(s=>s.kind===scene.kind && s.pose===scene.pose);
                act(take,fresh.caption,take.startsWith('unwind-')?4400:3260);
            };
            for (const scene of list)
                action(scene.action,()=>playScene(scene),'circle-play');
            if(occasion?.pose==='holiday-ramadan') play(fasting()?'Check the time':'Share dates',fasting()?'iftar-clock':'offer-dates','moon');
            if(occasion?.pose==='holiday-eidFitr') play('Open an eidiya','gift-envelope','gift');
            const lead=id==='sky' ? sky : list[0];
            if(lead) playScene(lead);
            action('Surprise me',()=>act(window.AmrAwareness.surprise([])),'wand-magic-sparkles');
        } else if (id==='shelf') {
            title.textContent='Trophy shelf';
            const count=done();
            note(count+' of 10 chapters complete · '+known.size+' of '+Object.keys(finds).length+' moments collected on this device.');
            const unlocked=canOpen();
            action(unlocked?'Open the secret vault':'Visit the library',()=>pick(unlocked?'vault':'books',true),unlocked?'key':'book');
            action('Take a souvenir selfie',souvenir,'camera');
            const lucky=Object.keys(finds).filter(n=>!known.has(n)&&!hints[n]&&permitted(n));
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
                const confirm=action(canOpen()?'Erase moments except graduation':'Erase collected moments on this device',reset,'trash');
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
        saveStatus=make('small',copy,'office-save-status');
        saveStatus.setAttribute('role','status');showSaveStatus();
        const close=button(header,'Close office',()=>dialog.close(),'office-close','xmark');
        close.autofocus=true;
        navigation=make('nav',dialog,'office-tabs');
        navigation.setAttribute('aria-label','Office rooms');
        for(const [id,label,ic] of rooms) {
            const tab=button(navigation,label,()=>pick(id,true),'office-tab',ic);
            tab.dataset.room=id;tab.setAttribute('aria-controls','office-pane');
        }
        const body=make('div',dialog,'office-body');
        const stage=make('div',body,'office-stage');
        room=make('div',stage,'office-room');
        room.style.backgroundImage='url("'+photo+'")';
        const view=make('div',room,'office-window');
        make('i',view,'office-boat');make('i',view,'office-bird');make('i',view,'office-bird twin');
        display=make('div',room,'office-display');
        display.setAttribute('aria-hidden','true');
        spines=make('div',display,'office-spines');
        make('i',display,'office-fern fa-solid fa-seedling');make('i',display,'office-light fa-solid fa-lightbulb');
        make('i',display,'office-banner fa-solid fa-award');
        challenge=make('span',display,'office-total');
        furnishing=button(room,'Open furniture',()=>{},'office-piece office-furnishing');
        furnishing.hidden=true;
        const hands=make('div',room,'office-hands');
        make('i',hands);make('i',hands);
        const figure=button(room,'Chat with Amr',()=>talk(),'office-figure');
        actor=make('span',figure,'office-actor');
        actor.setAttribute('aria-hidden','true');
        const lab=[['sketch','Draw a prop','pencil',13,47],['wardrobe','Outfit and decor','shirt',86,43]];
        for (const [name,label,ic,x,y] of [...places,...lab]) {
            const btn=button(room,label,()=>pick(name,true),'office-pin',ic);
            btn.dataset.place=name;
            btn.title=label;
            btn.style.left=x+'%';btn.style.top=y+'%';
            btn.setAttribute('aria-controls','office-pane');
            btn.addEventListener('pointerenter',e=>{
                if(e.pointerType!=='mouse' || playing || !lively()) return;
                const dir=(y<40?'up-':y>65?'down-':'')+(x<53?'left':'right');
                clearTimeout(dwell);
                dwell=setTimeout(()=>{
                    if(!lively() || !dialog.open || playing || !btn.matches(':hover')) return;
                    glancing=true;
                    window.AmrArt.paint(actor,'notice-'+dir);
                },500);
            });
            btn.addEventListener('pointerleave',stopGlance);
        }
        window.addEventListener('amr-mode-change',stopGlance);
        document.addEventListener('visibilitychange',stopGlance);
        matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',stopGlance);
        readout=make('p',stage,'office-caption');
        readout.setAttribute('role','status');
        pane=make('section',body,'office-pane');pane.id='office-pane';
        dialog.addEventListener('close',()=>{
            if(dialog.open)return;
            stopGlance();clearTimeout(rest);clearInterval(interval);
            window.AmrArt.cancel(actor);playing=false;
            const picture=pane.querySelector('.office-picture');
            if(picture)window.AmrArt.cancel(picture);
            if(current==='desk'||current==='laptop')clearPrivate();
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
            if(current==='sky'||current==='clock'||current==='cup') pick(current);
        });
    }
    function clearPrivate(){
        refreshPrivate=null;
        pane.replaceChildren();
        readout.textContent='';
    }
    function updatePrivate(){
        if(dialog?.open && refreshPrivate) {
            readout.textContent='';
            refreshPrivate();
        }
    }
    window.addEventListener('amr-sync-scope-change',()=>{
        if(!dialog || (current!=='desk' && current!=='laptop'))return;
        clearPrivate();
        if(dialog.open)dialog.close();
    });
    for(const event of ['amr-guide-change','amr-stored-results-change','amr-result-memory-change'])
        window.addEventListener(event,updatePrivate);
    window.addEventListener('storage',event=>{
        if(event.key===null||event.key?.startsWith('amr-decisions-v1/'))updatePrivate();
        if(event.key===null||event.key===key||event.key===cabinet){
            readOffice();
            refreshWardrobe();
        }
    });
    window.addEventListener('pageshow',updatePrivate);
    function open(trigger,destination='') {
        if (!dialog) build();
        if (dialog.open) return;
        invoker=trigger;
        readOffice();showSaveStatus();
        reconcileGraduation();dialog.showModal();update();pick(destination);
        interval=setInterval(update,10000);
        if(destination) return;
        const due=window.AmrCoach?.reviewDue?.();
        if (!lively()) {
            window.AmrArt.paint(actor,stand());
            readout.textContent=due?'Open the journal to review a due commitment.':'Welcome in. What shall we work on?';
            return;
        }
        act(due?'report-ready':window.AmrAwareness?.phrase()||'at-rest',
            due?'Open the journal to review a due commitment.':'Welcome in. What shall we work on?',1850);
    }
    window.AmrOffice=Object.freeze({open,discover,awardsOn,hasProp:id=>known.has('make-'+id),get collectionSize(){return known.size;}});
    window.addEventListener('amr-coach-change',()=>{
        if(dialog?.open) {decorate();if (current==='desk') pick('desk');}
    });
    window.addEventListener('amr-bank-change',()=>{
        if(!dialog?.open)return;
        if(current==='meeting'||current==='wardrobe')pick(current);else decorate();
    });
    document.querySelector('[data-amr-office]')?.addEventListener('click',e=>open(e.currentTarget));
})();
