const assert = require('node:assert/strict');
const test = require('node:test');

global.window = {};
global.document = {baseURI:'https://example.test/'};
require('../js/mascot/amr-link-qr.js');
const {draw, clear} = window.AmrLinkQR;

test('closing an invitation cancels an in-flight draw', async () => {
    const canvas = {getContext() { throw new Error('Canceled draw reached the canvas'); }};
    const loading = draw(canvas, '#pair=sample');
    clear(canvas);
    await loading;
    assert.equal(canvas.width, 0);
    assert.equal(canvas.height, 0);
});

test('a rendered invitation has an opaque white four-module quiet zone', async () => {
    let offsetX = 0, offsetY = 0;
    const painted = [];
    const context = {
        translate(x,y) { offsetX += x; offsetY += y; },
        fillRect(x,y,w,h) { painted.push([this.fillStyle, x + offsetX, y + offsetY, w, h]); }
    };
    const canvas = {getContext() { return context; }};
    await draw(canvas, '#pair=sample');
    const side = canvas.width;
    assert.equal(canvas.height, side);
    assert.deepEqual(painted.shift(), ['#fff', 0, 0, side, side]);
    const dark = painted.filter(([color]) => color === 'black');
    const cell = dark[0][3];
    assert.equal(Math.min(...dark.map(([,x]) => x)), 4 * cell);
    assert.equal(Math.min(...dark.map(([,,y]) => y)), 4 * cell);
    assert.equal(Math.max(...dark.map(([,x,,w]) => x + w)), side - 4 * cell);
    assert.equal(Math.max(...dark.map(([,,y,,h]) => y + h)), side - 4 * cell);
});
