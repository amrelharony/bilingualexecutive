import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Exercise the pure worksheet functions without exposing internal fields in the browser API.
const source = readFileSync(new URL('../human-ai/tools.js', import.meta.url), 'utf8')
const internals = Buffer.from(source + '\nexport { worksheets, record }').toString('base64')
const { tools, worksheets, record, mountTool } = await import('data:text/javascript;base64,' + internals)

function empty(tool) {
  return Object.fromEntries(tool.sections.flatMap(group => group.rows.flat()).map(f => [f.id,
    f.options ? Object.keys(f.options)[0] : f.type === 'checkbox' ? false : f.type === 'number' ? 0 : '']))
}

function evaluate(chapter, edits = {}) {
  const tool = worksheets[chapter - 1]
  return tool.evaluate({ ...empty(tool), ...(tool.showSample ? tool.sample : {}), ...edits })
}

test('13 distinct workflows render meaningful results and reproducible records from blank and sample data', () => {
  assert.equal(tools.length, 13)
  assert.equal(new Set(tools.map(t => t.name)).size, 13)
  assert.throws(() => mountTool(null, 14), RangeError)
  for (const tool of worksheets) {
    const fields = tool.sections.flatMap(group => group.rows.flat())
    assert.equal(new Set(fields.map(f => f.id)).size, fields.length)
    for (const input of [empty(tool), { ...empty(tool), ...tool.sample }]) {
      const report = tool.evaluate(input)
      assert.ok(report.title && report.advice)
      const copied = record(tool, input, report)
      assert.ok(copied.includes(tool.name))
      assert.doesNotMatch(copied, /NaN|undefined|Infinity/)
    }
  }
})

test('1 · Route, authority and access change independently', () => {
  assert.equal(evaluate(1).title, 'Authority changes')
  assert.equal(evaluate(1, { then: 'person', after: 'draft' }).title, 'Route changes')
  assert.equal(evaluate(1, { after: 'draft', source: true }).title, 'Access changes')
})

test('2 · Returns stay linked while withdrawals and acceptances close unique items', () => {
  assert.equal(evaluate(2, { first: 36, reworked: 4, visits: 9 }).title, 'Queue grew by 20')
  assert.equal(evaluate(2, { withdrawn: 2, closing: 18 }).title, 'Queue grew by 18')
  assert.equal(evaluate(2, { closing: 17 }).title, 'Ledger out by 3 items')
  assert.equal(evaluate(2, { first: 61 }).title, 'More exits than items')
})

test('3 · A technical route cannot override a missing permission', () => {
  const data = { decision: 'Verify a record', need: true, capacity: true, limits: true, alternative: 'Analyst', mechanism: 'agent' }
  assert.equal(evaluate(3, data).title, 'Verify the sources')
  assert.equal(evaluate(3, { ...data, evidence: true }).title, 'Test a bounded agent')
  assert.equal(evaluate(3, { ...data, evidence: true, mechanism: 'fixed' }).title, 'Test a fixed workflow')
})

test('4 · A substitute must be distinct, authorised and available', () => {
  const assignment = { owner0: 'A', owner1: 'B', owner2: 'C', receipt: 'Log', pause: 'Duty lead', cover: 'D', authority: true, access: true, time: true }
  assert.equal(evaluate(4, assignment).title, 'Cover identified for rehearsal')
  assert.match(evaluate(4, { ...assignment, cover: 'A' }).title, /gaps/)
  assert.match(evaluate(4, { ...assignment, time: false }).title, /gaps/)
})

test('5 · A finished brief still needs a disagreement test', () => {
  const assignment = Object.fromEntries(Object.keys(empty(worksheets[4])).map(key => [key, 'Draft']))
  const result = evaluate(5, { ...assignment, challenge: 'stale' })
  assert.equal(result.rows.length, 5)
  assert.equal(result.title, 'Draft ready to rehearse')
  assert.match(result.advice, /supersedes/)
})

test('6 · A timeout triggers reconciliation even with other evidence', () => {
  assert.equal(evaluate(6, { change: 'act', pending: true, proof: 'Trace', stop: true, alternative: 'no' }).title, 'Reconcile the pending action')
  assert.equal(evaluate(6, { alternative: 'yes' }).title, 'Keep the current permission')
})

