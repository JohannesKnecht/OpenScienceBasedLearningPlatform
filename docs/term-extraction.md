# Extract the terms of a lesson

Every new or changed lesson needs a term record. A language model reads the lesson once and lists its technical terms with the sentence that explains each. Fixed rules check the stored rows in CI, which never calls a model. The [study](studies/term-extraction/README.md) compared this with eight other methods.

## Steps

1. Print the lessons that need a record. For a draft, `course_extend check ... --packet lessons.txt` writes the same text.

   ```sh
   python -m osblp.term_records packet content/workspace.json > lessons.txt
   ```

2. Give the packet and the first prompt to a strong model that did not write the lesson. Save its answer as `rows.json`.
3. Look up every term without a valid quote in the earlier lessons.

   ```sh
   python -m osblp.term_records evidence content/workspace.json rows.json > evidence.json
   ```

   Sentences that explain the term come before mere mentions. For a draft use `course_extend check ... --terms rows.json --evidence evidence.json`.

4. Give the packet, `rows.json` and `evidence.json` to a separate run with the second prompt. It settles the remaining terms or reports a gap.
5. Repair each genuine gap in the lesson and record the new sentence as its quote. List the terms that the new sentences bring in as well. Sample the terms settled by a note. This is where the study lost real gaps.
6. Store the rows, or pass them to `course_extend apply` with `--terms rows.json`.

   ```sh
   python -m osblp.term_records store content/workspace.json rows.json
   python -m osblp.term_records check content/workspace.json
   ```

## What a row holds

| Fields | Meaning |
| --- | --- |
| `term`, `quote` | An exact sentence of this lesson explains the term no later than its first use |
| `term`, `quote`, `from` | A lesson on the path before this one explains it |
| `term`, `note` | No explanation is needed, with a short reason |

`aliases` lists other forms, such as an abbreviation or an irregular plural. The check fails when a quote is missing from the teaching text, names another word, comes after the first use or cites a lesson outside the path. It also fails when the lesson changed after its extraction, or an earlier recorded lesson of the course used the term without listing it.

The [check of first uses](course-quality.md#check-each-first-use) reads these rows as well. A row with its own quote is one more place that explains the word. A note settles the word in its own lesson and nowhere else. When a draft explains a term in new words, `course_extend` moves every row that quoted the old sentence to the new one.

[unrecorded-lessons.json](../content/unrecorded-lessons.json) lists the lessons published before this rule with a stamp of their text. An edit requires a record. Never add a lesson to that list.

## First prompt

```text
Read the lessons in the packet in order. Do not open other project files and do not write a script that finds terms.
Audience: a motivated beginner who reads plain everyday English and can add, subtract and multiply small numbers.
List every technical term: a word or phrase this learner may not know, or may misread because the subject gives a familiar word a special meaning. Include multiword terms, verbs, adjectives, units and names of symbols. Leave out everyday words and incidental objects. Use the form that occurs in the lesson, in the singular if it occurs.
For each term copy the sentence that tells the learner what it means, word for word. It must come from a passage not marked "not an explanation" and start no later than the first use. Merely using a term does not explain it. Leave the quote empty if there is none. Do not assume that the learner knows a term from elsewhere.
Return JSON: {"<lesson id>": [{"term": "...", "quote": "..."}, {"term": "...", "quote": ""}]}. List a term only once per course, at the first lesson in the packet where it occurs. Leave out bare formula symbols.
```

## Second prompt

```text
You get the packet, the extracted rows and evidence from earlier lessons for each unsettled term. You did not write any of them. Settle every row that has an entry in the evidence file, in one of these ways:
- quote: this lesson does explain it in time. Copy the exact sentence. Add aliases if the sentence uses another form.
- quote and from: a listed earlier sentence really explains it in the meaning needed here. Copy the sentence and its lesson ID.
- note: the reader needs no explanation here. Give a specific short reason. This is right for a word in its everyday sense, an everyday unit or sign, a combination whose parts are clear and another form of an explained word. Never write that the learner should know it.
- gap: the word belongs to the subject, or the lesson gives a familiar word a special sense. The reader would be stuck or would misread it. Propose one plain sentence that explains it.
A simple test decides most cases: a newspaper would print the word without explaining it, and the lesson means nothing else by it. Then choose note. Otherwise choose gap.
Remove a row whose issue says that it does not occur in the lesson. Return {"rows": {all lessons with all rows, gaps left out}, "gaps": [{"lesson": "...", "term": "...", "sentence": "..."}]}.
```
