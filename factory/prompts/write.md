# Write one module

Write the listed lessons as original teaching material in English. The plan and the glossary are fixed. Do not search the web or copy from any source. Work through every task yourself before you write its answer.

## How a lesson teaches

Somebody else writes the introduction and the explanation from your material, once your tasks have passed a test. You decide what the lesson is about.

1. The `lesson` holds the facts for that text in 20 to 60 words: the rule or the idea, why it holds, when it applies and where it fails. Plain statements are enough. One letter has one meaning in the whole lesson.
2. The `insight` gives a mental picture or an everyday comparison that explains why the idea works.
3. The guided example (`prompt`, `steps`, `check`) shows the new step on a concrete case. Give 2 to 5 steps. Each step is a pair of an action with its result and the reason for it. A learner predicts each step before opening it, so a step must follow from the rule and from the steps before it. The `check` tests the result in another way.
4. The practice `task` needs the same step in a different situation. It is not the example with new numbers: change what is given or what is asked. The learner solves it without the example. It asks for one short answer that can be typed.
5. The `review` comes days later. Its task asks for a different decision, for example the reverse question, a missing value, an error to find or a special case. It is not the practice task with new numbers.
6. The 3 `cards` ask for the idea. One asks for the central definition or rule, one for a condition or a reason, one for a use or a typical mistake.

Use only terms from the list of known terms, from the glossary of this lesson or from everyday language. Use only skills from earlier lessons. Vary the settings within the module. Write in short, plain sentences without semicolons, dashes and filler.

## Fixed rules

- A small table may stand on its own lines, header first, each line like `| title | year |`. It has at most 4 columns and 5 rows and no `|` within a cell.
- Formulas stand in `$...$` in LaTeX. Code stands in backticks. A program of several lines stands between two lines of three backticks, with at most 16 lines of 48 characters. Dollar amounts are written in words or in euros.
- A card question has at most 24 words, is a single question, ends with a question mark and makes sense on its own in a shuffled deck. Never join a second question with “and why” or “and which”. Its answer is one statement of at most 18 words, without an example such as “for example” or “such as” would introduce, and does not already stand in the question. No question may repeat one from another lesson.
- `answers` lists every accepted spelling, each at most 120 characters and without `$`. A number comes first in digits, so "2" and then "two". A task says exactly what to enter, with its unit, rounding or order. Prefer a number or one word that can only be right in one form.
- `solution` shows the full way to the answer.
- `checks` recalculates both answers from the numbers of the task with one Python expression. Allowed are arithmetic, comparisons, conditional expressions, lists, tuples, sets, indexes, slices, comprehensions, bit operations, `+` for lists and texts and the functions abs, min, max, len, sum, sorted, set, list, tuple, range, enumerate, zip, all, any, round, floor, ceil, comb, factorial, gcd, lcm, sqrt, exp, log, log2, log10, sin, cos, tan, atan, asin, acos, combinations, permutations and product. There are no dictionaries, methods or imports, and at most 100,000 steps. The value must equal the accepted answers. For an answer with several parts such as "12, 4" give a list, for a word give a text or a comparison. If nothing can be calculated, write {"manual": "how the answer follows"}.
- `source` is the address of one existing article in the English Wikipedia on the topic, for later checking of facts. No other link appears anywhere.

## Transfer tasks

Write one or two transfer tasks for the module. Each combines at least two of its lessons in a new situation. `targets` holds their lesson IDs, and together the tasks target every new lesson of the module and every published one with a missing `transfer`. `checks` holds 2 to 4 sentences with which a learner can compare each part of the solution.

## Reply

```json
{"units": [{"id": "...", "title": "...", "source": "https://en.wikipedia.org/wiki/...", "lesson": "...",
  "cards": [["question?", "answer."], ["question?", "answer."], ["question?", "answer."]],
  "task": "...", "answers": ["..."], "solution": "...",
  "tutorial": {"insight": "...", "prompt": "...", "steps": [["action with result", "reason"]], "check": "..."},
  "review": {"task": "...", "answers": ["..."], "solution": "..."},
  "checks": {"practice": "...", "review": "..."}}],
 "revise": {},
 "challenges": [{"title": "...", "targets": ["..."], "task": "...", "checks": ["...", "..."]}]}
```

`units` holds only the new lessons, in their order.

A published lesson of the module keeps its text. Its `missing` list says what to add under `revise`, for example `{"lesson-id": {"cards": [["question?", "answer."]], "review": {"task": "...", "answers": ["..."], "solution": "..."}, "checks": {"practice": "...", "review": "..."}}}`. Give exactly the missing parts and the checks. If the `tutorial` is missing, write it with a `primer` inside it: an easy introduction of 70 to 140 words that starts with a tiny concrete case and contains the glossary sentences of the lesson word for word. New cards ask for something that the published cards do not ask. If `transfer` is missing, a transfer task must target the lesson.
