import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

function moduleFrom(path) {
  const file = readFileSync(new URL('../'+path, import.meta.url))
  return import('data:text/javascript;base64,' + file.toString('base64'))
}
const {bestPassage,passages} = await moduleFrom('human-ai/mentor-answers.js')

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
    ['Hello Amr!','welcome'],['Hi there','welcome'],['Hello there Amr','welcome'],['Thank you','thanks']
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
