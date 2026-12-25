// Live models of Book 1 tool results. Each one draws the numbers the tool has worked out,
// and the tables and charts beside it stay the full record.
import {stage, pressReady} from './series-model.js?v=2';
const {PI, sin, cos, atan2, hypot, max, min, round} = Math, stages = new WeakMap(), flat = PI / 2;
const put = (key, kind, x, y, z, w, h, d, more) => ({key, kind, at:[x, y, z], size:[w, h, d], ...more});
// The picture has room for the first few rows only, so its caption says when there are more.
const drawn = (n, all, what) => n < all ? `The first ${n} of ${all} ${what}` : `${n} ${what}`;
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
    return {parts, labels, tip:.36, caption:`${drawn(n, r.ranked.length, 'projects')} in a churchyard. ${list.filter(p => p.recommendation === 'KILL').length} have a gravestone, ${list.filter(p => p.recommendation === 'PIVOT').length} stand in an open grave and the rest are on their feet.`};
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
    return {parts, labels, tip:.36, caption:`${drawn(n, r.analyzed.length, 'decisions')} as seesaws. ${list.filter(d => d.score >= 50).length} tip towards seniority and the rest towards evidence.`};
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
  },

  // Water-Scrum-Fall: a staircase of pools. Each pool is as long as its wait, and the gold one is the sprint.
  terraces({up, down, sprintDays, totalDays, bottlenecks}) {
    const days = gate => max(0, Number(gate.days) || 0) / (gate.embedded ? 2 : 1), pools = [...up.map(gate => ({...gate, days:days(gate)})), {name:'The sprint', days:sprintDays, sprint:true}, ...down.map(gate => ({...gate, days:days(gate)}))].filter(p => p.days > 0);
    const parts = [], labels = [], long = 7.2, n = pools.length, drop = min(.24, 1.6 / n), slow = new Set(bottlenecks.map(b => b.name)); let x = -long / 2;
    pools.forEach((p, i) => {
      const w = p.days / totalDays * long, mid = x + w / 2, y = .3 + (n - 1 - i) * drop, key = 't' + i, gold = p.sprint ? 1 : 0;
      parts.push(put(key, 'box', mid, 0, 0, w, y, 1.5, {mark:4, tone:.94}), put(key + 'water', 'box', mid, y, 0, w * .98, .03, 1.24, {mark:2, tone:.6}));
      for (const z of [-.7, .7]) parts.push(put(key + 'wall' + z, 'box', mid, y, z, w, .12, .12, {gold, mark:1}));
      // The fall into the next pool, and the gate that holds the water back. One with its expert in the squad stands open.
      if (i < n - 1) parts.push(put(key + 'fall', 'box', x + w + .015, y - drop, 0, .05, drop + .02, 1.16, {mark:2, tone:.75}));
      for (const z of [-.7, .7]) parts.push(put(key + 'post' + z, 'can', x + w - .05, y, z, .09, .62, .09));
      parts.push(put(key + 'beam', 'box', x + w - .05, y + .62, 0, .1, .08, 1.56, {mark:1}), put(key + 'gate', 'box', x + w - .05, y + (p.embedded || p.sprint ? .34 : .04), 0, .05, .3, 1.24, {mark:3}), put(key + 'wheel', 'can', x + w - .05, y + .7, .1, .2, .05, .2, {gold}));
      if (p.sprint) {
        // The squad, in the only boat that is moving.
        parts.push(put('hull', 'box', mid, y + .02, .1, min(w * .7, .8), .14, .3, {mark:3, gold:1}));
        for (let k = 0; k < 3; k++) parts.push(put('crew' + k, 'person', mid + (k - 1) * min(w * .2, .22), y + .1, .1, .15, .42, .13, {gold:1}));
      } else if (w > .5) parts.push(put(key + 'clerk', 'person', mid, y + .1, -.7, .15, .44, .13));
      if (p.sprint || slow.has(p.name)) labels.push({at:[mid, y + (p.sprint ? .62 : .72), p.sprint ? .1 : -.4], text:' ' + short(p.name, 28), value:p.days + 'd', gold:p.sprint});
      x += w;
    });
    parts.push(put('sea', 'box', long / 2 + .5, 0, 0, 1, .08, 1.9, {mark:2, tone:.6}), put('customer', 'person', long / 2 + .72, .08, .4, .22, .66, .19), put('quay', 'box', long / 2 + .72, 0, .4, .5, .1, .5, {mark:1}));
    return {parts, labels, tip:.54, caption:`A water staircase ${totalDays} days long. The gold pool is the ${sprintDays} days of sprint, and every other pool is a wait.`};
  },

  // Experience Gap: each customer stands on your score, beside a tower as tall as the benchmark. The gold storeys are missing.
  towers(r) {
    const list = r.analyzed.slice(0, 10), n = list.length, rows = n > 5 ? 2 : 1, per = Math.ceil(n / rows), step = 1.7, unit = .15, parts = [], labels = [], wide = per * step;
    list.forEach((t, i) => {
      const k = Math.floor(i / per), inRow = k ? n - per : min(per, n), x = (i % per - (inRow - 1) / 2) * step, z = (rows - 1) * .95 - k * 1.9, key = 'e' + i, w = .36 + t.impactWeight * .09, near = x - .34, far = x + .3;
      parts.push(put(key + 'plot', 'box', x, 0, z, 1.42, .06, 1, {mark:5, tone:.8}));
      for (let s = 0; s < t.benchmark; s++) { const lost = s >= t.score; parts.push(put(`${key}b${s}`, 'box', far, .06 + s * unit, z, w, unit * .9, w, {mark:4, gold:lost ? 1 : 0})); }
      const top = .06 + t.benchmark * unit; parts.push(put(key + 'eave', 'box', far, top, z, w + .1, .05, w + .1, {mark:1}), put(key + 'roof', 'cone', far, top + .05, z, w + .06, .24, w + .06, {mark:1}), put(key + 'pole', 'can', far, top + .27, z, .025, .24, .025), put(key + 'flag', 'box', far + .08, top + .4, z, .15, .1, .02));
      for (let s = 0; s < t.score; s++) parts.push(put(`${key}a${s}`, 'box', near, .06 + s * unit, z, w * .9, unit * .9, w * .9, {mark:1, turn:(s % 3 - 1) * .05}));
      const floor = .06 + t.score * unit; parts.push(put(key, 'person', near, floor, z, .22, .62, .19));
      // The ladder is still too short.
      for (const s of [-.07, .07]) parts.push(put(key + 'rail' + s, 'box', x - .02, .06, z + .42 + s, .03, floor + .12, .03, {lean:-.12}));
      for (let s = 1; s < floor / .16; s++) parts.push(put(key + 'rung' + s, 'box', x - .02 + s * .16 * .12, .06 + s * .16, z + .42, .025, .025, .15));
      labels.push({at:k ? [x, top + .56, z] : [x, .04, z + .62], foot:!k, text:' ' + t.name, value:`${t.score} of ${t.benchmark}`, gold:t.weightedGap > 5});
    });
    parts.unshift(put('square', 'box', 0, 0, 0, wide + .3, .03, rows * 1.9 + .2, {mark:5, tone:.65}));
    return {parts, labels, tip:.36, caption:`${drawn(n, r.analyzed.length, 'pairs of towers')}. Each customer stands on your score, and the gold storeys next to them are the gap to the benchmark.`};
  },

  // Margin Erosion: a stack of coins for each product on the shore. The gold ones are at risk today and the loose ones within the forecast.
  coast(r) {
    const list = r.analyzed.slice(0, 7), n = list.length, step = 1.18, wide = n * step, most = max(...list.map(p => p.revenue), 1), coin = .09, parts = [], labels = [];
    parts.push(put('sand', 'box', 0, 0, -.5, wide + .5, .16, 1.9, {mark:5, tone:.88}), put('sea', 'box', 0, 0, 1.3, wide + .5, .06, 1.9, {mark:2, tone:.55}));
    for (let i = 0; i < n * 3; i++) parts.push(put('foam' + i, 'ball', -wide / 2 + (i + .5) * wide / (n * 3), .02, .5 + .09 * sin(i * 2.1), .44, .13, .2, {tone:.95}));
    for (let i = 0; i < 7; i++) parts.push(put('wave' + i, 'roof', -wide / 2 + (i + .5) * wide / 7, .05, 1.05 + (i * 5 % 3) * .4, .7, .09, .14, {mark:2, tone:.72}));
    list.forEach((p, i) => {
      const x = (i - (n - 1) / 2) * step, key = 'c' + i, coins = max(2, round(p.revenue / most * 24)), now = round(coins * p.currentPenetration / 100), later = max(now, round(coins * p.projectedPenetration / 100));
      parts.push(put(key + 'plinth', 'box', x, .16, -.4, .9, .1, .9, {mark:1}));
      for (let c = 0; c < coins; c++) {
        const down = coins - c, gold = down <= now, loose = down <= later;
        parts.push(put(key + 'n' + c, 'can', x + (loose ? sin(c * 2.3) * .07 : 0), .26 + c * coin, -.4 + (loose ? .05 + (c % 3) * .035 : 0), .66, coin * .84, .66, {mark:2, gold:gold ? 1 : 0, tone:loose && !gold ? .74 : 1}));
      }
      // Coins the water already has.
      for (let c = 0; c < min(5, now); c++) parts.push(put(key + 'w' + c, 'can', x + sin(c * 2.6 + i) * .3, .05, .78 + (c % 3) * .24, .34, .05, .34, {gold:1, mark:2, lean:.16 * cos(c * 2)}));
      labels.push({at:[x, .36 + coins * coin, -.4], text:' ' + short(p.name, 14), value:`$${p.projectedRisk}M`, gold:p.projectedPenetration >= 50});
    });
    // The competitor's boat, and the owner on the beach.
    const bx = wide / 2 - .5; parts.push(put('boat', 'box', bx, .06, 1.85, .82, .18, .32, {mark:3}), put('boatmast', 'can', bx, .22, 1.85, .035, .95, .035), put('sail', 'cone', bx + .1, .34, 1.87, .5, .74, .05), put('sailor', 'person', bx - .28, .2, 1.85, .15, .44, .13), put('owner', 'person', -wide / 2 + .06, .16, .12, .22, .66, .19));
    return {parts, labels, tip:.34, caption:`${drawn(n, r.analyzed.length, 'stacks of coins')} on a shore, as tall as their revenue. Each label is the revenue at risk after ${r.years} years, and the gold coins are at risk today.`};
  },

  // Batch Gauge: a train for each feed, stopped where it has got to at the moment the business needs the data.
  trains(r) {
    const list = [...r.analyzed].sort((a, b) => b.latencyRisk - a.latencyRisk).slice(0, 6).sort((a, b) => a.slaTarget / a.batchInterval - b.slaTarget / b.batchInterval), n = list.length, gap = .74, long = 5.2, x0 = -long / 2, parts = [], labels = [];
    parts.push(put('yard', 'box', .2, 0, 0, long + 2.6, .05, n * gap + .5, {mark:5, tone:.75}));
    for (let i = 0; i < 24; i++) parts.push(put('sleeper' + i, 'box', x0 - .3 + i * (long + .4) / 23, .05, 0, .08, .03, n * gap, {tone:.6, mark:3}));
    list.forEach((f, i) => {
      const z = ((n - 1) / 2 - i) * gap, key = 'f' + i, far = min(1, f.slaTarget / f.batchInterval), late = far < 1, nose = x0 + .35 + far * (long - .35), cars = f.criticality;
      for (const s of [-.1, .1]) parts.push(put(key + 'rail' + s, 'box', 0, .08, z + s, long + .6, .035, .03));
      parts.push(put(key, 'box', nose - .24, .15, z, .42, .16, .24, {gold:late ? 1 : 0, mark:1}), put(key + 'boiler', 'can', nose - .3, .37, z, .19, .32, .19, {lean:-flat, gold:late ? 1 : 0}), put(key + 'cab', 'box', nose - .4, .3, z, .16, .26, .25, {gold:late ? 1 : 0, mark:4}), put(key + 'funnel', 'can', nose - .08, .4, z, .07, .2, .07), put(key + 'steam', 'ball', nose - .14, .62, z, .2, .13, .16, {tone:.85}));
      for (let c = 0; c < cars; c++) { const cx = nose - .68 - c * .38; if (cx < x0 - .62) break; parts.push(put(key + 'car' + c, 'box', cx, .15, z, .33, .2, .23, {mark:3}), put(key + 'load' + c, 'box', cx, .35, z, .26, .09, .17, {tone:.7, mark:2})); }
      // Named on the empty line ahead of it, or over the cars once it is nearly there.
      labels.push({at:[far < .6 ? nose + 1.5 : nose - 1.5, far < .6 ? .1 : .5, z], text:' ' + short(f.name, 20), value:round(far * 100) + '%', gold:late});
    });
    // The platform where the data is due.
    const px = long / 2 + .78, deep = n * gap; parts.push(put('platform', 'box', px, .05, 0, .8, .2, deep, {mark:1}), put('canopy', 'box', px, 1.02, 0, .9, .07, deep, {mark:3}), put('clockpost', 'can', px - .34, .25, deep / 2 - .1, .06, 1.2, .06), put('clock', 'can', px - .34, 1.6, deep / 2 - .14, .38, .08, .38, {tilt:flat, mark:2, gold:1}));
    for (let i = 0; i < 4; i++) parts.push(put('pillar' + i, 'can', px + .28, .25, (i - 1.5) * deep / 4.4, .07, .78, .07)); for (let i = 0; i < 6; i++) parts.push(put('waiting' + i, 'person', px - .16 + (i % 2) * .16, .25, (i - 2.5) * deep / 7, .16, .46, .14));
    return {parts, labels, tip:.6, caption:`${n < r.analyzed.length ? `The ${n} trains most at risk, out of ${r.analyzed.length},` : `${n} trains`} bound for one platform. Each stands as far along the line as its data has got when it is due.`};
  },

  // Resistance Radar: a tug of war. Each person is as tall as their influence, and the knot moves to the stronger side.
  tug(r) {
    const allies = r.stakeholders.filter(s => s.archetype === 'Ally'), others = r.stakeholders.filter(s => s.archetype === 'Neutral'), against = r.stakeholders.filter(s => s.archetype !== 'Ally' && s.archetype !== 'Neutral'), parts = [], labels = [], sum = list => list.reduce((s, a) => s + a.influence, 0);
    const pull = sum(allies) - sum(against), knot = pull / max(1, sum(r.stakeholders)) * .8, gap = .78, reach = side => 1.15 + max(1, side.length) * gap, left = -reach(against), right = reach(allies);
    parts.push(put('field', 'box', (left + right) / 2, 0, 0, right - left + .9, .06, 2.7, {mark:1, tone:.74}), put('line', 'box', 0, .06, .1, .07, .012, 1.7), put('rope', 'box', (left + right) / 2, .5, .1, right - left, .06, .06, {mark:2}), put('knot', 'ball', knot, .44, .1, .24, .22, .24, {gold:1}), put('ribbon', 'box', knot, .16, .12, .1, .3, .03, {gold:1}));
    for (const s of [-1, 1]) parts.push(put('peg' + s, 'can', s * .8, .06, .8, .05, .3, .05), put('pegflag' + s, 'box', s * .8 + .09, .24, .8, .17, .11, .02, {gold:s > 0 ? 1 : 0}));
    for (const [side, s] of [[against, -1], [allies, 1]]) {
      side.forEach((a, i) => {
        const x = s * (1.05 + i * gap), h = .52 + a.influence * .11, key = (s > 0 ? 'ally' : 'against') + i;
        parts.push(put(key, 'person', x, .06, .1 + (i % 2 ? -.13 : .13), h * .34, h, h * .28, {lean:-s * .3, gold:s > 0 ? 1 : 0}), put(key + 'heel', 'cone', x - s * .16, .05, .1, .3, .09, .24, {tone:.8}));
        labels.push({at:i % 2 ? [x + s * .16, .2 + h, .1] : [x, .02, .5], foot:!(i % 2), text:' ' + short(a.name, 18), value:a.archetype === 'Ally' ? 'Ally' : a.archetype, gold:s > 0});
      });
      // With nobody on a side, the rope is made fast to a post.
      if (!side.length) parts.push(put('post' + s, 'can', s * 1.6, .06, .1, .24, .72, .24, {mark:3}), put('postcap' + s, 'can', s * 1.6, .78, .1, .32, .07, .32));
    }
    others.forEach((a, i) => { const x = (i - (others.length - 1) / 2) * .72, h = .5 + a.influence * .1; parts.push(put('watch' + i, 'person', x, .16, -.98, h * .34, h, h * .28, {tone:.86})); labels.push({at:[x, .26 + h, -.98], text:' ' + short(a.name, 18), value:'Neutral'}); });
    if (others.length) parts.push(put('bench', 'box', 0, .06, -.98, others.length * .72 + .3, .1, .46, {mark:3}));
    parts.push(put('judge', 'person', 0, .06, -.42, .2, .6, .17), put('judgearm', 'box', .13, .5, -.42, .2, .035, .035, {lean:.5}));
    // The line stays where it is and the longer side reaches further, so the picture is centred on the field.
    for (const thing of [...parts, ...labels]) thing.at[0] -= (left + right) / 2;
    return {parts, labels, tip:.36, caption:`A tug of war: ${against.length} pulling against the change, ${allies.length} ${allies.length === 1 ? 'ally' : 'allies'} in gold pulling for it, and ${others.length} watching.`};
  },

  // Geology Scanner: the systems as layers of rock, each as thick as it is old, with one request on its way down through them.
  strata(r) {
    const list = r.stack, n = list.length, oldest = max(...list.map(l => l.age), 1), parts = [], labels = [], wide = 3.1, deep = 2, shaft = .92; let y = .08;
    parts.push(put('floor', 'box', 0, 0, 0, wide + .9, .08, deep + .9, {mark:5, tone:.65}));
    list.forEach((l, i) => {
      const h = .2 + l.age / oldest * .52, key = 'l' + i, w = wide - i * .1, d = deep - i * .07, hop = r.hops[i], worst = hop && r.worstHop && hop.from === r.worstHop.from && hop.to === r.worstHop.to;
      parts.push(put(key, 'box', 0, y, 0, w, h, d, {mark:[4, 1, 3, 2, 5][i % 5], tone:.62 + i / n * .4, turn:((i * 7) % 5 - 2) * .022}));
      // Old equipment still in the rock.
      for (let k = 0; k < 4; k++) parts.push(put(`${key}f${k}`, k % 2 ? 'can' : 'box', -w / 2 + .3 + k * w / 4.4, y + h * .3, d / 2 + .01, .2, min(.22, h * .5), .07, {tone:.5, mark:2}));
      parts.push(put(key + 'pipe', 'can', shaft, y, d / 2 + .1, .15, h, .15, {mark:2}));
      labels.push({at:[i % 2 ? w / 2 : -w / 2, y + h * .5, d / 2], text:' ' + short(l.name, 22), value:l.age + ' yrs'});
      y += h;
      if (hop) {
        // The joint between two layers. The worst one is gold and has worked loose.
        parts.push(put(key + 'seam', 'box', 0, y, 0, w - .06, .07, d - .06, {gold:worst ? 1 : 0, tone:.4}), put(key + 'joint', 'can', shaft, y - .05, d / 2 + .1, .3, .17, .3, {gold:worst ? 1 : 0, mark:2, lean:worst ? .16 : 0}));
        if (worst) labels.push({at:[shaft, y + .1, d / 2 + .2], text:' worst joint', value:hop.totalMs + 'ms', gold:true});
        y += .07;
      }
    });
    parts.push(put('mouth', 'can', shaft, y, .82, .34, .12, .34, {mark:2}), put('request', 'ball', shaft, y + .16, .82, .18, .18, .18, {gold:1}), put('branch', 'box', -.62, y, -.1, 1, .5, .7, {mark:4}), put('roof', 'roof', -.62, y + .5, -.1, 1.14, .34, .84, {mark:1}), put('door', 'box', -.62, y, .27, .2, .32, .04, {mark:3}), put('customer', 'person', .3, y, .4, .19, .56, .16));
    for (const s of [-1, 1]) parts.push(put('derrick' + s, 'can', shaft + s * .24, y, .5, .045, .9, .045, {lean:s * .2})); parts.push(put('derricktop', 'box', shaft, y + .86, .5, .24, .06, .16));
    for (let i = 0; i < 3; i++) parts.push(put('tree' + i, 'cone', -1.32 + i * .16, y, .5 - i * .42, .24, .5 + i * .06, .24, {mark:1}));
    return {parts, labels, tip:.24, caption:`${n} systems as layers of rock, the oldest being the thickest. A request takes ${r.totalLatency} milliseconds to pass through all of them.`};
  },

  // Vendor Pyramid: every supplier stands on the step it has earned, with its yearly spend stacked beside it.
  pyramid(r) {
    const steps = [5.4, 4.1, 2.8, 1.5], rise = .52, parts = [], labels = [], most = max(...r.vendorResults.map(v => v.annualSpend), 1), names = ['Commodity', 'Preferred', 'Strategic', 'Co-Creator'];
    parts.push(put('sand', 'box', 0, 0, 0, 6.3, .05, 5, {mark:5, tone:.65}));
    steps.forEach((w, i) => {
      const y = .05 + i * rise, d = w * .78; parts.push(put('step' + i, 'box', 0, y, 0, w, rise, d, {mark:4, tone:.8 + i * .06}), put('edge' + i, 'box', 0, y + rise - .05, 0, w + .07, .05, d + .07, {gold:i === 3 ? 1 : 0}));
      for (let k = 0; k < 4; k++) parts.push(put(`stair${i}${k}`, 'box', 0, y, d / 2 + .3 - k * .075, .5, rise * (k + 1) / 4, .075, {mark:3}));
    });
    for (let level = 1; level <= 4; level++) {
      const here = r.vendorResults.filter(v => v.levelNum === level), w = steps[level - 1], y = .05 + level * rise, z = level === 4 ? 0 : (w + steps[level]) * .78 / 4 + .02;
      here.forEach((v, i) => {
        // On both sides of the stair, from the corners inwards.
        const x = level === 4 ? (i - (here.length - 1) / 2) * min(.6, w / here.length) : (i % 2 ? 1 : -1) * w * (.4 - Math.floor(i / 2) * .5 / max(2, here.length)), key = 'v' + v.name, coins = v.annualSpend ? max(1, round(v.annualSpend / most * 9)) : 0;
        parts.push(put(key, 'person', x, y, z, .23, .66, .2, {gold:level === 4 ? 1 : 0}));
        for (let c = 0; c < coins; c++) parts.push(put(key + 'c' + c, 'can', x + .27, y + c * .062, z + .02, .21, .054, .21, {mark:2, gold:level === 4 ? 1 : 0, tone:c % 2 ? .75 : 1}));
        labels.push({at:level === 4 ? [x, y + .74, z] : [x, y - .06, z + .3], foot:level < 4, text:' ' + short(v.name, 18), value:names[level - 1], gold:level === 4});
      });
    }
    return {parts, labels, tip:.36, caption:`A pyramid of four steps with ${r.totalVendors} suppliers on it. The coins beside each one are its yearly spend.`};
  },

  // ESG Evidence Chain: each claim hangs from five links, as thick as the evidence. A missing link has dropped it.
  chains(r) {
    const list = r.evaluated.slice(0, 9), n = list.length, step = .82, wide = n * step, top = 2.75, tall = .34, dims = ['sourceMaturity', 'lineage', 'assurance', 'automation', 'recompute'], weak = new Set(r.weakest.map(k => k.name)), parts = [], labels = [];
    parts.push(put('floor', 'box', 0, 0, 0, wide + .9, .07, 1.9, {mark:5, tone:.7}), put('beam', 'box', 0, top, 0, wide + .5, .2, .3, {mark:1}), put('beamcap', 'box', 0, top + .2, 0, wide + .6, .05, .4));
    for (const s of [-1, 1]) for (const z of [-1, 1]) parts.push(put(`leg${s}${z}`, 'box', s * (wide / 2 + .22), .07, z * .36, .13, top + .02, .13, {mark:1, tilt:-z * .1}));
    list.forEach((k, i) => {
      const x = (i - (n - 1) / 2) * step, key = 'k' + i, level = dims.map(d => max(0, min(3, parseInt(k[d]) || 0))), gone = level.indexOf(0), sound = k.score >= 75;
      level.forEach((v, j) => {
        if (gone >= 0 && j >= gone) return;
        const y = top - (j + 1) * tall * .82, t = .025 + v * .022, w = .2, flip = j % 2; // One frame faces you, the next is turned a quarter.
        for (const s of [-1, 1]) { const off = s * (w - t) / 2; parts.push(put(`${key}l${j}${s}`, 'box', x + (flip ? 0 : off), y, flip ? off : 0, t, tall, t)); }
        for (const s of [0, 1]) parts.push(put(`${key}e${j}${s}`, 'box', x, y + s * (tall - t), 0, flip ? t : w, t, flip ? w : t));
      });
      const fallen = gone >= 0, y = fallen ? .07 : top - 5 * tall * .82 - .46, bulk = .52;
      parts.push(put(key, 'can', x, y, fallen ? .3 : 0, bulk, .4, bulk, {mark:2, gold:fallen ? 1 : 0, tone:sound ? 1 : .82, lean:fallen ? .3 : 0, turn:i}), put(key + 'neck', 'can', x - (fallen ? .12 : 0), y + .4, fallen ? .3 : 0, .16, .08, .16, {gold:fallen ? 1 : 0, lean:fallen ? .3 : 0}));
      if (fallen) for (let j = 0; j < 5 - gone; j++) parts.push(put(`${key}d${j}`, 'box', x + sin(j * 2.2 + i) * .26, .07, .74 + (j % 2) * .1, .2, .04, .1, {turn:j * 1.3 + i, tone:.8}));
      labels.push(fallen ? {at:[x, .02, .7 + (i % 2) * .2], foot:true, text:weak.has(k.name) ? ' ' + short(k.name, 25) : '', value:String(k.score), gold:true} : {at:[x, top + .28, 0], text:weak.has(k.name) ? ' ' + short(k.name, 20) : '', value:String(k.score)});
    });
    parts.push(put('auditor', 'person', wide / 2 + .1, .07, .78, .22, .68, .19), put('board', 'box', wide / 2 - .04, .4, .88, .14, .18, .02, {mark:3}));
    return {parts, labels, tip:.18, caption:`${drawn(n, r.evaluated.length, 'claims')}, each hanging from five links of evidence. ${list.filter(k => dims.some(d => !(parseInt(k[d]) > 0))).length} have a missing link and are on the floor.`};
  },

  // Cloud Bill Shock: the bill as a tank under the cloud, with a leak for each saving that nobody has made.
  leaks(r) {
    const list = r.leakTable, n = list.length, step = 1.12, wide = max(3, n * step), parts = [], labels = [], most = max(...list.map(l => l.savings), 1), y = 1.5;
    parts.push(put('floor', 'box', 0, 0, .3, wide + .9, .06, 2.7, {mark:5, tone:.7}), put('tank', 'box', 0, y, 0, wide + .3, .74, 1.1, {mark:4}), put('rim', 'box', 0, y + .74, 0, wide + .4, .07, 1.2, {mark:1}), put('water', 'box', 0, y + .8, 0, wide + .16, .03, .96, {mark:2, tone:.6}));
    for (const s of [-1, 0, 1]) for (const z of [-.42, .42]) parts.push(put(`leg${s}${z}`, 'can', s * wide / 2, .06, z, .11, y - .06, .11)); for (const z of [-.42, .42]) parts.push(put('brace' + z, 'box', 0, .7, z, wide, .05, .05));
    // The cloud, and the rain that fills the tank.
    for (let i = 0; i < 11; i++) { const a = i / 11 * PI * 2; parts.push(put('cloud' + i, 'ball', cos(a) * wide * .3, 3.02 + (i * 5 % 4) * .07, sin(a) * .34, 1.02 + (i % 3) * .2, .58 + (i % 4) * .09, .8, {tone:.95})); }
    for (let i = 0; i < 18; i++) parts.push(put('rain' + i, 'box', (i / 17 - .5) * wide * .76, 2.4 + (i * 7 % 5) * .1, ((i * 3) % 5 - 2) * .14, .025, .2, .025));
    list.forEach((l, i) => {
      const x = (i - (n - 1) / 2) * step, key = 'q' + i, part = l.savings / most, coins = max(1, round(part * 9)), girth = .04 + part * .12;
      parts.push(put(key + 'tap', 'can', x, y + .12, .5, .2, .26, .2, {tilt:flat, mark:2}), put(key + 'lip', 'box', x, y + .02, .78, .18, .12, .14), put(key, 'box', x, .1, .8, girth, y - .06, girth * .7, {gold:1}));
      parts.push(put(key + 'dish', 'can', x, .06, .86, .76, .08, .76, {mark:2})); for (let c = 0; c < coins; c++) parts.push(put(key + 'c' + c, 'can', x + sin(c * 2.4) * .16, .14 + Math.floor(c / 3) * .07, .9 + cos(c * 2.4) * .16, .27, .06, .27, {gold:1, mark:2}));
      labels.push({at:[x, .02, 1.72], foot:true, text:' ' + l.lever.replace(/ \(.*| review| resource| \/ committed-use/g, ''), value:'$' + (l.savings >= 1000 ? round(l.savings / 1000) + 'K' : l.savings), gold:i === 0});
    });
    labels.push({at:[0, y + .3, .6], text:' a month', value:'$' + round(r.currentMonthly / 1000) + 'K'});
    parts.push(put('keeper', 'person', wide / 2 + .22, .06, 1.02, .22, .66, .19));
    return {parts, labels, tip:.2, caption:n ? `A tank under a cloud with ${n} leaks. Each stream is as thick as the monthly saving the tool estimates.` : 'A tank under a cloud with no leaks.'};
  },

  // Shadow IT Deep: an iceberg for each tool. What the controls cover is above the water and the risk is underneath.
  icebergs(r) {
    const list = r.toolResults, n = list.length, rows = n > 4 ? 2 : 1, per = Math.ceil(n / rows), step = 1.62, wide = max(3.4, per * step), sea = 2.05, deep = rows * 1.15 + .3, parts = [], labels = [];
    parts.push(put('bed', 'box', 0, 0, 0, wide + .5, .1, deep + .3, {mark:5, tone:.65}), put('sea', 'box', 0, sea, 0, wide + .4, .035, deep + .2, {mark:2, tone:.72}));
    for (const s of [-1, 1]) for (const z of [-1, 1]) parts.push(put(`post${s}${z}`, 'can', s * (wide / 2 + .2), .1, z * (deep / 2 + .1), .07, sea + .04, .07));
    for (let i = 0; i < 9; i++) parts.push(put('stone' + i, 'ball', (i / 8 - .5) * wide, .06, (i * 5 % 4 - 1.5) * deep / 5, .3 + (i % 3) * .1, .16, .26, {mark:1, tone:.75}));
    list.forEach((t, i) => {
      const k = Math.floor(i / per), inRow = k ? n - per : min(per, n), x = (i % per - (inRow - 1) / 2) * step, z = rows > 1 ? (k ? -.56 : .56) : 0, key = 'i' + i, up = .22 + t.controlScore / 100 * .75, down = .12 + t.riskScore / 100 * 1.6, hot = t.riskScore >= 55, girth = .5 + t.riskScore / 100 * .5;
      parts.push(put(key, 'cone', x, sea + .03, z, .66, up, .62, {mark:1, turn:i}), put(key + 'peak', 'cone', x + .2, sea + .03, z + .06, .4, up * .62, .4, {mark:1, turn:i * 2.1}), put(key + 'ice', 'box', x - .12, sea + .03, z + .1, .4, .1, .36, {turn:i * .8}));
      // Four blocks, each smaller than the one above it.
      for (let b = 0; b < 4; b++) { const w = girth * (1.12 - b * .24); parts.push(put(`${key}b${b}`, 'box', x + sin(b * 2 + i) * .06, sea - down * (b + 1) / 4, z + cos(b * 1.7 + i) * .05, w, down / 4 * .98, w * .86, {turn:b * .55 + i, mark:1, gold:hot ? 1 : 0, tone:.9 - b * .08})); }
      labels.push({at:[x, sea + .16 + up, z], text:' ' + short(t.name, 18), value:String(t.riskScore), gold:hot});
    });
    // The company's boat, sailing over all of it.
    const bx = wide / 2 - .1, bz = deep / 2 - .06; parts.push(put('hull', 'box', bx, sea + .03, bz, .62, .13, .22, {mark:3}), put('mast', 'can', bx, sea + .14, bz, .03, .62, .03), put('sail', 'cone', bx + .07, sea + .22, bz, .34, .48, .04), put('captain', 'person', bx - .2, sea + .12, bz, .11, .32, .1));
    return {parts, labels, tip:.12, caption:`${n} tools as icebergs. The number is the risk out of 100, and the further the ice goes down the bigger it is.`};
  },

  // Single-View Audit: seven departments sit in every row. The ones on their feet with a lamp hear the news within a day.
  benches(r) {
    const list = [...r.eventScores].sort((a, b) => b.pct24h - a.pct24h), n = list.length, silos = Object.keys(r.hours[list[0].event]), gap = .7, wide = silos.length * gap, parts = [], labels = [];
    parts.push(put('stage', 'box', 0, 0, 1.15, wide + 1.2, .06, 1.7, {mark:5, tone:.7}), put('customer', 'person', 0, .06, 1.35, .27, .82, .23, {gold:1}), put('carpet', 'can', 0, .05, 1.35, .8, .03, .8, {mark:2}));
    list.forEach((e, i) => {
      const y = .12 + i * .3, z = .2 - i * .52, key = 'b' + i, name = e.event.replace(/_/g, ' ');
      parts.push(put(key + 'tier', 'box', 0, 0, z, wide + .7, y, .52, {mark:4, tone:.84}), put(key + 'desk', 'box', 0, y, z + .2, wide + .3, .15, .07, {mark:3}));
      silos.forEach((silo, j) => {
        const x = (j - (silos.length - 1) / 2) * gap, told = r.hours[e.event][silo] <= 24;
        parts.push(put(`${key}p${j}`, 'person', x, y, z - .04, .2, told ? .56 : .3, .17, {gold:told ? 1 : 0, tone:told ? 1 : .6}));
        if (told) parts.push(put(`${key}l${j}`, 'ball', x + .15, y + .15, z + .2, .08, .1, .08, {gold:1}));
      });
      labels.push({at:[(i % 2 ? 1 : -1) * (wide / 2 + .95), y - .12, z], text:' ' + name[0].toUpperCase() + name.slice(1), value:e.pct24h + '%', gold:e.pct24h < 30});
    });
    for (const s of [-1, 1]) parts.push(put('pillar' + s, 'column', s * (wide / 2 + .5), 0, .2 - n * .52, .3, n * .3 + 1.1, .3, {mark:6}));
    return {parts, labels, tip:.42, caption:`A hall with a row for each life event and a seat for each of ${silos.length} departments. Whoever hears within a day is standing, in gold.`};
  },

  // Immune Response: a length of wall for each competitor, as high as your capability, and the siege tower they bring to it.
  siege(r) {
    const list = r.mapped, n = list.length, step = 1.42, wide = n * step, unit = .19, parts = [], labels = [];
    parts.push(put('ground', 'box', 0, 0, .3, wide + .8, .06, 3.6, {mark:1, tone:.7}), put('moat', 'box', 0, .06, .36, wide + .8, .02, .44, {mark:2, tone:.5}));
    list.forEach((c, i) => {
      const x = (i - (n - 1) / 2) * step, key = 'w' + i, wall = .06 + c.capability * unit, tower = c.threatLevel * unit, over = c.threatLevel > c.capability, z = over ? .86 : 1.3;
      parts.push(put(key, 'box', x, .06, -.32, step, c.capability * unit, .52, {mark:4}), put(key + 'walk', 'box', x, wall, -.32, step, .05, .6));
      for (let k = 0; k < 5; k++) parts.push(put(`${key}m${k}`, 'box', x + (k - 2) * step / 5, wall + .05, -.08, step / 5 * .56, .13, .1, {mark:4}));
      parts.push(put(key + 'guard', 'person', x - .3, wall + .05, -.34, .17, .46, .15), put(key + 'guard2', 'person', x + .34, wall + .05, -.4, .16, .43, .14));
      // The revenue behind the wall that this competitor is after.
      const coins = max(1, round(c.revenueAtRisk / 5)); for (let q = 0; q < min(14, coins); q++) parts.push(put(`${key}c${q}`, 'can', x + (q % 2) * .26 - .12, .06 + Math.floor(q / 2) * .07, -.98, .24, .06, .24, {gold:1, mark:2}));
      // The siege tower, on wheels, with its bridge down once it is the taller of the two.
      const g = over ? 1 : 0; for (let f = 0; f < c.threatLevel; f++) parts.push(put(`${key}t${f}`, 'box', x, .16 + f * unit, z, .52 - f * .012, unit * .92, .5 - f * .012, {mark:3, gold:g}));
      for (const [q, dx, dz] of [[0, -.28, .16], [1, .28, .16], [2, -.28, -.16], [3, .28, -.16]]) parts.push(put(`${key}r${q}`, 'can', x + dx, .15, z + dz, .2, .06, .2, {tilt:0, lean:flat, mark:2}));
      parts.push(put(key + 'top', 'roof', x, .16 + tower, z, .58, .22, .54, {mark:1}), put(key + 'pole', 'can', x, .36 + tower, z, .025, .32, .025), put(key + 'flag', 'box', x + .11, .56 + tower, z, .2, .11, .02, {gold:g}), put(key + 'raider', 'person', x + .42, .06, z + .3, .16, .46, .14));
      if (over) parts.push(put(key + 'bridge', 'box', x, max(wall + .1, .1 + tower * .9), .4, .36, .045, .62, {mark:3, tilt:.12}));
      labels.push({at:i % 2 ? [x, .78 + tower, z] : [x, .03, z + .66], foot:!(i % 2), text:' ' + short(c.name, 18), value:`${c.threatLevel} against ${c.capability}`, gold:over});
    });
    for (const s of [-1, 1]) { const x = s * (wide / 2 + .22), h = 1.9; parts.push(put('keep' + s, 'can', x, .06, -.32, .72, h, .72, {mark:4}), put('keeptop' + s, 'cone', x, h + .06, -.32, .86, .5, .86, {mark:1}), put('keepflag' + s, 'box', x + .12, h + .6, -.32, .24, .13, .02), put('keeppole' + s, 'can', x, h + .5, -.32, .03, .28, .03)); }
    return {parts, labels, tip:.5, caption:`A city wall with ${n} siege towers in front of it. The wall is as high as your capability and each tower as high as the threat.`};
  },

  // Meeting Tax: everyone round the table, and the cost of the meeting piling up in the middle of it while it runs.
  meeting({people, cost, minutes}) {
    const parts = [], labels = [], worth = [1, 5, 25, 100, 500, 2500].find(v => cost / v <= 120) ?? 1e4, coins = min(150, Math.floor(cost / worth)), rings = [12, 16, 22], outer = people > 28 ? 2 : people > 12 ? 1 : 0;
    parts.push(put('rug', 'can', 0, 0, 0, 4 + outer, .04, 2.9 + outer * .95, {mark:2, tone:.62}), put('foot', 'can', 0, .04, 0, .9, .4, .6, {mark:1}), put('table', 'can', 0, .44, 0, 2.7, .1, 1.6, {mark:3}), put('edge', 'can', 0, .5, 0, 2.76, .025, 1.66));
    let seated = 0;
    rings.forEach((seats, k) => {
      const here = min(seats, people - seated); if (here <= 0) return; const rx = 1.62 + k * .5, rz = 1.08 + k * .46;
      for (let i = 0; i < here; i++) {
        const a = flat + (i + .5 * (k % 2)) / here * PI * 2, x = cos(a) * rx, z = sin(a) * rz, turn = atan2(x, z), key = `m${k}-${i}`;
        parts.push(put(key + 'chair', 'box', x, .04, z, .26, .22, .24, {turn, mark:3, tone:.7}), put(key + 'back', 'box', x + sin(turn) * .13, .24, z + cos(turn) * .13, .26, .32, .04, {turn, mark:3, tone:.7}), put(key, 'person', x, .24, z, .22, .58, .19));
        if (!k) parts.push(put(key + 'paper', 'box', cos(a) * 1.08, .52, sin(a) * .62, .15, .012, .19, {turn, tone:.95}));
      }
      seated += here;
    });
    // Ten coins to a pile, from the middle outwards.
    const spots = [[0, 0], [-.27, .05], [.27, -.04], [-.13, .25], [.14, .26], [-.14, -.25], [.14, -.26], [-.54, .03], [.54, 0], [-.4, .27], [.41, .25], [-.4, -.23], [.41, -.25], [-.8, 0], [.8, 0]];
    for (let i = 0; i < coins; i++) { const [x, z] = spots[Math.floor(i / 10) % spots.length]; parts.push(put('coin' + i, 'can', x + sin(i * 2.7) * .012, .525 + (i % 10) * .062, z + cos(i * 1.9) * .012, .24, .055, .24, {gold:1, mark:2})); }
    // The clock at the end of the room. Its hand goes round once an hour.
    parts.push(put('case', 'box', 0, 0, -2.3, .56, 1.3, .3, {mark:3}), put('face', 'can', 0, 1.32, -2.2, .78, .12, .78, {tilt:flat, mark:2}), put('hood', 'roof', 0, 1.73, -2.3, .7, .22, .36, {mark:1}));
    const a = -(minutes % 60) / 60 * PI * 2; for (let q = 0; q < 4; q++) parts.push(put('hand' + q, 'box', -sin(a) * (.05 + q * .07), 1.32 + cos(a) * (.05 + q * .07) - .035, -2.05, .045, .07, .03, {lean:a, gold:1}));
    labels.push({at:[0, 1.16 + (coins ? .1 : 0), 0], text:cost ? ' so far' : ' on the table', value:'$' + cost.toLocaleString('en-US'), gold:cost > 0});
    if (coins) labels.push({at:[0, .04, 1.66 + outer * .48], foot:true, text:`Each coin is $${worth.toLocaleString('en-US')}`});
    return {parts, labels, tip:.5, caption:`${people} people round a table with ${coins} coins on it. Each coin is ${worth} dollars.`};
  }
};

export async function draw(host, name, result) {
  if (!await pressReady()) { host.hidden = true; return; }
  host.hidden = false;
  let model = stages.get(host);
  if (!model) stages.set(host, model = stage(host, {yaw:({melons:-.22, factory:-.14, pipe:-.18, seesaws:-.2, terraces:-.24, coast:-.18, trains:-.3, tug:-.16, strata:-.3, pyramid:-.3, chains:-.2, leaks:-.2, icebergs:-.22, benches:-.16, siege:-.3, meeting:-.22})[name] ?? -.32, room:[.475, .95, .09]}));
  model.show(builders[name](result));
}
