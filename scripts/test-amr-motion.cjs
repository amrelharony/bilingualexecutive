const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');

const root = join(__dirname, '..');
const source = readFileSync(join(root, 'js/mascot/amr-art.js'), 'utf8');
const props = readFileSync(join(root, 'js/mascot/amr-props.js'), 'utf8');
const baseURI = 'https://example.test/book/';
const flush = () => new Promise(resolve => setImmediate(resolve));
const sprite = () => ({ dataset: {}, style: {} });

test('a slow first sheet plays one gesture of the open tool and never replays it later', async()=>{
    const copy={AmrLife:{mode:'balanced'}};
    runInNewContext(readFileSync(join(root,'js/mascot/amr-tool-choreography.js'),'utf8'),{window:copy});
    const p=player(copy),el=sprite();
    const tool='fintechimmune',pose='tool-'+tool;
    const open=()=>p.art.paint(el,pose,undefined,undefined,true);
    open();
    assert.deepEqual([...p.requests.keys()].map(url=>new URL(url).pathname),['/book/assets/companion/tools/'+tool+'.webp'],
        'one file holds everything he does with this tool');
    let ready=0;
    const edit=()=>p.art.paint(el,'tool-input',()=>ready++,{tool,control:'add',phase:'start'});
    edit();
    assert.equal(ready,0);
    await p.load('tool-'+tool);
    assert.equal(ready,1);
    const play=()=>{
        const seen=[el.dataset.frame];
        p.visible(el,true);
        while(p.timers.size && seen.length<9) {p.step();seen.push(el.dataset.frame);}
        return seen;
    };
    const first=play();
    assert.ok(first.includes('prop-fintechimmune-use'),String(first));
    assert.equal(p.timers.size,0);
    open();await flush();
    assert.equal(el.dataset.frame,'prop-fintechimmune-rest');
    edit();await flush();
    assert.equal(ready,2);
    assert.deepEqual(play(),first);
});

// Control real paint() requests, timers and browser notifications independently.
function player(plugins={}) {
    const requests = new Map();
    const timers = new Map();
    const observed = new Set();
    let timerId = 0;
    let intersect, visibilityChanged, preferenceChanged;

    class Image {
        set src(value) {
            assert.ok(!requests.has(value), 'one pending image request per URL');
            requests.set(value, this);
        }
    }
    class IntersectionObserver {
        constructor(notify) { intersect = notify; }
        observe(element) { observed.add(element); }
        unobserve(element) { observed.delete(element); }
    }
    const document = {
        baseURI, hidden: false,
        addEventListener(name, fn) {
            assert.equal(name, 'visibilitychange');
            visibilityChanged = fn;
        }
    };
    const media = {
        matches: false,
        addEventListener(name, fn) {
            assert.equal(name, 'change');
            preferenceChanged = fn;
        }
    };
    const window = { AmrScenes:{ids:['time-afternoon']}, ...plugins };
    runInNewContext(props, { window });
    runInNewContext(source, {
        window, document, URL, Image, IntersectionObserver, navigator: {},
        matchMedia: () => media,
        setTimeout(fn, delay) {
            assert.ok(delay > 0, 'each displayed frame has a hold time');
            timers.set(++timerId, fn);
            return timerId;
        },
        clearTimeout(id) { timers.delete(id); }
    }, { filename: 'amr-art.js' });

    async function settle(url, success = true) {
        const image = requests.get(url);
        assert.ok(image, 'expected a pending image request for ' + url);
        requests.delete(url);
        if (success) image.onload();
        else image.onerror();
        await flush();
        return url;
    }
    return {
        art: window.AmrArt, requests, timers, observed, settle,
        load(sheet, success) {
            const url = [...requests.keys()].find(url =>
                new URL(url).pathname === '/book/assets/companion/' + (/^(film|tool)-/.test(sheet) ?
                    sheet.replace('film-','motion/').replace('tool-','tools/') : 'amr-' + sheet) + '.webp');
            assert.ok(url, 'expected a pending request for ' + sheet);
            return settle(url, success);
        },
        visible(element, value) {
            assert.ok(observed.has(element), 'visibility applies to an observed sprite');
            intersect([{ target: element, isIntersecting: value }]);
        },
        hidden(value) { document.hidden = value; visibilityChanged(); },
        reduce(value) { media.matches = value; preferenceChanged(); },
        step() {
            assert.equal(timers.size, 1, 'one active sprite frame timer');
            const [[id, fn]] = timers;
            timers.delete(id);
            fn();
        },
        drained() {
            assert.equal(requests.size, 0, 'all requested images have settled');
            assert.equal(timers.size, 0, 'no pending animation timers');
            assert.equal(observed.size, 0, 'no observed sprite after cancellation');
        }
    };
}

test('a quick release finishes the approach from the cell on screen, including on a cold phone',async()=>{
    const plugins={};
    runInNewContext(readFileSync(join(root,'js/mascot/amr-actions.js'),'utf8'),{window:plugins});
    // The approach without its last drawing, then everything from the contact on.
    const gestures=[
        ['pat-ready','pat-smile','film-pat','2'+'3435678',2],
        ['high-five-ready','high-five-return','film-high-five','23'+'45678',3],
        ['ear-ready','ear-reply','film-listen-think','1'+'23248',2],
        ['hop-ready','hop-land','film-step-aside','1'+'234567541',2]
    ];
    for (const [ready,release,sheet,order,keys] of gestures) {
        for (let index=-1; index<keys; index++) {
            const s=player(plugins), el=sprite();
            s.art.paint(el,ready);
            if (index>=0) {
                await s.load(sheet);
                s.visible(el,true);
                for (let i=0;i<index;i++) s.step();
                assert.equal(el.dataset.frame,sheet+'-'+order[index]);
            }
            const painted=[];
            s.art.paint(el,release,()=>painted.push('first'));
            s.art.paint(el,release,()=>painted.push('latest'));
            if (index<0) await s.load(sheet); else await flush();
            assert.deepEqual(painted,['latest']);
            s.visible(el,true);
            const frames=[el.dataset.frame];
            while (s.timers.size && frames.length<20) {
                s.step();
                frames.push(el.dataset.frame);
                s.art.paint(el,release);
                await flush();
                assert.equal(el.dataset.pose,release);
            }
            const expected=[...order.slice(Math.max(0,index))].map(n=>sheet+'-'+n);
            assert.deepEqual(frames,expected,release+' from '+index);
            s.art.cancel(el);s.drained();
        }
    }
});

test('cancelling a pending release or switching to reduced motion never revives a gesture',async()=>{
    const plugins={};
    runInNewContext(readFileSync(join(root,'js/mascot/amr-actions.js'),'utf8'),{window:plugins});
    for (const action of ['cancel','reduce']) {
        const s=player(plugins),el=sprite();
        s.art.paint(el,'pat-ready');
        s.art.paint(el,'pat-smile');
        if (action==='cancel') s.art.cancel(el); else s.reduce(true);
        await s.load('film-pat');
        if (action==='cancel') assert.equal(el.dataset.frame,undefined);
        else {
            s.visible(el,true);
            assert.equal(el.dataset.frame,'film-pat-3','the hand stays where it touched him');
            assert.equal(s.timers.size,0);
            s.art.cancel(el);
        }
        s.drained();
    }
});

const all = '12345678';
// Playback order uses one-based sheet cells, including shared and mirrored tracks.
const sequences = [
    ['idle', 'idle', all], ['lunch', 'lunch', all]
];

// The films, by the numbers in the artist's notes. An order can run over
// several sheets.
const steps = 'walk-a:45678 walk-b:234567 walk-a:23';
const films = [
    ['walk-right', '', steps], ['walk-left', '', steps, true],
    ['set-off-right', '', 'turn-to-walk:2345678 ' + steps], ['set-off-left', '', 'turn-to-walk:2345678 ' + steps, true],
    ['halt-right', 'stop-walking', all], ['halt-left', 'stop-walking', all, true],
    ['lifted', 'picked-up', '2345678'], ['held', 'picked-up', '78'],
    // His legs trail the hand: dragged to the right they hang to the left.
    ...[['right','swing-left','swing-right'], ['left','swing-right','swing-left']].flatMap(([side, trail, swing]) => [
        ['drag-' + side, trail, '2343'], ['swing-' + side, trail, '3456'],
        ['dangle-' + side, '', trail + ':5432 ' + swing + ':123432 ' + trail + ':12332 ' + swing + ':1221 picked-up:78']]),
    ['fly-left', 'thrown', '2345678'], ['fly-right', 'thrown', '2345678', true],
    ['fall', 'fall', '23456'], ['fall-end', 'fall', '78'], ['touch-down', 'land', '12345'], ['land', 'land', all],
    ['doze', 'sleep', '1234343434345'], ['wake', 'sleep', '678'],
    ['headphones', 'headphones', '1234565456547'], ['headphones-on', 'headphones', '4565456547'], ['headphones-off', 'headphones', '8'],
    ['scroll-rush', 'scroll-rush', all], ['catch-book', 'download-catch', all], ['keep-quote', 'copy-quote', all],
    ['lights-off', 'light-switch', '1234'], ['lights-on', 'light-switch', '5678'], ['popcorn', 'trailer-popcorn', all],
    ['goodbye', 'goodbye-return', '1234'], ['glad-return', 'goodbye-return', '5678'], ['hello-again', 'goodbye-return', '58'],
    ['knock-glass', 'tap-glass', '1232345678'],
    ...['left','right'].flatMap(side => [['up',3],['middle',4],['down',5]].map(([level, look]) =>
        ['spot-' + side + '-' + level, 'lean-look', '12' + look + '678', side === 'right'])),
    ['wave', 'wave', '234564578'], ['greet', 'wave', '234564578'], ['welcome', 'wave', '234564565478'],
    ['pat', 'pat', '2345678'], ['shy', 'pat', '678'], ['bashful', 'pat', '678'], ['high-five', 'high-five', '2345678'],
    ...['tickle','poke','wiggle'].map(pose => [pose, 'tickle', '234345678']),
    ...['left','right'].flatMap(side => [['look-' + side, 'look-' + side, '234'], ['glance-' + side, 'look-' + side, '234567'],
        ...['up','middle','down'].map(level => ['point-' + side + '-' + level, 'point-' + side, '23456'])]),
    ['look-up', 'look-straight-up', '235'], ['glance-up', 'look-straight-up', '2345678'], ['look-down', 'look-up-down', '67'],
    ['look-up-left', 'look-up-left', '1456'], ['look-up-right', 'look-up-right', '1456'],
    ['watch-overhead', '', 'look-left:23 follow-overhead:12345678 look-right:432'],
    ['look-down-left', 'look-up-down', '1676'], ['look-down-right', 'look-up-down', '1676'],
    ['spin', '', 'look-right:2654 look-left:45621'], ['circle-spin', '', 'look-right:2654 look-left:45621', true],
    ['look-around', '', 'look-left:12621 look-right:26 look-left:1'], ['speaking', 'talk', '2328485268'],
    ['curious', 'listen-think', '2348'], ['lean-in', 'listen-think', '12'], ['thinking', 'listen-think', '5676'],
    ['agree', 'pleased-concerned', '234'], ['feel-concerned-1', 'pleased-concerned', '678'],
    ['delight', 'good-result', '34567'], ['tool-result', 'good-result', '23'], ['quiz-passed', 'good-result', '4567'],
    ['cheer', 'jump-for-joy', all], ['hint', 'talk', '2538'], ['reassure', 'talk', '268'], ['coffee', 'coffee', all],
    ['reading', 'read-write', '12132124'], ['note-saved', 'read-write', '15676784'], ['startle', 'startle', '2345678'],
    ['straighten', 'fidget', '5678'], ['fidget', 'fidget', '2345678'], ['hands-free', 'hands-free', '2345567'],
    ['shift-weight', 'breathe', '5678'], ['briefcase', 'pick-up-put-down', all], ['sit-read', 'sit-and-read', '123456768674321'],
    ['tool-input', 'watch-typing', '2343']
];
// The sheets these films replace. The scene collections still use most of them.
const originals = ['carry','swing','fall','fly','land','walk','rest','write','report','startle','attention','curious',
    'wave','pat','poke','bashful','high-five','delight','coffee','think','cheer','eyes-up','eyes-down'];

function webpSize(bytes) {
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.readUInt32LE(4), bytes.length - 8, 'complete WebP container');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    switch (bytes.toString('ascii', 12, 16)) {
        case 'VP8X': return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
        case 'VP8 ': return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
        case 'VP8L': {
            const size = bytes.readUInt32LE(21);
            return [(size & 0x3fff) + 1, ((size >>> 14) & 0x3fff) + 1];
        }
        default: assert.fail('expected a WebP image chunk');
    }
}

test('pointer bearings address nine different stationary views in one request', async () => {
    const p = player(), el = sprite();
    const poses = ['up-left','up','up-right','left','center','right','down-left','down','down-right'];
    assert.deepEqual(webpSize(readFileSync(join(root, 'assets/companion/amr-gaze.webp'))), [576,768]);
    for (const [i, direction] of poses.entries()) {
        const pose = 'gaze-' + direction;
        p.art.paint(el, pose);
        if (i === 0) await p.load('gaze'); else await flush();
        assert.equal(el.dataset.frame, pose);
        assert.equal(el.style.backgroundPosition, (i % 3) * 50 + '% ' + Math.floor(i / 3) * 50 + '%');
        assert.equal(p.requests.size, 0);
        assert.equal(p.timers.size, 0);
    }
});

test('returning from a glance resumes the tea break and an explicit replay starts it again', async () => {
    const p = player(), el = sprite(), pose = 'time-afternoon';
    const resume = () => p.art.paint(el, pose, undefined, undefined, true);
    resume();
    await p.settle([...p.requests.keys()][0]);
    p.visible(el,true);
    p.step(); p.step();
    assert.equal(el.dataset.frame, 'film-coffee-6');
    p.art.paint(el,'gaze-left');
    await p.load('gaze');
    resume();
    await flush();
    assert.equal(el.dataset.frame, 'film-coffee-6');
    p.visible(el,true); p.step();
    assert.equal(el.dataset.frame,'film-coffee-5');
    p.art.replay(el);
    assert.equal(el.dataset.frame,'film-coffee-2');
    p.art.cancel(el);
});

test('semantic actions play their registered frames, crops and directions', async () => {
    const p = player();
    const used = new Map();
    for (const [pose, sheet, order, mirror] of [...sequences, ...films]) {
        assert.ok(p.art.has(pose), pose);
        const el = sprite();
        const kind = films.some(([id]) => id === pose) ? 'film-' : 'motion-';
        const drawings = (sheet ? sheet + ':' + order : order).split(' ')
            .flatMap(part => { const [name, numbers] = part.split(':'); return [...numbers].map(n => [kind + name, +n]); });
        p.art.paint(el, pose);
        for (const [atlas] of drawings) {
            if (used.has(atlas)) continue;
            await p.load(atlas);
            used.set(atlas, new Set());
        }
        await flush();
        p.visible(el, true);
        for (const [i, [atlas, number]] of drawings.entries()) {
            if (i) p.step();
            const index = number - 1;
            assert.equal(el.dataset.pose, pose);
            assert.equal(el.dataset.frame, atlas + '-' + number);
            assert.equal(el.dataset.atlas, atlas);
            assert.equal(el.style.backgroundSize, '400% 200%');
            assert.equal(el.style.backgroundPosition, (index % 4) * 100 / 3 + '% ' + Math.floor(index / 4) * 100 + '%');
            assert.equal(el.style.scale, mirror ? '-1 1' : '');
            used.get(atlas).add(index);
        }
        p.art.cancel(el);
        p.drained();
    }
    // Number 1 is mostly how he stands anyway. The rest of a film gets used.
    for (const [sheet, cells] of used)
        assert.ok(cells.size >= (sheet.startsWith('film-') ? 3 : 6), sheet + ' shows ' + cells.size);
});

