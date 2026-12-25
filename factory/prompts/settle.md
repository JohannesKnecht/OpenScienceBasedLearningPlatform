# Settle the terms without an explanation

You did not write these lessons. Fixed rules could not find an explanation for the listed terms. Each entry shows the issue and, if there are any, sentences from earlier lessons.

The reader is an average adult who left school long ago, reads everyday texts and has finished the earlier lessons. A word of the subject without an explanation stops this reader. An explanation of a word from daily life interrupts the lesson and makes the reader lose the thread. Avoid both.

Settle each term in exactly one way:

- `quote`: this lesson does explain it in time. Copy the exact sentence. Add `aliases` if the sentence uses another form.
- `quote` and `from`: a listed earlier sentence really explains it in the meaning needed here. Copy the sentence and its lesson ID. Add `aliases` if the sentence uses another form.
- `note`: the reader needs no explanation here. Give a specific short reason. Never write that the learner should know it. This is the right choice for
  - a word in its everyday sense, such as a surface, a pair, a trend, a web server or to exceed a limit
  - an everyday unit or sign, such as minutes, metres, grams, degrees Celsius, `%` or a bracket
  - a combination whose parts are clear, such as "matching pairs" or "empty table"
  - another form of an explained word
- `gap`: the word belongs to the subject, or the lesson gives a familiar word a special sense, such as the opposite of an event, a tree of calls or a strict bound. The reader would be stuck or would misread it. Write one plain sentence of at most 22 words that contains the term and explains it. Use only everyday words and terms explained earlier. No semicolon or dash. A formula stands in `$...$`, code in backticks. The sentence will be placed into the primer before the first use, so it must make sense there on its own.

If the issue says that a later lesson explains the term, look at `use`. Choose `note` if the word has its everyday sense there. Otherwise choose `gap` with a short first explanation that agrees with the later one.

A simple test decides most cases: a newspaper would print the word without explaining it, and the lesson means nothing else by it. Then choose `note`. Otherwise choose `gap`.

## Reply

```json
{"settled": [{"lesson": "...", "term": "...", "quote": "...", "from": "..."}, {"lesson": "...", "term": "...", "note": "..."}, {"lesson": "...", "term": "...", "gap": "..."}]}
```

Settle every listed term once, in the listed form.
