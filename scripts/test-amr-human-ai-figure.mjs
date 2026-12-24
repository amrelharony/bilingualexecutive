import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Inspect the authored tracks without exposing extra controls on the public figure.
globalThis.window = new EventTarget()
const moduleURL = new URL('../human-ai/amr-figure.js', import.meta.url)
const source = readFileSync(moduleURL, 'utf8')
  .replace(/import\('([^']+)'\)/g, (_, path) => "import('" + new URL(path, moduleURL) + "')")
const code = source + '\nawait rigReady; export {repertoire, sustained, repeatContact, cellAt, followDevice, pressPose, besideProp, carried, beside, discuss}'
const { repertoire, sustained, repeatContact, cellAt, followDevice, pressPose, besideProp, carried, beside, discuss } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('Second holds share the drawing of the contact and recover differently', () => {
  const first = repertoire(1,'read')
  for (const [name,clip] of Object.entries(repeatContact)) {
    assert.equal(clip.contact,first[name].contact)
    const approach = track => track.frames.slice(0,track.frames.indexOf(track.contact)+1)
    assert.ok(approach(clip))
    assert.equal(approach(clip),approach(first[name]),name)
    assert.notEqual(clip.frames,first[name].frames)
    assert.equal(clip.file,first[name].file)
    assert.ok(clip.repeat)
  }
})

test('He stands, breathes and looks at the reader, and beside a tool the prop stays in view', () => {
  for (let chapter=0; chapter<=13; chapter++) for (const view of ['read','academy','tools','radar','forge']) {
    const {rest} = repertoire(chapter,view)
    assert.equal(rest.file,'motion/stand')
    // The standing sheet holds parts, so it must never be drawn as a cell.
    assert.equal(window.AmrSkeleton.bind(cellAt(rest.file,rest.still)),undefined)
    assert.equal(!!rest.beside,!['read','academy'].includes(view))
    // Head, ear, hand and shoe follow him to where he stands next to the prop.
    const move = rest.beside ? window.AmrProps.shift(rest.beside)/2 : 0
    for (const [x,y,pose] of [[96,40,'pat'],[69,56,'ear'],[65,165,'high-five'],[83,236,'shoe']])
      assert.equal(pressPose((x+move)/192,y/256,undefined,rest.beside),pose,view+' '+chapter)
  }
})

