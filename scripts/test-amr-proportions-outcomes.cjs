const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const spec = require('./amr-head-registration.json');
const sheets = require('./amr-figure-hashes.json');
const read = name => readFileSync(join(__dirname, '..', name));
const window = {};
const document = {
    createElement: () => ({
        setAttribute() {},
        getContext: () => ({clearRect() {}, drawImage() {}}),
        remove() { this.parent.children.delete(this); }
    })
};
runInNewContext(read('js/mascot/amr-proportions.js').toString(), {window,document});
const {layout, master, draw, clear} = window.AmrProportions;

test('Every pose has an ordered projection or keeps its original geometry', () => {
    let count = 0, mapped = 0;
    for (const file of Object.keys(sheets)) {
        // Films and tool drawings are shown exactly as drawn. The older tool
        // sheets are only kept for pages that were opened before those.
        if (/^(motion|tools|tool-actions)\/|^amr-kit/.test(file)) { assert.equal(layout(file,0),undefined); continue; }
        const cells = spec.atlases[file] ? Buffer.from(spec.atlases[file],'base64').length / 7 : 8;
        for (let i = 0; i < cells; i++) {
            count++;
            const plan = layout(file,i);
            if (!plan) continue;
            mapped++;
            for (const axis of [plan.x,plan.y]) {
                for (let j = 1; j < axis.length; j++) {
                    const [a,b] = axis[j-1], [c,d] = axis[j];
                    assert.ok(c > a && Math.round(d*2) > Math.round(b*2), file + '/' + i);
                }
            }
        }
    }
    assert.equal(count,677);
    assert.ok(mapped >= 250);
    assert.equal(master.temple,spec.templeWidth);
    for (const [file,i] of [['scenes/listen',1],['life/study',1],['executive/outfits10',0]]) {
        const {y} = layout(file,i);
        assert.ok(y.some(([,dst])=>dst===master.waist),file);
        assert.ok(y.some(([,dst])=>dst===master.ankle),file);
    }
});

test('Replaying a pointing gesture and switching to chat never leaves a second head layer', () => {
    const sprite = {
        children:new Set(), classList:{contains:name=>name==='amr-page-sprite'},
        dataset:{pose:'tool-result'}, prepend(node) {node.parent=this;this.children.add(node);}
    };
    const tool = {file:'executive/controls',index:3,position:'100% 0%',cols:4};
    const source = {naturalWidth:1536,naturalHeight:1024};
    for (let i=0; i<10; i++) draw(sprite,tool,source);
    assert.equal(sprite.children.size,2);
    sprite.dataset.pose='listen';
    draw(sprite,{file:'scenes/listen',index:1,position:'100% 0%',cols:2},{naturalWidth:384,naturalHeight:512});
    assert.equal(sprite.children.size,1);
    draw(sprite,{file:'amr-character',index:0},source);
    clear(sprite);
    assert.equal(sprite.children.size,0);
    assert.equal(sprite.dataset.registration,undefined);
});
