'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync, statSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const file = name => join(__dirname, '..', name);
const read = name => readFileSync(file(name), 'utf8');
const app = read('js/app.js');
const summary = JSON.parse(read('assets/book_summary.json'));
const textApi = context => runInNewContext('({' + app.slice(
    app.indexOf('_textPosition() {'), app.indexOf('async initPdfScrollViewer(')
) + '})', context);

test('every chapter links to its correct heading in the 21-page reflowed summary', () => {
    assert.equal(summary.length, 21);
    const reader = textApi({});
    reader.readBookPdf = page => page;
    for (let id = 1; id <= 10; id++) {
        const page = summary[reader.readSummaryChapter(id) - 1];
        assert.match(page[0].title, new RegExp('^Chapter ' + id + ':'));
        assert.ok(page.some(line => line.heading));
        assert.ok(page.some(line => line.text));
        assert.ok(page.some(line => line.items || line.steps));
    }
    for (const page of summary) {
        assert.ok(page.length);
        for (const line of page) {
            const [key, ...others] = Object.keys(line);
            assert.ok(['title', 'heading', 'text', 'items', 'steps'].includes(key));
            assert.equal(others.length, 0);
            assert.ok([line[key]].flat().every(s => typeof s === 'string' && s.trim().length > 0));
        }
    }
});

test('each of the 134 slides has text, a diagram description, and the displayed PDF size is accurate', () => {
    const reader = textApi({});
    const counts = [14,12,14,12,11,13,13,15,15,15];
    for (const [i, count] of counts.entries()) {
        const id = i + 1;
        const base = 'assets/ch' + String(id).padStart(2, '0') + '/slides';
        const size = suffix => statSync(file(base + suffix)).size;
        assert.equal(reader.slideSize({id}), (size('.pdf') / 1e6).toFixed(1) + ' MB');
        assert.ok(size('.json') < 16000);
        const slides = JSON.parse(read(base + '.json'));
        assert.equal(slides.length, count);
        assert.equal(new Set(slides.map(lines => lines[0].title)).size, count);
        for (const [title, body, figure] of slides) {
            assert.ok(title.title.trim().length > 0);
            assert.ok((body.text || body.items.join(' ')).trim().length > 50);
            assert.ok(figure.visual.trim().length > 30);
        }
    }
});

test('a text anchor survives reflow, falls back to relative progress and resets on start over', () => {
    let height = 200;
    const area = {
        scrollTop: 410, clientHeight: 550,
        get scrollHeight() { return height * 12; },
        getBoundingClientRect: () => ({top:70}),
        querySelectorAll: () => Array.from({length:12}, (_, i) => ({
            getBoundingClientRect() {
                const top = 70 + i * height - area.scrollTop;
                return {top, height, bottom:top + height};
            }
        }))
    };
    const api = textApi({document:{getElementById:() => area}});
    api.pdfViewer = {textMode:true, textLines:[{text:'test'}], zoom:1};
    api.pdfState = {pageNum:5};
    const anchor = api._textPosition();
    assert.equal(anchor.index, 2);
    assert.equal(anchor.page, 5);
    height = 450;
    area.scrollTop = 0;
    api._restoreTextPosition(anchor);
    assert.equal(area.scrollTop, 922.5);
    assert.equal(api._textPosition().index, 2);
    api._restoreTextPosition({index:100, ratio:.5});
    assert.equal(area.scrollTop, (area.scrollHeight - area.clientHeight) / 2);
    api._restoreTextPosition(null);
    assert.equal(area.scrollTop, 0);
});

test('a cached page waits for the dialog to be visible before restoring its paragraph', async () => {
    const area = {clientHeight:0, scrollTop:999, querySelectorAll:() => []};
    const api = textApi({
        document:{getElementById:() => area},
        requestAnimationFrame(fn) { area.clientHeight = 480; fn(); },
        readerPages:summary
    });
    api.pdfViewer = {textMode:true, textRequest:0};
    api.pdfState = {pageNum:1};
    api._saveReadingPosition = () => {};
    api.$nextTick = async () => {};
    await api.readPageText();
    assert.equal(area.scrollTop, 0);
    assert.equal(api.pdfViewer.restoring, false);
});
