import bank from '../../../content/flashcards.json'
import { allLessons, curriculum } from '../content'
import type { Flashcard } from './flashcardEngine'

import { definitionCards, degreeCards } from './flashcardEngine'

export const flashcards: Flashcard[] = [
  ...(bank.cards as Flashcard[]),
  ...definitionCards(allLessons),
  ...degreeCards(curriculum.degreeModules ?? []),
]
