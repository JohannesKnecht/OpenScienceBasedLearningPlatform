# Write a lesson

Start with a [course brief](topic-to-course.md) and a task the learner must eventually solve. Edit the banks named by [content/workspace.json](../content/workspace.json). The generated frontend curriculum is a build output.

## Start with the first unfamiliar action

Walk through the first minute as a beginner. In computer science the learner runs a lamp command before reading Python. Later lessons introduce input and output, display a result, give a number a name and update it. If the first activity assumes a second unfamiliar operation, teach that operation first.

Write one assessable skill per lesson. Keep a stable lowercase `id` when preserving the same skill and add a compact `shortTitle` for the graph where helpful. List only the direct `prerequisites` and place them earlier in the workspace, including prerequisites from other subjects. Use the existing lesson ID for a shared skill. Check each edge against a specific operation in the example or an exercise.

## Build the lesson bank

Use [the first programming lessons](../content/foundations.json) and [the mathematics bank](../content/engineering/math.json) as format examples.

| Field | What the learner needs |
| --- | --- |
| `objective` | One observable action and a condition for success. |
| `source` | A checked reference with a label and HTTPS URL. Write original teaching material. |
| `definitions` | Write `term`, `meaning` and one recall `question` per definition in teaching order. Define notation and units before use. |
| `introduction`, `explanation` | A concrete problem, why the method works, its assumptions and where it fails. |
| `example` | A fresh prompt and a complete solution broken into steps. Ask for a prediction at each step. |
| `practice` | At least three distinct problems. Change the direction, representation or boundary case. |
| `review`, `diagnostic` | Separate questions that can be answered without showing a rule or worked example first. |

For a public lesson include one `example.trace` frame per `example.steps` entry. Each frame gives an instruction and asks for a prediction before revealing the reasoning. Make the alternative a plausible mistake.

```json
{
  "instruction": "Add the equations x + y = 8 and x − y = 4",
  "label": "Equation after cancellation",
  "result": "2x = 12",
  "alternative": "2x = 4"
}
```

In each multiple-choice item, write a self-contained `prompt`, three neutral `choices` with the correct option first in the source, and an `explanation` that works through the actual problem. The compiler rotates the options by item position. Avoid hints based on position. Two consecutive correct answers to different practice questions complete a lesson. Guided predictions and the initial warm-up award no mastery.

## Write for later recall

The app builds a preview card from each public definition. Write the `meaning` so it defines the term on its own in the lesson. Ask for one fact in `question`. When the meaning already answers it in a few words, omit `answer`. When the question asks for just part of the definition or its use in a specific context, supply a shorter `answer`.

```json
{
  "term": "Stroke volume",
  "meaning": "The volume of blood one ventricle ejects in one beat.",
  "question": "What quantity describes the blood ejected by one ventricle per beat?",
  "answer": "Stroke volume."
}
```

Use a unique question of at most 24 words ending in a single question mark. The displayed answer must express one fact in at most 18 words. Move examples, proofs and qualifications that need more space into the explanation. Keep any condition essential to the answer in the question. Check that a beginner can understand the first card before reading the lesson.

Keep the lesson ID and term stable to preserve the browser schedule. The [public audit](../python/osblp/course_quality.py) compares prompts across lessons and the separate card bank. For other forms of retrieval, use the following files.

- **Rules.** Add a focused theorem card to [flashcards.json](../content/flashcards.json) for each important assertion. Give it a stable ID, prerequisites, source and concise answer. State the conditions in the question. Ask what holds, when it holds or where it breaks.
- **Written application.** Map each skill ID in [application.json](../content/application.json) to a fresh `prompt`, a list of `acceptedAnswers` and a worked `explanation`. Require a short answer without options. Give units and any rounding convention in the prompt. Write accepted answers as single-line strings and test plausible alternatives. The manifest field is `applications`.

The first delayed skill check uses the review question. A success switches the next check to the written task, then the two alternate. A retry stays on the same item. The recall panel separates guided predictions, practice, delayed review and independent application. Its first-attempt measures exclude quick retries and opened prediction hints. See [progress and backups](README.md#progress-privacy-and-backups) for the exact rules.

## Check transfer and publish

Add a course entry in [challenges.json](../content/challenges.json) with `entry`, `glossary` and a `challenges` array. Use each `task` to pose an unfamiliar problem. Give it a distinct `title` and a `targets` object mapping each assessed skill to the prerequisites that must still be reachable. For example, `{"em-storage": ["em-cap", "em-coil"]}` checks that the stored-energy task still builds on both components.

- For each short challenge, include at least two worked steps in `checks`.
- End the public course with one multipart final problem. Omit `checks` from this source record. Give `parts` at least four entries of the form `{"prompt": "…", "solution": "…"}`. Each prompt should ask a distinct question with a separately checkable answer. Show the reasoning in each solution. Finish with a change of assumption, a counterexample or a justified decision.

In **Courses → Final problem**, a learner can reveal each solution and check their reasoning. This self-assessment resets on close. For a larger assignment, add a `project` link, a reproducible specification, tests and a scoring rubric. Assess project work separately from quiz mastery.

Run the [quality checks](course-quality.md) and [build and test commands](README.md#build-and-check-a-course). Commit the source banks. The compiled curriculum stays out of Git. Keep drafts, reviewer submissions, private content and learner data outside public assets.
