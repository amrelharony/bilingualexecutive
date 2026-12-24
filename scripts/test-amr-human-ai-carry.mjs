import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../js/mascot/amr-carry.js', import.meta.url), 'utf8')
const { mountCarry } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))

// A 90 by 120 button resting 10px from the right of a 1280px page, 20px from its bottom.
function stage(t, { liftable = true, loaded = true } = {}) {
  let now = 1000, handle = 0, frameTime = 16
  const jobs = new Map(), listeners = {}, poses = [], captured = []
  const add = (run, wait) => { jobs.set(++handle, { at: now + wait, run }); return handle }
  const fakes = {
    setTimeout: (run, wait) => add(run, wait), clearTimeout: id => jobs.delete(id),
    requestAnimationFrame: run => add(() => run(now), frameTime), cancelAnimationFrame: id => jobs.delete(id),
    innerWidth: 1280, performance: { now: () => now }
  }
  for (const [name, value] of Object.entries(fakes)) {
    const own = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
    t.after(() => own ? Object.defineProperty(globalThis, name, own) : delete globalThis[name])
  }
  const button = {
    dataset: {}, style: { translate: '' }, offsetHeight: 120,
    addEventListener(type, run) { (listeners[type] ??= []).push(run) },
    setPointerCapture: id => captured.push(id),
    getBoundingClientRect() {
      const { x, y } = f.at()
      return { left: 1180 + x, right: 1270 + x, top: 660 + y, bottom: 780 + y }
    }
  }
  const figure = { liftable: () => liftable, ready: async () => loaded, carry: pose => poses.push(pose) }
  const f = {
    button, poses, captured,
    at() { const [x, y] = (button.style.translate || '0 0').split(' ').map(parseFloat); return { x, y } },
    advance(ms) {
      const end = now + ms
      for (;;) {
        const next = [...jobs].filter(([, job]) => job.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
        if (!next) break
        jobs.delete(next[0]); now = next[1].at; next[1].run()
      }
      now = end
    },
    slow(ms) { frameTime = ms },
    send(type, x, y, extra) {
      const event = { type, pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y, timeStamp: now, detail: 1,
        preventDefault() { event.prevented = true }, stopImmediatePropagation() {}, ...extra }
      for (const run of listeners[type]) run(event)
      return event
    },
    // Order of the drawings, without repeats.
    seen: () => poses.filter((pose, i) => pose !== poses[i - 1])
  }
  f.carry = mountCarry(button, figure)
  return f
}

test('Let go, Amr falls, finds his feet, walks back to his corner and straightens his jacket', t => {
  const f = stage(t)
  f.send('pointerdown', 1225, 720)
  for (let i = 1; i <= 10; i++) { f.advance(40); f.send('pointermove', 1225 - 60 * i, 720 - 30 * i) }
  assert.deepEqual(f.at(), { x: -600, y: -300 })
  assert.equal(f.button.dataset.carried, 'air')
  f.advance(200)
  assert.equal(f.poses.at(-1), 'dangle-left')
  f.send('pointerup', 625, 420)
  assert.equal(f.poses.at(-1), 'fall')
  assert.ok(f.send('click', 625, 420).prevented, 'a drop is not a tap')
  f.advance(9000)
  assert.deepEqual(f.seen().slice(-7), ['fall', 'fall-end', 'touch-down', 'set-off-right', 'halt-right', 'lapels', ''])
  assert.equal(f.button.style.translate, '')
  assert.ok(!('carried' in f.button.dataset))
})

test('He is surprised once, then hangs quietly, and only reaches for the floor from higher up', t => {
  const f = stage(t)
  f.send('pointerdown', 1225, 720); f.advance(40)
  f.send('pointermove', 1225, 690); f.advance(40)
  f.send('pointermove', 1225, 660)
  assert.equal(f.poses.at(-1), 'lifted')
  f.advance(40); f.send('pointermove', 1195, 660)
  assert.equal(f.poses.at(-1), 'drag-left')
  f.advance(40); f.send('pointermove', 1195, 690)
  assert.equal(f.poses.at(-1), 'held')
  f.send('pointerup', 1195, 690)
  f.advance(9000)
  assert.ok(f.seen().includes('fall') && !f.seen().includes('fall-end'))
})

test('A tap stays a tap, and a quick flick is held from the first touch', t => {
  const f = stage(t)
  f.send('pointerdown', 1225, 720)
  assert.deepEqual(f.captured, [1])
  f.send('pointermove', 1230, 724)
  f.send('pointerup', 1230, 724)
  assert.ok(!f.send('click', 1230, 724).prevented)
  assert.deepEqual(f.poses, [])
  assert.equal(f.button.style.translate, '')
})

test('Amr stays on the page and never goes below his own floor', t => {
  const f = stage(t)
  f.send('pointerdown', 1225, 720)
  f.send('pointermove', -900, 2000)
  assert.deepEqual(f.at(), { x: -1172, y: 0 })
  f.send('pointermove', 3000, -2000)
  assert.deepEqual(f.at(), { x: 2, y: -652 })
})

test('He can be caught on his way home', t => {
  const f = stage(t)
  f.send('pointerdown', 1225, 720); f.advance(40)
  f.send('pointermove', 725, 720); f.send('pointercancel', 725, 720)
  f.advance(1500)
  const { x } = f.at()
  assert.ok(x > -500 && x < -100 && f.poses.at(-1) === 'set-off-right')
  f.send('pointerdown', 1225 + x, 720)
  assert.equal(f.poses.at(-1), 'lifted')
  f.advance(2000)
  assert.equal(f.at().x, x)
})

test('A busy page slows his walk and never makes him skip', t => {
  const f = stage(t)
  f.send('pointerdown', 1225, 720); f.advance(40)
  f.send('pointermove', 825, 720); f.send('pointercancel', 825, 720)
  f.advance(700)
  f.slow(900)
  let last = f.at().x
  for (let i = 0; i < 8; i++) { f.advance(900); const { x } = f.at(); assert.ok(x - last < 12, x - last); last = x }
})

test('He walks on once his steps have loaded, and stands in place otherwise', async t => {
  for (const [options, expected] of [[{}, ['walk-left', 'halt-left', '']], [{ loaded: false }, []], [{ liftable: false }, []]]) {
    const f = stage(t, options)
    let shown, done = 0
    await f.carry.enter(() => { shown = f.at().x }, () => done++)
    assert.equal(shown, expected.length ? 100 : 0)
    f.advance(4000)
    assert.deepEqual(f.poses, expected)
    assert.equal(done, 1)
    assert.equal(f.button.style.translate, '')
  }
})

test('With reduced motion he is not picked up', t => {
  const f = stage(t, { liftable: false })
  f.send('pointerdown', 1225, 720)
  f.send('pointermove', 625, 420)
  assert.deepEqual(f.poses, [])
  assert.equal(f.button.style.translate, '')
})
