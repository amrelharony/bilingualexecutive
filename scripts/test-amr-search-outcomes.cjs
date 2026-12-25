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
const view = {metroMap:literal('metroMap: [', '[', ']'), tools:literal('\ntools: {', '{', '}'), districtStarts:literal('districtStarts: {', '{', '}')};
const {intent} = require('../js/mascot/amr-guide.js');
const window = {Alpine:{$data:() => view}, AmrGuide:{intent}};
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

test('chapters asked for by number are the ones listed', () => {
    for (const [query, ids] of [['chapters 2 and 3', [2, 3]], ['chapters 2, 3 & 5', [2, 3, 5]], ['chapters 2-4', [2, 3, 4]], ['chapters 2 to 4', [2, 3, 4]],
        ['compare chapter 2 with chapter 5', [2, 5]], ['first chapter', [1]], ['the 5th chapter', [5]], ['last chapter', [10]], ['chapter 99', []],
        ['chapters 1 through 4', [1, 2, 3, 4]], ['first three chapters', [1, 2, 3]], ['last two chapters', [9, 10]], ['chapter no. 8', [8]],
        ['chapter number eight', [8]], ['الفصل ٨', [8]], ['work through chapter 3', [3]]]) {
        const found = find(query);
        assert.deepEqual([found.chapters, found.tools, Boolean(found.note)], [ids, [], ids.length === 1], query);
    }
    assert.equal(find('first 90 days').chapters.includes(1), false, 'first belongs to a chapter only next to the word');
});

test('small words, plurals and marks do not change what is found', () => {
    for (const mark of ['?', '…', '؟']) assert.deepEqual([find(mark).chapters, find(mark).tools], [[], []], mark);
    assert.deepEqual(find('print the book').tools, [], '“print” is not “sprint”');
    assert.equal(find('sprint').tools[0], 'Sprint Check');
    assert.equal(find('data contracts').tools[0], 'Data Contract');
    for (const verb of ['covers', 'discusses', 'deals with', 'talks about', 'explains', 'mentions'])
        assert.deepEqual(find('Which chapter ' + verb + ' culture?').chapters, find('culture').chapters, verb);
    for (const query of ['Summarize the book', 'summarise the book']) assert.match(find(query).note, /^The Bilingual Executive/, query);
    assert.match(find('Explore a framework').note, /main frameworks/);
    for (const query of ['Who are you?', 'What’s your name?', 'Introduce yourself']) assert.match(find(query).note, /^I’m Amr/, query);
});

test('a joined name is found in two words, and a lettered tool among its few', () => {
    for (const [query, label] of [['light house', 'Lighthouse'], ['road map', 'Scale Roadmap'], ['fin ops', 'FinOps Audit']])
        assert.equal(find(query).tools[0], label, query);
    for (const query of ['tool c', 'book tool c']) {
        const {tools} = find(query);
        assert.ok(tools.length < 10 && /^Tool C/.test(tools[0]), query + ' lists ' + tools.length);
    }
    assert.ok(find('tool e').tools.length < 10);
});

test('a note is listed with the chapters it names', () => {
    const {note, chapters} = find('Where do I start?');
    assert.deepEqual(chapters, Array.from(note.matchAll(/Ch\.(\d+)/g), ([, id]) => Number(id)));
    assert.ok(chapters.length > 1);
});

test('the chapter shown for a tool is the one its shelf in the toolkit has', () => {
    const env = {window, appShell:{}, chat:window._BookChat};
    runInNewContext(section('  function shelfChapter(', '\n  }\n') + '\n  }\nthis.shelf = shelfChapter;', env);
    for (const [group, starts] of Object.entries(view.districtStarts)) {
        let chapter;
        for (const {id} of view.tools[group]) {
            chapter = starts[id] || chapter;
            assert.equal(env.shelf(id), Number(chapter) || 0, id);
        }
    }
    assert.equal(env.shelf('no-such-tool'), 0);
});

