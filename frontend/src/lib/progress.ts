import { publicCatalog } from '../content'
import { browserLearningPersistence, createLearningProgress } from './learningEngine'

export { createLearningProgress, browserLearningPersistence } from './learningEngine'
export type {
  LearningProgress,
  LearningPersistence,
  AssessmentProgress,
  SkillProgress,
} from './learningEngine'

const publicProgress = createLearningProgress(publicCatalog, browserLearningPersistence())

export function useLearningProgress() {
  return publicProgress
}
