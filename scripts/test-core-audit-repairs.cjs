'use strict';
// Opens Book 1 in a small stand-in browser: real start-up code, address, history and storage,
// with a virtual clock and no page to draw.
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const read = path => readFileSync(join(__dirname, '..', path), 'utf8');
const html = read('index.html');
const opening = html.match(/<script>\s*(\/\/ Delegate only until Alpine[\s\S]*?)<\/script>/)[1];
const landing = html.slice(html.indexOf('id="landing-page"'), html.indexOf('id="app-content"'));
const scripts = ['js/components/shared/section-history.js', 'js/components/shared/academy-advanced.js', 'js/app.js']
    .map(path => new vm.Script(read(path), {filename: path}));
const CARD = '?access=vip_nfc_001';
const CHALLENGE = '?challenger=' + btoa(JSON.stringify({scores: Array(15).fill(4), title: 'Executive Peer'}));
const ENTERED = {app_entered: 'true'}, VIP = {vip_granted: '1'};
const copy = value => value === undefined ? null : JSON.parse(JSON.stringify(value));

// Answers to any name, for the parts of the page these tests do not look at.
const silent = () => new Proxy(function () {}, {
    get: (_, key) => key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : silent(),
    apply: () => undefined, set: () => true
});

class Tab {
    constructor(address = '', saved = {}) {
        this.saved = new Map(Object.entries(saved));
        this.session = new Map();
        this.entries = [{url: 'https://example.org/' + address, state: null}];
        this.at = 0;
        this.now = 0;
        this.load();
    }
    get entry() { return this.entries[this.at]; }
    get url() { return new URL(this.entry.url); }
    storage(map) {
        return {getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key)};
    }
    load() {
        this.tasks = [];
        const tab = this, listeners = {}, stores = {};
        const go = by => {
            const from = tab.url.hash;
            if (!tab.entries[tab.at + by]) return;
            tab.at += by;
            const send = (name, event) => (listeners[name] || []).forEach(fn => fn(event));
            send('popstate', {state: tab.entry.state});
            // Chromium sends no hashchange when a jump changes the query and the hash together.
            if (tab.url.hash !== from && Math.abs(by) === 1) send('hashchange', {});
        };
        this.go = go;
        const after = (fn, ms = 0) => { const task = {fn, at: tab.now + (ms || 0)}; tab.tasks.push(task); return task; };
        const local = this.storage(this.saved);
        const document = {
            title: 'Home', body: {}, documentElement: {dataset: {}}, baseURI: 'https://example.org/',
            addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [], createElement: () => ({}),
            getElementById: () => ({scrollTop: 0, scrollTo() {}, focus() {}, scrollIntoView() {}, getClientRects: () => [], classList: {add() {}}, remove() {}}),
            querySelector: () => null
        };
        const env = {
            console: {log() {}, warn() {}, error() {}, info() {}}, URL, URLSearchParams, JSON, Date, Math, atob, btoa, CSS: {escape: text => text},
            document, navigator: {}, localStorage: local, sessionStorage: this.storage(this.session), fetch: () => new Promise(() => {}),
            matchMedia: () => ({matches: true}), scrollTo() {}, CustomEvent: class {}, setInterval() {}, clearInterval() {},
            setTimeout: after, clearTimeout: task => { tab.tasks = tab.tasks.filter(item => item !== task); },
            requestAnimationFrame: fn => after(fn), addEventListener: (name, fn) => (listeners[name] ??= []).push(fn), removeEventListener() {},
            history: {
                get state() { return copy(tab.entry.state); },
                replaceState: (state, _, url) => { tab.entries[tab.at] = {url: url ? new URL(url, tab.entry.url).href : tab.entry.url, state: copy(state)}; },
                pushState: (state, _, url) => { tab.entries.splice(++tab.at, Infinity, {url: url ? new URL(url, tab.entries[tab.at - 1].url).href : tab.entries[tab.at - 1].url, state: copy(state)}); },
                back: () => after(() => go(-1))
            },
            location: {
                get href() { return tab.entry.url; }, get hash() { return tab.url.hash; }, get search() { return tab.url.search; }, get pathname() { return tab.url.pathname; }
            },
            APP_ANIM: silent(), ToolFace: {show: () => true},
            safeStorage: {
                get: key => local.getItem(key), set: (key, value) => local.setItem(key, value), remove: key => local.removeItem(key),
                getJSON: (key, other) => JSON.parse(local.getItem(key)) ?? other, setJSON: (key, value) => { local.setItem(key, JSON.stringify(value)); return true; }
            },
            Alpine: {
                data: (name, make) => { if (name === 'toolkit') tab.make = make; }, $data: () => tab.app,
                store(name, value) {
                    if (value) { stores[name] = value; value.init?.(); }
                    return stores[name] ??= new Proxy({showProfile: false}, {get: (from, key) => key in from ? from[key] : silent()});
                }
            }
        };
        env.window = env.globalThis = env;
        document.addEventListener = (name, fn) => { if (name === 'alpine:init') tab.ready = fn; };
        const context = vm.createContext(env);
        vm.runInContext(opening, context);
        for (const script of scripts) {
            script.runInContext(context);
            tab.ready?.();
            tab.ready = null;
        }
        const watched = {}, plain = this.make();
        Object.defineProperties(plain, {
            $watch: {value: (key, fn) => (watched[key] ??= []).push(fn)}, $refs: {value: {}}, $nextTick: {value: fn => { if (fn) after(() => fn.call(tab.app)); return Promise.resolve(); }}
        });
        for (const name of ['teamManager', 'culturalMonitor']) plain[name] = {init() {}, fetchResults() {}, joinByLink: code => { tab.joined = code; }};
        const look = (host, path) => new Proxy(host, {
            get: (from, key, self) => {
                const value = Reflect.get(from, key, self);
                return key === 'vipTerminal' ? look(value, 'vipTerminal.') : value;
            },
            set: (into, key, value) => {
                const old = into[key];
                into[key] = value;
                if (old !== value) (watched[path + String(key)] || []).forEach(fn => after(() => fn.call(tab.app, value, old)));
                return true;
            }
        });
        this.window = env;
        this.app = look(plain, '');
        this.app.init();
        this.wait(0);
    }
    wait(ms = 0) {
        const until = this.now + ms;
        for (let task; (task = this.tasks.filter(item => item.at <= until).sort((a, b) => a.at - b.at)[0]);) {
            this.tasks.splice(this.tasks.indexOf(task), 1);
            this.now = Math.max(this.now, task.at);
            task.fn();
        }
        this.now = until;
        return this.screen;
    }
    back() { this.go(-1); return this.wait(0); }
    forward() { this.go(1); return this.wait(0); }
    reload() { this.load(); return this.screen; }
    do(fn) { fn(this.app); return this.wait(0); }
    // Presses a button of the home page by running what its markup says.
    press(label) {
        const button = [...landing.matchAll(/<button\b[^>]*@click="([^"]+)"[^>]*>([^<]*)/g)].find(match => match[2].trim() === label);
        assert.ok(button, label);
        const scope = {$refs: {bookRead: {focus() {}}}, $dispatch() {}, readBookPdf() {}};
        vm.runInContext('(app, scope) => { with (app) with (scope) {' + button[1] + '} }', this.window)(this.app, scope);
        return this.wait(0);
    }
    open(group, id) { return this.do(app => app.openDirectoryTool(app.tools[group].find(tool => tool.id === id))); }
    get screen() {
        const app = this.app;
        const place = app.showLanding ? 'home' : app.viewMode !== 'tools' ? app.viewMode + (app.activeChapterId ? ' ' + app.activeChapterId : '') :
            app.currentTab === 'dashboard' ? app.currentGroup : 'tool ' + app.currentTab;
        return place + (app.vipTerminal.active && app.vipTerminal.phase === 'prompt' ? ' + access' : '');
    }
}

