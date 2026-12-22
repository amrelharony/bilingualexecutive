// The finished pictures that are not live: share cards, achievement medals and the course
// certificate. Each is a page inked by js/series-art.js and photographed.
//   node scripts/art/stills.mjs            all of them
//   node scripts/art/stills.mjs medals     or share, or certificate
// Needs Playwright. The share cards are set in Georgia, or Gelasio where Georgia is missing.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(import.meta.url)('playwright');
const wanted = process.argv.slice(2), want = name => !wanted.length || wanted.includes(name);
const icons = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' };

const page = (style, body, before = '') => `<!doctype html><html data-theme="light"><meta charset="utf-8"><link rel="stylesheet" href="/assets/series-art.css"><link rel="stylesheet" href="${icons}">
<style>*{box-sizing:border-box;margin:0}body{overflow:hidden}${style}</style><body>${before}${body}<script src="/js/series-art.js"></script></body></html>`;

// A struck coin on its own. The camera leaves a margin round it, which `round` trims.
const coin = (size, spec) => page(`.m{position:relative;width:${size}px;height:${size}px;overflow:hidden;isolation:isolate;background:#14244c}.m .relief-at{position:absolute;left:42%;top:38%;width:16%;height:24%;margin:0}`,
  '<div class="m art-field"><canvas data-series-art="aside" data-relief="coin"></canvas><i class="relief-at"></i></div>',
  `<script>(window.seriesScenes=new Map()).set('coin',()=>import('/js/tool-coin.js').then(c=>c.strike(${JSON.stringify({ ...spec, ground: 'city' })})))</script>`);

const covers = { book1: '/assets/book-cover-640.webp', book2: '/human-ai/cover-640.webp' };
const share = {
  'series': { scene: 'city', kicker: 'The book series', title: 'The Bilingual <em>Executive</em>', line: 'Agile banking and AI leadership', books: ['book1', 'book2'] },
  'the-bilingual-executive': { scene: 'vault', kicker: 'Book 1 / The Bilingual Executive', title: 'The Bilingual <em>Executive</em>', line: 'How to Build the Agile Bank and Survive the Fintech Tsunami', books: ['book1'] },
  'leading-human-ai-teams': { scene: 'machine', kicker: 'Book 2 / The Bilingual Executive', title: '<small>Leading<br><em>Human–AI Teams</em></small>', line: 'A practical playbook for banking and transformation leaders', books: ['book2'] },
  'amr-elharony': { scene: 'hall', kicker: 'The Bilingual Executive', title: 'Amr <em>Elharony</em>', line: 'Fintech author, speaker and mentor', books: [] }
};
const card = ({ scene, kicker, title, line, books }) => page(`
  .og{position:relative;width:1200px;height:630px;isolation:isolate;overflow:hidden;background:linear-gradient(94.86deg,#14244c 70%,#075650 70%);color:#fffdf4;padding:64px 70px}
  .w{position:relative;width:660px}.k{font:650 21px/1 Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#ffc509}
  h1{font:400 104px/.98 Georgia,Gelasio,serif;letter-spacing:-.045em;margin:34px 0 28px}h1 em{color:#c4fbec}h1 small{font-size:88px;white-space:nowrap;display:block;margin-top:-8px}
  .s{font:400 34px/1.28 Georgia,Gelasio,serif;color:#eef3f1;max-width:560px}.by{position:absolute;left:70px;bottom:56px;display:flex;align-items:center;gap:18px;font:600 27px/1 Inter,sans-serif}.by img{width:74px;height:74px;border-radius:50%;object-fit:cover;object-position:50% 20%}
  .jacket{position:absolute;right:96px;top:70px;width:300px}.jacket.front{right:46px;top:104px;width:270px}.jacket.back{right:262px;top:62px;width:246px}
  .portrait{position:absolute;right:104px;top:84px;width:370px}.portrait img{display:block;width:100%;border-radius:50% 50% 4px 4px;outline:9px solid #fffdf4}
  .book-3d{animation:none!important;--turn:-25deg}.book-3d img{width:100%;display:block}`,
  `<div class="og art-field"><canvas data-series-art="aside" data-relief="${scene}"></canvas><div class="w" data-quiet><p class="k">${kicker}</p><h1>${title}</h1><p class="s">${line}</p></div>
  ${books.map((b, i) => `<div class="jacket ${books.length > 1 ? ['back', 'front'][i] : ''}"><span class="book-3d"><img src="${covers[b]}"><i class="book-spine"></i><i class="book-pages"></i></span></div>`).join('')}
  ${books.length ? '<div class="by" data-quiet><img src="/assets/profile.jpg">Amr Elharony</div>' : '<div class="portrait"><img src="/assets/profile.jpg"></div><div class="by" data-quiet>amrelharony.com</div>'}</div>`);

