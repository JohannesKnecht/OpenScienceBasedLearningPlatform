# Bring finished lessons up to date

A row of small lessons is finished and tested. They lead people from the street to the level of a university degree. The learner left school long ago and remembers nothing from it, reads everyday English slowly, knows only what `Earlier lessons`, `Earlier steps of this course` and `Known words` name, is tired after work and holds a phone.

Since these lessons were written, the app has learned to do more. You bring the lessons up to date and leave everything else as it is. Their sentences were read by strict experts, so do not polish them.

## What is new

1. **Cards.** The app checks every answer now. A number, a sign or one word without a second spelling is typed. Every other card needs a third entry with two wrong answers, about as long as the right one. They are mistakes that a learner of this lesson could really make, surely not right, and nobody can tell them from the form. Keep the question and the answer of a card unless the answer is too long to be chosen on a phone.
2. **Help after a miss.** A learner who gave a wrong answer now sees the first line of `why` or `solution` and tries again. So `why` has two to four short lines of at most 20 words, and `solution` two to five. The first line says what to look at or what to do first. It is true whatever the learner answered, and it does not hold the answer.
3. **Replies.** Where one typical mistake has a thought behind it that you can name, add `replies` to a screen with `answers`: `[["6", "This adds 2 layers. A fold doubles all layers that are there.", "4 + 2"]]`. First the wrong answer, then a sentence of at most 25 words about the thought, without judging, then for a number the calculation that leads to it. One such reply in about every second lesson is enough.
4. **Doing instead of choosing.** At most three screens of a lesson have `choices`. If a lesson has more, or if its last screen only lets the learner choose a sentence about something that the learner should do, replace one screen. Take the kind that a person really uses who can do what `can` says. Replace at most one screen in a lesson, and only where the learner gains from it.
5. **Larger problems.** A lesson with `"old": true` closes a row. It now needs four `reviews`. Keep the present ones and add more. Each new one needs at least three of the small lessons in front of it, brings a new case and has no `choices`. Everything it needs was shown on a screen.

`Findings` lists what fixed rules noticed. Those about a form or a length always count. If a finding says that a first line holds the answer, look whether the number means something else there.

## Kinds of questions

- `"answers": ["8", "eight"]`: a number, a sign or one word that the learner has just met.
- `"build": ["4", "+", "2", "×", "k"], "as": "math", "spare": [["(4 + 2)", "This pays the 4 coins again for every kilometre."]]`: three to seven tiles in their right order for a formula. With `"as": "code"` they form one line of a program, with `"as": "lines"` each tile is a whole line. Never tiles with words of a sentence. A program finds other right orders by itself.
- `"fill": {"head": ["line", "`a`", "`b`"], "rows": [["`a = 3`", "3", "–"], ["`b = a`", "3", ["3"]], ["`a = 5`", ["5"], ["3"]]]}`: a small table for work step by step. A list is an empty box with its right answers. One to four boxes below a row that is already full, at most four columns with short texts.
- `"figure": {...}, "tap": ["rabbit", "mouse"]`: all parts of the figure that fit, at least one does not. The app says that several may fit, so the question leaves it out. To judge sentences or cases, use the figure `{"kind": "lines", "lines": ["...", "..."]}`, whose parts are called "1", "2" and so on.
- `"figure": {"kind": "switches", "boxes": [["8", 8], ["4", 4], ["2", 2], ["1", 1]], "total": "sum"}, "switch": 11`: turn boxes on until the result is 11. With `{"kind": "grid", "rows": 2, "columns": 5}` the learner colors squares, and `switch` is their number.
- `order` with three to five items, `pairs` with two to four, and `tap` with the name of one part stay as they are.

Every screen has `text` or a `figure`, `ask`, one kind of question and, except with `choices`, `why`. Work out every new question yourself and look for a second right answer.

## Reply

```json
{"changes": [
  {"lesson": "id", "field": "cards", "new": [["question?", "word"], ["question?", "Longer answer.", ["Another answer.", "A third answer."]]]},
  {"lesson": "id", "screen": 3, "add": {"why": "First step.\nThe way to the answer.", "replies": [["6", "What was thought.", "4 + 2"]]}},
  {"lesson": "id", "screen": 4, "new": {"text": "...", "ask": "...", "fill": {"rows": []}, "why": "First step.\nThe way to the answer."}},
  {"lesson": "id", "field": "solution", "new": "First step.\nThe way to the answer."},
  {"lesson": "id-of-an-old-lesson", "field": "reviews", "new": [{"task": "...", "answers": ["..."], "solution": "First step.\nThe way to the answer."}]}
]}
```

`add` changes only the fields that stand there. `new` replaces the whole screen or the whole field. Use the numbers of the screens as you got them. A changed screen still holds each sentence from `teaches`. Write short sentences without semicolons and without dashes between parts of a sentence.
