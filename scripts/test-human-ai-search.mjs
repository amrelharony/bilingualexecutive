// Book 2's chat finds a chapter, a tool, a section or a glossary term. These
// tests run the shipped search and list over the shipped pages.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {searchFile, searchIndex} from './build-human-ai-search.mjs'

const source = path => readFileSync(new URL('../human-ai/'+path, import.meta.url),'utf8')
const load = path => import('data:text/javascript;base64,'+Buffer.from(source(path)).toString('base64'))
const {searchBook, indexRows, stem, groups} = await load('mentor-search.js')
const {lessons} = await load('amr-lessons.js')
const chapters = JSON.parse(source('book.js').match(/^const chapters = (\[[\s\S]*?^\])/m)[1])
const mentor = source('mentor.js')
const files = ['tools','radar','forge','search-index']
const wait = () => new Promise(resolve=>setTimeout(resolve))

// The headings and text of a published page, as the reader page holds them.
function pageOf(path) {
  return {querySelectorAll:()=>Array.from(source(path).matchAll(/<(h2|h3|p|li)\b(?:[^>]*\bid="([^"]+)")?[^>]*>([\s\S]*?)<\/\1>/g), ([,tag,id,html])=>({
    id, textContent:html.replace(/<[^>]+>/g,''), matches:name=>name===tag
  })).filter(el=>el.id || !el.matches('h2'))}
}
// The catalogue part of mentor.js on a page made of plain objects.
function catalogue({page, chapter=0, extra, missing=[]}={}) {
  const element = (tag='',text='') => ({tag,textContent:text || '',children:[],hidden:true,
    append(...items) { this.children.push(...items) }, replaceChildren(...items) { this.children=items },
    focus() { env.document.activeElement=this }, querySelector:()=>env.back})
  const env = {document:{activeElement:null},back:element('button'),search:{value:''},summary:element('p'),matches:element('div'),catalog:element('section'),
    article:page && pageOf(page),chapters,lessons,view:'read',chapter,extra,searchBook,indexRows,input:{},voice:{stop() {}},reactions:[],
    link:(n,mode='read')=>'?chapter='+n+(mode==='read' ? '' : '&view='+mode),node:element,button:element('button'),$:()=>env.button,
    react:kind=>env.reactions.push(kind),matchMedia:()=>({matches:true}),resetPanels:focus=>{env.catalog.hidden=true; if (focus) env.back.focus()},
    module:async path=>{ const name=path.slice(2,-3); if (missing.includes(name)) throw Error('offline'); return load(name+'.js') }}
  const from = mentor.indexOf('  let rows, readyGroups = 0'), to = mentor.indexOf("  $('[data-clear]').onclick",from)
  assert.ok(from>0 && to>from)
  runInNewContext(mentor.slice(from,to).replaceAll('import(','module(')+'\nthis.browse=browse; this.closeCatalog=closeCatalog; this.all=()=>rows',env)
  env.links = () => env.matches.children.filter(el=>el.tag==='a').map(({textContent,href})=>({label:textContent,href}))
  return env
}
async function opened(options) {
  const env = catalogue(options)
  env.browse('')
  await wait(); await wait()
  return env
}
const {all} = await opened()
const rows = Array.from(all())
const find = query => searchBook(query,rows)
const first = query => find(query).rows[0]
const chapterRows = query => find(query).rows.filter(row=>row.group==='Chapters').map(row=>row.chapter)

test('The list of section names is up to date with the published pages',()=>{
  assert.equal(source('search-index.js'),searchFile(),'run node scripts/build-human-ai-search.mjs')
  const {sections,pages,topics} = searchIndex()
  assert.equal(sections.length,13)
  assert.ok(topics.every(list=>list.length>3))
  const names = sections.flat().map(([name])=>name)
  assert.equal(new Set(names).size,names.length)
  assert.ok(!names.some(name=>/diagnostic|chapter sources|resistance playbook/i.test(name)),'a heading every chapter has is left out')
  assert.ok(pages.find(({title})=>title==='Glossary').sections.length>25)
})

