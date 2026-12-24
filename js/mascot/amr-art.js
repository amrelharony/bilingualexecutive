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
            const rows = names.length/cols;
            frames.set(frame,{frame,atlas,url:new URL('assets/companion/'+file+'.webp?v=figure-4',document.baseURI).href,
                file,index:slot,cols,size:cols*100+'% '+rows*100+'%',
                position:slot%cols*100/(cols-1)+'% '+Math.floor(slot/cols)*100/(rows-1)+'%'});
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

    // Every tool has eight drawings of its own, in the order he works with it.
    // The first is how he stands beside it before anything happens.
    const states = ['rest','reach','touch','use','done','present','approve','inspect'];
    const tools = window.AmrProps?.ids || [];
    for (const id of tools) {
        register('prop-' + id, states.map(state => 'prop-' + id + '-' + state), 4, window.AmrProps.sheet(id));
        frames.set('tool-' + id, frames.get('prop-' + id + '-rest'));
    }
    const drawing = (id, n) => frames.get('prop-' + id + '-' + states[n]);
    frames.set('thinking', frames.get('reading'));
    frames.set('cheer', frames.get('celebrate'));

    // A film plays beside the prop when he can put the prop down. The cell then
    // carries the tool, and the prop is drawn from the tool's rest drawing.
    const companions = new Map();
    function beside(id, sheet, n) {
        const name = id + '+' + sheet + '-' + n;
        if (!companions.has(name)) companions.set(name, {...frames.get('film-' + sheet + '-' + n),
            frame:name, beside:id, propUrl:drawing(id, 0).url});
        return companions.get(name);
    }
    const working = () => ['playful','balanced'].includes(window.AmrLife?.mode);
    const choreography = new WeakMap();
    // The director thinks in six states: rest, reach, use, show, approve and
    // wonder. Here a hand arrives, works and lets go in between.
    function unfold(id, plan) {
        const cells = [], timing = [], beats = [];
        let touching = false;
        plan.order.forEach((state, n) => {
            const verdict = n === plan.order.length - 1 && plan.finish;
            let steps = verdict ? [7] : [[0], [touching ? 2 : 1], touching ? [3,4] : [2,3,4], [5], [6], [7]][state];
            touching = state === 2 || touching && state === 1;
            const ms = plan.timing[n], room = plan.order.length > 1 ? Math.max(1, Math.floor(ms / 95)) : 1;
            steps = steps.slice(-room);
            steps.forEach((step, i) => {
                const last = i === steps.length - 1, part = Math.round(ms * .28);
                cells.push(drawing(id, step));
                timing.push(last ? ms - part * i : part);
                beats.push(last ? plan.beats?.[n] : null);
            });
        });
        return {...plan, cells, timing, beats, still:cells.length - 1};
    }
    // While the visitor works on the form he watches the form, not his prop:
    // the thumb of a slider, the words as they appear, the wait for an answer.
    const watched = {slider:'follow', text:'type', search:'type', number:'type'};
    const watching = new Map();
    function watch(id, kind, at = .5) {
        const n = kind === 'follow' ? 2 + Math.round(4 * Math.min(1, Math.max(0, at))) : 0;
        const name = [id, kind, n].join();
        if (!watching.has(name)) {
            const [sheet, order, timing, loop] = {
                follow:['follow-slider', String(n), [1000], -1],
                type:['watch-typing', '23435', [260,420,460,380,520], 0],
                wait:['wait-result', '234356', [160,640,460,380,420,640], 1]
            }[kind];
            watching.set(name, {cells:[...order].map(i => beside(id, sheet, i)), timing, loop, still:0, film:true});
        }
        return watching.get(name);
    }
    // A deliberate hold demonstrates the tool. Only real input and receipts
    // use the choreography director, so this cannot publish or save a result.
    function demonstration(id) {
        const pose = 'demonstrate-' + id;
        if (!clips.has(pose)) {
            if (!tools.includes(id)) return;
            clips.set(pose, {cells:[1,2,3,4,5].map(n => drawing(id, n)), timing:[190,220,420,520,900], still:3, loop:-1});
        }
        return pose;
    }
    // Small moments beside an open tool. The first group uses the prop. The
    // second is what anyone does who stands next to their work, and it plays
    // beside the prop. None of them claims a result.
    const moments = {
        reach:['12', [260,900]],
        test:['12342', [170,220,420,780,260]],
        touch:['23', [120,420]],
        show:['15', [190,1450]],
        study:['7', [1700]],
        weigh:['1715', [230,1250,200,950]]
    };
    const company = {
        follow:['follow-slider', '234567', [260,280,300,280,420,260], 'test'],
        type:['watch-typing', '234357', [240,520,480,420,640,200], 'study'],
        press:['press-button', '234567', [70,90,110,230,130,240], 'touch'],
        wait:['wait-result', '2343567', [150,620,480,360,420,640,320], 'study'],
        shift:['breathe', '5678', [1900,260,1700,260], 'study'],
        hands:['hands-free', '2345567', [150,170,420,1300,700,540,180], 'show'],
        fidget:['fidget', '2345678', [820,280,380,170,760,240,200], 'reach'],
        aside:['look-right', '23456', [80,100,560,620,120], 'reach'],
        away:['look-left', '23456', [80,100,560,620,120], 'reach'],
        recheck:['check-again', '23458', [260,620,1150,880,200], 'study']
    };
    // Any other gesture he makes while a tool is open keeps the prop in view too,
    // as long as his hands are free and the movement fits next to it.
    const hosts = {radar:'talent-radar', forge:'repair', academy:'library', sims:'simulator'};
    const host = pose => Object.hasOwn(hosts, pose) ? hosts[pose] : /^tool-(?!(?:input|result)$)(.+)/.exec(pose)?.[1] || '';
    const placed = new WeakMap(), locals = new Map();
    const carried = /^(?:walk|set-off|halt|lifted|drag|swing|dangle|fly|fall|land|touch-down)/;
    function settle(sprite, pose, activity) {
        const id = activity?.tool || host(pose);
        if (id) placed.set(sprite, id);
        else if (document.querySelector?.('.app-shell')?.dataset.toolOpen !== 'true' && !host(window.AmrPose?.section || '')) placed.delete(sprite);
    }
    function local(sprite, pose) {
        const id = placed.get(sprite);
        // An arm or a lean that reaches away from the prop would need a long step
        // across it. Beside a prop he turns his head that way instead.
        const reach = id && /^(?:spot-(left|right)|point-(left))-/.exec(pose);
        if (reach) pose = 'glance-' + (reach[1] || reach[2]);
        const track = clips.get(pose);
        if (!track || !id || track.mirror || carried.test(pose) || host(pose) === id ||
            !track.cells.every(cell => cell.atlas === 'studio-rig' || !cell.beside && window.AmrProps?.fits(id, cell.file))) return track;
        const name = id + '+' + pose;
        if (!locals.has(name)) locals.set(name, {...track, cells:track.cells.map(cell => ({...cell, beside:id, propUrl:drawing(id, 0).url}))});
        return locals.get(name);
    }
    function bench(id, kind) {
        const pose = 'bench-' + kind + '-' + id;
        if (!clips.has(pose)) {
            if (!tools.includes(id)) return;
            const [sheet, order, timing, instead] = company[kind] || [];
            if (sheet && !window.AmrProps.apart(id)) return bench(id, instead);
            if (sheet) clips.set(pose, {cells:[...order].map(n => beside(id, sheet, n)), timing, still:0, loop:-1, film:true});
            else if (moments[kind]) clips.set(pose, {cells:[...moments[kind][0]].map(n => drawing(id, n)), timing:moments[kind][1], still:0, loop:-1});
            else return;
        }
        return {pose, duration:clips.get(pose).timing.reduce((sum, ms) => sum + ms, 0)};
    }
    function propTrack(id, kind, tone, activity) {
        if (kind !== 'tool-input' && kind !== 'tool-result' || !tools.includes(id)) return;
        const plan = activity && window.AmrToolChoreography?.plan(activity,kind);
        // If the director has not loaded, keep a hand on this tool. A raw tone
        // alone cannot distinguish a preview or a mixed result from a win.
        if (!plan) return watching.get(id) || watching.set(id, {cells:[drawing(id, 2)], timing:[350], still:0, loop:-1}).get(id);
        const film = kind === 'tool-input' && working() && window.AmrProps.apart(id) &&
            (plan.phase === 'calculating' ? 'wait' : ['start','work','edit'].includes(plan.phase) && watched[activity.control]);
        if (film) return watch(id, film, activity.at);
        if (!choreography.has(plan)) choreography.set(plan, unfold(id, plan));
        return choreography.get(plan);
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
    for (const sheet of ['carry','swing','fall','fly','land','walk','rest','write','report','startle'])
        register('motion-' + sheet, eight.map(i => 'motion-' + sheet + '-' + (i + 1)));
    // Films drawn as one continuous movement each. Orders use the numbers
    // printed in the artist's notes, 1 to 8. They bring their own eyes, hands
    // and ground line, so the joint map and the portraits leave them alone.
    // Most begin and end in the pose of the standing figure.
    for (const sheet of ['carry','sleep','headphones','scroll-rush','download-catch','copy-quote',
        'light-switch','trailer-popcorn','goodbye-return','lean-look','tap-glass',
        'breathe','fidget','hands-free','look-left','look-right','look-up-down','turn-to-walk','walk-a','walk-b','stop-walking',
        'wave','point-left','point-right','talk','listen-think','pleased-concerned','follow-slider','watch-typing',
        'press-button','wait-result','good-result','check-again','pick-up-put-down','step-aside','pat','high-five',
        'tickle','startle','coffee','read-write','jump-for-joy','sit-and-read'])
        register('film-' + sheet, eight.map(i => 'film-' + sheet + '-' + (i + 1)), 4, 'motion/' + sheet);
    function film(pose, sheet, order, timing, { loop = -1, still = 0, mirror = false, ...rest } = {}) {
        // An order can run over several sheets, as in 'walk-a:45678 walk-b:234567'.
        const parts = sheet ? [[sheet,order]] : order.split(' ').map(part => part.split(':'));
        const cells = parts.flatMap(([name,numbers]) => [...numbers].map(n => frames.get('film-' + name + '-' + n)));
        clips.set(pose, { cells, timing, loop, still, mirror, film:true, ...rest });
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
    // Two steps in thirteen drawings. He turns before the first and closes his
    // feet after the last. amr-page.js moves him at the speed of his shoes.
    const steps = 'walk-a:45678 walk-b:234567 walk-a:23', pace = Array(13).fill(62);
    for (const side of ['right','left']) {
        const mirror = side === 'left';
        film('walk-' + side, '', steps, pace, { loop:0, mirror });
        film('set-off-' + side, '', 'turn-to-walk:2345678 ' + steps, [60,70,80,80,75,70,65,...pace], { loop:7, still:0, mirror });
        film('halt-' + side, 'stop-walking', '12345678', [80,80,80,95,105,120,150,200], { still:7, mirror });
    }
    film('startle', 'startle', '2345678', [80,120,240,420,520,560,240], { still:2 });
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
    clip('thinking', 'think', [185,175,205,290,260,210,280,320], { loop:2 });
    clip('cheer', 'cheer', [85,95,115,100,120,150,210,180], { still:5 });

    window.AmrActions?.install(register,frames,clips);
    window.AmrCharacter?.install(register,frames,clips);
    window.AmrStudio?.install(register,frames,clips);
    window.AmrMoments?.install(register,frames,clips);
    window.AmrContext?.install(register,frames,clips);
    window.AmrStories?.install(register,frames,clips);
    window.AmrPacks?.install(register,frames,clips);
    // The gestures people see most. These come after the scene packs, because
    // they replace the drawings the packs were first timed for.
    const hello = [80,100,150,140,150,150,140,130,220];
    for (const pose of ['wave','greet']) film(pose, 'wave', '234564578', hello, { still:2 });
    for (const pose of ['wave-back','pickup-wave','welcome','welcome-back'])
        film(pose, 'wave', '234564565478', [100,120,170,150,170,150,170,150,180,160,140,240], { still:2 });
    // The reader keeps a finger on him: he stays in the pose of the contact and
    // finishes when the finger lifts. A second time he answers differently.
    function contact(kind, sheet, ready, release, again, beats) {
        const {ready:start, release:finish, scene} = window.AmrActions?.holds?.[kind] || {};
        if (!start) return;
        film(start, sheet, ...ready, { still:ready[0].length - 1 });
        for (const [name, full, [order, timing], repeat] of [[finish, scene, release], [finish + '-again', finish + '-again-full', again, true]]) {
            film(name, sheet, order, timing, { still:repeat ? order.length - 1 : 0, beats, repeat, continueFrom:{ready:start, scene:full} });
            film(full, sheet, ready[0].slice(0,-1) + order, [...ready[1].slice(0,-1), ...timing],
                { still:ready[0].length - 1, repeat, beats:beats && [...Array(ready[0].length - 1), ...beats] });
        }
    }
    const mark = icon => [{icon, side:'right', action:'pulse', count:1, level:.8}];
    contact('pat', 'pat', ['23',[110,240]], ['3435678',[190,330,170,430,260,520,240]], ['3534678',[170,300,180,320,240,460,220]], mark('heart'));
    contact('high-five', 'high-five', ['234',[90,110,230]], ['45678',[240,130,150,130,240]], ['4345678',[150,110,230,120,150,130,230]], mark('spark'));
    contact('ear', 'listen-think', ['12',[90,240]], ['23248',[220,430,360,620,240]], ['2348',[260,480,700,240]]);
    contact('poked', 'step-aside', ['12',[70,260]], ['234567541',[300,240,140,210,170,640,150,160,240]], ['23421',[300,420,200,240,220]]);
    for (const pose of ['tickle','poke','wiggle']) film(pose, 'tickle', '234345678', [130,170,180,170,190,430,430,420,240], { still:2 });
    film('pat', 'pat', '2345678', [110,190,330,430,260,520,240], { still:1 });
    film('high-five', 'high-five', '2345678', [90,110,320,130,150,130,240], { still:2 });
    for (const pose of ['shy','bashful']) film(pose, 'pat', '678', [280,980,240], { still:1 });
    for (const side of ['left','right']) {
        film('pat-' + side, 'pat', '2345678', [110,190,330,430,260,520,240], { still:1 });
        film('look-' + side, 'look-' + side, '234', [80,100,360], { still:2 });
        film('glance-' + side, 'look-' + side, '234567', [80,100,620,560,120,120], { still:2 });
        for (const level of ['up','middle','down'])
            film('point-' + side + '-' + level, 'point-' + side, '23456', [100,120,620,620,700], { still:2 });
    }
    film('look-up', 'look-up-down', '23', [110,360], { still:1 });
    film('look-down', 'look-up-down', '67', [110,360], { still:1 });
    film('glance-up', 'look-up-down', '2345', [130,900,160,160], { still:1 });
    film('curious', 'listen-think', '2348', [420,360,700,240], { still:0 });
    film('lean-in', 'listen-think', '12', [80,560], { still:1 });
    film('curious-return', 'listen-think', '348', [300,520,240], { still:1 });
    film('thinking', 'listen-think', '5676', [760,1500,900,1200], { loop:0, still:1 });
    film('agree', 'pleased-concerned', '234', [230,430,640], { still:0 });
    film('feel-concerned-1', 'pleased-concerned', '678', [620,900,260], { still:0 });
    film('delight', 'good-result', '34567', [260,240,520,420,700], { still:2 });
    film('quiz-passed', 'good-result', '4567', [240,560,440,760], { still:1 });
    film('cheer', 'jump-for-joy', '12345678', [60,170,110,280,120,180,560,260], { still:3 });
    film('hint', 'talk', '2538', [160,900,860,240], { still:1 });
    film('reassure', 'talk', '268', [180,980,240], { still:1 });
    for (const pose of ['coffee','coffee-break']) film(pose, 'coffee', '12345678', [360,320,560,820,640,420,560,420], { still:3 });
    film('reading', 'read-write', '12132124', [1500,900,1300,420,1100,1200,1000,900], { loop:0 });
    for (const pose of ['little-book','turn-page']) film(pose, 'read-write', '121324', [420,520,480,420,620,760], { still:0 });
    for (const pose of ['note-saved','highlight']) film(pose, 'read-write', '15676784', [240,300,320,260,320,260,300,620], { still:3 });
    film('straighten', 'fidget', '5678', [170,560,240,240], { still:1 });
    film('fidget', 'fidget', '2345678', [900,280,420,170,760,240,240], { still:4 });
    film('shift-weight', 'breathe', '5678', [1900,260,1700,260], { still:0 });
    film('hands-free', 'hands-free', '2345567', [150,180,620,1600,900,700,200], { still:3 });
    film('pack-up', 'pick-up-put-down', '12345', [160,190,260,200,1500], { still:4 });
    film('clock-in', 'pick-up-put-down', '5678', [760,240,280,900], { still:0 });
    film('briefcase', 'pick-up-put-down', '12345678', [160,190,260,200,1500,240,280,300], { still:4 });
    film('sit-read', 'sit-and-read', '123456768674321', [160,240,320,480,620,1500,460,1300,900,1400,460,620,360,260,220], { still:5 });
    film('tool-input', 'watch-typing', '2343', [260,420,460,380], { loop:0 });
    film('tool-result', 'good-result', '23', [420,900], { still:1 });
    film('book', 'read-write', '12132124', [1500,900,1300,420,1100,1200,1000,900], { loop:0 });
    // The thumb of a slider. He looks at the visitor's hand, wherever it is.
    for (const [side, order] of [['left','2334'], ['right','6554']])
        [...order].forEach((n, i) => film('lever-' + side + '-' + i, 'follow-slider', n, [360]));
    film('change-tools', 'pick-up-put-down', '5678', [420,300,280,700], { still:0 });
    film('meeting-watch', 'wait-result', '2343567', [180,620,480,360,420,640,320], { still:1 });
    for (const [n, order] of ['12','21','128','812'].entries())
        film('feel-sleepy-' + (n + 1), 'sleep', order, [...order].map(k => k === '2' ? 900 : 620), { still:order.length - 1, mood:'sleepy' });
    // He speaks with his hands. The words move his mouth, see amr-character.js.
    film('speaking', 'talk', '2328485268', [1100,1300,520,900,1500,700,1300,640,1250,1000], { loop:0, still:3 });
    // A turn on the spot: over one shoulder, and back from the other.
    const whirl = [120,125,125,115,105,115,165,185,180];
    film('spin', '', 'look-right:2654 look-left:45621', whirl, { still:1, moment:'spin' });
    film('circle-spin', '', 'look-right:2654 look-left:45621', [105,140,145,110,90,110,155,170,220], { still:1, mirror:true, moment:'circle-spin' });
    film('look-around', '', 'look-left:12621 look-right:26 look-left:1', [60,95,137,82,65,91,185,130], { still:2, moment:'look-around' });
    redraw();

    // Beside an open tool the living figure stands next to the prop. The nine
    // props he holds or stands on keep their own first drawing. The section
    // pages have no drawings of their own, so there he works beside a prop
    // from one of their tools.
    const standing = clips.get('living')?.cells[0];
    const place = (pose, id) => standing && window.AmrProps?.apart(id) && clips.set(pose, {timing:[1], still:0, loop:-1,
        cells:[{...standing, frame:pose, beside:id, propUrl:drawing(id, 0).url}]});
    for (const id of tools) place('tool-' + id, id);
    for (const [section, id] of Object.entries(hosts)) place(section, id);

    // The older drawings set his head straight on his collar. Where a finished
    // drawing shows the same thing it takes over, cell by cell: the sheet and
    // the number printed on it, a dash for a blink that is left out, a dot for
    // a prop nobody has redrawn yet. A clip changes as a whole or not at all,
    // so his face stays the same from the first drawing to the last.
    function redraw() {
        const again = {
            'executive/dialogue':'talk:12 startle:2 talk:753 listen-think:2 startle:7',
            'executive/expression':'- check-again:3 pleased-concerned:6 good-result:2 look-left:3 look-right:3 look-up-down:6 pleased-concerned:3',
            'executive/controls':'.... point-left:6 check-again:6 point-left:4 check-again:5',
            'executive/perch':'...... read-write:2 download-catch:4',
            'scenes/time-dawn':'sleep:1778',
            'scenes/time-morning':'coffee:1345',
            'scenes/time-afternoon':'coffee:2465',
            'scenes/time-midday':'wait-result:2346',
            'scenes/time-sunset':'pick-up-put-down:2345',
            'scenes/time-evening':'read-write:26 download-catch:46',
            'scenes/time-night':'sit-and-read:5678',
            'scenes/bookmark':'read-write:146 download-catch:4',
            'scenes/listen':'listen-think:1234',
            'life/reading':'download-catch:5 read-write:12456784',
            'life/suit':'fidget:5675 scroll-rush:67 pat:7 scroll-rush:8',
            'life/coach':'talk:1 check-again:5 point-left:4 point-left:6 listen-think:5 look-up-down:6 talk:7 good-result:7',
            'life/play':'talk:1 lean-look:3 lean-look:3 step-aside:3 ....',
            'life/habits':'coffee:2345 ....',
            'life/physical':'talk:1 scroll-rush:52 talk:8 scroll-rush:2358',
            'amr-motion-eyes-up':'look-up-down:12343432',
            'amr-motion-eyes-down':'look-up-down:16767676',
            'amr-motion-attention':'look-left:1234 look-right:1234',
            'amr-motion-poke':'tickle:1 fidget:5 tickle:3543 step-aside:3 tickle:8',
            'amr-motion-startle':'startle:12345678',
            'amr-motion-curious':'listen-think:12223448',
            'amr-motion-wave':'wave:12345678',
            'amr-motion-high-five':'high-five:12345678',
            'amr-motion-pat':'pat:12345678',
            'amr-motion-think':'listen-think:155667 talk:5 listen-think:7',
            'amr-motion-cheer':'jump-for-joy:12345678',
            'amr-motion-coffee':'coffee:12345678',
            'amr-motion-write':'read-write:15676784',
            'amr-motion-delight':'good-result:34566567'
        };
        for (const [sheet, plan] of Object.entries(again)) again[sheet] = plan.split(' ').flatMap(part => {
            const [name, numbers] = part.split(':');
            return numbers ? [...numbers].map(n => frames.get('film-' + name + '-' + n)) : [...name].map(mark => mark === '-' && null);
        });
        for (const [pose, track] of clips) {
            // Scenes with something painted into his hands keep their drawing,
            // and so do the poses that have a finished portrait already.
            if (track.film || track.portrait || track.pack || track.story || track.context || track.moment ||
                /^(?:shrug|dizzy)$/.test(pose)) continue;
            const next = track.cells.map(cell => again[cell?.file]?.[cell.index]);
            if (!next.some(Boolean) || next.includes(undefined) || next.includes(false)) continue;
            const cells = [], timing = [], now = [];
            let spare = 0;
            next.forEach((cell, i) => {
                if (cell) { cells.push(cell); timing.push(track.timing[i] + spare); spare = 0; }
                else if (cells.length) timing[cells.length - 1] += track.timing[i];
                else spare += track.timing[i];
                now.push(Math.max(0, cells.length - 1));
            });
            clips.set(pose, {...track, cells, timing, still:now[track.still], loop:track.loop < 0 ? -1 : now[track.loop], film:true});
        }
    }
    const stillMode = () => reduced.matches || window.AmrLife?.mode === 'quiet';
    // The scene director owns motion and timing. Load the shared illustrations
    // independently so a slow module never blocks the reader or its controls.
    let portraits;
    const portraitReady = typeof HTMLCanvasElement === 'function' &&
        import(new URL('assets/amr-279/renderer.js?v=3', document.baseURI).href)
            .then(api => portraits = api, () => null);
    // Which of the 79 whole drawings shows a scene that has no film of its own.
    const gestures = {
        'walk-across':'walk-right', 'night':'sleep', 'celebrate':'jump', 'dizzy':'unsteady',
        'weather-rain':'umbrella', 'weather-storm':'umbrella', 'weather-drizzle':'umbrella',
        'weather-cold':'cold', 'weather-snow':'cold', 'weather-hot':'sunny', 'weather-clear':'sunglasses',
        'weather-clearNight':'look-far', 'weather-cloud':'point-up', 'weather-fog':'flashlight',
        'weather-wind':'fix-jacket', 'weather-dust':'sneeze',
        // The visitor's day. The sky, the fruit or the page is
        // painted beside him or onto his open hand, in the module of the scene.
        'weather-scorch':'sunny', 'weather-fanBreeze':'sunny', 'weather-downpour':'umbrella', 'weather-splash':'umbrella',
        'weather-stormPeek':'umbrella', 'weather-coolShade':'sunglasses', 'weather-sunPeek':'sunglasses',
        'weather-shootingStar':'look-far', 'weather-cloudShape':'look-far', 'weather-dustGuard':'sneeze',
        'weather-warmCup':'coffee', 'season-winter':'cold', 'season-summer':'sunglasses', 'season-beachShade':'sunglasses',
        'season-weekend':'read', 'season-weekendRest':'read', 'season-school':'write', 'season-schoolNotes':'write',
        'season-schoolIdea':'read', 'season-watermelon':'present', 'season-iceCream':'present',
        'season-winterSnack':'present', 'time-breakfastOffer':'present',
        'holiday-newYearEve':'watch', 'holiday-arafah':'fingertips', 'holiday-ashura':'read', 'holiday-teachersDay':'write',
        'holiday-nayrouz':'present', 'holiday-aprilFools':'head-right', 'holiday-christmas':'point-up',
        'holiday-valentine':'love', 'holiday-heart':'love', 'holiday-environment':'present', 'holiday-bloom':'present',
        'holiday-ghost':'wow', 'tickle-zigzag':'laugh', 'skid-left':'slip', 'skid-right':'unsteady',
        'device-light':'present', 'device-dark':'present',
        'play-music':'headphones', 'play-spinBall':'present',
        'story-quiet':'shh', 'story-reviewer':'read', 'story-comic':'read', 'story-ahwa':'coffee', 'story-rabbit':'watch',
        'story-dino':'catch', 'story-octopus':'catch', 'story-escape':'run-left', 'story-retry':'catch', 'play-phone':'phone', 'device-low':'phone'
    };
    // Shown exactly as drawn, without joints or a portrait painted over it.
    const finished = cell => /^(?:motion|tools)\//.test(cell.file || '');
    function portraitName(pose, cell) {
        if (cell.atlas==='studio-rig' || finished(cell)) return;
        pose=pose.replace(/^(?:encore|return|inspect|settle|light|steady|strong)-/, '').replace(/-again$/, '');
        return gestures[pose] || pose;
    }
    // The body put together from a head, arms and legs stands stiff, with both
    // arms hanging. It stays in the gallery. On the site he is always one drawing.
    const drawn = (name, track) => !!(track?.portrait ? portraits?.supports(name) : portraits?.whole(name));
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
        sprite.toggleAttribute?.('data-prop', !!cell.beside || /^tools\//.test(cell.file || ''));
        const source = images.get(cell.url)?.source;
        const skeleton=window.AmrSkeleton;
        const bind=skeleton?.bind(cell,stillMode());
        const name=portraitName(pose,cell);
        const beat=state?.index || 0;
        const quiet=stillMode() || saver;
        const active=drawn(name,state?.clip);
        const prop=cell.beside && images.get(cell.propUrl)?.source;
        const surface=window.AmrProportions?.draw(sprite,cell,source,beat,!!bind || active || finished(cell),!bind || active,prop);
        const redraw=() => {
            if (selections.get(sprite)===state && state.index===beat) draw(sprite,cell,pose,mirror);
        };
        if (!portraits && portraitReady && name) portraitReady.then(() => { if (drawn(name,state?.clip)) redraw(); });
        const input={name, slot:cell.index, beat, timing:state.clip?.timing, file:cell.file, quiet};
        // Wait for the reader to release the held hand before celebrating.
        if (pose==='high-five-ready') input.beat=0;
        const painted=active && surface && portraits.paint(surface.canvas,input,redraw);
        if (painted) {
            sprite.dataset.amr279=name;
            sprite.style.scale='';
        } else delete sprite.dataset.amr279;
        window.AmrEffects?.draw(sprite, state?.clip, state?.index, pose, stillMode());
        window.AmrCharacter?.draw(sprite, cell, pose, state?.clip, state?.index, quiet, surface);
        window.AmrStudio?.draw(sprite, cell, pose, stillMode(), source, prop);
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
        if (next < 0) return;
        state.timer = setTimeout(() => {
            state.timer = 0;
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
        settle(sprite, pose, activity);
        const requested = prop || local(sprite, pose);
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
        const track = continuing ? local(sprite, from.scene) : requested;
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
        const urls = [...new Set((!track || stillMode() ? [first] : track.cells).flatMap(cell=>cell.beside ? [cell.url,cell.propUrl] : cell.url))];
        const sheet = urls.length === 1 ? load(first.url) : Promise.all(urls.map(load)).then(loaded=>loaded.every(Boolean));
        // A walk changes portraits every tenth of a second. Prepare just the
        // selected action in parallel with its measured motion sheet.
        const name=portraitName(pose,first);
        if (!track?.portrait && portraitReady && name && !stillMode() && !saver) {
            portraitReady.then(api=>{
                if (!drawn(name,track) || selections.get(sprite)!==state) return;
                const timing=track?.timing;
                const beats=Array.isArray(timing) && timing.length ? timing : [0];
                beats.forEach((_,beat)=>api.prepare({name,beat,timing}));
            });
        }
        const assets = track?.portrait ?
            Promise.all([sheet,portraits.prepare({name:pose,quiet:stillMode()})]).then(([ready])=>ready) : sheet;
        assets.then(async ready => {
            if (selections.get(sprite) !== state || state.ready) return;
            pause(state);
            if (!ready) {
                // His own drawing of the tool needs only one file. After a poor
                // result, fall back to an attentive face.
                const alternatives = [frames.get(prop ? 'tool-' + activity.tool : pose), prop?.finish && frames.get(prop.finish)];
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
        if (complete && cells) return Promise.all([...new Set(cells.flatMap(cell=>cell.beside ? [cell.url,cell.propUrl] : cell.url))].map(load));
        const cell = cells?.[0] || frames.get(pose);
        if (cell) load(cell.url);
    }
    function warmTool(id) {
        if (!navigator.connection?.saveData) {
            if (stillMode()) return;
            const track = propTrack(id, 'tool-input');
            if (track) load(track.cells[0].url);
        }
    }
    // Return only the measurements of the illustration actually on screen.
    // A new selection may still be waiting for its first image to load.
    function joints(sprite) {
        const state=selections.get(sprite);
        const cell=frames.get(sprite.dataset.frame) || state?.clip?.cells[state.index];
        const rig=window.AmrSkeleton?.bind(cell);
        if (!rig) return;
        return rig.p.map(([x,y])=>[state?.clip?.mirror?1-x/192:x/192,y/256]);
    }
    // How far from the middle of the picture he stands, as a share of its width.
    function aside(sprite) {
        const state=selections.get(sprite);
        const cell=state?.clip?.cells[state.index] || frames.get(sprite.dataset.frame);
        const id=cell?.beside || /^tools\/(.+)/.exec(cell?.file || '')?.[1];
        return id ? window.AmrProps.shift(id,cell.file)/384 : 0;
    }
    // Is every drawing of this pose one with his own neck?
    function complete(pose) {
        const cells = clips.get(pose)?.cells || [frames.get(pose)];
        return cells.every(cell => cell && (cell.atlas === 'studio-rig' || finished(cell))) ||
            !!cells[0] && drawn(portraitName(pose, cells[0]));
    }
    function preview(pose) {
        const clip = clips.get(pose);
        const live = clip?.cells[clip.still];
        const cell = live?.beside && frames.get(pose) || live?.like && frames.get('film-' + live.like) || live || frames.get(pose);
        if (!cell) return;
        // The picture in the list shows the drawing that will be played.
        const name = portraitName(pose, cell);
        const thumbnail = cell.atlas === 'studio-rig' ? '' : name && portraits?.whole(name) ? portraits.poster(name) :
            'url("' + cell.url + '") ' + cell.position + ' / ' + cell.size + ' no-repeat';
        const length = clip?.timing.reduce((sum, ms) => sum + ms, 0) || 2200;
        return {thumbnail, duration: Math.max(1600, Math.min(6500, length + 550))};
    }
    window.AmrArt = { paint, preview, demonstration, bench, host, complete, joints, aside, collections,
        playing: sprite => !!selections.get(sprite)?.timer, has: pose => clips.has(pose) || frames.has(pose), cancel, warm, warmTool,
        replay: sprite => restart(selections.get(sprite)) };
})();