test('the VIP card opens the simulations on a first visit and later, and its code leaves the address', () => {
    for (const saved of [{}, ENTERED]) {
        const tab = new Tab(CARD, saved);
        assert.match(tab.screen, / \+ access$/);
        assert.equal(tab.wait(3000), 'sims');
        assert.equal(tab.app.isVipMode, true);
        assert.equal(tab.url.search, '?section=sims');
        assert.equal(tab.reload(), 'sims');
        tab.open('sims', 'silobreaker');
        assert.equal(tab.reload(), 'tool silobreaker');
    }
    // Someone who already has access, also after a first visit that ended on the home page.
    for (const saved of [VIP, {...VIP, ...ENTERED}]) {
        const tab = new Tab(CARD, saved);
        assert.equal(tab.wait(3000), 'sims');
        assert.equal(tab.url.search, '?section=sims');
        assert.equal(new Tab(CARD + '&section=sims#tool/silobreaker', saved).screen, 'tool silobreaker');
        assert.equal(new Tab(CARD + '&section=forge', saved).screen, 'forge');
    }
});

test('a tool address with the card code opens that tool once access is granted', () => {
    const tab = new Tab(CARD + '&section=sims#tool/silobreaker');
    assert.equal(tab.wait(3000), 'tool silobreaker');
    assert.equal(tab.url.search + tab.url.hash, '?section=sims#tool/silobreaker');
    // A code that is not valid does not hide the page behind the link.
    assert.equal(new Tab('?access=other#tool/charter', ENTERED).screen, 'tool charter');
    assert.equal(new Tab('?access=other', ENTERED).app.isVipMode, false);
});

