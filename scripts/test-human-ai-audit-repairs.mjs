import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createContext, runInContext, runInNewContext } from 'node:vm'
import postcss from 'postcss'

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const root = 'https://book.test/human-ai/'

// Enough of a page to run the readers' own scripts. An element keeps what it is given,
// and asking twice for the same selector returns the same element.
function element() {
  const parts = new Map(), styles = new Map()
  const el = {
    value: '', textContent: '', innerHTML: '', hidden: false, dataset: {}, children: [], options: [], tagName: 'DIV',
    style: { setProperty: (k, v) => styles.set(k, v), getPropertyValue: k => styles.get(k) || '', removeProperty: k => styles.delete(k) },
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    querySelector(selector) {
      if (!parts.has(selector)) parts.set(selector, element())
      return parts.get(selector)
    },
    querySelectorAll: () => [],
    add(option) { el.options.push(option) },
    contains: () => true, matches: () => false, closest: () => el, cloneNode: element, getAttribute: () => null, hasAttribute: () => false,
    getBoundingClientRect: () => ({ top: 0, bottom: 0, height: 1, width: 1 })
  }
  for (const name of ['append', 'prepend', 'before', 'after', 'remove', 'replaceWith', 'replaceChildren', 'insertBefore',
    'setAttribute', 'removeAttribute', 'addEventListener', 'scrollIntoView', 'focus', 'load', 'pause']) el[name] = () => {}
  return el
}

/* The offline copy */