const sheet = seal => page(`
  body{background:#fcf8ec}.c{position:relative;width:1485px;height:1050px;overflow:hidden;background:radial-gradient(circle at 66% 45%,#fffdf5,#f7f1de)}
  .scene{position:absolute;inset:0 auto 0 0;width:560px;height:1050px;clip-path:polygon(0 0,100% 0,84.3% 100%,0 100%);isolation:isolate;overflow:hidden;background:#14244c}
  .under{position:absolute;left:560px;right:0;top:0;bottom:0;-webkit-mask:url(/assets/plates/rosette.svg) 47% 42%/900px no-repeat;background:linear-gradient(94.86deg,#14244c 50%,#075650 50%);opacity:.13}
  svg{position:absolute;inset:0}.seal{position:absolute;right:96px;bottom:84px;width:176px;height:176px;border-radius:50%;box-shadow:0 6px 18px #14244c55}`,
  `<div class="c"><div class="under"></div><svg width="1485" height="1050" fill="none">${border()}</svg><div class="scene art-field"><canvas data-series-art="cover" data-relief="b1-09"></canvas></div>
  <svg width="1485" height="1050"><path d="M560 0L472 1050" stroke="#ffc509" stroke-width="5"/><path d="M568 0L480 1050" stroke="#14244c" stroke-width="1.5"/></svg><img class="seal" src="${seal}"></div>`);
// Lathe-work: woven waves along the four sides, with a rosette over each corner.
function border() {
  const right = 1445, top = 40, foot = 1010, left = y => 616 - y / 1050 * 88, corners = [[left(top), top], [right, top], [right, foot], [left(foot), foot]]; let out = '';
  for (let k = 0; k < 9; k++) corners.forEach(([x0, y0], i) => {
    const [x1, y1] = corners[(i + 1) % 4], long = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / long, uy = (y1 - y0) / long, turns = Math.round(long / 38); let d = '';
    for (let t = 0; t <= long; t += 2.5) { const a = t / long * turns * Math.PI * 2, off = 11 * Math.sin(a + k / 9 * Math.PI * 2) * (.62 + .38 * Math.cos(a / 2 + k / 9 * Math.PI * 4)); d += `${t ? 'L' : 'M'}${(x0 + ux * t - uy * off).toFixed(1)} ${(y0 + uy * t + ux * off).toFixed(1)}`; }
    out += `<path d="${d}" stroke="${k % 3 === 2 ? '#b98a12' : '#14244c'}" stroke-opacity="${k % 3 === 2 ? .75 : .62}" stroke-width=".8"/>`;
  });
  for (const i of [-17, 17, 22]) out += `<path d="M${left(top) - i} ${top - i}H${right + i}V${foot + i}H${left(foot) - i}Z" stroke="#14244c" stroke-width="${i === 22 ? 2.2 : .9}" stroke-opacity=".8"/>`;
  for (const [x, y] of corners) {
    out += `<circle cx="${x}" cy="${y}" r="30" fill="#fcf8ec" stroke="#14244c" stroke-width="1.4"/>`;
    for (let k = 0; k < 18; k++) { let d = ''; for (let a = 0; a <= 360; a += 3) { const t = a * Math.PI / 180, p = 27 * (.62 + .34 * Math.sin(5 * t + k * Math.PI / 9)); d += `${a ? 'L' : 'M'}${(x + Math.cos(t + k * .02) * p).toFixed(1)} ${(y + Math.sin(t + k * .02) * p).toFixed(1)}`; } out += `<path d="${d}" stroke="${k % 3 ? '#075650' : '#b98a12'}" stroke-width=".55" stroke-opacity=".85"/>`; }
  }
  return out;
}

