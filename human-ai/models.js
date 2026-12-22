// What each working model shows. Every function turns a worksheet's own entries into
// parts for js/series-model.js. Nothing here decides anything: heights, counts and
// open gates repeat what the worksheet has already worked out.
const {ceil, floor, max, min, round, abs, PI, sin, cos} = Math
const show = value => value.toLocaleString('en-US', {maximumFractionDigits: 2})
const short = (text, size = 22) => text.length > size ? text.slice(0, size - 1).trimEnd() + '…' : text
const box = (key, x, y, z, w, h, d, more) => ({key, kind: 'box', at: [x, y, z], size: [w, h, d], ...more})
const can = (key, x, y, z, r, h, more) => ({key, kind: 'can', at: [x, y, z], size: [r * 2, h, r * 2], ...more})
const ball = (key, x, y, z, r, more) => ({key, kind: 'ball', at: [x, y, z], size: [r * 2, r * 2, r * 2], ...more})
const person = (key, x, y, z, more) => ({key, kind: 'person', at: [x, y, z], size: [.26, .62, .22], ...more})
const COURSES = 1, REEDED = 2, PAPER = 3, WINDOWS = 4, TILES = 5, FLUTED = 6
const plinth = (key, x, z, w, d, h = .14) => [box(key + '-foot', x, 0, z, w + .16, h * .45, d + .16), box(key, x, h * .45, z, w, h * .55, d, {mark: TILES})]
// A counted heap. Large counts share a part between several items, and the label says so.
function heap(key, count, each, x, z, {wide = 4, deep = 3, size = .24, y = .14, gold = false, kind = 'box'} = {}) {
  const list = [], n = count > 0 ? max(1, round(count / each)) : 0
  for (let i = 0; i < n; i++) {
    const layer = floor(i / (wide * deep)), a = i % wide, b = floor(i / wide) % deep, off = layer % 2 * .02
    const at = [x + (a - (wide - 1) / 2) * size * 1.08 + off, y + layer * size * .82, z + (b - (deep - 1) / 2) * size * 1.08]
    list.push({key: key + i, kind, at, size: [size * .98, size * .8, size * .98], turn: (i * 7 % 5 - 2) * .02, gold, mark: kind === 'can' ? REEDED : PAPER})
  }
  return list
}
const unit = (total, most) => { let each = 1; for (const k of [1, 2, 5]) if (total / k <= most) return k; for (each = 10; total / each > most; each *= 10) for (const k of [2, 5]) if (total / each / k <= most) return each * k; return each }

function agency(s) {
  const who = ['person', 'fixed', 'adaptive'], reach = ['draft', 'send', 'change'], rise = [.3, .78, 1.26], parts = []
  who.forEach((_, i) => reach.forEach((_, k) => parts.push(box('step' + i + k, (i - 1) * 1.02, 0, (1 - k) * .98, 1, rise[k], .96, {mark: COURSES, tone: .84 + (i + k) % 2 * .16}))))
  const spot = (a, b, side) => [(who.indexOf(a) - 1) * 1.02 + side, rise[reach.indexOf(b)], (1 - reach.indexOf(b)) * .98]
  const same = s.now === s.then && s.before === s.after, from = spot(s.now, s.before, same ? -.22 : 0), to = spot(s.then, s.after, same ? .22 : 0)
  parts.push(person('today', ...from, {size: [.4, .92, .34]}), person('proposed', ...to, {size: [.4, .92, .34], gold: 1}))
  if (!same) for (let i = 1; i < 8; i++) { const t = i / 8; parts.push(ball('way' + i, from[0] + (to[0] - from[0]) * t, max(from[1], to[1]) * t + from[1] * (1 - t) + .5 + sin(t * PI) * .75, from[2] + (to[2] - from[2]) * t, .045, {gold: 1})) }
  if (s.source) parts.push(can('source', 2.05, 0, -.5, .34, 1, {mark: PAPER}), box('pipe', 1.68, .3, -.5, .5, .14, .14, {gold: .6}))
  const labels = [{on: 'today', value: 'Today'}, {on: 'proposed', value: 'Proposed', gold: true}, ...['Person', 'Rule', 'AI'].map((text, i) => ({at: [(i - 1) * 1.02, 0, 1.5], text, foot: true}))]
  if (s.source) labels.push({on: 'source', text: 'New source'})
  return {parts, labels, caption: 'Steps rising from an internal draft to a business action. A figure marks where the work stands today and a gold figure marks the proposal.'}
}

