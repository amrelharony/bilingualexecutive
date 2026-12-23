const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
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
const {layout, replacement, master, draw, clear} = window.AmrProportions;

test('Every pose has an ordered projection or keeps its original geometry', () => {
    let count = 0, mapped = 0;
    for (const file of Object.keys(sheets)) {
        // The twelve films are shown exactly as drawn.
        if (file.startsWith('motion/')) { assert.equal(layout(file,0),undefined); continue; }
        const cells = spec.atlases[file] ? Buffer.from(spec.atlases[file],'base64').length / 7 : 8;
        for (let i = 0; i < cells; i++) {
            count++;
            const row = replacement(file,i);
            if (row) assert.ok(row.index >= 0 && row.index < row.cols * row.rows);
            const plan = row ? layout(row.file,row.index) : layout(file,i);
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
    assert.equal(count,1805);
    assert.ok(mapped >= 320);
    assert.equal(master.temple,spec.templeWidth);
    for (const [file,i] of [['scenes/listen',1],['life/study',1],['executive/outfits10',0],['tool-actions/ias38',3]]) {
        const {y} = layout(file,i);
        assert.ok(y.some(([,dst])=>dst===master.waist),file);
        assert.ok(y.some(([,dst])=>dst===master.ankle),file);
    }
});

test('Replacement art is stable, including duplicated tool rest frames', () => {
    for (const [name,digest] of [
        ['amr-repairs','418078e04a0b7748640d91b22ed3ae260c41700ca508cbf2389f9924e4ce1a08'],
        ['amr-repairs-b','8c9e8e4f2c59ee40f105f8616c30a5ca829d6ee385645be39f2503a5dcf57cc4']
    ]) {
        assert.equal(createHash('sha256').update(read('assets/'+name+'.webp')).digest('hex'),digest);
    }
    for (const [tool,rest] of Object.entries(spec.restCells)) {
        assert.deepEqual(replacement(...rest),replacement('tool-actions/'+tool,0),tool);
    }
    for (const [tool,index] of [['repair',3],['repair',4],['vendor',2],['vendor',5],['agenticready',5],
        ['readiness',2],['batchgauge',2],['batchgauge',3],['repairkit',0],['fintechplan',0],['mmr',5],['ailockin',5]]) {
        assert.ok(replacement('tool-actions/'+tool,index),tool);
    }
});

test('Replaying tool gestures and switching to chat never leaves a second head layer', () => {
    const sprite = {
        children:new Set(), classList:{contains:name=>name==='amr-page-sprite'},
        dataset:{pose:'tool-result'}, prepend(node) {node.parent=this;this.children.add(node);}
    };
    const tool = {file:'tool-actions/ias38',index:3,position:'0% 100%',cols:3};
    const source = {naturalWidth:576,naturalHeight:512};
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
