import bank from '../../../content/flashcards.json'
import { allLessons } from '../content'
import type { Flashcard } from './flashcardEngine'

import { definitionCards } from './flashcardEngine'

export const flashcards: Flashcard[] = [
  ...(bank.cards as Flashcard[]),
  ...definitionCards(allLessons),
]
