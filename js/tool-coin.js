// Every Book 1 tool has its own coin: its name round the rim, its chapter below
// and its emblem in the middle, standing in front of the chapter's scene. The coin
// is struck here as a relief and joins the chapter's relief, so js/series-art.js
// lights and prints the two as one picture.
const radius = 234, side = radius * 2 + 8, middle = side / 2;
// The sheet behind the coin, and where on it the coin stands.
const narrow = matchMedia('(max-width: 600px)').matches;
const wide = narrow ? 760 : 1500, high = 640, left = Math.round(wide * (narrow ? .5 : .72) - middle), top = Math.round(high * .5 - middle);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const plates = new URL('../assets/plates/', import.meta.url);
const breathe = () => new Promise(done => setTimeout(done));

function sheet() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = side;
  const pen = canvas.getContext('2d', {willReadFrequently:true}); pen.fillStyle = '#fff'; pen.textAlign = 'center'; pen.textBaseline = 'middle';
  return pen;
}
const alpha = pen => { const data = pen.getImageData(0, 0, side, side).data, out = new Uint8Array(side * side); for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3]; return out; };

// How far each pixel inside the shape is from its edge, which is what rounds it.
function inset(shape) {
  const far = 1e9, field = new Float64Array(shape.length), f = new Float64Array(side), d = new Float64Array(side), v = new Int32Array(side), z = new Float64Array(side + 1);
  for (let i = 0; i < shape.length; i++) field[i] = shape[i] > 127 ? far : 0;
  const pass = (start, step) => {
    for (let i = 0; i < side; i++) f[i] = field[start + i * step];
    let k = 0; v[0] = 0; z[0] = -far; z[1] = far;
    for (let q = 1; q < side; q++) {
      let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); }
      v[++k] = q; z[k] = s; z[k + 1] = far;
    }
    k = 0;
    for (let q = 0; q < side; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; }
    for (let i = 0; i < side; i++) field[start + i * step] = d[i];
  };
  for (let i = 0; i < side; i++) pass(i, side);
  for (let i = 0; i < side; i++) pass(i * side, 1);
  return field.map(Math.sqrt);
}
function blur(field, reach, times = 2) {
  let from = Float32Array.from(field), to = new Float32Array(field.length); const span = reach * 2 + 1;
  for (let t = 0; t < times; t++) for (const [next, step] of [[side, 1], [1, side]]) {
    for (let l = 0; l < side; l++) {
      const at = i => from[l * next + clamp(i, 0, side - 1) * step]; let sum = 0;
      for (let i = -reach; i <= reach; i++) sum += at(i);
      for (let i = 0; i < side; i++) { to[l * next + i * step] = sum / span; sum += at(i + reach + 1) - at(i - reach); }
    }
    [from, to] = [to, from];
  }
  return from;
}

