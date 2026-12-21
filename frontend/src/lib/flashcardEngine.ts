export type CardKind = 'translation' | 'definition' | 'theorem'
export type CardFilter = 'all' | CardKind
export type CardRating = 'again' | 'good'

export type Flashcard = {
  id: string
  kind: CardKind
  front: string
  back: string
  prerequisites: string[]
  source: { label: string; url: string }
}

type CardSchedule = { streak: number; dueAt: number }
export type FlashcardSchedule = Partial<Record<string, CardSchedule>>

export const flashcardKinds: readonly CardKind[] = ['translation', 'definition', 'theorem']
export const flashcardStorageKey = 'osblp.flashcards.schedule.v1'
export const retryDelayMs = 60_000
const dayMs = 86_400_000
const intervalsDays = [1, 3, 7, 14, 30]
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
  cards: readonly Flashcard[],
  key = flashcardStorageKey,
): FlashcardSchedule {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(key) ?? '{}')
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
    const clean: FlashcardSchedule = {}
    const knownIds = new Set(cards.map((card) => card.id))
    for (const [id, value] of Object.entries(raw)) {
      if (!knownIds.has(id) || !value || typeof value !== 'object') continue
      const { streak, dueAt } = value as Partial<CardSchedule>
      if (
        typeof streak === 'number' &&
        Number.isInteger(streak) &&
        streak >= 0 &&
        streak <= intervalsDays.length &&
        typeof dueAt === 'number' &&
        Number.isFinite(dueAt) &&
        dueAt >= 0 &&
        dueAt <= 8.64e15
      )
        clean[id] = { streak, dueAt }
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
  const streak =
    rating === 'again' ? 0 : Math.min((state[id]?.streak ?? 0) + 1, intervalsDays.length)
  const delay = streak === 0 ? retryDelayMs : intervalsDays[streak - 1]! * dayMs
  return { ...state, [id]: { streak, dueAt: now + delay } }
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

export function goodFlashcardInterval(state: FlashcardSchedule, id: string): number {
  return intervalsDays[Math.min(state[id]?.streak ?? 0, intervalsDays.length - 1)]!
}

/** Local snapshot or adapter-owned cache, not a server acknowledgement. */
export interface FlashcardPersistence {
  load(): FlashcardSchedule
  save(schedule: FlashcardSchedule): boolean
  subscribe?(notify: () => void): () => void
}

export function browserFlashcardPersistence(
  cards: readonly Flashcard[],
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
