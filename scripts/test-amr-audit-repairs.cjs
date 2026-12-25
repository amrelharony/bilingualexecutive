'use strict';
/* Repairs to Amr's chat, guide, comparisons and device sync. Each test runs the
   shipped script and reads what a visitor would see or what the browser would do. */
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const {webcrypto} = require('node:crypto');
const guide = require('../js/mascot/amr-guide.js');
const tutor = require('../js/mascot/amr-tutor.js');
const read = name => readFileSync(join(__dirname, '..', name), 'utf8');

function bookChat(reply) {
    const window = {};
    const fetch = async () => reply === undefined ? new Response('{}', {status:503}) :
        new Response(reply.map(content => 'data: ' + JSON.stringify({choices:[{delta:{content}}]}) + '\n\n').join('') + 'data: [DONE]\n\n');
    runInNewContext(read('js/mascot/book-chat.js'), {window, fetch, AbortController, TextDecoder, setTimeout, clearTimeout,
        performance, localStorage:{getItem:() => null, setItem() {}, removeItem() {}}});
    return window._BookChat;
}
const ask = (chat, question) => new Promise((done, fail) => chat.streamChat(question, null, answer => done(answer), fail));

test('offline, a question outside the book gets the written fallback', async () => {
    const chat = bookChat();
    for (const question of ['What is the capital of France?', 'What is the weather in Cairo?', 'Who won the world cup?',
        'What is a squad?', 'Why is the sky blue?', 'Tell me about France', 'What happened in 2008?', 'What is an apple?',
        'How do I open a bank account?', 'How do I reset my password?']) {
        assert.equal(chat.matchQuery(question).matches.length, 0, question);
        assert.match(await ask(chat, question), /^I don't have a specific answer for that yet/, question);
    }
});

test('offline, the written fallback is in the language of the question', async () => {
    const chat = bookChat();
    for (const question of ['ما هو Kubernetes؟', 'ما معنى blockchain؟', 'كيف أستخدم Microsoft Excel؟'])
        assert.match(await ask(chat, question), /^الدليل المحلي/, question);
    for (const question of ['What does شكرا mean?', 'Explain the word شكرا please'])
        assert.match(await ask(chat, question), /^I don't have/, question);
});

test('a question about the book still finds its own entry first', () => {
    const chat = bookChat();
    const first = question => chat.matchQuery(question).matches[0]?.entry.answer.replace(/<[^>]+>/g, '') || '';
    for (const question of chat.TOPICS) assert.ok(first(question), question);
    for (let n = 1; n <= 10; n++) assert.ok(first('What is chapter ' + n + ' about?').startsWith('Ch.' + n + ' '), 'chapter ' + n);
    for (const [question, answer] of [
        ['What is Green Light?', /^The Green Light Test/], ['What are dumb pipes?', /^The board must monitor/],
        ['What is the volume cap?', /^The Lighthouse Strategy/], ['What is AI?', /Agentic AI/],
        ['What is it about?', /^The Bilingual Executive/], ['Tell me about it', /^The Bilingual Executive/],
        ['Who is this book for?', /^It's written for/], ["who it's for", /^It's written for/],
        ['Who should read it?', /^It's written for/], ['Why should I read it?', /^You'll learn/],
        ['Where do I start?', /^Start by diagnosing/], ['swamp', /Data Swamp/], ['What is Gemba walk?', /Gemba Walk/],
        ['اشرح لي Data Contracts من فضلك', /^Data Contracts/], ['What does parallel running mean?', /^The Lighthouse Strategy/],
        ['How do agents talk to banks?', /Agentic AI/], ['Who reads it?', /^It's written for/], ['Is this for bankers?', /^It's written for/],
        ['What is this site?', /^This companion app/]
    ]) assert.match(first(question), answer, question);
    // The Arabic question mark and the lengthened letter do not hide an English term.
    assert.ok(chat.matchQuery('ما هو الـvalue stream؟').matches.some(match => /value stream/i.test(match.entry.answer)));
    for (const question of ['How do I get regulatory approval?', 'Why do sprints fail?', 'Why do databases matter?'])
        assert.ok(first(question), question);
});

test('long numbers and table rows survive streaming, and a stuck phrase is still cut', async () => {
    const stream = text => ask(bookChat(text.match(/[\s\S]{1,4}/g)), 'How big is the market?');
    const trillion = 'Banks move about $1,000,000,000,000 a day through payment rails.';
    assert.equal(await stream(trillion), trillion);
    const table = '| A | B | C | D | E |\n| --- | --- | --- | --- | --- |\n| 1 | 0 | 0 | 0 | 0 |\n| Risk | Low | Low | Low | Low |\nPick B.';
    assert.equal(await stream(table), table);
    const stuck = await stream('Start with ' + 'the bank '.repeat(40));
    assert.ok(stuck.length < 200, stuck);
});

// The chat window needs a whole page. Its two text helpers do not.
const chatWindow = read('js/mascot/mascot-assistant.js');
const cut = (from, to) => chatWindow.slice(chatWindow.indexOf(from), to ? chatWindow.indexOf(to) : chatWindow.lastIndexOf('})();'));
const renderText = runInNewContext('(' + cut('function renderText(text) {') + ')');

test('a numbered list keeps counting across blank lines', () => {
    const starts = text => [...renderText(text).matchAll(/<ol start="(\d+)">(.*?)<\/ol>/g)].map(m => [Number(m[1]), m[2].match(/<li>/g).length]);
    assert.deepEqual(starts('1. One\n\n2. Two\n\n3. Three'), [[1,1],[2,1],[3,1]]);
    assert.deepEqual(starts('1. One\n2. Two\n3. Three'), [[1,3]]);
    assert.deepEqual(starts('Risks:\n1. One\nMore detail.\n2. Two'), [[1,1],[2,1]]);
    assert.deepEqual(starts('1. One\n1. Two'), [[1,2]], 'repeated ones are numbered by the list');
});

test('multiplication signs stay in a formula and italics still work', () => {
    for (const formula of ['Value = 5 * 3 * 2 days.', 'Cost = 5*3*2.', 'a*b*c']) assert.equal(renderText(formula), formula);
    assert.equal(renderText('This is *important* now'), 'This is <em>important</em> now');
    assert.equal(renderText('(*note*) and **bold**'), '(<em>note</em>) and <strong>bold</strong>');
    assert.equal(renderText('* Pick *one* thing\n* Test it'), '<ul><li>Pick <em>one</em> thing</li><li>Test it</li></ul>');
});

test('each message is laid out in its own language', () => {
    const window = {AmrCharacter:{language:text => {
        const count = re => (text.match(re) || []).length;
        return count(/[\u0621-\u064a]/g) * 1.3 > count(/[a-z]/gi) ? 'ar-EG' : 'en-US';
    }}};
    const setDirection = runInNewContext('(' + cut('function setDirection(message) {', 'function appendMessage(') + ')', {window});
    const message = {removeAttribute(name) { delete this[name]; }};
    const layout = text => { message.textContent = text; setDirection(message); return [message.dir, message.lang]; };
    const arabic = ['rtl', 'ar'], english = [undefined, undefined];
    assert.deepEqual(layout('ما هي فكرة Green Light في الكتاب؟'), arabic);
    assert.deepEqual(layout('ما هي Green Light Test و Data Contracts؟'), arabic);
    assert.deepEqual(layout('Green Light Test هو اختبار من عشر نقاط لاختيار المشروع الأول.'), arabic);
    assert.deepEqual(layout('Data Contracts are explicit agreements.'), english, 'an English answer after an Arabic one');
    assert.deepEqual(layout('What does مرابحة mean?'), english);
    assert.deepEqual(layout('1,000'), english);
});

function comparisons() {
    const window = {};
    runInNewContext(read('js/mascot/amr-comparisons.js'), {window, document:{}});
    return window.AmrComparisons;
}
const snapshot = (caption, metric, tool = 'vsfunding') => ({tool, taskKey:'same', kind:'result', tone:'neutral',
    fingerprint:caption, caption, metric, measures:[], nextStep:'Review.'});

test('a loss carries its sign before the dollar everywhere Amr writes it', () => {
    const {compare} = comparisons();
    const delta = value => ({label:'Projected funding delta', unit:'$', value});
    const loss = compare(snapshot('Before', delta(107401200)), snapshot('After', delta(-750000000)));
    assert.match(loss.summary, /fell from \$107,401,200 to −\$750,000,000\./);
    assert.equal(loss.cue, 'Projected funding delta $107,401,200 → −$750,000,000');
    const net = value => ({label:'Annual net benefit', unit:'$M', value});
    assert.match(compare(snapshot('Before', net(-2.5), 'onyx'), snapshot('After', net(4), 'onyx')).summary, /rose from −\$2\.5M to \$4M\./);

    const readers = {};
    let state;
    runInNewContext(read('js/mascot/amr-outcomes-forge.js'), {window:{AmrOutcomeReaders:readers, Alpine:{$data:() => state}}});
    state = {result:{verdict:'STAY PROJECT-FUNDED', totalDelta:-750e6}};
    assert.equal(readers.vsfunding().caption, 'STAY PROJECT-FUNDED · −$750M projected delta');
    state = {result:{verdict:'CONVERT NOW', totalDelta:107.4e6}};
    assert.equal(readers.vsfunding().caption, 'CONVERT NOW · $107.4M projected delta');
    state = {result:{classification:'WEAK', correlation:-.35}};
    assert.equal(readers.velvalue().caption, 'WEAK · correlation -0.35', 'only money moves its sign');

    const inputs = {revenue_generated:0, cost_avoided:150000, squad_cost_per_week:15000, duration_weeks:12, software_cost:25000};
    const lines = guide.explain({id:'roi', fields:Object.entries(inputs).map(([key, start]) => ({path:'inputs.' + key, start})),
        before:{stage:{results:{annualValue:150000, totalInvestment:205000}},
            metrics:[{label:'First-year ROI', unit:'%', value:-26.829}, {label:'Net benefit', unit:'$', value:-55000}]}}, null);
    assert.ok(lines.includes('Year one · $150,000 − $205,000 = −$55,000.'), lines.join('\n'));
});

const optionModel = {
    fields:[{path:'answers.hippo', label:'HIPPO Test', values:[3,1], start:3,
        names:['We debate it, but usually defer to rank.', 'The SVP wins immediately; the data is ignored.']}],
    before:{metrics:[{label:'Net', unit:'$', value:-15}]},
    trial:() => ({metrics:[{label:'Net', unit:'$', value:-130}]})
};
test('a sentence ends with one full stop', () => {
    const {compare} = comparisons();
    const stays = snapshot('Margin stays positive in the 10-year model.', null, 'dumbpipecost');
    const months = snapshot('Months to negative margin: 101', null, 'dumbpipecost');
    assert.equal(compare(months, stays).summary,
        'Previously: Months to negative margin: 101. This run: Margin stays positive in the 10-year model.');
    assert.equal(compare(stays, months).summary,
        'Previously: Margin stays positive in the 10-year model. This run: Months to negative margin: 101.');
    assert.equal(guide.demonstration(optionModel).text,
        'Trial · HIPPO Test We debate it, but usually defer to rank. → The SVP wins immediately; the data is ignored. Net changes by -130 − (-15) = −$115.');
    assert.equal(tutor.experiment(optionModel, 0, 1).text,
        'HIPPO Test · We debate it, but usually defer to rank. → The SVP wins immediately; the data is ignored. Net · −$15 → −$130 (−$115).');
});

test('Phygital Branch reports more than 100% when the plan does not fit, and Amr says so', () => {
    let create;
    const noop = () => {};
    runInNewContext(read('js/components/forge/phygital-branch.js'), {window:{}, document:{addEventListener:(_, run) => run()},
        setTimeout:run => run(), Alpine:{data:(_, make) => { create = make; }, store:() => ({trackToolUse:noop})}});
    const branch = Object.assign(create(), {$nextTick:noop});
    branch.current.sqFt = 1000;
    branch.calculate();
    assert.equal(branch.result.utilizationPct, 170);
    assert.doesNotMatch(guide.rules.phygital, /\bcap\b/i);
    assert.match(guide.rules.phygital, /Above 100% the plan does not fit/);
});

// One linked browser with a live channel the test can drop and restore.
async function linked({pathname = '/', connect = true} = {}) {
    const items = new Map(), timers = new Map();
    let ticket = 0, status;
    const storage = {get length() { return items.size; }, key:n => [...items.keys()][n], getItem:key => items.get(key) ?? null,
        setItem:(key, value) => items.set(key, String(value)), removeItem:key => items.delete(key)};
    const channel = {on:() => channel, subscribe(report) { status = report; return channel; }, send:async () => {}};
    const window = Object.assign(new EventTarget(), {localStorage:storage, sessionStorage:storage,
        AmrComparisons:{compare:() => null}, Alpine:{store:() => ({supabaseUrl:'https://local.example', supabaseKey:'anon',
            supabase:{channel:() => channel, removeChannel:async () => {}}})}});
    const epoch = webcrypto.randomUUID();
    const fetch = async url => ({ok:true, json:async () => url.endsWith('amr_qr_pair') ?
        {expiresAt:Date.now() + 300000, serverNow:Date.now()} : {epoch, rows:[], nextCursor:null, reset:false, serverNow:Date.now()}});
    const env = {window, localStorage:storage, document:new EventTarget(), navigator:{onLine:true}, crypto:webcrypto, Event, AbortController,
        TextEncoder, performance, btoa, atob, fetch, location:{origin:'https://app.example', pathname},
        setTimeout(run, wait) { timers.set(++ticket, wait); return ticket; }, clearTimeout(id) { timers.delete(id); }};
    for (const file of ['js/components/shared/storage-helpers.js', 'js/mascot/amr-result-memory.js', 'js/mascot/amr-memory-sync.js'])
        runInNewContext(read(file), env, {filename:file});
    await window.AmrMemorySync.create();
    for (let n = 0; n < 100 && !status; n++) await new Promise(resolve => setTimeout(resolve, 2));
    if (connect) status('SUBSCRIBED');
    return {sync:window.AmrMemorySync, status:value => status(value), next:() => [...timers.values()]};
}

test('a live device checks for changes rarely, and often again once its channel drops', async () => {
    const device = await linked();
    assert.deepEqual(device.next(), [30000], 'the first check covers changes made while connecting');
    await device.sync.refresh();
    assert.deepEqual(device.next(), [300000]);
    device.status('CHANNEL_ERROR');
    assert.deepEqual(device.next(), [30000]);
    await device.sync.refresh();
    assert.deepEqual(device.next(), [30000]);
    device.status('SUBSCRIBED');
    assert.deepEqual(device.next(), [30000], 'one more check covers the outage');
    await device.sync.refresh();
    assert.deepEqual(device.next(), [300000]);
});

test('without a live channel a linked device keeps checking every 30 seconds', async () => {
    const device = await linked({connect:false});
    await device.sync.refresh();
    assert.deepEqual(device.next(), [30000]);
});

test('the QR link opens the folder the site is served from', async () => {
    for (const pathname of ['/', '/bilingualexecutive/']) {
        const {sync} = await linked({pathname});
        const {token, url} = await sync.createQrInvite();
        assert.equal(url, 'https://app.example' + pathname + '#amr-link=' + token);
    }
});
