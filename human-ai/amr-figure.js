// Reuse the original illustrations, their measured joints and the Book 1 renderer.
// Book 2 has its own page lifecycle, so it doesn't start Book 1's app controllers.
// A slow joint map must never block chat, tapping or the first illustration.
const rigReady = Promise.all([
  import('../js/mascot/amr-proportions.js?v=stand-1'),
  import('../js/mascot/amr-skeleton.js?v=stand-1'),
  // The figure at rest and the joins between drawings.
  import('../js/mascot/amr-stand.js?v=stand-1'),
  import('../js/mascot/amr-studio.js?v=stand-1'),
  import('../js/mascot/amr-flow.js?v=1')
]).then(() => true, () => false)
// Wait a moment for the living figure rather than swap drawings on screen.
const standReady = Promise.race([rigReady, new Promise(resolve => setTimeout(resolve, 1500, false))])
const standing = 'motion/stand'
let portraits
const portraitReady = typeof HTMLCanvasElement === 'function' &&
  import('../assets/amr-279/renderer.js').then(api => portraits = api, () => null)
const reactions = {
  ear:'listen', shoe:'shoes', guide:'show', explain:'talk', quiz:'ask-you',
  'open-card':'document', reveal:'idea', 'save-card':'saved', 'chapter-done':'celebrate'
}

// In chapter order. Each tool sheet has rest, reach, use, show, approve and inspect.
const props = [
  ['threelevelai', 'build'], ['ticker', 'dial'], ['stratcompass', 'trace'],
  ['risksim', 'compare'], ['charter', 'write'], ['guardrails', 'guard'],
  ['twoinbox', 'sort'], ['squad', 'place'], ['assessment', 'mark'],
  ['factsaudit', 'scan'], ['aikillswitch', 'press'], ['roi', 'press'], ['bilingual90day', 'plot']
]
const directories = { tools: ['cognitive', 'build'], radar: ['assessment', 'scan'], forge: ['roadmap12', 'plot'] }

// Frame numbers are zero-based. The last hold gives a gesture time to register.
function clip(file, frames, timing, still, phase) {
  return { file, frames, timing, still, phase }
}
const gestures = {
  read: clip('life/reading', '1231', [260, 300, 520, 420], 1),
  think: clip('amr-motion-think', '01234567', [185, 175, 205, 290, 300, 210, 280, 390], 3),
  write: clip('amr-motion-write', '12345467', [210, 205, 295, 245, 220, 230, 270, 360], 3),
  approve: clip('amr-motion-delight', '0167', [220, 240, 1200, 280], 6, 'improved'),
  caution: clip('executive/expression', '123', [230, 680, 1000], 3, 'invalid'),
  wave: clip('amr-motion-wave', '0123434567', [85, 95, 145, 210, 175, 170, 180, 245, 115, 195], 4),
  listen: clip('amr-motion-curious', '01234567', [100, 115, 175, 295, 745, 200, 180, 175], 4),
  talk: clip('executive/dialogue', '012101354', [140, 165, 135, 180, 130, 155, 210, 525, 730], 5),
  quiz: clip('life/study', '1231', [260, 460, 920, 320], 3),
  'open-card': clip('life/study','0121',[145,230,410,290],1),
  reveal: clip('life/study','123',[195,330,870],3),
  'save-card': clip('life/study','3210',[165,260,280,550],0),
  guide: clip('life/coach','0123',[155,350,345,710],3),
  explain: clip('life/reading','14567',[140,195,240,380,690],7),
  compare: clip('life/audit','01230',[225,380,340,475,330],0),
  watch: clip('amr-motion-idle', '12367', [200, 480, 380, 230, 320], 2),
  ear: clip('amr-motion-curious', '01234567', [85,115,140,125,550,190,330,200], 4),
  shoe: clip('amr-motion-land', '75432101234567', [70,110,130,100,90,125,155,125,85,140,120,155,310,200], 3),
  pat: clip('amr-motion-pat', '01234567', [85, 105, 140, 290, 455, 305, 255, 260], 4),
  'high-five': clip('amr-motion-high-five', '01234567', [70, 100, 130, 230, 310, 165, 135, 185], 3),
  'pickup-book': clip('life/coach', '45676', [250, 180, 250, 1120, 290], 7),
  shake: clip('life/physical', '012103', [125, 170, 300, 200, 140, 430], 1),
  // Keep the feet planted through the turn, even in the compact dock.
  spin: clip('amr-motion-attention', '45676501210', [95, 100, 130, 175, 105, 95, 105, 130, 175, 115, 190], 6),
  'look-around': clip('amr-motion-attention', '01214564', [75, 105, 200, 100, 85, 100, 210, 150], 2),
  peek: clip('amr-motion-curious', '01234567', [90, 105, 120, 150, 420, 155, 110, 170], 4),
  offline: clip('executive/expression', '123', [230, 660, 760], 3, 'invalid'),
  // The same open hand and pen as Book 1, mirrored for the right-hand side.
  ...Object.fromEntries(['left','right'].flatMap(side => Object.entries({up:7, middle:6, down:5}).map(([level, slot]) =>
    ['point-'+side+'-'+level, {...clip('executive/controls', '46'+slot, [135, 180, 1500], slot), mirror:side === 'right'}]))),
  windswept: clip('life/physical', '4565657', [90, 130, 210, 150, 210, 240, 620], 6),
  thanks: clip('amr-motion-delight', '01234567', [100, 120, 150, 190, 260, 420, 520, 240], 5),
  headphones: clip('motion/headphones', '012', [420, 380, 520], 2),
  'headphones-off': clip('motion/headphones', '7', [1200], 7),
  // Answers to what a visitor does on the page.
  'scroll-rush': clip('motion/scroll-rush', '01234567', [160, 150, 300, 440, 280, 320, 420, 560], 3),
  'catch-book': clip('motion/download-catch', '01234567', [240, 280, 240, 600, 620, 170, 900, 500], 6),
  'keep-quote': clip('motion/copy-quote', '01234567', [200, 170, 210, 520, 420, 290, 380, 650], 7),
  'lights-off': clip('motion/light-switch', '0123', [240, 240, 520, 1100], 3),
  'lights-on': clip('motion/light-switch', '4567', [240, 240, 520, 1100], 7),
  popcorn: clip('motion/trailer-popcorn', '01234567', [420, 320, 620, 560, 620, 560, 850, 650], 7),
  goodbye: clip('motion/goodbye-return', '0123', [240, 280, 760, 1000], 2),
  'glad-return': clip('motion/goodbye-return', '4567', [240, 280, 380, 900], 7),
  'knock-glass': clip('motion/tap-glass', '0121234567', [200, 190, 130, 100, 160, 480, 420, 480, 560, 560], 6),
  // He leans towards what the mouse rests on, then presents it. The sheet
  // leans left, so the other side is its mirror.
  ...Object.fromEntries(['left','right'].flatMap(side => Object.entries({up:2, middle:3, down:4}).map(([level, look]) =>
    ['spot-'+side+'-'+level, {...clip('motion/lean-look', '01'+look+'567', [110, 160, 560, 760, 480, 360], look), mirror:side === 'right'}]))),
  sleepy: clip('motion/sleep', '101', [500, 1650, 900], 0),
  wake: clip('motion/sleep', '567', [450, 900, 950], 7),
  online: clip('executive/dialogue', '3703', [200, 250, 145, 560], 3),
  highlight: clip('life/reading', '4567', [180, 240, 385, 530], 6),
  'chapter-done': clip('life/reading', '3210', [320, 215, 220, 780], 0)
}

