import { localFile } from './offline'
import BackupControl from './BackupControl.vue'
import SensorLab from './SensorLab.vue'
import ThresholdLab from './ThresholdLab.vue'
import { authoredCards, contentLoader, curriculumIndex, untranslated } from './content'
import {
  browserFlashcardPersistence,
  checkedCard,
  definitionCards,
  degreeCards,
} from '../lib/flashcardEngine'
import { browserLearningPersistence } from '../lib/learningEngine'
import { stepCardIds } from '../lib/smallLessons'
import type { LearningWorkspaceOptions } from '../lib/workspace'
import ProgrammingIntro from './ProgrammingIntro.vue'
import { t } from '../lib/language'

const lessonOfSkill = new Map(
  curriculumIndex.lessons.flatMap((lesson) => lesson.skillIds.map((id) => [id, lesson])),
)
const flashcards = [
  ...authoredCards.map((card) => checkedCard(card, lessonOfSkill.get(card.prerequisites[0]!))),
  ...definitionCards(curriculumIndex.lessons),
  ...degreeCards(curriculumIndex.degreeModules ?? []),
]

export const publicOptions: LearningWorkspaceOptions = {
  curriculum: curriculumIndex,
  content: localFile
    ? { ...contentLoader, failure: t('This file does not contain the course. Download a new one.') }
    : contentLoader,
  untranslated,
  learning: browserLearningPersistence(),
  flashcards: {
    cards: flashcards,
    persistence: browserFlashcardPersistence(stepCardIds(curriculumIndex, flashcards)),
  },
  branding: {
    shortName: 'OSBLP',
    projectUrl: 'https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform',
  },
  progress: {
    backupView: BackupControl,
    label: t('Local progress'),
    description: localFile
      ? t('Use Backup to save your progress before closing the file.')
      : t('No account. Progress is saved in this browser.'),
  },
  courseAliases: {
    'programming-basics': 'computer-science',
    'software-basics': 'computer-science',
  },
  workshops: { 'electrical-engineering': SensorLab, 'machine-learning': ThresholdLab },
  warmupIntro: ProgrammingIntro,
}
