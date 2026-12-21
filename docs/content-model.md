# How course data reaches the browser

Edit the [workspace manifest](../content/workspace.json) and its source banks. The [Python compiler](../python/osblp/curriculum.py) builds [curriculum.json](../frontend/src/content/curriculum.json). The browser reads that document and loads the authored flashcards separately.

## Source files

The manifest uses numeric `schemaVersion: 1`. The top-level `track` describes the full catalog. Write each course once in `courses`, in prerequisite order. Each course lists its `modules`, each with a `file` pointing to an array of lessons. Resolve paths relative to the manifest and keep them inside its directory.

| Source | What to write |
| --- | --- |
| [Lesson bank](../content/foundations.json) | One skill per lesson. Give it a stable `id`, a title, an objective, a source and the IDs of its direct `prerequisites`. Put prerequisites first, even across courses. |
| [Warm-up](../content/warmup.json) | The optional manifest field `warmup` pairs a `skillId` with a question file. |
| [Cards](../content/flashcards.json) | A separate bank of rules, definitions and translations. The public file uses `schemaVersion: "1.0"` and a `cards` array. A card can require skills or other cards. |
| [Applications](../content/application.json) | One short written task per skill ID with a prompt, accepted answers and an explanation. |
| [Challenges](../content/challenges.json) | Each course declares entry knowledge, a glossary path and tasks that combine skills. Each task maps target skills to prerequisites that must be reachable. |

Follow the [lesson workflow](curriculum-workflow.md) for worked examples, guided predictions and questions. Each public definition has a `term`, a standalone `meaning` and a unique `question` testing one fact. The card displays `answer` if supplied and `meaning` otherwise. Keep the lesson ID and term stable when revising the same concept.

## First-semester plans

The optional `fields` array groups existing courses into suggested plans. Each entry needs an ID distinct from the main track and other fields, a title, a description and a nonempty ordered list of existing course IDs. A course can appear once per plan and in many plans. The public tests require every course to appear in at least one plan.

```json
{
  "id": "field-chem",
  "title": "Chemistry",
  "description": "Relate particles to measured quantities and account for uncertainty.",
  "courseIds": ["chemistry", "measurement"]
}
```

The compiler places the full catalog in `tracks[0]` and each `fields[i]` in `tracks[i + 1]` with the tag `first-semester`. Courses retain their original `trackId`. The [semester picker](../frontend/src/components/SemesterPicker.vue) uses each plan’s `courseIds` to show the selected courses. Setting a semester goal includes their prerequisite lessons across the catalog. Shared skills keep the same progress.

## Compiled document

The compiler emits `schemaVersion: "1.1"`. See [the TypeScript types](../frontend/src/content/model.ts) for the full contract.

- The compiler gives each lesson and its skill the same ID. Both receive `prerequisiteSkillIds`. For example, `em-cap` requires `em-voltage` and `em-current`. The graph draws arrows from these prerequisites to `em-cap`.
- A lesson contains sections, a worked example with optional `trace` frames and an `assessmentId`. Practice becomes a `lesson-check`. The compiler rotates answer options and collects the diagnostic questions into a shared placement assessment.
- Each skill has a review record with an initial interval of two days. Its `review` assessment contains the review question and, when supplied, a separate `application` of type `text`.
- A course challenge retains its `title` and `task`. Its `targets` become an array of skill IDs after the compiler verifies the required paths. A short challenge supplies at least two worked `checks`. The final problem comes last and supplies `parts` instead, each with a distinct `prompt` and worked `solution`. The compiler adds `checks: []` to the final in browser JSON. The shared compiler accepts three or more parts. [Public course tests](../python/test_course_quality.py) require at least four.
- The [public deck](../frontend/src/lib/flashcards.ts) combines the authored bank with cards generated from lesson definitions. The generated ID is `definition:<lesson-id>:<term>`. Review dates and progress live in the learner’s storage.

## Validation

The [browser validator](../frontend/src/content/validate.ts) checks IDs, references and prerequisite cycles. The public [course audit](course-quality.md) also checks recall prompts, terminology and whether skills lead to transfer tasks. An [external workspace](platform-core.md) can omit the public extensions.

After editing the sources, [regenerate and test](README.md#build-and-check-a-course). Commit the generated curriculum alongside its source changes.