function flow(s) {
  const inn = s.opening + s.arrivals, accepted = s.first + s.reworked, each = unit(max(inn, accepted + s.withdrawn + s.closing), 96)
  const piles = [['in', inn, 'came in', -1.75], ['out', accepted, 'accepted', -.2], ['open', s.closing, 'still open', 1.35]], parts = [], labels = []
  if (s.withdrawn) piles.push(['gone', s.withdrawn, 'withdrawn', 2.75])
  const mid = s.withdrawn ? -.55 : .2
  for (const [key, count, text, x] of piles) {
    parts.push(...plinth(key, x + mid, 0, 1.2, .95), ...heap(key + '-item', count, each, x + mid, 0, {gold: key === 'open'}))
    labels.push({at: [x + mid, .2 + ceil(max(1, count / each) / 12) * .197, 0], value: show(count), text: ' ' + text, gold: key === 'open'})
  }
  parts.push(person('clerk', -.98 + mid, 0, .75, {turn: .4}), person('clerk2', .6 + mid, 0, .82))
  if (each > 1) labels.push({at: [mid + .2, 0, 1.1], text: 'One crate is ' + show(each) + ' items', foot: true})
  return {parts, labels, caption: show(inn) + ' items came in, ' + show(accepted) + ' were accepted and ' + show(s.closing) + ' are still open.'}
}

const gates = s => road([['need', 'Need', s.need && !!s.decision], ['evidence', 'Evidence', s.evidence], ['limits', 'Limits', s.limits], ['capacity', 'Capacity', s.capacity]])
// Four gates across one road. The traveller waits at the first that is still closed.
function road(list) {
  const parts = [box('road', .15, 0, 0, 5.3, .1, 1.05, {mark: TILES})], labels = []
  const first = list.findIndex(([, , open]) => !open)
  list.forEach(([key, text, open], i) => {
    const x = -1.65 + i * 1.02
    for (const z of [-.5, .5]) parts.push(box(key + 'post' + z, x, .1, z, .2, 1.05, .2, {mark: COURSES}), ball(key + 'lamp' + z, x, 1.15, z, .09, {gold: open ? 1 : 0, tone: open ? 1 : .5}))
    // A closed gate lies across the road. An open one stands up beside it.
    parts.push(box(key + 'bar', x, open ? .72 : .62, open ? -.5 : -.42, .075, .1, .9, {tilt: open ? -PI / 2 + .12 : 0, gold: open ? 0 : 1}))
    labels.push({at: [x, 1.36, i % 2 ? .5 : -.5], text})
  })
  parts.push(person('traveller', first < 0 ? 2.1 : -2.12 + first * 1.02, .1, .05, {size: [.36, .84, .3], gold: .9}), ...plinth('end', 2.5, 0, .55, .8, .5))
  return {parts, labels, caption: first < 0 ? 'All four gates are open.' : 'The ' + list[first][1].toLowerCase() + ' gate is closed.'}
}

function absence(s) {
  const parts = [], labels = [], absent = s['owner' + s.absent].toLowerCase()
  const chair = (key, x, gold) => [box(key + 'seat', x, .3, 0, .62, .1, .6, {gold}), box(key + 'back', x, .4, -.27, .62, .85, .09, {gold, mark: PAPER}), ...[[-.25, -.24], [.25, -.24], [-.25, .24], [.25, .24]].map(([a, b], i) => box(key + 'leg' + i, x + a, 0, b, .08, .3, .08, {gold}))]
  const seats = [0, 1, 2].map(i => { const name = s['owner' + i]; return {i, name, away: !name || name.toLowerCase() === absent} })
  const ready = ['authority', 'access', 'time', 'pause', 'receipt'].map(k => !!s[k]), named = !!s.cover && s.cover.toLowerCase() !== absent, covered = named && ready.every(Boolean), ax = (s.absent - 1) * 1.5
  for (const {i, name, away} of seats) {
    const x = (i - 1) * 1.5, waiting = String(i) === s.absent
    parts.push(...plinth('dais' + i, x, 0, 1.05, 1, .2).map(p => ({...p})), ...chair('chair' + i, x, waiting ? .9 : 0).map(p => ({...p, at: [p.at[0], p.at[1] + .2, p.at[2]]})))
    if (!away) parts.push(person('owner' + i, x, .6, .02, {size: [.42, .95, .36]}))
    labels.push({at: [x, 1.72, -.2], value: ['Assignment', 'Version', 'Action'][i], text: ' ' + (waiting ? 'waiting' : name ? short(name, 16) : 'unassigned'), gold: waiting})
  }
  // Stepping stones from the substitute to the empty chair, one for each thing that has to be true.
  ready.forEach((ok, i) => parts.push(can('stone' + i, ax + (1 - ax) * .0 + (i - 2) * .02, 0, .95 + i * .36, .2, ok ? .2 : .03, {tone: ok ? 1 : .45, mark: ok ? REEDED : 0})))
  if (named) parts.push(person('cover', ax, covered ? .6 : .02, covered ? .05 : 2.75, {size: [.42, .95, .36], gold: covered ? .8 : 0, turn: PI}))
  if (named) labels.push({on: 'cover', text: short(s.cover, 18)})
  return {parts, labels, caption: ready.filter(Boolean).length + ' of 5 steps between the substitute and the waiting decision are in place.'}
}

