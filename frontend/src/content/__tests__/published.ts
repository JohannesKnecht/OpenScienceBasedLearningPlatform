import type { CurriculumDocument } from '../model'
import data from '../curriculum.json'

/** The published courses. All other tests run on a sample (see vitest.config.ts), so a new lesson never breaks them. */
const { flashcards: publishedCards, ...rest } = data
export { publishedCards }
export const published = rest as CurriculumDocument
