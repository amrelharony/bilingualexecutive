// Reuse the original illustrations, their measured joints and the Book 1 renderer.
// Book 2 has its own page lifecycle, so it doesn't start Book 1's app controllers.
// A slow joint map must never block chat, tapping or the first illustration.
const rigReady = Promise.all([
  import('../js/mascot/amr-props.js?v=3'),
  import('../js/mascot/amr-proportions.js?v=films-2'),
  import('../js/mascot/amr-skeleton.js?v=films-2'),
  // The figure at rest and the joins between drawings.
  import('../js/mascot/amr-stand.js?v=air-1'),
  import('../js/mascot/amr-studio.js?v=air-1'),
  import('../js/mascot/amr-flow.js?v=air-1')
]).then(() => true, () => false)
// Wait a moment for the living figure rather than swap drawings on screen.
const standReady = Promise.race([rigReady, new Promise(resolve => setTimeout(resolve, 1500, false))])
// Code that came later than that still brings him to life.
let rigged = false
rigReady.then(ready => { rigged = ready })
const standing = 'motion/stand'

// In chapter order. Each tool sheet has rest, reach, touch, use, done, show,
// approve and wonder.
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
function touch(sheet, frames, timing, contact) {
  return { ...clip('motion/' + sheet, frames, timing, contact), contact }
}
const gestures = {
  read: clip('motion/read-write', '010213', [420, 520, 460, 420, 640, 800], 0),
  think: clip('motion/listen-think', '4565', [420, 1100, 760, 520], 5),
  write: clip('motion/read-write', '4567567', [260, 300, 260, 320, 280, 300, 620], 5),
  approve: clip('motion/good-result', '34567', [240, 520, 380, 900, 260], 6, 'improved'),
  caution: clip('motion/pleased-concerned', '567', [520, 1150, 280], 6, 'invalid'),
  wave: clip('motion/wave', '123453467', [80, 100, 150, 140, 150, 150, 140, 130, 220], 3),
  listen: clip('motion/listen-think', '12137', [220, 430, 360, 620, 240], 1),
  talk: clip('motion/talk', '1217357', [230, 420, 260, 170, 460, 520, 260], 2),
  quiz: clip('motion/talk', '0417', [160, 980, 620, 240], 4),
  // The note card: he takes it, is surprised by it, and keeps it in his jacket.
  'open-card': clip('motion/copy-quote', '0124', [160, 210, 280, 760], 4),
  reveal: clip('motion/copy-quote', '434', [200, 880, 420], 3),
  'save-card': clip('motion/copy-quote', '567', [300, 420, 760], 7),
  guide: clip('motion/talk', '0127', [155, 480, 860, 240], 2),
  explain: clip('motion/talk', '1231427', [240,420,460,260,620,420,260],2),
  compare: clip('motion/check-again', '01237', [160, 340, 460, 720, 260], 3),
  watch: clip('motion/look-straight-up', '1246', [130, 200, 760, 320], 4),
  // While a finger stays on him he waits in the drawing of the contact.
  ear: touch('listen-think', '012137', [90, 260, 430, 360, 620, 240], 1),
  shoe: touch('step-aside', '0123456430', [70, 300, 240, 140, 210, 170, 640, 150, 160, 240], 1),
  pat: touch('pat', '12324567', [110, 190, 330, 170, 430, 260, 520, 240], 2),
  'high-five': touch('high-five', '1234567', [90, 110, 280, 130, 150, 130, 240], 3),
  'pickup-book': clip('motion/read-write', '0121', [250, 480, 860, 420], 1),
  shake: clip('motion/startle', '1234567', [90, 150, 230, 210, 260, 360, 240], 2),
  // Over one shoulder and back from the other. His feet stay where they are.
  spin: {...reel([['look-right', '1543'], ['look-left', '34510']], [95, 100, 130, 130, 105, 95, 130, 175, 190]), still:3},
  'look-around': clip('motion/look-left', '123456', [80, 100, 420, 420, 120, 120], 3),
  peek: clip('motion/look-right', '123456', [80, 100, 420, 420, 120, 120], 3),
  offline: clip('motion/pleased-concerned', '567', [420, 900, 260], 6, 'invalid'),
  // He looks there, points, checks that the reader follows and opens his hand.
  ...Object.fromEntries(['left','right'].flatMap(side => ['up','middle','down'].map(level =>
    ['point-'+side+'-'+level, clip('motion/point-'+side, '1234567', [100, 120, 520, 520, 620, 130, 200], 3)]))),
  windswept: clip('motion/scroll-rush', '124567', [110, 260, 420, 300, 380, 560], 4),
  thanks: {...reel([['talk', '05'], ['copy-quote', '7'], ['talk', '7']], [110, 620, 980, 240]), still:7},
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
  online: clip('motion/pleased-concerned', '123', [230, 430, 640], 2),
  highlight: clip('motion/read-write', '4565673', [260, 300, 260, 320, 280, 260, 640], 5),
  'chapter-done': clip('motion/jump-for-joy', '01234567', [60, 170, 110, 280, 120, 180, 560, 260], 3),
  // What anyone does who stands around for a while.
  shift: clip('motion/breathe', '4567', [1900, 260, 1700, 260], 4),
  hands: clip('motion/hands-free', '1234456', [150, 170, 420, 1300, 700, 540, 180], 4),
  fidget: clip('motion/fidget', '1234567', [820, 280, 380, 170, 760, 240, 200], 5),
  // Something passes over him. He follows it from one side to the other.
  overhead: {...reel([['look-left', '12'], ['follow-overhead', '01234567'], ['look-right', '321']],
    [90, 110, 520, 240, 240, 220, 220, 240, 240, 560, 240, 110, 100]), still:1},
  coffee: clip('motion/coffee', '01234567', [360, 320, 560, 820, 640, 420, 560, 420], 3)
}

