// Amr's answers come from the published book and the page that is open.
// Nothing in this file sends a question, a score or a draft anywhere.
const terms = text => new Set((text.toLowerCase().match(/[a-z0-9]{3,}/g) || [])
  .filter(word => !/^(the|and|for|that|this|what|when|why|who|how|can|could|would|you|your|with|from|does|about|book|chapter|please|explain|give|are|should|that|have|was|will|its)$/.test(word)))

export function bestPassage(question, items) {
  const query = terms(question)
  let best, top = 0
  for (const item of items) {
    const words = terms(item.text)
    const headings = terms(item.heading || '')
    let score = 0
    for (const word of query) {
      if (words.has(word)) score += 1
      if (headings.has(word)) score += 1.4
    }
    if (score > top) { top = score; best = item }
  }
  return best
}

export function passages(article) {
  const items = []
  let heading = '', id
  for (const element of article?.querySelectorAll('h2,h3,p:not(.source),li') || []) {
    const text = element.textContent.trim()
    if (element.matches('h2,h3')) { heading = text; id = element.id; continue }
    if (text.length > 55 && text.length < 1300) items.push({heading,id,text})
  }
  return items
}

// Everything typed in chat is matched on this device. A row has its main words in
// `search`, supporting text in `more` and, where it has one, its chapter number.
// A section of the open page is marked.
export const fold = text => String(text || '').normalize('NFKC').toLowerCase()
  .replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const filler = /^(?:a|an|the|and|or|of|on|in|to|for|from|with|by|at|as|is|are|was|be|been|am|do|does|did|done|can|could|would|should|will|shall|may|might|must|i|im|ive|id|me|my|we|our|us|you|your|it|its|they|them|their|he|she|this|that|these|those|there|here|what|whats|when|where|which|why|who|how|if|about|into|than|then|so|but|not|no|yes|please|find|show|give|get|need|want|like|help|search|look|looking|open|go|take|read|use|using|make|have|has|had|any|some|all|more|most|much|many|best|good|way|ways|between|difference|different|mean|means|explain|tell|say|says|every|know|stand|stands|really|just|book|chapter|chapters|tool|tools|thing|things|lets|dont|cant)$/

export function searchBook(query, rows) {
  const text = fold(query)
  const named = /(?:^| )ch(?:apter)? ?(\d{1,2})(?= |$)|^(\d{1,2})$/
  const n = Number(text.match(named)?.slice(1).find(Boolean) || 0)
  const all = (n ? text.replace(named,' ') : text).split(' ').filter(word=>word && !filler.test(word))
  // The book is in English, so an English term is what an Arabic question can match.
  const latin = all.filter(word=>/[a-z0-9]/.test(word))
  const words = (latin.length ? latin : all).map(word=>word.length>3 ? word.replace(/s$/,'') : word)
  const scope = rows.filter(row=>row.section ? words.length && !n : !n || row.chapter===n)
  if (!words.length) return {rows:scope,close:false}
  // A word matches from its start, so “sprint” finds “sprints”. A number matches whole.
  const hits = text => words.filter(word=>(' '+text+' ').includes(' '+word+(/^\d+$/.test(word) ? ' ' : ''))).length
  const groups = [...new Set(rows.map(row=>row.group))]
  const titled = row => Number(hits(fold(row.label))===words.length)
  // Names and headings come first. The text under them counts when no name fits.
  const best = list => {
    for (const text of [row=>row.search, row=>row.search+' '+(row.more || '')]) {
      const found = list.filter(row=>hits(text(row))===words.length)
      if (found.length) return found.sort((a,b)=>groups.indexOf(a.group)-groups.indexOf(b.group) || titled(b)-titled(a))
    }
    return []
  }
  const exact = [...best(scope.filter(row=>row.section)).slice(0,4), ...best(scope.filter(row=>!row.section))]
  if (exact.length) return {rows:exact,close:false}
  // Half of a two-word search is enough only when it is in the name.
  const near = scope.map(row=>({row,score:hits(row.search)}))
    .filter(({row,score})=>words.length===2 ? hits(fold(row.label)) : score>1 && score*3>=words.length)
    .sort((a,b)=>b.score-a.score).slice(0,8).map(({row})=>row)
  if (!near.length && n) return {rows:scope,close:true}
  return {rows:rows.filter(row=>near.includes(row)),close:true}
}

