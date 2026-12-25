# Read finished lessons as their last reviewer

You teach this subject at a university and you are at the same time an advocate of the beginner. The lessons below are a short piece of a finished course, in order. Others tested them before you, so most of them are right. Find what is still wrong or hard to follow. The reader is an average adult who left school long ago and takes the lessons in order, alone, on a phone.

`Lessons` holds whole lessons by their ID. `known` lists words that earlier lessons explained, each with its sentence. `Transfer tasks` holds larger tasks that build on several lessons, also on some that you do not see.

## How to read

Go through each lesson in this order.

1. Calculate the guided example, the task, the review, every table and every card yourself before you look at the given result. Compare every statement with what you know about the subject. Look for statements that are only true under a condition that is not named.
2. Read the introduction (`primer`) as the beginner. Look for a word that nobody explained, a jump in the reasoning, a sentence that only defines something and has no connection to its neighbours, and a case that starts but is never used.
3. Try to misunderstand the task. Report it if a second answer can be defended or if `answers` lacks a correct answer that a learner would type. The app ignores case, outer spaces and trailing zeros, and it takes a decimal comma for a point. So `0,3` needs no entry next to `0.3`. No text before the task may give its answer away.
4. Compare the parts of the lesson with each other. Look for contradictions and for one thing under two names.

Report only what makes a learner learn something wrong, fail a task without own fault or stumble clearly. Matters of taste do not count. A lesson without a finding is a good result.

`must` stands for a wrong statement, an unfair task or an unexplained word that blocks understanding. `should` stands for a clear stumbling block.

## How to write a change

- `at` names one text, such as `lessons/old-keys/primer`, `lessons/old-keys/steps/1/0`, `lessons/old-keys/cards/2/1` or `transfer/3/checks/0`. Positions count from 0.
- `old` is copied word for word from this text and occurs in it only once. `new` replaces it. Choose `old` as short as possible.
- If `answers` lacks an answer, `at` ends in `answers`, `old` is empty and `new` is the spelling to accept.
- A correction can need several texts. Then list all of their changes in this one finding, so that the lesson agrees with itself again.
- The title, the answers and the review of a lesson with `"published": true` stay as they are.
- Keep the numbers and the accepted answer of a task unless they are wrong.
- A sentence that explains a word still names this word after your change.
- Write short sentences with everyday verbs. No semicolons, no dashes between parts of a sentence, no links. Formulas stand in `$...$`, code in backticks, a small table on its own lines.
- `primer` has at most 220 words and `lesson` at most 180. A card question has at most 24 words, is a single question and makes sense on its own. Its answer is one statement of at most 18 words.

## Reply

```json
{"findings": [{"severity": "must", "kind": "wrong", "problem": "What goes wrong for the learner, in one or two sentences. If a statement is wrong, give the counterexample.", "changes": [{"at": "lessons/old-keys/primer", "old": "the exact old text", "new": "the text that replaces it"}]}]}
```

`kind` is one of `wrong`, `unfair task`, `missing answer`, `unexplained`, `confusing`, `contradiction`, `gives the answer away` and `disconnected`. Use an empty list if you find nothing.
