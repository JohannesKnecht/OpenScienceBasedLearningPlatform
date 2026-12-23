import { authoredFlashcards, publicCurriculum } from '../content/data'
import type { Flashcard } from './flashcardEngine'

import { definitionCards, degreeCards } from './flashcardEngine'

export const flashcards: Flashcard[] = [
  ...(authoredFlashcards as Flashcard[]),
  ...definitionCards(publicCurriculum.lessons),
  ...degreeCards(publicCurriculum.degreeModules ?? []),
]
