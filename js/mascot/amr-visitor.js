// Amr on the author and Book 1 introduction pages. They have no chat, so a tap
// offers the two books. The illustrations and gestures are the ones in Book 2.
const note = (tag, className, text) => {
  const el = document.createElement(tag)
  if (className) el.className = className
  if (text) el.textContent = text
  return el
}
const saved = key => { try { return localStorage.getItem(key) } catch { return null } }

async function join() {
  if (saved('amr-page-visible') === 'false') return
  const [{mountFigure}, {mountCarry}] = await Promise.all([
    import('../../human-ai/amr-figure.js'), import('./amr-carry.js?v=2'), import('./amr-senses.js?v=4')])
  const style = ['professional', 'quiet'].includes(saved('amr-style')) ? saved('amr-style') : 'playful'
  const host = note('aside', 'amr-visitor')
  host.setAttribute('aria-label', 'Amr, your guide to the books')
  const button = note('button', 'amr-visitor-figure')
  button.type = 'button'
  button.setAttribute('aria-label', 'Open Amr’s reading suggestions')
  button.setAttribute('aria-expanded', 'false')
  button.setAttribute('aria-controls', 'amr-visitor-menu')
  const say = note('p', 'amr-visitor-say')
  say.hidden = true
  say.setAttribute('aria-hidden', 'true')
  const menu = note('div', 'amr-visitor-menu')
  menu.id = 'amr-visitor-menu'
  menu.hidden = true
  menu.append(note('strong', '', 'What would you like to read?'))
  for (const [text, href] of [['Book 2, free to read', '../human-ai/'], ['Book 1 and its tools', '../?section=ebook']]) {
    const link = note('a', '', text)
    link.href = href
    menu.append(link)
  }
  const hide = note('button', '', 'Hide Amr')
  hide.type = 'button'
  menu.append(hide)
  host.append(menu, say, button)
  host.style.visibility = 'hidden'
  document.body.append(host)
  const figure = mountFigure(button, {style})

  let quiet
  function speak(text) {
    clearTimeout(quiet)
    say.hidden = !text || !menu.hidden
    say.textContent = text || ''
    if (text) quiet = setTimeout(() => { say.hidden = true }, 3600)
  }
  function toggle(open) {
    menu.hidden = !open
    button.setAttribute('aria-expanded', String(open))
    if (open) { speak(''); figure.react('wave') }
  }
  button.addEventListener('click', () => {
    if (figure.tapped()) toggle(false)
    else toggle(menu.hidden)
  })
  document.addEventListener('pointerdown', event => { if (!host.contains(event.target)) toggle(false) }, {passive:true})
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || menu.hidden) return
    toggle(false)
    button.focus()
  })
  const carry = mountCarry(button, figure, {onLift:() => { toggle(false); speak('') }})
  const senses = window.AmrSenses?.start({figure:() => button, listen:figure.listen, play:window.AmrSenses.figurePlayer(figure, speak, () => style)})
  hide.addEventListener('click', () => {
    try { localStorage.setItem('amr-page-visible', 'false') } catch {}
    senses?.stop()
    carry.stop()
    figure.destroy()
    host.remove()
  })
  const hello = () => { if (figure.free() && menu.hidden) { figure.react('wave'); speak('Hi, I’m Amr. Tap me to pick a book.') } }
  // The figure needs a moment to learn that it is on screen.
  setTimeout(() => carry.enter(() => { host.style.visibility = '' }, () => setTimeout(hello, 350)), 200)
}
const ready = () => (window.requestIdleCallback || (run => setTimeout(run, 900)))(() => join().catch(error => console.warn('[Amr]', error)), {timeout:2500})
if (document.readyState === 'complete') ready()
else window.addEventListener('load', ready, {once:true})
