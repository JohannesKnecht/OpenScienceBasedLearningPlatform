# Repository instructions

## Take over and hand over

[Current work](docs/current-work.md) is the to-do list of this project. Read it before you start. It says what is published, what is under way, what comes next and which decisions hold. The owner changes between coding agents, so all of them keep it by the same rules:

- **Keep main release-ready.** Only finished, verified work belongs on `main`. Keep intermediate states, experiments, incomplete translations and work in progress on feature branches. A green build alone cannot establish that the app is ready.
- **Preserve course choice.** Courses must be easy to find in the hamburger menu before and after the first lesson, as well as on the start page for new learners. Confirm that people can open the catalog, select a course and keep their selection after a reload in German and English, on a phone and on a desktop. Repair regressions before release.
- **Hand over on the branch.** Push stable checkpoints with the remaining steps to the feature branch. Update the published record on `main` when work is complete, including links to any continuing work on its own branch. Open a pull request for a complete change, verify the built app and merge only after every required check passes. Retain useful work when a pull request is superseded.

## The goal

Build the best learning app there has ever been. Pick anybody from the street. This person learns a little with the app every day, enjoys it and in the end can do what a university degree teaches. When speed, size, habit or cost pulls against learning success for everyone, learning success wins.

- **Start from nothing.** The learner reads everyday language. Beyond that only what earlier lessons of the app taught and practised counts as known. No school knowledge counts, neither a rule of calculation nor a symbol, a unit or the way to read a table.
- **One bit per lesson.** A lesson adds one new idea in small steps. If you need the word “and” to say what it teaches, make two lessons. More scaffolding means smaller steps and more practised groundwork, so that each lesson builds on what already sits in long-term memory. It never means more text on a screen.
- **Learn by doing.** The learner decides or works something out on every screen and then reads why. Help fades as soon as the learner succeeds alone.
- **Judge as the learner.** Every reviewer takes the part of an average adult who forgot school long ago, is tired after work, holds a phone and knows nothing but the earlier lessons. If this person stops, the lesson is at fault and not the person.
- **Research and challenge everything.** Look up what is known about learning whenever it helps. You may question every rule, format, published course and the app as a whole, this file included, if learners gain from it. Test the better idea in a small experiment, keep the result under `docs/studies/` and adopt the winner.
- **Name no company.** Never write the name of another learning provider or its product into this repository, neither as a model nor as a rival. That holds for prompts, commits and pull requests too.

## Teach before use, in every field

Walk each path from a beginner's starting point. Identify every operation, symbol and technical term needed by the first prompt, worked step, flashcard, exercise, solution, review and transfer task. Introduce it in plain language before asking learners to use it. A topic title, an unexplained mention or a definition on a different path cannot do that work. Teach on the spot, connect a real prerequisite or remove the dependency. Keep the flashcard about a single fact.

Register first explanations, aliases and relevant course scopes in `content/terminology.json`. Give every new or changed lesson a [term record](docs/term-extraction.md). Let one model run extract the terms and a separate run settle the unexplained ones with evidence from earlier lessons. Neither may assume prior knowledge. Repair every genuine gap and sample the terms settled by a note. Never add a lesson to `content/unrecorded-lessons.json` or silence findings by shrinking a scope. Check equations, code, diagrams, procedural skills and subject accuracy by hand. Recheck affected downstream courses whenever you move a lesson or remove an edge.

