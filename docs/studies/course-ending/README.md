# An ending in the words of the course

A course ends with a case study and some transfer tasks. Most of them were written before the course grew. So a learner who finished all lessons met words there that no lesson had taught. 310 of the 431 university courses still have no transfer tasks at all, and 13 courses explained 29 terms only in their ending.

## Method

A new stage gives one run the finished lessons and the published ending. It may change the words and nothing else: every number, decision and card stays at its place. A separate run compares both versions, solves each task again and proposes repairs. The prompts are [ending](../../../factory/prompts/ending.md) and [ending-review](../../../factory/prompts/ending-review.md).

We tried it on a small course in economics and on one in optics. A judge then got both versions of each text in both orders and did not know which one was new. We also counted the technical words in the ending that no lesson explains and what the later stages still had to settle.

## Result

| | Economics, old | Economics, new | Optics, old | Optics, new |
| --- | --- | --- | --- | --- |
| Votes of the judge | 0 | 2 | 0 | 8 |
| Technical words without an explanation | 13 | 1 | 28 | 0 |
| Words that the stage for terms has to settle | 26 | 15 | 52 | 18 |
| Sentences that this stage has to add | 9 | 4 | 23 | 6 |
| Open points at the end | 2 | 0 | | |

The stage costs about 0.40 dollars per course.

## Decision

Every run of `course_run` now has this stage after the closing problem. A text that stays disputed gets its old words back.

## Limits

Two courses, and the judge is a language model of the same provider. No learner compared the versions. The words were counted by a rule that knows neither every form of a word nor its meaning.
