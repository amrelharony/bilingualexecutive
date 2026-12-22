// Book 1's Radar, Forge and Sims as a city: a block for each chapter and a building
// for each tool. It follows the search box and filters. The list below it holds the
// same tools as plain buttons, so the city is a second way in and never the only one.
import {stage, pressReady, town, chance} from './series-model.js?v=1';
const {ceil, floor, sqrt, max, abs} = Math;
const box = (key, x, y, z, w, h, d, more) => ({key, kind:'box', at:[x, y, z], size:[w, h, d], ...more});
const part = (key, kind, x, y, z, w, h, d, more) => ({key, kind, at:[x, y, z], size:[w, h, d], ...more});
const tree = (key, x, z, size = 1) => [part(key + 'trunk', 'can', x, .06, z, .035, .12 * size, .035, {tone:.7}), part(key + 'crown', 'ball', x, .15 * size, z, .2 * size, .22 * size, .2 * size, {tone:.72, mark:1})];
const cities = new WeakMap(), block = 2, road = .52;

// Each tool keeps its own building wherever it is shown, because its name decides the shape.
function building(id, x, z, lot, {gold, tone}) {
  const c = chance(id), d = chance(id + 'shape'), kind = floor(d * 5), w = lot * (.66 + c * .14), high = .42 + chance(id + 'high') ** 1.5 * 1.15, y = .07, roof = {gold:gold ? 1 : 0, tone}, wall = {mark:4, tone};
  if (kind === 0) return [box(id, x, y, z, w, high, w, wall), box(id + '~1', x, y + high, z, w * .62, high * .3, w * .62, {...wall, gold:roof.gold}), part(id + '~2', 'can', x, y + high * 1.3, z, .022, .2, .022, roof)];
  if (kind === 1) return [box(id, x, y, z, w, high * .72, w * .9, wall), part(id + '~1', 'roof', x, y + high * .72, z, w * 1.08, .2, w, {...roof, mark:1})];
  if (kind === 2) return [part(id, 'can', x, y, z, w * .9, high, w * .9, {mark:6, tone}), part(id + '~1', 'cone', x, y + high, z, w, .3, w, roof)];
  if (kind === 3) return [box(id, x, y, z, w, high * .8, w, {mark:1, tone}), part(id + '~1', 'can', x, y + high * .8, z, w * .72, .08, w * .72, {mark:6, tone}), part(id + '~2', 'ball', x, y + high * .8 - w * .16, z, w * .68, w * .74, w * .68, roof)];
  return [box(id, x, y, z, w, high * .55, w, wall), box(id + '~1', x, y + high * .55, z, w * .74, high * .3, w * .74, wall), box(id + '~2', x, y + high * .85, z, w * .46, high * .24, w * .46, {...wall, gold:roof.gold})];
}
// Meridian Trust stands in the middle of the city.
function bank(x, z) {
  const list = [box('bank-step', x, .06, z, 1.7, .08, 1.35), box('bank-step2', x, .14, z, 1.55, .08, 1.2), box('bank-hall', x, .22, z - .1, 1.35, .78, .85, {mark:4}), part('bank-roof', 'roof', x, 1, z + .02, 1.62, .3, 1.2, {mark:1}), part('bank-drum', 'can', x, 1.14, z - .12, .62, .3, .62, {mark:6}), part('bank-dome', 'ball', x, 1.16, z - .12, .66, .66, .66, {mark:1}), part('bank-lamp', 'ball', x, 1.8, z - .12, .11, .13, .11, {gold:1})];
  for (let i = 0; i < 6; i++) list.push(part('bank-column' + i, 'column', x - .6 + i * .24, .22, z + .46, .12, .78, .12, {mark:6}));
  return list;
}
function plan(city, narrow) {
  const n = city.districts.length, across = narrow ? 3 : 4, down = ceil((n + 1) / across), special = 1, cells = [], step = block + road;
  for (let i = 0, k = 0; i < across * down; i++) { const x = (i % across - (across - 1) / 2) * step, z = (floor(i / across) - (down - 1) / 2) * step; cells.push({x, z, bank:i === special, district:i === special ? null : city.districts[k++]}); }
  return {cells, step, across, down};
}
function build(host, city, state) {
  const narrow = host.clientWidth / host.clientHeight < 1.45, {cells, step, across, down} = plan(city, narrow), shown = new Set(city.shown), opened = new Set(city.opened), parts = [], labels = []; let focus = null;
  parts.push(box('streets', 0, 0, 0, across * step + .25, .025, down * step + .25, {tone:.42}));
  for (const [i, {x, z, bank:trust, district}] of cells.entries()) {
    const key = trust ? 'trust' : district?.key ?? 'park' + i, chosen = district && city.district === district.key;
    parts.push(box('block-' + key, x, 0, z, block, .06, block, {mark:5, tone:chosen ? .95 : .7}));
    for (const [a, b] of [[-1, -1], [1, 1]]) parts.push(part('post' + key + a, 'can', x + a * 1.08, 0, z + b * 1.08, .022, .42, .022), part('lamp' + key + a, 'ball', x + a * 1.08, .4, z + b * 1.08, .085, .085, .085, {gold:.95}));
    if (trust) { parts.push(...bank(x, z)); labels.push({at:[x, 1.95, z], text:'Meridian Trust'}); continue; }
    if (!district) { parts.push(part('pond' + i, 'can', x, .06, z, 1.1, .03, 1.1, {tone:1.2}), part('fountain' + i, 'cone', x, .08, z, .26, .5, .26)); for (let k = 0; k < 9; k++) parts.push(...tree('park' + i + k, x + Math.cos(k * .7) * .78, z + Math.sin(k * .7) * .78, .8 + chance(key + k) * .7)); continue; }
    const count = district.tools.length, k = count > 9 ? 4 : 3, lot = (block - .12) / k, lots = Array.from({length:k * k}, (_, i) => i).sort((a, b) => count < 4 ? abs(a - (k * k - 1) / 2) - abs(b - (k * k - 1) / 2) : 0), taken = lots.slice(0, count);
    let top = .4;
    district.tools.forEach((tool, t) => {
      const px = x + (taken[t] % k - (k - 1) / 2) * lot, pz = z + (floor(taken[t] / k) - (k - 1) / 2) * lot, lit = shown.has(tool.id), made = building(tool.id, px, pz, lot, {gold:city.searching ? lit : opened.has(tool.id), tone:lit ? .72 + chance(tool.id) * .2 : .34});
      parts.push(...made); for (const p of made) top = max(top, p.at[1] + p.size[1]);
      if (state.hot === tool.id || chosen && !narrow && lit && count < 9 || city.searching && lit && shown.size < 7) labels.push({on:made.at(-1).key, text:tool.label, gold:state.hot === tool.id, press:() => city.open(tool.id), title:tool.desc});
    });
    for (const l of lots.slice(count)) parts.push(...tree('tree' + key + l, x + (l % k - (k - 1) / 2) * lot + (chance(key + l) - .5) * .2, z + (floor(l / k) - (k - 1) / 2) * lot, .7 + chance(key + l + 'h') * .7));
    // One sign for each chapter. Pressing it narrows the list and brings the camera in.
    if ((!city.district || chosen) && !(city.searching && shown.size < 7)) labels.push({at:[x, .1, z + block / 2 + .02], foot:true, value:/^\d+$/.test(key) ? 'Chapter ' + key : key, press:() => city.choose(key), pressed:chosen, title:district.title, gold:chosen});
    if (chosen) focus = {x, z, size:block / 2 + .02};
  }
  // Trams and people in the avenues.
  for (let r = 0; r < down - 1; r++) for (const s of [-1, 1]) { const z = (r - (down - 2) / 2) * step, x = s * (across * step / 4 + (r % 2) * .8); parts.push(box('tram' + r + s, x, .05, z, .78, .2, .2, {mark:4}), box('tramtop' + r + s, x, .25, z, .7, .04, .16, {gold:.8}), ...[-1, 1].map(e => part('wheel' + r + s + e, 'ball', x + e * .26, 0, z + .06, .09, .09, .09))); }
  for (let i = 0; i < across * 5; i++) { const c = chance('walker' + i), r = floor(c * (down + 1)), x = (chance('at' + i) - .5) * across * step * .96, z = (r - down / 2) * step + (chance('off' + i) - .5) * .22; parts.push(part('walker' + i, 'person', x, 0, z, .07, .17, .06)); }
  if (!parts.length) return null;
  return {parts, labels, focus, tip:focus ? .5 : narrow ? .74 : .56, caption:'A city with a building for each tool and a block for each chapter.'};
}

