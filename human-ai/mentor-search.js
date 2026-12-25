// Everything typed in Book 2's chat is matched here, on the reader's device.
// Nothing in this file sends a question anywhere.
export const fold = text => String(text || '').normalize('NFKC').toLowerCase()
  .replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()

const filler = /^(?:a|an|the|and|or|of|on|in|to|for|from|with|by|at|as|is|are|was|be|been|am|do|does|did|done|can|could|would|should|will|shall|may|might|must|i|im|ive|id|me|my|we|our|us|you|your|it|its|they|them|their|he|she|his|her|this|that|these|those|there|here|what|whats|when|where|which|why|who|how|if|about|into|than|then|so|but|not|no|yes|please|find|show|give|get|need|want|like|help|search|look|looking|open|go|take|read|use|using|make|have|has|had|any|some|all|more|most|much|many|best|good|way|ways|between|difference|different|mean|means|explain|explains|summari[sz]e|covers?|talks?|discuss(?:es)?|deals?|mentions?|describes?|tell|say|says|every|know|stand|stands|really|just|book|chapter|chapters|tool|tools|thing|things|lets|dont|cant)$/

// One form for the ways the book and a reader may write a word:
// prioritise, prioritizing and priority; delegate and delegation. Each ending
// comes with the letters that must be left in front of it.
const endings = [[/(?:it)?i[sz](?:e[drs]?|ing|ation)$/,4], [/at(?:ed?|ing|ion|or|ory)$/,4], [/ement$/,4], [/ity$/,4],
  [/ous(?:ly)?$/,4], [/ing$/,3], [/ion$/,5], [/e[dr]$/,3], [/e$/,4], [/y$/,5]]
export function stem(word) {
  if (word.length<4 || /[^a-z]/.test(word)) return word
  if (/^fail(?:ures?|s|ed|ing)?$/.test(word)) return 'fail'
  if (/^evals?$/.test(word)) return 'evalu'
  // These only look like a shorter word with an ending.
  if (/^(?:meeting|offer|letter)s?$/.test(word)) return word.replace(/s$/,'')
  const one = word.replace(/dgement/,'dgment').replace(/ies$/,'y').replace(/([^isu])s$/,'$1').replace(/bility$/,'ble')
  const [ending] = endings.find(([ending,left])=>ending.test(one) && one.replace(ending,'').length>=left) || []
  return ending ? one.replace(ending,'').replace(/([bdgmnprt])\1$/,'$1') : one
}

const numbers = ['one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen']
const ordinals = ['first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth','eleventh','twelfth','thirteenth']
const number = '(?:\\d{1,2}|'+numbers.join('|')+')(?= |$)'
const place = new RegExp('(?:^| )((?:\\d{1,2})(?=st |nd |rd |th )|'+ordinals.join('|')+'|last|final)(?:st|nd|rd|th)? chapter(?= |$)','g')
const named = new RegExp('(?:^| )(?:chapters(?: (?:and |or |to )?'+number+')+|ch(?:apter)?s? ?'+number+'(?: (?:and|or|to|vs|with) (?:ch(?:apter)? ?)?'+number+')*)','g')
const value = word => Number(word) || numbers.indexOf(word)+1

// One way to write a chapter number: “chapters 2-4”, “chapter no. 8”, “الفصل ٨” and
// “first three chapters” become “chapters 2 to 4”, “chapter 8”, “chapter 8” and “chapters 1 to 3”.
function plain(query) {
  return fold(String(query || '').replace(/[٠-٩]/g,d=>d.charCodeAt(0)-0x660).replace(/(\d)\s*[-–—]\s*(?=\d)/g,'$1 to ').replace(/&/g,' and '))
    .replace(/\b(?:through|thru|until|till)\b/g,'to')
    .replace(/(^| )(?:ال)?(?:فصل|فصول)(?= |$)/g,'$1chapter')
    .replace(/\b(ch(?:apters?)?) (?:no|num|number|numbers|رقم) /g,'$1 ')
    .replace(new RegExp('(^| )(first|last|final) ('+number+') chapters?(?= |$)','g'),(_,space,side,word)=>{
      const n = Math.min(value(word),13)
      return space+(side==='first' ? 'chapters 1 to '+n : 'chapters '+(14-n)+' to 13')
    })
}
// The chapters asked for by number, and the rest of the words.
function asked(query) {
  let text = plain(query)
  const ids = new Set()
  // “go to 8” has nothing else to look for than the chapter.
  const rest = text.split(' ').filter(word=>!filler.test(word))
  if (rest.length===1 && /^\d{1,2}$/.test(rest[0])) return {ids:[Number(rest[0])],text:''}
  text = text.replace(named,found=>{
    const words = found.replace(/ch(?:apter)?s? ?/g,'').trim().split(' ')
    words.forEach((word,i)=>{
      if (!value(word)) return
      if (words[i-1]==='to') for (let n=value(words[i-2])+1; n<value(word); n++) ids.add(n)
      ids.add(value(word))
    })
    return ' '
  }).replace(place,(_,word)=>{
    ids.add(/^(?:last|final)$/.test(word) ? 13 : Number(word) || ordinals.indexOf(word)+1)
    return ' '
  })
  return {ids:[...ids],text}
}

