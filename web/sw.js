// The build supplies the exact list of files and their version for this scope.
const prefix = 'garderob:' + self.registration.scope + ':'
const cacheName = prefix + version
const home = new URL('index.html', self.registration.scope).href
const local = new Set(files.map((file) => new URL(file, self.registration.scope).href))

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll([...local].map((url) => new Request(url, { cache: 'reload' })))
  ))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((key) => key.startsWith(prefix) && key !== cacheName)
      .map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const path = new URL(event.request.url)
  path.search = ''
  const url = path.href === self.registration.scope ? home : path.href
  if (!local.has(url)) return
  event.respondWith(caches.open(cacheName).then(async (cache) =>
    (await cache.match(url)) || fetch(event.request)
  ))
})
