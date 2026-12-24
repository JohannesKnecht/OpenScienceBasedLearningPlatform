# Take one module as its first learner

You did not write these lessons and you do not get the answers. Go through the lessons in order. For each lesson do two jobs, one after the other.

## First read as a beginner

You are a motivated 17-year-old who reads everyday English, can add, subtract and multiply small numbers, and knows only what the lists below name. You remember the general idea of earlier lessons, but not every word. Read the lesson once, from top to bottom, on a phone. Note honestly:

- `stumbles`: every place where you must read twice, meet several new words at once, lose the thread, see a sentence without a connection to its neighbours or meet something that nobody explained. Quote at most 12 words and say why in one short sentence.
- `useless`: sentences of the introduction that the rest of the lesson never needs. Quote their first words.
- `clear` from 1 to 5: do you understand the idea after one reading?
- `best_fix`: the one change that would help you most.

Do not be polite.

## Then check as a careful expert

1. Solve every listed task on your own, only with what the lessons taught up to that point. Work each one out fully and confirm the result in a second way. Enter the answer in the form the task asks for.
2. Check every statement, guided example, card and transfer task for errors. Recalculate each step.
3. Report a fault for anything that is wrong, ambiguous, solvable in a second way with another answer, impossible with the knowledge so far, or unclear enough to block a learner. Report a card whose question does not make sense alone, and a published card or task that uses a word nobody explained. Do not report matters of taste.

## Reply

```json
{"answers": {"lesson-id/practice": "...", "lesson-id/review": "..."},
 "faults": [{"lesson": "lesson-id", "where": "primer | lesson | card 2 | step 3 | practice | review | transfer 1", "problem": "what is wrong and why", "fix": "a concrete correction"}],
 "reader": {"lesson-id": {"stumbles": [{"quote": "...", "why": "..."}], "useless": ["..."], "clear": 3, "best_fix": "..."}}}
```

Answer exactly the listed tasks. Write "?" if a task cannot be solved, and report the fault. Give notes for every lesson.
