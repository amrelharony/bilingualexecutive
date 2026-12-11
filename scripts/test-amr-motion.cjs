const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');

const root = join(__dirname, '..');
const source = readFileSync(join(root, 'js/mascot/amr-art.js'), 'utf8');
const baseURI = 'https://example.test/book/';
const flush = () => new Promise(resolve => setImmediate(resolve));
const sprite = () => ({ dataset: {}, style: {} });

// Control real paint() requests, timers and browser notifications independently.
function player() {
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
    const window = { AmrScenes:{ids:['time-afternoon']} };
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
                new URL(url).pathname === '/book/assets/companion/amr-' + sheet + '.webp');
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

const all = '12345678';
// Playback order uses one-based sheet cells, including shared and mirrored tracks.
const sequences = [
    ['idle', 'idle', all], ['look-left', 'attention', '1234'], ['look-right', 'attention', '5678'],
    ['look-up', 'eyes-up', '1234'], ['look-up-left', 'eyes-up', '1256', true], ['look-up-right', 'eyes-up', '1278'],
    ['look-down', 'eyes-down', '1234'], ['look-down-left', 'eyes-down', '1256'], ['look-down-right', 'eyes-down', '1278'],
    ['curious', 'curious', all], ['startle', 'startle', all], ['greet', 'wave', all], ['wave', 'wave', all],
    ['pat', 'pat', all], ['poke', 'poke', all], ['bashful', 'bashful', all],
    ['high-five-ready', 'high-five', '1234'], ['high-five', 'high-five', '45678'], ['delight', 'delight', all], ['lifted', 'carry', all],
    ['drag-left', 'swing', '1232'], ['drag-right', 'swing', '5676'],
    ['swing-left', 'swing', '12343'], ['swing-right', 'swing', '56787'],
    ['fall', 'fall', all], ['fly-right', 'fly', all], ['fly-left', 'fly', all, true],
    ['land', 'land', all], ['walk-right', 'walk', all], ['walk-left', 'walk', all, true],
    ['doze', 'rest', all], ['wake', 'rest', '87654321'], ['coffee', 'coffee', all],
    ['lunch', 'lunch', all], ['tool-input', 'write', all], ['tool-result', 'report', all],
    ['thinking', 'think', all], ['cheer', 'cheer', all]
];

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
    assert.equal(el.dataset.frame, pose+'-3');
    p.art.paint(el,'gaze-left');
    await p.load('gaze');
    resume();
    await flush();
    assert.equal(el.dataset.frame, pose+'-3');
    p.visible(el,true); p.step();
    assert.equal(el.dataset.frame,pose+'-4');
    p.art.replay(el);
    assert.equal(el.dataset.frame,pose+'-1');
    p.art.cancel(el);
});

test('semantic actions play their registered frames, crops and directions', async () => {
    const p = player();
    const used = new Map();
    for (const [pose, sheet, order, mirror] of sequences) {
        assert.ok(p.art.has(pose), pose);
        const el = sprite();
        const atlas = 'motion-' + sheet;
        p.art.paint(el, pose);
        if (!used.has(sheet)) {
            await p.load(atlas);
            used.set(sheet, new Set());
        } else await flush();
        p.visible(el, true);
        for (let i = 0; i < order.length; i++) {
            if (i) p.step();
            const index = Number(order[i]) - 1;
            assert.equal(el.dataset.pose, pose);
            assert.equal(el.dataset.frame, atlas + '-' + order[i]);
            assert.equal(el.dataset.atlas, atlas);
            assert.equal(el.style.backgroundSize, '400% 200%');
            assert.equal(el.style.backgroundPosition, (index % 4) * 100 / 3 + '% ' + Math.floor(index / 4) * 100 + '%');
            assert.equal(el.style.scale, mirror ? '-1 1' : '');
            used.get(sheet).add(index);
        }
        p.art.cancel(el);
        p.drained();
    }
    for (const [sheet, cells] of used) assert.equal(cells.size, 8, sheet + ' uses every cell');
});

