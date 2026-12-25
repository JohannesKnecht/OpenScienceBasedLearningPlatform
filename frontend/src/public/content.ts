import { chunks, german, index } from 'virtual:osblp-content'
import { fillCurriculum, fillRows, OUTLINES, withOwners, type ContentPart } from '../content/split'
import { createContentLoader } from '../lib/contentLoader'
import type { Flashcard } from '../lib/flashcardEngine'
import { language } from '../lib/language'
import type { CurriculumDocument } from '../content/model'
import { readText } from './texts'

const { flashcards, ...document } = index as unknown as CurriculumDocument & {
  flashcards: Flashcard[]
}
export const authoredCards = flashcards
export const curriculumIndex: CurriculumDocument = document

const inGerman = language === 'de'
/** The files in the chosen language. The English titles are part of the app itself. */
export const allTexts = withOwners(
  curriculumIndex,
  inGerman ? [german.index, ...german.chunks] : chunks,
)
/** The names of all files of this release, whatever the language. */
export const releaseFiles = [...chunks, german.index, ...german.chunks].map((row) => row.file)
/** Courses whose texts still appear in English. */
export const untranslated = new Set(inGerman ? german.english : [])

/**
 * The files with the texts of these courses and with all titles, and their size in bytes. A file without owners serves
 * all. The small lessons of a course come along only if `whole` is set or their row is named, such as `course:lesson`.
 */
export function textsOf(courses: Iterable<string>, whole = false) {
  const wanted = new Set([OUTLINES, ...courses])
  return allTexts.filter(
    (row) =>
      !row.owners.length ||
      row.owners.some((id) => wanted.has(id) || (whole && wanted.has(id.split(':')[0]!))),
  )
}

/** Titles in the chosen language. Without a connection the English ones stay. */
export async function loadLanguage() {
  if (!inGerman) return
  try {
    const part = JSON.parse(await readText(german.index.file)) as ContentPart &
      Pick<typeof document, 'tracks'> & { flashcards: Flashcard[] }
    fillCurriculum(curriculumIndex, part)
    fillRows(curriculumIndex.tracks, part.tracks)
    fillRows(flashcards, part.flashcards)
  } catch (error) {
    console.warn('German titles are unavailable.', error)
  }
}

export const contentLoader = createContentLoader(allTexts, async (file, background) =>
  fillCurriculum(curriculumIndex, JSON.parse(await readText(file, background))),
)
window.addEventListener('online', contentLoader.retry)
