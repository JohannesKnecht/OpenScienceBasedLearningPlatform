# How course data reaches the browser

Edit the [workspace manifest](../content/workspace.json) and its source banks. The [Python compiler](../python/osblp/curriculum.py) builds `frontend/src/content/curriculum.json`, which Git ignores. The `--learner` build includes authored flashcards in that document. It omits source and project links from lessons, cards and university modules. Keep verification details in the authoring banks for the quality checks.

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

The [text renderer](../frontend/src/components/StudyText.vue) also recognizes common equations in plain text. Put source code in backticks to preserve literal symbols. A program of several lines stands between two lines of three backticks. It keeps its indentation and scrolls sideways if it is too wide, so use at most 48 characters per line. Use explicit math for ambiguous expressions. Keep machine-graded answers in the form a learner types. A KaTeX rendering error falls back to text and should be fixed in the bank. Verify the browser view after changing notation.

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

The public catalog uses one card and one set of actions for every course. Fields can assign each shared course a suggested term with a `semesters` object keyed by course ID. This is a property of the plan. The same course can appear in different terms across programs without fragmenting progress. The compiler checks that the assignment covers the group, that the first semester exists and that every required course appears in a prior term. School grades keep their own labels. The historical `first-semester` tag is used to find study programs in older workspaces.

## Courses in a study program

The optional `programs` mapping associates a field ID with one JSON bank, such as [electrical engineering](../content/programs/ee.json). The compiler adds `fieldId` to each record and collects them in `degreeModules`. The original record remains a closing case. The public catalog requires a teaching sequence for every record, including the later study stages.

1. Give the module a unique `id`, a descriptive `title` and an integer `semester`. Use 2–10, or up to 12 in medicine. In `field-school`, 0–12 denotes grades from kindergarten through grade 12. Kindergarten alone has no prior course. List at least one foundation course or earlier module from the same field in `requires`. Foundation courses may come from any field.
2. Check the facts against the article in `source`. Write an original `lesson` that states assumptions, explains the model and works a small example. Use a new situation for `task` and verify the reasoning in `solution` independently.
3. In `cards`, provide at least four distinct question and answer pairs. Ask about one fact in at most 24 words. Keep the answer to 18 words or fewer. Keep the order stable when editing. The position in the array determines each schedule ID, starting with `module:<id>:1`.
4. Run the [quality checks](course-quality.md). Give the lesson a [term record](term-extraction.md). Register exact teaching passages in `terminology.json`. The point-of-use check follows prerequisites through the full program, including closing cases, delayed tasks and transfer problems.

The rounds take turns between the modules of a selection. A module waits until the selected modules that it builds on are finished. Learners can enter an advanced topic directly. A completed self-check gets a date like a solved lesson, and its cards take turns as questions on later days. It does not change the mastery of a skill. A module that leaves the plan brings no new lessons, and the questions about its finished lessons go on.

### Teaching sequences

The manifest's `bachelor` field maps each field of study to a course bank. This historical key covers all stages, including graduate study and the school track. A record gives the title, outcome and ordered `units`. A long course adds `sections`, a list of `{"title": "...", "from": "unit-id"}` in lesson order. Each section groups the lessons up to the next one, and the first starts at the first lesson. Keep the unit ID stable. Each learner gets the lesson and a separate typed problem. On later days the review and the cards (`unit:<module>:<unit>:<position>`) take turns. The answer list contains short plain-text forms. Use KaTeX for mathematics in prompts and solutions. Reordering lessons preserves their IDs and schedules.

### Guided examples

Write `lesson` as a standalone explanation. Give the learner the principle, assumptions and a mental picture before solving a particular problem. New study units also include a `tutorial` object. Here is a small example for a lesson on averages.

```json
{
  "primer": "A litre measures volume. A flow rate in litres per minute tells us how much water passes in a minute.",
  "insight": "Imagine collecting all the water in a tank and pouring it out evenly over the same time. That steady rate is the average, even if the tap stopped for a while.",
  "prompt": "A tap delivers 12 litres in the first two minutes and nothing for one more minute. What is its average rate over the whole interval?",
  "steps": [
    ["Count 2 + 1 = 3 minutes.", "The question includes the pause. The clock kept running while the tap was closed."],
    ["Divide 12 litres by 3 minutes to get 4 litres per minute.", "Dividing shares all the water equally across those three minutes."]
  ],
  "check": "At 4 litres per minute for 3 minutes the tank gains 12 litres. Using only the two active minutes would predict 18 litres over three minutes."
}
```

The optional `primer` appears before the main explanation. The insight and worked example come after it. Use two to five pairs of action and reason, followed by an independent check. Keep the exercise and delayed problem distinct. The browser hides all teaching material during the scheduled attempt. Browse mode shows the reasoning immediately.

`content/compact-lessons.json` lists older public units that still need this work. Remove an ID when expanding that lesson. The build catches an omitted tutorial on a new unit, an accidental removal of a finished example and a stale entry. External workspaces can continue to load older units.

