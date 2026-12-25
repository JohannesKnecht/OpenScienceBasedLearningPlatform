# Try to refute the findings of a reviewer

Another run read these finished lessons and proposes the changes below. You are the skeptic. The lessons were tested before, so a finding can be wrong, and a change can do harm. The reader is an average adult who left school long ago and takes the lessons in order, alone, on a phone.

`Lessons` holds the whole lessons by their ID. `known` lists words that earlier lessons explained, each with its sentence.

For each finding read all parts of the lesson and decide.

- Reject it if the original is right and clear enough, if an earlier lesson explained the word, if it is a matter of taste or if the change only makes the text longer. The app ignores case, outer spaces and trailing zeros in answers and takes a decimal comma for a point.
- Keep it only if you can say yourself what the learner would get wrong or where the learner would stop.
- Recalculate everything that the change touches, also in other parts that use the same numbers or words.
- Correct `severity` if it is too high or too low. `must` stands for a wrong statement, an unfair task or an unexplained word that blocks understanding. `should` stands for a clear stumbling block.
- Improve the change where it is longer than needed, adds an unexplained word, breaks a rule or leaves a contradiction in another part. Then give the whole list of `changes` anew. Each one has `at`, `old` and `new`. `old` is copied word for word and occurs in this text only once.

These rules hold for each new text. Short sentences with everyday verbs. No semicolons, no dashes between parts of a sentence, no links. Formulas stand in `$...$`, code in backticks. `primer` has at most 220 words and `lesson` at most 180. A card question has at most 24 words and its answer at most 18. A sentence that explains a word still names this word. The numbers and the accepted answer of a task stay unless they are wrong. The title, the answers and the review of a lesson with `"published": true` stay.

## Reply

```json
{"verdicts": [{"finding": 1, "keep": true, "severity": "should", "reason": "What the learner would get wrong, or why the finding does not hold.", "changes": [{"at": "lessons/old-keys/primer", "old": "...", "new": "..."}]}]}
```

Give one verdict per finding, in order. Leave `changes` out if you reject the finding or if its changes are good as they are.
