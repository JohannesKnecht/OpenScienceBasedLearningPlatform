# OpenScienceBasedLearningPlatform

A reusable learning platform that connects **knowledge graphs, mastery learning, active recall and spaced repetition**. Courses cover programming, computer science, mathematics, physics and electrical engineering. The same approach can support any subject where new ideas build on earlier ones.

[Open OSBLP](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/) · [Integrate OSBLP](docs/platform-core.md)

## Back up or move progress

Open **Local · Backup**. Download the JSON file and open it on another device, or create a private transfer link. A short link also gets a QR code. Scan it with the receiving device. Check the date, XP and card count before replacing local progress. Download the receiving device’s old state first if you need to keep it. Close other learning tabs before restoring.

Backups include goals, assessment progress, recent practice history and card schedules. An unfinished screen is temporary. Transfers are manual snapshots with no automatic merging. The link carries compressed, unencrypted data in the URL fragment. The fragment stays out of HTTP requests. Anyone with the link can read it, including tools that sync browser history or clipboard data. Prefer the file for large histories.

## Dependency checks

Use Node 24 and run `npm ci && npm audit && npm run check` in frontend. From the repository root run `uv sync --locked --project python` and `uv audit --locked --project python`. The optional NLP research environment is separate. Dependabot checks for updates weekly. The test-only js-beautify overrides keep its glob and editorconfig dependencies patched.

## Build a course from a topic

Use the [course authoring guide](docs/topic-to-course.md) to turn a topic into a research brief, prerequisite graph, original lessons, retrieval tasks and a graded project. The Python tools support Wikipedia discovery, terminology checks and blind answer review. Learners need only a browser. Progress stays on their device.

Explore the English first-year pilot in [Learn](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/learn). Select **Electrical Engineering I → Set goal** to include its prerequisites. Engineering Mathematics, Physics I and Physics II are also available separately.

[Sensor simulation](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/lab/electrical-engineering) · [Problem sheets and scoring](examples/engineering/README.md) · [Lesson sources](content/engineering)

## Why this helps you learn

Two questions guide the design. **What am I ready to learn next?** And **what can I still remember weeks later?** The knowledge graph helps answer the first. Short assessments and scheduled reviews help answer the second.

### Find the missing prerequisite

Imagine learning to calculate a weighted average. You understand how to multiply each value by its weight, yet the final division feels arbitrary. The missing idea may be how a fraction expresses a share of a whole. A graph makes that connection visible.

```mermaid
graph LR
    A[Fractions] --> B[Weights as shares]
    B --> D[Weighted average]
    C[Multiplication] --> D
    E[Addition] --> D
```

In this illustrative graph, each arrow points from a prerequisite to a skill that uses it. If addition and multiplication are already familiar, you can focus on the branch that explains the denominator. Dividing by the sum of the weights turns each weight into its share of the total.

### How a study session works

1. **Pick a topic, then start.** The Graph view lets a learner choose a goal, not an exercise format.
2. **Follow one sequence.** Clear all due cards across courses, oldest first. Then introduce one eligible card from the current goal per local calendar day. The first rating uses the daily slot across sessions and goals in this browser. Skill reviews follow. Daily recall does not consume any of the five regular learning steps.
3. **Learn and recall.** Lessons introduce a Knowledge Point, show a worked example, and check independent application. For vocabulary, definitions and theorems, recall a short answer before revealing and rating it.
4. **Return after a delay.** Skill reviews and cards are scheduled separately under the hood. A card rating never counts as lesson mastery.