test('Beside the open chat he puts the tool down and opens his hand towards the conversation', () => {
  for (const [name, track] of [...Object.entries(beside), ['discuss', discuss]]) {
    assert.doesNotMatch([track.file, ...track.files || []].join(), /tools\//, name)
    assert.equal(track.beside, undefined, name)
    assert.equal(track.timing.length, name === 'rest' ? 0 : track.frames.length, name)
  }
  for (const track of [beside.talk, beside.guide, beside.explain, discuss]) {
    assert.ok(track.files.some((file, i) => file === 'motion/point-right' && track.frames[i] === '5'))
    // The open arm in this drawing points at the page, away from the chat.
    assert.ok(!track.files.some((file, i) => file === 'motion/talk' && track.frames[i] === '2'))
  }
  assert.equal(discuss.loop, 0)
})

test('Every prop he can put down has a spot of its own, and he is never part of it', () => {
  const {ids,apart,covers,shift} = window.AmrProps
  let count = 0
  for (const id of ids) {
    const him = .5 + shift(id)/384
    for (const y of [.05,.2,.5,.8,.95]) assert.equal(covers(id,him,y),false,id)
    if (!apart(id)) { assert.equal(covers(id,.95,.7),false,id); continue }
    count++
    assert.ok([.1,.3,.5,.7,.9].some(y => covers(id,.99,y)),id)
  }
  assert.equal(count,154)
  assert.equal(covers(undefined,.9,.9),false)
})

test('Between edits he works with the tool or waits next to it, and claims nothing', () => {
  for (const view of ['tools','radar','forge']) for (let chapter=0; chapter<=13; chapter++) {
    const poses = repertoire(chapter,view), prop = poses.rest.beside
    for (const name of ['show','study','test','weigh']) {
      const track = poses['bench-'+name]
      assert.equal(track.file,'tools/'+prop)
      assert.ok(!track.frames.includes('6'),'approval belongs to a real result')
      assert.equal(track.phase,undefined)
    }
    for (const name of ['press','wait','hands','fidget','shift','aside','type','follow-1','follow-5']) {
      const track = poses['bench-'+name]
      assert.match(track.file,/^motion\//)
      assert.equal(track.beside,prop,name)
      assert.equal(track.phase,undefined)
    }
    // Reading along lasts as long as the typing does.
    assert.equal(poses['bench-type'].loop,0)
  }
  assert.equal(repertoire(4,'read')['bench-show'],undefined)
})

test('A gesture plays next to the prop when it fits, and never while he walks or is carried', () => {
  const {pat,wave,rest,'spot-right-up':mirrored} = repertoire(4,'tools')
  for (const track of [pat,wave]) {
    assert.equal(besideProp(track,'risksim').beside,'risksim')
    assert.equal(besideProp(track),track)
  }
  assert.equal(besideProp(rest,'risksim'),rest)
  // He holds these cards himself. A wave would need a third hand.
  assert.equal(besideProp(wave,'nbc'),wave)
  for (const track of [mirrored,carried['walk-left'],carried['walk-right'],carried['set-off-right']])
    assert.equal(besideProp(track,'risksim'),track)
})

test('Each chapter uses its own tool for focus, work, approval and inspection', () => {
  const props = new Set()
  for (let chapter = 1; chapter <= 13; chapter++) {
    const { rest, read, write, approve, caution } = repertoire(chapter, 'tools')
    const file = 'tools/' + rest.beside
    props.add(file)
    for (const track of [read, write, approve, caution]) assert.equal(track.file, file)
    assert.deepEqual([read.still, write.still, approve.still, caution.still], [1, 3, 6, 7])
    assert.equal(repertoire(chapter, 'read').watch.file, file)
    for (const area of ['radar', 'forge']) assert.equal(repertoire(chapter, area).rest.beside, rest.beside)
  }
  assert.equal(props.size, 13)
})

test('Every animation and reduced-motion drawing has a real sheet, and joints only where it bends', () => {
  const checked = new Set()
  for (const area of ['read', 'academy', 'tools', 'radar', 'forge']) {
    for (let chapter = 0; chapter <= 13; chapter++) {
      const tracks = [...Object.entries(repertoire(chapter, area)), ...Object.entries(sustained), ...Object.entries(repeatContact)]
      for (const [pose, track] of tracks) {
        const { timing, frames, still, files } = track
        assert.equal(timing.length, pose === 'rest' ? 0 : frames.length, pose)
        assert.ok(timing.every(ms => ms > 0), pose)
        assert.ok(frames.includes(String(still)), pose)
        assert.ok(track.loop === undefined || track.loop < frames.length, pose)
        if (files) assert.equal(files.length,frames.length,pose)
        for (const [i, slot] of [...frames].entries()) {
          const file = files?.[i] || track.file
          if (!checked.has(file)) {
            const sheet = readFileSync(new URL('../assets/companion/' + file + '.webp', moduleURL))
            assert.equal(sheet.toString('ascii', 8, 12), 'WEBP', file)
            checked.add(file)
          }
          assert.ok(+slot < 8, pose)
          const rig = window.AmrSkeleton.bind(cellAt(file, Number(slot)))
          // Films and tool drawings bring their own movement and are never bent.
          if (/^(motion|tools)\//.test(file)) { assert.equal(rig, undefined, pose); continue }
          assert.ok(rig, file + ':' + slot)
          const beat = window.AmrSkeleton.performanceBeat(rig,pose,track,i,.5)
          const parts = window.AmrSkeleton.sample(rig,.4,.5,1,-1,track.motions?.[i],track.phase,0,1,0,null,null,beat)
          assert.ok(parts.flat().every(Number.isFinite), file + ':' + slot)
        }
      }
    }
  }
  assert.ok(checked.size > 40)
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
