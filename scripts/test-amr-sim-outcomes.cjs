const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const test = require('node:test');

const root = join(__dirname, '..');
function load(file, env) {
    runInNewContext(readFileSync(join(root, file), 'utf8'), env, { filename: file });
}
function fixture() {
    const factories = {};
    const window = { Alpine: {
        data(name, create) { factories[name] = create; },
        $data: panel => panel.state,
        store: () => ({ trackGameComplete() {} })
    } };
    const env = { window, Alpine: window.Alpine, document: { addEventListener(type, fn) { fn(); } } };
    load('js/mascot/amr-outcomes-sims.js', env);
    load('js/components/sims/risk-sim.js', env);
    const panel = { state: factories.riskSimComponent(), querySelectorAll() {
        return this.state.outcome ? [{ getClientRects: () => [1] }] : [];
    } };
    return { panel, readers: window.AmrOutcomeReaders, window };
}

test('Risk Dojo uses its actual approval, qualified approval and delay outcomes', () => {
    const { panel, readers } = fixture();
    assert.equal(readers.risksim(panel), null);
    for (const [trust, velocity, label, tone] of [
        [70, 70, 'APPROVED', 'positive'], [25, 70, 'CONDITIONAL APPROVAL', 'neutral'], [70, 15, 'DELAYED', 'caution']
    ]) {
        Object.assign(panel.state.metrics, { trust, velocity });
        panel.state.endGame();
        const report = readers.risksim(panel);
        assert.equal(report.caption, label);
        assert.equal(report.tone, tone);
    }
});

test('intermediate simulation decisions report measurements without a final verdict', () => {
    const { panel, readers, window } = fixture();
    window.BookSimDecision = { latestFor: () => 'Trust 35 → 45 · Launch speed 60% → 58%' };
    assert.equal(readers.risksim(panel).tone, 'neutral');
    assert.match(readers.risksim(panel).caption, /35 → 45/);
});

test('lookup tools use catalog matches and report empty results', () => {
    const { panel, readers } = fixture();
    panel.state = { translatorView: 'dict', searchQuery: 'private search text', filteredDictionary: [] };
    assert.equal(readers.translator(panel).caption, 'No matching translations.');
    panel.state.filteredBoard = [{tech:'Cloud OPEX'}];
    assert.equal(readers.translator(panel).caption, 'No matching translations. I found 1 board example.');
    panel.state.filteredDictionary.push({ banker: 'Board Pack', tech: 'Dashboard' });
    assert.equal(readers.translator(panel).caption, 'Board Pack · Dashboard');
    panel.state = { view: 'stack', visibleCount: 0 };
    assert.equal(readers.library(panel).caption, '0 technology resources on this shelf.');
    panel.state = { quizState: 'wrong', scoreChange: -5 };
    assert.equal(readers.feed(panel).tone, 'caution');
    assert.match(readers.feed(panel).caption, /-5 XP/);
    panel.state = { quizState: 'pending' };
    assert.equal(readers.feed(panel), null);
});
