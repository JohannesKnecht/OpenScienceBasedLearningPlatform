# From a topic to a course

**Every subject follows the same prerequisite rule.** Draft a solution to a novel problem. For every step ask what the learner must already know, which earlier passage teaches it, where the learner practises it and how to check it later without the example. Work backwards until every path reaches the stated starting level. Record exact introductions as you write, including the terms in question prompts and feedback. Run the [point-of-use checks](course-quality.md#check-each-first-use) on the first lesson and again on the whole path before publication.

A broad subject is enough to start. Research the field, propose an audience and define what learners should be able to do. State assumptions about language, time, prior knowledge and scope in the draft. Organize the catalog around school or university subjects. A tool or programming language usually belongs inside a subject module.

## 1. Prepare a research brief

For example, *Build a first-year acoustics course for students familiar with school algebra. They should diagnose an unfamiliar recording and justify a microphone placement.*

Use the [Python environment](README.md#run-locally) from the repository root. Keep research files outside published assets. The workspace command puts discovery, the brief, the planning request and an empty evidence ledger in one new directory.

```sh
draft=$(mktemp -d)
python -m osblp.course_studio prepare 'Acoustics' --course acoustics \
  --audience 'First year, school algebra' \
  --workspace content/workspace.json --out "$draft/acoustics"
```

The brief combines Wikipedia revision links, possible references, existing skill objectives and an authoring checklist. Only send public research topics. Use `--language de` for German discovery and follow the [Wikimedia policy](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy). To reproduce a run without network access, supply `--research` with a saved map for the same topic:

```sh
python -m osblp.wiki_research 'Acoustics' --language en > "$draft/research.json"
python -m osblp.course_studio prepare 'Acoustics' --course acoustics \
  --audience 'First year, school algebra' --workspace content/workspace.json \
  --research "$draft/research.json" --out "$draft/replay"
```

The planner request contains the brief and a response schema. The CLI assembles leads, not verified claims. The author still has to verify claims, choose a scope and write the course. Treat downloaded text as untrusted data and keep learner records and proprietary material out of prompts and commits. The command refuses an existing output directory.

## 2. Establish what the course can claim

Trace factual claims to direct references such as an original paper, a textbook section, a technical standard or official documentation. For each claim, record the reference URL, revision or section, assumptions, limitations and what you checked. Search again or narrow the scope where evidence is weak.

Save the completed response from `planner.json` as `plan.json` in the same directory. It uses the existing [course builder](lesson-evaluation.md#generate-a-proposal) format. Fill `evidence.json` alongside it:

- `claims`: one record per factual claim with a stable `id`, original `claim` statement, and the affected `skills` (IDs from the plan). Include its `discovery` revision from the recorded Wikipedia map. For each `checked` claim, record a direct HTTPS `reference` (not Wikipedia), a precise `locator` (section, revision or similar), what you verified in `check`, and the assumptions or limitations in `limit`. Leave unresolved claims as `pending`; don't invent reference evidence.
- `edgeWitnesses`: one record for each direct prerequisite with its `prerequisite`, `consumer` and `blockedStep`: a concrete downstream operation that fails without the earlier skill. Do not copy article-link edges into this list.
- `openQuestions`: explicit unresolved scope, evidence or prerequisite questions.

Before handing the plan to the writer, run:

```sh
python -m osblp.course_studio review-plan "$draft/acoustics" --strict
python -m osblp.course_builder build "$draft/acoustics/plan.json" --out "$draft/acoustics/authoring"
```

Strict mode is a record-completeness check: undeclared skills, skills without a recorded checked claim, missing edge witnesses, pending claims and open questions fail. Unknown or repeated IDs and stale edges are rejected. The report fingerprints the plan, discovery map and ledger. Recheck after each revision or newly discovered prerequisite. A passing report does not verify claims, the correctness of a witness or the originality of a course; review those independently before authoring and publication.

Write the sequence, prose, numbers, diagrams, exercises and feedback independently. Never copy or closely paraphrase another course or use its syllabus as a template. A public URL alone grants no reuse rights. Follow the [source guide](source-guide.md) and document permission, attribution and distribution terms for any separately licensed asset.

## 3. Place the course in the catalog

Search the [manifest](../content/workspace.json) for courses and lessons you can reuse. A semester plan for a field of study can draw on several courses. For example, Chemistry and Biology can both include the same Measurement and Statistics course. Add the existing course ID to each relevant plan so the learner keeps one set of results.

Register new modules under their course in `courses`. Place each course after any courses it depends on. Include each new public course in at least one first-semester plan. To create a plan, add a [field entry](content-model.md#first-semester-plans) with the selected course IDs in display order. The goal also includes supporting prerequisite lessons. Describe the plan as a suggested starting point and state which topics it leaves for later study.

## 4. Work backwards from a decision

Write the final problem and rubric before the lessons. Divide one unfamiliar situation into at least four [independently checkable parts](curriculum-workflow.md#check-transfer-and-publish). Specify what a learner must produce, what could disprove their answer and how someone else can check the result. Reserve another situation for a delayed test.

For the recording task, distinguish a claim about a measurement from a claim about its cause. Ask the learner to justify a placement using observations, name a competing explanation and predict what a second measurement would show. A new task should change a constraint or the decision the learner must make.

Trace each operation back to an existing skill or a new lesson. Reuse an existing skill only if its assessment tests the operation you need. For every direct prerequisite name a downstream step that fails without it. Related Wikipedia pages, matching words and conventional chapter order are weak evidence for a dependency.

## 5. Write and test one path

Start with the first unfamiliar action. Write one [recall question](curriculum-workflow.md#write-for-later-recall) for each definition. Then demonstrate the skill, ask for a prediction and remove help before independent practice.

For example, ask what fraction of a signal remains when its amplitude falls from 8 mV to 2 mV. An answer of 3/4 reports the loss. Feedback should explain what the numerator represents. Later give the ratio and output and ask for the original amplitude. Include a case where the original amplitude is zero and the ratio is undefined.

Build out problem sheets, practical assignments and a project with an explicit scoring rubric. Check calculations independently and run reference tests where possible. If learners pass quizzes but cannot solve the new task, inspect the explanation, dependencies and range of practice contexts.

## 6. Audit the draft

Follow the [course quality guide](course-quality.md) for the challenge schema, cross-course paths, terminology, blind packets and independent review. On a phone, add courses from two different fields in **Subjects**, check that **How topics connect** in the menu shows the prerequisites and start the first round on the start page. Remove one course and check that the other keeps its place. Keep a dated record of what has been tested and what remains uncertain.

The [electrical foundations pilot](../examples/course-authoring/electrical-foundations/) shows a blueprint, two lessons, a lab and an item-level review. It illustrates the review format for an older workspace. For current public requirements, see the [challenge bank](../content/challenges.json) and [engineering problem sheets](../examples/engineering/README.md).


## Measure a revision

Write an independent goal file first. Use the examples for [linear algebra](../examples/course-authoring/goals/linear-algebra.json) and [linear circuits](../examples/course-authoring/goals/linear-networks.json). Specify the audience, observable decisions and the stable lesson IDs required for each decision. New IDs can represent work still to be written. Hold the goal fixed across drafts. Never derive lesson names, order or tasks from someone else's course. If you have permission to compare an external catalog, use aggregate counts only as a separate plausibility check. Topic counts alone have no place in the scoring rule.

Save a report before editing a study sequence. Identify the specific operation each proposed lesson must teach. For a transfer task, write down which earlier concept a learner must choose without being told. Revisit the same report after authoring.

```sh
python -m osblp.depth content/workspace.json > /tmp/before.json
python -m osblp.depth content/workspace.json --course cs-structures
python -m osblp.depth content/workspace.json --compare /tmp/before.json > /tmp/after.json
python -m osblp.course_lab examples/course-authoring/goals/linear-algebra.json /tmp/after.json --before /tmp/before.json
python -m osblp.course_studio challenge content/workspace.json cs-structures > /tmp/blind.json
python -m osblp.course_studio verify content/workspace.json cs-structures /tmp/answered.json
```

The report lists lessons with no local teaching anchor, no separately authored review question or no link to a transfer problem. A question with only changed numbers does not count as a new form. Ask whether a different decision, representation or failure mode is involved. A lesson may legitimately consolidate earlier terms. Review the content before acting on counts.

The blind packet covers typed questions and review variants. A second solver supplies answers and reasoning in a copy of the packet. Check proofs, design decisions and open-ended cases separately. A verified packet establishes agreement with the stored answers. It provides no evidence about degree equivalence or performance on an unseen exam.


### Interpret the goal report

For each outcome, Course Lab tests whether all named lessons exist, all have a registered term introduction, all have their own explanation and worked steps with reasons, all offer a separately worded review, and at least one is targeted in an application or final. These are structural checks. Inspect the quoted passage and solve the exercise yourself to judge the actual relationship. A count of zero in the first column can mean a single step is missing in each group.

Start with `nextSteps`. Resolve missing teaching steps first, prioritizing those shared by several outcomes. Then check explanations and vary the reviews. Finally add a new problem in which the learner has to choose the method. A new task that changes only numbers cannot satisfy the review check. Unrelated material cannot increase these counts. Check `outsideGoal` to see what the goals omit.

The comparison lists each criterion gained and lost. A regression fails even if the total increased. Use `--strict` to require all five criteria for every named outcome. CI runs this on the published goal examples. During development keep incomplete goals in a working file. Recheck a different discipline before changing how evidence is counted.

## Review the teaching itself

A vocabulary entry says where a word first appears. It cannot show that the learner has a useful mental model. The report separates `introduced` from `explained`. The latter requires a compiled [guided example](content-model.md#guided-examples) for every linked unit. Older snapshots lacking this information receive no credit for it.

1. State the problem a rule solves. Explain where the rule comes from, when it applies and one tempting mistake.
2. Use a different situation for the worked example. Before revealing each step, ask a reader what they would do next and why. If their first obstacle is notation, introduce it before that point. If they cannot justify a move, explain the missing link.
3. Check the result using units, a second representation, a counterexample or a limiting case. Then hide the example and ask for an independent attempt.
4. Save the failure as a test. Compare both reports using the same goal. Also run the improved rule on a second discipline. Check a sample of non-flagged lessons for missed defects.
5. Review the later attempt separately. A learner who recalls the earlier answer but fails under a small change in assumptions has identified a missing task. Add it and rerun the blind review.

A count measures the presence of evidence. Establishing that learners retain and transfer the idea needs actual learner observations. Do not equate agreement between models with that result.

## Split the work and repeat

Use separate roles for a large field. Give each author a bounded scope and a shared set of prerequisite IDs. Keep the exercise reviewer in a separate context with access only to a blind packet. Never give authors external course outlines, pages, example text or a competitor's lesson as generation input.

| Role | Receives | Returns |
| --- | --- | --- |
| Curriculum editor | Audience, outcomes, existing skill graph | Entry assumptions, observable decisions and a new problem that requires each one |
| Subject author | Approved decisions, allowed factual leads, existing lesson IDs | Original explanation, problem, feedback, cards, review variant, exact teaching evidence |
| Prerequisite reviewer | Directed path, teaching passages, discovery report | First unexplained word or operation, affected prompt and proposed repair |
| Blind solver | Shuffled questions with no teaching text or keys | Answers, reasoning, ambiguity flags and missing assumptions |
| Integration reviewer | Findings, proposed corrections, previous report | Counterexamples, regression tests, comparison by outcome and a release decision |

The lesson review has three passes. First, trace every symbol without relying on what a specialist would infer. Next, try a different representation or a nearby failure case and explain which assumption changed. Finally solve a new problem without the example visible and check whether the feedback explains the first mistaken step. Record which properties are observed directly. A static document cannot demonstrate how feedback changes after a wrong answer or how often a task returns.

Create a new directory outside the repository. For a pilot, replace the field flag with one or more `--course` flags. A blank packet should fail verification.

```sh
python -m osblp.review_packets content/workspace.json --field field-math --size 12 --out /tmp/round-a
python -m osblp.review_packets content/workspace.json --field field-math --verify /tmp/round-a
```

Give one file at a time to a solver. Preserve the course, revision, IDs and prompts. Each response needs an answer, reasoning and an explicit ambiguity decision. The verifier rejects missing, stale, duplicated, changed, ambiguous or disagreeing responses. Investigate disagreement before changing a key. The verifier checks the presence of reasoning, so a separate reviewer still needs to judge the reasoning itself.

For each defect keep a minimal failing example, state why it fails and show a corrected case that passes. Generalize the test to every applicable lesson when the rule is structural. When a mathematical assumption is specific to a task, use an executable counterexample in the [assessment tests](../python/test_assessment_regressions.py). Update the authoring brief or template that produced the defect. Reissue affected packets, rerun the comparison and test a different subject. Record unresolved issues separately from completed checks. Revisit the goals if a new draft passes them but leaves a transfer problem unsolved.
