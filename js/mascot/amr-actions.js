/* Timed full-body cells. The player preloads required sheets before
   showing the first frame. A separate ending may be optional. */
(() => {
    'use strict';
    const sheets = ['suit','extras','study','physical','reading','errands','habits','surprise','desk','play','audit','measures','coach','day','weather'];
    // The umbrella swings slightly into the transparent gutter. Move the
    // sampling windows together to keep its tip and the open palm intact.
    const offsets = {'weather~1':-16,'weather~2':-16,'coach~3':-5};
    // The two stages meet at the contact frame. The complete scene also
    // supplies any approach frames a short hold hasn't reached yet.
    const holds = Object.freeze({
        pat: {ready:'pat-ready', release:'pat-smile', scene:'friendly-pat'},
        'high-five': {ready:'high-five-ready', release:'high-five-return', scene:'high-five-together'},
        ear: {ready:'ear-ready', release:'ear-reply', scene:'listening-hand'},
        poked: {ready:'hop-ready', release:'hop-land', scene:'shoe-hop'}
    });
    function install(register, frames, clips) {
        for (const name of sheets) {
            register('life-' + name, Array.from({length:8}, (_,i) => name + '~' + i), 4, 'life/' + name);
        }
        for (const [frame,dx] of Object.entries(offsets)) {
            const column = Number(frame.split('~')[1]);
            frames.get(frame).position = (column * 384 + dx) * 100 / 1152 + '% 0%';
        }
        // Keys are zero-based indexes within a single 4×2 sheet. Holding on
        // a contact frame gives weight to the action without a looping GIF.
        function sequence(id, sheet, keys, timing, effect, mirror = false, still = keys.length - 1) {
            const cells = [...keys].map(i => frames.get(sheet + '~' + i));
            clips.set(id, {cells,timing,loop:-1,still,effect,mirror});
        }
        function reprise(id, source, keys, timing, effect, mirror = false) {
            const track = clips.get(source);
            clips.set(id, {cells:[...keys].map(i => track.cells[+i]),timing,loop:-1,still:keys.length-1,effect,mirror});
        }
        // All contact gestures use the registered full-body artwork. Timing
        // includes the anticipation, contact and recovery rather than a loop.
        function performanceClip(id, parts, still, accents = {}) {
            const cells = [], timing = [];
            for (const [sheet, order, delays] of parts) {
                for (const key of order) cells.push(frames.get('motion-'+sheet+'-'+(+key+1)));
                timing.push(...delays);
            }
            const beats = cells.map((_, i) => {
                const mark = accents[i];
                if (mark) return {icon:mark, side:'right', action:'pulse', count:1, level:.8};
            });
            clips.set(id, {cells, timing, beats, still, loop:-1});
        }
        for (const [pose,track] of Object.entries(window.AmrGyroArt?.tracks || {})) {
            const sheet=track.file.slice('amr-motion-'.length);
            performanceClip(pose,[[sheet,track.frames,track.timing]],track.frames.indexOf(track.still));
            clips.get(pose).mirror=track.mirror;
        }
        function hold(id, ready, release, still, accents, optionalFrom) {
            const info = holds[id];
            performanceClip(info.ready, ready, id==='high-five' ? 2 : ready[0][1].length-1);
            performanceClip(info.release, release, still, accents);
            const start = clips.get(info.ready), finish = clips.get(info.release);
            finish.continueFrom = {ready:info.ready, scene:info.scene};
            // Scene previews and keyboard users get the whole gesture at once.
            const offset = start.cells.length-1;
            if (optionalFrom) finish.optionalFrom = optionalFrom;
            clips.set(info.scene, {
                cells:start.cells.slice(0,-1).concat(finish.cells),
                timing:start.timing.slice(0,-1).concat(finish.timing),
                beats:start.beats.slice(0,-1).concat(finish.beats),
                optionalFrom:optionalFrom && offset+optionalFrom,
                still:id==='high-five' ? offset : offset+still, loop:-1
            });
        }
        // Ease into the first wave, make the return brisker, then let the
        // wink and open palm read before the arm comes back to rest.
        performanceClip('wave-back', [
            ['wave','012343454267',[80,105,145,225,175,160,150,300,220,150,95,190]]
        ], 4, {4:'spark',7:'spark'});
        hold('pat', [['pat','0123',[85,105,140,290]]],
            [['pat','34567',[135,455,305,365,260]]], 1, {1:'heart'});
        hold('high-five', [['high-five','0123',[70,100,130,230]]], [
            ['high-five','34567',[90,230,110,135,145]],
            ['delight','1657',[125,510,130,190]]
        ], 1, {1:'spark',6:'star'}, 5);
        // A hold beside the cheek raises the hand to the ear. Stay on the
        // contact frame until release, then tilt in, acknowledge and relax.
        hold('ear', [['curious','0123',[85,115,140,225]]],
            [['curious','34567',[125,550,190,330,200]]], 1);
        // The hop slows at the apex and settles through bent knees.
        hold('poked', [['land','7543',[70,110,130,240]]],
            [['land','32101234567',[85,85,125,155,125,85,140,120,155,310,200]]], 3, {3:'spark'});
        // A second deliberate hold shares the contact cell. Answer with
        // a different recovery, without repeating a leap or a celebration.
        function again(id, sheet, order, delays) {
            const {ready, release}=holds[id];
            const start=clips.get(ready), name=release+'-again';
            performanceClip(name,[[sheet,order,delays]],order.length-1);
            const finish=clips.get(name);
            const scene=name+'-full';
            finish.continueFrom={ready,scene};
            finish.repeat=true;
            clips.set(scene,{cells:start.cells.slice(0,-1).concat(finish.cells),
                timing:start.timing.slice(0,-1).concat(delays),repeat:true,
                still:start.cells.length-1,loop:-1});
        }
        again('pat','pat','3234567',[100,165,195,495,345,210,200]);
        again('ear','curious','3454567',[110,310,180,370,180,325,170]);
        again('high-five','high-five','3567',[255,195,380,270]);
        again('poked','land','34567',[130,195,235,510,310]);
        sequence('straighten','suit','01213',[110,135,180,100,380]);
        sequence('loosen-collar','suit','3212010',[310,220,290,440,170,230,780]);
        if(clips.has('time-sunset'))reprise('meeting-watch','time-sunset','012321',[200,210,560,450,300,340]);
        sequence('fix-hair','suit','456567',[260,210,190,145,230,380]);
        sequence('mirror','suit','0121567',[190,170,250,190,270,240,430],'shine');
        sequence('balance-left','physical','0121',[88,128,225,340]);
        sequence('balance-right','physical','0121',[88,128,225,340],null,true);
        sequence('recover','physical','103',[110,170,380]);
        sequence('brace','physical','4565',[85,110,235,260],'speed');
        sequence('jacket-left','physical','45657',[70,110,165,120,240],'breeze');
        sequence('jacket-right','physical','45657',[70,110,165,120,240],'breeze',true);
        sequence('windswept','physical','4565657',[90,130,210,150,210,240,620],'breeze');
        sequence('dizzy','suit','4456567',[120,175,135,130,135,145,310],'dizzy');
        reprise('lean-in','curious','01234',[100,110,125,135,330]);
        reprise('curious-return','curious','34567',[110,85,115,135,230]);
        reprise('welcome','greet','01234567',[135,120,150,210,160,145,140,545],'shine');
        // A slow double wave and a short book salute stay legible at phone size.
        reprise('pickup-wave','greet','012343454267',[120,130,145,175,220,190,235,240,165,160,140,240],'shine');
        clips.get('pickup-wave').still = 7;
        sequence('pickup-book','coach','45676',[250,180,250,1120,290],'shine',false,0);
        sequence('welcome-back','coach','456',[290,195,650]);
        sequence('retrieve-folder','study','0123',[240,275,540,740]);
        sequence('file-away','study','3210',[350,410,220,320]);
        sequence('graduate','study','4567',[285,295,430,1170],'award');
        sequence('device-transfer','study','01230',[280,355,420,630,460],'transfer');
        sequence('turn-page','reading','0123',[155,205,285,490]);
        sequence('little-book','reading','0123123',[295,310,275,540,380,225,590]);
        sequence('highlight','reading','4567',[180,240,385,530],'shine');
        sequence('retrieve-bookmark','reading','01213',[225,475,340,240,520],'ribbon');
        sequence('mark-quiz','desk','456757',[170,255,270,145,200,305]);
        sequence('quiz-review','reading','14565',[195,215,260,485,405]);
        sequence('quiz-passed','coach','4567',[190,210,270,540],'check');
        sequence('chapter-done','reading','3210',[320,215,220,780],'check');
        reprise('first-chapter','bookmark','0123',[275,285,375,705],'award');
        sequence('five-tools','surprise','0123',[265,320,540,940],'award');
        sequence('progress-chart','surprise','454567',[280,285,180,240,260,780],'shine');
        sequence('present','surprise','45675467',[300,290,310,505,310,320,330,600]);
        sequence('note-saved','desk','46574',[155,230,165,370,340],'check');
        sequence('check-math','desk','0121213',[185,295,225,180,240,295,450]);
        sequence('erase','desk','456567',[155,210,160,125,140,290]);
        sequence('weigh','audit','0123',[165,280,360,560]);
        sequence('stamp','audit','454567',[195,220,185,230,225,410]);
        sequence('compare-phones','measures','0123',[210,320,215,350]);
        sequence('span-gap','measures','4567',[170,230,375,620]);
        sequence('selfie','extras','0123210',[205,210,275,550,210,185,300],'flash');
        sequence('polish','extras','45675674',[180,170,155,160,180,155,210,400],'shine');
        sequence('catch-pointer','play','01213',[280,195,455,260,600],'cursor');
        sequence('drop-pen','play','4567',[365,165,450,550]);
        sequence('where-were-you','play','013',[250,265,680]);
        sequence('catch-papers','errands','4567',[270,355,305,650],'breeze');
        sequence('catch-coffee','habits','01213',[250,350,415,170,460],'breeze');
        sequence('coffee-break','habits','013',[325,510,620],'steam');
        sequence('hydrate','habits','45657',[320,215,610,260,420],'heat');
        sequence('clock-in','errands','3013',[295,540,310,540]);
        sequence('pack-up','errands','013',[430,285,700]);
        sequence('late','errands','22',[410,560],'clock');
        reprise('peek','curious','0123434567',[90,105,120,150,420,135,310,130,110,170],'peek');
        sequence('stretch','day','01213',[230,325,510,215,515],'dawn');
        sequence('tea','day','4567',[225,420,530,810],'steam');
        sequence('dry-umbrella','weather','0121213',[160,245,140,160,145,220,460],'rain');
        sequence('warm-hands','weather','456767',[230,300,255,270,240,560],'snow');
        reprise('sleepy','doze','01234567',[260,210,260,320,360,420,500,660],'sleep');
        reprise('lunch-break','lunch','0123434567',[280,220,255,230,440,240,360,285,240,320]);
        sequence('hint','coach','0123',[240,295,460,710],'hint');
        sequence('reassure','coach','456',[295,240,710]);
        // Each Cairo scene keeps its own art, including optional festive gifts.
        // Build follow-throughs on those specific contact frames.
        for (const id of window.AmrScenes?.ids || []) {
            const effect = id.split('-')[1];
            if (id.startsWith('holiday-')) {
                reprise('encore-' + id,id,'01232123',[210,210,330,430,240,190,255,655],effect);
            } else if (id.startsWith('weather-')) {
                reprise('encore-' + id,id,'012323',[165,245,305,395,270,630],effect);
            } else {
                reprise('encore-' + id,id,'012123',[210,275,340,275,320,610],effect);
            }
        }
    }
    // Keep original tool poses for the verdict and as a network fallback.
    // Only a matching measure can trigger a real prop insert.
    function inserts(tool, plan, frames) {
        const {phase,beats} = plan;
        if (window.AmrLife?.mode !== 'playful') return [];
        const clips = [];
        const put = (i, name, cell) => { clips[i] = frames.get(name + '~' + cell); };
        if (phase === 'calculating') {
            if (['roi','capex','ticker','cloudbillshock','flow','batchgauge','marginrisk','dumbpipecost'].includes(tool))
                [0,1,2].forEach((c,i)=>put(i,'desk',c));
        } else if (phase === 'edit' || phase === 'invalid') {
            // The field cue overlays the same tool on a cold or warm connection.
            return clips;
        } else if (phase === 'same') {
            put(0,'coach',4); put(1,'coach',5);
        } else if (['start','work'].includes(phase)) {
            if (tool === 'mysteryshop') {
                beats.forEach((beat,i) => {
                    if (beat?.icon === 'phone') put(i,'measures',beat.side === 'left' ? 1 : 3);
                });
            }
        } else {
            let measuring = false;
            beats.forEach((beat,i) => {
                if (!beat) return;
                const {icon,action,side,level} = beat;
                if (icon === 'folder' && phase === 'improved') {
                    put(i,'surprise',side === 'left' ? 4 : 5);
                } else if (icon === 'folder' && ['changed','worse'].includes(phase)) {
                    put(i,'study',side === 'left' ? 1 : 2);
                } else if (tool === 'mysteryshop' && icon === 'phone') {
                    const focus = side === 'left' ? 0 : 2;
                    put(i,'measures',focus + (action === 'tap' || action === 'pulse' ? 1 : 0));
                } else if (tool === 'roi') {
                    if (icon === 'coin') put(i,'audit',side === 'left' ? (action === 'appear' ? 0 : 1) : (action === 'appear' ? 1 : 2));
                    if (icon === 'scale') put(i,'audit',2);
                    if (icon === 'clock') put(i,'audit',3);
                } else if (tool === 'capex') {
                    if (icon === 'ticket') put(i,'audit',side === 'center' ? 4 : 5);
                } else if (tool === 'expgap') {
                    if (icon === 'tape') {
                        if (!measuring && i && !clips[i-1]) put(i-1,'measures',4);
                        put(i,'measures',level === 0 ? 4 : level <= .33 ? 5 : 6);
                        measuring = true;
                    }
                    if (icon === 'bridge') put(i,'measures',action === 'grow' ? 7 : 5);
                }
            });
        }
        return clips;
    }
    window.AmrActions = Object.freeze({install,inserts,holds,offsets:Object.freeze(offsets)});
})();
