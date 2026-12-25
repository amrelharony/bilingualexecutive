// Vercel handles /api separately. Keep the full static mirror in Git, but
// deploy only reader files, built assets and the standalone browser modules.
import assert from 'node:assert/strict';
import { copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';

const read = file => readFileSync(file, 'utf8');
const out = 'site-output';
assert.equal(JSON.parse(read('vercel.json')).outputDirectory, out);
// The gallery loads the tool labels without the rest of the reader bundle.
const gallery = 'docs/amr-scenes.html';
const files = new Set(['404.html', 'ae-outcomes.js', 'robots.txt', 'sitemap.xml', 'styles.css', gallery, 'js/components/shared/tab-registry.js']);
const bundled = new Set(JSON.parse(read('scripts/js-bundle.manifest.json')));
const skip = new Set(['human-ai/index.html', 'assets/mascot.glb']);
const list = dir => readdirSync(dir, { recursive: true }).map(p => p.replaceAll('\\', '/'));
for (const dir of ['assets', 'dist', 'js', 'human-ai', 'amr-elharony', 'the-bilingual-executive']) {
  for (const path of list(dir)) {
    const file = dir + '/' + path;
    if (bundled.has(file) || skip.has(file) || /(^|\/)\.|\.(?:bak|sql|md)$/.test(path)) continue;
    if (lstatSync(file).isFile()) files.add(file);
  }
}
const deployed = new Set(['index.html', 'full.html', 'human-ai/reader.html']);
const shell = read(join(out, 'index.html'));
assert.ok(shell.includes('href="' + gallery + '"'), 'Missing reaction gallery link');
const scenes = read(gallery);
assert.ok(scenes.includes('<meta name="robots" content="noindex">'));
for (const [,url] of scenes.matchAll(/(?:src|href)="((?:js|assets)\/[^"?]+)(?:\?[^"]*)?"/g)) {
  assert.ok(files.has(url), 'Missing gallery dependency: ' + url);
}
assert.deepEqual([...files].filter(file => file.startsWith('docs/')), [gallery]);
const layouts = shell.match(/src="(dist\/tool-layouts-[a-f0-9]{16}\.js)"/);
assert.ok(layouts, 'Missing tool layouts');
deployed.add(layouts[1]);
for (let n = 1; n <= 13; n++) {
  deployed.add('human-ai/chapter-' + n + '.html');
  const chapter = String(n).padStart(2, '0');
  for (const ext of ['html','pdf','epub']) assert.ok(files.has('human-ai/chapters/' + chapter + '.' + ext));
}
for (const file of ['human-ai/leading-human-ai-teams.pdf','human-ai/leading-human-ai-teams.epub',
  'assets/book_summary.pdf', 'assets/book.glb','assets/amr-voice/worker.js',
  'js/vendor/amr-ocr/en.onnx','js/vendor/amr-ocr/arabic.onnx','dist/app.bundle.js']) {
  assert.ok(files.has(file), 'Missing ' + file);
}
for (const [,url] of shell.matchAll(/(?:src|href)="((?:js|dist|assets)\/[^"?]+)(?:\?[^"]*)?"/g)) {
  assert.ok(files.has(url) || deployed.has(url), 'Welcome page references omitted file ' + url);
}
const bundle = read('dist/app.bundle.js');
for (const file of bundled) assert.ok(bundle.includes('/* ===== ' + file + ' ===== */'), file);

// Only the generated reader is a rewrite destination. A physical index
// would mask chapter-specific search results on Vercel.
renameSync(join(out,'human-ai/index.html'), join(out,'human-ai/reader.html'));
for (const path of list(out)) {
  const stat = lstatSync(join(out, path));
  if (stat.isDirectory()) continue;
  assert.ok(stat.isFile() && (files.has(path) || deployed.has(path)), 'Unexpected staged file. Use a clean output folder: ' + path);
}
for (const file of files) {
  const target = join(out, file);
  mkdirSync(dirname(target), {recursive: true});
  copyFileSync(file, target);
}
const sizes = [...files, ...deployed].map(path => lstatSync(join(out,path)).size);
assert.ok(!list(out).some(f => /(^|\/)(book\.txt|The Bilingual Executive_Ebook\.pdf)$/i.test(f)),
  'Book 1 manuscripts are private. Publish the reader summary only.');
console.log('Public book files:', sizes.length, 'bytes:', sizes.reduce((a,b) => a + b, 0));
