// Scoped to Book 2. A normal visit always tries the network first.
// The same public HTML shell serves every chapter and tool. Never save reader query
// strings, private entries, answers, API calls, downloads or media in this cache.
const cacheName = 'human-ai-public-v1'
const root = new URL('./',self.location)
// These are the exact shared files requested by Book 2. A separate cache
// keeps the book shell independent of presentation assets. Never cache voice
// output, reader queries or any unrelated request from the Book 1 app.
const artCache = 'human-ai-companion-v1'
const shared = new Set([
  '/js/mascot/amr-proportions.js?v=11-1',
  '/js/mascot/amr-skeleton.js?v=11-1',
  '/js/mascot/amr-natural-voice.js?v=series-1',
  '/js/mascot/amr-link-qr.js',
  '/js/vendor/qrcode-generator-2.0.4.mjs'
])
const atlas = /^\/assets\/companion\/(?:[a-z0-9-]+\/)?[a-z0-9-]+\.webp$/
const asset = /^(?:[a-z0-9-]+\.(?:js|css)|extras\/index\.json|(?:chapters|extras)\/\d\d\.html|study\/\d\d\.json)$/

function target(request) {
  if (request.method !== 'GET' || request.headers.has('range') || request.headers.has('authorization')) return
  const url = new URL(request.url)
  if (url.origin !== root.origin) return
  if (shared.has(url.pathname+url.search) ||
      (url.search === '?v=figure-3' && atlas.test(url.pathname))) return url.href
  if (!url.pathname.startsWith(root.pathname)) return
  const file = url.pathname.slice(root.pathname.length)
  if (request.mode === 'navigate' && (!file || file === 'index.html')) return root.href
  if (!url.search && asset.test(file) && !['sw.js','index.html'].includes(file)) return url.href
}

function eligible(response, key) {
  if (!response.ok || response.status !== 200 || response.redirected ||
      /no-store|private/i.test(response.headers.get('cache-control') || '')) return false
  const type = response.headers.get('content-type') || ''
  const path = new URL(key).pathname
  if (path.endsWith('.webp')) return type.includes('image/webp')
  if (path.endsWith('.js') || path.endsWith('.mjs')) return type.includes('javascript')
  if (key.endsWith('.json')) return type.includes('json')
  if (key.endsWith('.css')) return type.includes('text/css')
  return type.includes('text/html')
}

self.addEventListener('install',event=>{
  // This worker changes only public fetches, so open reading tabs can stay open.
  event.waitUntil(self.skipWaiting())
  // Keep the cache usable on the very next navigation, even after one visit.
  event.waitUntil(caches.open(cacheName).then(cache=>Promise.allSettled(
    ['./','book.js','book.css'].map(async path=>{
      const key = new URL(path,root).href
      const response = await fetch(key,{cache:'force-cache',signal:AbortSignal.timeout(10000)})
      if (eligible(response,key)) await cache.put(key,response)
    })
  )).catch(()=>{}))
})

self.addEventListener('fetch',event=>{
  const key = target(event.request)
  if (!key) return
  const art = !key.startsWith(root.href)
  const cache = caches.open(art ? artCache : cacheName).catch(()=>null)
  // A newly installed worker may have no saved copy if the connection
  // dropped during installation. Bound the wait for document headers even
  // in that case. Leave an in-progress body alone once headers arrive.
  const controller = new AbortController()
  const timeout = setTimeout(()=>controller.abort(), 12000)
  const network = fetch(event.request,{signal: controller.signal}).finally(()=>clearTimeout(timeout))
  // Store the canonical HTML without the navigation URL. This also keeps
  // relative links on the requested chapter when a different route is slow.
  event.waitUntil(network.then(async response=>{
    if (!eligible(response,key)) return
    const copy = response.clone()
    const store = await cache
    if (store) await store.put(key,key === root.href
      ? new Response(copy.body,{headers:copy.headers}) : copy)
  }).catch(()=>{}))
  const saved = cache.then(store=>store?.match(key)).catch(()=>null)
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
      <a href="">Try again</a> <a href="leading-human-ai-teams.epub">Open EPUB</a></main></html>`,
      {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}))
  })())
})
