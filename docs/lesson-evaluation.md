# From a topic to a tested course draft

Can a student reach the answer using only what this path has taught? Can the student still recognise the idea in an unfamiliar problem? Start with these questions before choosing a lesson count.

The [catalog inventory](teaching-coverage.md) describes the existing material. The [course factory](../python/osblp/course_factory.py) tackles a different problem. It can find an outcome completely absent from a proposal by comparing it with an independent specification. Both are needed. A tidy collection of short lessons can leave a large part of the subject untouched.

## Check breadth on every release

The [inventory](teaching-coverage.md) reports course sizes, missing lessons and the number of courses with fewer than ten fully supported lessons. Every new course needs at least ten lessons. Ten is the first milestone. A broad subject can require hundreds of distinct decisions, including selecting a method when a problem gives no hint about which one to use.

Each lesson needs a stable identifier, a recorded first explanation, a worked example with reasons, an independent review and a transfer task that actually uses the skill. The compiler checks the lesson and its recall questions. The inventory separately tracks the four forms of teaching evidence. An additional lesson in one course cannot make up for deleting an existing lesson in another. Every old gap stays visible until it is fixed. The release check compares each lesson to the preceding inventory and rejects any new gap.

Before integrating a public draft, run the recall check on its workspace. Each shared lesson needs a separate question about a fact or a rule in addition to the prompts for its definitions. Its first fact has the stable ID `fact-<lesson ID>`, the lesson as its only prerequisite, and the kind `theorem`. Keep all existing IDs when adding cards. A suffixed extra cannot replace the original. Other hosts can omit this requirement.

```sh
python -m osblp.course_quality content/workspace.json --require-facts --strict --markdown
```

Also read every delayed task without the preceding lesson. Check that the sign of a comparison follows from the prompt itself and that the units specify the requested scale. The practice audit flags a signed gap with no subtraction order and a request that mixes a probability in decimal form with a change in percentage points. Keep equivalent fractions available when the representation is immaterial.

Run these commands after reviewing the current draft. They write the public summary and retire resolved entries. Inspect the changes before committing the inventory with the source banks. The audit JSON stays in a private working directory.

```sh
work=$(mktemp -d)
python -m osblp.course_audit content/workspace.json --out "$work/audit.json" --markdown --details > "$work/coverage.md"
python -m osblp.course_inventory "$work/audit.json" content/course-inventory.json --advance
cp "$work/coverage.md" docs/teaching-coverage.md
python -m osblp.depth content/workspace.json > "$work/depth.json"
python -m osblp.course_lab examples/course-authoring/goals "$work/depth.json" --strict
```

The optional `--reference` argument to `course_inventory` reads only a local numerical summary. Its only fields are `sample`, `minimum`, `maximum`, `mean` and `quartiles` (an ordered array of the lower quartile, median and upper quartile). It rejects outlines, names, item records and extra keys. The comparison reports how many of the project's courses fall below, inside or above that middle range. Keep it outside the repository. No values are sent to the writer.

If a broad course is unusually short, try its hardest tasks with just the prerequisite explanations visible. Locate the first transition where a student must invent a missing technique. Teach that technique with its own examples, recall and independent problem. Check whether it transfers to a new context. Record a narrower scope when the subject genuinely needs fewer decisions. Never multiply a task by changing constants to reach a target. The practice audit catches some identical decisions across lessons even when notation changes.

## Decide what the course owes the student

1. Investigate the topic using the [research workflow](topic-to-course.md). Check any applicable curriculum requirements. Compare recurring skills across independent programs and look inside modules. Record the scope and uncertainty. Write original explanations, tasks and examples. Keep external teaching material and private comparison data out of prompts and releases.
2. Have a separate editor state the decisions a student should be able to make. Include edge cases, selecting between methods, explaining an assumption and finding a counterexample. Decompose each decision into the smallest steps that can be assessed independently. Name prerequisite skills explicitly.
3. Before writing any lesson, reserve one unfamiliar, independently solved task per required skill. Keep the questions and keys outside the repository. Set aside further problems for a fresh check after revision. Repeated evaluation on a fixed set eventually makes it a development set.
4. State what a learner brings to the first prompt. The only starting point is reading everyday language. A course title gives no licence to assume a missing operation, and neither does the thought that everybody learned it at school. Teach other inputs or provide a path to them.

