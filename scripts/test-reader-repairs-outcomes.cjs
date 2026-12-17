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
        location: {hash: ""},
        hidden: false,
        deny: false,
        advance(seconds) { time += seconds * 1000; },
        event(name, detail) { events.get(name)(detail); },
        addEventListener(name, callback) { events.set(name, callback); },
        querySelector() { return null; }
    };
    runInNewContext(source, {
        document: tab, window: tab, history: {}, location: tab.location,
        localStorage: {
            getItem: key => files.get(key),
            removeItem: key => files.delete(key),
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

test('Forward reopens a glossary summary without reviving other documents in a tool', () => {
    const tab = reader();
    const url = 'assets/book_summary.pdf';
    const opened = [];
    tab.location.hash = '#tool/glossary';
    Object.assign(tab.app, {
        currentTab:'glossary', viewMode:'tools', bookConfig:{pdfPath:url},
        viewer:{url,title:'Executive Summary',type:'pdf'},
        openViewer(...args) { opened.push(args); }
    });
    const forward = () => tab.event('popstate', {state:{bookOverlay:'document-reader'}});
    forward();
    tab.app.viewer.url = 'assets/ch01/slides.pdf';
    forward();
    tab.app.viewer.url = url;
    tab.app.currentTab = 'translator';
    forward();
    tab.location.hash = '#tool/translator';
    forward();
    assert.deepEqual(opened, [[url, 'Executive Summary', 'pdf']]);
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

test('every authored and shuffled quiz resists a fixed answer and retains its explanations', () => {
    const a = reader().store, allIds = new Set();
    let count = 0;
    for (const [chapter, bank] of Object.entries(a.quizData)) {
        const checkBalance = items => {
            for (const slot of [0, 1, 2, 3]) {
                const right = items.filter(q => q.correct === slot).length;
                assert.ok(right > 0 && right < Math.ceil(items.length * .8), 'Chapter ' + chapter + ', option ' + slot);
            }
        };
        checkBalance(bank);
        for (const q of bank) {
            count++;
            assert.equal(new Set(q.opts).size, 4);
            assert.equal(q.ids.length, 4);
            for (const id of q.ids) {
                assert.ok(id && !allIds.has(id), 'Choice ID ' + id);
                allIds.add(id);
            }
        }
        for (let attempt = 0; attempt < 5; attempt++) {
            a.startQuiz(chapter);
            checkBalance(a.quiz.questions);
            for (const q of bank) {
                const current = a.getCurrentQuizQuestion();
                assert.equal(current.q, q.q);
                assert.equal(current.explain, q.explain);
                assert.equal(current.opts[current.correct], q.opts[q.correct]);
                current.ids.forEach((id, n) => assert.equal(current.opts[n], q.opts[q.ids.indexOf(id)]));
                a.submitQuizAnswer(current.correct);
                a.nextQuizQuestion();
            }
            assert.equal(a.quiz.score, bank.length);
            assert.ok(a.quiz.passed);
            a.finishQuiz();
            assert.equal(a.quizScores[chapter].attempts, attempt + 1);
        }
    }
    assert.equal(count, 55);
});

test('a reopened quiz keeps choice IDs, answer letters, feedback and the exact next question', () => {
    const files = new Map(), first = reader(files).store;
    first.startQuiz(2);
    for (const selected of [3, 0, 2]) {
        first.submitQuizAnswer(selected);
        first.nextQuizQuestion();
    }
    const before = JSON.stringify(first.quiz);
    first.closeQuiz();
    const reopened = reader(files).store;
    reopened.startQuiz(2);
    assert.ok(reopened.quiz.resumeOffer);
    reopened.submitQuizAnswer(1);
    reopened.nextQuizQuestion();
    reopened.quiz.resumeOffer = false;
    assert.equal(JSON.stringify(reopened.quiz), before);
    assert.equal(reopened.quiz.currentQ, 3);
    reopened.submitQuizAnswer(0);
    const other = reader(files).store;
    other.startQuiz(2);
    assert.equal(other.quiz.selectedIdx, 0);
    assert.equal(other.quiz.answered, true);
    assert.equal(JSON.stringify(other.quiz.answers), JSON.stringify(reopened.quiz.answers));
    other.startQuiz(1);
    other.submitQuizAnswer(2);
    other.startQuiz(2, true);
    assert.equal(other.quiz.answers.length, 0);
    assert.equal(other.quiz.resumeOffer, false);
    assert.equal(files.has('bilingual_quiz_draft_v1_2'), false);
    other.startQuiz(1);
    assert.equal(other.quiz.selectedIdx, 2);
    assert.ok(other.quiz.resumeOffer);

    const invalid = JSON.parse(files.get('bilingual_quiz_draft_v1_1'));
    invalid.orders[0][2] = 'removed-choice';
    files.set('bilingual_quiz_draft_v1_1', JSON.stringify(invalid));
    other.startQuiz(1);
    assert.equal(other.quiz.resumeOffer, false);
    assert.equal(other.quiz.answers.length, 0);
});

test('coverage shows a real zero, a perfect score and unattempted quizzes distinctly', () => {
    const a = reader().store;
    assert.equal(a.quizCoverage.summary, '0 of 10 attempted');
    for (const chapter of [1, 2]) {
        a.startQuiz(chapter);
        for (const q of a.quiz.questions) {
            a.submitQuizAnswer(chapter === 1 ? (q.correct + 1) % 4 : q.correct);
            a.nextQuizQuestion();
        }
    }
    assert.deepEqual(Array.from(a.quizCoverage.list, row => row.score).slice(0, 3), [0, 100, null]);
    assert.equal(a.quizCoverage.summary, '2 of 10 attempted · 50% average best score');
});

test('again cards and untouched cards stay due while successful reviews are scheduled later', () => {
    const a = reader().store;
    a.gradeFlashcard(1, 0, 0);
    a.gradeFlashcard(1, 1, 4);
    a.gradeFlashcard(1, 2, 5);
    assert.deepEqual([...a.dueCards(1, 4)], [0, 3]);
    assert.equal(a.getDueCount(1, 4), 2);
    assert.equal(a.getDueCount(2, 4), 4);
});
