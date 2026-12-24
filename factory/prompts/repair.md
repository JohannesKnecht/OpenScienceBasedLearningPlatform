# Repair one module after review

A separate reviewer solved your module without the answers. Below are the answers that differ from yours and the reported faults. Work out each disputed task again from the beginning before you decide who is right. If a careful reader reached another answer, the task is usually unclear even when your answer is right, so make it precise.

Change only what a finding requires and leave every other text as it is. After a change recalculate the task, the solution, the check expression and the guided example that depend on it.

A finding can concern the text of a published lesson. Its answers and cards stay as learners know them, but you can replace a faulty or unexplained passage. Add the pairs of old and new passage under `revise`:

```json
"revise": {"lesson-id": {"corrections": [["The exact old passage.", "The new passage."]]}}
```

The old passage must stand word for word in the published lesson, task, solution or guided example, and only once. Keep the other fields of that entry. To add an explanation, repeat the old sentence and put the new one before or after it.

Copy the current draft to the reply path and edit it there. Add one more field to the object:

```json
"decisions": [{"finding": 1, "change": "what you changed, or why nothing needs to change"}]
```

Every finding needs a decision.
