# Facts first, texts last

The factory wrote each explanation twice. The author wrote a full lesson, then the [first reader](../first-reader/README.md) replaced almost every sentence of it. This study asks whether the first text is worth its price and tests a way without it. The new way is the current method of [`course_run`](../../course-run.md).

## Where the tokens went

- The first reader rewrote 636 of 645 lessons in finished courses. 83 of 100 sentences were new.
- A measured writing request spent 53 of 100 output tokens on thinking. Much of this was a complete draft of the lessons, so each text existed three times. Six reviews spent 51 of 100 on thinking.

An earlier study claimed that the model does not spend its tokens on thinking. That was wrong, because the factory did not count them at that time. Now each line of `usage.jsonl` has the number.

## Is the second text better than the first?

Two judges per module got both texts of a lesson with the same tasks, in random order, the second judge with swapped sides. They did not know which text came first.

| | Lessons | First text | Second text |
| --- | --- | --- | --- |
| Older writing prompt, six modules of Computer Science and Mathematics | 47 | 0 votes | **94 votes** |
| Newer writing prompt, six modules of Electrical Engineering and Mathematics | 27 | 1 vote | **53 votes** |

With the newer prompt the second text got 8.0 of 10 points for clarity, the first 6.6. A beginner gets stuck 2.0 times per lesson in the second and 3.7 times in the first. The judges name the same reasons in both rounds. The second text calculates with small numbers, writes one step per line and shows the special case or the step backwards that the tasks need. Its writer has just solved both tasks without the key. The author knows the solution and does not notice what is missing.

So the second text has to stay, and the first one is the waste.

## The way without the first text

| Step | Before | Facts first |
| --- | --- | --- |
| Author | Introduction, explanation, example, cards, tasks | Example, cards, tasks and the facts of the explanation in 20 to 60 words |
| First reader | Solves the tasks, notes where a beginner gets lost, rewrites these texts | Solves the tasks, then writes the introduction and the explanation |
| Both | | One more sentence asks to think only about calculations and decisions and not to draft the reply |

Both ways took the same plan for six modules with 35 new and 8 published lessons, three modules of Electrical Engineering and three of Mathematics. The judges saw the whole lesson with example, cards and tasks after the first review. Again there were two judges per module with swapped sides.

| | Before | Facts first |
| --- | --- | --- |
| Votes in Electrical Engineering | 13 | **25** |
| Votes in Mathematics | 6 | **26** |
| Clear, 1 to 10 | 7.2 | **7.8** |
| Tasks, 1 to 10 | 7.4 | **7.9** |
| Places where a beginner gets stuck, per lesson | 3.1 | **2.5** |
| Findings that go back to the author | 49 | **21** |
| Output tokens of the author, in thousands | 147 | **87** |
| Output tokens of the first reader, in thousands | 76 | 76 |
| Cost per module in US dollars | 0.92 | **0.70** |

Both judges preferred facts first in 20 lessons and the old way in 4. They disagreed in 11.

The new way costs a quarter less and is better at the same time. The author leaves out texts that nobody reads. The reader has no old text whose structure it would keep.

Where the old way won, the new explanation packs several kinds of tasks into one text. The tasks are then well prepared, but the text is dense. This often means that the plan put too much into one lesson.

## Can a smaller model settle the terms?

Another stage decides for each unexplained term whether an earlier lesson covers it. 16 finished requests with 248 terms ran again with smaller models. The decisions of the large model are the reference here, and nobody has judged the differences yet.

| | Large | Medium | Small |
| --- | --- | --- | --- |
| Same decision | | 204 | 166 to 182 |
| Gaps that it misses, of 146 | | 25 | 23, majority of three runs |
| Gaps that the large model does not see | | 11 | 23, majority of three runs |
| Cost per request in US dollars | 0.090 | 0.059 | 0.006 |

A missed gap leaves a word without an explanation. A [later study](../needed-explanations/README.md) asked judges which words need one. It found that the large model explains too much, and gave this stage to the medium model with a better prompt.

## Limits

- One model family wrote and judged all texts. No learner took part.
- The judges saw the lessons after the first review. Later stages repair some weak places in both ways.
- The sentence about thinking and the new division of work changed at the same time. In four single requests the sentence alone saved 7 to 29 of 100 output tokens. Its effect on quality was not judged alone.
- Each way ran once per module.
