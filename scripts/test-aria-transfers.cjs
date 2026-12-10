const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

// Fixed draws give two $4,600 salaries, with no incidental invoices or bills.
const math = Object.create(Math);
math.random = () => 0.5;
let createBuilder;
const environment = {
    Math: math,
    window: {},
    document: { addEventListener: (_name, listener) => listener() },
    Alpine: { data: (_name, create) => { createBuilder = create; } }
};
runInNewContext(readFileSync(join(__dirname, '../js/components/sims/aria-builder.js'), 'utf8'), environment);

const builder = createBuilder();
builder.rules = [{ when: 'salary_lands', action: 'sweep', amount: 20, target: 'tax_vault' }];
builder.runSim();
assert.equal(builder.outcome.rulesFired, 2);
assert.equal(builder.outcome.totalVaulted, 1840);
assert.equal(builder.outcome.finalBalance, 12360);
assert.equal(builder.outcome.finalNetWorth, 14200);

const transfer = { when: 'surplus_above', threshold: 300, action: 'invest_dca', amount: 275, target: 'tax_vault' };
builder.rules = [transfer, { ...transfer }];
const vaults = { tax_vault: 0 };
const events = [];
assert.equal(builder.fireRules('surplus_above', 400, 400, vaults, events, 1), 125);
assert.equal(vaults.tax_vault, 275);
assert.equal(events.length, 1);
console.log('Aria conserves transferred funds, counts each transfer once and honors per-rule thresholds.');
