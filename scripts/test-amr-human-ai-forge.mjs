import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

async function browserModule(file) {
  const source = readFileSync(new URL('../human-ai/' + file, import.meta.url))
  return import('data:text/javascript;base64,' + source.toString('base64'))
}

const { forge } = await browserModule('forge.js')
const { radar } = await browserModule('radar.js')
const [agreement, rota, evidence, exit, memo] = forge
const fields = app => app.groups.flatMap(group => group.fields)
const evaluate = (app, edits) => app.evaluate({ ...app.sample, ...edits })
const decision = (app, edits) => evaluate(app, edits).tone
const lines = report => report.sections.flatMap(section => section.lines).join('\n')
const metric = (report, label) => report.metrics.find(m => m.label === label).value

function checkInput(app, values) {
  const schema = new Map(fields(app).map(f => [f.id, f]))
  for (const [id, value] of Object.entries(values)) {
    const f = schema.get(id)
    assert.ok(f, app.id + ' ' + id)
    if (f.type === 'number') {
      assert.ok(Number.isFinite(value) && value >= f.min && value <= f.max, id)
      const steps = (value - f.min) / f.step
      assert.ok(Math.abs(steps - Math.round(steps)) < 0.00001, id)
    } else if (f.type === 'checkbox') assert.equal(typeof value, 'boolean')
    else {
      assert.ok(typeof value === 'string' && value.trim(), id)
      if (f.type === 'select') assert.ok(Object.hasOwn(f.options, value), id)
      if (f.type === 'date') assert.equal(new Date(value).toISOString().slice(0, 10), value)
    }
  }
}

function checkReport(report) {
  const nonempty = value => assert.ok(typeof value === 'string' && value.trim())
  assert.ok(['hold', 'watch', 'good'].includes(report.tone))
  for (const key of ['title', 'explanation', 'next']) nonempty(report[key])
  assert.ok(report.metrics.length && report.sections.length >= 3)
  for (const { label, value } of report.metrics) { nonempty(label); nonempty(value) }
  for (const { title, lines } of report.sections) {
    nonempty(title)
    assert.ok(lines.length)
    lines.forEach(nonempty)
  }
  if (report.chart) {
    nonempty(report.chart.title)
    nonempty(report.chart.unit)
    for (const { label, value } of report.chart.points) {
      nonempty(label)
      assert.ok(Number.isFinite(value))
    }
  }
  assert.doesNotMatch(JSON.stringify(report), /undefined|NaN|Infinity|Invalid Date|\[object Object\]/)
}

test('Forge declares five complete examples and produces deterministic documents for field extremes', () => {
  assert.deepEqual(forge.map(app => app.id), ['agreement', 'rota', 'evidence', 'exit', 'memo'])
  for (const app of forge) {
    assert.ok(app.name && app.description && app.chapter >= 1 && app.chapter <= 13 && app.minutes > 0)
    const schema = fields(app)
    assert.equal(new Set(schema.map(f => f.id)).size, schema.length)
    assert.deepEqual(Object.keys(app.sample).sort(), schema.map(f => f.id).sort())
    checkInput(app, app.sample)
    const report = app.evaluate(Object.freeze({ ...app.sample }))
    checkReport(report)
    assert.deepEqual(evaluate(app), report)
    for (const field of schema) {
      assert.ok(field.label)
      const values = field.type === 'number' ? [field.min, field.max] :
        field.type === 'select' ? Object.keys(field.options) :
        field.type === 'checkbox' ? [true, false] : []
      for (const value of values) checkReport(evaluate(app, { [field.id]: value }))
    }
  }
})