test('a lesson opened from the chat keeps the page the reader came from', () => {
    const open = (state, hash = '') => {
        const calls = [], clicks = [];
        const env = {appShell:{}, chatEntry:null, location:{hash}, readable:() => true, setTimeout() {}, requestAnimationFrame:run => run(),
            history:{state:{bookSection:'radar'}, pushState:() => calls.push('keep')}, panel:{close:() => calls.push('close')},
            window:{addEventListener:(type, run) => clicks.push([type, run]), removeEventListener() {}},
            view:{...state, navigateToSection:name => calls.push(name), openChapter:id => calls.push(id)}};
        runInNewContext(section('  const lessonShown =', '  // The lesson is drawn a moment') + section('  // Closing chat goes back over', '\n  }\n') +
            '\n  }\nfunction focusLesson(_, id) { focused = id; }\nvar focused; openLesson(view, {id:2}); this.at = focused;', env);
        assert.equal(env.at, 2, 'focus goes to the lesson');
        return {calls, clicks};
    };
    assert.deepEqual(open({viewMode:'academy', activeChapterId:1}).calls, [2, 'close'], 'Back returns to lesson 1');
    assert.deepEqual(open({viewMode:'academy', activeChapterId:2}).calls, ['close'], 'it is open already');
    assert.deepEqual(open({viewMode:'ebook', activeChapterId:null}).calls, ['academy', 2, 'close']);
    const tool = open({viewMode:'tools', activeChapterId:2}, '#tool/dataswamp');
    assert.deepEqual(tool.calls, ['keep', 'academy', 2, 'close'], 'Back returns to the tool');
    const [[type, repeat]] = tool.clicks, stopped = [];
    const click = detail => repeat({detail, preventDefault:() => stopped.push(detail), stopImmediatePropagation() {}});
    [0, 1, 2].forEach(click);
    assert.deepEqual([type, stopped], ['click', [2]], 'the second half of a double click presses nothing');
});

// The list of results, on a page made of plain objects.
function element(tag = 'div') {
    const el = {tag, children:[], dataset:{}, style:{}, hidden:false, textContent:'', innerHTML:'', dir:'', lang:'', scrollTop:0, listeners:{},
        classList:{toggle() {}}, append(...items) { el.children.push(...items); }, replaceChildren(...items) { el.children = items; },
        addEventListener(type, run) { el.listeners[type] = run; }, focus() { el.focused = true; }, parts:{},
        querySelector(name) { return el.parts[name] ||= element(); },
        get firstElementChild() { return el.querySelector(':first'); }, get lastElementChild() { return el.querySelector(':last'); }};
    return el;
}
function results(query, vip = true) {
    const opened = [], env = {window:{...window, matchMedia:() => ({matches:true})}, document:{createElement:element}, appShell:{},
        chat:window._BookChat, dialogue:window.AmrDialogue, finder:element(), finderQuery:element('input'), input:element('input'), log:{}, modeButton:{},
        popular:new Map([['roi', 'Work out a return']]), searchNote() {}, react:kind => opened.push(['react', kind]), readable:() => vip,
        openLesson:(_, chapter) => opened.push(['chapter', chapter.id]), openTool:(_, group, tool) => opened.push(['tool', group, tool.id])};
    env.showFinder = (open, focus, source, text = '') => { env.finderQuery.value = text; return env.renderMatches(); };
    runInNewContext(section('  function findInBook(', '  function openTool(') + section('  function renderMatches(', '  function showFinder(') +
        section('  function showResults(', '  // ') + '\nthis.showResults = showResults; this.renderMatches = renderMatches;', env);
    env.showResults(query);
    const part = name => env.finder.querySelector(name);
    return {opened, count:part('.amr-tool-count'), note:part('.amr-book-note'), rows:part('.amr-tool-matches').children,
        title:row => row.firstElementChild.textContent};
}

test('a typed question fills the list with links that open what they name', () => {
    const list = results('data contracts');
    assert.equal(list.note.hidden, false);
    assert.match(list.note.lastElementChild.innerHTML, /Data Contracts/);
    assert.deepEqual(list.rows.slice(0, 2).map(list.title), ['Chapter 5 · ' + view.metroMap.flatMap(part => part.chapters)[4].title, 'Data Contract']);
    let stopped = 0;
    list.rows[0].listeners.click({preventDefault() { stopped++; }});
    list.rows[1].listeners.click({preventDefault() { stopped++; }});
    list.rows[1].listeners.click({ctrlKey:true, preventDefault() { stopped++; }});
    assert.equal(stopped, 2, 'a new tab stays the browser’s to open');
    assert.deepEqual(list.opened.map(call => call[0]), ['react', 'chapter', 'tool']);
    assert.equal(list.opened[1][1], 5);
});

