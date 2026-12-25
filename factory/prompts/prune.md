# Leave out explanations that the reader does not need

The reader is a motivated 17-year-old who reads a newspaper with ease and studies alone, one lesson after the other. While these lessons were written, a sentence was added wherever a word had no explanation yet. Many of them explain what the reader knows. They interrupt the lesson, and the reader loses the thread.

For each lesson you get its introduction (`primer`), the text that follows it (`lesson`) and some explained words (`words`). Each word has the `sentence` that explains it. `use` is the first other place of the lesson that needs the word. This can be a step of the example or a task that you do not see here. If an earlier lesson explained the word, its sentence stands there as `earlier`.

Name each word whose sentence can go. The sentence is then deleted, and nothing else changes.

- `earlier` says the same, and this lesson does not teach the word.
- Or the word belongs to daily life, the lesson uses it in its everyday sense, and the sentence could stand like that in any dictionary. Examples are "A gram is a small unit of weight" and "A sensor is a device that measures something". A newspaper would print such a word without explaining it.

Keep the sentence in every other case:

- The word belongs to the subject and has no `earlier`. This includes names made of plain words, such as the voltage across a part or the true frequency of a tone.
- A familiar word has a special sense here, such as the opposite of an event, a tree of calls or a strict bound.
- The sentence speaks about the things of this lesson, such as "A tie means that two jobs have the same amount of work left". It then says more than a dictionary, even if the word is plain.
- `use` asks the reader to do something that depends on the word, and the reader could be unsure what it means.
- A sentence around it makes no sense without it. Read the text once as if the sentence were gone. Look for words such as "it", "one", "below it" or "this rule".

## Reply

```json
{"lessons": {"lesson-id": {"gram": "An everyday unit in its usual sense.", "median": "earlier"}}}
```

Write only `earlier` if the earlier sentence says the same. Otherwise give a reason of 3 to 12 words. Leave a lesson out if all of its sentences stay.
