/* Every frame uses a 3:4 full-body cell. Sheets load when their first pose is shown. */
(() => {
    'use strict';
    const atlases = {
        character: ['idle', 'blink', 'greet', 'wave', 'walk-left', 'walk-right', 'lifted', 'land',
            'sunny', 'rain', 'wind', 'cold', 'night', 'celebrate', 'lantern', 'reading'],
        tools: ['book', 'academy', 'radar', 'forge', 'sims', 'translator', 'roi', 'board',
            'team', 'security', 'negotiation', 'planning'],
        fieldwork: ['mysteryshop', 'spreadsheet', 'data', 'meeting', 'lighthouse', 'incident', 'branch', 'payments']
    };
    const frames = new Map();
    const images = new Map();
    const selections = new WeakMap();
    const lastScene = new WeakMap();
    const sceneIds = new Set([...(window.AmrScenes?.ids || []), ...(window.AmrScenes?.extraIds || [])]);
    const playing = new Set();
    const clips = new Map();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function register(atlas, names, cols = 4, file = 'amr-' + atlas) {
        names.forEach((frame, slot) => {
            const corrected = window.AmrProportions?.replacement(file,slot);
            const source = corrected?.file || file;
            const index = corrected?.index ?? slot;
            const columns = corrected?.cols || cols;
            const rows = corrected?.rows || names.length/cols;
            const path = source.startsWith('repairs') ? 'assets/amr-'+source+'.webp?v=body-12' : 'assets/companion/'+source+'.webp?v=figure-4';
            const x = corrected?.x ?? index%columns*100/(columns - 1);
            frames.set(frame,{frame,atlas:corrected?'fixed-'+source:atlas,url:new URL(path,document.baseURI).href,
                file:source,index,cols:columns,bindFile:file,bindIndex:slot,
                size:columns*100+'% '+rows*100+'%',
                position:x+'% '+Math.floor(index/columns)*100/(rows-1)+'%'});
        });
    }
    Object.entries(atlases).forEach(([atlas, names]) => register(atlas, names));
    register('gaze', ['up-left','up','up-right','left','center','right','down-left','down','down-right']
        .map(direction => 'gaze-' + direction), 3);
    for (const pose of [...(window.AmrScenes?.ids || []), 'bookmark', 'listen']) {
        const sequence = [1,2,3,4].map(n => pose + '-' + n);
        register(pose, sequence, 2, 'scenes/' + pose);
        clips.set(pose, { cells: sequence.map(key => frames.get(key)), timing: [230,330,510,900], still:2, loop:-1 });
    }

    // Each original illustration below belongs to exactly one catalog tool.
    const existingToolFrames = {
        'compdef': 'security',
        'dataswamp': 'data',
        'translator': 'translator',
        'board': 'board',
        'mysteryshop': 'mysteryshop',
        'excel': 'spreadsheet',
        'squad': 'team',
        'ticker': 'meeting',
        'roadmap12': 'planning',
        'lighthouse': 'lighthouse',
        'roi': 'roi',
        'omar2015': 'branch',
        'national-rails': 'payments',
        'andoncord': 'incident',
        'roleplay': 'negotiation'
    };
    Object.entries(existingToolFrames).forEach(([id, original]) => frames.set('tool-' + id, frames.get(original)));
    const toolSheets = [
        [
            'fintechimmune', 'expgap', 'marginrisk', 'dumbpipe',
            'batchgauge', 'singleview', 'silodensity', 'excelfragility',
            'esgchain', 'cultural-debt', 'hippo', 'watermelonscan'
        ],
        [
            'blameidx', 'labaudit', 'culture', 'psysafety',
            'empiricism', 'dodaudit', 'zombiescrum', 'waterscrumfall',
            'featurefactory', 'govgap', 'govquadrant', 'shadowrisk'
        ],
        [
            'cloudbillshock', 'shadow', 'datagov', 'p2pready',
            'maturity', 'zombieproj', 'assessment', 'dt_tracker',
            'adaptation', 'bilingual-compass', 'talent-radar', 'tshape'
        ],
        [
            'talent', 'boardroom', 'resisttype', 'stratcompass',
            'agenticready', 'factsaudit', 'factspentest', 'ailockin',
            'invismap', 'superapp', 'embedthreat', 'detector'
        ],
        [
            'readiness', 'boardtriage', 'repairkit', 'sprintcheck',
            'cognitive', 'stats', 'feed', 'glossary',
            'library', 'unbundle', 'fintechplan', 'hiddenspread'
        ],
        [
            'dumbpipecost', 'piicarry', 'excelfactory', 'legacy',
            'geology', 'greenlight', 'safetyplan', 'agilecompliance',
            'bioniceconomics', 'aivelocity', 'velvalue', 'guardrails'
        ],
        [
            'canvas', 'dpcanvas', 'datacontract', 'datamesh',
            'lineage', 'dataslo', 'capex', 'vsfunding',
            'vsm', 'ias38', 'twoinbox', 'vendor'
        ],
        [
            'vendorpyramid', 'vested', 'goldilocks', 'bubblekit',
            'shields', 'charter', 'flow', 'franchise',
            'scaleroadmap', 'turnaround', 'adr', 'kpi'
        ],
        [
            'repair', 'skillmatrix', 'reskill', 'jargonbuilder',
            'claylayer', 'nbc', 'eagles', 'mmr',
            'storyboard', 'reversementor', 'memo', 'policyencoder'
        ],
        [
            'threelevelai', 'aikillswitch', 'adaptflywheel', 'flywheel',
            'threephaseroadmap', 'three-r', 'phygital', 'onyx',
            'fintechattack', 'conway', 'escaperoom', 'silobreaker'
        ],
        [
            'strangler', 'swampescape', 'workingsoftware', 'clapforred',
            'redscreen', 'bingo', 'zombieroom', 'auditgame',
            'regsim', 'risksim', 'govtightrope', 'hirefire'
        ],
        [
            'bubblesim', 'lighthousescale', 'lighthouseconsole', 'gemba',
            'hipposim', 'resistneg', 'bilingual90day', 'whatif',
            'meridianday1', 'instantloanmvp', 'simulator', 'future'
        ],
        [
            'aria', 'selfdrive', 'bionicbank', 'superbuilder',
            'tool-input', 'tool-result'
        ]
    ];
    toolSheets.forEach((ids, index) => {
        const names = ids.map(id => id === 'tool-input' || id === 'tool-result' ? id : 'tool-' + id);
        register('kit-' + String(index + 1).padStart(2, '0'), names, ids.length === 6 ? 3 : 4);
    });
    frames.set('thinking', frames.get('reading'));
    frames.set('cheer', frames.get('celebrate'));

    const toolTracks = new Map();
    const choreography = new WeakMap();
    function toolCells(id) {
        if (!frames.has('tool-' + id) || id === 'input' || id === 'result') return;
        if (!toolTracks.has(id)) {
            const atlas = 'prop-' + id;
            const names = ['rest','reach','use','present','approve','inspect'].map(state => atlas + '-' + state);
            register(atlas, names, 3, 'tool-actions/' + id);
            // If the director has not loaded, keep holding this tool. A raw tone
            // alone cannot distinguish a preview or a mixed result from a win.
            const fallback = {cells:[frames.get(names[2])], timing:[350], still:0, loop:-1};
            toolTracks.set(id, { names, fallback });
        }
        return toolTracks.get(id);
    }
    // A deliberate hold demonstrates the tool. Only real input and receipts
    // use the choreography director, so this cannot publish or save a result.
    function demonstration(id) {
        const pose = 'demonstrate-' + id;
        if (!clips.has(pose)) {
            const tracks = toolCells(id);
            if (!tracks) return;
            clips.set(pose, {
                cells: [0,1,2,1,0].map(i => frames.get(tracks.names[i])),
                timing: [160,260,610,260,250], still:2, loop:-1
            });
        }
        return pose;
    }
    // Small moments beside an open tool, drawn from the same six cells: rest,
    // reach, use, present, approve and inspect. None of them claims a result.
    const moments = {
        reach:['1', [1050], ['reach']],
        test:['121', [230,640,300], ['reach','adjust','settle']],
        press:['121', [90,340,210], ['reach','press','settle']],
        show:['13', [200,1350], ['reach','present']],
        study:['5', [1700], ['inspect']],
        weigh:['1513', [240,1250,220,900], ['reach','inspect','reach','present']]
    };
    function bench(id, kind) {
        const pose = 'bench-' + kind + '-' + id;
        if (!clips.has(pose)) {
            const tracks = moments[kind] && toolCells(id);
            if (!tracks) return;
            const [order, timing, moves] = moments[kind];
            clips.set(pose, {cells:[...order].map(i => frames.get(tracks.names[i])), timing, still:0, loop:-1,
                motions:moves.map(move => ({move, side:'right', level:.62}))});
        }
        return {pose, duration:clips.get(pose).timing.reduce((sum, ms) => sum + ms, 0)};
    }
    function propTrack(id, kind, tone, activity) {
        if (kind !== 'tool-input' && kind !== 'tool-result') return;
        const tracks = toolCells(id);
        if (!tracks) return;
        const plan = activity && window.AmrToolChoreography?.plan(activity,kind);
        if (plan) {
            if (!choreography.has(plan)) choreography.set(plan, {
                ...plan, cells:plan.order.map((i,n) => n===plan.still && plan.finish && frames.has(plan.finish)
                    ? frames.get(plan.finish) : frames.get(tracks.names[i])),
                inserts:window.AmrActions?.inserts(id,plan,frames)
            });
            return choreography.get(plan);
        }
        return tracks.fallback;
    }

    const eight = [0,1,2,3,4,5,6,7];
    function clip(pose, sheet, timing, { order = eight, loop = -1, still = 3, mirror = false } = {}) {
        const atlas = 'motion-' + sheet;
        const cells = eight.map(i => atlas + '-' + (i + 1));
        if (!frames.has(cells[0])) register(atlas, cells);
        clips.set(pose, { cells: order.map(i => frames.get(cells[i])), timing, loop, still, mirror });
    }

    // Holds are part of each action: a blink is brief, a cup of coffee takes time.
    clip('idle', 'idle', [1450,300,480,320,85,100,230,1800], { loop:0, still:0 });
    clip('look-left', 'attention', [75,105,150,280], { order:[0,1,2,3], still:2 });
    clip('look-right', 'attention', [75,105,150,280], { order:[4,5,6,7], still:2 });
    for (const [direction, sheet] of [['up','eyes-up'], ['down','eyes-down']]) {
        clip('look-' + direction, sheet, [75,105,145,240], { order:[0,1,2,3], still:2 });
        clip('look-' + direction + '-left', sheet, [70,90,140,240], { order:[0,1,4,5], still:3, mirror:direction === 'up' });
        clip('look-' + direction + '-right', sheet, [70,90,140,240], { order:[0,1,6,7], still:3 });
    }
    clip('curious', 'curious', [90,100,120,100,210,140,130,160]);
    clip('startle', 'startle', [55,65,80,150,120,120,110,165], { still:2 });
    clip('greet', 'wave', [85,95,100,130,125,130,115,135]);
    clip('wave', 'wave', [85,95,100,130,125,130,115,135]);
    clip('pat', 'pat', [70,95,140,135,155,140,115,115]);
    clip('poke', 'poke', [55,70,95,115,130,105,95,130]);
    clip('bashful', 'bashful', [115,145,155,150,240,195,130,180]);
    // New rhythms and sides, drawn only from the original full-body poses.
    for (const side of ['left','right']) {
        clip('pat-' + side, 'pat', [70,95,125,350,140,110,95,115],
            {order:[0,1,2,3,2,5,6,7], mirror:side==='left'});
    }
    clip('tickle', 'poke', [60,80,95,140,100,145,90,165,95,125],
        {order:[0,1,3,4,3,4,3,4,6,7]});
    clip('shrug', 'poke', [85,110,145,410,170,135], {order:[0,1,2,6,5,7]});
    clip('shy', 'bashful', [95,170,220,1100,215,190,210], {order:[0,1,2,3,2,1,7]});
    clip('wiggle', 'poke', [75,105,140,130,120,140,115,110,120],
        {order:[0,2,4,5,6,4,5,6,7]});
    clip('high-five-ready', 'high-five', [60,85,105,150], { order:[0,1,2,3], still:3 });
    clip('high-five', 'high-five', [85,155,105,115,220], { order:[3,4,5,6,7], still:1 });
    clip('delight', 'delight', [80,95,100,115,140,125,210,150], { still:6 });
    // The shoe tap still crouches with the original landing sheet, and the joint
    // map is checked against every original. A sheet loads only when it is used.
    for (const sheet of ['carry','swing','fall','fly','land','walk','rest'])
        register('motion-' + sheet, eight.map(i => 'motion-' + sheet + '-' + (i + 1)));
    // Twelve films drawn as one continuous movement each. Orders use the numbers
    // printed in the artist's notes, 1 to 8. They bring their own eyes, hands
    // and ground line, so the joint map and the portraits leave them alone.
    for (const sheet of ['walk','carry','sleep','headphones','scroll-rush','download-catch','copy-quote',
        'light-switch','trailer-popcorn','goodbye-return','lean-look','tap-glass'])
        register('film-' + sheet, eight.map(i => 'film-' + sheet + '-' + (i + 1)), 4, 'motion/' + sheet);
    function film(pose, sheet, order, timing, { loop = -1, still = 0, mirror = false } = {}) {
        clips.set(pose, { cells:[...order].map(n => frames.get('film-' + sheet + '-' + n)), timing, loop, still, mirror, film:true });
    }
    // Held by the collar. His legs trail the hand, then swing until they settle.
    film('lifted', 'carry', '133234', [260,190,420,300,420,300], { loop:2, still:1 });
    for (const [side, trail, swing] of [['right','2','4'], ['left','4','2']]) {
        film('drag-' + side, 'carry', '3' + trail, [150,260], { loop:0, still:1 });
        film('swing-' + side, 'carry', trail, [400]);
        film('dangle-' + side, 'carry', trail + '3' + swing + '3' + trail + '3' + swing + '3' + trail + '3' + swing + '3',
            [80,95,250,110,230,125,210,150,560,380,560,900], { loop:8 });
        film('fly-' + side, 'carry', trail + '5', [150,400], { still:1 });
    }
    film('fall', 'carry', '5', [400]);
    film('land', 'carry', '678', [150,140,650], { still:2 });
    film('touch-down', 'carry', '67', [170,400], { still:1 });
    film('walk-right', 'walk', '12345678', Array(8).fill(78), { loop:0 });
    film('walk-left', 'walk', '12345678', Array(8).fill(78), { loop:0, mirror:true });
    film('doze', 'sleep', '1234343434345', [700,900,...Array(10).fill(1500),2300], { loop:2, still:2 });
    film('wake', 'sleep', '678', [450,900,950], { still:2 });
    // Put the headphones on once. Afterwards every return joins the music.
    const beat = Array(10).fill(470);
    film('headphones', 'headphones', '1234565456547', [420,380,520,...beat], { loop:3, still:2 });
    film('headphones-on', 'headphones', '4565456547', beat, { loop:0, still:1 });
    film('headphones-off', 'headphones', '8', [1200]);
    // Answers to what a visitor does on the page.
    film('scroll-rush', 'scroll-rush', '12345678', [160,150,300,440,280,320,420,560], { still:3 });
    film('catch-book', 'download-catch', '12345678', [240,280,240,600,620,170,900,500], { still:6 });
    film('keep-quote', 'copy-quote', '12345678', [200,170,210,520,420,290,380,650], { still:7 });
    film('lights-off', 'light-switch', '1234', [240,240,520,1100], { still:3 });
    film('lights-on', 'light-switch', '5678', [240,240,520,1100], { still:3 });
    film('popcorn', 'trailer-popcorn', '12345678', [420,320,620,560,620,560,850,650], { still:7 });
    film('goodbye', 'goodbye-return', '1234', [240,280,760,1000], { still:2 });
    film('glad-return', 'goodbye-return', '5678', [240,280,380,900], { still:3 });
    film('hello-again', 'goodbye-return', '58', [240,760], { still:1 });
    film('knock-glass', 'tap-glass', '1232345678', [200,190,130,100,160,480,420,480,560,560], { still:5 });
    // He leans towards what the mouse rests on, then presents it. The sheet
    // leans left, so the other side is its mirror.
    for (const side of ['left','right'])
        for (const [level, look] of [['up',3],['middle',4],['down',5]])
            film('spot-' + side + '-' + level, 'lean-look', '12' + look + '678', [110,160,560,760,480,360],
                { still:2, mirror:side === 'right' });
    clip('coffee', 'coffee', [380,230,300,420,560,300,360,380], { still:3 });
    clip('lunch', 'lunch', [420,245,300,440,520,340,420,380], { still:3 });
    clip('tool-input', 'write', [260,380], { order:[2,3], still:1 });
    clip('tool-result', 'report', [290,420], { order:[2,3], still:1 });
    clip('thinking', 'think', [185,175,205,290,260,210,280,320], { loop:2 });
    clip('cheer', 'cheer', [85,95,115,100,120,150,210,180], { still:5 });

    window.AmrActions?.install(register,frames,clips);
    window.AmrCharacter?.install(register,frames,clips);
    window.AmrStudio?.install(register,frames,clips);
    window.AmrMoments?.install(register,frames,clips);
    window.AmrContext?.install(register,frames,clips);
    window.AmrStories?.install(register,frames,clips);
    window.AmrPacks?.install(register,frames,clips);
    const stillMode = () => reduced.matches || window.AmrLife?.mode === 'quiet';
    // The scene director owns motion and timing. Load the shared illustrations
    // independently so a slow module never blocks the reader or its controls.
    let portraits;
    const portraitReady = typeof HTMLCanvasElement === 'function' &&
        import(new URL('assets/amr-279/renderer.js', document.baseURI).href)
            .then(api => portraits = api, () => null);
    const gestures = {
        'at-rest':'rest', 'wave-back':'hello', 'pickup-wave':'hello', 'friendly-pat':'pat',
        'high-five-ready':'high-five', 'high-five-together':'high-five', 'high-five-return':'high-five',
        'pat-ready':'pat', 'pat-smile':'pat', 'ear-ready':'listen', 'ear-reply':'listen',
        'hop-ready':'shoes', 'hop-land':'shoes', 'welcome':'hello', 'turn-page':'200:read',
        'time-morning':'coffee', 'time-night':'sit-read', 'weather-rain':'umbrella',
        'weather-cold':'cold', 'weather-clear':'sunglasses', 'walk-across':'walk-right',
        'coffee-break':'coffee', 'cheer':'celebrate', 'delight':'approve', 'curious':'look-far',
        'tickle':'joke', 'poke':'tap', 'listening-hand':'listen', 'little-book':'read',
        'note-saved':'saved', 'quiz-passed':'approve', 'chapter-done':'celebrate',
        'sleepy':'yawn', 'lean-in':'lean', 'shoe-hop':'shoes', 'straighten':'jacket'
    };
    function portraitName(pose, cell) {
        if (cell.atlas==='studio-rig' || cell.file?.startsWith('motion/') || pose.startsWith('tool-')) return;
        if (cell.atlas==='gaze') return cell.frame;
        if (/^look-(?:up|down|left|right)/.test(pose)) return 'gaze-' + pose.slice(5);
        pose=pose.replace(/^(?:encore|light|steady|strong)-/, '').replace(/-again$/, '');
        return gestures[pose] || pose;
    }
    // Only the standalone gallery enumerates the collections. It uses the
    // reader's replay, visibility and quiet-mode controls for both sets.
    async function collections() {
        const api = await portraitReady;
        const data = await api?.catalog?.();
        if (!data) return;
        const register = (id, still=0) => {
            const timing = api.timing(id);
            clips.set(id, {cells:timing.map(() => frames.get('idle')), timing, still, loop:-1, portrait:true});
            return id;
        };
        return {
            poses:data.poses.map((path,i) => [register('79:' + (i+1)), path.replace(/^poses\/amr-\d+-|\.webp$/g,'')]),
            reactions:Object.entries(data.reactions).map(([key, entry]) => [register('200:' + key,entry.still), key])
        };
    }
    function load(url) {
        if (!images.has(url)) {
            const image = new Image();
            const ready = new Promise(resolve => {
                image.onload = () => resolve(true);
                image.onerror = () => { images.delete(url); resolve(false); };
            });
            ready.source = image;
            images.set(url, ready);
            image.src = url;
        }
        return images.get(url);
    }
    function draw(sprite, cell, pose, mirror) {
        const state = selections.get(sprite);
        const extra = state?.clip?.inserts?.[state.index];
        if (extra && state.available?.has(extra.url) && !stillMode()) cell = extra;
        const flow = stillMode() || saver ? null : window.AmrFlow?.before(sprite);
        if (sprite.dataset.atlas !== cell.atlas) {
            sprite.style.backgroundImage = 'url("' + cell.url + '")';
            sprite.style.backgroundSize = cell.size;
            sprite.dataset.atlas = cell.atlas;
        }
        sprite.style.backgroundPosition = cell.position;
        const speaking = cell.atlas==='exec-dialogue' || cell.atlas==='exec-expression';
        sprite.style.scale = speaking ? (mirror?'-':'')+'1.045 1' : mirror ? '-1 1' : '';
        sprite.dataset.pose = pose;
        sprite.dataset.frame = cell.frame;
        if (state?.clip?.phase) sprite.dataset.phase = state.clip.phase;
        else delete sprite.dataset.phase;
        const source = images.get(cell.url)?.source;
        const skeleton=window.AmrSkeleton;
        const bind=skeleton?.bind(cell,stillMode());
        const name=portraitName(pose,cell);
        const beat=state?.index || 0;
        const quiet=stillMode() || saver;
        const active=portraits?.supports(name);
        const surface=window.AmrProportions?.draw(sprite,cell,source,beat,!!bind || active || cell.file?.startsWith('motion/'),!bind || active);
        const redraw=() => {
            if (selections.get(sprite)===state && state.index===beat) draw(sprite,cell,pose,mirror);
        };
        if (!portraits && portraitReady && name) portraitReady.then(api => { if (api?.supports(name)) redraw(); });
        const input={name, slot:cell.index, beat, timing:state.clip?.timing, file:cell.file, quiet};
        // Wait for the reader to release the held hand before celebrating.
        if (pose==='high-five-ready') input.beat=0;
        const painted=active && surface && portraits.paint(surface.canvas,input,redraw);
        if (painted) {
            sprite.dataset.amr279=name;
            sprite.style.scale='';
        } else delete sprite.dataset.amr279;
        const repaint=painted && pose==='speaking' && !quiet ? mouth => {
            portraits.paint(surface.canvas,{...input,mouth});
        } : null;
        window.AmrEffects?.draw(sprite, state?.clip, state?.index, pose, stillMode());
        window.AmrCharacter?.draw(sprite, cell, pose, state?.clip, state?.index, stillMode(),repaint);
        window.AmrStudio?.draw(sprite, cell, pose, stillMode(), source);
        // The gallery shows unwarped source illustrations. Speech updates
        // the same canvas directly from the book's existing word clock.
        // A repainted portrait stands differently from the sheet it replaces,
        // so the joints measured on that sheet would only distort it.
        const liveRig=painted ? null : bind;
        skeleton?.draw(sprite,liveRig,surface,pose,state?.clip,beat,painted ? false : mirror);
        window.AmrMoments?.draw(sprite,state?.clip,state?.index,pose,stillMode());
        window.AmrContext?.draw(sprite,state?.clip,state?.index,pose,stillMode());
        window.AmrStories?.draw(sprite,state?.clip,state?.index,pose,stillMode());
        window.AmrPacks?.draw(sprite,state?.clip,state?.index,pose,stillMode());
        window.AmrFlow?.after(sprite,flow,state?.clip?.timing[beat]);
    }
    function pause(state) {
        clearTimeout(state.timer);
        state.timer = 0;
    }
    function cancel(sprite, replacing=false) {
        delete sprite.dataset.amr279;
        window.AmrSkeleton?.clear(sprite,replacing);
        window.AmrMoments?.clear(sprite);
        window.AmrContext?.clear(sprite);
        window.AmrStories?.clear(sprite);
        window.AmrPacks?.clear(sprite);
        const state = selections.get(sprite);
        if (!state) {
            if (!replacing) {
                window.AmrFlow?.clear(sprite);
                window.AmrStudio?.clear(sprite);
                window.AmrProportions?.clear(sprite);
            }
            return;
        }
        if (state.remember && state.ready) lastScene.set(sprite, { pose:state.pose, index:state.index });
        pause(state);
        if (playing.delete(state)) observer.unobserve(sprite);
        selections.delete(sprite);
        window.AmrEffects?.clear(sprite);
        window.AmrCharacter?.clear(sprite);
        window.AmrStudio?.clear(sprite,replacing);
        if (!replacing) {
            window.AmrFlow?.clear(sprite);
            window.AmrProportions?.clear(sprite);
        }
    }
    function advance(state) {
        const { clip, sprite, pose } = state;
        if (state.timer || !state.ready || document.hidden || !state.visible || stillMode()) return;
        const next = state.index + 1 < clip.cells.length ? state.index + 1 : clip.loop;
        if (next < 0 || state.endingSkipped) return;
        state.timer = setTimeout(() => {
            state.timer = 0;
            // The high five ends on a complete standing pose. Only continue
            // to the thumbs-up if its sheet arrived before this beat.
            if (next === clip.optionalFrom && !state.endingReady) {
                state.endingSkipped = true;
                return;
            }
            state.index = next;
            draw(sprite, clip.cells[next], pose, clip.mirror);
            advance(state);
        }, window.AmrFlow?.vary(clip.timing[state.index]) ?? clip.timing[state.index]);
    }
    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            const state = selections.get(entry.target);
            if (!state?.clip) continue;
            if (entry.target.isConnected===false) {cancel(entry.target);continue;}
            state.visible = entry.isIntersecting;
            if (state.visible) advance(state); else pause(state);
        }
    });
    function restart(state) {
        if (!state?.clip || !state.ready) return;
        pause(state);
        state.endingSkipped = false;
        state.index = stillMode() ? state.clip.still : 0;
        draw(state.sprite, state.clip.cells[state.index], state.pose, state.clip.mirror);
        advance(state);
    }
    function motionChanged() {
        playing.forEach(restart);
        // Gallery stills and tool portraits don't have a clip timer.
        document.querySelectorAll?.('[data-frame]').forEach(sprite=>{
            const state=selections.get(sprite);
            if (state?.ready && !state.clip) draw(sprite,frames.get(state.pose),state.pose,false);
        });
    }
    reduced.addEventListener('change',motionChanged);
    window.addEventListener?.('amr-mode-change',motionChanged);
    let saver=!!window.navigator?.connection?.saveData;
    window.navigator?.connection?.addEventListener?.('change',()=>{
        const next=!!window.navigator.connection.saveData;
        if (saver!==next) {saver=next;motionChanged();}
    });
    document.addEventListener('visibilitychange', () => playing.forEach(document.hidden ? pause : advance));

    function paint(sprite, pose, onReady, activity, ambient = false) {
        const prop = activity && propTrack(activity.tool, pose, activity.tone, activity);
        const requested = prop || clips.get(pose);
        const occurrence = prop && pose === 'tool-result' ? activity : undefined;
        const prior = selections.get(sprite);
        if (prior && prior.pose === pose && prior.requested === requested && prior.occurrence === occurrence) {
            // A second tap while downloading hands the pending clip to the new timer.
            if (!prior.ready && onReady) prior.readyCallback=onReady;
            return;
        }
        // A finger can lift while the hand is still rising. Continue the
        // full gesture from the visible cell without jumping to contact.
        const from = requested?.continueFrom;
        const continuing = from && prior?.pose === from.ready && !stillMode() &&
            (!prior.ready || prior.index < prior.clip.cells.length-1);
        const track = continuing ? clips.get(from.scene) : requested;
        const entry = continuing && prior.ready ? prior.index : 0;
        const first = track ? track.cells[stillMode() ? track.still : entry] : frames.get(pose);
        if (!first) return;
        if (ambient && !activity && pose.startsWith('tool-') && !stillMode() &&
            window.AmrLife?.mode !== 'professional') warmTool(pose.slice(5));
        cancel(sprite,true);
        const remember = ambient && sceneIds.has(pose);
        const previous = remember && lastScene.get(sprite);
        const state = { sprite, pose, requested, clip:track, occurrence, remember, readyCallback:onReady, index:entry, timer:0, visible:false, ready:false };
        selections.set(sprite, state);
        let prepared;
        if (track?.inserts?.length && !stillMode() && !navigator.connection?.saveData) {
            state.available = new Set();
            const urls = [...new Set(track.inserts.filter(Boolean).map(cell => cell.url))];
            prepared = Promise.all(urls.map(async url => {
                if (await load(url) && !state.ready) state.available.add(url);
            }));
        }
        // A slow optional ending must never hold up the contact animation.
        let required = track?.cells;
        if (track?.optionalFrom && !stillMode()) {
            required = track.cells.slice(0, track.optionalFrom);
            const ending = new Set(track.cells.slice(track.optionalFrom).map(cell=>cell.url));
            Promise.all([...ending].map(load)).then(ready=>{ state.endingReady = ready.every(Boolean); });
        }
        const urls = !track || stillMode() ? [first.url] : [...new Set(required.map(cell=>cell.url))];
        const sheet = urls.length === 1 ? load(first.url) : Promise.all(urls.map(load)).then(loaded=>loaded.every(Boolean));
        // A walk changes portraits every tenth of a second. Prepare just the
        // selected action in parallel with its measured motion sheet.
        const name=portraitName(pose,first);
        if (!track?.portrait && portraitReady && name && !stillMode() && !saver) {
            portraitReady.then(api=>{
                if (!api?.supports(name) || selections.get(sprite)!==state) return;
                const timing=track?.timing;
                const beats=Array.isArray(timing) && timing.length ? timing : [0];
                beats.forEach((_,beat)=>api.prepare({name,beat,timing}));
            });
        }
        const assets = track?.portrait ?
            Promise.all([sheet,portraits.prepare({name:pose,quiet:stillMode()})]).then(([ready])=>ready) : sheet;
        // A mobile download can outlast a whole input gesture. If the full
        // sheet is slow, articulate the same tool already in the reader's
        // hands once, and reserve the downloaded poses for the next action.
        if (prop && pose === 'tool-input' && prior?.ready && prior.pose === 'tool-' + activity.tool &&
            !stillMode() && !navigator.connection?.saveData) {
            const poster = frames.get(prior.pose);
            const contact = prop.motions?.[prop.order.indexOf(2)];
            if (poster && contact) state.timer = setTimeout(() => {
                state.timer = 0;
                if (selections.get(sprite) !== state || document.hidden || stillMode()) return;
                state.clip = {cells:[poster], timing:[570], motions:[contact], phase:prop.phase, still:0, loop:-1};
                state.index = 0;
                draw(sprite,poster,pose,false);
                state.ready = true;
                playing.add(state);
                observer.observe(sprite);
                state.readyCallback?.();
                state.readyCallback = null;
            },165);
        }
        assets.then(async ready => {
            if (selections.get(sprite) !== state || state.ready) return;
            pause(state);
            // Bound the wait on a cold network. Never swap illustrations in
            // the middle of an action when an optional file arrives late.
            if (ready && prepared) {
                let deadline;
                await Promise.race([prepared, new Promise(resolve => {
                    deadline = setTimeout(resolve, sprite.id === 'drawing' ? 950 : 145);
                })]);
                clearTimeout(deadline);
                if (selections.get(sprite) !== state) return;
            }
            if (!ready) {
                // Use a loaded verdict frame when just the prop sheet failed.
                // Never let an optional opening insert or effect replace the still.
                const alternatives = prop?.finish ? [frames.get(prop.finish),frames.get('dialogue@0')] :
                    [prop ? frames.get('tool-' + activity.tool) : frames.get(pose)];
                alternatives.push(frames.get('idle'));
                const attempted = new Set(urls.filter(url=>!images.has(url)));
                for (const fallback of alternatives) {
                    if (!fallback || attempted.has(fallback.url)) continue;
                    attempted.add(fallback.url);
                    const available = await load(fallback.url);
                    if (selections.get(sprite)!==state) return;
                    if (!available) continue;
                    state.clip = null;
                    // Both standing walk sprites are drawn facing right.
                    draw(sprite, fallback, pose, pose === 'walk-left' && fallback.atlas === 'character');
                    state.readyCallback?.();
                    break;
                }
                if (selections.get(sprite) === state) selections.delete(sprite);
                return;
            }
            if (track) {
                state.index = stillMode() ? track.still : previous?.pose === pose ? previous.index : entry;
                draw(sprite, track.cells[state.index], pose, track.mirror);
                playing.add(state);
                observer.observe(sprite);
            } else draw(sprite, first, pose, false);
            state.ready = true;
            state.readyCallback?.();
            state.readyCallback=null;
        });
    }
    function warm(pose,{complete=false}={}) {
        if (typeof Image !== 'function' || navigator.connection?.saveData) return;
        const cells = clips.get(pose)?.cells;
        if (complete && cells) return Promise.all([...new Set(cells.map(cell=>cell.url))].map(load));
        const cell = cells?.[0] || frames.get(pose);
        if (cell) load(cell.url);
    }
    function warmTool(id) {
        if (!navigator.connection?.saveData) {
            if (stillMode()) return;
            const track = propTrack(id, 'tool-input');
            if (track) load(track.cells[0].url);
            const action = {mysteryshop:'compare-phones',roi:'weigh',expgap:'span-gap',capex:'stamp'}[id];
            if (action && window.AmrLife?.mode === 'playful') warm(action);
        }
    }
    // Return only the measurements of the illustration actually on screen.
    // A new selection may still be waiting for its first image to load.
    function joints(sprite) {
        const state=selections.get(sprite);
        const cell=frames.get(sprite.dataset.frame) || state?.clip?.cells[state.index];
        const rig=window.AmrSkeleton?.bind(cell);
        if (!rig) return;
        return rig.p.map(([x,y],i)=>i===rig.occluded?null:[state?.clip?.mirror?1-x/192:x/192,y/256]);
    }
    function preview(pose) {
        const clip = clips.get(pose);
        const cell = clip?.cells[clip.still] || frames.get(pose);
        if (!cell) return;
        const thumbnail = cell.atlas === 'studio-rig' ? '' :
            'url("' + cell.url + '") ' + cell.position + ' / ' + cell.size + ' no-repeat';
        const length = clip?.timing.reduce((sum, ms) => sum + ms, 0) || 2200;
        return {thumbnail, duration: Math.max(1600, Math.min(6500, length + 550))};
    }
    window.AmrArt = { paint, preview, demonstration, bench, joints, collections,
        playing: sprite => !!selections.get(sprite)?.timer, has: pose => clips.has(pose) || frames.has(pose), cancel, warm, warmTool,
        replay: sprite => restart(selections.get(sprite)) };
})();
