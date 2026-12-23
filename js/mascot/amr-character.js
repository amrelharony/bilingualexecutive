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
    // The last drawing is both the held expression and the reduced-motion
    // portrait. Name it explicitly, even if the preceding gesture is brief.
    const emotions = {
        curious:['calm wonder listen','listen wonder right','right wonder listen','left blink right wonder'],
        focused:['calm study wonder','wonder study calm','left check study','right blink study'],
        encouraging:['calm nod offer','listen nod offer','listen calm nod','nod calm offer'],
        impressed:['calm surprise admire','surprise smile admire','right surprise smile','calm surprise right admire'],
        concerned:['calm wonder study','study blink wonder','wonder study wonder','calm blink study'],
        confident:['calm nod idea','right nod calm','offer calm idea','left calm offer'],
        reflective:['calm blink nod','left nod wonder','right calm nod','wonder left blink nod'],
        proud:['nod calm smile','offer nod smile','calm smile admire','right smile nod smile'],
        relaxed:['calm nod calm','calm blink left','nod right calm','right blink calm'],
        playful:['smile listen laugh','surprise offer smile','listen surprise laugh','smile offer surprise admire'],
        sleepy:['calm blink calm','nod blink nod','calm blink calm nod','nod calm blink nod']
    };
    const moods = Object.keys(emotions);
    // Select the demonstration from the state of the result. Caution has
    // its own measured response even when the direction of change is unknown.
    const coachingTracks={
        explain:{
            intro:'calm offer idea',example:'idea offer calm',first:'calm idea offer calm',
            same:'calm listen calm',changed:'right calm wonder',review:'listen idea calm',returning:'calm right offer',
            worse:'wonder blink study',caution:'calm study blink wonder',
            improved:'nod right offer',positive:'offer idea smile'
        },
        challenge:{
            intro:'left wonder listen',example:'right wonder offer',first:'left wonder calm',
            same:'left nod calm',changed:'left calm right wonder',review:'wonder left calm',returning:'wonder right listen',
            worse:'study wonder study',caution:'wonder blink study wonder',
            improved:'wonder nod idea',positive:'wonder right admire'
        },
        coach:{
            intro:'calm listen offer idea',example:'calm listen offer',first:'calm offer idea calm',
            same:'listen calm nod offer',changed:'listen wonder calm',review:'listen idea calm offer',returning:'calm offer listen offer',
            worse:'calm blink wonder study',caution:'study calm wonder',
            improved:'offer nod idea',positive:'calm offer idea smile'
        },
        progress:{
            intro:'down across chart',example:'chart across down',first:'chart down across chart',
            same:'chart across chart',changed:'chart down across down',review:'chart across down across',returning:'chart down across up chart',
            worse:'calm study wonder study',caution:'study wonder blink study',
            improved:'chart down across',positive:'chart down across up'
        },
        translate:{
            intro:'calm offer listen',example:'listen offer calm idea',first:'listen offer idea',
            same:'listen calm offer calm',changed:'listen left right calm',review:'listen idea offer',returning:'listen calm offer idea',
            worse:'study blink wonder study',caution:'calm wonder blink study',
            improved:'listen nod idea',positive:'listen offer smile'
        }
    };
    function feedback(result,tool) {
        if (!result) return tool?'review':'intro';
        if (result.preview) return 'example';
        // A saved or repeated warning still needs attention. A higher
        // absolute score cannot turn deterioration into a success either.
        if (result.phase==='worse') return 'worse';
        if (result.tone==='caution') return 'caution';
        if (result.historical) return 'returning';
        if (result.repeated || result.phase==='same') return 'same';
        if (result.comparison?.tradeoff) return 'changed';
        if (result.phase==='improved') return 'improved';
        if (result.tone==='positive') return 'positive';
        return result.phase==='changed'?'changed':'first';
    }
    function coaching(mode,result,tool) {
        if (!Object.hasOwn(coachingTracks,mode)) return;
        return 'guide-'+mode+'-'+feedback(result,tool);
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
        const cues={
            calm:neutral,surprise:cell('dialogue',2),smile:cell('dialogue',3),idea:cell('dialogue',4),
            offer:cell('dialogue',5),listen:cell('dialogue',6),laugh:cell('dialogue',7),
            blink:closedEyes,wonder:cell('expression',1),study:cell('expression',2),check:cell('expression',3),
            left:cell('expression',4),right:cell('expression',5),nod:cell('expression',6),admire:cell('expression',7),
            chart:cell('controls',4),down:cell('controls',5),across:cell('controls',6),up:cell('controls',7)
        };
        const sequence=text=>text.split(' ').map(id=>cues[id]);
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
                const cells=sequence(keys);
                const timing=cells.map((c,i)=>c===closedEyes && mood!=='sleepy'?105:tempo+(i===1?165:0));
                put('feel-'+mood+'-'+(n+1),cells,timing,null,false,cells.length-1,{mood});
            });
        }
        group = 'Attention';
        directions.forEach((dir,i) => {
            const target = frames.get('gaze-'+dir);
            const midway = cell('expression',[4,1,5,4,0,5,4,2,5][i]);
            const glance = cell('expression',[7,1,7,4,0,5,6,2,6][i]);
            const center = frames.get('gaze-center');
            if (dir==='center') {
                // Return from reading, blink, then settle on the reader.
                // The generic directions would repeat the same centre cell
                // or leave Amr's eyes closed on the final frame.
                put('notice-center',[frames.get('gaze-down'),center],[95,420]);
                put('follow-center',[neutral,closedEyes,neutral],[105,90,680]);
                put('scan-center',[frames.get('gaze-left'),center,frames.get('gaze-right'),center],[300,180,300,480]);
                put('check-center',[neutral,cell('expression',5),cell('expression',4),closedEyes,neutral],[90,285,285,95,480]);
                return;
            }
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
                // A film is one continuous movement. Change its pace, never its steps.
                const keys=base.film?base.cells.map((_,i)=>i):Array.from(order,Number);
                const timing=keys.map(i=>Math.round(base.timing[i]*[1.18,1,.79][n]));
                const loop=base.loop<0?-1:Math.max(0,keys.indexOf(base.loop));
                put(forces[n]+'-'+source,keys.map(i=>base.cells[i]),timing,base.effect,base.mirror,
                    Math.max(0,keys.indexOf(base.still)),{loop});
            });
        }
        group='Coaching';
        for (const [mode,phrases] of Object.entries(coachingTracks)) {
            for(const [phase,phrase] of Object.entries(phrases)) {
                const cells=sequence(phrase);
                const beat=mode==='challenge'?375:mode==='coach'?305:mode==='translate'?345:mode==='progress'?290:255;
                const timing=cells.map((c,n)=>c===closedEyes?105:n===cells.length-1?780:n===1?Math.round(beat*1.4):beat);
                put('guide-'+mode+'-'+phase,cells,timing,phase==='improved'?'check':null);
            }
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
            // On the high-five sheet 2 is the preparatory crouch, 3 the
            // grounded open palm, 4 the jump and 5 the landing.
            const actions=label==='raise-hand'?['01','23','4567']:
                take.length===8?['0123','23454345','4567']:['01','1212','23'];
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
    function draw(sprite,cell,pose,clip,index,still,repaint) {
        if (!sprite.classList || !sprite.appendChild) return;
        clearLids(sprite);
        // The new portraits supply their own eyes, brows and mouth. Keep the
        // speech clock alive if the canvas replaces a sheet in mid-sentence.
        if (sprite.dataset.amr279) {
            layers.get(sprite)?.nodes.forEach(node=>node.remove());
            layers.delete(sprite);
            delete sprite.dataset.articulated;
            if (repaint) {
                layers.set(sprite,{nodes:[],repaint});
                syncFace(sprite,talk.get(sprite));
            }
            return;
        }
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
            const otherBrow = layer(sprite,'brows amr-brows-far',neutral);
            const eyes = layer(sprite,'eyes',closedEyes);
            const mouth = layer(sprite,'mouth',neutral);
            layers.set(sprite,{nodes:[brows,otherBrow,eyes,mouth],mouth,brows,otherBrow});
        }
        const face = layers.get(sprite);
        face.brows.style.backgroundPosition = (clip?.mood==='curious' || cell.frame==='dialogue@2') ? '66.66667% 0%' : cell.position;
        face.otherBrow.style.backgroundPosition=face.brows.style.backgroundPosition;
        face.mouth.style.backgroundPosition = cell.position;
        face.mouth.hidden = pose!=='speaking';
        if (pose==='speaking') syncFace(sprite,talk.get(sprite));
    }
    // The four registered drawings supply the texture. Individual lip
    // closures, spreads and apertures use separate mouth-local transforms.
    // Predict phones between browser word boundaries, without microphone access.
    const pronunciations={
        a:'AH',the:'DH AH',is:'IH Z',of:'AH V',one:'W AH N',two:'T UW',you:'Y UW',your:'Y AO R',
        are:'AA R',we:'W IY',to:'T UW',do:'D UW',does:'D AH Z',go:'G OW',our:'AW R',
        should:'SH UH D',could:'K UH D',would:'W UH D',first:'F ER S T',more:'M AO R',than:'DH AE N',
        result:'R IH Z AH L T',results:'R IH Z AH L T S',change:'CH EY N JH',changed:'CH EY N JH D',
        before:'B IH F AO R',after:'AE F T ER',risk:'R IH S K',growth:'G R OW TH',cost:'K AO S T',
        score:'S K AO R',value:'V AE L Y UW',percent:'P ER S EH N T',time:'T AY M',
        customer:'K AH S T AH M ER',business:'B IH Z N IH S',technology:'T EH K N AA L AH JH IY',
        money:'M AH N IY',revenue:'R EH V AH N UW',flow:'F L OW',through:'TH R UW',
        enough:'IH N AH F',though:'DH OW',thought:'TH AO T',now:'N AW',how:'HH AW',
        data:'D EY T AH',team:'T IY M',book:'B UH K',people:'P IY P AH L',amr:'AA M R',
        profit:'P R AA F IH T',loss:'L AO S',ratio:'R EY SH IY OW',measure:'M EH ZH ER',
        higher:'HH AY ER',lower:'L OW ER',improved:'IH M P R UW V D',worse:'W ER S',
        decision:'D IH S IH ZH AH N',finance:'F AY N AE N S',bank:'B AE NG K',
        strategy:'S T R AE T AH JH IY',chapter:'CH AE P T ER',investment:'IH N V EH S T M AH N T',
        tools:'T UW L Z',riskier:'R IH S K IY ER',review:'R IH V Y UW',compare:'K AH M P EH R'
    };
    // Expand common unvocalized terms only during pronunciation. Explicit
    // harakat supplied by the reader always take precedence.
    const arabicReadings={
        'النتيجة':'اَلنَّتِيجَة','نتيجة':'نَتِيجَة','النتائج':'اَلنَّتَائِج','نتائج':'نَتَائِج',
        'النتيجه':'اَلنَّتِيجَة','نتيجتك':'نَتِيجَتُكَ','المخاطر':'اَلْمَخَاطِر','مخاطر':'مَخَاطِر',
        'النسبة':'اَلنِّسْبَة','نسبة':'نِسْبَة','ارتفعت':'اِرْتَفَعَتْ','انخفضت':'اِنْخَفَضَتْ',
        'تحسن':'تَحَسُّن','تحسنت':'تَحَسَّنَتْ','الربح':'اَلرِّبْح','الأرباح':'اَلْأَرْبَاح',
        'مقارنة':'مُقَارَنَة','معدل':'مُعَدَّل','العائد':'اَلْعَائِد','الاستثمار':'اَلِاسْتِثْمَار',
        'مرحبا':'مَرْحَبًا','عمرو':'عَمْر','التكلفة':'اَلتَّكْلِفَة','البنك':'اَلْبَنْك',
        'من':'مِنْ','على':'عَلَى','في':'فِي','هل':'هَلْ','إلى':'إِلَى','هذا':'هَذَا','هذه':'هَذِهِ'
    };
    function mouthFor(sound,shape) {
        if (/^(?:F|V|ف)$/u.test(sound)) return 'bite';
        if (/^(?:TH|DH|S|Z|[ثذسزصظ])$/u.test(sound)) return 'dental';
        if (/^(?:SH|CH|JH|ZH|[شج])$/u.test(sound)) return 'pucker';
        if (/^(?:OW|AO|OY|ؤ)$/u.test(sound)) return 'oval';
        if (/^(?:T|D|L|R|N|ER|AH|[تدطرنلةض])$/u.test(sound)) return 'part';
        if (/^(?:M|B|P|[بم])$/u.test(sound)) return 'press';
        return ['rest','open','round','wide'][shape];
    }
    const letterNames='EY|B IY|S IY|D IY|IY|EH F|JH IY|EY CH|AY|JH EY|K EY|EH L|EH M|EH N|OW|P IY|K Y UW|AA R|EH S|T IY|Y UW|V IY|D AH B AH L Y UW|EH K S|W AY|Z IY'.split('|');
    const digits='Z IH R OW|W AH N|T UW|TH R IY|F AO R|F AY V|S IH K S|S EH V AH N|EY T|N AY N'.split('|');
    const arabicDigits='صفر واحد اثنين ثلاثة أربعة خمسة ستة سبعة ثمانية تسعة'.split(' ');
    const sounds={
        tion:'SH AH N',sion:'ZH AH N',tch:'CH',dge:'JH',igh:'AY',ph:'F',sh:'SH',ch:'CH',
        th:'TH',ng:'NG',ck:'K',ee:'IY',ea:'IY',ie:'IY',oo:'UW',oi:'OY',oy:'OY', ou:'AW',ow:'OW',
        qu:'K W',aw:'AO',au:'AO',ai:'EY',ay:'EY',oa:'OW',wh:'W',er:'ER',ar:'AA R',or:'AO R',
        a:'AE',e:'EH',i:'IH',o:'OW',u:'UH',y:'IY',c:'K',q:'K',x:'K S'
    };
    function english(word) {
        const lower=word.toLowerCase();
        if (Object.hasOwn(pronunciations,lower)) return pronunciations[lower].split(' ');
        if (/^[A-Z]{2,5}$/.test(word)) return Array.from(word,c=>letterNames[c.charCodeAt(0)-65]).join(' ').split(' ');
        const letters=lower.replace(/^kn/,'n').replace(/^wr/,'r').replace(/([bdfglmnprst])\1/g,'$1')
            .replace(/c(?=[eiy])/g,'s').replace(/([^aeiouy])e$/,'$1');
        const phones=[];
        for(let i=0;i<letters.length;) {
            let count=1;
            for(const n of [4,3,2]) {
                if (i+n<=letters.length && Object.hasOwn(sounds,letters.slice(i,i+n))) {count=n;break;}
            }
            const part=letters.slice(i,i+count);
            phones.push(...(sounds[part] || part.toUpperCase()).split(' '));
            i+=count;
        }
        return phones;
    }
    function pronunciation(word,ar) {
        if (/^[A-Za-z]+$/.test(word)) return english(word);
        if (/^[\d٠-٩۰-۹]+$/u.test(word)) {
            const numbers=Array.from(word,c=>c.charCodeAt(0)&15);
            return ar ? Array.from(numbers.map(n=>arabicDigits[n]).join('')) : numbers.map(n=>digits[n]).join(' ').split(' ');
        }
        if (/^[%٪]$/u.test(word)) return ar ? Array.from('بالمئة') : english('percent');
        return Array.from((arabicReadings[word] || word).normalize('NFC'));
    }
    function language(text) {
        const arabic=text.match(/[\u0621-\u064a\u0671-\u06d3]/gu)?.length || 0;
        const latin=text.match(/[a-z]/gi)?.length || 0;
        return arabic>0 && arabic*1.3>=latin ? 'ar-EG' : 'en-US';
    }
    // Keep UTF-16 offsets in the original utterance. Never use offsets in
    // normalized Arabic or expanded acronyms as SpeechSynthesis charIndex.
    function score(text) {
        const source=String(text || '');
        const beats=[],words=[];
        let at=0;
        const ar=language(source)==='ar-EG';
        function add(shape,ms,cue='',merge=false,mouth=mouthFor('',shape)) {
            const previous=beats.at(-1);
            if (merge && previous?.shape===shape && previous.mouth===mouth && previous.ms+ms<=240) previous.ms+=ms;
            else beats.push({at,shape,mouth,ms,cue});
            at+=ms;
        }
        for (const token of source.matchAll(/[A-Za-z]+|[\u0621-\u065f\u0670-\u06d3]+|[\d٠-٩۰-۹]+|[%٪]|[.!?؟…]+|[,،؛;:—–]+|\s+|[\p{L}\p{N}]+/gu)) {
            const word=token[0],index=token.index;
            if (/^\s/u.test(word)) {
                if (!beats.length || beats.at(-1).cue==='pause') continue;
                const newline=/[\r\n]/.test(word);
                add(0,newline?250:44,newline?'pause':'gap');
                continue;
            }
            if (/^[.!?؟…,،؛;:—–]/u.test(word)) {
                if (/^[.,]$/.test(word) && /\d/.test(source[index-1]) && /\d/.test(source[index+1])) continue;
                const question=/[?؟]/u.test(word);
                const accent=question?'question':word.includes('!')?'emphasis':'';
                if (accent && words.length) {
                    const from=words.at(-1).at;
                    for (let i=beats.length-1;i>=0 && beats[i].at>=from;i--) beats[i].cue=accent;
                }
                add(0,word.includes('…') || word==='...'?475:/[.!?؟]/u.test(word)?305:188,'pause');
                continue;
            }
            words.push({index,end:index+word.length,at});
            const first=beats.length;
            for (const sound of pronunciation(word,ar)) {
                if (sound==='ّ') { // Shadda doubles the preceding consonant.
                    if (beats.length>first) {beats.at(-1).ms+=48;at+=48;}
                    continue;
                }
                if (/^[ْـ\u0653-\u065f]$/u.test(sound)) continue;
                const closed=/^(?:M|B|P|[بم])$/u.test(sound);
                const round=/^(?:UW|UH|OW|OY|AO|W|SH|CH|JH|ZH|[وؤٌُشج])$/u.test(sound);
                const spread=/^(?:IY|IH|EH|Y|V|F|S|Z|TH|DH|[يئٍِفثذسزصظ])$/u.test(sound);
                const vowel=/^(?:AA|AE|AH|AO|AW|AY|EH|ER|EY|IH|IY|OW|OY|UH|UW|[اآأإىويئؤًٌٍَُِٰ])$/u.test(sound);
                const long=/^(?:IY|UW|OW|[اآىوي])$/u.test(sound);
                const short=/^[ًٌٍَُِ]$/u.test(sound);
                const ms=vowel?(long?110:short?56:83):closed?63:49;
                const shape=closed?0:round?2:spread?3:1;
                add(shape,ms,'',beats.length>first,mouthFor(sound,shape));
                if (sound==='AY' || sound==='EY') add(3,55);
                if (sound==='AW') add(2,55);
            }
        }
        add(0,88,'end');
        return {words,beats,duration:at};
    }
    function visemes(text) {
        return score(text).beats.map(({shape,ms,mouth})=>[shape,ms,mouth]);
    }
    // Keep a single absolute clock. Slow phones can skip stale frames instead
    // of accumulating timer drift. A real boundary re-anchors the WHOLE
    // remaining line, including when the engine reports just its first word.
    function speechClock(plan,start,rate=1,initialPace=1) {
        let origin=start,offset=0,pausedAt=null,previous;
        const base=1/Math.min(3,Math.max(.25,Number(rate)||1));
        let pace=base*initialPace,pausedMs=0;
        const position=now=>offset+Math.max(0,(pausedAt ?? now)-origin)/pace;
        function boundary(event,now) {
            const index=event.charIndex;
            if (pausedAt!==null || !Number.isInteger(index) || index<0 ||
                (event.name && event.name!=='word' && event.name!=='sentence')) return false;
            const word=plan.words.find(w=>w.end>index);
            if (!word || (previous && word.at<=previous.at)) return false;
            // Use the audio clock when supplied in seconds. Some mobile
            // engines always emit zero, or report milliseconds instead.
            const elapsed=Number(event.elapsedTime)*1000;
            if (previous && previous.now!==null) {
                const distance=word.at-previous.at, wall=now-previous.now;
                const audio=elapsed-previous.elapsed;
                const actual=audio>0 && Math.abs(audio-wall)<Math.max(120,wall*.35)?audio:wall;
                if (distance>=85 && actual>=65) {
                    const ratio=Math.min(2.1*base,Math.max(.48*base,actual/distance));
                    pace=pace*.62+ratio*.38;
                }
            }
            previous={at:word.at,now,elapsed};
            offset=word.at;
            origin=now;
            return true;
        }
        function pause(now) {
            if (pausedAt===null) pausedAt=now;
        }
        function resume(now) {
            if (pausedAt===null) return;
            origin+=now-pausedAt;
            pausedMs+=now-pausedAt;
            pausedAt=null;
            if (previous) previous.now=null;
        }
        function sample(now) {
            if (pausedAt!==null) return {shape:0,mouth:'rest',cue:'pause',delay:0};
            const t=position(now);
            let low=0,high=plan.beats.length;
            while(low+1<high) {
                const i=(low+high)>>1;
                if (plan.beats[i].at<=t) low=i;
                else high=i;
            }
            const {shape,mouth,cue}=plan.beats[low];
            const next=plan.beats[high];
            return {shape,mouth,cue,delay:next?Math.max(8,Math.ceil((next.at-t)*pace)):0};
        }
        // A complete line also calibrates voices without word boundaries.
        // Ignore clipped, paused or unusually delayed end events.
        function completed(now) {
            if (pausedAt!==null || plan.words.length<3) return;
            const ratio=(now-start-pausedMs)/(base*plan.duration);
            if (ratio>=.45 && ratio<=2.3) return .45*initialPace+.55*ratio;
        }
        return {boundary,pause,resume,sample,completed};
    }
    function stop(sprite) {
        const state=talk.get(sprite);
        if (!state) return;
        clearTimeout(state.timer);
        talk.delete(sprite);
        delete sprite.dataset.prosody;
    }
    const lips = {rest:'rest',press:'m',bite:'f',dental:'th',part:'l',wide:'ee',open:'ah',round:'oh',oval:'oh',pucker:'oo'};
    function syncFace(sprite,state,sample) {
        const face=layers.get(sprite);
        if (!face || !state) return;
        const {shape,mouth,cue}=sample || state.clock.sample(window.performance.now());
        if (face.repaint) {
            sprite.dataset.prosody=cue;
            face.repaint('mouth-'+(lips[mouth] || 'rest'));
            return;
        }
        face.mouth.style.backgroundPosition=(shape*100/3)+'% 0%';
        face.mouth.dataset.viseme=mouth;
        face.brows.style.backgroundPosition=cue==='question' || cue==='emphasis'?'66.66667% 0%':neutral.position;
        face.otherBrow.style.backgroundPosition=cue==='question'?neutral.position:face.brows.style.backgroundPosition;
        sprite.dataset.prosody=cue;
    }
    function pulse(sprite,state) {
        if (state!==talk.get(sprite)) return;
        clearTimeout(state.timer);
        if (!sprite.isConnected || document.hidden || calm()) {
            stop(sprite);
            if (sprite.isConnected) window.AmrArt.paint(sprite,'at-rest');
            return;
        }
        if (!layers.has(sprite)) return; // Async atlas load calls pulse when ready.
        const sample=state.clock.sample(window.performance.now());
        syncFace(sprite,state,sample);
        if (sample.delay) state.timer=setTimeout(()=>pulse(sprite,state),sample.delay);
    }
    const voicePace=new Map();
    function speak(sprite,active,text,rate=1,voice='') {
        if (!sprite || !window.AmrArt) return;
        stop(sprite);
        if (!active || calm()) {
            if (sprite.dataset.pose==='speaking' || !active) window.AmrArt.paint(sprite,'at-rest');
            return;
        }
        const key=language(text||'')+'/'+voice;
        const state={key,clock:speechClock(score(text),window.performance.now(),rate,voicePace.get(key))};
        talk.set(sprite,state);
        if (sprite.dataset.pose==='speaking' && layers.has(sprite)) pulse(sprite,state);
        else window.AmrArt.paint(sprite,'speaking',()=>pulse(sprite,state));
    }
    function speechEvent(sprite,kind,event) {
        const state=talk.get(sprite);
        if (!state) return;
        const now=window.performance.now();
        if (kind==='end') {
            const pace=state.clock.completed(now);
            if (pace) voicePace.set(state.key,pace);
            state.clock.pause(now);
        } else if (kind==='pause') state.clock.pause(now);
        else if (kind==='resume') state.clock.resume(now);
        else if (kind!=='boundary' || !state.clock.boundary(event,now)) return;
        pulse(sprite,state);
    }
    window.AmrCharacter = Object.freeze({install,draw,clear,speak,speechEvent,visemes,language,
        score,speechClock,groups,moods:Object.freeze(moods),directions,coaching,motion});
})();
