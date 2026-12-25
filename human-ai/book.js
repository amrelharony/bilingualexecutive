import {setScene,setModel} from './scene.js'
let tools = [], mountTool, getToolAdvice, academy
const after = ms => new Promise(resolve=>setTimeout(resolve,ms))

const chapters = [
  ["From Assistants to Agents", "Distinguish a fixed rule from an agent and decide who can act on its output."],
  ["The Velocity Trap Returns", "Trace the delay between a finished investigation and a useful answer."],
  ["Selecting Work for AI Agents", "Choose between a rule, an agent and a person for each request."],
  ["Who Decides When Agents Act?", "Make approval rights clear, including when the usual owner is away."],
  ["Turning Business Intent into Delegated Work", "Write a brief that spells out what “resolve the mismatch” means."],
  ["Enforcing the Boundaries of Autonomy", "Check how a change in permissions alters an agent’s responsibilities."],
  ["Prioritising Work and Coordinating Handoffs", "Decide which request comes first and what the next person needs."],
  ["Protecting Human Capacity, Judgment and Skills", "Plan for the skilled review time a team can actually provide."],
  ["Evidence for Acceptance and Readiness", "Decide what evidence is enough to accept a result or release a capability."],
  ["Trust in Practice: Putting FACTS to Work", "Test fairness, accountability, confidentiality, transparency and safety."],
  ["When Agents Fail", "Contain a problem, trace its effects and decide what can restart."],
  ["From Velocity to Value", "Compare the value of a pilot with its full cost and the time people spend."],
  ["Your First 90 Days of Human–AI Leadership", "Plan the first three months of a pilot and its continuation review."]
]
const $ = selector => document.querySelector(selector)
// An older returning reader may receive the EPUB-only page from the previous
// worker while the new scripts arrive. Restore the missing option in place.
const epub = $('.actions a[download][href$=".epub"]')
if (epub && !$('.actions a[download][href$=".pdf"]')) {
  const pdf = epub.cloneNode(false)
  pdf.href = 'leading-human-ai-teams.pdf'
  pdf.textContent = 'Download PDF'
  epub.after(pdf)
}
const params = new URLSearchParams(location.search)
const view = ['tools','academy','radar','forge'].includes(params.get('view')) ? params.get('view') : 'read'
const published = $('#chapter-body .reading[data-chapter]')
const number = Number(params.get('chapter') || published?.dataset.chapter)
const chapter = Number.isInteger(number) && number > 0 && number <= chapters.length ? number : 0
const readyArticle = view === 'read' && chapter === Number(published?.dataset.chapter) ? published : null
const padded = n => String(n).padStart(2,'0')
function link(n, mode=view) {
  const p = new URLSearchParams()
  if (n) p.set('chapter',n)
  if (mode !== 'read') p.set('view',mode)
  return p.size ? '?' + p : './'
}
const storage = {
  get(key) { try { return JSON.parse(localStorage.getItem('human-ai:' + key)) } catch { return null } },
  set(key,data) { try { localStorage.setItem('human-ai:' + key, JSON.stringify(data)); return true } catch { return false } },
  remove(key) { try { localStorage.removeItem('human-ai:' + key) } catch {} }
}
const config = {
  read: ['chapters', 'Read online or download each chapter as an EPUB or PDF.'],
  tools: ['tools', 'Choose a decision to work through. Use your own details or try the example.'],
  academy: ['study guides', 'Study a chapter with flashcards, an interactive briefing, audio and illustrated guides.']
}[view]
const label = n => view === 'tools' ? tools[n-1].name : chapters[n-1][0]
const bookName = 'Leading Human–AI Teams'
const sizeKey = 'type-size'
const positionKey = 'reading-position'
const shelf = $('#library-list')
const detail = $('#detail')
const content = $('#chapter-body')
const last = storage.get(positionKey)
let extras = []
let extra
const sequence = []
const extraLink = id => '?extra=' + id
const isPart = item => item.title.startsWith('Part ')
// Chapters have a plate. Each part of the book has its own floor of the bank.
function picture({n,extra}) {
  const floor = extra ? extras.filter(isPart).findIndex(item => item.id === extra) + 1 : 0
  if (!n && !floor) return null
  const image = new Image(n ? 480 : 1800, n ? 320 : 304)
  image.className = n ? 'plate' : 'storey'
  image.loading = 'lazy'
  image.alt = ''
  const at = '../assets/plates/' + (n ? 'b2-' + padded(n) : 'storey-' + floor)
  if (floor) {
    image.sizes = '(max-width:600px) 340px, 900px'
    image.srcset = at + '-small.webp 1080w, ' + at + '.webp 1800w'
  }
  image.src = at + (n ? '-small.webp' : '.webp')
  return image
}

