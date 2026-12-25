# Explanations need a place in the lesson

A run explains every term before its first use. Fixed rules put a missing explanation in front of the sentence that needs it. If only a later part of the lesson uses the word, the explanation went to the end of the introduction. A sample review of a finished course named this as its most frequent weakness: definitions stand in a row like entries of a dictionary, and the beginner does not see what they are for.

## How often it happens

An explanation counts as loose if it ends the introduction without a further sentence of the example or stands right behind another explanation.

| Course | New lessons | Introductions that end with an explanation |
| --- | --- | --- |
| Networks | 261 | 137 |
| Databases | 175 | 85 |
| Algorithms | 209 | 92 |
| Signals and systems | 248 | 127 |
| Operating systems | 221 | 96 |
| Digital logic | 232 | 99 |
| Probability | 124 | 65 |

Two thirds of the lessons on networks had at least one loose explanation, and some had more than ten.

## Three ways to repair it

The author of the new step [Join](../../../factory/prompts/join.md) gets the introduction, the text after it and the sentences that must stay. It ties each explanation to the example or moves it to the place in the text where the word is needed.

| | Before | Large model | Medium model |
| --- | --- | --- | --- |
| Lessons that break a rule at the first try | | 2 of 45 | 43 of 57 |
| Cost per lesson in US dollars | | 0.037 | 0.011 |

The medium model mostly used a word before its explanation. Its corrections would cost more than it saves, so the large model does this step. Better instructions for the step that writes the missing explanation cannot solve the problem, because that step sees only the word and not the plan of the lesson.

## Blind comparison

A judge per subject read twelve random lessons in both versions, in random order and without knowing where they came from.

| | Networks before | Networks after | Probability before | Probability after |
| --- | --- | --- | --- | --- |
| Better version | 0 | **12** | 1 | **11** |
| Clear, 1 to 10 | 6.8 | **8.4** | 6.7 | **7.9** |
| Places where a beginner gets stuck, per lesson | 3.3 | **1.6** | 2.9 | **1.2** |

The new versions held no error. One old version did, because it left out the link between a definition and a count. The judges gave the same reason almost every time: the better text explains a word at the moment when the example needs it and uses it in the next sentence with a number or a name.

## Decision

The step runs in every course after the terms are settled. The courses that are already published get it as well with the word `join` in a [line](../../course-run.md#a-line-of-courses). Rules check that no sentence of a term, no number, no formula and no program gets lost.

## Limits

- 24 pairs in two subjects are a small sample, and the judges belong to the same model family as the author.
- Nobody has tested the texts with learners yet.
