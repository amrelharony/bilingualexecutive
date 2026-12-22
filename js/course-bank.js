// The Academy's progress as a building. Each finished chapter of Book 1 raises a column
// of Meridian Trust, and the tenth puts the roof and the dome on.
import {stage, pressReady} from './series-model.js?v=1';
const box = (key, x, y, z, w, h, d, more) => ({key, kind:'box', at:[x, y, z], size:[w, h, d], ...more});
const part = (key, kind, x, y, z, w, h, d, more) => ({key, kind, at:[x, y, z], size:[w, h, d], ...more});
const banks = new WeakMap(), gap = .5;

function build({done, next}) {
  const total = 10, at = i => (i - (total - 1) / 2) * gap, wide = total * gap + .3, ready = new Set(done), all = ready.size >= total, parts = [], labels = [];
  for (let i = 0; i < 3; i++) parts.push(box('step' + i, 0, i * .1, 0, wide + .7 - i * .24, .1, 1.9 - i * .24, {mark:i ? 1 : 5}));
  parts.push(box('hall', 0, .3, -.42, wide - .3, all ? 1.24 : .1 + ready.size * .114, .62, {mark:4}));
  for (let i = 0; i < total; i++) {
    const x = at(i), up = ready.has(i + 1), now = i + 1 === next;
    parts.push(box('foot' + i, x, .3, .42, .34, .08, .34, {gold:now ? 1 : 0}));
    // Columns that are still to come wait as single drums on their bases.
    parts.push(part('column' + i, up ? 'column' : 'can', x, .38, .42, up ? .27 : .23, up ? 1.16 : .14, up ? .27 : .23, {mark:6, tone:up ? 1 : .66}));
    if (up) parts.push(box('cap' + i, x, 1.54, .42, .36, .09, .36, {gold:1}), box('beam' + i, x, 1.63, .1, gap * 1.004, .17, 1.12, {mark:1}));
    // The next column stands in its scaffold with a mason beside it.
    if (now) {
      for (const [k, sx, sz] of [[0, -1, -1], [1, 1, -1], [2, -1, 1], [3, 1, 1]]) parts.push(part('pole' + k, 'can', x + sx * .27, .3, .42 + sz * .27, .032, 1.45, .032, {tone:.9}));
      for (const [k, y] of [[0, .82], [1, 1.32]]) parts.push(box('deck' + k, x, y, .42, .62, .03, .62, {tone:.8}));
      parts.push(part('mason', 'person', x + .1, .85, .5, .15, .36, .13, {gold:1}));
      labels.push({at:[x, 1.75, .42], text:'Chapter ' + next, gold:true});
    }
  }
  if (all) parts.push(part('roof', 'roof', 0, 1.8, .1, wide, .62, 1.24, {mark:1}), part('drum', 'can', 0, 2.2, -.1, .9, .42, .9, {mark:6}), part('dome', 'ball', 0, 2.36, -.1, .86, .86, .86, {gold:1}), part('mast', 'can', 0, 3.2, -.1, .03, .5, .03));
  // Stone for the columns still to come.
  for (let i = 0; i < total - ready.size; i++) parts.push(part('drum' + i, 'can', -wide / 2 + .1 + i % 5 * .3, 0, 1.45 + (i > 4 ? .34 : 0), .22, .16, .22, {mark:6, tone:.8}));
  for (const [i, x] of [[0, wide / 2 - .3], [1, wide / 2 - .62], [2, .4]]) parts.push(part('visitor' + i, 'person', x, 0, 1.4 + i * .1, .16, .4, .14));
  return {parts, labels, tip:.24, caption:all ? 'Meridian Trust, finished. All 10 chapters are complete.' : `Meridian Trust under construction. ${ready.size} of 10 columns stand, one for each chapter you have completed.`};
}

export async function draw(host, state) {
  if (!await pressReady()) { host.hidden = true; return; }
  host.hidden = false;
  let bank = banks.get(host);
  if (!bank) banks.set(host, bank = stage(host, {yaw:-.34, room:[.47, .95, .1]}));
  bank.show(build(state));
}