export const groups = ['On this page','Chapters','Chapter tools','Radar','Forge','Sections and glossary']
const cache = new Map()
function forms(text) {
  if (!cache.has(text)) cache.set(text,fold(text).split(' ').map(word=>[word,stem(word)]))
  return cache.get(text)
}

// A row has its name in `label`, its main words in `search`, what the printed index
// lists for it in `topics` and supporting text in `more`. `section` marks a part of
// the open page and `index` a name found elsewhere in the book, which a list
// without search words leaves out.
// `typing` also matches the start of the last word.
export function searchBook(query, rows, typing=false) {
  const {ids,text} = asked(query)
  const all = text.split(' ').filter(word=>word && !filler.test(word) && !(ids.length>1 && word==='compare'))
  // The book is in English, so an English term is what an Arabic question can match.
  const latin = all.filter(word=>/[a-z0-9]/.test(word))
  const words = latin.length ? latin : all
  const scope = rows.filter(row=>words.length ? !ids.length || ids.includes(row.chapter)
    : !row.section && !row.index && (!ids.length || ids.includes(row.chapter)))
  const order = list => list.sort((a,b)=>groups.indexOf(a.group)-groups.indexOf(b.group))
  if (!words.length) {
    // A mark on its own names nothing. An empty box lists everything.
    // A name made of small words is still a name.
    const nothing = !text && !ids.length && String(query || '').trim()
    const whole = rows.filter(row=>text && row.name && fold(row.name)===fold(query))
    return {rows:nothing ? [] : whole.length ? whole : order(scope),close:false}
  }
  // Four letters or fewer match whole words, so “art” is not “article”.
  const holds = (word,start) => ([other,root]) => other===word || root===stem(word) || (start || word.length>4) && !/\d/.test(word) && other.startsWith(word)
  const hits = (text,start) => words.filter((word,i)=>forms(text).some(holds(word,start && i===words.length-1))).length
  const main = row => row.search+' '+(row.topics || '')
  const search = start => {
    const titled = row => hits(row.label,start)===words.length
    const own = row => hits(row.search,start)===words.length
    const same = row => titled(row) && forms(row.name || row.label).filter(([word])=>!filler.test(word)).length===words.length
    // Names and headings come first. The text under them counts when no name fits.
    const best = list => {
      for (const source of [main, row=>main(row)+' '+(row.more || '')]) {
        const found = list.filter(row=>hits(source(row),start)===words.length)
        if (found.length) return order(found.sort((a,b)=>same(b)-same(a) || titled(b)-titled(a) || own(b)-own(a)))
      }
      return []
    }
    const here = best(scope.filter(row=>row.section)).slice(0,4)
    const shown = new Set(here.map(row=>row.href))
    const found = best(scope.filter(row=>!row.section))
    return [...here, ...found.filter(row=>!row.index),
      ...found.filter(row=>row.index && !shown.has(row.here)).slice(0,8)]
  }
  const exact = search(false)
  if (exact.length) return {rows:exact,close:false}
  const partial = typing ? search(true) : []
  if (partial.length) return {rows:partial,close:false,partial:true}
  // Half of a two-word search is enough only when it is in the name.
  const open = new Set(scope.filter(row=>row.section).map(row=>row.href))
  const near = scope.filter(row=>!open.has(row.here)).map(row=>({row,score:hits(main(row))}))
    .filter(({row,score})=>words.length===2 ? hits(row.index ? row.name : row.label) : score>1 && score*3>=words.length)
    .sort((a,b)=>b.score-a.score).slice(0,8).map(({row})=>row)
  if (!near.length && ids.length) return {rows:order(scope.filter(row=>!row.section && !row.index)),close:true}
  return {rows:order(near),close:true}
}

// Rows for the names in search-index.js. `open` is the page the reader is on:
// a section of it is not listed twice.
export function indexRows({sections,pages}, link, open={}) {
  const row = (name,suffix,href,id,here,chapter) => ({group:'Sections and glossary',name,label:name+' · '+suffix,
    search:name,href:href+(id ? '#'+id : ''),chapter,index:true,here:here && '#'+id})
  return [
    ...sections.flatMap((list,i)=>list.map(([name,id])=>row(name,'Ch. '+(i+1),link(i+1,'read'),id,open.chapter===i+1,i+1))),
    ...pages.flatMap(({id:page,title,sections})=>[
      ...(open.extra===page ? [] : [row(title,'Book page','?extra='+page)]),
      ...sections.map(([name,id])=>row(name,title,'?extra='+page,id,open.extra===page))
    ])
  ]
}