export async function draw(host, city) {
  const ready = await pressReady();
  let state = cities.get(host);
  if (!ready || !city.districts.length) { host.hidden = true; return; }
  host.hidden = false;
  if (!state) {
    state = {hot:null, group:'', touched:false}; cities.set(host, state);
    const show = () => { const next = build(host, state.city, state); if (next) state.stage.show(next); };
    state.show = show;
    state.stage = stage(host, {yaw:-.2, around:town, room:[.485, .965, .1], pick(key, how) {
      if (how === undefined) return state.ids.has(key);
      if (how === 'over') { if (state.hot !== key) { state.hot = key; show(); } return; }
      // With a mouse a click opens the tool. A first tap names it, and a second opens it.
      if (!key) { state.hot = null; show(); return; }
      if (how === 'open' || state.hot === key && state.touched) return state.city.open(key);
      state.hot = key; state.touched = true; show();
    }});
    new ResizeObserver(() => { const narrow = host.clientWidth / host.clientHeight < 1.45; if (state.narrow !== narrow) { state.narrow = narrow; show(); } }).observe(host);
  }
  if (state.group !== city.group) { state.hot = null; state.group = city.group; }
  state.city = city; state.ids = new Set(city.districts.flatMap(d => d.tools.map(t => t.id)));
  state.show();
}