test('Chat finds everything by its own name',()=>{
  assert.equal(rows.filter(row=>!row.index).length,36)
  for (const row of rows) assert.ok(find(row.name).rows.some(found=>found.label===row.label && found.href===row.href),row.label)
  for (const [i,[name]] of chapters.entries()) assert.equal(first(name).chapter,i+1,name)
  for (const {group} of rows) assert.ok(groups.includes(group),group)
  assert.equal(first('near miss').href,'?extra=25#near-miss')
  assert.equal(first('timeout').href,'?chapter=6#ch06-s8')
  assert.equal(first('Regulatory questions').href,'?extra=27')
})

test('A list without search words has the chapters and tools, not every section',()=>{
  assert.equal(find('').rows.length,36)
  assert.equal(find('What is the book about?').rows.length,36)
  for (const mark of ['?','…','؟']) assert.equal(find(mark).rows.length,0,mark)
})

test('Chapters are found by number, in figures or in words',()=>{
  for (let n=1;n<=13;n++) for (const query of ['chapter '+n,'Ch. '+n,'What does chapter '+n+' say?',String(n)])
    assert.deepEqual(chapterRows(query),[n],query)
  for (const [query,ids] of [['chapter eight',[8]],['the eighth chapter',[8]],['11th chapter',[11]],['last chapter',[13]],['chapters 2 and 3',[2,3]],
    ['chapters 2-4',[2,3,4]],['chapters 2, 3 & 5',[2,3,5]],['compare chapter 2 with chapter 5',[2,5]],['chapter 99',[]],
    ['chapters 1 through 4',[1,2,3,4]],['first three chapters',[1,2,3]],['last two chapters',[12,13]],['chapter no. 8',[8]],['chapter number eight',[8]],
    ['go to 8',[8]],['الفصل 8',[8]],['الفصل ٨',[8]]])
    assert.deepEqual(chapterRows(query),ids,query)
  assert.equal(first('Chapter 6 permissions').chapter,6)
  assert.ok(find('chapter 6 permissions').rows.every(row=>row.chapter===6))
  const near = find('chapter 8 spreadsheets')
  assert.deepEqual([near.close,near.rows[0].chapter],[true,8])
})

test('A question finds the topic in the words the reader uses',()=>{
  for (const [query,n] of [['prioritise',7],['prioritize',7],['priority',7],['coordinate',7],['delegating',5],['autonomous',6],['enforcement',6],
    ['boundary',6],['failure',11],['How do I improve review capacity?',8],['إيه هي capacity',8],['backlog',7],['Who can challenge the result?',4],['judgement',8],['judgment',8],['evals',9]])
    assert.equal(first(query)?.chapter,n,query)
  assert.deepEqual(chapterRows('prompt injection'),[9,10],'the printed index names the chapters')
  assert.deepEqual(find('what does FACTS stand for').rows.filter(row=>row.index)[0].label,'FACTS · Glossary')
  for (const [a,b] of [['priority','prioritisation'],['delegate','delegation'],['autonomous','autonomy'],['planning','plans'],['agreed','agreement'],['capability','capable']])
    assert.equal(stem(a),stem(b),a+' '+b)
  assert.equal(first('regulation').href,'?extra=27')
  for (const [a,b] of [['party','part'],['mission','miss'],['offer','off'],['meeting','meet'],['story','stored'],['art','article'],['process','processor'],['case','cause'],['risk','rise']]) assert.notEqual(stem(a),stem(b),a+' '+b)
})

test('Short words match whole, and nothing is offered for a subject the book does not have',()=>{
  for (const query of ['What is the capital of France?','weather','مراجعة','art','rev','party','third-party','mission','page 40'])
    assert.deepEqual(find(query).rows,[],query)
  const near = find('protect reviewer judgment from spreadsheets')
  assert.equal(near.close,true)
  assert.ok(near.rows.length && near.rows.length<=8)
  assert.ok(find('capacity').rows.filter(row=>row.index).length<=8)
  assert.deepEqual(find('delivery metrics').rows.map(row=>row.href),['?extra=27'],'the page a section is on is not its name')
  const typed = searchBook('rev',rows,true)
  assert.ok(typed.partial && typed.rows.some(row=>row.chapter===8),'the last word is still being typed')
})

