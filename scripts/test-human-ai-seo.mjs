import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { buildPages } from './build-human-ai-seo.mjs'

const pages = buildPages()
const library = 'https://bilingualexecutive.amrelharony.com/human-ai/'
const chapterNumbers = Array.from({length:13}, (_,i)=>i+1)
function single(html, regex) {
  const matches = [...html.matchAll(regex)]
  assert.equal(matches.length, 1, 'Expected one '+regex)
  return matches[0][1]
}

test('Only a Vercel deployment moves the index behind the public query rewrites',()=>{
  const temp = resolve(tmpdir())
  const work = mkdtempSync(join(temp,'book2-reader-'))
  try {
    mkdirSync(join(work,'scripts'))
    mkdirSync(join(work,'human-ai','chapters'),{recursive:true})
    const files = [
      'scripts/build-human-ai-seo.mjs','human-ai/index.html','human-ai/book.js','human-ai/book.css',
      ...chapterNumbers.map(n=>'human-ai/chapters/'+String(n).padStart(2,'0')+'.html')
    ]
    for (const path of files) copyFileSync(new URL('../'+path,import.meta.url),join(work,path))
    const script = join(work,files[0])
    const home = join(work,files[1])
    const deployed = join(work,'human-ai','reader.html')
    const run = (args,vercel) => execFileSync(process.execPath,[script,...args],{
      cwd:work,env:{...process.env,VERCEL:vercel},windowsHide:true
    })
    const original = readFileSync(home,'utf8')
    run(['--deploy'],'0')
    run(['--preview=preview'],'1')
    assert.equal(readFileSync(home,'utf8'),original)
    assert.equal(existsSync(deployed),false)
    assert.equal(readFileSync(join(work,'preview',files[1]),'utf8'),pages.get('index.html'))
    run(['--deploy'],'1')
    assert.equal(existsSync(home),false)
    assert.equal(readFileSync(deployed,'utf8'),pages.get('index.html'))
    for (const n of chapterNumbers) assert.ok(existsSync(join(work,'human-ai','chapter-'+n+'.html')))
  } finally {
    assert.equal(dirname(resolve(work)),temp)
    rmSync(work,{force:true,recursive:true})
  }
})

test('Book 2 serves a linked contents page and all 13 complete public texts without scripting',()=>{
  assert.equal(pages.size,14)
  const contents = pages.get('index.html').match(/<ol id="catalog">([\s\S]*?)<\/ol>/)[1]
  for (const n of chapterNumbers) {
    assert.ok(contents.includes('href="?chapter='+n+'"'))
    const html = pages.get('chapter-'+n+'.html')
    const file = 'chapters/'+String(n).padStart(2,'0')
    const text = readFileSync(new URL('../human-ai/'+file+'.html', import.meta.url), 'utf8')
    assert.equal(single(html, /<article class="reading"[^>]*>([\s\S]*?)<\/article>/g),text)
    assert.match(html, /<body data-view="read">/)
    assert.doesNotMatch(html, /classList\.add\('opening'\)|id="hero"|id="catalog"|id="book-context-title"/)
    assert.ok(html.includes('href="'+file+'.epub" download') && html.includes('href="'+file+'.pdf" download'))
    assert.ok(html.includes('href="../amr-elharony/" rel="author">Amr Elharony</a>'))
    for(const [,id] of text.matchAll(/<h2 id="([^"]+)"/g)) assert.ok(html.includes('href="#'+id+'"'),id)
    const neighbors = single(html, /<nav class="neighbors"[^>]*>([\s\S]*?)<\/nav>/g)
    for(const neighbor of [n-1,n+1].filter(i=>i>=1&&i<=13)) {
      assert.ok(neighbors.includes('href="./?chapter='+neighbor+'"'))
    }
  }
})

test('Each reader links all chapter titles directly outside the enhanced reading sequence',()=>{
  for (const n of chapterNumbers) {
    const html = pages.get('chapter-'+n+'.html')
    const index = single(html, /<details class="outline chapter-index">([\s\S]*?)<\/details>/g)
    assert.match(index, /<summary>All 13 chapters<\/summary>/)
    const links = [...index.matchAll(/<a href="\.\/\?chapter=(\d+)"( aria-current="page")?>([^<]+)<\/a>/g)]
    assert.deepEqual(links.map(link=>Number(link[1])),chapterNumbers)
    for (const [,number,current,label] of links) {
      const title = single(pages.get('chapter-'+number+'.html'), /<h1[^>]*>([^<]+)<\/h1>/g)
      assert.equal(label,number.padStart(2,'0')+' · '+title)
      assert.equal(Boolean(current),Number(number)===n)
    }
  }
})

