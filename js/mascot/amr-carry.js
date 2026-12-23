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
  // button's shape. Two steps cover .82 of that in eight 78 ms frames.
  function walk(done) {
    const from = at.x, pace = button.offsetHeight * .75 * .82 / (8 * 78)
    button.dataset.carried = 'floor'
    figure.carry(from > 0 ? 'walk-left' : 'walk-right')
    animate(Math.min(6000, Math.abs(from) / pace), t => place(from * (1 - t), 0), done)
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
    animate(duration, t => place(x + drift * t, y + height * t * t), () => {
      button.dataset.carried = 'floor'
      figure.carry('touch-down')
      timer = setTimeout(() => Math.abs(at.x) < 6 ? settle() : walk(settle), 330)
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
    button.dataset.carried = 'air'
    onLift?.()
    figure.carry('lifted')
    figure.ready('walk-left')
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
    if (Math.abs(stepX) <= Math.abs(stepY) * .55) { figure.carry('lifted'); return }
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
      const able = await figure.ready('walk-left') && figure.liftable()
      if (able) place(innerWidth - button.getBoundingClientRect().left, 0)
      show()
      if (able) walk(() => { home(); done() })
      else done()
    },
    stop() { halt(); lift = undefined; home() }
  }
}
