# Use OSBLP in another application

The [public website](../frontend/src/public/options.ts) and external apps use the same workspace API. OSBLP provides the daily rounds, the graph, the dates of later questions and the content compiler. Your application supplies course data, branding and storage. It can add authentication and database synchronization.

## Install version 0.6.0

The [workspace release](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/releases) pairs the npm package **0.6.0** with the Python compiler **0.6.0**. Use Node.js 24 and a Vue application with Vue Router. Run these commands from your application root with a Python environment active.

```sh
python -m pip install "https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/releases/download/osblp-v0.6.0/osblp_core-0.6.0-py3-none-any.whl"
npm install "https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/releases/download/osblp-v0.6.0/osblp-workspace-0.6.0.tgz"
```

Version 0.6.0 leads the learner through short rounds. A round has a few questions about earlier lessons and one new lesson. Each lesson has one date, so the cards no longer need a scheduler of their own. By default, the study plan includes all program modules and foundation courses. Explicit course selections narrow it. The storage adapters and learner snapshots of version 0.5 remain compatible.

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
4. For the public interactive labs, import `SensorLab` and `ThresholdLab` from `@osblp/workspace/subjects`. Set `workshops: { 'electrical-engineering': SensorLab, 'machine-learning': ThresholdLab }` in the workspace options.

The [content model](content-model.md) distinguishes source records from generated fields. Version 0.3.0 reads authored definition questions and optional short answers. Older external definitions with just `term` and `meaning` still work. A multipart challenge provides `parts` in source. The browser receives those parts alongside an empty `checks` array. The graph supplies a fallback symbol for new lesson IDs.

## Connect private storage

Provide a [learning adapter](../frontend/src/lib/learningEngine.ts) and, when using cards, a [flashcard adapter](../frontend/src/lib/flashcardEngine.ts). Load the selected learner’s snapshots before mounting. Keep cache keys separate for each learner and tenant. Unmount the app and create a fresh workspace on account changes.

The host owns access checks, server acknowledgements, retry policy and conflict resolution. A successful local save only confirms the adapter accepted a snapshot. Preserve existing Anki schedules separately from the dates in the browser. The flashcard adapter only reads. It passes on the dates of cards from version 0.5, and the app joins them to one date per lesson.

Keep private data and teaching material out of public static assets. Browser tasks contain solutions, including the worked parts of final challenges. Use a separate assessment service for high-stakes grading.

Hosts can provide a `progress.backupView` component to enable the page `#/backup`, which the menu calls **Save my progress**. Hosts that manage synchronization themselves can retain their own `progress.control`. Preserve the optional `selectedModules`, `completedModules`, `lastStudyFormat`, `solvedUnits`, `ideas`, `round`, `days` and `tries` properties when persisting progress. `ideas` holds the date of each lesson and `round` the open round of the day. `days` holds the first day of each row of days with learning and the length of the row. Use the same combined deck for all learners of a course.

## Verify an upgrade

Run the [compiler and course checks](README.md#build-and-check-a-course) against the combined banks. Verify existing snapshots with your adapters and test switching between learners. The [consumer test](../frontend/scripts/test-consumer.mjs) demonstrates an isolated workspace using the packed distribution.

For maintainers, a new workspace version creates a paired prerelease on a successful push to `main`. Update the compiler version when its API changes. Published assets are left intact.