function brief(s) {
  const groups = [['Purpose', 'purpose', 'output'], ['Inputs', 'start', 'sources'], ['Limits', 'scope'], ['Evidence', 'proof', 'handoff'], ['Acceptance', 'accept']], parts = plinth('base', 0, 0, 2.5, 1.7, .2), labels = []
  let done = 0
  groups.forEach(([text, ...ids], i) => {
    const have = ids.filter(id => s[id]).length, whole = have === ids.length; done += whole ? 1 : 0
    // A finished layer lies square on the stack. An unfinished one hangs askew.
    parts.push(box('layer' + i, whole ? 0 : .42 * (i % 2 ? 1 : -1), .22 + i * .34 + (whole ? 0 : .06), 0, 2.2 - i * .1, .26, 1.45 - i * .08, {mark: PAPER, turn: whole ? 0 : (i % 2 ? .22 : -.22), lean: whole ? 0 : (i % 2 ? .07 : -.07), tone: whole ? 1 : .7, gold: whole ? 0 : have ? .3 : 0}))
    labels.push({at: [i % 2 ? 1.25 : -1.25, .3 + i * .34, .6], text: text + (whole ? '' : ' · open'), gold: !whole})
  })
  if (done === 5) parts.push(can('seal', 0, 1.96, 0, .4, .14, {gold: 1, mark: REEDED}), ball('knob', 0, 2.08, 0, .13, {gold: 1}))
  parts.push(person('reader', 1.75, 0, .75, {turn: -.6}), person('reader2', -1.75, 0, .7, {turn: .5}))
  return {parts, labels, caption: done + ' of 5 layers of the brief are complete.'}
}

function boundary(s) {
  const clear = {Owner: !!s.owner && !!s.effect && !!s.task, Evidence: !!s.proof, 'Stop route': s.stop}, open = !s.pending && s.alternative === 'no' && Object.values(clear).every(Boolean), parts = [], labels = []
  // Two courts, one inside the other, with the record in the middle.
  for (const [k, r, h] of [['outer', 1.75, .55], ['inner', 1, .85]]) {
    parts.push(box(k + 'n', 0, 0, -r, r * 2 + .16, h, .16, {mark: COURSES}), box(k + 'w', -r, 0, 0, .16, h, r * 2 - .16, {mark: COURSES}), box(k + 'e', r, 0, 0, .16, h, r * 2 - .16, {mark: COURSES}))
    for (const side of [-1, 1]) parts.push(box(k + 's' + side, side * (r / 2 + .22), 0, r, r - .36, h * .6, .16, {mark: COURSES}), box(k + 'p' + side, side * .42, 0, r, .2, h + .22, .24))
  }
  parts.push(...plinth('desk', 0, -.1, .7, .6, .3), box('record', 0, .3, -.1, .46, .4, .36, {gold: 1, mark: PAPER}))
  for (const side of [-1, 1]) parts.push(box('gate' + side, side * (open ? .5 : .19), 0, 1 + (open ? .24 : 0), .36, .72, .07, {turn: open ? side * -1.25 : 0, mark: FLUTED, tone: 1.1}))
  Object.entries(clear).forEach(([text, ok], i) => { const x = (i - 1) * .82; parts.push(can('stand' + i, x, 0, 2.35, .09, .75), ball('lamp' + i, x, .74, 2.35, .16, {gold: ok ? 1 : 0, tone: ok ? 1 : .4})); labels.push({on: 'lamp' + i, text}) })
  parts.push(person('asker', .0, 0, open ? .45 : 1.45, {size: [.34, .8, .3]}))
  if (s.pending) parts.push(ball('boulder', 0, 0, 1.05, .42, {gold: .4, mark: COURSES}))
  labels.push({on: 'record', value: open ? 'Boundary ready to review' : s.pending ? 'Effect unknown' : 'Closed', gold: true})
  return {parts, labels, tip: .62, caption: open ? 'The gate to the record is open.' : 'The gate to the record is closed.'}
}

