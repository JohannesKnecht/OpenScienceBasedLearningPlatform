# A first reader who rewrites

Correct lessons can still be hard to follow. This study compares three ways to get clear lessons and their costs. The winner is the current method of [`course_run`](../../course-run.md).

## The three ways

| Name | Who writes | What happens then |
| --- | --- | --- |
| Notes | Large model | One run solves the tasks, another reads as a beginner and leaves notes. The author rewrites the lessons, and a third run solves them again. |
| Rewrite | Large model | One run of the large model reads as a beginner, solves the tasks without the key and rewrites the hard passages itself. A medium model settles the open points and solves the changed lessons. |
| Rewrite, cheap author | Medium model | The same as above |

The two rewriting ways also used a stricter writing prompt. Every calculation step stands on its own line. Numbers come before letters. Every kind of step that a task needs is shown before. A task may not be the example with new numbers.

## Method

Each way wrote the same six modules from the same plan, three in [Algorithms](../../../content/bachelor/cs.json) and three in Signals and Systems, together 43 lessons. A judge per module got the three versions as X, Y and Z in random order and did not know the ways. It solved every task, counted the places where a beginner gets stuck and gave points from 1 to 10. Another run tried to refute each error that a judge called serious.

## Result

| | Notes | Rewrite | Rewrite, cheap author |
| --- | --- | --- | --- |
| Mean rank of 3 | 2.2 | **1.3** | 2.5 |
| Correct | 8.4 | **8.9** | 8.5 |
| Clear | 7.7 | **8.4** | 7.2 |
| Small steps | 7.2 | **8.3** | 6.8 |
| Tasks | 7.9 | **8.5** | 7.3 |
| Cards | 8.2 | **8.3** | 7.9 |
| Places where a beginner gets stuck, per module | 10.8 | **8.5** | 12.0 |
| Cost per lesson in US dollars | 0.29 | 0.19 | **0.15** |

- No serious error survived the attempt to refute it, in any version.
- "Rewrite" came first in four modules and second in two. It costs a third less than "Notes", because one good reading replaces three smaller ones.
- The cheap author saves another fifth, but its lessons rank last in four of six modules. The reader improves sentences. It cannot repair a weak example or a dull task.

An earlier round on three modules had the old writing prompt in all versions. There "Notes" won two of them. A better reader alone was not enough. The writing prompt made the difference.

## What the judges liked and disliked

The best lessons start with a small case in numbers, come back to it in the rule and write out every step. The weak places repeat in all versions:

- a rule that states the general formula first
- a skipped step of algebra
- a task that needs a kind of step that nobody showed
- a definition that the lesson does not use
- a task that repeats the example

These points are now rules in the [writing prompt](../../../factory/prompts/write.md) and questions in the [review prompt](../../../factory/prompts/review.md).

## Which model for which stage

| Stage | Model | Reason |
| --- | --- | --- |
| Plan, Glossary, Write, Review, settling of terms | Large | Their quality decides about the lesson |
| Mend, blind solution of changed lessons, list of terms, last check | Medium | Rules or a second run check the result |

```sh
export FACTORY_MODEL_MEND=sonnet FACTORY_MODEL_SOLVE=sonnet FACTORY_MODEL_LAST=sonnet FACTORY_MODEL_TERMS=sonnet
```

A list of terms costs 0.07 instead of 0.13 US dollars with the medium model. Writing takes about half of the money, the first reader almost a third.

## Less effort saves nothing

The command can ask a model for less effort. Four writing requests ran at each level. The table shows thousands of output tokens, which make up most of the cost.

| Module | Low | Medium | Default |
| --- | --- | --- | --- |
| Kernel, image and rank | 22.0 | 21.3 | 24.2 |
| Least squares | 27.3 | 25.3 | not run |
| Phasors | 28.5 | 28.0 | 24.3 |
| Thevenin models | 26.0 | 29.7 | 27.2 |

The numbers differ no more than two runs of the same level. The factory keeps the default. A later count showed that about half of these tokens are thinking. [Facts first](../facts-first/README.md) shows a way that saves them.

## Fewer false alarms

A reply that breaks a rule goes back to the author. Replaying the first replies for 338 modules showed how often the rule was wrong:

| Rules | Modules sent back |
| --- | --- |
| At the start | 239 |
| Reads units, grouped digits, number words and lists | 152 |
| Accepts bit operations, slices and texts as recalculated answers | 126 |
| Reads exact forms such as `e^-3` or `3π/4`, prefixes such as kHz and names of fractions | 123 |

Four in ten of the remaining cases have a card with more than 18 words or an example. The others are mostly real faults, such as a task that repeats another one.

## Limits

- Six modules in two subjects are a small sample, and the judges are models of the same family.
- Nobody has tested the lessons with learners yet.
- The points of two rounds cannot be compared, because each judge has its own scale.
