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
  },

  // Excel Fragility: a house of cards for each workbook. The more fragile it is, the looser it stands.
  cards(r) {
    const list = r.ranked.slice(0, 5), n = list.length, step = 1.62, parts = [], labels = [], tall = .5, wide = .3;
    parts.push(put('table', 'box', 0, 0, 0, n * step + .5, .16, 2.3, {mark:3}), put('cloth', 'box', 0, .16, 0, n * step + .2, .03, 1.9, {mark:5, tone:.8}));
    for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(put(`leg${x}${z}`, 'can', x * (n * step / 2), -.5, z * .95, .12, .5, .12));
    list.forEach((sheet, i) => {
      const x = (i - (n - 1) / 2) * step, key = 'h' + i, loose = sheet.fragility / 100, poor = sheet.fragility >= 55, floors = sheet.fragility >= 75 ? 2 : 3; let y = .19;
      const jolt = k => ((Math.imul(k + 3, 7919) ^ Math.imul(i + 5, 104729)) % 97 / 97) * loose;
      for (let f = 0; f < floors; f++) {
        for (let c = 0; c < 3 - f; c++) {
          const cx = x + (c - (2 - f) / 2) * wide * 1.36 + jolt(f * 7 + c) * .05;
          for (const s of [-1, 1]) parts.push(put(`${key}c${f}${c}${s}`, 'box', cx + s * wide * .3, y, jolt(f + c * 5 + s) * .16, .022, tall, .62, {lean:s * .42 + jolt(f * 3 + c + s) * .16, turn:jolt(c + f * 11) * .3, mark:3, gold:poor && f === floors - 1 ? 1 : 0}));
        }
        y += tall * .93;
        if (f < floors - 1) for (let c = 0; c < 2 - f; c++) parts.push(put(`${key}d${f}${c}`, 'box', x + (c - (1 - f) / 2) * wide * 1.5, y, jolt(f * 13 + c) * .1, wide * 1.6, .022, .62, {turn:jolt(c * 17 + f) * .4, mark:3}));
      }
      // The cards that have already come down.
      for (let c = 0; c < Math.round(max(0, loose - .3) * 9); c++) parts.push(put(`${key}f${c}`, 'box', x + sin(c * 2.4 + i) * .56, .19 + c * .012, .55 + cos(c * 1.7) * .26, .3, .02, .46, {turn:c * 1.3 + i, mark:3, tone:.85}));
      labels.push({at:[x, y + .12, 0], text:' ' + short(sheet.name, 20), value:String(sheet.fragility), gold:poor});
    });
    return {parts, labels, tip:.24, caption:`The ${n} most fragile workbooks as houses of cards. The number on each is its fragility out of 100.`};
  },

  // Zombie Projects: a stone for each project to stop, an open grave for each to change, and a living one for each to keep.
  graves(r) {
    const list = r.ranked.slice(0, 8), n = list.length, rows = n > 4 ? 2 : 1, per = Math.ceil(n / rows), step = 1.4, wide = per * step, parts = [], labels = [], deep = rows * 1.7;
    parts.push(put('lawn', 'box', 0, 0, 0, wide + 1, .1, deep + 1, {mark:1, tone:.72}));
    for (let i = 0; i <= per * 5; i++) { const x = -wide / 2 - .4 + i * (wide + .8) / (per * 5); parts.push(put('rail' + i, 'can', x, .1, -deep / 2 - .38, .035, .62, .035), put('spike' + i, 'cone', x, .72, -deep / 2 - .38, .07, .12, .07)); }
    for (const y of [.26, .58]) parts.push(put('bar' + y, 'box', 0, y, -deep / 2 - .38, wide + .84, .035, .035));
    for (const s of [-1, 1]) { const x = s * (wide / 2 + .3); parts.push(put('trunk' + s, 'can', x, .1, -deep / 2 + .06, .1, 1.1, .1, {lean:s * .1})); for (let b = 0; b < 4; b++) parts.push(put(`bough${s}${b}`, 'cone', x + s * .1, .72 + b * .15, -deep / 2 + .06, .06, .5, .06, {lean:(b % 2 ? 1 : -1) * (.8 - b * .1), turn:b * 1.4})); }
    list.forEach((p, i) => {
      const k = Math.floor(i / per), inRow = k ? n - per : min(per, n), x = (i % per - (inRow - 1) / 2) * step, z = (rows > 1 ? .85 : .1) - k * 1.7, key = 'g' + i, kill = p.recommendation === 'KILL', turn = p.recommendation === 'PIVOT';
      if (kill) parts.push(put(key + 'mound', 'ball', x, -.06, z + .34, .72, .34, 1, {mark:1}), put(key + 'foot', 'box', x, .1, z - .3, .74, .1, .3), put(key, 'box', x, .2, z - .3, .6, .56, .15, {mark:1}), put(key + 'round', 'can', x, .46, z - .3, .6, .15, .6, {tilt:flat}), put(key + 'hand', 'can', x + .12, .2, z + .3, .08, .34, .08, {gold:1, lean:.2}), put(key + 'fist', 'ball', x + .19, .5, z + .3, .15, .15, .13, {gold:1}));
      else if (turn) {
        for (const [q, dx, dz, w, d] of [[0, -.36, .1, .1, 1], [1, .36, .1, .1, 1], [2, 0, -.4, .82, .1], [3, 0, .6, .82, .1]]) parts.push(put(key + 'kerb' + q, 'box', x + dx, .1, z + dz, w, .12, d, {mark:1}));
        parts.push(put(key + 'pit', 'box', x, .1, z + .1, .62, .02, .9, {tone:.2}), put(key, 'person', x, .02, z + .1, .27, .72, .23), put(key + 'spade', 'can', x + .5, .1, z + .2, .035, .7, .035, {lean:-.2}), put(key + 'heap', 'cone', x - .56, .1, z + .3, .4, .26, .4, {mark:1}));
      } else parts.push(put(key + 'plinth', 'can', x, .1, z, .66, .14, .66, {mark:2}), put(key, 'person', x, .24, z, .32, .9, .27), put(key + 'pole', 'can', x + .27, .24, z, .03, 1.1, .03), put(key + 'flag', 'box', x + .42, 1.1, z, .3, .2, .02));
      labels.push({at:k ? [x, 1.32, z - .3] : [x, .1, z + .8], foot:!k, text:' ' + short(p.name, 18), value:`${p.score} ${p.recommendation.toLowerCase()}`, gold:kill});
    });
    return {parts, labels, tip:.36, caption:`${n} projects in a churchyard. ${r.killList.length} have a gravestone, ${r.pivotList.length} stand in an open grave and the rest are on their feet.`};
  },

  // Lighthouse Kit: every signal that is ready lays one course of the tower, and the tenth lights the lamp.
  lighthouse({done}) {
    const parts = [], labels = [], rise = .3, base = .62, wide = i => 1.16 - i * .052, top = base + 10 * rise, lit = done >= 10;
    parts.push(put('sea', 'can', 0, 0, 0, 5.2, .05, 3.7, {mark:2, tone:.6}));
    for (const [i, x, z, w, h, d, t] of [[0, 0, 0, 2.7, .5, 2, 0], [1, .2, .1, 2.1, .62, 1.6, .2], [2, -1.2, .3, 1, .3, .9, .5], [3, 1.25, .5, .9, .26, .8, -.4], [4, .5, 1.05, .8, .2, .6, .3], [5, -.6, 1.1, .6, .16, .5, .9]]) parts.push(put('rock' + i, 'box', x, 0, z, w, h, d, {turn:t, mark:1, tone:.82}));
    parts.push(put('cottage', 'box', 1.02, .5, -.1, .66, .4, .6, {mark:4}), put('cottageroof', 'roof', 1.02, .9, -.1, .78, .28, .7, {mark:1}), put('chimney', 'box', 1.2, 1.04, -.1, .1, .26, .1));
    for (let i = 0; i < done; i++) parts.push(put('ring' + i, 'can', 0, base + i * rise, 0, wide(i), rise * .97, wide(i), {mark:1, tone:i % 2 ? .66 : 1}), put('lip' + i, 'can', 0, base + (i + 1) * rise - .035, 0, wide(i) + .04, .035, wide(i) + .04, {gold:i === done - 1 && !lit ? 1 : 0}));
    if (done) parts.push(put('door', 'box', 0, base, wide(0) / 2 - .02, .26, .4, .08, {mark:3}));
    if (!lit) {
      // The scaffold shows how much is still to build.
      for (const [k, x, z] of [[0, -.74, -.74], [1, .74, -.74], [2, -.74, .74], [3, .74, .74]]) parts.push(put('pole' + k, 'can', x, .45, z, .045, top - .3, .045, {tone:.9}));
      for (let i = 2; i <= 10; i += 2) for (const [k, x, z, w, d] of [[0, 0, -.74, 1.5, .035], [1, 0, .74, 1.5, .035], [2, -.74, 0, .035, 1.5], [3, .74, 0, .035, 1.5]]) parts.push(put(`brace${i}${k}`, 'box', x, base + i * rise, z, w, .035, d, {tone:.8}));
      parts.push(put('mason', 'person', 0, base + done * rise, 0, .2, .5, .17, {gold:1}));
    } else {
      parts.push(put('gallery', 'can', 0, top, 0, .94, .09, .94, {mark:2}), put('lamp', 'can', 0, top + .09, 0, .5, .46, .5, {gold:1, mark:2}), put('hood', 'cone', 0, top + .55, 0, .7, .34, .7, {mark:2}), put('finial', 'ball', 0, top + .84, 0, .12, .12, .12, {gold:1}));
      for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; parts.push(put('stay' + k, 'can', cos(a) * .42, top + .09, sin(a) * .42, .025, .24, .025)); }
      for (const s of [-1, 1]) for (let k = 0; k < 6; k++) parts.push(put(`beam${s}${k}`, 'box', s * (.62 + k * .35), top + .3 - k * .028, 0, .24, .05 + k * .055, .05 + k * .055, {gold:1}));
    }
    // A boat that finds its way once the lamp is lit.
    parts.push(put('hull', 'box', -1.78, .05, .8, .7, .16, .26, {turn:.35, mark:3}), put('boatmast', 'can', -1.78, .2, .8, .035, .8, .035), put('sail', 'cone', -1.7, .3, .82, .44, .62, .05, {turn:.35, gold:lit ? 1 : 0}));
    labels.push({at:[0, (lit ? top + .96 : base + done * rise + .56), 0], value:`${done} of 10`, text:' signals ready', gold:done >= 8});
    if (!lit) labels.push({at:[.74, base + 8 * rise, .74], text:'8 Alpha only'}, {at:[-.74, top + .1, -.74], text:'10 Production funding'});
    return {parts, labels, tip:.2, caption:`A lighthouse with ${done} of its 10 courses built${lit ? ' and the lamp lit' : ''}.`};
  },

  // HIPPO Index: a seesaw for each decision, with the highest-paid opinion at one end and the evidence at the other.
  seesaws(r) {
    const list = r.analyzed.slice(0, 6), n = list.length, rows = n > 3 ? 2 : 1, per = Math.ceil(n / rows), step = 2.5, wide = per * step, parts = [], labels = [], arm = .92;
    parts.push(put('ground', 'box', 0, 0, 0, wide + .5, .06, rows * 1.7 + .5, {mark:5, tone:.75}));
    list.forEach((d, i) => {
      const k = Math.floor(i / per), inRow = k ? n - per : min(per, n), x = (i % per - (inRow - 1) / 2) * step, z = (rows - 1) * .85 - k * 1.7, key = 'h' + i, a = (d.score - 50) / 50 * .3, y = .56, heavy = d.score >= 50;
      const spot = (along, up) => [x + cos(a) * along - sin(a) * up, y + .07 + sin(a) * along + cos(a) * up], set = (id, kind, along, up, dz, w, h, dd, more) => { const [px, py] = spot(along, up); parts.push(put(key + id, kind, px, py, z + dz, w, h, dd, {lean:a, ...more})); };
      parts.push(put(key + 'stand', 'roof', x, .06, z, .5, y - .06, .5, {mark:1}), put(key + 'pin', 'can', x, y - .02, z - .2, .1, .4, .1, {tilt:flat, gold:1}));
      parts.push(put(key, 'box', x, y, z, arm * 2 + .3, .07, .44, {lean:a, mark:3}));
      // The hippo.
      set('body', 'ball', -arm + .06, .1, 0, .62, .42, .42, {gold:heavy ? 1 : 0}); set('head', 'ball', -arm - .28, .22, 0, .3, .28, .3, {gold:heavy ? 1 : 0}); set('snout', 'ball', -arm - .42, .17, 0, .22, .2, .3, {gold:heavy ? 1 : 0});
      for (const [q, dx, dz] of [[0, -.16, -.12], [1, -.16, .12], [2, .2, -.12], [3, .2, .12]]) set('leg' + q, 'can', -arm + .06 + dx, 0, dz, .11, .2, .11, {gold:heavy ? 1 : 0});
      for (const dz of [-.09, .09]) set('ear' + dz, 'ball', -arm - .22, .46, dz, .07, .09, .05);
      // The evidence, in ledgers.
      const books = 1 + round((100 - d.score) / 100 * 6); for (let q = 0; q < books; q++) set('book' + q, 'box', arm - .06 + (q % 2 ? .03 : -.02), q * .088, 0, .4, .078, .34, {mark:3, tone:q % 2 ? .7 : 1, turn:(q % 3 - 1) * .12});
      labels.push({at:k ? [x, 1.36, z] : [x, .06, z + .5], foot:!k, text:' ' + short(d.title, 20), value:d.score + '%', gold:heavy});
    });
    return {parts, labels, tip:.36, caption:`${n} decisions as seesaws. ${list.filter(d => d.score >= 50).length} tip towards seniority and the rest towards evidence.`};
  },

  // Feature Factory: ten parcels leave the works. The gold ones are the part of the score that is about outcomes.
  factory(r) {
    const parts = [], labels = [], good = max(0, min(10, round((100 - r.factoryIndex) / 10))), start = -1.5, end = 2.5, gates = r.axisScores, each = (end - start) / gates.length;
    parts.push(put('works', 'box', -2.7, 0, -.1, 1.5, .98, 1.7, {mark:4}));
    for (let i = 0; i < 3; i++) parts.push(put('saw' + i, 'roof', -3.2 + i * .5, .98, -.1, .5, .32, 1.7, {mark:1}));
    for (const [i, z] of [-.55, .25].entries()) parts.push(put('stack' + i, 'can', -3.2, .98, z, .22, 1.05, .22, {mark:1}), put('puff' + i, 'ball', -3.1, 2.08, z, .3, .2, .3, {tone:.8}), put('puffb' + i, 'ball', -2.88, 2.24, z, .42, .28, .4, {tone:.7}));
    parts.push(put('mouth', 'box', -1.94, .3, .2, .06, .5, .62, {tone:.25}), put('belt', 'box', (start + end) / 2 - .2, .34, .2, end - start + .5, .07, .52, {mark:2}));
    for (let i = 0; i <= 10; i++) { const x = start - .3 + i * (end - start + .3) / 10; parts.push(put('roller' + i, 'can', x, .33, .44, .1, .5, .1, {tilt:-flat}), put('leg' + i, 'box', x, 0, i % 2 ? .4 : 0, .05, .34, .05)); }
    gates.forEach((g, i) => {
      const x = start + (i + .5) * each, key = 'gate' + i;
      for (const z of [-.18, .58]) parts.push(put(key + z, 'can', x, 0, z, .07, 1.12, .07));
      // The bar comes down as the score falls.
      parts.push(put(key, 'box', x, 1.12, .2, .16, .12, .92, {mark:1}), put(key + 'bar', 'box', x, .5 + g.score / 5 * .5, .2, .05, .1, .74, {gold:g.isLow ? 1 : 0}), put(key + 'lamp', 'ball', x, 1.24, .2, .15, .15, .15, {gold:g.isLow ? 0 : 1}));
      labels.push({at:[x, 1.4, .2], text:' ' + short(g.name, 18), value:g.score.toFixed(1), gold:g.isLow});
    });
    for (let i = 0; i < 6; i++) parts.push(put('parcel' + i, 'box', start - .1 + i * .68, .41, .2, .26, .22, .26, {mark:3, turn:(i % 3 - 1) * .1}));
    // Delivered to a customer's door, or left in the yard.
    parts.push(put('home', 'box', 3.3, 0, -.5, .8, .56, .7, {mark:4}), put('homeroof', 'roof', 3.3, .56, -.5, .94, .36, .82, {mark:1}), put('customer', 'person', 3.02, 0, .22, .19, .54, .16, {gold:good > 4 ? 1 : 0}));
    for (let i = 0; i < good; i++) parts.push(put('sent' + i, 'box', 3.36 + (i % 3) * .24, Math.floor(i / 3) * .2, .14 + (i % 2) * .05, .21, .19, .21, {gold:1}));
    for (let i = 0; i < 10 - good; i++) parts.push(put('lost' + i, 'box', 1 + (i % 5) * .32 + (i > 4 ? .15 : 0), i > 4 ? .2 : 0, 1.2 + (i % 2) * .16, .25, .2, .25, {mark:3, turn:i * 1.1, tone:.8, lean:i > 4 ? .2 : 0}));
    parts.push(put('worker', 'person', -.6, 0, 1.02, .19, .54, .16), put('worker2', 'person', .5, 0, -.56, .19, .54, .16));
    labels.push({at:[3.4, .98, -.5], text:' of 100 for outcomes', value:String(100 - r.factoryIndex)});
    return {parts, labels, tip:.36, caption:`A works with four gates over the belt, one for each part of the score. ${good} of 10 parcels are gold, for a score of ${100 - r.factoryIndex} out of 100 on outcomes.`};
  },

  // Utility Risk: twenty customers, and which counter they stand at. The pipe carries the money that comes from plain payments.
  pipe({inputs, score}) {
    const share = key => max(0, min(100, Number(inputs[key]) || 0)), away = round(share('aggregator_share') / 5), daily = round(share('daily_logins') / 5), girth = .1 + share('commodity_share') / 100 * .42, parts = [], labels = [];
    // The bank.
    parts.push(put('step', 'box', -2.3, 0, -.5, 1.9, .14, 1.5, {mark:1}), put('hall', 'box', -2.3, .14, -.72, 1.5, 1, .8, {mark:4}), put('beam', 'box', -2.3, 1.14, -.5, 1.7, .12, 1.3, {mark:1}), put('roof', 'roof', -2.3, 1.26, -.5, 1.8, .42, 1.36, {mark:1}));
    for (let i = 0; i < 5; i++) parts.push(put('column' + i, 'column', -2.98 + i * .34, .14, .02, .17, 1, .17, {mark:6}));
    // The other company's shop, taller as more of the traffic goes through it.
    const shop = .8 + away / 20 * 1.3; parts.push(put('shop', 'box', 2.2, 0, -.6, 1.3, shop, .9, {mark:4}), put('shopsign', 'box', 2.2, shop, -.6, 1.4, .16, 1, {gold:away > 7 ? 1 : 0}));
    for (let i = 0; i < 6; i++) parts.push(put('shade' + i, 'box', 1.65 + i * .22, .66, -.02, .21, .035, .44, {tilt:.3, tone:i % 2 ? .6 : 1}));
    // The pipe between them, on its supports.
    parts.push(put('pipe', 'can', -1.55, .46, -.9, girth, 3.2, girth, {lean:-flat, mark:2, gold:score > 50 ? 1 : 0}));
    for (let i = 0; i < 4; i++) { const x = -1.05 + i * .75; parts.push(put('prop' + i, 'box', x, 0, -.9, .12, .46, .2), put('flange' + i, 'can', x - .05, .46, -.9, girth + .12, .09, girth + .12, {lean:-flat, mark:2})); }
    // The people, in a queue at each counter. Gold ones come every day.
    let here = 0, there = 0;
    for (let i = 0; i < 20; i++) {
      const gone = i >= 20 - away, k = gone ? there++ : here++, x = (gone ? 1.72 : -2.86) + (k % 5) * .27 + (k > 9 ? .1 : 0), z = .42 + Math.floor(k / 5) * .32;
      parts.push(put('person' + i, 'person', x, 0, z, .15, .44, .13, {gold:i < daily ? 1 : 0}));
    }
    labels.push({at:[-2.3, 1.74, -.5], value:100 - share('aggregator_share') + '%', text:' come to you'}, {at:[2.2, shop + .24, -.6], value:share('aggregator_share') + '%', text:' go through others', gold:away > 7}, {at:[0, .56 + girth, -.9], value:share('commodity_share') + '%', text:' plain payments', gold:score > 50}, {at:[-2.3, 0, 1.6], foot:true, value:share('daily_logins') + '%', text:' log in daily'});
    return {parts, labels, tip:.3, caption:`A bank and another company's shop joined by a pipe. ${20 - away} of 20 customers stand at the bank and ${away} at the shop.`};
  }
};

export async function draw(host, name, result) {
  if (!await pressReady()) { host.hidden = true; return; }
  host.hidden = false;
  let model = stages.get(host);
  if (!model) stages.set(host, model = stage(host, {yaw:({melons:-.22, factory:-.14, pipe:-.18, seesaws:-.2})[name] ?? -.32, room:[.475, .95, .09]}));
  model.show(builders[name](result));
}
