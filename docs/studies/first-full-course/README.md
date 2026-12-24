# The first full course from the factory

The factory built the course Databases (`cs-databases`) from 10 to 185 lessons. This page records what each stage found, which model wrote best and which rules changed. The published lessons kept their IDs, answers and cards.

## What each stage found

| Stage | Result |
| --- | --- |
| Plan | The first plan had 152 lessons. A separate reviewer named 28 missing or misplaced steps. The corrected plan has 185 lessons in 32 modules. |
| Glossary | 474 terms, each with one sentence and one first lesson |
| First blind solution | About 34 findings in 22 modules, mostly tasks with a second defensible answer |
| Second blind solution | 2 small findings in 21 modules |
| Third blind solution | 2 cards with a second defensible answer |
| Final problem | 2 unclear sentences, then none |

One blind solution is worth its price. The second one still found faults that the repairs had caused. The third one found almost nothing, so three rounds are the upper limit.

## Which model should write

Three settings wrote the same two modules. A judge scored them without knowing the setting.

| Setting | Rank in module 1 | Rank in module 2 | Cost per module |
| --- | --- | --- | --- |
| Large model, normal effort | 1 | 1 | 0.40 to 0.50 US dollars |
| Large model, low effort | 2 | 2 | about the same |
| Medium model | 3 | no valid reply | about half |

The large model with normal effort writes the lessons. Low effort saved nothing, because most of the cost is the request itself. The medium model set easier tasks that copy the example.

Fresh model calls without tools also replaced agents with tools. An agent spent about 80,000 tokens before its first useful word, a plain call about 1,200.

## Explaining each term once

The first version asked for an explanation in every module that used an unexplained term. It produced 404 sentences for 252 terms. The word "row" was explained seven times. Introductions became word lists. These rules replaced it:

1. A term is asked for only in the first lesson of the course that needs it. Later lessons point there. The first round then had 288 terms instead of 514.
2. A term that only a closing task needs goes into the lesson with the closest topic. Before that, the last lesson of the course collected all of them.
3. The first explanation counts. A later sentence for the same term is replaced by a pointer. The second round fell from 79 to 6 open terms.
4. A decision that a word has its everyday meaning holds for the whole course.

A lesson that trains a method often had no named idea. 28 of 175 new lessons were affected. The inventory check in CI rejected them, and rightly so. A separate request now names each such step, for example "left anti-join" or "independence assumption".

## Making lessons easy to understand

Correct lessons can still be hard to follow. The glossary stage gave each introduction a set of fixed sentences, and many introductions read like word lists. A separate run played a 17-year-old beginner and read 20 random lessons of the course once. It rated them without knowing which version it saw. The writer saw the reader's notes only in the last version.

| Version | Flow (1 to 5) | Clear (1 to 5) | Exercise solvable | Hard places | Sentences without use |
| --- | --- | --- | --- | --- | --- |
| First text | 2.75 | 3.40 | 19 of 20 | 153 | 25 |
| Rewritten without the notes | 3.50 | 3.75 | 20 of 20 | 118 | 11 |
| Rewritten with the notes | 3.55 | 3.95 | 20 of 20 | 122 | 7 |

The version with the notes won and became the stages Read and Clear. New lessons now also start with a tiny concrete case, because the same rule stands in the writing prompt. The remaining hard places are mostly in lessons with many new terms, such as locks and transactions. Such a lesson should be split in the plan.

## Limits

- One course and two modules are a small sample. The same version now builds courses in computer science, mathematics and electrical engineering, and their numbers belong here next.
- The judge and the authors are models of the same family. Nobody has tested the course with learners yet.
- Two of the 175 recalled source articles did not exist. The link check found them.
- The term check finds words, not ideas. A person should still read a sample of the lessons.
