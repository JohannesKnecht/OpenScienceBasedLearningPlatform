# Start where the new things begin

The courses start from nothing. An adult who can add and subtract, or who has programmed before, would spend weeks on things that they know. In our next version of the course on computer science, 5 topics of school mathematics come before the second topic, and 30 come before the project at the end of the Python part. This study asks how the app can find the topic where the new things begin with a few problems, and what it does about its own mistakes.

## What is known

**Help that beginners need can slow down people who know the subject.** A [meta-analysis](https://doi.org/10.1016/j.learninstruc.2025.102142) by Tetzlaff, Simonsmeier, Peters and Brod (2025) with 5,924 participants found this again and also found that the two mistakes are not equal. Beginners lose more without help than experts lose with it. So the app should skip known topics, and in doubt it should start too early.

**A test need not be hard to be precise.** A test that adapts to the learner usually asks what this person solves with a chance of 50 percent. That tells the most but feels like failing. [Eggen and Verschoor (2006)](https://doi.org/10.1177/0146621606288890) showed that easier problems cost little precision.

## Method

The [simulation](../../../frontend/scripts/place-lab.mjs) lets learners with a known state take the search. Its way `search` runs [the code of the app](../../../frontend/src/lib/placement.ts). A course has 12, 40 or 90 topics. A learner misses 12 percent of the problems about topics that they know and solves 7 percent of the others by luck.

| Learner | What this person knows |
| --- | --- |
| rusty | The first topics well, the last ones not at all. In between it varies |
| holes | Everything up to a border, but one topic in ten is missing |
| sharp | Everything up to a border |
| little | At most the first topics |
| beginner, expert | Nothing, or everything |

We compared three ways.

- **Climbing** asks about one topic after the other until the first miss.
- **Halving** always asks about the middle of what is left and trusts each answer.
- **The search** keeps a weight for each place in the list: how well do all answers so far fit somebody who knows the topics up to there? It asks about the topic that the learner solves with a chance of about 60 percent. At the end it takes a low place among those that fit.

The first problem is always about the second topic, so it is easy. No way asks more than eight problems, except climbing.

Two numbers show the mistakes. **Gaps** are skipped topics that the learner does not know. **Known topics once more** lie behind the start, although the learner knows them. A gap costs more, because later lessons build on it.

## Result

The table shows 40 topics and 4,000 learners per row.

| Learner | Way | Problems | Right | Three misses in a row | Gaps | Known topics once more |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| rusty | **search** | 6.3 | 65 % | 0 % | 1.4 | 4.8 |
| | halving | 6.3 | 53 % | 34 % | 2.3 | 2.8 |
| | climbing | 6.3 | 84 % | 0 % | 0.0 | 15.2 |
| holes | **search** | 6.1 | 63 % | 0 % | 1.6 | 4.8 |
| | halving | 6.2 | 50 % | 37 % | 2.2 | 2.5 |
| | climbing | 4.5 | 78 % | 0 % | 0.0 | 14.4 |
| sharp | **search** | 6.5 | 66 % | 0 % | 0.4 | 2.9 |
| | halving | 6.3 | 52 % | 37 % | 0.9 | 1.4 |
| | climbing | 6.8 | 85 % | 0 % | 0.0 | 14.1 |
| little | **search** | 3.8 | 35 % | 0 % | 0.7 | 1.9 |
| | halving | 6.3 | 28 % | 86 % | 2.4 | 0.3 |
| | climbing | 2.9 | 66 % | 0 % | 0.1 | 1.2 |
| beginner | **search** | 2.2 | 7 % | 0 % | 0.1 | 0.0 |
| | halving | 2.7 | 7 % | 13 % | 0.6 | 0.0 |
| expert | **search** | 7.7 | 88 % | 0 % | 0.0 | 8.3 |
| | halving | 6.0 | 88 % | 0 % | 0.0 | 5.2 |
| | climbing | 8.3 | 88 % | 0 % | 0.0 | 32.7 |

- **Climbing** is safe and useless for somebody who knows much. The first slip ends it.
- **Halving** finds a place, but learners who know a part of the course keep 1.4 to 3.4 times as many gaps as with the search. It also hurts. Of the people who know little, 86 percent miss three problems in a row, because a jump to the middle of the course is far too hard for them.
- **The search** takes the middle way. For fewer gaps the learner goes through about two more known topics than after halving.

With 12 topics the search leaves 0.4 gaps for a rusty learner, with 90 topics 3.4. Halving leaves 0.6 and 5.4.

**Our first version asked too much of people who know little.** It always looked for the most telling problem. Learners who know only the first topics then solved 37 percent of 7.4 problems, and 56 percent of them missed three in a row. Now two misses in a row end the search. For these learners this saves half of the problems and costs 0.3 more gaps.

## The app corrects itself

No search with eight problems finds each gap. So the skipped topics do not count as learned. They count as taken as known, and the app says so on the page of the course.

- From the next day on, the first round of a day that has room for a new lesson also has a question about a skipped topic that the plan of the learner needs. The topics that the learner missed in the search come first, then those closest to the start. This question is always a problem and never a card, because a word that somebody remembers says little about a whole topic.
- After a right answer the next question follows two weeks later. A topic that the learner solved in the search waits a week or longer for its first question.
- A right answer can be luck. So two misses in a row still open a skipped topic later on.
- After a miss the app says that both go through this topic step by step now, and its lessons come next. If the topic builds on another one that is still new, that one comes first, and the app says so. A learner who has never met the topic taps **This is new to me** and gets there without a guess. A topic with small lessons offers right there to skip it again, so a slip costs one more problem and not a week.

With such a question on each of 30 days, 0.2 of the 1.4 gaps of a rusty learner are left. In return, 1.5 topics open without need because of a slip.

## Other numbers

We changed one number at a time. The table shows a rusty learner and one who knows little, both with 40 topics.

| Change | Problems | Right | Gaps | Known topics once more | Little: right | Little: gaps |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **The app** | 6.3 | 65 % | 1.4 | 4.8 | 35 % | 0.7 |
| Problems with a chance of 50 % | 5.8 | 59 % | 1.6 | 4.4 | 33 % | 1.2 |
| … of 70 % | 6.9 | 73 % | 1.2 | 5.8 | 45 % | 0.4 |
| … of 80 % | 7.2 | 79 % | 1.3 | 7.7 | 48 % | 0.4 |
| The end after three misses in a row | 7.4 | 64 % | 1.3 | 4.3 | 39 % | 0.5 |
| At most 6 problems | 5.2 | 66 % | 1.4 | 5.2 | 36 % | 0.7 |
| At most 12 problems | 7.9 | 64 % | 1.4 | 4.2 | 35 % | 0.7 |
| The place in the middle of those that fit | 6.3 | 64 % | 1.9 | 3.8 | 35 % | 1.2 |
| A lower place | 6.2 | 64 % | 1.0 | 5.7 | 35 % | 0.4 |

The choice lies on a plateau. A chance of 70 percent feels a little better and leaves fewer gaps, but an expert then goes through 14 known topics instead of 8. More than eight problems bring almost nothing.

Problems with three options are a weaker measure than typed answers, because one in three guesses is right. With them 0.8 gaps instead of 0.2 are left after 30 days. So the problems at the end of our newer lessons have a typed answer wherever possible.

The commands behind the tables:

```sh
npm --prefix frontend run lab:place -- --topics 40 --runs 4000
npm --prefix frontend run lab:place -- --runs 4000 --way search --with chance=0.7
npm --prefix frontend run lab:place -- --runs 4000 --way search --luck 0.33
```

## Decision

- The start page offers **I know some of this** before a course with more than three new topics. Nobody has to use it, and a new learner needs only the button above it.
- The search asks at most eight problems and ends after two misses in a row. **This is new to me** is an answer like any other, so nobody has to guess.
- The app proposes a start and the learner decides. One topic earlier or later is one tap away. Nothing is stored before.
- The search asks only about topics of its own course. What the skipped topics build on in other subjects counts as known too. The page says how many topics of which subject these are, and the questions of the following days also look at them.
- At most one question a day checks the skipped topics. A miss opens the topic again.
- If only another subject needs a topic, the app says when the learner knows enough of it and goes on there.

## Limits

No person took part. Real knowledge has no single border, and the order of the topics in a course is only one of many. The learners `rusty` and `holes` show how much this costs, but nobody knows how people really differ. The numbers for slips and luck are assumptions. If learners slip twice as often, the search starts earlier and leaves fewer gaps, but 8 instead of 5 known topics come once more.

The simulation also knows no feelings. Somebody who skips much may lose the joy of easy lessons at the start, and somebody who starts too early may leave. The next step is to compare the first tries of real learners on skipped topics with these numbers, with their consent.
