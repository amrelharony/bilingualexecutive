import {mountFigure} from './amr-figure.js'
import {mountCarry} from '../js/mascot/amr-carry.js?v=air-1'
import {lessonFor, lessons} from './amr-lessons.js'
import {mountVoice} from './mentor-voice.js'
import {bestPassage, passages, askBook, localIntent, cardNote, readingNote} from './mentor-answers.js'

function node(tag, text, cls) {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text) el.textContent = text
  return el
}
export function mountMentor({chapter, view, extra, chapters, tools, app, link, activeCard, getToolAdvice}) {
  const worksheet = app || (view === 'tools' ? tools[chapter-1] : null)
  const title = worksheet?.name || extra?.title || chapters[chapter-1]?.[0] ||
    ({tools:'Chapter tools',academy:'Academy',forge:'Forge',radar:'Radar'})[view] || 'Leading Human–AI Teams'
  const entry = !!app || (view === 'tools' && chapter > 0)
  const $ = selector => document.querySelector(selector)
  const article = $('.reading')
  const excerpt = passages(article)
  const headings = Array.from(article?.querySelectorAll('h2[id]') || [])
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let current, advice = entry ? (app?.advice || getToolAdvice()) : null
  let selectionHeading, selectedPassage, preserveSelection=false
  let lastReaction = -Infinity, returnTo, request, quiz, selection = '', timer
  let previous = null, pendingAnswer = null
  const personalised = () => lessonFor(chapter, selectionHeading?.id || current?.id)
  const label = chapter ? 'Chapter '+chapter+' · '+title : title
  const dock = node('aside',null,'mentor-dock')
  dock.setAttribute('aria-label','Amr, your book companion')
  dock.innerHTML = `<button class="mn-summon" aria-haspopup="dialog" aria-controls="mentor-chat">
    <span><strong>Ask Amr</strong><small></small></span><i aria-hidden="true">↗</i>
  </button><button class="mn-avatar" aria-label="Ask Amr" aria-haspopup="dialog" aria-controls="mentor-chat"></button>`
  const avatar = dock.querySelector('.mn-avatar')
  const summon = dock.querySelector('.mn-summon')
  const caption = summon.querySelector('small')
  const dialog = node('dialog')
  dialog.id = 'mentor-chat'
  dialog.setAttribute('aria-labelledby','mn-heading')
  dialog.innerHTML = `<div class="mn-stage"></div>
  <header>
    <div><h2 id="mn-heading">Ask Amr</h2><p class="mn-context"></p></div>
    <button class="mn-size" aria-label="Enlarge chat" aria-pressed="false" title="Enlarge chat">⤢</button>
    <button class="mn-options" aria-label="Amr settings" aria-controls="mn-prefs" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h4m4 0h8M4 16h9m4 0h3"/><circle cx="10" cy="8" r="2"/><circle cx="15" cy="16" r="2"/></svg></button>
    <button class="mn-close" aria-label="Close chat" autofocus>×</button>
  </header>
  <section id="mn-prefs" hidden>
    <h3>Amr settings</h3>
    <p>Amr stays silent until you choose Listen. Tilt is optional and lasts for this tab across both books.</p>
    <label><input type="checkbox" data-style> Reduce Amr’s motion</label>
    <p data-style-note></p>
    <div><button data-motion></button><button data-clear>Clear chat</button></div>
    <p data-motion-note role="status"></p>
    <a href="?chapter=1&amp;check=amr">Check Amr on this phone →</a>
    <button data-browse>Find a chapter or tool</button>
    <details class="mn-device">
      <summary>Open on another device</summary>
      <p>Scan the QR code to open this chapter or tool. Your entries, results and chat stay on this device.</p>
      <canvas hidden aria-label="QR code for this Book 2 page"></canvas>
      <a></a>
    </details>
  </section>
  <section id="mn-browse" hidden aria-label="Chapters and tools">
    <button class="mn-return">← Back to chat</button>
    <h3>Find a chapter or tool</h3>
    <input type="search" placeholder="Try capacity or chapter 8" aria-label="Search Book 2">
    <p role="status"></p>
    <div class="mn-matches"></div>
  </section>
  <div class="mn-log" role="log" aria-label="Conversation with Amr" tabindex="0"></div>
  <div class="mn-choices"></div>
  <div class="mn-audio" hidden><span role="status"></span><button data-pause>Pause</button><button data-stop>Stop</button></div>
  <form class="mn-input">
    <div class="mn-compose">
      <button type="button" data-mic aria-label="Dictate a question" aria-pressed="false" title="Dictate a question"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-3 0h6"/></svg></button>
      <textarea aria-label="Question for Amr" placeholder="Ask about this book…" rows="1" maxlength="500"></textarea>
      <button type="submit" class="mn-send" aria-label="Send question" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7m-7-6v14"/></svg></button>
    </div>
    <p class="mn-note" role="status"></p>
    <small>Typed questions may use AI. Leave out private details.</small>
  </form>`
  document.body.append(dock,dialog)
  document.body.classList.add('with-mentor')
  let style
  try { style = localStorage.getItem('amr-style') } catch {}
  const mode = $('[data-style]')
  // The settings offer one switch, still or moving. Moving means every reaction.
  if (!['professional','quiet'].includes(style)) style='playful'
  mode.checked = style === 'quiet'
  const figure = mountFigure(avatar,{chapter,view,style})
  const log = $('.mn-log')
  const choices = $('.mn-choices')
  const input = $('.mn-input textarea')
  const send = $('.mn-send')
  const note = $('.mn-note')
  const settings = $('#mn-prefs')
  const options = $('.mn-options')
  const voice = mountVoice(dialog,figure.react)
  const say = node('p',null,'mn-say')
  let sayTimer
  say.hidden = true
  say.setAttribute('aria-hidden','true')
  dock.append(say)
  function speak(text) {
    clearTimeout(sayTimer)
    say.hidden = !text
    say.textContent = text || ''
    if (text) sayTimer = setTimeout(()=>{ say.hidden = true },3600)
  }
  // Pointing, fast scrolling, copying, downloads and coming back. Chat works without it.
  mountCarry(avatar,figure,{onLift:()=>speak('')})
  import('../js/mascot/amr-senses.js?v=4').then(()=>{
    const answer = window.AmrSenses.figurePlayer(figure,speak,()=>style)
    window.AmrSenses.start({figure:()=>avatar,listen:figure.listen,play:(...cue)=>{
      const played = answer(...cue)
      if (played) lastReaction = performance.now()
      return played
    },kinds:['point','arrive','take','watch','copy','theme','rush','leave','back']})
  }).catch(()=>{})
  const state = () => JSON.stringify([
    current?.id, ['field','edit'].includes(advice?.kind), advice?.explanation, advice?.focus,
    advice?.scenario, advice?.change, advice?.next, advice?.hasResult, activeCard?.id, activeCard?.revealed, activeCard?.saved, selection
  ])
  function react(pose, deliberate = false) {
    if (!pose || document.hidden || (!deliberate && performance.now()-lastReaction<2400)) return
    lastReaction = performance.now()
    figure.react(pose)
  }
  function track() {
    const next = headings.filter(h => h.getBoundingClientRect().top < Math.min(145,innerHeight*.28)).at(-1)
    if (current !== next) {
      if (current && next) react('read')
      current = next
    }
    const cue = entry && advice ? (['field','edit'].includes(advice.kind) || advice.hasResult===false ? 'Help with this step' : 'Explain my result')
      : activeCard ? 'Discuss this card' : current ? 'Explain this section' : chapter ? 'Explore chapter '+chapter : 'Find a starting point'
    caption.textContent = selection ? 'Explain selected text' : cue
  }
  track()
  window.addEventListener('scroll',()=>{clearTimeout(timer); timer=setTimeout(track,350)},{passive:true})
  window.addEventListener('human-ai:tool',e => {
    if (!entry) return
    advice = e.detail
    track()
    const {kind, pose} = advice
    if (kind === 'ask') return open('result')
    if (kind === 'ready') return
    const filed = kind === 'save' || kind === 'copy'
    react(filed ? 'save-card' : pose, ['result','save','copy','clear','example'].includes(kind))
  })
  window.addEventListener('human-ai:card',e=>{
    const previousCard = activeCard
    const card = activeCard = e.detail
    // A saved card stays saved as it turns. Acknowledge only the change,
    // so revisiting it never looks like a second save.
    const same = previousCard?.id === card.id
    const filed = same && card.saved && !previousCard.saved
    const flipped = same && card.revealed && !previousCard.revealed
    react(filed ? 'save-card' : flipped ? 'reveal' : 'open-card', filed || flipped)
    track()
  })
  document.addEventListener('play',e=>{ if (e.target.matches('video')) react('popcorn') },true)
  const offlineNote = 'Offline. Use the guidance and practice already loaded on this page.'
  window.addEventListener('offline',()=>{ if (dialog.open) note.textContent = offlineNote })
  window.addEventListener('online',()=>{ if (note.textContent===offlineNote) note.textContent='' })
  if (view === 'read' && article) {
    dock.addEventListener('pointerdown',()=>{preserveSelection=true})
    document.addEventListener('pointerup',()=>setTimeout(()=>{preserveSelection=false},100))
    document.addEventListener('pointercancel',()=>{preserveSelection=false})
    document.addEventListener('selectionchange',()=>{
      const selected = window.getSelection()
      if (dialog.open || (preserveSelection && selected?.isCollapsed)) return
      const start = selected?.rangeCount && selected.getRangeAt(0).startContainer
      selection = start && article.contains(start) && article.contains(selected.getRangeAt(0).endContainer) ? selected.toString().trim().slice(0,450) : ''
      const parent = start?.nodeType === 1 ? start : start?.parentElement
      selectedPassage = selection ? parent?.closest('p,li,td,th')?.textContent : ''
      selectionHeading = selection ? headings.filter(h => h.contains(start) || (h.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING)).at(-1) : null
      if (selection) caption.textContent = 'Explain selected text'
      else track()
    })
  }
  function revealMessage(bubble) {
    // Long answers should open at the beginning, including after a resize.
    const offset = bubble.getBoundingClientRect().top - log.getBoundingClientRect().top
    log.scrollTop = Math.max(0, log.scrollTop + offset - 12)
  }
  function addMessage(text, who='amr', source='') {
    const bubble = node('div',null,'mn-message mn-'+who)
    bubble.append(node('p',text))
    if (who === 'amr') {
      const row = node('div',null,'mn-meta')
      const listen = node('button','Listen')
      listen.type = 'button'
      listen.onclick = () => voice.listen(listen,text)
      row.append(listen, node('small',source || (chapter ? 'Chapter '+chapter : 'Book 2')))
      bubble.append(row)
    }
    log.append(bubble)
    while (log.children.length > 24) log.firstElementChild.remove()
    revealMessage(bubble)
    requestAnimationFrame(()=>{ if (log.lastElementChild===bubble && dialog.open) revealMessage(bubble) })
    return bubble
  }
  function addAction(text, command, url) {
    const item = node(url ? 'a' : 'button',text)
    if (url) item.href = url
    else item.onclick = () => {
      voice.stop()
      cancel()
      note.textContent = ''
      if (command==='browse') return browse()
      respond(command,text)
    }
    choices.append(item)
  }
  function findMaterial(question) {
    const local = bestPassage(question,excerpt)
    if (local) return local.text
    const item = bestPassage(question,lessons.map((lesson,i)=>({heading:chapters[i][0], text:lesson.takeaway})))
    return item ? item.heading+' — '+item.text : null
  }
  function optionsForPage() {
    choices.replaceChildren()
    if (quiz) {
      addAction('Show answer','solution')
      addAction('Back to help','welcome')
      return
    }
    if (entry && advice) {
      if (advice.hasResult !== false) addAction('My result','result')
      if (advice.change) addAction('What changed?','change')
      if (advice.focus) addAction('Field help','field')
      addAction('Next step','next')
      if (advice.scenario) addAction('What if?','scenario')
      addAction('How to use it','how')
      addAction('Book connection','book')
    }
    if (activeCard) addAction(activeCard.revealed ? 'Explain card' : 'Card hint','card')
    if (chapter) {
      if (!entry) {
        addAction(selection ? 'Selected text' : current ? 'This section' : 'Key idea','idea')
        addAction('Example','example')
      }
      addAction('Quiz me','quiz')
      if (view !== 'tools') addAction('Chapter tool ↗',null,link(chapter,'tools'))
      if (view !== 'read') addAction('Read chapter ↗',null,link(chapter,'read')+'&resume=1')
      else addAction('Flashcards ↗',null,link(chapter,'academy'))
    } else {
      if (extra) addAction(selection ? 'Selected text' : 'Key idea','idea')
      addAction('Find my chapter','choose')
      addAction('Radar or Forge?','collections')
      addAction('Chapter 1 ↗',null,link(1,'read'))
      addAction('Radar ↗',null,'?view=radar')
      addAction('Forge ↗',null,'?view=forge')
    }
    if (chapter) addAction('Two perspectives','perspectives')
    addAction('Find a tool','browse')
  }
  function respond(action, question) {
    if (question) addMessage(question,'user')
    const lesson = personalised()
    const card = activeCard
    let text, source, pose = 'talk'
    quiz = false
    if (action === 'result' && advice?.hasResult===false) {
      text = [advice.explanation, advice.next].filter(Boolean).join('\n\n')
      source = 'Getting started'
      pose = 'read'
    } else if (action === 'scenario' && entry) {
      text = advice?.scenario || 'Finish a valid run first. I can then change one assumption and show the effect without editing your entries.'
      source = 'What if? · Inputs unchanged'
      pose = 'think'
    } else if (action === 'how' && entry) {
      text = [worksheet.description, app ? 'Choose Try example for a walkthrough. Edit the values, then '+(view==='radar'?'choose Show diagnosis.':'choose Build document.')+' Pin a result to compare a second scenario.' : 'Load the editable example or enter your own values. The result updates as you work. Choose Ask Amr about this result for an explanation.',advice?.focus].filter(Boolean).join('\n\n')
      source = title
      pose = 'write'
    } else if (action === 'book' && lesson) {
      text = [lesson.takeaway,worksheet?.description,advice?.next].filter(Boolean).join('\n\n')
      source = 'Chapter '+chapter+' · '+chapters[chapter-1][0]
      pose = 'read'
    } else if (action === 'perspectives' && lesson) {
      pose = 'compare'
      const [business,technical] = viewpoints[chapter-1]
      text = 'Business\n'+business+'\n\nTechnology\n'+technical
      if (advice?.hasResult && advice.next) text += '\n\n'+advice.next
      source = 'Chapter '+chapter+' · Two perspectives'
    } else if (action === 'result' && advice) {
      text = [advice.explanation,advice.change,advice.next].filter(Boolean).join('\n\n')
      source = 'Your worksheet'
      pose = advice.pose
    } else if (action === 'change') {
      pose = advice?.change ? 'compare' : 'guide'
      text = advice?.change || (app
        ? 'Run your own scenario twice in this browser to compare results. Examples stay separate. Pin a result to choose a baseline for this visit.'
        : 'I don’t have a previous completed result to compare on this browser yet.')
    } else if (action === 'next') text = advice?.next || lesson?.tool
    else if (action === 'field') text = advice?.focus
    else if (action === 'card' && card) {
      text = cardNote(lesson,card)
      source = 'Current flashcard'
      pose = 'quiz'
    } else if (selection && (!action || action==='idea' || action==='welcome')) {
      const related = excerpt.find(p=>p.id===selectionHeading?.id && !p.text.includes(selection) && p.text!==selectedPassage)
      text = readingNote(lesson, selection, selectedPassage, related?.text)
      source = selectionHeading?.textContent || title
      pose = 'explain'
    } else if (action === 'idea') {
      text = lesson?.hint || (extra && [extraGuides[extra.id],excerpt[0]?.text].filter(Boolean).join('\n\n')) || excerpt[0]?.text
      source = selectionHeading?.textContent || current?.textContent || title
      pose = 'read'
    } else if (action === 'example') { text = lesson?.example; pose = 'watch' }
    else if (action === 'quiz' && lesson) {
      quiz = true
      text = lesson.question
      pose = 'quiz'
    } else if (action === 'solution' && lesson) {
      text = lesson.answer
      source = 'Practice answer'
      pose = 'reveal'
    } else if (action === 'choose') {
      pose = 'guide'
      text = 'What decision are you facing? Start with chapter 3 to choose work, 6 to limit permissions, 8 to protect reviewer time, or 12 to check the economics.'
    } else if (action === 'collections') text = 'Start in Radar to diagnose a risk or test a scenario. Use Forge to turn the findings into a working agreement, staffing rota, evidence plan, exit runbook or investment memo.'
    else if (entry && advice) {
      text = ['field','edit'].includes(advice.kind) && advice.focus ? advice.focus : [advice.explanation,advice.change].filter(Boolean).join('\n\n')
      source = 'Current worksheet'
      pose = advice.pose
    } else if (card) {
      text = card.revealed ? 'You’re reviewing “'+card.question+'” Ask me to connect the answer to this chapter or try a practice question.' :
        'Take a moment with “'+card.question+'” I can give you a hint before you flip the card.'
    } else if (lesson) {
      text = current || selection ? lesson.hint : lesson.welcome
      source = selectionHeading?.textContent || current?.textContent || title
      pose = 'read'
    } else if (view==='radar') text = 'Which risk do you need to test? Look at reach for a slow emergency stop, queue for a backlog, release for evidence, exit for supplier dependence or break-even for cost.'
    else if (view==='forge') text = 'What do you need to take to the next meeting? Build a service agreement, review rota, evidence plan, exit runbook or investment memo. Each builder gives you an editable example.'
    else if (extra) text = extraGuides[extra.id] || excerpt[0]?.text || 'This section connects the ideas in the book. Choose a chapter or ask me how to apply one of the frameworks.'
    else text = 'I’m Amr. Tell me where your team is getting stuck, or choose a starting point. I can walk you through a chapter, test your understanding or help interpret a result.'
    addMessage(text || lesson?.takeaway || 'What decision would you like to work through?', 'amr',source)
    optionsForPage()
    if (action === 'choose') {
      choices.replaceChildren()
      addAction('All chapters and tools','browse')
      addAction('Back to help','welcome')
      for (const n of [3,6,8,12]) addAction('Ch. '+n+' · '+['Work','Access','People','Value'][[3,6,8,12].indexOf(n)],null,link(n,'read'))
    }
    react(pose,true)
    previous = state()
    if (question && !dialog.contains(document.activeElement)) choices.querySelector('button,a')?.focus({preventScroll:true})
  }
  function cancel() {
    request?.abort()
    request = null
    pendingAnswer?.remove()
    pendingAnswer = null
    send.disabled = !input.value.trim()
  }
  async function ask(question) {
    voice.stop()
    note.textContent = ''
    const local = localIntent(question)
    if (local === 'browse') return browse()
    if (local === 'card' && activeCard) return respond(local,question)
    if (local && chapter && (entry || !['result','change','field','how','book','scenario'].includes(local)) &&
        local!=='card' && (local!=='solution'||quiz)) return respond(local,question)
    if (local === 'idea' && extra) return respond('idea',question)
    if (quiz && chapter) {
      const lesson = personalised()
      addMessage(question,'user')
      addMessage('Compare your answer with the book’s guidance.\n\n'+lesson.answer+'\n\n'+lesson.example,'amr','Practice answer')
      quiz = false
      optionsForPage()
      react('read',true)
      return
    }
    const chapterRequest = question.match(/\b(?:chapter|ch\.?)\s*(\d{1,2})\b/i)
    const n = Number(chapterRequest?.[1])
    if (n>0 && n<=13 && /^(?:open |go to |take me to )?(?:chapter|ch\.?)\s*\d{1,2}[?.]?$/i.test(question)) {
      addMessage(question,'user')
      react('read',true)
      addMessage(lessons[n-1].takeaway,'amr',chapters[n-1][0])
      optionsForPage()
      addAction('Open chapter '+n,null,link(n,'read'))
      return
    }
    const guide = personalised()
    const source = findMaterial(question)
    const context = [label,worksheet?.description,guide?.takeaway,current?.textContent,guide?.hint,guide?.example,source,activeCard?.question,activeCard?.revealed && activeCard.answer].filter(Boolean).join('\n')
    addMessage(question,'user')
    if (!navigator.onLine) {
      addMessage(source || guide?.hint || offlineNote,'amr','Book guidance · Offline')
      optionsForPage()
      return
    }
    const controller = new AbortController()
    request = controller
    send.disabled = true
    pendingAnswer = addMessage('Checking the book…','waiting')
    react('think',true)
    const timeout = setTimeout(()=>controller.abort(),14500)
    try {
      const reply = await askBook(question,context,controller.signal)
      if (request !== controller) return
      pendingAnswer.remove()
      addMessage(reply,'amr','AI answer')
    } catch {
      if (request !== controller) return
      pendingAnswer.remove()
      addMessage(source || guide?.hint || 'Try asking about delegation, review capacity or pilot costs. You can also choose a starting point below.', 'amr','Book guidance · AI unavailable')
    } finally {
      clearTimeout(timeout)
      if (request === controller) {
        request = pendingAnswer = null
        send.disabled = !input.value.trim()
        quiz = false
        optionsForPage()
        react('talk',true)
      }
    }
  }
  // Amr stands next to the open chat, never in it: beside the window, or on its
  // upper edge on a phone held upright. mentor.css decides which one fits.
  const roomy = matchMedia('(min-width:670px) and (min-height:550px)')
  function settle() {
    if (dialog.open) figure.converse(getComputedStyle($('.mn-stage')).getPropertyValue('--mn-side').trim() || 'right')
  }
  function viewport() {
    const v = window.visualViewport
    dialog.classList.toggle('mn-short',(v?.height || innerHeight) < 480)
    dialog.classList.toggle('mn-keyboard',(v?.height || innerHeight) < 340 &&
      (v?.height < innerHeight - 80 || document.activeElement === input))
    // On a phone the keyboard takes the room he stands in. He waits until it closes.
    const room = v?.height || innerHeight
    dialog.classList.toggle('mn-alone',!roomy.matches && (room < innerHeight - 80 || room < (innerWidth < 640 ? 480 : 270)))
    dialog.style.setProperty('--mn-height',(v?.height || innerHeight)+'px')
    dialog.style.setProperty('--mn-y',(v?.offsetTop || 0)+'px')
    settle()
    if (dialog.open && log.lastElementChild) revealMessage(log.lastElementChild)
  }
  function open(action) {
    if (dialog.open) return
    // The dock press has delivered its selection. Don't suppress a new range
    // immediately after chat closes, including keyboard selections.
    preserveSelection=false
    track()
    returnTo = document.activeElement
    $('.mn-context').textContent = label
    settings.hidden = true
    options.setAttribute('aria-expanded','false')
    $('.mn-stage').append(avatar)
    avatar.setAttribute('aria-label','Go to question')
    avatar.removeAttribute('aria-haspopup')
    avatar.removeAttribute('aria-controls')
    avatar.title = 'Go to question'
    if (!navigator.onLine) note.textContent = offlineNote
    else if (note.textContent===offlineNote) note.textContent=''
    viewport()
    dialog.showModal()
    settle()
    offerTilt()
    document.documentElement.classList.add('mn-open')
    if (!history.state?.mentor) history.pushState({...history.state,mentor:true},'')
    if (action || !log.children.length || state() !== previous) respond(action || 'welcome')
    else { revealMessage(log.lastElementChild); react('wave',true) }
  }
  function finish() {
    voice.stop()
    window.AmrNaturalVoice?.forget()
    cancel()
    dock.append(avatar)
    figure.converse()
    avatar.setAttribute('aria-label','Ask Amr')
    avatar.setAttribute('aria-haspopup','dialog')
    avatar.setAttribute('aria-controls','mentor-chat')
    avatar.removeAttribute('title')
    resetPanels()
    document.documentElement.classList.remove('mn-open')
    figure.react('rest')
    if (selection && !window.getSelection()?.toString().trim()) { selection=''; selectionHeading=null; track() }
    if (returnTo?.isConnected) returnTo.focus({preventScroll:true})
  }
  function close() {
    if (!dialog.open) return
    dialog.close()
    finish()
    if (history.state?.mentor) history.back()
  }
  if (history.state?.mentor) {
    const {mentor,...clean} = history.state
    history.replaceState(clean,'')
  }
  window.addEventListener('popstate',()=> {
    if (dialog.open && !history.state?.mentor) { dialog.close(); finish() }
    else if (!dialog.open && history.state?.mentor) open()
  })
  dialog.oncancel = event => {
    event.preventDefault()
    if (!catalog.hidden || !settings.hidden) return resetPanels(true)
    close()
  }
  $('.mn-close').onclick = close
  dialog.addEventListener('click',e=>{
    // A link out of chat replaces its temporary history entry. Back returns to the page once.
    const link = e.target.closest('a[href]')
    if (link && history.state?.mentor && !e.defaultPrevented && e.button === 0 &&
        !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && !link.target &&
        !link.hasAttribute('download') && link.origin === location.origin && link.href !== location.href) {
      e.preventDefault()
      dialog.close()
      finish()
      location.replace(link.href)
      return
    }
    if (e.target !== dialog && !e.target.matches('.mn-stage')) return
    const box = dialog.getBoundingClientRect()
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close()
  })
  summon.onclick = () => open()
  avatar.onclick = () => {
    const knocked = figure.tapped()
    if (!dialog.open) return open()
    if (knocked) return
    resetPanels()
    input.focus()
  }
  input.addEventListener('focus',viewport)
  input.addEventListener('blur',viewport)
  window.visualViewport?.addEventListener('resize',viewport)
  window.visualViewport?.addEventListener('scroll',viewport)
  const catalog = $('#mn-browse')
  const search = catalog.querySelector('input')
  const matches = catalog.querySelector('.mn-matches')
  const summary = catalog.querySelector('[role=status]')
  const enlarge = $('.mn-size')
  enlarge.onclick = () => {
    const expanded = dialog.classList.toggle('mn-large')
    enlarge.setAttribute('aria-pressed',String(expanded))
    enlarge.title = expanded ? 'Restore chat size' : 'Enlarge chat'
    enlarge.setAttribute('aria-label',enlarge.title)
    viewport()
  }
  const device = $('.mn-device')
  const canvas = device.querySelector('canvas')
  device.ontoggle = async () => {
    if (!device.open) {
      window.AmrLinkQR?.clear(canvas)
      canvas.hidden=true
      return
    }
    // Build a public destination from known fields only. Never transfer the
    // original query, draft, selection, import flag or link credentials.
    const dest = new URL('./',location.href)
    if (view!=='read') dest.searchParams.set('view',view)
    if (app) {
      const id=new URLSearchParams(location.search).get('app')
      if (/^[a-z]+$/.test(id)) dest.searchParams.set('app',id)
    } else if (chapter) dest.searchParams.set('chapter',chapter)
    else if (extra) dest.searchParams.set('extra',extra.id)
    if (view==='read' && current?.id) dest.hash=current.id
    const a=device.querySelector('a')
    a.textContent=dest.href
    a.href=dest.href
    try {
      await import('../js/mascot/amr-link-qr.js')
      if (!device.open) return
      await window.AmrLinkQR.draw(canvas,dest.href)
      if (!device.open) return
      canvas.hidden=false
      device.scrollIntoView({block:'nearest'})
    } catch { canvas.hidden=true }
  }
  function resetPanels(focus=false) {
    device.open=false
    catalog.hidden = settings.hidden = true
    options.setAttribute('aria-expanded','false')
    if (focus) options.focus({preventScroll:true})
  }
  options.onclick = () => {
    const show = settings.hidden
    resetPanels()
    if (!show) return
    voice.stop()
    settings.hidden=false
    settings.scrollTop=0
    options.setAttribute('aria-expanded','true')
  }
  let rows, readyGroups = 0
  function filterCatalog() {
    const words = search.value.toLowerCase().trim().split(/\s+/)
    const visible = rows.filter(item => words.every(w=>item.search.includes(w)))
    summary.textContent = visible.length ? visible.length+' matches' : 'No matches. Try a topic or chapter number.'
    matches.replaceChildren()
    let group=''
    for (const item of visible) {
      if (group!==item.group) {
        group=item.group
        matches.append(node('h4',group))
      }
      const a = node('a',item.label)
      a.href=item.href
      matches.append(a)
    }
    if (readyGroups<3) {
      const hint=node('p','More tools load when connected.')
      matches.append(hint)
      for (const key of ['tools','radar','forge']) {
        const link=node('a',({tools:'Chapter tools',radar:'Radar',forge:'Forge'})[key]+' ↗')
        link.href='?view='+key
        matches.append(link)
      }
    }
  }
  function browse() {
    resetPanels()
    voice.stop()
    catalog.hidden=false
    search.value=''
    catalog.scrollTop=0
    catalog.querySelector('button').focus({preventScroll:true})
    if (!rows) {
      rows = chapters.map(([name,desc],i)=>({
        group:'Chapters',label:(i+1)+' · '+name,href:link(i+1,'read'),
        search:('chapter '+(i+1)+' '+name+' '+desc).toLowerCase()
      }))
      const collect = (key,group) => mod => {
        for (const [i,t] of mod[key].entries()) {
          const n = t.chapter || i+1
          rows.push({group, label:t.name+' · Ch. '+n,
            search:(group+' chapter '+n+' '+t.name+' '+t.description).toLowerCase(),
            href:key==='tools' ? link(n,key) : '?view='+key+'&app='+t.id})
        }
        readyGroups++
        if (!catalog.hidden) filterCatalog()
      }
      import('./tools.js').then(collect('tools','Chapter tools')).catch(()=>{})
      import('./radar.js').then(collect('radar','Radar')).catch(()=>{})
      import('./forge.js').then(collect('forge','Forge')).catch(()=>{})
    }
    filterCatalog()
  }
  $('[data-browse]').onclick = browse
  search.oninput = filterCatalog
  catalog.querySelector('button').onclick=()=>resetPanels(true)
  $('[data-clear]').onclick = () => {
    voice.stop()
    cancel()
    input.value = ''
    send.disabled = true
    note.textContent=''
    log.replaceChildren()
    settings.hidden = true
    options.setAttribute('aria-expanded','false')
    respond('welcome')
    options.focus({preventScroll:true})
  }
  input.oninput = () => { send.disabled = !!request || !input.value.trim() }
  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      if (!send.disabled) $('.mn-input').requestSubmit()
    }
  }
  $('.mn-input').onsubmit = e => {
    e.preventDefault()
    if (request || !input.value.trim()) return
    const question = input.value.trim()
    input.value = ''
    send.disabled = true
    ask(question)
  }
  const {changeStyle, offerTilt} = setupMotion(figure, dock, avatar, reduced,style==='quiet')
  const describe = () => {
    $('[data-style-note]').textContent = ({
      professional:'Amr focuses on your work and results.',
      balanced:'Tap to chat. Hold his hand for a high five, his hair for a pat, beside his ear for a listening gesture or his shoes for a hop.',
      playful:'Try a high five or a pat. With motion enabled, Amr also notices turns and pickups.',
      quiet:'Amr stays still. Tap to chat as usual.'
    })[style]+' This setting applies to both books on this device.'
  }
  mode.onchange = () => {
    style=mode.checked ? 'quiet' : 'playful'
    figure.setStyle(style)
    changeStyle(style==='quiet')
    describe()
    try { localStorage.setItem('amr-style', style) }
    catch { $('[data-style-note]').textContent='Motion setting changed for this page only.' }
  }
  describe()
}