function serviceWorker(names = []) {
  const stores = new Map(names.map(name => [name, new Map()])), handlers = {}
  let online = true
  const types = { css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', webp: 'image/webp', png: 'image/png' }
  runInNewContext(read('human-ai/sw.js'), {
    self: { location: root + 'sw.js', addEventListener: (name, fn) => { handlers[name] = fn }, skipWaiting() {} },
    URL, Response, AbortController, AbortSignal, setTimeout: () => 0, clearTimeout() {},
    caches: {
      keys: async () => [...stores.keys()],
      delete: async name => stores.delete(name),
      async open(name) {
        if (!stores.has(name)) stores.set(name, new Map())
        const files = stores.get(name)
        const at = key => key.url || key
        const put = async (key, response) => { files.set(at(key), response) }
        return {
          put, match: async key => files.get(at(key))?.clone(), keys: async () => [...files.keys()].map(url => ({ url })),
          addAll: urls => Promise.all(urls.map(async url => put(url, await load(url))))
        }
      }
    },
    fetch: load
  })
  async function load(request) {
    const url = request.url || request
    if (!online) throw Error('Offline')
    const type = types[new URL(url).pathname.split('.').pop()] || 'text/html'
    return new Response(url === root ? read('human-ai/index.html') : 'content of ' + url, { headers: { 'content-type': type } })
  }
  async function run(name) {
    const jobs = []
    handlers[name]({ waitUntil: job => jobs.push(job) })
    await Promise.all(jobs)
  }
  return {
    stores,
    goOffline() { online = false },
    install: () => run('install'),
    activate: () => run('activate'),
    async get(url) {
      const jobs = []
      let reply
      handlers.fetch({
        request: { url, method: 'GET', mode: 'cors', headers: new Headers() },
        waitUntil: job => jobs.push(job), respondWith: job => { reply = job }
      })
      await Promise.all(jobs)
      return reply && (await reply).text()
    }
  }
}

test('Everything the Book 2 front page is drawn with is still there without a connection', async () => {
  const page = read('human-ai/index.html')
  const files = [...page.matchAll(/<(?:link rel="stylesheet"|script|img)[^>]*? (?:href|src)="([^"]+)"/g)].map(([, file]) => file)
  // The scene behind the title is requested by the page's own script.
  files.push('../assets/plates/machine-relief.webp?v=4', '../assets/plates/machine-relief-small.webp?v=4')
  assert.ok(files.some(file => file.includes('.css?v=')) && files.includes('cover-640.webp'))
  const worker = serviceWorker()
  const urls = files.map(file => new URL(file, root).href)
  // The packaged files are saved by the installation, which has a test of its own.
  const extra = []
  for (const url of urls) {
    await worker.get(url)
    if ([...worker.stores.values()].some(store => store.has(url))) extra.push(url)
    else assert.match(url, /^https:\/\/book\.test\/human-ai\/book\.(?:css|js)$/)
  }
  worker.goOffline()
  for (const url of extra) assert.equal(await worker.get(url), 'content of ' + url)
  assert.equal(await worker.get(root + 'cover.jpg'), undefined)
})

test('A chapter saved before an update still gets its header sheet offline', async () => {
  const worker = serviceWorker()
  await worker.install()
  const sheet = 'https://book.test/assets/amr-network.css?v=mobile-'
  await worker.get(sheet + 3)
  await worker.get(sheet + 2)
  worker.goOffline()
  assert.equal(await worker.get(sheet + 2), 'content of ' + sheet + 3, 'the new sheet, and the old one was not saved over it')
})

test('One online visit is enough for the header and the cover', async () => {
  const worker = serviceWorker()
  await worker.install()
  worker.goOffline()
  const page = read('human-ai/index.html')
  const sheets = [...page.matchAll(/<link rel="stylesheet"[^>]*? href="([^"]+)"/g)].map(([, file]) => file)
  assert.ok(sheets.some(file => file.includes('.css?v=')))
  for (const file of [...sheets, 'cover-640.webp']) {
    const url = new URL(file, root).href
    assert.ok([...worker.stores.values()].some(store => store.has(url)), file)
  }
})

test('An update removes every earlier copy of Book 2 and nothing else', async () => {
  const earlier = Array.from({ length: 33 }, (_, i) => 'human-ai-interface-v' + (i + 2))
  const worker = serviceWorker([...earlier, 'human-ai-companion-v1', 'human-ai-companion-v2', 'human-ai-companion-v3', 'human-ai-public-v1', 'another-app'])
  // Chapters that were read are saved beside the interface. They stay, in their newest copy.
  const chapter = root + 'chapter-3.html'
  worker.stores.get('human-ai-interface-v33').set(chapter, new Response('older')).set(root + 'chapter-5.html', new Response('five'))
  worker.stores.get('human-ai-interface-v34').set(chapter, new Response('newer')).set(root + 'book.js', new Response('old script'))
  await worker.activate()
  const kept = [...worker.stores.keys()]
  assert.deepEqual(kept.slice(0, 3), ['human-ai-companion-v3', 'human-ai-public-v1', 'another-app'])
  assert.equal(kept.length, 4)
  const saved = worker.stores.get(kept[3])
  assert.deepEqual([...saved.keys()].sort(), [chapter, root + 'chapter-5.html'])
  assert.equal(await saved.get(chapter).text(), 'newer')
})

/* The printed page */

// The rules that apply on paper, in order.
function printed(file) {
  const rules = []
  postcss.parse(read(file)).walkRules(rule => {
    for (let at = rule.parent; at; at = at.parent) {
      if (at.type === 'atrule' && at.name === 'media' && !at.params.split(',').some(query => /^\s*(?:print|\()/.test(query))) return
    }
    rules.push(rule)
  })
  return rules
}

test('A printed Radar or Forge result leaves out the 3D model', () => {
  const display = printed('human-ai/labs.css').filter(rule => rule.selectors.includes('.lab-model'))
    .flatMap(rule => rule.nodes).filter(node => node.prop === 'display').map(node => node.value)
  assert.equal(display.at(-1), 'none')
})

test('The dark theme keeps its light ink for the screen', () => {
  for (const file of ['human-ai/book.css', 'human-ai/labs.css', 'assets/author.css']) {
    const dark = printed(file).filter(rule => /night-reading|theme="dark"/.test(rule.selector))
    assert.deepEqual(dark.map(rule => rule.selector), [], file)
    assert.match(read(file), /night-reading|theme="dark"/)
  }
})

/* The contents page and the chapter switch */

async function reader(search) {
  const page = element(), listeners = [], visited = []
  const missing = /\[download\]|\[data-chapter\]/
  const document = {
    querySelector: selector => missing.test(selector) ? null : page.querySelector(selector),
    getElementById: id => page.querySelector('#' + id),
    querySelectorAll: () => [], createElement: element, addEventListener() {}, body: element(), documentElement: element()
  }
  const window = { addEventListener: (name, fn) => listeners.push([name, fn]), isSecureContext: false }
  const source = read('human-ai/book.js').replace(/^import .*$/m, 'const setScene = () => {}, setModel = setScene')
  runInNewContext(source, {
    window, document, location: { search, hash: '', href: root + search, assign: url => visited.push(url) }, navigator: {},
    addEventListener: window.addEventListener, scrollBy() {}, innerHeight: 800, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    URL, URLSearchParams, AbortSignal, Image: function () { return element() }, Option: function (text, value) { return { text, value } },
    fetch: async file => new Response(read('human-ai/' + file)), console: { warn() {} },
    setTimeout: (fn, ms) => setTimeout(fn, ms).unref(), clearTimeout, requestAnimationFrame() {}
  })
  for (let i = 0; i < 40; i++) await new Promise(resolve => setImmediate(resolve))
  return { find: selector => page.querySelector(selector), visited, show: () => listeners.filter(([name]) => name === 'pageshow').forEach(([, fn]) => fn()) }
}

test('The contents search finds a chapter by its number and by topic words in any order', async () => {
  const page = await reader('')
  const search = page.find('#search')
  const count = words => {
    search.value = words
    search.oninput()
    return page.find('#count').textContent
  }
  for (const words of ['chapter 8', 'Chapter-12', '  chapter  8 ', 'protecting capacity', 'capacity protecting', '8', 'chapter 08', 'chapter 1', 'chapter 2', 'chapter thirteen', 'chapter one', 'chapter six', 'Chapter Ten']) assert.equal(count(words), '1 match', words)
  assert.match(count('chapter 14'), /^No matches/)
  assert.match(count('capacity zebra'), /^No matches/)
  assert.equal(count('chapter'), '13 matches')
  assert.equal(count(''), '')
})

test('Going back shows the chapter that is open, so the other one can be chosen again', async () => {
  const page = await reader('?chapter=2')
  const jump = page.find('#jump')
  const opened = jump.selectedIndex
  assert.match(jump.options[opened].text, /^02 · /)
  jump.selectedIndex = jump.options.findIndex(option => /^07 · /.test(option.text))
  jump.value = jump.options[jump.selectedIndex].value
  jump.onchange()
  assert.deepEqual(page.visited, ['?chapter=7'])
  page.show()
  assert.equal(jump.selectedIndex, opened)
})

/* Check Amr on this phone */

test('The phone check ticks each way that Amr leans while tilt is on', () => {
  const [source] = read('human-ai/mentor.js').match(/^function setupMotion\([\s\S]*?^\}$/m)
  const avatar = element(), sprite = avatar.querySelector('.amr-figure'), test = element()
  let decision = { orientation: true, motion: true }, leaned
  const chip = test.querySelector('[data-check="tilt"]')
  chip.textContent = 'Tilt'
  const page = element()
  const window = { AmrTilt: { available: true, read: () => decision, remember() {}, offer() {} }, addEventListener() {} }
  const setup = runInNewContext('(' + source + ')', {
    window, document: { querySelector: page.querySelector, getElementById: page.querySelector, addEventListener() {}, hidden: false },
    location: { search: '?chapter=1&check=amr' }, URLSearchParams, node: () => test, setTimeout: () => 0, clearTimeout() {},
    MutationObserver: function (fn) { leaned = fn; return { observe() {} } }
  })
  const dock = element()
  const motion = setup({ setMotion() {} }, dock, avatar, { matches: false, addEventListener() {} }, false)
  const lean = degrees => { sprite.style.setProperty('--amr-lean', degrees.toFixed(1) + 'deg'); leaned() }
  lean(-2)
  assert.equal(chip.textContent, 'Tilt')
  dock.contains = () => false
  lean(-10)
  assert.equal(chip.textContent, 'Tilt')
  dock.contains = () => true
  lean(-10)
  assert.equal(chip.textContent, 'Left ✓')
  lean(7)
  assert.equal(chip.textContent, 'Both ways ✓')
  chip.textContent = 'Tilt'
  motion.changeStyle(true)
  lean(-10)
  assert.equal(chip.textContent, 'Tilt')
})

/* The Forge memo */

test('A memo for one period speaks of one window', async () => {
  const { forge } = await import('data:text/javascript;base64,' + Buffer.from(read('human-ai/forge.js')).toString('base64'))
  const memo = forge.find(app => app.id === 'memo')
  const text = edits => {
    const report = memo.evaluate({ ...memo.sample, ...edits })
    return report.explanation + ' ' + report.sections.flatMap(section => section.lines).join(' ')
  }
  const one = text({ windows: 1, cases: 1 })
  assert.match(one, /over 1 window\./)
  assert.match(one, /1 case in 1 window at/)
  assert.match(text({ windows: 12 }), /over 12 windows\..*40 cases across each of 12 windows at/)
  const exit = forge.find(app => app.id === 'exit')
  const margin = days => exit.evaluate({ ...exit.sample, notice: exit.sample.transition + days }).metrics[0].value
  assert.equal(margin(1), '1 day')
  assert.equal(margin(2), '2 days')
})

/* The interactive briefings */

function briefing(n) {
  const html = read('human-ai/study/' + n + '.html')
  const page = element()
  const document = { getElementById: id => page.querySelector(id), querySelector: page.querySelector, querySelectorAll: () => [], addEventListener() {}, createElement: element, documentElement: element() }
  const window = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) }
  const context = createContext({ window, document, console, setTimeout: () => 0, clearTimeout() {}, navigator: {}, localStorage: { getItem: () => null, setItem() {} } })
  runInContext([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1], context)
  return { html, find: id => page.querySelector(id), run: (code, target) => runInContext('(function () {' + code + '\n})', context).call(target) }
}

