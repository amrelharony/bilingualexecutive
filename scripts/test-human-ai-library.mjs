import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

const root = new URL('../human-ai/', import.meta.url)
const read = name => readFileSync(new URL(name, root), 'utf8')
const binary = name => readFileSync(new URL(name, root))
const ids = Array.from({length:13}, (_,i) => String(i+1).padStart(2, '0'))
const extras = JSON.parse(read('extras/index.json'))
const fragments = new Map([
  ...ids.map(id => ['chapter=' + Number(id),read('chapters/'+id+'.html')]),
  ...extras.map(({id}) => ['extra='+id,read('extras/'+id+'.html')])
])

test('The series offers the full book and all chapters as EPUB and PDF', () => {
  const home = read('../index.html')
  const book = read('index.html')
  assert.match(home,/href="\?section=ebook"/)
  assert.match(home,/href="human-ai\/"/)
  const schema = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])
  const metadata = schema(book)
  assert.deepEqual(schema(home).hasPart.find(part=>part.position===2).encoding,metadata.encoding)
  for (const [ext,type] of [['epub','application/epub+zip'],['pdf','application/pdf']]) {
    const file = 'leading-human-ai-teams.'+ext
    assert.ok(home.includes('href="human-ai/'+file+'" download'))
    assert.ok(book.includes('href="'+file+'" download'))
    assert.ok(metadata.encoding.some(media=>media.encodingFormat===type && media.contentUrl===metadata.url+file))
  }
  assert.equal(fragments.size,30)
  assert.equal(new Set(extras.map(item => item.id)).size,17)
  for (const {title,before} of extras) {
    assert.ok(title && Number.isInteger(before) && before >= 1 && before <= 14)
  }
  for (const name of ['leading-human-ai-teams.pdf',...ids.map(id => 'chapters/'+id+'.pdf')]) {
    assert.equal(binary(name).subarray(0,5).toString(),'%PDF-', name)
  }
  for (const name of ['leading-human-ai-teams.epub',...ids.map(id => 'chapters/'+id+'.epub')]) {
    const file = binary(name)
    assert.equal(file.readUInt32LE(0),0x04034b50)
    assert.ok(file.subarray(0,120).includes('application/epub+zip'), name)
    assert.ok(file.includes('META-INF/container.xml'), name)
  }
})

test('The chapter reader has complete assets and working internal references', () => {
  let figures = 0
  for (const [current,html] of fragments) {
    assert.doesNotMatch(html, /<script|<iframe|<object|<form|<style| on\w+=|\uFFFD/i)
    const anchors = Array.from(html.matchAll(/ id="([^"]+)"/g),m=>m[1])
    assert.equal(new Set(anchors).size, anchors.length, current)
    for (const [,path] of html.matchAll(/<img src="([^"]+)"/g)) {
      assert.match(path,/^chapters\/\d+-\d+\.png$/)
      assert.ok(binary(path).length > 500, path)
      figures++
    }
    for (const [,url] of html.matchAll(/ href="([^"]+)"/g)) {
      if (url.startsWith('https://')) continue
      assert.match(url,/^[?#]/)
      const [route,hash] = url.split('#')
      const target = fragments.get(route ? route.slice(1) : current)
      assert.ok(target, current+' → '+url)
      if (hash) assert.ok(target.includes('id="'+hash+'"'), current+' → '+url)
    }
  }
  assert.equal(figures,19)
})

test('All Academy chapters have study files, and remote assets use only the public R2 origin', async () => {
  const {intro,media} = await import('data:text/javascript;base64,'+binary('media.js').toString('base64'))
  const site = read('../js/app.js').match(/https:\/\/pub-[a-z0-9]+\.r2\.dev/)[0]
  const urls = new Set()
  function verify(url, prefix) {
    const parsed = new URL(url)
    assert.equal(parsed.origin,site)
    assert.ok(parsed.pathname.startsWith('/human-ai/'+prefix))
    assert.match(basename(url),/^[a-z]+-[a-f0-9]{10}\.(?:mp4|m4a|pdf|png)$/)
    assert.ok(!urls.has(url))
    urls.add(url)
  }
  verify(intro,'intro-')
  assert.equal(media.length,13)
  let count = 0
  for (const [i,id] of ids.entries()) {
    const html = read('study/'+id+'.html')
    assert.match(html,/Content-Security-Policy/)
    assert.doesNotMatch(html,/adguard|downloadToken|<script[^>]+src=/i)
    const cards = JSON.parse(read('study/'+id+'.json'))
    assert.ok(cards.length && cards.every(pair=>pair.length===2 && pair.every(word=>word.trim())))
    count += cards.length
    for (const type of ['audio','video','slides','deck','mindmap','infographic']) {
      if (type === 'video' && id === '09') continue
      verify(media[i][type],'ch'+id+'/'+type+'-')
    }
  }
  assert.equal(count,599)
  assert.equal(urls.size,78)
  assert.equal(media[8].video,null)
})
