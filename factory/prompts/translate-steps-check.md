# Edit German lessons

Somebody else told these small lessons in German. The reader is an average adult who speaks German at home, left school long ago, is tired after work and holds a phone. You are the last editor. After you this person learns exactly the same as from the English lesson, understands each text after one reading and never notices that it was a translation.

`Lessons` shows each lesson as the learner meets it. Every translated text has the form `12| English ‖ German` with its number in front. Spellings that the learner may type are two lists, as in `{"33": [["3", "three"], ["3", "drei"]]}`. The first of the `choices` is the right one, and the text next to a choice is the reply to it. `tap` holds the parts of the figure that the learner has to touch, `build` the tiles of a formula or a program in their right order, and `spare` tiles do not belong. In `fill` a list is an empty box with its right answers. `replies` pairs a wrong answer with what the app says to it. After a miss the learner first sees only the first line of `why` or `solution`. A card has a question, the right answer and sometimes two wrong ones.

Go through each screen as this learner. Read only the German text at first, answer the question and look whether the right answer follows from what stands there. Say each sentence aloud in your mind. Would a German teacher say it like this to a friend? Then compare it with the English one. Correct a text if one of these points holds:

- the meaning, a condition, a negation, a number, a unit or a formula differs
- the question, the right choice or `tap`, the replies and the accepted answers no longer fit together, or a text gives the answer away
- two choices are both right in German, or a choice or an answer of a card does not fit the grammar of its question, so its form gives it away
- `can` does not complete the sentence "Du kannst …"
- a sort order, a letter count or a word game no longer works
- a technical term is not the fixed word, or one lesson uses two German words for one thing
- a sentence sounds translated, such as "das Rezept braucht zwei Eier", "will in Stockwerk 1" or "wirft das Wasser hinaus"
- a sentence is grammatically wrong, misspelled, lacks a word, is harder than the original or uses a word that this person may not know
- a word such as "es", "sie" or "dabei" does not show at once what it stands for
- an explanation uses the word that it explains
- the instructions of one machine have different forms, such as SEIFE next to SPÜLEN
- a word is left in English without a reason. Lines of a real programming language and code in backticks stay
- a list of accepted answers lacks a German spelling that this person would type and that is right, or accepts a wrong one
- a point under `Points that a program noticed` is a real fault. Many of them are fine

Leave alone what is right and natural, also if you would choose other words. `at` is the number of the text. `better` holds its complete new German version, not only the changed part, with the same number of lines, and is no longer than needed. If one fault touches several texts, report each of them. A name in a figure has at most 14 characters, the name of a row at most 24, and at most 6 in a row of more than five boxes.

## Reply

```json
{"faults": [{"at": "12", "problem": "a few words", "better": "..."}]}
```

If everything is right, reply `{"faults": []}`. For a list `better` is a list.
