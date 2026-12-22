// The way in to the Sims: a vault door whose wheel turns with each character of the
// access code, and which swings open when the code is right.
import {stage, pressReady} from './series-model.js?v=2';
const {PI, sin, cos} = Math, doors = new WeakMap();
const box = (key, x, y, z, w, h, d, more) => ({key, kind:'box', at:[x, y, z], size:[w, h, d], ...more});
const part = (key, kind, x, y, z, w, h, d, more) => ({key, kind, at:[x, y, z], size:[w, h, d], ...more});

// `swing` is how far the door stands open and `wheel` how far its handle has turned, in radians.
function build({swing = 0, wheel = 0, open = false, aside = 0}) {
  const parts = [], y = 1.5, hinge = -1.24, flat = PI / 2;
  for (let i = 0; i < 3; i++) parts.push(box('step' + i, 0, i * .07, .1, 5.4 - i * .3, .07, 3 - i * .45, {mark:5}));
  // The wall is built round the opening, with a pier at each side.
  parts.push(box('wall', 0, .21, -.72, 4.7, 2.9, .6, {mark:1, tone:.86}), box('lintel', 0, 3.11, -.7, 5, .2, .8, {mark:1}));
  for (const s of [-1, 1]) parts.push(box('pier' + s, s * 2.15, .21, -.36, .5, 2.9, .5, {mark:1}), part('lamp' + s, 'ball', s * 2.15, 3.3, -.4, .3, .3, .3, {gold:1}), part('post' + s, 'column', s * 1.72, .21, .02, .24, 2.4, .24, {mark:6}));
  parts.push(part('frame', 'can', 0, y, -.44, 2.86, .34, 2.86, {tilt:flat, mark:2}), part('rim', 'can', 0, y, -.12, 2.62, .05, 2.62, {tilt:flat}), part('inside', 'can', 0, y, -.08, 2.42, .02, 2.42, {tilt:flat, gold:1}));
  // Everything on the door is placed from its hinge, so it moves as one piece.
  const turn = -swing, axis = [-sin(swing), cos(swing)], on = (u, v, out) => [hinge + (1.24 + u) * cos(swing) + axis[0] * out, y + v, .0 + (1.24 + u) * sin(swing) + axis[1] * out];
  const disc = (key, r, from, thick, more) => parts.push({key, kind:'can', at:on(0, 0, from), size:[r * 2, thick, r * 2], tilt:flat, turn, ...more});
  disc('door', 1.2, 0, .3, {mark:2}); disc('plate', 1.02, .3, .05); disc('ring', .74, .35, .04, {mark:2, tone:.9}); disc('hub', .2, .39, .2, {gold:1});
  for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; parts.push({key:'rivet' + i, kind:'ball', at:on(cos(a) * .88, sin(a) * .88 - .05, .36), size:[.1, .1, .1], turn}); }
  // Bolts reach into the frame until the door is unlocked.
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 2 * PI, r = open ? .92 : 1.1; parts.push({key:'bolt' + i, kind:'can', at:on(-sin(a) * r, cos(a) * r, .15), size:[.13, .28, .13], lean:a, turn, gold:open ? 0 : .7}); }
  for (let i = 0; i < 5; i++) { const a = wheel + i / 5 * 2 * PI; parts.push({key:'spoke' + i, kind:'can', at:on(0, 0, .53), size:[.07, .56, .07], lean:a, turn, gold:1}, {key:'knob' + i, kind:'ball', at:on(-sin(a) * .56, cos(a) * .56 - .07, .53), size:[.15, .15, .15], gold:1}); }
  for (const h of [-.72, .5]) parts.push(part('hinge' + h, 'can', hinge - .04, y + h, .16, .2, .34, .2, {mark:2}));
  // What is behind it comes forward once it opens.
  if (open) for (let i = 0; i < 26; i++) { const a = i * 2.4, r = .14 + (i % 9) * .085; parts.push(part('coin' + i, 'can', .5 + cos(a) * r, .21 + Math.floor(i / 9) * .055, .75 + sin(a) * r * .6, .24, .055, .24, {mark:2, gold:1, drop:1.6})); }
  parts.push(part('guard', 'person', 1.75, .21, .95, .34, .86, .3), part('guest', 'person', -1.9, .07, 1.35, .32, .8, .28));
  return {parts, tip:.1, focus:aside ? {x:aside, z:0, size:9} : null, caption:open ? 'The vault door stands open.' : 'A closed vault door.'};
}

export async function draw(host, {typed = 0, granted = false}) {
  if (!await pressReady()) { host.hidden = true; return; }
  let door = doors.get(host);
  if (!door) doors.set(host, door = {stage:stage(host, {yaw:.2, room:[.47, .97, .05]}), granted:false});
  const wide = host.clientWidth > 979, show = state => door.stage.show(build({aside:wide ? -2.15 : 0, ...state}));
  if (granted === door.granted && granted) return;
  door.granted = granted; for (const timer of door.timers || []) clearTimeout(timer);
  if (!granted) return show({wheel:typed * .27});
  // First the wheel and bolts, then the door in two movements, so that it swings about its hinge.
  const spun = typed * .27 + 2.2;
  show({wheel:spun, open:true});
  door.timers = [[230, .75], [400, 1.35], [560, 1.8]].map(([ms, swing]) => setTimeout(() => show({wheel:spun, open:true, swing}), ms));
}
