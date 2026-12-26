# OSBLP technical README

[How learning works](../README.md) · [Current work](current-work.md) · [Author a course](topic-to-course.md) · [Use OSBLP in another app](platform-core.md)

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
| [Browser workspace](../frontend/src/) | Start page, daily round, subjects, list of what a learner can do, map, lessons and assessments |
| [Skill symbols](../frontend/src/components/SkillSymbol.vue) | SVG paths keyed by lesson ID. New IDs use a book symbol until an illustration is available. |
| [Rounds](../frontend/src/lib/round.ts) and [dates](../frontend/src/lib/memory.ts) | Which questions and which lesson come now, and when a lesson comes back |
| [Flashcards](../frontend/src/lib/flashcardEngine.ts) and [progress](../frontend/src/lib/learningEngine.ts) | The cards of all courses, solved lessons, assessments and the plan of the learner |
| [Workspace manifest](../content/workspace.json) | Public course order, lesson banks, flashcards, written applications and challenges |
| [Compiler](../scripts/build-curriculum.py) | Builds `frontend/src/content/curriculum.json` from the source banks. Git ignores this file |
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

`content:generate` compiles the courses for the browser. `npm run dev` and `npm run build` do this on their own. Commit only the source banks, never the compiled file. It would soon exceed what GitHub accepts. CI compiles it anew and runs the strict audit with exact glossary matching. The [Python README](../python/README.md) covers standalone use.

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

- `npm run check` compiles and checks the courses, runs Oxlint and ESLint, type-checks, builds and runs the unit tests.
- The unit tests of the app run on a [sample](../frontend/src/__tests__/sample/curriculum.json) of the courses of December 2026 with shortened texts. So a new lesson cannot break them, and a test may rely on a course that it names. Only the tests in `frontend/src/content/__tests__` read the published courses.
- The browser suite uses the production build and a local Chrome executable. Set `CHROME_BIN` if yours is outside `/usr/bin/google-chrome`, for example `CHROME_BIN=/usr/bin/chromium npm run test:browser`.
- The E2E suite runs independently of the unit and broader browser suites against the compiled app, at its deployed subpath, in isolated phone and desktop browser profiles. It clicks course and program selection (including mixed selection, removal, reset and reload), starts real lessons, answers wrong and correct practice questions, goes through the questions of a round and advances the browser clock to a later study day. It does not seed storage or mock application logic. Both Chromium and WebKit must pass before publishing.
- The Pages suite clicks **Browse contents** for every course in desktop Chromium and mobile WebKit under the production subpath. It removes access to further scripts and styles after loading the catalog to simulate a deployment. It also checks a cached entry document and an interrupted download. Run this against a fresh production build before pushing.
- The consumer test installs the packed workspace into a temporary project and checks isolation between learners.
- [Dependabot](../.github/dependabot.yml) checks weekly for updates. The npm overrides for the test dependency `js-beautify` keep its transitive glob and editorconfig packages patched. Recheck them when upgrading the test tools.

## Progress, privacy and backups

The public app keeps progress in local storage on the current origin and browser profile. Clearing site data removes it. After the first lesson the app asks the browser to keep the data even when space runs out. Firefox would pass this question on to the learner, so the app does not ask there. No learner account or progress API is required. Each solved lesson keeps the date of its next question, the gap so far and its misses. The round of a day also belongs to the progress, so it goes on after a reload or a transfer. A study day ends at four in the morning on the clock of the device. In earlier versions each card had a date of its own. The app [joins them](../frontend/src/lib/olderProgress.ts) to one date per lesson when it opens, and older backups still work. The app remembers the days with learning. Days in a row take one entry, so the list stays short.

The response log of the assessments holds up to 2,000 recent answers. It stores outcomes and timing without the learner's free-text answers.

