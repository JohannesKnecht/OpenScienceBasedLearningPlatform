import { localFile } from './offline'
import BackupControl from './BackupControl.vue'
import SensorLab from './SensorLab.vue'
import ThresholdLab from './ThresholdLab.vue'
import { publicCatalog } from '../content'
import { flashcards } from '../lib/flashcards'
import { browserFlashcardPersistence } from '../lib/flashcardEngine'
import { browserLearningPersistence } from '../lib/learningEngine'
import type { LearningWorkspaceOptions } from '../lib/workspace'
import ProgrammingIntro from './ProgrammingIntro.vue'

export const publicOptions: LearningWorkspaceOptions = {
  curriculum: publicCatalog.curriculum,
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