test('all registered motion sheets ship as distinct WebPs with eight full-body cells', async () => {
    const p = player();
    const hashes = new Set();
    const sheets = new Map(sequences.map(([pose, sheet]) => [sheet, pose]));
    for (const [sheet, pose] of sheets) {
        p.art.warm(pose);
        const url = await p.load('motion-' + sheet);
        const path = new URL(url).pathname.slice(new URL(baseURI).pathname.length);
        const bytes = readFileSync(join(root, path));
        const [width, height] = webpSize(bytes);
        assert.ok(width > 0 && height > 0 && width % 4 === 0 && height % 2 === 0, path);
        assert.equal((width / 4) * 4, (height / 2) * 3, path + ' has 3:4 cells');
        hashes.add(createHash('sha256').update(bytes).digest('hex'));
    }
    assert.equal(hashes.size, sheets.size, 'each motion sheet has its own artwork');
    const shipped = readdirSync(join(root, 'assets/companion')).filter(name => /^amr-motion-.*\.webp$/.test(name));
    assert.deepEqual(shipped.sort(), [...sheets.keys()].map(sheet => 'amr-motion-' + sheet + '.webp').sort(),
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
        assert.doesNotMatch(el.dataset.atlas, /^motion-/);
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
    assert.deepEqual(readdirSync(join(root, 'assets/companion/tool-actions')).sort(), expected);
    const uniqueSheets = new Set();
    const copy = {};
    runInNewContext(readFileSync(join(root, 'js/mascot/amr-prop-captions.js'), 'utf8'), { window:copy });
    const readers = {};
    for (const group of ['radar','forge','sims']) {
        runInNewContext(readFileSync(join(root, 'js/mascot/amr-outcomes-' + group + '.js'), 'utf8'), { window:readers });
    }
    for (const id of ids) {
        assert.equal(typeof readers.AmrOutcomeReaders[id], 'function', id + ' has a verified-output reader');
        assert.ok(copy.AmrPropCaptions[id], id + ' has a prop action');
        const bytes = readFileSync(join(root, 'assets/companion/tool-actions', id + '.webp'));
        assert.deepEqual(webpSize(bytes), [576,512], id);
        uniqueSheets.add(createHash('sha256').update(bytes).digest('hex'));
        const p = player(), el = sprite();
        const url = new URL('assets/companion/tool-actions/' + id + '.webp?v=figure-3', baseURI).href;
        p.art.warmTool(id);
        p.art.paint(el,'tool-input',undefined,{ tool:id });
        await p.settle(url);
        p.visible(el,true);
        p.step(); assert.equal(el.dataset.frame,'prop-' + id + '-reach');
        p.step(); assert.equal(el.dataset.frame,'prop-' + id + '-use');
        p.reduce(true);
        for (const [tone, end] of [['positive','approve'], ['caution','inspect'], ['neutral','present']]) {
            p.art.paint(el,'tool-result',undefined,{ tool:id,tone });
            await flush();
            assert.equal(el.dataset.frame,'prop-' + id + '-' + end);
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
    await p.load('motion-coffee');
    p.visible(el, true);
    p.step();
    const coffeeFrame = el.dataset.frame;
    await p.load('motion-wave');
    assert.equal(el.dataset.frame, coffeeFrame);
    select('poke');
    assert.equal(p.timers.size, 0);
    p.art.cancel(el);
    await p.load('motion-poke');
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
    await p.load('motion-wave');
    assert.equal(page.dataset.pose, undefined);
    assert.equal(chat.dataset.frame, 'motion-wave-4', 'preference changed while image was loading');
    p.visible(chat, true);
    assert.equal(p.timers.size, 0);
    p.reduce(false);
    p.step();
    assert.equal(chat.dataset.frame, 'motion-wave-2');
    p.art.cancel(chat);
    p.drained();
});

test('replay restarts playback; scrolling away, backgrounding or reduced motion stop timers', async () => {
    const p = player();
    const el = sprite();
    p.art.paint(el, 'tool-result');
    await p.load('motion-report');
    assert.equal(p.timers.size, 0, 'waiting for initial intersection');
    p.visible(el, true);
    p.step();
    assert.equal(el.dataset.frame, 'motion-report-2');
    p.hidden(true);
    assert.equal(p.timers.size, 0);
    p.visible(el, false);
    p.hidden(false);
    assert.equal(p.timers.size, 0, 'background resume while still offscreen');
    p.visible(el, true);
    p.step();
    assert.equal(el.dataset.frame, 'motion-report-3');
    p.visible(el, false);
    assert.equal(p.timers.size, 0);
    p.reduce(true);
    assert.equal(el.dataset.frame, 'motion-report-5', 'representative still for reduced motion');
    p.visible(el, true);
    p.art.replay(el);
    assert.equal(p.timers.size, 0);
    p.reduce(false);
    for (let i = 1; i < 8; i++) p.step();
    assert.equal(el.dataset.frame, 'motion-report-8');
    assert.equal(p.timers.size, 0, 'a one-shot holds its final frame');
    p.art.replay(el);
    assert.equal(el.dataset.frame, 'motion-report-1');
    p.step();
    assert.equal(el.dataset.frame, 'motion-report-2');
    p.art.cancel(el);
    p.drained();
});

test('looping input returns to its working frames and repeated paint keeps its place', async () => {
    const p = player();
    const el = sprite();
    p.art.paint(el, 'tool-input');
    await p.load('motion-write');
    p.visible(el, true);
    for (let i = 0; i < 8; i++) p.step();
    assert.equal(el.dataset.frame, 'motion-write-3');
    p.art.paint(el, 'tool-input');
    p.step();
    assert.equal(el.dataset.frame, 'motion-write-4');
    p.art.cancel(el);
    p.drained();
});

test('a failed motion URL falls back to older static art and can be retried', async () => {
    const p = player();
    const el = sprite();
    let readyCount = 0;
    const paintWave = () => p.art.paint(el, 'wave', () => readyCount++);
    paintWave();
    await p.load('motion-wave', false);
    await p.load('character');
    assert.equal(el.dataset.pose, 'wave');
    assert.equal(el.dataset.frame, 'wave');
    assert.equal(readyCount, 1);
    assert.equal(p.timers.size, 0);
    paintWave();
    await p.load('motion-wave');
    assert.equal(el.dataset.frame, 'motion-wave-1');
    assert.equal(readyCount, 2);
    p.art.cancel(el);
    p.drained();
});

test('a delayed fallback for an old motion URL cannot replace a newer selection', async () => {
    const p = player();
    const el = sprite();
    p.art.paint(el, 'greet', () => assert.fail('stale fallback callback'));
    await p.load('motion-wave', false);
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

test('a missing walk animation preserves the requested direction on its standing sprite', async () => {
    for (const direction of ['left', 'right']) {
        const p = player();
        const el = sprite();
        p.art.paint(el, 'walk-' + direction);
        await p.load('motion-walk', false);
        await p.load('character');
        assert.equal(el.dataset.frame, 'walk-' + direction);
        assert.equal(el.style.scale, direction === 'left' ? '-1 1' : '');
    }
});