// What he answers when the phone turns. Only with the turn sensor in use.
const turns = {
  'gyro-turn-left': clip('motion/look-left', '01310', [95, 205, 705, 205, 190], 3),
  'gyro-turn-right': clip('motion/look-right', '01310', [95, 205, 705, 205, 190], 3),
  'gyro-sweep-left': {...clip('motion/tickle', '124327', [135, 185, 465, 115, 400, 185], 4), mirror:true},
  'gyro-sweep-right': clip('motion/tickle', '124327', [135, 185, 465, 115, 400, 185], 4),
  'gyro-pitch-forward': clip('motion/look-up-down', '0566650', [100, 125, 290, 270, 320, 125, 155], 6),
  'gyro-pitch-back': clip('motion/look-straight-up', '012343210', [75, 100, 155, 195, 270, 230, 170, 120, 125], 4),
  'gyro-twist': clip('motion/startle', '06234267', [85, 150, 315, 165, 155, 305, 145, 165], 3)
}

// The second time starts and holds in the same drawing. The release is a small
// acknowledgment, never a chain of increasingly large reactions.
const repeatContact = {
  pat: touch('pat', '12423567', [110, 190, 300, 180, 320, 240, 460, 220], 2),
  ear: touch('listen-think', '01237', [90, 260, 480, 700, 240], 1),
  'high-five': touch('high-five', '12323467', [90, 110, 150, 110, 230, 150, 130, 240], 3),
  shoe: touch('step-aside', '012310', [70, 300, 420, 200, 240, 220], 1)
}
for (const track of Object.values(repeatContact)) track.repeat = true

