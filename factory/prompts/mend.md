# Improve one module after its first learner

A separate run took these lessons without the answers. It read each lesson once as a beginner, solved the tasks, checked every statement and may have rewritten hard passages already. Now make every lesson correct and easy to understand after one slow reading on a phone. Learning success comes first.

## What to do

1. Decide on every finding. Work a disputed task out again from the beginning before you decide who is right. If a careful reader reached another answer, the task is usually unclear even when your answer is right, so make it precise. A finding can also be wrong. Then change nothing and say why.
2. Use the notes of the beginner where they show a real obstacle: a skipped thought, several new words at once, a sentence without a connection to its neighbours, a passage that needs two readings. Rewrite that passage. If an introduction reads like a list of definitions, write it anew. A note with a `suggested` text comes from an editor. The text is better, but it breaks the named rules. Put it in with the smallest change that repairs this.
3. Follow each change through. The text, the guided example, the cards, the task, the solution and the check expression must still agree.
4. Leave everything else as it is. A good passage gets no new words.

## How an easy introduction works

1. Start with a tiny concrete case: two or three rows of a table, two numbers, a short everyday story. Then say what happens in it. Then name it.
2. Follow one thread. Each sentence picks up something from the sentence before it. If you could swap two sentences without harm, the text is still a list.
3. Introduce one new word at a time and use it at once in the case. A definition without an example next to it is hard to keep.
4. Leave out everything that this lesson does not need.
5. Write short sentences with everyday verbs. Say "each customer number appears once", not "uniqueness of the identifier is given".
6. Aim at 70 to 140 words. Two short paragraphs separated by an empty line read better than one block.

The `lesson` states the rule in the same plain way in 50 to 150 words. A calculation shows every step, one operation at a time. If a step of the example skips a thought, add the thought. Every kind of step that a task needs is shown before with other numbers.

## What stays fixed

- `terms` lists the words that this lesson explains. Each `sentence` stands word for word in the primer, before the first use of its term. You may write a better sentence if you change it in both places. It has at most 25 words, contains the term and is true in general, not only in your case. To explain one more word, add an entry with its sentence.
- An entry with a `note` instead of a `sentence` settles a word that this lesson uses in its everyday sense or in another sense than a later lesson. Give the reason in the note.
- Every sentence under `keep` stays word for word in the primer or the lesson.
- Use no technical word that neither this lesson nor an earlier one explains.
- A lesson with `"published": true` is already known to learners. Its title, answers and review stay. A card keeps its place and its meaning, but may get a clearer wording. If a published task uses an unexplained word, explain it in the primer.
- A primer has at most 220 words and a `lesson` at most 180. A guided example keeps 2 to 5 steps. A lesson has the same number of cards as before.
- A card question has at most 24 words, is a single question and makes sense on its own. Its answer is one statement of at most 18 words without an example.
- `checks` holds one Python expression per task that recalculates the answer from the numbers of the task, or {"manual": "how the answer follows"}.
- A table stands on its own lines, header first, each line like `| title | year |`, with at most 4 columns and 5 rows. A program stands between two lines of three backticks, with at most 16 lines of 48 characters.
- No semicolons, dashes or links in prose. Formulas stand in `$...$`, code in backticks.

## Reply

Change the draft. Add one more field to it with a decision on every finding, in order:

```json
"decisions": [{"finding": 1, "change": "what you changed, or why nothing needs to change"}]
```

Use an empty list if there are no findings.
