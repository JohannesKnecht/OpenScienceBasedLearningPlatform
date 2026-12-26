# The first two courses with small lessons

The [earlier study](../small-lessons/README.md) proposed an action on each screen and a target of five to seven screens per lesson. We counted what was actually built. The measured [revision](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/commit/14d8225ac172b7e11a65c4afe6887f471492ade3) contains both English banks. Mathematics was released in [#229](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/229). Computer science was evaluated before release. Its numbers describe the experiment.

To reproduce the table in a separate directory, run the following from the repository root.

```sh
git fetch origin codex/cs-small-lessons
git worktree add --detach ../measured-courses 14d8225ac172b7e11a65c4afe6887f471492ade3
python docs/studies/first-small-courses/count.py ../measured-courses
git worktree remove ../measured-courses
```

Running the counter without a path measures the installed courses instead.

| Measure | School mathematics | Introduction to computer science |
| --- | ---: | ---: |
| Original topic IDs retained as final checks | 40 | 47 |
| Additional lessons | 555 | 589 |
| Lessons including the final checks | 595 | 636 |
| Screens | 3,635 | 3,845 |
| Lessons with 5, 6, 7 or 8 screens | 68, 400, 121, 6 | 86, 438, 109, 3 |
| Review problems | 1,825 | 1,955 |
| Cards on additional lessons | 1,665 | 1,767 |
| English step bank in bytes | 2,734,924 | 3,192,446 |
| Same bank compressed with gzip at level 9 | 713,378 | 825,343 |

These are content counts. A lesson can involve further attempts after a miss. Six mathematics lessons and three computer science lessons run to eight screens. Check whether a learner needs to pause in those lessons. The storage figures cover the English step files only. Actual traffic depends on the selected courses, language and cache.

The earlier handover estimated an English authoring cost of $0.22 per small lesson including a second pass. There is no itemized record in this checkout to verify that estimate or to price translation and repairs. No new spend is inferred here.

## What we caught by trying wrong answers

* In a scarf program every arrangement of two red and two blue instructions used to pass. The evaluator compared the empty output of standalone expressions. [The fix](https://github.com/JohannesKnecht/OpenScienceBasedLearningPlatform/pull/234) protects the order. Rechecking all 24 tile placements left one correct color sequence out of six.
* A learner could get three lines showing 25 by replacing the fourth number with 3. The exercise now explicitly asks for three lines in total. Varying the numbers also distinguishes counting the requested output from counting lines with or without a plus sign.
* In three missing-name tasks the last noun always gave the answer. The revised examples change two counts and ask for the name that matches a particular value. Examples of a hidden starting value now show the whole program together.

An independent solver answered the revised exercises without their keys. The results check these particular cases. They cannot establish that the full course is sound or that learners retain and transfer more. Compare delayed performance on unfamiliar problems at the same goals, and watch beginners use both languages on phones before drawing that conclusion.
