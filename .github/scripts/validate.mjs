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

// 2) The JSON-LD block must parse and be a Book.
const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
if (!ld) {
  fail('no JSON-LD block found in index.html');
} else {
  try {
    const data = JSON.parse(ld[1]);
    if (data['@type'] !== 'Book') fail('JSON-LD @type is not "Book"');
    else pass('JSON-LD is valid Book structured data');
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

if (failures) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll static checks passed.');
