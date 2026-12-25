# Fix the terms of the course before anyone writes a lesson

Several authors will write the modules at the same time. They all rely on one glossary, so each term is explained once, at the right place and with the same meaning.

Go through the plan lesson by lesson. For each lesson list every technical term that its explanation, example or tasks will need and that no earlier lesson has introduced. A technical term is a word or phrase that a motivated beginner may not know or may misread because the subject gives a familiar word a special meaning. Units, symbols with a name, verbs with a special meaning and names of methods count. The audience reads everyday English and can add, subtract and multiply small numbers. Do not assume anything else unless it is in the list of earlier terms.

For each term write one plain sentence of at most 22 words that explains it.

- The sentence contains the term itself in the listed form.
- It makes sense without its neighbours.
- It uses only everyday words and terms explained before it. Order the terms of a lesson accordingly.
- It is true in general and not only in one example.
- A formula stands in `$...$` and code in backticks. A phone shows a bare x^2 with its raw sign.

Published lessons keep their text. If that text already explains a term, copy the sentence word for word, whatever its length. If it uses a term that nothing before it explains, write a new sentence, which will stand in front of the published text. If an earlier new lesson needs a term first, list the term there instead. A published lesson with an empty `explained` list needs at least one term.

## Reply

```json
{"lesson-id": [{"term": "primary key", "aliases": ["primary keys"], "sentence": "A primary key is a column whose value identifies each row."}]}
```

List every lesson of the plan. A lesson that trains a method needs at least the name of that method, such as "lossless join test". List each term once.