Set independent, observable learning outcomes before revising a course. Run the [same goal comparison](docs/topic-to-course.md#measure-a-revision) on the baseline and the draft. Inspect regressions individually, check blind solutions and validate any change in the method on a second discipline. Never feed an external course outline to an authoring tool.

## Build a course factory

The main goal is a factory that turns any subject into a course again and again with small steps, sound content and taught prerequisites. Invest in its commands, prompts and checks before you repair single lessons by hand. A fault that appears twice belongs into a prompt in `factory/prompts/` or a check in `python/osblp/course_run.py`.

Build and grow courses with [`course_run`](docs/course-run.md). It works backwards from exercises to a full plan, fixes one glossary, lets several authors write modules in parallel, has every task solved without the key and settles every term. Do not write courses outside of it unless you test a better way. Plan as many lessons as the exercises need. A full course usually holds 90 to 200 lessons, one new step each, grouped into modules of 4 to 8.

Experiment often. Compare methods on two subjects, let a judge score them without knowing the method and record the method, data, result and limits under `docs/studies/`. Update the prompt with the winner in the same pull request.

Outside material can measure the size and completeness of a plan. Keep it outside the repository and away from planners and authors, publish only totals and call it the private reference list. Never copy its wording, tasks, order or topic list, and never name its provider in the repository, a commit or a pull request.

## Keep both languages in step

The app speaks English and German. Write and check a course in English, then [translate it](docs/translation.md) with `course_translate`. Do this again after every change of a course and of the catalog. The large model translates and compares. German texts must be as easy to follow as the English ones. An entry with an outdated hash shows English again, so never edit a hash by hand. Write new words of the interface with `t()` and add the German text to `frontend/src/i18n/de.json`.

## Check coverage independently

Follow the [course factory guide](docs/lesson-evaluation.md). Before drafting, fix a scope of observable decisions and reserve a fresh challenge per decision. Keep private questions, solutions, learner data and outside benchmarks away from the writer. Compare the same outcomes across revisions. Preserve every demonstrated skill and inspect first failures, delayed review tasks, direct definition cards and transfer separately. A solved prompt can still require an unexplained idea. A course title or a high lesson count cannot close a missing outcome. Report remaining gaps.

The [course inventory](docs/lesson-evaluation.md#check-breadth-on-every-release) requires ten lessons as a first milestone for a new course. Use independent outcomes and novel tasks to decide where further teaching is needed. Treat reference sizes only as an editorial signal. Keep local comparison statistics out of generation inputs. Rebuild the tracked inventory and teaching coverage after every bank change. Preserve all released IDs and retire structural gaps as you fix them.

## Teach before demonstrating

Divide every lesson into [small ones](docs/course-run.md#small-lessons). A small lesson teaches one new thing on five to seven screens, and the learner acts on each of them. Never edit a tested screen by hand. For a lesson that has no small ones yet, the following rules hold.

Write the actual lesson first. Ask the learner to reason about a new example using two to five small moves with a reason for each move. Finish with an independent check. Every new study unit needs a [guided example](docs/content-model.md#guided-examples). Retire IDs from `content/compact-lessons.json` as you expand them. Never add a new lesson to that backlog. Confirm that the first explanation also covers the terms in the primer and intermediate steps. Read the lesson on a phone and try the delayed exercise with the example hidden.

## Learn from defects

For every confirmed error, reproduce it on a minimal example before fixing it. Keep a test that fails on the broken version and passes after the repair. Put reusable checks in the compiler or the audit. For task-specific reasoning, encode the omitted assumption and its counterexample in an assessment test. Check both false positives and false negatives. A changed answer key alone does not close an issue.

Follow the [parallel review protocol](docs/topic-to-course.md#split-the-work-and-repeat). Keep authoring, prerequisite review, blind solving and integration separate. Issue small versioned packets with `python -m osblp.review_packets`. Resolve differences, rerun the same goals and check a second subject before promoting a new rule.

## When unsure, try it

When the best approach is unclear, propose a small experiment instead of debating it further. Research the options, try several on the same sample and compare them against cases with a known answer. Let a language model review the results without knowing which option produced them. Leave the rules, CI and published courses unchanged during the trial. Record the method, data, result and limits under `docs/studies/`, recommend one option and adopt a clear winner in the next pull request. The [term extraction study](docs/studies/term-extraction/README.md) is an example.

## Development and publication

- Open pull requests against `main`. GitHub Actions checks every push. Only a checked push to `main` publishes the platform.
- Protect core learner journeys with real end-to-end browser tests against the production build (`npm --prefix frontend run test:e2e`); run them in Chromium and WebKit in CI. A change to selection, session navigation, lesson completion, flashcards or persistence needs a browser regression test that observes the user-facing result, not only a store or component test.
- After every Pages deployment, run the real learner journeys on the public URL in Chromium and WebKit and verify the deployed commit identity. Check cold mobile startup under a constrained network and CPU; never treat an old deployment or a local build as a successful live test.
- Keep the public app local-first and the Python tools separately usable. Authentication and synchronization belong to external hosts. Keep private lessons, credentials and learner data out of this repository.
- For a topic request, follow [the authoring workflow](docs/topic-to-course.md). Run `python -m osblp.course_studio brief` with the topic, audience and shared workspace. Use Wikipedia for discovery, verify claims in direct references and follow the [source guide](docs/source-guide.md). Research determines scope. Never copy a course or use its syllabus as a template.
- Organize courses around school or university subjects. Put tools, programming fundamentals and projects inside subject modules. Write the graph, examples, diagrams, lessons, assessment items and feedback independently.
- Assume nothing but reading everyday language at entry. Walk the first card and the first task from a blank account. Teach every other skill in the graph, counting and calculating included, and protect missing links with a regression test and `content/starting-points.json`. Check the first mention on the actual learner path.
- State entry assumptions and scope limits. Design transfer tasks, worked checks and a scoring rubric first. Trace required skills across courses. Follow [the lesson workflow](docs/curriculum-workflow.md) for definitions, guided predictions, unaided practice, daily cards, review, placement and written applications.
- Give each definition one self-contained recall question with a single scorable answer. Put examples and derivations in the lesson. Ask for a prediction before revealing each worked step. Keep stable IDs and terms when revising a card with the same meaning.
- For each public course, write two or more transfer tasks and a four-part final problem. Ask for a model, a derivation, a failure case and a generalization. Check each part independently. In `workspace.json`, reference existing course IDs from suitable first-semester fields. Separate suggested plans from required lesson edges.
- Follow [the quality guide](docs/course-quality.md). Check the first session as a beginner. Inspect changed paths with `--impact`. Run `python -m osblp.course_quality content/workspace.json --require-facts --strict --markdown`. Issue a blind packet and keep the author key separate. Never claim that passing tests or matching the author key establishes independent subject review.
- Extend a published course with [`course_extend`](docs/lesson-evaluation.md#extend-a-published-course). Give every new practice and review an answer check.
- Edit the source banks in `content/`. `npm --prefix frontend run content:generate` compiles them into `frontend/src/content/curriculum.json`. Git ignores this file, so commit only the banks. Follow [the technical README](docs/README.md) for setup and tests. Run `npm --prefix frontend run check`, `python -m unittest discover -s python` and `python -m unittest discover -s examples`.
