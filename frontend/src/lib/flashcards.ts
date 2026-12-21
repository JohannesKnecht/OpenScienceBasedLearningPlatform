import bank from '../../../content/flashcards.json'
import { allLessons } from '../content'
import type { Flashcard } from './flashcardEngine'

export const flashcards: Flashcard[] = [...(bank.cards as Flashcard[])]
for (const lesson of allLessons) {
  const source = lesson.metadata.source
  if (!source) continue
  const common = { source, prerequisites: lesson.skillIds, preview: true }
  for (const { term, meaning } of lesson.definitions) {
    flashcards.push({
      ...common,
      id: 'definition:' + lesson.id + ':' + term,
      kind: 'definition',
      front: lesson.title + ' · What does “' + term + '” mean?',
      back: meaning,
    })
  }
}
