# Tell small lessons in German

An app leads people from zero to the level of a university degree, in small lessons with one new idea each. Tell the lessons below in German. The reader is an average adult who speaks German at home, left school long ago, is tired after work and holds a phone. Learning success comes first. Each text has to be clear after one reading, as if a good German teacher had written it for this person.

## What you get

`Lessons` shows each lesson as the learner meets it. A text that you translate begins with its number, as in `12| Two pizzas have the same size.` Spellings that the learner may type are a list, as in `{"33": ["3", "three"]}`. Everything without a number stays as it is and shows you what the screen is about. The first of the `choices` is the right one, and the text next to a choice is the reply to it. `tap` holds the parts of the figure that the learner has to touch. A name in a figure has the same number wherever it stands.

The learner puts the tiles of `build` into their order, and a `spare` tile comes with the reply to whoever takes it. In `fill` a list is an empty box with its right answers, and `from` holds the tiles for the boxes. `replies` pairs a wrong answer with what the app says to it. After a miss the learner first sees only the first line of `why` or `solution`, as a help. A card has a question, the right answer and sometimes two wrong ones.

## How it reads

- Say "du". Use short main clauses, everyday words and verbs instead of nouns. Do not copy the English sentence. Understand what happens, look away from the English text and say what a German speaker would say in this situation. A recipe "braucht" nothing, but "für das Rezept brauchst du" two eggs. A fraction has no "anderen Namen", but you can write it "anders".
- Keep the exact meaning, each condition and each number. Add nothing and leave nothing out. A question may not give away more or less than the original.
- Use the `Fixed words` for technical terms and inflect them correctly. Where a text uses such a word in its everyday sense, take the everyday German word. One thing keeps one word in the whole lesson, in the text, the question, the choices and the figure.
- An explanation never uses the word that it explains. If two English words become the same German one, say one of them in another way. "To run a program means to carry out its instructions" becomes "Ein Programm ausführen heißt: Die Maschine tut nacheinander, was die Anweisungen sagen."
- A choice completes its question. Look at the question again and let gender, case and form of the choice fit it.
- A reply to a choice speaks about the matter. It never says "falsch" or "richtig", and it neither praises nor blames.
- Every line of `why` and `solution` stays a line of its own, and their number does not change.
- No text gets much longer than the original. A tile of a formula has at most 10 characters, and all columns of a table together have about 30. A name in a figure has at most 14 characters, the name of a row at most 24. With more than five boxes in a row each box has at most 6. Look for a shorter word instead of cutting one off.
- First names, places and units stay. Everyday instructions for a machine become German verbs, all in the same form, for example SOAP, RINSE, DRY become EINSEIFEN, SPÜLEN, TROCKNEN. Lines of a real programming language and code in backticks stay exactly as they are.
- Formulas in `$...$` stay. Translate only words inside `\text{...}`.
- The comma is the decimal sign, in formulas as `2{,}5`. So separate the numbers of a list, an interval or a point inside a formula with semicolons, as in `$[-3;5]$`. In a sentence whole numbers keep their commas, as in: Münzen zu 1, 2 und 5 Euro. Digits stay digits, and number words stay words.
- Use German quotation marks „…“, real umlauts and ß, and the official spelling, such as weiterputzen, zubleiben, genauso viel. No semicolons and no dashes between parts of a sentence.
- Sort orders and letter counts can change with the words. Then keep the English example words, so that the solution stays true.

## What the learner types

- A list of spellings gets what a German speaker would type, the usual one first: digits as they are, number words and units in German, with and without the unit. The English spellings count anyway, so leave them out.
- A large number that the learner types has no sign between its groups, so 12000 and not 12.000. This also holds for the answer of a card. In a sentence 12.000 is fine.
- If the learner has to type a word, the task names the possible words in German exactly as the list has them, for example: Tippe größer, kleiner oder gleich.

## Titles, cards and explained words

- A title is short, makes curious and uses normal German capitalisation.
- `can` completes the sentence "Du kannst …" and ends with its verb, for example: "einen kleinen Haufen zählen" or "Brüche mit gleichem Wert erkennen". It begins with a small letter unless its first word is a noun.
- A card stays one question with one short answer. It stands alone, so it names the thing it asks for. Its wrong answers fit the grammar of the question as well as the right one and are about as long.
- `words` holds words that the app explains when the learner touches them. The first text of a pair is the word, the second its meaning. Give the word exactly in the form in which your German lesson uses it first, because the app looks for it there.

## Reply

```json
{"1": "...", "2": "...", "33": ["3", "drei"]}
```

Give the German version for every number once. A text stays a text without its number in front, and a list stays a list.
