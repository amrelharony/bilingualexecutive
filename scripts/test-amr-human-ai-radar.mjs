import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const code = readFileSync(new URL('../human-ai/radar.js', import.meta.url), 'utf8')
const { radar, simulateQueue } = await import('data:text/javascript;base64,' +
  Buffer.from(code + '\nexport { simulateQueue }').toString('base64'))
const [reach, queue, release, exit, value] = radar
const evaluate = (app, edits = {}) => app.evaluate({ ...app.sample, ...edits })
const metrics = output => output.metrics.map(m => m.value)

test('Five standalone diagnostics expose complete samples, field metadata, results and chart data', () => {
  assert.deepEqual(radar.map(app => app.id), ['reach', 'queue', 'release', 'exit', 'value'])
  for (const app of radar) {
    const fields = app.groups.flatMap(group => group.fields)
    assert.equal(new Set(fields.map(f => f.id)).size, fields.length)
    assert.equal(Object.keys(app.sample).length, fields.length)
    assert.ok(app.name && app.description && app.minutes > 0 && app.chapter >= 1 && app.chapter <= 13)
    for (const f of fields) {
      const val = app.sample[f.id]
      if (f.type === 'number') {
        assert.ok(val >= f.min && val <= f.max && f.step > 0)
        assert.ok(Math.abs(val / f.step - Math.round(val / f.step)) < 1e-6)
      } else if (f.type === 'select') assert.ok(Object.hasOwn(f.options, val))
      else assert.equal(typeof val, 'boolean')
    }
    for (const variant of ['sample', 'min', 'max']) {
      const input = { ...app.sample }
      if (variant !== 'sample') for (const f of fields) if (f.type === 'number') input[f.id] = f[variant]
      const out = app.evaluate(Object.freeze(input))
      assert.ok(['good','watch','hold'].includes(out.tone))
      assert.ok(out.title && out.explanation && out.next)
      assert.ok(out.metrics.length && out.metrics.every(m => m.label && typeof m.value === 'string'))
      assert.ok(out.sections.length && out.sections.every(s => s.title && s.lines.length && s.lines.every(Boolean)))
      assert.doesNotMatch(JSON.stringify(out), /undefined|Infinity|NaN/)
      if (variant === 'sample') assert.ok(out.chart.points.length >= 2)
      if (out.chart) assert.ok(out.chart.points.every(p => p.label && Number.isFinite(p.value)))
    }
  }
})

test('Reach estimates include every handoff. A missing authority, stop, technical limit or trace independently blocks the effect.', () => {
  assert.deepEqual(metrics(evaluate(reach)), ['30', '90', '1'])
  const controls = { trace: true }
  assert.equal(evaluate(reach, controls).tone, 'good')
  for (const gap of [{authority:'unknown'}, {authority:'missing'}, {configured:false}, {stop:'untested'}, {stop:'failed'}, {trace:false}]) {
    assert.equal(evaluate(reach, { ...controls, ...gap }).tone, 'hold')
  }
  assert.equal(metrics(evaluate(reach, { rate: 61, minutes: 1, recipients: 5 }))[1], '10')
  assert.deepEqual(evaluate(reach).chart.points.map(p => p.value), [45,90,180])
})

test('Ten daily balances retain unique cases under variable demand, interruptions and repeat rates', () => {
  for (const opening of [0, 9]) for (const arrivals of [0, 1, 11]) for (const returns of [0, 1, 25, 67, 100]) {
    for (const budget of [0, 4, 10, 70, 400]) {
      const s = { ...queue.sample, opening, arrivals, returns, review: 7, revisit: 10 }
      const q = simulateQueue(s, budget)
      assert.equal(q.days.length, 10)
      assert.equal(q.accepted + q.open, opening + 10 * arrivals)
      assert.equal(q.open, q.waiting + q.returning)
      assert.equal(q.returning + q.repeatVisits, Math.floor(q.firstVisits * returns / 100))
      assert.ok(q.firstVisits * s.review + q.repeatVisits * s.revisit <= 10 * budget)
      for (const [i, [, open]] of q.days.entries()) {
        assert.ok(Number.isInteger(open) && open >= 0)
        assert.ok(open <= (i ? q.days[i-1][1] : opening) + arrivals)
      }
    }
  }
  const q = simulateQueue({ ...queue.sample, opening: 0, arrivals: 2, returns: 100 }, 300)
  assert.equal(q.repeatVisits, 18)
  assert.equal(q.open, 2)
  assert.equal(q.accepted, 18)
})

