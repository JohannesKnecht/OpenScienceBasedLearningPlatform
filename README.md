# OpenScienceBasedLearningPlatform

An open-source learning platform that connects **knowledge graphs, mastery learning, active recall and spaced repetition**. The first courses cover Python programming and basic software development. The same approach can support any subject where new ideas build on earlier ones.

[Open OSBLP](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/) · [Study flashcards](https://johannesknecht.github.io/OpenScienceBasedLearningPlatform/#/learn/cards)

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

1. **Start with what you know.** An optional diagnostic can give you credit for the individual skills you answer correctly. The graph shows how those skills connect to later lessons.
2. **Choose an available lesson.** A lesson unlocks when all its required skills are marked as mastered. Independent branches can become available at the same time.
3. **Try to recall the idea.** Study a worked example, then answer short independent questions. Trying to explain why the denominator is the sum of the weights gives you a different check on your understanding than reading the formula again.
4. **Return after a delay.** Passing a review increases the interval before the next one. A missed review puts the skill back into learning and makes it due again. You can revisit a weak skill while keeping your progress elsewhere.

For example, a skill with a two-day starting interval comes up after two days, then four days after the first successful review, then six days after the second. The [prototype scheduler](frontend/src/lib/progress.ts) uses a simple rule based on successful reviews. A mastery label records an assessment result and can change with later evidence.

### What the research supports

- **Retrieval practice.** In [Roediger and Karpicke (2006)](https://pubmed.ncbi.nlm.nih.gov/16507066/), students who practiced recalling passages retained more on delayed tests than students who spent the same study period rereading them. This motivates asking learners to retrieve an idea before revisiting the explanation.
- **Distributed practice.** [Cepeda and colleagues (2006)](https://pubmed.ncbi.nlm.nih.gov/16719566/) reviewed experiments on spacing study sessions. The most useful gap depended in part on how long learners needed to remember the material. This motivates bringing earlier skills back across sessions.

These findings inform the design. The effectiveness of this particular graph, assessment format and review schedule still needs to be evaluated with learners.

### How authors can check a learning path

The [Python tools](python/) check for missing links, circular dependencies and selected terms or mathematical symbols used without a prerequisite. The optional English and German NLP tools flag vocabulary for review. Authors decide whether a term needs an earlier lesson, a local explanation or an explicit background assumption. Those authoring checks run before the platform is built.

## What you can learn

**Programming Basics** is a practical introduction to Python 3 for a first-time
programmer. It starts with reading short expressions and tracing code, then
covers conditionals, loops, strings, lists, dictionaries, functions, input
conversion, exceptions, imports, and reading text files. Finish by building
and checking a real [study-time log program](examples/task-log/). This is an
introductory course, not a survey of objects, libraries or deployment.

**Software Development Basics** adds reproducing a bug, checking functions,
testing boundaries, keeping regression tests, and making focused local Git
commits. Both paths use one global graph. Select a course to highlight its
nodes and the skills it depends on; related courses stay visible.

Learn opens with a short warm-up. Full lessons teach and show a worked example
before unaided practice. Two different correct answers in a row finish the
Knowledge Point, and later reviews appear on Learn itself. Everything through
the short app questions works in the browser without an account or editor.
To write and run the capstone, use Python 3 from a terminal; the project brief
gives test cases and a reference solution. App questions check specific
decisions, not a complete program you wrote elsewhere.

The Flashcards study mode is separate from lessons: recall an answer before
revealing it, then rate it for the next review. Translations, definitions and
theorems are supported, and card ratings do not count as lesson mastery.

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
