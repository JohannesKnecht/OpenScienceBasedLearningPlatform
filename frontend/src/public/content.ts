import { chunks, index } from 'virtual:osblp-content'
import { fillCurriculum, type ContentPart } from '../content/split'
import { createContentLoader } from '../lib/contentLoader'
import type { Flashcard } from '../lib/flashcardEngine'
import type { CurriculumDocument } from '../content/model'

const { flashcards, ...document } = index as unknown as CurriculumDocument & {
  flashcards: Flashcard[]
}
export const authoredCards = flashcards
export const curriculumIndex: CurriculumDocument = document

async function read(file: string, background: boolean): Promise<ContentPart> {
  // The downloaded and the cached offline app carry every file in their HTML.
  const embedded = window.document.getElementById(file)
  if (embedded) return JSON.parse(embedded.textContent)
  try {
    const response = await fetch(new URL('assets/' + file, window.document.baseURI), {
      priority: background ? 'low' : 'high',
    })
    if (!response.ok) throw Error('Content unavailable: ' + response.status)
    return await response.json()
  } catch (error) {
    // The connection can drop after the page opened. The offline copy may have the same file.
    const text = await offlineCopy(file)
    if (!text) throw error
    return JSON.parse(text)
  }
}

async function offlineCopy(file: string) {
  if (!('caches' in window)) return
  const copy = await caches
    .match(new URL('offline.html', window.document.baseURI))
    .catch(() => undefined)
  const html = await copy?.text()
  const start = html?.indexOf(' id="' + file + '">') ?? -1
  if (!html || start < 0) return
  return html.slice(html.indexOf('>', start) + 1, html.indexOf('</script>', start))
}

export const contentLoader = createContentLoader(chunks, async (file, background) =>
  fillCurriculum(curriculumIndex, await read(file, background)),
)
window.addEventListener('online', contentLoader.retry)
