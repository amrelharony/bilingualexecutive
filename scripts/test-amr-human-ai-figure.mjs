import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Inspect the authored tracks without exposing extra controls on the public figure.
globalThis.window = new EventTarget()
const moduleURL = new URL('../human-ai/amr-figure.js', import.meta.url)
const source = readFileSync(moduleURL, 'utf8')
  .replace(/import\('([^']+)'\)/g, (_, path) => "import('" + new URL(path, moduleURL) + "')")
const code = source + '\nawait rigReady; export {repertoire, sustained, repeatContact, cellAt, followDevice, pressPose, blinkTransform}'
const { repertoire, sustained, repeatContact, cellAt, followDevice, pressPose, blinkTransform } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('Second holds preserve contact and use different recovery drawings without a second hop', () => {
  const first = repertoire(1,'read')
  for (const [name,clip] of Object.entries(repeatContact)) {
    assert.equal(clip.frames.slice(0,4),first[name].frames.slice(0,4))
    assert.equal(clip.frames[3],'3')
    assert.notEqual(clip.frames,first[name].frames)
    assert.equal(clip.file,first[name].file)
  }
  assert.ok(!repeatContact.shoe.frames.includes('0'))
  assert.ok(!repeatContact['high-five'].frames.includes('4'))
})

function restingRig(view, chapter) {
  const {rest} = repertoire(chapter, view)
  return window.AmrSkeleton.bind(cellAt(rest.file, rest.still))
}

test('Resting lids match the measured eyes and leave the page-turn and downward glances alone', () => {
  for (const view of ['tools','radar']) {
    const rig = restingRig(view, 0)
    assert.match(blinkTransform(rig), /^translate\([\d.%-]+,[\d.%-]+\) rotate\([\d.-]+rad\) scaleX\([\d.]+\)$/)
    assert.equal(blinkTransform({...rig, fixedEyes:true}), undefined)
  }
  assert.equal(blinkTransform(restingRig('tools', 8)), undefined)
  assert.equal(blinkTransform(window.AmrSkeleton.bind(cellAt('life/reading',1))), undefined)
  assert.equal(blinkTransform(window.AmrSkeleton.bind(cellAt('life/reading',0),true)), undefined)
})

test('He stands and breathes beside a chapter and keeps his prop beside a tool', () => {
  for (let chapter=0; chapter<=13; chapter++) for (const view of ['read','academy']) {
    const {rest} = repertoire(chapter,view)
    assert.equal(rest.file,'motion/stand')
    // The standing sheet holds parts, so it must never be drawn as a cell.
    assert.equal(restingRig(view,chapter),undefined)
    // Head, ear, hand and shoe of the standing figure, without a joint map.
    assert.equal(pressPose(93/192,40/256),'pat')
    assert.equal(pressPose(66/192,56/256),'ear')
    assert.equal(pressPose(62/192,165/256),'high-five')
    assert.equal(pressPose(80/192,236/256),'shoe')
  }
  for (const view of ['tools','radar','forge']) {
    const poses = repertoire(4,view)
    for (const name of ['press','show','study','test','weigh']) {
      const track = poses['bench-'+name]
      assert.equal(track.file,poses.rest.file)
      assert.equal(track.motions.length,track.frames.length)
      assert.ok(!track.frames.includes('4'),'approval belongs to a real result')
      assert.equal(track.phase,undefined)
    }
  }
  assert.equal(repertoire(4,'read')['bench-show'],undefined)
})

test('Press targets follow illustrated heads and hands across all tools', () => {
  for (const view of ['tools','radar','forge']) {
    for (let chapter=0; chapter<=13; chapter++) {
      const rig = restingRig(view,chapter)
      const [x,y] = rig.p[0]
      assert.equal(pressPose(x/192,(y-12)/256,rig), 'pat', rig.file)
      for (const side of [-1,1]) {
        // On the timer drawing the raised hand covers the screen-left ear.
        const covered = rig.file === 'tool-actions/ticker' && side === -1
        assert.equal(pressPose((x+side*23)/192,(y+14)/256,rig), covered?'high-five':'ear', rig.file)
      }
      for (const [wx,wy] of rig.p.slice(5,7)) assert.equal(pressPose(wx/192,wy/256,rig),'high-five',rig.file)
      for (const [sx,sy] of rig.p.slice(11,13)) assert.equal(pressPose(sx/192,(sy+10)/256,rig),'shoe',rig.file)
    }
  }
})

test('Each chapter uses its own tool for focus, work, approval and inspection', () => {
  const props = new Set()
  for (let chapter = 1; chapter <= 13; chapter++) {
    const { rest, read, write, approve, caution } = repertoire(chapter, 'tools')
    props.add(rest.file)
    for (const track of [read, write, approve, caution]) assert.equal(track.file, rest.file)
    assert.deepEqual([read.still, write.still, approve.still, caution.still], [1, 2, 4, 5])
    assert.equal(repertoire(chapter, 'read').watch.file, rest.file)
    for (const area of ['radar', 'forge']) assert.equal(repertoire(chapter, area).rest.file, rest.file)
  }
  assert.equal(props.size, 13)
})