test('Radar transfers only supported, compatible fields without silently approving a Forge decision', () => {
  assert.deepEqual(radar.map(app => app.id), ['reach', 'queue', 'release', 'exit', 'value'])
  forge.forEach((app, index) => {
    const origin = radar[index]
    const data = app.fromRadar(Object.freeze({ ...origin.sample, irrelevant: 'ignore' }))
    assert.ok(Object.keys(data).length)
    checkInput(app, data)
    assert.ok(!Object.hasOwn(data, 'irrelevant'))
    for (const field of fields(origin)) {
      if (!Object.hasOwn(data, field.id)) continue
      assert.equal(data[field.id], origin.sample[field.id])
      if (field.type === 'number') {
        for (const edge of [field.min, field.max]) checkInput(app, app.fromRadar({ ...origin.sample, [field.id]: edge }))
      }
      if (field.type === 'select') {
        for (const value of Object.keys(field.options)) checkInput(app, app.fromRadar({ ...origin.sample, [field.id]: value }))
      }
    }
    checkReport(evaluate(app, data))
  })
  assert.equal(rota.fromRadar(radar[1].sample).reserve, 0)
  assert.ok(!Object.hasOwn(agreement.fromRadar(radar[0].sample), 'stage'))
  assert.ok(!Object.hasOwn(evidence.fromRadar({ independent: true }), 'judged'))
  assert.ok(!Object.hasOwn(exit.fromRadar(radar[3].sample), 'assigned'))
  assert.ok(!Object.hasOwn(memo.fromRadar(radar[4].sample), 'allocated'))
})

test('Amr summaries omit typed names, dates and notes while the working document preserves them', () => {
  for (const app of forge) {
    const entries = fields(app).filter(f => ['text', 'textarea', 'date'].includes(f.type))
    const edits = Object.fromEntries(entries.map(f => [f.id, f.type === 'date' ? '2033-07-13' : 'Private-' + f.id]))
    // Also exercise branches where the next step depends on a recipient or a review date.
    if (app === exit) Object.assign(edits, { notice: 50, transition: 20 })
    if (app === memo) Object.assign(edits, { other: 20, allocated: true, extra: 0 })
    if (app === agreement) Object.assign(edits, { stage: 'live', authority: 'confirmed', stop: 'tested', configured: true, trace: true })
    const { sections, ...summary } = evaluate(app, edits)
    assert.doesNotMatch(JSON.stringify(summary), /Private-|2033-/)
    const document = JSON.stringify(sections)
    for (const f of entries) assert.ok(document.includes(edits[f.id]), app.id + ' ' + f.id)
  }
})

test('Service authority keeps tested controls separate from an operating decision', () => {
  const live = { stage: 'live', authority: 'confirmed', configuration: 'matches', configured: true, trace: true, stop: 'tested' }
  assert.equal(decision(agreement), 'watch')
  assert.equal(decision(agreement, live), 'good')
  for (const issue of [{ authority: 'unknown' }, { configuration: 'wider' }, { stage: 'offline' },
    { stage: 'declined' }, { configured: false }, { trace: false }, { stop: 'failed' }]) {
    assert.equal(decision(agreement, { ...live, ...issue }), 'hold')
  }
  assert.equal(decision(agreement, { ...live, configuration: 'off' }), 'watch')
  assert.equal(decision(agreement, { ...live, stage: 'pending' }), 'hold')
  assert.match(lines(evaluate(agreement, { ...live, effect: 'commit' })), /cancellation or expiry/)
  assert.match(lines(evaluate(agreement, { ...live, effect: 'write' })), /uncertain write/)
})

test('Ten shifts preserve case counts, protect practice and avoid double-counting the same person', () => {
  const full = { opening: 0, arrivals: 2, review: 10, returns: 0, minutes: 20, reserve: 0, lost: 0, cover: 0, absence: 0 }
  assert.equal(decision(rota, full), 'good')
  const lostShift = evaluate(rota, { ...full, absence: 5 })
  assert.deepEqual(lostShift.chart.points.map(p => p.value), [0, 0, 0, 0, 2, 2, 2, 2, 2, 2])
  assert.equal(metric(lostShift, 'First reviews assigned'), '18')
  const split = { ...full, minutes: 5, cover: 5 }
  assert.equal(metric(evaluate(rota, split), 'First reviews assigned'), '0')
  assert.equal(decision(rota, { ...full, lead: 'Analyst', backup: ' analyst ', cover: 10 }), 'hold')
  assert.equal(decision(rota, { ...full, qualified: false }), 'hold')
  assert.equal(decision(rota, { ...full, reserve: 21 }), 'hold')
  assert.equal(metric(evaluate(rota, { ...full, reserve: 10 }), 'Waiting after shift 10'), '10')
  assert.equal(metric(evaluate(rota, { ...full, returns: 100, revisit: 10 }), 'First reviews assigned'), '10')
  assert.equal(decision(rota, { ...full, returns: 1, revisit: 30 }), 'hold')
  assert.equal(metric(evaluate(rota, { ...full, qualified: false, cover: 20, confirmed: true }), 'First reviews assigned'), '20')
  assert.equal(metric(evaluate(rota, { ...full, qualified: false, cover: 20, confirmed: false }), 'First reviews assigned'), '0')
  const sample = evaluate(rota)
  assert.equal(Number(metric(sample, 'First reviews assigned')) + Number(metric(sample, 'Waiting after shift 10')), 84)
})