test('a list without results says so in the reader’s language and offers a way on', () => {
    const none = results('What is the capital of France?');
    assert.match(none.count.textContent, /^No matches/);
    assert.deepEqual([none.count.lang, none.count.dir, none.note.hidden], ['', '', true]);
    assert.deepEqual(none.rows.map(row => row.textContent), ['Show popular tasks']);
    assert.deepEqual(none.opened, [['react', 'nothing']]);
    const arabic = results('ما هو المشمش');
    assert.deepEqual([arabic.count.lang, arabic.count.dir], ['ar', 'rtl']);
    for (const word of arabic.count.textContent.match(/[a-z]+/g)) assert.ok(find(word).tools.length, 'the suggested search works: ' + word);
});

// The send button, with the parts of the page it changes.
function composer(mode = 'ask') {
    const calls = [], note = name => (...args) => { calls.push([name, ...args]); };
    const env = {window, appShell:{}, dialogue:window.AmrDialogue, chat:window._BookChat, mode, context:{}, session:null,
        focusCard:{}, input:{value:'', maxLength:500}, voiceStatus:{}, rehearsal:null, panel:{open:true},
        sceneCommand:() => null, resultIntent:() => '', resultAnswer:() => '', animatedChat:() => false, setDirection() {},
        refreshContext() {}, stopVoice() {}, showPrompts() {}, updateSend() {}, initialPrompts() {}, labelAnswer() {}, revealReply() {},
        chooseMode:note('mode'), gesture() {}, stopPresentation() {}, prompts:{replaceChildren() {}}, action:note('button'),
        beginConversation:note('conversation'), appendMessage:(who, text) => { calls.push([who, text]); return {}; },
        showResults:note('results'), coachAnswer:note('coach'), speakResults:note('spoken'), react:note('react'),
        fetch:note('network')};
    runInNewContext(section('  const modes = {', '  };') + '};' + section('  function sceneCommand(', '\n  }\n') + '\n  }\n' + section('  function submitQuestion(', '  function bookReply(') + '\nthis.send = submitQuestion; this.bookReply = undefined;', env);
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

test('the name of a chapter or tool is searched, also when it sounds like a mode', () => {
    const chapters = view.metroMap.flatMap(part => part.chapters).map(({title}) => title);
    for (const label of [...chapters, ...Object.values(view.tools).flat().map(tool => tool.label)]) {
        const {env, calls} = composer();
        env.send(label);
        assert.deepEqual(calls, [['results', label]], label);
    }
    const short = composer();
    short.env.send('Quiz me');
    assert.deepEqual(short.calls, [['mode', 'teach', 'Quiz me']]);
});

test('a question that may want a mode offers the mode and the search', () => {
    for (const question of ['How do I calculate ROI?', 'Show me how to improve data quality']) {
        const {env, calls} = composer();
        env.send(question);
        assert.deepEqual(calls.map(call => call[0]), ['button', 'button'], question);
        assert.equal(calls[1][1], 'Search instead', question);
        calls[1][3]();
        assert.deepEqual(calls.at(-1), ['results', question]);
    }
});

test('a spoken question is answered with the note, then buttons to open what fits', () => {
    const calls = [], env = {window, appShell:{}, chat:window._BookChat, dialogue:window.AmrDialogue, popular:new Map(), modeButton:{}, prompts:{replaceChildren() {}},
        appendMessage:(who, text) => { calls.push(['says', text]); return {}; }, bookReply:(_, note) => calls.push(['note', note.answer]),
        action:label => calls.push(['button', label]), openLessonAction:(_, chapter) => calls.push(['button', 'Chapter ' + chapter.id]),
        labelAnswer() {}, react() {}, finishReply() {}};
    runInNewContext(section('  function findInBook(', '  function openTool(') + section('  function speakResults(', '\n  }\n') + '\n  }\nthis.speak = speakResults;', env);
    env.speak('data contracts');
    assert.match(calls[0][1], /Data Contracts/);
    assert.deepEqual(calls.slice(1).map(call => call[1]), ['Chapter 5', 'Data Contract', 'Data Canvas', 'Data Product', 'See all results']);
    calls.length = 0;
    env.speak('What is the capital of France?');
    assert.deepEqual(calls.map(call => call[0]), ['says', 'button']);
    assert.match(calls[0][1], /^No matches/);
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
        'human-ai/mentor.js', 'human-ai/mentor-answers.js', 'human-ai/mentor-search.js', 'human-ai/search-index.js', 'human-ai/mentor-voice.js'])
        assert.doesNotMatch(read(file), /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\/api\//, file);
    for (const file of ['js/mascot/mascot-assistant.js', 'human-ai/mentor.js']) {
        assert.match(read(file), /What you type stays on this device/, file);
        assert.doesNotMatch(read(file), /may use AI|AI answer|AI unavailable/i, file);
    }
});
