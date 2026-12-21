# How course data reaches the browser

Edit the [workspace manifest](../content/workspace.json) and its source banks. The [Python compiler](../python/osblp/curriculum.py) builds [curriculum.json](../frontend/src/content/curriculum.json). The `--learner` build includes authored flashcards in that document. It omits source and project links from lessons, cards and university modules. Keep verification details in the authoring banks for the quality checks.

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

## Equations and code

The browser ships with KaTeX and its fonts. Put short expressions inside single dollar signs, such as `$A(x)=x^2+x$`. Use double dollar signs for a separate line, such as `$$A(x)=\int_0^x f(t)\,dt$$`. JSON source strings need doubled backslashes. For an example, see the [Calculus I final problem](../content/challenges.json). Keep each step short enough for a phone, and explain what the symbols mean.

The [text renderer](../frontend/src/components/StudyText.vue) also recognizes common equations in plain text. Put source code in backticks to preserve literal symbols. Use explicit math for ambiguous expressions. Keep machine-graded answers in the form a learner types. A KaTeX rendering error falls back to text and should be fixed in the bank. Verify the browser view after changing notation.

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

The compiler places the full catalog in `tracks[0]` and each `fields[i]` in `tracks[i + 1]` with the tag `first-semester`. Courses retain their original `trackId`. The [field picker](../frontend/src/components/FieldPicker.vue) uses each plan’s `courseIds` to show the selected courses. Adding courses combines their prerequisite paths across the catalog. Shared skills keep the same progress.

## Short university modules

The optional `programs` mapping associates a field ID with one JSON bank, such as [electrical engineering](../content/programs/ee.json). The compiler adds `fieldId` to each record and collects them in `degreeModules`. The original record remains a closing case. The public catalog requires a teaching sequence for every record, including the later study stages.

1. Give the module a unique `id`, a descriptive `title` and an integer `semester`. Use 2–10, or up to 12 in medicine. In `field-school`, 0–12 denotes grades from kindergarten through grade 12. Kindergarten alone has no prior course. List at least one foundation course or earlier module from the same field in `requires`. Foundation courses may come from any field.
2. Check the facts against the article in `source`. Write an original `lesson` that states assumptions, explains the model and works a small example. Use a new situation for `task` and verify the reasoning in `solution` independently.
3. In `cards`, provide at least four distinct question and answer pairs. Ask about one fact in at most 24 words. Keep the answer to 18 words or fewer. Keep the order stable when editing. The position in the array determines each schedule ID, starting with `module:<id>:1`.
4. Run the [quality checks](course-quality.md). The optional language pass compares complete module questions, explanations, tasks and solutions after lemmatization. Register exact teaching passages in `terminology.json`. The point-of-use check follows prerequisites through the full program, including closing cases, delayed tasks and transfer problems.

The session prioritizes earlier modules within a selection. Learners can enter an advanced topic directly. A completed self-check counts as an answer in the activity chart. It updates neither skill mastery nor XP. Its four cards continue on their own schedules. Removing a module stops new introductions from it while preserving due reviews.

### Teaching sequences

The manifest's `bachelor` field maps each field of study to a course bank. This historical key covers all stages, including graduate study and the school track. A record gives the title, outcome and ordered `units`. Keep the unit ID stable. Each learner gets the full set of new cards (`unit:<module>:<unit>:<position>`), one worked example and a separate typed problem. The answer list contains short plain-text forms. Use KaTeX for mathematics in prompts and solutions. Reordering lessons preserves their IDs and schedules.

The optional `reviewProblems` bank supplies an alternative problem with a task, accepted answers and solution, keyed by `<module>:<unit>`. Without one, the same task returns without its example. Each `programExams` file maps a module to worked applications and a final problem. Its targets are local lesson IDs. These are open practice problems with self-checks. The [authoring guide](course-quality.md#check-each-first-use) explains the separate terminology policy.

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
