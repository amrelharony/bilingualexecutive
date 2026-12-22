// The guilloche rosette behind panels that wait for a result, drawn as a banknote's is:
// one waved ring, turned a little and drawn again. node scripts/art/rosette.mjs
import { writeFileSync } from 'node:fs';
const ring = (id, radius, depth, waves, second, copies, width) => {
  const at = turn => { const r = radius + depth * Math.cos(turn * waves) + second * Math.cos(turn * waves * 2 + 1); return [r * Math.cos(turn), r * Math.sin(turn)]; };
  const steps = waves * 8, points = Array.from({ length: steps }, (_, i) => at(i / steps * Math.PI * 2)), mid = (a, b) => a.map((v, i) => +((v + b[i]) / 2).toFixed(1));
  const path = `M${mid(points[steps - 1], points[0])}` + points.map((p, i) => `Q${p.map(v => +v.toFixed(1))} ${mid(p, points[(i + 1) % steps])}`).join('') + 'Z';
  return `<g fill="none" stroke="#000" stroke-width="${width}"><path id="${id}" d="${path}"/>${Array.from({ length: copies - 1 }, (_, i) => `<use href="#${id}" transform="rotate(${+((i + 1) / copies * 360 / waves).toFixed(3)})"/>`).join('')}</g>`;
};
const art = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -200 400 400" width="400" height="400">${ring('a', 172, 21, 16, 5, 12, .7)}${ring('b', 133, 17, 12, -4, 10, .6)}${ring('c', 104, 11, 24, 0, 6, .55)}<circle r="89" fill="none" stroke="#000" stroke-width="1.4"/><circle r="196" fill="none" stroke="#000" stroke-width="1.2"/></svg>`;
writeFileSync(new URL('../../assets/plates/rosette.svg', import.meta.url), art);
console.log('rosette.svg', art.length);
