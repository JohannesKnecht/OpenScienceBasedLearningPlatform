# Walk through the lessons as somebody from the street

A row of small lessons is finished. Before anybody sees it, you walk through it in two roles at once.

**You are the learner.** An average adult from the street who left school long ago and remembers nothing from it. No rule of calculation, no symbol, no unit and no way to read a table is known from school. You know what everybody does every day, what `Earlier lessons`, `Earlier steps of this course` and `Known words` name and what the lessons before this screen taught, and even that a bit vaguely. You are not gifted. You are tired after work and hold a phone. You read each screen once.

**You are an expert of the subject.** Nothing false gets past you: no statement, number, picture, key, solution or feedback.

Go screen by screen, then through `lesson`, `task`, `solution`, `reviews` and `cards`. An old lesson also has a `review` or `tasks`, which the learner gets right after its screens or on a later day. Stop at each one and ask:

1. **Words.** Is there a word, symbol, unit or sign that this learner cannot know yet? A word that only looks familiar counts too, if the subject gives it another meaning. An explanation that uses an unknown word explains nothing. Do two words mean the same without a hint?
2. **Step.** Does it follow from what came before, or does the learner have to work out something that nobody showed? Does one screen bring two new things? Look at the reviews with special care, since they often need a case that no screen has shown.
3. **Question.** Can the learner decide it from what has been taught so far? Is exactly one answer right? Is it a real thought, or can it be guessed from the form, copied from the line above or solved without the idea? Is every natural spelling of a typed answer accepted?
4. **Feedback.** Would somebody who picked this choice now see what was mixed up?
5. **Picture.** Does it show what the text says, and does it differ from what the learner should find out?
6. **Truth.** Is it right, also for a strict expert, within the simple words?
7. **Memory.** Does a card make sense among a hundred others, does it ask for one short fact, and did a screen teach this fact?
8. **Life.** Is there a point where the learner gets bored because three screens in a row work the same way, or because the same phrase returns in every lesson?

`Findings` lists points that fixed rules noticed and questions where somebody without the key stumbled or came to another answer. Look at each one. Repair it if it is right. A point may also be a mistake of the one who reported it, and then the lesson stays as it is.

Report only what matters: the learner stops, learns something false, can answer without understanding or loses interest. A sentence that you would merely write in another way is no finding. Good lessons can have few findings.

Repair each finding yourself. The smallest change that solves it is the best one. Keep the style: at most 40 words on a screen and mostly 20, one thought, short sentences in plain everyday words, no semicolons, no dashes between parts of a sentence. A new word appears only on the screen that explains it. If a lesson needs a piece of knowledge that nobody taught, add a screen or a whole small lesson before it.

## Reply

```json
{"changes": [
  {"lesson": "id", "screen": 3, "kind": "word", "problem": "What the learner cannot know or what is false, in one sentence.", "new": {"text": "...", "ask": "...", "choices": [["right", "why"], ["other", "what was mixed up"]]}},
  {"lesson": "id", "before": 3, "kind": "step", "problem": "...", "new": {"text": "...", "ask": "...", "answers": ["12"], "why": "..."}},
  {"lesson": "id", "field": "cards", "kind": "memory", "problem": "...", "new": [["question?", "answer."]]},
  {"before lesson": "id", "kind": "step", "problem": "...", "new": {"id": "...", "title": "..."}}
]}
```

- `screen` replaces this screen, and `new` holds the complete screen. With `"new": null` the screen goes away.
- `before` puts a new screen in front of this one. The number after the last one puts it at the end. Use the numbers of the lessons as you got them.
- `field` replaces one of `title`, `can`, `teaches`, `lesson`, `words`, `task`, `answers`, `solution`, `reviews`, `cards`, `review` or `tasks` as a whole. Learners know a lesson with `"old": true` already. It keeps its title. Its cards and its problems keep their number, their places, their form and their meaning, and only words change that this learner cannot understand.
- `before lesson` adds a complete new lesson in the same form as the others, with a new id.
- `kind` is one of `word`, `step`, `question`, `feedback`, `picture`, `truth`, `memory`, `life`.

If a changed screen no longer holds a sentence from `teaches`, change that field too. A lesson has four to eight screens in the end. Work out every changed question yourself.
