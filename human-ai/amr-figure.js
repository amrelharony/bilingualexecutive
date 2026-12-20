// Reuse the original illustrations, their measured joints and the Book 1 renderer.
// Book 2 has its own page lifecycle, so it doesn't start Book 1's app controllers.
import '../js/mascot/amr-proportions.js?v=11-1'
import '../js/mascot/amr-skeleton.js?v=11-1'

// In chapter order. Each tool sheet has rest, reach, use, show, approve and inspect.
const props = [
  ['threelevelai', 'build'], ['ticker', 'dial'], ['stratcompass', 'trace'],
  ['risksim', 'compare'], ['charter', 'write'], ['guardrails', 'guard'],
  ['twoinbox', 'sort'], ['squad', 'place'], ['assessment', 'mark'],
  ['factsaudit', 'scan'], ['aikillswitch', 'press'], ['roi', 'press'], ['bilingual90day', 'plot']
]
const directories = { tools: ['cognitive', 'build'], radar: ['assessment', 'scan'], forge: ['roadmap12', 'plot'] }
const wide = new Set(['threelevelai', 'risksim', 'guardrails', 'twoinbox', 'assessment', 'aikillswitch', 'cognitive'])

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
  watch: clip('amr-motion-idle', '12367', [200, 480, 380, 230, 320], 2),
  pat: clip('amr-motion-pat', '01234567', [85, 105, 140, 290, 455, 305, 255, 260], 4),
  shake: clip('life/physical', '012103', [125, 170, 300, 200, 140, 430], 1)
}

// The voice controller explicitly releases a sustained pose on pause or stop.
// Keep the same face and stance between syllables. Hold the listening hand still.
const sustained = {
  talk: clip('executive/dialogue', '012101310103', [125, 155, 110, 160, 140, 175, 285, 160, 120, 175, 130, 330], 3),
  listen: clip('amr-motion-curious', '01234', [100, 115, 175, 295, 745], 4)
}

