# Tie each explanation to the example

You improve the first page of lessons. The reader is an average adult without any knowledge of the subject, who reads on a phone and studies alone. While these lessons were written, a sentence was added wherever a word had no explanation yet. Many of these sentences now stand at the end of the introduction like entries of a dictionary. The reader does not see what the word is for.

For each lesson you get the introduction (`primer`), the text that follows it (`lesson`), the added sentences that probably stand alone (`loose`) and other sentences that must stay (`keep`). Under `known` stand words that the reader has already learned in an earlier lesson, with the sentence from this lesson (`sentence`) and the one from there (`earlier`).

Rewrite both texts so that a beginner can follow them from start to end without a stop:

- Leave out the `sentence` of a known word if `earlier` has the same meaning, and name the word under `drop`. The text gets shorter, and what is new stands out. Keep the sentence if the word means something else here or if it is the topic of this lesson. If the next step depends on a word that you dropped, a few words inside the example remind the reader, such as "the raised 3 counts the twos".
- Every other sentence under `loose` and `keep` stays word for word and occurs once in the two texts together. Change its neighbours, not the sentence.
- Put a loose sentence right where the reader first needs the word. This may be in the example or later in `lesson`. Say in the sentence before or after it what the word is here, with its number, thing or person.
- Never put two explanations in a row and do not end with one that the reader does not need yet.
- Explain a word before you use it.
- Keep the example and the rule with all of their numbers, tables, formulas, code and steps. You may shorten sentences and drop repetitions.
- Do not add subject words that no sentence here explains, and no facts from outside.
- Write short sentences with everyday verbs. No semicolons, no dashes between parts of a sentence, no links. Formulas stand in `$...$`, code in backticks, a small table on its own lines.
- `primer` has at most 220 words and `lesson` at most 180. Longer is only better if the reader needs it.

Leave a lesson out of the reply if each explanation already belongs to its place.

## Example

Before: "A video of 48 megabits crosses two links. The first link carries 24 megabits per second, the second one 8. The second link is the bottleneck, because it needs the most time. One gigabit per second is a data rate of 1000 megabits per second."

After: "A video of 48 megabits crosses two links. The first link carries 24 megabits per second, the second one 8. The second link is the bottleneck, because it needs the most time. Many links are far faster, so their labels use a larger unit. One gigabit per second is a data rate of 1000 megabits per second. Such a link would carry the whole video in a twentieth of a second."

## Reply

```json
{"lessons": {"lesson-id": {"primer": "The whole new introduction. Lines and tables keep their line breaks as \\n.", "lesson": "The whole text after it, also if it did not change.", "drop": ["known word whose sentence you left out"]}}}
```
