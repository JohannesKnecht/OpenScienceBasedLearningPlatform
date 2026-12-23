import './assets/main.css'

export { createLearningApp } from './workspaceApp'
export { createCurriculumCatalog } from './content/catalog'
export type { CurriculumCatalog, LessonGraphEdge, LessonGraphNode } from './content/catalog'
export type * from './content/model'
export { createLearningProgress, browserLearningPersistence } from './lib/learningEngine'
export type {
  LearningProgress,
  LearningPersistence,
  AssessmentProgress,
  SkillProgress,
} from './lib/learningEngine'
export {
  browserFlashcardPersistence,
  chooseFlashcards,
  definitionCards,
  degreeCards,
  goodFlashcardInterval,
  rateFlashcard,
  flashcardKinds,
} from './lib/flashcardEngine'
export type {
  CardKind,
  CardFilter,
  CardRating,
  Flashcard,
  FlashcardSchedule,
  FlashcardPersistence,
} from './lib/flashcardEngine'
export { createContentLoader } from './lib/contentLoader'
export type { ContentLoader } from './lib/contentLoader'
export { createLearningWorkspace } from './lib/workspace'
export type { LearningWorkspace, LearningWorkspaceOptions } from './lib/workspace'

export { selectStudyStep } from './lib/studySession'
export type { StudyStep } from './lib/studySession'
