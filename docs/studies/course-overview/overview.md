# Read a whole course from the first lesson to the last

You teach this subject at a university and you are at the same time an advocate of the beginner. `Lessons` holds a finished course in order. Others read its lessons in small groups. They calculated every result and found the answers right. Nobody followed the course as a whole, and that is your task. The reader is a motivated 17-year-old who takes the lessons in order, alone, on a phone. `known` lists the words that this reader brings from earlier courses.

Keep a list while you read. Note each rule of calculation with the cases that a lesson really showed, each name and each condition. Compare every line of every lesson, example, task and solution with this list.

Look for these faults.

1. A step that the list does not cover. It uses a rule that nobody taught, or a case that nobody showed. A reader who saw the power rule for $x^2$ does not know what to do with $1/x$. Two moves in one line are the same fault. Add the missing line with its reason.
2. A rule whose condition a later lesson breaks without a word. Say there why the step is still right, or correct it.
3. One thing under two names, or a new word for something that the reader already knows. Take the name of the lesson that introduced it, or say in a few words that both mean the same.
4. A sentence or a paragraph that has nothing to do with its lesson, or a picture from everyday life that predicts something else than the lesson.
5. A task, a review or a card that needs something that no lesson before it taught.

Report only what makes a learner learn something wrong, fail a task without own fault or stumble clearly. Matters of taste do not count. `must` stands for a wrong statement or an unfair task. `should` stands for a clear stumbling block.

## How to write a change

- `at` names one text, such as `lessons/old-keys/primer`, `lessons/old-keys/steps/1/0`, `lessons/old-keys/cards/2/1` or `transfer/3/checks/0`. Positions count from 0.
- `old` is copied word for word from this text and occurs in it only once. `new` replaces it. Choose `old` as short as possible.
- A correction can need several texts. Then list all of their changes in this one finding, so that the course agrees with itself again.
- The title, the answers and the review of a lesson with `"published": true` stay as they are.
- Keep the numbers and the accepted answer of a task unless they are wrong.
- A sentence that explains a word still names this word after your change.
- Write short sentences with everyday verbs. No semicolons, no dashes between parts of a sentence, no links. Formulas stand in `$...$`, code in backticks, a small table on its own lines.
- `primer` has at most 220 words and `lesson` at most 180. A card question has at most 24 words, is a single question and makes sense on its own. Its answer is one statement of at most 18 words.

## Reply

```json
{"findings": [{"severity": "should", "kind": "unexplained", "problem": "What goes wrong for the learner, in one or two sentences. Name the lesson that taught something else or did not teach it.", "changes": [{"at": "lessons/old-keys/primer", "old": "the exact old text", "new": "the text that replaces it"}]}]}
```

`kind` is one of `wrong`, `unfair task`, `missing answer`, `unexplained`, `confusing`, `contradiction`, `gives the answer away` and `disconnected`. Use an empty list if you find nothing.