test('Every animation and reduced-motion drawing has a real Book 1 sheet and matching joints', () => {
  const checked = new Set()
  for (const area of ['read', 'academy', 'tools', 'radar', 'forge']) {
    for (let chapter = 0; chapter <= 13; chapter++) {
      const tracks = [...Object.entries(repertoire(chapter, area)), ...Object.entries(sustained), ...Object.entries(repeatContact)]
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
        assert.ok(track.loop === undefined || track.loop < frames.length, pose)
        // The twelve films bring their own movement and are never bent.
        if (file.startsWith('motion/')) {
          for (const slot of frames) assert.equal(window.AmrSkeleton.bind(cellAt(file, Number(slot))), undefined, pose)
          continue
        }
        for (const [i, slot] of [...frames].entries()) {
          const cell = cellAt(file, Number(slot))
          const rig = window.AmrSkeleton.bind(cell)
          assert.ok(rig, file + ':' + slot)
          const beat = window.AmrSkeleton.performanceBeat(rig,pose,track,i,.5)
          const parts = window.AmrSkeleton.sample(rig,.4,.5,1,-1,track.motions?.[i],track.phase,0,1,0,null,null,beat)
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
  assert.equal(lean, '10.0deg')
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
  assert.deepEqual(samples, ['0.0deg', '10.0deg'])
})

function phone(t, angle = 0) {
  let now = 0, lean
  const oldWindow = globalThis.window, oldScreen = globalThis.screen
  globalThis.window = Object.assign(new EventTarget(), { DeviceOrientationEvent: class {} })
  globalThis.screen = { orientation: { angle } }
  t.mock.method(performance, 'now', () => now)
  const style = {
    setProperty: (_, value) => { lean = parseFloat(value) },
    removeProperty: () => { lean = undefined }
  }
  const poses = []
  const stop = followDevice({ style }, pose => poses.push(pose))
  t.after(() => { stop(); globalThis.window = oldWindow; globalThis.screen = oldScreen })
  const emit = (type, data) => window.dispatchEvent(Object.assign(new Event(type), data))
  return {
    poses, stop,
    get lean() { return lean },
    tick(ms) { now += ms },
    tilt(alpha, beta, gamma) { emit('deviceorientation', { alpha, beta, gamma }) },
    gravity(x, y, z) { emit('devicemotion', { accelerationIncludingGravity: { x, y, z } }) }
  }
}

test('Upright turns lean both ways without reacting to equivalent angle pairs or a held phone', t => {
  const p = phone(t)
  p.tilt(0, 90, 0)
  p.tilt(285, 90, 75)
  assert.equal(p.lean, 0)
  p.tilt(0, 90, 20)
  assert.ok(p.lean >= 8 && p.lean <= 10)
  const held = p.lean
  p.tick(1400)
  p.gravity(0, 9.8, 0)
  assert.equal(p.lean, held)
  p.tilt(0, 90, -20)
  assert.equal(p.lean, -held)
  p.tilt(0, 90, .5)
  assert.equal(p.lean, 0)
  assert.deepEqual(p.poses, [])
})

test('A phone picked up from flat calibrates its upright angle and resets on rotation', t => {
  const p = phone(t)
  p.tilt(0, 0, 0)
  p.tilt(40, 83, 0)
  assert.deepEqual(p.poses, ['pickup'])
  assert.equal(p.lean, 0)
  p.tilt(40, 83, 25)
  assert.equal(p.lean, 10)
  screen.orientation.angle = 90
  p.tilt(40, 0, -80)
  assert.equal(p.lean, 0)
  p.tilt(40, 16, -80)
  assert.ok(p.lean > 1)
  p.tilt(40, -16, -80)
  assert.ok(p.lean < -1)
  assert.deepEqual(p.poses, ['pickup'])
})

for (const sign of [1, -1]) {
  test('An initial orientation followed by gravity keeps its neutral angle and yields on recovery, sign ' + sign, t => {
    const p = phone(t)
    const gravity = x => p.gravity(x * sign, 0, 9.3 * sign)
    p.tilt(0, 0, 0)
    p.tick(100)
    gravity(-3)
    assert.equal(p.lean, 0)
    p.tick(600)
    p.tilt(null, null, null)
    gravity(14)
    assert.equal(p.lean, 0)
    gravity(-3)
    const right = p.lean
    assert.ok(right >= 8 && right <= 10)
    gravity(3)
    assert.equal(p.lean, -right)
    p.tilt(0, 0, -18)
    assert.ok(Math.abs(p.lean + right) < .15)
    gravity(-3)
    assert.ok(p.lean < -2)
    p.tilt(0, 0, 0)
    assert.equal(p.lean, 0)
    p.stop()
    p.tick(600)
    gravity(3)
    assert.equal(p.lean, undefined)
  })
}

test('A small intentional lean visibly moves the head while hand tremor stays neutral', t => {
  const p = phone(t)
  p.tilt(0,0,0)
  p.tilt(0,0,2)
  assert.equal(p.lean,0)
  p.tilt(0,0,10)
  assert.ok(p.lean >= 6 && p.lean < 8)
  p.tilt(0,0,-10)
  assert.ok(p.lean <= -6 && p.lean > -8)
  p.tilt(0,0,1)
  assert.equal(p.lean,0)
})