function repertoire(chapter, view) {
  const tool = Object.hasOwn(directories, view)
  const [prop, move] = props[chapter - 1] || (tool ? directories[view] : [])
  const file = prop && 'tool-actions/' + prop
  const rest = tool ? clip(file, '0', [], 0)
    : view === 'academy' ? clip('life/study', '1', [], 1)
    : clip('life/reading', '1', [], 1)
  const poses = { ...gestures, rest, pickup: gestures.wave }
  if (file) {
    poses.watch = clip(file, '0123', [190, 350, 750, 850], 3)
    poses.approve = clip(file, '34', [370, 1450], 4, 'improved')
    poses.caution = clip(file, '015', [180, 350, 1650], 5, 'invalid')
    if (tool) {
      // Read a control, then operate it. Keep the same prop in both hands.
      poses.read = clip(file, '010', [140, 850, 200], 1)
      poses.write = clip(file, '121', [240, 840, 370], 2)
      poses.write.motions = ['reach', move, 'settle'].map(move => ({ move, side: 'right', level: .75 }))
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

// Called only while enabled, visible and outside reduced-motion mode. Permission
// is handled by the settings UI. No samples leave this closure.
function followDevice(figure, gesture) {
  const rad = Math.PI / 180
  let baseline, upright, gravitySign, lastLean, orientation
  let flat = false, lastGesture = -Infinity
  const peaks = new Map()
  function cue(pose) {
    const now = performance.now()
    if (now - lastGesture < 4500) return
    lastGesture = now
    gesture(pose)
  }
  function screenAngle() {
    return (screen.orientation?.angle ?? window.orientation ?? 0) * rad
  }
  function leanFromGravity(x, y, z, angles) {
    const angle = screenAngle()
    const side = x * Math.cos(angle) + y * Math.sin(angle)
    const up = y * Math.cos(angle) - x * Math.sin(angle)
    if (baseline?.angle !== angle) {
      baseline = { angle, side }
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
    if (z > .94) flat = true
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
  window.addEventListener('deviceorientation', tilt, { passive: true })
  window.addEventListener('devicemotion', move, { passive: true })
  return () => {
    window.removeEventListener('deviceorientation', tilt)
    window.removeEventListener('devicemotion', move)
    figure.style.removeProperty('--amr-lean')
    if (figure.dataset) delete figure.dataset.lean
  }
}

export function mountFigure(button, {chapter = 0, view = 'read', style = 'balanced'} = {}) {
  const poses = repertoire(chapter, view)
  const { AmrProportions, AmrSkeleton } = window
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const quiet = () => style === 'quiet' || reduced.matches
  const figure = document.createElement('span')
  const sprite = document.createElement('span')
  figure.className = 'amr-figure'
  figure.setAttribute('aria-hidden', 'true')
  sprite.className = 'amr-sprite'
  figure.append(sprite)
  button.append(figure)
  let destroyed = false, visible = false, motion = false, stopMotion
  let current, timer, held
  const sheets = new Map()
  function load(file) {
    if (!sheets.has(file)) {
      const image = new Image()
      const ready = new Promise(resolve => {
        image.onload = () => resolve(image)
        image.onerror = () => { sheets.delete(file); resolve(null) }
      })
      image.src = new URL('../assets/companion/' + file + '.webp?v=figure-3', import.meta.url)
      sheets.set(file, ready)
    }
    return sheets.get(file)
  }

  function paint(image, pose, track, beat) {
    const still = quiet() || navigator.connection?.saveData
    const slot = still ? track.still : Number(track.frames[beat])
    const cell = cellAt(track.file, slot)
    const rig = AmrSkeleton.bind(cell, still)
    figure.dataset.pose = pose
    sprite.dataset.frame = track.file + ':' + slot
    sprite.dataset.pose = pose
    sprite.dataset.atlas = track.file
    sprite.toggleAttribute('data-wide', wide.has(track.file.split('/')[1]) || track.file === 'life/physical')
    const surface = AmrProportions.draw(sprite, cell, image, beat, true)
    // Show the original illustration if the browser has disabled canvas.
    sprite.style.background = surface ? '' :
      'url("' + image.src + '") ' + cell.position + ' / ' + cell.cols * 100 + '% 200% no-repeat'
    AmrSkeleton.draw(sprite, rig, surface, pose, track, beat, false)
    const last = beat + 1 === track.frames.length
    if (pose === 'rest' || (held && still) || (held === 'listen' && last)) return
    timer = setTimeout(() => {
      if (held === 'talk' && last) paint(image, pose, track, 0)
      else if (!still && !last) paint(image, pose, track, beat + 1)
      else play('rest')
    }, still ? 1800 : track.timing[beat])
  }

  async function play(pose) {
    if (destroyed || !Object.hasOwn(poses, pose)) return
    clearTimeout(timer)
    const track = held ? sustained[held] : poses[pose]
    const request = current = { pose, held }
    const image = await load(track.file)
    if (destroyed || current !== request) return
    if (image) paint(image, pose, track, 0)
    else if (pose !== 'rest') react('rest')
    else {
      const fallback = await load('amr-motion-idle')
      if (fallback && !destroyed && current === request) paint(fallback, pose, clip('amr-motion-idle', '0', [], 0), 0)
    }
  }
  function react(pose, {hold = false} = {}) {
    if (destroyed || !Object.hasOwn(poses, pose)) return
    if (pose === 'rest') held = undefined
    else if (hold && Object.hasOwn(sustained, pose)) held = pose
    else if (held) return
    if (!document.hidden && (current?.pose !== pose || current.held !== held)) play(pose)
  }
  function contact(event) {
    if (event.button !== 0 || !event.isPrimary || quiet()) return
    const box = sprite.getBoundingClientRect()
    react(event.clientY < box.top + box.height * .36 ? 'pat' : 'wave')
  }
  function syncMotion() {
    if (motion && !destroyed && visible && !document.hidden && !quiet()) {
      stopMotion ||= followDevice(figure, pose => {
        if (current?.pose === 'rest') react(pose)
      })
    } else {
      stopMotion?.()
      stopMotion = undefined
    }
  }
  function reset() {
    syncMotion()
    clearTimeout(timer)
    current = undefined
    AmrSkeleton.clear(sprite)
    if (!document.hidden) play(held || 'rest')
  }
  const observer = new IntersectionObserver(entries => {
    visible = entries.at(-1).isIntersecting
    syncMotion()
  })
  observer.observe(button)
  button.addEventListener('pointerdown', contact, { passive: true })
  document.addEventListener('visibilitychange', reset)
  reduced.addEventListener('change', reset)
  play('rest')

  return {
    react,
    setMotion(enabled) {
      motion = !!enabled
      syncMotion()
      if (!motion && ['pickup', 'shake'].includes(current?.pose)) react('rest')
    },
    destroy() {
      destroyed = true
      clearTimeout(timer)
      syncMotion()
      observer.disconnect()
      button.removeEventListener('pointerdown', contact)
      document.removeEventListener('visibilitychange', reset)
      reduced.removeEventListener('change', reset)
      AmrSkeleton.clear(sprite)
      AmrProportions.clear(sprite)
      sheets.clear()
      figure.remove()
    }
  }
}
