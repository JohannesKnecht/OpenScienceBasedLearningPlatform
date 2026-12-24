import { ref } from 'vue'

export const localFile = location.protocol === 'file:'
export const hasDownload = import.meta.env.PROD && !localFile
/** `partial` means that the app is saved but some of the learner's courses are not. */
export const offline = ref<'download' | 'saving' | 'partial' | 'ready'>('download')

// Only this public application opts in. A workspace embedded in another
// website must never take control of that site's navigations or storage.
const base = '/OpenScienceBasedLearningPlatform/'
export function offlineScope() {
  const preview =
    location.hostname === '127.0.0.1' &&
    document.documentElement.hasAttribute('data-offline-preview')
  if (
    hasDownload &&
    window === window.top &&
    window.isSecureContext &&
    (location.origin === 'https://johannesknecht.github.io' || preview) &&
    [base, base + 'index.html'].includes(location.pathname) &&
    'caches' in window
  )
    return location.origin + base
}

/** Save the texts first and then the app, so that a saved app finds the texts of its release. */
export async function prepareOffline(saveTexts: () => Promise<boolean>) {
  const scope = offlineScope()
  if (!scope || !('serviceWorker' in navigator)) return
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
    offline.value = 'saving'
    const done = (await saveTexts()) ? 'ready' : 'partial'
    if (previous?.active) offline.value = done
    const registration = await workers.register(script, { scope, updateViaCache: 'none' })
    const pending = registration.installing || registration.waiting || registration.active
    const update = () => {
      if (registration.active?.state === 'activated') offline.value = done
      else if (!pending || pending.state === 'redundant') offline.value = 'download'
    }
    pending?.addEventListener('statechange', update)
    update()
  } catch {
    // Registration and Cache Storage can both be denied. File export remains available.
    if (offline.value === 'saving') offline.value = 'download'
  }
}
