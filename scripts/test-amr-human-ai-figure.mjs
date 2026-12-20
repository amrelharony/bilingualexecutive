import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Inspect the authored tracks without exposing extra controls on the public figure.
globalThis.window = new EventTarget()
const moduleURL = new URL('../human-ai/amr-figure.js', import.meta.url)
const source = readFileSync(moduleURL, 'utf8')
  .replace(/^import '(.+)'$/gm, (_, path) => "import '" + new URL(path, moduleURL) + "'")
const code = source + '\nexport {repertoire, sustained, cellAt, followDevice}'
const { repertoire, sustained, cellAt, followDevice } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('Each chapter uses its own tool for focus, work, approval and inspection', () => {
  const props = new Set()
  for (let chapter = 1; chapter <= 13; chapter++) {
    const { rest, read, write, approve, caution } = repertoire(chapter, 'tools')
    props.add(rest.file)
    for (const track of [read, write, approve, caution]) assert.equal(track.file, rest.file)
    assert.deepEqual([read.still, write.still, approve.still, caution.still], [1, 2, 4, 5])
    assert.equal(repertoire(chapter, 'read').watch.file, rest.file)
    assert.equal(repertoire(chapter, 'academy').rest.file, 'life/study')
    for (const area of ['radar', 'forge']) assert.equal(repertoire(chapter, area).rest.file, rest.file)
  }
  assert.equal(props.size, 13)
})

test('Every animation and reduced-motion drawing has a real Book 1 sheet and matching joints', () => {
  const checked = new Set()
  for (const area of ['read', 'academy', 'tools', 'radar', 'forge']) {
    for (let chapter = 0; chapter <= 13; chapter++) {
      const tracks = [...Object.entries(repertoire(chapter, area)), ...Object.entries(sustained)]
      for (const [pose, track] of tracks) {
        const { file, timing, frames, still } = track
        if (!checked.has(file)) {
          const sheet = readFileSync(new URL('../assets/companion/' + file + '.webp', moduleURL))
          assert.equal(sheet.toString('ascii', 8, 12), 'WEBP', file)
          checked.add(file)
        }
        assert.equal(timing.length, pose === 'rest' ? 0 : frames.length, pose)
        assert.ok(timing.every(ms => ms > 0), pose)
        assert.ok(frames.includes(String(still)), pose)
        for (const [i, slot] of [...frames].entries()) {
          const cell = cellAt(file, Number(slot))
          const rig = window.AmrSkeleton.bind(cell)
          assert.ok(rig, file + ':' + slot)
          const parts = window.AmrSkeleton.sample(rig, .4, .5, 1, -1, track.motions?.[i], track.phase)
          assert.ok(parts.flat().every(Number.isFinite), file + ':' + slot)
        }
      }
    }
  }
})

test('Tilt stays bounded, a pickup waves once, shake requires reversals and disabling detaches sensors', t => {
  globalThis.screen = { orientation: { angle: 0 } }
  let now = 0, lean
  t.mock.method(performance, 'now', () => now)
  const style = { setProperty: (_, value) => { lean = value }, removeProperty: () => { lean = undefined } }
  const events = []
  const fire = (type, data) => window.dispatchEvent(Object.assign(new Event(type), data))
  const tilt = (beta, gamma) => fire('deviceorientation', { beta, gamma })
  const shake = x => { now += 80; fire('devicemotion', { acceleration: { x } }) }
  const stop = followDevice({ style }, pose => events.push(pose))
  tilt(0, 0)
  tilt(0, 45)
  assert.equal(lean, '3.0deg')
  tilt(65, 0)
  tilt(70, 0)
  now += 5000
  shake(-15)
  shake(15)
  assert.deepEqual(events, ['pickup'])
  shake(-15)
  stop()
  now += 5000
  tilt(0, 45)
  shake(14)
  shake(-14)
  shake(14)
  assert.deepEqual(events, ['pickup', 'shake'])
  assert.equal(lean, undefined)
})

test('A motion-only browser can tilt from gravity and ignores bumps', () => {
  globalThis.screen = { orientation: { angle: 0 } }
  const samples = []
  const style = { setProperty: (_, value) => samples.push(value), removeProperty() {} }
  const stop = followDevice({ style }, () => {})
  const gravity = (x, y, z) => window.dispatchEvent(Object.assign(new Event('devicemotion'), {
    accelerationIncludingGravity: { x, y, z }
  }))
  gravity(0, 0, -9.8)
  gravity(3, 0, -9.4)
  gravity(15, 0, -9.4)
  stop()
  assert.deepEqual(samples, ['0.0deg', '2.4deg'])
})
