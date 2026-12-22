// Only the static, self-contained application enters this cache. Never store
// navigation responses, progress, transfer fragments or arbitrary requests.
const integrity = 'BUILD_INTEGRITY'
const root = self.registration.scope
const home = new URL(root)
const portable = root + 'offline.html'
const prefix = 'osblp-public-shell:' + root + ':'
const current = prefix + integrity

self.addEventListener('install', (event) => {
  event.waitUntil(install())
})

async function install() {
  if (
    home.pathname !== '/OpenScienceBasedLearningPlatform/' ||
    (home.origin !== 'https://johannesknecht.github.io' && home.hostname !== '127.0.0.1')
  ) {
    throw Error('Unexpected public app scope')
  }
  // An incomplete or mixed deployment leaves the previous version active.
  const snapshot = await fetch(portable, {
    integrity,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  })
  if (!snapshot.ok || !snapshot.headers.get('Content-Type')?.startsWith('text/html')) {
    throw Error('Offline application unavailable')
  }
  await (await caches.open(current)).put(portable, snapshot)
  await self.skipWaiting()
}

self.addEventListener('activate', (event) => {
  event.waitUntil(activate())
})

async function activate() {
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && name !== current) await caches.delete(name)
  }
  // Open tabs keep running their own complete bundle until the user reloads.
  await self.clients.claim()
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (
    request.method !== 'GET' ||
    request.headers.has('authorization') ||
    request.headers.has('range')
  )
    return
  // Some engines retain the hash route in the service worker request.
  // Never include it in comparisons, network targets or cache keys.
  const url = request.url.split('#', 1)[0]
  // index.html adds a numeric refresh value on stale entry recovery.
  const path = url.replace(/\?refresh=\d{13}$/, '')
  const navigation = request.mode === 'navigate' && (path === root || path === root + 'index.html')
  if (!navigation && url !== portable) return
  event.respondWith(openDocument(request))
})

async function openDocument(request) {
  try {
    if (request.mode !== 'navigate') {
      const file = await caches.match(portable, { cacheName: current })
      if (file) return file
    }
    return await fetch(request, { cache: 'no-store' })
  } catch (error) {
    const saved = await caches.match(portable, { cacheName: current })
    if (!saved) throw error
    return saved
  }
}