function setupMotion(figure,dock,avatar,reduced,quiet) {
  const check = new URLSearchParams(location.search).get('check') === 'amr'
  const button = document.querySelector('[data-motion]')
  const message = document.querySelector('[data-motion-note]')
  const tilt = window.AmrTilt
  const supported = !!tilt?.available
  const blocked = () => quiet || reduced.matches || !supported
  let grant, sensorTimer, attempt = 0, pending = false
  const sprite = avatar.querySelector('.amr-figure')
  function checkSignal() {
    clearTimeout(sensorTimer)
    if (!grant || document.hidden) return
    sensorTimer = setTimeout(()=>{
      if (grant && !document.hidden && !sprite.style.getPropertyValue('--amr-lean')) {
        tilt.remember(false)
        update(null,'No tilt signal received. Check motion access in your browser, then try again.')
      }
    },5500)
  }
  document.addEventListener('visibilitychange',checkSignal)
  const update = (value, status) => {
    grant = blocked() ? null : value
    figure.setMotion(grant)
    checkSignal()
    button.hidden = !supported
    button.textContent = grant ? 'Turn off tilt' : 'Allow tilt'
    button.disabled = blocked() || pending
    button.setAttribute('aria-pressed', String(!!grant))
    message.textContent = !supported ? '' : quiet || reduced.matches ? 'Tilt is paused for reduced motion.' : status || (grant ? 'Hold the phone normally, then lean it to either side.' : 'Motion stays on this device.')
  }
  async function permission(sensor) {
    if (!sensor) return false
    try { return !sensor.requestPermission || await sensor.requestPermission() === 'granted' }
    catch { return false }
  }
  async function toggle(event) {
    if (!event.isTrusted || pending || blocked()) return
    if (grant) { tilt.remember(false); update(null); return }
    const id = ++attempt
    pending = button.disabled = true
    // iOS needs both permission requests inside the same tap. Attach only
    // listeners for APIs granted by the browser, even after navigation.
    const [orientation,motion] = await Promise.all([permission(window.DeviceOrientationEvent),permission(window.DeviceMotionEvent)])
    if (id !== attempt) return
    pending = false
    tilt.remember({orientation,motion})
    update(tilt.read(), !orientation && !motion ? 'Motion access was denied. You can still use touch.' : '')
  }
  button.onclick = toggle
  update(tilt?.read())
  const changeStyle = value => {
    quiet = value
    if (blocked()) {
      if (pending || grant) tilt?.remember(false)
      ++attempt
      pending = false
    }
    update(grant)
  }
  function offerTilt() {
    if (!grant && !pending) tilt?.offer(document.getElementById('mentor-chat'), toggle, blocked)
  }
  reduced.addEventListener('change',()=>changeStyle(quiet))
  if (!check || !document.querySelector('.chapter-title')) return {changeStyle,offerTilt}
  const test = node('aside',null,'mn-check')
  test.innerHTML = `<strong>Try Amr on this phone</strong>
    <p>Scroll the chapter, tap Amr and choose Allow tilt. Close the chat and slowly lean left, then right. Watch Amr beside the chat button.</p>
    <div><span data-check="scroll">Scroll</span><span data-check="tap">Tap</span><span data-check="tilt">Tilt</span></div>
    <a href="?chapter=1">Finish check</a>`
  test.querySelector('a').href = '?chapter='+(Number(new URLSearchParams(location.search).get('chapter')) || 1)
  document.querySelector('.chapter-title').after(test)
  function pass(name) {
    const chip = test.querySelector('[data-check="'+name+'"]')
    if (!chip.dataset.pass) {
      chip.dataset.pass = 'true'
      chip.textContent += ' ✓'
    }
  }
  dock.addEventListener('click',()=>pass('tap'))
  window.addEventListener('scroll',()=>{
    const b = avatar.getBoundingClientRect()
    if (scrollY>40 && b.top >= 0 && b.bottom <= innerHeight+1 && avatar.closest('.mentor-dock')) pass('scroll')
  },{passive:true})
  // Confirm what appeared in the dock, even when a transition was interrupted.
  const directions = new Set()
  let measuring = false
  function observeLean() {
    if (measuring || !enabled || !dock.contains(avatar) || document.hidden) return
    measuring = true
    const end = performance.now() + 400
    function sample() {
      if (enabled && dock.contains(avatar) && !document.hidden) {
        const matrix = getComputedStyle(sprite).transform
        if (matrix !== 'none') {
          const rotation = new DOMMatrixReadOnly(matrix)
          const degrees = Math.atan2(rotation.b,rotation.a)*180/Math.PI
          if (Math.abs(degrees) >= 4) {
            directions.add(Math.sign(degrees))
            pass('tilt')
            const chip = test.querySelector('[data-check="tilt"]')
            const caption = directions.size === 2 ? 'Both ways ✓' : degrees < 0 ? 'Left ✓' : 'Right ✓'
            if (chip.textContent !== caption) chip.textContent = caption
          }
        }
        if (directions.size < 2 && performance.now() < end) return requestAnimationFrame(sample)
      }
      measuring = false
    }
    requestAnimationFrame(sample)
  }
  new MutationObserver(observeLean).observe(sprite,{attributes:true,attributeFilter:['style']})
  return {changeStyle,offerTilt}
}