// The longer films drawn as one continuous movement. Frame 0 is number 1 in the
// artist's notes. Without a loop, the last frame holds until the next pose.
function film(sheet, frames, timing, loop, mirror) {
  return {...clip('motion/' + sheet, frames, timing, Number(frames.at(-1))), loop, mirror}
}
const music = film('headphones', '3454345436', Array(10).fill(470), 0)
// Two steps in thirteen drawings. He turns before the first and closes his feet
// after the last. amr-carry.js moves him at the speed of his shoes.
const steps = [['walk-a', '34567'], ['walk-b', '123456'], ['walk-a', '12']], pace = Array(13).fill(62)
function reel(parts, timing, loop, mirror) {
  const files = parts.flatMap(([sheet, frames]) => Array(frames.length).fill('motion/' + sheet))
  return {...clip(files[0], parts.map(part => part[1]).join(''), timing, Number(parts[0][1][0])), files, loop, mirror}
}
const strides = ['right', 'left'].flatMap(side => {
  const mirror = side === 'left'
  return [
    ['walk-' + side, reel(steps, pace, 0, mirror)],
    ['set-off-' + side, reel([['turn-to-walk', '1234567'], ...steps], [60, 70, 80, 80, 75, 70, 65, ...pace], 7, mirror)],
    ['halt-' + side, film('stop-walking', '01234567', [80, 80, 80, 95, 105, 120, 150, 200], 7, mirror)]
  ]
})
const carried = {
  // Picked up he looks at the hand, finds no floor under his feet and starts to
  // enjoy it. When he only moves up or down after that, he just hangs.
  lifted: film('picked-up', '1234567', [170, 150, 420, 520, 380, 900, 1100], 5),
  held: film('picked-up', '67', [900, 1100], 0),
  // Arms up, legs running, then both hands and feet reach for the floor.
  fall: film('fall', '12345', [70, 75, 95, 130, 130], 3),
  'fall-end': film('fall', '67', [60, 200]),
  'touch-down': film('land', '01234', [45, 55, 130, 90, 200]),
  lapels: film('land', '4567', [120, 420, 130, 200]),
  ...Object.fromEntries(strides),
  // His legs trail the hand. When it stops they swing past the middle, a little
  // less each time, until he hangs straight down.
  ...Object.fromEntries([['right', 'swing-left', 'swing-right'], ['left', 'swing-right', 'swing-left']].flatMap(([side, trail, swing]) => [
    ['drag-' + side, film(trail, '1232', [90, 170, 280, 210], 1)],
    ['swing-' + side, film(trail, '2345', [60, 75, 220, 220], 2)],
    ['dangle-' + side, reel([[trail, '4321'], [swing, '012321'], [trail, '01221'], [swing, '0110'], ['picked-up', '67']],
      [90, 70, 60, 55, 50, 60, 85, 140, 90, 70, 55, 75, 110, 120, 90, 75, 150, 170, 520, 900, 1100], 19)]
  ]))
}

// The voice controller explicitly releases a sustained pose on pause or stop.
// Keep the same face and stance between syllables. Hold the listening hand still.
const sustained = {
  talk: clip('motion/talk', '127317432751', [260, 420, 150, 480, 300, 160, 560, 380, 440, 170, 520, 320], 2),
  listen: clip('motion/listen-think', '0121', [100, 420, 360, 745], 1),
  doze: film('sleep', '0123232323234', [700, 900, ...Array(10).fill(1500), 2300], 2),
  ...carried
}

// Beside the open chat. He speaks to the reader and opens his hand towards the
// conversation, which is on his left. Nothing here holds the prop of a tool.
const speech = [['talk', '13'], ['point-right', '5'], ['talk', '7435'], ['point-right', '5'], ['talk', '751']]
const beside = {
  ...gestures,
  rest: clip(standing, '0', [], 0),
  talk: {...reel([['talk', '13'], ['point-right', '65'], ['talk', '57']], [230, 560, 130, 980, 560, 260]), still:0},
  guide: {...reel([['point-right', '123565'], ['talk', '7']], [100, 120, 620, 560, 130, 760, 240]), still:2},
  explain: {...reel([['talk', '134'], ['point-right', '65'], ['talk', '7']], [240, 620, 620, 130, 860, 260]), still:1}
}
const discuss = {...reel(speech, [260, 480, 620, 170, 460, 560, 420, 560, 170, 480, 320], 0), still:0}