test('Evidence plan holds a single critical run, separates selection from judgement and handles a prospective replay', () => {
  const clean = { critical: 0, returns: 0, operations: true, judged: true }
  assert.equal(decision(evidence, clean), 'good')
  assert.equal(decision(evidence, { ...clean, critical: 1, runs: 1000000 }), 'hold')
  assert.equal(decision(evidence, { ...clean, boundary: true }), 'hold')
  assert.equal(decision(evidence, { ...clean, judged: false, independent: true }), 'watch')
  assert.equal(decision(evidence, { ...clean, runs: 0 }), 'watch')
  const invalid = evaluate(evidence, { runs: 1, returns: 2 })
  assert.equal(invalid.tone, 'hold')
  assert.equal(metric(invalid, 'Runs meeting checks'), 'Pending')
  assert.match(lines(invalid), /Reconcile the counts/)
  const tests = ['meaning', 'memory', 'recipient', 'provider'].map(change => evaluate(evidence, { change }).sections[1].lines[1])
  assert.equal(new Set(tests).size, 4)
})

test('Exit runbook handles leap-day arithmetic, timing, outstanding effects and all four rehearsals', () => {
  const ready = { start: '2028-02-28', notice: 2, transition: 1, access: 'tested', erase: 'tested', assigned: true }
  const report = evaluate(exit, ready)
  assert.equal(report.tone, 'good')
  assert.match(lines(report), /2028-02-29.*2028-03-01/)
  assert.equal(metric(report, 'Open items'), '10')
  assert.equal(decision(exit, { ...ready, notice: 1 }), 'watch')
  assert.equal(decision(exit, { ...ready, notice: 0 }), 'hold')
  assert.equal(decision(exit, { ...ready, start: '275760-09-13' }), 'hold')
  assert.equal(decision(exit, { ...ready, assigned: false }), 'hold')
  assert.equal(decision(exit, { ...ready, capacity: false }), 'hold')
  for (const key of ['export', 'fallback', 'access', 'erase']) {
    assert.equal(decision(exit, { ...ready, [key]: 'failed' }), 'hold')
    assert.equal(decision(exit, { ...ready, [key]: 'untested' }), 'watch')
  }
})

test('Investment memo reconciles the teaching ledger and compares both routes with doing nothing', () => {
  const sample = evaluate(memo)
  assert.equal(metric(sample, 'Pilot balance'), 'USD 300.00')
  assert.equal(metric(sample, 'Harder pilot case'), 'USD -1,500.00')
  assert.equal(metric(sample, 'New cash outlay'), 'USD 3,300.00')
  assert.match(sample.explanation, /USD 450\.00 behind/)
  assert.equal(sample.tone, 'hold')
  const favourable = { other: 50, allocated: true, extra: 0 }
  assert.equal(decision(memo, favourable), 'good')
  assert.equal(decision(memo, { ...favourable, allocated: false }), 'watch')
  assert.equal(decision(memo, { ...favourable, ready: false }), 'hold')
  assert.equal(decision(memo, { ...favourable, other: 300 }), 'watch')
  assert.equal(decision(memo, { ...favourable, extra: 3 }), 'watch')
  assert.equal(decision(memo, { ...favourable, rate: 0, other: -4000 }), 'hold')
  const different = evaluate(memo, { ...favourable, comparable: false })
  assert.equal(different.tone, 'hold')
  assert.equal(different.chart, undefined)
})