test('Once Cedar’s request is settled with no hold, the advice depends only on authority', () => {
  const cedar = (...actions) => {
    const page = briefing('06')
    page.run('resetCedarSim()')
    for (const action of actions) page.run('cedarAction("' + action + '")')
    return page.find('cedar-feedback-banner')
  }
  const settled = ['dispatch', 'timeout', 'reconcile_none']
  assert.match(cedar(...settled).innerHTML, /may the operator retry/)
  const other = cedar(...settled, 'fallback')
  assert.match(other.innerHTML, /settled with no hold, so another bench is possible/)
  assert.doesNotMatch(other.innerHTML, /unresolved|not permitted/)
  assert.doesNotMatch(other.className, /blocked/)
  const withdrawn = ['dispatch', 'timeout', 'withdraw', 'reconcile_none']
  assert.match(cedar(...withdrawn).innerHTML, /nothing may be retried/)
  assert.match(cedar(...withdrawn, 'fallback').innerHTML, /authority was withdrawn/)
  assert.match(cedar(...withdrawn, 'fallback').className, /blocked/)
  for (const open of [['dispatch'], ['dispatch', 'timeout'], ['dispatch', 'timeout', 'withdraw']]) {
    assert.match(cedar(...open, 'fallback').innerHTML, /No new intent or fallback bench is permitted while INT-CEDAR-0419 is unresolved/)
  }
  assert.match(cedar('dispatch', 'confirm', 'fallback').innerHTML, /already held/)
})

