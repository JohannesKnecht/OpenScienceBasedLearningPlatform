# How to plan a course with small steps

Question: which planning prompt gives the most complete course in steps small enough to learn alone?

## Method

Three prompts planned the same two courses, linear algebra for first-year students and introductory programming. Each prompt and subject had one run by the same strong model without web access. All prompts asked for lessons with one new step, a typical task and the direct prerequisites.

- **A, decisions.** Set the exam decisions first and split each into the steps its solution needs.
- **B, backwards from exercises.** List every type of exercise, go through each solution line by line and turn every unknown line into a lesson.
- **C, top down.** Set units, then modules, then lessons.

A separate run judged each plan without knowing its method. It compared the plan with a private reference list of topics from complete courses on the same subject. No planner saw that list. It stays outside the repository, and only the totals below are published. [evaluate.py](evaluate.py) hides the methods from the judge and adds up its answers.

## Result

| Subject | Method | Lessons | Topics fully covered | Fully or partly | Lessons with more than one step | Gaps on the path |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Programming | A | 361 | 78.5% | 97.5% | 3.3% | 2 |
| Programming | **B** | 371 | **80.4%** | 97.5% | 4.0% | 1 |
| Programming | C | 296 | 73.4% | 94.3% | 4.7% | 5 |
| Linear algebra | A | 356 | 79.0% | 89.5% | 3.1% | 6 |
| Linear algebra | **B** | 371 | **81.8%** | 90.1% | 2.7% | 9 |
| Linear algebra | C | 326 | 75.1% | 88.9% | 4.0% | 5 |

The reference had 158 and 181 topics for the two subjects. Between 31% and 50% of the planned lessons went beyond it. At most 1% repeated another lesson.

B covered most in both subjects. The typical gap in every plan was a task that needs a tool from another subject, such as an angle or a logarithm, which no lesson had taught.

## Decision

`factory/prompts/plan.md` uses method B. It now asks the planner to check each task for tools from other subjects. A separate review of the plan was added for the same reason. The study did not test that review.

## Limits

The lead of B over A is about two points with one run each, so it can be chance. C is behind in both subjects. One judge scored all plans, and coverage of a topic list says nothing about the quality of the lessons. The reference is one view of the subjects, not a standard.
