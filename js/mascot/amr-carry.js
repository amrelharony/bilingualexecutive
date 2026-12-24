// Lets a visitor pick Amr up in Book 2 and on the plain pages. Let go and he
// drops to the floor, finds his feet and walks back to his own corner. Book 1
// has its own version in amr-page.js, where a drag also saves his place.
const clamp = (value, low, high) => Math.max(low, Math.min(high, value))

export function mountCarry(button, figure, {onLift} = {}) {
  let lift, frame, timer, dropped = -Infinity
  const at = {x:0, y:0}
  function place(x, y) {
    at.x = x
    at.y = y
    button.style.translate = x || y ? x.toFixed(1) + 'px ' + y.toFixed(1) + 'px' : ''
  }
  function halt() {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
  }
  function animate(duration, step, done) {
    let last = performance.now(), spent = 0
    frame = requestAnimationFrame(function tick(now) {
      // If the page is busy he waits for it. He never skips across the screen.
      spent += clamp(now - last, 0, 50)
      last = now
      const t = duration > 0 ? clamp(spent / duration, 0, 1) : 1
      step(t)
      if (t < 1) frame = requestAnimationFrame(tick)
      else done()
    })
  }
  function home() {
    place(0, 0)
    delete button.dataset.carried
    figure.carry('')
  }
  // The drawn figure is three quarters as wide as it is tall, whatever the
  // button's shape. Two steps cover .98 of that in thirteen 62 ms drawings. He
  // turns before he leaves, picks up speed, and slows as his feet come together.
  function walk(done, arriving) {
    const from = at.x, distance = Math.abs(from), side = from > 0 ? 'left' : 'right'
    const turn = arriving ? 0 : 250, start = arriving ? 0 : 200, stop = 240
    const speed = Math.min(button.offsetHeight * .75 * .98 / (13 * 62), distance / ((start + stop) / 2))
    const cruise = Math.min(6000, distance / speed - (start + stop) / 2)
    const pace = distance / (cruise + (start + stop) / 2), duration = turn + start + cruise + stop
    const way = ms => ms < 0 ? 0 : ms < start ? pace * ms * ms / start / 2 : ms < start + cruise ? pace * (ms - start / 2) :
      distance - pace * (start + cruise + stop - ms) ** 2 / stop / 2
    let halting = false
    button.dataset.carried = 'floor'
    figure.carry((arriving ? 'walk-' : 'set-off-') + side)
    animate(duration, t => {
      place(from - Math.sign(from) * way(t * duration - turn), 0)
      if (!halting && t * duration >= duration - stop) {
        halting = true
        figure.carry('halt-' + side)
      }
    }, () => { timer = setTimeout(done, 640) })
  }
  function settle() {
    place(0, 0)
    figure.carry('lapels')
    timer = setTimeout(home, 850)
  }
  function drop(speed) {
    const {x, y} = at, height = -y, duration = Math.sqrt(height * 640)
    const drift = lift ? clamp(x + speed * duration, lift.min, lift.max) - x : 0
    button.dataset.carried = 'air'
    figure.carry('fall')
    let reaching = false
    animate(duration, t => {
      place(x + drift * t, y + height * t * t)
      // From higher up there is time to reach for the floor.
      if (!reaching && duration > 300 && duration * (1 - t) < 130) {
        reaching = true
        figure.carry('fall-end')
      }
    }, () => {
      button.dataset.carried = 'floor'
      figure.carry('touch-down')
      timer = setTimeout(() => Math.abs(at.x) < 6 ? settle() : walk(settle), 420)
    })
    lift = undefined
  }
  function release(event) {
    if (!lift || event.pointerId !== lift.id) return
    clearTimeout(lift.still)
    if (!lift.moved) { lift = undefined; return }
    dropped = event.timeStamp
    drop(event.type === 'pointerup' && event.timeStamp - lift.at < 80 ? lift.speed : 0)
  }
  button.addEventListener('pointerdown', event => {
    if (event.button || !event.isPrimary || lift) return
    const caught = !!button.dataset.carried
    if (!caught && !figure.liftable()) return
    figure.ready('lifted')
    halt()
    const box = button.getBoundingClientRect()
    lift = {id:event.pointerId, x:event.clientX, y:event.clientY, fromX:at.x, fromY:at.y, moved:false,
      lastX:event.clientX, lastY:event.clientY, at:event.timeStamp, speed:0,
      min:8 - box.left + at.x, max:innerWidth - 8 - box.right + at.x, top:8 - box.top + at.y}
    // Hold on from the start. A quick flick leaves the button before it moves.
    button.setPointerCapture(event.pointerId)
    // Catch him on the way home and he hangs from the hand straight away.
    if (caught) begin()
  })
  function begin() {
    lift.moved = true
    lift.swung = false
    button.dataset.carried = 'air'
    onLift?.()
    figure.carry('lifted')
    for (const pose of ['drag-left', 'drag-right', 'fall', 'touch-down']) figure.ready(pose)
    figure.ready('set-off-left')
    figure.ready('halt-left')
  }
  button.addEventListener('pointermove', event => {
    if (!lift || event.pointerId !== lift.id) return
    const dx = event.clientX - lift.x, dy = event.clientY - lift.y
    if (!lift.moved) {
      if (Math.abs(dx) + Math.abs(dy) <= 12) return
      begin()
    }
    place(clamp(lift.fromX + dx, lift.min, lift.max), clamp(lift.fromY + dy, lift.top, 0))
    const stepX = event.clientX - lift.lastX, stepY = event.clientY - lift.lastY
    if (Math.hypot(stepX, stepY) < 3) return
    lift.speed += .65 * (stepX / Math.max(12, event.timeStamp - lift.at) - lift.speed)
    lift.lastX = event.clientX
    lift.lastY = event.clientY
    lift.at = event.timeStamp
    clearTimeout(lift.still)
    if (Math.abs(stepX) <= Math.abs(stepY) * .55) { figure.carry(lift.swung ? 'held' : 'lifted'); return }
    lift.swung = true
    const side = stepX < 0 ? 'left' : 'right'
    figure.carry((Math.abs(lift.speed) > 1.1 ? 'swing-' : 'drag-') + side)
    lift.still = setTimeout(() => figure.carry('dangle-' + side), 120)
  })
  for (const type of ['pointerup', 'pointercancel']) button.addEventListener(type, release)
  // Dropping him is not a tap. Keyboard clicks always go through.
  button.addEventListener('click', event => {
    if (!event.detail || event.timeStamp - dropped > 80) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }, true)
  return {
    // Bring him on from the edge of the page, once his steps have loaded.
    async enter(show, done) {
      const able = (await Promise.all([figure.ready('walk-left'), figure.ready('halt-left')])).every(Boolean) && figure.liftable()
      if (able) place(innerWidth - button.getBoundingClientRect().left, 0)
      show()
      if (able) walk(() => { home(); done() }, true)
      else done()
    },
    stop() { halt(); lift = undefined; home() }
  }
}