function around(pen, words, reach, above, size, room) {
  let gap = size * .16, widths;
  do { pen.font = `700 ${size}px Georgia, "Times New Roman", serif`; widths = [...words].map(letter => pen.measureText(letter).width + gap); size *= .94; gap = size * .16; }
  while (widths.reduce((a, b) => a + b, 0) / reach > room);
  const whole = widths.reduce((a, b) => a + b, 0); let at = -whole / 2;
  [...words].forEach((letter, i) => {
    const turn = (at + widths[i] / 2) / reach; at += widths[i];
    pen.save(); pen.translate(middle + Math.sin(turn) * reach, middle + (above ? -1 : 1) * Math.cos(turn) * reach); pen.rotate(above ? turn : -turn); pen.fillText(letter, 0, 1); pen.restore();
  });
  return whole / reach;
}
async function emblem(icon, name, words) {
  const probe = document.createElement('i'); probe.className = icon || ''; probe.style.cssText = 'position:absolute;visibility:hidden'; document.body.append(probe);
  const style = getComputedStyle(probe, '::before'), glyph = style.content.replace(/^["']|["']$/g, ''), font = `${style.fontWeight} 100px ${style.fontFamily}`; probe.remove();
  let ready = false;
  try { if (glyph && glyph !== 'none' && glyph !== 'normal') ready = (await Promise.race([document.fonts.load(font, glyph), new Promise(done => setTimeout(done, 4000, []))])).length > 0; } catch {}
  const pen = sheet(), reach = radius * .84;
  // Without the icon font the coin carries the tool's initials.
  words ||= ready ? glyph : name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0].toUpperCase()).join('');
  pen.font = ready ? font : '700 100px Georgia, "Times New Roman", serif';
  const box = pen.measureText(words), w = box.actualBoundingBoxLeft + box.actualBoundingBoxRight, h = box.actualBoundingBoxAscent + box.actualBoundingBoxDescent;
  const by = Math.min(reach / h, reach * 1.12 / w, reach * 1.3 / Math.hypot(w, h));
  pen.translate(middle, middle); pen.scale(by, by); pen.fillText(words, (box.actualBoundingBoxLeft - box.actualBoundingBoxRight) / 2, (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
  return alpha(pen);
}

// A mark is a word or number that takes the emblem's place.
export async function strike({icon, name, foot, mark:own, ground:place}) {
  const [mark, ground] = await Promise.all([
    emblem(icon, name, own),
    fetch(new URL(`${place}-relief-small.webp?v=${window.SeriesArt.edition}`, plates)).then(r => { if (!r.ok) throw Error(place + ' did not load'); return r.blob(); }).then(file => createImageBitmap(file, {colorSpaceConversion:'none', premultiplyAlpha:'none'}))
  ]);
  const pen = sheet();
  const upper = around(pen, name.toUpperCase(), radius * .795, true, 33, 3.7), lower = around(pen, foot.toUpperCase(), radius * .795, false, 25, 5.6 - upper);
  const words = alpha(pen);
  await breathe();
  const deep = inset(mark); await breathe(); const wordy = inset(words); await breathe();
  const height = new Float32Array(side * side), shade = new Float32Array(side * side), beads = 112;
  for (let y = 0, i = 0; y < side; y++) for (let x = 0; x < side; x++, i++) {
    const dx = x - middle, dy = y - middle, r = Math.hypot(dx, dy) / radius; if (r > 1.01) continue;
    const a = Math.atan2(dy, dx);
    // The rim, a ring of beads, the band of lettering, and a field of fine rays.
    let h = 15 * Math.sqrt(1 - (1 - clamp((1 - r) / .05)) ** 2) - 8 * smooth(.925, .895, r);
    const bead = Math.hypot((r - .895) * radius, (((a / Math.PI / 2 * beads) % 1 + 1) % 1 - .5) * r * radius * Math.PI * 2 / beads) / 4.6; if (bead < 1) h += 6 * Math.sqrt(1 - bead * bead);
    h += 3.4 * smooth(.014, .006, Math.abs(r - .685));
    const field = smooth(.665, .64, r), wave = .052 * Math.cos(a * 12);
    h += field * (-3 + 3.4 * (r / .67) ** 2 + 1.1 * smooth(.012, .004, Math.abs(r - .58 - wave)) + 1.1 * smooth(.012, .004, Math.abs(r - .58 + wave)) + (r < .58 - Math.abs(wave) ? .55 * Math.sin(a * 96) * smooth(.16, .4, r) : 0));
    const band = smooth(.695, .71, r) * smooth(.868, .853, r); shade[i] = 1 - .62 * band - .34 * field;
    if (deep[i]) { h += 13 * Math.sqrt(1 - (1 - clamp(deep[i] / 15)) ** 2) + 3; shade[i] = 1; }
    if (wordy[i]) { h += 5.5 * Math.sqrt(1 - (1 - clamp(wordy[i] / 4)) ** 2) + 1.5; shade[i] = 1; }
    height[i] = h;
  }
  await breathe();
  const form = blur(height, 1), low = blur(height, 7, 1); await breathe();
  // The chapter's scene fills the sheet behind the coin and is pushed back into the distance.
  const w = ground.width / 2, h = ground.height / 3, by = Math.max(wide / w, high / h), back = document.createElement('canvas'); back.width = wide * 2; back.height = high * 3;
  const board = back.getContext('2d', {willReadFrequently:true}), cut = {w:wide / by, h:high / by}; board.imageSmoothingQuality = 'high';
  for (let k = 0; k < 6; k++) board.drawImage(ground, (k % 2) * w + (w - cut.w) / 2, Math.floor(k / 2) * h + (h - cut.h) / 2, cut.w, cut.h, (k % 2) * wide, Math.floor(k / 2) * high, wide, high);
  ground.close(); await breathe();
  const atlas = board.getImageData(0, 0, wide * 2, high * 3), data = atlas.data, over = side * .16;
  // Each sixth of the sheet holds one measure: slope across, slope up, depth, open sky, gold and cover.
  const spot = (k, x, y) => ((y + (k >> 1) * high) * wide * 2 + x + (k & 1) * wide) * 4;
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) data[spot(2, x, y)] *= .5;
  for (let y = Math.floor(-over); y < side + over; y++) for (let x = Math.floor(-over); x < side + over; x++) {
    const px = x + left, py = y + top; if (px < 0 || py < 0 || px >= wide || py >= high) continue;
    // Around the coin the scene lies in its shade.
    if (Math.hypot(x - middle, y - middle) >= radius) { data[spot(3, px, py)] *= 1 - .6 * smooth(1.26, 1, Math.hypot(x - middle - radius * .06, y - middle - radius * .07) / radius); continue; }
    const i = y * side + x, sx = (form[i - 1] - form[i + 1]) * .62, sy = (form[i + side] - form[i - side]) * .62, long = Math.hypot(sx, sy, 1);
    [.5 + .5 * sx / long, .5 + .5 * sy / long, .62 + form[i] * .0088, Math.max(.2, 1 - (low[i] - form[i]) * .07) * shade[i], deep[i] ? 1 : 0, 1].forEach((v, k) => { data[spot(k, px, py)] = clamp(v) * 255; });
  }
  atlas.at = left / wide + middle / wide;
  return atlas;
}