test('A number box in briefings 8 and 12 shows the value the results use', () => {
  for (const n of ['08', '12']) {
    const page = briefing(n)
    const boxes = [...page.html.matchAll(/<input type="number" id="([^"]+)" min="([^"]+)" max="([^"]+)"[^>]* oninput="([^"]+)"(?: onchange="([^"]+)")?>/g)]
    assert.equal(boxes.length, 5)
    for (const [, id, min, max, input, change] of boxes) {
      const box = page.find(id)
      for (const [typed, used] of [[max * 2, max], [min - 7, min], [max, max]]) {
        box.value = String(typed)
        page.run(input, box)
        assert.equal(box.value, String(typed), 'Leave the box alone while someone is typing')
        page.run(change, box)
        assert.equal(Number(box.value), Number(used), n + ' ' + id)
      }
    }
  }
})

test('A queue that got smaller shrank by a positive number', () => {
  const page = briefing('02')
  const summary = (opening, arrivals, accepted) => {
    Object.entries({ opening, arrivals, accepted, withdrawn: 0 }).forEach(([name, value]) => { page.find('fc-' + name).value = String(value) })
    page.run('updatePersonalFlowCheck()')
    return page.find('fc-summary').textContent
  }
  assert.match(summary(12, 5, 8), /9 items \(Queue shrank by 3\)/)
  assert.match(summary(0, 12, 8), /4 items \(Queue grew by \+4\)/)
  assert.match(summary(4, 8, 8), /4 items \(Queue stayed flat\)/)
})

/* The static mirror in a folder */

test('Pages find their files and each other on the main site and in the folder of the mirror', () => {
  for (const [site, top] of [['https://bilingualexecutive.amrelharony.com', '/'], ['https://mirror.test', '/bilingualexecutive/']]) {
    for (const path of ['', 'amr-elharony/', 'the-bilingual-executive/', 'human-ai/', 'a/missing/page']) {
      const page = new URL(top + path, site)
      let html = path.includes('missing') ? read('404.html') : read(path + 'index.html'), base = page
      if (path.includes('missing')) {
        const [, code] = html.match(/<base href="\/">\s*<script>([\s\S]*?)<\/script>/)
        const tag = { href: '/' }
        runInNewContext(code, { location: page, document: { querySelector: () => tag } })
        base = new URL(tag.href, page)
        html = html.replace('<base href="/">', '')
      }
      const links = [...html.matchAll(/\s(?:href|src)="([^"#][^"]*)"/g)].map(([, link]) => link)
      const pictures = [...html.matchAll(/\ssrcset="([^"]+)"/g)].flatMap(([, set]) => set.split(',').map(part => part.trim().split(' ')[0]))
      const local = [...links, ...pictures].map(link => new URL(link, base))
        .filter(url => url.origin === site && !url.href.startsWith('https://bilingualexecutive.amrelharony.com/assets/social/'))
      assert.ok(local.length > 8, page.href)
      for (const url of local) {
        assert.ok(url.pathname.startsWith(top), page.href + ' leaves for ' + url.pathname)
        const file = new URL('../' + decodeURIComponent(url.pathname.slice(top.length)), import.meta.url)
        assert.ok(existsSync(file) && (statSync(file).isFile() || existsSync(new URL('index.html', file))), page.href + ' asks for ' + url.pathname)
      }
      for (const [, file] of html.matchAll(/fetch\('([^']+)'/g)) assert.ok(new URL(file, base).pathname.startsWith(top + 'assets/plates/'), file)
    }
  }
})