The optional `reviewProblems` bank supplies an alternative problem with a task, accepted answers and solution, keyed by `<module>:<unit>`. Without one, the same task returns without its example. Each `programExams` file maps a module to worked applications and a final problem. Its targets are local lesson IDs. These are open practice problems with self-checks. The [authoring guide](course-quality.md#check-each-first-use) explains the separate terminology policy.

### Small lessons

A lesson can have a row of small lessons in front of it. The manifest's `steps` field maps a course to their bank, for example `steps/computer-science.json`. The bank has one entry for each divided lesson of the course.

```json
{"program": {"steps": [
    {"id": "one-instruction", "title": "One button, one action", "can": "Pick the instruction that makes a machine do one action.",
     "teaches": {"instruction": "Something that tells a machine to do one action is called an instruction."}, "words": {},
     "screens": [{"text": "...", "figure": {"kind": "cells", "rows": []}, "ask": "...?", "choices": [["right", "reason"], ["other", "what was mixed up"]]}],
     "lesson": "The idea to keep.", "task": "...", "answers": ["..."], "solution": "...", "reviews": [], "cards": [], "checked": "..."}
  ], "can": "...", "teaches": {}, "words": {}, "screens": [], "reviews": [], "checked": "..."}}
```

The second part of the entry holds the screens for the lesson itself. Its title, task and cards stay in the bank of the course. `lesson` there keeps one or two sentences to remember, and the long explanation goes. A small lesson has the key `course:lesson/step`. `teaches` names each new word with the sentence on a screen that explains it, and the [term records](term-extraction.md) point to these sentences.

The [factory](course-run.md#small-lessons) writes these banks. `checked` is a digest of everything that a learner sees. If somebody changes a text afterwards, the build stops until the lesson was tested again. The compiled curriculum holds only the titles and what each small lesson teaches. The app adds the screens in files of their own.

Each screen, `task` and review has one kind of question:

| Field | What the learner does | Beside it |
| --- | --- | --- |
| `choices` | chooses an answer. The right one stands first, and the app mixes them | a reason for each choice |
| `answers` | types a number, a sign or one word | |
| `build` | puts tiles into a line, such as a formula or a program | `as`, `spare` tiles with a reply, other right orders in `also` |
| `fill` | completes a table, one box after the other | `from` with tiles to choose from |
| `tap` | taps one part of the figure, or with a list all parts that fit | `from` with the parts that can be tapped |
| `switch` | turns the boxes of a figure on until the result fits | |
| `place` | moves a mark on a line or in a plot | |
| `order` | brings steps into their order | `spare` |
| `pairs` | joins what belongs together | |

`why` and `solution` show the way line by line. After a wrong answer the app shows their first line, after the second one also the next line and a button for the whole way. `replies` holds an answer to a typical mistake, which then comes first. A card has a question and an answer. If nobody could type the answer without a doubt about its form, two wrong answers follow, and the app lets the learner choose. So the learner judges nothing alone. The cards of the published lesson at the end of a row follow the same rule. A definition and a card in the card bank name their wrong answers in `wrong`.

The page `/play/course/lesson/step` fills the phone with one small lesson. A screen opens when the learner has solved the one before. After the last screen comes the problem without help, and only this problem counts as progress. The first try decides when it returns. After that the learner may still repair the answer or see the way. A learner who knows a topic can solve the problem of its last lesson and skip the row. The browser keeps the current screen for a week, so nobody has to finish a lesson in one go.

`node frontend/scripts/check-figures.ts FILE...` draws each figure as the app does. It reports labels that cover each other, leave the picture or do not fit into their box. In a graph it also reports a line that runs through a box. It draws each formula too and reports the ones that a learner would see as source code. `npm run check` runs it over all banks. The course factory does this for each finished course as well and sends such a place back to the author.

## Compiled document

The compiler emits `schemaVersion: "1.1"`. See [the TypeScript types](../frontend/src/content/model.ts) for the full contract.

- The compiler gives each lesson and its skill the same ID. Both receive `prerequisiteSkillIds`. For example, `em-cap` requires `em-voltage` and `em-current`. The graph draws arrows from these prerequisites to `em-cap`.
- A lesson contains sections, a worked example with optional `trace` frames and an `assessmentId`. Practice becomes a `lesson-check`. The compiler rotates answer options and collects the diagnostic questions into a shared placement assessment.
- The `review` assessment of each skill supplies questions for later days. It contains the review question and, when supplied, a separate `application` of type `text`.
- A course challenge retains its `title` and `task`. Its `targets` become an array of skill IDs after the compiler verifies the required paths. A short challenge supplies at least two worked `checks`. The final problem comes last and supplies `parts` instead, each with a distinct `prompt` and worked `solution`. The compiler adds `checks: []` to the final in browser JSON. The shared compiler accepts three or more parts. [Public course tests](../python/test_course_quality.py) require at least four.
- The [public deck](../frontend/src/lib/flashcards.ts) combines the authored bank with cards generated from lesson definitions. The generated ID is `definition:<lesson-id>:<term>`. Review dates and progress live in the learner’s storage.

## Validation

The [browser validator](../frontend/src/content/validate.ts) checks IDs, references and prerequisite cycles. The public [course audit](course-quality.md) also checks recall prompts, terminology and whether skills lead to transfer tasks. An [external workspace](platform-core.md) can omit the public extensions.

After editing the sources, [regenerate and test](README.md#build-and-check-a-course).
