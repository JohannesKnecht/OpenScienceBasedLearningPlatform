import type { Card as Pair, CourseUnit, DegreeModule, Lesson } from '../content/model'
import { canType } from './answers.ts'
export type CardKind = 'translation' | 'definition' | 'theorem'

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

/** The dates of one card from the time before each lesson got a single date. The app reads them once to begin with. */
interface Memory {
  last_review: number
  stability: number
  difficulty: number
  elapsed_days?: number
  scheduled_days: number
  learning_steps: number
  reps: number
  lapses: number
  state: number
}
type CardSchedule = { streak: number; dueAt: number; introduced?: string; memory?: Memory }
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

type StorageReader = Pick<Storage, 'getItem'>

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

export interface FlashcardPersistence {
  load(): FlashcardSchedule
}

/** `cards` can also be a test for the IDs of cards whose texts arrive later. */
export function browserFlashcardPersistence(
  cards: readonly Flashcard[] | ((id: string) => boolean),
  key = flashcardStorageKey,
  storage: () => Storage | undefined = localStore,
): FlashcardPersistence {
  return { load: () => readFlashcardSchedule(storage(), cards, key) }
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
