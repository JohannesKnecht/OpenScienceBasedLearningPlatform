# Which explanations a reader needs

Every subject word is explained before its first use. A separate run looks at each word without an explanation and adds a sentence where the reader needs one. In a course on integrals it added that a gram is a small unit of weight and that a surface is the outside of an object. This study measures how many of these sentences help, and tests a better rule. The winner is now the prompt [settle](../../../factory/prompts/settle.md).

## Method

Sixteen finished requests from *Probability for Computing* and *Calculus II* list 248 words without an explanation. Two judges decided for each word what happens to a motivated 17-year-old who reads a newspaper with ease and has finished the earlier lessons. The judges saw the lessons but no decision and no added sentence.

- Stuck: this reader cannot follow the lesson or understands something wrong.
- Slow: they hesitate, but the text around the word is enough.
- Fine: they understand the word at once.

The judges agreed on 234 of the 248 words.

The old prompt allowed no exception for units, signs and names, and asked for an explanation in every case of doubt. The new prompt describes the reader, says that an explanation of an everyday word interrupts the lesson and gives a simple test. A newspaper would print the word without explaining it, and the lesson means nothing else by it.

## Result

| | Words | Old prompt, large model | New prompt, large model | New prompt, medium model | New prompt, small model |
| --- | --- | --- | --- | --- | --- |
| Explained although fine | 156 | 64 | 45 | **14** | 30 |
| Explained, reader slow | 86 | 76 | 76 | 52 | 54 |
| Explained, at least one judge says stuck | 6 | 6 | 6 | 6 | 6 |
| Added sentences | 248 | 146 | 127 | **72** | 90 |
| Replies that break a rule, of 16 | | 2 | 1 | **0** | 2 |
| Cost in US dollars | | 1.44 | 1.58 | 0.85 | **0.10** |

- Only 6 of 248 words stop the reader. The factory added 146 sentences.
- The medium model with the new prompt explains all six and half as many words in total. In the 33 slow cases without a new sentence, the text around the word carries the meaning, such as "overall false alarm chance" right after its calculation.
- The large model stays strict, even with the new prompt.
- The small model decides almost as well for an eighth of the price. But its sentences are weaker. A judge compared the sentences of the medium and the small model for 61 words without knowing their source. The medium model won 43 times, the small one 12 times and 6 were equal. One sentence of the medium model and three of the small one did not fit the lesson.

## Words that many courses explain again

Eleven expanded courses received 4968 added sentences for 2271 different words. *Product* was explained in 10 courses, *quotient* in 9 and *variable* in 8. A quarter of the sentences explain a word that an earlier lesson on the path now explains as well.

## Taking them out of published lessons

The new step [prune](../../../factory/prompts/prune.md) looks at all lessons of a published course. Rules offer each sentence that explains a word, stands alone and holds no number or formula of its own. A model names the words that the reader does not need, either because an earlier lesson explains them or because everyone knows them. Rules delete the sentence. The term record then points to the earlier lesson or keeps the reason.

We tested two prompts with the medium model on 492 lessons of *Operating Systems* and *Signals and Systems*. Two judges compared the published and the shortened introduction without knowing which was which. For the second judge the sides were swapped.

| | First prompt | Final prompt |
| --- | --- | --- |
| Shortened lessons | 73 | 57 |
| Deleted sentences | 91 | 70 |
| Votes for the shorter text, the published one, equal | 85, 33, 28 | **88, 18, 8** |
| Lessons where both judges prefer the shorter text, the published one | 38, 12 | **39, 5** |

- With the first prompt, the judges liked it when a repeated explanation went, by 43 votes to 5. For everyday words the result was close, 38 to 24.
- Some of these sentences also say something about the things of this lesson. The final prompt keeps them.
- After the final prompt no word of either course stands without its explanation, and the installation on trial finds no error.
- One lesson costs 0.0013 US dollars.

## Decision

- The new prompt replaces the old one, and the medium model settles the words: `export FACTORY_MODEL_SETTLE=sonnet`. The learner reads its sentences, so the cheapest model is not good enough.
- Every published course that goes through the step [Join](../joined-explanations/README.md) is pruned first, also with the medium model: `export FACTORY_MODEL_PRUNE=sonnet`. Sentences that the word list or another course needs stay.
- The [earlier test](../facts-first/README.md#can-a-smaller-model-settle-the-terms) of smaller models took the decisions of the large model as the truth. By that measure the medium model missed 25 explanations. The judges show that most of them were not needed.

## Limits

- Judges and writers belong to the same model family. No learner took part.
- Both courses need mathematics. In a subject such as anatomy more words may stop a reader.
- A reader who is only slowed down may still profit from an explanation. The study counts how often it is given, not how much it helps.