// Paired questions connect the chapter to two people in the same decision.
const viewpoints = [
  ['Who can act on the investigation, and who accepts it?', 'Which lookups can the agent choose? Which writes must the system block?'],
  ['How long does the recipient wait for usable work?', 'Trace the timestamps from first submission through review and any rework.'],
  ['Which cases actually need judgment or an investigation?', 'Test a fixed rule against the same cases before adding an agent.'],
  ['Who can make the decision when the usual owner is away?', 'Demonstrate how an unresolved case reaches an authorised substitute.'],
  ['What evidence would the recipient accept as complete?', 'Show how instructions, source limits and stop conditions are enforced.'],
  ['Who could act on an unchecked message or a changed record?', 'Test the smallest permission set and prove the stop route works.'],
  ['Which case should be accepted first when two teams are waiting?', 'Trace a handoff that the receiving team rejects. Who owns the open case?'],
  ['Which work will move to protect qualified review time?', 'Measure queue growth after interruptions, absences and returned cases.'],
  ['Which finding would stop the release regardless of the average?', 'Repeat the same case and capture the evidence behind each difference.'],
  ['Whose trust is at risk if the service makes a mistake?', 'Link each required FACTS check to evidence for this version of the service.'],
  ['Who owns unresolved cases during containment and recovery?', 'Show how to reconcile uncertain actions before restoring access.'],
  ['Which released hours can the team actually use, and what cash cost changes?', 'Vary review effort, run cost and failure volume. Which assumption reverses the decision?'],
  ['Who decides whether the pilot can continue at the next review?', 'Rehearse the fallback and preserve a dated record of what changed.']
]

