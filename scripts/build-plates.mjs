// Draw the chapter plates. Each motif is described once as plain lines. Left of
// the seam it is engraved like a banknote. Right of it the same lines are read
// onto a grid, as data. The seam leans at the same angle as the book covers.
// Run `node scripts/build-plates.mjs` after changing a motif and commit the SVGs.
import {mkdirSync, writeFileSync, readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const W = 480, H = 320, CX = W / 2, CY = H / 2, GRID = 6, TAU = Math.PI * 2;
const seam = y => CX + (y - CY) * .09;
const span = (n, fn) => Array.from({length: n}, (_, i) => fn(i, n > 1 ? i / (n - 1) : 0));

const curve = (fn, steps = 160) => span(steps + 1, (_, t) => fn(t));
const line = (x1, y1, x2, y2) => [[x1, y1], [x2, y2]];
const arc = (x, y, r, from = 0, to = TAU, ry = r) =>
  curve(t => [x + r * Math.cos(from + (to - from) * t), y + ry * Math.sin(from + (to - from) * t)], Math.max(24, Math.ceil(r)));
const poly = (...points) => [...points, points[0]];
const box = (x, y, w, h) => poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
const ngon = (x, y, r, n, turn = -Math.PI / 2) => poly(...span(n, i => [x + r * Math.cos(turn + i * TAU / n), y + r * Math.sin(turn + i * TAU / n)]));
// A lathe-turned rosette band, the basic unit of security engraving.
const rosette = (x, y, r, a, n, k) => span(k, i =>
  curve(t => { const q = t * TAU, d = r + a * Math.sin(n * q + i * TAU / k); return [x + d * Math.cos(q), y + d * Math.sin(q)]; }, 260));
const rings = (x, y, r1, r2, n) => span(n, (_, t) => arc(x, y, r1 + (r2 - r1) * t));
const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const bar = (x, y, w, h) => `<path d="M${x} ${y}h${w}v${h}h${-w}z"/>`;
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

const plates = {
  // Book 1
  'b1-01': () => ({ // The tsunami: a breaking wave over a small house
    lines: [...span(13, (i, t) => curve(s => {
      const q = s * 4.75, r = (17 + t * 27) * Math.exp(q * .37);
      return [232 - r * Math.cos(q) * 1.12, 148 - r * Math.sin(q)];
    })), ...span(8, i => curve(t => [t * W, 262 + i * 8 + 6 * Math.sin(t * 15 + i * .5)]))],
    gold: `<path d="M86 262v-24l20-17 20 17v24z"/>`}),
  'b1-02': () => ({ // Millstone on one side, gear on the other
    lines: [...rings(CX, CY, 24, 46, 4), ...rings(CX, CY, 96, 112, 4),
      ...span(36, i => { const a = i * TAU / 36; return line(CX + 50 * Math.cos(a), CY + 50 * Math.sin(a), CX + 94 * Math.cos(a + .32), CY + 94 * Math.sin(a + .32)); }),
      curve(t => { const q = t * TAU, d = 124 + 10 * Math.max(-1, Math.min(1, 4 * Math.sin(q * 16))); return [CX + d * Math.cos(q), CY + d * Math.sin(q)]; }, 700)],
    gold: dot(CX, CY, 12)}),
  'b1-03': () => ({ // Debt below the waterline
    lines: [...span(9, i => line(150 + i * 10, 118 - i * 8, 330 - i * 10, 118 - i * 8)),
      ...span(17, i => { const w = 118 + 52 * Math.sin((i + 2) / 19 * Math.PI) - i * 3; return line(CX - w, 142 + i * 9, CX + w, 142 + i * 9); }),
      ...span(2, i => curve(t => [t * W, 128 + i * 5 + 3 * Math.sin(t * 40)], 220))],
    gold: `<path d="M232 34h16v12h-16z"/>`}),
  'b1-04': () => ({ // Sprint loops that climb
    lines: span(7, i => curve(t => { const q = t * TAU * 4; return [58 + t * 340 + (38 + i * 4) * Math.sin(q), 246 - t * 170 - (38 + i * 4) * Math.cos(q) * .9]; }, 420)),
    gold: dot(398, 42, 10)}),
  'b1-05': () => ({ // A vault door
    lines: [...rings(CX, CY, 116, 134, 5), ...rosette(CX, CY, 84, 18, 12, 6), ...rings(CX, CY, 34, 52, 4),
      ...span(12, i => { const a = i * TAU / 12; return arc(CX + 125 * Math.cos(a), CY + 125 * Math.sin(a), 5); }),
      ...span(5, i => { const a = i * TAU / 5 - Math.PI / 2; return line(CX, CY, CX + 60 * Math.cos(a), CY + 60 * Math.sin(a)); })],
    gold: `<path d="M240 136l24 24-24 24-24-24z"/>`}),
  'b1-06': () => ({ // A line that ends, a loop that does not
    lines: [...span(9, i => line(28, 124 + i * 9, 206, 124 + i * 9)), ...span(3, i => line(206 + i * 5, 104, 206 + i * 5, 216)),
      ...span(9, i => arc(348, CY, 48 + i * 6))],
    gold: dot(348 + 72, CY, 11)}),
  'b1-07': () => ({ // A coach's play
    lines: [...span(5, i => [[88 + i, 238 + i * 3], [150 + i * 2, 172 + i * 3], [214, 206 + i * 3], [300, 118 + i * 3], [392 - i * 2, 80 + i * 3]]),
      [[366, 66], [398, 80], [376, 108]],
      ...[[96, 96], [186, 82], [292, 226], [380, 208]].flatMap(([x, y]) => rings(x, y, 13, 23, 3)),
      ...[[142, 128], [246, 116], [334, 164], [220, 262]].flatMap(([x, y]) => span(3, i => [line(x - 15 + i * 3, y - 15, x + 12 + i * 3, y + 15), line(x + 12 + i * 3, y - 15, x - 15 + i * 3, y + 15)]).flat())],
    gold: dot(88, 246, 12)}),
  'b1-08': () => ({ // Two vocabularies and what they share
    lines: [...rings(180, CY, 92, 108, 4), ...rings(300, CY, 92, 108, 4),
      ...span(17, i => { const y = CY - 80 + i * 10, w = Math.sqrt(86 ** 2 - (y - CY) ** 2) || 0; return line(180 - w, y, 180 + w, y); }),
      ...span(17, i => { const x = 220 + i * 10, h = Math.sqrt(86 ** 2 - (x - 300) ** 2) || 0; return line(x, CY - h, x, CY + h); })],
    gold: `<path d="M240 98q34 62 0 124q-34-62 0-124z"/>`}),
  'b1-09': () => ({ // Meridian Trust under its own rising sun
    lines: [...span(13, i => { const a = Math.PI + (i + 1) * Math.PI / 14; return line(CX + 78 * Math.cos(a), 128 + 78 * Math.sin(a), CX + 118 * Math.cos(a), 128 + 118 * Math.sin(a)); }),
      ...span(6, i => arc(CX, 128, 64 - i * 7, Math.PI, TAU)),
      ...span(4, i => poly([128 + i * 9, 160 - i * 3], [CX, 116 + i * 6], [352 - i * 9, 160 - i * 3])),
      ...span(6, i => span(5, j => line(146 + i * 36 + j * 3, 174, 146 + i * 36 + j * 3, 248))).flat(),
      ...span(5, i => line(134 - i * 5, 168 - (i > 1 ? -84 - i * 6 : i * 4), 346 + i * 5, 168 - (i > 1 ? -84 - i * 6 : i * 4)))],
    gold: dot(CX, 128 - 24, 11)}),
  'b1-10': () => ({ // A machine that keeps turning
    lines: span(30, i => { const a = i * TAU / 30; return arc(CX + 74 * Math.cos(a), CY + 58 * Math.sin(a), 62, 0, TAU, 58); }),
    gold: dot(CX, CY, 9)}),
  // Book 2
  'b2-01': () => ({ // One rail becomes a set of choices
    lines: [...span(7, i => line(24, 142 + i * 6, 200, 142 + i * 6)),
      ...[-104, -38, 38, 104].flatMap(d => span(4, i => curve(t => [200 + t * 178, 151 + i * 6 + d * ease(t)]))),
      ...[-104, -38, 38, 104].flatMap(d => rings(406, CY + d, 14, 26, 3))],
    gold: dot(406, CY - 38, 11)}),
  'b2-02': () => ({ // Fast work meets a narrow gate
    lines: [...span(21, i => curve(t => [18 + t * 444, CY + (i - 10) * mix(12.5, 1.7, ease(t / .55)) * (t > .72 ? mix(1, 2.4, (t - .72) / .28) : 1)])),
      ...span(4, i => line(268 + i * 6, 40, 268 + i * 6, 134)), ...span(4, i => line(268 + i * 6, 186, 268 + i * 6, 280))],
    gold: [0, 1, 2, 3].map(i => dot(246 - i * 25, CY, 8)).join('')}),
  'b2-03': () => ({ // A rule, an agent, a person
    lines: [...span(6, i => box(46 + i * 6, 112 + i * 6, 96 - i * 12, 96 - i * 12)), ...span(7, i => ngon(CX, CY, 60 - i * 7, 6)),
      ...rings(386, CY, 16, 54, 6), ...span(3, i => line(142, 154 + i * 6, 188, 154 + i * 6)), ...span(3, i => line(292, 154 + i * 6, 332, 154 + i * 6))],
    gold: dot(386, CY, 12)}),
  'b2-04': () => ({ // A seal of approval with its owner missing
    lines: [...rosette(CX, CY, 104, 20, 18, 7), ...rings(CX, CY, 70, 78, 3), ...arcsWithGap(CX, CY)],
    gold: `<path d="M240 118a18 18 0 0 1 9 33.6l7 38.4h-32l7-38.4a18 18 0 0 1 9-33.6z"/>`}),
  'b2-05': () => ({ // A tangle resolves into a brief
    lines: span(9, i => curve(t => {
      const k = 1 - ease((t - .3) / .28), q = t * 34 + i * .16;
      return [mix(30, 448, t) + k * 58 * Math.sin(q), CY + (i - 4) * 17 * (1 - k) + k * (76 - i * 3) * Math.cos(q * .83) * Math.min(1, t * 9 + .3)];
    }, 420)),
    gold: bar(392, 220, 56, 16)}),
  'b2-06': () => ({ // A path that respects its frame
    lines: [...span(5, i => box(104 + i * 5, 44 + i * 5, 272 - i * 10, 232 - i * 10)),
      ...span(5, i => [[150 + i * 5, 250], [130 + i * 4, 176], [236 + i * 4, 74 + i * 3], [350 - i * 4, 176], [262 + i * 3, 246 - i * 3], [196 + i * 4, 168]])],
    gold: dot(206, 166, 12)}),
  'b2-07': () => ({ // The handoff
    lines: span(11, i => curve(t => { const q = t * TAU, s = 72 + i * 7.5; return [CX + 1.75 * s * Math.cos(q) / (1 + Math.sin(q) ** 2), CY + 2.1 * s * Math.sin(q) * Math.cos(q) / (1 + Math.sin(q) ** 2)]; }, 300)),
    gold: `<path d="M222 146l8-6 28 34-8 6z"/>`}),
  'b2-08': () => ({ // Review hours are a gauge with a limit
    lines: [...span(8, i => arc(CX, 222, 112 + i * 5, Math.PI, TAU)), ...span(49, i => { const a = Math.PI + i * Math.PI / 48; return line(CX + (i % 6 ? 90 : 74) * Math.cos(a), 222 + (i % 6 ? 90 : 74) * Math.sin(a), CX + 102 * Math.cos(a), 222 + 102 * Math.sin(a)); }),
      ...span(5, i => line(90, 236 + i * 7, 390, 236 + i * 7))],
    gold: `<path d="M233 218L304 122 247 226z"/>` + dot(CX, 222, 11)}),
  'b2-09': () => ({ // Evidence, stacked and signed off
    lines: [...span(4, i => [[152 + i * 16, 268 - i * 14], [152 + i * 16, 74 - i * 14 + 14], [288 + i * 16, 74 - i * 14 + 14]]),
      box(200, 46, 136, 194), ...span(11, i => line(216, 66 + i * 10, i % 4 === 3 ? 276 : 320, 66 + i * 10)), ...rosette(296, 206, 26, 7, 9, 5)],
    gold: `<path d="M283 206l8-8 7 8 15-18 8 7-23 28z"/>`}),
  'b2-10': () => ({ // FACTS: five tests, one figure
    lines: span(5, i => { const a = i * TAU / 5 - Math.PI / 2; return rings(CX + 62 * Math.cos(a), CY + 6 + 62 * Math.sin(a), 44, 68, 5); }).flat(),
    gold: `<path d="${ngon(CX, CY + 6, 17, 5).map((p, i) => (i ? 'L' : 'M') + p.map(n => n.toFixed(1)).join(' ')).join('')}z"/>`}),
  'b2-11': () => ({ // A break, held inside its containment ring
    lines: [...rings(CX, CY, 128, 140, 4), ...rings(CX, CY, 28, 96, 10).map(r => r.map(([x, y]) => {
      const side = (x - CX) * .55 - (y - CY) > 14 * Math.sign(Math.sin(x * .11)); return side ? [x + 12, y - 15] : [x - 5, y + 6]; }))],
    gold: `<path d="M150 222l58-42 6 13 44-39 5 13 62-56-54 66-6-12-45 40-6-13z"/>`}),
  'b2-12': () => ({ // Speed lines settle into a stack of value
    lines: [...span(15, i => line(20 + (i * 47) % 78, 92 + i * 11, 250 - (i * 31) % 40, 92 + i * 11)),
      ...span(10, i => arc(338, 252 - i * 17, 76, 0, Math.PI, 20)), ...span(5, i => arc(338, 82, 76 - i * 13, 0, TAU, 20 - i * 3.5)),
      line(262, 82, 262, 252), line(414, 82, 414, 252)],
    gold: `<ellipse cx="338" cy="82" rx="22" ry="6"/>`}),
  'b2-13': () => ({ // Ninety days in three parts
    lines: [...span(91, i => { const a = Math.PI + i * Math.PI / 90, long = i % 30 === 0; return line(CX + (long ? 70 : 104) * Math.cos(a), 236 + (long ? 70 : 104) * Math.sin(a), CX + (long ? 176 : 150) * Math.cos(a), 236 + (long ? 176 : 150) * Math.sin(a)); }),
      ...span(5, i => arc(CX, 236, 60 - i * 7, Math.PI, TAU)), ...span(4, i => line(48, 246 + i * 8, 432, 246 + i * 8))],
    gold: dot(CX + 164 * Math.cos(-Math.PI / 6), 236 + 164 * Math.sin(-Math.PI / 6), 12)}),
  // Sections of the companion
  'academy': () => ({
    lines: [...span(9, i => curve(t => [CX - t * 150, 214 - i * 15 - Math.sin(t * Math.PI) * 26 + t * 14], 60)), ...span(9, i => curve(t => [CX + t * 150, 214 - i * 15 - Math.sin(t * Math.PI) * 26 + t * 14], 60)),
      ...span(3, i => line(CX - 3 + i * 3, 90, CX - 3 + i * 3, 226))],
    gold: `<path d="M300 60h26v76l-13-12-13 12z"/>`}),
  'radar': () => ({
    lines: [...rings(CX, CY, 28, 132, 9), ...span(13, i => { const a = -1.25 + i * .045; return line(CX, CY, CX + 132 * Math.cos(a), CY + 132 * Math.sin(a)); }), line(CX - 144, CY, CX + 144, CY), line(CX, 16, CX, 304)],
    gold: dot(306, 108, 12)}),
  'forge': () => ({ // An anvil and the strike
    lines: [...span(9, i => line(118 + i * 5, 142 + i * 6, 372 - i * 9, 142 + i * 6)), ...span(9, i => line(206 + (4 - Math.abs(i - 4)) * 3, 196 + i * 6, 278 - (4 - Math.abs(i - 4)) * 3, 196 + i * 6)),
      ...span(5, i => line(176 - i * 3, 250 + i * 6, 308 + i * 3, 250 + i * 6)),
      ...span(11, i => { const a = Math.PI + (i + 1) * Math.PI / 12; return line(CX + 34 * Math.cos(a), 126 + 34 * Math.sin(a), CX + (i % 2 ? 70 : 96) * Math.cos(a), 126 + (i % 2 ? 70 : 96) * Math.sin(a)); })],
    gold: `<path d="M240 98l8 20 20 8H212l20-8z"/>`}),
};
function arcsWithGap(x, y) {
  return span(6, i => arc(x, y, 130 + i * 3, -Math.PI / 2 + .42, TAU - Math.PI / 2 - .42));
}

const f = n => String(Math.round(n * 10) / 10);
function draw({lines, gold = ''}) {
  let engraved = '';
  const cells = new Map();
  for (const points of lines) {
    let open = false, px, py;
    for (let i = 1; i < points.length; i++) {
      const [x1, y1] = points[i - 1], [x2, y2] = points[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 2));
      for (let s = i === 1 ? 0 : 1; s <= steps; s++) {
        const x = mix(x1, x2, s / steps), y = mix(y1, y2, s / steps);
        if (x < -8 || x > W + 8 || y < -8 || y > H + 8) { open = false; continue; }
        if (x <= seam(y) - 1) {
          // Keep corners and thin out the interpolated points on straight runs.
          if (!open) engraved += `M${f(x)} ${f(y)}`;
          else if (s === steps || Math.hypot(x - px, y - py) > 5) engraved += `L${f(x)} ${f(y)}`;
          else continue;
          open = true; px = x; py = y;
        } else {
          if (open) engraved += `L${f(x)} ${f(y)}`;
          open = false;
          const gx = Math.round(x / GRID), gy = Math.round(y / GRID);
          if (gx * GRID > seam(gy * GRID) + 3) cells.set(gx + ' ' + gy, (cells.get(gx + ' ' + gy) || 0) + 1);
        }
      }
    }
  }
  const tone = [[], [], []];
  for (const [key, n] of cells) tone[n < 2 ? 0 : n < 5 ? 1 : 2].push(key.split(' ').map(v => v * GRID));
  const dots = tone.map((set, i) => set.length ? `<path stroke-width="${[2, 3.2, 4.4][i]}" d="${set.map(([x, y]) => `M${x} ${y}h0`).join('')}"/>` : '').join('');
  const ground = span(33, i => `M0 ${i * 10}q15-5 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0`).join('');
  const idle = [];
  for (let x = 0; x <= W; x += GRID * 3) for (let y = GRID; y <= H; y += GRID * 3) if (x > seam(y) + 4) idle.push(`M${x} ${y}h0`);
  const top = f(seam(0)), foot = f(seam(H));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    `<clipPath id="a"><path d="M0 0H${top}L${foot} ${H}H0z"/></clipPath>` +
    `<path fill="#14244c" d="M0 0h${W}v${H}H0z"/><path fill="#08736d" d="M${top} 0H${W}v${H}H${foot}z"/>` +
    `<g fill="none"><path clip-path="url(#a)" stroke="#5d75ad" stroke-opacity=".3" stroke-width=".7" d="${ground}"/>` +
    `<path clip-path="url(#a)" stroke="#f3ead0" stroke-width="1.5" stroke-linejoin="round" d="${engraved}"/>` +
    `<path stroke="#7fd8c8" stroke-opacity=".34" stroke-width="1.4" stroke-linecap="square" d="${idle.join('')}"/>` +
    `<g stroke="#d9fff3" stroke-linecap="square">${dots}</g></g><g fill="#ffc509">${gold}</g></svg>\n`;
}

const dir = fileURLToPath(new URL('../assets/plates/', import.meta.url));
const check = process.argv.includes('--check');
mkdirSync(dir, {recursive: true});
let stale = 0;
for (const [name, motif] of Object.entries(plates)) {
  const svg = draw(motif()), file = dir + name + '.svg';
  if (check) { let old = ''; try { old = readFileSync(file, 'utf8'); } catch {} if (old !== svg) { stale++; console.error('Out of date:', name); } }
  else writeFileSync(file, svg);
}
if (check && readdirSync(dir).length !== Object.keys(plates).length) stale++;
if (stale) process.exit(1);
console.log(Object.keys(plates).length + ' plates ' + (check ? 'match their source' : 'drawn'));
