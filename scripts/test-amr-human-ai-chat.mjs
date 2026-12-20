import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

function moduleFrom(path) {
  const file = readFileSync(new URL('../'+path, import.meta.url))
  return import('data:text/javascript;base64,' + file.toString('base64'))
}
const {askBook,bestPassage,passages} = await moduleFrom('human-ai/mentor-answers.js')

test('Reading help matches headings and excludes empty or unrelated material',()=>{
  const article={querySelectorAll:()=>[
    {textContent:'Review capacity',id:'ch08-s2',matches:()=>true},
    {textContent:'Too short.',matches:()=>false},
    {textContent:'Measure the number of minutes a reviewer can actually protect for this work.',matches:()=>false}
  ]}
  const list=passages(article)
  assert.equal(list.length,1)
  assert.equal(bestPassage('How can I improve review capacity?',list).id,'ch08-s2')
  assert.equal(bestPassage('weather',list),undefined)
  assert.deepEqual(passages(null),[])
})

test('Book 2 sends only a bounded public reference and question, and accepts split UTF-8 SSE records',async t=>{
  const data = output => 'data: '+JSON.stringify({choices:[{delta:{content:output}}]})
  const stream = new TextEncoder().encode(data('**Volume** ')+'\r\n\r\n'+data('two → review')+'\n\ndata: [DONE]')
  const {signal} = new AbortController()
  t.mock.method(globalThis,'fetch',async (url, options)=>{
    assert.equal(url,'../api/chat')
    assert.equal(options.method,'POST')
    assert.equal(options.signal,signal)
    assert.deepEqual(JSON.parse(options.body),{book:'human-ai',message:'Q'.repeat(500),context:'R'.repeat(3900)})
    return new Response(new ReadableStream({start(ctrl){
      for(const byte of stream) ctrl.enqueue(Uint8Array.of(byte))
      ctrl.close()
    }}))
  })
  assert.equal(await askBook('Q'.repeat(800),'R'.repeat(4000),signal),'Volume two → review')
})

test('Missing service, empty answers and invalid chunks return control to local guidance',async t=>{
  const responses=[new Response('',{status:503}),new Response('data: [DONE]'),new Response('data: invalid')]
  t.mock.method(globalThis,'fetch',async()=>responses.shift())
  for(let i=0;i<3;i++) await assert.rejects(askBook('question','context'))
})

test('The server selects the right volume and retains the same rate check for both',async t=>{
  const key=process.env.CHAT_API_KEY
  process.env.CHAT_API_KEY='test-only'
  t.after(()=>{ if (key===undefined) delete process.env.CHAT_API_KEY; else process.env.CHAT_API_KEY=key })
  const {default:handler}=await moduleFrom('api/chat.js')
  const requests=[]
  let checks=0
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if (url.endsWith('/rpc/chat_rate_check')) {
      checks++
      return Response.json({allowed:checks<3})
    }
    requests.push(JSON.parse(options.body))
    return new Response('data: [DONE]')
  })
  const ask=book=>handler(new Request('https://example.test/api/chat',{method:'POST',body:JSON.stringify({book,message:'What is the main idea?',context:'Current chapter'})}))
  assert.equal((await ask('human-ai')).status,200)
  assert.equal((await ask()).status,200)
  assert.equal((await ask('human-ai')).status,429)
  assert.equal(checks,3)
  assert.equal(requests.length,2)
  assert.match(requests[0].messages[0].content,/Leading Human–AI Teams/)
  assert.doesNotMatch(requests[1].messages[0].content,/Leading Human–AI Teams/)
  assert.equal(JSON.parse(requests[0].messages.at(-1).content).reference,'Current chapter')
})

test('Selected passages use the highlighted sentence and supporting points in the same section',async()=>{
  const {readingNote} = await moduleFrom('human-ai/mentor-answers.js')
  const lesson={hint:'Identify the owner.',hints:{a:'A capacity shortage changes the queue.',b:'Check the proposed permission first.'}}
  const first=readingNote(lesson,'capacity shortage')
  const second=readingNote(lesson,'proposed permission')
  assert.match(first,/changes the queue/)
  assert.match(second,/permission first/)
  assert.notEqual(first,second)
})

test('Common follow-ups stay local and longer questions remain questions',async()=>{
  const {localIntent} = await moduleFrom('human-ai/mentor-answers.js')
  for (const [text,action] of [
    ['Please explain my result?','result'],['What does my score mean?','result'],
    ['What if?','scenario'],['Explain this card','card'],['How to use it','how'],
    ['Two perspectives','perspectives'],['Find a tool','browse'],['What has changed?','change'],
    ['Explain selected text','idea'],['What should I enter here?','field']
  ]) assert.equal(localIntent(text),action,text)
  assert.equal(localIntent('What if the reviewer is absent tomorrow?'),undefined)
})

test('A card hint does not repeat an unrevealed answer and an explanation includes it',async()=>{
  const {cardNote} = await moduleFrom('human-ai/mentor-answers.js')
  const lesson={takeaway:'Trace the decision.',hints:{a:'Review capacity is 32 minutes.'}}
  const card={question:'How much review capacity is available?',answer:'32 minutes'}
  assert.doesNotMatch(cardNote(lesson,card),/32 minutes/)
  assert.match(cardNote(lesson,{...card,revealed:true}),/32 minutes/)
})