test('all registered motion sheets ship as distinct WebPs with eight full-body cells', async () => {
    const p = player();
    const hashes = new Set();
    const sheets = new Map([...sequences.map(([pose, sheet]) => ['motion-' + sheet, pose]),
        ...films.filter(([, sheet]) => sheet).map(([pose, sheet]) => ['film-' + sheet, pose])]);
    for (const [sheet, pose] of sheets) {
        p.art.warm(pose);
        const url = await p.load(sheet);
        const path = new URL(url).pathname.slice(new URL(baseURI).pathname.length);
        const bytes = readFileSync(join(root, path));
        const [width, height] = webpSize(bytes);
        assert.ok(width > 0 && height > 0 && width % 4 === 0 && height % 2 === 0, path);
        assert.equal((width / 4) * 4, (height / 2) * 3, path + ' has 3:4 cells');
        hashes.add(createHash('sha256').update(bytes).digest('hex'));
    }
    assert.equal(hashes.size, sheets.size, 'each motion sheet has its own artwork');
    const shipped = readdirSync(join(root, 'assets/companion')).filter(name => /^amr-motion-.*\.webp$/.test(name));
    assert.deepEqual(shipped.sort(), [...[...sheets.keys()].filter(sheet => sheet.startsWith('motion-')), ...originals.map(sheet => 'motion-' + sheet)]
        .map(sheet => 'amr-' + sheet + '.webp').sort(),
        'every shipped motion sheet is exercised by a semantic action');
    p.drained();
});

function catalogToolIds() {
    let toolkit;
    const Alpine = {
        store: () => ({ initTheme() {} }),
        data(name, factory) { if (name === 'toolkit') toolkit = factory; }
    };
    // Instantiate the same data factory as the site without mounting the UI.
    runInNewContext(readFileSync(join(root, 'js/app.js'), 'utf8'), {
        Alpine, window: {}, localStorage: { getItem: () => null },
        document: { addEventListener(name, fn) { if (name === 'alpine:init') fn(); } }
    }, { filename: 'app.js' });
    return new Set(Object.values(toolkit().tools).flat().map(tool => tool.id));
}

test('every published catalog tool retains a distinct static cell and schedules no animation', async () => {
    const p = player();
    const cells = new Set();
    const ids = catalogToolIds();
    assert.ok(ids.size, 'the live catalog contains tools');
    for (const id of ids) {
        const pose = 'tool-' + id;
        const el = sprite();
        assert.ok(p.art.has(pose), pose);
        p.art.paint(el, pose);
        if (p.requests.size) {
            const [url] = p.requests.keys();
            const relative = new URL(url).pathname.slice(new URL(baseURI).pathname.length);
            webpSize(readFileSync(join(root, relative)));
            await p.settle(url);
        } else await flush();
        assert.equal(el.dataset.pose, pose);
        assert.doesNotMatch(el.dataset.atlas, /^(motion|film)-/);
        cells.add([el.style.backgroundImage, el.style.backgroundPosition].join(' '));
        p.art.replay(el);
        assert.equal(p.timers.size, 0);
        assert.equal(p.observed.size, 0);
        p.art.cancel(el);
    }
    assert.equal(cells.size, ids.size);
    p.drained();
});

test('every tool operates its own prop and presents the committed outcome in reduced motion', async () => {
    const ids = catalogToolIds();
    const expected = [...ids].map(id => id + '.webp').sort();
    for (const folder of ['tools','tool-actions']) // the second for pages opened before the first arrived
        assert.deepEqual(readdirSync(join(root, 'assets/companion', folder)).sort(), expected);
    const uniqueSheets = new Set();
    const copy = {AmrLife:{mode:'balanced'}};
    for (const name of ['prop-captions','actions','character','tool-choreography']) {
        runInNewContext(readFileSync(join(root, 'js/mascot/amr-' + name + '.js'), 'utf8'), { window:copy });
    }
    const readers = {};
    for (const group of ['radar','forge','sims']) {
        runInNewContext(readFileSync(join(root, 'js/mascot/amr-outcomes-' + group + '.js'), 'utf8'), { window:readers });
    }
    for (const id of ids) {
        assert.equal(typeof readers.AmrOutcomeReaders[id], 'function', id + ' has a verified-output reader');
        assert.ok(copy.AmrPropCaptions[id], id + ' has a prop action');
        const bytes = readFileSync(join(root, 'assets/companion/tools', id + '.webp'));
        assert.deepEqual(webpSize(bytes), [1536,1024], id);
        uniqueSheets.add(createHash('sha256').update(bytes).digest('hex'));
        const p = player(copy), el = sprite();
        p.art.warmTool(id);
        p.art.paint(el,'tool-input',undefined,{ tool:id });
        await p.load('tool-' + id);
        p.visible(el,true);
        const seen=[el.dataset.frame];
        while(p.timers.size && seen.length<9) {p.step();seen.push(el.dataset.frame);}
        assert.deepEqual(seen.filter(frame=>!frame.endsWith('-touch')),['rest','reach','use','done'].map(state=>'prop-' + id + '-' + state));
        assert.equal(p.timers.size,0,'a completed input never loops');
        p.reduce(true);
        for (const [tone, end] of [['positive','approve'], ['caution','inspect'], ['neutral','present']]) {
            p.art.paint(el,'tool-result',undefined,{ tool:id,tone,phase:'first' });
            await flush();
            assert.equal(el.dataset.frame,'prop-' + id + '-' + end,'he never changes to another picture for a verdict');
            assert.equal(p.timers.size,0);
        }
        p.art.cancel(el); p.drained();
    }
    assert.equal(uniqueSheets.size,ids.size);
});

test('pending, replaced and cancelled requests cannot repaint or call stale callbacks', async () => {
    const p = player();
    const el = sprite();
    const ready = [];
    const select = pose => p.art.paint(el, pose, () => ready.push(pose));
    select('wave');
    select('coffee');
    await p.load('film-coffee');
    p.visible(el, true);
    p.step();
    const coffeeFrame = el.dataset.frame;
    await p.load('film-wave');
    assert.equal(el.dataset.frame, coffeeFrame);
    select('poke');
    assert.equal(p.timers.size, 0);
    p.art.cancel(el);
    await p.load('film-tickle');
    p.art.replay(el);
    p.hidden(true);
    p.hidden(false);
    p.reduce(true);
    p.reduce(false);
    assert.equal(el.dataset.frame, coffeeFrame);
    assert.deepEqual(ready, ['coffee']);
    p.drained();
});

test('two figures share a preloaded sheet and can cancel independently', async () => {
    const p = player();
    const page = sprite();
    const chat = sprite();
    p.art.warm('wave');
    p.art.paint(page, 'wave', () => assert.fail('cancelled page painted'));
    p.art.paint(chat, 'greet');
    assert.equal(p.requests.size, 1);
    p.art.cancel(page);
    p.reduce(true);
    await p.load('film-wave');
    assert.equal(page.dataset.pose, undefined);
    assert.equal(chat.dataset.frame, 'film-wave-4', 'preference changed while image was loading');
    p.visible(chat, true);
    assert.equal(p.timers.size, 0);
    p.reduce(false);
    p.step();
    assert.equal(chat.dataset.frame, 'film-wave-3');
    p.art.cancel(chat);
    p.drained();
});

test('replay restarts playback; scrolling away, backgrounding or reduced motion stop timers', async () => {
    const p = player();
    const el = sprite();
    p.art.paint(el, 'coffee');
    await p.load('film-coffee');
    assert.equal(p.timers.size, 0, 'waiting for initial intersection');
    p.visible(el, true);
    p.step();
    assert.equal(el.dataset.frame, 'film-coffee-2');
    p.hidden(true);
    assert.equal(p.timers.size, 0);
    p.visible(el, false);
    p.hidden(false);
    assert.equal(p.timers.size, 0, 'background resume while still offscreen');
    p.visible(el, true);
    p.step();
    assert.equal(el.dataset.frame, 'film-coffee-3');
    p.visible(el, false);
    assert.equal(p.timers.size, 0);
    p.reduce(true);
    assert.equal(el.dataset.frame, 'film-coffee-4', 'representative still for reduced motion');
    p.visible(el, true);
    p.art.replay(el);
    assert.equal(p.timers.size, 0);
    p.reduce(false);
    for (let i = 1; i < 8; i++) p.step();
    assert.equal(el.dataset.frame, 'film-coffee-8');
    assert.equal(p.timers.size, 0, 'a one-shot holds its final frame');
    p.art.replay(el);
    assert.equal(el.dataset.frame, 'film-coffee-1');
    p.step();
    assert.equal(el.dataset.frame, 'film-coffee-2');
    p.art.cancel(el);
    p.drained();
});

test('without a known tool he reads along with typing and is pleased once', async () => {
    const p=player(),el=sprite();
    p.art.paint(el,'tool-input');
    await p.load('film-watch-typing');
    p.visible(el,true);
    for (const n of [2,3,4,3,2,3]) {assert.equal(el.dataset.frame,'film-watch-typing-'+n);p.step();}
    p.art.paint(el,'tool-result');
    assert.equal(p.timers.size,0,'a result ends the reading');
    await p.load('film-good-result');
    p.visible(el,true);
    p.step();
    p.art.paint(el,'tool-result');
    await flush();
    assert.equal(el.dataset.frame,'film-good-result-3');
    assert.equal(p.timers.size,0);
    p.art.cancel(el);
    p.drained();
});

test('a missing director keeps the tool in hand, without judging or looping', async () => {
    const p=player(),el=sprite(),tool='mysteryshop';
    p.art.paint(el,'tool-input',undefined,{tool});
    await p.load('tool-'+tool);
    p.visible(el,true);
    for (const tone of ['positive','neutral','caution']) {
        p.art.paint(el,'tool-result',undefined,{tool,tone});
        await flush();p.visible(el,true);
        assert.equal(el.dataset.frame,'prop-'+tool+'-touch');
        assert.equal(p.timers.size,0);
    }
    p.art.cancel(el);
    p.drained();
});

test('a failed film falls back to an older drawing and can be retried', async () => {
    const p = player();
    const el = sprite();
    let readyCount = 0;
    const paintWave = () => p.art.paint(el, 'wave', () => readyCount++);
    paintWave();
    await p.load('film-wave', false);
    await p.load('character');
    assert.equal(el.dataset.pose, 'wave');
    assert.equal(el.dataset.frame, 'wave');
    assert.equal(readyCount, 1);
    assert.equal(p.timers.size, 0);
    paintWave();
    await p.load('film-wave');
    assert.equal(el.dataset.frame, 'film-wave-2');
    assert.equal(readyCount, 2);
    p.art.cancel(el);
    p.drained();
});

test('a missing tool sheet leaves an attentive face, never an empty frame', async () => {
    const p=player({AmrToolChoreography:{plan:()=>({order:[1,2],timing:[200,300],still:1,finish:'reading'})}});
    const el=sprite();
    let ready=0;
    p.art.paint(el,'tool-result',()=>ready++,{tool:'mysteryshop',tone:'caution'});
    await p.load('tool-mysteryshop',false);
    for (let i=0; i<3 && p.requests.size; i++) await p.settle([...p.requests.keys()][0]);
    assert.ok(['reading','idle'].includes(el.dataset.frame),el.dataset.frame);
    assert.equal(ready,1);
    p.drained();
});

test('a delayed fallback for a missing film cannot replace a newer selection', async () => {
    const p = player();
    const el = sprite();
    p.art.paint(el, 'greet', () => assert.fail('stale fallback callback'));
    await p.load('film-wave', false);
    p.art.paint(el, 'lunch');
    await p.load('motion-lunch');
    await p.load('character');
    assert.equal(el.dataset.frame, 'motion-lunch-1');
    p.visible(el, true);
    p.step();
    assert.equal(el.dataset.frame, 'motion-lunch-2');
    p.art.cancel(el);
    p.drained();
});

test('a missing walk film preserves the requested direction on its standing sprite', async () => {
    for (const direction of ['left', 'right']) {
        const p = player();
        const el = sprite();
        p.art.paint(el, 'walk-' + direction);
        await p.load('film-walk-a', false);
        await p.load('film-walk-b');
        await p.load('character');
        assert.equal(el.dataset.frame, 'walk-' + direction);
        assert.equal(el.style.scale, direction === 'left' ? '-1 1' : '');
    }
});

// Drive the same page and input handlers with a single deterministic animation clock.
function stage(panel = null, display = {}) {
    let clock = 0, serial = 0, chats = 0, paint, saved;
    const tasks = new Map(), hovers = [];
    function later(fn, ms) { tasks.set(++serial, {fn, at:clock + ms}); return serial; }
    function tick(ms) {
        const end = clock + ms;
        for (;;) {
            const entry = [...tasks].sort((a, b) => a[1].at - b[1].at)[0];
            if (!entry || entry[1].at > end) break;
            tasks.delete(entry[0]);
            clock = entry[1].at;
            entry[1].fn(clock);
        }
        clock = end;
    }
    function node(props = {}) {
        const listeners = new Map();
        return {
            dataset:{}, style:{
                setProperty(k,v) { this[k] = v; }, removeProperty(k) { delete this[k]; }
            },
            addEventListener(name, cb) {
                if (!listeners.has(name)) listeners.set(name, new Set());
                listeners.get(name).add(cb);
            },
            removeEventListener(name, cb) { listeners.get(name)?.delete(cb); },
            dispatchEvent(event) { for (const cb of listeners.get(event.type) || []) cb(event); },
            emit(type, props = {}) { this.dispatchEvent({type, timeStamp:clock, target:this, ...props}); },
            closest:() => null, matches:() => false, querySelector:() => null,
            ...props
        };
    }
    const reduced = node({matches:false}), shell = node({_x_dataStack:[],querySelector:()=>panel});
    const body = node({classList:{contains:() => false}});
    const tiltLabel = {};
    const button = node({setAttribute(k,v) {this[k]=v;}, querySelector:() => tiltLabel});
    const pageToggle = node({setAttribute(k,v) {this[k]=v;}, getAttribute(k) {return this[k];}, querySelector:() => ({})});
    const sprite = node({toggleAttribute() {}}), note = node({hidden:true});
    const box = () => {
        const left = parseInt(container.style.left) || 0, top = parseInt(container.style.top) || 0;
        return {left, top, width:75, height:100, right:left + 75, bottom:top + 100};
    };
    sprite.getBoundingClientRect=box;
    const figure = node({
        getBoundingClientRect:box, offsetWidth:75, offsetHeight:100,
        setPointerCapture() {}, hasPointerCapture:() => false
    });
    const container = node({
        hidden:true, getBoundingClientRect:box, contains:el => el === figure,
        querySelector:k => ({'.amr-page-figure':figure, '.amr-page-sprite':sprite, '.amr-page-note':note})[k]
    });
    const automatic=node(),statusNodes=[];
    const document = node({
        createElement() {
            const element=node({append(){},setAttribute(){},removeAttribute(key){if(key==='data-notice') delete this.dataset.notice;},
                contains:()=>false,getBoundingClientRect:()=>({top:0,bottom:0})});
            statusNodes.push(element);
            return element;
        },
        body, hidden:false, activeElement:body, elementsFromPoint:() => [],
        createTreeWalker:()=>({nextNode:()=>null}), createRange:()=>({}),
        querySelector:k => ({'.app-shell':shell, '[data-amr-page-toggle]':pageToggle})[k] || null,
        querySelectorAll:k => k === '[data-amr-tilt]' ? [button] : [],
        getElementById:id => ({'amr-page-companion':container,'amr-auto-position':automatic})[id]
    });
    const app = {viewMode:'book'};
    let routeChanged;
    const window = node({
        screen:display, isSecureContext:true, DeviceOrientationEvent:{}, DeviceMotionEvent:{},
        Alpine:{$data:() => app, effect:f => { routeChanged = f; f(); }, nextTick:f => f()},
        safeStorage:{get() {}, set() {}, getJSON() {}, setJSON(key, value) { saved = value; },remove(){saved=undefined;}},
        AmrArt:{has:() => true, paint(el, pose) { paint = pose; }, cancel() {}},
        AmrLife:{mode:'balanced'}, openAmr() { chats++; }
    });
    const setup=display.setup;
    if (setup) {
        const select=document.querySelector, find=document.getElementById, create=document.createElement;
        const tip=node(), meter=node();
        const menu=node({open:false,getAttribute:key=>key==='aria-expanded'?String(menu.open):null});
        const card=node({getClientRects:()=>menu.open?[{}]:[],setAttribute(){},
            querySelector:q=>({'#amr-motion-tip':tip,
                '.amr-motion-track':meter,'.amr-motion-buttons':{append(){}},'[data-motion-status]':node(), details:node()})[q]});
        document.createElement=tag=>tag==='section'?card:create(tag);
        document.querySelector=q=>({'#app-options-panel [data-amr-tilt]':button,
            '[aria-controls="app-options-panel"]':menu})[q] || select(q);
        button.before=()=>{};
        button.closest=q=>q==='.amr-motion-setup'?card:null;
        Object.assign(setup,{tip,meter,menu,card});
    }
    window.addEventListener('amr-tool-hover', e => hovers.push(e.detail.tool));
    const context = {
        window, document, NodeFilter:{SHOW_TEXT:4}, screen:{}, innerWidth:420, innerHeight:840,
        navigator:{maxTouchPoints:display.maxTouchPoints ?? 1},
        Event:class {constructor(type) { this.type = type; }},
        CustomEvent:class {constructor(type, {detail}) { this.type = type; this.detail = detail; }},
        CSS:{escape:v => v}, getComputedStyle:() => ({getPropertyValue:() => ''}),
        matchMedia(q) {
            if (q === '(pointer: coarse)') return {matches:!!display.coarse};
            if (q === '(any-pointer: coarse)') return {matches:!!(display.coarse || display.anyCoarse)};
            return reduced;
        },
        performance:{now:() => clock}, setTimeout:later,
        clearTimeout:id => tasks.delete(id), requestAnimationFrame:fn => later(fn, 16),
        cancelAnimationFrame:id => tasks.delete(id), MutationObserver:class {observe() {} disconnect() {}},
        IntersectionObserver:class {constructor(fn) { this.fn = fn; } observe() { this.fn([{isIntersecting:true}]); }}
    };
    const plugins = display.gyro ? ['amr-gyro.js','amr-gyro-art.js'] : [];
    for (const name of [...plugins,'amr-interactions.js','amr-page.js','amr-motion.js']) {
        runInNewContext(readFileSync(join(root,'js/mascot',name),'utf8'), context, {filename:name});
    }
    tick(30);
    return {
        window, document, figure, sprite, container, button, tiltLabel, pageToggle, tick, node, hovers,automatic,statusNodes,
        loadLife() {
            document.documentElement=node();
            runInNewContext(readFileSync(join(root,'js/mascot/amr-life.js'),'utf8'),context,{filename:'amr-life.js'});
        },
        pose:() => paint, chats:() => chats, saved:() => saved, box,
        route(fields) { Object.assign(app,fields); routeChanged(); tick(30); },
        mode(value) { window.AmrLife.mode = value; window.emit('amr-mode-change'); },
        reduce() { reduced.matches = true; reduced.emit('change'); },
        point(type, x, y) {
            figure.emit(type, {pointerId:3, isPrimary:true, button:0, pointerType:'touch', clientX:x, clientY:y});
        }
    };
}

