import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../human-ai/sw.js', import.meta.url),'utf8')
const root = 'https://book.test/human-ai/'

function worker(saved) {
  const timers = new Map()
  const handlers = {}
  const pending = []
  const store = { match: async key => key === root ? saved : null }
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
  for(const path of ['../','study/03.mp3','leading-human-ai-teams.epub','../api/results','book.js?code=x']){
    assert.equal(w.request(path),undefined)
  }
  assert.equal(w.request('book.js',{headers:new Headers({authorization:'test'})}),undefined)
  assert.equal(w.request('?chapter=1',{method:'POST'}),undefined)
})

test('Only supported public companion URLs enter the separate presentation cache',async()=>{
  const w=worker()
  assert.equal(w.request('../assets/companion/life/reading.webp?v=other'),undefined)
  assert.equal(w.request('../js/mascot/amr-skeleton.js?v=11-1&session=example'),undefined)
  assert.equal(w.request('../api/chat'),undefined)
  const reply=w.request('../js/mascot/amr-skeleton.js?v=11-1',{mode:'cors'})
  w.advance(500)
  w.advance(12000)
  await assert.rejects(reply)
  await w.finished()
})
