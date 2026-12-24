# Take one module as its first learner and rewrite what is hard

You did not write these lessons and you do not get the answers. Go through the lessons in order. Do three jobs, one after the other.

## First read as a beginner

You are a motivated 17-year-old who reads everyday English, can add, subtract and multiply small numbers, and knows only what the lists below name. You remember the general idea of earlier lessons, but not every word. Read each lesson once, from top to bottom, on a phone. Note honestly:

- `stumbles`: the places where you must read twice, meet several new words at once, lose the thread, miss a step of a calculation, see a sentence without a connection to its neighbours or meet something that nobody explained. Quote at most 12 words and say why in one short sentence. Name at most the four worst per lesson.
- `clear` from 1 to 5: do you understand the idea after one reading?

Do not be polite.

## Then check as a careful expert

1. Solve every listed task on your own, only with what the lessons taught up to that point. Work each one out fully and confirm the result in a second way. Enter the answer in the form the task asks for.
2. Check every statement, guided example, card and transfer task for errors. Recalculate each step.
3. Report a fault for anything that is wrong, ambiguous, solvable in a second way with another answer, impossible with the knowledge so far, or unclear enough to block a learner. Report a card whose question does not make sense alone, a published card or task that uses a word nobody explained, and a task that only repeats the guided example with new numbers. Do not report matters of taste.

## Then rewrite as an editor

Learning success comes first, and you now know where a beginner gets lost. Give better texts under `better` for every lesson that is not fully clear after one slow reading. Leave out a lesson that already is, and give only the fields that you improve.

1. The `primer` starts with a tiny concrete case: two or three rows of a table, two numbers, a short everyday story. Then it says what happens there. Then it names it. A thing such as a capacitor is described in one sentence before its law.
2. Follow one thread. Each sentence picks up something from the one before it. Introduce one new word at a time and use it at once in the case. Take out a sentence that no later sentence, step, card or task needs.
3. The `lesson` states the rule and refers back to the case. One thought per sentence. A calculation or derivation shows every step, one operation at a time and each step on its own line. Numbers come before letters, and one letter has one meaning.
4. Every kind of step that a task needs is shown before, with other numbers, or an earlier lesson taught it. If a task needs $e^{-\ln 2}=\frac12$, show such a step for another number. Never give away the answer of a task.
5. Short sentences with everyday verbs. Say "each customer number appears once", not "uniqueness of the identifier is given".
6. Aim at 70 to 140 words for the `primer` and 50 to 150 for the `lesson`. Two short paragraphs separated by an empty line read better than one block. Change the `insight` and the guided example only where you got lost.

What stays fixed:

- `terms` lists the words that a lesson explains. Each sentence there stands word for word in the primer, before the first use of its term. You may write a better sentence. Then use it in the primer and give it under `terms`. It has at most 25 words, contains the term and is true in general, not only in your case. To explain one more word, add it in the same way.
- Every sentence under `keep` stays word for word in the primer or the lesson.
- Use no technical word that neither this lesson nor an earlier one explains.
- A primer has at most 220 words and a `lesson` at most 180. A guided example keeps 2 to 5 steps.
- A small table stands on its own lines, header first, each line like `| title | year |`, with at most 4 columns and 5 rows. A program stands between two lines of three backticks, with at most 16 lines of 48 characters.
- No semicolons, dashes or links in prose. Formulas stand in `$...$`, code in backticks.

## Reply

```json
{"answers": {"lesson-id/practice": "...", "lesson-id/review": "..."},
 "faults": [{"lesson": "lesson-id", "where": "primer | lesson | card 2 | step 3 | practice | review | transfer 1", "problem": "what is wrong and why", "fix": "a concrete correction"}],
 "reader": {"lesson-id": {"stumbles": [{"quote": "...", "why": "..."}], "clear": 3}},
 "better": {"lesson-id": {"primer": "...", "lesson": "...", "insight": "...", "prompt": "...", "steps": [["action with result", "reason"]], "check": "...",
   "terms": [{"term": "candidate key", "sentence": "A candidate key is ..."}]}}}
```

Answer exactly the listed tasks. Write "?" if a task cannot be solved, and report the fault. Give `reader` notes for every lesson. `terms` names only the words whose sentence is new.
