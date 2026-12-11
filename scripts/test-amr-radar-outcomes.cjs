const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');

function fixture() {
    const factories = {};
    const Alpine = {
        data(name, factory) { factories[name] = factory; },
        $data: panel => panel.model
    };
    const window = { Alpine, StorageHelpers: { save() {}, load: () => [] } };
    const document = { addEventListener(event, run) { if (event === 'alpine:init') run(); } };
    function load(file) {
        const source = readFileSync(join(__dirname, '..', file), 'utf8');
        runInNewContext(source, { Alpine, document, window }, { filename: file });
    }
    load('js/mascot/amr-outcomes-radar.js');
    return {
        readers: window.AmrOutcomeReaders,
        model(file, component) {
            load('js/components/radar/' + file + '.js');
            const model = factories[component]();
            model.$nextTick = () => {}; // Chart rendering is outside the reader's scope.
            return model;
        }
    };
}

test('every tool in the Radar catalog has an outcome reader', () => {
    const source = readFileSync(join(__dirname, '..', 'js/app.js'), 'utf8');
    const catalog = source.match(/^\s*radar:\s*\[([\s\S]*?)^\s*\],/m)[1];
    const ids = [...catalog.matchAll(/\{\s*id:\s*'([^']+)'/g)].map(match => match[1]);
    assert.ok(ids.length > 0);
    assert.deepEqual(Object.keys(fixture().readers).sort(), ids.sort());
});

test('Experience Gap reports the computed gap and verdict at both ends of the scale', () => {
    const { readers, model } = fixture();
    const panel = { model: model('experience-gap', 'experienceGapComponent') };
    assert.equal(readers.expgap(panel), null);
    for (const [score, tone, caption] of [
        [10, 'positive', 'FINTECH COMPETITIVE · gap index 0'],
        [1, 'caution', 'EXPERIENCE DESERT · gap index 9']
    ]) {
        panel.model.touchpoints.forEach(point => Object.assign(point, { name: 'Private touchpoint', score, benchmark: 10 }));
        panel.model.runAnalysis();
        assert.deepEqual({ ...readers.expgap(panel) }, { tone, caption });
    }
});

for (const [id, file, component, groups, low, high, unit] of [
    ['featurefactory', 'feature-factory', 'featureFactoryComponent', 'axes', 'OUTCOME-ORIENTED', 'PURE FEATURE FACTORY', 'factory index'],
    ['zombiescrum', 'zombie-scrum', 'zombieScrumComponent', 'ceremonies', 'Living Scrum', 'Full Zombie', 'zombie index']
]) {
    test(file + ' treats zero risk as a valid favorable result and reacts to a recalculation', () => {
        const { readers, model } = fixture();
        const panel = { model: model(file, component) };
        assert.equal(readers[id](panel), null);
        for (const [answer, tone, verdict, score] of [['yes', 'positive', low, 0], ['no', 'caution', high, 100]]) {
            for (const group of panel.model[groups]) {
                for (const question of group.questions) question.value = answer;
            }
            panel.model.runAnalysis();
            assert.deepEqual({ ...readers[id](panel) }, { tone, caption: verdict + ' · ' + unit + ' ' + score + '/100' });
        }
    });
}

test('Strategy Compass presents its strategy categories with their actual balance scores', () => {
    const { readers, model } = fixture();
    const panel = { model: model('strategy-compass', 'strategyCompassComponent') };
    for (const [allocations, caption] of [
        [{ growth: 25, cost: 25, innovation: 25, compliance: 25 }, 'Balanced Explorer · balance 100/100'],
        [{ growth: 0, cost: 0, innovation: 0, compliance: 100 }, 'Fortress · balance 0/100']
    ]) {
        panel.model.allocations = allocations;
        panel.model.runAnalysis();
        assert.deepEqual({ ...readers.stratcompass(panel) }, { tone: 'neutral', caption });
    }
});
