/* Amr's performance library. All cue points are authored on a 384 by 512 stage.
   A closed smile, vowels, blinks and hands can change on independent beats. */
(() => {
    'use strict';
    const sheets = ['dialogue','expression','controls','perch','overtime','strategy','efficiency','keepsakes','cairo','vault','practice'];
    const groups = {};
    const talk = new WeakMap(), layers = new WeakMap();
    const furniture = new WeakMap();
    let neutral, closedEyes,closedPortrait;
    const lids=new WeakMap();
    // Measured outer-to-inner eye centres on the open, unobstructed rest
    // drawings, in 192 × 256 coordinates. Never cover glasses, props or
    // eyes already closed by the artist. Moving hands keep their own faces.
    const eyesAtRest={
        excel:[65,54,87,50],andoncord:[79,54,102,50],esgchain:[79,54,101,50],
        watermelonscan:[73,54,96,51],blameidx:[75,59,98,55],shadowrisk:[50,56,74,55],
        cloudbillshock:[51,53,75,52],datagov:[57,56,80,53],assessment:[45,56,68,52],
        readiness:[94,54,117,52],sprintcheck:[54,55,76,55],cognitive:[89,55,110,53],
        stats:[40,50,63,49],dumbpipecost:[116,53,139,50],piicarry:[61,49,85,47],
        legacy:[47,56,70,56],greenlight:[99,58,122,54],bioniceconomics:[90,53,113,55],
        guardrails:[43,50,66,51],franchise:[57,52,79,49],nbc:[61,54,84,50],
        adaptflywheel:[46,54,70,54],threephaseroadmap:[72,58,93,54],
        zombieroom:[34,52,56,49],regsim:[45,53,68,53],risksim:[72,52,92,49],
        hirefire:[55,54,78,54],bubblesim:[74,58,97,56],meridianday1:[87,53,109,51],
        instantloanmvp:[96,54,118,51],bionicbank:[48,54,71,54],superbuilder:[48,52,70,52],
        translator:[86,54,109,52],roi:[76,58,98,54],board:[56,57,79,54],
        roleplay:[83,55,106,53]
    };
    const calm = () => window.AmrLife?.mode === 'quiet' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const emotions = {
        curious:['064','405','605','6045'], focused:['040','460','640','0404'],
        encouraging:['053','354','6503','3453'], impressed:['023','3253','0243','0323'],
        concerned:['060','6040','6406','604'], confident:['043','403','3543','453'],
        reflective:['076','670','0740','6070'], proud:['034','345','3473','03453'],
        relaxed:['030','073','703','0370'], playful:['3263','2543','623','3523'],
        sleepy:['070','707','0707','7070']
    };
    const moods = Object.keys(emotions);
    // Select the demonstration from the state of the result. Caution has
    // its own measured response even when the direction of change is unknown.
    const phases=['intro','example','first','improved','same','worse','changed','review','caution','positive','returning'];
    const coachingTracks={
        explain:['dialogue','054','450','0453','345','060','605','4605','640','604','354','0345'],
        challenge:['expression','413','513','323','713','463','263','453','143','623','743','153'],
        coach:['dialogue','605','065','054','534','6045','0650','405','6405','650','3543','0565'],
        progress:['controls','456','465','4564','4567','4664','4654','4565','4656','465','467','45674'],
        translate:['dialogue','650','6504','654','635','605','6045','6545','645','640','653','6054']
    };
    function coaching(mode,result,tool) {
        if (!Object.hasOwn(coachingTracks,mode)) return;
        const phase=!result ? (tool?'review':'intro') : result.preview?'example':
            result.historical?'returning':result.repeated?'same':
            ['worse','same'].includes(result.phase)?result.phase:result.tone==='caution'?'caution':
            phases.includes(result.phase)?result.phase:result.tone==='positive'?'positive':'first';
        return 'guide-'+mode+'-'+phase;
    }
    const forces=['light','steady','strong'];
    const responsive=['lifted','swing-left','swing-right','fly-left','fly-right','land','fall','walk-left',
        'walk-right','startle','balance-left','balance-right','jacket-left','jacket-right','brace'];
    function motion(pose,force) {
        if (!responsive.includes(pose)) return pose;
        return forces[force<.38?0:force<.78?1:2]+'-'+pose;
    }
    const directions = ['up-left','up','up-right','left','center','right','down-left','down','down-right'];
    const performance = {
        'At the controls':{
            'pull-lever':['controls','0123', [190,320,210,680]],
            'reset-lever':['controls','3210',[200,180,240,500]],
            'read-chart':['controls','456765',[245,320,330,510,290,480]],
            'clip-ready':['controls','45',[180,560],'check'],
            'edge-seat':['perch','01232',[135,170,500,1200,480]],
            'side-rest':['perch','44',[580,600]],
            'corner-peek':['perch','454',[165,790,480]],
            'save-place':['perch','67',[595,720],'ribbon'],
            'change-tools':['practice','456',[340,420,380]],
            'report-ready':['practice','567',[320,400,640]],
            'pack-report':['practice','7654',[400,220,340,550]],
            'ask-again':['dialogue','506',[300,170,600]],
            'key-point':['dialogue','0543',[185,260,470,460]],
            'agree':['dialogue','3703',[200,250,145,560]],
            'voice-demo':['dialogue','012103',[100,160,140,180,90,560]],
            'mirror-talk':['practice','012123',[320,380,360,320,415,760]],
            'incoming-call':['overtime','01232321',[340,310,390,280,320,290,260,410]],
            'paper-storm':['overtime','45657',[280,340,410,215,620],'breeze'],
            'pick-up-papers':['overtime','764',[365,355,650]],
            'lost-papers':['overtime','456754',[180,230,280,490,340,580],'breeze'],
            'chess-match':['strategy','010123',[550,350,420,310,510,780]],
            'miniature-bank':['strategy','4567',[340,420,460,820],'shine'],
            'technical-debt':['efficiency','012123',[275,395,320,260,450,740]],
            'shred-process':['efficiency','4567',[440,420,620,740]],
            'signed-copy':['keepsakes','012123',[260,315,285,255,320,820],'shine'],
            'birthday':['keepsakes','4567',[800,670,380,820],'award'],
            'trophy-selfie':['keepsakes','667',[210,450,900],'award'],
            'open-vault':['vault','010123',[430,435,340,290,610,850],'shine'],
            'spreadsheet-nap':['vault','4567',[380,595,970,570]],
            'iftar-clock':['cairo','01',[780,950],'ramadan'],
            'offer-dates':['cairo','12',[550,1120],'ramadanDates'],
            'gift-envelope':['cairo','13',[520,1050],'eidFitr'],
            'summer-jacket':['cairo','456',[430,510,860],'heat'],
            'cool-lemonade':['cairo','45676',[380,380,540,840,480],'heat'],
            'jacket-back':['cairo','654',[410,390,470]],
            'listen-close':['dialogue','065',[240,720,490]],
            'confirm-step':['dialogue','0453',[180,410,330,450],'check']
        }
    };
    function install(register,frames,clips) {
        closedPortrait=frames.get('blink');
        for (const name of sheets)
            register('exec-'+name, Array.from({length:8},(_,i)=>name+'@'+i),4,'executive/'+name);
        const cell = (sheet,i) => frames.get(sheet+'@'+i);
        neutral = cell('dialogue',0); closedEyes = cell('expression',0);
        let group;
        function put(id,cells,timing,effect,mirror=false,still=cells.length-1,meta={}) {
            if (group) (groups[group] ||= []).push(id);
            clips.set(id,{cells,timing,loop:-1,still,effect,mirror,...meta});
        }
        for (const [section,list] of Object.entries(performance)) {
            group = section;
            for (const [name,[sheet,keys,timing,effect]] of Object.entries(list))
                put(name,[...keys].map(i=>cell(sheet,i)),timing,effect);
        }
        group = '';
        put('speaking',[neutral],[160]);
        put('at-rest',[neutral],[2200]);
        for (const side of ['left','right']) {
            for (let i=0;i<4;i++) put('lever-'+side+'-'+i,[cell('controls',i)],[360],null,side==='right');
            for (const [level,n] of Object.entries({up:7,middle:6,down:5}))
                put('point-'+side+'-'+level,[4,6,n].map(i=>cell('controls',i)),[135,180,650],null,side==='right');
        }
        group = 'Expressions';
        // Contact poses have an unbroken silhouette. Eyebrows and eyes may
        // articulate separately only on the locked, forward-facing portraits.
        for (const [mood,phrases] of Object.entries(emotions)) {
            phrases.forEach((keys,n) => {
                const tempo = [220,300,420,170][n] * (mood==='sleepy'?1.6:1);
                const cells = [...keys].map((k,i)=>{
                    if (i && k==='0' && ['focused','concerned','reflective','curious'].includes(mood))
                        return cell('expression',({focused:3,concerned:2,reflective:6,curious:1})[mood]);
                    return cell('dialogue',k);
                });
                put('feel-'+mood+'-'+(n+1),cells,cells.map((_,i)=>tempo+(i===1?165:0)),null,false,cells.length-1,{mood});
            });
        }
        group = 'Attention';
        directions.forEach((dir,i) => {
            const target = frames.get('gaze-'+dir);
            const midway = cell('expression',[4,1,5,4,0,5,4,2,5][i]);
            const glance = cell('expression',[7,1,7,4,0,5,6,2,6][i]);
            const center = frames.get('gaze-center');
            put('notice-'+dir,[center,target],[95,420]);
            put('follow-'+dir,[neutral,midway,glance],[105,240,680],null,i===0||i===6);
            put('scan-'+dir,[target,center,target,center],[360,180,360,480]);
            put('check-'+dir,[neutral,glance,closedEyes,neutral],[90,580,105,480],null,i===0||i===6);
        });
        group = 'Motion';
        for (const source of responsive) {
            const base=clips.get(source);
            if(!base) continue;
            const size=base.cells.length;
            const orders=size===8?['01357','01234567','0123434567']:size===5?
                ['014','01234','0123234']:['013','0123','012123'];
            // Quick, hard gestures have a longer recoil. All timings are in ms.
            orders.forEach((order,n)=>{
                const keys=Array.from(order,Number);
                const timing=keys.map(i=>Math.round(base.timing[i]*[1.18,1,.79][n]));
                const loop=base.loop<0?-1:Math.max(0,keys.indexOf(base.loop));
                put(forces[n]+'-'+source,keys.map(i=>base.cells[i]),timing,base.effect,base.mirror,
                    Math.max(0,keys.indexOf(base.still)),{loop});
            });
        }
        group='Coaching';
        for (const [mode,[sheet,...phrases]] of Object.entries(coachingTracks)) {
            phases.forEach((phase,i)=>{
                const cells=Array.from(phrases[i],n=>cell(sheet,n));
                const beat=mode==='challenge'?375:mode==='coach'?305:mode==='translate'?345:mode==='progress'?290:255;
                put('guide-'+mode+'-'+phase,cells,cells.map((_,n)=>n===cells.length-1?780:n===1?beat*1.4:beat),
                    phase==='improved'?'check':null);
            });
        }
        group='Hand gestures';
        // Contact, sustained action and release. These share hand-drawn
        // frames with the props while preserving grip and body orientation.
        for (const [label,sheet,take] of [
            ['greet','wave','01234567'],['raise-hand','high-five','01234567'],['ruffle','pat','01234567'],
            ['make-note','write','01234567'],['show-result','report','01234567'],['think','think','01234567'],
            ['cheer','cheer','01234567'],['coffee','coffee','01234567'],['take-bite','lunch','01234567'],
            ['look-up','eyes-up','01234567'],['reach','poke','01234567'],['applause','delight','01234567'],
            ['straighten','suit','0123'],['comb','suit','4567'],['sign','keepsakes','0123'],['build','strategy','4567'],
            ['deal','overtime','4567'],['point','controls','4567'],['move-knight','strategy','0123'],['unlock','vault','0123']
        ]) {
            const hand=i=>frames.get('motion-'+sheet+'-'+(+i+1))||frames.get(sheet+'~'+i)||cell(sheet,i);
            const frameset=Array.from(take,hand);
            const actions=take.length===8?['0123','23454345','4567']:['01','1212','23'];
            actions.forEach((order,n)=>{
                const cells=Array.from(order,k=>frameset[k]);
                put(label+'-'+['reach','hold','finish'][n],cells,cells.map((_,j)=>j===cells.length-1?680:take.length===8?150:350));
            });
        }
        // Each scene has distinct beginnings, contact and return movements.
        // Source shots stay on their own sheet (one request per sequence).
        for (const id of window.AmrScenes?.ids || []) {
            const [kind,theme] = id.split('-');
            const take = clips.get(id);
            group = ({time:'Daily routines',weather:'Weather variations',holiday:'Occasion variations'})[kind];
            const reprise = (label,keys,times,still) => put(label+'-'+id,[...keys].map(n=>take.cells[n]),times,theme,false,still);
            reprise('return','3210',[440,290,210,520],0);
            reprise('inspect','0121023',[250,380,510,180,210,350,820],6);
            if (kind==='time' || kind==='weather') reprise('settle','01232321',[125,210,335,450,235,420,320,550],3);
            if (kind==='time') {
                reprise('start','01012',[190,310,150,250,710],4);
                reprise('finish','12321',[290,220,460,315,530],2);
                reprise('repeat','01230123',[220,240,265,540,280,295,315,810],7);
                reprise('unwind','0123210123',[440,510,525,620,515,310,240,310,365,760],3);
                reprise('pause','01212',[330,325,850,390,710],2);
            }
        }
    }
    function clearLids(sprite) {
        lids.get(sprite)?.remove();
        lids.delete(sprite);
    }
    function blinkAtRest(sprite,pose) {
        const anchors=eyesAtRest[pose.slice(5)];
        if (!Array.isArray(anchors) || !closedPortrait || navigator.connection?.saveData) return;
        const [x,y,u,v]=anchors;
        const anchor=document.createElement('span'),mask=document.createElement('span');
        anchor.className='amr-lid-anchor';
        anchor.setAttribute('aria-hidden','true');
        mask.style.backgroundImage='url("'+closedPortrait.url+'")';
        mask.style.backgroundPosition=closedPortrait.position;
        mask.style.transform='translate('+(((x+u)/2-99)*100/192)+'%,'+(((y+v)/2-52)*100/256)+'%) '+
            'rotate('+Math.atan2(v-y,u-x)+'rad) scaleX('+(Math.hypot(v-y,u-x)/24)+')';
        anchor.append(mask);
        sprite.appendChild(anchor);
        lids.set(sprite,anchor);
    }
    function clear(sprite) {
        clearLids(sprite);
        furniture.get(sprite)?.remove();
        furniture.delete(sprite);
        const state = layers.get(sprite);
        if (state) state.nodes.forEach(layer=>layer.remove());
        layers.delete(sprite);
        delete sprite.dataset.articulated;
        if (sprite.dataset.pose==='speaking') stop(sprite);
    }
    function layer(sprite,part,cell) {
        const el = document.createElement('span');
        el.setAttribute('aria-hidden','true');
        el.className = 'amr-joint amr-'+part;
        el.style.backgroundImage = 'url("'+cell.url+'")';
        el.style.backgroundPosition = cell.position;
        sprite.appendChild(el);
        return el;
    }
    function draw(sprite,cell,pose,clip,index,still) {
        if (!sprite.classList || !sprite.appendChild) return;
        clearLids(sprite);
        // Place a physical seat or door frame behind the contact pose.
        // In the workspace the real card edge is already the seat.
        const prop=pose==='corner-peek'?'jamb':pose==='edge-seat' && !sprite.classList.contains('amr-page-sprite')?'seat':'';
        if (prop && !furniture.has(sprite) && sprite.parentElement) {
            const item=document.createElement('span');
            item.className='amr-furniture amr-'+prop;
            item.setAttribute('aria-hidden','true');
            sprite.before(item);furniture.set(sprite,item);
        }
        const animated = !still && cell.atlas==='exec-dialogue' && Number(cell.frame.split('@')[1])<=3;
        if (!animated) {
            if (layers.has(sprite)) clear(sprite);
            if (!clip && !still && pose.startsWith('tool-') && sprite.classList.contains('amr-page-sprite'))
                blinkAtRest(sprite,pose);
            return;
        }
        if (!layers.has(sprite)) {
            sprite.dataset.articulated = 'true';
            const brows = layer(sprite,'brows',neutral);
            const eyes = layer(sprite,'eyes',closedEyes);
            const mouth = layer(sprite,'mouth',neutral);
            layers.set(sprite,{nodes:[brows,eyes,mouth],mouth,brows});
        }
        const face = layers.get(sprite);
        face.brows.style.backgroundPosition = (clip?.mood==='curious' || cell.frame==='dialogue@2') ? '66.66667% 0%' : cell.position;
        face.mouth.style.backgroundPosition = cell.position;
        face.mouth.hidden = pose!=='speaking';
    }
    function stop(sprite) {
        const state = talk.get(sprite);
        if (state) clearTimeout(state.timer);
        talk.delete(sprite);
    }
    // Four visemes on the dialogue atlas. A word boundary from Web Speech
    // always overrides the predicted timing. Between boundaries, follow the
    // actual spelling, with longer holds for vowels and punctuation.
    function visemes(text) {
        const beats=[];
        for(const sound of String(text||'').toLowerCase().slice(0,4096).match(/oo|ou|ow|ee|ea|ie|sh|ch|th|[\s]+|./gu)||[]){
            const pause=/[.,;،؟?!…:\n]/u.test(sound);
            const shut=pause || /^[\smbpبم]/u.test(sound);
            const mouth=shut?0:/^(oo|ou|ow|sh|ch|[ouwقو])/.test(sound)?2:/^[eiyي]/.test(sound)?3:1;
            const hold=pause?185:shut?42:/[aeiouايؤو]/u.test(sound)?86:43;
            const previous=beats.at(-1);
            if(previous && previous[0]===mouth) previous[1]=Math.min(260,previous[1]+hold);
            else beats.push([mouth,hold]);
        }
        if(!beats.length) return [[1,90],[3,85],[2,100],[0,60]];
        beats.push([0,85]);
        return beats;
    }
    function speak(sprite,active,word) {
        if (!sprite || !window.AmrArt) return;
        if (!active || calm()) {
            stop(sprite);
            if (sprite.dataset.pose==='speaking' || !active) window.AmrArt.paint(sprite,'at-rest');
            return;
        }
        const state = talk.get(sprite) || {index:0};
        talk.set(sprite,state);
        clearTimeout(state.timer);
        state.beats=visemes(word);
        state.index = 0;
        function pulse() {
            if (state!==talk.get(sprite)) return;
            if (!sprite.isConnected || document.hidden || calm()) return stop(sprite);
            const face = layers.get(sprite);
            const [shape,ms]=state.beats[state.index++];
            if (face) face.mouth.style.backgroundPosition = (shape*100/3)+'% 0%';
            if(state.index<state.beats.length) state.timer=setTimeout(pulse,ms);
        }
        if (sprite.dataset.pose!=='speaking') window.AmrArt.paint(sprite,'speaking',pulse);
        else pulse();
    }
    window.AmrCharacter = Object.freeze({install,draw,clear,speak,visemes,groups,moods:Object.freeze(moods),directions,coaching,motion});
})();
