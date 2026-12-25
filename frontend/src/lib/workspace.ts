import { inject, type Component, type InjectionKey, type Plugin } from 'vue'
import { createSessionRun } from './sessionRun'
import { createCurriculumCatalog } from '../content/catalog'
import type { CurriculumDocument } from '../content/model'
import type { ContentLoader } from './contentLoader'
import type { Flashcard, FlashcardPersistence } from './flashcardEngine'
import { createLearningProgress, type LearningPersistence } from './learningEngine'

export interface LearningWorkspaceOptions {
  curriculum: CurriculumDocument
  /** Set this if `curriculum` is a checked index whose texts arrive later. */
  content?: ContentLoader
  /** Courses whose texts are not yet available in the chosen language. */
  untranslated?: ReadonlySet<string>
  learning: LearningPersistence
  flashcards?: {
    cards: readonly Flashcard[]
    persistence: FlashcardPersistence
  }
  branding?: { shortName?: string; projectUrl?: string }
  progress?: {
    control?: Component
    backupView?: Component
    label?: string
    description?: string
    allowReset?: boolean
  }
  warmupIntro?: Component
  courseAliases?: Record<string, string>
  workshops?: Record<string, Component>
}

export function createLearningWorkspace(options: LearningWorkspaceOptions) {
  const catalog = createCurriculumCatalog(options.curriculum, { validated: !!options.content })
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
  return {
    catalog,
    content: options.content,
    untranslated: options.untranslated,
    session: createSessionRun(),
    progress: createLearningProgress(catalog, options.learning),
    deck: options.flashcards,
    projectName: options.curriculum.metadata.projectName,
    shortName: options.branding?.shortName ?? options.curriculum.metadata.projectName,
    projectUrl: options.branding?.projectUrl,
    progressControl: options.progress?.control,
    progressLabel: options.progress?.label,
    progressDescription: options.progress?.description,
    allowReset: options.progress?.allowReset === true,
    warmupIntro: options.warmupIntro,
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
