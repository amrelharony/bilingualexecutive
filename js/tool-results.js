// Live models of Book 1 tool results. Each one draws the numbers the tool has worked out,
// and the tables and charts beside it stay the full record.
import {stage, pressReady} from './series-model.js?v=1';
const {PI, sin, cos, atan2, hypot, max, min, round} = Math, stages = new WeakMap(), flat = PI / 2;
const put = (key, kind, x, y, z, w, h, d, more) => ({key, kind, at:[x, y, z], size:[w, h, d], ...more});
const short = (text, n = 22) => text.length > n ? text.slice(0, n - 1).trimEnd() + '…' : text;

const builders = {
  // Silo Scanner: a silo for each department, and a gangway wherever two of them really work together.
  silos(r) {
    const parts = [], labels = [], names = r.deptStats.map(d => d.name), n = names.length, at = new Map();
    names.forEach((name, i) => { const a = -flat + (i + .5) / n * PI * 2; at.set(name, [cos(a) * (1.7 + n * .1), sin(a) * (1.02 + n * .05)]); });
    for (const d of r.deptStats) {
      const [x, z] = at.get(d.name), key = 's' + d.name, alone = d.isolationScore >= .5, low = z > 0 ? 1.1 : 1.5;
      parts.push(put(key + 'base', 'can', x, 0, z, .98, .12, .98, {mark:2}), put(key, 'can', x, .12, z, .8, low, .8, {mark:1}), put(key + 'band', 'can', x, low * .62, z, .84, .07, .84, {gold:alone ? 1 : 0}),
        put(key + 'cap', 'cone', x, .12 + low, z, .9, .34, .9, {mark:2, gold:alone ? 1 : 0}), put(key + 'vent', 'can', x, .4 + low, z, .12, .14, .12), put(key + 'door', 'box', x, .12, z + .38, .2, .36, .08, {mark:3}), put(key + 'hand', 'person', x + .46, 0, z + .42, .15, .42, .13));
      for (let k = 0; k < 6; k++) parts.push(put(key + 'rung' + k, 'box', x - .3, .24 + k * low * .15, z + .3, .16, .025, .05, {turn:-.75}));
      labels.push({at:[x, .5 + low, z], text:' ' + short(d.name), value:round(d.isolationScore * 100) + '% cut off', gold:alone});
    }
    r.pairDetails.forEach((pair, i) => {
      const [from, to] = pair.label.split(' <-> ').map(name => at.get(name)); if (!from || !to) return;
      const dx = to[0] - from[0], dz = to[1] - from[1], far = hypot(dx, dz), turn = atan2(dx, dz), run = far - .8, y = .5 + (i % 3) * .13, mid = [from[0] + dx / 2, from[1] + dz / 2];
      if (!pair.isolated) {
        const wide = .07 + (pair.collaboration - 2) * .055;
        parts.push(put('p' + i, 'box', mid[0], y, mid[1], wide, .06, run, {turn, mark:3}));
        for (const s of [-1, 1]) parts.push(put(`p${i}rail${s}`, 'box', mid[0] + cos(turn) * wide * .5 * s, y + .06, mid[1] - sin(turn) * wide * .5 * s, .02, .1, run, {turn}));
        parts.push(put(`p${i}prop`, 'can', mid[0], 0, mid[1], .06, y, .06));
      } else for (const [k, end] of [from, to].entries()) {
        // A gangway that was never finished: a stub at each end and nothing between.
        const s = k ? -1 : 1, reach = .4 + .1 * pair.collaboration; parts.push(put(`p${i}stub${k}`, 'box', end[0] + dx / far * s * reach, y, end[1] + dz / far * s * reach, .08, .05, .1 + .12 * pair.collaboration, {turn, tone:.72}));
      }
    });
    return {parts, labels, tip:.46, caption:`${n} departments as silos. ${r.actualEdges} of ${r.maxEdges} pairs are joined by a gangway.`};
  },

  // Watermelon Scan: every project on the stall. The ones that report better than they are have been cut open.
  melons(r) {
    // The cut ones go to the front of the stall.
    const list = [...r.analyzed].sort((a, b) => b.isWatermelon - a.isWatermelon), n = list.length, rows = n > 4 ? 2 : 1, per = Math.ceil(n / rows), step = 1.16, wide = per * step + .3, parts = [], labels = [], most = max(...list.map(p => p.budget), 1);
    for (let k = 0; k < rows; k++) {
      const z = rows > 1 ? .62 - k * 1.05 : .1, y = .42 + k * .56;
      parts.push(put('shelf' + k, 'box', 0, 0, z, wide, y, .98, {mark:4, tone:.9}), put('top' + k, 'box', 0, y, z, wide + .1, .07, 1.04, {mark:3}), put('lip' + k, 'box', 0, y + .07, z + .5, wide + .1, .09, .04));
    }
    for (const s of [-1, 1]) for (const z of [-1, 1.16]) parts.push(put(`post${s}${z}`, 'can', s * (wide / 2 + .16), 0, z, .08, z > 0 ? 2.45 : 2.9, .08));
    for (let i = 0; i < 9; i++) parts.push(put('awning' + i, 'box', (i - 4) * (wide + .5) / 9, 2.62, .06, (wide + .5) / 9 * .98, .06, 2.4, {tilt:.2, mark:i % 2 ? 1 : 0, tone:i % 2 ? .62 : 1}));
    list.forEach((p, i) => {
      const k = +(i >= per), inRow = k ? n - per : min(n, per), j = k ? i - per : i, x = (j - (inRow - 1) / 2) * step, z = rows > 1 ? .62 - k * 1.05 : .1, y = .49 + k * .56;
      const size = .5 + .32 * Math.sqrt(p.budget / most), key = 'm' + i;
      if (p.isWatermelon) {
        // The cut face. How much of it is gold is how far the report is from the evidence.
        const red = size * min(.92, .5 + p.rawMismatch / 140), face = z + .2;
        parts.push(put(key, 'ball', x, y, face - size * .36, size, size, size * .7, {mark:2}), put(key + 'rind', 'can', x, y + size / 2, face, size, .06, size, {tilt:flat}), put(key + 'red', 'can', x, y + size / 2, face + .035, red, .05, red, {tilt:flat, gold:1}));
        for (let s = 0; s < 7; s++) { const a = s / 7 * PI * 2 + .3; parts.push(put(key + 'pip' + s, 'ball', x + cos(a) * red * .3, y + size / 2 + sin(a) * red * .3 - .03, face + .06, .04, .06, .03, {tone:.2})); }
      } else parts.push(put(key, 'ball', x, y, z, size, size * .94, size, {mark:2, tone:p.classification === 'HONEST' ? 1 : .7}), put(key + 'stalk', 'can', x, y + size * .92, z, .04, .1, .04));
      labels.push({at:k ? [x, y + size + .1, z] : [x, .4 - (j % 2) * .02, z + .56], foot:!k, text:' ' + short(p.name, 18), value:p.isWatermelon ? `${p.reportedScore} told, ${p.realityScore} found` : String(p.realityScore), gold:p.isWatermelon});
    });
    parts.push(put('seller', 'person', wide / 2 + .62, 0, .7, .26, .82, .22, {gold:1}), put('buyer', 'person', -wide / 2 - .56, 0, 1.02, .24, .78, .2));
    for (const [i, x] of [[0, -.5], [1, .5]]) parts.push(put('crate' + i, 'box', x * wide * .8, 0, 1.52, .5, .28, .36, {turn:x * .4, mark:4}));
    return {parts, labels, tip:.26, caption:`A stall with a melon for each of ${n} projects. ${r.watermelonCount} ${r.watermelonCount === 1 ? 'is' : 'are'} cut open because the report is better than the evidence.`};
  },

  // Swamp Detector: a jetty over the water. Each post is a dimension, and the rope marks the target of 4 out of 5.
  swamp(r) {
    const list = r.analyzed, n = list.length, step = 1, wide = n * step, parts = [], labels = [], unit = .34;
    parts.push(put('water', 'can', 0, 0, .1, wide + 2, .05, 4, {mark:2, tone:.55}));
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, x = cos(a) * (wide / 2 + .72), z = .1 + sin(a) * 1.72; parts.push(put('reed' + i, 'cone', x, .03, z, .07, .5 + (i * 7 % 5) * .13, .07, {lean:.12 * cos(i * 3), tone:.8}), put('reed' + i + 'b', 'cone', x + .13, .03, z + .06, .05, .36 + (i * 3 % 4) * .1, .05, {lean:-.16, tone:.7})); }
    list.forEach((d, i) => {
      const x = (i - (n - 1) / 2) * step, h = d.effectiveScore * unit, poor = d.effectiveScore < 3, key = 'd' + i;
      parts.push(put(key + 'foot', 'can', x, .03, -.2, .6, .1, .6, {mark:2}), put(key, 'column', x, .12, -.2, .42, h, .42, {mark:6, tone:poor ? .8 : 1}), put(key + 'cap', 'box', x, .12 + h, -.2, .52, .09, .52, {gold:poor ? 1 : 0}));
      labels.push({at:[x, .22 + h, -.2], text:' ' + d.name, value:String(d.effectiveScore), gold:poor});
      // The boardwalk in front, on its own short piles.
      for (let k = 0; k < 4; k++) parts.push(put(`${key}board${k}`, 'box', x + (k - 1.5) * step / 4, .3, .72, step / 4 * .88, .05, .7, {mark:3}));
      parts.push(put(key + 'pile', 'can', x - step / 2 + .06, 0, 1.02, .08, .34, .08));
    });
    // The target, as a rope on two masts.
    for (const s of [-1, 1]) parts.push(put('mast' + s, 'can', s * (wide / 2 + .16), 0, -.2, .07, .12 + 4 * unit + .3, .07));
    parts.push(put('rope', 'box', 0, .12 + 4 * unit, -.2, wide + .32, .03, .03, {gold:1}));
    labels.push({at:[wide / 2 + .16, .42 + 4 * unit, -.2], text:'Target 4'});
    parts.push(put('clerk', 'person', wide / 2 - .7, .35, .7, .2, .62, .17, {gold:1}), put('clerk2', 'person', -wide / 2 + .9, .35, .74, .19, .58, .16));
    return {parts, labels, tip:.34, caption:`Six posts standing in the water, one for each quality of the data. The rope marks the target of 4 out of 5.`};
  }
};

export async function draw(host, name, result) {
  if (!await pressReady()) { host.hidden = true; return; }
  host.hidden = false;
  let model = stages.get(host);
  if (!model) stages.set(host, model = stage(host, {yaw:name === 'melons' ? -.22 : -.32, room:[.475, .95, .09]}));
  model.show(builders[name](result));
}