test('chapter practice restores the floating launcher and Back returns to chapter chat', () => {
    const p = stage();
    const chapter = {viewMode:'academy', activeChapterId:1, currentTab:'dashboard'};
    p.route(chapter);
    assert.equal(p.container.hidden,true);
    assert.equal(p.window.AmrStage.inWorkspace,false);
    for (const currentTab of ['fintechimmune','fintechattack']) {
        p.route({viewMode:'tools',currentTab});
        assert.equal(p.window.Alpine.$data().activeChapterId,1);
        assert.equal(p.container.hidden,false);
        assert.equal(p.window.AmrStage.inWorkspace,true);
        p.route({vipTerminal:{active:true}});
        assert.equal(p.container.hidden,true);
        p.route({vipTerminal:{active:false}});
        assert.equal(p.container.hidden,false);
        p.route(chapter);
        assert.equal(p.container.hidden,true);
    }
});

test('phone sizing survives rotation even with a fine primary pointer', () => {
    for (const input of [
        {coarse:true, maxTouchPoints:0},
        {coarse:false, maxTouchPoints:5},
        {coarse:false, maxTouchPoints:0, anyCoarse:true}
    ]) {
        for (const [width,height] of [[360,772],[772,360],[844,390],[540,960]]) {
            const display = {width,height,...input};
            const s = stage(null,display);
            assert.equal(s.container.dataset.phone,'true',JSON.stringify(display));
            Object.assign(display,{width:height,height:width});
            s.window.emit('resize');
            s.tick(300);
            assert.equal(s.container.dataset.phone,'true',JSON.stringify(display));
        }
    }
});

test('tablet, desktop and unknown screen sizes retain normal layout breakpoints', () => {
    for (const display of [
        {width:1024,height:768,coarse:true,maxTouchPoints:5},
        {width:541,height:960,maxTouchPoints:5},
        {width:1920,height:1080,maxTouchPoints:0},
        {width:772,height:360,maxTouchPoints:0},
        {width:0,height:772,coarse:true},
        {}
    ]) {
        const s = stage(null,display);
        assert.equal(s.container.dataset.phone,undefined,JSON.stringify(display));
    }
});

test('an eleven pixel drag suppresses chat even at the phone navigation boundary',()=>{
    for (const mode of ['balanced','playful']) {
        const s=stage();s.mode(mode);
        s.point('pointerdown',360,785);
        s.tick(100);
        s.point('pointermove',349,785);
        s.tick(540);
        s.point('pointerup',349,785);
        s.figure.emit('click',{detail:1});
        s.tick(850);
        assert.equal(s.chats(),0);
        s.point('pointerdown',360,785);s.point('pointerup',360,785);
        s.figure.emit('click',{detail:1});assert.equal(s.chats(),1);
    }
});

test('Playful arrows change corners with no repeated flight and no chat',()=>{
    const s=stage();s.mode('playful');
    const arrow=(key,repeat=false)=>s.figure.emit('keydown',{key,repeat,preventDefault(){}});
    arrow('ArrowUp');s.tick(800);assert.equal(s.window.AmrStage.corner(),'top-right');
    arrow('ArrowLeft');s.tick(800);assert.equal(s.window.AmrStage.corner(),'top-left');
    arrow('ArrowDown',true);s.tick(800);assert.equal(s.window.AmrStage.corner(),'top-left');
    assert.equal(s.chats(),0);
});

test('a shaky tap or transparent margin opens chat and never pins, while deliberate movement offers undo or reset',()=>{
    const s=stage();
    for(const [x,y,duration] of [[360,760,100],[333,790,580]]){
        s.point('pointerdown',x,y);s.point('pointermove',x-4,y-4);s.tick(duration);
        s.point('pointerup',x-4,y-4);s.figure.emit('click',{detail:1});
        assert.equal(s.saved(),undefined);
    }
    assert.equal(s.chats(),2);
    assert.ok(s.automatic.hidden);
    s.figure.emit('keydown',{key:'ArrowLeft',preventDefault(){}});
    assert.ok(s.saved());assert.equal(s.automatic.hidden,false);
    const [status,,undo]=s.statusNodes;
    assert.equal(status.hidden,false);assert.equal(undo.textContent,'Undo');
    undo.onclick();assert.equal(s.saved(),undefined);
    assert.ok(status.hidden && s.automatic.hidden);
    s.figure.emit('keydown',{key:'ArrowUp',preventDefault(){}});
    s.tick(7000);
    assert.ok(status.hidden && !s.automatic.hidden);
    s.automatic.emit('click');
    assert.equal(s.saved(),undefined);assert.ok(s.automatic.hidden);
});

test('a missing mobile Undo click is recovered only for a clean tap on the same pin notice', () => {
    const s=stage(), [status,,undo]=s.statusNodes;
    const tap=(type,dx=0)=>undo.emit(type,{pointerType:'touch',pointerId:9,isPrimary:true,button:0,clientX:116+dx,clientY:93});
    const pin=()=>s.figure.emit('keydown',{key:'ArrowLeft',preventDefault(){}});
    pin();
    const first=s.saved();
    for(const action of ['pointercancel','pointermove','hold','another tap']){
        tap('pointerdown');
        if(action==='hold')s.tick(850);
        else if(action==='pointercancel'||action==='pointermove')tap(action,13);
        tap('pointerup');
        if(action==='another tap')s.document.emit('pointerdown');
        s.tick(390);
        assert.equal(s.saved(),first);
    }
    tap('pointerdown');tap('pointerup');
    s.tick(120);assert.equal(s.saved(),first);
    s.tick(250);assert.equal(s.saved(),undefined);assert.ok(status.hidden);
    pin();tap('pointerdown');tap('pointerup');
    undo.onclick();
    pin();s.tick(480);
    assert.ok(s.saved(),'a delayed fallback cannot undo a later pin');
    tap('pointerdown');tap('pointerup');
    s.window.emit('amr-chat-unavailable',{detail:{trigger:s.figure,mode:'guide'}});
    s.tick(390);
    assert.ok(s.saved());assert.equal(undo.textContent,'Retry');
});

test('an arrow or drag against the edge leaves Amr in automatic mode',()=>{
    const s=stage(),box=s.box();
    for(const key of ['ArrowRight','ArrowDown']) {
        s.figure.emit('keydown',{key,preventDefault(){}});
        assert.equal(s.saved(),undefined);
        assert.ok(s.statusNodes[0].hidden);
    }
    s.point('pointerdown',360,780);s.tick(100);
    s.point('pointermove',404,790);s.tick(130);s.point('pointerup',404,790);s.tick(1000);
    assert.equal(s.saved(),undefined);
    assert.deepEqual(s.box(),box);
    assert.ok(s.automatic.hidden);
});

test('Retry follows its chapter header and opens the originating chapter exactly once',async()=>{
    const s=stage(),[notice,,action]=s.statusNodes;
    const trigger=s.node({isConnected:true,closest:()=>({getBoundingClientRect:()=>({bottom:71})})});
    const calls=[];
    s.window.openAmr=(target,mode)=>{calls.push([target,mode]);s.window.emit('amr-chat-loaded')};
    s.window.emit('amr-chat-unavailable',{detail:{trigger,mode:'guide'}});
    s.tick(30);
    assert.equal(notice.hidden,false);
    assert.equal(notice.style['--amr-status-top'],'71px');
    assert.equal(action.textContent,'Retry');
    await action.onclick();
    assert.deepEqual(calls,[[trigger,'guide']]);
    assert.ok(notice.hidden);
    assert.equal(action.onclick,null);
});

test('field timers never replace a working tool or interrupt an invalid result',()=>{
    const s=stage();
    for (const phase of ['edit','invalid','calculating']) {
        s.window.emit('amr-pose-change',{detail:{pose:'tool-input',activity:{tool:'mysteryshop',phase}}});
        s.tick(85);
        for (const pose of ['point-up','pull-lever','follow-field']) {
            assert.equal(s.window.AmrStage.indicate(pose,1450),false);
            assert.equal(s.pose(),'tool-input');
        }
    }
    s.window.emit('amr-pose-change',{detail:{pose:'forge'}});
    assert.equal(s.window.AmrStage.indicate('follow-field',1450),true);
    assert.equal(s.pose(),'follow-field');
});

test('a validation batch attaches one hint to the field that actually received focus',()=>{
    const s=stage();
    s.loadLife();
    s.window.AmrPose={current:{pose:'tool-mysteryshop'}};
    const mounted=new Set();
    function amount(id) {
        const attributes=new Map([['aria-describedby','units']]);
        return s.node({id,isConnected:true,validity:{valid:false,valueMissing:true},
            closest:q=>q==='#app-content'?{}:null,getClientRects:()=>[{}],
            getAttribute:name=>attributes.get(name),setAttribute:(name,value)=>attributes.set(name,value),
            before:el=>{mounted.add(el);el.isConnected=true;el.remove=()=>mounted.delete(el);}
        });
    }
    const a=amount('shop-own-clicks'),b=amount('shop-rival-clicks');
    function batch(focus) {
        for(const field of [a,b])s.document.emit('invalid',{target:field});
        s.document.activeElement=focus;s.tick(20);
        assert.equal(mounted.size,1);
        assert.equal(focus.getAttribute('aria-describedby'),'units amr-field-advice-text');
        assert.equal((focus===a?b:a).getAttribute('aria-describedby'),'units');
    }
    batch(a);batch(a);batch(b);
    s.document.emit('input',{target:b});
    assert.equal(mounted.size,0);
    assert.equal(b.getAttribute('aria-describedby'),'units');
    s.document.emit('invalid',{target:a});
    s.window.emit('amr-task-changing');s.tick(20);
    assert.equal(mounted.size,0,'a late hint from the previous task must be dropped');
});

test('a corrected field earns one quiet nod on blur without replacing the tool prop',()=>{
    function fixture(maxTouchPoints,mode='balanced') {
        const s=stage(null,{maxTouchPoints});
        s.window.safeStorage.get=key=>key==='amr-style'?mode:null;
        s.loadLife();
        const field=s.node({isConnected:true,validity:{valid:false},matches:q=>q.startsWith('input,textarea'),
            closest:q=>q==='#app-content'?{}:null,getClientRects:()=>[{}],getAttribute:()=>null,
            setAttribute(){},removeAttribute(){},before:el=>{el.isConnected=true;el.remove=()=>{};}});
        let nods=0;
        s.window.addEventListener('amr-field-corrected',()=>nods++);
        const pose=pose=>{
            const detail={pose,activity:{tool:'mysteryshop',phase:'edit'}};
            s.window.AmrPose={current:detail};
            s.window.emit('amr-pose-change',{detail});
        };
        pose('tool-mysteryshop');
        s.document.activeElement=field;
        const edit=(valid,isTrusted=true)=>{
            field.validity.valid=valid;
            s.document.emit('input',{target:field,isTrusted});
        };
        const blur=()=>{
            s.document.activeElement=s.document.body;
            s.document.emit('focusout',{target:field});
        };
        const invalid=()=>{s.document.emit('invalid',{target:field});s.tick(10);};
        return {s,field,pose,invalid,edit,blur,nods:()=>nods};
    }
    for(const touch of [0,5]) {
        const {s,invalid,edit,blur,nods,pose}=fixture(touch);
        invalid();edit(false);edit(true);pose('tool-input');s.tick(700);
        assert.equal(nods(),0,'no interruption while editing');
        blur();s.tick(520);
        assert.equal(nods(),1);
        assert.ok(+s.figure.style['--amr-head-y']>.35);
        assert.equal(+s.figure.style['--amr-shoulders-y']||0,0);
        assert.equal(s.pose(),'tool-input');
        assert.equal(s.chats(),0);
        for (let i=0;i<15;i++) {
            s.tick(50);
            assert.equal(+s.figure.style['--amr-shoulders-y']||0,0,'keep the prop still during recovery');
        }
        assert.equal(+s.figure.style['--amr-head-y'],0);
        edit(true);blur();s.tick(600);assert.equal(nods(),1);
    }
    for (const next of ['tool-mysteryshop','tool-roi','tool-result']) {
        const {s,invalid,edit,blur,pose,nods}=fixture(5);
        invalid();edit(true);pose('tool-input');s.tick(580);
        blur();s.tick(410);
        s.window.emit('amr-pose-change',{detail:{pose:next}});
        s.tick(120);
        assert.equal(nods(),1);
        const angle=+s.figure.style['--amr-head-y'];
        assert.ok(next==='tool-mysteryshop' ? angle>.4 : angle<.2,next+' '+angle);
        s.tick(700);assert.equal(+s.figure.style['--amr-head-y'],0);
    }
    for(const stop of ['valid-first','invalid','script','scroll','result','task','keyboard','focus','removed','quiet','professional','reduced']) {
        const {s,field,pose,invalid,edit,blur,nods}=fixture(5,['quiet','professional'].includes(stop)?stop:'balanced');
        if(stop!=='valid-first')invalid();
        edit(stop!=='invalid',stop!=='script');blur();
        if(stop==='scroll')s.document.emit('scroll',{target:s.node()});
        if(stop==='result')pose('tool-result');
        if(stop==='task')s.window.emit('amr-task-changing');
        if(stop==='keyboard')s.document.emit('keydown');
        if(stop==='focus')s.document.activeElement=field;
        if(stop==='removed')field.isConnected=false;
        if(stop==='reduced')s.reduce();
        s.tick(700);assert.equal(nods(),0,stop);
    }
});

