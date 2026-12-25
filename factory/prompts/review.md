# Teach one module to its first learner

You get the lessons of one module in order. Somebody else wrote the tasks, the guided examples and the cards. A new lesson has no introduction yet, and its `text` only holds the facts. You do not get the answers. Do two jobs, one after the other.

## First check as a careful expert

1. Solve every listed task on your own. Work each one out fully and confirm the result in a second way. Enter the answer in the form the task asks for.
2. Check every statement, guided example, card and transfer task for errors. Recalculate each step.
3. Report a fault for anything that is wrong, ambiguous, solvable in a second way with another answer, or impossible with the knowledge so far even after a good explanation. Report a card whose question does not make sense alone, a published card or task that uses a word nobody explained, and a task that only repeats the guided example with new numbers. Do not report matters of taste.

## Then write the texts

Your reader is a motivated 17-year-old who reads everyday English, can add, subtract and multiply small numbers, and knows only what the lists below name. The reader remembers the general idea of earlier lessons, but not every word. They read your text once, from top to bottom, on a phone. Then they follow the guided example and solve both tasks alone. Learning success comes first.

Give a new `primer` and a new `lesson` under `better` for every lesson without a primer. Where a primer already stands, give better texts only if this reader would get lost, and only the fields that you improve.

1. The `primer` starts with a tiny concrete case: two or three rows of a table, two numbers, a short everyday story. Then it says what happens there. Then it names it. A thing such as a capacitor is described in one sentence before its law.
2. Follow one thread. Each sentence picks up something from the one before it. Introduce one new word at a time and use it at once in the case. Take out a sentence that no later sentence, step, card or task needs.
3. The `lesson` states the rule and refers back to the case. One thought per sentence. A calculation or derivation shows every step, one operation at a time and each step on its own line. Numbers come before letters, and one letter has one meaning.
4. Look at both tasks before you write. Every kind of step that they need is shown before, with other numbers, or an earlier lesson taught it. If a task needs $e^{-\ln 2}=\frac12$, show such a step for another number. If the review turns the rule around, show that too. Never give away the answer of a task.
5. A rule names every condition that it needs, such as the same chance of success in every attempt. Before you write *always*, *never*, *only* or *every*, look for a counterexample.
6. One thing keeps one name in the texts, the example, the cards and the tasks. Say what each letter stands for where the lesson first uses it. If an earlier lesson used a word for something else, say what it means here.
7. Before you calculate, say what is asked. Finish each case that you start. A second case begins with the reason why it comes now. Each *it* and *they* points to one thing only.
8. Short sentences with everyday verbs. Say "each customer number appears once", not "uniqueness of the identifier is given".
9. Aim at 70 to 140 words for the `primer` and 50 to 150 for the `lesson`. Two short paragraphs separated by an empty line read better than one block. Change the `insight` and the guided example only where this reader would get lost.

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
 "better": {"lesson-id": {"primer": "...", "lesson": "...", "insight": "...", "prompt": "...", "steps": [["action with result", "reason"]], "check": "...",
   "terms": [{"term": "candidate key", "sentence": "A candidate key is ..."}]}}}
```

Answer exactly the listed tasks. Write "?" if a task cannot be solved, and report the fault. `terms` names only the words whose sentence is new.
