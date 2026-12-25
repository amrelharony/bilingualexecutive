import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../human-ai/sw.js', import.meta.url),'utf8')
const root = 'https://book.test/human-ai/'

function worker(saved, savedKey = root) {
  const timers = new Map()
  const handlers = {}
  const pending = []
  const store = { match: async key => key === savedKey ? saved : null }
  const self = { location: root+'sw.js', addEventListener: (k,fn)=>{ handlers[k]=fn } }
  runInNewContext(source, {
    self, URL, Response, AbortController,
    caches:{open:async()=>store},
    setTimeout(fn,ms){timers.set(ms,fn); return ms},
    clearTimeout(ms){timers.delete(ms)},
    fetch(request,{signal}){
      return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)))
    }
  })
  return {
    advance(ms){timers.get(ms)()},
    finished(){return Promise.all(pending)},
    request(path, options={}){
      let reply
      handlers.fetch({
        request:{url:root+path,headers:new Headers(),mode:'navigate',method:'GET',...options},
        waitUntil:promise=>pending.push(promise),
        respondWith:promise=>{reply=promise}
      })
      return reply
    }
  }
}

test('Book 2 can retry the original route when installation left its cache empty',async()=>{
  const w = worker()
  const reply = w.request('?chapter=3&view=tools')
  w.advance(2500)
  w.advance(12000)
  const response = await reply
  assert.equal(response.status,503)
  assert.equal(response.headers.get('cache-control'),'no-store')
  const text = await response.text()
  assert.match(text,/<a href="">Try again<\/a>/)
  for (const type of ['epub','pdf']) assert.ok(text.includes('href="leading-human-ai-teams.'+type+'"'))
  assert.doesNotMatch(text,/chapter=3/)
  await w.finished()
})

test('A saved Book 2 page wins early and the abandoned network request ends',async()=>{
  const saved = new Response('saved')
  const w = worker(saved)
  const reply = w.request('?view=radar')
  w.advance(2500)
  assert.equal(await reply,saved)
  w.advance(12000)
  await w.finished()
})

test('The public Book 2 cache skips private or unrelated resources',()=>{
  const w = worker()
  for(const path of ['../','study/03.mp3','leading-human-ai-teams.epub','leading-human-ai-teams.pdf','../api/results','book.js?code=x']){
    assert.equal(w.request(path),undefined)
  }
  assert.equal(w.request('book.js',{headers:new Headers({authorization:'test'})}),undefined)
  assert.equal(w.request('?chapter=1',{method:'POST'}),undefined)
})

test('Mobile navigation bypasses stale day-long CSS caches, including offline readers',async()=>{
  const url = '../assets/amr-network.css?v=mobile-3'
  for(const path of ['index.html','human-ai/index.html','amr-elharony/index.html','the-bilingual-executive/index.html']){
    const file = readFileSync(new URL('../'+path,import.meta.url),'utf8')
    assert.ok(file.includes('href="'+(path==='index.html' ? url.slice(3) : url)+'"'),path)
  }
  const cached = new Response('saved stylesheet')
  const w = worker(cached, new URL(url,root).href)
  assert.equal(w.request('../assets/amr-network.css?v=unrelated'),undefined)
  const reply=w.request(url,{mode:'cors'})
  w.advance(500)
  assert.equal(await reply,cached)
  w.advance(12000)
  await w.finished()
})

test('Only supported public companion URLs enter the separate presentation cache',async()=>{
  const w=worker()
  assert.equal(w.request('../assets/companion/life/reading.webp?v=other'),undefined)
  assert.equal(w.request('../js/mascot/amr-skeleton.js?v=films-2&session=example'),undefined)
  assert.equal(w.request('../api/amr-weather'),undefined)
  const reply=w.request('../js/mascot/amr-skeleton.js?v=films-2',{mode:'cors'})
  w.advance(500)
  w.advance(12000)
  await assert.rejects(reply)
  await w.finished()
})

test('Amr\'s drawings work offline without caching reader queries or unrelated files',async()=>{
  const base='../assets/companion/'
  for (const path of ['motion/talk.webp','motion/copy-quote.webp','motion/stand.webp','tools/roi.webp']) {
    const saved=new Response('saved'), drawing=base+path+'?v=figure-6'
    const w=worker(saved,new URL(drawing,root).href)
    assert.equal(w.request(base+path+'?session=private'),undefined)
    const reply=w.request(drawing,{mode:'cors'})
    w.advance(500)
    assert.equal(await reply,saved)
    w.advance(12000)
    await w.finished()
  }
  // The body assembled from parts belongs to the gallery, not to the reader.
  for (const path of ['../assets/amr-279/renderer.js','../assets/amr-279/limbs.webp','../assets/companion/private.json']) {
    assert.equal(worker().request(path),undefined)
  }
})

