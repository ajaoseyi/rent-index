// Keeps the form (and agent mode) opening without a signal. Never caches answers, figures or admin pages.
const CACHE = 'rdx-1'
const SHELLS = ['/share', '/agent']

self.addEventListener('install', (e) => {
  e.waitUntil(self.skipWaiting())
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})

const put = async (key, res) => {
  if (res.ok) await (await caches.open(CACHE)).put(key, res.clone())
  return res
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  if (url.pathname.startsWith('/assets/')) {
    // File names carry a hash, so a cached copy is always right.
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => put(e.request, r))))
  } else if (url.pathname.startsWith('/geo/') || SHELLS.includes(url.pathname)) {
    // Network first; the saved copy is for when there is none. Shells ignore the query (campaign, area).
    e.respondWith(fetch(e.request).then((r) => put(url.pathname, r)).catch(() => caches.match(url.pathname).then((hit) => hit || Response.error())))
  }
})
// The page asks us to keep what it loaded before we were in control.
self.addEventListener('message', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(e.data.map((u) => c.add(u).catch(() => {})))))
})
