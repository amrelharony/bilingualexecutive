'use strict';
/* The chat's text box finds a chapter, a tool or a note written from the book.
   These tests search the shipped chapters and tools with the shipped code. */
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const read = name => readFileSync(join(__dirname, '..', name), 'utf8');
const source = read('js/mascot/mascot-assistant.js');
const section = (start, end) => {
    const from = source.indexOf(start), to = source.indexOf(end, from);
    assert.ok(from > 0 && to > from, start);
    return source.slice(from, to);
};

// Read one list out of the app, stepping over strings and comments.
const app = read('js/app.js');
function literal(name, open, close) {
    const from = app.indexOf(open, app.indexOf(name));
    let depth = 0, quote = '', at = from;
    for (; at < app.length; at++) {
        const c = app[at];
        if (quote) { if (c === '\\') at++; else if (c === quote) quote = ''; continue; }
        if (c === '"' || c === "'" || c === '`') quote = c;
        else if (c === '/' && app[at + 1] === '/') at = app.indexOf('\n', at);
        else if (c === open) depth++;
        else if (c === close && !--depth) break;
    }
    return runInNewContext('(' + app.slice(from, at + 1) + ')');
}
const view = {metroMap:literal('metroMap: [', '[', ']'), tools:literal('\ntools: {', '{', '}')};
const window = {Alpine:{$data:() => view}};
runInNewContext(read('js/mascot/book-chat.js'), {window, localStorage:{removeItem() {}}});
runInNewContext(read('js/components/shared/tool-finder.js'), {window, document:{addEventListener() {}}});
runInNewContext(read('js/mascot/amr-dialogue.js'), {window});
const finder = {window, appShell:{}, chat:window._BookChat, dialogue:window.AmrDialogue};
runInNewContext(section('  function findInBook(', '  function openTool(') + '\nthis.describe = describeMatches;', finder);
const find = query => {
    const found = finder.findInBook(query);
    return {chapters:Array.from(found.chapters, chapter => chapter.id), tools:Array.from(found.tools, row => row.tool.label),
        note:found.note?.answer.replace(/<[^>]+>/g, '') || '', near:Boolean(found.near), text:finder.describe(found, query)};
};

test('every chapter and every tool can be found by its name', () => {
    const chapters = view.metroMap.flatMap(part => part.chapters), tools = Object.values(view.tools).flat();
    assert.equal(chapters.length, 10);
    assert.ok(tools.length > 150);
    for (const {id, title} of chapters) {
        assert.equal(find(title).chapters[0], id, title);
        for (const query of ['chapter ' + id, 'Ch.' + id, 'What does chapter ' + id + ' say?']) {
            const found = find(query);
            assert.deepEqual([found.chapters, found.tools, Boolean(found.note)], [[id], [], true], query);
        }
    }
    for (const {label} of tools) assert.ok(find(label).tools.includes(label), label);
});

test('a question is searched by the words that name something', () => {
    assert.deepEqual(find('chapter six').chapters, [6]);
    assert.equal(find('table of contents').chapters.length, 10);
    assert.match(find('What is a data contract?').note, /^Data Contracts/);
    assert.match(find('What is the book about?').note, /^The Bilingual Executive/);
    assert.match(find('اشرح لي Data Contracts من فضلك').note, /^Data Contracts/);
    assert.deepEqual(find('How do I improve data quality?').tools, find('improve data quality').tools);
    assert.ok(find('onboarding').tools.includes('Mystery-Shop Test'), 'a tool is found by its task');
});

test('a question outside the book finds nothing and says what to try', () => {
    for (const question of ['What is the capital of France?', 'Who won the world cup?', 'Why is the sky blue?']) {
        const found = find(question);
        assert.deepEqual([found.chapters, found.tools, found.note], [[], [], ''], question);
        assert.match(found.text, /^No matches\. Try a shorter phrase/);
    }
    assert.match(find('ما هو المشمش').text, /^لا توجد نتائج/);
});

test('a partial match is offered as the closest one, never as an answer', () => {
    const found = find('How do I convince my CFO to fund value streams instead of projects?');
    assert.equal(found.near, true);
    assert.ok(found.tools.includes('Value Stream Funding'));
    assert.equal(found.note, '');
    assert.match(found.text, /^No exact match\. (?:This comes|These come) closest\.$/);
});

// The send button, with the parts of the page it changes.
function composer(mode = 'ask') {
    const calls = [], note = name => (...args) => { calls.push([name, ...args]); };
    const env = {window:{...window, AmrGuide:{intent:() => null}}, dialogue:window.AmrDialogue, chat:window._BookChat, mode, context:{}, session:null,
        focusCard:{}, input:{value:'', maxLength:500}, voiceStatus:{}, rehearsal:null, panel:{open:true},
        sceneCommand:() => null, resultIntent:() => '', resultAnswer:() => '', animatedChat:() => false, setDirection() {},
        refreshContext() {}, stopVoice() {}, showPrompts() {}, updateSend() {}, initialPrompts() {}, labelAnswer() {}, revealReply() {},
        beginConversation:note('conversation'), appendMessage:(who, text) => { calls.push([who, text]); return {}; },
        showResults:note('results'), coachAnswer:note('coach'), speakResults:note('spoken'), react:note('react'),
        fetch:note('network')};
    runInNewContext(section('  function submitQuestion(', '  function bookReply(') + '\nthis.send = submitQuestion; this.bookReply = undefined;', env);
    env.bookReply = note('note');
    return {env, calls};
}

test('typed words open the search, and thanks or hello get a short reply', () => {
    const typed = composer();
    typed.env.send('data quality');
    assert.deepEqual(typed.calls, [['results', 'data quality']]);

    for (const [text, reply, kind] of [['Thanks, Amr!', 'You’re welcome.', 'thanks'], ['شكرًا', 'العفو.', 'thanks'], ['Hi', /look it up/, 'greeting']]) {
        const {env, calls} = composer();
        env.send(text);
        assert.deepEqual(calls.map(call => call[0]), ['conversation', 'user', 'bot', 'react'], text);
        if (typeof reply === 'string') assert.equal(calls[2][1], reply); else assert.match(calls[2][1], reply);
        assert.equal(calls[3][1], kind);
    }
    const followed = composer();
    followed.env.send('Thanks, but what if this fails?');
    assert.equal(followed.calls[0][0], 'results', 'a question after thanks is still a search');
});

test('a coaching mode keeps the draft in the coach, and a spoken question is answered aloud', () => {
    const coach = composer('challenge');
    coach.env.send('We should launch in May');
    assert.ok(coach.calls.some(call => call[0] === 'coach' && call[1] === 'We should launch in May'));
    assert.ok(!coach.calls.some(call => call[0] === 'results'));

    const spoken = composer();
    spoken.env.session = {};
    spoken.env.send('data quality');
    assert.equal(spoken.calls.at(-1)[0], 'spoken');
});

test('the chat of either book has no way to send what a reader types', () => {
    for (const file of ['js/mascot/mascot-assistant.js', 'js/mascot/book-chat.js', 'js/mascot/amr-dialogue.js',
        'human-ai/mentor.js', 'human-ai/mentor-answers.js', 'human-ai/mentor-voice.js'])
        assert.doesNotMatch(read(file), /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\/api\//, file);
    for (const file of ['js/mascot/mascot-assistant.js', 'human-ai/mentor.js']) {
        assert.match(read(file), /What you type stays on this device/, file);
        assert.doesNotMatch(read(file), /may use AI|AI answer|AI unavailable/i, file);
    }
});
