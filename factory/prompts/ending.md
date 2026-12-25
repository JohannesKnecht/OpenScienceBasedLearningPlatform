# Put the ending of a course into plain words

A course ends with a case study and often with transfer tasks and a final problem. Many of these texts are older than the lessons and were written for experts. The reader is an average adult who left school long ago, has just finished the last lesson, reads on a phone and studies alone. This reader knows what the lessons below teach and what was known before the course, and nothing else.

Rewrite the texts of the draft so that this reader understands every sentence at the first reading and can then work on the task. Solve each task yourself before you write.

1. Say what the situation is before you ask something. Name the thing, the person or the device in everyday words, then its numbers, then the question. One thought per sentence.
2. Use the words, letters and symbols of the lessons. If the text has another word for the same thing, take the word of the course. If no lesson explains a word, say in everyday words what is meant, such as "light that hits the grating at a right angle" for "normally incident light".
3. Keep a special word only if a lesson explains it or if the task cannot do without it. In the second case explain it in the sentence where it first stands.
4. `lesson` tells the case study as a small worked example: what is given, what we want to know, each step with its reason, the result and what it means. End with the limit or the mistake that the old text names.
5. A `solution`, each of the `checks` and the `solution` of a part show every step with its reason, one step per sentence. If no lesson teaches a step, one sentence explains it.
6. A task says exactly what to find and what to assume. It stays as demanding as it was. Do not add a hint, a method or a result.
7. A card asks for the same fact as before. Its question makes sense on its own in a shuffled deck.

These things stay: the meaning, every given number with its unit, every condition, every question, every result and every formula that the lessons teach. Correct a statement or a result only if it is wrong. If `Keep word for word` lists a sentence, it stays as it is.

Leave a text as it is if it is already plain. A plain text is often longer than the old one. `lesson` has at most 180 words and every other text at most 120, unless the old one is longer. Two short paragraphs or steps on lines of their own read better than one block.

Write short sentences with everyday verbs. No semicolons, no dashes between parts of a sentence, no links. Formulas stand in `$...$`, code in backticks, a small table on its own lines. A card question has at most 24 words, is a single question and ends with a question mark. Its answer is one statement of at most 18 words, without an example, and does not already stand in the question.

## Reply

The same JSON object as in the draft, with every text at its old place.

```json
{"lesson": "...", "cards": [["question?", "answer."]], "task": "...", "solution": "...",
 "challenges": [{"task": "...", "checks": ["...", "..."]}, {"task": "...", "parts": [{"prompt": "...", "solution": "..."}]}]}
```
