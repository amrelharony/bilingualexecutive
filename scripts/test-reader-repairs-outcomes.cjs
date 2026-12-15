'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const source = readFileSync(join(__dirname, '../js/components/shared/academy-advanced.js'), 'utf8');

function reader(files = new Map()) {
    const events = new Map();
    let time = 1000;
    const tab = {
        app: {acPlaying: false},
        hidden: false,
        deny: false,
        advance(seconds) { time += seconds * 1000; },
        event(name, detail) { events.get(name)(detail); },
        addEventListener(name, callback) { events.set(name, callback); },
        querySelector() { return null; }
    };
    runInNewContext(source, {
        document: tab, window: tab, history: {}, location: {hash: ""},
        localStorage: {
            getItem: key => files.get(key),
            setItem(key, data) {
                if (tab.deny) throw Error('Quota exceeded');
                files.set(key, data);
            }
        },
        Date: class extends Date { static now() { return time; } },
        setInterval() {}, clearInterval() {}, clearTimeout() {},
        Alpine: {
            store(name, value) { if (name === 'academy') tab.store = value; },
            $data: () => tab.app
        }
    });
    tab.event('alpine:init');
    tab.store.init();
    return tab;
}

test('browser Forward restores the 3D preview only in the reader', () => {
    const tab = reader();
    let opens = 0;
    const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
    assert.match(html, /<button[^>]+class="book-preview-toggle"/);
    tab.querySelector = selector => selector === '.book-preview-toggle'
        ? {click() { opens++; }} : null;
    tab.app.viewMode = 'ebook';
    tab.event('popstate', {state:{bookOverlay:'book-preview'}});
    assert.equal(opens, 1);
    tab.app.viewMode = 'tools';
    tab.event('popstate', {state:{bookOverlay:'book-preview'}});
    assert.equal(opens, 1);
});

test('bookmark edits merge changes made since another tab opened', () => {
    const files = new Map();
    const first = reader(files).store, second = reader(files).store;
    first.toggleBookmark(1);
    second.toggleBookmark(2);
    first.toggleBookmark(3);
    assert.deepEqual([...first.bookmarks], [1, 2, 3]);
    second.toggleBookmark(1);
    assert.deepEqual([...second.bookmarks], [2, 3]);
});

test('storage failures preserve the original bookmark, card and quiz attempt until retry', () => {
    const tab = reader(), a = tab.store;
    tab.deny = true;
    a.toggleBookmark(1);
    assert.ok(a.bookmarkWarning);
    assert.equal(a.isBookmarked(1), false);
    assert.equal(a.gradeFlashcard(1, 0, 5), false);
    assert.ok(a.gradeWarning);
    a.quiz.chapterId = 1;
    a.quiz.answers = [{isCorrect: true}];
    a.finishQuiz();
    assert.equal(a.quiz.unsaved, true);
    assert.equal(a.quizScores[1], undefined);
    tab.deny = false;
    a.finishQuiz();
    assert.equal(a.quiz.unsaved, false);
    assert.equal(a.quizScores[1].attempts, 1);
    assert.equal(a.quizScores[1].last, 20);
    assert.equal(a.gradeFlashcard(1, 0, 5), true);
    a.toggleBookmark(1);
    assert.equal(a.isBookmarked(1), true);
    assert.equal(a.bookmarkWarning, '');
});

test('chapter study time excludes hidden and idle periods and counts video lessons', () => {
    const tab = reader(), a = tab.store;
    a.startChapterClock(1);
    tab.advance(12);
    tab.hidden = true;
    tab.event('visibilitychange');
    tab.advance(250);
    tab.hidden = false;
    tab.event('visibilitychange');
    tab.advance(94);
    a.flushChapterTime();
    tab.advance(50);
    tab.event('keydown');
    tab.advance(8);
    a.startChapterClock(2);
    assert.equal(a.getTimeSpent()[1], 12 + 90 + 8);
    tab.app.acPlaying = true;
    for (let i = 0; i < 10; i++) {
        tab.advance(15);
        a.flushChapterTime();
    }
    a.stopChapterClock();
    assert.equal(a.getTimeSpent()[2], 150);
});

test('chapter search matches display numbering and pasted titles, with live activity counts', () => {
    const a = reader().store;
    a._metroMapRef = [{chapters: [
        {id: 1, title: 'The Fintech Tsunami', desc: ''},
        {id: 10, title: 'The AI Bank', desc: ''}
    ]}];
    for (const q of ['Chapter 01', ' CHAPTER 1 ', '  The   Fintech\nTsunami  ']) {
        a.searchAcademy(q);
        assert.deepEqual(Array.from(a.search.results, chapter => chapter.id), [1]);
    }
    const latest = () => a.getHeatmapData().flat().filter(day => day.date).at(-1);
    assert.equal(a.actionLabel(latest().count), '1 action');
    a.logActivity('note_save');
    assert.equal(a.actionLabel(latest().count), '2 actions');
});

test('the phone-only AR control includes its visible words in the voice command', () => {
    const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
    const button = html.match(/<button\b[^>]*slot="ar-button"[^>]*>([^<]+)<\/button>/);
    assert.ok(button);
    const spokenName = button[0].match(/aria-label="([^"]+)"/)?.[1] || button[1];
    assert.ok(spokenName.toLowerCase().includes(button[1].trim().toLowerCase()));
});
