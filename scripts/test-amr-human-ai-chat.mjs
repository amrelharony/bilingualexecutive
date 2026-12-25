import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

function moduleFrom(path) {
  const file = readFileSync(new URL('../'+path, import.meta.url))
  return import('data:text/javascript;base64,' + file.toString('base64'))
}
const {bestPassage,passages,searchBook,fold} = await moduleFrom('human-ai/mentor-answers.js')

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

// The rows that chat builds from the shipped chapters, lessons and tools.
const {lessons} = await moduleFrom('human-ai/amr-lessons.js')
const {tools} = await moduleFrom('human-ai/tools.js')
const {radar} = await moduleFrom('human-ai/radar.js')
const {forge} = await moduleFrom('human-ai/forge.js')
const source = path => readFileSync(new URL('../'+path, import.meta.url),'utf8')
const chapters = runInNewContext(source('human-ai/book.js').match(/const chapters = (\[[\s\S]*?\n\])/)[1])
const mentor = source('human-ai/mentor.js')
function catalog(page='') {
  const article = !page ? null : {querySelectorAll:()=>Array.from(source(page).matchAll(/<(h2|h3|p|li)(?: id="([^"]+)")?[^>]*>([\s\S]*?)<\/\1>/g), ([,tag,id,html])=>({
    id, textContent:html.replace(/<[^>]+>/g,''), matches:name=>name===tag
  })).filter(el=>el.id || !el.matches('h2'))}
  const env = {article,chapters,lessons,fold,rows:null,link:(n,view)=>view+n}
  const start = mentor.indexOf('      rows = []\n'), end = mentor.indexOf('      const collect = ',start)
  assert.ok(start>0 && end>start)
  runInNewContext(mentor.slice(start,end),env)
  for (const [group,list] of Object.entries({'Chapter tools':tools,Radar:radar,Forge:forge})) list.forEach((tool,i)=>{
    const n = tool.chapter || i+1
    env.rows.push({group,label:tool.name,chapter:n,search:fold(group+' chapter '+n+' '+tool.name+' '+tool.description)})
  })
  return Array.from(env.rows)
}

test('Chat finds a chapter or tool by its number, its name or a plain question',()=>{
  const rows=catalog()
  const find=query=>searchBook(query,rows)
  assert.equal(rows.length,36)
  for (const {label} of rows) assert.ok(find(label).rows.some(row=>row.label===label),label)
  assert.equal(find('').rows.length,rows.length)
  assert.equal(find('What is the book about?').rows.length,rows.length,'a question that names nothing lists everything')
  for (let n=1;n<=13;n++) {
    for (const query of ['chapter '+n,'Ch. '+n,String(n)]) {
      const chapters=find(query).rows.filter(row=>row.group==='Chapters')
      assert.deepEqual(chapters.map(row=>row.chapter),[n],query)
    }
    const [first]=find(chapters[n-1][0]).rows
    assert.equal(first.chapter,n,chapters[n-1][0])
  }
  assert.equal(find('How do I improve review capacity?').rows[0].chapter,8)
  assert.equal(find('إيه هي capacity').rows[0].chapter,8)
  assert.ok(find('backlog').rows.some(row=>row.chapter===7),'the supporting notes count when no name fits')
})

test('Chat says so when nothing matches, and marks a partial match',()=>{
  const rows=catalog()
  for (const query of ['What is the capital of France?','weather','مراجعة','chapter 99'])
    assert.deepEqual(searchBook(query,rows).rows,[],query)
  const near=searchBook('protect reviewer judgment from spreadsheets',rows)
  assert.equal(near.close,true)
  assert.ok(near.rows.length && near.rows.length<=8)
  const capped=searchBook('chapter 8 spreadsheets',rows)
  assert.deepEqual([capped.close,capped.rows[0].chapter],[true,8])
})

test('Sections of the open page come first and only for words they hold',()=>{
  const rows=catalog('human-ai/chapters/08.html')
  const found=searchBook('review capacity envelope',rows)
  assert.deepEqual([found.close,found.rows[0].label,found.rows[0].href],[false,'The review capacity envelope','#ch08-s9'])
  assert.ok(searchBook('capacity',rows).rows.filter(row=>row.section).length<=4)
  assert.ok(searchBook('chapter 8',rows).rows.every(row=>!row.section))
  assert.ok(searchBook('',rows).rows.every(row=>!row.section))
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
    ['Explain selected text','idea'],['What should I enter here?','field'],
    ['Hello Amr!','welcome'],['Thank you','thanks']
  ]) assert.equal(localIntent(text),action,text)
  assert.equal(localIntent('What if the reviewer is absent tomorrow?'),undefined)
  assert.equal(localIntent('Thanks, but who approves it?'),undefined)
})

test('A card hint does not repeat an unrevealed answer and an explanation includes it',async()=>{
  const {cardNote} = await moduleFrom('human-ai/mentor-answers.js')
  const lesson={takeaway:'Trace the decision.',hints:{a:'Review capacity is 32 minutes.'}}
  const card={question:'How much review capacity is available?',answer:'32 minutes'}
  assert.doesNotMatch(cardNote(lesson,card),/32 minutes/)
  assert.match(cardNote(lesson,{...card,revealed:true}),/32 minutes/)
})