function relay(s) {
  const stages = ['new', 'sent', 'received', 'decided', 'closed'], text = ['Preparing', 'Sent', 'Acknowledged', 'Decided', 'Confirmed'], now = stages.indexOf(s.stage), parts = [], labels = []
  stages.forEach((_, i) => {
    const x = (i - 2) * 1.08, z = -.35 + abs(i - 2) * .28, h = .3 + i * .2, past = i <= now
    parts.push(can('stage' + i, x, 0, z, .46, h, {mark: FLUTED, tone: past ? 1 : .55}), can('top' + i, x, h, z, .5, .07, {tone: past ? 1 : .6}), person('runner' + i, x, h + .07, z - .12, {size: [.34, .82, .3], tone: past ? 1 : .5}))
    labels.push({at: [x, h + .92, z], text: text[i], gold: i === now})
  })
  const x = (now - 2) * 1.08, z = -.35 + abs(now - 2) * .28
  parts.push({key: 'baton', kind: 'can', at: [x + .22, .3 + now * .2 + .5, z + .24], size: [.13, .72, .13], lean: PI / 2 - .3, gold: 1})
  return {parts, labels, caption: 'The request has reached the stage ' + text[now].toLowerCase() + '.'}
}

function capacity(s, r) {
  if (!Number.isFinite(r.available)) return null
  const top = 2.3 / max(1, r.available, r.demand), limit = r.available * top, kinds = [['Return', s.repeats, s.revisit, .82], ['Ambiguous', s.hard, s.difficult, 1.08], ['Known', s.simple, s.easy, .95]], parts = [...plinth('left', -1.15, 0, 1.3, 1.15), ...plinth('right', 1.15, 0, 1.3, 1.15)]
  parts.push(box('time', -1.15, .14, 0, 1.02, max(.02, limit), .9, {mark: COURSES}))
  // One slab for each visit, as thick as the minutes it needs. Returns go in first.
  let y = 0, drawn = 0; const total = s.repeats + s.hard + s.simple, each = max(1, ceil(total / 60))
  for (const [name, count, minutes, tone] of kinds) for (let i = 0; i < count; i += each) {
    const h = min(each, count - i) * minutes * top; if (drawn++ > 90) break
    parts.push(box('visit' + name + i, 1.15 + (i % 3 - 1) * .025, .14 + y, (i % 2 - .5) * .04, name === 'Ambiguous' ? 1.04 : .94, max(.012, h * .93), .84, {mark: name === 'Known' ? PAPER : name === 'Return' ? REEDED : 0, tone, gold: y + h > limit + .001 ? 1 : 0})); y += h
  }
  // The rail marks where the protected minutes run out.
  for (const [i, [x, z]] of [[.52, .56], [1.78, .56], [.52, -.56], [1.78, -.56]].entries()) parts.push(can('rail' + i, x, .14, z, .035, max(.05, limit)))
  for (const [i, z] of [.56, -.56].entries()) parts.push(box('limit' + i, .33, .14 + limit, z, 2.95, .05, .05, {gold: .75}))
  parts.push(person('reviewer', 0, 0, .8, {turn: .2}), person('reviewer2', 2.25, 0, .7, {turn: -.7}))
  return {parts, labels: [{at: [-1.15, .2 + limit, 0], value: show(r.available) + ' min', text: ' available'}, {at: [1.15, .2 + max(y, limit), 0], value: show(r.demand) + ' min', text: ' needed', gold: r.demand > r.available}], tone: r.balance < 0 ? 'short' : '',
    caption: show(r.available) + ' minutes available beside ' + show(r.demand) + ' minutes of review, stacked visit by visit.'}
}

