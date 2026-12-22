# Check a course before publication

Start with the [research brief](topic-to-course.md) and [lesson format](curriculum-workflow.md). Work from the repository root with the [Python environment](README.md#run-locally) active. The public catalog uses one prerequisite graph across all subjects.

## 1. Start with a task a learner could fail

Describe the starting knowledge and a decision the learner must make in a new situation. Solve it yourself. Write down what distinguishes a correct method, a lucky answer and a plausible error. Keep one different case for a reviewer to try.

For example, a learner who knows how to calculate a voltage divider may assume that connecting a meter leaves the reading unchanged. A useful task asks them to predict the change, quantify it and explain why it happens.

The [workspace manifest](../content/workspace.json) points to `"challenges": "challenges.json"`. This example illustrates **one** entry with existing lesson IDs. Add tasks to the [full bank](../content/challenges.json) until every lesson in the course contributes to at least one of its challenges.

```json
{
  "electrical-engineering": {
    "entry": "School algebra, SI prefixes and the linked mathematics and physics lessons. Assume ideal resistors.",
    "glossary": "engineering/concepts.json",
    "challenges": [
      {
        "title": "Predict a meter reading",
        "task": "A 12 V source drives a 4 kΩ upper resistor and an 8 kΩ lower resistor in series. A meter with 8 kΩ input resistance is connected across the lower resistor. How does the output change? Justify both readings.",
        "targets": { "ee-load": ["ee-divider", "ee-parallel"] },
        "checks": [
          "Before connection the lower resistor takes 8/12 of the supply, giving 8 V.",
          "The meter and lower resistor form a 4 kΩ parallel pair. Equal upper and lower resistances now give 6 V, a drop of 2 V."
        ]
      }
    ]
  }
}
```

- **Targets** are skills in this course. Each list names prerequisites that must stay reachable from that skill, directly or through other lessons, including those in other courses. Use an empty list for a target with no required ancestors. These lists check the graph. They never add edges.
- **Checks** are at least two worked steps that learners can compare with their own reasoning. Give each challenge a distinct title and a fresh problem. Learners can inspect the checks in **Courses**, so use a separate case for independent assessment.
- **Coverage** follows each target and all its ancestors. If a skill has no path to a task, inspect its purpose. Add a task that requires it, repair a missing dependency or move it outside the course. Do not invent edges to raise coverage.

### What makes the final problem demanding?

For public courses, write at least two shorter challenges and end with a four-part final. Give the final a shared `task` and an array of `parts`, each with a `prompt` and `solution`, in place of `checks`. The [authoring workflow](curriculum-workflow.md) covers the format. Design backwards from a decision that could go either way. Adapt these tests to the subject.

| What to test | Evidence in a complete solution |
| --- | --- |
| Model | A representation, the assumptions it requires and a prediction before calculating |
| Derive | A reproducible chain of reasoning with units, definitions or invariants |
| Challenge | A counterexample or limiting case that exposes a plausible wrong conclusion |
| Generalize | A proof, parameter range or revised design with a way to check it independently |

For example, vary the tolerances of a component and ask whether **every** permitted circuit meets a power requirement. A single simulation can refute the claim. It cannot prove the guarantee. Check the bound algebraically, then compare against independently generated cases. An author should solve each part without relying on the proposed answer and check that one early mistake does not make the remaining questions inaccessible.

For level comparisons, inspect the kinds of work students produce. [Harvard CS50](https://cs50.harvard.edu/x/2026/syllabus/) includes problem sets and a final project. MIT's [mechanics](https://ocw.mit.edu/courses/8-01sc-classical-mechanics-fall-2016/pages/syllabus/) and [circuits](https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/pages/syllabus/) syllabi illustrate written problem solving and experimental checks. Use these as benchmarks for the demands of a task. Write original explanations, data, diagrams and assessments. The pilot courses have no institutional affiliation or established equivalence.

## 2. Check the starting point and the graph

Open a fresh browser profile. Choose the course and try its first card, prediction and practice question using only the stated entry knowledge. For every unfamiliar symbol, instruction or operation, identify the exact step where it is taught. If the first step already needs it, introduce a smaller skill, demonstrate it locally or revise the entry assumptions.

Each lesson names only its **direct** prerequisites. In the example, removing parallel branches should leave the learner unable to compute the new lower resistance. Record that specific failure as evidence for the edge. Test a changed prerequisite across courses before deleting it.

```sh
python -m osblp.course_quality content/workspace.json --impact ee-divider
python -m osblp.course_quality content/workspace.json --strict --markdown
```

`dependsOn` and `neededBy` list immediate neighbours. `tasks` also includes challenges affected through longer paths. Run the first command before and after a graph edit. Omit the output options for the full JSON report, including each challenge’s `outsideCourse` skills. With `--strict`, unresolved flags fail the command.

### Check each first use

The [point-of-use audit](../python/osblp/path_terms.py) runs on the compiled public catalog. It reads each foundation skill's actual ancestors, then each course's prerequisite courses, ordered lessons, closing case and transfer tasks. An assignment can draw on the explanation that precedes it. A solution cannot establish knowledge for the question. A recollection prompt may name the fact being learned. Read the prompt separately to check whether understanding it requires another unfamiliar idea.

Each entry in [terminology.json](../content/terminology.json) names the teaching node, an exact excerpt containing the term, optional aliases and the courses where this meaning applies. Omitting `courses` limits the rule to its home course. For example, an array is introduced at `cs-structures:slots` and needed in algorithm design. Include both owners in its scope. Give different meanings separate scopes. A cross-course match requires an actual prerequisite edge. Within one lesson the excerpt must start no later than first use. Check that the quote really explains the concept. Matching a string cannot establish that.

With the core environment active, run the exact checks locally and then scan all English prose with the same model as CI.

```sh
python -m osblp.path_terms content/workspace.json --all-courses
uv pip install --python python/.venv/bin/python -r python/requirements-nlp.txt
python -m osblp.path_terms content/workspace.json --all-courses --open-queue content/open-terms.json --report /tmp/term-report.json
```

Open the report's `errors`, `changedNodes` and `candidates`. The English pipeline checks nouns and proper names, joins inflected forms by lemma, and filters ordinary vocabulary. It reports both first mentions inside teaching passages and terminology first met elsewhere. A local mention may still need a real explanation. Headings, code and formulas need manual review. Read symbols aloud, trace a worked solution without filling in missing steps and try every card without the surrounding paragraph.

1. For a genuine gap, write the missing explanation and a recall prompt, repair the path or rewrite the task. Record teaching evidence. Test the changed course and its dependents.
2. For a false alarm, a `decisions` entry in the policy needs that single report occurrence's `id` and a specific `reason`. A changed block invalidates its decision. Stale decisions fail the model run.
3. The versioned [open queue](../content/open-terms.json) records outstanding discovery work at rollout. Each entry holds a count and a fingerprint for a node. These are **unreviewed candidates**, never approvals. New or changed fingerprints block publication. For a touched node resolve its whole queue and remove its entry. Never regenerate the baseline. Use `--require-reviewed` to fail on every remaining candidate, including the historical ones.
4. Check the CI artifact `terminology-report` for context. A clean deployment means the registered path contracts hold and the open queue did not grow. Independent review is still needed for the curriculum's scope, depth, facts, mathematical notation and applications.

### Iterate on a large catalog

For local edits, add `--parse-cache /tmp/osblp-nouns.sqlite` to both `path_terms` and `term_revision`. The first run parses the whole catalog. Later runs reuse noun positions for identical text with the same model, pipeline, vocabulary policy and extraction code. Moving a prerequisite or changing a definition still reruns the path checks. Use a private, disposable cache outside the repository. CI verifies the catalog from scratch.

To close older findings alongside new ones, add `--resolve-open` to `term_revision`. Inspect the baseline as well as the new report. Supply an individual explanation for each remaining false alarm using its current occurrence ID. A changed case needs fresh review. A missing declared introduction still requires a correction. Unresolved old entries stay visible in the queue.

### Check what a new learner needs

Assume only short English reading, addition, subtraction and small multiplication tables. Use an ordinary school course for a missing skill. Include a short explanation, a worked example, practice, a separate retrieval prompt and an application. A catalog label such as “Semester 1” supplies no prerequisite. Check the first card before the first worked example.

Run `python -m osblp.entry_paths content/workspace.json` after changing any dependency. The public build checks that every root has a reviewed reason in [starting-points.json](../content/starting-points.json). A course should normally connect to existing roots. Add representative assertions to `requires` at the precise node where a student needs the skill. The check follows strict ancestors. A missing concept in one course cannot be excused by its presence on another branch. Include a test that removes the link and observes the failure.

Before editing, save the full passing NLP report from the command above. After editing, run the following with the same model and dependency lock.

```sh
python -m osblp.term_revision content/workspace.json --before /tmp/term-report.json --review /tmp/changes.json
python -m osblp.term_revision content/workspace.json --before /tmp/term-report.json --review /tmp/changes.json --decisions /tmp/reasons.json --apply
python -m osblp.path_terms content/workspace.json --all-courses --open-queue content/open-terms.json --report /tmp/rechecked.json
```

The first command exits with an error while new mentions need review. Fix actual gaps in the source. Record individual false positives in a JSON object mapping occurrence IDs to review reasons. Each ID binds the node, field, full passage, term and position. Only unchanged open occurrences may stay open. The apply step rejects new debt, stale review IDs and unresolved declared terms. Keep both reports outside the source tree.

## 3. Investigate language and exercise flags

Read cards apart from their lessons. Can a learner tell precisely which fact to retrieve, and whether their answer earned credit? Move conditions to the front, split independent facts and reserve examples for the lesson. The strict public check flags missing or repeated cues, fronts over 24 words, backs over 18 words, extra sentences and common example markers. It checks for a single question except on translation prompts. A short prompt can still give away its answer or depend on an unseen diagram. Inspect these manually.

Use the [engineering glossary](../content/engineering/concepts.json) as a format example. Each concept needs an `id`, a `label` and any relevant `aliases`. Set `introducedBy` to the lesson ID and match the exact definition term with `label` or `definition`. Reserve `"entry"` for declared starting knowledge. Omit `introducedBy` while investigating a term.

The default offline audit looks for declared terms in definition order, lesson text, worked steps, prediction fields, questions, answer options, written answers and feedback. For each challenge, it checks the task and worked checks against **that task’s path**. A concept taught elsewhere in the catalog may still be missing here.

For a closer look at one course, run the focused audit. To add inflected forms, install the optional models in a separate environment. Use `--spacy de` for German text.

```sh
python -m osblp.course_studio audit content/workspace.json electrical-engineering content/engineering/concepts.json --strict
nlp_env=$(mktemp -d)
uv venv --python 3.12 "$nlp_env"
uv pip install --python "$nlp_env/bin/python" ./python -r python/requirements-nlp.txt
"$nlp_env/bin/python" -m osblp.course_quality content/workspace.json --spacy en --markdown
```

Review matches in context. Replace incidental jargon, teach a missing concept or fix its prerequisite path. Inspect long prompts, repeated objectives and exercises that differ only in numbers. Try changing what is unknown or asking for a counterexample. Read equations, code and diagrams by hand. Words absent from the glossary can pass unnoticed.

### Check a delayed problem with the lesson closed

In the public catalog every guided program lesson needs a separate delayed problem. The strict check rejects missing variants, prompts that only replace numbers and references to a convention in a hidden example. The report counts guided lessons and variants separately, since some short lessons already have a second problem.

Read the question alone and try to construct two solutions from different reasonable assumptions. For a signed row operation specify addition or subtraction. For a random process give the stopping rule on every path. State the comparison class for a statistical bound, the population used to compute a weight, and the domain on which a physical assumption holds. A reviewer should flag ambiguity even when their chosen convention yields the author's answer.

## 4. Check the answers independently

Create a fresh packet for each course. Keep the files outside the public repository.

```sh
review=$(mktemp -d)
manifest=content/workspace.json
course=electrical-engineering
python -m osblp.course_studio challenge "$manifest" "$course" > "$review/blind.json"
python -m osblp.course_studio solutions "$manifest" "$course" > "$review/author-key.json"
```

Give a separate solver **only** `blind.json`. Have them return `answers.json` in the same format, preserving the revision, IDs, prompts and any choices. They fill in `answer` with the exact choice text or a short written response, explain their calculation in `reason` and set `ambiguous` to true or false. Save the returned file in the review directory.

```sh
python -m osblp.course_studio verify "$manifest" "$course" "$review/answers.json"
```

The packet covers practice, review, diagnostic and written application items. Keep the author key separate. Compare reasoning after the solver finishes. Investigate disagreements and ambiguous prompts, including errors in the key. Reissue the packet after edits. Independently solve the challenges and run the labs as well. They are outside this packet.

For a detailed review record, follow the [two-lesson example](../examples/course-authoring/electrical-foundations/review.json). Include every lesson’s checked direct source, every item, a concrete task and reason for each prerequisite, and the practical assignment with its verification. For a written item, record `items.application` with `prompt`, `acceptedAnswers`, `explanation`, `solvedAnswer` and `reason`. Check the record against the same manifest.

```sh
draft=examples/course-authoring/electrical-foundations
python -m osblp.course_review "$draft/workspace.json" electrical-foundations "$draft/review.json"
```

## 5. Decide what can ship

Regenerate the curriculum and run the [build and tests](README.md#build-and-check-a-course). [GitHub Actions](../.github/workflows/pages.yml) runs the strict workspace audit in exact mode and publishes its summary. The compiler accepts simpler external workspaces. Public quality checks also flag missing glossaries, uncovered skills, missing guided predictions and missing written applications.

A green build establishes structural checks. It cannot establish subject accuracy, educational effectiveness, independent review or reuse rights. Have a subject reviewer inspect sources, calculations, misconception feedback and transfer tasks. Record the date, scope, unresolved questions and any learner observations. Label unvalidated pilots clearly and check [source permissions](source-guide.md) before publishing.

## Compare courses with different exercise formats

Run `python -m osblp.depth content/workspace.json` to include both standalone courses and study modules in one report. A lesson with choice questions needs explanations for the worked steps, a separate review question and a written application. Renumbering the same question does not count as a new decision. A lesson gets transfer credit only when a challenge explicitly assesses it. Inspect the wording and solve the questions with the answers hidden before drawing conclusions about difficulty. The Linear Algebra I example in `examples/course-authoring/goals/linear-algebra-i.json` checks eighteen such outcomes.