// Start and hold on the same frame. The second release is a small
// acknowledgment, never a chain of increasingly large reactions.
const repeatContact = {
  pat: clip('amr-motion-pat','0123234567',[85,105,140,100,165,195,495,345,210,200],4),
  ear: clip('amr-motion-curious','0123454567',[85,115,140,110,310,180,370,180,325,170],4),
  'high-five': clip('amr-motion-high-five','0123567',[70,100,130,255,195,380,270],3),
  shoe: clip('amr-motion-land','75434567',[70,110,130,130,195,235,510,310],3)
}
for (const track of Object.values(repeatContact)) track.repeat = true

// The longer films drawn as one continuous movement. Frame 0 is number 1 in the
// artist's notes. Without a loop, the last frame holds until the next pose.
function film(sheet, frames, timing, loop, mirror) {
  return {...clip('motion/' + sheet, frames, timing, Number(frames.at(-1))), loop, mirror}
}
const music = film('headphones', '3454345436', Array(10).fill(470), 0)
const stroll = mirror => film('walk', '01234567', Array(8).fill(78), 0, mirror)
const carried = {
  lifted: film('carry', '022123', [260, 190, 420, 300, 420, 300], 2),
  fall: film('carry', '4', [400]),
  'touch-down': film('carry', '56', [170, 400]),
  lapels: film('carry', '7', [900]),
  'walk-right': stroll(false),
  'walk-left': stroll(true),
  // His legs trail the hand, then swing until they settle.
  ...Object.fromEntries([['right','1','3'], ['left','3','1']].flatMap(([side, trail, swing]) => [
    ['drag-' + side, film('carry', '2' + trail, [150, 260], 0)],
    ['swing-' + side, film('carry', trail, [400])],
    ['dangle-' + side, film('carry', trail + '2' + swing + '2' + trail + '2' + swing + '2' + trail + '2' + swing + '2',
      [80, 95, 250, 110, 230, 125, 210, 150, 560, 380, 560, 900], 8)]
  ]))
}

// The voice controller explicitly releases a sustained pose on pause or stop.
// Keep the same face and stance between syllables. Hold the listening hand still.
const sustained = {
  talk: clip('executive/dialogue', '012101310103', [125, 155, 110, 160, 140, 175, 285, 160, 120, 175, 130, 330], 3),
  listen: clip('amr-motion-curious', '01234', [100, 115, 175, 295, 745], 4),
  doze: film('sleep', '0123232323234', [700, 900, ...Array(10).fill(1500), 2300], 2),
  ...carried
}