test('a challenge link opens the audit, and a reload stays wherever the visitor went next', () => {
    for (const saved of [{}, ENTERED]) {
        const tab = new Tab(CHALLENGE, saved);
        assert.equal(tab.screen, 'tool assessment');
        assert.equal(tab.app.challengerData.title, 'Executive Peer');
        assert.equal(tab.saved.get('app_entered'), 'true');
        assert.equal(tab.reload(), 'tool assessment');
        assert.equal(tab.do(app => app.returnToDirectory()), 'radar');
        assert.equal(tab.reload(), 'radar');
        for (const section of ['forge', 'ebook', 'academy']) {
            assert.equal(tab.do(app => app.navigateToSection(section)), section);
            assert.equal(tab.reload(), section);
        }
        assert.equal(tab.back(), 'ebook');
        assert.equal(tab.app.challengerData.scores.length, 15);
    }
    assert.equal(new Tab('?challenger=broken', {}).screen, 'home');
    assert.equal(new Tab('?challenger=broken', ENTERED).screen, 'ebook');
});

test('team invites, tool links and section links keep their page after a reload', () => {
    const team = new Tab('?team_code=ABC123');
    assert.equal(team.screen, 'tool assessment');
    assert.equal(team.joined, 'ABC123');
    for (const saved of [{}, ENTERED]) {
        const tool = new Tab('#tool/charter', saved);
        assert.equal(tool.screen, 'tool charter');
        assert.equal(tool.do(app => app.returnToDirectory()), 'forge');
        assert.equal(tool.reload(), 'forge');
        const missing = new Tab('#tool/nothing', saved);
        assert.equal(missing.screen, 'radar');
        assert.equal(missing.reload(), 'radar');
        const section = new Tab('?section=forge', saved);
        assert.equal(section.do(app => app.navigateToSection('ebook')), 'ebook');
        assert.equal(section.reload(), 'ebook');
        assert.equal(section.back(), 'forge');
        assert.equal(section.forward(), 'ebook');
    }
});

