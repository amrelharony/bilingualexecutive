'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const code = readFileSync(join(__dirname, '../js/series-tilt.js'), 'utf8');

function store() {
    const values = new Map();
    return {getItem:k => values.get(k) ?? null, setItem:(k, v) => values.set(k, String(v)), removeItem:k => values.delete(k), values};
}
function element() {
    const classes = new Set(), node = {attributes:{}, dataset:{}, style:{setProperty() {}}, listeners:{}, parentElement:null, lastChild:null, textContent:'',
        classList:{toggle:(name, on) => on ? classes.add(name) : classes.delete(name), contains:name => classes.has(name)},
        get isConnected() { return !!node.parentElement; },
        set innerHTML(_) { node.lastChild = element(); },
        setAttribute:(k, v) => { node.attributes[k] = String(v); }, addEventListener:(kind, f) => { node.listeners[kind] = f; },
        append(child) { child.parentElement = node; }, remove() { node.parentElement = null; }};
    return node;
}
// A phone with a clock that the test moves by hand.
function phone({asks, answer = 'granted', touch = true, calm = false, local = store(), tab = store()} = {}) {
    let now = 1000, id = 0, timers = [], frames = [], asked = 0, open = !asks;
    const heard = {}, buttons = [];
    const Orientation = function() {}; if (asks) Orientation.requestPermission = async () => { asked++; if (answer === 'granted') open = true; return answer; };
    const window = {DeviceOrientationEvent:Orientation, addEventListener:(kind, f) => (heard[kind] ??= new Set()).add(f), removeEventListener:(kind, f) => heard[kind]?.delete(f)};
    const context = {window, navigator:{maxTouchPoints:touch ? 5 : 0}, isSecureContext:true, screen:{orientation:{angle:0}}, localStorage:local, sessionStorage:tab, performance:{now:() => now},
        matchMedia:q => ({matches:/reduced-motion/.test(q) ? calm : /hover: hover/.test(q) ? !touch : /coarse/.test(q) ? touch : false, addEventListener() {}}),
        setTimeout:(run, wait) => (timers.push({id:++id, at:now + wait, run}), id), clearTimeout:n => { timers = timers.filter(t => t.id !== n); },
        requestAnimationFrame:run => frames.push(run), Event:class { constructor(type) { this.type = type; } }, dispatchEvent() {},
        addEventListener:window.addEventListener, removeEventListener:window.removeEventListener,
        IntersectionObserver:class { observe() {} }, MutationObserver:class { observe() {} disconnect() {} },
        document:{hidden:false, readyState:'complete', body:{}, querySelectorAll:() => [], addEventListener() {}, createElement() { const b = element(); buttons.push(b); return b; }}};
    runInNewContext(code, context);
    const step = ms => { for (const end = now + ms; now < end;) { now += 16; const due = timers.filter(t => t.at <= now); timers = timers.filter(t => t.at > now); due.forEach(t => t.run()); const run = frames; frames = []; run.forEach(f => f(now)); } };
    // Hold the phone like this for a while. A browser that wants to be asked sends nothing before that.
    const hold = (beta, gamma, ms = 700) => { for (let t = 0; t < ms; t += 32) { if (open) heard.deviceorientation?.forEach(f => f({alpha:0, beta, gamma})); step(32); } };
    return {tilt:window.SeriesTilt, button:buttons[0], hold, step, local, tab, asked:() => asked, listens:() => heard.deviceorientation?.size || 0, tap:() => buttons[0].listeners.click({isTrusted:true, preventDefault() {}, stopPropagation() {}})};
}