function repertoire(chapter, view) {
  const tool = Object.hasOwn(directories, view)
  const [prop, move] = props[chapter - 1] || (tool ? directories[view] : [])
  const file = prop && 'tools/' + prop
  // Between actions he stands, breathes and looks at the reader. Beside a tool
  // the prop stays where it is while he does.
  const rest = {...clip(standing, '0', [], 0), beside:tool ? prop : undefined}
  const poses = { ...gestures, ...window.AmrGyroArt && turns, rest, pickup: gestures.wave }
  if (file) {
    poses.watch = clip(file, '12345', [200, 220, 420, 560, 900], 5)
    poses.approve = clip(file, '456', [360, 520, 1450], 6, 'improved')
    poses.caution = clip(file, '127', [180, 260, 1750], 7, 'invalid')
    if (tool) {
      // Read a control, then operate it. The prop is never out of sight.
      poses.read = clip(file, '121', [420, 640, 260], 1)
      poses.write = clip(file, '2343', [200, 380, 620, 260], 3)
      // Neither saving nor comparing a draft is evidence that it improved.
      poses['save-card'] = clip(file, '2345', [180, 260, 420, 620], 4)
      poses.compare = clip(file, '17152', [220, 620, 240, 560, 220], 7)
      // What he does between edits and results. None of it claims an outcome.
      for (const [name, frames, timing] of [
        ['show', '15', [190, 1450]],
        ['study', '7', [1700]],
        ['test', '12342', [170, 220, 420, 780, 260]],
        ['weigh', '1715', [230, 1250, 200, 950]]
      ]) poses['bench-' + name] = clip(file, frames, timing, Number(frames[0]))
      // The movement films play next to the prop.
      for (const [name, sheet, frames, timing, loop] of [
        ['press', 'press-button', '123456', [70, 90, 110, 230, 130, 240]],
        ['wait', 'wait-result', '1232456', [150, 620, 480, 360, 420, 640, 320]],
        ['shift', 'breathe', '4567', [1900, 260, 1700, 260]],
        ['hands', 'hands-free', '1234456', [150, 170, 420, 1300, 700, 540, 180]],
        ['fidget', 'fidget', '1234567', [820, 280, 380, 170, 760, 240, 200]],
        ['aside', 'look-right', '12345', [80, 100, 560, 620, 120]],
        ['type', 'watch-typing', '12324', [260, 420, 460, 380, 520], 0],
        ...[1, 2, 3, 4, 5].map(n => ['follow-' + n, 'follow-slider', String(n), [1000], 0])
      ]) poses['bench-' + name] = {...clip('motion/' + sheet, frames, timing, Number(frames[0])), loop, beside:prop}
    }
  }
  return poses
}

// A gesture keeps the open tool in view when it fits next to the prop.
function besideProp(track, prop) {
  const free = prop && !track.beside && !track.mirror && !track.files && window.AmrProps?.fits(prop, track.file)
  return free ? {...track, beside:prop} : track
}

function cellAt(file, index) {
  const cols = 4
  const x = (index % cols) * 100 / (cols - 1)
  const y = Math.floor(index / cols) * 100
  return { file, index, cols, position: x + '% ' + y + '%' }
}

