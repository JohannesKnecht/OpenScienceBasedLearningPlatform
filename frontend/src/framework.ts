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
  definitionCards,
  degreeCards,
  flashcardKinds,
} from './lib/flashcardEngine'
export type {
  CardKind,
  Flashcard,
  FlashcardSchedule,
  FlashcardPersistence,
} from './lib/flashcardEngine'
export { createContentLoader } from './lib/contentLoader'
export type { ContentLoader } from './lib/contentLoader'
export { createLearningWorkspace } from './lib/workspace'
export type { Deck, Learning, LearningWorkspace, LearningWorkspaceOptions } from './lib/workspace'
export { answered, learned } from './lib/memory'
export type { Idea, Ideas } from './lib/memory'
export { planRound, questionsOf } from './lib/round'
export type { Recall, Round, RoundStep } from './lib/round'