test('startle and its recovery count painted time, drop stale loads and respect new tool input',()=>{
    for (const source of ['attention','sensor']) {
        const s=stage();
        let ready,completions=0;
        s.window.AmrArt.paint=(_el,_pose,rendered)=>{if(rendered)ready=rendered};
        const start=()=>s.figure.emit('amr-life',{detail:{source,pose:'strong-startle',duration:930,
            after:()=>{completions++;return false}}});
        start();s.tick(720);ready();s.tick(920);
        assert.equal(completions,0);
        assert.ok(s.window.AmrStage.busy());
        s.tick(12);
        assert.equal(completions,1);
        assert.ok(!s.window.AmrStage.busy());
        start();s.tick(250);
        s.window.emit('amr-pose-change',{detail:{pose:'tool-input',activity:{phase:'edit'}}});
        ready();s.tick(3000);
        assert.equal(completions,1);
    }
});

test('Playful gaze follows in stages, waits for deliberate card dwell and keeps a working prop', () => {
    const s = stage();
    s.mode('playful');
    const card = s.node({isConnected:true, dataset:{toolId:'roi'}, getClientRects:() => [{}]});
    card.closest = selector => selector.includes('directory-card') ? card : null;
    const move = target => s.document.emit('pointermove', {target, isPrimary:true, pointerType:'mouse', clientX:90, clientY:740});
    move(card); s.tick(48);
    const lag = part => -Number(s.figure.style['--amr-' + part + '-x']);
    assert.ok(lag('eyes') > lag('head') && lag('head') > lag('shoulders') && lag('shoulders') > 0);
    s.tick(150); assert.equal(s.pose(),'gaze-left');
    assert.deepEqual(s.hovers,[]);
    s.tick(500); assert.deepEqual(s.hovers,[]);
    s.tick(60); assert.deepEqual(s.hovers,['roi']);
    move(s.document.body); assert.deepEqual(s.hovers,['roi','']);
    card.querySelector = k => k === '.directory-vip' ? {getClientRects:() => [{}]} : null;
    move(card); s.tick(850); assert.deepEqual(s.hovers,['roi',''], 'locked cards cannot begin a hover preview');
    s.window.emit('amr-pose-change', {detail:{pose:'tool-roi'}});
    s.tick(300);
    assert.equal(s.pose(),'tool-roi');
    s.window.emit('amr-pose-change', {detail:{pose:'tool-result'}});
    s.window.emit('amr-life-play', {detail:{pose:'coffee'}});
    assert.equal(s.pose(),'tool-result');
    assert.ok(s.window.AmrStage.busy());
});

test('Balanced keeps touch, hover, reading and keyboard use calm while preserving gentle cursor tracking', () => {
    const s=stage();
    s.window.AmrPose={current:{pose:'time-night'}};
    s.window.emit('orientationchange');
    assert.equal(s.pose(),'idle','screen rotation must be silent with tilt off');
    s.tick(45001);assert.equal(s.pose(),'idle','no independent bedtime interruption');
    s.tick(3551);assert.equal(s.pose(),'idle');
    s.document.emit('pointerdown',{pointerType:'touch',isPrimary:true,clientX:50,clientY:90});
    s.tick(500);assert.equal(s.pose(),'idle','touching page content is not a gaze command');
    const card=s.node({isConnected:true,dataset:{toolId:'roi'},getClientRects:()=>[{}]});
    card.closest=q=>q.includes('directory-card')?card:null;
    const move=(target,x,y)=>s.document.emit('pointermove',{target,isPrimary:true,pointerType:'mouse',clientX:x,clientY:y});
    move(card,90,740);s.tick(1000);
    assert.deepEqual(s.hovers,[]);
    assert.equal(s.pose(),'gaze-left');
    assert.ok(Math.abs(+s.figure.style['--amr-head-x'])<=.65);
    move(s.figure,343,743);s.tick(1160);
    assert.match(s.pose(),/^gaze-/,'a short hover keeps following the pointer');
    move(s.figure,400,743);s.tick(200);
    assert.match(s.pose(),/^gaze-/,'a slow crossing is not a pat');
    s.document.emit('scroll',{target:s.node()});s.tick(600);
    assert.equal(s.pose(),'idle');
    const field=s.node({matches:()=>true});
    s.document.activeElement=field;
    s.document.emit('focusin',{target:field});move(s.figure,385,770);s.tick(2000);
    assert.equal(s.pose(),'idle');
});

// Use the full pointer sample stream. Two moves can land before the gaze frame.
function overAmr(s, x, y=.18, props={}) {
    const b=s.box();
    s.document.emit('pointermove',{target:s.figure,isPrimary:true,pointerType:'mouse',
        clientX:b.left+b.width*x,clientY:b.top+b.height*y,...props});
}

test('Amr meets a resting pointer once without changing the weather scene or opening chat',()=>{
    const s=stage();
    s.window.AmrStudio={};s.mode('playful');
    s.window.emit('amr-pose-change',{detail:{pose:'weather-rain'}});
    s.tick(150);
    const pose=s.pose(), box=s.box();
    overAmr(s,.5);s.tick(180);assert.equal(s.figure.dataset.amrContact,undefined);
    s.tick(60);assert.equal(s.figure.dataset.amrContact,'face');
    assert.equal(s.pose(),pose);
    s.tick(810);assert.equal(s.figure.dataset.amrContact,undefined);
    assert.equal(s.chats(),0);
    assert.deepEqual(s.box(),box);
    overAmr(s,.7);s.tick(300);
    assert.equal(s.figure.dataset.amrContact,undefined,'no repeated brow lift');
    assert.equal(s.pose(),pose);
});

test('a reading touch returns to the reader once and yields immediately to another task',()=>{
    const tap=s=>{
        s.document.emit('pointerdown',{isPrimary:true,pointerType:'touch',clientX:70,clientY:410});
        s.document.emit('focusin',{target:s.node({matches:q=>q.includes('#app-content')})});
        s.tick(95);s.document.emit('touchend',{touches:[]});
    };
    for(const mode of ['balanced','playful']) {
        const s=stage();s.mode(mode);
        tap(s);s.tick(510);
        assert.equal(s.figure.dataset.amrContact,'return');
        s.tick(490);assert.equal(+s.figure.style['--amr-head-x'],0);
        s.document.emit('input');assert.equal(s.figure.dataset.amrContact,undefined);
        tap(s);s.tick(500);assert.equal(s.figure.dataset.amrContact,undefined);
    }
    for (const stop of ['scroll','touchcancel','keydown','input','focusin','multitouch','tool','reduce','rest','quiet','professional']) {
        const s=stage();
        tap(s);
        if (stop==='tool') s.window.emit('amr-pose-change',{detail:{pose:'tool-result'}});
        else if (stop==='multitouch') s.document.emit('pointerdown',{pointerType:'touch',isPrimary:false});
        else if (stop==='reduce') s.reduce();
        else if (stop==='rest') s.window.AmrRest={active:true};
        else if (['quiet','professional'].includes(stop)) s.mode(stop);
        else s.document.emit(stop,{target:s.node()});
        s.tick(550);
        assert.equal(s.figure.dataset.amrContact,undefined,stop);
        assert.equal(s.chats(),0);
    }
});

test('a still mouse prompts one shy reaction per visit, respecting slop and the 20 second cooldown',()=>{
    for(const mode of ['balanced','playful']) {
        const s=stage();s.mode(mode);
        overAmr(s,.3,.65);s.tick(880);
        overAmr(s,.4,.65); // 7.5 px from the anchor starts the dwell again.
        s.tick(700);overAmr(s,.46,.65); // 4.5 px is ordinary mouse jitter.
        s.tick(499);assert.notEqual(s.pose(),'bashful');
        s.tick(1);assert.equal(s.pose(),'bashful',mode);
        s.tick(2000);s.figure.emit('pointerleave');
        overAmr(s,.4,.65);s.tick(1200);assert.notEqual(s.pose(),'bashful');
        s.tick(16800);s.figure.emit('pointerleave');
        overAmr(s,.35,.65);s.tick(1200);assert.equal(s.pose(),'bashful');
        overAmr(s,.75,.6);s.tick(21000);
        overAmr(s,.25,.55);s.tick(1200);
        assert.notEqual(s.pose(),'bashful','must leave before triggering again');
    }
});

test('a head stroke can interrupt a shy hover without waiting for the clip to end',()=>{
    const s=stage();
    overAmr(s,.48,.54);s.tick(1240);assert.equal(s.pose(),'bashful');
    overAmr(s,.1);overAmr(s,.89);assert.equal(s.pose(),'pat-right');
});

test('directional head strokes use the full unpressed mouse path and the book pat fallback',()=>{
    for(const mode of ['balanced','playful']){
        const s=stage();s.mode(mode);
        overAmr(s,.15);overAmr(s,.82);
        assert.equal(s.pose(),'pat-right');
        s.tick(1350);
        overAmr(s,.82);overAmr(s,.15);
        assert.doesNotMatch(s.pose(),/^pat-/,'1500ms cooldown');
        s.tick(600);
        overAmr(s,.85);s.tick(400);overAmr(s,.25);
        assert.equal(s.pose(),'pat-left');
        s.tick(1450);assert.notEqual(s.pose(),'bashful','no second reaction to the same stroke');
        s.window.AmrArt.has=pose=>pose==='pat';
        s.tick(200);overAmr(s,.1);overAmr(s,.9);
        assert.equal(s.pose(),'pat');
        assert.equal(s.chats(),0);assert.equal(s.saved(),undefined);
    }
});

test('slow, short, changing-direction or off-head movement never pats Amr',()=>{
    for (const attempt of ['slow','short','reverse','mouth','leave','pressed','pen','different target']) {
        const s=stage();
        overAmr(s,.1);
        if(attempt==='reverse') {overAmr(s,.32);overAmr(s,.26);}
        if(attempt==='mouth') overAmr(s,.45,.35);
        if(attempt==='leave') s.figure.emit('pointerleave');
        if(attempt==='slow') s.tick(501);
        const props=attempt==='pressed'?{buttons:1}:attempt==='pen'?{pointerType:'pen'}:
            attempt==='different target'?{target:s.document.body}:{};
        overAmr(s,attempt==='short' ? .63 : .91,.16,props);
        assert.doesNotMatch(s.pose(),/^pat/,attempt);
    }
});

test('hover and strokes yield to tool props, quiet settings, scrolling and other input',()=>{
    for(const interrupt of ['tool','scroll','typing','touch','leave','cancel','key','professional','quiet','reduce','pressed','route','covered']){
        const s=stage();overAmr(s,.1);s.tick(280);
        if(interrupt==='tool'){
            s.window.AmrPose={current:{pose:'tool-roi'}};
            s.window.emit('amr-pose-change',{detail:{pose:'tool-roi'}});
        }
        if(interrupt==='reduce')s.reduce();
        if(['quiet','professional'].includes(interrupt))s.mode(interrupt);
        if(interrupt==='typing'){
            const field=s.node({matches:()=>true});s.document.activeElement=field;s.document.emit('focusin',{target:field});
        }
        if(interrupt==='touch'||interrupt==='pressed')
            s.document.emit('pointerdown',{target:s.document.body,pointerType:interrupt==='pressed'?'mouse':'touch',isPrimary:true,clientX:80,clientY:350});
        if(interrupt==='scroll')s.document.emit('scroll',{target:s.node()});
        if(interrupt==='leave'||interrupt==='cancel')s.figure.emit('pointer'+interrupt,{pointerId:3});
        if(interrupt==='key')s.document.emit('keydown',{key:'Tab'});
        if(interrupt==='route')s.window.emit('hashchange');
        if(interrupt==='covered')s.container.dataset.yielding='true';
        if(['tool','quiet','professional','reduce','typing','covered'].includes(interrupt))overAmr(s,.9);
        s.tick(1000);
        assert.doesNotMatch(s.pose(),/^(bashful|pat|listen)/,interrupt);
        if(interrupt==='tool')assert.equal(s.pose(),'tool-roi');
    }
});

test('the motion layer never starts its own late night scene',()=>{
    const s=stage();s.mode('playful');
    s.window.AmrPose={current:{pose:'time-night'}};
    s.tick(45001);assert.equal(s.pose(),'idle');
    s.tick(3551);assert.equal(s.pose(),'idle');
});

test('pointer gaze tracks sixteen directions with eight original fallback views and a steady boundary', () => {
    const s = stage();
    // Pin near the middle so all sixteen targets are on the screen.
    s.point('pointerdown',360,780); s.tick(30);
    s.point('pointermove',210,420); s.point('pointerup',210,420); s.tick(500);
    const box = s.box(), views = new Set();
    function look(sector) {
        const angle = sector * Math.PI / 8;
        s.document.emit('pointermove', {
            pointerType:'mouse', isPrimary:true,
            clientX:box.left + box.width / 2 + 150 * Math.sin(angle),
            clientY:box.top + box.height * .21 - 150 * Math.cos(angle)
        });
        s.tick(500);
        return ['x','y'].map(axis => Number(s.figure.style['--amr-eyes-' + axis] || 0));
    }
    for (let i = 0; i < 16; i++) {
        const [x,y] = look(i), angle = i * Math.PI / 8;
        const alignment = (x * Math.sin(angle) - y * Math.cos(angle)) / Math.hypot(x,y);
        assert.ok(alignment > .999, 'expected eyes toward sector ' + i);
        assert.match(s.pose(), /^gaze-(?:up|down|left|right|up-left|up-right|down-left|down-right)$/);
        views.add(s.pose());
    }
    assert.equal(views.size, 8);
    const up = look(0);
    assert.deepEqual(look(.56), up, 'small jitter across the boundary keeps the current direction');
    assert.notDeepEqual(look(.7), up);
});

test('Balanced touch takes over a reading glance without replacing the current pose', () => {
    const s = stage();
    s.window.emit('amr-reading-glance', {detail:{direction:1}}); s.tick(600);
    assert.ok(+s.figure.style['--amr-head-y'] > .4);
    s.document.emit('pointerdown', {pointerType:'touch',isPrimary:true,clientX:40,clientY:90});
    s.tick(500); // Past the original reading timeout, with the touch still active.
    assert.ok(+s.figure.style['--amr-head-y'] < -.4);
    assert.equal(s.pose(),'idle');
    s.tick(800);
    assert.equal(Math.abs(+s.figure.style['--amr-head-y']),0);
});

test('a fresh tap after scroll settles takes priority over the remaining reading cooldown', () => {
    const s = stage();
    s.document.emit('scroll', {target:s.node({scrollTop:100})});
    s.tick(220);
    assert.equal(s.container.dataset.scrolling,undefined);
    assert.ok(+s.figure.style['--amr-head-y'] > .3);
    s.document.emit('pointerdown', {pointerType:'touch',isPrimary:true,clientX:30,clientY:745});
    s.tick(200);
    assert.ok(+s.figure.style['--amr-head-x'] < -.4);
    assert.equal(s.pose(),'idle');
});

test('a reading tap takes over an active lean until release, then calibrated tilt resumes', async () => {
    for (const mode of ['balanced','playful']) {
        const s = stage(); s.mode(mode);
        s.button.emit('click',{isTrusted:true}); await flush();
        const tilt = gamma => s.window.emit('deviceorientation',{gamma,beta:0});
        const start = s.box();
        tilt(0); tilt(25); s.tick(250);
        assert.ok(+s.figure.style['--amr-tilt-x'] > .4);
        s.document.emit('pointerdown',{pointerType:'touch',isPrimary:true,clientX:30,clientY:745});
        tilt(24); s.tick(240);
        assert.equal(s.figure.style['--amr-tilt-x'],undefined);
        assert.ok(+s.figure.style['--amr-head-x'] < -.4);
        assert.notEqual(s.pose(),'balance-right');
        s.tick(950); tilt(-20); s.tick(250);
        assert.equal(s.figure.style['--amr-tilt-x'],undefined,'the reading finger is still down');
        assert.notEqual(s.pose(),'balance-left');
        s.document.emit('touchend',{touches:[]});
        s.tick(100); tilt(24);
        assert.equal(s.figure.style['--amr-tilt-x'],undefined);
        s.tick(300); tilt(-23);
        assert.ok(+s.figure.style['--amr-tilt-x'] < -.4);
        s.tick(350);
        assert.ok(+s.figure.style['--amr-head-x'] < -.4);
        assert.deepEqual(s.box(),start);
        assert.equal(s.chats(),0);
    }
});

