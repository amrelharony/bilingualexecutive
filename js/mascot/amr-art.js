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
            frames.set(frame,{frame,atlas,url:new URL('assets/companion/'+file+'.webp?v=figure-6',document.baseURI).href,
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
    // An order can run over several sheets, as in 'walk-a:45678 walk-b:234567'.
    const shots = (sheet, order) => (sheet ? sheet + ':' + order : order).split(' ')
        .flatMap(part => [...part.split(':')[1]].map(n => [part.split(':')[0], n]));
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
        lift:['15', [190,1450]],
        study:['7', [1700]],
        weigh:['1715', [230,1250,200,950]]
    };
    // His hand goes to the prop, does something there and comes back to him. The
    // letter is where it arrives: props differ in height, and he never works in
    // the empty air above one. Then he uses the prop's own drawings.
    const atWork = (order, timing, instead, spot) => ['', 'to-work:2468 ' + order + ' to-work:7531',
        [100,90,90,90,...timing,110,100,100,120], instead, spot];
    const company = {
        follow:['follow-slider', '234567', [260,280,300,280,420,260], 'test'],
        type:['watch-typing', '234357', [240,520,480,420,640,200], 'study'],
        press:['', 'to-work:57 press-mid:234567 to-work:642', [60,60,60,70,110,230,130,190,110,110,130], 'touch', 'p'],
        tap:['press-button', '234567', [70,90,110,230,130,240], 'touch'],
        wait:['wait-result', '2343567', [150,620,480,360,420,640,320], 'study'],
        shift:['breathe', '5678', [1900,260,1700,260], 'study'],
        hands:['hands-free', '2345567', [150,170,420,1300,700,540,180], 'show'],
        fidget:['fidget', '2345678', [820,280,380,170,760,240,200], 'reach'],
        aside:['look-right', '23456', [80,100,560,620,120], 'reach'],
        away:['look-left', '23456', [80,100,560,620,120], 'reach'],
        recheck:['check-again', '23458', [260,620,1150,880,200], 'study'],
        rest:atWork('work-breathe:12345678', [500,420,520,480,820,110,900,420], 'study', 'w'),
        show:atWork('show-it:234567', [160,200,560,900,460,220], 'lift'),
        point:atWork('point-mid:234567', [160,420,640,560,420,200], 'show', 'p'),
        high:atWork('reach-high:234567', [320,170,260,620,680,220], 'test', 'h'),
        low:atWork('reach-low:234567', [260,200,260,620,560,240], 'test', 'l'),
        set:atWork('two-hands:234567', [220,360,420,420,640,220], 'test', 'w'),
        close:atWork('lean-close:234567', [160,220,900,700,620,220], 'study', 'w'),
        // One step away, a look at the whole thing, and the same step back.
        back:['step-back', '3456783', [200,360,900,1000,420,900,220], 'study']
    };
    // Any other gesture he makes while a tool is open keeps the prop in view too,
    // as long as his hands are free and the movement fits next to it.
    const hosts = {radar:'talent-radar', forge:'repair', academy:'library', sims:'simulator'};
    const host = pose => Object.hasOwn(hosts, pose) ? hosts[pose] : /^tool-(?!(?:input|result)$)(.+)/.exec(pose)?.[1] || '';
    const placed = new WeakMap(), locals = new Map();
    const turns = /^(?:spin|look-around)$/;
    const carried = /^(?:light-|steady-|strong-)?(?:walk|set-off|halt|lifted|held|drag|swing|dangle|fly|fall|land|touch-down)/;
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
        // A tree, a moon or snow is painted around him where the prop would be.
        const painted = track && !turns.test(pose) && (track.moment || window.AmrContext?.catalog[track.context]?.art);
        if (!track || !id || track.mirror || painted || carried.test(pose) || host(pose) === id ||
            !track.cells.every(cell => cell.atlas === 'studio-rig' || !cell.beside && window.AmrProps?.fits(id, cell.file))) return track;
        const name = id + '+' + pose;
        if (!locals.has(name)) locals.set(name, {...track, cells:track.cells.map(cell => ({...cell, beside:id, propUrl:drawing(id, 0).url}))});
        return locals.get(name);
    }
    function bench(id, kind) {
        const pose = 'bench-' + kind + '-' + id;
        if (!clips.has(pose)) {
            if (!tools.includes(id)) return;
            const [sheet, order, timing, instead, spot] = company[kind] || [];
            if (instead && (!window.AmrProps.apart(id) || spot && !window.AmrProps.meets(id, spot))) return bench(id, instead);
            if (order) clips.set(pose, {cells:shots(sheet, order).map(([name, n]) => beside(id, name, n)), timing, still:0, loop:-1, film:true});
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

    // Scenes with something in his hands. For each sheet: how long he holds each
    // of its eight drawings, the drawing that says it all, and three other ways
    // to play it. The first repeats the best part, the second takes its time,
    // the third is short.
    const acts = {
        'christmas-star':[[220,200,420,240,820,1300,260,900], 6, '1234565678', '12345438', '12378'],
        'new-year-bell':[[220,240,170,170,190,190,360,900], 6, '1234343478', '1256565678', '12343478'],
        'new-year-countdown':[[220,260,520,620,480,900,620,900], 6, '1234345678', '12343678', '123678'],
        'christmas-gift':[[420,420,420,420,260,900,460,900], 6, '1232345678', '1232348', '145678'],
        'cairo-sketchbook':[[300,220,260,520,900,560,1100,700], 6, '123454567328', '1234545328', '123467328'],
        'ramadan-lantern':[[260,420,240,240,420,900,1200,700], 7, '1234567678', '123456548', '1234578'],
        'ramadan-dates':[[420,520,320,420,520,1100,520,800], 6, '1234565678', '1232348', '145678'],
        'suhoor-drum':[[260,180,150,190,420,220,240,700], 5, '123234345678', '12345678', '1232378'],
        'eid-kahk':[[360,480,900,520,320,900,480,800], 6, '1232345678', '1234348', '145678'],
        'eidiya':[[220,300,620,260,900,460,900,700], 5, '1234565678', '1234578', '124568'],
        'flag-wave':[[260,220,210,240,460,220,1000,700], 5, '1236365678', '12565678', '123678'],
        'flowers':[[260,300,560,900,520,900,1000,900], 7, '1234345678', '1234348', '125678'],
        'spring-eggs':[[360,520,360,900,900,420,1000,800], 5, '1234545678', '1234568', '1278'],
        'kite':[[360,260,260,520,460,460,460,800], 4, '123456565678', '1234565678', '123478'],
        'candle':[[420,420,900,360,1000,700,520,900], 5, '1234345678', '1234328', '125678'],
        'seedling':[[360,520,260,420,700,300,900,1000], 8, '1234545678', '1234568', '12678'],
        'sweets':[[360,520,420,420,320,1000,480,900], 6, '1232345678', '1232348', '145678'],
        'build-bank':[[420,520,360,420,520,420,900,1200], 8, '1234567678', '12345678', '678'],
        'winter-scarf':[[220,420,420,360,420,900,900,900], 8, '1234567678', '1234568', '45678', '1234578'],
        'windy-day':[[260,260,420,900,900,420,520,900], 4, '1234545678', '12343678', '1678', '12345678'],
        'sand-dust':[[420,620,320,420,900,700,420,900], 5, '1234565678', '123454578', '45678', '12345678'],
        'balance-scale':[[420,420,320,420,420,420,520,1000], 8],
        'stamp-it':[[420,620,300,420,420,620,520,1000], 8],
        'phone-call':[[240,320,620,900,900,1100,620,700], 6],
        'catch-papers':[[360,220,360,520,520,420,620,1000], 4],
        'drop-pen':[[420,180,170,420,360,460,360,900], 8],
        'open-vault':[[320,420,900,420,520,900,420,1000], 6],
        'chess-move':[[900,420,320,900,320,260,620,1000], 4],
        'two-charts':[[360,520,520,420,620,420,420,900], 7],
        'calculator':[[360,220,190,620,260,520,520,900], 8],
        'certificate':[[360,360,420,900,420,520,900,1200], 8],
        'late-briefcase':[[260,520,420,240,150,150,420,900], 4]
    };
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
    for (const sheet of ['picked-up','swing-left','swing-right','fall','thrown','land','sleep','headphones','scroll-rush','download-catch','copy-quote',
        'light-switch','trailer-popcorn','goodbye-return','lean-look','tap-glass',
        'breathe','fidget','hands-free','look-left','look-right','look-up-down','look-straight-up','look-up-left','look-up-right','follow-overhead','turn-to-walk','walk-a','walk-b','stop-walking',
        'wave','point-left','point-right','talk','listen-think','pleased-concerned','follow-slider','watch-typing',
        'press-button','wait-result','good-result','check-again','pick-up-put-down','step-aside','pat','high-five',
        'tickle','startle','coffee','read-write','jump-for-joy','sit-and-read',
        'to-work','work-breathe','press-mid','reach-high','reach-low','point-mid','lean-close','two-hands','show-it','step-back',
        ...Object.keys(acts)])
        register('film-' + sheet, eight.map(i => 'film-' + sheet + '-' + (i + 1)), 4, 'motion/' + sheet);
    function film(pose, sheet, order, timing, { loop = -1, still = 0, mirror = false, ...rest } = {}) {
        const cells = shots(sheet, order).map(([name, n]) => frames.get('film-' + name + '-' + n));
        clips.set(pose, { cells, timing, loop, still, mirror, film:true, ...rest });
    }
    // Picked up he looks at the hand, finds no floor under his feet and starts
    // to enjoy it. When he only moves up or down after that, he just hangs.
    film('lifted', 'picked-up', '2345678', [170,150,420,520,380,900,1100], { loop:5, still:5 });
    film('held', 'picked-up', '78', [900,1100], { loop:0 });
    // His legs trail the hand. When it stops they swing past the middle, a
    // little less each time, until he hangs straight down.
    for (const [side, trail, swing] of [['right','swing-left','swing-right'], ['left','swing-right','swing-left']]) {
        film('drag-' + side, trail, '2343', [90,170,280,210], { loop:1, still:1 });
        film('swing-' + side, trail, '3456', [60,75,220,220], { loop:2, still:2 });
        film('dangle-' + side, '', trail + ':5432 ' + swing + ':123432 ' + trail + ':12332 ' + swing + ':1221 picked-up:78',
            [90,70,60,55, 50,60,85,140,90,70, 55,75,110,120,90, 75,150,170,520, 900,1100], { loop:19, still:18 });
        // The sheet flies to the left.
        film('fly-' + side, 'thrown', '2345678', [55,65,170,140,80,90,200], { still:2, mirror:side === 'right' });
    }
    // Arms up, legs running, then both hands and feet reach for the floor.
    film('fall', 'fall', '23456', [70,75,95,130,130], { loop:3, still:2 });
    film('fall-end', 'fall', '78', [60,200], { still:1 });
    film('touch-down', 'land', '12345', [45,55,130,90,200], { still:1 });
    film('land', 'land', '12345678', [50,60,130,90,120,330,110,200], { still:5 });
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
    // Without the standing figure these two show him looking up to a side.
    for (const side of ['left','right']) film('look-up-' + side, 'look-up-' + side, '1456', [70,100,140,360], { still:3 });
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
    film('look-up', 'look-straight-up', '235', [90,110,360], { still:2 });
    // Something passes over him. He follows it from one side to the other.
    film('watch-overhead', '', 'look-left:23 follow-overhead:12345678 look-right:432', [90,110,520,240,240,220,220,240,240,560,240,110,100], { still:5 });
    film('look-down', 'look-up-down', '67', [110,360], { still:1 });
    film('glance-up', 'look-straight-up', '2345678', [90,100,150,820,560,120,110], { still:3 });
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
    function act(pose, sheet, order = '12345678', { pace = 1, best = acts[sheet][1], ...rest } = {}) {
        const [holds] = acts[sheet], at = order.lastIndexOf(best);
        film(pose, sheet, order, [...order].map(n => Math.round(holds[n - 1] * pace)), {still:at < 0 ? order.length - 1 : at, ...rest});
    }
    // The days of the calendar and the sky. Each has its other takes as well.
    // Two scenes that share a sheet differ in the drawing that stands for them.
    for (const [scene, sheet, order, best] of [
        ['holiday-copticChristmas','christmas-star'], ['holiday-copticChristmasGift','christmas-gift'],
        ['holiday-newYear','new-year-bell','123434565678'], ['holiday-januaryRevolution','cairo-sketchbook','1234567328'],
        ['holiday-ramadan','ramadan-lantern'], ['holiday-ramadanDates','ramadan-dates'], ['holiday-hijriNewYear','ramadan-lantern',undefined,5],
        ['holiday-eidFitr','eid-kahk'], ['holiday-eidFitrEnvelope','eidiya'], ['holiday-eidAdha','christmas-gift',undefined,4], ['holiday-mawlid','sweets'],
        ['holiday-egyptNational','flag-wave','1236345678'], ['holiday-juneRevolution','flag-wave','12363578',7],
        ['holiday-sinaiLiberation','flag-wave','1236345678',3], ['holiday-labourDay','build-bank',undefined,5],
        ['holiday-mothersDay','flowers'], ['holiday-mothersDayCard','flowers','123434568',4],
        ['holiday-shamElNessim','spring-eggs'], ['holiday-shamElNessimKite','kite','1234565678'],
        ['holiday-copticEaster','candle'], ['holiday-halloween','candle',undefined,3],
        ['holiday-earthDay','seedling'], ['holiday-earthDayWater','seedling','1234345678',4],
        ['weather-cold','winter-scarf'], ['weather-snow','winter-scarf','123457678',7], ['weather-wind','windy-day'], ['weather-dust','sand-dust']]) {
        const [, , again, slowly, briefly, settle] = acts[sheet];
        act(scene, sheet, order, {best});
        const effect = scene.startsWith('weather-') ? scene.slice(8) : undefined;
        act('encore-' + scene, sheet, again, {best, effect});
        act('inspect-' + scene, sheet, slowly, {pace:1.25, best, effect});
        act('return-' + scene, sheet, briefly, {best, effect});
        if (settle) act('settle-' + scene, sheet, settle, {pace:1.15, best, effect});
    }
    // What he does with a phone, a calculator, a stamp and the rest of his desk.
    for (const [pose, sheet, order, best] of [
        ['iftar-clock','new-year-countdown','12343678'], ['offer-dates','ramadan-dates','145678'], ['gift-envelope','eidiya','2345678'],
        ['warm-hands','winter-scarf','345767678',6], ['windswept','windy-day','2345678'], ['five-tools','christmas-star','12345678',8],
        ['weigh','balance-scale'], ['stamp','stamp-it'], ['incoming-call','phone-call'], ['drop-pen','drop-pen'],
        ['catch-papers','catch-papers'], ['paper-storm','catch-papers','1234345678',3], ['lost-papers','catch-papers','2345678'], ['pick-up-papers','catch-papers','45678',6],
        ['chess-match','chess-move'], ['miniature-bank','build-bank'], ['open-vault','open-vault'],
        ['check-math','calculator','1232345678'], ['technology-view','calculator','1232358'],
        ['progress-chart','two-charts'], ['present','two-charts','1232345678',5], ['report-ready','two-charts','14567678'],
        ['compare-phones','two-charts','1232458'], ['business-view','two-charts','1234567'],
        ['review-yesterday','two-charts','12324548'], ['review-day','two-charts','145678'],
        ['graduate','certificate'], ['graduate-ten','certificate','1234567678'],
        ['late','late-briefcase','1234565678'], ['arrive-work','late-briefcase','5656781'], ['head-home','late-briefcase','145678']])
        act(pose, sheet, order, {best});
    // The same objects, one movement at a time, for the gestures in the office.
    for (const [name, sheet, reach, hold, finish] of [['build','build-bank','12','3456','78'], ['deal','phone-call','123','4565','678'],
        ['move-knight','chess-move','12','343','5678'], ['unlock','open-vault','12','232','45678'], ['show-result','two-charts','12','2345','678']]) {
        act(name + '-reach', sheet, reach);
        act(name + '-hold', sheet, hold);
        act(name + '-finish', sheet, finish);
    }
    // A pen and an open book: he signs it, marks it or corrects a line in it.
    for (const [pose, order, timing, still] of [['signed-copy','156767684',[240,300,320,260,320,260,320,420,700],6], ['mark-quiz','15676784',[240,280,300,240,300,240,300,620],6],
        ['sign-reach','15',[240,680],1], ['sign-hold','6767',[320,260,320,680],3], ['sign-finish','784',[260,320,680],2]])
        film(pose, 'read-write', order, timing, { still });
    film('pack-report', 'pick-up-put-down', '12345', [220,240,300,240,1300], { still:3 });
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
            'amr-motion-eyes-up':'look-straight-up:12356788',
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
        'weather-hot':'sunny', 'weather-clear':'sunglasses',
        'weather-clearNight':'look-far', 'weather-cloud':'point-up', 'weather-fog':'flashlight',
        // The visitor's day. The sky, the fruit or the page is
        // painted beside him or onto his open hand, in the module of the scene.
        'weather-scorch':'sunny', 'weather-fanBreeze':'sunny', 'weather-downpour':'umbrella', 'weather-splash':'umbrella',
        'weather-stormPeek':'umbrella', 'weather-coolShade':'sunglasses', 'weather-sunPeek':'sunglasses',
        'weather-shootingStar':'look-far', 'weather-cloudShape':'look-far', 'weather-snowStar':'present',
        'weather-warmCup':'coffee', 'season-summer':'sunglasses', 'season-beachShade':'sunglasses',
        'season-weekend':'read', 'season-weekendRest':'read', 'season-school':'write', 'season-schoolNotes':'write',
        'season-schoolIdea':'read', 'season-watermelon':'present', 'season-iceCream':'present',
        'season-winterSnack':'present', 'time-breakfastOffer':'present',
        'holiday-arafah':'fingertips', 'holiday-ashura':'read', 'holiday-teachersDay':'write',
        'holiday-nayrouz':'present', 'holiday-aprilFools':'head-right',
        'holiday-heart':'love', 'holiday-bloom':'present',
        'holiday-ghost':'wow', 'tickle-zigzag':'laugh', 'skid-left':'slip', 'skid-right':'unsteady',
        'device-light':'present', 'device-dark':'present',
        'play-music':'headphones', 'play-spinBall':'present',
        'story-quiet':'shh', 'story-reviewer':'read', 'story-comic':'read', 'story-ahwa':'coffee', 'story-rabbit':'watch',
        'story-dino':'catch', 'story-octopus':'catch', 'story-escape':'run-left', 'story-retry':'catch'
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