function repertoire(chapter, view) {
  const tool = Object.hasOwn(directories, view)
  const [prop, move] = props[chapter - 1] || (tool ? directories[view] : [])
  const file = prop && 'tool-actions/' + prop
  const rest = tool ? clip(file, '0', [], 0)
    // Between actions he stands, breathes and looks at the reader.
    : clip(standing, '0', [], 0)
  const poses = { ...gestures, ...window.AmrGyroArt?.tracks, rest, pickup: gestures.wave }
  if (file) {
    poses.watch = clip(file, '0123', [190, 350, 750, 850], 3)
    poses.approve = clip(file, '34', [370, 1450], 4, 'improved')
    poses.caution = clip(file, '015', [180, 350, 1650], 5, 'invalid')
    if (tool) {
      // Read a control, then operate it. Keep the same prop in both hands.
      poses.read = clip(file, '010', [140, 850, 200], 1)
      poses.write = clip(file, '121', [240, 840, 370], 2)
      poses.write.motions = ['reach', move, 'settle'].map(move => ({ move, side: 'right', level: .75 }))
      // Keep the working prop in view when saving or comparing a draft.
      // Neither operation is evidence that the result improved.
      poses['save-card'] = clip(file,'1230',[180,350,470,320],2)
      poses.compare = clip(file,'01210',[160,310,475,355,260],2)
      // What he does between edits and results. None of it claims an outcome.
      for (const [name, frames, timing, moves] of [
        ['press', '121', [90, 340, 210], ['reach', 'press', 'settle']],
        ['show', '13', [200, 1350], ['reach', 'present']],
        ['study', '5', [1700], ['inspect']],
        ['test', '121', [230, 640, 300], ['reach', move, 'settle']],
        ['weigh', '1513', [240, 1250, 220, 900], ['reach', 'inspect', 'reach', 'present']]
      ]) poses['bench-' + name] = {...clip(file, frames, timing, Number(frames[0])), motions:moves.map(move => ({move, side:'right', level:.62}))}
      poses['save-card'].motions = ['reach',move,'present','settle'].map(move => ({move,side:'right',level:.68}))
      poses.compare.motions = ['reach','inspect','compare','inspect','settle'].map(move => ({move,side:'right',level:.74}))
    }
  }
  return poses
}

function cellAt(file, index) {
  const prop = file.startsWith('tool-actions/')
  const cols = prop ? 3 : 4
  const x = (index % cols) * 100 / (cols - 1)
  const y = Math.floor(index / cols) * 100
  return { file, index, cols, position: x + '% ' + y + '%' }
}

// Registered head and wrist positions are in 192 × 256 stage units. On
// several tools a sign moves the face toward one side of the canvas.
function pressPose(x, y, rig) {
  const [cx, cy] = rig?.p[0] || [96, 45]
  const dx = Math.abs(x * 192 - cx)
  const dy = y * 256 - cy
  const head = (dx / 38) ** 2 + (dy / 41) ** 2
  if (rig && [5,6].some(i => {
    if (i === rig.occluded) return false
    const [wx, wy] = rig.p[i]
    const wrist = ((x * 192 - wx) / 22) ** 2 + ((y * 256 - wy) / 27) ** 2
    return wrist <= 1 && wrist < head
  })) return 'high-five'
  if (dx > 16 && dx < 41 && dy >= -7 && dy < 30) return 'ear'
  return head <= 1 || y < .36 ? 'pat' : y > .84 ? 'shoe' : 'high-five'
}

// Only use the open-eyed poses reviewed against the original drawings.
// Never add a second lid over a downward gaze or an active prop.
const blinkFrames = new Set([
  'life/reading', 'life/study', 'tool-actions/cognitive', 'tool-actions/assessment',
  'tool-actions/risksim', 'tool-actions/charter', 'tool-actions/guardrails',
  'tool-actions/twoinbox', 'tool-actions/factsaudit', 'tool-actions/aikillswitch', 'tool-actions/roi'
])
function blinkTransform(rig) {
  if (!rig || rig.fixedEyes || !blinkFrames.has(rig.file)) return
  const [left, right] = rig.detail.eyes
  if (Math.min(left.confidence, right.confidence) < .8) return
  const [x,y] = left.iris, [u,v] = right.iris
  const width = Math.hypot(u-x,v-y)
  if (width < 18 || width > 28) return
  // The two painted lids sit at (87,52) and (111,52) on the blink sheet.
  return 'translate(' + (((x+u)/2-99)*100/192) + '%,' + (((y+v)/2-52)*100/256) +
    '%) rotate(' + Math.atan2(v-y,u-x) + 'rad) scaleX(' + (width/24) + ')'
}

