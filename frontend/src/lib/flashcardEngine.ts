import type { Card as Pair, CourseUnit, DegreeModule, Lesson } from '../content/model'
import { fsrs, createEmptyCard, Rating, type Card } from 'ts-fsrs'
import { canType } from './answers.ts'
export type CardKind = 'translation' | 'definition' | 'theorem'
export type CardFilter = 'all' | CardKind
export type CardRating = 'again' | 'hard' | 'good' | 'easy'

export type Flashcard = {
  id: string
  kind: CardKind
  front: string
  back: string
  prerequisites: string[]
  preview?: boolean
  moduleId?: string
  /** Shown in place of the kind. */
  label?: string
  /** Wrong answers. With them or with an answer that can be typed the app checks the card itself. */
  wrong?: string[]
  typed?: boolean
  /** The sentence of the lesson that somebody reads after a miss. */
  keep?: string
  source?: { label: string; url: string }
}

type Memory = Omit<Card, 'due' | 'last_review'> & { last_review: number }
type CardSchedule = { streak: number; dueAt: number; introduced?: string; memory?: Memory }
const scheduler = fsrs({ enable_fuzz: false })
const grades = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
} as const
export function localDay(now: number) {
  const d = new Date(now)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-')
}
function validMemory(m: Memory | undefined): m is Memory {
  return (
    !!m &&
    Number.isFinite(m.stability) &&
    m.stability > 0 &&
    m.difficulty >= 1 &&
    m.difficulty <= 10 &&
    Number.isFinite(m.difficulty) &&
    [m.state, m.scheduled_days, m.learning_steps, m.reps, m.lapses, m.last_review].every(
      (x) => Number.isSafeInteger(x) && x >= 0,
    ) &&
    m.state <= 3 &&
    m.learning_steps <= 2 &&
    m.last_review <= 8.64e15
  )
}

export type FlashcardSchedule = Partial<Record<string, CardSchedule>>

export const flashcardKinds: readonly CardKind[] = ['translation', 'definition', 'theorem']
export const flashcardStorageKey = 'osblp.flashcards.schedule.v1'
export const retryDelayMs = 60_000
const dayMs = 86_400_000

type FlashcardQueueOptions = {
  cards: readonly Flashcard[]
  include?: (card: Flashcard) => boolean
  isSkillMastered?: (id: string) => boolean
}

type StorageReader = Pick<Storage, 'getItem'>
type StorageWriter = Pick<Storage, 'setItem'>

function localStore(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}

export function readFlashcardSchedule(
  storage: StorageReader | undefined,
  cards: readonly Flashcard[] | ((id: string) => boolean),
  key = flashcardStorageKey,
): FlashcardSchedule {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(key) ?? '{}')
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
    const clean: FlashcardSchedule = {}
    const ids = typeof cards === 'function' ? undefined : new Set(cards.map((card) => card.id))
    const known = typeof cards === 'function' ? cards : (id: string) => ids!.has(id)
    for (const [id, value] of Object.entries(raw)) {
      if (!known(id) || !value || typeof value !== 'object') continue
      const { streak, dueAt, memory, introduced } = value as Partial<CardSchedule>
      if (
        typeof streak === 'number' &&
        Number.isInteger(streak) &&
        streak >= 0 &&
        streak <= 5 &&
        typeof dueAt === 'number' &&
        Number.isFinite(dueAt) &&
        dueAt >= 0 &&
        dueAt <= 8.64e15
      )
        clean[id] = {
          streak,
          dueAt,
          ...(validMemory(memory) ? { memory } : {}),
          ...(typeof introduced === 'string' ? { introduced } : {}),
        }
    }
    return clean
  } catch {
    return {}
  }
}

