import { describe, expect, it } from 'vitest'
import {
  chooseFlashcards as choose,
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
  it('filters cards by kind without creating a separate copy of their progress', () => {
    const queue = chooseFlashcards({}, 'theorem', 0)
    expect(queue.size).toBe(3)
    const first = queue.due[0]!
    const updated = rateFlashcard({}, first.id, 'good', 0)
    expect(chooseFlashcards(updated, 'theorem', 1).due).not.toContain(first)
    expect(chooseFlashcards(updated, 'all', 1).due).not.toContain(first)
    expect(chooseFlashcards(updated, 'all', day).due[0]).toBe(first)
  })

  it('prioritizes reviews and increases the interval on consecutive Good ratings', () => {
    const first = flashcards[0]!
    const once = rateFlashcard({}, first.id, 'good', 0)
    expect(once[first.id]?.dueAt).toBe(day)
    expect(goodFlashcardInterval(once, first.id)).toBe(3)
    expect(chooseFlashcards(once, 'all', day).due[0]).toBe(first)
    const twice = rateFlashcard(once, first.id, 'good', day)
    expect(twice[first.id]?.dueAt).toBe(4 * day)
  })

  it('retries Again in one minute, then starts the Good interval over', () => {
    const first = flashcards[0]!
    const once = rateFlashcard({}, first.id, 'good', 0)
    const missed = rateFlashcard(once, first.id, 'again', day)
    const dueAt = day + retryDelayMs
    expect(missed[first.id]).toEqual({ streak: 0, dueAt })
    expect(chooseFlashcards(missed, 'all', dueAt - 1).due).not.toContain(first)
    expect(chooseFlashcards(missed, 'all', dueAt).due[0]).toBe(first)
    expect(goodFlashcardInterval(missed, first.id)).toBe(1)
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