// Called only while enabled, visible and outside reduced-motion mode. Permission
// is handled by the settings UI. No samples leave this closure.
function followDevice(figure, gesture, playful = false, grant = true, canTurn = () => true) {
  const rad = Math.PI / 180
  const gyro = playful && window.AmrGyroArt ? window.AmrGyro?.createGyro() : null
  if (gyro) window.AmrGyroArt.connect(figure,gyro)
  let lastFlat = -Infinity
  let baseline, upright, gravitySign, lastLean, orientation
  let flat = false, lastGesture = -Infinity, lastPickup = -Infinity
  let heading, invertedSince, faceDownSince
  const peaks = new Map()
  function cue(pose) {
    const now = performance.now()
    if (now - lastGesture < (pose === 'pickup' ? 2600 : 4500)) return
    if (pose === 'pickup') {
      if (now - lastPickup < 30000) pose = 'pickup-book'
      lastPickup = now
    }
    lastGesture = now
    gesture(pose)
  }
  function screenAngle() {
    return (window.AmrTilt?.screenAngle() ?? screen.orientation?.angle ?? window.orientation ?? 0) * rad
  }
  function playTurn(angles, up, z) {
    const now = performance.now()
    // A brief pass through landscape isn't a flip. Wait for the reader to
    // return to a position where they can see the gesture.
    if (up < -.75) invertedSince ??= now
    else if (invertedSince != null) {
      if (now - invertedSince >= 500) cue('peek')
      invertedSince = undefined
    }
    if (z < -.75) faceDownSince ??= now
    else if (faceDownSince != null) {
      if (now - faceDownSince >= 500) cue('peek')
      faceDownSince = undefined
    }
    // Match Book 1's screen-up steering gesture. Single compass jumps and
    // ordinary portrait/landscape turns must not trigger it.
    if (!angles || z < .83 || gyro?.active(now)) { heading = null; return }
    const angle = angles.alpha / rad
    const step = heading && ((angle - heading.angle + 540) % 360) - 180
    if (!heading || now - heading.last > 140 || now - heading.start > 640 ||
        Math.abs(step) > 35 || step * Math.sign(heading.arc) < -3) {
      heading = { angle, start: now, last: now, arc: 0 }
      return
    }
    heading.angle = angle
    heading.last = now
    heading.arc += step
    if (now - heading.start >= 100 && Math.abs(heading.arc) >= 46) {
      heading = null
      cue('spin')
    }
  }
  function leanFromGravity(x, y, z, angles) {
    const angle = screenAngle()
    const side = x * Math.cos(angle) + y * Math.sin(angle)
    const up = y * Math.cos(angle) - x * Math.sin(angle)
    if (baseline?.angle !== angle) {
      if (baseline && playful) cue('look-around')
      baseline = { angle, side }
      heading = null
      upright = undefined
      flat = false
    }
    let offset = side - baseline.side
    // At a steep reading angle even a large turn can leave gravity unchanged.
    // As in Book 1, compare screen normals in the original device frame. Paired
    // alpha/gamma jumps cancel out when the phone passes through vertical.
    if (!angles || Math.abs(z) >= .72) upright = undefined
    else {
      upright ??= angles
      const turn = angles.alpha - upright.alpha
      const nx = Math.sin(angles.g), ny = -Math.sin(angles.b) * Math.cos(angles.g)
      const rx = nx * Math.cos(turn) - ny * Math.sin(turn)
      const ry = nx * Math.sin(turn) + ny * Math.cos(turn)
      const rz = z * Math.cos(upright.b) - ry * Math.sin(upright.b)
      const right = rx * Math.cos(upright.g) - rz * Math.sin(upright.g)
      const down = -ry * Math.cos(upright.b) - z * Math.sin(upright.b)
      const across = right * Math.cos(angle) + down * Math.sin(angle)
      if (Math.abs(across) > Math.abs(offset) && (Math.abs(offset) < .05 || across * offset > 0)) {
        offset += (across - offset) * Math.min(1, (.72 - Math.abs(z)) / .42)
      }
    }
    // A 3° lean moves the head only four pixels on a phone. Keep a quiet
    // center, then move the head about 9–15 pixels on a deliberate turn.
    const lean = Math.sign(offset) * Math.min(10, Math.max(0, Math.abs(offset) - .05) * 52)
    const value = lean.toFixed(1) + 'deg'
    if (value !== lastLean) figure.style.setProperty('--amr-lean', value)
    if (figure.dataset && value !== lastLean) {
      if (Math.abs(lean) >= 5) figure.dataset.lean = lean < 0 ? 'left' : 'right'
      else if (Math.abs(lean) < 3) delete figure.dataset.lean
    }
    lastLean = value
    if (playful) playTurn(angles, Math.min(y, up), z)
    if (up < -.75 || z < -.75) flat = false
    else if (z > .94) { flat = true; lastFlat = performance.now() }
    if (flat && up > .68) {
      flat = false
      cue('pickup')
    }
  }
  function tilt({alpha, beta, gamma}) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return
    const b = beta * rad, g = gamma * rad
    const x = Math.sin(g) * Math.cos(b), y = Math.sin(b), z = Math.cos(g) * Math.cos(b)
    orientation = {time:performance.now(), x, y, z, angle:screenAngle()}
    leanFromGravity(x, y, z, Number.isFinite(alpha) ? {alpha:alpha * rad, b, g} : undefined)
  }
  function move(event) {
    // Setup has already checked both permissions. A browser can advertise
    // orientation but send just one sample. Use valid gravity if updates stall.
    const now = performance.now()
    const gravity = event.accelerationIncludingGravity
    if (gravity && (!orientation || now - orientation.time >= 600)) {
      const {x, y, z} = gravity
      const length = Math.hypot(x, y, z)
      if (length > 8 && length < 11.5 && [x, y, z].every(Number.isFinite)) {
        const angle = screenAngle()
        const up = y * Math.cos(angle) + x * Math.sin(angle)
        gravitySign ??= Math.sign(Math.abs(z) > 3 ? z : up) || 1
        const scale = gravitySign / length
        const gx = -x * scale, gy = y * scale, gz = z * scale
        // A steady held turn can also stop orientation events. Preserve it
        // until a genuine change, then let gravity carry the same calibration.
        if (!orientation || orientation.angle !== angle ||
            Math.hypot(gx - orientation.x, gy - orientation.y, gz - orientation.z) > .05) {
          orientation = undefined
          leanFromGravity(gx, gy, gz)
        }
      }
    }
    if (gyro) {
      if (!canTurn() || invertedSince != null || faceDownSince != null) gyro.reset()
      else {
        const turn = gyro.sample(event.rotationRate,now,Math.round(screenAngle()/rad))
        if (turn && !(turn.startsWith('pitch') && (flat || now-lastFlat < 1050)) &&
            !Array.from(peaks.values()).some(peak => now-peak.time < 360)) cue('gyro-'+turn)
      }
    }
    // Two quick reversals on one axis distinguish a shake from a single bump.
    for (const axis of ['x', 'y', 'z']) {
      const value = event.acceleration?.[axis] ?? event.accelerationIncludingGravity?.[axis]
      if (!Number.isFinite(value) || Math.abs(value) < 12) continue
      const peak = peaks.get(axis)
      if (!peak || now - peak.time > 360) peaks.set(axis, { value, time: now, count: 1 })
      else if (value * peak.value < 0 && now - peak.time > 45) {
        peaks.set(axis, { value, time: now, count: peak.count + 1 })
        if (peak.count >= 2) {
          peaks.clear()
          cue('shake')
          return
        }
      }
    }
  }
  if (grant === true || grant.orientation) window.addEventListener('deviceorientation', tilt, { passive: true })
  if (grant === true || grant.motion) window.addEventListener('devicemotion', move, { passive: true })
  return () => {
    if (gyro) {
      gyro.reset()
      window.AmrGyroArt.connect(figure,null)
    }
    window.removeEventListener('deviceorientation', tilt)
    window.removeEventListener('devicemotion', move)
    figure.style.removeProperty('--amr-lean')
    if (figure.dataset) delete figure.dataset.lean
  }
}

