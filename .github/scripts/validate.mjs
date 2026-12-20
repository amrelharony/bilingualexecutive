// CI validation for the static site: JSON config integrity + a few SEO/a11y
// invariants. Dependency-free (Node built-ins only). Exits non-zero on failure.
import { readFileSync } from 'node:fs';

let failures = 0;
const fail = (msg) => { console.error('✖ ' + msg); failures++; };
const pass = (msg) => console.log('✓ ' + msg);

// 1) vercel.json must be valid JSON.
try {
  JSON.parse(readFileSync('vercel.json', 'utf8'));
  pass('vercel.json is valid JSON');
} catch (e) {
  fail('vercel.json is not valid JSON: ' + e.message);
}

const html = readFileSync('index.html', 'utf8');

// 2) The JSON-LD block must identify the series and each book.
const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
if (!ld) {
  fail('no JSON-LD block found in index.html');
} else {
  try {
    const data = JSON.parse(ld[1]);
    if (data['@type'] !== 'BookSeries' || !Array.isArray(data.hasPart) || data.hasPart.length < 2 ||
        data.hasPart.some(part => part['@type'] !== 'Book' || !part.name || !part.url)) {
      fail('JSON-LD must describe the book series and its volumes');
    } else pass('JSON-LD describes the series and each book');
  } catch (e) {
    fail('JSON-LD does not parse: ' + e.message);
  }
}

// 3) Core SEO tags must be present.
const required = [
  ['<meta name="description"', 'meta description'],
  ['rel="canonical"', 'canonical link'],
  ['property="og:title"', 'Open Graph title'],
  ['name="twitter:card"', 'Twitter card'],
];
for (const [needle, label] of required) {
  if (html.includes(needle)) pass(label + ' present');
  else fail('missing ' + label);
}

// 4) The viewport must not disable zoom (WCAG 1.4.4).
const vp = html.match(/<meta name="viewport"[^>]*>/);
if (!vp) fail('no viewport meta tag');
else if (/user-scalable\s*=\s*no|maximum-scale/.test(vp[0])) fail('viewport disables zoom: ' + vp[0]);
else pass('viewport allows user zoom');

// 5) Tailwind must be precompiled, not the runtime Play CDN.
if (html.includes('cdn.tailwindcss.com')) fail('index.html still loads the Tailwind Play CDN');
else pass('Tailwind Play CDN removed');
if (html.includes('dist/tailwind.css')) pass('index.html links the precompiled stylesheet');
else fail('index.html does not link dist/tailwind.css');

// 6) The precompiled stylesheet must exist and contain a known custom-theme class.
try {
  const css = readFileSync('dist/tailwind.css', 'utf8');
  if (css.length < 50000) fail(`dist/tailwind.css is suspiciously small (${css.length} bytes)`);
  else if (!css.includes('.bg-dark')) fail('dist/tailwind.css is missing the custom .bg-dark class');
  else pass(`dist/tailwind.css built (${(css.length / 1024).toFixed(0)} KB, has custom theme)`);
} catch (e) {
  fail('dist/tailwind.css not found — run `npm run build`');
}

// 7) The JS bundle must be wired in: index.html links it and no longer loads the
// individual component scripts (only the deferred mascot-loader stays separate).
if (html.includes('dist/app.bundle.js')) pass('index.html links the JS bundle');
else fail('index.html does not link dist/app.bundle.js');
// Ignore commented-out tags (e.g. the disabled fluid-bg.js) when checking for strays.
const htmlActive = html.replace(/<!--[\s\S]*?-->/g, '');
const scripts = [...htmlActive.matchAll(/<script\b([^>]*?)\bsrc="([^"]+)"([^>]*)>/gi)]
  .map(([, before, src, after]) => ({ src, deferred: /\bdefer\b/.test(before + ' ' + after) }));
const bundleIndex = scripts.findIndex(script => script.src.startsWith('dist/app.bundle.js'));
const alpineIndex = scripts.findIndex(script => /\/alpinejs[@/]/.test(script.src));
if (bundleIndex >= 0 && alpineIndex > bundleIndex && scripts[bundleIndex].deferred && scripts[alpineIndex].deferred) {
  pass('deferred app bundle registers components before Alpine initializes');
} else {
  fail('load the deferred app bundle before Alpine');
}
const strayComponentTags = scripts.filter(script => script.src.startsWith('js/components/')).length;
if (strayComponentTags > 0) fail(`${strayComponentTags} un-bundled js/components script tag(s) remain in index.html`);
else pass('individual component <script> tags removed (bundled)');

// 8) The bundle must exist, be substantial, and match the manifest file count.
try {
  const bundle = readFileSync('dist/app.bundle.js', 'utf8');
  const manifest = JSON.parse(readFileSync('scripts/js-bundle.manifest.json', 'utf8'));
  const markers = (bundle.match(/\/\* ===== js\//g) || []).length;
  if (bundle.length < 100000) fail(`dist/app.bundle.js is suspiciously small (${bundle.length} bytes)`);
  else if (markers !== manifest.length) fail(`bundle has ${markers} files but manifest lists ${manifest.length}`);
  else pass(`dist/app.bundle.js built (${(bundle.length / 1024).toFixed(0)} KB, ${markers} files)`);
} catch (e) {
  fail('dist/app.bundle.js not found — run `npm run build`');
}

if (failures) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll static checks passed.');