function trials(s) {
  const parts = [box('board', 0, 0, 0, 4.3, .12, 2.3, {mark: TILES})], labels = [], rise = {pending: .05, meets: .62, revise: .3, critical: 1.35}
  for (let i = 1; i <= 6; i++) {
    for (let run = 1; run <= 3; run++) { const v = s['e' + i + 'r' + run], x = (i - 3.5) * .68, z = (run - 2) * .68; parts.push({key: 'run' + i + run, kind: v === 'critical' ? 'cone' : v === 'pending' ? 'can' : 'box', at: [x, .12, z], size: [.46, rise[v], .46], gold: v === 'critical' ? 1 : v === 'revise' ? .45 : 0, tone: v === 'pending' ? .5 : 1, lean: v === 'revise' ? .22 : 0, mark: v === 'meets' ? PAPER : 0}) }
    labels.push({at: [(i - 3.5) * .68, 0, 1.2], text: 'E' + i, foot: true})
  }
  const bad = [1, 2, 3, 4, 5, 6].flatMap(i => [1, 2, 3].map(run => [i, run])).filter(([i, run]) => s['e' + i + 'r' + run] === 'critical')
  for (const [i, run] of bad.slice(0, 3)) labels.push({on: 'run' + i + run, value: 'Critical', gold: true})
  return {parts, labels, caption: 'Eighteen test runs in six rows. Tall gold spikes are critical findings.'}
}

function temple(s) {
  const names = [['F', 'Fairness'], ['A', 'Accountability'], ['C', 'Confidentiality'], ['T', 'Transparency'], ['S', 'Safety']], rise = {unknown: .16, asserted: .75, shown: 1.45, failed: 1.45}, parts = [box('stair', 0, 0, 0, 4.5, .1, 2.3), box('floor', 0, .1, 0, 4.25, .12, 2, {mark: TILES})], labels = []
  let whole = true
  names.forEach(([id, name], i) => {
    const x = (i - 2) * .84
    for (const [k, z] of [['1', .68], ['2', -.68]]) { const v = s[id + k], fallen = v === 'failed'; if (v !== 'shown') whole = false
      parts.push({key: id + k, kind: v === 'unknown' ? 'can' : 'column', at: fallen ? [x - .3, .4, z + .14] : [x, .22, z], size: [.36, rise[v], .36], lean: fallen ? -PI / 2 + .1 : 0, turn: fallen ? .5 : 0, gold: fallen ? 1 : 0, mark: FLUTED, tone: v === 'asserted' ? .8 : v === 'unknown' ? .5 : 1}) }
    labels.push({at: [x, 1.8, .68], text: name, gold: [s[id + '1'], s[id + '2']].includes('failed')})
  })
  // The roof can only rest on ten standing columns.
  if (whole) parts.push(box('beam', 0, 1.67, 0, 4.1, .16, 1.9, {mark: TILES}), {key: 'roof', kind: 'roof', at: [0, 1.83, 0], size: [4.3, .62, 2.1], mark: COURSES, drop: 3})
  parts.push(person('visitor', 0, 0, 1.55))
  labels.forEach(l => { if (whole) l.at[1] = 2.5 })
  return {parts, labels: whole ? [{at: [0, 2.5, 0], value: 'Shown in both cases', gold: true}] : labels, caption: 'Five pairs of columns, one for each trust question. The front column is the ordinary case and the back column is the exception.'}
}