test('touching a field or cancelling the touch leaves no stale tilt reaction', async () => {
    const s = stage(); s.mode('playful');
    s.button.emit('click',{isTrusted:true}); await flush();
    const tilt = gamma => s.window.emit('deviceorientation',{gamma,beta:0});
    const tap = target => s.document.emit('pointerdown',{target,pointerType:'touch',isPrimary:true,clientX:30,clientY:745});
    tilt(0); tilt(25); s.tick(260);
    const field = s.node({closest:q=>q.includes('input')?field:null,matches:q=>q.includes('input')});
    tap(field);
    assert.equal(s.figure.style['--amr-tilt-x'],undefined);
    assert.equal(s.pose(),'idle');
    s.document.activeElement = field;
    s.document.emit('focusin',{target:field});
    tilt(-22); s.tick(500);
    assert.equal(s.figure.style['--amr-tilt-x'],undefined);
    s.document.activeElement = s.document.body;
    tap(s.document.body); s.tick(120);
    s.document.emit('touchcancel');
    tilt(-22);
    assert.ok(+s.figure.style['--amr-tilt-x'] < -.4);
});

test('lifting a scrolling finger does not clear the reading glance or steal tilt later', async () => {
    const s = stage();
    s.button.emit('click',{isTrusted:true}); await flush();
    const tilt = gamma => s.window.emit('deviceorientation',{gamma,beta:0});
    tilt(0); tilt(20); s.tick(250);
    s.document.emit('pointerdown',{pointerType:'touch',isPrimary:true,clientX:30,clientY:130});
    s.tick(80);
    s.document.emit('scroll',{target:s.node({scrollTop:100})});
    s.tick(40); s.document.emit('touchend',{touches:[]});
    s.tick(360); tilt(20);
    assert.equal(s.figure.style['--amr-tilt-x'],undefined);
    assert.ok(+s.figure.style['--amr-head-y'] > .4);
    s.tick(120); tilt(-20); s.tick(680);
    assert.ok(+s.figure.style['--amr-head-x'] < -.4);
    assert.ok(+s.figure.style['--amr-tilt-x'] < 0);
});

test('a sampled tilt crossing neutral never leaves Amr balancing to the wrong side', async () => {
    const s = stage(); s.mode('playful');
    s.button.emit('click',{isTrusted:true}); await flush();
    const tilt = gamma => { s.window.emit('deviceorientation',{gamma,beta:0}); s.tick(250); };
    tilt(0); tilt(25);
    assert.equal(s.pose(),'balance-right');
    tilt(-8);
    assert.equal(s.pose(),'idle');
    assert.ok(+s.figure.style['--amr-tilt-x'] < 0);
    tilt(-25);
    assert.equal(s.pose(),'balance-left');
});

test('a touch on a hybrid tablet cancels the pending mouse turn', () => {
    const s = stage();
    s.document.emit('pointermove', {pointerType:'mouse',isPrimary:true,clientX:20,clientY:740});
    s.tick(80);
    s.document.emit('pointerdown', {pointerType:'touch',isPrimary:true,clientX:40,clientY:90});
    s.tick(500);
    assert.equal(s.pose(),'idle');
    assert.ok(+s.figure.style['--amr-head-y'] < -.4);
});

test('hover, tilt and swipe cannot compete with visible page controls, even in Playful', async () => {
    const s=stage();s.mode('playful');
    s.button.emit('click',{isTrusted:true});await flush();
    s.window.emit('deviceorientation',{gamma:0,beta:0});
    const card=s.node({isConnected:true,dataset:{toolId:'roi'},getClientRects:()=>[{}]});
    card.closest=q=>q.includes('directory-card')?card:null;
    s.document.emit('pointermove',{target:card,isPrimary:true,pointerType:'mouse',clientX:90,clientY:740});
    s.tick(50);s.container.dataset.yielding='true';
    s.tick(1000);assert.deepEqual(s.hovers,[]);
    s.document.emit('pointermove',{target:s.document.body,isPrimary:true,pointerType:'mouse',clientX:360,clientY:760});
    s.tick(3500);
    s.window.emit('deviceorientation',{gamma:65,beta:0});
    s.document.emit('pointerdown',{pointerType:'touch',isPrimary:true,clientX:180,clientY:770});
    s.tick(60);
    s.document.emit('touchmove',{touches:[{clientX:360,clientY:764}]});
    assert.equal(s.pose(),'idle');
    assert.equal(s.figure.style['--amr-tilt-x'],undefined);
});

test('a fast Balanced drag stays exactly at release, without flight or a landing sequence', () => {
    const s=stage();
    s.point('pointerdown',360,780); s.tick(16); s.point('pointermove',275,690);
    const drop=s.box();
    s.point('pointerup',275,690); s.figure.emit('click',{detail:1});
    const saved=s.saved();
    assert.ok(saved);
    for (const ms of [0,80,150,270,450,850,1300]) {
        s.tick(ms);
        assert.deepEqual(s.box(),drop);
        assert.deepEqual(s.saved(),saved);
        assert.equal(s.pose(),'idle');
        assert.equal(s.chats(),0);
    }
});

test('tap opens chat while head hold, body hold, cancelled drag and Playful throw do not', () => {
    const s = stage();
    s.mode('playful');
    const press = (y, ms) => {
        s.point('pointerdown',360,y); s.tick(ms); s.point('pointerup',360,y);
        s.figure.emit('click', {detail:1});
    };
    press(748,100); assert.equal(s.chats(),1);
    press(748,550); assert.equal(s.pose(),'pat');
    press(800,550); assert.equal(s.pose(),'high-five');
    s.point('pointerdown',360,780); s.tick(15); s.point('pointermove',280,740);
    s.point('pointercancel',280,740); assert.equal(s.saved(),undefined);
    s.point('pointerdown',360,780); s.tick(20); s.point('pointermove',150,650);
    const drop = s.box();
    s.point('pointerup',150,650); s.figure.emit('click', {detail:1});
    assert.equal(s.pose(),'fly-left');
    s.tick(120);
    assert.ok(s.box().left < drop.left && s.box().top < drop.top);
    s.tick(350); assert.equal(s.pose(),'land');
    assert.equal(s.saved().x,0); assert.equal(s.saved().y,1);
    s.tick(760); assert.equal(s.pose(),'x108','acknowledge the first matching corner');
    assert.equal(s.chats(),1);
    s.mode('quiet'); press(748,550); assert.equal(s.chats(),2);
    s.point('pointerdown',360,780); s.tick(10); s.point('pointermove',-300,-500);
    s.point('pointerup',-300,-500); assert.equal(s.pose(),'idle');
    assert.equal(s.saved().x,0); assert.equal(s.saved().y,0);
    s.point('pointerdown',25,35); s.point('pointerup',25,35);
    s.tick(400); assert.equal(s.chats(),3, 'a touch tap still opens chat after a missing compatibility click');
    s.figure.emit('click', {detail:1}); assert.equal(s.chats(),3, 'a delayed click cannot open chat a second time');
});

test('Playful tilt needs a trusted opt-in, shake needs reversals, quiet mode and reduced motion stop reactions', async () => {
    const s = stage();
    s.mode('playful');
    const tilt = (gamma,beta) => s.window.emit('deviceorientation',{gamma,beta});
    const peak = x => { s.tick(90); s.window.emit('devicemotion',{acceleration:{x,y:0,z:0}}); };
    s.button.emit('click',{isTrusted:false}); await flush();
    tilt(0,35); tilt(28,35); assert.equal(s.pose(),'idle');
    s.button.emit('click',{isTrusted:true}); await flush();
    tilt(0,35); tilt(28,35); assert.equal(s.pose(),'balance-right');
    s.tick(200); tilt(-24,35); assert.equal(s.pose(),'balance-left');
    s.tick(200); tilt(0,10); assert.equal(s.pose(),'lean-in');
    s.tick(200); tilt(0,35); assert.equal(s.pose(),'recover');
    peak(18); peak(20); peak(16); assert.notEqual(s.pose(),'dizzy');
    peak(-18); peak(18); assert.equal(s.pose(),'dizzy');
    s.mode('quiet'); tilt(0,15); tilt(25,15); s.tick(320);
    assert.equal(s.pose(),'idle');
    s.mode('balanced'); s.window.emit('orientationchange'); assert.equal(s.pose(),'idle');
    s.reduce(); tilt(0,10); tilt(-26,10); s.tick(400);
    assert.equal(s.pose(),'idle');
    assert.equal(s.figure.style['--amr-head-x'],undefined);
});

test('a brief face-down pause is remembered even if the phone sends no samples until it returns',async()=>{
    const s=stage();
    s.mode('playful');
    s.button.emit('click',{isTrusted:true});await flush();
    const tilt=beta=>s.window.emit('deviceorientation',{gamma:0,beta});
    tilt(0);s.tick(200);tilt(165);s.tick(610);tilt(0);
    assert.equal(s.pose(),'peek');
    s.tick(1700);
    tilt(0);s.tick(12500);tilt(32);
    assert.equal(s.pose(),'curious-return');
});

test('gyro arcs use distinct registrations, grounded feet and one quiet response per turn',async()=>{
    for (const [axis,rate,key] of [['alpha',90,'turn-left'],['alpha',-90,'turn-right'],
        ['gamma',90,'sweep-right'],['gamma',-90,'sweep-left'],['beta',90,'pitch-forward'],
        ['beta',-90,'pitch-back'],['alpha',180,'twist']]) {
        const s=stage(null,{gyro:true});
        const send=v=>{for(let i=0;i<22;i++) {
            s.window.emit('devicemotion',{rotationRate:{[axis]:v}});s.tick(24);
        }};
        const name='gyro-'+key;
        send(rate);assert.notEqual(s.pose(),name);
        s.mode('balanced');s.button.emit('click',{isTrusted:true});await flush();
        const box=s.box();
        send(5);assert.notEqual(s.pose(),name);
        send(rate);assert.equal(s.pose(),name);
        const art=s.window.AmrGyroArt, track=art.tracks[name];
        assert.equal(track.frames.length,track.timing.length);
        assert.ok(track.frames.includes(track.still));
        assert.ok(readFileSync(join(root,'assets/companion',track.file+'.webp')).length);
        const m=art.motion(name,3,.51);
        assert.ok(m.knees>0 && m.heel>0 && m.heel<.09 && Math.abs(m.palms)<.2);
        assert.ok(Math.abs(m.gazeX)+Math.abs(m.gazeY)>0);
        assert.equal(art.motion(name,0,0).heel,0);
        send(-rate);assert.equal(s.pose(),name);
        assert.deepEqual(s.box(),box);
        s.document.emit('scroll');assert.notEqual(s.pose(),name);
        s.reduce();send(rate);assert.notEqual(s.pose(),name);
    }
});

test('ordinary diagonals move both eyes, head and full body before any prop, then coast to rest',()=>{
    const host={},window={};
    for (const name of ['amr-gyro.js','amr-gyro-art.js','amr-skeleton.js'])
        runInNewContext(readFileSync(join(root,'js/mascot',name),'utf8'),{window,atob});
    const gyro=window.AmrGyro.createGyro(),art=window.AmrGyroArt,rig=window.AmrSkeleton;
    art.connect(host,gyro);
    for (const sign of [1,-1]) {
        gyro.reset();
        let motion;
        for(let t=0;t<=360;t+=20) {
            assert.equal(gyro.sample({alpha:-48*sign,beta:53*sign,gamma:59*sign},t),null);
            motion=art.follow(host,t);
            if(t===120) {
                assert.ok(sign*motion.gazeX>sign*motion.neckX);
                assert.ok(sign*motion.gazeY>sign*motion.neckY);
                assert.ok(sign*motion.arm>sign*motion.hand);
            }
        }
        for(const key of ['neckX','neckY','roll','chest','hand','weight'])
            assert.ok(motion[key]*sign>.35,key);
        for(const key of ['smile','knees','palms','spread']) assert.ok(motion[key]>0,key);
        assert.equal(motion.heel,0,'ordinary motion keeps both feet planted');
        for(const file of ['life/reading','amr-motion-eyes-up']) {
            const bound=rig.bind({file,index:0});
            const pose=rig.sample(bound,0,1,motion.neckX,motion.neckY,null,null,0,motion.chest,0,
                {angle:motion.turn,dip:motion.dip},null,motion);
            assert.ok(pose.flat().every(Number.isFinite));
            for(const boot of [11,19]) assert.deepEqual([...pose[boot]],[1,0,0,0]);
        }
        assert.equal(gyro.read(750).y,gyro.read(360).y);
        assert.ok(Math.abs(gyro.read(1300).y)<.15);
        assert.equal(art.follow(host,2300),undefined);
    }
    art.connect(host,null);
    assert.equal(art.follow(host,360),undefined);
});

test('gyro gestures omit exaggerated faces and keep both eyes inside the rigid portrait at diagonal limits',()=>{
    const window={};
    for (const name of ['amr-gyro-art.js','amr-skeleton.js'])
        runInNewContext(readFileSync(join(root,'js/mascot',name),'utf8'),{window,atob});
    const art=window.AmrGyroArt,rig=window.AmrSkeleton;
    const avoid={'amr-motion-attention':'13','amr-motion-eyes-down':'3',
        'amr-motion-eyes-up':'23','amr-motion-startle':'1'};
    for (const {file,frames} of Object.values(art.tracks)) {
        for (const k of frames) assert.ok(!avoid[file]?.includes(k),file+' #'+k);
    }
    const distance=([x,y],[u,v])=>Math.hypot(x-u,y-v);
    for (const [file,index] of [['scenes/time-night',3],['life/reading',0],['amr-motion-idle',0]]) {
        const bound=rig.bind({file,index});
        for(const x of [-1,1]) for(const y of [-1,1]) for(const z of [-1,1]) {
            const host={};
            art.connect(host,{read:()=>({x,y,z,vx:0,vy:0,vz:0})});
            let m;
            for(let t=0;t<900;t+=40)m=art.follow(host,t);
            const pose=rig.sample(bound,0,1,m.neckX,m.neckY,null,null,0,m.chest,0,
                {angle:m.turn,dip:m.dip},null,m);
            assert.ok(m.knees<=3.8 && m.heel===0);
            const jointX=([a,b,c],[u,v])=>a*u-b*v+c;
            const [k1,k2]=bound.p.slice(9,11);
            const stance=jointX(pose[10],k1)-jointX(pose[18],k2);
            assert.ok(Math.abs(stance-(k1[0]-k2[0]))<4,'preserve the drawn knee spacing');
            const [a,b,c,d]=pose[3];
            const move=([u,v])=>[a*u-b*v+c,b*u+a*v+d];
            const [left,right]=bound.detail.eyes.map(eye=>eye.iris);
            assert.ok(Math.abs(distance(move(left),move(right))-distance(left,right))<1e-6);
            for(const [u,v] of [left,right,...bound.detail.eyes.map(eye=>eye.brow)]) {
                const [U,V]=move([u,v]);
                assert.ok(Math.abs(U-u)<7 && Math.abs(V-v)<7,'avoid local mesh clipping');
            }
        }
    }
});

test('rotation follows the screen axes and rejects a lone spike or a stale half-turn',()=>{
    const s=stage(null,{gyro:true}), gyro=s.window.AmrGyro.createGyro();
    const send=(t,v)=>gyro.sample({beta:v},t,90);
    assert.equal(send(0,99),null);assert.equal(send(30,990),null);
    for (const t of [60,90,120,450,480,510,540,570,600]) assert.equal(send(t,99),null);
    for(let t=630;t<870;t+=30) assert.equal(send(t,99),null);
    assert.equal(send(870,99),'sweep-right');
    assert.ok(gyro.active(900));assert.ok(!gyro.active(1500));
    gyro.reset();assert.equal(gyro.vector.x,0);
});

