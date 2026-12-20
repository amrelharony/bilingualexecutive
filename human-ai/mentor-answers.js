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