function bridge(s, r) {
  const spans = [['replay', 'Reconstruction'], ['repair', 'Repair'], ['fallback', 'Fallback'], ['effects', 'Effects']], open = !r.next, parts = [...plinth('near', -2.45, 0, .95, 1.4, .8), ...plinth('far', 2.45, 0, .95, 1.4, .8), box('hallw', 2.55, .8, -.35, .7, .95, .5, {mark: WINDOWS}), {key: 'hallr', kind: 'roof', at: [2.55, 1.75, -.35], size: [.8, .3, .6]}], labels = []
  spans.forEach(([id, text], i) => {
    const x = -1.47 + i * .98, state = s[id], ok = state !== 'open' && !!s[id + 'proof']
    parts.push(box('pier' + i, x + .49, 0, 0, .16, .6, .9, {mark: COURSES}))
    // Supported spans carry the road. Excluded ones are roped off, and unresolved ones are still on the floor.
    parts.push(box('span' + i, x, ok ? .66 : .04, ok ? 0 : .95, .94, .14, .86, {mark: TILES, turn: ok ? 0 : .35, tone: ok ? 1 : .55}))
    if (ok && state === 'outside') for (const z of [-.3, .3]) parts.push(can('cone' + i + z, x, .8, z, .1, .3, {kind: 'cone', gold: .9}))
    labels.push({at: [x, ok ? 1.18 : .5, ok ? .3 : .95], text: text + (state === 'outside' && ok ? ' · excluded' : ok ? '' : ' · open'), gold: !ok})
  })
  for (const [i, ok] of [s.paused, s.contained].entries()) parts.push(box('stop' + i, -2.1 + i * .16, .82, 0, .07, .55, ok ? 1.1 : .12, {gold: ok ? 0 : 1}))
  parts.push(box('cart', open ? 2.2 : -2.5, .88, .35, .46, .28, .32, {gold: 1, mark: PAPER}), ball('wheel', open ? 2.2 : -2.5, .8, .5, .07), person('driver', open ? 1.85 : -2.78, .8, .4))
  return {parts, labels, caption: open ? 'All four spans are in place and the cart has crossed.' : 'The cart waits. Spans that still need evidence are on the floor.'}
}

function coins(s) {
  const names = [['prep', 'Preparation'], ['review', 'Review'], ['follow', 'Follow-through'], ['monitor', 'Monitoring'], ['recover', 'Recovery']], total = k => names.reduce((sum, [id]) => sum + s[id + k], 0), a = total('A'), b = total('B'), most = max(1, ...names.flatMap(([id]) => [s[id + 'A'], s[id + 'B']])), each = unit(most, 22), parts = [], labels = []
  const spots = [[-.52, -.3], [0, -.42], [.52, -.3], [-.28, .3], [.28, .3]]
  for (const [side, x] of [['A', -1.35], ['B', 1.35]]) {
    parts.push(can('tray' + side, x, 0, 0, 1.12, .08), can('cloth' + side, x, .08, 0, 1.05, .05, {mark: REEDED}))
    names.forEach(([id], i) => { const n = s[id + side] ? max(1, round(s[id + side] / each)) : 0; for (let k = 0; k < min(n, 40); k++) parts.push(can(id + side + k, x + spots[i][0] + (k * 13 % 7 - 3) * .006, .13 + k * .085, spots[i][1] + (k * 11 % 5 - 2) * .007, .225, .078, {mark: REEDED, tone: .9 + k % 2 * .14})) })
  }
  const spare = min(40, round(abs(a - b) / each)); for (let k = 0; k < spare; k++) parts.push(can('spare' + k, (a > b ? 0 : 0) + (k * 13 % 7 - 3) * .006, k * .085, 1.05, .225, .078, {mark: REEDED, gold: 1}))
  parts.push(person('teller', -.1, 0, -.75), person('teller2', 2.6, 0, .55, {turn: -.8}))
  const top = side => .3 + .085 * max(...names.map(([id]) => min(40, s[id + side] / each)))
  labels.push({at: [-1.35, top('A'), -.3], value: show(a) + ' min', text: ' baseline'}, {at: [1.35, top('B'), -.3], value: show(b) + ' min', text: ' pilot'})
  if (a !== b) labels.push({at: [0, spare * .085 + .06, 1.05], value: show(abs(a - b)) + ' min', text: a > b ? ' released' : ' added', gold: true})
  labels.push({at: [0, 0, 1.5], text: 'One coin is ' + show(each) + (each === 1 ? ' minute' : ' minutes'), foot: true})
  return {parts, labels, caption: 'Coins for ' + show(a) + ' baseline minutes beside coins for ' + show(b) + ' pilot minutes.'}
}

