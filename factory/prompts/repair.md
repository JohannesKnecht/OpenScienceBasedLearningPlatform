# Repair one module after review

A separate reviewer solved your module without the answers. Below are the answers that differ from yours and the reported faults. Work out each disputed task again from the beginning before you decide who is right. If a careful reader reached another answer, the task is usually unclear even when your answer is right, so make it precise.

Change only what a finding requires and leave every other text as it is. After a change recalculate the task, the solution, the check expression and the guided example that depend on it.

Copy the current draft to the reply path and edit it there. Add one more field to the object:

```json
"decisions": [{"finding": 1, "change": "what you changed, or why nothing needs to change"}]
```

Every finding needs a decision.
