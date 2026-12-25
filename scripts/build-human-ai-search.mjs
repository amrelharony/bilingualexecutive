// Collect the names Book 2's chat can find: every section heading, the glossary,
// the pages after the chapters, and the topics listed in the printed index.
// Run it after a chapter or an extra page changes. A test fails when it is behind.
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const root = new URL('../human-ai/', import.meta.url)
const read = path => readFileSync(new URL(path,root),'utf8')
const text = html => html.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&(?:nbsp|#160);/g,' ')
  .replace(/&(?:#39|#x27|rsquo);/g,'’').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim()
const headings = html => [...html.matchAll(/<h2\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)].map(([,id,name])=>[text(name),id])

export function searchIndex() {
  const extras = JSON.parse(read('extras/index.json'))
  const chapters = Array.from({length:13},(_,i)=>headings(read('chapters/'+String(i+1).padStart(2,'0')+'.html')))
  // A heading that most chapters carry says nothing about one of them.
  const count = new Map()
  for (const [name] of chapters.flat()) count.set(name,(count.get(name) || 0)+1)
  const sections = chapters.map(list=>list.filter(([name])=>count.get(name)===1))
  const pages = extras.map(({id,title})=>({id,title,sections:headings(read('extras/'+id+'.html'))}))
  // The printed index and the framework finder name the chapters for each topic.
  const topics = Array.from({length:13},()=>[])
  for (const [,entry] of read('extras/28.html').matchAll(/<li>([\s\S]*?)<\/li>/g)) {
    const topic = text(entry.match(/<strong>([\s\S]*?)<\/strong>/)[1]).replace(/\.$/,'')
    for (const [,n] of entry.matchAll(/\?chapter=(\d+)"/g)) topics[n-1].push(topic)
  }
  let n = 0
  for (const [,entry] of read('extras/29.html').matchAll(/<p>([\s\S]*?)<\/p>/g)) {
    n = Number(entry.match(/\?chapter=(\d+)"/)?.[1] || n)
    const name = text(entry).match(/^(?:Method|Tool view|Diagnostic): (.+)$/)?.[1]
    if (n && name) topics[n-1].push(name)
  }
  return {sections,pages,topics}
}

const list = items => '[\n'+items.map(item=>'  '+JSON.stringify(item)).join(',\n')+'\n]\n'
export function searchFile() {
  const {sections,pages,topics} = searchIndex()
  return '// Made by scripts/build-human-ai-search.mjs from the published pages. Do not edit.\n'+
    '// Section names of each chapter with their place on the page.\nexport const sections = '+list(sections)+
    '// The pages around the chapters, with their sections.\nexport const pages = '+list(pages)+
    '// What the printed index and the framework finder list for each chapter.\nexport const topics = '+list(topics)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL('search-index.js',root),searchFile())
  console.log('human-ai/search-index.js written')
}
