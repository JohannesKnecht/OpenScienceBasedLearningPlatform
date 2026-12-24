import { chunks, index } from 'virtual:osblp-content'
import { fillCurriculum } from '../content/split'
import { createContentLoader } from '../lib/contentLoader'
import type { Flashcard } from '../lib/flashcardEngine'
import type { CurriculumDocument } from '../content/model'
import { readText } from './texts'

const { flashcards, ...document } = index as unknown as CurriculumDocument & {
  flashcards: Flashcard[]
}
export const authoredCards = flashcards
export const curriculumIndex: CurriculumDocument = document

export const allTexts = chunks
/** The files with the texts of these courses and their size in bytes. */
export function textsOf(courses: Iterable<string>) {
  const wanted = new Set(courses)
  return chunks.filter((row) => row.owners.some((id) => wanted.has(id)))
}

export const contentLoader = createContentLoader(chunks, async (file, background) =>
  fillCurriculum(curriculumIndex, JSON.parse(await readText(file, background))),
)
window.addEventListener('online', contentLoader.retry)
