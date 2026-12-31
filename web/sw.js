// build_web.py prepends a build id and the content digest of each offline file.
const scope = self.registration.scope
const home = new URL('index.html', scope).href
const cacheName = 'garderob-assets-v1:' + scope
const legacy = 'garderob:' + scope + ':'
const entries = new Map(Object.entries(files).map(([name, hash]) => {
  const url = new URL(name, scope).href
  return [url, { url, hash, key: url + '?asset=' + hash }]
}))

async function valid(response, expected) {
  if (!response || response.status !== 200 || response.redirected) return false
  const hash = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer())
  const hex = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2,'0')).join('')
  return hex === expected
}

async function obtain(cache, entry, previous = []) {
  const hit = await cache.match(entry.key, { ignoreVary: true })
  if (hit) return hit

  // A 3.2 installation already has the large models under their original URLs.
  for (const old of previous) {
    const saved = await old.match(entry.url, { ignoreVary: true })
    if (await valid(saved, entry.hash)) {
      await cache.put(entry.key, saved.clone())
      return saved
    }
  }
  const response = await fetch(entry.key, { cache: 'no-store', credentials: 'same-origin' })
  if (!await valid(response, entry.hash)) throw Error('Версия файла не совпала: ' + entry.url)
  await cache.put(entry.key, response.clone())
  return response
}

async function legacyNames() {
  return (await caches.keys()).filter((name) =>
    name.startsWith(legacy) && /^[a-f0-9]{16}$/.test(name.slice(legacy.length)))
}

async function install() {
  const cache = await caches.open(cacheName)
  const previous = await Promise.all((await legacyNames()).map((key) => caches.open(key)))
  const todo = entries.values()
  async function fill() {
    for (const entry of todo) await obtain(cache, entry, previous)
  }
  // Limit peak memory on phones. Only activate a fully verified set of files.
  await Promise.all([fill(), fill()])
}
self.addEventListener('install', (event) => event.waitUntil(install()))

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    const keep = new Set([...entries.values()].map((item) => item.key))
    const stale = (await cache.keys()).filter((request) => !keep.has(request.url))
    await Promise.all(stale.map((request) => cache.delete(request)))
    await Promise.all((await legacyNames()).map((name) => caches.delete(name)))
    await self.clients.claim()
  })())
})

// A foreground page requests activation only after closing editors. Other tabs
// must get a chance to finish their own work before the new worker takes over.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'apply-update' || !event.source?.url.startsWith(scope)) return
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const other = windows.some((c) => c.id !== event.source.id && c.url.startsWith(scope))
    if (other) return event.source.postMessage({ type: 'other-windows' })
    await self.skipWaiting()
  })())
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const path = new URL(event.request.url)
  path.search = ''
  path.hash = ''
  const entry = entries.get(path.href === scope ? home : path.href)
  if (entry) event.respondWith(caches.open(cacheName).then((cache) => obtain(cache, entry)))
})
