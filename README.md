# OpenScienceBasedLearningPlatform

An open-source learning platform that connects **knowledge graphs, mastery learning, active recall and spaced repetition**. The first courses cover computer science and the mathematical foundations of machine learning. The same approach can support any subject where new ideas build on earlier ones.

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

1. **Start with what you know.** A diagnostic can give you credit for skills you already have. The graph shows how those skills connect to later lessons.
2. **Choose an available lesson.** A lesson unlocks when all its required skills are marked as mastered. Independent branches can become available at the same time.
3. **Try to recall the idea.** Study a worked example, then answer a short question. Trying to explain why the denominator is the sum of the weights gives you a different check on your understanding than reading the formula again.
4. **Return after a delay.** Passing a review increases the interval before the next one. A missed review puts the skill back into learning and makes it due again. You can revisit a weak skill while keeping your progress elsewhere.

For example, a skill with a two-day starting interval comes up after two days, then four days after the first successful review, then six days after the second. The [prototype scheduler](frontend/AnkiAICardCreationFrontend/src/lib/progress.ts) uses a simple rule based on successful reviews. A mastery label records an assessment result and can change with later evidence.

### What the research supports

- **Retrieval practice.** In [Roediger and Karpicke (2006)](https://pubmed.ncbi.nlm.nih.gov/16507066/), students who practiced recalling passages retained more on delayed tests than students who spent the same study period rereading them. This motivates asking learners to retrieve an idea before revisiting the explanation.
- **Distributed practice.** [Cepeda and colleagues (2006)](https://pubmed.ncbi.nlm.nih.gov/16719566/) reviewed experiments on spacing study sessions. The most useful gap depended in part on how long learners needed to remember the material. This motivates bringing earlier skills back across sessions.

These findings inform the design. The effectiveness of this particular graph, assessment format and review schedule still needs to be evaluated with learners.

### How authors can check a learning path

The [Python tools](python/) check for missing links, circular dependencies and selected terms or mathematical symbols used without a prerequisite. The optional English and German NLP tools flag vocabulary for review. Authors decide whether a term needs an earlier lesson, a local explanation or an explicit background assumption. These tools run separately from the browser prototype.

## Frontend Deployments

- [Test](https://osblptest-frontend-service-y4beno3cra-uc.a.run.app)
- [QA](https://osblpqa-frontend-service-rkhhwqwstq-uc.a.run.app)
- [Dev](https://osblpdev-frontend-service-nwcnes23qq-uc.a.run.app)
- [Prod](https://osblpprod-frontend-service-sbpdiz3esa-uc.a.run.app)

<img alt="screenshot" src="img.png">

## Goal

The goal is to make it possible to build, inspect and improve learning paths across subjects.

The long-term goal is to support:

- a skill-based learning graph
- prerequisite-aware progression
- diagnostics, lesson checks, and reviews
- community-authored content through GitHub
- a content system centered around JSON
- local-first development now, with room for accounts and persistence later

## Current Status

The repository currently contains a local frontend prototype that already includes the core direction:

- a central JSON curriculum
- tracks, modules, lessons, skills, assessments, and reviews
- prerequisite-aware lesson unlocking
- local learner progress in the browser
- a diagnostic flow
- a review queue
- a simple `Learn` view and a full zoomable `Graph` view

The current content includes a Python-first CS1 course and a math-ready ML1 foundations course built on the central curriculum graph. The structure is designed so the curriculum can keep expanding through reviewed content contributions.

## Repository Structure

- `frontend/AnkiAICardCreationFrontend`: current frontend prototype
- `backend/AnkiAICardCreationToolboxBackend`: older backend from a previous project state
- `infrastructure`: Terraform for cloud resources
- `docs`: project documentation for the content model and contribution workflow

## Quick Start

### Run the frontend locally

```sh
cd frontend/AnkiAICardCreationFrontend
npm ci
npm run dev
```

Then open the local Vite URL shown in the terminal.

### Verify the frontend

```sh
cd frontend/AnkiAICardCreationFrontend
npm run build
npm run test:unit -- --run
```

## Frontend Architecture

### 1. Central JSON Curriculum

The curriculum currently lives in a single JSON file:

- `frontend/AnkiAICardCreationFrontend/src/content/curriculum.json`

This file drives:

- tracks
- courses/modules used internally by the graph
- skills
- lessons
- assessments
- reviews
- XP configuration

### 2. Curriculum Validation

The curriculum is validated at runtime.

Checks currently include:

- duplicate IDs
- broken references
- prerequisite cycles

Validation logic:

- `frontend/AnkiAICardCreationFrontend/src/content/validate.ts`

### 3. Learner Model

The prototype stores progress locally in the browser.

Stored state includes:

- XP
- streak
- current lesson context
- diagnostic completion
- skill state
- assessment history
- due reviews

Progress logic:

- `frontend/AnkiAICardCreationFrontend/src/lib/progress.ts`

### 4. Main UI

The UI is intentionally simple:

- `Learn`: the main daily workflow
- `Graph`: the full lesson graph with zoom and pan
- `Lesson`: lesson content and lesson check
- `Review`: due review flow

## Product Direction

The platform is being built around these core ideas:

1. open learning platform across subjects
2. prerequisite graph at the skill level
3. adaptive progression and review
4. content authored in JSON
5. community contribution through pull requests
6. future support for persistence, accounts, and moderation

## Content Model

The curriculum uses a document-style JSON structure.

Top-level entities:

- `tracks`
- `courses`
- `modules`
- `skills`
- `lessons`
- `assessments`
- `reviews`
- `xp`

Core idea:

- `skills` are the main learning unit
- `lessons` teach skills
- `assessments` check skills
- `reviews` reinforce skills over time
- `modules` and `courses` organize the graph internally

More details:

- `docs/content-model.md`

## Community Content

The long-term plan is for content to be extended through pull requests in the public repository.

The main idea is:

- content should not live in Vue components
- content should live in JSON
- contributors should primarily extend the curriculum, not the UI

Current contribution notes:

- use atomic skill IDs
- keep prerequisites at the skill level
- maintain valid references between lessons, assessments, and reviews

More details:

- `docs/contributing-content.md`

## Roadmap

### Phase 1

- central JSON curriculum
- simple prerequisite-aware learning interface
- local learner progress
- complete Python-first CS1 curriculum content
- ML1 foundations curriculum content

### Phase 2

- more assessment types
- improved review scheduling
- stronger recommendation logic
- CI validation for curriculum quality

### Phase 3

- authentication and persistent user accounts
- server-side storage
- tutor/teacher views
- moderation for community content

### Phase 4

- broader informatics curriculum
- potential expansion to additional domains later

## Backend

The backend is still present in the repository, but it is not required for the current local frontend prototype.

If you still want to run it:

```sh
cd backend/AnkiAICardCreationToolboxBackend
uv sync --frozen --all-extras
uv run fastapi dev src/ankiaicardcreationtoolboxbackend/main.py
```

## Infrastructure

Terraform files are in:

- `infrastructure/`

More information:

- `infrastructure/README.md`

## Summary

To run the project locally:

1. Open the frontend directory.
2. Run `npm ci`.
3. Run `npm run dev`.
4. Explore the `Learn`, `Graph`, `Lesson`, and `Review` flows.

The most important file right now is:

- `frontend/AnkiAICardCreationFrontend/src/content/curriculum.json`