test('A saved reader serves the same chapter offline without leaking into tools or retaining query strings',async()=>{
  const handlers = {}
  const saved = new Map([[root,new Response('catalog')]])
  let online = true
  const page = '<article data-chapter="7">Chapter seven</article>'
  runInNewContext(source,{
    self:{location:root+'sw.js', addEventListener:(key,fn)=>{handlers[key]=fn}},
    URL,Response,AbortController,setTimeout:()=>0,clearTimeout(){},
    caches:{open:async()=>({
      match:async url=>saved.get(url)?.clone(),
      put:async (url,response)=>saved.set(url,response)
    })},
    async fetch(){
      if (!online) throw Error('Offline')
      return new Response(page,{headers:{'content-type':'text/html'}})
    }
  })
  const navigate = async search=>{
    let reply
    const pending = []
    handlers.fetch({
      request:{url:root+search,method:'GET',mode:'navigate',headers:new Headers()},
      waitUntil:job=>pending.push(job), respondWith:job=>{reply=job}
    })
    await Promise.all(pending)
    return (await reply).text()
  }
  await navigate('?chapter=7&token=private')
  await navigate('?chapter=8')
  assert.equal(saved.size,1)
  assert.equal(await navigate('?chapter=07&resume=1'),page)
  assert.deepEqual([...saved.keys()], [root,root+'chapter-7.html'])
  online = false
  assert.equal(await navigate('?chapter=7'),page)
  assert.equal(await navigate('?chapter=07'),page)
  assert.equal(await navigate('?chapter=7&resume=1'),page)
  for(const route of ['?chapter=7&view=tools','?chapter=7&view=academy','?chapter=8','']){
    assert.equal(await navigate(route),'catalog')
  }
})

test('Book 2 restores missing interface files together without using legacy scripts',async()=>{
  const handlers = {}
  const stores = new Map()
  const requested = []
  const self = { location: root+'sw.js', addEventListener:(key,fn)=>{handlers[key]=fn}, skipWaiting(){} }
  const caches = { async open(name){
    if (!stores.has(name)) stores.set(name,new Map())
    const files = stores.get(name)
    return { match:async url=>files.get(url), put:async (url,response)=>files.set(url,response) }
  }}
  let online = true
  let landing = '<a href="leading-human-ai-teams.epub" download>Download EPUB</a>'
  runInNewContext(source,{
    self,URL,Response,AbortSignal,AbortController,caches,setTimeout:()=>0,clearTimeout(){},
    async fetch(url){
      if (!online || typeof url !== 'string') throw Error('Offline')
      requested.push(url)
      const type = url.endsWith('.css') ? 'text/css' : url.endsWith('.js') ? 'text/javascript' : 'text/html'
      return new Response(url===root ? landing : 'current',{headers:{'content-type':type}})
    }
  })
  const old = await caches.open('human-ai-public-v1')
  await old.put(root+'labs.js',new Response('obsolete'))
  const pending = []
  const waitUntil = job=>pending.push(job)
  handlers.install({waitUntil})
  await assert.rejects(pending.pop(),/Missing book download/)
  assert.equal(stores.get('human-ai-interface-v45').size,0)
  landing += '<a href="leading-human-ai-teams.pdf" download>Download PDF</a>'
  handlers.install({waitUntil})
  await Promise.all(pending)
  const snapshot = stores.get('human-ai-interface-v45')
  assert.ok(snapshot.has(root) && snapshot.has(root+'labs.js') && snapshot.has(root+'scene.js') && snapshot.has(root+'mentor.js'))
  const size = snapshot.size
  const read = file=>{
    let reply
    handlers.fetch({request:{url:root+file,method:'GET',headers:new Headers()},waitUntil,respondWith:p=>{reply=p}})
    return reply
  }
  snapshot.clear()
  requested.length = 0
  // Simulate a storage eviction and two slow foreground requests.
  await Promise.all([assert.rejects(read('labs.js')),assert.rejects(read('mentor.js'))])
  await Promise.all(pending)
  assert.equal(requested.length,size)
  assert.equal(snapshot.size,size)
  online = false
  assert.equal(await (await read('labs.js')).text(),'current')
  await Promise.all(pending)
})
