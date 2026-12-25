import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildPages } from './build-human-ai-seo.mjs'

const root = 'https://bilingualexecutive.amrelharony.com/'
const author = root + 'amr-elharony/'
const portfolio = 'https://amrelharony.com/'
const person = portfolio + '#person'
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
  assert.equal(profile.mainEntity.url,portfolio)
  assert.equal(profile.mainEntity.name,'Amr Elharony')
  assert.ok(profile.mainEntity.sameAs.includes(author))
  const series = nodes(pages.get(root)).find(n=>n['@type']==='BookSeries')
  assert.deepEqual(profile.mentions.filter(v=>v['@type']==='Book').map(v=>v['@id']),series.hasPart.map(v=>v['@id']))
  for (const [url,src] of pages) {
    if (url === author) continue
    const entity = nodes(src).find(n=>['BookSeries','Book','Chapter'].includes(n['@type']))
    assert.equal(entity.url,url)
    assert.equal(entity.author['@id'],person)
    assert.equal(entity.author.url,portfolio)
    assert.ok(entity.author.sameAs.includes(author))
    assert.equal(one(src, /<link rel="author" href="([^"]+)"/g), author)
    assert.equal(entity.mainEntityOfPage['@id'],url+'#page')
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
    const book = url === library ? entity : (entity.mentions || entity.hasPart).find(part => part.url === library)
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
  for(let n=1;n<=13;n++) {
    for(const value of [String(n),'0'+n]) assert.equal(re.exec(value)?.groups.number,String(n))
  }
  for(const value of ['00','014','008','-1','extra']) assert.equal(re.test(value),false)
  assert.ok(chapter.missing.some(q=>q.key==='view'))
  assert.equal(reader.destination,'/human-ai/reader.html')
  const blocked=config.headers.filter(h=>h.headers.some(v=>v.key==='X-Robots-Tag' && v.value==='noindex'))
  assert.ok(blocked.some(h=>h.source.includes('chapters')))
  assert.ok(blocked.some(h=>h.source==='/full.html'))
  assert.ok(blocked.filter(h=>h.source==='/').every(h=>h.has?.length))
})

test('The author page connects each series to a single author and points to current profiles', () => {
  const src = pages.get(author)
  const profile = nodes(src)[0]
  const community = 'https://fintechbilinguals.amrelharony.com/'
  const podcast = profile.mentions.find(n=>n['@type']==='PodcastSeries')
  assert.equal(podcast['@id'], community+'#podcast')
  assert.equal(podcast.url, community+'podcast')
  assert.equal(podcast.creator['@id'], person)
  const comics = profile.mentions.find(n=>n['@type']==='BookSeries')
  assert.equal(comics['@id'], portfolio+'books#agile-at-work')
  assert.equal(comics.hasPart.length,2)
  const volume2 = comics.hasPart.find(work=>work.position===2)
  assert.equal(volume2.name, 'Agile at Work, Volume 2')
  assert.equal(volume2.alternativeHeadline, 'Who Invited AI to the Standup?')
  for (const work of [...comics.hasPart,...profile.mentions.filter(n=>n['@type']==='Book')]) {
    assert.equal(work.author['@id'],person)
    assert.ok(src.includes('href="'+work.url.replace(root,'../')+'"'),work.url)
  }
  for (const link of [portfolio+'books',portfolio+'speaking#sessions',community,podcast.url,podcast.sameAs]) {
    assert.ok(src.includes('href="'+link+'"'),link)
  }
  assert.ok(pages.get(root+'human-ai/').includes('href="'+portfolio+'agentic-banking"'))
  for (const [url,html] of pages) {
    assert.doesNotMatch(html,/https:\/\/blog\.amrelharony\.com\//)
    for (const [,href] of html.matchAll(/<a [^>]*?href="([^"]*the-bilingual-executive\/#chapter-\d+)"/g)) {
      const target = new URL(href,url)
      assert.ok(pages.get(root+'the-bilingual-executive/').includes('id="'+target.hash.slice(1)+'"'),href)
    }
  }
  const original = pages.get(root+'the-bilingual-executive/')
  assert.ok(original.includes('href="'+nodes(original)[0].sameAs+'"'))
})

test('Only canonical reader URLs are advertised, with permanent redirects for file aliases', () => {
  const { redirects, headers } = JSON.parse(read('vercel.json'))
  const targets = new Map(redirects.filter(r=>r.permanent).map(r=>[r.source,r.destination]))
  assert.equal(targets.get('/index.html'),'/')
  for (const path of ['/human-ai','/the-bilingual-executive','/amr-elharony']) {
    for (const entry of [path,path+'/index.html']) assert.equal(targets.get(entry),path+'/')
    assert.equal(targets.has(path+'/'),false)
  }
  assert.equal(targets.get('/human-ai/reader.html'),'/human-ai/')
  assert.equal(targets.get('/human-ai/chapter-:number(1[0-3]|[1-9]).html'),'/human-ai/?chapter=:number')
  const block = headers.find(h=>h.source==='/human-ai/' && h.has?.some(q=>q.key==='view'))
  assert.ok(block?.headers.some(h=>h.key==='X-Robots-Tag' && h.value==='noindex'))
})

test('The series headline and preview distinguish the free second book from the companion', () => {
  const home = pages.get(root)
  const title = one(home, /<title>([^<]+)<\/title>/g)
  const description = one(home, /<meta name="description" content="([^"]+)"/g)
  assert.equal(title,one(home, /<meta property="og:title" content="([^"]+)"/g))
  assert.equal(title,one(home, /<meta name="twitter:title" content="([^"]+)"/g))
  assert.equal(description,one(home, /<meta property="og:description" content="([^"]+)"/g))
  assert.equal(description,one(home, /<meta name="twitter:description" content="([^"]+)"/g))
  assert.match(description,/13 chapters of Leading Human–AI Teams free/)
  assert.equal(nodes(home).find(n=>n['@type']==='CollectionPage').name,title.replace('&amp;','&'))
})

