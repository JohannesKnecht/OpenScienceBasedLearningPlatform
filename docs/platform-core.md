# Use OSBLP as a dependency, not as a fork

OSBLP owns the guided workspace, lesson and card scheduling, the knowledge graph,
the curriculum compiler and the content-quality gates. An external deployment
owns **content, branding, learners and storage**. None of those need an OSBLP
source change. The public website uses the same workspace API.

From 0.1.3 the package also ships optional source banks. Resolve
`@osblp/workspace/content/workspace.json` and stage the referenced files in a
temporary directory to combine them with private modules before compilation.
Import `ProgrammingIntro` and `SensorLab` from `@osblp/workspace/subjects`
when including their courses. Call `definitionCards(curriculum.lessons)`
to build the preview deck alongside the authored cards. Keep access checks
and private material in the host. The default framework import remains independent
of these subjects.

## Run an external workspace

1. Install the workspace and Python tools from the pinned [GitHub release](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/releases).
   npm and pip fetch the packages directly; no manual download, GitHub token or source copy is required.
2. Put your own manifest, lesson banks and card banks in your own repository.
   [The school example](../examples/school) illustrates a completely independent course.
3. Build your curriculum during CI. This checks prerequisites across courses and
   the structure of the original teaching records before generating browser JSON.

```sh
python -m pip install "https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/releases/download/osblp-v0.1.1/osblp_core-0.2.1-py3-none-any.whl"
python -m osblp.curriculum content/workspace.json --out curriculum.json
npm install "https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/releases/download/osblp-v0.1.1/osblp-workspace-0.1.1.tgz"
```

```ts
import {
  browserFlashcardPersistence,
  browserLearningPersistence,
  createLearningApp,
  type CurriculumDocument,
  type Flashcard,
} from '@osblp/workspace'
import '@osblp/workspace/workspace.css'
import curriculum from './curriculum.json'
import bank from './content/flashcards.json'

const cards = bank.cards as Flashcard[]
const { app } = createLearningApp({
  curriculum: curriculum as CurriculumDocument,
  learning: browserLearningPersistence(() => localStorage, 'north-school.lessons.v1'),
  flashcards: {
    cards,
    persistence: browserFlashcardPersistence(cards, 'north-school.cards.v1'),
  },
  branding: { shortName: 'North School' },
})
app.mount('#app')
```

This is a full-page Vue workspace, with Vue and Vue Router as peer dependencies.
Node 24 builds it; the static app can be hosted on its own domain or path with
hash routing. An integrator can also use the exported catalog, scheduler and
card helpers headlessly. CSS is a separate import. A host that omits the
`flashcards` option still runs lessons and retrieval reviews; it can keep its
card reviews entirely in Anki.

## Private deployments and schools

- **Your application provides a learner-scoped adapter.** Hydrate the selected
  learner's cache before mounting. Unmount and create a fresh workspace on
  account changes. Never reuse a browser storage key across tenants or learners.
- **Snapshot operations are not server receipts.** If adapters enqueue changes,
  the host owns conflict resolution, receipts, versioning and retries. Do not
  copy or reinterpret existing FSRS history as OSBLP's local FSRS snapshot.
- **Anki uses the Python authoring/export package**, not the JavaScript UI. Use
  a stable deck UUID for a new JSON bank; keep existing Markdown note IDs and
  review history unchanged. Legacy reviewed source snapshots remain supported
  for offline installations but are not the preferred integration.
- **Schools can deploy their own subjects** without OSBLP's sample curriculum or
  a vendor database. This package is not a school LMS: class rosters, staff
  permissions, student accounts, administration and reporting need a host
  integration. Do not publish private courses or learner records into a public
  static bundle. Browser questions contain their answer keys; use a different
  assessment service for high-stakes grading.

Validation checks graph closure, cycles, missing and redundant prerequisites,
required lesson structure, practice variation and separate review prompts,
card kinds and source URL format. It does not certify the factual correctness
or teaching quality of a lesson; a knowledgeable author still needs to review it.

Package releases start at 0.x. Release assets are immutable by convention:
bump the workspace package version for a new paired release and update its
Python version independently when the Python API changes. The CI consumer test
unpacks the actual workspace package into a different directory and provides a
different curriculum, with deliberately separate learner adapters.