test('Back returns to the home page from every Book 1 button, and Forward returns to the page', () => {
    const buttons = {Radar: 'radar', Forge: 'forge', Academy: 'academy', '21-page summary': 'ebook', 'Free tools': 'ebook', 'Explore Book 1': 'ebook'};
    for (const [label, page] of Object.entries(buttons)) {
        for (const address of ['', '?welcome=1']) {
            const tab = new Tab(address, ENTERED);
            assert.equal(tab.screen, 'home');
            assert.equal(tab.press(label), page, label);
            assert.equal(tab.url.searchParams.has('welcome'), false);
            assert.equal(tab.back(), 'home', label);
            assert.equal(tab.window.document.title, 'Home');
            assert.equal(tab.forward(), page, label);
            assert.equal(tab.reload(), page, label);
            assert.equal(tab.back(), 'home', label);
            assert.equal(tab.reload(), 'home', label);
        }
    }
    const tab = new Tab();
    assert.equal(tab.press('Chapter 1'), 'academy 1');
    assert.equal(tab.back(), 'academy');
    assert.equal(tab.back(), 'home');
    tab.go(2);
    assert.equal(tab.wait(0), 'academy 1');
    tab.go(-2);
    assert.equal(tab.wait(0), 'home');
    // The next button starts from Book 1's first page, wherever the last visit ended.
    assert.equal(tab.press('Explore Book 1'), 'ebook');
    assert.equal(tab.back(), 'home');
    assert.equal(tab.press('Sims'), 'ebook + access');
    assert.equal(tab.back(), 'ebook');
    assert.equal(tab.back(), 'home');
    assert.equal(new Tab('', VIP).press('Sims'), 'sims');
});

test('jumping two pages from the home page to a tool opens the tool', () => {
    const tab = new Tab('', ENTERED);
    assert.equal(tab.press('Forge'), 'forge');
    assert.equal(tab.open('forge', 'charter'), 'tool charter');
    tab.go(-2);
    assert.equal(tab.wait(0), 'home');
    tab.go(2);
    assert.equal(tab.wait(0), 'tool charter');
});

test('a section opened from the chat on the home page leaves the home page, and Back returns', () => {
    const tab = new Tab('', ENTERED);
    assert.equal(tab.do(app => app.navigateToSection('academy')), 'academy');
    assert.equal(tab.back(), 'home');
    assert.equal(tab.forward(), 'academy');
});

test('Back closes the guestbook and leaves the page behind it alone', () => {
    const tab = new Tab('', ENTERED);
    tab.press('Radar');
    for (const name of ['guestbook', 'presence']) {
        const panel = {showPanel: true};
        tab.window.Alpine.store(name, panel);
        tab.window.BookRoutes.opened(name);
        assert.equal(tab.back(), 'radar');
        assert.equal(panel.showPanel, false);
        assert.equal(tab.forward(), 'radar');
        assert.equal(panel.showPanel, true);
        assert.equal(tab.back(), 'radar');
    }
    assert.equal(tab.back(), 'home');
});

test('Back closes the guestbook over a tool, and a two-page jump keeps its own page behind it', () => {
    const tab = new Tab('', ENTERED);
    const panel = {showPanel: false};
    tab.window.Alpine.store('guestbook', panel);
    const open = () => { panel.showPanel = true; tab.window.BookRoutes.opened('guestbook'); };
    tab.press('Radar');
    open();
    tab.go(-2);
    assert.equal(tab.wait(0), 'home');
    assert.equal(panel.showPanel, false);
    tab.go(2);
    assert.equal(tab.wait(0), 'radar');
    assert.equal(panel.showPanel, true);
    assert.equal(tab.back(), 'radar');
    assert.equal(tab.open('radar', 'dumbpipe'), 'tool dumbpipe');
    open();
    assert.equal(tab.back(), 'tool dumbpipe');
    assert.equal(panel.showPanel, false);
    assert.equal(tab.back(), 'radar');
});

test('closing a chat on the home page keeps the home page', () => {
    const tab = new Tab('', ENTERED);
    tab.window.BookRoutes.opened('chat');
    assert.equal(tab.entries.length, 2);
    assert.equal(tab.back(), 'home');
    assert.equal(tab.reload(), 'home');
});

