// The build fingerprints the app, including every localized HTML page.
const cacheName = 'geojson-viewer-' + CACHE_VERSION
const pages = APP_PAGES
const assets = APP_ASSETS
const allowed = new Set(assets)

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // Install the shared shell once, without downloading every translation.
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const active = new Set(['/'])
    for (const client of clients) {
      const path = new URL(client.url).pathname
      if (pages.includes(path)) active.add(path)
    }
    // Gallery samples are cached on first use, keeping the initial shell small.
    const files = assets.filter(path => !path.endsWith('manifest.webmanifest') && !path.startsWith('/assets/map-layers/'))
    for (const path of active) files.push(path, path + 'manifest.webmanifest')
    const cache = await caches.open(cacheName)
    await cache.addAll(files.map(path => new Request(path, { cache: 'reload' })))
    // Switch only after the complete offline shell is ready. Do not reload
    // open viewers, which may contain unsaved edits.
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(key => key.startsWith('geojson-viewer-') && key !== cacheName)
      .map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

async function rememberPage(path, response) {
  // A newer deployment may be online before its worker finishes installing.
  // Keep our own fallback paired with its matching scripts and styles.
  const cache = await caches.open(cacheName)
  if (await cache.match(path)) return
  const html = await response.clone().text()
  if (html.includes('/src/app.js?v=' + CACHE_VERSION + '"')) {
    await cache.put(path, response)
  }
}

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  if (pages.includes(url.pathname)) {
    // Revalidate the entry page without retaining user queries. Return it
    // immediately and cache newly visited translations in the background.
    const path = url.pathname
    const network = fetch(path, { cache: 'no-cache' }).catch(() => null)
    event.waitUntil(network.then(response => {
      if (response?.ok) return rememberPage(path, response.clone())
    }))
    event.respondWith(network.then(async response => {
      if (response?.ok) return response
      const cache = await caches.open(cacheName)
      return await cache.match(path) || response || Response.error()
    }))
    return
  }
  const key = url.pathname + url.search
  if (!allowed.has(key)) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    const cached = await cache.match(key)
    if (cached) return cached
    const response = await fetch(request)
    if (response.ok) await cache.put(key, response.clone())
    return response
  })())
})