// Registered head and wrist positions are in 192 × 256 stage units. On
// several tools a sign moves the face toward one side of the canvas.
function pressPose(x, y, rig, beside) {
  const [cx, cy] = rig?.p[0] || [96 + (window.AmrProps?.shift(beside) || 0) / 2, 45]
  const dx = Math.abs(x * 192 - cx)
  const dy = y * 256 - cy
  const head = (dx / 38) ** 2 + (dy / 41) ** 2
  if (rig && [5,6].some(i => {
    const [wx, wy] = rig.p[i]
    const wrist = ((x * 192 - wx) / 22) ** 2 + ((y * 256 - wy) / 27) ** 2
    return wrist <= 1 && wrist < head
  })) return 'high-five'
  if (dx > 16 && dx < 41 && dy >= -7 && dy < 30) return 'ear'
  return head <= 1 || y < .36 ? 'pat' : y > .84 ? 'shoe' : 'high-five'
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
  let current, timer, held, upgrade, press, rig, lastRelease, latest
  let ignoreClickUntil = 0, taps = 0, lastTap = -Infinity
  // The side on which the open chat is, while he stands next to it.
  let chat
  rigReady.then(ready => {
    if (ready && !destroyed && !document.hidden) {
      // The code came after the one-piece drawing. The living figure takes over.
      const stiff = current?.pose === 'rest' && !held && !listening && upgrade
      if (stiff) play('rest')
      else upgrade?.()
    }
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
      image.src = new URL('../assets/companion/' + file + '.webp?v=figure-6', import.meta.url)
      sheets.set(file, ready)
    }
    return sheets.get(file)
  }

  let shown = 0
  function paint(images, pose, track, beat) {
    const still = quiet() || navigator.connection?.saveData
    const slot = still ? track.still : Number(track.frames[beat])
    const file = track.files?.[still ? 0 : beat] || track.file
    const image = images.get(file), prop = track.beside && images.get('tools/' + track.beside)
    const cell = {...cellAt(file, slot), beside:prop ? track.beside : undefined}
    shown = beat
    figure.dataset.pose = pose
    sprite.dataset.frame = file + ':' + slot
    sprite.dataset.pose = pose
    sprite.dataset.atlas = file
    sprite.style.transform = track.mirror ? 'translateX(-50%) scaleX(-1)' : ''
    const request = current
    latest = draw
    function redraw() {
      if (!destroyed && request === current && latest === draw) draw()
    }
    function draw() {
      const {AmrProportions, AmrSkeleton, AmrStudio, AmrFlow} = window
      const flow = still ? null : AmrFlow?.before(sprite)
      if (file === standing) {
        rig = upgrade = undefined
        AmrSkeleton.clear(sprite)
        AmrProportions.clear(sprite)
        sprite.style.background = ''
        AmrStudio.draw(sprite, {atlas:'studio-rig', beside:cell.beside}, 'living', still, image, prop)
        AmrFlow.after(sprite, flow)
        return
      }
      AmrStudio?.clear(sprite)
      const ready = AmrProportions && AmrSkeleton
      // Every sheet is a finished drawing. It keeps its own face, hands and props.
      const surface = ready && AmrProportions.draw(sprite, cell, image, beat, true, true, prop)
      // Keep the original cell if canvas is unavailable or either import fails.
      sprite.style.background = surface ? '' :
        'url("' + image.src + '") ' + cell.position + ' / ' + cell.cols * 100 + '% 200% no-repeat'
      rig = ready && AmrSkeleton.bind(cell, still)
      if (ready) AmrSkeleton.draw(sprite, rig, surface, pose, track, beat, !!track.mirror)
      AmrFlow?.after(sprite, flow, track.timing[beat])
      upgrade = ready ? undefined : redraw
    }
    draw()
    const last = beat + 1 === track.frames.length
    if (last && !still && track.loop !== undefined) {
      timer = setTimeout(() => paint(images, pose, track, track.loop), track.timing[beat])
      return
    }
    if (pose === 'rest' && (last || still) || held in carried && last || held === 'doze' && still || (held && still) || (held === 'listen' && last) ||
        (press?.active && press.pose === pose && beat === contactBeat(track))) return
    timer = setTimeout(() => {
      if (held === 'talk' && last) paint(images, pose, track, 0)
      else if (!still && !last) paint(images, pose, track, beat + 1)
      else play('rest')
    }, still ? 1800 : window.AmrFlow?.vary(track.timing[beat]) ?? track.timing[beat])
  }
  // The beat on which the finger and Amr touch. He waits there for the release.
  const contactBeat = track => track.frames.indexOf(String(track.contact))
  const filesOf = track => [...new Set([...track.files || [track.file], ...track.beside ? ['tools/' + track.beside] : []])]
  async function gather(track) {
    const files = filesOf(track), images = await Promise.all(files.map(load))
    return images.every(Boolean) && new Map(files.map((file, i) => [file, images[i]]))
  }

  async function play(pose) {
    if (destroyed || !Object.hasOwn(poses, pose) && !Object.hasOwn(sustained, pose)) return
    clearTimeout(timer)
    const chosen = held ? chat && held === 'talk' ? discuss : sustained[held] :
      pose === 'rest' && listening && expressive() ? music : press?.pose === pose ? press.track : chat && beside[pose] || poses[pose]
    const track = held in carried || chat ? chosen : besideProp(chosen, poses.rest.beside)
    const request = current = { pose, held }
    const requested = performance.now()
    const [images, steady] = await Promise.all([gather(track), track.file === standing || track.beside ? standReady : true])
    if (destroyed || current !== request) return
    const plain = async file => {
      const image = await load(file)
      if (image && !destroyed && current === request) paint(new Map([[file, image]]), pose, clip(file, '0', [], 0), 0)
    }
    // Without the shared drawing code he stands the same way, drawn in one piece.
    if (!steady && !rigged) return plain(poses.rest.beside && !chat ? 'tools/' + poses.rest.beside : 'motion/breathe')
    if (pose.startsWith('gyro-') && (performance.now()-requested>1800 || !turnAllowed())) return play('rest')
    if (images) paint(images, pose, track, 0)
    else if (pose !== 'rest') react('rest')
    else plain('motion/breathe')
  }
  function react(pose, {hold = false} = {}) {
    if (destroyed || !Object.hasOwn(poses, pose) && !(hold && Object.hasOwn(sustained, pose))) return
    // He is already reading along. The tool's own note of the edit adds nothing.
    if (pose === 'write' && watching()) return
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
      const beat = contactBeat(track)
      if (shown !== beat) return
      // Resume from the contact frame instead of raising his hand twice.
      const request = current, resumed = chat ? track : besideProp(track, poses.rest.beside)
      gather(resumed).then(images => {
        if (images && !destroyed && current === request) paint(images, pose, resumed, beat)
      })
    }
  }
  function contact(event) {
    if (event.button !== 0 || !event.isPrimary) return
    endPress(true)
    ignoreClickUntil = 0
    if (!expressive() || button.inert || held) return
    const box = sprite.getBoundingClientRect()
    const x = (event.clientX-box.left)/box.width, y = (event.clientY-box.top)/box.height
    const prop = chat ? undefined : poses.rest.beside
    // A hold on the prop shows what the tool does. Anywhere else is for him.
    const pose = window.AmrProps?.covers(prop,x,y) ? 'bench-test' : pressPose(x,y,rig,prop)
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
    press = {pose, controller, delay, track:repeat && repeatContact[pose] || poses[pose]}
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
  let sleepTimer, tired = false
  function tire() {
    clearTimeout(sleepTimer)
    tired = false
    if (style !== 'playful' || !expressive() || document.hidden) return
    sleepTimer = setTimeout(() => {
      if (listening || !canNotice()) return tire()
      react('sleepy')
      tired = true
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
  const atWork = ['study', 'hands', 'show', 'fidget', 'test', 'aside', 'weigh', 'shift'].map(name => 'bench-' + name)
  // Nobody stands like a statue. Without a tool he shifts his weight, sets a
  // cuff right or sips his coffee while the page rests, until he gets sleepy.
  const atEase = ['shift', 'hands', 'shift', 'fidget', 'overhead', 'shift', 'coffee']
  function handle() {
    clearTimeout(benchTimer)
    if (style !== 'playful' || !expressive() || document.hidden) return
    const tool = !!poses['bench-show'], acts = tool ? atWork : atEase
    benchTimer = setTimeout(() => {
      if (canNotice() && !listening && (tool || !tired) && performance.now() - lastActivity > 3500) react(acts[benchTurn++ % acts.length])
      handle()
    }, tool ? 3800 + 5600 * Math.random() : 8000 + 6000 * Math.random())
  }
  // He follows the thumb of a slider and reads along with typing. A result, a
  // voice and a finger on him come first.
  let watchTimer
  const watching = () => /^bench-(?:follow|type)/.test(current?.pose)
  function readAlong({target}) {
    if (!poses['bench-type'] || held || press || !expressive() || !visible || !/^(?:rest|read|write|(?:bench|spot)-.+)$/.test(current?.pose) ||
      !target.matches?.('textarea, input:not([type=checkbox], [type=radio])') || target.closest('dialog, #mentor-chat')) return
    const range = target.type === 'range', low = +target.min || 0, high = +target.max || 100
    react(range ? 'bench-follow-' + (1 + Math.round(4 * Math.min(1, Math.max(0, (target.value - low) / (high - low || 1))))) : 'bench-type')
    clearTimeout(watchTimer)
    watchTimer = setTimeout(() => { if (watching()) react('rest') }, range ? 1300 : 2200)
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
  document.addEventListener('input', readAlong, options)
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
    // He has stepped to the side of the open chat ('right', 'left' or 'below'),
    // or back to his place on the page.
    converse(side) {
      if (destroyed || chat === side) return
      endPress(true)
      chat = side
      if (side) button.dataset.amrBeside = side
      else delete button.dataset.amrBeside
      if (held === 'doze' || held in carried) held = undefined
      if (!document.hidden && (!current || current.pose === 'rest')) play(held || 'rest')
    },
    ready: pose => gather(sustained[pose] || poses[pose]),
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
      clearTimeout(watchTimer)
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
