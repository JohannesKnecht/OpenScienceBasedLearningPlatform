# OSBLP technical README

[How learning works](../README.md) · [Author a course](topic-to-course.md) · [Use OSBLP in another app](platform-core.md)

## Run locally

Use Node.js 24, Python 3.12 and [uv](https://docs.astral.sh/uv/) with `uv audit` support. CI uses uv 0.13.9. Start in the repository root. The following commands use a POSIX shell.

```sh
uv sync --locked --project python
. python/.venv/bin/activate
cd frontend
npm ci
npm run dev
```

Open the URL Vite prints. The Vue and TypeScript app runs entirely in the browser. The public build uses hash routes and relative assets so it also works under a GitHub Pages project path.

## Repository map

| Location | Responsibility |
| --- | --- |
| [Browser workspace](../frontend/src/) | Learn, Courses, Graph, worked examples and assessments |
| [Skill symbols](../frontend/src/components/SkillSymbol.vue) | SVG paths keyed by lesson ID. New IDs use a book symbol until an illustration is available. |
| [Study selection](../frontend/src/lib/studySession.ts) | The same eligibility rules drive the daily plan and the next step |
| [Flashcards](../frontend/src/lib/flashcardEngine.ts) and [skills](../frontend/src/lib/learningEngine.ts) | FSRS ratings and a separate assessment-based review schedule |
| [Workspace manifest](../content/workspace.json) | Public course order, lesson banks, flashcards, written applications and challenges |
| [Compiler](../scripts/build-curriculum.py) | Builds the [generated browser curriculum](../frontend/src/content/curriculum.json) from source |
| [German texts](../content/de/) | One [translation file](translation.md) per course and the German words for technical terms |
| [Python package](../python/) | Prerequisite analysis, course checks, research tools and Anki rendering |
| [Examples](../examples/) | [Study log](../examples/task-log/), [campus transit](../examples/transit/), [engineering](../examples/engineering/) and [external workspace](../examples/school/) |

## Build and check a course

Build or grow a whole course with [`course_run`](course-run.md). Use the [course factory and blind evaluation guide](lesson-evaluation.md) to set an independent scope, add missing prerequisite lessons, test unseen problems and compare revisions. The [teaching inventory](teaching-coverage.md) shows where the current catalog needs work.

Start with the [topic-to-course workflow](topic-to-course.md). It covers Wikipedia discovery, direct reference checks, scope, teaching order, worked reasoning, misconceptions, blind review and projects. See the [source guide](source-guide.md) for reuse constraints. Write original lessons and diagrams. Keep private material, learner data, research drafts and blind submissions out of public assets.

Edit the [source banks](../content/) and follow the [curriculum workflow](curriculum-workflow.md) and [schema](content-model.md). The [quality guide](course-quality.md) documents how to write an end task, test its prerequisite path, review unfamiliar terminology and assess a change across subjects. The [term extraction study](studies/term-extraction/README.md) compares ways to find unexplained terms and recommends the next version of that check.

Run these from the root with the Python environment active.

```sh
python -m osblp.course_quality content/workspace.json --require-facts --strict --markdown
python -m osblp.course_quality content/workspace.json --impact ee-divider
npm --prefix frontend run content:generate
```

Commit the generated curriculum with the source changes. CI runs the strict audit with exact glossary matching and checks that the generated document is current. The [Python README](../python/README.md) covers standalone use.

The [course development loop](topic-to-course.md#measure-a-revision) evaluates author-defined outcomes and compares drafts. CI publishes a course-depth report, checks the example goals and runs the [catalog-wide vocabulary check](course-quality.md#check-each-first-use) with the pinned language model. Both main checks must succeed before deployment.

Two additional checks can run locally.

- [Match inflected words with spaCy](course-quality.md#3-investigate-language-and-exercise-flags) in a separate research environment.
- [Check for wording overlap](source-guide.md#optional-offline-wording-check) with a permitted plain-text reference. Keep reference files, reports and private inputs outside the repository. CI never needs your reference material.

```sh
python -m osblp.course_overlap content --reference /outside/reference.txt --min-words 8
```

## Tests and dependency checks

From the repository root with the same environment active, run the checks in build order.

```sh
uv audit --locked --project python
python -m unittest discover -s python
python -m unittest discover -s examples
cd frontend
npm audit --audit-level=high
npm run check
npm run test:browser
npm run test:e2e
./node_modules/.bin/playwright-core install --with-deps webkit
OSBLP_TEST_ENGINE=webkit npm run test:e2e
npm run test:pages
npm run build:framework
npm run test:consumer
```

- `npm run check` checks curriculum freshness, runs Oxlint and ESLint, type-checks, builds and runs the unit tests.
- The browser suite uses the production build and a local Chrome executable. Set `CHROME_BIN` if yours is outside `/usr/bin/google-chrome`, for example `CHROME_BIN=/usr/bin/chromium npm run test:browser`.
- The E2E suite runs independently of the unit and broader browser suites against the compiled app, at its deployed subpath, in isolated phone and desktop browser profiles. It clicks course and program selection (including mixed selection, removal, reset and reload), starts real lessons, answers wrong and correct practice questions, rates flashcards, checks progress and recall navigation, and advances the browser clock to a later study day. It does not seed storage or mock application logic. Both Chromium and WebKit must pass before publishing.
- The Pages suite clicks **Browse contents** for every course in desktop Chromium and mobile WebKit under the production subpath. It removes access to further scripts and styles after loading the catalog to simulate a deployment. It also checks a cached entry document and an interrupted download. Run this against a fresh production build before pushing.
- The consumer test installs the packed workspace into a temporary project and checks isolation between learners.
- [Dependabot](../.github/dependabot.yml) checks weekly for updates. The npm overrides for the test dependency `js-beautify` keep its transitive glob and editorconfig packages patched. Recheck them when upgrading the test tools.

## Progress, privacy and backups

The public app keeps progress in local storage on the current origin and browser profile. Clearing site data removes it. No learner account or progress API is required. One new lesson includes all of its new cards. Daily goals allow reviews only or one to ten new lessons across all courses. The count resets on the device's local calendar. The default is one lesson. A transfer preserves the goal, the completed count and the current lesson. Older backups still work. The activity chart counts ratings and answer attempts, including retries. The app retains up to 90 days of daily totals. Older backups can reconstruct activity from timestamped answers, with no invented card-rating history.

The [recall panel](../frontend/src/components/RecallEvidence.vue) uses up to 2,000 recent responses. It excludes self-rated cards, guided predictions with hints and repeats of the same item within 24 hours. Delayed checks and written applications additionally require a day since the previous assessment of that skill. The response log stores outcomes and timing without the learner's free-text answers.

1. Open the **Backup** tab on the sending device. Download the JSON file or create a link. Short enough links also get a QR code.
2. On the receiving device, close other learning tabs. Import the file, open the link or scan the code. Review the date and counts, then download the current progress if you want a rollback copy.
3. Confirm **Replace local progress** to restore course selections, studied modules, assessments, recent history and card schedules. Transfers replace a snapshot. They do not merge changes or resume an unfinished screen.

The [transfer format](../frontend/src/public/transfer.ts) puts compressed, unencrypted data in the URL fragment. Browsers omit that fragment from HTTP requests. Anyone with the file or link can read the data, including tools that sync browser history or clipboard contents. Prefer a file for larger histories.

## Reuse and publishing

The [integration contracts](platform-core.md) describe the workspace API, optional subject banks and storage adapters. Hosts own authentication, access control, synchronization and conflict handling. Use the [versioned distributions](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/releases) for a separate app. The public repository contains no private learners or course extensions.

[GitHub Actions](../.github/workflows/pages.yml) checks pushes and pull requests. After the checks pass on a push to `main`, Pages publishes the checked static build. A new workspace version also produces a GitHub prerelease with a Python wheel and npm archive. Existing release assets are left intact.

The OSBLP [mark](../frontend/src/assets/osblp.svg), [map](../frontend/src/components/JourneyArt.vue), [skill symbols](../frontend/src/components/SkillSymbol.vue) and [subject illustrations](../frontend/src/components/SubjectArt.vue) are project SVGs. Plus Jakarta Sans is self-hosted under the [SIL Open Font License](../frontend/public/Plus-Jakarta-Sans-LICENSE.txt). See the [third-party notices](../frontend/public/THIRD-PARTY-NOTICES.txt) and the bundled license report in `frontend/dist/licenses.md`.

### Keeping open tabs working across releases

### Offline access

The entry script holds the app and an index of the curriculum: titles, terms, prerequisites and IDs. That is enough for the study plan, the search and the graph. The texts of the courses are in separate files under `assets/content-*.json`, each with a few courses. The app fetches a file when a course needs it. If a deployment has replaced that file, the open tab loads the new app once and returns to the same place. `src/content/split.ts` makes the index, `scripts/content-build.ts` writes the files and `src/lib/contentLoader.ts` loads them. Add a field to the index only if a view needs it before a course is open. The browser test fails if the entry script exceeds 1 MB compressed.

The public build writes `offline.html` with the app, the index, fonts and license notices. **Backup → Download offline app** adds the texts of the learner's courses or of all courses and saves one self-contained file. Progress stays separate. Local file storage depends on the browser, so export a JSON backup before closing the file. The website can also transfer state via a link or QR code.

Only the public Pages app saves anything for offline use. `src/public/texts.ts` first stores the text files of the courses in the study plan, of started courses and of the next step. The name of a text file changes with its content, so a deployment downloads only what changed. Then the app registers the service worker at its own project path. The worker checks `offline.html` against a build digest before replacing the previous cache. It uses the network first for the app homepage and falls back to the saved file on connection failure. Neither cache holds progress, user URLs or API responses. The reusable workspace package does not register a worker. The Pages tests disconnect the server, simulate an interrupted update, open the standalone file and restore a backup.

### German texts

The switch at the top right changes the language of the whole app. [German texts](translation.md) explains how a course gets translated, where its texts are and what happens after a change of the English source. The build writes the German titles and course texts as separate files next to the English ones, so nobody loads a language they do not use. `src/lib/language.ts` holds the choice and the function `t` for words of the interface.

### Updating GitHub Pages

A Pages deployment replaces all files. The public Vite build ships all routes in the initial script and stylesheet. Each open tab keeps its own version until it needs a course text that the deployment has replaced. If a cached document points to a missing entry file, it retries once with a fresh URL and preserves the requested route.

During the transition, the [Pages test](../frontend/scripts/test-pages.mjs) also prepares the publication directory with assets from the last three split builds while those revisions are among the eight most recent commits. The [compatibility step](../frontend/scripts/prepare-pages.mjs) checks each entry filename against its published hash and tests the old documents against the new directory. Remove this step once the three revisions leave the window. An old tab that already failed to import a missing module may need one reload. Keep browser storage intact.
