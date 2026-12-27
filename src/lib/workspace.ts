import { computed, inject, reactive, type Component, type InjectionKey, type Plugin } from 'vue'
import { createCurriculumCatalog, type CurriculumCatalog } from '../runtime/catalog'
import type { CurriculumDocument } from '../runtime/model'
import type { ContentLoader } from './remote'
import type { Flashcard, FlashcardPersistence } from './flashcardEngine'
import { visit } from './goals'
import { createLearningProgress, type LearningPersistence } from './learningEngine'
import { inTime } from './memory'
import { ideasOfOlderProgress } from './olderProgress'
import { createRounds } from './round'
import { lessonsLearned, stepCard } from './smallLessons'

export interface Deck {
  cards: readonly Flashcard[]

  persistence?: FlashcardPersistence
}

export interface LearningWorkspaceOptions {
  curriculum: CurriculumDocument

  content?: ContentLoader

  untranslated?: ReadonlySet<string>
  learning: LearningPersistence
  flashcards?: Deck
  branding?: { shortName?: string; projectUrl?: string; notices?: { title: string; url: string }[] }
  progress?: {
    onRequest?: boolean
    control?: Component
    backupView?: Component
    label?: string
    description?: string
  }
  courseAliases?: Record<string, string>
  workshops?: Record<string, Component>
}

export interface Learning {
  catalog: CurriculumCatalog
  progress: ReturnType<typeof createLearningProgress>
  deck?: Deck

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
  // Keep the catalogue usable without loading a profile, including in another tab.
  const session = reactive({
    active: !options.progress?.onRequest,
    begin() {
      if (session.active) return
      session.active = true
      reload()
      options.learning.watch?.(reload)
    },
  })
  const learning: Learning = {
    catalog,
    progress: createLearningProgress(catalog, options.learning, !!options.content, session, options.content),
    deck: options.flashcards,
    findCard(id) {
      const cards = options.flashcards?.cards ?? []
      if (deckIndex?.cards !== cards)
        deckIndex = { cards, byId: new Map(cards.map((card) => [card.id, card])) }
      return deckIndex.byId.get(id) ?? stepCard(catalog, id)
    },
  }

  function date() {
    const { progressState: state } = learning.progress
    const now = Date.now()
    state.ideas = { ...ideasOfOlderProgress(learning, now), ...inTime(state.ideas ?? {}, now) }

    if (!state.homes) for (const key of Object.keys(state.ideas)) visit(learning, key)
  }
  function reload() {
    if (!session.active) return
    learning.progress.reload()
    date()
  }
  if (session.active) {
    date()
    options.learning.watch?.(reload)
  }
  return {
    ...learning,
    session,
    reload,
    lessonCount: computed(() => lessonsLearned(
      learning.progress.progressState, options.content ? catalog : undefined, options.content?.legacySkillIds,
    )),
    rounds: createRounds(learning),
    content: options.content,
    untranslated: options.untranslated,
    projectName: options.curriculum.metadata.projectName,
    shortName: options.branding?.shortName ?? options.curriculum.metadata.projectName,
    projectUrl: options.branding?.projectUrl,
    notices: options.branding?.notices,
    progressControl: options.progress?.control,
    progressLabel: options.progress?.label,
    progressDescription: options.progress?.description,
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
