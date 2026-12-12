const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');

const root = join(__dirname, '..');
function fixture() {
    const factories = {};
    const Alpine = {
        $data: panel => panel.model,
        data(name, factory) { factories[name] = factory; },
        store: () => ({ trackToolUse() {}, trackCalculation() {} })
    };
    const window = { Alpine };
    const env = { window, Alpine, document: { addEventListener(type, fn) { fn(); } } };
    function load(file) {
        runInNewContext(readFileSync(join(root, file), 'utf8'), env, { filename: file });
    }
    load('js/mascot/amr-outcomes-forge.js');
    return {
        readers: window.AmrOutcomeReaders,
        panel(file, name) {
            load('js/components/forge/' + file + '.js');
            const model = factories[name]();
            model.$nextTick = () => {}; // Focus and scroll happen after the committed calculation.
            return { model };
        }
    };
}

test('every Forge tool in the catalog has a result reader', () => {
    const app = readFileSync(join(root, 'js/app.js'), 'utf8');
    const catalog = app.match(/^\s*forge:\s*\[([\s\S]*?)^\s*\],/m)[1];
    const ids = Array.from(catalog.matchAll(/\{\s*id:\s*'([^']+)'/g), match => match[1]);
    assert.ok(ids.length > 0);
    assert.deepEqual(Object.keys(fixture().readers).sort(), ids.sort());
});

test('ROI reports the calculated loss, gain, and zero-investment verdict', () => {
    const env = fixture();
    const panel = env.panel('lighthouse-roi', 'lighthouseRoiComponent');
    assert.equal(env.readers.roi(panel), null);
    Object.assign(panel.model.inputs, { name: 'Private project', squad_cost_per_week: 0, cost_avoided: 0 });
    for (const [investment, revenue, tone, caption] of [
        [100, 0, 'caution', '-100% year one · no payback'],
        [100, 600, 'positive', '500% year one · 2 mo payback'],
        [0, 600, 'neutral', 'No upfront cost to recover.']
    ]) {
        Object.assign(panel.model.inputs, { software_cost: investment, revenue_generated: revenue });
        panel.model.calculate();
        assert.deepEqual({ ...env.readers.roi(panel) }, { tone, caption });
    }
});

test('Mystery Shop reacts to the latest measured friction and clears invalid comparisons', () => {
    const env = fixture();
    const panel = env.panel('mystery-shop', 'mysteryShopComponent');
    panel.model.own.name = 'Private bank name';
    panel.model.rival.clicks = 2;
    for (const [clicks, tone, caption] of [
        [1, 'positive', '1 fewer click · 0.5× friction'],
        [2, 'neutral', 'Equal friction'],
        [8, 'caution', '6 extra clicks · 4× friction']
    ]) {
        panel.model.own.clicks = clicks;
        panel.model.calculate();
        assert.deepEqual({ ...env.readers.mysteryshop(panel) }, { tone, caption });
    }
    panel.model.rival.clicks = 0;
    panel.model.calculate();
    assert.equal(env.readers.mysteryshop(panel), null);
});

test('canvas previews count fields without echoing private inputs or rating incomplete work', () => {
    const { readers } = fixture();
    const panel = { model: { canvasData: { name: '', owner: '  ', jobs: '', slo1: '' } } };
    assert.deepEqual({ ...readers.canvas(panel) }, { tone: 'neutral', caption: '0/4 canvas fields filled.' });
    Object.assign(panel.model.canvasData, { name: 'Private product', jobs: 'Private customer details' });
    assert.deepEqual({ ...readers.canvas(panel) }, { tone: 'neutral', caption: '2/4 canvas fields filled.' });
});
