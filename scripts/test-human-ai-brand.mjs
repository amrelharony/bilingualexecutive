import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildPages } from './build-human-ai-seo.mjs'

const root = 'https://bilingualexecutive.amrelharony.com/'
const author = root + 'amr-elharony/'
const person = 'https://amrelharony.com/#person'
const read = file => readFileSync(new URL('../'+file, import.meta.url), 'utf8')
const pages = new Map(['', 'amr-elharony/', 'the-bilingual-executive/']
  .map(path => [root + path, read(path+'index.html')]))
for (const [file, src] of buildPages()) {
  const n = file.match(/^chapter-(\d+)\.html$/)?.[1]
  pages.set(root+'human-ai/'+(n ? '?chapter='+n : ''), src)
}

function one(src, re) {
  const values = [...src.matchAll(re)]
  assert.equal(values.length, 1, String(re))
  return values[0][1]
}
function nodes(src) {
  return [...src.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap(([,text]) => {
      const json = JSON.parse(text)
      return json['@graph'] || [json]
    })
}

test('Sitemap, canonical URLs, previews and reader-facing titles describe the same 17 public pages', () => {
  const urls = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
  assert.equal(urls.length, 17)
  assert.deepEqual(urls.sort(), [...pages.keys()].sort())
  assert.ok(read('robots.txt').includes('Sitemap: '+root+'sitemap.xml'))
  const titles = new Set(), descriptions = new Set(), images = new Set()
  for (const [url, src] of pages) {
    const head = src.split('</head>')[0]
    if (url.includes('/human-ai/')) assert.ok(src.includes('<a href="https://amrelharony.com/">'),url)
    assert.equal(one(head, /<link rel="canonical" href="([^"]+)"/g), url)
    assert.equal(one(head, /<meta property="og:url" content="([^"]+)"/g), url)
    assert.doesNotMatch(head, /noindex/i)
    const title = one(head, /<title>([^<]+)<\/title>/g)
    const description = one(head, /<meta name="description" content="([^"]+)"/g)
    assert.match(title, /Amr Elharony/)
    assert.match(description, /Amr Elharony/)
    titles.add(title)
    descriptions.add(description)
    const image = one(head, /<meta property="og:image" content="([^"]+)"/g)
    assert.equal(one(head, /<meta name="twitter:image" content="([^"]+)"/g), image)
    assert.ok(image.startsWith(root+'assets/social/'))
    images.add(image)
    assert.ok([...src.matchAll(/<a [^>]*?href="([^"]*amr-elharony[/])"/g)]
      .some(([,link]) => new URL(link,url).href === author), url)
  }
  assert.equal(titles.size, pages.size)
  assert.equal(descriptions.size, pages.size)
  assert.equal(images.size, 4)
  for (const url of images) {
    const bytes = readFileSync(new URL('../'+url.slice(root.length), import.meta.url))
    assert.equal(bytes.readUInt16BE(0),0xffd8)
    assert.ok(bytes.length>10000)
  }
})

test('The profile, series, books and chapters attribute one author and resolve to public destinations', () => {
  const profile = nodes(pages.get(author)).find(n => n['@type']==='ProfilePage')
  assert.equal(profile.mainEntity['@id'], person)
  assert.equal(profile.mainEntity.url,author)
  assert.equal(profile.mainEntity.name,'Amr Elharony')
  assert.ok(profile.mainEntity.sameAs.includes('https://amrelharony.com/'))
  const series = nodes(pages.get(root)).find(n=>n['@type']==='BookSeries')
  assert.deepEqual(profile.hasPart.map(v=>v['@id']),series.hasPart.map(v=>v['@id']))
  for (const [url,src] of pages) {
    if (url === author) continue
    const entity = nodes(src).find(n=>['BookSeries','Book','Chapter'].includes(n['@type']))
    assert.equal(entity.url,url)
    assert.equal(entity.author['@id'],person)
    assert.equal(entity.author.url,author)
    if (url === root+'the-bilingual-executive/') {
      // Book 1 is a reading guide. Its chapter titles do not advertise free texts.
      assert.equal(entity.hasPart.length,10)
      assert.ok(entity.hasPart.every(part=>part.name && !part.url))
      continue
    }
    for (const part of entity.hasPart || []) {
      assert.ok(pages.has(part.url), part.url)
      assert.equal(nodes(pages.get(part.url))[0]['@id'],part['@id'])
    }
  }
})

test('The free Book 2 pages point to the same Amazon edition as the author and series metadata', () => {
  const store = 'https://www.amazon.com/dp/B0HX13K5TC'
  const library = root+'human-ai/'
  for (const url of [root, author, library]) {
    const src = pages.get(url)
    const entity = nodes(src)[0]
    const book = url === library ? entity : entity.hasPart.find(part => part.url === library)
    assert.equal(book.sameAs,store)
    assert.equal(book.isAccessibleForFree,true)
    if (url !== author) {
      const area = url === library ? src.match(/<section id="hero"[\s\S]*?<\/section>/)[0] : src.match(/<article class="volume volume-two"[\s\S]*?<\/article>/)[0]
      assert.equal(one(area, /<a [^>]*href="(https:\/\/www\.amazon\.com\/dp\/[^"]+)"[^>]*>/g),store)
    }
  }
})

test('Chapter rewrites leave interactive views to the reader and keep app fragments out of search', () => {
  const config = JSON.parse(read('vercel.json'))
  assert.equal(config.outputDirectory, 'site-output')
  assert.ok(config.buildCommand.includes('build-human-ai-seo.mjs --preview=site-output && node scripts/stage-public.mjs'))
  const [chapter,reader] = config.rewrites.filter(r=>r.source==='/human-ai/')
  assert.equal(chapter.destination, '/human-ai/chapter-:number.html')
  const re = new RegExp('^'+chapter.has.find(q=>q.key==='chapter').value+'$')
  for(let n=0;n<=15;n++) assert.equal(re.test(String(n)),n>=1 && n<=13)
  assert.ok(chapter.missing.some(q=>q.key==='view'))
  assert.equal(reader.destination,'/human-ai/reader.html')
  const blocked=config.headers.filter(h=>h.headers.some(v=>v.key==='X-Robots-Tag' && v.value==='noindex'))
  assert.ok(blocked.some(h=>h.source.includes('chapters')))
  assert.ok(blocked.some(h=>h.source==='/full.html'))
  assert.ok(blocked.filter(h=>h.source==='/').every(h=>h.has?.length))
})