export function mountFigure(button, {chapter = 0, view = 'read', style = 'balanced'} = {}) {
  const poses = repertoire(chapter, view)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const quiet = () => style === 'quiet' || reduced.matches
  const expressive = () => !quiet() && style !== 'professional' && !navigator.connection?.saveData
  const figure = document.createElement('span')
  const sprite = document.createElement('span')
  figure.className = 'amr-figure'
  figure.setAttribute('aria-hidden', 'true')
  sprite.className = 'amr-sprite'
  figure.append(sprite)
  button.append(figure)
  let destroyed = false, visible = false, motion = false, stopMotion
  let listening = false
  let current, timer, held, upgrade, press, rig, lids, lastRelease, latest
  let ignoreClickUntil = 0, taps = 0, lastTap = -Infinity
  rigReady.then(ready => {
    if (ready && !destroyed && !document.hidden) upgrade?.()
    upgrade = undefined
  })
  const sheets = new Map()
  function load(file) {
    if (!sheets.has(file)) {
      const image = new Image()
      const ready = new Promise(resolve => {
        image.onload = () => resolve(image)
        image.onerror = () => { sheets.delete(file); resolve(null) }
      })
      image.src = new URL('../assets/companion/' + file + '.webp?v=figure-4', import.meta.url)
      sheets.set(file, ready)
    }
    return sheets.get(file)
  }

  function paint(image, pose, track, beat) {
    const still = quiet() || navigator.connection?.saveData
    const slot = still ? track.still : Number(track.frames[beat])
    const cell = cellAt(track.file, slot)
    figure.dataset.pose = pose
    sprite.dataset.frame = track.file + ':' + slot
    sprite.dataset.pose = pose
    sprite.dataset.atlas = track.file
    sprite.style.transform = track.mirror ? 'translateX(-50%) scaleX(-1)' : ''
    // Each chapter tool keeps its own prop, measured contact points and phase.
    const name = /^(?:tool-actions|motion)\//.test(track.file) ? null : reactions[pose] || pose
    const request = current
    latest = draw
    function redraw() {
      if (!destroyed && request === current && latest === draw) draw()
    }
    if (name && !portraits && portraitReady) portraitReady.then(api => { if (api?.supports(name)) redraw() })
    function draw() {
      const {AmrProportions, AmrSkeleton, AmrStudio, AmrFlow} = window
      const flow = still ? null : AmrFlow?.before(sprite)
      if (track.file === standing) {
        lids?.remove()
        lids = rig = upgrade = undefined
        AmrSkeleton.clear(sprite)
        AmrProportions.clear(sprite)
        delete sprite.dataset.amr279
        sprite.style.background = ''
        AmrStudio.draw(sprite, {atlas:'studio-rig'}, 'living', still, image)
        AmrFlow.after(sprite, flow)
        return
      }
      AmrStudio?.clear(sprite)
      const ready = AmrProportions && AmrSkeleton
      const surface = ready && AmrProportions.draw(sprite, cell, image, beat, true, !!portraits?.supports(name) || track.file.startsWith('motion/'))
      const painted = surface && portraits?.paint(surface.canvas, {
        name, slot, beat, file:track.file, timing:track.timing, quiet:still
      }, redraw)
      if (painted) sprite.dataset.amr279 = name
      else delete sprite.dataset.amr279
      // Keep the original cell if canvas is unavailable or either import fails.
      sprite.style.background = surface ? '' :
        'url("' + image.src + '") ' + cell.position + ' / ' + cell.cols * 100 + '% 200% no-repeat'
      lids?.remove()
      lids = undefined
      const joints = ready && AmrSkeleton.bind(cell, still)
      rig = joints
      const transform = !painted && pose === 'rest' && surface && blinkTransform(rig)
      if (transform) {
        lids = document.createElement('span')
        lids.className = 'amr-lid-anchor'
        const mask = document.createElement('span')
        mask.style.transform = transform
        lids.append(mask)
        sprite.append(lids)
      }
      // A repainted portrait stands differently from the measured sheet.
      if (ready) AmrSkeleton.draw(sprite, painted ? null : joints, surface, pose, track, beat, !!track.mirror)
      AmrFlow?.after(sprite, flow, track.timing[beat])
      upgrade = ready ? undefined : redraw
    }
    draw()
    const last = beat + 1 === track.frames.length
    if (last && !still && track.loop !== undefined) {
      timer = setTimeout(() => paint(image, pose, track, track.loop), track.timing[beat])
      return
    }
    if (pose === 'rest' && (last || still) || held in carried && last || held === 'doze' && still || (held && still) || (held === 'listen' && last) ||
        (press?.active && press.pose === pose && slot === 3)) return
    timer = setTimeout(() => {
      if (held === 'talk' && last) paint(image, pose, track, 0)
      else if (!still && !last) paint(image, pose, track, beat + 1)
      else play('rest')
    }, still ? 1800 : window.AmrFlow?.vary(track.timing[beat]) ?? track.timing[beat])
  }

  async function play(pose) {
    if (destroyed || !Object.hasOwn(poses, pose) && !Object.hasOwn(sustained, pose)) return
    clearTimeout(timer)
    const track = held ? sustained[held] : pose === 'rest' && listening && expressive() ? music : press?.pose === pose ? press.track : poses[pose]
    const request = current = { pose, held }
    const requested = performance.now()
    const [image, steady] = await Promise.all([load(track.file), track.file === standing ? standReady : true])
    if (destroyed || current !== request) return
    if (!steady) {
      // Without the shared drawing code he keeps the plain illustration.
      const plain = await load('life/reading')
      if (plain && !destroyed && current === request) paint(plain, pose, clip('life/reading', '0', [], 0), 0)
      return
    }
    if (pose.startsWith('gyro-') && (performance.now()-requested>1800 || !turnAllowed())) return play('rest')
    if (image) paint(image, pose, track, 0)
    else if (pose !== 'rest') react('rest')
    else {
      const fallback = await load('amr-motion-idle')
      if (fallback && !destroyed && current === request) paint(fallback, pose, clip('amr-motion-idle', '0', [], 0), 0)
    }
  }
  function react(pose, {hold = false} = {}) {
    if (destroyed || !Object.hasOwn(poses, pose) && !(hold && Object.hasOwn(sustained, pose))) return
    if (pose === 'rest') held = undefined
    else if (hold && Object.hasOwn(sustained, pose)) held = pose
    else if (held) return
    if (!document.hidden && (current?.pose !== pose || current.held !== held)) play(pose)
  }
  function endPress(cancel) {
    if (!press) return
    const {active, pose, delay, controller, track} = press
    press = undefined
    controller.abort()
    clearTimeout(delay)
    if (active || cancel) ignoreClickUntil = performance.now() + 650
    if (!active || current?.pose !== pose) return
    if (cancel) react('rest')
    else {
      lastRelease = track.repeat ? undefined : {pose,at:performance.now()}
      if (sprite.dataset.frame !== track.file + ':3') return
      // Resume from the contact frame instead of raising his hand twice.
      const request = current
      load(track.file).then(image => {
        if (image && !destroyed && current === request) paint(image, pose, track, 3)
      })
    }
  }
  function contact(event) {
    if (event.button !== 0 || !event.isPrimary) return
    endPress(true)
    ignoreClickUntil = 0
    if (!expressive() || button.inert || held || button.closest?.('#mentor-chat')) return
    const box = sprite.getBoundingClientRect()
    const x = (event.clientX-box.left)/box.width, y = (event.clientY-box.top)/box.height
    const pose = pressPose(x,y,rig)
    // Warm the exact contact sheet inside the hold delay, never on scroll.
    load(poses[pose].file)
    const controller = new AbortController()
    const options = {signal:controller.signal, capture:true, passive:true}
    const delay = setTimeout(() => {
      if (button.inert || held || document.hidden) return endPress(true)
      press.active = true
      play(pose)
    }, 460)
    const repeat = lastRelease?.pose === pose && performance.now()-lastRelease.at < 11000
    press = {pose, controller, delay, track:repeat ? repeatContact[pose] : poses[pose]}
    const moved = e => Math.hypot(e.clientX-event.clientX, e.clientY-event.clientY) > 12
    document.addEventListener('pointermove', e => {
      if (e.pointerId === event.pointerId && moved(e)) endPress(true)
    }, options)
    document.addEventListener('pointerup', e => {
      if (e.pointerId === event.pointerId) endPress(moved(e))
    }, options)
    document.addEventListener('pointerdown', () => endPress(true), options)
    document.addEventListener('pointercancel', () => endPress(true), options)
    // Focus moving from a worksheet or flashcard to Amr is a normal tap.
    window.addEventListener('blur', () => endPress(true), {signal:controller.signal})
  }
  function afterPress(event) {
    // Keyboard and assistive clicks always open chat.
    if (event.detail && performance.now() < ignoreClickUntil) {
      event.preventDefault()
      event.stopImmediatePropagation()
      ignoreClickUntil = 0
    }
  }
  function menu(event) { if (press) event.preventDefault() }
  // Beside a tool a field keeps its focus long after the typing has stopped.
  // There he waits for a pause in the typing, not for the focus to leave.
  let lastEdit = -Infinity
  const touchKeyboard = matchMedia('(pointer: coarse)')
  function writing() {
    const field = document.activeElement
    if (!field?.matches('textarea, input, select, [contenteditable]')) return false
    if (!poses['bench-show']) return true
    const text = field.matches('textarea, [contenteditable], input:not([type=range], [type=checkbox], [type=radio])')
    return text && touchKeyboard.matches || performance.now() - lastEdit < (text ? 2600 : 900)
  }
  const canNotice = over => expressive() && visible && !destroyed && !document.hidden &&
    !button.inert && !press && (current?.pose === 'rest' || !!over && current?.pose === over) && !writing() &&
    !document.querySelector('dialog[open]')
  // A long pause ends in a yawn and a nap. Any sign of the reader wakes him.
  let sleepTimer
  function tire() {
    clearTimeout(sleepTimer)
    if (style !== 'playful' || !expressive() || document.hidden) return
    sleepTimer = setTimeout(() => {
      if (listening || !canNotice()) return tire()
      react('sleepy')
      sleepTimer = setTimeout(() => {
        if (listening || !canNotice()) return tire()
        react('doze', {hold:true})
      }, 45000)
    }, 45000)
  }
  function rouse(event) {
    if (held !== 'doze') return
    held = undefined
    // Scrolling back to the text gets no performance.
    react(event?.type === 'scroll' ? 'rest' : 'wake')
  }
  function stir(event) { if (held === 'doze') { rouse(event); tire() } }
  let lastActivity = -Infinity
  const turnAllowed = () => performance.now()-lastActivity > 600 && !held && !press && motion &&
    expressive() && !document.hidden && visible && !button.inert && !document.querySelector('dialog[open]') &&
    !document.activeElement?.matches('textarea,input,select,[contenteditable]')
  function syncMotion() {
    if (motion && !destroyed && visible && !document.hidden && !quiet()) {
      stopMotion ||= followDevice(figure, pose => {
        if (canNotice()) react(pose)
      }, style !== 'professional', motion, () => current?.pose==='rest' && turnAllowed())
    } else {
      stopMotion?.()
      stopMotion = undefined
    }
  }
  // Ambient cues never queue behind a result, a voice session or a dialog.
  // One small page turn after a long pause, then wait for real activity.
  // A deliberate pause over Amr invites him to listen. Fast pointer
  // passes, scrolling, form edits and chat never queue a response.
  let attention, lastAttention=-Infinity
  function withdraw() { clearTimeout(attention) }
  function notice(event) {
    withdraw()
    if (event.pointerType === 'touch' || !canNotice() || performance.now()-lastAttention<12000) return
    attention=setTimeout(()=>{
      if (!canNotice() || !button.matches(':hover,:focus-visible')) return
      lastAttention=performance.now()
      react('ear')
    },950)
  }
  let idleTimer, selectionTimer, endTimer, completed = false, noticedOffline = false
  let lastHighlight = -Infinity
  let benchTimer, benchTurn = 0
  const beside = ['show', 'study', 'test', 'weigh']
  function handle() {
    clearTimeout(benchTimer)
    if (!poses['bench-show'] || style !== 'playful' || !expressive() || document.hidden) return
    benchTimer = setTimeout(() => {
      if (canNotice() && !listening && performance.now() - lastActivity > 3500) react('bench-' + beside[benchTurn++ % beside.length])
      handle()
    }, 3800 + 5600 * Math.random())
  }
  // A press is answered at once, unless the tool itself reports something.
  function pressed(event) {
    if (!poses['bench-press'] || !event.target.closest?.('button, summary, label, select, [role=button], [role=radio], [role=tab]') ||
      event.target.closest('.mentor-dock, #mentor-chat, dialog, nav, header')) return
    setTimeout(() => {
      if (canNotice(/^(?:spot|bench)-/.test(current?.pose) ? current.pose : '')) react('bench-press')
    }, 70)
  }
  function activity(event) {
    lastActivity=performance.now()
    if (event?.type === 'input' || event?.type === 'keydown') lastEdit = lastActivity
    handle()
    rouse(event)
    tire()
    if (current?.pose.startsWith('gyro-')) react('rest')
    withdraw()
    clearTimeout(idleTimer)
    clearTimeout(endTimer)
    clearTimeout(selectionTimer)
    if (!expressive() || document.hidden || view !== 'read') return
    idleTimer = setTimeout(() => {
      if (canNotice() && !window.getSelection()?.toString()) react('read')
    }, style === 'playful' ? 75000 : 180000)
  }
  function scroll(event) {
    activity(event)
    if (view !== 'read' || !chapter || completed || !expressive()) return
    endTimer = setTimeout(() => {
      if (!canNotice() || !document.querySelector('.reading h2') || scrollY < innerHeight ||
          scrollY + innerHeight < document.documentElement.scrollHeight - 10) return
      completed = true
      react('chapter-done')
    }, 2400)
  }
  function selection() {
    clearTimeout(selectionTimer)
    if (view !== 'read' || !expressive() || performance.now()-lastHighlight < 15000) return
    selectionTimer = setTimeout(() => {
      const selected = window.getSelection()
      if (!canNotice() || !selected?.toString().trim() ||
          !document.querySelector('.reading')?.contains(selected.anchorNode)) return
      lastHighlight = performance.now()
      react('highlight')
    }, 700)
  }
  function connection(event) {
    const offline = event.type === 'offline'
    if (offline === noticedOffline) return
    noticedOffline = offline && style === 'playful' && canNotice()
    if (style === 'playful' && canNotice()) react(offline ? 'offline' : 'online')
  }
  function reset() {
    endPress(true)
    if (held === 'doze' || held in carried) held = undefined
    activity()
    if (style === 'playful' && expressive() && !document.hidden) load(poses.offline.file)
    syncMotion()
    clearTimeout(timer)
    current = undefined
    window.AmrSkeleton?.clear(sprite)
    window.AmrStudio?.clear(sprite)
    if (!document.hidden) play(held || 'rest')
  }
  const observer = new IntersectionObserver(entries => {
    visible = entries.at(-1).isIntersecting
    syncMotion()
  })
  observer.observe(button)
  const listeners = new AbortController()
  const options = {signal:listeners.signal, passive:true}
  button.addEventListener('pointerdown', contact, options)
  button.addEventListener('pointerenter', notice, options)
  button.addEventListener('pointerleave', withdraw, options)
  button.addEventListener('focus', notice, options)
  button.addEventListener('blur', withdraw, options)
  button.addEventListener('click', afterPress, {capture:true, signal:listeners.signal})
  button.addEventListener('contextmenu', menu, {signal:listeners.signal})
  for (const type of ['pointerdown', 'keydown', 'input']) document.addEventListener(type, activity, options)
  document.addEventListener('pointermove', stir, options)
  document.addEventListener('click', pressed, options)
  document.addEventListener('selectionchange', selection, options)
  window.addEventListener('scroll', scroll, options)
  window.addEventListener('offline', connection, options)
  window.addEventListener('online', connection, options)
  document.addEventListener('visibilitychange', reset, options)
  reduced.addEventListener('change', reset, options)
  reset()

  return {
    react,
    // A page cue may only replace rest or the cue named here, never a result,
    // a voice or a held pose.
    free: canNotice,
    // Counts taps on Amr himself. On the third quick one he knocks back.
    tapped() {
      const now = performance.now()
      taps = now - lastTap < 1000 ? taps + 1 : 1
      lastTap = now
      if (taps < 3 || !expressive() || held || press || current?.pose === 'think') return false
      taps = 0
      react('knock-glass')
      return true
    },
    // The hand that picks him up outranks everything except a voice or a dialog.
    liftable: () => style === 'playful' && expressive() && visible && !destroyed && !button.inert &&
      (!held || held === 'doze') && !document.querySelector('dialog[open]'),
    carry(pose) {
      if (pose) react(pose, {hold:true})
      else if (held in carried) react('rest')
    },
    ready: pose => load((sustained[pose] || poses[pose]).file),
    // Headphones stay on between other gestures while a recording plays.
    listen(on) {
      if (listening === on) return
      listening = on
      if (!expressive() || held || press) return
      react(on ? 'headphones' : 'headphones-off')
    },
    setStyle(value) {
      if (destroyed || !['quiet','professional','balanced','playful'].includes(value) || style === value) return
      style = value
      if (quiet()) motion = false
      stopMotion?.()
      stopMotion = undefined
      reset()
    },
    setMotion(enabled) {
      motion = enabled
      syncMotion()
      if (!motion && (current?.pose.startsWith('gyro-') ||
        ['pickup', 'pickup-book', 'shake', 'spin', 'peek', 'look-around'].includes(current?.pose))) react('rest')
    },
    destroy() {
      destroyed = true
      withdraw()
      endPress(true)
      listeners.abort()
      clearTimeout(timer)
      clearTimeout(idleTimer)
      clearTimeout(benchTimer)
      clearTimeout(sleepTimer)
      clearTimeout(selectionTimer)
      clearTimeout(endTimer)
      syncMotion()
      observer.disconnect()
      window.AmrFlow?.clear(sprite)
      window.AmrSkeleton?.clear(sprite)
      window.AmrStudio?.clear(sprite)
      window.AmrProportions?.clear(sprite)
      sheets.clear()
      figure.remove()
    }
  }
}
