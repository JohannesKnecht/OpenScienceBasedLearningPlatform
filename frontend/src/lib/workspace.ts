import { inject, type Component, type InjectionKey, type Plugin } from 'vue'
import { createCurriculumCatalog, type CurriculumCatalog } from '../content/catalog'
import type { CurriculumDocument } from '../content/model'
import type { ContentLoader } from './contentLoader'
import type { Flashcard, FlashcardPersistence } from './flashcardEngine'
import { visit } from './goals'
import { createLearningProgress, type LearningPersistence } from './learningEngine'
import { inTime } from './memory'
import { ideasOfOlderProgress } from './olderProgress'
import { createRounds } from './round'
import { stepCard } from './smallLessons'

export interface Deck {
  cards: readonly Flashcard[]
  /** The dates that cards had of their own before each lesson got one date. The app only reads them. */
  persistence?: FlashcardPersistence
}

export interface LearningWorkspaceOptions {
  curriculum: CurriculumDocument
  /** Set this if `curriculum` is a checked index whose texts arrive later. */
  content?: ContentLoader
  /** Courses whose texts are not yet available in the chosen language. */
  untranslated?: ReadonlySet<string>
  learning: LearningPersistence
  flashcards?: Deck
  branding?: { shortName?: string; projectUrl?: string }
  progress?: {
    control?: Component
    backupView?: Component
    label?: string
    description?: string
    allowReset?: boolean
  }
  courseAliases?: Record<string, string>
  workshops?: Record<string, Component>
}

/** The courses, the cards and what the learner has done with them. */
export interface Learning {
  catalog: CurriculumCatalog
  progress: ReturnType<typeof createLearningProgress>
  deck?: Deck
  /** A card of the deck or of a small lesson. */
  findCard(id: string): Flashcard | undefined
}

export function createLearningWorkspace(options: LearningWorkspaceOptions) {
  const catalog = createCurriculumCatalog(options.curriculum, { validated: !!options.content })
  let deckIndex: { cards: readonly Flashcard[]; byId: Map<string, Flashcard> } | undefined
  if (options.flashcards) {
    const ids = new Set(options.flashcards.cards.map((card) => card.id))
    if (ids.size !== options.flashcards.cards.length) throw new Error('Duplicate flashcard IDs')
    for (const card of options.flashcards.cards) {
      if (catalog.getSkill(card.id)) throw new Error(`Card ID collides with a skill: ${card.id}`)
      if (!card.prerequisites.every((id) => ids.has(id) || catalog.getSkill(id))) {
        throw new Error(`Unknown prerequisite for card: ${card.id}`)
      }
    }
  }
  const learning: Learning = {
    catalog,
    progress: createLearningProgress(catalog, options.learning),
    deck: options.flashcards,
    findCard(id) {
      const cards = options.flashcards?.cards ?? []
      if (deckIndex?.cards !== cards)
        deckIndex = { cards, byId: new Map(cards.map((card) => [card.id, card])) }
      return deckIndex.byId.get(id) ?? stepCard(catalog, id)
    },
  }
  /** Every solved lesson gets a date. The next answer saves them. */
  function date() {
    const { progressState: state } = learning.progress
    const now = Date.now()
    state.ideas = { ...ideasOfOlderProgress(learning, now), ...inTime(state.ideas ?? {}, now) }
    // An earlier version did not note the present course. The ideas stand in the order in which the learner has learned.
    if (!state.homes) for (const key of Object.keys(state.ideas)) visit(learning, key)
  }
  date()
  /** Take over what another tab or a copy of the progress has saved. */
  function reload() {
    learning.progress.reload()
    date()
  }
  options.learning.watch?.(reload)
  return {
    ...learning,
    reload,
    rounds: createRounds(learning),
    content: options.content,
    untranslated: options.untranslated,
    projectName: options.curriculum.metadata.projectName,
    shortName: options.branding?.shortName ?? options.curriculum.metadata.projectName,
    projectUrl: options.branding?.projectUrl,
    progressControl: options.progress?.control,
    progressLabel: options.progress?.label,
    progressDescription: options.progress?.description,
    allowReset: options.progress?.allowReset === true,
  }
}

export type LearningWorkspace = ReturnType<typeof createLearningWorkspace>
const workspaceKey: InjectionKey<LearningWorkspace> = Symbol('osblp.workspace')

export function learningWorkspacePlugin(workspace: LearningWorkspace): Plugin {
  return {
    install: (app) => {
      app.provide(workspaceKey, workspace)
    },
  }
}

export function useLearningWorkspace(): LearningWorkspace {
  const workspace = inject(workspaceKey)
  if (!workspace) throw new Error('OSBLP workspace provider is missing.')
  return workspace
}

export function useLearningProgress() {
  return useLearningWorkspace().progress
}
