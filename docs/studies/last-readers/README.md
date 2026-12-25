# Who reads a finished course last

Every module is tested by a run that solves its tasks without the key. After this test the lessons still change. Words get explanations, sentences move and the installation on trial asks for repairs. Nobody read the final lessons as a whole. A sample review by hand found one clear stumbling block in every second or third lesson. This study asks who should read the finished lessons and how many of them. The result is the last step of [`course_run`](../../course-run.md).

## Method

The new step has two roles. A reader gets whole lessons with the words that earlier lessons explained. It calculates everything, reads as a beginner and proposes exact replacements. A skeptic sees the lessons and the findings and tries to refute each one. The prompts are [proofread](../../../factory/prompts/proofread.md) and [refute](../../../factory/prompts/refute.md).

Several readers got the same lessons of two finished courses, 30 lessons and 12 transfer tasks from *Probability for Computing* and 20 lessons from *Operating Systems*. They differ in the model, in its effort and in the number of lessons per request. All findings went to one skeptic in random order and without the name of the reader. The skeptic also marked which findings describe the same problem. We count problems that hold up.

## Which reader finds the most

| Reader | Lessons per request | Problems, Probability | Cost | Problems, Operating Systems | Cost |
| --- | --- | --- | --- | --- | --- |
| Large model | 8 | 8 | 0.66 | | |
| Large model, high effort | 8 | 12 | 1.00 | | |
| Large model | 4 | 10 | 0.84 | | |
| Large model, high effort | 4 | **17** | 1.12 | **15** | 0.78 |
| Medium model | 8 | 10 | 0.36 | | |
| Medium model, high effort | 8 | 13 | 0.69 | | |
| Medium model | 4 | 13 | 0.45 | 9 | 0.29 |
| Medium model, high effort | 4 | **17** | 0.84 | 13 | 0.49 |
| All readers together | | 34 | | 20 | |

The cost is in US dollars.

- A reader of four lessons finds more than a reader of eight. More effort helps as well.
- The medium model finds as much as the large one for two thirds of the price.
- A second reader with the same settings adds little. Two rounds of the medium model with normal effort found 15 problems in Probability, one round with high effort found 17 for the same price.
- With maximum effort the large model gave no answer within seven minutes, so we stopped it.
- No reader finds everything. The best one sees half of the known problems.

Nearly all problems are stumbling blocks. Examples are a letter that nobody named, "the table shows" without a table, one thing under two names, and definitions in a row at the end of an introduction. Only one of the 54 problems was serious. The text claimed that two fair bits are always independent.

## Which skeptic decides well

Two cheaper skeptics judged the same 159 findings again. The first one used high effort.

| Skeptic | Same decision as the first one | Cost |
| --- | --- | --- |
| Large model, high effort | | 1.20 |
| Large model | **150 of 159** | 1.06 |
| Medium model | 138 of 159 | 0.60 |

The large model with normal effort decides like the first skeptic in 94 of 100 cases. It also writes the better replacements, because it sees the errors of another model with fresh eyes. A course needs one skeptic for two readers.

## The first whole course

The step then read all 228 lessons of *Probability for Computing* and after the corrections the 100 changed ones again.

| Round | Lessons | Findings | Upheld | Serious | Cost | Cost per upheld finding |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 228 | 191 | 143 | 7 | 10.2 | 0.07 |
| 2 | 100 | 59 | 41 | 2 | 4.1 | 0.10 |

So four lessons in ten had something to improve, although every module had passed its test. The second round still finds almost as much for its money as the first, so it stays. Both together cost 0.063 US dollars per lesson. Of the 184 corrections 181 fitted the rules. The author got the other three.

In the first round the skeptics upheld 63 confusing places, 41 statements that are wrong or need a condition, 21 sentences without a connection to their neighbours, 9 unexplained words and 9 others. Most of the loose sentences came from the step that explains single words. The [study on needed explanations](../needed-explanations/README.md) shows how to avoid them.

## Rules that let the writer avoid the faults

The first course showed which faults return. So we wrote nine short sentences into the prompt for the introductions, [review](../../../factory/prompts/review.md). A rule names every condition that it needs. One thing keeps one name. The text says what each letter stands for and what a calculation is after. Each case that starts is finished.

The same writer explained 35 lessons in six modules of *Linear Networks and Circuit Dynamics* and *Linear Algebra II* with the old and with the new prompt, twice each. The facts, the examples and the tasks were the same. The reader and the skeptic from above went through all versions. In addition a judge compared the two versions of each lesson without knowing which prompt wrote them.

| | Old prompt | New prompt |
| --- | --- | --- |
| Problems that hold up in 70 introductions | 29 | **23** |
| of these confusing places | 10 | **5** |
| of these wrong statements or missing conditions | 9 | 7 |
| of these unexplained words | 10 | 11 |
| Votes of the judge | 26 | **44** |
| Words per introduction | 282 | 291 |

Both draws point the same way, with 21 to 14 and 23 to 12 votes. The new prompt costs the same, so it replaces the old one. Most votes were narrow, and the rules do not replace the last reader.

## Decision

- All lessons are read, not a sample. A correction in every second lesson is too much to leave the others unread. Both roles together cost about a quarter of what it costs to write a lesson.
- One reader gets four neighbouring lessons and each transfer task that ends with them. The medium model reads with high effort: `export FACTORY_MODEL_PROOFREAD=sonnet FACTORY_EFFORT_PROOFREAD=high`.
- The skeptic is the large model with normal effort. It gets the findings of two readers and may improve a change.
- Rules put each confirmed change into the draft. They check the length of the text, the sentences that explain a word, the numbers and the accepted answers. A change that breaks a rule goes back to the skeptic once. After that the author gets it.
- Lessons that changed are read once more. Every published course that goes through the step Join is read as well.
- `proofread.json` in the run folder lists all findings with their changes.

## Limits

- The number of problems is what the readers of one model family found together. Nobody knows how many remain.
- The first skeptic serves as the truth for the other two. It can be wrong itself.
- *Probability* was read before its last repairs, *Operating Systems* after the step Join. The two samples are not a comparison of the courses.
- The comparison of the two prompts covers 35 lessons. A first reading of these versions showed the parts of a lesson in the wrong order, so it does not count.
- No learner took part.
