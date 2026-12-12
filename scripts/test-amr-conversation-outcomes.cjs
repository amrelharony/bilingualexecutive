const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../js/mascot/book-chat.js'), 'utf8');
function fixture() {
    const storage = new Map(), requests = [], window = {};
    const localStorage = {
        getItem:key => storage.get(key),
        setItem:(key, value) => storage.set(key, value),
        removeItem:key => storage.delete(key)
    };
    const fetch = async (url, options) => {
        requests.push({url, ...JSON.parse(options.body)});
        const data = JSON.stringify({choices:[{delta:{content:'From the book.'}}]});
        return new Response('data: ' + data + '\n\ndata: [DONE]\n\n');
    };
    vm.runInNewContext(source, {window, localStorage, fetch, AbortController, TextDecoder, setTimeout, clearTimeout, performance});
    return {chat:window._BookChat, storage, requests};
}

test('each board member asks distinct questions, responds to the pitch and ends with a usable recap', () => {
    const {chat, storage, requests} = fixture();
    const roles = chat.boardroomRoles;
    assert.equal(roles.length, 4);
    const openings = new Set();
    for (const {id, title} of roles) {
        const pitch = chat.rehearse(id, '4× friction');
        assert.equal(pitch.title, title);
        assert.match(pitch.opening, /4× friction/);
        openings.add(pitch.opening);
        assert.equal(pitch.respond('  '), '');
        const answers = [];
        for (let i = 1; i <= 3; i++) {
            assert.equal(pitch.round, i);
            assert.equal(pitch.done, false);
            answers.push(pitch.example);
            const response = pitch.respond(pitch.example);
            assert(response.includes(answers.at(-1)));
            assert.doesNotMatch(response, /One gap|Revisit/);
        }
        assert.equal(pitch.done, true);
        assert.equal(pitch.respond('one more answer'), '');
        for (const answer of answers) assert(pitch.notes.includes(answer));
    }
    assert.equal(openings.size, roles.length);
    assert.equal(storage.size, 0);
    assert.equal(requests.length, 0);
    assert.equal(chat.chatHistory.length, 0);
});

test('a boardroom run identifies missing evidence, limits and accountability without awarding a pass', () => {
    const {chat} = fixture();
    const pitch = chat.rehearse('cro');
    assert.match(pitch.respond('This should be easy'), /numerical limit/);
    assert.match(pitch.respond('Keep going'), /pause/);
    assert.match(pitch.respond('Eventually'), /Who will bring us the evidence/);
    assert.equal(pitch.notes.match(/Revisit this/g).length, 3);
    assert.doesNotMatch(pitch.notes, /all three cues/);
    assert.throws(() => chat.rehearse('constructor'), /Unknown boardroom role/);
    assert.equal(chat.rehearse('cto').notes, '');
});

test('perspective cards preserve text and paragraph breaks and never infer a second perspective', () => {
    const {chat} = fixture();
    const two = chat.answerParts('First\n\nSecond\nBusiness · Fewer delays\nTechnology · Faster API\nTogether · Agree on a threshold');
    assert.deepEqual(Array.from(two, part => part.title), ['', 'Business', 'Technology', 'Together']);
    assert.equal(two[0].copy, 'First\n\nSecond');
    const single = chat.answerParts('Business · Review <a> & the cost');
    assert.equal(single.length, 1);
    assert.equal(single[0].copy, 'Review <a> & the cost');
});

test('Ask sends only the scoped conversation to the server, never local rehearsal or another task', async () => {
    const {chat, storage, requests} = fixture();
    const pitch = chat.rehearse('cfo', 'Private meeting');
    pitch.respond('A private proposal');
    const run = async (question, history) => {
        let result;
        await chat.streamChat(question, null, (answer, matches, info) => {
            result = {answer, source:info.source};
        }, assert.fail, 'Business perspective', history);
        assert.deepEqual(result, {answer:'From the book.', source:'server'});
    };
    const first = [];
    await run('First task', first);
    await run('First follow-up', first);
    await run('Second task', []);
    assert.equal(storage.size, 0);
    await run('A general question');
    assert.deepEqual(requests.map(request => request.history.length), [0, 2, 0, 0]);
    assert.match(requests[0].context, /Business perspective/);
    assert.doesNotMatch(JSON.stringify(requests), /private/i);
    assert.equal(storage.size, 1);
    assert.doesNotMatch([...storage.values()][0], /private|task|follow-up/i);
    chat.clearHistory();
    assert.equal(storage.size, 0);
});
