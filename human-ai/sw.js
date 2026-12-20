// Scoped to Book 2. A normal visit always tries the network first.
// The same public HTML shell serves every chapter and tool. Never save query
// strings, private entries, answers, API calls, downloads or media in this cache.
const cacheName = 'human-ai-public-v1'
const root = new URL('./',self.location)
const asset = /^(?:[a-z0-9-]+\.(?:js|css)|extras\/index\.json|(?:chapters|extras)\/\d\d\.html|study\/\d\d\.json)$/

function target(request) {
  if (request.method !== 'GET' || request.headers.has('range') || request.headers.has('authorization')) return
  const url = new URL(request.url)
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return
  const file = url.pathname.slice(root.pathname.length)
  if (request.mode === 'navigate' && (!file || file === 'index.html')) return root.href
  if (!url.search && asset.test(file) && !['sw.js','index.html'].includes(file)) return url.href
}

function eligible(response, key) {
  if (!response.ok || response.status !== 200 || response.redirected ||
      /no-store|private/i.test(response.headers.get('cache-control') || '')) return false
  const type = response.headers.get('content-type') || ''
  if (key.endsWith('.js')) return type.includes('javascript')
  if (key.endsWith('.json')) return type.includes('json')
  if (key.endsWith('.css')) return type.includes('text/css')
  return type.includes('text/html')
}

self.addEventListener('install',event=>{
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
  const cache = caches.open(cacheName).catch(()=>null)
  const network = fetch(event.request)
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
  const later = new Promise(resolve=>setTimeout(()=>resolve(null),key === root.href ? 2500 : 1200))
  event.respondWith((async()=>{
    const response = await Promise.race([network.catch(()=>null),later])
    if (response && response.status < 500) return response
    return (await saved) || response || network
  })())
})