The [card scheduler](frontend/src/lib/flashcardEngine.ts) uses [FSRS](https://github.com/open-spaced-repetition/ts-fsrs). Choose Again for a miss, Hard for difficult but successful recall, Good for normal recall or Easy for effortless recall. Each button previews the interval. Existing due dates remain valid until the next rating initializes FSRS memory. A mastery label records assessment evidence and can change with later evidence.

**Recall and application** on Learn separates guided predictions, practice, delayed checks and short written applications. The public app keeps up to 2,000 response records in this browser without storing free-text answers. Skills alternate between a review question and a delayed problem with no answer choices. Use the project rubrics to assess reasoning beyond short answers.

### What the research supports

- **Retrieval practice.** In [Roediger and Karpicke (2006)](https://pubmed.ncbi.nlm.nih.gov/16507066/), students who practiced recalling passages retained more on delayed tests than students who spent the same study period rereading them. This motivates asking learners to retrieve an idea before revisiting the explanation.
- **Distributed practice.** [Cepeda and colleagues (2006)](https://pubmed.ncbi.nlm.nih.gov/16719566/) reviewed experiments on spacing study sessions. The most useful gap depended in part on how long learners needed to remember the material. This motivates bringing earlier skills back across sessions.

These findings inform the design. The effectiveness of this particular graph, assessment format and review schedule still needs to be evaluated with learners.

### How authors can check a learning path

The [Python tools](python/) check for missing links, circular dependencies and selected terms or mathematical symbols used without a prerequisite. The optional English and German NLP tools flag vocabulary for review. Authors decide whether a term needs an earlier lesson, a local explanation or an explicit background assumption. Those authoring checks run before the platform is built.

**Start from a topic.** The [course authoring pipeline](docs/topic-to-course.md) starts with a broad field. Wikipedia leads to references for factual checks; that research determines the scope. OSBLP authors create the learning graph and teaching materials independently, then check the draft with local NLP. See the electrical engineering pilot for a testable example.

## What you can learn

**[Introduction to Computer Science](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/graph?course=computer-science)** starts with [Python programming](docs/programming-basics.md) and a [study-time log](examples/task-log/). The next modules cover representation, logic, proofs, running time, search, queues, graph traversal, debugging, testing and Git. Apply these skills in the [campus transit lab](examples/transit/README.md).

Select **Start Learning Session** and follow the next activity. Full lessons teach and show
a worked example before unaided practice. Two different correct answers in a row finish the
Knowledge Point. Definitions can preview the next lesson. Rule cards follow mastery. No account or editor is needed for the app exercises. To write and run the capstone, use
Python 3 from a terminal; the project brief gives test cases and a reference solution.

Progress is saved in this browser. Public lessons are original and link to
background references; no private course content is included.

## Put your own learning app on OSBLP

Public courses and browser storage are defaults, not restrictions. OSBLP owns
the prerequisite, authoring, course and flashcard logic. Private deployments
can supply more content, an account-scoped store or an Anki adapter without
copying private data into this repo. See the [integration contracts](docs/platform-core.md).

## Repository map

| Path | Purpose |
| --- | --- |
| [`frontend/`](frontend/) | Browser platform: lessons, skill graph, assessment and local progress |
| [`python/`](python/) | Standalone prerequisite audits and learning-content utilities |
| [`content/`](content/) | Authored courses, definitions, examples and question banks |
| [`scripts/build-curriculum.py`](scripts/build-curriculum.py) | Validates and compiles the authored courses |
| [`docs/`](docs/) | Content schema and curriculum workflow |

## Run locally

Use Node.js 24 and Python 3.12:

```sh
cd frontend
npm ci
npm run dev
```

Run `npm run check` in `frontend/` to check the generated curriculum, type-check, build and run the frontend tests. To regenerate the curriculum after edits, run `npm run content:generate`.

The compiled curriculum lives at `frontend/src/content/curriculum.json`. To edit it, start from the banks in `content/` and see the [curriculum workflow](docs/curriculum-workflow.md).

## Reuse the Python tools

```sh
python -m pip install ./python
python -m unittest discover -s python
```

The [Python core](python/) owns prerequisite validation, authoring checks and Anki note rendering. Its consumers supply their own content and storage.

## Publishing

GitHub Actions checks pushes and pull requests. A successful push to `main` builds and publishes the checked static frontend to GitHub Pages. No separate deployment branches, backend, or infrastructure services are required.
