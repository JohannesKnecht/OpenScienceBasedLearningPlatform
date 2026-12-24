import { language } from '../lib/language'
import { offlineScope } from './offline'

// The name of a text file changes with its content, so a saved copy never grows old.
const address = (file: string) => new URL('assets/' + file, document.baseURI).href

async function shelf() {
  const scope = offlineScope()
  return scope ? caches.open('osblp-public-texts:' + scope).catch(() => undefined) : undefined
}

/** A text from the downloaded app, from this browser or from the website. */
export async function readText(file: string, background = false) {
  const embedded = document.getElementById(file)
  if (embedded) return embedded.textContent
  const saved = await shelf()
  const copy = await saved?.match(address(file))
  if (copy) return copy.text()
  const response = await fetch(address(file), { priority: background ? 'low' : 'high' })
  // Do not interrupt the learner for a text that no page asks for yet.
  if (response.status === 404 && !background) renew()
  if (!response.ok) throw Error('Content unavailable: ' + response.status)
  // A slow or full disk must not keep the learner from reading.
  saved?.put(address(file), response.clone()).catch(() => {})
  return response.text()
}

/** The app and these texts in one file that needs no connection. */
export async function withTexts(app: string, files: readonly string[]) {
  const texts = await Promise.all(
    files.map(async (file) => {
      const text = (await readText(file)).replace(/</g, '\\u003c')
      return `<script type="application/json" id="${file}">${text}</script>`
    }),
  )
  const shell = app.replace('<html', `<html data-language="${language}"`)
  const end = shell.lastIndexOf('</body>')
  return new Blob([shell.slice(0, end), ...texts, shell.slice(end)], { type: 'text/html' })
}

let route = ''
/** A click has not changed the address yet when its page asks for a text. */
export function rememberRoute(path: string) {
  route = path
}

/** A deployment replaces all files. A tab that is still open then loads the new app at the same place. */
function renew() {
  const url = new URL(location.href)
  if (route) url.hash = route
  if (Date.now() - Number(url.searchParams.get('refresh')) < 60_000) return
  url.searchParams.set('refresh', String(Date.now()))
  location.replace(url.href)
}

/** Resolves to true once this browser holds every file. */
export async function saveTexts(files: readonly string[]) {
  const saved = await shelf()
  if (!saved) return false
  const queue = [...files]
  async function work() {
    for (let file = queue.shift(); file; file = queue.shift()) {
      if (await saved!.match(address(file))) continue
      await saved!.add(new Request(address(file), { priority: 'low' }))
    }
  }
  return Promise.all([work(), work(), work()]).then(
    () => true,
    () => false,
  )
}

/** Remove texts that neither this app nor the saved one can ask for. */
export async function dropOldTexts(current: readonly string[]) {
  const saved = await shelf()
  const known = new Set(current.map(address))
  const old = ((await saved?.keys()) ?? []).filter((request) => !known.has(request.url))
  if (!saved || !old.length) return
  const app = await caches.match(new URL('offline.html', document.baseURI))
  const names = (await app?.text()) ?? ''
  for (const request of old) {
    if (!names.includes(request.url.split('/').pop()!)) await saved.delete(request)
  }
}
