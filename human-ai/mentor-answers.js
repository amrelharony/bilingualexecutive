// Public book material is the only context attached to a typed question.
// Scores, drafts, the selected text and flashcard progress never enter this request.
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

export async function askBook(question, context, signal) {
  const response = await fetch('../api/chat', {
    method:'POST', headers:{'Content-Type':'application/json'}, signal,
    body:JSON.stringify({book:'human-ai',message:question.slice(0,500),context:context.slice(0,3900)})
  })
  if (!response.ok || !response.body) throw Error('Chat unavailable')
  const stream = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = '', text = ''
  function consume(line) {
    if (!line.startsWith('data:')) return
    const data = line.slice(5).trim()
    if (!data || data === '[DONE]') return
    const content = JSON.parse(data)?.choices?.[0]?.delta?.content
    if (typeof content === 'string') text += content
  }
  try {
    while (true) {
      const {value,done} = await stream.read()
      buffer += decoder.decode(value,{stream:!done})
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop()
      lines.forEach(consume)
      if (done || text.length > 2600) { consume(buffer); break }
    }
  } finally { await stream.cancel().catch(()=>{}) }
  if (!text.trim()) throw Error('No answer')
  return text.trim().replaceAll('**','').slice(0,2600)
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
}