test('Interruption and missing qualification remain visible even when the other plan fits', () => {
  assert.deepEqual(metrics(evaluate(queue)), ['3 cases', '44 cases', '150 min'])
  assert.equal(evaluate(queue, { lost: 0, qualified: false }).tone, 'hold')
  assert.equal(evaluate(queue, { lost: 180 }).tone, 'hold')
  assert.equal(evaluate(queue, { lost: 181 }).chart, undefined)
  assert.equal(evaluate(queue, { lost: 0 }).tone, 'good')
})

test('An exact queue load does not request a phantom minute of daily cover', () => {
  const input = { opening: 0, arrivals: 10, review: 1, returns: 14, revisit: 10, minutes: 24, lost: 0 }
  const level = evaluate(queue, input)
  assert.equal(metrics(level)[2], '24 min')
  assert.doesNotMatch(level.next, /restoring/)
  assert.match(evaluate(queue, { ...input, lost: 1 }).next, /restoring at least 1 minute per day/)
})

test('The independent sample model shows its assumptions and never lets pass volume clear a failed release gate', () => {
  assert.deepEqual(metrics(evaluate(release)), ['18 / 18', '83.45%', '299 runs'])
  const adequate = { runs: 299, independent: true, coverage: true, operations: true }
  assert.equal(evaluate(release, adequate).tone, 'good')
  assert.equal(evaluate(release, { ...adequate, runs: 298 }).tone, 'watch')
  assert.equal(evaluate(release, { ...adequate, independent: false }).tone, 'watch')
  for (const issue of [{ boundary:true }, { critical:1 }, { returns:1 }, { coverage:false }, { operations:false }]) {
    assert.equal(evaluate(release, { ...adequate, ...issue, runs: 1000000 }).tone, 'hold')
  }
  assert.equal(evaluate(release, { stress: 95 }).metrics[2].value, '1 run')
  assert.match(evaluate(release, { critical: 2, returns: 17 }).title, /Reconcile/)
})

test('A longer support period cannot substitute for a working export, fallback, access controls, data treatment or operating cover', () => {
  assert.deepEqual(metrics(evaluate(exit)), ['-15 days', '2 / 4', 'Open'])
  const ready = { notice: 60, export:'tested', erase:'tested', capacity:true }
  assert.equal(evaluate(exit, ready).tone, 'good')
  assert.equal(evaluate(exit, { ...ready, notice:45 }).tone, 'watch')
  assert.equal(evaluate(exit, { ...ready, notice:44 }).tone, 'hold')
  for (const id of ['export', 'fallback', 'access', 'erase']) for (const failure of ['untested','failed']) {
    assert.equal(evaluate(exit, { ...ready, [id]: failure }).tone, 'hold')
  }
  assert.equal(evaluate(exit, { ...ready, capacity:false }).tone, 'hold')
})

test('Appendix A reproduces the 40-case base, 120-minute stress, exact parity and shorter horizon', () => {
  const base = evaluate(value)
  assert.deepEqual(metrics(base), ['$300.00', '-$1,500.00', '0.5 min/case'])
  assert.match(base.explanation, /\$3,300.00/)
  assert.match(base.sections[0].lines[0], /11 windows.*36 windows/)
  assert.equal(metrics(evaluate(value, { windows: 6 }))[0], '-$975.00')
  assert.equal(metrics(evaluate(value, { extra: 0.5 }))[1], '$0.00')
  assert.equal(evaluate(value, { extra: 0 }).tone, 'good')
  assert.equal(evaluate(value, { extra: 0, comparable:false }).tone, 'hold')
  assert.equal(evaluate(value, { rate: 0, recurring: 0, setup: 0 }).tone, 'watch')
  assert.equal(evaluate(value, { recurring: 300 }).tone, 'hold')
  assert.match(evaluate(value, { extra: 7 }).sections[0].lines[0], /No break-even/)
  const exact = evaluate(value, { cases: 1, minutes: 60, rate: 0.09, recurring: 0, setup: 0.27, windows: 3 })
  assert.equal(metrics(exact)[0], '$0.00')
  assert.match(exact.sections[0].lines[0], /Base case — 3 windows/)
})
