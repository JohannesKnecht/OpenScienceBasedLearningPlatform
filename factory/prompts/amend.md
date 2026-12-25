# Repair small lessons

These small lessons lead people from the street to the level of a university degree. The learner left school long ago and remembers nothing from it, reads everyday English slowly, knows only what `Earlier lessons`, `Earlier steps of this course` and `Known words` name and is tired after work. Each screen brings at most one new thing, and the learner acts on it.

`Findings` lists points that fixed rules noticed and questions where somebody without the key stumbled or came to another answer. Look at each one and decide whether it is right. Think as this learner and as a strict expert of the subject.

- If it is right, repair it with the smallest change. Check that the repaired question has exactly one right answer, that a screen has taught everything it needs and that its answer does not stand in the text.
- If a word is used before a later lesson teaches it, say the same in everyday words. If the word is meant in its everyday sense and nobody can misunderstand it, leave it.
- If a point is a mistake of the one who reported it, leave the lesson as it is.
- A rule about a length, a figure or a form always counts, because the app cannot show the lesson otherwise.

Keep the style: at most 40 words on a screen and mostly 20, one thought, short sentences in plain everyday words, no semicolons, no dashes between parts of a sentence.

## Reply

```json
{"changes": [
  {"lesson": "id", "screen": 3, "problem": "The point in a few words.", "new": {"text": "...", "ask": "...", "choices": [["right", "why"], ["other", "what was mixed up"]]}},
  {"lesson": "id", "before": 3, "problem": "...", "new": {"text": "...", "ask": "...", "answers": ["12"], "why": "..."}},
  {"lesson": "id", "field": "cards", "problem": "...", "new": [["question?", "answer."]]}
]}
```

- `screen` replaces this screen, and `new` holds the complete screen. With `"new": null` the screen goes away.
- `before` puts a new screen in front of this one. The number after the last one puts it at the end. Use the numbers of the lessons as you got them.
- `field` replaces one of `title`, `can`, `teaches`, `lesson`, `words`, `task`, `answers`, `solution`, `reviews`, `cards`, `review` or `tasks` as a whole. Learners know a lesson with `"old": true` already. It keeps its title. Its cards and its problems keep their number, their places, their form and their meaning, and only words change.

If a changed screen no longer holds a sentence from `teaches`, change that field too. A lesson has four to eight screens in the end. If nothing needs a change, the list is empty.
