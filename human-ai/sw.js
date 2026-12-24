// Scoped to Book 2. A normal visit always tries the network first.
// Never save reader query strings, private entries, answers, API calls,
// downloads or video/audio in this cache.
const cacheName = 'human-ai-public-v1'
const root = new URL('./',self.location)
// These are the exact shared files requested by Book 2. A separate cache
// keeps the book shell independent of presentation assets. Never cache voice
// output, reader queries or any unrelated request from the Book 1 app.
// Keep one complete interface for slow return visits. The chapter and Academy
// data cache survives interface updates, but a previous worker must not be
// able to overwrite a new module with a response from its own installation.
const interfaceCache = 'human-ai-interface-v37'
const bundle = new Set([
  './', 'book.js', 'book.css', 'academy.js', 'academy.css', 'media.js',
  'mentor.js', 'mentor.css', 'mentor-answers.js', 'mentor-voice.js',
  'amr-figure.js', 'amr-figure.css', 'amr-lessons.js', 'amr-tools.js',
  'tools.js', 'tools.css', 'labs.js', 'scene.js', 'models.js', 'labs.css', 'radar.js', 'forge.js'
].map(path=>new URL(path,root).href))
const artCache = 'human-ai-companion-v2'
const shared = new Set([
  '/assets/amr-279/renderer.js', '/assets/amr-279/parts.json',
  '/assets/amr-279/face.webp', '/assets/amr-279/limbs.webp',
  '/assets/amr-279/react-day.webp', '/assets/amr-279/react-glad.webp', '/assets/amr-279/react-trouble.webp',
  '/assets/series-art.css?v=9', '/js/series-art.js?v=8', '/js/series-tilt.js?v=1', '/js/series-model.js?v=2', '/js/card-turn.js?v=1',
  '/assets/amr-network.css?v=mobile-3', '/js/amr-network.js', '/js/series-theme.js',
  '/js/mascot/amr-props.js?v=1', '/js/mascot/amr-proportions.js?v=films-2',
  '/assets/amr-tilt.css?v=1', '/js/mascot/amr-tilt.js?v=2',
  '/js/mascot/amr-gyro.js?v=2', '/js/mascot/amr-gyro-art.js?v=5',
  '/js/mascot/amr-skeleton.js?v=films-2', '/js/mascot/amr-stand.js?v=films-2',
  '/js/mascot/amr-studio.js?v=films-2', '/js/mascot/amr-flow.js?v=2',
  '/js/mascot/amr-natural-voice.js?v=series-1',
  '/js/mascot/amr-link-qr.js', '/js/mascot/amr-senses.js?v=4', '/js/mascot/amr-carry.js?v=2',
  '/js/vendor/qrcode-generator-2.0.4.mjs'
])
const atlas = /^\/assets\/companion\/(?:[a-z0-9-]+\/)?[a-z0-9-]+\.webp$/
const portrait = /^\/assets\/amr-279\/poses\/amr-(?:0[1-9]|[1-7]\d)-[a-z0-9-]+\.webp$/
const plate = /^\/assets\/plates\/(?:b2-(?:(?:0[1-9]|1[0-3])(?:-close)?|tools|academy|radar|forge)|machine|storey-[1-5])(?:(?:-small)?\.webp|-relief(?:-small)?\.webp\?v=4)$/
const figure = /^chapters\/(?:0[1-9]|1[0-3])-\d+\.png$/
const asset = /^(?:[a-z0-9-]+\.(?:js|css)|cover-640\.webp|extras\/index\.json|(?:chapters|extras)\/\d\d\.html|study\/\d\d\.json)$/

function target(request) {
  if (request.method !== 'GET' || request.headers.has('range') || request.headers.has('authorization')) return
  const url = new URL(request.url)
  if (url.origin !== root.origin) return
  // A chapter saved before the last update asks for the earlier header sheet.
  if (url.pathname+url.search === '/assets/amr-network.css?v=mobile-2') return url.href.replace('mobile-2','mobile-3')
  if (shared.has(url.pathname+url.search) || plate.test(url.pathname+url.search) ||
      (!url.search && portrait.test(url.pathname)) ||
      (url.search === '?v=figure-4' && atlas.test(url.pathname))) return url.href
  if (!url.pathname.startsWith(root.pathname)) return
  const file = url.pathname.slice(root.pathname.length)
  if (request.mode === 'navigate' && (!file || file === 'index.html')) return root.href
  if (!url.search && (asset.test(file) || figure.test(file)) && file !== 'sw.js') return url.href
}

function eligible(response, key) {
  if (!response.ok || response.status !== 200 || response.redirected ||
      /no-store|private/i.test(response.headers.get('cache-control') || '')) return false
  const type = response.headers.get('content-type') || ''
  const path = new URL(key).pathname
  if (path.endsWith('.webp')) return type.includes('image/webp')
  if (path.endsWith('.png')) return type.includes('image/png')
  if (path.endsWith('.js') || path.endsWith('.mjs')) return type.includes('javascript')
  if (path.endsWith('.json')) return type.includes('json')
  if (path.endsWith('.css')) return type.includes('text/css')
  return type.includes('text/html')
}

async function saveInterface(cache) {
  const signal = AbortSignal.timeout(18000)
  const entries = await Promise.all([...bundle].map(async url=>{
    const response = await fetch(url,{
      mode:'same-origin', credentials:'omit', redirect:'error', cache:'no-cache', signal
    })
    if (!eligible(response,url)) throw Error('Incomplete Book 2 update')
    // Buffer the small, public interface so a broken transfer fails before
    // writing any entries. The shell must retain the original navigation URL.
    const body = await response.blob()
    if (url === root.href) {
      const html = await body.text()
      if (!['epub','pdf'].every(ext => html.includes('href="leading-human-ai-teams.' + ext + '" download'))) {
        throw Error('Missing book download in cached page')
      }
    }
    return [url,new Response(body,{headers:response.headers})]
  }))
  await Promise.all(entries.map(([key,value])=>cache.put(key,value)))
}

