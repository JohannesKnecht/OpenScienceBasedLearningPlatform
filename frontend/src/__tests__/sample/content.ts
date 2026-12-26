import type { CurriculumDocument } from '../../content/model'
import document from './curriculum.json'

/** What the build makes of the courses. Component tests start with every text in place. Loading has its own tests. */
export const index = document as unknown as CurriculumDocument
export const chunks = []
export const german = { index: { file: 'german.json', owners: [], size: 2 }, chunks, english: [] }