test('The reader catalog has a single headline and the Academy title mounts only when selected', () => {
  const catalog = pages.get(root+'human-ai/')
  assert.equal([...catalog.matchAll(/<h1\b/g)].length,1)
  assert.match(pages.get(root),/<template x-if="!showLanding && viewMode === 'academy' && !activeChapterId">\s*<h1 tabindex="-1">The Academy<\/h1>/)
})

test('Both homepage paths offer the full book and the author before the first volume', () => {
  const home = pages.get(root)
  const intro = one(home, /<div class="series-intro">([\s\S]*?)<\/div>/g)
  const fallback = one(home, /<main class="plain-library">([\s\S]*?)<\/main>/g)
  for (const section of [intro,fallback]) {
    assert.match(section,/Leading Human–AI Teams/)
    assert.match(section,/for free/)
    assert.match(section,/href="human-ai\/">[^<]+13 chapters/i)
    assert.match(section,/href="amr-elharony\/" rel="author">Amr Elharony/)
    for (const format of ['pdf','epub']) assert.ok(section.includes('href="human-ai/leading-human-ai-teams.'+format+'" download'))
  }
  assert.ok(pages.get(root+'human-ai/').includes('id="start" href="?chapter=1"'))
  assert.match(pages.get(author),/href="https:\/\/amrelharony\.com\/ar" hreflang="ar" lang="ar" dir="rtl">[^<]*عمرو الحاروني/)
  assert.ok(pages.get(author).includes('href="https://amrelharony.com/speaker-kit"'))
})

test('A chapter 8 exercise links to both review scenarios and the English and Arabic worked examples', () => {
  const library = root+'human-ai/'
  const url = one(pages.get(library), /class="review-invite" href="([^"]+)"/g)
  assert.equal(url,'?chapter=8#review-case')
  for (let n = 1; n <= 13; n++) {
    const page = pages.get(library+'?chapter='+n)
    assert.equal(page.includes('id="review-case"'),n===8)
    if (n !== 8) continue
    const exercise = one(page, /<details class="review-case" id="review-case">([\s\S]*?)<\/details>/g)
    for (const anchor of ['review-time','review-50']) assert.ok(exercise.includes('href="'+portfolio+'agentic-banking#'+anchor+'"'))
    for (const path of ['','ar/']) assert.ok(exercise.includes('href="https://fintechbilinguals.amrelharony.com/'+path+'review-capacity"'))
    assert.ok(exercise.includes('hreflang="ar" lang="ar" dir="rtl"'))
    assert.match(exercise,/five hours[\s\S]*seven hours/)
  }
})
