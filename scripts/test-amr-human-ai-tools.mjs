import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = file => readFileSync(new URL('../human-ai/' + file, import.meta.url), 'utf8')
const load = code => import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const { worksheets } = await load(source('tools.js') + '\nexport { worksheets }')
const { createToolMentor } = await load(source('amr-tools.js'))
const store = new Map()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  setItem: (key, value) => store.set(key, value),
  getItem: key => store.get(key) ?? null,
  removeItem: key => store.delete(key)
} })

function scenario(chapter) {
  const tool = worksheets[chapter - 1]
  const fields = tool.sections.flatMap(group => group.rows.flat())
  const blank = Object.fromEntries(fields.map(f => [f.id, f.options ? Object.keys(f.options)[0] : f.type === 'number' ? 0 : f.type === 'checkbox' ? false : '']))
  const mentor = createToolMentor(chapter, tool)
  const run = (edits = {}, kind = 'result', field) => {
    const state = { ...blank, ...tool.sample, ...edits }
    return mentor(kind, state, tool.evaluate(state), field)
  }
  return { run, blank, fields, mentor }
}

test('Every field in all 13 tools has guidance. Examples, blank forms and live edits leave no comparison history.', () => {
  store.clear()
  for (let chapter = 1; chapter <= 13; chapter++) {
    const { run, blank, fields } = scenario(chapter)
    const focused = new Set()
    for (const f of fields) {
      const advice = run({}, 'field', f.id)
      assert.equal(advice.chapter, chapter)
      assert.equal(advice.pose, 'read')
      assert.ok(advice.focus.length > 20, f.id)
      assert.doesNotMatch(advice.focus, /undefined|NaN/)
      focused.add(advice.focus)
    }
    assert.equal(focused.size, fields.length, 'Distinct hints in chapter ' + chapter)
    for (const response of [run(), run(blank), run({}, 'ask'), run(blank, 'edit')]) {
      assert.ok(response.explanation && response.next && response.focus)
      assert.doesNotMatch(JSON.stringify(response), /undefined|NaN|Infinity/)
      assert.equal(response.change, '')
    }
  }
  assert.equal(store.size, 0)
})

test('Every chapter interprets its own calculated outcome and provides a specific intervention', () => {
  const cases = [
    [{ after: 'change' }, /changing a record/, /authority/],
    [{ first: 45, closing: 15 }, /grew by 15/, /oldest/],
    [{ evidence: false }, /Verify the sources/, /permitted/],
    [{ time: true }, /protected time/, /handoff/],
    [{ proof: '' }, /1 field/, /source/],
    [{ pending: true }, /retry/, /Reconcile/],
    [{ stage: 'decided', action: 'x' }, /decision is recorded/, /confirm/],
    [{ simple: 2, specialist: 95 }, /5 minutes short/, /specialist/],
    [{ e4r2: 'meets' }, /16 of 18/, /E2 run 2/],
    [{ T2: 'shown', C1: 'failed' }, /Confidentiality/, /Repeat/],
    [{ paused: false }, /1 of 2/, /Stop/],
    [{ windows: 1 }, /2,037.50 disadvantage/, /implementation/],
    [{ mandatory: true }, /safeguard/, /Hold/]
  ]
  for (const [i, [edits, explanation, next]] of cases.entries()) {
    const { run } = scenario(i + 1)
    const result = run(edits)
    assert.match(result.explanation, explanation)
    assert.match(result.next, next)
  }
})

test('Only derived numeric results persist. The previous distinct result survives a reload and is cleared with the worksheet.', () => {
  store.clear()
  const { run, blank } = scenario(2)
  const period = 'PRIVATE REFERENCE'
  run({ period, first: 45, closing: 15 }, 'edit')
  assert.equal(store.size, 0)
  assert.equal(run({ period, first: 45, closing: 15 }).change, '')
  const later = { period, first: 48, closing: 12 }
  const changed = run(later, 'ask').change
  assert.match(changed, /from 15 to 12/)
  assert.equal(run(later, 'copy').change, changed)
  assert.equal(scenario(2).run(later, 'save').change, changed)
  assert.equal(store.size, 1)
  const history = JSON.parse([...store.values()][0])
  assert.ok(history.flat().every(Number.isFinite))
  assert.equal(history.length, 2)
  assert.doesNotMatch(JSON.stringify(run(later)), /PRIVATE/)
  run(blank, 'clear')
  assert.equal(store.size, 0)
})

test('No worksheet can send notes, dates, people or case text in advice or comparison history', () => {
  store.clear()
  for (let chapter = 1; chapter <= 13; chapter++) {
    const { run, fields } = scenario(chapter)
    const entries = Object.fromEntries(fields.filter(f => ['text', 'textarea'].includes(f.type)).map(f => [f.id, 'PRIVATE REFERENCE']))
    if (chapter === 11) Object.assign(entries, { replay: 'supported', repair: 'supported', fallback: 'supported', effects: 'supported' })
    const advice = run(entries)
    assert.doesNotMatch(JSON.stringify(advice), /PRIVATE|2027-01-04/)
  }
  for (const value of store.values()) assert.ok(JSON.parse(value)[0].every(Number.isFinite))
})

test('Invalid entries and impossible plans never overwrite a previous outcome', () => {
  store.clear()
  scenario(2).run({ first: 61 })
  scenario(2).run({ closing: 10 })
  scenario(8).run({ reserve: 220 })
  scenario(8).run({ easy: 0 })
  scenario(12).run({ windows: 0 })
  const { mentor } = scenario(2)
  const invalid = mentor('ask', { first: NaN }, { title: 'Check count', advice: 'Use a whole number.', summary: { invalid: 'first' }, next: [] })
  assert.equal(invalid.pose, 'caution')
  assert.equal(store.size, 0)
})

test('Corrupt and inaccessible storage never leaks values or blocks a session', () => {
  store.set('human-ai:amr:tool:v1:2', '[["PRIVATE",0,0],null]')
  assert.equal(scenario(2).run({ first: 42, closing: 18 }).change, '')
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('blocked') } })
  try {
    const { run, blank } = scenario(2)
    run({ first: 42, closing: 18 })
    assert.match(run({ first: 47, closing: 13 }).change, /18 to 13/)
    assert.equal(run(blank, 'clear').change, '')
  } finally {
    Object.defineProperty(globalThis, 'localStorage', original)
  }
})
