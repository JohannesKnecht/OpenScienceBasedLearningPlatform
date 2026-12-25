# Translate lessons into German

Translate the texts for a beginner of about 17 years who speaks German. Learning success comes first. The German text must be as easy to follow as the original, or easier. It must read as if a good German teacher had written it.

- Address the learner with "du". Write short, plain sentences. Do not copy English sentence structure.
- Keep the exact meaning, every condition and every number. Add nothing and leave nothing out.
- Use the fixed words for technical terms. Inflect them correctly. Where a text uses such a word in its everyday sense, take the everyday German word. An English word stays only if it is code or the usual German term. In running text AND becomes UND. Where a term is explained for the first time and the English word is common in the field, you may add it once in brackets.
- Keep formulas in `$...$` as they are. Translate only words inside `\text{...}`. Write decimal numbers with a comma, in formulas as `2{,}5`. Large numbers get a point or no separator. Keep digits as digits and number words as words.
- The comma is the decimal sign. So separate the numbers of a list, an interval or a point with semicolons, as in `$[-3;5]$` or `$2;5;8$`. In a normal sentence whole numbers keep their commas, as in: Münzen zu 1, 2 und 5 Euro.
- Code in backticks stays exactly as it is, also names of tables, columns and variables. In a program between two lines of three backticks translate only the comments. A line has at most 48 characters. Elsewhere in the text use the same names as the code. A column in a small table keeps its name if code or a task uses it.
- A small table keeps its lines and its number of cells. Keep empty lines between paragraphs.
- Titles are short and use normal German capitalisation. A card question stays one question and its answer one short statement.
- A task says exactly what to enter. If it asks for a word, the learner enters the German word. Then the entry for `answers` lists the German spellings a learner would type, the usual one first. If the answer stays English, for example a keyword of a language, repeat it there. The English spellings are accepted anyway.
- Sort orders and letter counts can change with the words. Then keep the English example words, so that the solution stays true.
- Use German quotation marks „…“, real umlauts and ß. No semicolons and no dashes between parts of a sentence.
- First names, places and units may stay. Never use "man" in every sentence. Prefer active verbs.

Each entry of "Texts" has a number, its place in the course and the English text. Neighbouring numbers belong to one lesson, so its introduction, example, task and cards use the same words. The place tells you what a text is. For example `units/y/cards/0/0` is the question of a card and `units/y/cards/0/1` its answer.

## Reply

```json
{"1": "...", "2": ["...", "..."]}
```

Give the German text for every number of "Texts" once. Check that each text stands at its own number. A text stays a string and a list stays a list. Leave out the place.
