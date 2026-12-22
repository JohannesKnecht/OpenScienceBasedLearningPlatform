import { ref } from 'vue'

export const localFile = location.protocol === 'file:'
export const hasDownload = import.meta.env.PROD && !localFile
export const offline = ref<'download' | 'saving' | 'ready'>('download')

// Only this public application opts in. A workspace embedded in another
// website must never take control of that site's navigations or cache.
export async function prepareOffline() {
  const base = '/OpenScienceBasedLearningPlatform/'
  const preview =
    location.hostname === '127.0.0.1' &&
    document.documentElement.hasAttribute('data-offline-preview')
  if (
    !hasDownload ||
    window !== window.top ||
    !window.isSecureContext ||
    (location.origin !== 'https://johannesknecht.github.io' && !preview) ||
    ![base, base + 'index.html'].includes(location.pathname) ||
    !('serviceWorker' in navigator)
  )
    return

  const scope = location.origin + base
  const script = scope + 'offline-worker.js'
  try {
    const workers = navigator.serviceWorker
    const previous = await workers.getRegistration(scope)
    if (
      previous &&
      (previous.scope !== scope ||
        [previous.installing, previous.waiting, previous.active].some(
          (worker) => worker && worker.scriptURL !== script,
        ))
    )
      return
    offline.value = previous?.active ? 'ready' : 'saving'
    const registration = await workers.register(script, { scope, updateViaCache: 'none' })
    const pending = registration.installing || registration.waiting || registration.active
    const update = () => {
      if (registration.active?.state === 'activated') offline.value = 'ready'
      else if (!pending || pending.state === 'redundant') offline.value = 'download'
    }
    pending?.addEventListener('statechange', update)
    update()
  } catch {
    // Registration and Cache Storage can both be denied. File export remains available.
    if (offline.value !== 'ready') offline.value = 'download'
  }
}