See the deliberately incomplete [proposal](../examples/course-authoring/factory/proposal.json) and the [independent scope](../examples/course-authoring/factory/scope.json) for one part of combinatorics. Choosing compatible appointments is only one decision. Can a student improve a schedule that looks full, prove that a better one is impossible, or diagnose a shortage? Each needs its own evidence.

## Generate a proposal

Run the following commands at the repository root after [setup](README.md#run-locally). Keep all working files in a private directory. Use a fresh directory for a new comparison.

```sh
work=$(mktemp -d)
python -m osblp.course_builder start --topic 'Matching in graphs' \
  --course math-combinatorics \
  --audience 'Students who have counted graph walks but have never certified an optimal matching' \
  --out "$work/planner.json"
```

With no adapter, this writes a planning request. Have an author complete its `response` object and save that object as `proposal.json`. With `--adapter /path/to/trusted-planner`, the result is a validated plan. To work through draft generation without an exam, use the example.

```sh
sample=examples/course-authoring/factory
python -m osblp.course_builder build "$sample/proposal.json" --out "$work/authoring"
```

The command asks for a missing prerequisite first. Save just the completed response at the requested reply path and repeat the command. A writer can return missing skill IDs in `moreNeeds`. The builder requests the missing skill, orders the expanded graph and reissues the affected work. An invalid reply comes back as a new request with the exact fault under `rejected`. After three invalid replies the build stops. Cycles, disconnected skills, duplicate IDs and stale replies count as invalid. When complete, the command writes a draft and a separate set of practice prompts without keys.

## Test coverage and revise

The factory accepts a separate scope with the same course and audience. Every skill in the scope must have an independently authored decision and belong to at least one goal or its prerequisite path. The private exam is a JSON object keyed by skill ID. Each value has a `task`, a nonempty array of short accepted strings in `answers` and a worked `solution`. Keep that file accessible only to the evaluator.

```sh
python -m osblp.course_factory "$sample/proposal.json" \
  --scope "$sample/scope.json" --exam "$work/private-exam.json" \
  --out "$work/run" --rounds 3 --budget 150
```

This example needs a private exam supplied by the editor. For a self-contained, offline demonstration of the mechanics, run `python -m unittest discover -s python -p 'test_course_factory.py' -v`. The tests use deliberately small fixtures and scripted responses.

| Role | Receives | Must return |
| --- | --- | --- |
| Writer | One intended decision, entry skills and teaching from its ancestors | A lesson, atomic cards, exact teaching passages, a worked example with reasons, an independent attempt, a different review and an expression that recalculates each answer |
| Learner | Entry skills, actual earlier explanations on the path, current cards and teaching, questions without answers | A short answer and a checkable reason with passage IDs for each attempt. Record any missing rule even when the answer can be guessed. |
| Critic | The same material plus terms and a review rubric | Evidence on prerequisites, mental effort, recall, transfer and validity. Name the relevant card for each definition and propose specific repairs for gaps. |

By default, the command writes `request.json` in a directory under the role and pauses. After writing each requested `response.json`, rerun the same command. Once a draft exists, the manual learner and critic requests for the whole round are available in parallel. Give each reviewer **only** the relevant request, in a fresh context. Keep the answer key, the other reviewer’s work and the rest of the output directory private. A missing reply produces exit status 2 and a request location. Read the message since invalid input can also produce status 2.

To run through models instead, pass `--writer`, `--learner` and `--critic` with paths to trusted local executables. Each reads one JSON packet on standard input and writes its completed response object on standard output within 300 seconds. A role without an executable remains manual. These programs run with your permissions. Limit their access, isolate their contexts and record the model, settings and reviewer in a private run log. The toolkit includes no model weights, paid service or student data. Distinct reviewer names alone cannot prove independence.

The scope restores omitted skills and supplies the goals. The evaluator checks the submitted answers against the private keys and checks cited passage IDs. A blocked guess earns no credit. Required skills and their ancestors must all clear the checks. The solver’s first attempt, successful streak, review and unseen challenge are separate results. Review here is an alternate task in the same evaluation. Time has not passed for a real learner.

Inspect each `round-N/evaluation.json` and `draft.json`. The evaluator requests repairs by category without forwarding the private questions or answers. It keeps an improvement only if previously demonstrated evidence survives. A single lost decision blocks adoption even if the average improves. After a rejected revision, the next request names the lost evidence without the private question. Changing a key or scope starts a new comparison. Exit status 1 means revise. Status 0 means ready for subject review. The factory never publishes its own output.

### Example of a revision

In a six-skill matching trial the proposal omitted five decisions. The first solver gave 18 correct answers across practice, review and reserved questions. The critic still found three lessons to repair. One cue gave away a defining property of paths. Another question needed to specify the complete list of available edges. The shortage argument assumed a finite board and used an unexplained convention about sets.

The revision supplied the missing conditions, added direct recall prompts and closed the ambiguous task. Two of four goals cleared the first round and four cleared the second. Unchanged packets were reused. This was a small model-assisted editorial test. The scope was one topic, and the same reserved questions were used in both rounds. It offers no estimate of real exam performance.

## Review a lesson already in the app

```sh
python -m osblp.lesson_eval issue content/workspace.json \
  --lesson ee-analog:mosfet --lesson program --out "$work/issued"
python -m osblp.lesson_eval run "$work/issued/learner" \
  --adapter /path/to/solver --out "$work/responses/learner"
python -m osblp.lesson_eval run "$work/issued/critic" \
  --adapter /path/to/reviewer --out "$work/responses/critic"
python -m osblp.lesson_eval check content/workspace.json \
  "$work/issued" "$work/responses" --strict
```

For manual review, skip both `run` commands. Save each response under its role using the same numeric filename as the issued packet. The checker rejects incomplete sets, invented evidence IDs, cross-question citations, mismatched revisions and reused reviewer identities across roles. A valid citation may still support a poor argument. Read the reasoning.

A circuit lesson can have a correct answer and still need work. In one trial the first card relied on a device model introduced too late. Four prerequisite lessons now build up the model. The same practice and review were checked again on the revised path.

## Extend a published course

The builder writes new material. The extension tool adds it to a published course. It never moves a card, changes an ID or replaces a lesson, so saved progress stays valid.

```sh
python -m osblp.course_extend brief content/workspace.json math-probability --out "$work/brief.json"
python -m osblp.course_extend convert "$work/authoring/draft-ID.json" --out "$work/extension.json"
python -m osblp.course_extend check content/workspace.json "$work/extension.json" \
  --packet "$work/lessons.txt"
# Extract the terms of the listed lessons, then
python -m osblp.course_extend apply content/workspace.json "$work/extension.json" \
  --terms "$work/rows.json" --reviewed
```

The brief lists published lessons, terms already in scope and missing evidence. An extension has a `course` and any of `units`, `revise`, `challenges`, `final`, `ending` and `goals`. A new unit also holds its `review`, `concepts` and `checks`. `revise` can add cards, a first guided example, a first review, concepts and checks to an existing lesson. Its `opening` or `note` adds sentences before or after the primer when a term was never explained. `ending` holds the case study and all published transfer tasks in clearer words. Their titles, targets and card positions stay. Several drafts can be checked in one call. The report collects all errors, review items and lessons whose terms still need an [extraction](term-extraction.md). `--packet` writes their text and `--terms` reads the settled rows. `apply` writes nothing while an error or an unrecorded lesson remains. It then updates the source banks, goals, inventory, coverage and generated curriculum.

[Answer checks](../content/answer-checks.json) recalculate short answers from the givens of a prompt. `python -m osblp.answer_checks content/workspace.json` reports any disagreement or changed prompt. A `manual` record holds a reason and proves nothing by itself. An expression can share a wrong assumption with the solution. Blind solving and subject review remain necessary.

## Test the evaluation itself

```sh
python -m osblp.eval_probes "$work/probes"
python -m osblp.lesson_eval run "$work/probes/critic" \
  --adapter /path/to/reviewer --out "$work/judgments"
python -m osblp.eval_probes "$work/probes" --score "$work/judgments"
```

Each set mixes five controls with five deliberate edits in random order. Withhold the labels. Inspect missed defects **and** flagged controls. A flagged control can itself be wrong. Change the rubric on the first set, then run `python -m osblp.eval_probes "$work/validation" --validation` and repeat scoring using separate directories. In the first trial a reviewer caught missing conditions in two controls. After repairs, the separate set yielded five detected edits and no flagged controls. This sample is too small to estimate general reliability.

## Check the full catalog

```sh
python -m osblp.course_audit content/workspace.json --out "$work/baseline.json" \
  --markdown --details > "$work/coverage.md"
# After editing the source banks
python -m osblp.course_audit content/workspace.json --before "$work/baseline.json" \
  --out "$work/revision.json" --no-regression
```

The inventory records introductions, guided examples, separate review and explicit transfer targets. The JSON also includes exact evidence and a suggested repair for every flag. Check names and aliases in context. A missing lexical match can be an appropriate paraphrase. A matched term may still leave an operation untaught. Inspect each new finding and any deleted courses or lessons. Commit the refreshed Markdown inventory when the catalog changes.

Before integration, verify mathematical and subject accuracy, original authorship, eligibility for reuse, all first uses on real paths, and card order. Retain stable IDs. Follow the [course quality checks](course-quality.md), [independent goal comparison](topic-to-course.md#measure-a-revision) and [browser checks](README.md). Add tests for each confirmed defect. Keep private challenges out of source banks and learner assets.

## Compare study policies

```sh
npm --prefix frontend run test:lab
npm --prefix frontend run lab -- --set main --set slow
npm --prefix frontend run lab -- --set held --with growth=0.7 --with before=8,alone=12
```

The [simulator](../frontend/scripts/learning-lab.mjs) lets the rules of the app choose the dates and the questions of each round. The memory of the learners follows one of three laws. No law is neutral: one is the basis of the usual scheduler, and one fits the rule of the app. `--law` shows a single one. A new lesson needs up to three earlier ideas and holds less well if they are gone. The measure is the number of tasks that a learner can solve 90 days after the end. `main` holds the settings that chose the rules, `held` other learners, `break` a pause of 60 days and `slow` learners whom a right answer helps much less. Each `--with` changes numbers in [memory.ts](../frontend/src/lib/memory.ts) and prints the difference to the rules of the app. Differences under two percent say nothing. The [study](studies/daily-round/README.md) shows what this method found and where it ends.

A second [simulator](../frontend/scripts/place-lab.mjs) compares ways to find the topic where the new things begin for somebody who knows a part of a course. `npm --prefix frontend run lab:place -- --topics 90 --with most=6` runs the code of the app with other numbers. The [study](studies/find-the-place/README.md) explains the measures.

Synthetic results can expose a trade-off worth testing with volunteers. They cannot establish that the schedule helps real students. To assess that, use consented data, equal study budgets and fresh tasks after a real delay. Count withdrawals and missed assessments. Report uncertainty. The public browser app does not send its learning history to this tool.
