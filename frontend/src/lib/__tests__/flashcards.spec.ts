import { describe, expect, it } from 'vitest'
import {
  chooseFlashcards as choose,
  definitionCards,
  flashcardStorageKey,
  goodFlashcardInterval,
  rateFlashcard as rate,
  readFlashcardSchedule as read,
  retryDelayMs,
  writeFlashcardSchedule,
  type CardFilter,
  type CardRating,
  type FlashcardSchedule,
  type Flashcard,
} from '../flashcardEngine'
import { flashcards } from '../flashcards'
import { allLessons } from '../../content'

const chooseFlashcards = (
  state: FlashcardSchedule,
  filter: CardFilter,
  now: number,
  options = { cards: flashcards, isSkillMastered: () => true } as {
    cards: Flashcard[]
    isSkillMastered?: () => boolean
  },
) => choose(state, filter, now, options)
const rateFlashcard = (
  state: FlashcardSchedule,
  id: string,
  rating: CardRating,
  now: number,
  cards = flashcards,
) => rate(state, id, rating, now, cards)
const readFlashcardSchedule = (storage: Pick<Storage, 'getItem'>) => read(storage, flashcards)

const day = 86_400_000

describe('standalone flashcard scheduling', () => {
  it('asks one authored question and retains existing progress keys', () => {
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
  it('filters cards by kind without creating a separate copy of their progress', () => {
    const queue = chooseFlashcards({}, 'theorem', 0)
    expect(queue.size).toBeGreaterThan(20)
    const first = queue.due[0]!
    const updated = rateFlashcard({}, first.id, 'good', 0)
    expect(chooseFlashcards(updated, 'theorem', 1).due).not.toContain(first)
    expect(chooseFlashcards(updated, 'all', 1).due).not.toContain(first)
    expect(chooseFlashcards(updated, 'all', day).due[0]).toBe(first)
  })

  it('prioritizes reviews and increases the interval on consecutive Good ratings', () => {
    const first = flashcards[0]!
    const once = rateFlashcard({}, first.id, 'good', 0)
    expect(once[first.id]?.dueAt).toBe(600000)
    expect(goodFlashcardInterval(once, first.id, day)).toBeGreaterThan(1)
    expect(chooseFlashcards(once, 'all', day).due[0]).toBe(first)
    const twice = rateFlashcard(once, first.id, 'good', day)
    expect(twice[first.id]?.dueAt).toBe(day + day * goodFlashcardInterval(once, first.id, day))
  })

  it('retries Again in one minute, retaining FSRS memory', () => {
    const first = flashcards[0]!
    const once = rateFlashcard({}, first.id, 'good', 0)
    const missed = rateFlashcard(once, first.id, 'again', day)
    const dueAt = day + retryDelayMs
    expect(missed[first.id]).toMatchObject({ streak: 0, dueAt, memory: { reps: 2 } })
    expect(chooseFlashcards(missed, 'all', dueAt - 1).due).not.toContain(first)
    expect(chooseFlashcards(missed, 'all', dueAt).due[0]).toBe(first)
    expect(goodFlashcardInterval(missed, first.id, dueAt)).toBeGreaterThan(0)
  })

  it('keeps old due dates, then initializes FSRS on review without using a new card', () => {
    const id = flashcards[0]!.id
    const old = readFlashcardSchedule({
      getItem: () => JSON.stringify({ [id]: { streak: 3, dueAt: 123 } }),
    })
    expect(old[id]?.dueAt).toBe(123)
    const updated = rateFlashcard(old, id, 'hard', 123)
    expect(updated[id]?.memory?.reps).toBe(1)
    expect(updated[id]?.introduced).toBeUndefined()
    expect(rateFlashcard(old, id, 'easy', 123)[id]!.dueAt).toBeGreaterThan(updated[id]!.dueAt)
  })

  it('honors card and lesson prerequisites in a downstream deck', () => {
    const source = flashcards[0]!.source
    const first = {
      id: 'a',
      kind: 'definition' as const,
      front: 'A?',
      back: 'A',
      prerequisites: [],
      source,
    }
    const second = {
      id: 'b',
      kind: 'theorem' as const,
      front: 'B?',
      back: 'B',
      prerequisites: ['a', 'external-lesson'],
      source,
    }
    const deck = [first, second]
    expect(chooseFlashcards({}, 'all', 0, { cards: deck }).due.map((x) => x.id)).toEqual(['a'])
    const reviewed = rateFlashcard({}, 'a', 'good', 0, deck)
    expect(chooseFlashcards(reviewed, 'all', 1, { cards: deck }).locked).toBe(1)
    expect(
      chooseFlashcards(reviewed, 'all', 1, { cards: deck, isSkillMastered: () => true }).due.map(
        (x) => x.id,
      ),
    ).toEqual(['b'])
  })

  it('writes and reads only its own validated browser data', () => {
    const first = flashcards[0]!
    const state = rateFlashcard({}, first.id, 'good', 10)
    const values = new Map<string, string>([['learning.progress', 'not ours']])
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value)
      },
    }
    expect(writeFlashcardSchedule(state, storage)).toBe(true)
    expect(values.get('learning.progress')).toBe('not ours')
    expect(readFlashcardSchedule(storage)).toEqual(state)
    values.set(
      flashcardStorageKey,
      JSON.stringify({
        [first.id]: { streak: 400, dueAt: 0 },
        'missing-card': { streak: 1, dueAt: 0 },
      }),
    )
    expect(readFlashcardSchedule(storage)).toEqual({})
    values.set(flashcardStorageKey, '{bad-json')
    expect(readFlashcardSchedule(storage)).toEqual({})
  })
})
