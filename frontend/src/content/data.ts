import learnerData from './curriculum.json'
import type { CurriculumDocument } from './model'

// Raw content for the public entry point. The workspace creates its catalog
// once; importing this data must not build a second graph on startup.
const { flashcards: authoredFlashcards, ...curriculumData } = learnerData
export { authoredFlashcards }
export const publicCurriculum = curriculumData as CurriculumDocument
