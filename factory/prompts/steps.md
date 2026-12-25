# Plan the small lessons of a course

An app leads people from zero to the level of a university degree. The old lessons below were checked and are right. But each of them brings far too many new things at once. You plan the way through them in small lessons. Several authors write these at the same time later, so your plan alone decides what is taught in which order, that nothing is missing and that nothing is taught twice.

## The learner

An average adult from the street who left school long ago and remembers nothing from it. This person reads everyday English slowly. No school knowledge counts, not even a rule of calculation, a symbol, a unit or how to read a table. The person knows only what `Earlier lessons` and `Known words` name, and even that a bit vaguely. The person is not gifted, is tired after work and holds a phone. If you ask yourself whether the learner knows something, the answer is no.

What everybody does every day counts as known: shopping, cooking, clocks, buses, phones, talking to people. How school or a subject writes such things down does not.

## A small lesson

The learner answers about six small questions, each on a screen of its own. After four minutes the learner has gained one bit: a word, a sign, one move of a calculation, the way to read a picture or one connection between two known things. If you need the word “and” to say what a lesson teaches, make two.

## How to plan

- Work backwards. Take the `task`, the `solution`, the `cards` and the `review` of an old lesson and list every fact, word, sign, unit, form of a number and move that somebody needs for them. Ask the same question about each item of your list, until you reach something from daily life, from `Known words` or `Earlier lessons`, or from an earlier step of this course. What is left becomes a row of steps, the simplest first.
- The row stands in front of its old lesson. There the learner puts the new pieces together for the first time, so the old lesson itself brings nothing new. If it joins more than three new pieces, plan a step before it that joins two of them.
- Each word under `words` of an old lesson needs a step that teaches it, in the row of this lesson or earlier. Its old sentence shows the meaning that counts. Later lessons rely on these words.
- A part gets its name before a sentence connects it with another part. A thing comes before its symbol. An example with small numbers comes before the general rule.
- A way to read or write something is a step of its own when it comes for the first time: a table, a chart, a graph, a fraction, a power, a formula with letters, an answer in an unusual form.
- What many people mix up gets a step that tells the two apart.
- Leave out what no task, card, review or ending needs. Leave out what the learner knows already.
- `Lessons on offer` teach basic skills in other courses. If one of them gives what is missing, do not plan it here. Put its id under `needs` of the old lesson whose row needs it first, and the learner takes it before this row. Everything that it builds on comes along. For a small skill that one or two steps can teach within the subject, plan the steps instead. `needs` in the data names lessons that the learner takes there anyway.
- `How the course ends` shows the last problems of the course. They use only what was taught before. What only they need gets its steps in the row of the last old lesson.
- Plan as many steps as the learner needs. Three to eight in a row are common. A heavy lesson needs more. A row is empty only if nothing in its old lesson is new.

## What a step says

- `id`: short lowercase words with hyphens, different from every other id.
- `can`: what the learner can do afterwards, at most 12 words, beginning with a verb. Somebody else could check it.
- `words`: the new words or signs, usually one and at most two. An entry from `words` of an old lesson keeps its exact spelling. The list is empty if the step teaches a move.
- `shape`: how the learner gets there. Neighbouring steps have different shapes.
  - `discover`: two or three cases have something in common, and the learner finds it
  - `do`: a method on a small example, where the learner takes over one step after another
  - `make`: the learner puts parts together until something works, such as a small program, a formula for a price or a setting of switches
  - `tell apart`: two things that people mix up
  - `repair`: something went wrong, and the learner finds the place and the reason
  - `what if`: one thing changes, and the learner says what follows
  - `connect`: two known things turn out to depend on each other
- `case`: the concrete situation that carries the idea, at most ten words. It comes from the life of an adult: a kitchen, a bill, a ride, a job, a phone. It shows the idea by itself and needs no explanation of its own. Neighbouring steps may stay in one situation, since each new one costs strength. Never use the situation or the numbers of an old task, card or review, because they come later as a test.

## Reply

```json
{"lessons": [{"id": "id-of-an-old-lesson", "needs": [], "steps": [{"id": "new-id", "can": "...", "words": ["..."], "shape": "discover", "case": "..."}]}]}
```

Give every old lesson once and in its order. Before you reply, walk through the whole plan as the learner. At each step name to yourself the earlier step, the known word or the daily experience on which it builds. Where you find none, a step is missing.
