import { allLessons, authoredFlashcards, curriculum } from '../content'
import type { Flashcard } from './flashcardEngine'

import { definitionCards, degreeCards } from './flashcardEngine'

export const flashcards: Flashcard[] = [
  ...(authoredFlashcards as Flashcard[]),
  ...definitionCards(allLessons),
  ...degreeCards(curriculum.degreeModules ?? []),
]