// Match published chapter notes locally. Neither a highlight nor a private
// worksheet is needed to look up the closest supporting point.
export function readingNote(lesson, selected, passage, related) {
  const clean = text => text?.replace(/\s+/g,' ').trim() || ''
  const quote = clean(selected)
  const hint = lesson?.hint || ''
  const notes = Object.values(lesson?.hints || {}).map(text=>({text}))
  const match = bestPassage(quote,notes)?.text
  const context = clean(passage)
  const nearby = clean(related)
  const anchor = quote.length > 135 ? quote.slice(0,132).trimEnd()+'…' : quote
  const clue = context.length > quote.length && context.length < 400 && context.includes(quote)
    ? context : ''
  const points = [...new Set([clue, hint, match, nearby].filter(text=>text && clean(text)!==quote))]
  const explanation = points.slice(0,2).join('\n\n')
  return ['“'+anchor+'”', explanation || 'Who can use this information, and what would they need to check before acting?'].join('\n\n')
}

export function cardNote(lesson, card) {
  const notes = Object.values(lesson.hints).map(text=>({text}))
  const best = bestPassage(card.question,notes)?.text
  const hint = best && !best.toLowerCase().includes(card.answer.toLowerCase()) ? best : lesson.takeaway
  if (card.revealed) return card.answer+'\n\n'+(best && best!==card.answer ? best : lesson.example)
  return 'Before you flip the card, think about this point.\n\n'+hint
}

export function localIntent(question) {
  const text = question.toLowerCase().trim().replace(/^please\s+|[?.!]+$/g,'')
  if (/^(?:what(?:’s|'s| has)? changed|compare (?:my |the )?(?:results?|runs?)|what changed (?:this time|since last time))$/.test(text)) return 'change'
  if (/^(?:(?:show|explain|summarize|interpret|help me understand|what is|what does|how did (?:i|you) get) )?(?:(?:my|the|this) )?(?:score|results?|outcome|calculation|verdict)(?: mean)?$/.test(text)) return 'result'
  if (text==='two perspectives') return 'perspectives'
  if (/^what if(?: i change one assumption)?$/.test(text)) return 'scenario'
  if (/^(field help|help with this (field|step)|what (do|should) i enter( here)?)$/.test(text)) return 'field'
  if (/^(?:how (?:do i|to) use (?:this|the) (?:tool|worksheet|app)|how to use it|how does this work)$/.test(text)) return 'how'
  if (/^(?:how (?:does|is) this (?:relate|connect|related) to (?:the )?(?:chapter|book)|book connection)$/.test(text)) return 'book'
  if (/^(?:(?:explain|summarize) )?(?:this section|key idea|selected text|this passage|my selection|the highlighted text)$/.test(text)) return 'idea'
  if (/^(?:hint|card hint|explain (?:this |the )?(?:flash)?card|help with this card)$/.test(text)) return 'card'
  if (/^(?:quiz me|test me|practice question)$/.test(text)) return 'quiz'
  if (/^show (?:the )?answer$/.test(text)) return 'solution'
  if (/^(next step|what (?:should i do )?next)$/.test(text)) return 'next'
  if (/^(?:give me an |show (?:me )?an )?example$/.test(text)) return 'example'
  if (/^(?:find (?:a |my )?(?:tool|chapter)|browse|all tools|all chapters)$/.test(text)) return 'browse'
  if (/^(?:hi|hello|hey|good (?:morning|afternoon|evening))(?: amr)?$/.test(text)) return 'welcome'
  if (/^(?:thanks|thank you|thank you very much|thanks a lot)(?: amr)?$/.test(text)) return 'thanks'
}