test('Sections of the open page come first, once',async()=>{
  const env = await opened({page:'chapters/08.html',chapter:8})
  const open = Array.from(env.all())
  const found = searchBook('review capacity envelope',open)
  assert.deepEqual([found.close,found.rows[0].label,found.rows[0].href],[false,'The review capacity envelope','#ch08-s9'])
  assert.equal(found.rows.filter(row=>row.href.endsWith('#ch08-s9')).length,1)
  assert.ok(searchBook('capacity',open).rows.filter(row=>row.section).length<=4)
  for (const query of ['chapter 8','']) assert.ok(searchBook(query,open).rows.every(row=>!row.section),query)
  const near = searchBook('capacity spreadsheet',open)
  assert.equal(near.close,true)
  assert.equal(new Set(near.rows.map(row=>row.href.split('#')[1] || row.href)).size,near.rows.length,'a section is offered once')
  const glossary = Array.from((await opened({page:'extras/25.html',extra:{id:'25',title:'Glossary'}})).all())
  assert.deepEqual(searchBook('near miss',glossary).rows.map(row=>row.href),['#near-miss'])
})

test('Typed words reach the list as links that open what they name',async()=>{
  const env = catalogue()
  const typedIn = env.document.activeElement = {isConnected:true,offsetParent:{},focus() { env.document.activeElement=this }}
  env.browse('review\ncapacity')
  assert.equal(env.search.value,'review capacity','the search box holds one line')
  assert.equal(env.catalog.hidden,false)
  assert.equal(env.document.activeElement,env.summary)
  assert.deepEqual(env.reactions,['guide'])
  await wait(); await wait()
  const links = env.links()
  assert.match(env.summary.textContent,/^\d+ matches$/)
  assert.deepEqual(links[0],{label:'8 · '+chapters[7][0],href:'?chapter=8'})
  assert.ok(links.some(({label,href})=>label==='Review capacity planner · Ch. 8' && href==='?chapter=8&view=tools'))
  assert.ok(links.some(({href})=>href==='?chapter=8#ch08-s9'))
  const titles = env.matches.children.filter(el=>el.tag==='h4').map(el=>el.textContent)
  assert.deepEqual(titles,groups.filter(name=>titles.includes(name)),'each group is listed once and in order')
  env.search.value='rev'; env.search.oninput()
  assert.match(env.summary.textContent,/ so far$/)
  env.closeCatalog()
  assert.equal(env.document.activeElement,typedIn,'focus goes back to the control the reader left')
})

test('A list without results says so, and a missing file does not stop the search',async()=>{
  const env = catalogue()
  env.browse('weather')
  assert.equal(env.summary.textContent,'Searching…')
  await wait(); await wait()
  assert.match(env.summary.textContent,/^No matches\. Try one topic/)
  assert.deepEqual(env.links(),[])
  const offline = await opened({missing:files})
  offline.browse('capacity')
  assert.equal(offline.links()[0].href,'?chapter=8')
  assert.deepEqual(offline.links().slice(-3).map(({href})=>href),['?view=tools','?view=radar','?view=forge'])
})

test('A window opened before this update keeps every name it imports',async()=>{
  const old = await load('mentor-answers.js')
  for (const name of ['bestPassage','passages','askBook','localIntent','cardNote','readingNote']) assert.equal(typeof old[name],'function',name)
  await assert.rejects(old.askBook('question','',null))
  const worker = source('sw.js')
  for (const [,path] of mentor.matchAll(/(?:from |import\()'\.\/([a-z-]+\.js)'/g)) assert.ok(worker.includes("'"+path+"'"),path+' is saved with the rest')
})
