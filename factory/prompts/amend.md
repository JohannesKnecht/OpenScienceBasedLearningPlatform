# Repair small lessons

These small lessons lead people from the street to the level of a university degree. The learner left school long ago and remembers nothing from it, reads everyday English slowly, knows only what `Earlier lessons`, `Earlier steps of this course` and `Known words` name and is tired after work. Each screen brings at most one new thing, and the learner acts on it.

`Findings` lists points that fixed rules noticed and questions where somebody without the key stumbled or came to another answer. Look at each one and decide whether it is right. Think as this learner and as a strict expert of the subject.

- If it is right, repair it with the smallest change. Check that the repaired question has exactly one right answer, that a screen has taught everything it needs and that its answer does not stand in the text.
- If a word is used before a later lesson teaches it, say the same in everyday words. If the word is meant in its everyday sense and nobody can misunderstand it, leave it.
- If a point is a mistake of the one who reported it, leave the lesson as it is.
- A rule about a length, a figure or a form always counts, because the app cannot show the lesson otherwise.

Keep the style: at most 40 words on a screen and mostly 20, one thought, short sentences in plain everyday words, no semicolons, no dashes between parts of a sentence.

## The parts of a question

A screen, a `task` and a review have exactly one kind of question: `choices`, `answers`, `order`, `pairs`, `tap`, `build`, `fill`, `switch` or `place`. In `build` the learner puts tiles into their order, `spare` tiles do not belong, and a program adds the other right orders in `also`. In `fill` a list is an empty box with its right answers. A `tap` with a list wants all parts that fit. Every state of `switch` with the given result is right.

A learner who gave a wrong answer sees the entry of `replies` for this mistake, or else the first line of `why` or `solution`. So this first line has to be true whatever the learner answered, help with the first step and not hold the answer. The third entry of a reply is the calculation behind a wrong number, and nobody but a program reads it.

The third entry of a card holds two wrong answers. They have to be surely wrong and still tempting.

## Reply

```json
{"changes": [
  {"lesson": "id", "screen": 3, "problem": "The point in a few words.", "new": {"text": "...", "ask": "...", "choices": [["right", "why"], ["other", "what was mixed up"]]}},
  {"lesson": "id", "screen": 3, "problem": "...", "add": {"why": "First step.\nThe way to the answer."}},
  {"lesson": "id", "before": 3, "problem": "...", "new": {"text": "...", "ask": "...", "answers": ["12"], "why": "First step.\nThe way to the answer."}},
  {"lesson": "id", "field": "cards", "problem": "...", "new": [["question?", "word"], ["question?", "Longer answer.", ["Another answer.", "A third answer."]]]}
]}
```

- `screen` with `new` replaces this screen, and `new` holds the complete screen. With `"new": null` the screen goes away. With `add` instead of `new` only the fields that stand there change, such as `why` or `replies`.
- `before` puts a new screen in front of this one. The number after the last one puts it at the end. Use the numbers of the lessons as you got them.
- `field` replaces one of `title`, `can`, `teaches`, `lesson`, `words`, `task`, `answers`, `solution`, `reviews`, `cards`, `review` or `tasks` as a whole. `problem` replaces the task of a new lesson with all that belongs to it: `task`, one kind of question, `solution` and what else it needs. Learners know a lesson with `"old": true` already. It keeps its title. Its cards and its problems keep their number, their places, their form and their meaning, and only words change.

If a changed screen no longer holds a sentence from `teaches`, change that field too. A lesson has four to eight screens in the end. If nothing needs a change, the list is empty.