const extraGuides = {
  '01':'Use this page to check the edition and permissions before you share a passage or adapt a worksheet.',
  '02':'Follow one piece of work from the system’s green light to the person who needs to use it. Where does responsibility change hands?',
  '03':'Start by separating the work an agent can choose from the decisions a person owns. Chapter 3 helps you compare that route with a simpler rule.',
  '07':'Try writing a delegation brief before granting access. Then test what happens when the decision owner is away.',
  '11':'Trace one handoff across teams and check whether the receiving team has enough qualified time to review it.',
  '14':'Read the next chapters as three decisions. What evidence earns release? What sustains trust? What would justify a restart?',
  '18':'Compare the extra cost of the pilot with the time the team can really use. Carry that evidence into the next funding decision.',
  '21':'Return to the person waiting for an answer. What can they do now that they could not do before the system finished?',
  '22':'Choose a live decision first. Find a tool below to work through it, then use Radar to test a risk or Forge to prepare a document.',
  '23':'Pick one dependency and rehearse how the team would keep serving people during a supplier change. Try the supplier exit rehearsal in Radar.',
  '24':'Start with one planning period and a single unit of work. Vary review effort and check when the pilot stops paying off.',
  '25':'Select a term and its definition to keep them together in chat. Try explaining that term to the person who accepts the work.',
  '26':'Start with the claim you need to check, then match it to the source, date and scope of the evidence.',
  '27':'Use these questions to plan a review with the accountable specialists. Record which evidence applies to the service you are actually deploying.',
  '28':'Choose a term, follow it into the chapter, then ask me to explain that section or give an example.',
  '29':'Choose the decision you need to make. Use Find a tool below to locate the worksheet, stress test or builder that fits it.',
  '30':'Use the figure or table title to find the relevant chapter. Ask what each comparison measures and which decision would change if the numbers moved.'
}
