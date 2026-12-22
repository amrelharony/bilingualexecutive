// A quiz result as a bridge between the two banks. Each question is a span. A right answer
// is built in stone, and a wrong one is still a gap with its number on the pier.
import {stage, pressReady} from './series-model.js?v=2';
const {PI, sin, cos} = Math, bridges = new WeakMap(), put = (key, kind, x, y, z, w, h, d, more) => ({key, kind, at:[x, y, z], size:[w, h, d], ...more});

function bank(side, x) {
  const parts = [put(side + 'step', 'box', x, 0, 0, 1.5, .5, 1.7, {mark:1}), put(side + 'floor', 'box', x, .5, 0, 1.34, .12, 1.5, {mark:5}), put(side + 'hall', 'box', x + (x < 0 ? -.2 : .2), .62, 0, .66, .86, 1.16, {mark:4})];
  for (const [i, z] of [-.5, -.17, .17, .5].entries()) parts.push(put(side + 'column' + i, 'column', x + (x < 0 ? .4 : -.4), .62, z, .17, .86, .17, {mark:6}));
  parts.push(put(side + 'beam', 'box', x, 1.48, 0, 1.3, .12, 1.4, {mark:1}));
  if (x < 0) parts.push(put(side + 'roof', 'roof', x, 1.6, 0, 1.3, .4, 1.42, {mark:1}), put(side + 'ball', 'ball', x, 1.96, 0, .18, .18, .18, {gold:1}));
  else for (let i = 0; i < 2; i++) parts.push(put(side + 'tower' + i, 'box', x + .1, 1.6 + i * .28, 0, .9 - i * .3, .28, 1 - i * .34, {mark:4}));
  if (x > 0) parts.push(put(side + 'mast', 'cone', x + .1, 2.16, 0, .13, .34, .13, {gold:1}));
  return parts;
}

function build({answers, passed, review}) {
  const n = answers.length, span = 4.4 / n, first = -2.2, deck = .5, parts = [...bank('old', -2.95), ...bank('new', 2.95)], labels = [];
  for (let i = 0; i <= n; i++) if (i && i < n) parts.push(put('pier' + i, 'box', first + i * span, 0, 0, .2, deck, .86, {mark:1}), put('nose' + i, 'can', first + i * span, 0, .46, .22, .34, .22, {mark:2}));
  answers.forEach((right, i) => {
    const x = first + (i + .5) * span, key = 'q' + i, inner = span / 2 - .1, press = () => review(i);
    labels.push({at:[x, 0, .7], foot:true, value:String(i + 1), text:'', gold:!right, title:`Question ${i + 1}: ${right ? 'correct' : 'review'}`, press});
    if (right) {
      // The arch, then the road, its walls and a lamp.
      for (let k = 0; k < 7; k++) { const a = PI * (k + .5) / 7; parts.push(put(`${key}~arch${k}`, 'box', x - cos(a) * inner, .06 + sin(a) * .34, 0, inner * .48, .09, .78, {lean:PI / 2 - a, mark:1})); }
      parts.push(put(key, 'box', x, deck, 0, span * 1.002, .12, .86, {mark:5}));
      for (const z of [-.4, .4]) parts.push(put(`${key}~wall${z}`, 'box', x, deck + .12, z, span * 1.002, .11, .07, {mark:1}), put(`${key}~post${z}`, 'can', x, deck + .12, z, .05, .42, .05), put(`${key}~lamp${z}`, 'ball', x, deck + .54, z, .13, .13, .13, {gold:1}));
    } else {
      // A gap: the broken ends, and planks across it once the quiz is passed.
      for (const s of [-1, 1]) parts.push(put(`${key}~end${s}`, 'box', x + s * (span / 2 - .07), deck, 0, .14, .12, .78, {mark:1, tone:.8}));
      if (passed) for (const z of [-.14, .14]) parts.push(put(`${key}~plank${z}`, 'box', x, deck + .11, z, span * 1.06, .035, .2, {mark:3}));
      parts.push(put(`${key}~stone0`, 'box', x - .16, 0, .1, .22, .16, .2, {turn:.5, mark:1}), put(`${key}~stone1`, 'box', x + .15, 0, -.12, .26, .13, .22, {turn:-.4, mark:1}));
    }
  });
  // The reader stands where the road runs out, or on the far side.
  const gap = passed ? -1 : answers.indexOf(false), stop = gap < 0 ? 2.02 : gap ? first + gap * span - .2 : -2.32, lift = deck + .12;
  parts.push(put('reader', 'person', stop, lift, .06, .22, .56, .2, {gold:1}));
  const done = answers.filter(Boolean).length;
  return {parts, labels, tip:.27, caption:`A bridge with ${n} spans, one for each question. ${done} ${done === 1 ? 'is' : 'are'} built.`};
}

export async function draw(host, state) {
  if (!await pressReady()) { host.hidden = true; return; }
  host.hidden = false;
  let bridge = bridges.get(host);
  if (!bridge) bridges.set(host, bridge = stage(host, {yaw:-.2, room:[.49, .9, .08], pick(key, how) { const q = /^q(\d+)/.exec(key)?.[1]; if (how === undefined) return q !== undefined; if (how !== 'over' && q) state.review(+q); }}));
  bridge.show(build(state));
}