1. Open **Save my progress** in the menu. **Send myself a link** opens the share sheet of a phone, and the page shows the link with a QR code if it is short enough. The link leaves out the response log. **Save a file** has room for any history.
2. Open the link on the other device or choose the file there. A browser that knows no lesson yet takes the copy over at once. Any other one shows the number of lessons on both sides and asks before it adds the copy.
3. [Both records become one](../frontend/src/lib/mergeProgress.ts), and neither replaces the other. Every solved lesson counts, and the later answer about a lesson decides when its next question comes. The chosen courses, the present course and the open round come from the side that was used last. One or two first lessons on a new device are only a look, so the learner goes on with the course of the other side. The same copy can arrive as often as it likes. An unfinished screen stays on its device.

The [transfer format](../frontend/src/public/transfer.ts) puts compressed, unencrypted data in the URL fragment. Browsers omit that fragment from HTTP requests. Anyone with the file or link can read the data, including tools that sync browser history or clipboard contents. Prefer a file for larger histories.

## Reuse and publishing

The [integration contracts](platform-core.md) describe the workspace API, optional subject banks and storage adapters. Hosts own authentication, access control, synchronization and conflict handling. Use the [versioned distributions](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/releases) for a separate app. The public repository contains no private learners or course extensions.

[GitHub Actions](../.github/workflows/pages.yml) checks pushes and pull requests. After the checks pass on a push to `main`, Pages publishes the checked static build. A new workspace version also produces a GitHub prerelease with a Python wheel and npm archive. Existing release assets are left intact.

The OSBLP [mark](../frontend/src/assets/osblp.svg), [map](../frontend/src/components/JourneyArt.vue), [skill symbols](../frontend/src/components/SkillSymbol.vue) and [subject illustrations](../frontend/src/components/SubjectArt.vue) are project SVGs. Plus Jakarta Sans is self-hosted under the [SIL Open Font License](../frontend/public/Plus-Jakarta-Sans-LICENSE.txt). See the [third-party notices](../frontend/public/THIRD-PARTY-NOTICES.txt) and the bundled license report in `frontend/dist/licenses.md`.

### Keeping open tabs working across releases

### Offline access

The entry script holds the app and an index of the curriculum: titles, terms, prerequisites and IDs. That is enough for the study plan, the search and the graph. The texts of the courses are in separate files under `assets/content-*.json`, each with a few courses. The app fetches a file when a course needs it. If a deployment has replaced that file, the open tab loads the new app once and returns to the same place. `src/content/split.ts` makes the index, `scripts/content-build.ts` writes the files and `src/lib/contentLoader.ts` loads them. The titles of the lessons in university courses are in one further file, because the list of courses alone needs all of them. The list appears without waiting for this file. A search or an opened course outline waits for it and offers a new attempt after a failure. Add a field to the index only if a view needs it before a course is open. The browser test fails if the entry script exceeds 750 kB compressed.

The public build writes `offline.html` with the app, the index, fonts and license notices. **Save my progress → Download offline app** adds the texts of the learner's courses or of all courses and saves one self-contained file. Progress stays separate. Local file storage depends on the browser, so export a JSON backup before closing the file. The website can also transfer state via a link or QR code.

Only the public Pages app saves anything for offline use. `src/public/texts.ts` first stores the lesson titles and the text files of the courses in the study plan, of started courses and of the next step. The name of a text file changes with its content, so a deployment downloads only what changed. Then the app registers the service worker at its own project path. The worker checks `offline.html` against a build digest before replacing the previous cache. It uses the network first for the app homepage and falls back to the saved file on connection failure. Neither cache holds progress, user URLs or API responses. The reusable workspace package does not register a worker. The Pages tests disconnect the server, simulate an interrupted update, open the standalone file and restore a backup.

### German texts

The switch at the top right changes the language of the whole app. [German texts](translation.md) explains how a course gets translated, where its texts are and what happens after a change of the English source. The build writes the German titles and course texts as separate files next to the English ones, so nobody loads a language they do not use. `src/lib/language.ts` holds the choice and the function `t` for words of the interface.

### Updating GitHub Pages

A Pages deployment replaces all files. The public Vite build ships all routes in the initial script and stylesheet. Each open tab keeps its own version until it needs a course text that the deployment has replaced. If a cached document points to a missing entry file, it retries once with a fresh URL and preserves the requested route.

An old tab that already failed to import a missing module may need one reload. Keep browser storage intact.
