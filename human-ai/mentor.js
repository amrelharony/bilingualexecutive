import {mountFigure} from './amr-figure.js'
import {lessonFor, lessons} from './amr-lessons.js'
import {mountVoice} from './mentor-voice.js'
import {bestPassage, passages, askBook} from './mentor-answers.js'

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
  let selectionHeading, preserveSelection=false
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
  dialog.innerHTML = `<header>
    <div class="mn-slot"></div>
    <div><h2 id="mn-heading">Ask Amr</h2><p class="mn-context"></p></div>
    <button class="mn-options" aria-label="Amr settings" aria-controls="mn-prefs" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h4m4 0h8M4 16h9m4 0h3"/><circle cx="10" cy="8" r="2"/><circle cx="15" cy="16" r="2"/></svg></button>
    <button class="mn-close" aria-label="Close chat" autofocus>×</button>
  </header>
  <section id="mn-prefs" hidden>
    <h3>How Amr joins in</h3>
    <p>Amr stays silent until you choose Listen. Tilt is optional and uses this device only.</p>
    <div><button data-motion></button><button data-clear>Clear chat</button></div>
    <p data-motion-note role="status"></p>
    <a href="?chapter=1&amp;check=amr">Check Amr on this phone →</a>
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
  const figure = mountFigure(avatar,{chapter,view,style})
  const log = $('.mn-log')
  const choices = $('.mn-choices')
  const input = $('.mn-input textarea')
  const send = $('.mn-send')
  const note = $('.mn-note')
  const settings = $('#mn-prefs')
  const options = $('.mn-options')
  const voice = mountVoice(dialog,figure.react)
  const state = () => JSON.stringify([
    current?.id, advice?.kind === 'field', advice?.explanation, advice?.focus,
    advice?.change, advice?.next, advice?.hasResult, activeCard?.id, activeCard?.revealed, selection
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
    const cue = entry && advice ? (advice.kind === 'field' || advice.hasResult===false ? 'Help with this step' : 'Explain my result')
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
    react(pose, ['result','save','copy','clear','example'].includes(kind))
  })
  window.addEventListener('human-ai:card',e=>{
    const card = activeCard = e.detail
    react(card.saved ? 'write' : card.revealed ? 'read' : 'quiz')
    track()
  })
  document.addEventListener('play',e=>{ if (e.target.matches('audio,video')) react(e.target.tagName === 'AUDIO' ? 'listen':'watch') },true)
  window.addEventListener('offline',()=>{ if (dialog.open) note.textContent = 'Offline. Chapter guidance and practice still work here.' })
  if (view === 'read' && article) {
    dock.addEventListener('pointerdown',()=>{preserveSelection=true})
    document.addEventListener('pointerup',()=>setTimeout(()=>{preserveSelection=false},100))
    document.addEventListener('pointercancel',()=>{preserveSelection=false})
    document.addEventListener('selectionchange',()=>{
      const selected = window.getSelection()
      if (dialog.open || preserveSelection) return
      const start = selected?.rangeCount && selected.getRangeAt(0).startContainer
      selection = start && article.contains(start) ? selected.toString().trim().slice(0,450) : ''
      selectionHeading = selection ? headings.filter(h => h.contains(start) || (h.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING)).at(-1) : null
      if (selection) caption.textContent = 'Explain selected text'
      else track()
    })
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
    log.scrollTop = log.scrollHeight
    return bubble
  }
  function addAction(text, command, url) {
    const item = node(url ? 'a' : 'button',text)
    if (url) item.href = url
    else item.onclick = () => {
      voice.stop()
      cancel()
      note.textContent = ''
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
      if (extra) addAction('Key idea','idea')
      addAction('Find my chapter','choose')
      addAction('Radar or Forge?','collections')
      addAction('Chapter 1 ↗',null,link(1,'read'))
      addAction('Radar ↗',null,'?view=radar')
      addAction('Forge ↗',null,'?view=forge')
    }
  }
  function respond(action, question) {
    if (question) addMessage(question,'user')
    const lesson = personalised()
    const card = activeCard
    let text, source, pose = 'talk'
    quiz = false
    if (action === 'result' && advice) {
      text = [advice.explanation,advice.change,advice.next].filter(Boolean).join('\n\n')
      source = 'Your worksheet'
      pose = advice.pose
    } else if (action === 'change') {
      text = advice?.change || (app
        ? 'Pin a result for comparison, edit the inputs and run again in this visit. Replacing the baseline starts a new comparison.'
        : 'I don’t have a previous completed result to compare on this browser yet.')
    } else if (action === 'next') text = advice?.next || lesson?.tool
    else if (action === 'field') text = advice?.focus
    else if (action === 'card' && card) {
      text = card.revealed ? card.answer+'\n\n'+lesson.example :
        'Try answering in your own words first. '+(bestPassage(card.question,[{text:lesson.example},{text:lesson.takeaway}])?.text || lesson.takeaway)
      source = 'Current flashcard'
      pose = 'quiz'
    } else if (action === 'idea') {
      text = selection ? (lesson?.hint || findMaterial(selection)) : lesson?.hint || excerpt[0]?.text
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
      pose = 'read'
    } else if (action === 'choose') {
      text = 'What decision are you facing? Start with chapter 3 to choose work, 6 to limit permissions, 8 to protect reviewer time, or 12 to check the economics.'
    } else if (action === 'collections') text = 'Start in Radar to diagnose a risk or test a scenario. Use Forge to turn the findings into a working agreement, staffing rota, evidence plan, exit runbook or investment memo.'
    else if (entry && advice) {
      text = advice.kind === 'field' && advice.focus ? advice.focus : advice.explanation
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
    else if (extra) text = excerpt[0]?.text || 'This section connects the ideas in the book. Choose a chapter or ask me how to apply one of the frameworks.'
    else text = 'I’m Amr. Tell me where your team is getting stuck, or choose a starting point. I can walk you through a chapter, test your understanding or help interpret a result.'
    addMessage(text || lesson?.takeaway || 'What decision would you like to work through?', 'amr',source)
    optionsForPage()
    if (action === 'choose') {
      choices.replaceChildren()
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
    const local = [
      [/^(?:show |explain |what is |help me understand |how did (?:I|you) get )?(?:my |the |this )?(?:score|results?|outcome|calculation)\??$/i,'result'],
      [/\bwhat(?:'s| has)? changed\b/i,'change'],[/^quiz me\b/i,'quiz'],
      [/^show (?:the )?answer/i,'solution'],[/^(next step|what (?:should i do )?next)\??$/i,'next'],
      [/^give me an example/i,'example']
    ].find(([pattern])=>pattern.test(question))
    if (entry && advice?.focus && /^(?:field help|help with this (?:field|step)|what (?:do|should) I enter(?: here)?)\??$/i.test(question)) return respond('field',question)
    if (local && chapter && (entry || !['result','change'].includes(local[1]))) return respond(local[1],question)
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
      addMessage(lessons[n-1].takeaway,'amr',chapters[n-1][0])
      optionsForPage()
      addAction('Open chapter '+n,null,link(n,'read'))
      return
    }
    const guide = personalised()
    const source = findMaterial(question)
    const context = [label,worksheet?.description,guide?.takeaway,current?.textContent,guide?.hint,guide?.example,source,activeCard?.question,activeCard?.revealed && activeCard.answer].filter(Boolean).join('\n')
    addMessage(question,'user')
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
  function viewport() {
    const v = window.visualViewport
    dialog.classList.toggle('mn-short',(v?.height || innerHeight) < 480)
    dialog.classList.toggle('mn-keyboard',(v?.height || innerHeight) < 340 &&
      (v?.height < innerHeight - 80 || document.activeElement === input))
    dialog.style.setProperty('--mn-height',(v?.height || innerHeight)+'px')
    dialog.style.setProperty('--mn-y',(v?.offsetTop || 0)+'px')
    if (dialog.open) log.scrollTop = log.scrollHeight
  }
  function open(action) {
    if (dialog.open) return
    track()
    returnTo = document.activeElement
    $('.mn-context').textContent = label
    settings.hidden = true
    options.setAttribute('aria-expanded','false')
    $('.mn-slot').append(avatar)
    avatar.tabIndex = -1
    avatar.setAttribute('aria-hidden','true')
    avatar.inert = true
    viewport()
    dialog.showModal()
    document.documentElement.classList.add('mn-open')
    if (!history.state?.mentor) history.pushState({...history.state,mentor:true},'')
    if (action || !log.children.length || state() !== previous) respond(action || 'welcome')
    else { log.scrollTop = log.scrollHeight; react('wave',true) }
  }
  function finish() {
    voice.stop()
    window.AmrNaturalVoice?.forget()
    cancel()
    dock.append(avatar)
    avatar.removeAttribute('aria-hidden')
    avatar.inert = false
    avatar.tabIndex = 0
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
  dialog.oncancel = event => { event.preventDefault(); close() }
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
    if (e.target !== dialog) return
    const box = dialog.getBoundingClientRect()
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close()
  })
  summon.onclick = avatar.onclick = () => open()
  input.addEventListener('focus',viewport)
  input.addEventListener('blur',viewport)
  window.visualViewport?.addEventListener('resize',viewport)
  window.visualViewport?.addEventListener('scroll',viewport)
  options.onclick = () => {
    settings.hidden = !settings.hidden
    options.setAttribute('aria-expanded',String(!settings.hidden))
  }
  $('[data-clear]').onclick = () => {
    voice.stop()
    cancel()
    input.value = ''
    send.disabled = true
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
  setupMotion(figure, dock, avatar, reduced,style==='quiet')
}

function setupMotion(figure,dock,avatar,reduced,quiet) {
  const check = new URLSearchParams(location.search).get('check') === 'amr'
  const button = document.querySelector('[data-motion]')
  const message = document.querySelector('[data-motion-note]')
  const sensors = [window.DeviceOrientationEvent,window.DeviceMotionEvent].filter(Boolean)
  const supported = window.isSecureContext && sensors.length > 0
  let enabled = false, sensorTimer
  const sprite = avatar.querySelector('.amr-figure')
  const update = (value, status) => {
    enabled = value && supported && !reduced.matches && !quiet
    clearTimeout(sensorTimer)
    figure.setMotion(enabled)
    if (enabled) sensorTimer = setTimeout(()=>{
      if (enabled && !sprite.style.getPropertyValue('--amr-lean')) {
        update(false,'No tilt signal received. Check motion access in your browser, then try again.')
      }
    },5500)
    button.textContent = enabled ? 'Turn off tilt' : 'Enable tilt'
    button.disabled = !supported || reduced.matches || quiet
    message.textContent = quiet ? 'Quiet mode is on in Book 1.' : reduced.matches ? 'Reduced motion is on.' : !supported ? 'This browser does not offer motion sensors.' : status || (enabled ? 'Hold the phone normally, then lean it to either side.' : '')
  }
  button.onclick = async () => {
    if (enabled) { update(false); return }
    try {
      const grants = await Promise.all(sensors.map(s=>s.requestPermission ? s.requestPermission() : 'granted'))
      if (grants.some(value=>value!=='granted')) throw Error()
      update(true)
    } catch { update(false,'Motion access was denied. You can still use touch.') }
  }
  update(false,'Enable tilt for this page, then close the chat to try it.')
  reduced.addEventListener('change',()=>update(enabled))
  if (!check || !document.querySelector('.chapter-title')) return
  const test = node('aside',null,'mn-check')
  test.innerHTML = `<strong>Try Amr on this phone</strong>
    <p>Scroll the chapter, tap Amr and choose Enable tilt in his settings. Close the chat and slowly lean left, then right. Watch Amr beside the chat button.</p>
    <div><span data-check="scroll">Scroll</span><span data-check="tap">Tap</span><span data-check="tilt">Tilt</span></div>
    <a href="?chapter=1">Finish check</a>`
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
}