test('both modes need explicit permission before Amr responds to a sustained twist, even when no acceleration is available',async()=>{
    for (const mode of ['balanced','playful']) {
        const s=stage();s.mode(mode);
        const twist=()=>{for(let i=0;i<6;i++){
            s.window.emit('devicemotion',{rotationRate:{alpha:320}});s.tick(40);
        }};
        twist();assert.notEqual(s.pose(),'spin');
        s.button.emit('click',{isTrusted:true});await flush();
        twist();assert.equal(s.pose(),'spin');
    }
});

async function phoneStage(mode='playful') {
    const s=stage();
    const paint=s.window.AmrArt.paint;
    s.window.AmrArt.paint=(el,pose,ready)=>{paint(el,pose);ready?.();};
    s.mode(mode);
    s.button.emit('click',{isTrusted:true});await flush();
    s.tilt=(beta,gamma=0)=>s.window.emit('deviceorientation',{gamma,beta});
    s.jolt=(z)=>s.window.emit('devicemotion',{acceleration:{x:0,y:0,z}});
    s.gravity=(z)=>s.window.emit('devicemotion',{accelerationIncludingGravity:{x:0,y:0,z}});
    return s;
}

test('Playful waits for a single knock, rejects gravity and lets a real shake win',async()=>{
    const s=await phoneStage();
    s.window.AmrCharacter={motion:pose=>'light-'+pose};
    const paint=s.window.AmrArt.paint;
    s.window.AmrArt.paint=(el,pose,ready)=>{paint(el,pose);ready?.();};
    s.tilt(45);
    s.gravity(20);s.tick(500);assert.equal(s.pose(),'idle');
    s.jolt(19);s.tick(449);assert.equal(s.pose(),'idle');
    s.tick(1);assert.equal(s.pose(),'light-startle');
    s.tick(1200);s.jolt(21);s.tick(500);assert.equal(s.pose(),'idle','restraint');
    s.tick(5200);s.jolt(19);s.tick(140);s.jolt(20);s.tick(600);assert.equal(s.pose(),'idle','repeated impacts');
    s.jolt(19);s.tick(140);s.jolt(-19);s.tick(140);s.jolt(21);
    assert.equal(s.pose(),'dizzy','the full renderer also plays dizzy');
    s.tick(2100);assert.equal(s.pose(),'idle','no late knock');
});

test('a diagonal shake supersedes a tilt startle only after two reversals on the same axis',async()=>{
    const s=await phoneStage();
    const peak=(x,y,z=0)=>{s.tick(95);s.window.emit('devicemotion',{acceleration:{x,y,z}});};
    s.tilt(0);s.tilt(41);assert.equal(s.pose(),'startle');
    peak(21,3);peak(-14,18);peak(4,-22);
    assert.equal(s.pose(),'startle','different axes cannot complete each other');
    peak(19,4,-24);
    assert.equal(s.pose(),'dizzy','the x reversals survive y and z becoming dominant');
    s.tick(1600);s.tilt(42);
    assert.doesNotMatch(s.pose(),/startle|dizzy/,'the same tilt does not restart a surprise');
    peak(21,0);peak(-19,0);peak(18,0);
    assert.notEqual(s.pose(),'dizzy','the shake cooldown still applies');
});

test('a real pickup interrupts an idle pastime or incidental knock without playing twice',async()=>{
    for (const prior of ['pastime','knock']) {
        const s=await phoneStage();
        const paint=s.window.AmrArt.paint,seen=[];
        s.window.AmrArt.paint=(el,pose,ready)=>{seen.push(pose);paint(el,pose);ready?.();};
        s.tilt(0);s.tick(12100);
        if (prior==='pastime') {
            s.window.emit('amr-life-play',{detail:{pose:'turn-page',duration:2600}});
            assert.equal(s.pose(),'turn-page');
        } else {
            s.jolt(20);s.tick(500);assert.equal(s.pose(),'startle');
        }
        s.tilt(12);assert.equal(s.pose(),'curious-return');
        s.tick(500);s.tilt(44);s.tick(1500);s.tilt(52);
        assert.equal(seen.filter(p=>p==='curious-return').length,1);
        assert.doesNotMatch(s.pose(),/startle|curious-return/);
    }
});

test('inversion holds only after 400ms in screen coordinates, then releases without a jump',async()=>{
    for (const [angle,beta,gamma] of [[0,-80,0],[90,0,80],[270,0,-80]]) {
        const s=await phoneStage(), home=s.box();
        s.window.orientation=angle;s.window.emit('orientationchange');
        s.tilt(0);
        s.tilt(beta,gamma);s.tick(399);assert.equal(s.pose(),'look-around');
        s.tilt(0);s.tick(502);assert.equal(s.pose(),'idle');
        s.tilt(beta,gamma);s.tick(400);assert.equal(s.pose(),'fall');
        s.tick(1200);assert.equal(s.pose(),'fall');assert.deepEqual(s.box(),home);
        s.tilt(0);assert.equal(s.pose(),'recover');
        s.tick(1100);assert.equal(s.pose(),'idle');
    }
});

test('a regular landscape turn stays calm and an upside-down handset survives a retained landscape angle',async()=>{
    for (const [angle,gamma] of [[90,-82],[270,82]]) {
        const s=await phoneStage();
        s.tilt(70);s.window.orientation=angle;s.window.emit('orientationchange');
        s.tilt(0,gamma);s.tick(700);assert.equal(s.pose(),'look-around');
        s.tilt(-82,0);s.tick(401);assert.equal(s.pose(),'fall');
        s.tilt(0,gamma);assert.equal(s.pose(),'recover');
        s.tick(1300);s.tilt(0,gamma);assert.equal(s.pose(),'idle');
    }
});

test('reverse portrait auto-rotation still recognizes which end of the handset is up',async()=>{
    const s=await phoneStage();
    s.window.orientation=180;s.window.emit('orientationchange');
    s.tilt(-82);s.tick(410);assert.equal(s.pose(),'fall');
    s.tilt(82);assert.equal(s.pose(),'recover');
    s.tick(1200);s.tilt(82);s.tick(410);
    assert.doesNotMatch(s.pose(),/startle|fall/);
});

test('turning back from inversion or a face-down pause cannot startle again on the same turn',async()=>{
    for (const [beta,pose] of [[-84,'recover'],[165,'peek']]) {
        const s=await phoneStage();
        s.tilt(0);s.tilt(beta);s.tick(620);s.tilt(65);
        assert.equal(s.pose(),pose);
        s.tick(1720);s.tilt(68);
        assert.doesNotMatch(s.pose(),/startle/);
        s.tilt(0);s.tick(750);s.tilt(53);
        assert.equal(s.pose(),'startle','a new tilt is still noticed after returning to neutral');
    }
});

test('lifting a rested phone to read after a touch does not startle or keep looking down', async () => {
    for (const tapFirst of [false,true]) {
        const s=await phoneStage(), seen=[];
        const paint=s.window.AmrArt.paint;
        s.window.AmrArt.paint=(el,pose,ready)=>{seen.push(pose);paint(el,pose,ready);};
        s.tilt(0);s.tick(12300);
        if (tapFirst) {
            s.document.emit('pointerdown',{pointerType:'touch',isPrimary:true,clientX:30,clientY:130});
            s.document.emit('pointercancel');s.tick(800);
        }
        // The tabletop angle should no longer mean straight ahead after pickup.
        for(const beta of [12,24,44,54,60,65]){s.tilt(beta);s.tick(350);}
        s.tick(1400);s.tilt(65);s.tick(300);
        assert.equal(seen.some(p=>/startle|gaze-down/.test(p)),false,seen.join(','));
        if (!tapFirst) assert.equal(seen.filter(p=>p==='curious-return').length,1);
        for(const y of [100,400,270]) {
            s.document.emit('scroll',{target:s.node({scrollTop:y})});
            s.tick(1050);s.tilt(65);s.tick(300);
            assert.doesNotMatch(s.pose(),/startle|gaze-down/);
            assert.ok(Math.abs(Number(s.figure.style['--amr-head-y']||0)) < .1);
        }
        for (const sign of [-1,1]) {
            s.tilt(65,sign*38);s.tick(280);
            assert.ok(sign*Number(s.figure.style['--amr-tilt-x'])>.45,'side tilt still works');
            s.tilt(65);s.tick(850);
        }
        s.tilt(43);s.tick(350);
        assert.equal(s.pose(),'lean-in','a deliberate forward tilt still works');
        for(const beta of [32,24,11,2,0]){s.tilt(beta);s.tick(300);}
        assert.equal(seen.some(p=>p.includes('startle')),false,'return to table');
    }
});

test('a resting phone can switch from gravity to orientation on pickup and still read both sides',async()=>{
    const s=await phoneStage();
    s.gravity(9.8);s.tick(12500);
    s.document.emit('scroll',{target:s.node({scrollTop:70})});s.tick(1150);
    for (const [beta,gamma] of [[0,1],[3,18],[24,17],[44,1],[55,-14],[62,-6],[64,0]]) {
        s.tilt(beta,gamma);s.tick(210);
        assert.doesNotMatch(s.pose(),/startle|gaze-down/);
    }
    s.tick(3000);
    s.tilt(63,0);s.tick(450);
    assert.doesNotMatch(s.pose(),/startle|gaze-down/);
    for(const sign of [1,-1]) {
        s.tilt(63,40*sign);s.tick(260);
        assert.ok(sign*Number(s.figure.style['--amr-tilt-x'])>.5);
    }
    s.window.emit('pagehide');s.window.emit('pageshow');
    s.tilt(0);s.tilt(40);
    assert.equal(s.pose(),'startle','an old lift never applies to a new session');
});

test('a second pickup immediately after setting the phone flat remains calm',async()=>{
    const s=await phoneStage();
    s.tilt(0);s.tick(12500);
    s.document.emit('scroll',{target:s.node({scrollTop:420})});s.tick(1500);
    for (const pitch of [10,45,67,62,64,39,7,0,-2,33,74,76,61,61]) {
        s.tilt(pitch);s.tick(250);
        assert.doesNotMatch(s.pose(),/startle|gaze-down/);
    }
    s.tick(3200);s.tilt(61);s.tick(300);
    assert.equal(s.pose(),'idle');
    for(const sign of [-1,1]) {
        s.tilt(61,sign*40);s.tick(320);
        assert.ok(sign*Number(s.figure.style['--amr-tilt-x'])>.5);
    }
});

test('setting a phone down after a pickup never flashes through passing poses',async()=>{
    const s=await phoneStage(), seen=[];
    const paint=s.window.AmrArt.paint;
    s.window.AmrArt.paint=(el,pose,ready)=>{seen.push(pose);paint(el,pose,ready);};
    s.tilt(0);s.tick(12500);s.tilt(60);s.tick(3400);
    seen.length=0;
    for(const [pitch,side] of [[48,3],[41,-7],[28,9],[17,-8],[4,16],[0,0]]) {
        s.tilt(pitch,side);s.tick(180);
    }
    s.tick(600);
    assert.deepEqual(seen.filter(p=>/gaze-|lean-in|balance-|startle/.test(p)),[]);
    s.tilt(60);s.tick(2800);
    s.tilt(60,-41);s.tick(150);
    assert.ok(+s.figure.style['--amr-tilt-x']<-.4,'the joints follow immediately');
    s.tick(200);
    assert.equal(s.pose(),'balance-left','a held tilt can still change poses');
    s.tilt(60);s.tick(750);
    s.tilt(60,41);s.tick(100);
    s.document.emit('scroll',{target:s.node({scrollTop:90})});s.tick(800);
    assert.notEqual(s.pose(),'balance-right','scroll cancels the pending pose');
});

test('a real flat rest establishes the pickup angle even if tilt started upright',async()=>{
    const s=await phoneStage();
    s.tilt(72);s.tilt(0);s.tick(12500);
    s.tilt(14);s.tick(350);s.tilt(69);s.tick(3800);
    s.tilt(0);s.tick(440);
    assert.doesNotMatch(s.pose(),/gaze-|startle|lean-in/);
    s.tilt(65);s.tick(620);
    assert.doesNotMatch(s.pose(),/gaze-|startle|lean-in/);
});

test('pickup waits for the screen to face the reader, then waves and acknowledges a second lift',async()=>{
    const s=await phoneStage(), seen=[];
    const paint=s.window.AmrArt.paint;
    s.window.AmrArt.paint=(el,pose,ready)=>{seen.push(pose);paint(el,pose,ready);};
    s.tilt(0);s.tick(12500);s.tilt(14);s.tick(1400);
    assert.equal(seen.includes('pickup-wave'),false,'too low to see a greeting');
    s.tilt(64);s.tick(550);
    assert.equal(s.pose(),'pickup-wave');
    s.tick(1300);s.tilt(61);assert.equal(s.pose(),'pickup-wave');
    s.tick(1600);s.tilt(0);s.tick(850);
    s.tilt(66);s.tick(520);
    assert.equal(s.pose(),'pickup-book');
    s.tick(1200);s.tilt(68);assert.equal(s.pose(),'pickup-book');
    s.tick(2000);s.tilt(69);
    assert.deepEqual(seen.filter(p=>p.startsWith('pickup-')),['pickup-wave','pickup-book']);
    assert.equal(s.chats(),0);
});

test('an interrupted lift cannot leave a pending phone greeting',async()=>{
    for(const stop of ['touch','down','hide','mode','scroll']) {
        const s=await phoneStage(),seen=[];
        const paint=s.window.AmrArt.paint;
        s.window.AmrArt.paint=(el,pose,ready)=>{seen.push(pose);paint(el,pose,ready);};
        s.tilt(0);s.tick(12500);s.tilt(61);s.tick(180);
        if(stop==='touch') s.document.emit('pointerdown',{pointerType:'touch',isPrimary:true,clientX:30,clientY:130});
        if(stop==='down') s.tilt(0);
        if(stop==='hide') s.window.emit('pagehide');
        if(stop==='mode') s.mode('quiet');
        if(stop==='scroll') s.document.emit('scroll',{target:s.node({scrollTop:90})});
        s.tick(2000);
        assert.equal(seen.some(p=>p.startsWith('pickup-')),false,stop);
    }
});

test('flat Playful phone rests after 12s without further samples, then a pickup wakes it once',async()=>{
    const s=await phoneStage(), rests=[];
    s.window.addEventListener('amr-phone-rest',e=>rests.push(e.detail.resting));
    s.tilt(0);s.tick(11999);assert.deepEqual(rests,[]);
    s.tick(1);s.tilt(1);assert.deepEqual(rests,[true]);
    s.tilt(28);assert.deepEqual(rests,[true,false]);assert.equal(s.pose(),'curious-return');
    s.tick(1800);s.tilt(0);s.tick(12000);s.mode('quiet');
    assert.deepEqual(rests,[true,false,true,false]);assert.equal(s.pose(),'idle');
});

test('pending phone reactions cannot follow a reader into another task, scroll, field or hidden page',async()=>{
    for (const stop of ['task','field','scroll','hidden','reduce','toggle','balanced']) {
        const s=await phoneStage(), rests=[];
        s.window.addEventListener('amr-phone-rest',e=>rests.push(e.detail.resting));
        s.tilt(0);s.jolt(21);s.tick(150);
        if (stop==='task') s.window.emit('amr-task-changing');
        if (stop==='field') s.document.emit('focusin',{target:s.node({matches:()=>true})});
        if (stop==='scroll') s.document.emit('scroll',{target:s.node()});
        if (stop==='hidden') {
            s.document.hidden=true;s.document.emit('visibilitychange');
            s.document.hidden=false;s.document.emit('visibilitychange');
        }
        if (stop==='reduce') s.reduce();
        if (stop==='toggle') s.button.emit('click',{isTrusted:true});
        if (stop==='balanced') s.mode('balanced');
        s.tick(600);assert.equal(s.pose(),'idle',stop);
        s.tick(12000);assert.deepEqual(rests,[],stop);
    }
});