test('Even when the browser allows free readings, the pictures wait for a tap before listening', async () => {
    const p = phone(), scene = element(); p.tilt.place(scene, true);
    p.hold(50, 15); assert.equal(p.listens(), 0); assert.equal(p.tilt.on, false);
    await p.tap(); assert.equal(p.listens(), 1);
    let last; p.tilt.watch((x, y) => { last = [x, y]; });
    p.hold(50, 0); assert.equal(p.tilt.on, true); assert.ok(Math.hypot(...last ?? [0, 0]) < .02);
    p.hold(50, 16); assert.ok(p.tilt.x > .55, 'the right edge goes away: ' + p.tilt.x);
    p.hold(50, -16, 900); assert.ok(p.tilt.x < -.5, 'the left edge goes away: ' + p.tilt.x);
    p.hold(50, 0, 900); assert.ok(Math.abs(p.tilt.x) < .15);
    p.hold(66, 0, 700); const up = p.tilt.y; p.hold(34, 0, 900); assert.ok(up * p.tilt.y < 0 && Math.abs(p.tilt.y) > .4);
    assert.equal(p.button.parentElement, scene); assert.equal(p.button.attributes['aria-pressed'], 'true');
});

test('A lean lasts as long as a reader looks at it', async () => {
    const p = phone(); await p.tap(); p.tilt.watch(() => {}); p.hold(50, 0); p.hold(50, 14, 3000); assert.ok(p.tilt.x > .35, String(p.tilt.x));
});

test('Every sitting position works, also in bed and with an upright phone', async () => {
    for (const beta of [5, 45, 88, 92, 130]) { const p = phone(); await p.tap(); p.tilt.watch(() => {}); p.hold(beta, 0); p.hold(beta + 12, 0); assert.ok(Math.abs(p.tilt.y) > .4 && Math.abs(p.tilt.x) < .05, beta + ': ' + p.tilt.x + ' ' + p.tilt.y); }
});

test('An iPhone is asked once, by a tap on the picture', async () => {
    const p = phone({asks:true}), scene = element(); p.tilt.place(scene, true); p.tilt.watch(() => {});
    assert.equal(p.button.parentElement, scene); p.hold(50, 0, 1000);
    assert.equal(p.tilt.on, false); assert.equal(p.button.parentElement, scene); assert.equal(p.button.lastChild.textContent, 'Allow tilt'); assert.equal(p.asked(), 0);
    await p.tap(); p.hold(50, 0); p.hold(50, 16);
    assert.equal(p.asked(), 1); assert.ok(p.tilt.on && p.tilt.x > .55);
});

test('A refusal says where to change it, and asks for nothing more', async () => {
    const p = phone({asks:true, answer:'denied'}); p.tilt.place(element(), true); p.hold(50, 0, 1000); await p.tap();
    assert.match(p.button.lastChild.textContent, /blocked/); assert.equal(p.tilt.on, false); assert.equal(p.listens(), 0); assert.equal(p.local.values.get('amr:tilt:v1'), 'off');
});

test('Off stays off on the next page, and on again needs one tap', async () => {
    const p = phone(); p.tilt.place(element(), true); await p.tap(); p.hold(50, 0); await p.tap();
    assert.equal(p.tilt.on, false); assert.equal(p.listens(), 0); assert.equal(p.tilt.x, 0);
    const next = phone({local:p.local}); next.tilt.place(element(), true); next.hold(50, 0, 1000);
    assert.equal(next.tilt.on, false); assert.ok(next.button.isConnected && next.button.classList.contains('is-off'));
    await next.tap(); next.hold(50, 0); assert.equal(next.tilt.on, true);
    assert.equal(phone({local:p.local}).listens(), 0);
});

test('A desk computer and a reader who wants calm get no sensor and no button', async () => {
    for (const p of [phone({touch:false}), phone({calm:true})]) { p.tilt.place(element(), true); p.hold(50, 20, 1200); assert.equal(p.listens(), 0); assert.equal(p.button.isConnected, false); }
});

test('Readings are never stored', async () => {
    const p = phone(); p.tilt.place(element(), true); await p.tap(); p.hold(50, 0); p.hold(60, 12);
    assert.deepEqual([...p.local.values], []); assert.deepEqual([...p.tab.values.keys()], ['amr:tilt:v1','series:tilt-told']);
});
