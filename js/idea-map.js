// The Academy's knowledge map as a small landscape. Every chapter of Book 1 has a monument
// and every link between two ideas is a bridge. The list below it holds the same links.
import {stage, pressReady} from './series-model.js?v=2';
const {PI, sin, cos, atan2, hypot, abs} = Math, maps = new WeakMap(), flat = PI / 2;
const part = (key, kind, x, y, z, w, h, d, more) => ({key, kind, at:[x, y, z], size:[w, h, d], ...more});

// Chapters stand from left to right in the order the links lead.
const wide = {1:[-3.5, -1.05], 3:[-3.5, 1.25], 2:[-1.95, -1.7], 4:[-1.6, .3], 5:[-.1, -1.05], 6:[-.2, 1.65], 7:[1.15, .3], 8:[1.5, 1.95], 9:[2.55, .75], 10:[3.75, -.85]};
const tall = {1:[-1.35, -3], 2:[.5, -3], 3:[-1.5, -1.35], 4:[-.1, -1.5], 5:[1.45, -1.5], 6:[-1.35, .35], 7:[.45, .15], 8:[-1.1, 1.95], 9:[.55, 1.8], 10:[1.55, 3.05]};

// A small monument for each chapter, after the scene that opens it.
const monuments = {
  1:(p, y) => [0, 1, 2].map(i => p('wave' + i, 'cone', -.2 + i * .2, y, 0, .34, .34 + i * .2, .34, {lean:-.5, gold:i === 2})),
  2:(p, y) => [p('stone', 'can', 0, y + .32, -.12, .64, .24, .64, {tilt:flat, mark:2}), p('axle', 'can', 0, y + .32, -.2, .13, .42, .13, {tilt:flat, gold:1})],
  3:(p, y) => [p('ice', 'cone', 0, y, 0, .52, .62, .52, {mark:1}), p('temple', 'box', .02, y + .6, 0, .16, .12, .16, {gold:1})],
  4:(p, y) => [p('tower', 'column', 0, y, 0, .3, .62, .3, {mark:6}), p('globe', 'ball', 0, y + .6, 0, .28, .28, .28, {gold:1})],
  5:(p, y) => [p('door', 'can', 0, y + .32, -.1, .64, .2, .64, {tilt:flat, mark:2}), p('gold', 'can', 0, y + .32, .1, .36, .05, .36, {tilt:flat, gold:1})],
  6:(p, y) => [p('track', 'can', 0, y, 0, .68, .09, .68, {mark:2}), p('island', 'can', 0, y + .09, 0, .36, .1, .36), p('car', 'box', .25, y + .1, .06, .12, .13, .22, {gold:1})],
  7:(p, y) => [p('board', 'box', 0, y, 0, .62, .07, .62, {mark:5}), p('king', 'person', -.12, y + .07, .02, .2, .52, .2, {gold:1}), p('pawn', 'person', .17, y + .07, .12, .16, .32, .16)],
  8:(p, y) => [p('left', 'column', -.22, y, 0, .15, .5, .15, {mark:6}), p('right', 'column', .22, y, 0, .15, .5, .15, {mark:6}), p('arch', 'roof', 0, y + .5, 0, .7, .22, .28), p('leader', 'person', 0, y, .05, .15, .38, .13, {gold:1})],
  9:(p, y) => [p('hall', 'box', 0, y, 0, .6, .36, .44, {mark:4}), p('roof', 'roof', 0, y + .36, 0, .7, .22, .52, {mark:1}), p('flag', 'ball', 0, y + .56, 0, .14, .14, .14, {gold:1})],
  10:(p, y) => [p('orbit', 'can', 0, y + .22, 0, .72, .035, .72, {lean:.42, gold:1}), p('world', 'ball', 0, y + .02, 0, .46, .46, .46, {mark:5})]
};

function build(host, state) {
  const {chapters, links} = state.map, narrow = host.clientWidth / host.clientHeight < 1.4, place = narrow ? tall : wide, parts = [], labels = [], rise = c => c.done ? .34 : .16, spot = id => [place[id][0] * (narrow ? 1.28 : 1), place[id][1]];
  const chosen = chapters.find(c => c.id === state.chosen), shown = link => !chosen || link.from === chosen.id || link.to === chosen.id;
  for (const c of chapters) {
    const [x, z] = spot(c.id), key = 'c' + c.id, y = rise(c), near = !chosen || c === chosen || links.some(l => shown(l) && (l.from === c.id || l.to === c.id));
    parts.push(part(key, 'can', x, 0, z, 1.02, y, 1.02, {mark:c.done ? 2 : 0, tone:near ? 1 : .6, gold:c === chosen ? 1 : 0}), part(key + '~top', 'can', x, y, z, .86, .05, .86, {tone:near ? 1 : .6}));
    for (const m of monuments[c.id]((k, kind, mx, my, mz, w, h, d, more) => part(key + '~' + k, kind, x + mx, my, z + mz, w, h, d, more), y + .05)) parts.push({...m, tone:near ? 1 : .55, gold:m.gold && near ? 1 : 0});
    if (!narrow || !chosen || near) labels.push({at:[x, 0, z + .56], foot:true, value:String(c.id), text:narrow && c !== chosen ? '' : ' ' + c.name, gold:c === chosen, pressed:c === chosen, title:c.title, press:() => state.press(c.id)});
  }
  for (const link of links) {
    const a = spot(link.from), b = spot(link.to), ya = rise(chapters.find(c => c.id === link.from)), yb = rise(chapters.find(c => c.id === link.to)), dx = b[0] - a[0], dz = b[1] - a[1], far = hypot(dx, dz), n = 11, on = shown(link), lit = !!chosen && on;
    // The bridge leaves and lands at the edge of each island.
    const at = t => { const s = (.46 + t * (far - .92)) / far; return [a[0] + dx * s, (ya + (yb - ya) * t) + sin(t * PI) * (.16 + far * .13), a[1] + dz * s]; };
    for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n), run = hypot(q[0] - p[0], q[2] - p[2]); parts.push({key:`l${link.from}-${link.to}-${i}`, kind:'box', at:[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], size:[lit ? .1 : .075, .035, hypot(run, q[1] - p[1]) * 1.06], turn:atan2(dx, dz), tilt:-atan2(q[1] - p[1], run), gold:lit ? 1 : 0, tone:on ? 1 : .5}); }
    if (lit && !narrow) labels.push({at:at(.5), text:link.label});
  }
  return {parts, labels, tip:narrow ? .9 : .56, caption:'Ten islands, one for each chapter, joined by bridges between related ideas.'};
}

export async function draw(host, map) {
  if (!await pressReady()) { host.hidden = true; return; }
  host.hidden = false;
  let state = maps.get(host);
  if (!state) {
    maps.set(host, state = {map, chosen:null, narrow:null});
    const show = () => state.stage.show(build(host, state)), id = key => Number(/^c(\d+)/.exec(key)?.[1]);
    // The first press shows what a chapter leads to. The second opens it.
    state.press = chapter => { if (state.chosen === chapter) return state.map.open(chapter); state.chosen = chapter; show(); };
    state.stage = stage(host, {yaw:-.16, room:[.47, .93, .08], pick(key, how) { if (how === undefined) return /^c\d+/.test(key); if (how === 'over') return; if (key) state.press(id(key)); else if (state.chosen) { state.chosen = null; show(); } }});
    state.show = show;
    new ResizeObserver(() => { const narrow = host.clientWidth / host.clientHeight < 1.4; if (state.narrow !== null && state.narrow !== narrow) show(); state.narrow = narrow; }).observe(host);
  }
  state.map = map; state.show();
}