test('brief low gravity is ignored and landing cannot leave the next shake locked out',async()=>{
    for (const missed of [false,true]) {
        const s=await phoneStage();
        s.tilt(45);s.gravity(9.8);s.gravity(.1);s.tick(110);s.gravity(.1);
        assert.equal(s.pose(),'idle');s.tick(12);s.gravity(.2);
        assert.equal(s.pose(),'fly-right');
        if (!missed) s.gravity(28);
        else s.tick(2010);
        assert.equal(s.pose(),'land');
        s.tick(1400);assert.equal(s.pose(),'idle');
        s.jolt(21);s.tick(120);s.jolt(-19);s.tick(130);s.jolt(19);
        assert.equal(s.pose(),'dizzy');
    }
});

test('rotating with tilt plays one look-around in place and repeated turns stay calm',async()=>{
    for (const mode of ['balanced','playful']) {
        const s=await phoneStage(mode),box=s.box();
        s.window.orientation=90;s.window.emit('orientationchange');s.tick(250);
        assert.equal(s.pose(),'look-around');
        assert.equal(Number(s.figure.style['--amr-shoulders-x']||0),0);
        assert.deepEqual(s.box(),box);
        s.tick(1100);assert.equal(Number(s.figure.style['--amr-head-x']||0),0);
        assert.equal(s.pose(),'idle');
        s.window.orientation=0;s.window.emit('orientationchange');s.tick(250);
        assert.equal(s.pose(),'idle');assert.deepEqual(s.box(),box);
    }
});

test('a steep sideways tilt skids in place once, rests and yields to a deliberate shake',async()=>{
    for(const [direction,sign] of [['left',-1],['right',1]]) {
        const s=await phoneStage(),box=s.box();
        s.tilt(0);s.tilt(0,22*sign);assert.equal(s.pose(),'balance-'+direction);
        s.tilt(0,42*sign);assert.equal(s.pose(),'skid-'+direction);
        assert.equal(s.figure.style['--amr-tilt-x'],undefined);
        assert.deepEqual(s.box(),box);
        s.tick(2700);s.tilt(0,43*sign);assert.equal(s.pose(),'idle');
        s.tilt(0);s.tick(200);s.tilt(0,40*sign);assert.equal(s.pose(),'balance-'+direction);
        s.tilt(0);s.tick(1500);s.tilt(0,41*sign);assert.equal(s.pose(),'skid-'+direction);
        for (const z of [18,-19,18]) {s.tick(75);s.jolt(z);}
        assert.equal(s.pose(),'dizzy');assert.deepEqual(s.box(),box);
    }
});

test('a gentle screen-up steering arc can cross north without a gyro spike',async()=>{
    for (const [mode,beta,pace,expect] of [['playful',0,55,true],['balanced',0,55,true],['professional',0,55,false],['playful',68,55,false],['playful',0,130,false]]) {
        const s=await phoneStage(mode);
        for (const alpha of [330,340,350,0,10,20,30]) {
            s.window.emit('deviceorientation',{alpha,gamma:0,beta});s.tick(pace);
        }
        assert.equal(s.pose()==='spin',expect);
        s.tick(1600);
        for(const alpha of [20,35,170,10,25,15,25,10,20,30]){
            s.window.emit('deviceorientation',{alpha,gamma:0,beta});s.tick(40);
        }
        assert.notEqual(s.pose(),'spin');
    }
});
test('a fast return to portrait lets the first look-around finish',async()=>{
    const s=await phoneStage();
    s.window.orientation=90;s.window.emit('orientationchange');s.tick(450);
    s.window.orientation=0;s.window.emit('orientationchange');s.tick(170);
    assert.equal(s.pose(),'look-around');
    s.tick(350);assert.equal(s.pose(),'idle');
});
test('a deliberate twist can interrupt the skid and finish across a screen turn',async()=>{
    const s=await phoneStage(),box=s.box();
    s.tilt(0);s.tilt(0,43);
    for (let i=0;i<6;i++) {
        s.window.emit('devicemotion',{rotationRate:{alpha:320}});s.tick(40);
    }
    assert.equal(s.pose(),'spin');
    s.window.orientation=90;s.window.emit('orientationchange');s.tilt(0,-82);
    s.tick(500);assert.equal(s.pose(),'spin');assert.deepEqual(s.box(),box);
    s.tick(1000);assert.equal(s.pose(),'idle');
});

test('desktop editor glance follows geometry, reads no text and keeps the tool and shoulders still',()=>{
    for (const condition of ['desktop','phone','private','covered','elsewhere','quiet','reduce','balanced']) {
        const s=stage(null,{maxTouchPoints:condition==='phone'?1:0});
        s.mode(['balanced','quiet'].includes(condition)?condition:'playful');
        if (condition==='reduce') s.reduce();
        if (condition==='covered') s.container.dataset.yielding='true';
        const pose='tool-dataswamp';
        s.window.AmrPose={current:{pose}};
        s.window.emit('amr-pose-change',{detail:{pose}});
        const target=s.node({
            closest:q=>q==='#app-content'&&condition!=='elsewhere'?s.document.body:null,
            matches:q=>q.includes('input')&&(condition!=='private'||!q.includes('type=search')),
            getClientRects:()=>[{}],
            getBoundingClientRect:()=>({top:88,bottom:118,left:10,right:150,width:140,height:30})
        });
        Object.defineProperty(target,'value',{get(){throw Error('text must stay private');}});
        s.document.activeElement=target;
        s.document.emit('focusin',{target});s.tick(260);
        const watching=()=>Math.abs(Number(s.figure.style['--amr-head-y']||0))>.2;
        assert.equal(watching(),condition==='desktop',condition);
        s.tick(1220);
        if (condition==='covered') s.container.dataset.yielding='true';
        s.document.emit('input',{target});s.tick(1690);
        assert.equal(watching(),condition==='desktop',condition);
        assert.equal(Number(s.figure.style['--amr-shoulders-y']||0),0);
        assert.equal(s.pose(),pose);
        s.document.emit('focusout',{target});s.tick(600);assert.equal(watching(),false);
    }
});

test('tool props survive large tilts, shakes, inversion and low gravity in every active style', async () => {
    for (const mode of ['balanced','professional','playful']) {
        const s=stage();
        s.mode(mode);
        const pose='tool-dataswamp';
        s.window.AmrPose={current:{pose}};
        s.window.emit('amr-pose-change',{detail:{pose}});
        s.button.emit('click',{isTrusted:true});await flush();
        const tilt=(gamma,beta=0)=>{
            s.tick(220);s.window.emit('deviceorientation',{gamma,beta});assert.equal(s.pose(),pose);
        };
        tilt(0);tilt(18);
        assert.ok(+s.figure.style['--amr-tilt-x']>0);
        tilt(-18);tilt(0);tilt(55);tilt(0,165);tilt(0);
        for(const x of [19,-19,19]) {
            s.tick(90);s.window.emit('devicemotion',{acceleration:{x,y:0,z:0}});
            assert.equal(s.pose(),pose);
        }
        for (const z of [9,0,0,9]) {
            s.tick(110);s.window.emit('devicemotion',{accelerationIncludingGravity:{x:0,y:0,z}});
            assert.equal(s.pose(),pose);
        }
    }
});

test('scrolling settles active tilt without a belated recovery or loss of calibration', async () => {
    for(const mode of ['balanced','professional','playful']) {
        const s=stage();s.mode(mode);
        s.button.emit('click',{isTrusted:true});await flush();
        const turn=gamma=>s.window.emit('deviceorientation',{gamma,beta:0});
        turn(0);turn(22);s.tick(300);
        assert.ok(+s.figure.style['--amr-tilt-x']>0);
        assert.ok(+s.figure.style['--amr-head-x']>0);
        for(let i=0;i<12;i++) {
            s.document.emit('scroll',{target:s.node()});
            turn(i%2 ? 24 : -24);
            s.tick(50);
            assert.equal(s.figure.style['--amr-tilt-x'],undefined);
            assert.equal(s.pose(),'idle');
        }
        assert.equal(+s.figure.style['--amr-head-x'],0);
        s.tick(600);turn(0);
        assert.equal(s.pose(),'idle');
        turn(-22);
        assert.ok(+s.figure.style['--amr-tilt-x']<0);
    }
});

test('a hold on Amr across the settling deadline cannot latch a lean', async () => {
    for (const mode of ['balanced','playful']) {
        const s = stage(); s.mode(mode);
        s.button.emit('click',{isTrusted:true}); await flush();
        const tilt = gamma => s.window.emit('deviceorientation',{gamma,beta:0});
        tilt(0); tilt(18); s.tick(2300);
        const held = s.figure.style['--amr-tilt-x'];
        s.point('pointerdown',360,748); s.tick(650);
        assert.equal(s.figure.style['--amr-tilt-x'],held,'still during a press');
        s.point('pointerup',360,748); s.tick(800);
        assert.equal(s.figure.style['--amr-tilt-x'],undefined,'settle even without a new sample');
        for (let i=0;i<12;i++) { s.tick(500); tilt(18); }
        assert.equal(s.figure.style['--amr-tilt-x'],undefined,mode);
        assert.equal(+s.figure.style['--amr-head-x'],0,mode);
        tilt(-19); s.tick(300);
        assert.ok(+s.figure.style['--amr-tilt-x'] < -.4);
    }
});

test('settled phone posture releases the lean and ignores jitter until a deliberate tilt',async()=>{
    for(const mode of ['balanced','professional','playful']){
        const s=stage();s.mode(mode);
        s.button.emit('click',{isTrusted:true});await flush();
        const turn=gamma=>s.window.emit('deviceorientation',{gamma,beta:0});
        turn(0);turn(-20);s.tick(340);
        assert.ok(+s.figure.style['--amr-tilt-x'] < 0);
        for(let i=0;i<50;i++){turn(i%2 ? -21 : -19);s.tick(85)}
        assert.equal(s.figure.style['--amr-tilt-x'],undefined);
        assert.equal(+s.figure.style['--amr-head-x'],0);
        assert.equal(s.pose(),'idle');
        turn(18);s.tick(220);
        assert.ok(+s.figure.style['--amr-tilt-x'] > 0);
        s.tick(3600); // Some browsers stop sending readings at rest.
        assert.equal(s.figure.style['--amr-tilt-x'],undefined);
        turn(0);turn(-16);s.tick(220);
        assert.ok(+s.figure.style['--amr-tilt-x'] < 0);
    }
});

test('calibrated tilt regains control after reading and survives the old glance timeout', async () => {
    const s = stage();
    s.button.emit('click',{isTrusted:true}); await flush();
    const turn = gamma => s.window.emit('deviceorientation',{gamma,beta:0});
    turn(0); turn(22); s.tick(300);
    s.document.emit('scroll',{target:s.node()});
    s.window.emit('amr-reading-glance',{detail:{direction:1}}); s.tick(500);
    assert.ok(+s.figure.style['--amr-head-y'] > .4);
    turn(-22); s.tick(750);
    assert.ok(+s.figure.style['--amr-head-x'] < -.45);
    assert.ok(+s.figure.style['--amr-tilt-x'] < 0);
});

test('tilt pauses at finger contact before a hold or drag and resumes after release', async () => {
    for (const mode of ['balanced','playful']) {
        const s=stage();s.mode(mode);
        s.button.emit('click',{isTrusted:true});await flush();
        const turn=gamma=>s.window.emit('deviceorientation',{gamma,beta:0});
        const lean=()=>+s.figure.style['--amr-tilt-x'];
        turn(0);turn(18);s.tick(300);
        const start=lean();
        assert.ok(start>0);
        s.point('pointerdown',360,748);
        turn(-18);s.tick(180);
        assert.equal(lean(),start);
        s.tick(400);turn(-18);
        assert.equal(lean(),start);
        s.point('pointerup',360,748);
        assert.equal(s.pose(),'pat');
        s.tick(1000);turn(-18);
        assert.ok(lean()<0);
        assert.equal(s.chats(),0);
    }
});

test('the explicit phone check retains the full lean signal when page content is underneath', async () => {
    const s=stage(),get=s.document.getElementById;
    s.document.getElementById=id=>id==='amr-phone-check'?{getClientRects:()=>[{}]}:get(id);
    s.button.emit('click',{isTrusted:true});await flush();
    s.container.dataset.yielding='true';
    const turn=gamma=>s.window.emit('deviceorientation',{gamma,beta:0});
    turn(0);turn(24);
    assert.equal(+s.figure.style['--amr-tilt-x'],1);
    turn(-24);
    assert.equal(+s.figure.style['--amr-tilt-x'],-1);
    assert.equal(s.pose(),'idle');
});

test('tilt uses the resting screen angle and does not startle at an Euler wrap or near upright', async () => {
    const s = stage(), samples = [];
    s.mode('playful');
    const tilt = (gamma,beta) => s.window.emit('deviceorientation',{gamma,beta});
    s.window.addEventListener('app-tilt-sample', e => samples.push(e.detail));
    s.button.emit('click',{isTrusted:true}); await flush();
    tilt(89,0);
    assert.deepEqual([samples.at(-1).roll,samples.at(-1).pitch],[0,0]);
    // These two landscape readings differ by only two physical degrees.
    tilt(-89,-180);
    assert.ok(Math.abs(samples.at(-1).roll - 2/90) < .001);
    assert.ok(Math.abs(samples.at(-1).pitch) < .001);
    assert.equal(s.pose(),'idle');
    for (const [angle,beta] of [[90,25],[270,-25],[-90,-25]]) {
        s.window.orientation=angle;
        s.window.emit('orientationchange'); s.tick(1050);
        tilt(0,0); tilt(0,beta);
        assert.equal(s.pose(),'balance-right');
        assert.ok(Math.abs(samples.at(-1).roll - 25/90) < .001);
        assert.ok(Math.abs(samples.at(-1).pitch) < .001);
    }
    s.window.orientation=0;
    s.window.emit('orientationchange'); s.tick(1050);
    tilt(0,89); tilt(-82,89);
    assert.equal(s.pose(),'idle');
    assert.ok(Math.abs(samples.at(-1).roll) < .02);
    s.window.emit('orientationchange'); s.tick(1050);
    tilt(0,180); tilt(26,180);
    assert.ok(Number.isFinite(samples.at(-1).roll));
    assert.ok(Number.isFinite(samples.at(-1).pitch));
});

test('Tilt setup asks on a real tap, preserves style on denial and keeps calibration local to Settings',async()=>{
    const setup={}, s=stage(null,{setup});
    const {tip,meter,menu,card}=setup;
    const samples=[];
    s.window.addEventListener('app-tilt-sample',e=>samples.push(e.detail));
    const tilt=gamma=>s.window.emit('deviceorientation',{gamma,beta:0});
    let granted=false,prompts=0;
    const permission=async()=>{prompts++;return granted?'granted':'denied';};
    s.window.DeviceOrientationEvent.requestPermission=permission;
    s.window.DeviceMotionEvent.requestPermission=permission;
    menu.open=true;s.container.hidden=true;
    s.button.emit('click',{isTrusted:false}); await flush();
    assert.equal(prompts,0);
    s.button.emit('click',{isTrusted:true}); await flush();
    assert.equal(prompts,2);
    assert.equal(card.dataset.state,'blocked');
    assert.equal(s.window.AmrLife.mode,'balanced');
    assert.equal(s.tiltLabel.textContent,'Retry tilt');
    granted=true;
    s.button.emit('click',{isTrusted:true});await flush();
    assert.equal(card.dataset.state,'listening');
    assert.equal(s.window.AmrLife.mode,'balanced');
    tilt(0);tilt(-13);assert.match(tip.textContent,/Left detected/);
    tilt(14);assert.match(tip.textContent,/Both sides work/);
    assert.equal(card.dataset.state,'ready');assert.equal(meter.hidden,false);
    assert.equal(samples.length,0,'no audio or background effects when checking motion');
    assert.equal(s.figure.style['--amr-tilt-x'],undefined);
    menu.open=false;s.container.hidden=false;s.window.emit('pageshow');
    tilt(0);tilt(22);assert.ok(+s.figure.style['--amr-tilt-x']>.6);
    s.button.emit('click',{isTrusted:true});await flush();
    assert.equal(card.dataset.state,'off');assert.equal(meter.hidden,true);
    const count=samples.length;
    tilt(20);assert.equal(samples.length,count);
});