test('Reader supplements keep the catalog address while numbered chapters can restore their own',()=>{
  const catalog = pages.get('index.html')
  assert.equal(single(catalog, /<link rel="canonical" href="([^"]+)"/g),library)
  assert.equal(single(catalog, /<meta property="og:url" content="([^"]+)"/g),library)
  const reader = readFileSync(new URL('../human-ai/book.js',import.meta.url),'utf8')
  assert.match(reader, /if \(view === 'read' && chapter\) \{\s+const canonical = \$\('link\[rel=canonical\]'\)/)
})

test('Each chapter has a distinct public identity linked to Amr Elharony, the book and series',()=>{
  const titles=new Set(), descriptions=new Set()
  for (const n of chapterNumbers) {
    const html = pages.get('chapter-'+n+'.html')
    const canonical = library+'?chapter='+n
    const title = single(html, /<title>([^<]+)<\/title>/g)
    const h1 = single(html, /<h1[^>]*>([^<]+)<\/h1>/g)
    assert.ok(title.includes(h1) && title.includes('Amr Elharony'))
    const description = single(html, /<meta name="description" content="([^"]+)"/g)
    titles.add(title)
    descriptions.add(description)
    assert.equal(single(html, /<link rel="canonical" href="([^"]+)"/g),canonical)
    assert.equal(single(html, /<meta name="author" content="([^"]+)"/g),'Amr Elharony')
    assert.match(single(html, /<meta name="robots" content="([^"]+)"/g),/^index,follow/)
    assert.equal(single(html, /<meta property="og:url" content="([^"]+)"/g),canonical)
    for(const property of ['property="og', 'name="twitter']) {
      for (const [key, value] of [['title',title],['description',description]]) {
        assert.equal(single(html,new RegExp('<meta '+property+':'+key+'" content="([^"]+)"','g')),value)
      }
    }
    const data = JSON.parse(single(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))
    const [chapter, breadcrumbs, page] = data['@graph']
    assert.equal(chapter['@id'],canonical+'#chapter')
    assert.equal(chapter['@type'],'Chapter')
    assert.equal(chapter.name,h1)
    assert.equal(chapter.position,n)
    assert.equal(chapter.url,canonical)
    assert.equal(chapter.author['@id'],'https://amrelharony.com/#person')
    assert.equal(chapter.author.url,'https://amrelharony.com/')
    const byline = single(html, /<link rel="author" href="([^"]+)"/g)
    assert.equal(single(html, /<meta property="article:author" content="([^"]+)"/g),byline)
    assert.ok(chapter.author.sameAs.includes(byline))
    assert.equal(page.url,canonical)
    assert.equal(page.mainEntity['@id'],chapter['@id'])
    assert.equal(chapter.mainEntityOfPage['@id'],page['@id'])
    assert.equal(page.breadcrumb['@id'],breadcrumbs['@id'])
    assert.equal(page.author['@id'],chapter.author['@id'])
    const related = single(html, /<aside class="related-reading"[^>]*>([\s\S]+?)<\/aside>/g)
    assert.ok(related.includes(chapter.about.name))
    const destination = single(related, /href="\.\/\?chapter=(\d+)"/g)
    assert.ok(Math.abs(n-Number(destination)) > 1)
    const target = pages.get('chapter-'+destination+'.html')
    assert.ok(target && related.includes(single(target, /<h1[^>]*>([^<]+)<\/h1>/g)))
    assert.equal(chapter.isPartOf['@id'], library+'#book')
    assert.equal(chapter.isPartOf.isPartOf['@id'], new URL('/#series',library).href)
    assert.equal(breadcrumbs['@type'],'BreadcrumbList')
    assert.deepEqual(breadcrumbs.itemListElement.map(el=>el.item),[new URL('/',library).href,library,canonical])
  }
  assert.equal(titles.size,13)
  assert.equal(descriptions.size,13)
})
