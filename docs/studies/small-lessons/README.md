# Small lessons instead of long ones

The goal of this app is that anybody from the street learns with it every day, enjoys it and in the end can do what a university degree teaches. The published lessons do not serve this person yet. We measured them. Half of all lessons have more than 204 words before the first own thought, in the extended courses even more than 417. A lesson brings three new terms in the median and up to 26. This study asks for a better form. It has three parts: what research knows, a trial with 15 lessons and a blind comparison of two writers.

## What research knows

Six runs searched for studies, each on one question. Two other runs checked all 104 statements against the sources. 60 hold, 41 hold in part, one is wrong and two could not be checked. These are the decisions that follow.

| Decision | Evidence |
| --- | --- |
| Full help at the first contact, less help as soon as the learner succeeds alone | Beginners learn more with much help (d = 0.51), advanced learners with little help (d = 0.43 the other way), [60 experiments](https://doi.org/10.1016/j.learninstruc.2025.102142) |
| Show a worked case first when the idea is a method, a sign or a name | Worked examples in mathematics, g = 0.48, [55 studies](https://doi.org/10.1007/s10648-023-09745-1) |
| Start with a guess only if daily life is enough to answer it. The guess has no score and gets its answer at once | Questions before the text help for what they ask (g = 0.54) and hardly for the rest (g = 0.04), [97 effects](https://doi.org/10.3758/s13423-023-02353-8) |
| Small pieces, one after another, at the pace of the learner | [56 studies](https://eric.ed.gov/?id=EJ1217373) on dividing a text, small to medium gains |
| The learner acts on every screen | Learners who practise more learn more than those who read more, [one large course](https://doi.org/10.1145/2724660.2724681). Active courses at universities, 0.47 standard deviations, [225 studies](https://doi.org/10.1073/pnas.1319030111) |
| Every answer gets a reason and not only a verdict | Explanations g = 0.49, the right answer alone 0.32, right or wrong alone 0.05, [40 studies](https://doi.org/10.3102/0034654314564881) |
| Feedback speaks about the matter and never about the person | More than a third of all feedback lowered performance, most of it when attention moved to the person, [607 effects](https://doi.org/10.1037/0033-2909.119.2.254) |
| No jokes, side stories or pictures without a use | Interesting details without a use lower learning, [58 studies](https://doi.org/10.1007/s10648-020-09522-4) |
| Go from the thing to a picture and then to the symbol | [A review](https://doi.org/10.1007/s10648-014-9249-3) of teaching from the concrete to the abstract |
| Three to four problems on the first day, the others on later days. Mix kinds that people confuse | Mixed practice, 61 against 38 percent a month later, [54 classes](https://eric.ed.gov/?id=EJ1237752). Spacing in mathematics g = 0.28, [27 studies](https://files.eric.ed.gov/fulltext/ED505642.pdf) |
| Recall once after the lesson and then on at least three later days | [Three experiments](https://doi.org/10.1037/a0023956) on how often and how late to recall |
| Another problem on each later day | Different questions about one idea transfer better than the same one again, [four experiments](https://scholars.duke.edu/publication/1292911) |
| Count all days with a lesson and never take them back. No points, no ranks, no clock | A broken streak discourages, [seven studies](https://doi.org/10.1093/jcr/ucac029). Expected rewards lower the interest, [128 experiments](https://doi.org/10.1037/0033-2909.125.6.627) |

The cards follow the twenty rules of formulating knowledge by Piotr Wozniak (1999). They are the advice of an expert and no experiment. We kept the ones that fit cards with a self rating: understand first, one small fact per card, short wording, no lists, no pairs that are easy to confuse. We leave out gaps in sentences, because a question with an answer needs more recall. In 15,879 published cards we counted 950 answers with more than 14 words, 99 questions for a yes or no, 82 cards that say “here” or “in this model” and 74 that ask for a list. The rules in [screens.py](../../../python/osblp/screens.py) now stop these.

Nearly all of this evidence comes from pupils and students. We found no number for how many new things fit into one lesson. In mathematics the gain from recall is small (g = 0.18) and the interval includes zero.

## The trial

15 published lessons from five courses (algorithms, operating systems, digital logic, optics, economics) became rows of small lessons. Each small lesson has about six screens with one question each. The learner chooses, types, sorts, matches or taps a part of a picture. A run without the key answered every question. A strict reader then took the part of the learner and noted each place where this person would stop. We compared two versions of the instructions and two writers.

| | Version 2, medium model | Version 2, large model | Version 3, medium model | Version 3, large model |
| --- | --- | --- | --- | --- |
| Small lessons | 140 | 124 | 153 | 146 |
| Cost of writing in dollars | 2.96 | 6.73 | 3.80 | 8.29 |
| Words per screen | 16 | 25 | 16 | 21 |
| Screens per lesson | 6.1 | 6.1 | 4.9 | 5.8 |
| Places where the reader stops, per lesson | 0.95 | 0.48 | 0.44 | **0.29** |
| Questions where solver and key differ | 3 | 0 | 0 | 1 |

One published lesson became about ten small ones. The strict reading cost about 2.50 dollars per version. Most of the places that it found in version 3 were a missing step (10), a sentence that is not quite true (9) and a word without an explanation (9).

## Which model writes

A judge got both versions of the same lessons from economics and operating systems. It did not know which model had written them, and each pair came in both orders. That makes 16 votes for each question.

| Question to the judge | Large model | Medium model |
| --- | --- | --- |
| Which one makes you think? | 16 | 0 |
| Which one do you enjoy more? | 16 | 0 |
| What will you still know in a month? | 16 | 0 |
| Which one do you understand without help? | 8 | 8 |

## How long the writer thinks

[German texts](../translation/README.md#small-lessons) do not get better when the large model thinks longer. So we asked the same for the English lessons. The large model wrote 59 small lessons from school mathematics and computer science twice from the same plan, once with high and once with low effort. A judge compared both versions of each lesson in both orders before anybody had repaired them.

| | High effort | Low effort |
| --- | --- | --- |
| Better lesson, 118 votes | **74** | 44 |
| Places where the learner would stop | **86** | 123 |
| Wrong statements or keys | **2** | 9 |
| US dollars per lesson | 0.070 | **0.058** |

Finding a good first case, fair wrong choices and a step that nobody misses takes thought. The author keeps high effort.

## A trial of the whole line

Since the first trial the app has learned more kinds of questions. Learners build a formula from tiles, fill in a table or tap every part that fits. Before all courses go through the factory, the first parts of four base courses went through every stage. A reader who had never seen the 61 new lessons then judged them as somebody without school knowledge. Points go from 1 to 10.

| | Lessons | Easy to follow | Joy | Stays | Findings |
| --- | --- | --- | --- | --- | --- |
| Measurement | 17 | 8.5 | 7.0 | 7.8 | 13 |
| Society | 10 | 8.6 | 6.9 | 7.8 | 6 |
| Geometry | 11 | 8.5 | 6.9 | 7.9 | 6 |
| Discrete mathematics | 23 | 8.2 | 7.0 | 7.7 | 9 |

One of the 34 findings was serious. A review said that a silent car fits an empty tank as well as an empty battery, but an empty tank does not make the engine silent. The others show what the first rules had missed. Each of them became a rule for [the author](../../../factory/prompts/screens.md) or [the readers](../../../factory/prompts/walk.md).

| Findings | Example | New rule |
| --- | --- | --- |
| 11 answers without understanding | Three dishes go and three stay, so whoever counts the wrong ones is right | The usual mistake leads to another answer |
| | All wrong lines contain “must be” | The parts that fit share no word that the others lack |
| 13 places to stop, 5 of them on cards | “the clue left of the last door” reads like a clue next to a door | Words that a text talks about stand in quotation marks |
| 5 dull places | The task asks for the same move as the last screen with other names | The task differs in what the learner has to think |
| 5 wrong statements | “Two of these four are missing” in a table with six places | The solver without the key also reports statements that contradict another screen |

No kind of question stands out. Tapping had 9 findings on 153 screens, choices 6 on 161, typed answers 6 on 109, tables 3 on 40 and tiles 2 on 12. Sorting and matching had none on 35. We have not measured yet what the new rules change.

## Decision

The large model plans, writes and reads strictly, always with high effort. The medium model solves without the key. The [stage for small lessons](../../course-run.md#small-lessons) follows version 3.

## Limits

No learner took part yet. The solver, the strict reader and the judge are language models of one provider, and the reader is stricter than most people. The trial covers five courses and no course from school mathematics. The number of findings also depends on how long a reader looks. As soon as learners share their results, the first try on a later day should decide what stays.