self.addEventListener('install',event=>{
  // A failed update leaves the previous worker in control.
  event.waitUntil(caches.open(interfaceCache).then(saveInterface).then(saveLook).then(()=>self.skipWaiting()))
})

// The shared sheets and the cover would otherwise be saved only on the next visit.
// Without them the first offline page has no header styling and no cover.
const look = [[artCache,'../assets/series-art.css?v=9','../assets/amr-network.css?v=mobile-3','../assets/amr-tilt.css?v=1'],[cacheName,'cover-640.webp']]
function saveLook() {
  return Promise.all(look.map(async ([name,...paths])=>(await caches.open(name)).addAll(paths.map(path=>new URL(path,root).href)))).catch(()=>{})
}

self.addEventListener('activate',event=>{
  // Every earlier release left a whole interface behind. Remove only the caches of
  // Book 2, and keep the chapters the reader has saved, newest copy first.
  const current = [cacheName, interfaceCache, artCache]
  event.waitUntil((async()=>{
    const names = (await caches.keys()).filter(name=>name.startsWith('human-ai-') && !current.includes(name)).reverse()
    const next = await caches.open(interfaceCache)
    for (const name of names) {
      const store = await caches.open(name)
      for (const request of await store.keys()) {
        if (/\/chapter-\d+\.html$/.test(new URL(request.url).pathname) && !await next.match(request)) {
          await next.put(request, await store.match(request))
        }
      }
      await caches.delete(name)
    }
  })().catch(()=>{}))
})

// Browser storage can disappear even between activation and the first
// controlled page. Repair the whole snapshot on a miss, once per batch.
let repair
let retryAfter = 0
function restoreInterface(cache) {
  if (!cache || Date.now() < retryAfter) return
  if (!repair) {
    repair = saveInterface(cache).catch(()=>{ retryAfter = Date.now()+30000 })
      .finally(()=>{ repair = null })
  }
  return repair
}

self.addEventListener('fetch',event=>{
  const key = target(event.request)
  if (!key) return
  // A complete chapter replaces the old fragment request. Only a public,
  // numbered reader can use this fallback. Keep tools and the catalog separate.
  const chapter = key === root.href && new URL(event.request.url).search.match(/^\?chapter=0?([1-9]|1[0-3])(?:&resume=1)?$/)?.[1]
  const reader = chapter && new URL('chapter-'+chapter+'.html', root).href
  const art = !key.startsWith(root.href)
  const packaged = bundle.has(key)
  const cache = caches.open(art ? artCache : packaged ? interfaceCache : cacheName).catch(()=>null)
  // A newly installed worker may have no saved copy if the connection
  // dropped during installation. Bound the wait for document headers even
  // in that case. Leave an in-progress body alone once headers arrive.
  const controller = new AbortController()
  const timeout = setTimeout(()=>controller.abort(), 12000)
  const network = fetch(event.request,{signal: controller.signal}).finally(()=>clearTimeout(timeout))
  // A slow link may fail halfway through a navigation. Never partially
  // replace the installed snapshot. Live responses still win when available.
  event.waitUntil(network.then(async response=>{
    // The browser may still hold the earlier header sheet. Never save it as the new one.
    if ((packaged && !reader) || (art && event.request.url !== key) || !eligible(response,key)) return
    const copy = response.clone()
    const store = await cache
    if (!store) return
    if (!reader) return store.put(key,copy)
    const html = await copy.text()
    if (html.includes('data-chapter="'+chapter+'"')) {
      // Drop the original URL, including any resume flag.
      await store.put(reader,new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}}))
    }
  }).catch(()=>{}))
  const saved = cache.then(async store=>(reader && await store?.match(reader)) || store?.match(key)).catch(()=>null)
  if (packaged) event.waitUntil(saved.then(hit=>hit ? undefined : cache.then(restoreInterface)))
  const later = new Promise(resolve=>setTimeout(()=>resolve(null),key === root.href ? 2500 : art ? 500 : 1200))
  event.respondWith((async()=>{
    const response = await Promise.race([network.catch(()=>null),later])
    if (response && response.status < 500) return response
    const fallback = await saved
    if (fallback) return fallback
    if (key !== root.href) return response || network
    // Let a slow first visit finish before offering a manual retry. The empty
    // href resolves against the original chapter URL, including its query.
    return response || network.catch(()=>new Response(`<!doctype html>
      <html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Try again · Leading Human–AI Teams</title>
      <style>body{margin:12vh auto;padding:1.4rem;max-width:28rem;background:#faf9f4;color:#123836;font:1.08rem/1.55 system-ui}
      h1{font:700 2rem/1.15 Georgia,serif}a{display:inline-block;color:#07574f;padding:1rem;margin:.4rem 0}
      a:first-of-type{background:#07574f;color:white;border-radius:.6rem;text-decoration:none}</style>
      <main>Leading Human–AI Teams<h1>The page took too long to load</h1>
      <p>Check your connection, then try again to return to this page.</p>
      <a href="">Try again</a> <a href="leading-human-ai-teams.epub">Open EPUB</a>
      <a href="leading-human-ai-teams.pdf">Open PDF</a></main></html>`,
      {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}))
  })())
})
