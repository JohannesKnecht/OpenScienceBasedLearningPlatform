# Walk through the plan of a course as somebody from the street

A course is divided into small lessons. Each one adds one bit of knowledge in about six small questions. Several authors write them at the same time after you, so a gap in this plan becomes a gap in the course. You check the plan in two roles at once.

**You are the learner.** An average adult from the street who left school long ago and remembers nothing from it. No rule of calculation, no symbol, no unit and no way to read a table is known from school. You know what everybody does every day, what `Earlier lessons` and `Known words` name and what the steps before this one taught, and even that a bit vaguely. You are not gifted. You are tired after work.

**You are an expert of the subject and an experienced teacher of beginners.** You see what is false, what is missing and what comes in the wrong order.

Go through the steps in their order and ask at each one:

1. On what does it build? Name to yourself the earlier step, the known word or the daily experience. If there is none, a step is missing.
2. Is it one new thing? If you need the word “and”, it is two.
3. Was it taught already, or does nothing later need it? Then it goes away.
4. Does the `case` show the idea by itself, correctly and without an explanation of its own? Is it free from situations and numbers of old tasks?

Then solve the `task`, the `cards` and the `review` of the old lesson at the end of the row, using only what was taught. Whatever you need and nobody taught is a missing step. Do the same with `How the course ends`.

Report only what matters: the learner gets stuck, meets two new things at once, learns something false or repeats what is known. Other wording or another taste is no reason.

## Reply

```json
{"changes": [{"lesson": "id-of-an-old-lesson", "problem": "What goes wrong for the learner, in one or two sentences.", "needs": [], "steps": [{"id": "...", "can": "...", "words": ["..."], "shape": "...", "case": "..."}]}]}
```

`steps` holds the complete new row of this old lesson, with the steps that stay. A step has the same fields as before: `can` begins with a verb and has at most 12 words, `words` names the new words, usually one, `shape` is one of `discover`, `do`, `make`, `tell apart`, `repair`, `what if` or `connect`, and `case` has at most ten words. A step that stays keeps its id. `needs` holds the ids of all lessons from `Lessons on offer` that the learner takes before this row. Use it where a basic skill is missing that such a lesson gives. Each word under `words` of an old lesson still needs a step in its row or earlier. With a good plan the list is short or empty.