test('A half-cent transfer preserves Radar’s tie, planning value and stress decision', () => {
  const input = {
    cases: 1, minutes: 0.1, rate: 81, recurring: 0, setup: 0,
    windows: 1, extra: 0, comparable: true
  }
  const report = evaluate(memo, { ...memo.fromRadar(input), other: 0.14, allocated: true })
  assert.equal(metric(report, 'Pilot balance'), 'USD 0.14')
  assert.equal(metric(report, 'Harder pilot case'), 'USD 0.14')
  assert.equal(report.tone, 'watch')
  assert.match(report.explanation, /ties the proposed alternative/)
  assert.match(lines(report), /0\.1 min at USD 81\.00 per hour\. Planning value · USD 0\.14/)
  const longer = evaluate(memo, { ...memo.fromRadar(input), windows: 3, other: 0.40, allocated: true })
  assert.equal(metric(longer, 'Pilot balance'), 'USD 0.41')
  assert.equal(longer.tone, 'good')
  const stressed = evaluate(memo, { ...memo.fromRadar(input), minutes: 0.4, extra: 0.3, other: 0.13, allocated: true })
  assert.equal(metric(stressed, 'Harder pilot case'), 'USD 0.14')
  assert.equal(stressed.tone, 'good')
})

test('A large transfer keeps the last cent when the investment option ties', () => {
  const value = radar.find(app => app.id === 'value')
  const input = { ...value.sample, cases: 9999, windows: 3650, minutes: 1316.60, rate: 150.01, setup: 0, recurring: 0, extra: 0 }
  const diagnosis = value.evaluate(input)
  const report = evaluate(memo, { ...memo.fromRadar(input), other: 120135744540.74, allocated: true })
  assert.equal(metric(diagnosis, 'Base balance'), '$120,135,744,540.74')
  assert.equal(metric(report, 'Pilot balance'), 'USD 120,135,744,540.74')
  assert.match(report.explanation, /ties the proposed alternative/)
})

test('Half-cent losses match the per-window amount, stress chart and memo', () => {
  const value = radar.find(app => app.id === 'value')
  const input = { ...value.sample, cases: 1, windows: 1, minutes: 0, rate: 81, setup: 0, recurring: 0, extra: 0.1 }
  const diagnosis = value.evaluate(input)
  const report = evaluate(memo, memo.fromRadar(input))
  assert.equal(metric(diagnosis, 'Stress balance'), '-$0.14')
  assert.equal(diagnosis.metrics[1].detail, '-$0.14 per window before setup')
  assert.equal(diagnosis.chart.points[2].value, -0.14)
  assert.equal(metric(report, 'Harder pilot case'), 'USD -0.14')
})

test('Base and stress balances agree with Radar across decimal prices, parity and negative margins', () => {
  const value = radar.find(app => app.id === 'value')
  const dollars = amount => 'USD ' + amount.replace('$', '')
  for (const edits of [
    { cases: 1, minutes: 0.1, extra: 0.2, rate: 81, recurring: 0, setup: 0, windows: 1 },
    { cases: 1, minutes: 60, extra: 0.01, rate: 0.09, recurring: 0, setup: 0.27, windows: 3 },
    { cases: 257, minutes: 1.01, extra: 1.51, rate: 17.73, recurring: 13.87, setup: 88.81, windows: 13 },
    { cases: 400, minutes: 0.03, extra: 0.02, rate: 0.05, recurring: 0.01, setup: 0, windows: 1 },
    { extra: 0.5 }, { rate: 0 }, { extra: 7 }, { windows: 10000 }
  ]) {
    const input = { ...value.sample, ...edits }
    const diagnosis = value.evaluate(input)
    const report = evaluate(memo, memo.fromRadar(input))
    assert.equal(metric(report, 'Pilot balance'), dollars(metric(diagnosis, 'Base balance')))
    assert.equal(metric(report, 'Harder pilot case'), dollars(metric(diagnosis, 'Stress balance')))
    assert.deepEqual(report.chart.points.slice(1).map(point => point.value),
      [0, input.extra].map(extra => diagnosis.chart.points.find(point => parseFloat(point.label) === extra).value))
  }
})