function film(intro) {
  const dialog = $('#film')
  const video = $('video')
  const toggle = $('#intro')
  if (!intro) { toggle.hidden = true; return }
  toggle.style.visibility = ''
  toggle.onclick = () => {
    $('#film [role=status]').textContent = ''
    dialog.showModal()
    if (!video.src) video.src = intro
    video.play().catch(() => {})
  }
  if (params.get('trailer') === '1') {
    dialog.showModal()
    video.preload = 'metadata'
    video.src = intro
    const clean = new URL(location.href)
    clean.searchParams.delete('trailer')
    history.replaceState(history.state,'',clean)
  }
  video.onerror = () => $('#film [role=status]').textContent = 'This video could not load. Check your connection and try again.'
  dialog.onclose = () => { video.pause(); video.removeAttribute('src'); video.load() }
}
function directory() {
  // Static readers start at Chapter 1. Offer the introduction only when available.
  if (view === 'read' && extras.some(item => item.id === '02')) $('#start').href = extraLink('02')
  if (view !== 'read') {
    $('#hero').hidden = true
    const header = document.createElement('header')
    header.innerHTML = `<p class="kicker">Book 02 · <a href="./">${bookName}</a></p><h1>${view === 'tools' ? 'Tools' : 'Academy'}</h1><p>${config[1]}</p>`
    $('#library-list .modes').after(header)
    setScene(header, 'b2-' + view)
    document.title = (view === 'tools' ? 'Tools' : 'Academy') + ' · ' + bookName
  }
  function showBookmark() {
    const bookmark = storage.get(positionKey)
    const previous = bookmark && sequence.find(s => bookmark.extra ? s.extra === bookmark.extra : s.n === bookmark.n)
    const box = $('#resume')
    if (!previous || view !== 'read') { box.hidden = true; return }
    box.hidden = false
    box.innerHTML = `<a href="${previous.url}&amp;resume=1"><span>Continue reading</span>${previous.title} →</a>
      <button type="button" aria-label="Clear saved reading position on this device">Clear</button>`
    box.querySelector('button').onclick = () => { storage.remove(positionKey); box.hidden = true }
  }
  showBookmark()
  window.addEventListener('pageshow',showBookmark)
  window.addEventListener('storage',showBookmark)
  $('#list-heading').textContent = chapters.length + ' free ' + config[0]
  $('#guide').textContent = view === 'read' ? config[1] : ''
  // Replace the static chapter catalog with the searchable list, without duplicates.
  // The pictures already on the page stay, so none of them blinks.
  const plates = [...document.querySelectorAll('#catalog .plate')]
  $('#catalog').replaceChildren()
  const numbers = 'one two three four five six seven eight nine ten eleven twelve thirteen'.split(' ')
  const items = chapters.map(([title,summary],i) => {
    const n = i+1
    const li = document.createElement('li')
    const tool = tools[i] || {name:title,description:summary}
    li.innerHTML = `<a class="chapter-link" href="${link(n)}">
      <img class="plate" src="../assets/plates/b2-${padded(n)}.webp" srcset="../assets/plates/b2-${padded(n)}-small.webp 360w, ../assets/plates/b2-${padded(n)}.webp 840w" sizes="(max-width:600px) 120px, 200px" alt="" width="480" height="320" loading="lazy">
      <span class="index">${padded(n)}</span>
      <span><strong>${label(n)}</strong><small>${view === 'tools' ? tool.description : summary}</small></span>
      <span class="go" aria-hidden="true">→</span></a>`
    if (plates[i]) li.querySelector('.plate').replaceWith(plates[i])
    $('#catalog').append(li)
    return {li,text:[title,summary,tool.name,tool.description,'chapter '+n+' '+numbers[i]].join(' ').toLowerCase()}
  })
  if (view === 'read') {
    for (const item of extras) {
      const li = document.createElement('li')
      li.className = isPart(item) ? 'book-part' : 'supplement'
      const a = document.createElement('a')
      a.href = extraLink(item.id)
      a.textContent = item.title
      const scene = picture({extra:item.id})
      if (scene) a.prepend(scene)
      li.append(a)
      $('#catalog').insertBefore(li, item.before > chapters.length ? null : items[item.before-1].li)
      items.push({li, text:item.title.toLowerCase()})
    }
  }
  const search = $('#search')
  search.hidden = false
  search.oninput = () => {
    const q = search.value.toLowerCase().replace(/[-–—]/g,' ').trim()
    const words = q.split(/\s+/)
    let found = 0
    for (const {li,text} of items) {
      const plain = text.replace(/[-–—]/g,' ')
      // A number must match a whole number, so "chapter 1" does not list chapters 10 to 13.
      // "Chapter one" is a number too: "one" is also inside other words.
      li.hidden = !words.every((word,i) => /^\d+$/.test(word) ? plain.split(/\D+/).some(n => n && +n === +word) :
        words[i-1] === 'chapter' && numbers.includes(word) ? plain.includes('chapter ' + (numbers.indexOf(word)+1) + ' ' + word) : plain.includes(word))
      if (!li.hidden) found++
    }
    $('#count').textContent = !q ? '' : found ? found + (found === 1 ? ' match' : ' matches') : 'No matches. Try a different topic or clear the search.'
  }
  window.addEventListener('pageshow', () => search.oninput())
}
function setType(article,delta=0) {
  const saved = Number.parseInt(article.dataset.textSize || storage.get(sizeKey),10)
  const size = Math.max(16, Math.min(28, (saved || 20) + delta))
  article.dataset.textSize = size
  article.style.fontSize = size / 16 + 'rem'
  $('#smaller').disabled = size <= 16
  $('#larger').disabled = size >= 28
  if (delta) storage.set(sizeKey,size)
}

