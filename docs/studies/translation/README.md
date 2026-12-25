# Which model should translate the lessons

A translation can be correct and still sound foreign. This study compares four ways to translate lessons into German. The winner is the current method of [`course_translate`](../../translation.md).

## Method

Six parts of two courses were translated four times with the same prompts and the same list of German words. Two parts come from *How a Processor Executes a Program* and four from *Real Analysis I: Proof, Sequences and Series*. One run translated a part. A separate run compared it with the original and corrected it.

| Name | Translates | Compares |
| --- | --- | --- |
| A | Large model | Large model |
| B | Medium model | Large model |
| C | Medium model | Medium model |
| D | Small model | Medium model |

Three judges read two parts each. They got the four versions in random order next to the English text and did not know who made them. They gave points from 1 to 10 for the same meaning, for natural German and for texts that are easy to follow, and they listed errors. Another run tried to refute each error. Only the confirmed ones count here.

## Result

| | A | B | C | D |
| --- | --- | --- | --- | --- |
| Mean rank of 4 | **1.0** | 2.2 | 2.8 | 4.0 |
| Same meaning | **9.4** | 8.9 | 8.6 | 7.8 |
| Natural German | **8.8** | 8.1 | 7.9 | 6.3 |
| Easy to follow | **9.0** | 8.1 | 7.9 | 6.4 |
| Small errors | **3** | 10 | 18 | 24 |
| Serious errors | **0** | 2 | 1 | 7 |
| US dollars per million characters | 27 to 30 | 20 to 23 | 14.5 | **9** |

- A came first in all six parts and is the only one without a serious error.
- A costs about 0.085 US dollars per lesson. That is less than half of the cost of writing the lesson.
- A second reader of the large model does not repair a weak translation. It corrects errors but leaves stiff sentences.

The serious errors change what a learner takes away. One version turned an estimate around, so the terms of a series shrank by *at most* a factor instead of *at least* by it. Two said that the indices of a sequence approach 1, although the terms do. The small model called the tail of a sequence *Listenschwanz*, a word for linked lists.

## Decision

The large model translates and compares. The next cheaper way saves a quarter of the money and leaves three times as many errors.

## Numbers instead of long names

At first a reply repeated the name of each text, such as `degreeModules/cs-algorithms/units/quicksort/tutorial/steps/0/0`. These names took 9 to 15 percent of a reply and 34 percent in a course of many short questions. Now the request numbers its texts and the reply uses the numbers.

The same run of 240 lessons on algorithms showed one repeated fault. In 137 texts the model wrote 1; 2 and 5 where a sentence needs commas. German uses the semicolon only between decimal numbers and in formulas. The prompt now says so, and a rule corrects the rest.

## Limits

- Six parts of two courses are a small sample. Subjects with more running text, such as psychology, may give other numbers.
- The judges are models of the same family.
- No German learner has tested the texts yet.
