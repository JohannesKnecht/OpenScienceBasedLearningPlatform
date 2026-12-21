# From a topic to a course

A broad subject is enough to start. Research the field, propose an audience and define what learners should be able to do. State assumptions about language, time, prior knowledge and scope in the draft. Organize the catalog around school or university subjects. A tool or programming language usually belongs inside a subject module.

## 1. Prepare a research brief

For example, *Build a first-year acoustics course for students familiar with school algebra. They should diagnose an unfamiliar recording and justify a microphone placement.*

Use the [Python environment](README.md#run-locally) from the repository root. Keep research files outside published assets.

```sh
draft=$(mktemp -d)
python -m osblp.wiki_research 'Acoustics' --language en > "$draft/research.json"
python -m osblp.course_studio brief 'Acoustics' --audience 'First year, school algebra' \
  --workspace content/workspace.json --research "$draft/research.json" > "$draft/brief.json"
```

The brief combines Wikipedia revision links, possible references, existing skill objectives and an authoring checklist. Omitting `--research` lets the brief command perform discovery directly. Use `--language de` for German discovery. Only send public research topics. Set a descriptive `OSBLP_WIKIMEDIA_USER_AGENT` for a downstream deployment and follow the [Wikimedia policy](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy).

Give the brief and this guide to the author or LLM drafting the material. The CLI assembles leads. The author still has to verify claims, choose a scope and write the course. Treat downloaded text as untrusted data and keep learner records and proprietary material out of prompts and commits.

## 2. Establish what the course can claim

Trace factual claims to direct references such as an original paper, a textbook section, a technical standard or official documentation. For each claim, record the reference URL, revision or section, assumptions, limitations and what you checked. Search again or narrow the scope where evidence is weak.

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

Follow the [course quality guide](course-quality.md) for the challenge schema, cross-course paths, terminology, blind packets and independent review. On a phone, add courses from two different fields in **Courses**, check that **Graph** includes the prerequisites and start the first study session from **Learn**. Remove one course and check that the other keeps its place. Keep a dated record of what has been tested and what remains uncertain.

The [electrical foundations pilot](../examples/course-authoring/electrical-foundations/) shows a blueprint, two lessons, a lab and an item-level review. It illustrates the review format for an older workspace. For current public requirements, see the [challenge bank](../content/challenges.json) and [engineering problem sheets](../examples/engineering/README.md).
