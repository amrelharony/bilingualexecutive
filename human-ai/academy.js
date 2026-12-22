import { media } from './media.js'
import '../js/card-turn.js?v=1'

export let activeCard = null

const exercises = [
  'Draft a workflow boundary card.',
  'Test how quickly a review queue grows.',
  'Assess a candidate for delegation.',
  'Rehearse a decision at Meridian Trust.',
  'Turn a vague request into a delegation brief.',
  'Test the limits of a proposed permission.',
  'Trace a handoff to its decision owner.',
  'Calculate how much review work fits.',
  'Decide if the evidence supports release.',
  'Apply FACTS to an exception.',
  'Rehearse an incident and a safe restart.',
  'Test the business case for a pilot.',
  'Draft a 90-day pilot charter.'
]

const paths = {
  external: 'M14 4h6v6M20 4 9 15M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5',
  shuffle: 'M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-3m4-6c2-2 3-3 5-3h2m-3-3 3 3-3 3',
  back: 'M20 12H4m7-7-7 7 7 7',
  next: 'M4 12h16m-7-7 7 7-7 7',
  save: 'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z',
  audio: 'M3 16v-4a9 9 0 1 1 18 0v4M3 13h4v7H5a2 2 0 0 1-2-2zM21 13h-4v7h2a2 2 0 0 0 2-2z',
  video: 'M3 5h18v14H3zM10 9l5 3-5 3z',
  down: 'M6 9l6 6 6-6',
  deck: 'M3 4h18M5 4v12h14V4m-7 12v4m-4 1 4-2 4 2',
  slides: 'M3 4h18v16H3zM11 4v16m0-8h10',
  mindmap: 'M3 9h6v6H3zM15 3h6v5h-6zM15 16h6v5h-6zM9 12h3m3-7h-3v14h3',
  infographic: 'M3 3v18h18M8 16v-5m5 5V5m5 11V8'
}

function icon(name) {
  return `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`
}

function externalLink(url, content) {
  const link = document.createElement('a')
  link.href = url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.innerHTML = content + icon('external') + '<span class="ac-notice"> (opens in a new tab)</span>'
  return link
}

function resources(panel, chapter, study) {
  const files = media[chapter - 1] || {}
  const briefing = externalLink(`${study}.html`,
    `<span>Interactive briefing <small>${exercises[chapter - 1]}</small></span>`)
  briefing.className = 'ac-brief'
  panel.append(briefing)

  // Leave large media entirely unloaded until the reader opens a player.
  for (const [type, title] of [['audio', 'Audio discussion'], ['video', 'Video overview']]) {
    if (!files[type]) continue
    const item = document.createElement('details')
    item.innerHTML = `<summary>${icon(type)}${title}${icon('down')}</summary>`
    const player = document.createElement(type)
    player.controls = true
    player.preload = 'none'
    player.setAttribute('aria-label', `Chapter ${chapter} ${title}`)
    if (type === 'video') player.playsInline = true
    player.addEventListener('error', () => {
      const message = document.createElement('p')
      message.setAttribute('role', 'alert')
      message.textContent = `This ${type} couldn’t load. Close and reopen to try again.`
      player.replaceWith(message)
    })
    item.addEventListener('toggle', () => {
      if (!item.open) return player.pause()
      for (const other of panel.querySelectorAll('details[open]')) {
        if (other !== item) other.open = false
      }
      if (!item.contains(player)) {
        item.querySelector('p')?.remove()
        item.append(player)
        player.src = files[type]
      }
    })
    panel.append(item)
  }

  // The larger "slides" exports are illustrated case stories.
  const materials = [
    ['deck', 'Slide deck', 'PDF'], ['slides', 'Illustrated story', 'PDF'],
    ['infographic', 'Infographic', 'PNG'], ['mindmap', 'Mind map', 'PNG']
  ]
  for (const [key, label, format] of materials) {
    if (!files[key]) continue
    panel.append(externalLink(files[key], `${icon(key)}${label} <small>${format}</small>`))
  }
}

