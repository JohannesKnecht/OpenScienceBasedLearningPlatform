# Curriculum authoring

The sources are the public, original lesson banks in [content/](../content/).
Do not edit the generated frontend JSON by hand. Keep each Knowledge Point
small enough to explain and practice on a phone.

- State a concrete objective. Define new terms and notation before relying on
  them. Use a short introduction, an explanation of the procedure and one
  example solved step by step.
- Provide at least three independent application items. Each has a
  self-contained prompt, three neutral choices with one best answer, and
  feedback that works through the actual question. Start practice with the
  explanation closed. Two consecutive correct answers to different items
  complete the Knowledge Point; the initial warm-up is not evidence.
- Author separate, retrieval-first review and placement items. Do not reveal
  the rule, the answer or the worked example before the question. Due
  reviews are scheduled inside the guided session.
- Use prerequisite edges for skills genuinely needed to solve the task. Do
  not add a direct edge where an indirect path already enforces it. The
  courses are views of one graph; shared prerequisite nodes are not copied.
  Use an optional `shortTitle` for a recognizable mobile label without losing
  the full learning objective. A preceding topic is not automatically a
  prerequisite: check that its skill is actually used in the worked example,
  a practice item or the required implementation.
- A `project` link points to an original implementation assignment rather
  than a second multiple-choice check. Provide a concrete spec, tests that
  distinguish correct and incorrect behavior, and an independently reviewable
  solution. Local lab completion is not inferred from in-app quiz mastery.
- Teach from original examples and link to background sources. Inspect
  published examples, exact choices, explanations and prerequisites together
  before treating them as suitable. Automated checks catch structural defects;
  they do not audit pedagogy or certify readiness for a formal course.

Run `npm run content:generate` and `npm run check` in `frontend/`. Run
`python -m unittest discover -s examples` for the capstone. Commit authored
banks, the matching generated curriculum, and code together. Only public
original material belongs here; private lessons and learner data remain separate.

## Daily recall

The public app builds a preview card for each definition with a lesson source.
Use one precise term per entry. Keep the lesson ID and term stable across edits
to retain the browser schedule. For each important assertion add a theorem
card to `content/flashcards.json` with a stable ID, one focused question,
a concise answer, a checked source and the required skill IDs. State assumptions
in the question. Ask what holds, when it holds or where it breaks. Avoid giving
away the answer in the prompt. Check the first card before publishing a course.

## Starting from zero

Identify the first unfamiliar action, demonstrate it and ask for one prediction.
In the first computer science session a lamp responds to a command before a
learner has to read any Python. The next steps distinguish input and output,
display a result, give a number a name and finally update it. Keep a stable
lesson ID when preserving an existing assessed skill.

For an interactive example, add an optional `trace` array to `example`.
Each worked step has an instruction, a label, a result and a plausible
alternative. The learner predicts each result and receives the corresponding
worked explanation. Predictions are guided practice and award no mastery.

## Delayed application

Every public skill has a written task in `content/application.json`. Set the
optional manifest field `applications` to that bank. Each skill maps to one
prompt, a list of accepted short answers and a worked explanation. Specify
units in the question. Require the learner to reconstruct an answer without
options. Reserve more complex reasoning for the graded projects.

The first delayed check uses the review prompt. After a successful review the
next check switches to the written task, then alternates. A retry stays on the
same item. The evidence display excludes immediate repeats and opened step
hints. Each new assessment records the elapsed time since the skill was last
assessed. A correct retry can restore the path without turning a missed first
attempt into a success. The dashboard is descriptive. It cannot detect outside
help or establish that a learner can transfer a skill to entirely new settings.