test('enabling tilt preserves the default behavior and offers a single permission control',async()=>{
    const setup={}, s=stage(null,{setup});
    setup.menu.open=true;s.container.hidden=true;
    let prompts=0;
    s.window.DeviceMotionEvent.requestPermission=async()=>{prompts++;return 'granted';};
    s.button.emit('click',{isTrusted:true});await flush();
    assert.equal(s.window.AmrLife.mode,'balanced');
    assert.doesNotMatch(setup.card.innerHTML,/Playful|style|behavior/);
    assert.equal(prompts,1);
    s.tick(5200);
    assert.equal(setup.card.dataset.state,'unavailable');
    assert.equal(s.tiltLabel.textContent,'Retry tilt');
});

test('acceleration alone never confirms tilt, valid orientation can arrive late and a silent retry times out', async () => {
    const s = stage();
    const enable = async () => { s.button.emit('click',{isTrusted:true}); await flush(); };
    await enable();
    s.window.emit('deviceorientation',{gamma:null,beta:null});
    s.window.emit('devicemotion',{acceleration:{x:0,y:0,z:0}});
    assert.match(s.tiltLabel.textContent,/Waiting/);
    s.tick(5001);
    assert.match(s.tiltLabel.textContent,/Motion only/);
    s.window.emit('deviceorientation',{gamma:0,beta:35});
    assert.equal(s.tiltLabel.textContent,'Disable tilt');
    s.window.emit('pagehide');
    s.window.emit('deviceorientation',{gamma:30,beta:35});
    assert.equal(s.pose(),'idle');
    s.window.emit('pageshow');
    s.window.emit('devicemotion',{acceleration:{x:null,y:null,z:null}});
    s.tick(5001);
    assert.match(s.tiltLabel.textContent,/No tilt signal/);
    assert.equal(s.button['aria-pressed'],'false');
    await enable();
    s.window.emit('deviceorientation',{gamma:0,beta:35});
    s.window.emit('deviceorientation',{gamma:26,beta:35});
    assert.equal(s.pose(),'idle');
    assert.ok(+s.figure.style['--amr-tilt-x']>0);
    s.mode('professional');
    s.tick(5001);
    assert.equal(s.button['aria-pressed'],'false');
});

test('hidden Amr does not request sensors and a pending permission cannot re-enable tilt after Quiet mode', async () => {
    const s = stage();
    let resolve, prompts=0;
    s.window.DeviceOrientationEvent.requestPermission = () => {
        prompts++;
        return new Promise(done => { resolve=done; });
    };
    s.pageToggle.emit('click');
    s.button.emit('click',{isTrusted:true});
    assert.equal(prompts,0);
    s.pageToggle.emit('click');
    s.button.emit('click',{isTrusted:true});
    assert.equal(prompts,1);
    s.mode('quiet'); s.mode('balanced');
    resolve('granted'); await flush();
    assert.equal(s.button['aria-pressed'],'false');
    assert.equal(s.tiltLabel.textContent,'Allow tilt');
    s.window.DeviceOrientationEvent.requestPermission = async () => 'denied';
    s.window.DeviceMotionEvent.requestPermission = async () => { throw new Error('denied'); };
    s.button.emit('click',{isTrusted:true}); await flush();
    assert.equal(s.button['aria-pressed'],'false');
    assert.match(s.tiltLabel.textContent,/blocked/);
    s.window.DeviceMotionEvent.requestPermission = async () => 'granted';
    s.button.emit('click',{isTrusted:true}); await flush();
    s.window.emit('devicemotion',{acceleration:{x:0,y:0,z:0}});
    s.window.emit('deviceorientation',{gamma:0,beta:0});
    s.window.emit('deviceorientation',{gamma:27,beta:0});
    assert.match(s.tiltLabel.textContent,/Motion only/);
    assert.equal(s.pose(),'idle');
});

test('an upright phone visibly leans the active tool result without replacing its prop or responding to angle jitter',async()=>{
    const s=stage();
    const turn=(alpha,gamma)=>s.window.emit('deviceorientation',{alpha,gamma,beta:89});
    const lean=()=>Number(s.figure.style['--amr-tilt-x']||0);
    s.window.emit('amr-pose-change',{detail:{pose:'tool-result'}});
    s.button.emit('click',{isTrusted:true});await flush();
    assert.equal(s.button.dataset.tiltState,'listening');
    turn(0,0);
    assert.equal(s.button.dataset.tiltState,'ready');
    turn(-75,75);assert.equal(lean(),0,'equivalent rotations cancel near the vertical singularity');
    turn(0,18);s.tick(320);
    assert.ok(lean()>.65 && lean()<=.84);assert.ok(+s.figure.style['--amr-head-x']>.35);
    assert.equal(s.pose(),'tool-result');
    turn(0,-18);s.tick(320);
    assert.ok(lean()<-.65 && lean()>=-.84);assert.ok(+s.figure.style['--amr-head-x']<-.35);
    assert.equal(s.pose(),'tool-result');
    turn(0,1);assert.equal(lean(),0);
    turn(0,20);s.window.emit('pagehide');
    assert.equal(lean(),0);
});

test('gravity-only phones lean both ways, reject bumps, reset on orientation and respect an explicit refusal',async()=>{
    for(const sign of [1,-1]){
        const s=stage();
        const move=x=>s.window.emit('devicemotion',{accelerationIncludingGravity:{x:x*sign,y:0,z:9*sign}});
        s.button.emit('click',{isTrusted:true});await flush();
        move(0);
        assert.equal(s.button.dataset.tiltState,'gravity');
        move(18);assert.equal(s.figure.style['--amr-tilt-x'],undefined);
        move(-3);assert.ok(+s.figure.style['--amr-tilt-x']>.4);
        move(3);assert.ok(+s.figure.style['--amr-tilt-x']<-.4);
        s.window.emit('deviceorientation',{gamma:0,beta:40});
        assert.equal(s.button.dataset.tiltState,'ready');
        move(3);assert.equal(s.figure.style['--amr-tilt-x'],undefined);
    }
    const s=stage();
    s.window.DeviceOrientationEvent.requestPermission=async()=>'denied';
    s.button.emit('click',{isTrusted:true});await flush();
    for(const x of [0,3,-3])s.window.emit('devicemotion',{accelerationIncludingGravity:{x,y:0,z:9}});
    assert.equal(s.button.dataset.tiltState,'motion');
    assert.equal(s.figure.style['--amr-tilt-x'],undefined);
});

test('moving outward or dropping inside bottom navigation leaves Amr in the reserved corner', () => {
    const s=stage();
    const query=s.document.querySelector;
    s.document.querySelector=k=>k==='.section-nav'?{
        getBoundingClientRect:()=>({top:730,bottom:840,right:420,height:110})
    }:query(k);
    s.window.emit('resize'); s.tick(32);
    const start=s.box();
    assert.equal(start.bottom,832);
    for (const key of ['ArrowRight','ArrowDown']) {
        s.figure.emit('keydown',{key,preventDefault(){}});
        assert.deepEqual(s.box(),start);
        assert.equal(s.saved(),undefined);
    }
    s.point('pointerdown',360,780); s.tick(140);
    s.point('pointermove',320,779); s.tick(140); s.point('pointerup',320,779);
    assert.deepEqual(s.box(),start);
    assert.equal(s.saved(),undefined);
    s.point('pointerdown',360,780); s.tick(140);
    s.point('pointermove',280,580); s.tick(140); s.point('pointerup',280,580);
    s.tick(800);
    assert.equal(s.box().top,start.top-200);
    assert.equal(s.box().left,start.left-80);
    assert.ok(s.saved());
});

test('a pin keeps the same screen coordinate as the bottom navigation and toolbar change', () => {
    const s=stage(), query=s.document.querySelector;
    let book=true;
    s.document.querySelector=k=>k==='.section-nav' && book ? {
        getBoundingClientRect:()=>({top:730,bottom:840,right:420,height:110})
    } : k==='.companion-bar' ? {
        getBoundingClientRect:()=>({top:0,bottom:book?70:56,height:book?70:56})
    } : query(k);
    s.window.emit('resize');s.tick(30);
    s.point('pointerdown',360,780);s.tick(130);
    s.point('pointermove',215,480);s.tick(130);s.point('pointerup',215,480);
    s.tick(1000);
    const pinned=s.box();
    assert.equal(pinned.top,432);
    for (const show of [false,true,false]) {
        book=show;
        s.window.emit('resize');s.tick(100);
        assert.deepEqual(s.box(),pinned);
    }
});

test('a moving control takes priority without displacing the corner or a manually placed Amr', () => {
    let controls=[];
    const panel = {querySelectorAll:()=>controls};
    const s=stage(panel);
    for (const pinned of [false,true]) {
        if (pinned) {
            s.figure.emit('keydown',{key:'ArrowLeft',shiftKey:true,preventDefault(){}});
            s.tick(1000);
        }
        const start=s.box(), saved=s.saved();
        assert.equal(!!saved,pinned);
        for (const overlap of [true,false,true,false]) {
            controls=overlap ? [{getBoundingClientRect:()=>start}] : [];
            s.document.emit('scroll',{target:panel});
            assert.equal(s.container.dataset.scrolling,'true');
            s.tick(240);
            assert.equal(s.container.dataset.scrolling,undefined);
            assert.equal(!!s.container.dataset.yielding,overlap);
            assert.deepEqual(s.box(),start);
            assert.equal(s.container.dataset.compact,undefined);
            assert.deepEqual(s.saved(),saved);
        }
    }
});

test('scrolling through the book does not request bookmark poses or interrupt a tool', () => {
    const s=stage();
    s.document.elementsFromPoint=()=>[s.node({closest:()=>true})];
    for(const pose of ['reading','tool-dataswamp','tool-result']) {
        s.window.emit('amr-pose-change',{detail:{pose}});
        const start=s.box();
        s.document.emit('keydown',{key:'PageDown',target:s.document.body});
        s.document.emit('scroll',{target:s.node({scrollTop:460})});
        s.tick(400);
        assert.equal(s.pose(),pose);
        assert.deepEqual(s.box(),start);
    }
});

test('reading glances preserve tool props, respect motion preferences and settle in either event order', () => {
    for (const mode of ['professional','quiet','balanced','playful']) {
        const s = stage(); s.mode(mode);
        const allowed = mode === 'balanced' || mode === 'playful';
        const down = () => Number(s.figure.style['--amr-head-y'] || 0);
        const glance = direction => s.window.emit('amr-reading-glance',{detail:{direction}});
        const scroll = () => s.document.emit('scroll',{target:s.node()});
        s.window.AmrPose = {current:{pose:'tool-roi'}};
        s.window.emit('amr-pose-change',{detail:s.window.AmrPose.current});
        const start = s.box();
        glance(1); scroll(); s.tick(250);
        assert.ok(allowed ? down() > .4 : down() === 0, mode + ' downward');
        assert.equal(s.pose(),'tool-roi');
        scroll(); glance(-1); s.tick(740);
        assert.ok(allowed ? down() < -.4 : down() === 0, mode + ' upward');
        assert.equal(s.pose(),'tool-roi');
        assert.deepEqual(s.box(),start);
        s.tick(650);
        assert.equal(Math.abs(down()),0);
        s.reduce(); glance(1); s.tick(250);
        assert.equal(Math.abs(down()),0);
    }
});

test('reading glances yield to a focused input and controls covered by Amr', () => {
    const s = stage();
    const glance = () => s.window.emit('amr-reading-glance',{detail:{direction:1}});
    const down = () => Number(s.figure.style['--amr-head-y'] || 0);
    glance(); s.tick(300);
    assert.ok(down() > .4);
    const field = s.node({matches:() => true});
    s.document.activeElement = field;
    s.document.emit('focusin',{target:field});
    glance(); s.tick(500);
    assert.equal(down(),0);
    s.document.activeElement = s.document.body;
    s.container.dataset.yielding = 'true';
    glance(); s.tick(300);
    assert.equal(down(),0);
});

test('rapid scrolling stays calm and only a Playful swipe across Amr moves his jacket', () => {
    const s = stage();
    s.document.emit('wheel',{deltaY:240,deltaX:0});
    const panel = s.node({scrollTop:0});
    s.document.emit('scroll',{target:panel});
    s.tick(24); panel.scrollTop = 70;
    s.document.emit('scroll',{target:panel});
    assert.equal(s.pose(),'idle');
    s.tick(205); assert.equal(s.pose(),'idle');
    s.tick(1000);
    s.document.emit('pointerdown',{pointerType:'touch',isPrimary:true,clientX:180,clientY:770});
    s.tick(60);
    s.document.emit('touchmove',{touches:[{clientX:318,clientY:764}]});
    s.tick(900);
    assert.equal(s.pose(),'idle');
    s.mode('playful');
    s.document.emit('pointerdown',{pointerType:'touch',isPrimary:true,clientX:180,clientY:770});
    s.tick(60);
    s.document.emit('touchmove',{touches:[{clientX:318,clientY:764}]});
    assert.notEqual(s.pose(),'jacket-right');
    s.tick(60);
    s.document.emit('touchmove',{touches:[{clientX:360,clientY:764}]});
    assert.equal(s.pose(),'jacket-right');
    s.window.emit('amr-life-cancel');
    assert.equal(s.pose(),'jacket-right');
    s.tick(1600); s.window.emit('amr-life-play',{detail:{pose:'coffee',duration:1200}});
    assert.equal(s.pose(),'coffee');
    s.figure.emit('amr-life',{detail:{pose:'listen',duration:850,source:'attention'}});
    assert.equal(s.pose(),'coffee', 'a hover timeout cannot interrupt a scene');
    s.window.emit('amr-life-cancel');
    assert.equal(s.pose(),'idle');
});

test('short taps chat, and only completed holds play the second half of the matching gesture',()=>{
    for (const [x,y,ready,release] of [[.50,.16,'pat-ready','pat-smile'],
        [.50,.5,'high-five-ready','high-five-return'],[.4,.94,'hop-ready','hop-land']]) {
        const s=stage();
        runInNewContext(readFileSync(join(root,'js/mascot/amr-actions.js'),'utf8'),{window:s.window});
        const paint=s.window.AmrArt.paint;
        s.window.AmrArt.paint=(el,pose,done)=>{paint(el,pose);done?.();};
        const point=event=>{
            const b=s.box();
            s.point(event,b.left+b.width*x,b.top+b.height*y);
        };
        point('pointerdown');s.tick(150);point('pointerup');s.figure.emit('click',{detail:1});
        assert.equal(s.chats(),1);
        point('pointerdown');s.tick(600);
        assert.equal(s.pose(),ready);
        point('pointercancel');
        assert.notEqual(s.pose(),ready);
        assert.notEqual(s.pose(),release);
        point('pointerdown');s.tick(1400);
        assert.equal(s.pose(),ready);
        point('pointerup');s.figure.emit('click',{detail:1});
        assert.equal(s.pose(),release);
        assert.equal(s.chats(),1);
        s.tick(2500);assert.notEqual(s.pose(),release);
    }
});

test('a hold uses actual artwork bounds and a raised wrist takes priority over the head',()=>{
    const s=stage();
    const rect={left:336.5,top:750,width:33,height:44};
    const canvas=s.node({width:192,height:256,getBoundingClientRect:()=>rect,
        getContext:()=>({getImageData:()=>({data:[0,0,0,255]})})});
    s.sprite.querySelector=()=>canvas;
    s.sprite.style.scale='';
    const p=Array.from({length:13},()=>[.52,.58]);
    p[0]=[.47,.2];p[5]=[.6,.215];p[11]=[.35,.87];p[12]=[.62,.87];
    s.window.AmrArt.joints=()=>p;
    const hold=(u,v)=>{
        const x=rect.left+u*rect.width,y=rect.top+v*rect.height;
        s.point('pointerdown',x,y);s.tick(570);s.point('pointerup',x,y);s.figure.emit('click',{detail:1});
    };
    hold(.6,.215);assert.equal(s.pose(),'high-five');
    hold(.47,.2);assert.equal(s.pose(),'pat');
    hold(.62,.91);assert.equal(s.pose(),'poked');
    assert.equal(s.chats(),0);
    hold(-.05,.215);assert.equal(s.chats(),1);
});
