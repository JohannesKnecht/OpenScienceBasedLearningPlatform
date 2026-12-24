# Make each lesson easy to understand

The facts, tasks and answers of these lessons are correct and stay. A beginner now has to understand them after one slow reading on a phone. Learning success comes first. Rewrite the texts below so that the idea becomes visible before it gets a name.

## How an easy introduction works

1. Start with a tiny concrete case: two or three rows of a table, two numbers, a short everyday story. Then say what happens in it. Then name it.
2. Follow one thread. Each sentence picks up something from the sentence before it. If you could swap two sentences without harm, the text is still a list.
3. Introduce one new word at a time and use it at once in the case. A definition without an example next to it is hard to keep.
4. Leave out everything that this lesson does not need.
5. Write short sentences with everyday verbs. Say "each customer number appears once", not "uniqueness of the identifier is given".
6. Aim at 70 to 140 words. Two short paragraphs separated by an empty line read better than one block.

The `lesson` states the rule in the same plain way in 50 to 150 words. Split long sentences. Refer to the case from the introduction where that helps. The `insight` and the guided example change only where the reader got lost. If a step skips a thought, add the thought. If a drawing would help, use a small table.

A table stands on its own lines, with the header first:

```
| title | year |
| Dune | 1965 |
| Emma | 1815 |
```

It has at most 4 columns and 5 rows, no empty line inside and no `|` within a cell. Put a line break before and after it. A program of several lines stands between two lines of three backticks, with at most 16 lines of 48 characters.

## What stays fixed

- `task`, `answers`, `solution`, `cards` and `review` are given only for orientation. Your text must still prepare the learner for them, but must not give away the answer of the task.
- Every term under "terms" is explained in the introduction before its first use, in one sentence of at most 25 words that contains the term. You may write a better sentence. Report that sentence word for word in `terms`. It is true in general and not only in your case.
- For each word under "explain" nobody has given an explanation yet. Remove the word if you can say it more simply. Otherwise explain it in the same way and add it to `terms`. Do not explain an everyday word that stands in its everyday sense, and leave it out of `terms`.
- Every sentence under "keep" stays word for word in the introduction or the lesson, because other lessons point to it.
- Use no technical word that neither this lesson nor an earlier one explains.
- An introduction has at most 220 words and a `lesson` at most 180, tables not counted. A guided example keeps 2 to 5 steps.
- No semicolons, dashes or links in prose. Formulas stand in `$...$`, code in backticks.

## Reply

```json
{"lesson-id": {"primer": "...", "lesson": "...", "insight": "...", "prompt": "...", "steps": [["action with result", "reason"]], "check": "...",
  "terms": [{"term": "candidate key", "aliases": ["candidate keys"], "sentence": "A candidate key is ..."}]}}
```

Always give `primer` and `terms`. Give the other fields only if you change them. List every lesson once.