function readingProgress(article) {
  const meter = $('#progress')
  const blocks = [...article.children].filter(block => !block.matches('.chapter-closer'))
  // Anchor to the text itself so changes in screen width or type size are safe.
  function visibleBlock() {
    let start = 0, end = blocks.length
    const top = $('.read-actions').getBoundingClientRect().height + 12
    while (start < end) {
      const mid = Math.floor((start + end)/2)
      if (blocks[mid].getBoundingClientRect().bottom < top) start = mid + 1
      else end = mid
    }
    return Math.min(start, blocks.length - 1)
  }
  for (const [selector,delta] of [['#smaller',-2],['#larger',2]]) {
    $(selector).onclick = () => {
      const anchor = blocks[visibleBlock()]
      const before = anchor?.getBoundingClientRect().top
      setType(article,delta)
      if (anchor && article.getBoundingClientRect().top < 0) scrollBy(0,anchor.getBoundingClientRect().top - before)
    }
  }
  const remember = () => {
    const first = article.getBoundingClientRect()
    const done = Math.min(1,Math.max(0, (innerHeight - first.top) / Math.max(1,first.height)))
    meter.value = Math.round(done * 100)
    storage.set(positionKey,{n:chapter, extra:extra?.id, block:visibleBlock()})
  }
  if (location.hash) {
    const target = document.getElementById(location.hash.slice(1))
    target?.scrollIntoView()
    // Pictures and fonts above the section can still change its place, most of all
    // on a phone held sideways. Stay on it until the reader moves or it settles.
    if (target) {
      const settle = new ResizeObserver(()=>target.scrollIntoView())
      const done = new AbortController()
      const stop = () => { settle.disconnect(); done.abort() }
      settle.observe(document.body)
      for (const type of ['wheel','touchstart','pointerdown','keydown','hashchange']) addEventListener(type,stop,{signal:done.signal,passive:true})
      setTimeout(stop,3000)
    }
    target?.classList.add('book-location')
    addEventListener('hashchange',()=>target?.classList.remove('book-location'),{once:true})
  } else if (params.has('resume') && last?.n === chapter && last.extra === extra?.id) {
    if (Number.isInteger(last.block) && last.block > 0) blocks[last.block]?.scrollIntoView()
    else if (last.id) document.getElementById(last.id)?.scrollIntoView()
  }
  let timer
  addEventListener('scroll',() => {
    clearTimeout(timer)
    timer = setTimeout(remember,120)
  },{passive:true})
  addEventListener('pagehide',remember)
  document.addEventListener('visibilitychange',() => {if (document.hidden) remember()})
  remember()
}