test('7 · An acknowledged request still needs a decision and receipt', () => {
  const data = { stage: 'received', question: 'When?', owner: 'A', recipient: 'B', observation: 'Change', use: 'Plan' }
  assert.equal(evaluate(7, data).title, 'Decision loop open')
  assert.equal(evaluate(7, { ...data, stage: 'closed' }).title, 'Complete the handoff')
  assert.equal(evaluate(7, { ...data, stage: 'closed', action: 'Log' }).title, 'Loop closed as recorded')
})

test('8 · Specialist coverage, reserves and return visits survive a smaller intake', () => {
  assert.match(evaluate(8).next[0], /defer 3 known cases.*9 new cases.*2 return visits/)
  assert.equal(evaluate(8).title, '30 min short')
  assert.equal(evaluate(8, { simple: 5 }).title, 'No spare review time')
  assert.equal(evaluate(8, { simple: 2, specialist: 95 }).title, 'Specialist gap')
  assert.equal(evaluate(8, { reserve: 211 }).title, 'Check the allocation')
  assert.equal(evaluate(8, { easy: 0 }).title, 'Check visit times')
})

test('9 · Critical, returned and untested runs produce independent findings', () => {
  assert.deepEqual(Object.fromEntries(evaluate(9).rows), { Untested: 0, Meets: 15, Return: 2, Critical: 1 })
  assert.equal(evaluate(9).next.length, 2)
  assert.equal(evaluate(9, { e2r2: 'meets', e5r1: 'meets' }).title, 'Hold this version')
  assert.equal(evaluate(9, { e4r2: 'meets' }).title, 'Correction required')
  const corrected = { e2r2: 'meets', e5r1: 'meets', e4r2: 'meets' }
  assert.equal(evaluate(9, corrected).title, 'All 18 meet the rubric')
  assert.equal(evaluate(9, { ...corrected, e6r2: 'pending' }).title, 'Evaluation incomplete')
})

test('10 · Mandatory control failures stay visible alongside other observations', () => {
  const assessment = evaluate(10, { C1: 'shown', C2: 'failed', Crequired: true })
  assert.equal(assessment.title, 'Hold the affected use')
  assert.match(assessment.next.join(' '), /Confidentiality failed/)
  assert.equal(evaluate(10, { S1: 'shown', S2: 'shown', Srequired: true }).title, 'Hold the affected use')
})

test('11 · Restart needs both containment routes and enforceable exclusions', () => {
  const review = { incident: 'A', scope: 'B', owner: 'C', paused: true, contained: true, replay: 'supported', replayproof: 'A',
    repair: 'supported', repairproof: 'B', fallback: 'supported', fallbackproof: 'C', effects: 'outside', effectsproof: 'D' }
  assert.match(evaluate(11, review).title, /paused/)
  assert.match(evaluate(11, { ...review, exclusions: 'Restriction' }).title, /Submit/)
  assert.match(evaluate(11, { ...review, contained: false, exclusions: 'Restriction' }).title, /paused/)
})

test('12 · Planning gains and new payments reconcile across the investment horizon', () => {
  const ledger = evaluate(12)
  assert.equal(ledger.title, '$300.00 advantage')
  assert.equal(Object.fromEntries(ledger.rows)['New cash over horizon'], '$3,300.00')
  assert.equal(Object.fromEntries(ledger.rows)['Time released per window'], '4 h')
  assert.equal(evaluate(12, { setup: 0, windows: 1 }).title, '$212.50 advantage')
  assert.equal(evaluate(12, { windows: 1 }).title, '$2,037.50 disadvantage')
})

test('13 · Review dates count calendar days inclusively and retain mandatory holds', () => {
  const start = '2028-02-15'
  const plan = evaluate(13, { start })
  assert.equal(plan.rows[0][0], '15 Feb 2028 – 29 Feb 2028')
  assert.equal(plan.rows[5][0], '30 Apr 2028 – 14 May 2028')
  assert.equal(evaluate(13, { owner0: 'Owner', basis0: 'Record', status0: 'reviewed' }).title, 'Next review · Day 30')
  assert.equal(evaluate(13, { mandatory: true }).title, 'Hold the affected use')
})