const pages = new Map();
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (pages.has(path)) return response.writeHead(200, { 'content-type': 'text/html' }).end(pages.get(path));
  try { const file = join(root, normalize(path)); response.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(readFileSync(file)); } catch { response.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise(done => server.once('listening', done));
const home = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch();

async function photograph(name, html, width, height, scale) {
  pages.set('/' + name, html);
  const tab = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce' });
  await tab.goto(`${home}/${name}`); await tab.waitForSelector('canvas.is-drawn', { timeout: 30000 }); await tab.waitForTimeout(900);
  const shot = await tab.screenshot(); await tab.close(); return shot;
}
// Trim, resize and save in the browser, so nothing else has to be installed.
const desk = await browser.newPage();
async function save(shot, { file, width, height = width, type, quality, round = false }) {
  const url = await desk.evaluate(async ({ from, width, height, type, quality, round }) => {
    const image = new Image(); image.src = from; await image.decode();
    const sheet = document.createElement('canvas'); sheet.width = width; sheet.height = height; const pen = sheet.getContext('2d'); pen.imageSmoothingQuality = 'high';
    // The coin's centre and radius in the photograph, as shares of its width.
    const r = image.width * .28, box = round ? [image.width * .496 - r, image.width * .494 - r, r * 2, r * 2] : [0, 0, image.width, image.height];
    if (round) { pen.beginPath(); pen.arc(width / 2, height / 2, width / 2 - .5, 0, 7); pen.clip(); }
    pen.drawImage(image, ...box, 0, 0, width, height); return sheet.toDataURL(type, quality);
  }, { from: 'data:image/png;base64,' + shot.toString('base64'), width, height, type, quality, round });
  if (file) { mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), Buffer.from(url.split(',')[1], 'base64')); console.log(file); }
  return url;
}

if (want('medals')) {
  const source = readFileSync(join(root, 'js/components/shared/gamification.js'), 'utf8');
  for (const [, id, name, icon, xp] of source.matchAll(/\{ id: '(\w+)',\s+name: '([^']+)',.*?icon: '([\w-]+)',\s+xp: (\d+)/g))
    await save(await photograph('medal', coin(250, { icon: 'fa-solid ' + icon, name, foot: xp + ' XP' }), 250, 250, 2), { file: `assets/medals/${id.replaceAll('_', '-')}.webp`, width: 240, type: 'image/webp', quality: .82, round: true });
}
if (want('share')) for (const [name, spec] of Object.entries(share)) await save(await photograph('card', card(spec), 1200, 630, 1), { file: `assets/social/${name}.jpg`, width: 1200, height: 630, type: 'image/jpeg', quality: .84 });
if (want('certificate')) {
  const seal = await save(await photograph('seal', coin(460, { icon: 'fa-solid fa-building-columns', name: 'Course complete', foot: '10 chapters' }), 460, 460, 1.5), { width: 384, type: 'image/png', round: true });
  const shot = await photograph('sheet', sheet(seal), 1485, 1050, 1.35);
  await save(shot, { file: 'assets/certificate.jpg', width: 2005, height: 1418, type: 'image/jpeg', quality: .8 });
  await save(shot, { file: 'assets/certificate-small.webp', width: 1100, height: 778, type: 'image/webp', quality: .8 });
}
await browser.close(); server.close();