// Start the requested content alongside the optional index and styles.
// Only the selected chapter is fetched. Consume the body before the timeout.
const loadText = async root => {
  const response = await fetch(root+'.html',{signal:AbortSignal.timeout(10000)})
  return response.ok ? response.text() : ''
}
const requestedText = view === 'read' && chapter && !readyArticle
  ? loadText('chapters/'+padded(chapter)).catch(()=>'') : null
const requestedCards = view === 'academy' && chapter
  ? fetch('study/'+padded(chapter)+'.json',{signal:AbortSignal.timeout(10000)})
      .then(r=>r.ok ? r.json() : null).catch(()=>null) : null

async function reader() {
  const root = extra ? 'extras/'+extra.id : 'chapters/' + padded(chapter)
  const actions = `<div class="read-actions">
    <div><button id="smaller" aria-label="A− Decrease text size">A−</button><button id="larger" aria-label="A+ Increase text size">A+</button><button id="night" aria-label="Night reading" title="Night reading" aria-pressed="false">
        <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="1.9" fill="none"><path d="M20.9 14.1a9.4 9.4 0 0 1-11-11A9.1 9.1 0 1 0 20.9 14.1Z"/></svg>
      </button></div>
    <div>${extra ? `<a href="leading-human-ai-teams.epub" download aria-label="Download full EPUB">Full EPUB <span aria-hidden="true">↓</span></a>
      <a href="leading-human-ai-teams.pdf" download aria-label="Download full PDF">Full PDF <span aria-hidden="true">↓</span></a>` :
      '<a href="'+root+'.epub" download="Leading-Human-AI-Teams-chapter-'+padded(chapter)+'.epub">EPUB ↓</a><a href="'+root+'.pdf" download="Leading-Human-AI-Teams-chapter-'+padded(chapter)+'.pdf">PDF ↓</a>'}</div>
    <progress id="progress" max="100" value="0" aria-label="Reading progress"></progress>
  </div>`
  if (readyArticle) {
    content.querySelector('.read-actions').outerHTML = actions
  } else {
    content.innerHTML = actions + '<article class="reading" aria-labelledby="chapter-heading"><p role="status">Loading chapter…</p></article>'
  }
  const article = $('.reading')
  setType(article)
  // Keep the in-reader shortcut in step with the global colour choice.
  const night = $('#night')
  const isNight = () => document.documentElement.classList.contains('night-reading')
  if (!window.SeriesTheme) document.documentElement.classList.toggle('night-reading',storage.get('night')===true)
  night.setAttribute('aria-pressed',String(isNight()))
  night.onclick = () => {
    const enabled = !isNight()
    if (window.SeriesTheme) window.SeriesTheme.choose(enabled ? 'dark' : 'light')
    else document.documentElement.classList.toggle('night-reading',enabled)
    night.setAttribute('aria-pressed',String(enabled))
    storage.set('night',enabled)
  }
  try {
    if (!readyArticle) {
      const html = await (requestedText || loadText(root))
      if (!html.trim() || html.includes('<script') || html.includes('<body')) throw Error()
      // Fragments are generated from the author's PDFs by the local importer.
      article.innerHTML = html
    }
    article.querySelectorAll('.table-wrap').forEach(wrap => {
      wrap.tabIndex = 0
      wrap.setAttribute('role','region')
      wrap.setAttribute('aria-label',wrap.querySelector('caption')?.textContent || 'Table')
    })
  } catch {
    article.innerHTML = `<p role="alert">This section could not load. <a href="${extra ? extraLink(extra.id) : link(chapter)}">Try again</a> or download the full book as <a href="leading-human-ai-teams.epub" download>EPUB</a> or <a href="leading-human-ai-teams.pdf" download>PDF</a>.</p>`
    return
  }
  const nav = content.querySelector('.outline') || document.createElement('details')
  if (!nav.isConnected) {
    nav.className = 'outline'
    const summary = document.createElement('summary')
    summary.textContent = 'In this chapter'
    nav.append(summary)
    article.querySelectorAll('h2[id]').forEach(h => {
      const a = document.createElement('a')
      a.textContent = h.textContent
      a.href = '#' + h.id
      nav.append(a)
    })
    if (nav.querySelector('a')) article.before(nav)
  }
  nav.querySelectorAll('a').forEach(a => { a.onclick = () => { nav.open = false } })
  if (extra) return readingProgress(article)
  const next = document.createElement('aside')
  next.className = 'practice'
  next.innerHTML = `<p class="kicker">Apply chapter ${chapter}</p><h2>${tools[chapter-1]?.name || 'Chapter tool'}</h2>
    <p>${tools[chapter-1]?.description || chapters[chapter-1][1]}</p><a class="primary" href="${link(chapter,'tools')}">Open tool →</a>
    <a class="secondary" href="${link(chapter,'academy')}">Study in Academy</a>`
  article.after(next)
  closerLook(article)
  readingProgress(article)
}

