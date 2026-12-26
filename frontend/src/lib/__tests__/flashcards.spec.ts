import { expect, it } from 'vitest'
import {
  browserFlashcardPersistence,
  definitionCards,
  flashcardStorageKey,
  readFlashcardSchedule,
} from '../flashcardEngine'
import { flashcards } from '../flashcards'
import { allLessons } from '../../content'

it('asks one authored question and keeps the IDs of earlier versions', () => {
  const lesson = allLessons.find((item) => item.id === 'program')!
  expect(definitionCards([lesson])[0]).toMatchObject({
    id: 'definition:program:Computer',
    front: 'What is a computer?',
    back: lesson.definitions[0]!.answer ?? lesson.definitions[0]!.meaning,
  })
  expect(definitionCards([lesson])[0]!.back).not.toMatch(/phone/i)
  const definitions = [
    {
      term: 'Sensor',
      meaning: 'It detects a quantity. A thermometer senses temperature.',
      question: 'What does a sensor detect?',
      answer: 'A physical quantity.',
    },
    { term: 'Switch', meaning: 'A device that opens or closes a circuit.' },
  ]
  const cards = definitionCards([{ ...lesson, definitions }])
  expect(cards[0]!.back).toBe('A physical quantity.')
  expect(cards[1]!.back).toBe(definitions[1]!.meaning)
  expect(cards[1]!.front).toContain('Switch')
})

it('reads only valid dates of earlier versions', () => {
  const [first, second] = flashcards
  const memory = {
    last_review: 10,
    stability: 3,
    difficulty: 5,
    scheduled_days: 3,
    learning_steps: 0,
    reps: 2,
    lapses: 0,
    state: 2,
  }
  const schedule = {
    [first!.id]: { streak: 1, dueAt: 20, introduced: '2026-1-2', memory },
    [second!.id]: { streak: 3, dueAt: 123 },
  }
  let text = JSON.stringify(schedule)
  const read = () =>
    readFlashcardSchedule(
      { getItem: (key) => (key === flashcardStorageKey ? text : null) },
      flashcards,
    )
  expect(read()).toEqual(schedule)
  text = JSON.stringify({
    [first!.id]: { streak: 400, dueAt: 0 },
    [second!.id]: { streak: 1, dueAt: 5, memory: { ...memory, stability: -1 } },
    'missing-card': { streak: 1, dueAt: 0 },
  })
  expect(read()).toEqual({ [second!.id]: { streak: 1, dueAt: 5 } })
  for (const broken of ['{bad-json', '[]', 'null']) {
    text = broken
    expect(read()).toEqual({})
  }
  // A browser can forbid storage altogether.
  expect(browserFlashcardPersistence(flashcards, 'any', () => undefined).load()).toEqual({})
})