export function writeFlashcardSchedule(
  state: FlashcardSchedule,
  storage: StorageWriter | undefined,
  key = flashcardStorageKey,
): boolean {
  try {
    if (!storage) return false
    storage.setItem(key, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function rateFlashcard(
  state: FlashcardSchedule,
  id: string,
  rating: CardRating,
  now: number,
  cards: readonly Flashcard[],
): FlashcardSchedule {
  if (!cards.some((card) => card.id === id)) return state
  return scheduleRetrieval(state, id, rating, now)
}

/** Flashcards and course exercises have separate schedules and share the FSRS model. */
export function scheduleRetrieval(
  state: FlashcardSchedule,
  id: string,
  rating: CardRating,
  now: number,
): FlashcardSchedule {
  const previous = state[id]
  const streak = rating === 'again' ? 0 : Math.min((previous?.streak ?? 0) + 1, 5)
  const { due, last_review, ...fields } = predict(previous, rating, now)
  return {
    ...state,
    [id]: {
      streak,
      dueAt: due.getTime(),
      memory: { ...fields, last_review: last_review!.getTime() },
      introduced: previous ? previous.introduced : localDay(now),
    },
  }
}

function predict(previous: CardSchedule | undefined, rating: CardRating, now: number) {
  const m = previous?.memory
  const card: Card = m
    ? { ...m, due: new Date(previous!.dueAt), last_review: new Date(m.last_review) }
    : createEmptyCard(now)
  return scheduler.next(card, now, grades[rating]).card
}

/** Milliseconds until the next review for each possible rating. */
export function ratingDelays(state: FlashcardSchedule, id: string, now: number) {
  const result = {} as Record<CardRating, number>
  for (const rating of Object.keys(grades) as CardRating[])
    result[rating] = predict(state[id], rating, now).due.getTime() - now
  return result
}

export function chooseFlashcards(
  state: FlashcardSchedule,
  filter: CardFilter,
  now: number,
  { cards, isSkillMastered, include }: FlashcardQueueOptions,
): { due: Flashcard[]; nextDueAt: number | null; size: number; locked: number } {
  const relevant = cards.filter(
    (card) => (filter === 'all' || card.kind === filter) && (include?.(card) ?? true),
  )
  const cardIds = new Set(cards.map((card) => card.id))
  let locked = 0
  const reviewed: Flashcard[] = []
  const unseen: Flashcard[] = []
  let nextDueAt: number | null = null
  for (const card of relevant) {
    if (
      !card.prerequisites.every((id) =>
        cardIds.has(id) ? (state[id]?.streak ?? 0) > 0 : isSkillMastered?.(id) === true,
      )
    ) {
      locked++
      continue
    }
    const entry = state[card.id]
    if (!entry) {
      unseen.push(card)
    } else if (entry.dueAt <= now) {
      reviewed.push(card)
    } else {
      nextDueAt = nextDueAt === null ? entry.dueAt : Math.min(nextDueAt, entry.dueAt)
    }
  }
  reviewed.sort((a, b) => state[a.id]!.dueAt - state[b.id]!.dueAt)
  return { due: [...reviewed, ...unseen], nextDueAt, size: relevant.length, locked }
}

export function goodFlashcardInterval(
  state: FlashcardSchedule,
  id: string,
  now = Date.now(),
): number {
  return (predict(state[id], 'good', now).due.getTime() - now) / dayMs
}

/** Local snapshot or adapter-owned cache, not a server acknowledgement. */
export interface FlashcardPersistence {
  load(): FlashcardSchedule
  save(schedule: FlashcardSchedule): boolean
  subscribe?(notify: () => void): () => void
}

/** `cards` can also be a test for the IDs of cards whose texts arrive later. */
export function browserFlashcardPersistence(
  cards: readonly Flashcard[] | ((id: string) => boolean),
  key = flashcardStorageKey,
  storage: () => Storage | undefined = localStore,
): FlashcardPersistence {
  return {
    load: () => readFlashcardSchedule(storage(), cards, key),
    save: (snapshot) => writeFlashcardSchedule(snapshot, storage(), key),
    subscribe(notify) {
      const onStorage = (event: StorageEvent) => {
        if (event.storageArea === storage() && (event.key === key || event.key === null)) notify()
      }
      window.addEventListener('storage', onStorage)
      return () => window.removeEventListener('storage', onStorage)
    },
  }
}

/** With its small lessons a published lesson also got cards that the app can check. */
export function checkedCard(card: Flashcard, row?: Lesson | CourseUnit): Flashcard {
  if (row?.size)
    Object.defineProperties(card, {
      // The texts of a course arrive later than its cards.
      typed: { get: () => !!canType(card.back ?? ''), enumerable: true },
      keep: {
        get: () => ('skillIds' in row ? row.sections?.[0]?.body[0] : row.lesson),
        enumerable: true,
      },
    })
  return card
}

// Positions in each authored module are stable IDs for exported schedules.
export function degreeCards(modules: readonly DegreeModule[]): Flashcard[] {
  return modules.flatMap((course) => {
    const make = (prefix: string, pairs: readonly Pair[], unit?: CourseUnit) =>
      pairs.map((pair, index) =>
        checkedCard(
          {
            id: prefix + ':' + (index + 1),
            moduleId: course.id,
            kind: 'theorem',
            // The texts of a course can arrive after its schedule is known.
            get front() {
              return pair[0]
            },
            get back() {
              return pair[1]
            },
            get wrong() {
              return pair[2]
            },
            prerequisites: [],
          },
          unit,
        ),
      )
    return [
      ...(course.units ?? []).flatMap((unit) =>
        make('unit:' + course.id + ':' + unit.id, unit.cards, unit),
      ),
      ...make('module:' + course.id, course.cards),
    ]
  })
}

export function definitionCards(lessons: readonly Lesson[]): Flashcard[] {
  const flashcards: Flashcard[] = []
  for (const lesson of lessons) {
    const common = { prerequisites: lesson.skillIds, preview: true }
    for (const definition of lesson.definitions) {
      const { term } = definition
      flashcards.push(
        checkedCard(
          {
            ...common,
            id: 'definition:' + lesson.id + ':' + term,
            kind: 'definition',
            get front() {
              return definition.question ?? 'What does “' + term + '” mean?'
            },
            get back() {
              return definition.answer ?? definition.meaning
            },
            get wrong() {
              return definition.wrong
            },
          },
          lesson,
        ),
      )
    }
  }
  return flashcards
}