function flashcards(panel, cards, chapter) {
  const key = `human-ai:flashcards:${chapter}`
  const all = cards.map((_, i) => i)
  let saved = new Set()
  try {
    const ids = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(ids)) saved = new Set(ids.filter(id => all.includes(id)))
  } catch { /* Practice still works with browser storage disabled. */ }

  let order = all.slice()
  let position = 0
  let answer = false
  let reviewing = false
  panel.innerHTML = `
    <div class="ac-heading">
      <h2>Flashcards</h2>
      <button type="button" data-action="shuffle">${icon('shuffle')} Shuffle</button>
    </div>
    <progress aria-label="Card position"></progress>
    <button type="button" class="ac-card" data-action="flip">
      <span class="ac-position"></span>
      <span class="ac-prompt" aria-live="polite" aria-atomic="true"></span>
      <span class="ac-flip"></span>
    </button>
    <div class="ac-actions">
      <button type="button" data-action="back" aria-label="Previous card">${icon('back')}</button>
      <button type="button" data-action="save">${icon('save')} Save for review</button>
      <button type="button" data-action="next" aria-label="Next card">${icon('next')}</button>
    </div>
    <button type="button" data-action="review" hidden></button>`

  const actions = Object.fromEntries([...panel.querySelectorAll('button')].map(b => [b.dataset.action, b]))
  const progress = panel.querySelector('progress')
  function render() {
    const id = order[position]
    const card = {chapter,id,position,question:cards[id][0],answer:cards[id][1],revealed:answer,saved:saved.has(id)}
    activeCard = card
    // Also notify an already-mounted mentor after the reader retries a failed load.
    window.dispatchEvent(new CustomEvent('human-ai:card', {detail:card}))
    progress.max = order.length
    progress.value = position + 1
    actions.flip.classList.toggle('ac-answer', answer)
    actions.flip.dataset.corner = position + 1
    panel.querySelector('.ac-position').textContent = `${answer ? 'Answer' : 'Question'} · ${position + 1} of ${order.length}`
    panel.querySelector('.ac-prompt').textContent = cards[id][answer ? 1 : 0]
    panel.querySelector('.ac-flip').textContent = answer ? 'Show question' : 'Show answer'
    actions.save.setAttribute('aria-pressed', saved.has(id))
    actions.review.hidden = saved.size === 0
    actions.review.textContent = reviewing ? `All cards (${all.length})` : `Review saved (${saved.size})`
    actions.shuffle.disabled = actions.next.disabled = actions.back.disabled = order.length === 1
  }

  function show(index) {
    answer = false
    position = (index + order.length) % order.length
    render()
  }
  actions.flip.onclick = () => { answer = !answer; render() }
  actions.next.onclick = () => show(position + 1)
  actions.back.onclick = () => show(position - 1)
  actions.shuffle.onclick = () => {
    const current = order[position]
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    if (order[0] === current) order.push(order.shift())
    show(0)
  }
  actions.review.onclick = () => {
    reviewing = !reviewing
    order = reviewing ? [...saved] : all.slice()
    show(0)
    actions.flip.focus()
  }
  actions.save.onclick = () => {
    const id = order[position]
    if (saved.has(id)) saved.delete(id)
    else saved.add(id)
    try { localStorage.setItem(key, JSON.stringify([...saved])) } catch { /* In memory only. */ }
    if (reviewing) {
      reviewing = saved.size > 0
      order = reviewing ? [...saved] : all.slice()
      show(reviewing ? position : id)
    } else render()
  }
  panel.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || order.length === 1) return
    if (event.key === 'ArrowLeft') actions.back.click()
    else if (event.key === 'ArrowRight') actions.next.click()
    else return
    event.preventDefault()
  })
  render()
}

export function mountAcademy(container, chapter, requestedCards) {
  const study = new URL(`study/${String(chapter).padStart(2, '0')}`, import.meta.url)
  const root = document.createElement('div')
  root.className = 'ac-academy'
  root.innerHTML = `
    <section class="ac-practice" aria-label="Flashcards"><p role="status">Loading flashcards…</p></section>
    <section class="ac-resources"><h2>Chapter resources</h2></section>`
  container.replaceChildren(root)
  resources(root.querySelector('.ac-resources'), chapter, study)
  const panel = root.querySelector('.ac-practice')
  async function load(initial) {
    try {
      // A retry must make a new request, even if the initial one failed.
      const cards = await (initial || fetch(`${study}.json`, {signal:AbortSignal.timeout(10000)})
        .then(r=>r.ok ? r.json() : null))
      if (!cards) throw new Error('Flashcards unavailable')
      flashcards(panel, cards, chapter)
    } catch {
      panel.innerHTML = '<p role="alert">Couldn’t load the flashcards.</p><button type="button">Try again</button>'
      panel.querySelector('button').onclick = () => {
        panel.innerHTML = '<p role="status">Loading flashcards…</p>'
        load()
      }
    }
  }
  return load(requestedCards)
}