// Halfway through, a closer view of the scene that opens the chapter. It goes in front of
// the section nearest the middle, and a reader who is already further down stays in place.
function closerLook(article) {
  const middle = article.scrollHeight / 2
  const [heading] = [...article.querySelectorAll('h2[id]')].slice(1)
    .sort((a,b) => Math.abs(a.offsetTop-article.offsetTop-middle) - Math.abs(b.offsetTop-article.offsetTop-middle))
  if (!heading) return
  const view = document.createElement('div')
  view.className = 'chapter-plate chapter-closer art-field'
  view.innerHTML = `<canvas data-series-art="plate" data-relief="b2-${padded(chapter)}-close" aria-hidden="true"></canvas>`
  const above = heading.getBoundingClientRect().top
  heading.before(view)
  if (above < 1) scrollBy(0,heading.getBoundingClientRect().top - above)
  window.SeriesArt?.mount(view.firstChild)
}

function openChapter() {
  if (shelf) $('#hero').hidden = shelf.hidden = true
  detail.hidden = false
  document.body.dataset.view = view
  const title = extra?.title || label(chapter)
  const back = $('#contents')
  back.textContent = '← All ' + config[0]
  back.href = link(0)
  const jump = $('#jump')
  jump.hidden = false
  sequence.forEach(entry => jump.add(new Option((entry.n ? padded(entry.n)+' · ' : '')+entry.title,entry.url)))
  const index = sequence.findIndex(entry => extra ? extra.id === entry.extra : chapter === entry.n)
  jump.selectedIndex = index
  jump.title = sequence[index].title
  jump.onchange = () => location.assign(jump.value)
  // Back can restore this page with the chapter that was chosen on the way out.
  addEventListener('pageshow', () => { jump.selectedIndex = index })
  if (extra) {
    jump.setAttribute('aria-label','Switch section')
    $('#detail .modes').hidden = true
  }
  if (!readyArticle) document.title = title + ' · ' + bookName + ' · Amr Elharony'
  // Only numbered chapters have standalone pages. Supplements open inside
  // the catalog and retain its canonical URL and social preview.
  if (view === 'read' && chapter) {
    const canonical = $('link[rel=canonical]')
    canonical.href = new URL(sequence[index].url, canonical.href).href
  }
  const plate = $('#chapter-plate')
  if (plate) {
    plate.hidden = view !== 'read' || Boolean(extra)
    const scene = plate.querySelector('canvas')
    if (!plate.hidden && !scene.dataset.relief) scene.dataset.relief = 'b2-' + padded(chapter)
  }
  if (view !== 'read') setScene($('.chapter-title'), 'b2-' + padded(chapter))
  else if (extra && isPart(extra)) $('.chapter-title').before(picture({extra:extra.id}))
  $('#chapter-label').textContent = extra ? 'Leading Human–AI Teams' : 'Book 02 / Chapter ' + padded(chapter)
  // The catalog has its own h1. Only promote this heading in a standalone view.
  let heading = $('#chapter-heading')
  if (heading.tagName !== 'H1') {
    const h1 = document.createElement('h1')
    h1.id = heading.id
    heading.replaceWith(h1)
    heading = h1
  }
  heading.textContent = title
  if (!extra) $('.chapter-title').id = 'book-chapter-'+padded(chapter)
  // Also cover visits served by the offline catalog instead of the chapter HTML.
  const review = $('#review-case')
  if (review && view === 'read' && chapter === 8) {
    review.hidden = false
    if (location.hash === '#review-case') review.open = true
  }
  $('#purpose').textContent = view === 'read' ? '' : view === 'tools' ? tools[chapter-1].description : chapters[chapter-1][1]
  const footer = $('.neighbors')
  footer.replaceChildren()
  for (const to of [index-1, index+1]) {
    const prefix = to < index ? '← Previous' : 'Next →'
    const entry = sequence[to]
    const a = document.createElement('a')
    a.href = entry?.url || link(0)
    a.innerHTML = `<span><small>${entry ? prefix : 'Contents'}</small>${entry?.title || bookName}</span>`
    const scene = entry && picture(entry)
    if (scene) a.prepend(scene)
    footer.append(a)
  }
  if (view === 'tools') return mountTool(content, chapter)
  if (view === 'academy') return academy.mountAcademy(content, chapter, requestedCards)
  // Offline and static mirrors may start a chapter from the catalog shell.
  if (chapter && !extra && !$('.chapter-index')) {
    const details = document.createElement('details')
    details.className = 'outline chapter-index'
    const summary = document.createElement('summary')
    summary.textContent = 'All ' + chapters.length + ' chapters'
    const nav = document.createElement('nav')
    nav.setAttribute('aria-label', 'Book chapters')
    chapters.forEach(([name], i) => {
      const a = document.createElement('a')
      a.href = link(i+1, 'read')
      a.textContent = padded(i+1) + ' · ' + name
      if (chapter === i+1) a.setAttribute('aria-current','page')
      nav.append(a)
    })
    details.append(summary, nav)
    footer.after(details)
  }
  return reader()
}
document.querySelectorAll('.modes a').forEach(a => {
  a.href = link(chapter,a.dataset.mode)
  if (chapter && view !== 'read' && a.dataset.mode === 'read' && last?.n === chapter) a.href += '&resume=1'
  if (a.dataset.mode === view) a.setAttribute('aria-current','page')
})
async function start() {
  if (view === 'radar' || view === 'forge') {
    $('#hero').hidden = true
    const work = $('#labs')
    work.hidden = false
    work.append(shelf.querySelector('.modes'))
    shelf.hidden = true
    const loading = document.createElement('p')
    loading.setAttribute('role','status')
    loading.className = 'route-loading'
    loading.textContent = view === 'radar' ? 'Loading Radar… ' : 'Loading Forge… '
    const retry = document.createElement('a')
    retry.href = location.href
    retry.textContent = 'Try again'
    loading.append(retry)
    work.append(loading)
    document.documentElement.classList.remove('opening')
    try {
      const [{mountLabs}, models] = await Promise.all([
        import('./labs.js'), view === 'radar' ? import('./radar.js') : import('./forge.js')
      ])
      const app = mountLabs(work, view, params.get('app'), models[view], {setScene,setModel})
      loading.remove()
      return {app}
    } catch {
      loading.setAttribute('role','alert')
      loading.replaceChildren('This collection could not load. ',retry)
    }
    return {}
  }
  if (view === 'read' && !chapter && !params.has('extra')) {
    document.documentElement.classList.remove('opening')
    import('./media.js').then(({intro})=>film(intro)).catch(()=>{
      $('#intro').hidden = true
      if (params.has('trailer')) $('#guide').textContent = 'The trailer could not load. Reload this page to try again.'
    })
  }
  if (view === 'academy' && chapter) academy = await import('./academy.js')
  const catalog = view === 'academy' ? null : import('./tools.js')
  if (view === 'read') catalog.catch(()=>{})
  if (view === 'read') {
    try {
      const response = await fetch('extras/index.json',{signal:AbortSignal.timeout(3200)})
      if (!response.ok) throw Error()
      extras = await response.json()
    } catch {
      const alert = document.createElement('p')
      alert.setAttribute('role','alert')
      alert.textContent = 'The full contents could not load. The numbered chapters, EPUB and PDF are still available.'
      $('#content').prepend(alert)
    }
    if (!chapter) extra = extras.find(item => item.id === params.get('extra'))
  }
  // Chapter tools are optional for the text. A slow calculator must not block reading.
  if (catalog) {
    const toolkit = view === 'tools' ? await catalog : await Promise.race([catalog.catch(()=>null), after(700)])
    if (toolkit) ({tools, mountTool, getToolAdvice} = toolkit)
  }
  for (let n = 1; n <= chapters.length + 1; n++) {
    for (const item of extras.filter(item => item.before === n)) {
      sequence.push({extra:item.id,title:item.title,url:extraLink(item.id)})
    }
    if (n <= chapters.length) sequence.push({n,title:label(n),url:link(n)})
  }
  document.documentElement.classList.remove('opening')
  if (chapter || extra) await openChapter()
  else directory()
}
// The book and all calculations stay usable even when the character is unavailable.
const mentor = import('./mentor.js')
mentor.catch(() => {})
// Keep the reading position stable when the CSS arrives after the chapter.
Promise.race([window.bookStyles, after(1200)]).then(start).then(async result => {
  try {
    const {mountMentor} = await mentor
    mountMentor({activeCard:academy?.activeCard, getToolAdvice, chapter:result?.app?.chapter || (result ? 0 : chapter), view, extra, chapters, tools, app:result?.app, link})
  } catch (error) {
    console.warn('Amr could not start', error)
    document.querySelectorAll('.wb-ask-amr, [data-lab-ask]').forEach(button => button.hidden = true)
  }
}).catch(()=>{
  // The chapter and its download links remain usable if enhancement fails.
  if (readyArticle) return
  document.documentElement.classList.add('opening')
  $('#boot [role=status]').textContent = 'This page couldn’t load. Check your connection and try again.'
})

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{})
}
