# Use OSBLP in another application

The [public website](../frontend/src/public/options.ts) and external apps use the same workspace API. OSBLP provides the study session, graph, review scheduling and content compiler. Your application supplies course data, branding and storage. It can add authentication and database synchronization.

## Install version 0.4.4

The [workspace release](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/releases) pairs the npm package **0.4.4** with the Python compiler **0.4.4**. Use Node.js 24 and a Vue application with Vue Router. Run these commands from your application root with a Python environment active.

```sh
python -m pip install "https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/releases/download/osblp-v0.4.4/osblp_core-0.4.4-py3-none-any.whl"
npm install "https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/releases/download/osblp-v0.4.4/osblp-workspace-0.4.4.tgz"
```

Version 0.4.4 adds guided examples and new review problems in mathematics, computer science, physics and electrical engineering. Lessons in two courses can depend on one another’s earlier material. The combined lesson graph must be acyclic. The compiler emits lessons in prerequisite order while the course reader retains the authored section order. The optional `grades` mapping on `field-school` assigns each shared course an integer from 0 (kindergarten) through 12. When extending a program that already declares `semesters`, assign a term to each new course in its `courseIds` array. The compiler checks the complete plan. Older manifests without this field remain valid.

## Mount an independent course

Use the [school example](../examples/school/) as a starting point. Put its `content/` directory in your application and compile it before building the frontend.

```sh
python -m osblp.curriculum content/workspace.json --learner --out curriculum.json
```

This example uses browser storage for a single learner. Place the entry point alongside `curriculum.json` and mount it into an element with ID `app`.

```ts
import {
  browserFlashcardPersistence,
  browserLearningPersistence,
  createLearningApp,
  definitionCards,
  degreeCards,
  type CurriculumDocument,
  type Flashcard,
} from '@osblp/workspace'
import '@osblp/workspace/workspace.css'
import documentData from './curriculum.json'

const { flashcards, ...data } = documentData
const curriculum = data as CurriculumDocument
const cards: Flashcard[] = [
  ...(flashcards as Flashcard[]),
  ...definitionCards(curriculum.lessons),
  ...degreeCards(curriculum.degreeModules ?? []),
]
const { app } = createLearningApp({
  curriculum,
  learning: browserLearningPersistence(() => localStorage, 'north-school.lessons.v1'),
  flashcards: {
    cards,
    persistence: browserFlashcardPersistence(cards, 'north-school.cards.v1'),
  },
  branding: { shortName: 'North School' },
})
app.mount('#app')
```

The workspace uses hash routes. The host can omit `flashcards` and still use lessons and delayed skill checks. For an independent Anki deck, see the [Python exporter](../python/README.md#export-to-anki).

## Extend the public courses

1. Resolve `@osblp/workspace/content/workspace.json` in your build and stage its containing directory in a temporary location. The package includes the referenced lesson banks, cards, applications, challenges, glossaries and university modules.
2. Add your own modules to the staged manifest. Reuse an existing skill by listing its ID in `prerequisites`. Put new skills after their dependencies and keep IDs unique. Merge authored cards, applications and challenges into their respective banks before compiling.
3. Compile the combined manifest. Use the compiled cards and lessons to build the deck as above. Keep lesson IDs, definition terms and authored card IDs stable to preserve schedules.
4. For the public warm-up and interactive labs, import `ProgrammingIntro`, `SensorLab` and `ThresholdLab` from `@osblp/workspace/subjects`. Set `warmupIntro: ProgrammingIntro` and `workshops: { 'electrical-engineering': SensorLab, 'machine-learning': ThresholdLab }` in the workspace options.

The [content model](content-model.md) distinguishes source records from generated fields. Version 0.3.0 reads authored definition questions and optional short answers. Older external definitions with just `term` and `meaning` still work. A multipart challenge provides `parts` in source. The browser receives those parts alongside an empty `checks` array. The graph supplies a fallback symbol for new lesson IDs.

## Connect private storage

Provide a [learning adapter](../frontend/src/lib/learningEngine.ts) and, when using cards, a [flashcard adapter](../frontend/src/lib/flashcardEngine.ts). Load the selected learner’s snapshots before mounting. Keep cache keys separate for each learner and tenant. Unmount the app and create a fresh workspace on account changes.

The host owns access checks, server acknowledgements, retry policy and conflict resolution. A successful local save only confirms the adapter accepted a snapshot. Preserve existing Anki schedules separately from the browser’s FSRS state.

Keep private data and teaching material out of public static assets. Browser tasks contain solutions, including the worked parts of final challenges. Use a separate assessment service for high-stakes grading.

Hosts can provide a `progress.backupView` component to enable a dedicated navigation tab at `#/backup`. Hosts that manage synchronization themselves can retain their own `progress.control`. Preserve the optional `selectedModules`, `completedModules`, `lastStudyFormat`, `dailyLesson`, `solvedUnits` and `unitReviews` properties when persisting progress. Use the same combined deck for loading and rating cards.

## Verify an upgrade

Run the [compiler and course checks](README.md#build-and-check-a-course) against the combined banks. Verify existing snapshots with your adapters and test switching between learners. The [consumer test](../frontend/scripts/test-consumer.mjs) demonstrates an isolated workspace using the packed distribution.

For maintainers, a new workspace version creates a paired prerelease on a successful push to `main`. Update the compiler version when its API changes. Published assets are left intact.
