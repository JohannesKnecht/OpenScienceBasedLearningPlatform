import { localFile } from './offline'
import BackupControl from './BackupControl.vue'
import SensorLab from './SensorLab.vue'
import ThresholdLab from './ThresholdLab.vue'
import { authoredCards, contentLoader, curriculumIndex } from './content'
import { browserFlashcardPersistence, definitionCards, degreeCards } from '../lib/flashcardEngine'
import { browserLearningPersistence } from '../lib/learningEngine'
import type { LearningWorkspaceOptions } from '../lib/workspace'
import ProgrammingIntro from './ProgrammingIntro.vue'

const flashcards = [
  ...authoredCards,
  ...definitionCards(curriculumIndex.lessons),
  ...degreeCards(curriculumIndex.degreeModules ?? []),
]

export const publicOptions: LearningWorkspaceOptions = {
  curriculum: curriculumIndex,
  content: localFile
    ? { ...contentLoader, failure: 'This file does not contain the course. Download a new one.' }
    : contentLoader,
  learning: browserLearningPersistence(),
  flashcards: { cards: flashcards, persistence: browserFlashcardPersistence(flashcards) },
  branding: {
    shortName: 'OSBLP',
    projectUrl: 'https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform',
  },
  progress: {
    backupView: BackupControl,
    label: 'Local progress',
    description: localFile
      ? 'Use Backup to save your progress before closing the file.'
      : 'No account. Progress is saved in this browser.',
  },
  courseAliases: {
    'programming-basics': 'computer-science',
    'software-basics': 'computer-science',
  },
  workshops: { 'electrical-engineering': SensorLab, 'machine-learning': ThresholdLab },
  warmupIntro: ProgrammingIntro,
}