test('Back and Forward return to the chapter an exercise was opened from', () => {
    const progress = {};
    for (let id = 1; id <= 10; id++) progress[id] = id <= 8 ? 'completed' : 'locked';
    const start = () => {
        const tab = new Tab('?section=academy', {...ENTERED, bilingual_academy_progress: JSON.stringify(progress)});
        assert.equal(tab.do(app => app.openChapter(7)), 'academy 7');
        return tab;
    };
    const locked = start();
    assert.equal(locked.open('sims', 'lighthouseconsole'), 'academy 7 + access');
    assert.equal(locked.do(app => app.showFreeAlternatives()), 'forge');
    assert.equal(locked.back(), 'academy 7');
    assert.equal(locked.back(), 'academy');

    const free = start();
    assert.equal(free.open('forge', 'charter'), 'tool charter');
    assert.equal(free.back(), 'academy 7');
    assert.equal(free.back(), 'academy');
    assert.equal(free.forward(), 'academy 7');
    assert.equal(free.forward(), 'tool charter');
    // Back also closes an access prompt that was opened over the same chapter.
    assert.equal(free.back(), 'academy 7');
    assert.equal(free.do(app => app.openVipTerminal('', null, 9)), 'academy 7 + access');
    assert.equal(free.back(), 'academy 7');
});

test('YouTube is asked again after a failed load, and only once when it answers', async () => {
    const tab = new Tab('', ENTERED), requests = [];
    const {document, window} = tab.window;
    let tag = null;
    document.getElementById = id => id === 'yt-api-script' ? tag : null;
    document.createElement = () => ({remove() { tag = null; }});
    document.getElementsByTagName = () => [{parentNode: {insertBefore(script) { tag = script; requests.push(script); }}}];
    const first = tab.app._ensureYouTubeAPI();
    requests[0].onerror();
    await first;
    const second = tab.app._ensureYouTubeAPI();
    assert.equal(requests.length, 2);
    window.YT = {Player: class {}};
    window.onYouTubeIframeAPIReady();
    await second;
    await tab.app._ensureYouTubeAPI();
    assert.equal(requests.length, 2);
});

test('the trailer can be opened again after a visit to Book 1, and its volume slider ends a mute', async () => {
    const tab = new Tab('', ENTERED);
    let made = 0;
    tab.window.YT = {Player: class {
        constructor() { made++; this.muted = false; }
        mute() { this.muted = true; } unMute() { this.muted = false; }
        setVolume(value) { this.volume = value; } destroy() { made--; }
    }};
    tab.app.trailerOpen = true;
    await tab.app._initLandingPlayer();
    tab.app.toggleVideoMute();
    assert.equal(tab.app.player.muted, true);
    tab.app.setPlayerVolume('80');
    assert.deepEqual([tab.app.player.muted, tab.app.player.volume, tab.app.videoMuted], [false, 80, false]);
    tab.app.setPlayerVolume('0');
    assert.equal(tab.app.videoMuted, true);
    tab.press('Explore Book 1');
    assert.equal(tab.app.trailerOpen, false);
    assert.equal(made, 0);
    // Leaving with Forward ends it too, because its controls leave the screen.
    for (const leave of [() => tab.forward(), () => tab.do(app => app.navigateToSection('radar'))]) {
        tab.back();
        tab.app.trailerOpen = true;
        await tab.app._initLandingPlayer();
        assert.equal(made, 1);
        leave();
        assert.deepEqual([made, tab.app.trailerOpen, tab.app.player], [0, false, null]);
    }
});

test('two quick swipes move a zoomed picture, and a double tap still zooms', () => {
    const {app} = new Tab('', ENTERED);
    const iv = app.imageViewer;
    app._clampPan = app._applyImageTransform = () => {};
    const touch = (...points) => ({touches: points.map(([clientX, clientY]) => ({clientX, clientY})), preventDefault() {}});
    const stroke = (...path) => { app._imgTouchStart(touch(path[0])); path.slice(1).forEach(point => app._imgTouchMove(touch(point))); app._imgTouchEnd(); };
    iv.zoom = 2.5;
    iv.panX = 0;
    stroke([200, 100], [160, 100], [120, 100]);
    stroke([200, 100], [160, 100], [120, 100]);
    assert.equal(iv.zoom, 2.5);
    assert.equal(iv.panX, -160);
    iv.lastTapTime = 0;
    let toggled = 0;
    app.imgToggleZoom = () => { toggled++; };
    stroke([200, 100], [203, 102]);
    stroke([200, 100]);
    assert.equal(toggled, 1);
});