function ninety(s, r) {
  const parts = [], labels = [], names = ['Alternatives', 'Boundary', 'Evaluation', 'Operation', 'Readiness', 'Decision'], first = r.first < 0 ? 6 : r.first, spot = i => { const a = PI * (.94 - i * .176); return [cos(a) * 2.3, -sin(a) * 1.35 + .55] }
  parts.push(can('dial', 0, 0, -.1, .8, .1, {mark: REEDED}), {key: 'gnomon', kind: 'cone', at: [0, .1, -.1], size: [.2, .95, .2], gold: 1, tilt: -.5, turn: PI / 2 - (.94 - min(5, first) * .176) * PI})
  names.forEach((text, i) => {
    const [x, z] = spot(i), done = s['owner' + i] && s['basis' + i] && s['status' + i] === 'reviewed', held = s['status' + i] === 'held', h = .22 + i * .09
    parts.push(can('step' + i, x, 0, z, .4, h, {mark: COURSES, tone: done ? 1 : .6}), can('pole' + i, x, h, z - .1, .03, done ? 1.25 : .7), box('flag' + i, x + .2, h + (done ? .92 : .36), z - .1, .38, .26, .03, {gold: held ? 1 : 0, tone: done ? 1.2 : .6}))
    if (held) parts.push(box('bar' + i, x, h + .18, z + .3, .72, .09, .06, {gold: 1}))
    labels.push({at: [x, h + (done ? 1.28 : .74), z], value: 'Day ' + (i + 1) * 15, text: ' ' + text, gold: i === first})
  })
  const [px, pz] = spot(min(5, first)); parts.push(person('lead', px + (first < 6 ? .1 : 0), .22 + min(5, first) * .09, pz + .14, {size: [.34, .8, .3], gold: .5}))
  return {parts, labels, caption: r.reviewed + ' of 6 reviews are complete. The next is on day ' + min(6, first + 1) * 15 + '.'}
}

const models = [agency, flow, gates, absence, brief, boundary, relay, capacity, trials, temple, bridge, coins, ninety]
export const toolModel = (chapter, values, assessment) => assessment.summary.invalid ? null : models[chapter - 1](values, {...assessment.summary, next: assessment.next.length})

// A row of towers for any set of figures. Amounts below zero hang under the deck.
export function towers({title, unit: measure, points, gold: marked}) {
  const values = points.map(p => p.value), top = max(0, ...values), low = min(0, ...values), scale = 2 / ((top - low) || 1), deck = -low * scale, n = points.length, wide = min(.9, 4.4 / n), parts = [], labels = [], peak = values.indexOf(max(...values.map(abs)) === top ? top : low)
  const value = v => measure === 'USD' ? v.toLocaleString('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0}) : show(v) + (measure === '%' ? '%' : '')
  parts.push(box('deck', 0, deck, 0, n * wide + .4, .1, 1.1, {mark: TILES}))
  if (deck) for (const x of [-1, 1]) for (const z of [-.42, .42]) parts.push({key: 'leg' + x + z, kind: 'column', at: [x * (n * wide / 2 + .02), 0, z], size: [.2, deck, .2], mark: FLUTED})
  points.forEach((p, i) => {
    const x = (i - (n - 1) / 2) * wide, h = max(.015, abs(p.value) * scale), gold = p.value < 0 || p.value > 0 && (marked === undefined ? i === peak && n > 2 : i === marked)
    parts.push(box('tower' + i, x, p.value < 0 ? deck - h : deck + .1, 0, wide * .72, h, .7, {gold: gold ? 1 : 0, mark: measure === 'USD' ? PAPER : WINDOWS}))
    if (n < 7 || i === peak || i === n - 1 || i === 0) labels.push({at: [x, p.value < 0 ? deck + .12 : deck + .1 + h, 0], value: value(p.value), text: n < 5 ? ' ' + short(p.label, 20) : '', gold})
    if (n > 4) labels.push({at: [x, 0, .75], text: String(p.label).replace(/^Day /, ''), foot: true})
  })
  parts.push(person('reader', -n * wide / 2 - .35, 0, .7, {turn: .5}), person('reader2', n * wide / 2 + .4, 0, .55, {turn: -.6}))
  return {parts, labels, caption: title + '. ' + points.map(p => p.label + ' ' + value(p.value)).join(', ')}
}

// Radar and Forge results. Most carry figures already, and two are a set of conditions.
export function labModel(id, values, result) {
  if (result.chart?.points.length) return towers(result.chart)
  if (id === 'agreement') return road([['mandate', 'Mandate', values.authority === 'confirmed'], ['limits', 'Limits', values.configured && values.configuration === 'matches'], ['stop', 'Stop', values.stop === 'tested'], ['trace', 'Trace', values.trace]])
  if (id === 'evidence' && values.runs > 0 && values.runs >= values.critical + values.returns) return towers({title: 'Test runs', unit: 'runs', gold: 2, points: [{label: 'met the checks', value: values.runs - values.critical - values.returns}, {label: 'returned', value: values.returns}, {label: 'critical', value: values.critical}]})
  return null
}
